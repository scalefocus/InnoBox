// Live-DB integration test (gated) for the namespace pulse (INNOBOX_SPEC.md §49), with the AI
// provider stubbed:
//  - building a brief — the waiting list, both AI sections, a quiet namespace writes nothing, a
//    second build in the same week writes nothing;
//  - an AI failure publishes the waiting list at once, the back-fill writes the section on a later
//    attempt, and gives up (failed) after the 24th;
//  - event 34 — once per person, to a namespace admin and to a committee member who sees an entry;
//    none with `notify_pulse` off, none to a committee member who would see no entry, none to a
//    platform admin without a namespace role; no AI text and no item in it;
//  - reading — 404 (null) for a plain member and for another namespace's committee member, and an
//    `awaiting_triage` waiting row hidden from a committee reader but not from an admin;
//  - Regenerate — refused to a committee member, refused while the pulse is off, capped at three;
//  - Not a duplicate — hides the pair for everyone and audits once; refused to a committee member;
//  - the §10.3 cascade rewrites stored briefs and deletes dismissals; the prune keeps 12; erasure
//    nulls `dismissed_by` and `regenerated_by` and resets `notify_pulse`.
// Runs as the least-privilege app role, so the migration's grants are exercised too. Self-skips when
// DATABASE_URL is unset.
import { test } from "node:test";
import assert from "node:assert/strict";

const url = process.env.DATABASE_URL;

