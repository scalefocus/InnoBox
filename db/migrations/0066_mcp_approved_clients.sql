-- 0066_mcp_approved_clients.sql — MCP clients are approved by administrators (INNOBOX_SPEC.md §47,
-- §47.16).
--
-- Open dynamic client registration is retired (§47.2): a client exists because a platform admin
-- approved its identity URL (`metadata`) or entered it by hand (`manual`). Clients that registered
-- themselves before this release become `self_registered` and unapproved (§47.7): their live
-- connections keep working, but none can start a new sign-in until a platform admin approves it.
--
--   source               — metadata | manual | self_registered. No default after this migration, so
--                          every insert names its source.
--   app                  — the tool tag the AI agents page renders a block from (§47.3): claude_code,
--                          claude or vscode; at most one client holds each.
--   approved_at / approved_by_user_id — when and by whom; a built-in entry has no approving user.
--   metadata_fetched_at  — when a `metadata` client's identity document was last fetched.
--
-- Then, once (§47.7): registrations that never led to a connection are deleted, every other
-- existing client is kept as `self_registered`, and the three built-in clients are inserted. The
-- built-ins are seeded under a platform_settings marker, so a re-run never brings back an entry a
-- platform admin deleted.
--
-- v1.33.0 (0065_verified_applications, §25.14) is carried over (§47.16): a client a platform admin
-- verified is kept APPROVED, with that admin and that date as its approval, whether or not anyone
-- connected through it; then `verified_at` / `verified_by` are dropped and the
-- `mcp_unverified_clients` setting is deleted. `first_requested_by`, `first_requested_at`,
-- `hold_notified_at` and `registration_token_hash` stay. And the waiting list is created:
--
--   oauth_client_requests — one row per identity URL someone was refused for (§47.16): who was
--       first refused (SET NULL on a user delete; the §3 erasure nulls it too, keeping the date),
--       when it was last asked for (the hourly sweep deletes an entry nobody asked for in 30 days),
--       and when event 29 was written for it (once per entry, ever). Stored as sent, never fetched.
--
-- Idempotent: run again, it changes nothing.

ALTER TABLE oauth_clients ADD COLUMN IF NOT EXISTS source              text;
ALTER TABLE oauth_clients ADD COLUMN IF NOT EXISTS app                 text;
ALTER TABLE oauth_clients ADD COLUMN IF NOT EXISTS approved_at         timestamptz;
ALTER TABLE oauth_clients ADD COLUMN IF NOT EXISTS approved_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE oauth_clients ADD COLUMN IF NOT EXISTS metadata_fetched_at timestamptz;

-- §47.16: a v1.33.0 verification is an approval. Dynamic, because a re-run finds the columns gone.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = current_schema() AND table_name = 'oauth_clients' AND column_name = 'verified_at') THEN
    EXECUTE 'UPDATE oauth_clients SET approved_at = verified_at, approved_by_user_id = verified_by
              WHERE source IS NULL AND verified_at IS NOT NULL AND approved_at IS NULL';
  END IF;
END $$;

-- §47.7 step 1: nobody ever approved a connection for these, nor verified them — they go.
DELETE FROM oauth_clients c
 WHERE c.source IS NULL
   AND c.approved_at IS NULL
   AND NOT EXISTS (SELECT 1 FROM oauth_grants g WHERE g.client_id = c.id);

-- §47.7 step 2: every other existing client is kept, self-declared — unapproved unless it was
-- verified above.
UPDATE oauth_clients SET source = 'self_registered' WHERE source IS NULL;

-- §47.7 step 4: v1.33.0's verification is retired once copied.
ALTER TABLE oauth_clients DROP COLUMN IF EXISTS verified_at;
ALTER TABLE oauth_clients DROP COLUMN IF EXISTS verified_by;
DELETE FROM platform_settings WHERE key = 'mcp_unverified_clients';

