// Live-DB integration test (gated) for the §41 v0.36 revision (INNOBOX_SPEC.md §41.10):
//   • the authors' count: an empty estimate counts one per member of the team — on the detail, in the
//     gallery, in the triage queue and through get_challenge; a member added raises it, a leave lowers
//     it, a given estimate is unmoved; a duplicate's authors' mark carries the team's size (§42.4);
//   • the People sort: one mark of 1,000 above three marks of 1 by reach, below them by people; ties
//     by reach then newest; paging; the export follows it with People after Reach;
//   • removal by an admin (§41.11): the row, the numbers, one `affected.moderated` row, one event-33
//     inbox row and no outbox row; nothing for the authors; the follow stays; a re-mark is no first
//     mark; works on a closed challenge; who may (403 for everyone else), 404, 409 trashed, 409 own,
//     422 reason, 409 stale; two admins at once; the silent drops; the copied twin; read on opening;
//     `canModerateAffected` per viewer; the §10.3 cascade.
// Self-skips when DATABASE_URL is unset.
import { test } from "node:test";
import assert from "node:assert/strict";

const url = process.env.DATABASE_URL;

test(
  "affects me too, v0.36: the authors' count, the People sort, removal by an admin",
  { skip: url ? false : "DATABASE_URL not set — live-DB suite self-skips" },
  async () => {
    const { Pool } = await import("pg");
    const { randomUUID } = await import("node:crypto");
    const { buildRoleSet, AFFECTED_MESSAGES } = await import("@innobox/shared");
    const store = await import("./store");
    const aff = await import("./affected");
    const dup = await import("./duplicates");
    const { deleteChallenge } = await import("./delete");
    const { trashChallenge } = await import("./trash");
    const { scrubUser } = await import("../users/store");
    const { listTriageQueue, exportTriageCsv } = await import("../admin/triage/store");
    const { notifyAffectedRemoved } = await import("../../../lib/notify-events");
    const { markCommentNotificationsReadForChallenge } = await import("../../../lib/notify");
    const { autoFollow } = await import("../follows/store");
    const { findTool, runTool } = await import("../../../lib/mcp/tools");
    const { DEFAULT_MCP_SETTINGS } = await import("@innobox/shared");

    const pool = new Pool({ connectionString: url });
    try {
      const stamp = randomUUID().slice(0, 8);
      const { rows: g } = await pool.query<{ id: string }>(`select id from namespaces where slug = 'global'`);
      const globalId = g[0]!.id;
      const mkNs = async (label: string) =>
        (
          await pool.query<{ id: string }>(`insert into namespaces (slug, display_name) values ($1, $2) returning id`, [
            `dbtest-affmod-${label}-${stamp}`,
            `Dbtest Affmod ${label}`,
          ])
        ).rows[0]!.id;
      const nsId = await mkNs("main");
      const otherNsId = await mkNs("other");
      type Roles = ReturnType<typeof buildRoleSet>;
      const rolesOf = new Map<string, Roles>();
      const roles = (role: "member" | "committee" | "namespace_admin", ns: string, extra: { board?: boolean } = {}) =>
        buildRoleSet([{ role, namespaceId: ns }], { globalNamespaceId: globalId, innovationBoardMember: extra.board === true });
      const mkUser = async (label: string, r: Roles = roles("member", nsId)) => {
        const id = (
          await pool.query<{ id: string }>(`insert into users (external_id, user_name, display_name) values ($1, $2, $3) returning id`, [
            `dbtest-affmod-${label}-${stamp}`,
            `dbtest-affmod-${label}-${stamp}@example.test`,
            `Dbtest affmod ${label} ${stamp}`,
          ])
        ).rows[0]!.id;
        rolesOf.set(id, r);
        return { userId: id, roles: r };
      };
      const resolveRoles = Object.assign(async (id: string) => rolesOf.get(id) ?? roles("member", globalId), {});
      const resolveMany = async (ids: readonly string[]) => new Map(await Promise.all(ids.map(async (id) => [id, await resolveRoles(id)] as const)));
      const ctx = (actorId: string | null) => ({ pool, actorId, resolveRoles });
      const storage = { deleteObject: async () => {}, abortMultipartUpload: async () => {} };

      const author = await mkUser("author");
      const co1 = await mkUser("co1");
      const co2 = await mkUser("co2");
      const ana = await mkUser("ana");
      const bob = await mkUser("bob");
      const cy = await mkUser("cy");
      const dee = await mkUser("dee");
      const eve = await mkUser("eve");
      const nsAdmin = await mkUser("nsadmin", roles("namespace_admin", nsId));
      const nsAdmin2 = await mkUser("nsadmin2", roles("namespace_admin", nsId));
      const otherAdmin = await mkUser("otheradmin", roles("namespace_admin", otherNsId));
      const committee = await mkUser("committee", roles("committee", nsId));
      const assignee = await mkUser("assignee");
      const board = await mkUser("board", roles("member", nsId, { board: true }));
      const outsider = await mkUser("outsider", roles("member", otherNsId));
      const platform = await mkUser("platform", buildRoleSet([{ role: "platform_admin", namespaceId: null }], { globalNamespaceId: globalId }));
      const internal = (await store.listActiveImpactAreas(pool)).find((a) => a.name === "Internal")!;

      const newChallenge = async (
        title: string,
        opts: { visibility?: "org" | "namespace"; status?: string | null; estimate?: number | null; coAuthors?: string[]; by?: typeof author } = {},
      ) => {
        const r = await store.createChallenge(pool, opts.by ?? author, {
          impactAreaId: internal.id,
          namespaceId: nsId,
          title: `${title} ${stamp}`,
          description: `About ${title} ${stamp}`,
          clientName: null,
          visibility: opts.visibility ?? "org",
          isAnonymous: false,
          affectedEstimate: opts.estimate ?? null,
          ...(opts.coAuthors ? { coAuthors: { ids: opts.coAuthors, resolveRoles } } : {}),
        });
        if (r.status !== "ok") throw new Error(`create failed: ${r.status}`);
        const num = r.challenge.number.replace("CH-", "");
        const status = opts.status === undefined ? "in_review" : opts.status;
        if (status) assert.equal((await store.setChallengeStatus(pool, nsAdmin, num, status)).status, "ok");
        return { id: r.challenge.id, num };
      };
      const reachOn = async (viewer: typeof ana, num: string) => (await store.getChallengeByNumber(pool, viewer, num))!.reach;
      const markRow = async (challengeId: string, userId: string) =>
        (
          await pool.query<{ headcount: number; removed: boolean }>(
            `select headcount, removed_at is not null as removed from challenge_affected where challenge_id = $1 and user_id = $2`,
            [challengeId, userId],
          )
        ).rows;
      const moderated = async (challengeId: string) =>
        (
          await pool.query<{ actor_user_id: string; before: Record<string, unknown>; after: Record<string, unknown> }>(
            `select actor_user_id, before, after from audit_log where target_id = $1 and action = 'affected.moderated' order by id`,
            [challengeId],
          )
        ).rows;
      const removedNotices = async (userId: string, challengeId: string) =>
        (
          await pool.query<{ id: string; payload: Record<string, unknown>; read: boolean }>(
            `select id, payload, read_at is not null as read from notifications where user_id = $1 and type = 'affected_removed' and challenge_id = $2 order by id`,
            [userId, challengeId],
          )
        ).rows;
      const removedOutbox = async (challengeId: string) =>
        (await pool.query(`select 1 from notification_outbox where type = 'affected_removed' and payload->>'parentId' = $1`, [challengeId])).rowCount;
      const mcpCtx = (v: typeof ana) => ({
        pool,
        viewer: { ...v, orgVisibleOnly: false },
        principal: { userId: v.userId, grantId: randomUUID(), clientRowId: randomUUID(), clientName: `Dbtest ${stamp}` },
        settings: { ...DEFAULT_MCP_SETTINGS, enabled: true, restrictedContentEnabled: true },
        baseUrl: "https://innobox.example.com",
        resolveRoles,
      });
      const callTool = async (v: typeof ana, name: string, args: Record<string, unknown>) => {
        const tool = findTool(`innobox_${name}`);
        assert.ok(tool, name);
        const r = await runTool(tool!, mcpCtx(v) as never, args);
        assert.ok(r.ok, r.ok ? "" : `${r.status} ${r.message}`);
        return (r as { ok: true; data: Record<string, unknown> }).data;
      };
      const remove = (admin: typeof ana, num: string, markerId: string, body: { reason?: unknown; headcount?: unknown }) =>
        aff.moderateAffected(pool, admin, num, markerId, { reason: body.reason, headcount: body.headcount });

      // ── The authors' count (§41.2, §41.4) ───────────────────────────────────────────────
      const team = await newChallenge("Team", { coAuthors: [co1.userId, co2.userId] });
      assert.equal(await reachOn(ana, team.num), 3, "an empty estimate counts a team of three as 3");
      const teamDetail = await store.getChallengeByNumber(pool, ana, team.num);
      assert.equal((await aff.affectedDetailFields(pool, ana, teamDetail!)).reach, 3, "the block and the SQL agree");
      const gallery = await store.listChallenges(pool, ana, { tab: "open", sort: "newest", namespaceId: nsId });
      assert.equal(gallery.find((c) => c.number === `CH-${team.num}`)?.reach, 3, "the gallery");
      const queue = await listTriageQueue(pool, nsAdmin, { namespaceId: nsId });
      assert.equal(queue.rows.find((r) => r.number === `CH-${team.num}`)?.reach, 3, "the triage queue");
      assert.equal((await callTool(ana, "get_challenge", { number: `CH-${team.num}` })).reach, 3, "get_challenge");
      // A member added raises it; a leave lowers it.
      assert.equal((await store.changeTeam(pool, author, "challenge", team.num, { op: "add", userId: dee.userId }, resolveRoles)).status, "ok");
      assert.equal(await reachOn(ana, team.num), 4);
      assert.equal((await store.changeTeam(pool, co2, "challenge", team.num, { op: "remove", userId: co2.userId }, resolveRoles)).status, "ok");
      assert.equal(await reachOn(ana, team.num), 3);
      // A marker who joins loses the mark and counts as a member instead.
      assert.equal((await aff.setAffected(pool, eve, team.num, 4)).status, "ok");
      assert.equal(await reachOn(ana, team.num), 7);
      assert.equal((await store.changeTeam(pool, author, "challenge", team.num, { op: "add", userId: eve.userId }, resolveRoles)).status, "ok");
      assert.deepEqual(await markRow(team.id, eve.userId), [{ headcount: 4, removed: true }]);
      assert.equal(await reachOn(ana, team.num), 4, "eve counts once, as an author");
      // A given estimate is unmoved by the team's size.
      const estimated = await newChallenge("Estimated team", { estimate: 30, coAuthors: [co1.userId] });
      assert.equal(await reachOn(ana, estimated.num), 30);
      assert.equal((await store.changeTeam(pool, author, "challenge", estimated.num, { op: "add", userId: co2.userId }, resolveRoles)).status, "ok");
      assert.equal(await reachOn(ana, estimated.num), 30);

      // A duplicate's authors' mark carries the team's size while its estimate is empty (§42.4).
      const original = await newChallenge("Original", { by: cy });
      const dupTeam = await newChallenge("Duplicate team", { coAuthors: [co1.userId, co2.userId] });
      const marked = await dup.markDuplicate(pool, nsAdmin, dupTeam.num, { original: `CH-${original.num}`, note: null }, resolveMany);
      assert.equal(marked.status, "ok");
      assert.deepEqual(await markRow(original.id, author.userId), [{ headcount: 3, removed: false }], "the authors' count of a team of three");

      // ── The People sort (§41.5) ─────────────────────────────────────────────────────────
      const sortNs = await mkNs("sort");
      const sortAdmin = await mkUser("sortadmin", roles("namespace_admin", sortNs));
      // The namespace's own admin authors these, so the queue holds this section's four alone.
      const inSort = async (title: string) => {
        const r = await store.createChallenge(pool, sortAdmin, {
          impactAreaId: internal.id,
          namespaceId: sortNs,
          title: `${title} ${stamp}`,
          description: `About ${title} ${stamp}`,
          clientName: null,
          visibility: "org",
          isAnonymous: false,
          affectedEstimate: null,
        });
        if (r.status !== "ok") throw new Error(r.status);
        const num = r.challenge.number.replace("CH-", "");
        assert.equal((await store.setChallengeStatus(pool, sortAdmin, num, "in_review")).status, "ok");
        return { id: r.challenge.id, num };
      };
      const big = await inSort("One big mark");
      const many = await inSort("Three small marks");
      const tieOld = await inSort("Tie older");
      const tieNew = await inSort("Tie newer");
      const hidden = await (async () => {
        const r = await store.createChallenge(pool, author, {
          impactAreaId: internal.id,
          namespaceId: nsId,
          title: `Hidden ${stamp}`,
          description: `About Hidden ${stamp}`,
          clientName: null,
          visibility: "namespace",
          isAnonymous: false,
          affectedEstimate: null,
        });
        if (r.status !== "ok") throw new Error(r.status);
        return r.challenge.number;
      })();
      assert.equal((await aff.setAffected(pool, ana, big.num, 1000)).status, "ok");
      for (const who of [ana, bob, cy]) assert.equal((await aff.setAffected(pool, who, many.num, 1)).status, "ok");
      // The ties: two marks each; tieOld has the larger reach, so it leads tieNew despite being older.
      assert.equal((await aff.setAffected(pool, ana, tieOld.num, 5)).status, "ok");
      assert.equal((await aff.setAffected(pool, bob, tieOld.num, 5)).status, "ok");
      assert.equal((await aff.setAffected(pool, ana, tieNew.num, 1)).status, "ok");
      assert.equal((await aff.setAffected(pool, bob, tieNew.num, 1)).status, "ok");
      const order = async (sort: "widest_reach" | "most_people") => (await listTriageQueue(pool, sortAdmin, { namespaceId: sortNs, sort })).rows.map((r) => r.number);
      const byReach = await order("widest_reach");
      assert.ok(byReach.indexOf(`CH-${big.num}`) < byReach.indexOf(`CH-${many.num}`), "1×1,000 above 3×1 by reach");
      const byPeople = await order("most_people");
      assert.deepEqual(byPeople, [`CH-${many.num}`, `CH-${tieOld.num}`, `CH-${tieNew.num}`, `CH-${big.num}`], "people, then reach, then newest");
      const page2 = await listTriageQueue(pool, sortAdmin, { namespaceId: sortNs, sort: "most_people" }, { page: 2, pageSize: 1 });
      assert.equal(page2.rows[0]!.number, byPeople[1], "the people sort pages");
      const exported = await exportTriageCsv(pool, sortAdmin, { namespaceId: sortNs, sort: "most_people" });
      assert.deepEqual(exported.rows.map((r) => r.number), byPeople, "the export follows it");
      assert.deepEqual(exported.rows.map((r) => r.affectedPeople), [3, 2, 2, 1]);
      // A challenge the admin cannot see never ranks.
      assert.equal(byPeople.includes(hidden), false);
      assert.equal((await listTriageQueue(pool, sortAdmin, { sort: "most_people" })).rows.some((r) => r.number === hidden), false);

      // ── Removal by an admin (§41.11) ────────────────────────────────────────────────────
      const target = await newChallenge("Moderated", { estimate: 10 });
      assert.equal((await store.setChallengeAssignee(pool, nsAdmin, target.num, assignee.userId, resolveRoles)).status, "ok");
      const first = await aff.setAffected(pool, bob, target.num, 1000);
      assert.equal(first.status === "ok" && first.first, true);
      await autoFollow(pool, bob.userId, "challenge", target.id);
      assert.equal((await aff.setAffected(pool, cy, target.num, 2)).status, "ok");
      assert.equal(await reachOn(ana, target.num), 1012);

      // canModerateAffected per viewer.
      const flag = async (viewer: typeof ana) => {
        const d = await store.getChallengeByNumber(pool, viewer, target.num);
        return d ? (await aff.affectedDetailFields(pool, viewer, d)).canModerateAffected : null;
      };
      assert.equal(await flag(nsAdmin), true, "namespace admin of this namespace");
      assert.equal(await flag(platform), true, "platform admin");
      for (const v of [otherAdmin, committee, assignee, board, ana, author]) assert.equal(await flag(v), false);

      // Who may: everyone else gets 403 with nothing written.
      for (const v of [otherAdmin, committee, assignee, board, ana]) {
        assert.equal((await remove(v, target.num, bob.userId, { reason: "no", headcount: 1000 })).status, "forbidden");
      }
      assert.deepEqual(await markRow(target.id, bob.userId), [{ headcount: 1000, removed: false }]);
      // The order of checks: a bad reason is a 422 only for an admin; a hidden challenge is a 404.
      const restricted = await newChallenge("Restricted moderated", { visibility: "namespace" });
      assert.equal((await remove(outsider, restricted.num, bob.userId, { reason: "", headcount: 1 })).status, "not_found");
      assert.equal((await remove(nsAdmin, "999999999", bob.userId, { reason: "x", headcount: 1 })).status, "not_found");
      for (const reason of [undefined, "", "   ", "y".repeat(201), "two\nlines"]) {
        const r = await remove(nsAdmin, target.num, bob.userId, { reason, headcount: 1000 });
        assert.deepEqual(r, { status: "invalid_reason", error: AFFECTED_MESSAGES.invalidReason }, JSON.stringify(reason));
      }
      // The admin's own mark.
      assert.equal((await aff.setAffected(pool, nsAdmin, target.num, 3)).status, "ok");
      assert.equal((await remove(nsAdmin, target.num, nsAdmin.userId, { reason: "mine", headcount: 3 })).status, "own");
      // A stale headcount, or a mark already gone: nothing removed.
      assert.equal((await remove(nsAdmin, target.num, bob.userId, { reason: "inflated", headcount: 999 })).status, "changed");
      assert.equal((await remove(nsAdmin, target.num, dee.userId, { reason: "nobody", headcount: 1 })).status, "changed");
      assert.equal((await remove(nsAdmin, target.num, bob.userId, { reason: "inflated", headcount: "1000" })).status, "changed");
      assert.deepEqual(await markRow(target.id, bob.userId), [{ headcount: 1000, removed: false }]);
      assert.equal((await moderated(target.id)).length, 0);

      // The removal.
      const done = await remove(nsAdmin, target.num, bob.userId, { reason: "  Typo — meant 10  ", headcount: 1000 });
      assert.equal(done.status, "ok");
      if (done.status !== "ok") throw new Error("unreachable");
      assert.equal(done.reason, "Typo — meant 10");
      assert.equal(done.block.reach, 10 + 2 + 3);
      assert.equal(done.block.affectedPeople, 2);
      assert.equal(done.block.affected.some((p) => p.id === bob.userId), false);
      assert.deepEqual(await markRow(target.id, bob.userId), [{ headcount: 1000, removed: true }]);
      assert.deepEqual(
        (await moderated(target.id)).map((a) => [a.actor_user_id, a.before, a.after]),
        [[nsAdmin.userId, { userId: bob.userId, headcount: 1000 }, { reason: "Typo — meant 10" }]],
      );
      assert.equal(await notifyAffectedRemoved(ctx(nsAdmin.userId), target.id, bob.userId, done.reason), true);
      const notices = await removedNotices(bob.userId, target.id);
      assert.equal(notices.length, 1);
      assert.match(String(notices[0]!.payload.message), new RegExp(`^A moderator removed your "affects me too" mark on CH-${target.num} Moderated ${stamp}$`));
      assert.equal(notices[0]!.payload.reason, "Typo — meant 10");
      assert.equal(notices[0]!.payload.detail, '"Typo — meant 10"');
      assert.equal(String(notices[0]!.payload.message).includes("nsadmin"), false, "never names the admin");
      assert.equal(await removedOutbox(target.id), 0, "in-app only");
      assert.equal(
        (await pool.query(`select 1 from notifications where challenge_id = $1 and type = 'affected_removed' and user_id <> $2`, [target.id, bob.userId])).rowCount,
        0,
        "the authors and everyone else get nothing",
      );
      assert.equal(
        (await pool.query(`select 1 from follows where parent_type = 'challenge' and parent_id = $1 and user_id = $2`, [target.id, bob.userId])).rowCount,
        1,
        "the follow stays",
      );
      // Opening the challenge reads it.
      await markCommentNotificationsReadForChallenge(pool, bob.userId, target.id);
      assert.equal((await removedNotices(bob.userId, target.id))[0]!.read, true);
      // A re-mark is an ordinary one: no first mark, so no event 24 and no second follow.
      const remark = await aff.setAffected(pool, bob, target.num, 10);
      assert.equal(remark.status === "ok" && remark.first, false);
      assert.deepEqual(await markRow(target.id, bob.userId), [{ headcount: 10, removed: false }]);

      // Two admins at once: one removal, one audit row.
      const race = await Promise.all([
        remove(nsAdmin, target.num, cy.userId, { reason: "dupe", headcount: 2 }),
        remove(nsAdmin2, target.num, cy.userId, { reason: "dupe", headcount: 2 }),
      ]);
      assert.deepEqual(race.map((r) => r.status).sort(), ["changed", "ok"]);
      assert.equal((await moderated(target.id)).filter((a) => a.before.userId === cy.userId).length, 1);

      // A platform admin outside the namespace may remove; it works on a closed challenge, where the
      // marker cannot mark again.
      const closed = await newChallenge("Closed moderated");
      assert.equal((await aff.setAffected(pool, ana, closed.num, 50)).status, "ok");
      assert.equal((await store.setChallengeStatus(pool, nsAdmin, closed.num, "solved")).status, "ok");
      assert.equal((await remove(platform, closed.num, ana.userId, { reason: "wrong", headcount: 50 })).status, "ok");
      assert.equal((await aff.setAffected(pool, ana, closed.num, 50)).status, "refused");

      // The silent drops: deactivated, erased, or out of sight — no notice, the mark still goes.
      const drops = await newChallenge("Drops", { visibility: "namespace" });
      for (const who of [dee, eve, ana]) assert.equal((await aff.setAffected(pool, who, drops.num, 1)).status, "ok");
      await pool.query(`update users set active = false where id = $1`, [dee.userId]);
      assert.equal((await scrubUser(pool, platform.userId, eve.userId)).status, "ok");
      // Ana leaves the namespace, so the namespace-only challenge is out of her sight.
      rolesOf.set(ana.userId, roles("member", otherNsId));
      for (const who of [dee, eve, ana]) {
        const r = await remove(nsAdmin, drops.num, who.userId, { reason: "cleanup", headcount: 1 });
        assert.equal(r.status, "ok", who.userId);
        if (r.status === "ok") await notifyAffectedRemoved(ctx(nsAdmin.userId), drops.id, who.userId, r.reason);
        assert.equal((await removedNotices(who.userId, drops.id)).length, 0, "no notice");
        assert.equal((await markRow(drops.id, who.userId))[0]!.removed, true, "the mark went");
      }
      rolesOf.set(ana.userId, roles("member", nsId));

      // A copied mark on an original stays when its twin on the duplicate is removed.
      const orig2 = await newChallenge("Original two", { by: cy });
      const dup2 = await newChallenge("Duplicate two");
      assert.equal((await aff.setAffected(pool, bob, dup2.num, 6)).status, "ok");
      assert.equal((await dup.markDuplicate(pool, nsAdmin, dup2.num, { original: `CH-${orig2.num}`, note: null }, resolveMany)).status, "ok");
      assert.deepEqual(await markRow(orig2.id, bob.userId), [{ headcount: 6, removed: false }], "copied");
      assert.equal((await remove(nsAdmin, dup2.num, bob.userId, { reason: "dupe", headcount: 6 })).status, "ok");
      assert.deepEqual(await markRow(orig2.id, bob.userId), [{ headcount: 6, removed: false }], "the copy stays");

      // Trashed: 409, and the flag is off.
      const trashed = await newChallenge("Trashed moderated");
      assert.equal((await aff.setAffected(pool, bob, trashed.num, 2)).status, "ok");
      assert.equal((await trashChallenge({ pool, storage } as never, platform, trashed.num, "dbtest")).status, "ok");
      assert.equal((await remove(platform, trashed.num, bob.userId, { reason: "x", headcount: 2 })).status, "trashed");
      const trashedDetail = await store.getChallengeByNumber(pool, platform, trashed.num);
      assert.equal((await aff.affectedDetailFields(pool, platform, trashedDetail!)).canModerateAffected, false, "never in the trash");

      // The §10.3 cascade removes the event-33 rows with the challenge.
      assert.equal((await deleteChallenge({ pool, storage } as never, platform, target.num, "dbtest cleanup")).status, "ok");
      assert.equal((await pool.query(`select 1 from notifications where challenge_id = $1`, [target.id])).rowCount, 0);
    } finally {
      await pool.end();
    }
  },
);
