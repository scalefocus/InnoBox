// Live-DB integration test (gated) for the weekly stuck-items e-mail (INNOBOX_SPEC.md §50.6): the job
// writes one row per candidate for the Monday slot and advances the watermark, once — a second pass
// owes nothing; with the switch off, or without a transport, it writes nothing; the per-event sweep
// never touches a report row; and the send builds each list at that moment — a reviewer with an item
// over target gets an e-mail (here: one failed attempt, since no transport is configured), one with
// none has the row closed without an e-mail. Self-skips when DATABASE_URL is unset.
import { test } from "node:test";
import assert from "node:assert/strict";

const url = process.env.DATABASE_URL;

test(
  "stuck-items report: one row per candidate per slot, list built at send time",
  { skip: url ? false : "DATABASE_URL not set — live-DB suite self-skips" },
  async () => {
    const { Pool } = await import("pg");
    const { randomUUID } = await import("node:crypto");
    const { STUCK_REPORT_ENABLED_KEY, STUCK_REPORT_LAST_SLOT_KEY, STUCK_REPORT_OUTBOX_TYPE, UPSERT_SETTING_SQL, latestStuckReportSlot } = await import("@innobox/shared");
    const { runStuckReportJob, runStuckReportSweep } = await import("./stuck-report.js");
    const { runNotificationSweep } = await import("./dispatch.js");

    const pool = new Pool({ connectionString: url });
    const setSetting = (key: string, value: unknown) => pool.query(UPSERT_SETTING_SQL, [key, JSON.stringify(value), null]);
    try {
      const stamp = randomUUID().slice(0, 8);
      const transport = { graphEnv: null, smtpEnv: null, baseUrl: "https://innobox.example.com", batchSize: 1000 };
      const { rows: ns } = await pool.query<{ id: string }>(`insert into namespaces (slug, display_name) values ($1, 'Dbtest Stuck NS') returning id`, [
        `dbtest-stuck-${stamp}`,
      ]);
      const nsId = ns[0]!.id;
      const { rows: ia } = await pool.query<{ id: string }>(`select id from impact_areas where active and name <> 'Client' limit 1`);
      const mkUser = async (label: string, opts: { emailOn?: boolean; stuckOn?: boolean } = {}) => {
        const { rows } = await pool.query<{ id: string }>(
          `insert into users (external_id, user_name, display_name, email, email_notifications_enabled, notify_stuck_items)
           values ($1, $2, $3, $4, $5, $6) returning id`,
          [`dbtest-sr-${label}-${stamp}`, `dbtest-sr-${label}-${stamp}@example.test`, `Dbtest SR ${label}`, `sr-${label}-${stamp}@example.test`, opts.emailOn ?? true, opts.stuckOn ?? true],
        );
        return rows[0]!.id;
      };
      const grant = async (userId: string, role: string, namespaceId: string | null) => {
        const ext = `dbtest-sr-grp-${randomUUID().slice(0, 8)}`;
        const { rows } = await pool.query<{ id: string }>(`insert into groups (external_id, display_name, scim_synced) values ($1, $1, true) returning id`, [ext]);
        await pool.query(`insert into group_members (group_id, user_id) values ($1, $2)`, [rows[0]!.id, userId]);
        await pool.query(`insert into role_mappings (group_external_id, role, namespace_id) values ($1, $2, $3)`, [ext, role, namespaceId]);
      };
      const author = await mkUser("author");
      const committee = await mkUser("committee");
      await grant(committee, "committee", nsId);
      const optedOut = await mkUser("optedout", { stuckOn: false });
      await grant(optedOut, "committee", nsId);
      const emailOff = await mkUser("emailoff", { emailOn: false });
      await grant(emailOff, "committee", nsId);
      const assignee = await mkUser("assignee");
      const member = await mkUser("member");

      const mkChallenge = async (title: string, status: string, daysAgo: number, assigneeId: string | null = null) => {
        const { rows } = await pool.query<{ id: string }>(
          `insert into challenges (namespace_id, visibility, title, description, impact_area_id, author_id, status, status_changed_at, assignee_id)
           values ($1, 'org', $2, 'stuck', $3, $4, $5, now() - make_interval(days => $6), $7) returning id`,
          [nsId, `${title} ${stamp}`, ia[0]!.id, author, status, daysAgo, assigneeId],
        );
        return rows[0]!.id;
      };
      await mkChallenge("Stuck in review", "in_review", 30); // target 14 → 16 over
      await mkChallenge("Fresh, assigned", "in_review", 1, assignee); // within target

      const rowsFor = async (userId: string) =>
        (
          await pool.query<{ id: string; status: string; attempts: number; payload: { slot?: string } }>(
            `select id, status, attempts, payload from notification_outbox where user_id = $1 and type = $2 order by created_at`,
            [userId, STUCK_REPORT_OUTBOX_TYPE],
          )
        ).rows;

      // ── Switch off: the job owes nothing ──
      await setSetting(STUCK_REPORT_ENABLED_KEY, false);
      await setSetting(STUCK_REPORT_LAST_SLOT_KEY, null);
      assert.equal((await runStuckReportJob(pool, { transportAvailable: true, bootstrapAdminGroup: undefined })).slot, null);
      assert.equal((await rowsFor(committee)).length, 0);

      // ── Switch on, no transport: the slot is consumed, nothing is written ──
      await setSetting(STUCK_REPORT_ENABLED_KEY, true);
      const noTransport = await runStuckReportJob(pool, { transportAvailable: false, bootstrapAdminGroup: undefined });
      assert.equal(noTransport.slot, latestStuckReportSlot(new Date()).toISOString());
      assert.equal(noTransport.rows, 0);
      assert.equal((await rowsFor(committee)).length, 0);
      assert.equal((await runStuckReportJob(pool, { transportAvailable: true, bootstrapAdminGroup: undefined })).slot, null, "the slot was already handled");

      // ── With a transport: one row per candidate, once ──
      await setSetting(STUCK_REPORT_LAST_SLOT_KEY, null);
      const first = await runStuckReportJob(pool, { transportAvailable: true, bootstrapAdminGroup: undefined });
      assert.ok(first.slot);
      assert.ok(first.rows >= 2);
      assert.equal((await rowsFor(committee)).length, 1, "a committee member is a candidate");
      assert.equal((await rowsFor(committee))[0]!.payload.slot, first.slot, "the row carries the slot and nothing about any item");
      assert.equal((await rowsFor(assignee)).length, 1, "the assignee of an open challenge is a candidate");
      assert.equal((await rowsFor(optedOut)).length, 0, "the profile preference off: no row");
      assert.equal((await rowsFor(emailOff)).length, 0, "e-mail switched off: no row");
      assert.equal((await rowsFor(member)).length, 0, "a plain member is no candidate");
      assert.equal((await runStuckReportJob(pool, { transportAvailable: true, bootstrapAdminGroup: undefined })).slot, null, "a second pass owes nothing");
      assert.equal((await rowsFor(committee)).length, 1);

      // ── The per-event sweep leaves report rows alone ──
      await runNotificationSweep(pool, transport);
      assert.equal((await rowsFor(committee))[0]!.status, "pending");

      // ── The send: a reviewer with an item over target gets an e-mail; one with none gets nothing ──
      const summary = await runStuckReportSweep(pool, { ...transport, bootstrapAdminGroup: undefined });
      assert.ok(summary.failed >= 1 && summary.closed >= 1);
      const sent = (await rowsFor(committee))[0]!;
      assert.equal(sent.status, "failed", "no transport configured: the report send fails and backs off");
      assert.equal(sent.attempts, 1);
      assert.equal((await rowsFor(assignee))[0]!.status, "sent", "nothing over target for the assignee: closed without an e-mail");

      // ── The list is the state at send time: the stuck item moves on, the retry closes the row ──
      await pool.query(`update challenges set status = 'valid', status_changed_at = now() where namespace_id = $1`, [nsId]);
      await pool.query(`update notification_outbox set next_attempt_at = now() where id = $1`, [sent.id]);
      await runStuckReportSweep(pool, { ...transport, bootstrapAdminGroup: undefined });
      assert.equal((await rowsFor(committee))[0]!.status, "sent", "nothing is over target any more");
    } finally {
      await setSetting(STUCK_REPORT_ENABLED_KEY, false).catch(() => {});
      await pool.end();
    }
  },
);
