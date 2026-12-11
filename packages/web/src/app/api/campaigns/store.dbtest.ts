// Live-DB integration test (gated) for §50 campaigns (INNOBOX_SPEC.md §50.13), the store layer:
//   • create / change / end / delete with RBAC — a platform admin, a namespace admin, a `global`
//     namespace admin and a member — audited; an archived namespace refused;
//   • the running cap — three overlapping organization-wide runs, then a fourth refused; a second
//     run in a namespace refused; two saves at once take one place;
//   • a scheduled campaign is invisible to its audience (no detail, no list row, no follow);
//   • a namespace campaign is invisible to a non-member, and its chip is null for them on an
//     `org`-visible challenge;
//   • the author's pick on submit — a running campaign, and the refusals for a closed, a scheduled, a
//     hidden, an unknown and another namespace's one; the change in the edit window (diffed,
//     edited_at stamped) and the refusal once the campaign has closed;
//   • the admins' curation — RBAC, no edited_at / updated_at, audited, the late add inside the run
//     and refused outside it, a scheduled campaign refused;
//   • delete refused while a trashed challenge is in the campaign; follows removed on delete;
//   • archiving a namespace ends its running campaign and deletes its scheduled one;
//   • Home's banners: at most three, in order, never a hidden one; a count that never includes a
//     challenge the viewer cannot see;
//   • the funnel for two viewers with different access, and the viewer-independent top
//     contributors (never an anonymous challenge).
// Self-skips when DATABASE_URL is unset.
import { test } from "node:test";
import assert from "node:assert/strict";

const url = process.env.DATABASE_URL;

