-- 0068_stuck_item_alerts.sql — stuck-item alerts (INNOBOX_SPEC.md §49, §49.9).
--
--   users.notify_stuck_items — the *Weekly stuck-items e-mail* preference on the profile (§49.6),
--       on by default; existing users are backfilled on by the default. Kept while the switch is
--       hidden, so a person who muted it and later regains a role is still muted.
--
-- Three platform_settings keys, none seeded: `status_targets` (absent = the shipped defaults in
-- @innobox/shared/status-targets), `stuck_report_enabled` (absent = off) and
-- `stuck_report_last_slot` (the watermark the weekly job and the switch write). The outbox gains a
-- row type, `stuck_items_report`; `notification_outbox.type` is unconstrained, so it needs no DDL.
--
-- The app role already holds table-level UPDATE on users and reads and writes platform_settings and
-- the outbox, so nothing new is granted.

ALTER TABLE users ADD COLUMN IF NOT EXISTS notify_stuck_items boolean NOT NULL DEFAULT true;

-- The over-target reads (§49.5) scan only items in an open status that are not in the trash.
CREATE INDEX IF NOT EXISTS challenges_open_status_wait_idx
  ON challenges (status, status_changed_at)
  WHERE trashed_at IS NULL
    AND status IN ('awaiting_triage', 'in_review', 'needs_improvement', 'meeting_scheduled', 'valid');

CREATE INDEX IF NOT EXISTS solutions_open_status_wait_idx
  ON solutions (status, status_changed_at)
  WHERE trashed_at IS NULL
    AND status IN ('proposed', 'in_review', 'needs_improvement', 'valid', 'accepted_internally',
                   'waiting_for_resources', 'in_implementation', 'external_acceptance');
