// Live-DB integration test (gated) for impact tracking (INNOBOX_SPEC.md §48): who may record, edit
// and clear; the stale-copy refusal and the no-op save; the audit rows; a record that survives a
// move out of `implemented` but stops counting; the once-only ask (event 31) and the coalesced
// change notice (event 32) with its recipients; the per-viewer totals on Home and both profiles;
// the board card, the triage export and the MCP tools; and the switch and the currency.
// Self-skips when DATABASE_URL is unset. Mirrors implementation-board/store.dbtest.ts.
import { test } from "node:test";
import assert from "node:assert/strict";

const url = process.env.DATABASE_URL;

test(
  "§48 impact tracking: record, edit, clear, count, notify and show — per caller",
  { skip: url ? false : "DATABASE_URL not set — live-DB suite self-skips" },
  async () => {
    const { Pool } = await import("pg");
    const { randomUUID } = await import("node:crypto");
    const { buildRoleSet, DEFAULT_MCP_SETTINGS } = await import("@innobox/shared");
    const store = await import("../challenges/store");
    const { getSolutionByNumber } = await import("./store");
    const { recordImpact, clearImpact, impactAccess } = await import("./impact");
    const { getDashboard } = await import("../dashboard/store");
    const { getOwnProfile, getPublicProfile } = await import("../profile/store");
    const { getImplementationBoard } = await import("../implementation-board/store");
    const { exportTriageCsv } = await import("../admin/triage/store");
    const { setImpactEnabled, setImpactCurrency } = await import("../admin/settings/store");
    const { notifyImpactAsked, notifyImpactChanged } = await import("../../../lib/notify-events");
    const { findTool, runTool } = await import("../../../lib/mcp/tools");

    const pool = new Pool({ connectionString: url });
    type V = { userId: string; roles: ReturnType<typeof buildRoleSet> };
    let platformId: string | null = null;
    try {
      const stamp = randomUUID().slice(0, 8);
      const { rows: globalRows } = await pool.query<{ id: string }>(`select id from namespaces where slug = 'global'`);
      const opts = { globalNamespaceId: globalRows[0]!.id };
      const { rows: nsRows } = await pool.query<{ id: string }>(`insert into namespaces (slug, display_name) values ($1, $2) returning id`, [
        `dbtest-imp-${stamp}`,
        `Dbtest Impact ${stamp}`,
      ]);
      const nsId = nsRows[0]!.id;
      const roles = new Map<string, V["roles"]>();
      const viewer = async (label: string, grants: { role: string; namespaceId: string | null }[]): Promise<V> => {
        const { rows } = await pool.query<{ id: string }>(`insert into users (external_id, user_name, display_name) values ($1, $2, $3) returning id`, [
          `dbtest-imp-${label}-${stamp}`,
          `dbtest-imp-${label}-${stamp}@example.test`,
          `Dbtest Impact ${label}`,
        ]);
        const r = buildRoleSet(grants as never, opts);
        roles.set(rows[0]!.id, r);
        return { userId: rows[0]!.id, roles: r };
      };
      const member = [{ role: "member", namespaceId: nsId }];
      const author = await viewer("author", member);
      const coauthor = await viewer("coauthor", member);
      const assignee = await viewer("assignee", member);
      const bystander = await viewer("bystander", member);
      const committee = await viewer("committee", [{ role: "committee", namespaceId: nsId }]);
      const nsAdmin = await viewer("nsadmin", [{ role: "namespace_admin", namespaceId: nsId }]);
      const platform = await viewer("platform", [{ role: "platform_admin", namespaceId: null }]);
      const outsider = await viewer("outsider", []);
      platformId = platform.userId;
      // Event 32 resolves the namespace's admins from role_mappings: give nsAdmin a real mapping.
      const groupExt = `dbtest-imp-admins-${stamp}`;
      const { rows: grp } = await pool.query<{ id: string }>(`insert into groups (external_id, display_name) values ($1, $1) returning id`, [groupExt]);
      await pool.query(`insert into group_members (group_id, user_id) values ($1, $2)`, [grp[0]!.id, nsAdmin.userId]);
      await pool.query(`insert into role_mappings (group_external_id, role, namespace_id) values ($1, 'namespace_admin', $2)`, [groupExt, nsId]);
      const resolveRoles = async (id: string) => roles.get(id) ?? buildRoleSet([], opts);
      const notifyCtx = (actor: V) => ({ pool, actorId: actor.userId, resolveRoles });

      await setImpactEnabled(pool, true, platform.userId);
      await setImpactCurrency(pool, "EUR", platform.userId);

      const internal = (await store.listActiveImpactAreas(pool)).find((a) => a.name === "Internal")!;
      const mk = async (title: string, o: { visibility?: "org" | "namespace"; anonymous?: boolean } = {}) => {
        const created = await store.createChallenge(pool, bystander, {
          impactAreaId: internal.id,
          namespaceId: nsId,
          title: `${title} ${stamp}`,
          description: "Body",
          clientName: null,
          visibility: o.visibility ?? "org",
          isAnonymous: false,
        });
        assert.equal(created.status, "ok");
        if (created.status !== "ok") throw new Error("fixture");
        const chNum = created.challenge.number.replace("CH-", "");
        assert.equal((await store.setChallengeStatus(pool, platform, chNum, "valid")).status, "ok");
        await pool.query(`update challenges set assignee_id = $2 where id = $1`, [created.challenge.id, assignee.userId]);
        const sol = await store.createSolution(pool, author, chNum, { description: "A way", costVsBenefits: null, isAnonymous: o.anonymous ?? false });
        assert.equal(sol.status, "ok");
        if (sol.status !== "ok") throw new Error("fixture");
        const num = sol.solution.number.replace("SOL-", "");
        const { rows } = await pool.query<{ id: string }>(`select id from solutions where number = $1`, [num]);
        return { chNum, num, number: sol.solution.number, id: rows[0]!.id };
      };
      const move = (num: string, to: string) => store.setSolutionStatus(pool, platform, num, to);
      const figures = (hours: number | null, cost: number | null = null, revenue: number | null = null, note: string | null = null) => ({
        hoursSavedPerYear: hours,
        costAvoidedPerYear: cost,
        revenuePerYear: revenue,
        note,
      });
      const seen = async (who: V, num: string) => (await getSolutionByNumber(pool, who, num))?.solution as
        | { impact?: { hoursSavedPerYear: number | null; currency: string; updatedAt: string; note: string | null }; canRecordImpact?: boolean; canClearImpact?: boolean; impactCurrency?: string }
        | undefined;
      const audits = async (id: string) =>
        (await pool.query<{ action: string; actor_user_id: string }>(`select action, actor_user_id from audit_log where target_id = $1 and action like 'solution.impact_%' order by id`, [id])).rows;
      const notes = async (type: string, solutionId: string) =>
        (
          await pool.query<{ user_id: string; payload: { message: string } }>(
            `select user_id, payload from notifications where type = $1 and read_at is null and payload->>'parentId' = $2`,
            [type, solutionId],
          )
        ).rows;
      const ids = (rows: { user_id: string }[]) => rows.map((r) => r.user_id).sort();
      const totalsOf = async (who: V) => (await getDashboard(pool, who)).impact ?? { hoursSavedPerYear: 0, costAvoidedPerYear: 0, revenuePerYear: 0, solutionCount: 0, currency: "EUR" };

      const main = await mk("Main");
      await pool.query(`insert into solution_authors (solution_id, user_id, added_at, added_by) values ($1, $2, clock_timestamp(), $3)`, [main.id, coauthor.userId, author.userId]);

      // ── Before `implemented`: no recording, no prompt ──
      assert.equal((await move(main.num, "valid")).status, "ok");
      assert.equal((await recordImpact(pool, author, main.num, figures(10), null)).status, "not_implemented");
      assert.equal((await seen(author, main.num))!.canRecordImpact, false);
      assert.equal((await seen(author, main.num))!.impact, undefined);

      // ── Entering `implemented` asks once: the assignee and the team, never the actor ──
      const before = await totalsOf(bystander);
      const implemented = await move(main.num, "implemented");
      assert.equal(implemented.status, "ok");
      if (implemented.status !== "ok") throw new Error("fixture");
      assert.equal(implemented.askImpact, true);
      await notifyImpactAsked(notifyCtx(platform), main.id);
      assert.deepEqual(ids(await notes("impact_asked", main.id)), [assignee.userId, author.userId, coauthor.userId].sort());
      assert.equal((await move(main.num, "in_implementation")).status, "ok");
      const again = await move(main.num, "implemented");
      assert.equal(again.status, "ok");
      if (again.status === "ok") assert.equal(again.askImpact, false, "asked once per solution, ever");

      // ── Who may record: the 404 and the 403 come before any body is looked at ──
      assert.equal(await impactAccess(pool, bystander, main.num), "forbidden");
      assert.equal(await impactAccess(pool, committee, main.num), "forbidden");
      assert.equal(await impactAccess(pool, author, "999999999"), "not_found");
      assert.equal((await recordImpact(pool, bystander, main.num, figures(10), null)).status, "forbidden");
      assert.equal((await recordImpact(pool, committee, main.num, figures(10), null)).status, "forbidden", "a committee member as such may not record");
      for (const who of [author, coauthor, assignee, nsAdmin, platform]) assert.equal((await seen(who, main.num))!.canRecordImpact, true);
      assert.equal((await seen(author, main.num))!.impactCurrency, "EUR", "the form's currency, before any record");
      assert.equal((await seen(bystander, main.num))!.canRecordImpact, false);
      assert.equal((await seen(bystander, main.num))!.impactCurrency, undefined);

      // ── The five callers: a first recording, then each edit replaces it ──
      const first = await recordImpact(pool, author, main.num, figures(100, 2000, null, "From the pilot"), null);
      assert.equal(first.status, "ok");
      if (first.status !== "ok") throw new Error("fixture");
      assert.equal(first.change, "recorded");
      assert.deepEqual({ ...first.impact, updatedAt: null }, { hoursSavedPerYear: 100, costAvoidedPerYear: 2000, revenuePerYear: null, note: "From the pilot", currency: "EUR", updatedAt: null });
      assert.equal((await recordImpact(pool, coauthor, main.num, figures(1), null)).status, "stale", "a first recording that finds a record");
      assert.equal((await recordImpact(pool, coauthor, main.num, figures(1), "2020-01-01T00:00:00.000Z")).status, "stale", "a stale copy");
      let base = first.impact.updatedAt;
      for (const [who, hours] of [[coauthor, 200], [assignee, 300], [nsAdmin, 400], [platform, 500]] as const) {
        const edit = await recordImpact(pool, who, main.num, figures(hours, 2000), base);
        assert.equal(edit.status, "ok");
        if (edit.status !== "ok") throw new Error("fixture");
        assert.equal(edit.change, "changed");
        base = edit.impact.updatedAt;
      }
      const noop = await recordImpact(pool, author, main.num, figures(500, 2000), base);
      assert.equal(noop.status === "ok" && noop.change, "unchanged", "a save that changes nothing");
      assert.deepEqual((await audits(main.id)).map((a) => a.action), ["solution.impact_recorded", ...Array(4).fill("solution.impact_changed")], "the no-op wrote no audit row");
      assert.equal((await audits(main.id))[0]!.actor_user_id, author.userId, "the audit row is the only place the recorder is named");
      const shown = (await seen(bystander, main.num))!.impact!;
      assert.equal(shown.hoursSavedPerYear, 500);
      assert.equal(shown.updatedAt, base);
      assert.equal("recordedBy" in shown || "updatedBy" in shown, false, "no person on the record");
      const { rows: stored } = await pool.query(`select * from solution_impacts where solution_id = $1`, [main.id]);
      assert.deepEqual(Object.keys(stored[0]!).sort(), ["cost_avoided_per_year", "created_at", "hours_saved_per_year", "note", "revenue_per_year", "solution_id", "updated_at"]);

      // ── Event 32: the assignee and the namespace's own admins — coalesced, naming nobody ──
      await notifyImpactChanged(notifyCtx(author), main.id, "recorded");
      await notifyImpactChanged(notifyCtx(author), main.id, "changed");
      const changed = await notes("impact_changed", main.id);
      assert.deepEqual(ids(changed), [assignee.userId, nsAdmin.userId].sort(), "not the actor, the authors or a platform admin as such");
      for (const n of changed) {
        assert.equal(n.payload.message, `The impact of ${main.number} was changed.`, "one row per solution, the latest line");
        assert.ok(!n.payload.message.includes("Dbtest Impact"), "names nobody");
      }
      await pool.query(`update notifications set read_at = now() where type = 'impact_changed' and payload->>'parentId' = $1`, [main.id]);
      await notifyImpactChanged(notifyCtx(assignee), main.id, "changed");
      assert.deepEqual(ids(await notes("impact_changed", main.id)), [nsAdmin.userId], "the actor is never told");

      // ── Home: per viewer, and only what counts ──
      const after = await totalsOf(bystander);
      assert.equal(after.hoursSavedPerYear - before.hoursSavedPerYear, 500);
      assert.equal(after.costAvoidedPerYear - before.costAvoidedPerYear, 2000);
      assert.equal(after.solutionCount - before.solutionCount, 1);

      const restricted = await mk("Restricted", { visibility: "namespace" });
      const outsiderBefore = await totalsOf(outsider);
      const insiderBefore = await totalsOf(bystander);
      assert.equal((await move(restricted.num, "implemented")).status, "ok");
      assert.equal((await recordImpact(pool, outsider, restricted.num, figures(7), null)).status, "not_found", "invisible reads as missing");
      assert.equal(await impactAccess(pool, outsider, restricted.num), "not_found");
      assert.equal((await recordImpact(pool, author, restricted.num, figures(70, null, 900), null)).status, "ok");
      assert.deepEqual(await totalsOf(outsider), outsiderBefore, "a restricted challenge's impact never reaches an outsider's totals");
      assert.equal((await totalsOf(bystander)).revenuePerYear - insiderBefore.revenuePerYear, 900);

      const anon = await mk("Anonymous", { anonymous: true });
      assert.equal((await move(anon.num, "implemented")).status, "ok");
      assert.equal((await recordImpact(pool, author, anon.num, figures(9), null)).status, "ok", "an anonymous author records their own solution's impact");

      // ── Profiles: the owner's view counts everything; the public one neither anonymous nor restricted ──
      const own = (await getOwnProfile(pool, author))!.impact!;
      assert.deepEqual(own, { hoursSavedPerYear: 579, costAvoidedPerYear: 2000, revenuePerYear: 900, solutionCount: 3, currency: "EUR" });
      assert.deepEqual((await getPublicProfile(pool, author.userId))!.impact, { hoursSavedPerYear: 500, costAvoidedPerYear: 2000, revenuePerYear: 0, solutionCount: 1, currency: "EUR" });
      assert.equal((await getPublicProfile(pool, coauthor.userId))!.impact!.hoursSavedPerYear, 500, "full credit to each co-author");
      assert.equal((await getPublicProfile(pool, bystander.userId))!.impact, undefined, "nothing counts: no section");

      // ── The board card and the triage export ──
      const card = async (who: V, number: string) =>
        (await getImplementationBoard(pool, who, { involving: false, following: false } as never)).columns.flatMap((c) => c.cards).find((c) => c.number === number);
      assert.equal((await card(bystander, main.number))!.impact!.hoursSavedPerYear, 500);
      assert.equal((await card(bystander, main.number))!.canRecordImpact, false);
      assert.equal((await card(assignee, main.number))!.canRecordImpact, true);
      const exported = await exportTriageCsv(pool, nsAdmin, { namespaceId: nsId } as never);
      assert.equal(exported.impactCurrency, "EUR");
      const exportRow = (rows: typeof exported.rows, chNum: string) => rows.find((r) => r.number.replace(/\D/g, "") === chNum)!;
      assert.deepEqual(exportRow(exported.rows, main.chNum).impact, { hoursSavedPerYear: 500, costAvoidedPerYear: 2000, revenuePerYear: null });

      // ── MCP: get_solution carries it, record_impact replaces it and never clears ──
      const ctx = (v: V) => ({
        pool,
        viewer: { ...v, orgVisibleOnly: false },
        principal: { userId: v.userId, grantId: randomUUID(), clientRowId: randomUUID(), clientName: `Dbtest Client ${stamp}` },
        settings: { ...DEFAULT_MCP_SETTINGS, enabled: true, restrictedContentEnabled: true },
        baseUrl: "https://innobox.example.com",
        resolveRoles,
      });
      const call = (v: V, name: string, args: Record<string, unknown>) => runTool(findTool(`innobox_${name}`)!, ctx(v) as never, args);
      const got = await call(author, "get_solution", { number: main.num });
      assert.ok(got.ok);
      const gotData = (got as unknown as { data: { impact: { hoursSavedPerYear: number; updatedAt: string }; canRecordImpact: boolean } }).data;
      assert.equal(gotData.impact.hoursSavedPerYear, 500);
      assert.equal(gotData.canRecordImpact, true);
      const viaAgent = await call(author, "record_impact", { number: main.num, hoursSavedPerYear: 600, baseUpdatedAt: gotData.impact.updatedAt });
      assert.ok(viaAgent.ok, JSON.stringify(viaAgent));
      const refusedAgent = await call(bystander, "record_impact", { number: main.num, hoursSavedPerYear: 1 });
      assert.equal(refusedAgent.ok ? 200 : refusedAgent.status, 403);
      const staleAgent = await call(author, "record_impact", { number: main.num, hoursSavedPerYear: 1 });
      assert.equal(staleAgent.ok ? 200 : staleAgent.status, 409, "an edit without the current updatedAt");
      const noFigure = await call(author, "record_impact", { number: main.num, note: "words" });
      assert.equal(noFigure.ok ? 200 : noFigure.status, 422);
      assert.equal((await seen(author, main.num))!.impact!.hoursSavedPerYear, 600);

      // ── Clearing: admins only ──
      assert.equal((await clearImpact(pool, author, anon.num)).status, "forbidden");
      assert.equal((await clearImpact(pool, assignee, anon.num)).status, "forbidden");
      assert.equal((await seen(author, anon.num))!.canClearImpact, false);
      assert.equal((await seen(nsAdmin, anon.num))!.canClearImpact, true);
      assert.equal((await clearImpact(pool, nsAdmin, anon.num)).status, "ok");
      assert.equal((await clearImpact(pool, nsAdmin, anon.num)).status, "no_record");
      assert.equal((await audits(anon.id)).at(-1)!.action, "solution.impact_cleared");
      assert.equal((await seen(author, anon.num))!.impact, undefined);

      // ── Leaving `implemented`: the record is kept, read-only, and stops counting ──
      const counted = await totalsOf(bystander);
      assert.equal((await move(main.num, "in_implementation")).status, "ok");
      const kept = (await seen(author, main.num))!;
      assert.equal(kept.impact!.hoursSavedPerYear, 600, "the record survives the move");
      assert.equal(kept.canRecordImpact, false);
      assert.equal((await seen(platform, main.num))!.canClearImpact, false);
      assert.equal((await recordImpact(pool, platform, main.num, figures(1), kept.impact!.updatedAt)).status, "not_implemented");
      assert.equal((await clearImpact(pool, platform, main.num)).status, "not_implemented");
      assert.equal(counted.hoursSavedPerYear - (await totalsOf(bystander)).hoursSavedPerYear, 600);
      assert.equal((await card(bystander, main.number))!.impact, undefined, "not on a card outside Implemented");
      assert.equal(exportRow((await exportTriageCsv(pool, nsAdmin, { namespaceId: nsId } as never)).rows, main.chNum).impact, null);
      const back = await move(main.num, "implemented");
      assert.equal(back.status === "ok" && back.askImpact, false, "a recorded solution is not asked");
      assert.equal((await totalsOf(bystander)).hoursSavedPerYear, counted.hoursSavedPerYear, "it counts again");

      // ── The currency relabels and converts nothing ──
      await setImpactCurrency(pool, "USD", platform.userId);
      assert.equal((await seen(bystander, main.num))!.impact!.currency, "USD");
      assert.equal((await seen(bystander, main.num))!.impact!.hoursSavedPerYear, 600);
      assert.equal((await totalsOf(bystander)).currency, "USD");
      assert.equal((await exportTriageCsv(pool, nsAdmin, { namespaceId: nsId } as never)).impactCurrency, "USD");
      await setImpactCurrency(pool, "EUR", platform.userId);

      // ── The switch off: every surface is gone, the routes read as missing, the records are kept ──
      await setImpactEnabled(pool, false, platform.userId);
      const off = (await seen(author, main.num))!;
      assert.equal("impact" in off || "canRecordImpact" in off || "canClearImpact" in off || "impactCurrency" in off, false, "the fields are absent");
      assert.equal(await impactAccess(pool, author, main.num), "not_found");
      assert.equal((await recordImpact(pool, author, main.num, figures(1), null)).status, "not_found");
      assert.equal((await clearImpact(pool, platform, main.num)).status, "not_found");
      assert.equal((await getDashboard(pool, bystander)).impact, undefined);
      assert.equal((await getOwnProfile(pool, author))!.impact, undefined);
      assert.equal((await getPublicProfile(pool, author.userId))!.impact, undefined);
      const offCard = (await card(assignee, main.number))!;
      assert.equal("impact" in offCard || "canRecordImpact" in offCard, false);
      const offExport = await exportTriageCsv(pool, nsAdmin, { namespaceId: nsId } as never);
      assert.equal(offExport.impactCurrency, null);
      assert.equal(exportRow(offExport.rows, main.chNum).impact, undefined);
      const offTool = await call(author, "record_impact", { number: main.num, hoursSavedPerYear: 1 });
      assert.equal(offTool.ok ? 200 : offTool.status, 404);
      const offGet = await call(author, "get_solution", { number: main.num });
      assert.ok(offGet.ok && !("impact" in offGet.data) && !("canRecordImpact" in offGet.data));
      const offSol = await mk("Off");
      const offMove = await move(offSol.num, "implemented");
      assert.equal(offMove.status === "ok" && offMove.askImpact, false, "nobody is asked while the switch is off");
      await setImpactEnabled(pool, true, platform.userId);
      assert.equal((await seen(author, main.num))!.impact!.hoursSavedPerYear, 600, "the record was kept");
    } finally {
      if (platformId) {
        await pool.query(`update platform_settings set value = 'true'::jsonb where key = 'impact_enabled'`);
        await pool.query(`update platform_settings set value = '"EUR"'::jsonb where key = 'impact_currency'`);
      }
      await pool.end();
    }
  },
);