test(
  "§49 namespace pulse: build, back-fill, event 34, reading, regenerate, dismiss, cascade, prune and erasure",
  { skip: url ? false : "DATABASE_URL not set — live-DB suite self-skips" },
  async () => {
    const { Pool } = await import("pg");
    const { randomUUID } = await import("node:crypto");
    const shared = await import("@innobox/shared");
    const { AiError } = await import("@innobox/shared/ai");
    const { purgeChallenge } = await import("@innobox/shared/item-delete");
    const { readPulseFor, regeneratePulse, dismissPair } = await import("../app/api/pulse/store");
    const { scrubUser } = await import("../app/api/users/store");
    const { resolveRoleSets } = await import("./role-resolution");

    const pool = new Pool({ connectionString: url });
    const nsIds: string[] = [];
    let switchBefore: unknown = undefined;
    try {
      const stamp = randomUUID().replace(/-/g, "").slice(0, 10);
      const token = `zp${stamp}`;
      const { rows: ia } = await pool.query<{ id: string }>(`select id from impact_areas where name = 'Internal'`);
      const impactAreaId = ia[0]!.id;

      const mkNs = async (label: string) => {
        const { rows } = await pool.query<{ id: string }>(`insert into namespaces (slug, display_name) values ($1, $2) returning id`, [
          `dbtest-pulse-${label}-${stamp}`,
          `Dbtest Pulse ${label} ${stamp}`,
        ]);
        nsIds.push(rows[0]!.id);
        return rows[0]!.id;
      };
      const ns = await mkNs("a");
      const quiet = await mkNs("quiet");
      const other = await mkNs("other");

      const mkUser = async (label: string) => {
        const { rows } = await pool.query<{ id: string }>(
          `insert into users (external_id, user_name, display_name, email) values ($1, $2, $3, $4) returning id`,
          [`dbtest-pulse-${label}-${stamp}`, `dbtest-pulse-${label}-${stamp}@example.test`, `Dbtest Pulse ${label} ${stamp}`, `pulse-${label}-${stamp}@example.test`],
        );
        return rows[0]!.id;
      };
      const grant = async (label: string, userIds: string[], role: "namespace_admin" | "committee" | "member" | "platform_admin", namespaceId: string | null) => {
        const externalId = `dbtest-pulse-grp-${label}-${stamp}`;
        const { rows } = await pool.query<{ id: string }>(`insert into groups (external_id, display_name) values ($1, $1) returning id`, [externalId]);
        for (const u of userIds) await pool.query(`insert into group_members (group_id, user_id) values ($1, $2)`, [rows[0]!.id, u]);
        await pool.query(`insert into role_mappings (group_external_id, role, namespace_id) values ($1, $2, $3)`, [externalId, role, namespaceId]);
      };

      const admin = await mkUser("admin");
      const committee = await mkUser("committee");
      const muted = await mkUser("muted");
      const plain = await mkUser("plain");
      const otherCommittee = await mkUser("othercm");
      const platform = await mkUser("platform");
      const author = await mkUser("author");
      await grant("admins", [admin, muted], "namespace_admin", ns);
      await grant("committee", [committee], "committee", ns);
      await grant("members", [plain], "member", ns);
      await grant("othercm", [otherCommittee], "committee", other);
      await grant("platform", [platform], "platform_admin", null);
      await pool.query(`update users set notify_pulse = false where id = $1`, [muted]);

      const mkChallenge = async (namespaceId: string, title: string, status: string, statusChangedDaysAgo = 10) => {
        const { rows } = await pool.query<{ id: string; number: string }>(
          // Created inside the suite's far-future week, so they are theme inputs for it (§49.3).
          `insert into challenges (namespace_id, visibility, title, description, impact_area_id, author_id, status, status_changed_at, created_at)
             values ($1, 'org', $2, $3, $4, $5, $6, now() - make_interval(days => $7), '2090-12-27T12:00:00Z') returning id, number::text as number`,
          [namespaceId, title, `${title} — pulse dbtest description`, impactAreaId, author, status, statusChangedDaysAgo],
        );
        return rows[0]!;
      };
      const triage = await mkChallenge(ns, `Expense receipts ${token}triage lost`, "awaiting_triage", 30);
      const dupA = await mkChallenge(ns, `Invoice ${token}inv approval ${token}appr delays`, "in_review", 20);
      const dupB = await mkChallenge(ns, `Invoice ${token}inv approval ${token}appr slow`, "in_review", 5);

      // The stub provider: the themes prompt gets one theme over every number it was sent; the pairs
      // prompt gets pair 1. `fail` makes every call throw a provider error.
      let fail = false;
      const calls: string[] = [];
      const ai = {
        async available() {
          return true;
        },
        async complete(opts: { system?: string; messages: { content: string }[] }) {
          const body = opts.messages[0]!.content;
          calls.push(body);
          if (fail) throw new AiError("ai_provider_error");
          if (opts.system?.includes("THEMES")) {
            const numbers = [...body.matchAll(/#(\d+) /g)].map((m) => Number(m[1]));
            return { text: "", json: { themes: [{ name: "Invoicing", summary: "Invoices wait", numbers }] }, model: "stub", inputTokens: 1, outputTokens: 1, latencyMs: 1 };
          }
          return { text: "", json: { pairs: [{ pair: 1, reason: "Both are about invoice approvals" }] }, model: "stub", inputTokens: 1, outputTokens: 1, latencyMs: 1 };
        },
      } as unknown as import("@innobox/shared/ai").AiClient;

      // A far-future week no other suite writes, so event 34 reads only this suite's briefs.
      const week = "2090-12-25"; // a Monday
      assert.equal(shared.isPulseWeek(week), true);
      const now = new Date("2091-01-01T06:00:00Z");

      // ── Build ─────────────────────────────────────────────────────────────────────────────
      const built = await shared.buildPulseBrief(pool, ai, { namespaceId: ns, weekStart: week, now, userId: null, replace: false });
      assert.equal(built.status, "written");
      assert.equal(built.status === "written" && built.published, true);
      for (const body of calls) {
        assert.ok(!body.includes("Dbtest Pulse author"), "no person is sent");
        assert.ok(!body.includes("Dbtest Pulse a "), "nor the namespace's name");
      }
      assert.equal((await shared.buildPulseBrief(pool, ai, { namespaceId: ns, weekStart: week, now, userId: null, replace: false })).status, "exists", "a re-run writes nothing");
      assert.equal((await shared.buildPulseBrief(pool, ai, { namespaceId: quiet, weekStart: week, now, userId: null, replace: false })).status, "nothing", "a quiet namespace gets no brief");

      const stored = await shared.readPulseBrief(pool, ns, week);
      assert.ok(stored);
      assert.deepEqual(
        stored.waiting.map((w) => w.id),
        [triage.id, dupA.id, dupB.id],
        "longest first",
      );
      assert.equal(stored.pairsStatus, "ready");
      assert.deepEqual([...stored.pairs![0]!.challengeIds].sort(), [dupA.id, dupB.id].sort());

      // ── Reading ───────────────────────────────────────────────────────────────────────────
      const roles = await resolveRoleSets(pool, [admin, committee, plain, otherCommittee, platform], null);
      const viewer = (id: string) => ({ id, roles: roles.get(id)! });
      const asAdmin = await readPulseFor(pool, ai, viewer(admin), ns, week, now);
      const asCommittee = await readPulseFor(pool, ai, viewer(committee), ns, week, now);
      assert.ok(asAdmin && asCommittee);
      assert.ok(asAdmin.waiting.some((w) => w.number === `CH-${triage.number}`), "an admin sees the challenge in triage");
      assert.ok(!asCommittee.waiting.some((w) => w.number === `CH-${triage.number}`), "a committee member does not");
      assert.equal(asCommittee.themes.length, 0, "the theme cites the challenge in triage, so it is hidden from the committee");
      assert.equal(asAdmin.themes.length, 1);
      assert.equal(asAdmin.themes[0]!.newThisWeek, true, "created inside the brief's week");
      assert.equal(await readPulseFor(pool, ai, viewer(plain), ns, week, now), null, "a plain member reads nothing");
      assert.equal(await readPulseFor(pool, ai, viewer(otherCommittee), ns, week, now), null, "another namespace's committee reads nothing");

      // ── Event 34 ──────────────────────────────────────────────────────────────────────────
      const written = await shared.notifyPulseReady(pool, week, null);
      const inbox = async (userId: string) =>
        (await pool.query<{ payload: { message: string; link: string } }>(`select payload from notifications where user_id = $1 and type = 'pulse_ready'`, [userId])).rows;
      assert.equal((await inbox(admin)).length, 1);
      assert.equal((await inbox(committee)).length, 1, "the committee member sees waiting rows");
      assert.equal((await inbox(muted)).length, 0, "notify_pulse off");
      assert.equal((await inbox(platform)).length, 0, "a platform admin without a namespace role");
      assert.equal((await inbox(plain)).length, 0);
      assert.ok(written >= 2);
      const msg = (await inbox(admin))[0]!.payload;
      assert.match(msg.message, /namespace pulse is ready for Dbtest Pulse a/);
      assert.ok(!/CH-|Invoic/.test(msg.message), "no item and no AI text");
      const outbox = await pool.query(`select 1 from notification_outbox where user_id = $1 and type = 'pulse_ready' and digest_due_at is null`, [admin]);
      assert.equal(outbox.rows.length, 1, "immediate, never digested");

      // ── Not a duplicate ───────────────────────────────────────────────────────────────────
      assert.equal((await dismissPair(pool, viewer(committee), dupA.id, dupB.id)).status, "forbidden");
      assert.equal((await dismissPair(pool, viewer(admin), dupA.id, triage.id)).status, "not_in_brief");
      assert.equal((await dismissPair(pool, viewer(admin), dupA.id, dupB.id)).status, "ok");
      assert.equal((await dismissPair(pool, viewer(admin), dupB.id, dupA.id)).status, "ok", "idempotent");
      const audits = await pool.query(`select 1 from audit_log where action = 'pulse.pair_dismissed' and actor_user_id = $1`, [admin]);
      assert.equal(audits.rows.length, 1, "audited once");
      assert.equal((await readPulseFor(pool, ai, viewer(platform), ns, week, now))!.pairs.length, 0, "hidden for everyone");

      // ── AI failure and back-fill ──────────────────────────────────────────────────────────
      const failNs = await mkNs("fail");
      const failA = await mkChallenge(failNs, `Badge ${token}bdg printer ${token}prn jam`, "in_review");
      await mkChallenge(failNs, `Badge ${token}bdg printer ${token}prn broken`, "in_review");
      fail = true;
      const failed = await shared.buildPulseBrief(pool, ai, { namespaceId: failNs, weekStart: week, now, userId: null, replace: false });
      assert.equal(failed.status === "written" && failed.published, true, "the waiting list is published at once");
      let row = await shared.readPulseBrief(pool, failNs, week);
      assert.equal(row!.themesStatus, "pending");
      assert.equal(row!.waiting[0]!.id, failA.id);
      const later = new Date(now.getTime() + 61 * 60_000);
      await shared.backfillPulseBriefs(pool, ai, later);
      assert.equal((await shared.readPulseBrief(pool, failNs, week))!.themesStatus, "pending", "still failing, still pending");
      fail = false;
      await shared.backfillPulseBriefs(pool, ai, new Date(later.getTime() + 61 * 60_000));
      row = await shared.readPulseBrief(pool, failNs, week);
      assert.equal(row!.themesStatus, "ready", "back-filled on a later attempt");
      assert.equal(row!.pairsStatus, "ready");
      // Give up after the 24th attempt.
      await pool.query(`update pulse_briefs set themes_status = 'pending', themes = null, ai_attempts = 23, ai_next_attempt_at = $2 where namespace_id = $1`, [failNs, later]);
      fail = true;
      await shared.backfillPulseBriefs(pool, ai, new Date(later.getTime() + 3 * 3_600_000));
      assert.equal((await shared.readPulseBrief(pool, failNs, week))!.themesStatus, "failed");
      fail = false;

      // ── Regenerate ────────────────────────────────────────────────────────────────────────
      // Its own namespace, so this week's brief is the newest one there.
      const regenNs = await mkNs("regen");
      await grant("regen", [admin, muted], "namespace_admin", regenNs);
      await grant("regencm", [committee], "committee", regenNs);
      await mkChallenge(regenNs, `Parking ${token}park permits`, "in_review");
      const current = shared.pulseRunFor(new Date()).weekStart;
      await shared.buildPulseBrief(pool, ai, { namespaceId: regenNs, weekStart: current, now: new Date(), userId: null, replace: false });
      const rolesNow = await resolveRoleSets(pool, [admin, committee], null);
      const viewerNow = (id: string) => ({ id, roles: rolesNow.get(id)! });
      const { rows: sw } = await pool.query<{ value: unknown }>(`select value from platform_settings where key = $1`, [shared.PULSE_SWITCH_KEY]);
      switchBefore = sw[0]?.value;
      await pool.query(
        `insert into platform_settings (key, value) values ($1, 'false'::jsonb) on conflict (key) do update set value = excluded.value`,
        [shared.PULSE_SWITCH_KEY],
      );
      assert.equal((await regeneratePulse(pool, ai, viewerNow(admin), regenNs)).status, "off", "409 while the pulse is off");
      await pool.query(`update platform_settings set value = 'true'::jsonb where key = $1`, [shared.PULSE_SWITCH_KEY]);
      assert.equal((await regeneratePulse(pool, ai, viewerNow(committee), regenNs)).status, "forbidden");
      for (let i = 0; i < 3; i++) {
        const r = await regeneratePulse(pool, ai, viewerNow(admin), regenNs);
        assert.equal(r.status, "accepted", `regeneration ${i + 1}`);
        if (r.status === "accepted") await r.done;
      }
      assert.equal((await regeneratePulse(pool, ai, viewerNow(admin), regenNs)).status, "capped");
      const { rows: regen } = await pool.query<{ regenerated_by: string | null }>(`select regenerated_by from pulse_briefs where namespace_id = $1 and week_start = $2`, [regenNs, current]);
      assert.equal(regen[0]!.regenerated_by, admin);
      assert.equal((await inbox(admin)).length, 1, "a Regenerate writes no event 34");

      // ── The §10.3 cascade ─────────────────────────────────────────────────────────────────
      const storage = { async deleteObject() {}, async abortMultipartUpload() {} };
      const purged = await purgeChallenge({ pool, storage }, dupB.number, { actorUserId: platform, reason: "pulse dbtest", trigger: "manual" });
      assert.equal(purged.status, "ok");
      assert.ok(purged.status === "ok" && purged.counts.pulseBriefs >= 1);
      const after = await shared.readPulseBrief(pool, ns, week);
      assert.ok(!after!.waiting.some((w) => w.id === dupB.id), "the waiting row goes");
      assert.equal(after!.pairs!.length, 0, "the pair goes");
      const dism = await pool.query(`select 1 from pulse_dismissed_pairs where challenge_low_id = $1 or challenge_high_id = $1`, [dupB.id]);
      assert.equal(dism.rows.length, 0, "its dismissal goes");

      // ── Prune ─────────────────────────────────────────────────────────────────────────────
      for (let i = 1; i <= 13; i++) {
        const d = new Date(Date.UTC(2080, 0, 1) + i * 7 * 86_400_000);
        const monday = shared.mondayOf(d).toISOString().slice(0, 10);
        await pool.query(`insert into pulse_briefs (namespace_id, week_start, published_at) values ($1, $2, now()) on conflict do nothing`, [quiet, monday]);
      }
      await shared.prunePulseBriefs(pool);
      const kept = await pool.query(`select 1 from pulse_briefs where namespace_id = $1`, [quiet]);
      assert.equal(kept.rows.length, 12);

      // ── Erasure ───────────────────────────────────────────────────────────────────────────
      await pool.query(`insert into pulse_dismissed_pairs (challenge_low_id, challenge_high_id, dismissed_by) values (least($1::uuid, $2::uuid), greatest($1::uuid, $2::uuid), $3)`, [
        dupA.id,
        triage.id,
        admin,
      ]);
      await pool.query(`update users set notify_pulse = false where id = $1`, [admin]);
      assert.equal((await scrubUser(pool, platform, admin)).status, "ok");
      const { rows: erased } = await pool.query<{ n: number }>(
        `select (select count(*) from pulse_dismissed_pairs where dismissed_by = $1)::int + (select count(*) from pulse_briefs where regenerated_by = $1)::int as n`,
        [admin],
      );
      assert.equal(erased[0]!.n, 0, "dismissed_by and regenerated_by are nulled");
      const { rows: pref } = await pool.query<{ id: string; notify_pulse: boolean }>(`select id, notify_pulse from users where id = any($1::uuid[])`, [[admin, muted]]);
      assert.equal(pref.find((r) => r.id === admin)!.notify_pulse, true, "the preference is reset to its default");
      assert.equal(pref.find((r) => r.id === muted)!.notify_pulse, false, "another person's preference is untouched");
    } finally {
      if (nsIds.length > 0) await pool.query(`delete from pulse_briefs where namespace_id = any($1::uuid[])`, [nsIds]);
      // The app role cannot delete a setting (no DELETE grant): put back its value, "off" when it had none.
      await pool.query(`update platform_settings set value = $1::jsonb where key = 'ai_namespace_pulse_enabled'`, [JSON.stringify(switchBefore ?? false)]);
      await pool.end();
    }
  },
);
