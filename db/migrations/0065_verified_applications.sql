-- 0065_verified_applications.sql — verified applications and a registration's own endpoint
-- (INNOBOX_SPEC.md §25.14).
--
--   oauth_clients.verified_at / verified_by — a platform admin's verification of ONE registration
--       (never a name, a host or a software id). It removes the consent page's "Unverified
--       application" notice and lifts the hold; cleared by Remove verification.
--   oauth_clients.first_requested_by / first_requested_at — the first signed-in person InnoBox showed
--       the consent page or the waiting page for this client, stamped once. Shown to platform admins
--       as "first opened by". It is who opened the page, not who registered. The §3 erasure nulls
--       first_requested_by where it names the erased person (the row is scrubbed, not deleted, so the
--       FK's SET NULL never fires for it).
--   oauth_clients.hold_notified_at — when event 29 was written for this client: once per client, ever.
--   oauth_clients.registration_token_hash — the SHA-256 of the RFC 7592 registration access token,
--       returned once at registration. Null for every client registered before this migration: such
--       a client cannot use the client-configuration endpoint.
--   platform_settings.mcp_unverified_clients — which unverified applications may ask a person for a
--       connection: "any", "loopback" (the default) or "none".
--
-- No backfill: no existing client becomes verified and none gets a token. The default applies to
-- existing deployments too; connections that already exist keep working (the hold stops new consents
-- only). `notifications.type` is unconstrained, so the two new types (`mcp_client_waiting`, event 29;
-- `mcp_client_verified`, event 30) need no DDL. The app role already holds full DML on oauth_clients
-- (0044), which covers the new columns.

ALTER TABLE oauth_clients ADD COLUMN IF NOT EXISTS verified_at              timestamptz;
ALTER TABLE oauth_clients ADD COLUMN IF NOT EXISTS verified_by              uuid REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE oauth_clients ADD COLUMN IF NOT EXISTS first_requested_by       uuid REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE oauth_clients ADD COLUMN IF NOT EXISTS first_requested_at       timestamptz;
ALTER TABLE oauth_clients ADD COLUMN IF NOT EXISTS hold_notified_at         timestamptz;
ALTER TABLE oauth_clients ADD COLUMN IF NOT EXISTS registration_token_hash  text;

-- The erasure finds the clients a person was the first to open.
CREATE INDEX IF NOT EXISTS oauth_clients_first_requested_by_idx ON oauth_clients (first_requested_by) WHERE first_requested_by IS NOT NULL;

-- Written only if absent: re-running never flips an admin's choice back.
INSERT INTO platform_settings (key, value) VALUES ('mcp_unverified_clients', '"loopback"'::jsonb) ON CONFLICT (key) DO NOTHING;
