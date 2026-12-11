-- 0068_year_in_review.sql — the year in review (INNOBOX_SPEC.md §49, §49.11).
--
--   users.year_in_review_announced — the latest year the person was told about (§12.1 event 34). The
--       worker's daily job sets it in the transaction that writes the rows, so nobody is told twice.
--   users.year_in_review_seen      — the latest year whose page the person has opened; it never goes
--       down. Together they decide the Home card (§49.7). Both nulled by the §3 erasure.
--   platform_settings year_in_review_enabled (default true) — the §49.9 switch.
--
-- No table and no stored number: every figure is computed on read (§49.1 decision 6).
-- `notifications.type` is unconstrained, so the new `year_in_review` type (event 34) needs no DDL.
-- The app role already holds UPDATE on users (0003).

ALTER TABLE users ADD COLUMN IF NOT EXISTS year_in_review_announced smallint;
ALTER TABLE users ADD COLUMN IF NOT EXISTS year_in_review_seen smallint;

INSERT INTO platform_settings (key, value) VALUES ('year_in_review_enabled', 'true'::jsonb)
  ON CONFLICT (key) DO NOTHING;
