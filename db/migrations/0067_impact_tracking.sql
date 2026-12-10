-- 0067_impact_tracking.sql — impact tracking (INNOBOX_SPEC.md §48, §48.12).
--
--   solution_impacts — at most one row per solution: what the implemented solution delivers each
--       year. Three optional whole-number figures (at least one set) and a short note. Money carries
--       no currency of its own: it is shown in the platform currency at read time (§48.2). The row
--       stores NO person — who recorded or changed it is in the audit log only (§48 decision 8), so
--       there is nothing here for the §3 erasure to scrub. The app role inserts (a first recording),
--       updates (an edit) and deletes (an admin's clear); the §10.3 cascade removes the row through
--       the foreign key.
--   solutions.impact_asked_at — set when event 31 is written, so a solution is asked for its impact
--       once, whatever happens to its status afterwards (§48.9).
--   notifications gains the coalescing index for event 32 (type `impact_changed`): one unread row
--       per recipient per solution, refreshed in place (the twin of the `hyped` one in 0050).
--   platform_settings gains impact_enabled (default true) and impact_currency (default EUR), §48.10.
--
-- `notifications.type` is unconstrained, so the two new types need no DDL.

CREATE TABLE IF NOT EXISTS solution_impacts (
  solution_id            uuid PRIMARY KEY REFERENCES solutions(id) ON DELETE CASCADE,
  hours_saved_per_year   integer CHECK (hours_saved_per_year BETWEEN 1 AND 1000000),
  cost_avoided_per_year  bigint  CHECK (cost_avoided_per_year BETWEEN 1 AND 1000000000),
  revenue_per_year       bigint  CHECK (revenue_per_year BETWEEN 1 AND 1000000000),
  note                   text    CHECK (char_length(note) <= 500),
  created_at             timestamptz NOT NULL DEFAULT now(),
  updated_at             timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT solution_impacts_some_figure
    CHECK (hours_saved_per_year IS NOT NULL OR cost_avoided_per_year IS NOT NULL OR revenue_per_year IS NOT NULL)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON solution_impacts TO innobox_app;  -- DELETE: an admin's clear

ALTER TABLE solutions ADD COLUMN IF NOT EXISTS impact_asked_at timestamptz;

-- §48.9 event 32: one unread "impact changed" inbox row per recipient per solution (see 0050).
CREATE UNIQUE INDEX IF NOT EXISTS notifications_impact_changed_coalesce_idx
  ON notifications (user_id, (payload->>'parentId'))
  WHERE read_at IS NULL AND type = 'impact_changed';

-- §48.10: the switch ships on, in EUR. Re-running never flips an admin's choice back.
INSERT INTO platform_settings (key, value) VALUES ('impact_enabled', 'true'::jsonb)
  ON CONFLICT (key) DO NOTHING;
INSERT INTO platform_settings (key, value) VALUES ('impact_currency', '"EUR"'::jsonb)
  ON CONFLICT (key) DO NOTHING;