-- §47.16: the waiting list.
CREATE TABLE IF NOT EXISTS oauth_client_requests (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id           text NOT NULL UNIQUE CHECK (client_id LIKE 'https://%' AND length(client_id) <= 512),
  first_requested_by  uuid REFERENCES users(id) ON DELETE SET NULL,
  first_requested_at  timestamptz NOT NULL DEFAULT now(),
  last_requested_at   timestamptz NOT NULL DEFAULT now(),
  notified_at         timestamptz
);
-- The erasure finds the entries a person first opened; the sweep finds the stale ones.
CREATE INDEX IF NOT EXISTS oauth_client_requests_first_requested_by_idx
  ON oauth_client_requests (first_requested_by) WHERE first_requested_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS oauth_client_requests_last_requested_at_idx ON oauth_client_requests (last_requested_at);
GRANT SELECT, INSERT, UPDATE, DELETE ON oauth_client_requests TO innobox_app;

ALTER TABLE oauth_clients ALTER COLUMN source SET NOT NULL;

ALTER TABLE oauth_clients DROP CONSTRAINT IF EXISTS oauth_clients_source_check;
ALTER TABLE oauth_clients ADD CONSTRAINT oauth_clients_source_check
  CHECK (source IN ('metadata', 'manual', 'self_registered'));

ALTER TABLE oauth_clients DROP CONSTRAINT IF EXISTS oauth_clients_app_check;
ALTER TABLE oauth_clients ADD CONSTRAINT oauth_clients_app_check
  CHECK (app IS NULL OR app IN ('claude_code', 'claude', 'vscode'));

-- A metadata or manual client exists only because it was approved.
ALTER TABLE oauth_clients DROP CONSTRAINT IF EXISTS oauth_clients_approved_check;
ALTER TABLE oauth_clients ADD CONSTRAINT oauth_clients_approved_check
  CHECK (source = 'self_registered' OR approved_at IS NOT NULL);

-- A metadata client's client_id is its https identity URL.
ALTER TABLE oauth_clients DROP CONSTRAINT IF EXISTS oauth_clients_metadata_url_check;
ALTER TABLE oauth_clients ADD CONSTRAINT oauth_clients_metadata_url_check
  CHECK (source <> 'metadata' OR client_id LIKE 'https://%');

CREATE UNIQUE INDEX IF NOT EXISTS oauth_clients_app_key ON oauth_clients (app) WHERE app IS NOT NULL;

-- §47.7 step 3: the three built-in clients, approved, with no approving user. The values are the
-- vendors' own, read on 2026-12-02 (the two identity documents as served; Anthropic's help article
-- on custom connectors for Claude's callback). A platform admin edits or deletes them like any other.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM platform_settings WHERE key = 'mcp_builtin_clients_seeded') THEN
    INSERT INTO oauth_clients (client_id, client_name, redirect_uris, source, app, approved_at)
    SELECT 'https://claude.ai/oauth/claude-code-client-metadata', 'Claude Code',
           ARRAY['http://localhost/callback', 'http://127.0.0.1/callback'], 'metadata', 'claude_code', now()
     WHERE NOT EXISTS (SELECT 1 FROM oauth_clients
                        WHERE client_id = 'https://claude.ai/oauth/claude-code-client-metadata' OR app = 'claude_code');

    INSERT INTO oauth_clients (client_id, client_name, redirect_uris, source, app, approved_at)
    SELECT 'https://vscode.dev/oauth/client-metadata.json', 'Visual Studio Code',
           ARRAY['http://127.0.0.1:33418/', 'https://vscode.dev/redirect'], 'metadata', 'vscode', now()
     WHERE NOT EXISTS (SELECT 1 FROM oauth_clients
                        WHERE client_id = 'https://vscode.dev/oauth/client-metadata.json' OR app = 'vscode');

    -- Claude publishes no documented identity URL, so it gets a client ID issued here.
    INSERT INTO oauth_clients (client_id, client_name, redirect_uris, source, app, approved_at)
    SELECT 'mcp_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 24), 'Claude',
           ARRAY['https://claude.ai/api/mcp/auth_callback'], 'manual', 'claude', now()
     WHERE NOT EXISTS (SELECT 1 FROM oauth_clients WHERE app = 'claude');

    INSERT INTO platform_settings (key, value) VALUES ('mcp_builtin_clients_seeded', 'true'::jsonb)
      ON CONFLICT (key) DO NOTHING;
  END IF;
END $$;