test(
  "campaigns: RBAC, the cap, visibility, the author's pick, curation, delete, archive, Home, results",
  { skip: url ? false : "DATABASE_URL not set — live-DB suite self-skips" },
  async () => {
    const { Pool } = await import("pg");
    const { randomUUID } = await import("node:crypto");
    const { buildRoleSet, CAMPAIGN_MESSAGES, compareRunningCampaigns, HOME_CAMPAIGNS_MAX } = await import("@innobox/shared");
    const store = await import("../challenges/store");
    const campaigns = await import("./store");
    const { trashChallenge } = await import("../challenges/trash");
    const { patchNamespace } = await import("../admin/store");
    type RoleSet = ReturnType<typeof buildRoleSet>;
    type Who = { userId: string; roles: RoleSet };

    const pool = new Pool({ connectionString: url });
    const opened: string[] = [];
    try {
      const stamp = randomUUID().slice(0, 8);
      const DAY = 24 * 60 * 60 * 1000;
      const { rows: g } = await pool.query<{ id: string }>(`select id from namespaces where slug = 'global'`);
      const globalId = g[0]!.id;
      const mkNs = async (label: string) =>
        (
          await pool.query<{ id: string }>(`insert into namespaces (slug, display_name) values ($1, $2) returning id`, [
            `dbtest-campaigns-${label}-${stamp}`,
            `Dbtest Campaigns ${label}`,
          ])
        ).rows[0]!.id;
      const nsId = await mkNs("main");
      const otherNsId = await mkNs("other");
      const archNsId = await mkNs("arch");
      const person = async (label: string, grants: Parameters<typeof buildRoleSet>[0]): Promise<Who> => {
        const { rows } = await pool.query<{ id: string }>(`insert into users (external_id, user_name, display_name) values ($1, $2, $3) returning id`, [
          `dbtest-campaigns-${label}-${stamp}`,
          `dbtest-campaigns-${label}-${stamp}@example.test`,
          `Dbtest campaigns ${label} ${stamp}`,
        ]);
        return { userId: rows[0]!.id, roles: buildRoleSet(grants, { globalNamespaceId: globalId }) };
      };
      const platform = await person("platform", [{ role: "platform_admin", namespaceId: null }]);
      const nsAdmin = await person("nsadmin", [
        { role: "namespace_admin", namespaceId: nsId },
        { role: "namespace_admin", namespaceId: archNsId },
      ]);
      const globalAdmin = await person("globaladmin", [{ role: "namespace_admin", namespaceId: globalId }]);
      const author = await person("author", [
        { role: "member", namespaceId: nsId },
        { role: "member", namespaceId: archNsId },
      ]);
      const member = await person("member", [{ role: "member", namespaceId: nsId }]);
      const outsider = await person("outsider", [{ role: "member", namespaceId: otherNsId }]);
      const internal = (await store.listActiveImpactAreas(pool)).find((a) => a.name === "Internal")!;
      const storage = { deleteObject: async () => {}, abortMultipartUpload: async () => {} };
      const audited = async (action: string, targetId: string) =>
        (await pool.query<{ actor_user_id: string | null; before: unknown; after: unknown }>(
          `select actor_user_id, before, after from audit_log where action = $1 and target_id = $2 order by id`,
          [action, targetId],
        )).rows;

      // A far-future window of its own, so the cap checks never meet another suite's campaigns.
      const base = Date.now() + (365 * 40 + Math.floor(Math.random() * 365 * 20)) * DAY;
      const at = (days: number) => new Date(base + days * DAY);
      const input = (title: string, startDay: number, endDay: number) => ({
        title: `${title} ${stamp}`,
        summary: `Summary of ${title}`,
        description: null,
        startsAt: at(startDay),
        endsAt: at(endDay),
      });
      const created = (r: Awaited<ReturnType<typeof campaigns.createCampaign>>) => {
        assert.equal(r.status, "ok", JSON.stringify(r));
        if (r.status !== "ok") throw new Error("create campaign failed");
        return r.id;
      };

      // ── Create, RBAC (§50.3) ──────────────────────────────────────────────────────────────
      assert.equal((await campaigns.createCampaign(pool, member, { scope: "org", namespaceId: null, ...input("M", 0, 10) })).status, "forbidden");
      assert.equal((await campaigns.createCampaign(pool, member, { scope: "namespace", namespaceId: nsId, ...input("M", 0, 10) })).status, "forbidden");
      assert.equal((await campaigns.createCampaign(pool, nsAdmin, { scope: "org", namespaceId: null, ...input("N", 0, 10) })).status, "forbidden");
      assert.equal((await campaigns.createCampaign(pool, nsAdmin, { scope: "namespace", namespaceId: otherNsId, ...input("N", 0, 10) })).status, "forbidden");
      assert.equal((await campaigns.createCampaign(pool, globalAdmin, { scope: "org", namespaceId: null, ...input("G", 0, 10) })).status, "forbidden");
      assert.deepEqual(await campaigns.createCampaign(pool, globalAdmin, { scope: "namespace", namespaceId: globalId, ...input("G", 0, 10) }), {
        status: "invalid",
        error: CAMPAIGN_MESSAGES.globalNamespace,
      });
      const nsSched = created(await campaigns.createCampaign(pool, nsAdmin, { scope: "namespace", namespaceId: nsId, ...input("NsSched", 0, 30) }));
      const createdAudit = (await audited("campaign.created", nsSched))[0];
      assert.equal(createdAudit?.actor_user_id, nsAdmin.userId);
      assert.deepEqual(createdAudit?.after, {
        title: `NsSched ${stamp}`,
        summary: "Summary of NsSched",
        scope: "namespace",
        namespaceId: nsId,
        startsAt: at(0).toISOString(),
        endsAt: at(30).toISOString(),
      });
      const creatable = await campaigns.creatableScopes(pool, nsAdmin);
      assert.equal(creatable.org, false);
      assert.ok(creatable.namespaces.some((n) => n.id === nsId) && !creatable.namespaces.some((n) => n.id === globalId), "never global");
      assert.equal((await campaigns.creatableScopes(pool, member)).namespaces.length, 0);

      // ── The cap (§50.3) ───────────────────────────────────────────────────────────────────
      const orgA = created(await campaigns.createCampaign(pool, platform, { scope: "org", namespaceId: null, ...input("OrgA", 0, 30) }));
      created(await campaigns.createCampaign(pool, platform, { scope: "org", namespaceId: null, ...input("OrgB", 5, 35) }));
      created(await campaigns.createCampaign(pool, platform, { scope: "org", namespaceId: null, ...input("OrgC", 10, 40) }));
      assert.deepEqual(await campaigns.createCampaign(pool, platform, { scope: "org", namespaceId: null, ...input("OrgD", 15, 20) }), {
        status: "conflict",
        error: CAMPAIGN_MESSAGES.orgCap,
      });
      created(await campaigns.createCampaign(pool, platform, { scope: "org", namespaceId: null, ...input("OrgE", 41, 50) }));
      assert.deepEqual(await campaigns.createCampaign(pool, nsAdmin, { scope: "namespace", namespaceId: nsId, ...input("NsTwo", 20, 40) }), {
        status: "conflict",
        error: CAMPAIGN_MESSAGES.namespaceCap,
      });
      // A change of dates is checked too: OrgE moved into the full period is refused.
      const orgE = (await pool.query<{ id: string }>(`select id from campaigns where title = $1`, [`OrgE ${stamp}`])).rows[0]!.id;
      assert.deepEqual(await campaigns.patchCampaign(pool, platform, orgE, { startsAt: at(12), endsAt: at(18) }), { status: "conflict", error: CAMPAIGN_MESSAGES.orgCap });
      // Two saves at once: one takes the namespace's only place.
      const race = await Promise.all([
        campaigns.createCampaign(pool, platform, { scope: "namespace", namespaceId: otherNsId, ...input("Race1", 60, 70) }),
        campaigns.createCampaign(pool, platform, { scope: "namespace", namespaceId: otherNsId, ...input("Race2", 62, 72) }),
      ]);
      assert.deepEqual(race.map((r) => r.status).sort(), ["conflict", "ok"]);

      // ── Change (§50.3) ────────────────────────────────────────────────────────────────────
      assert.equal((await campaigns.patchCampaign(pool, member, nsSched, { title: "x" })).status, "not_found", "a scheduled campaign does not exist for its audience");
      assert.equal((await campaigns.patchCampaign(pool, outsider, nsSched, { title: "x" })).status, "not_found");
      assert.equal((await campaigns.patchCampaign(pool, globalAdmin, orgA, { title: "x" })).status, "not_found", "scheduled: managers only");
      assert.equal((await campaigns.patchCampaign(pool, nsAdmin, nsSched, { title: `NsSched renamed ${stamp}`, description: "Long text" })).status, "ok");
      assert.deepEqual((await audited("campaign.updated", nsSched)).at(-1), {
        actor_user_id: nsAdmin.userId,
        before: { title: `NsSched ${stamp}` },
        after: { title: `NsSched renamed ${stamp}`, descriptionChanged: true },
      });
      assert.equal((await campaigns.patchCampaign(pool, platform, nsSched, { summary: "Platform admins manage it too" })).status, "ok");

      // ── A scheduled campaign is invisible to its audience (§50.2) ─────────────────────────
      assert.equal(await campaigns.loadVisibleCampaign(pool, member, nsSched), null);
      assert.equal(await campaigns.getCampaignDetail(pool, member, nsSched, 0), null);
      const memberList = await campaigns.listCampaignsForViewer(pool, member, 0);
      const allIds = (l: typeof memberList) => [...l.scheduled, ...l.running, ...l.closed.items].map((c) => c.id);
      assert.ok(!allIds(memberList).includes(nsSched), "absent from every list");
      assert.ok(!(await campaigns.campaignFilterOptions(pool, member)).some((c) => c.id === nsSched));
      assert.ok(!(await campaigns.pickableCampaigns(pool, member)).some((c) => c.id === nsSched));
      assert.deepEqual(await campaigns.setCampaignFollow(pool, member, nsSched, true), { status: "not_found" });
      assert.deepEqual(await campaigns.setCampaignFollow(pool, nsAdmin, nsSched, true), { status: "scheduled" }, "a scheduled campaign is not followed");
      assert.ok((await campaigns.listCampaignsForViewer(pool, nsAdmin, 0)).scheduled.some((c) => c.id === nsSched), "its managers list it");

      // ── Running and closed campaigns, written directly (the cap is not under test here) ───
      const insert = async (title: string, scope: "org" | "namespace", namespaceId: string | null, startDays: number, endDays: number) => {
        const { rows } = await pool.query<{ id: string }>(
          `insert into campaigns (scope, namespace_id, title, summary, starts_at, ends_at, created_by)
           values ($1, $2, $3, 'A summary', now() + make_interval(secs => $4 * 86400), now() + make_interval(secs => $5 * 86400), $6) returning id`,
          [scope, namespaceId, `${title} ${stamp}`, startDays, endDays, platform.userId],
        );
        const id = rows[0]!.id;
        if (endDays > 0) opened.push(id);
        return id;
      };
      const orgRun = await insert("OrgRun", "org", null, -1, 10);
      const orgRunSoon = await insert("OrgRunSoon", "org", null, -1, 3);
      const orgRunHidden = await insert("OrgRunHidden", "org", null, -1, 2);
      const nsRun = await insert("NsRun", "namespace", nsId, -1, 5);
      const nsClosed = await insert("NsClosed", "namespace", nsId, -10, -2);
      const otherRun = await insert("OtherRun", "namespace", otherNsId, -1, 5);
      const orgClosed = await insert("OrgClosed", "org", null, -20, -12);
      const orgFunnel = await insert("OrgFunnel", "org", null, -30, -22);
      const orgShort = await insert("OrgShort", "org", null, -1, 4);

      // ── A namespace campaign is restricted (§50.1 decision 10) ────────────────────────────
      assert.equal(await campaigns.loadVisibleCampaign(pool, outsider, nsRun), null);
      assert.equal(await campaigns.getCampaignDetail(pool, outsider, nsRun, 0), null);
      assert.ok(await campaigns.getCampaignDetail(pool, member, nsRun, 0));
      assert.ok(await campaigns.loadVisibleCampaign(pool, platform, otherRun), "platform admins see every one");
      assert.ok(!allIds(await campaigns.listCampaignsForViewer(pool, outsider, 0)).includes(nsRun));
      assert.deepEqual(await campaigns.setCampaignFollow(pool, outsider, nsRun, true), { status: "not_found" });
      assert.deepEqual(await campaigns.setCampaignFollow(pool, member, nsRun, true), { status: "ok", value: true });
      assert.deepEqual(await campaigns.setCampaignFollow(pool, member, nsRun, true), { status: "ok", value: true }, "a repeated click is harmless");

      // ── The author's pick on submit (§50.4) ───────────────────────────────────────────────
      const create = (title: string, opts: { ns?: string; visibility?: "org" | "namespace"; campaignId?: string | null; anonymous?: boolean; as?: Who } = {}) =>
        store.createChallenge(pool, opts.as ?? author, {
          impactAreaId: internal.id,
          namespaceId: opts.ns ?? nsId,
          title: `${title} ${stamp}`,
          description: "d",
          clientName: null,
          visibility: opts.visibility ?? "org",
          isAnonymous: opts.anonymous ?? false,
          campaignId: opts.campaignId ?? null,
        });
      const mustCreate = async (...args: Parameters<typeof create>) => {
        const r = await create(...args);
        assert.equal(r.status, "ok", JSON.stringify(r));
        if (r.status !== "ok") throw new Error("create failed");
        return { id: r.challenge.id, num: r.challenge.number.replace("CH-", "") };
      };
      const notOpen = { status: "invalid_campaign", error: CAMPAIGN_MESSAGES.notOpen };
      assert.deepEqual(await create("Closed", { campaignId: nsClosed }), notOpen);
      assert.deepEqual(await create("Scheduled", { campaignId: nsSched }), notOpen);
      assert.deepEqual(await create("Hidden", { campaignId: otherRun }), notOpen, "a campaign the author cannot see reads as unknown");
      assert.deepEqual(await create("Unknown", { campaignId: randomUUID() }), notOpen);
      assert.deepEqual(await create("Wrong namespace", { ns: archNsId, campaignId: nsRun }), { status: "invalid_campaign", error: CAMPAIGN_MESSAGES.otherNamespace });
      await mustCreate("Org campaign, any namespace", { ns: archNsId, campaignId: orgRun });
      const chA = await mustCreate("In NsRun", { campaignId: nsRun });
      assert.deepEqual((await audited("challenge.created", chA.id))[0]?.after, {
        title: `In NsRun ${stamp}`,
        namespaceId: nsId,
        visibility: "org",
        isAnonymous: false,
        campaignId: nsRun,
      });
      assert.equal((await store.setChallengeStatus(pool, nsAdmin, chA.num, "valid")).status, "ok");
      const asMember = await store.getChallengeByNumber(pool, member, chA.num);
      assert.deepEqual(asMember?.campaign, { id: nsRun, title: `NsRun ${stamp}`, state: "running" });
      const asOutsider = await store.getChallengeByNumber(pool, outsider, chA.num);
      assert.ok(asOutsider, "the org-visible challenge is readable");
      assert.equal(asOutsider?.campaign, null, "but the namespace campaign's chip is not");

      // ── The author's edit window (§50.4) ──────────────────────────────────────────────────
      const chB = await mustCreate("Editable");
      const edit = (campaignId: string | null | undefined) =>
        store.editChallenge(pool, author, chB.num, {
          title: `Editable ${stamp}`,
          description: "d",
          clientName: null,
          impactAreaId: internal.id,
          ...(campaignId !== undefined ? { campaignId } : {}),
          baseEditedAt: null,
        });
      assert.deepEqual(await edit(nsClosed), notOpen);
      const picked = await edit(orgShort);
      assert.equal(picked.status, "ok");
      if (picked.status === "ok") {
        assert.ok(picked.challenge.editedAt, "the author's change is an edit");
        assert.equal(picked.challenge.campaign?.id, orgShort);
        assert.equal(picked.challenge.canAuthorChangeCampaign, true);
      }
      assert.deepEqual((await audited("challenge.edited", chB.id)).at(-1)?.after, { campaignId: orgShort });
      assert.deepEqual((await audited("challenge.edited", chB.id)).at(-1)?.before, { campaignId: null });
      const baseEdited = picked.status === "ok" ? picked.challenge.editedAt : null;
      const editFrom = (campaignId: string | null | undefined) =>
        store.editChallenge(pool, author, chB.num, {
          title: `Editable ${stamp}`,
          description: "d",
          clientName: null,
          impactAreaId: internal.id,
          ...(campaignId !== undefined ? { campaignId } : {}),
          baseEditedAt: baseEdited,
        });

      // ── End now (§50.3) ───────────────────────────────────────────────────────────────────
      assert.equal((await campaigns.endCampaign(pool, member, orgShort)).status, "forbidden", "a viewer who does not manage it");
      assert.equal((await campaigns.endCampaign(pool, nsAdmin, orgShort)).status, "forbidden", "a namespace admin does not manage an org campaign");
      assert.deepEqual(await campaigns.endCampaign(pool, nsAdmin, nsSched), { status: "conflict", error: CAMPAIGN_MESSAGES.notRunning });
      assert.equal((await campaigns.endCampaign(pool, platform, orgShort)).status, "ok");
      const ended = (await pool.query<{ ended_by: string; closed: boolean }>(`select ended_by, ends_at <= now() as closed from campaigns where id = $1`, [orgShort])).rows[0]!;
      assert.deepEqual(ended, { ended_by: platform.userId, closed: true });
      assert.equal(((await audited("campaign.ended", orgShort))[0]?.after as { trigger: string }).trigger, "manual");
      assert.deepEqual(await campaigns.endCampaign(pool, platform, orgShort), { status: "conflict", error: CAMPAIGN_MESSAGES.notRunning }, "closed is final");
      assert.deepEqual(await campaigns.patchCampaign(pool, platform, orgShort, { title: "Reopen" }), { status: "conflict", error: CAMPAIGN_MESSAGES.closed });
      // The author's field is read-only once the campaign has closed.
      assert.deepEqual(await editFrom(null), { status: "invalid_campaign", error: CAMPAIGN_MESSAGES.closed });
      const keep = await editFrom(undefined);
      assert.equal(keep.status, "ok", "a save without the field leaves the campaign");
      if (keep.status === "ok") {
        assert.equal(keep.challenge.campaign?.id, orgShort);
        assert.equal(keep.challenge.canAuthorChangeCampaign, false);
      }

      // ── Admin curation (§50.4) ────────────────────────────────────────────────────────────
      const chC = await mustCreate("Curated");
      assert.equal((await campaigns.setChallengeCampaign(pool, author, chC.num, nsRun, "detail")).status, "forbidden", "the author is not an admin");
      assert.equal((await campaigns.setChallengeCampaign(pool, outsider, chC.num, nsRun, "detail")).status, "not_found");
      const stampsOf = async (id: string) =>
        (await pool.query<{ updated_at: Date; edited_at: Date | null }>(`select updated_at, edited_at from challenges where id = $1`, [id])).rows[0];
      const beforeCuration = await stampsOf(chC.id);
      const curated = await campaigns.setChallengeCampaign(pool, nsAdmin, chC.num, nsRun, "detail");
      assert.deepEqual(curated, {
        status: "ok",
        challengeId: chC.id,
        campaign: { id: nsRun, title: `NsRun ${stamp}`, state: "running" },
        added: true,
        isValid: false,
      });
      assert.deepEqual(await stampsOf(chC.id), beforeCuration, "curation moves neither updated_at nor edited_at");
      assert.deepEqual((await audited("challenge.campaign_changed", chC.id)).at(-1), {
        actor_user_id: nsAdmin.userId,
        before: { from: null },
        after: { to: { id: nsRun, title: `NsRun ${stamp}` }, via: "detail" },
      });
      assert.equal((await campaigns.setChallengeCampaign(pool, nsAdmin, chC.num, nsRun, "detail")).status, "unchanged");
      assert.deepEqual(await campaigns.setChallengeCampaign(pool, nsAdmin, chC.num, otherRun, "detail"), { status: "ineligible", reason: "not_available" });
      assert.deepEqual(await campaigns.setChallengeCampaign(pool, platform, chC.num, otherRun, "detail"), { status: "ineligible", reason: "other_namespace" });
      assert.deepEqual(await campaigns.setChallengeCampaign(pool, nsAdmin, chC.num, nsSched, "detail"), { status: "ineligible", reason: "not_available" });
      assert.deepEqual(await campaigns.setChallengeCampaign(pool, nsAdmin, chC.num, nsClosed, "detail"), { status: "ineligible", reason: "closed_not_during" }, "created after the run");
      const chD = await mustCreate("Late add");
      await pool.query(`update challenges set created_at = (select starts_at + interval '1 day' from campaigns where id = $2) where id = $1`, [chD.id, nsClosed]);
      assert.equal((await campaigns.setChallengeCampaign(pool, nsAdmin, chD.num, nsClosed, "detail")).status, "ok", "the late add inside the run");
      const removed = await campaigns.setChallengeCampaign(pool, nsAdmin, chC.num, null, "detail");
      assert.equal(removed.status, "ok");
      assert.deepEqual((await audited("challenge.campaign_changed", chC.id)).at(-1)?.after, { to: null, via: "detail" });

      // ── Delete (§50.3) ────────────────────────────────────────────────────────────────────
      const chE = await mustCreate("Trashed");
      await pool.query(`update challenges set created_at = (select starts_at + interval '1 day' from campaigns where id = $2) where id = $1`, [chE.id, orgClosed]);
      assert.equal((await campaigns.setChallengeCampaign(pool, platform, chE.num, orgClosed, "detail")).status, "ok");
      assert.equal((await trashChallenge({ pool, storage } as never, platform, chE.num, "dbtest")).status, "ok");
      assert.deepEqual(await campaigns.deleteCampaign(pool, platform, orgClosed), { status: "conflict", error: CAMPAIGN_MESSAGES.hasChallenges }, "a trashed challenge counts");
      assert.equal((await campaigns.deleteCampaign(pool, member, nsSched)).status, "not_found");
      assert.equal((await campaigns.deleteCampaign(pool, nsAdmin, orgRun)).status, "forbidden");
      const doomed = await insert("Doomed", "org", null, -1, 1);
      assert.equal((await campaigns.setCampaignFollow(pool, member, doomed, true)).status, "ok");
      assert.equal((await campaigns.setCampaignHidden(pool, member, doomed, true)).status, "ok");
      assert.equal((await campaigns.deleteCampaign(pool, platform, doomed)).status, "ok");
      assert.equal((await pool.query(`select 1 from campaigns where id = $1`, [doomed])).rows.length, 0);
      assert.equal((await pool.query(`select 1 from campaign_follows where campaign_id = $1`, [doomed])).rows.length, 0);
      assert.equal((await pool.query(`select 1 from campaign_dismissals where campaign_id = $1`, [doomed])).rows.length, 0);
      assert.deepEqual((await audited("campaign.deleted", doomed))[0]?.after, { followerCount: 1, trigger: "manual" });

      // ── Archiving a namespace (§50.3) ─────────────────────────────────────────────────────
      const archRun = await insert("ArchRun", "namespace", archNsId, -1, 5);
      const archSched = await insert("ArchSched", "namespace", archNsId, 2, 9);
      assert.equal((await patchNamespace(pool, archNsId, { archived: true }, nsAdmin.userId)).status, "ok");
      const archRow = (await pool.query<{ ended_by: string; closed: boolean }>(`select ended_by, ends_at <= now() as closed from campaigns where id = $1`, [archRun])).rows[0]!;
      assert.deepEqual(archRow, { ended_by: nsAdmin.userId, closed: true }, "the running campaign ends");
      assert.equal(((await audited("campaign.ended", archRun))[0]?.after as { trigger: string }).trigger, "namespace_archived");
      assert.equal((await pool.query(`select 1 from campaigns where id = $1`, [archSched])).rows.length, 0, "the scheduled one is deleted");
      assert.equal(((await audited("campaign.deleted", archSched))[0]?.after as { trigger: string }).trigger, "namespace_archived");
      assert.deepEqual(await campaigns.createCampaign(pool, platform, { scope: "namespace", namespaceId: archNsId, ...input("Arch", 100, 110) }), {
        status: "invalid",
        error: CAMPAIGN_MESSAGES.archivedNamespace,
      });

      // ── Home's banners (§50.5) ────────────────────────────────────────────────────────────
      assert.deepEqual(await campaigns.setCampaignHidden(pool, member, orgRunHidden, true), { status: "ok", value: true });
      const banners = await campaigns.dashboardCampaigns(pool, member);
      assert.ok(banners.length <= HOME_CAMPAIGNS_MAX, "at most three");
      assert.ok(!banners.some((b) => b.id === orgRunHidden), "never a hidden one");
      for (let i = 1; i < banners.length; i++) {
        const a = banners[i - 1]!;
        const b = banners[i]!;
        assert.ok(compareRunningCampaigns({ scope: a.scope, endsAt: new Date(a.endsAt) }, { scope: b.scope, endsAt: new Date(b.endsAt) }) <= 0, "in order");
      }
      const soonAt = banners.findIndex((b) => b.id === orgRunSoon);
      const laterAt = banners.findIndex((b) => b.id === orgRun);
      if (soonAt >= 0 && laterAt >= 0) assert.ok(soonAt < laterAt, "soonest end first");
      const listed = await campaigns.listCampaignsForViewer(pool, member, 0);
      assert.equal(listed.running.find((c) => c.id === orgRunHidden)?.hidden, true, "still listed under Campaigns");
      // The count: chA (valid, org) yes; chC was removed; a namespace-only challenge awaiting triage
      // that the member cannot see never counts.
      const unseen = await mustCreate("Unseen", { visibility: "namespace", as: nsAdmin });
      assert.equal((await campaigns.setChallengeCampaign(pool, nsAdmin, unseen.num, nsRun, "detail")).status, "ok");
      assert.equal((await campaigns.getCampaignDetail(pool, member, nsRun, 0))?.challengeCount, 1);
      assert.equal((await campaigns.getCampaignDetail(pool, nsAdmin, nsRun, 0))?.challengeCount, 2);
      assert.equal((await campaigns.getCampaignDetail(pool, nsAdmin, nsRun, 0))?.followerCount, 1, "a manager sees a bare count");
      assert.equal((await campaigns.getCampaignDetail(pool, member, nsRun, 0))?.followerCount, undefined);

      // ── Results for two viewers (§50.7) ───────────────────────────────────────────────────
      const f1 = await mustCreate("Funnel named");
      const f2 = await mustCreate("Funnel anonymous", { visibility: "namespace", anonymous: true });
      for (const f of [f1, f2]) {
        assert.equal((await store.setChallengeStatus(pool, nsAdmin, f.num, "valid")).status, "ok");
        await pool.query(`update challenges set campaign_id = $2, created_at = (select starts_at + interval '1 day' from campaigns where id = $2) where id = $1`, [f.id, orgFunnel]);
      }
      const insider = await campaigns.getCampaignDetail(pool, member, orgFunnel, 0);
      const outside = await campaigns.getCampaignDetail(pool, outsider, orgFunnel, 0);
      assert.equal(insider?.state, "closed");
      assert.equal(insider?.results?.raised, 2);
      assert.equal(outside?.results?.raised, 1, "never a challenge the viewer cannot see");
      assert.equal(insider?.results?.passedTriage, 2);
      assert.equal(insider?.results?.solutions, 0);
      assert.equal(insider?.results?.people, 2, "an anonymous challenge is never merged with its author");
      assert.equal(outside?.results?.people, 1);
      assert.deepEqual(insider?.results?.byNamespace?.map((n) => n.count), [2]);
      assert.deepEqual(insider?.results?.topContributors.map((t) => [t.user.id, t.count]), [[author.userId, 1]], "never an anonymous challenge");
      assert.deepEqual(outside?.results?.topContributors, insider?.results?.topContributors, "the same list for every viewer");
      assert.equal(insider?.challenges.length, 2);
      assert.equal(outside?.challenges.length, 1);
      assert.equal((await campaigns.getCampaignDetail(pool, member, nsRun, 0))?.results, null, "no results while running");

      // ── The closing note (§50.7) ──────────────────────────────────────────────────────────
      assert.equal((await campaigns.setCampaignNote(pool, nsAdmin, orgFunnel, "x")).status, "forbidden");
      assert.equal((await campaigns.setCampaignNote(pool, platform, orgRun, "x")).status, "conflict", "closed only");
      assert.equal((await campaigns.setCampaignNote(pool, platform, orgFunnel, "Thanks, all.")).status, "ok");
      assert.deepEqual((await audited("campaign.note_changed", orgFunnel)).at(-1)?.after, { hadNote: false, hasNote: true }, "never the text");
      assert.equal((await campaigns.getCampaignDetail(pool, outsider, orgFunnel, 0))?.results?.note?.text, "Thanks, all.");
    } finally {
      // Close what this suite left running, so no other suite meets it.
      if (opened.length > 0) await pool.query(`update campaigns set ends_at = greatest(starts_at + interval '1 second', now()) where id = any($1::uuid[]) and ends_at > now()`, [opened]);
      await pool.end();
    }
  },
);
