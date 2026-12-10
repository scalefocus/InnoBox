-- 0067_campaigns.sql — time-boxed calls for challenges on one theme (INNOBOX_SPEC.md §48, §48.12).
--
--   campaigns            — scope 'org' (platform admins) or 'namespace' (that namespace's admins).
--                          No state column: scheduled / running / closed is computed from the dates
--                          (§48.2). The three *_notified_at stamps are the worker sweep's once-only
--                          claims for events 31, 32 and 34 (§48.9). DELETE serves the §48.3 delete.
--   challenges.campaign_id — at most one campaign per challenge. ON DELETE RESTRICT: the database
--                          itself refuses deleting a campaign that holds a challenge. A curation
--                          column: writing it bumps neither updated_at nor edited_at.
--   campaign_follows     — who follows which campaign (§48.8). Private.
--   campaign_dismissals  — the per-person Home banner hides (§48.5).
--   topic_notices.via    — gains 'campaign_added' (event 33 shares the event-18 marker).
--   notifications.campaign_id — derived from the payload's campaignId by its own trigger (never
--                          supplied); feeds the read-time gate. ON DELETE CASCADE: a deleted
--                          campaign takes its inbox rows with it.
--   users.notify_campaigns — the *Campaign announcements* preference (events 31, 32), default on.

BEGIN;

CREATE TABLE IF NOT EXISTS campaigns (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope                text NOT NULL CHECK (scope IN ('org', 'namespace')),
  namespace_id         uuid REFERENCES namespaces(id),
  title                text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
  summary              text NOT NULL CHECK (char_length(summary) BETWEEN 1 AND 160),
  description          text CHECK (description IS NULL OR char_length(description) <= 2000),
  starts_at            timestamptz NOT NULL,
  ends_at              timestamptz NOT NULL,
  created_by           uuid REFERENCES users(id),
  ended_by             uuid REFERENCES users(id),
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  launch_notified_at   timestamptz,
  closing_notified_at  timestamptz,
  results_notified_at  timestamptz,
  closing_note         text CHECK (closing_note IS NULL OR char_length(closing_note) <= 2000),
  closing_note_by      uuid REFERENCES users(id),
  closing_note_at      timestamptz,
  CONSTRAINT campaigns_scope_namespace CHECK ((scope = 'org') = (namespace_id IS NULL)),
  CONSTRAINT campaigns_dates CHECK (ends_at > starts_at)
);
CREATE INDEX IF NOT EXISTS campaigns_scope_idx ON campaigns (scope, namespace_id, ends_at);

ALTER TABLE challenges ADD COLUMN IF NOT EXISTS campaign_id uuid REFERENCES campaigns(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS challenges_campaign_idx ON challenges (campaign_id) WHERE campaign_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS campaign_follows (
  user_id      uuid NOT NULL REFERENCES users(id),
  campaign_id  uuid NOT NULL REFERENCES campaigns(id),
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, campaign_id)
);
CREATE INDEX IF NOT EXISTS campaign_follows_campaign_idx ON campaign_follows (campaign_id);

CREATE TABLE IF NOT EXISTS campaign_dismissals (
  user_id      uuid NOT NULL REFERENCES users(id),
  campaign_id  uuid NOT NULL REFERENCES campaigns(id),
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, campaign_id)
);

ALTER TABLE topic_notices DROP CONSTRAINT IF EXISTS topic_notices_via_check;
ALTER TABLE topic_notices ADD CONSTRAINT topic_notices_via_check
  CHECK (via IN ('opening', 'topic_added', 'widened', 'shared', 'campaign_added'));

ALTER TABLE notifications ADD COLUMN IF NOT EXISTS campaign_id uuid REFERENCES campaigns(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS notifications_campaign_idx ON notifications (campaign_id) WHERE campaign_id IS NOT NULL;

CREATE OR REPLACE FUNCTION notifications_campaign_id() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  uuid_re constant text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
BEGIN
  NEW.campaign_id := NULL;
  IF NEW.payload->>'campaignId' ~ uuid_re THEN
    SELECT k.id INTO NEW.campaign_id FROM campaigns k WHERE k.id = (NEW.payload->>'campaignId')::uuid;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS notifications_campaign_id ON notifications;
CREATE TRIGGER notifications_campaign_id
  BEFORE INSERT OR UPDATE OF payload ON notifications
  FOR EACH ROW EXECUTE FUNCTION notifications_campaign_id();

ALTER TABLE users ADD COLUMN IF NOT EXISTS notify_campaigns boolean NOT NULL DEFAULT true;

GRANT SELECT, INSERT, UPDATE, DELETE ON campaigns           TO innobox_app;
GRANT SELECT, INSERT, DELETE         ON campaign_follows    TO innobox_app;
GRANT SELECT, INSERT, DELETE         ON campaign_dismissals TO innobox_app;

COMMIT;
