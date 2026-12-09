-- 0068_namespace_pulse.sql — the weekly namespace pulse (INNOBOX_SPEC.md §49).
--
--   pulse_briefs — one brief per namespace per ISO week (UTC). `week_start` is the Monday the covered
--       week began, a UTC calendar date (the §13.10 carve-out from invariant 10). `waiting` holds up to
--       20 stored rows of the "waited longest" list; `themes` and `pairs` the AI sections once written.
--       Ids inside the jsonb are lookup keys, not foreign keys: the §10.3 cascade rewrites the rows
--       explicitly (shared/namespace-pulse-db.ts). A brief is readable once `published_at` is set.
--   pulse_dismissed_pairs — the pairs an admin marked "Not a duplicate", ordered (low id, high id),
--       hidden from every brief for everyone. Deleted with either challenge by the §10.3 cascade.
--   users.notify_pulse — the *Namespace pulse* preference (§49.7), on by default; gates event 34.
--   platform_settings ai_namespace_pulse_enabled — the task's switch, off by default (no row = off).
--
-- Idempotent: every statement is IF [NOT] EXISTS.

CREATE TABLE IF NOT EXISTS pulse_briefs (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  namespace_id        uuid NOT NULL REFERENCES namespaces(id),
  week_start          date NOT NULL,
  generated_at        timestamptz NOT NULL DEFAULT now(),
  published_at        timestamptz,
  waiting             jsonb NOT NULL DEFAULT '[]'::jsonb,
  themes              jsonb,
  pairs               jsonb,
  themes_status       text NOT NULL DEFAULT 'pending' CHECK (themes_status IN ('pending', 'ready', 'failed', 'empty')),
  pairs_status        text NOT NULL DEFAULT 'pending' CHECK (pairs_status IN ('pending', 'ready', 'failed', 'empty')),
  ai_attempts         integer NOT NULL DEFAULT 0,
  ai_next_attempt_at  timestamptz,
  model               text,
  regenerated_by      uuid REFERENCES users(id) ON DELETE SET NULL,
  regenerations_on    date,
  regenerations       integer NOT NULL DEFAULT 0,
  UNIQUE (namespace_id, week_start)
);
CREATE INDEX IF NOT EXISTS pulse_briefs_backfill_idx ON pulse_briefs (ai_next_attempt_at) WHERE ai_next_attempt_at IS NOT NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON pulse_briefs TO innobox_app;

CREATE TABLE IF NOT EXISTS pulse_dismissed_pairs (
  challenge_low_id   uuid NOT NULL,
  challenge_high_id  uuid NOT NULL,
  dismissed_by       uuid REFERENCES users(id) ON DELETE SET NULL,
  dismissed_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (challenge_low_id, challenge_high_id),
  CHECK (challenge_low_id < challenge_high_id)
);
CREATE INDEX IF NOT EXISTS pulse_dismissed_pairs_high_idx ON pulse_dismissed_pairs (challenge_high_id);

GRANT SELECT, INSERT, DELETE ON pulse_dismissed_pairs TO innobox_app;  -- DELETE: the §10.3 cascade
GRANT UPDATE (dismissed_by) ON pulse_dismissed_pairs TO innobox_app;   -- the §3 erasure

ALTER TABLE users ADD COLUMN IF NOT EXISTS notify_pulse boolean NOT NULL DEFAULT true;
