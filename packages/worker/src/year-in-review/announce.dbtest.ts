// Live-DB integration test (gated) for the year in review announcement (INNOBOX_SPEC.md §49.8,
// §12.1 event 34): an eligible person is told once — an inbox row and an immediate outbox row with
// no number but the year, no item and no name — a person with nothing to show is skipped and told
// on the run after they gain something, a deactivated and an erased person are skipped, nothing is
// written outside the window or with the feature off, two overlapping runs tell nobody twice, and
// the run's audit row carries a count only. The daily gate runs once per UTC day from 06:00.
// The clock is set to December 2031 so no other suite's rows fall in the announced year.
// Self-skips when DATABASE_URL is unset.
import { test } from "node:test";
import assert from "node:assert/strict";

const url = process.env.DATABASE_URL;
const Y = 2031;

test("year in review: event 34 once per person, only with something to show", { skip: url ? false : "DATABASE_URL not set — live-DB suite self-skips" }, async () => {
  const { Pool } = await import("pg");
  const { randomUUID } = await import("node:crypto");
  const { runYearInReviewAnnouncement, createDailyAnnouncer } = await import("./announce.js");

  const pool = new Pool({ connectionString: url });
  const { rows: saved } = await pool.query<{ value: unknown }>(`select value from platform_settings where key = 'year_in_review_enabled'`);
  const setEnabled = (on: boolean) =>
    pool.query(
      `insert into platform_settings (key, value) values ('year_in_review_enabled', $1::jsonb) on conflict (key) do update set value = excluded.value`,
      [JSON.stringify(on)],
    );
  try {
    await setEnabled(true);
    const stamp = randomUUID().slice(0, 8);
    const { rows: g } = await pool.query<{ id: string }>(`select id from namespaces where slug = 'global'`);
    const { rows: ia } = await pool.query<{ id: string }>(`select id from impact_areas where active limit 1`);
    const mkUser = async (label: string, o: { active?: boolean; scrubbed?: boolean } = {}) => {
      const { rows } = await pool.query<{ id: string }>(
        `insert into users (external_id, user_name, display_name, active, scrubbed_at, created_at)
           values ($1, $2, $3, $4, $5, '2030-01-01T00:00:00Z') returning id`,
        [`dbtest-yir-w-${label}-${stamp}`, `dbtest-yir-w-${label}-${stamp}@example.test`, `Dbtest yir ${label}`, o.active ?? true, o.scrubbed ? new Date() : null],
      );
      return rows[0]!.id;
    };
    const raise = (author: string, when: string) =>
      pool.query(
        `insert into challenges (namespace_id, visibility, title, description, impact_area_id, author_id, status, created_at, status_changed_at)
           values ($1, 'org', 'yir worker', 'd', $2, $3, 'awaiting_triage', $4, $4)`,
        [g[0]!.id, ia[0]!.id, author, when],
      );

    const busy = await mkUser("busy");
    const idle = await mkUser("idle");
    const gone = await mkUser("gone", { active: false });
    const erased = await mkUser("erased", { scrubbed: true });
    await raise(busy, "2031-05-01T00:00:00Z");
    await raise(gone, "2031-05-02T00:00:00Z");
    await raise(erased, "2031-05-03T00:00:00Z");

    const inbox = async (userId: string) =>
      (await pool.query<{ payload: Record<string, unknown> }>(`select payload from notifications where user_id = $1 and type = 'year_in_review'`, [userId])).rows;
    const outbox = async (userId: string) =>
      (await pool.query<{ payload: Record<string, unknown>; digest_due_at: Date | null }>(
        `select payload, digest_due_at from notification_outbox where user_id = $1 and type = 'year_in_review'`,
        [userId],
      )).rows;

    // Outside the window: nothing.
    assert.deepEqual(await runYearInReviewAnnouncement(pool, { now: () => new Date("2031-11-30T12:00:00Z") }), { year: null, people: 0 });
    assert.deepEqual(await runYearInReviewAnnouncement(pool, { now: () => new Date("2032-02-01T06:00:00Z") }), { year: null, people: 0 });
    // Feature off: nothing.
    await setEnabled(false);
    assert.equal((await runYearInReviewAnnouncement(pool, { now: () => new Date("2031-12-02T06:00:00Z") })).people, 0);
    assert.equal((await inbox(busy)).length, 0);
    await setEnabled(true);

    // Two overlapping runs: busy is told exactly once.
    const day1 = () => new Date("2031-12-02T06:00:00Z");
    const [r1, r2] = await Promise.all([runYearInReviewAnnouncement(pool, { now: day1 }), runYearInReviewAnnouncement(pool, { now: day1 })]);
    assert.equal(r1.year, Y);
    assert.equal(r1.people + r2.people >= 1, true);
    assert.equal((await inbox(busy)).length, 1);
    const [row] = await inbox(busy);
    assert.equal(row!.payload.message, "Your 2031 in InnoBox is ready. See what you raised, what you solved and what you earned.");
    assert.equal(row!.payload.link, "/year-in-review/2031");
    const [mail] = await outbox(busy);
    assert.equal(mail!.digest_due_at, null, "immediate, never digested");
    assert.equal(mail!.payload.subject, "Your 2031 in InnoBox is ready");
    // Nothing to show, deactivated, erased: not told.
    for (const u of [idle, gone, erased]) assert.equal((await inbox(u)).length, 0);
    // A third run tells nobody new.
    await runYearInReviewAnnouncement(pool, { now: day1 });
    assert.equal((await inbox(busy)).length, 1);

    // The idle person comments on 15 December, and is told on the next run.
    const { rows: ch } = await pool.query<{ id: string }>(`select id from challenges where author_id = $1 limit 1`, [busy]);
    await pool.query(`insert into comments (parent_type, parent_id, author_id, body, created_at) values ('challenge', $1, $2, 'x', '2031-12-15T10:00:00Z')`, [ch[0]!.id, idle]);
    await runYearInReviewAnnouncement(pool, { now: () => new Date("2031-12-16T06:00:00Z") });
    assert.equal((await inbox(idle)).length, 1);

    // The audit rows carry a year and a count only.
    const { rows: audits } = await pool.query<{ after: Record<string, unknown>; actor_user_id: string | null }>(
      `select after, actor_user_id from audit_log where action = 'year_in_review.announced' and (after->>'year')::int = $1`,
      [Y],
    );
    assert.ok(audits.length >= 2);
    for (const a of audits) {
      assert.equal(a.actor_user_id, null);
      assert.deepEqual(Object.keys(a.after).sort(), ["people", "year"]);
    }

    // The daily gate: nothing before 06:00, once per day after.
    let clock = new Date("2031-12-20T05:59:00Z");
    const tick = createDailyAnnouncer(pool, { now: () => clock });
    assert.equal(await tick(), null);
    clock = new Date("2031-12-20T06:00:00Z");
    assert.notEqual(await tick(), null);
    clock = new Date("2031-12-20T18:00:00Z");
    assert.equal(await tick(), null);
    clock = new Date("2031-12-21T06:05:00Z");
    assert.notEqual(await tick(), null);
  } finally {
    if (saved[0]) await setEnabled(saved[0].value === true);
    await pool.end();
  }
});
