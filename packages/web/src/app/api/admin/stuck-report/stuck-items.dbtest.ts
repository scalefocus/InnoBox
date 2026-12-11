// Live-DB integration test (gated) for stuck-item alerts (INNOBOX_SPEC.md §49) on the web tier: the
// Status targets settings (save, audit only on a change, the e-mail switch refused without a
// transport and stamping the watermark when switched on); the triage queue's waiting time, its
// over-target filter and longest-wait sort; the Over target tab and its count; `waiting` on the
// detail payload for reviewers only; the board's `targetDays`; the preview; and the profile
// preference's visibility. Self-skips when DATABASE_URL is unset. Mirrors the board dbtest.
import { test } from "node:test";
import assert from "node:assert/strict";

const url = process.env.DATABASE_URL;

test(
  "§49 stuck-item alerts: targets, triage, Over target, detail, board, preview, profile",
  { skip: url ? false : "DATABASE_URL not set — live-DB suite self-skips" },
  async () => {
    const { Pool } = await import("pg");
    const { randomUUID } = await import("node:crypto");
    const { buildRoleSet, DEFAULT_STATUS_TARGETS, STUCK_REPORT_LAST_SLOT_KEY, STUCK_REPORT_OUTBOX_TYPE, cloneTargets, latestStuckReportSlot } = await import("@innobox/shared");
    const store = await import("../../challenges/store");
    const settings = await import("../settings/store");
    const triage = await import("../triage/store");
    const { decorateDetailWithWaiting } = await import("../../challenges/waiting");
    const { getImplementationBoard } = await import("../../implementation-board/store");
    const { queueStuckReportPreview } = await import("./store");
    const profile = await import("../../profile/store");

    const pool = new Pool({ connectionString: url });
    try {
      const stamp = randomUUID().slice(0, 8);
      const { rows: globalRows } = await pool.query<{ id: string }>(`select id from namespaces where slug = 'global'`);
      const opts = { globalNamespaceId: globalRows[0]!.id };
      const { rows: nsRows } = await pool.query<{ id: string }>(`insert into namespaces (slug, display_name) values ($1, 'Dbtest Stuck') returning id`, [
        `dbtest-stuck-web-${stamp}`,
      ]);
      const nsA = nsRows[0]!.id;
      const mkUser = async (label: string) => {
        const { rows } = await pool.query<{ id: string }>(
          `insert into users (external_id, user_name, display_name, email) values ($1, $2, $3, $4) returning id`,
          [`dbtest-sw-${label}-${stamp}`, `dbtest-sw-${label}-${stamp}@example.test`, `Dbtest SW ${label}`, `sw-${label}-${stamp}@example.test`],
        );
        return rows[0]!.id;
      };
      const viewer = async (label: string, grants: { role: string; namespaceId: string | null }[]) => ({
        userId: await mkUser(label),
        roles: buildRoleSet(grants as never, opts),
      });
      const author = await viewer("author", [{ role: "member", namespaceId: nsA }]);
      const member = await viewer("member", [{ role: "member", namespaceId: nsA }]);
      const committee = await viewer("committee", [{ role: "committee", namespaceId: nsA }]);
      const nsAdmin = await viewer("nsadmin", [{ role: "namespace_admin", namespaceId: nsA }]);
      const platform = await viewer("platform", [{ role: "platform_admin", namespaceId: null }]);
      const assignee = await viewer("assignee", [{ role: "member", namespaceId: nsA }]);

      const internal = (await store.listActiveImpactAreas(pool)).find((a) => a.name === "Internal")!;
      const mkChallenge = async (title: string, status: string, daysAgo: number) => {
        const created = await store.createChallenge(pool, author, {
          impactAreaId: internal.id,
          namespaceId: nsA,
          title: `${title} ${stamp}`,
          description: "Body",
          clientName: null,
          visibility: "org",
          isAnonymous: false,
        });
        if (created.status !== "ok") throw new Error("fixture");
        const num = created.challenge.number.replace("CH-", "");
        if (status !== "awaiting_triage") assert.equal((await store.setChallengeStatus(pool, platform, num, status)).status, "ok");
        await pool.query(`update challenges set status_changed_at = now() - make_interval(days => $2) where id = $1`, [created.challenge.id, daysAgo]);
        return { id: created.challenge.id, num, number: created.challenge.number };
      };
      const auditCount = async (action: string) =>
        Number((await pool.query<{ n: string }>(`select count(*)::text as n from audit_log where action = $1`, [action])).rows[0]!.n);

      // ── Settings: the shipped defaults, a save audited once, the switch ──
      assert.deepEqual(await settings.getStatusTargets(pool), DEFAULT_STATUS_TARGETS, "nothing saved: the defaults");
      const changed = cloneTargets(DEFAULT_STATUS_TARGETS);
      changed.challenge.needs_improvement = 21;
      const before = await auditCount("settings.status_targets_changed");
      await settings.setStatusTargets(pool, changed, platform.userId);
      assert.equal((await settings.getStatusTargets(pool)).challenge.needs_improvement, 21);
      assert.equal(await auditCount("settings.status_targets_changed"), before + 1);
      await settings.setStatusTargets(pool, changed, platform.userId);
      assert.equal(await auditCount("settings.status_targets_changed"), before + 1, "an unchanged save is not audited");
      await settings.setStatusTargets(pool, DEFAULT_STATUS_TARGETS, platform.userId);

      assert.deepEqual(await settings.setStuckReportEnabled(pool, true, platform.userId, { transportAvailable: false }), { status: "no_email_transport" });
      assert.equal(await settings.getStuckReportEnabled(pool), false, "refused: still off");
      const switchAudits = await auditCount("settings.stuck_report_enabled_changed");
      assert.deepEqual(await settings.setStuckReportEnabled(pool, true, platform.userId, { transportAvailable: true }), { status: "ok" });
      assert.equal(await settings.getStuckReportEnabled(pool), true);
      assert.equal(await auditCount("settings.stuck_report_enabled_changed"), switchAudits + 1);
      const { rows: mark } = await pool.query<{ value: string }>(`select value from platform_settings where key = $1`, [STUCK_REPORT_LAST_SLOT_KEY]);
      assert.equal(mark[0]!.value, latestStuckReportSlot(new Date()).toISOString(), "switching on stamps the slot already passed, so nothing goes at once");

      // ── Fixtures: one challenge over target, one within, one solution over target on the board ──
      const stuck = await mkChallenge("Stuck", "in_review", 30); // target 14 → 16 over
      const fresh = await mkChallenge("Fresh", "in_review", 2);
      await pool.query(`update challenges set assignee_id = $2 where id = $1`, [fresh.id, assignee.userId]);
      const host = await mkChallenge("Host", "valid", 1);
      const created = await store.createSolution(pool, author, host.num, { description: "A way", costVsBenefits: null, isAnonymous: false });
      if (created.status !== "ok") throw new Error("fixture");
      const solNum = created.solution.number.replace("SOL-", "");
      assert.equal((await store.setSolutionStatus(pool, platform, solNum, "accepted_internally")).status, "ok");
      await pool.query(`update solutions set status_changed_at = now() - interval '20 days' where number = $1`, [solNum]); // target 14 → 6 over

      // ── Triage queue: waiting on each row, the filter and the sort ──
      const queue = await triage.listTriageQueue(pool, nsAdmin, { namespaceId: nsA }, { page: 1, pageSize: 50 });
      const stuckRow = queue.rows.find((r) => r.number === stuck.number)!;
      assert.deepEqual(stuckRow.waiting, { days: 30, targetDays: 14, daysOver: 16 });
      assert.equal(queue.rows.find((r) => r.number === fresh.number)!.waiting!.daysOver, 0);
      const host2 = queue.rows.find((r) => r.number === host.number)!;
      assert.equal(host2.waiting!.daysOver, 0, "a valid challenge with a solution under way is never over target");
      const over = await triage.listTriageQueue(pool, nsAdmin, { namespaceId: nsA, overTarget: true }, { page: 1, pageSize: 50 });
      assert.deepEqual(over.rows.map((r) => r.number), [stuck.number]);
      const longest = await triage.listTriageQueue(pool, nsAdmin, { namespaceId: nsA, sort: "longest_wait" }, { page: 1, pageSize: 50 });
      assert.equal(longest.rows[0]!.number, stuck.number, "longest wait first");

      // ── The Over target tab: admins only, most days over first, filters, the count ──
      const tab = await triage.listOverTargetItems(pool, nsAdmin, {});
      assert.deepEqual(tab.items.map((i) => i.number), [stuck.number, created.solution.number]);
      assert.equal(tab.unfilteredTotal, 2);
      assert.deepEqual((await triage.listOverTargetItems(pool, nsAdmin, { type: "solution" })).items.map((i) => i.number), [created.solution.number]);
      assert.equal((await triage.listOverTargetItems(pool, nsAdmin, { assignee: "me" })).total, 0);
      assert.equal(await triage.countOverTargetItems(pool, nsAdmin), 2);
      assert.equal(await triage.countOverTargetItems(pool, member), 0, "no admin rights: nothing");

      // ── Detail: waiting for a reviewer of the item only ──
      const asCommittee = await store.getChallengeByNumber(pool, committee, stuck.num);
      const decorated = await decorateDetailWithWaiting(pool, committee, asCommittee!);
      assert.equal(decorated.waiting!.daysOver, 16);
      assert.ok(decorated.statusChangedAt);
      const asMember = await decorateDetailWithWaiting(pool, member, (await store.getChallengeByNumber(pool, member, stuck.num))!);
      assert.equal(asMember.waiting, undefined, "a plain member sees no waiting time");
      assert.equal(asMember.statusChangedAt, undefined);
      const asAuthor = await decorateDetailWithWaiting(pool, author, (await store.getChallengeByNumber(pool, author, stuck.num))!);
      assert.equal(asAuthor.waiting, undefined, "the author is no reviewer");
      const hostDetail = await decorateDetailWithWaiting(pool, committee, (await store.getChallengeByNumber(pool, committee, host.num))!);
      assert.equal(hostDetail.solutions[0]!.waiting!.daysOver, 6, "a solution's waiting time for a reviewer");

      // ── Board: targetDays for reviewers ──
      const cardFor = async (who: typeof author) =>
        (await getImplementationBoard(pool, who, { involving: false, following: false })).columns.flatMap((c) => c.cards).find((c) => c.number === created.solution.number);
      assert.equal((await cardFor(committee))!.targetDays, 14);
      assert.equal((await cardFor(member))!.targetDays, undefined);

      // ── Preview ──
      assert.deepEqual(await queueStuckReportPreview(pool, nsAdmin, { transportAvailable: false }), { status: "no_email_transport" });
      assert.deepEqual(await queueStuckReportPreview(pool, member, { transportAvailable: true }), { status: "empty" });
      assert.deepEqual(await queueStuckReportPreview(pool, nsAdmin, { transportAvailable: true }), { status: "queued", count: 2 });
      const { rows: queued } = await pool.query<{ payload: { preview?: boolean } }>(`select payload from notification_outbox where user_id = $1 and type = $2`, [
        nsAdmin.userId,
        STUCK_REPORT_OUTBOX_TYPE,
      ]);
      assert.deepEqual(queued.map((r) => r.payload), [{ preview: true }]);
      await pool.query(`update users set email_notifications_enabled = false where id = $1`, [nsAdmin.userId]);
      assert.deepEqual(await queueStuckReportPreview(pool, nsAdmin, { transportAvailable: true }), { status: "email_off" });

      // ── Profile: the preference shows for candidates while the switch is on ──
      assert.deepEqual(await profile.getStuckItemsPreference(pool, committee), { stuckItems: true, stuckItemsAvailable: true });
      assert.deepEqual(await profile.getStuckItemsPreference(pool, assignee), { stuckItems: true, stuckItemsAvailable: true }, "the assignee of an open challenge");
      assert.equal((await profile.getStuckItemsPreference(pool, member)).stuckItemsAvailable, false);
      await profile.setStuckItemsPreference(pool, committee.userId, false);
      assert.equal((await profile.getStuckItemsPreference(pool, committee)).stuckItems, false);
      await settings.setStuckReportEnabled(pool, false, platform.userId, { transportAvailable: true });
      assert.deepEqual(await profile.getStuckItemsPreference(pool, committee), { stuckItems: false, stuckItemsAvailable: false }, "kept while hidden");
    } finally {
      await pool.end();
    }
  },
);
