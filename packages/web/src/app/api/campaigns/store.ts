// Data layer for campaigns (INNOBOX_SPEC.md §48): the per-viewer lists behind `/campaigns`, a
// campaign's page and its live results (§48.6, §48.7), Home's banners (§48.5), create / change /
// end / delete under the running cap (§48.3), following and hiding (§48.5, §48.8), the closing
// note (§48.7), and putting a challenge into a campaign — the author's pick and the admins'
// curation (§48.4). Every figure derived from challenges is the viewer's own (invariant 2) except
// top contributors, built only from challenges the whole audience can see. Every write is audited
// except a follow and a hide. Imports stay relative (not @/) so the gated dbtest can run under the
// plain node test runner.
import type { Pool, PoolClient } from "pg";
import {
  CAMPAIGN_FILTER_OPTIONS_MAX,
  CAMPAIGN_MESSAGES,
  HOME_CAMPAIGNS_MAX,
  campaignPeopleCount,
  campaignState,
  canAuthorPickCampaign,
  canManageCampaign,
  canSeeCampaign,
  challengeAuthorIdsSql,
  checkCampaignCap,
  checkCampaignEligibility,
  checkRunLength,
  compareRunningCampaigns,
  formatChallengeNumber,
  passesAudienceTest,
  rankTopContributors,
  type CampaignEligibility,
  type CampaignRef,
  type CampaignScope,
  type CampaignState,
  type ChallengeStatus,
} from "@innobox/shared";
import { appendAudit } from "../../../lib/audit";
import { inTransaction } from "../../../lib/db";
import {
  CHALLENGE_SELECT,
  attachDuplicateRefs,
  isChallengeRowVisible,
  CHALLENGE_VIS_COLS,
  pushChallengeVisibilityConditions,
  pushSolutionVisibilityConditions,
  toListItem,
  type ChallengeRow,
  type ChallengeVisibilityColumns,
  type GalleryListItem,
  type Viewer,
} from "../challenges/store";
import { isEntityNumber } from "../challenges/validation";
import { campaignVisibilitySql } from "./refs";

type Db = Pool | PoolClient;

// ── Rows and views ───────────────────────────────────────────────────────────────────────

export interface CampaignRecord {
  id: string;
  scope: CampaignScope;
  namespace_id: string | null;
  namespace_slug: string | null;
  namespace_name: string | null;
  title: string;
  summary: string;
  description: string | null;
  starts_at: Date;
  ends_at: Date;
  created_by: string | null;
  ended_by: string | null;
  closing_note: string | null;
  closing_note_at: Date | null;
  closing_note_by: string | null;
  closing_note_by_name: string | null;
}

const CAMPAIGN_COLS = `k.id, k.scope, k.namespace_id, ns.slug as namespace_slug, ns.display_name as namespace_name,
  k.title, k.summary, k.description, k.starts_at, k.ends_at, k.created_by, k.ended_by,
  k.closing_note, k.closing_note_at, k.closing_note_by,
  (select nu.display_name from users nu where nu.id = k.closing_note_by and nu.scrubbed_at is null) as closing_note_by_name`;
const CAMPAIGN_FROM = `from campaigns k left join namespaces ns on ns.id = k.namespace_id`;

export interface CampaignNamespace {
  id: string;
  slug: string;
  name: string;
}

/** One campaign as every list and page shows it (§48.13). */
export interface CampaignView {
  id: string;
  title: string;
  summary: string;
  scope: CampaignScope;
  namespace: CampaignNamespace | null;
  startsAt: string;
  endsAt: string;
  state: CampaignState;
  /** The campaign's challenges the viewer can see under the full §4.3 predicate. */
  challengeCount: number;
  following: boolean;
  hidden: boolean;
  canManage: boolean;
  /** §48.4: running, and the viewer may submit into its namespace. */
  canSubmit: boolean;
}

function asScope(r: CampaignRecord) {
  return { scope: r.scope, namespaceId: r.namespace_id, startsAt: r.starts_at, endsAt: r.ends_at };
}

function namespaceOf(r: CampaignRecord): CampaignNamespace | null {
  return r.namespace_id ? { id: r.namespace_id, slug: r.namespace_slug ?? "", name: r.namespace_name ?? "" } : null;
}

/** May the viewer submit into this campaign right now? Running, and a member of its namespace for a
 *  namespace campaign (an org campaign takes a challenge from any namespace). */
function canSubmitInto(viewer: Viewer, r: CampaignRecord, now: Date): boolean {
  if (campaignState(asScope(r), now) !== "running") return false;
  return r.scope === "org" || (r.namespace_id !== null && viewer.roles.isMemberOf(r.namespace_id));
}

/** Per-viewer counts, follows and hides for a set of campaigns, in a fixed number of queries. */
async function viewerExtras(db: Db, viewer: Viewer, ids: string[]): Promise<Map<string, { count: number; following: boolean; hidden: boolean }>> {
  const out = new Map<string, { count: number; following: boolean; hidden: boolean }>();
  if (ids.length === 0) return out;
  const params: unknown[] = [ids, viewer.userId];
  const push = (v: unknown): string => {
    params.push(v);
    return `$${params.length}`;
  };
  const conditions: string[] = [`c.campaign_id = k.id`];
  pushChallengeVisibilityConditions(viewer, push, conditions);
  const { rows } = await db.query<{ id: string; count: number; following: boolean; hidden: boolean }>(
    `select k.id,
            (select count(*)::int from challenges c where ${conditions.join(" and ")}) as count,
            exists (select 1 from campaign_follows f where f.campaign_id = k.id and f.user_id = $2) as following,
            exists (select 1 from campaign_dismissals d where d.campaign_id = k.id and d.user_id = $2) as hidden
       from campaigns k where k.id = any($1::uuid[])`,
    params,
  );
  for (const r of rows) out.set(r.id, { count: r.count, following: r.following, hidden: r.hidden });
  return out;
}

async function toViews(db: Db, viewer: Viewer, records: CampaignRecord[], now: Date): Promise<CampaignView[]> {
  const extras = await viewerExtras(db, viewer, records.map((r) => r.id));
  return records.map((r) => {
    const x = extras.get(r.id) ?? { count: 0, following: false, hidden: false };
    return {
      id: r.id,
      title: r.title,
      summary: r.summary,
      scope: r.scope,
      namespace: namespaceOf(r),
      startsAt: r.starts_at.toISOString(),
      endsAt: r.ends_at.toISOString(),
      state: campaignState(asScope(r), now),
      challengeCount: x.count,
      following: x.following,
      hidden: x.hidden,
      canManage: canManageCampaign(viewer.roles, asScope(r)),
      canSubmit: canSubmitInto(viewer, r, now),
    };
  });
}

/** The campaigns the viewer can see, by the SQL twin of canSeeCampaign, then the JS gate. */
async function visibleCampaignRecords(db: Db, viewer: Viewer, where: string, extraParams: unknown[], order: string, limit?: number): Promise<CampaignRecord[]> {
  const params: unknown[] = [...extraParams];
  const push = (v: unknown): string => {
    params.push(v);
    return `$${params.length}`;
  };
  const visible = campaignVisibilitySql(viewer, push);
  const { rows } = await db.query<CampaignRecord>(
    `select ${CAMPAIGN_COLS} ${CAMPAIGN_FROM} where ${visible} and (${where}) order by ${order}${limit ? ` limit ${limit}` : ""}`,
    params,
  );
  const now = new Date();
  return rows.filter((r) => canSeeCampaign(viewer, asScope(r), now));
}

/** A campaign the viewer can see, or null (unknown, hidden or malformed are the same answer). */
export async function loadVisibleCampaign(db: Db, viewer: Viewer, id: string): Promise<CampaignRecord | null> {
  const { rows } = await db.query<CampaignRecord>(`select ${CAMPAIGN_COLS} ${CAMPAIGN_FROM} where k.id = $1`, [id]);
  const r = rows[0];
  if (!r || !canSeeCampaign(viewer, asScope(r), new Date())) return null;
  return r;
}

// ── /campaigns (§48.6) ───────────────────────────────────────────────────────────────────

export const CLOSED_PAGE = 20;

export interface CampaignCreateScopes {
  org: boolean;
  namespaces: CampaignNamespace[];
}

/** Where the viewer may create a campaign (§48.3): org for platform admins, and every namespace they
 *  administer that is neither `global` nor archived. */
export async function creatableScopes(db: Db, viewer: Viewer): Promise<CampaignCreateScopes> {
  const { rows } = await db.query<{ id: string; slug: string; display_name: string }>(
    `select id, slug, display_name from namespaces where slug <> 'global' and archived_at is null order by lower(display_name)`,
  );
  return {
    org: viewer.roles.isPlatformAdmin,
    namespaces: rows.filter((n) => viewer.roles.isNamespaceAdmin(n.id)).map((n) => ({ id: n.id, slug: n.slug, name: n.display_name })),
  };
}

export async function listCampaignsForViewer(
  pool: Pool,
  viewer: Viewer,
  closedCursor: number,
): Promise<{ scheduled: CampaignView[]; running: CampaignView[]; closed: { items: CampaignView[]; nextCursor: number | null }; canCreate: CampaignCreateScopes }> {
  const now = new Date();
  const scheduled = (await visibleCampaignRecords(pool, viewer, `k.starts_at > now()`, [], `k.starts_at`)).filter((r) => canManageCampaign(viewer.roles, asScope(r)));
  const running = (await visibleCampaignRecords(pool, viewer, `k.starts_at <= now() and k.ends_at > now()`, [], `k.ends_at`)).sort((a, b) =>
    compareRunningCampaigns({ scope: a.scope, endsAt: a.ends_at }, { scope: b.scope, endsAt: b.ends_at }),
  );
  const offset = Math.max(0, Math.floor(closedCursor));
  const closedRows = await visibleCampaignRecords(pool, viewer, `k.ends_at <= now()`, [], `k.ends_at desc, k.id`, offset + CLOSED_PAGE + 1);
  const page = closedRows.slice(offset, offset + CLOSED_PAGE);
  return {
    scheduled: await toViews(pool, viewer, scheduled, now),
    running: await toViews(pool, viewer, running, now),
    closed: { items: await toViews(pool, viewer, page, now), nextCursor: closedRows.length > offset + CLOSED_PAGE ? offset + CLOSED_PAGE : null },
    canCreate: await creatableScopes(pool, viewer),
  };
}

/** §48.5 Home: the running campaigns the viewer can see and has not hidden, at most three. */
export async function dashboardCampaigns(
  pool: Pool,
  viewer: Viewer,
): Promise<{ id: string; title: string; summary: string; scope: CampaignScope; namespace: CampaignNamespace | null; endsAt: string; challengeCount: number; canSubmit: boolean }[]> {
  const now = new Date();
  const running = (
    await visibleCampaignRecords(
      pool,
      viewer,
      `k.starts_at <= now() and k.ends_at > now() and not exists (select 1 from campaign_dismissals d where d.campaign_id = k.id and d.user_id = $1)`,
      [viewer.userId],
      `k.ends_at`,
    )
  ).sort((a, b) => compareRunningCampaigns({ scope: a.scope, endsAt: a.ends_at }, { scope: b.scope, endsAt: b.ends_at }));
  const views = await toViews(pool, viewer, running.slice(0, HOME_CAMPAIGNS_MAX), now);
  return views.map((v) => ({
    id: v.id,
    title: v.title,
    summary: v.summary,
    scope: v.scope,
    namespace: v.namespace,
    endsAt: v.endsAt,
    challengeCount: v.challengeCount,
    canSubmit: v.canSubmit,
  }));
}

/** §48.10: the campaigns a filter offers — running ones, then closed ones most recently closed
 *  first — at most 50. With `pickable`, the running campaigns an author may pick (§48.4). */
export async function campaignFilterOptions(pool: Pool, viewer: Viewer): Promise<CampaignRef[]> {
  const now = new Date();
  const rows = await visibleCampaignRecords(pool, viewer, `k.starts_at <= now()`, [], `(k.ends_at > now()) desc, k.ends_at desc`, CAMPAIGN_FILTER_OPTIONS_MAX * 2);
  const running = rows.filter((r) => campaignState(asScope(r), now) === "running").sort((a, b) =>
    compareRunningCampaigns({ scope: a.scope, endsAt: a.ends_at }, { scope: b.scope, endsAt: b.ends_at }),
  );
  const closed = rows.filter((r) => campaignState(asScope(r), now) === "closed");
  return [...running, ...closed].slice(0, CAMPAIGN_FILTER_OPTIONS_MAX).map((r) => ({ id: r.id, title: r.title, state: campaignState(asScope(r), now) }));
}

/** §48.4 the submit form's choices: the running campaigns the viewer can see, each with the
 *  namespace it is for (null = any). The form narrows by the chosen namespace. */
export async function pickableCampaigns(pool: Pool, viewer: Viewer): Promise<{ id: string; title: string; scope: CampaignScope; namespace: CampaignNamespace | null; endsAt: string }[]> {
  const rows = await visibleCampaignRecords(pool, viewer, `k.starts_at <= now() and k.ends_at > now()`, [], `k.ends_at`);
  return rows
    .sort((a, b) => compareRunningCampaigns({ scope: a.scope, endsAt: a.ends_at }, { scope: b.scope, endsAt: b.ends_at }))
    .map((r) => ({ id: r.id, title: r.title, scope: r.scope, namespace: namespaceOf(r), endsAt: r.ends_at.toISOString() }));
}

/** §48.10 triage: every started campaign the admin can see, closed ones marked. */
export async function startedCampaignsForAdmin(pool: Pool, viewer: Viewer): Promise<CampaignRef[]> {
  const now = new Date();
  const rows = await visibleCampaignRecords(pool, viewer, `k.starts_at <= now()`, [], `k.ends_at desc`);
  return rows.map((r) => ({ id: r.id, title: r.title, state: campaignState(asScope(r), now) }));
}

// ── A campaign's page (§48.6, §48.7) ─────────────────────────────────────────────────────

export interface CampaignResults {
  raised: number;
  passedTriage: number;
  solutions: number;
  solved: number;
  implemented: number;
  people: number;
  byNamespace: { slug: string; name: string; count: number }[] | null;
  byImpactArea: { name: string; count: number }[];
  topContributors: { user: { id: string; displayName: string }; count: number }[];
  note: { text: string; by: { id: string; displayName: string } | null; at: string } | null;
}

export interface CampaignDetail extends CampaignView {
  description: string | null;
  followerCount?: number;
  challenges: GalleryListItem[];
  nextCursor: number | null;
  results: CampaignResults | null;
}

const CHALLENGES_PAGE = 20;

/** The campaign's challenges the viewer can see, newest first, 20 at a time (§48.6). */
async function campaignChallenges(pool: Pool, viewer: Viewer, campaignId: string, offset: number): Promise<{ items: GalleryListItem[]; nextCursor: number | null }> {
  const params: unknown[] = [];
  const push = (v: unknown): string => {
    params.push(v);
    return `$${params.length}`;
  };
  const viewerParam = push(viewer.userId);
  const conditions = [`c.campaign_id = ${push(campaignId)}`];
  pushChallengeVisibilityConditions(viewer, push, conditions);
  const { rows } = await pool.query<ChallengeRow>(
    `${CHALLENGE_SELECT.replaceAll("$viewer", viewerParam)} where ${conditions.join(" and ")} order by c.created_at desc, c.id
     limit ${CHALLENGES_PAGE + 1} offset ${Math.max(0, Math.floor(offset))}`,
    params,
  );
  const page = rows.slice(0, CHALLENGES_PAGE);
  const items = await attachDuplicateRefs(
    pool,
    viewer,
    page.map((row) => ({ ...toListItem(row, viewer), reach: row.reach })),
    page.map((row) => row.duplicate_of_id),
  );
  return { items, nextCursor: rows.length > CHALLENGES_PAGE ? offset + CHALLENGES_PAGE : null };
}

/** §48.7 results, live: per viewer except top contributors. */
export async function campaignResults(pool: Pool, viewer: Viewer, r: CampaignRecord): Promise<CampaignResults> {
  const params: unknown[] = [];
  const push = (v: unknown): string => {
    params.push(v);
    return `$${params.length}`;
  };
  const conditions = [`c.campaign_id = ${push(r.id)}`];
  pushChallengeVisibilityConditions(viewer, push, conditions);
  const { rows: set } = await pool.query<{
    id: string;
    status: string;
    first_valid_at: Date | null;
    is_anonymous: boolean;
    member_ids: string[];
    ns_slug: string;
    ns_name: string;
    ia_name: string;
  }>(
    `select c.id, c.status, c.first_valid_at, c.is_anonymous, ${challengeAuthorIdsSql("c")} as member_ids,
            ns.slug as ns_slug, ns.display_name as ns_name, ia.name as ia_name
       from challenges c join namespaces ns on ns.id = c.namespace_id join impact_areas ia on ia.id = c.impact_area_id
      where ${conditions.join(" and ")}`,
    params,
  );

  // Solutions on the set that the viewer can see, neither withdrawn nor trashed.
  const sParams: unknown[] = [];
  const sPush = (v: unknown): string => {
    sParams.push(v);
    return `$${sParams.length}`;
  };
  const sConditions = [`c.campaign_id = ${sPush(r.id)}`, `s.status <> 'withdrawn'`];
  pushChallengeVisibilityConditions(viewer, sPush, sConditions);
  pushSolutionVisibilityConditions(viewer, sPush, sConditions);
  const { rows: sol } = await pool.query<{ total: number; implemented: number }>(
    `select count(*)::int as total, count(*) filter (where s.status = 'implemented')::int as implemented
       from solutions s join challenges c on c.id = s.challenge_id where ${sConditions.join(" and ")}`,
    sParams,
  );

  const group = (key: (x: (typeof set)[number]) => string) => {
    const m = new Map<string, number>();
    for (const x of set) m.set(key(x), (m.get(key(x)) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  };
  const nsNames = new Map(set.map((x) => [x.ns_slug, x.ns_name]));

  return {
    raised: set.length,
    passedTriage: set.filter((x) => x.first_valid_at !== null).length,
    solutions: sol[0]?.total ?? 0,
    solved: set.filter((x) => x.status === "solved").length,
    implemented: sol[0]?.implemented ?? 0,
    people: campaignPeopleCount(set.map((x) => ({ isAnonymous: x.is_anonymous, memberIds: x.member_ids ?? [] }))),
    byNamespace: r.scope === "org" ? group((x) => x.ns_slug).map(([slug, count]) => ({ slug, name: nsNames.get(slug) ?? slug, count })) : null,
    byImpactArea: group((x) => x.ia_name).map(([name, count]) => ({ name, count })),
    topContributors: await topContributors(pool, r),
    note:
      r.closing_note !== null
        ? {
            text: r.closing_note,
            by: r.closing_note_by && r.closing_note_by_name ? { id: r.closing_note_by, displayName: r.closing_note_by_name } : null,
            at: (r.closing_note_at ?? new Date()).toISOString(),
          }
        : null,
  };
}

/** §48.7 top contributors — the same list for every viewer: the audience test, each current team
 *  member once per challenge, erased people left out. */
export async function topContributors(db: Db, r: { id: string; scope: CampaignScope }): Promise<{ user: { id: string; displayName: string }; count: number }[]> {
  const { rows } = await db.query<{
    trashed: boolean;
    is_anonymous: boolean;
    first_valid_at: Date | null;
    status: string;
    visibility: string;
    member_ids: string[];
  }>(
    `select c.trashed_at is not null as trashed, c.is_anonymous, c.first_valid_at, c.status, c.visibility,
            ${challengeAuthorIdsSql("c")} as member_ids
       from challenges c where c.campaign_id = $1`,
    [r.id],
  );
  const counted = rows
    .filter((x) => passesAudienceTest(r.scope, { trashed: x.trashed, isAnonymous: x.is_anonymous, firstValidAt: x.first_valid_at, status: x.status, visibility: x.visibility }))
    .flatMap((x) => (x.member_ids ?? []).map((userId) => ({ userId, firstValidAt: x.first_valid_at! })));
  if (counted.length === 0) return [];
  const { rows: people } = await db.query<{ id: string; display_name: string }>(
    `select id, display_name from users where id = any($1::uuid[]) and scrubbed_at is null`,
    [[...new Set(counted.map((c) => c.userId))]],
  );
  const names = new Map(people.map((p) => [p.id, p.display_name]));
  return rankTopContributors(counted.filter((c) => names.has(c.userId))).map((t) => ({ user: { id: t.userId, displayName: names.get(t.userId)! }, count: t.count }));
}

export async function getCampaignDetail(pool: Pool, viewer: Viewer, id: string, cursor: number): Promise<CampaignDetail | null> {
  const r = await loadVisibleCampaign(pool, viewer, id);
  if (!r) return null;
  const now = new Date();
  const [view] = await toViews(pool, viewer, [r], now);
  const list = await campaignChallenges(pool, viewer, r.id, cursor);
  let followerCount: number | undefined;
  if (view!.canManage) {
    const { rows } = await pool.query<{ n: number }>(`select count(*)::int as n from campaign_follows where campaign_id = $1`, [r.id]);
    followerCount = rows[0]?.n ?? 0;
  }
  return {
    ...view!,
    description: r.description,
    ...(followerCount !== undefined ? { followerCount } : {}),
    challenges: list.items,
    nextCursor: list.nextCursor,
    results: view!.state === "closed" ? await campaignResults(pool, viewer, r) : null,
  };
}

/** §48.6: opening the page reads the viewer's event 31, 32 and 34 rows about it. */
export async function markCampaignNoticesRead(db: Db, userId: string, campaignId: string): Promise<void> {
  await db.query(
    `update notifications set read_at = now()
      where user_id = $1 and campaign_id = $2 and read_at is null and type in ('campaign_launched', 'campaign_closing', 'campaign_results')`,
    [userId, campaignId],
  );
}

// ── Create, change, end, delete (§48.3) ──────────────────────────────────────────────────

export interface CampaignInput {
  title: string;
  summary: string;
  description: string | null;
  startsAt: Date;
  endsAt: Date;
}

export type CampaignWriteResult =
  | { status: "ok"; id: string }
  | { status: "not_found" }
  | { status: "forbidden" }
  | { status: "invalid"; error: string }
  | { status: "conflict"; error: string };

/** Lock the scope, then refuse if the run would pass the cap at some moment (§48.3). */
async function checkCap(client: PoolClient, scope: CampaignScope, namespaceId: string | null, run: { startsAt: Date; endsAt: Date }, excludeId: string | null): Promise<string | null> {
  await client.query(`select pg_advisory_xact_lock(hashtext($1))`, [`innobox.campaigns.${scope}.${namespaceId ?? "org"}`]);
  const { rows } = await client.query<{ starts_at: Date; ends_at: Date }>(
    `select starts_at, ends_at from campaigns
      where scope = $1 and namespace_id is not distinct from $2 and ($3::uuid is null or id <> $3)
        and starts_at < $5 and ends_at > $4`,
    [scope, namespaceId, excludeId, run.startsAt, run.endsAt],
  );
  return checkCampaignCap(scope, run, rows.map((x) => ({ startsAt: x.starts_at, endsAt: x.ends_at })));
}

export async function createCampaign(
  pool: Pool,
  viewer: Viewer,
  input: CampaignInput & { scope: CampaignScope; namespaceId: string | null },
): Promise<CampaignWriteResult> {
  if (input.scope === "namespace") {
    if (!input.namespaceId) return { status: "invalid", error: "Choose a namespace." };
    const { rows } = await pool.query<{ slug: string; archived: boolean }>(`select slug, archived_at is not null as archived from namespaces where id = $1`, [input.namespaceId]);
    const ns = rows[0];
    if (!ns) return { status: "invalid", error: "That namespace does not exist." };
    if (!viewer.roles.isNamespaceAdmin(input.namespaceId)) return { status: "forbidden" };
    if (ns.slug === "global") return { status: "invalid", error: CAMPAIGN_MESSAGES.globalNamespace };
    if (ns.archived) return { status: "invalid", error: CAMPAIGN_MESSAGES.archivedNamespace };
  } else if (!viewer.roles.isPlatformAdmin) {
    return { status: "forbidden" };
  }
  const namespaceId = input.scope === "org" ? null : input.namespaceId;
  return inTransaction(pool, async (client) => {
    const cap = await checkCap(client, input.scope, namespaceId, input, null);
    if (cap) return { status: "conflict" as const, error: cap };
    const { rows } = await client.query<{ id: string }>(
      `insert into campaigns (scope, namespace_id, title, summary, description, starts_at, ends_at, created_by)
       values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
      [input.scope, namespaceId, input.title, input.summary, input.description, input.startsAt, input.endsAt, viewer.userId],
    );
    const id = rows[0]!.id;
    await appendAudit(client, {
      actorUserId: viewer.userId,
      action: "campaign.created",
      targetType: "campaign",
      targetId: id,
      after: { title: input.title, summary: input.summary, scope: input.scope, namespaceId, startsAt: input.startsAt.toISOString(), endsAt: input.endsAt.toISOString() },
    });
    return { status: "ok" as const, id };
  });
}

/** Load a campaign for a manager's write: 404 when the caller cannot see it, 403 when they can but
 *  do not manage it. Locks the row. */
async function loadForWrite(client: PoolClient, viewer: Viewer, id: string): Promise<{ status: "ok"; row: CampaignRecord } | { status: "not_found" | "forbidden" }> {
  const { rows } = await client.query<CampaignRecord>(`select ${CAMPAIGN_COLS} ${CAMPAIGN_FROM} where k.id = $1 for update of k`, [id]);
  const r = rows[0];
  if (!r || !canSeeCampaign(viewer, asScope(r), new Date())) return { status: "not_found" };
  if (!canManageCampaign(viewer.roles, asScope(r))) return { status: "forbidden" };
  return { status: "ok", row: r };
}

export async function patchCampaign(
  pool: Pool,
  viewer: Viewer,
  id: string,
  patch: { title?: string; summary?: string; description?: string | null; startsAt?: Date | null; endsAt?: Date },
): Promise<CampaignWriteResult> {
  return inTransaction(pool, async (client) => {
    const loaded = await loadForWrite(client, viewer, id);
    if (loaded.status !== "ok") return loaded;
    const r = loaded.row;
    const now = new Date();
    const state = campaignState(asScope(r), now);
    if (state === "closed") return { status: "conflict" as const, error: CAMPAIGN_MESSAGES.closed };

    let startsAt = r.starts_at;
    if (patch.startsAt !== undefined) {
      const wanted = patch.startsAt === null || patch.startsAt.getTime() < now.getTime() ? now : patch.startsAt;
      if (state === "running") {
        if (patch.startsAt !== null && patch.startsAt.getTime() !== r.starts_at.getTime()) return { status: "invalid" as const, error: CAMPAIGN_MESSAGES.startFixed };
      } else {
        startsAt = wanted;
      }
    }
    const endsAt = patch.endsAt ?? r.ends_at;
    if (patch.endsAt !== undefined && endsAt.getTime() <= now.getTime()) return { status: "invalid" as const, error: CAMPAIGN_MESSAGES.endInPast };
    const datesChanged = startsAt.getTime() !== r.starts_at.getTime() || endsAt.getTime() !== r.ends_at.getTime();
    if (datesChanged) {
      const bound = checkRunLength(startsAt, endsAt);
      if (bound) return { status: "invalid" as const, error: bound };
      const cap = await checkCap(client, r.scope, r.namespace_id, { startsAt, endsAt }, r.id);
      if (cap) return { status: "conflict" as const, error: cap };
    }

    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    const title = patch.title ?? r.title;
    const summary = patch.summary ?? r.summary;
    const description = patch.description !== undefined ? patch.description : r.description;
    if (title !== r.title) Object.assign(before, { title: r.title }), Object.assign(after, { title });
    if (summary !== r.summary) Object.assign(before, { summary: r.summary }), Object.assign(after, { summary });
    if (startsAt.getTime() !== r.starts_at.getTime()) Object.assign(before, { startsAt: r.starts_at.toISOString() }), Object.assign(after, { startsAt: startsAt.toISOString() });
    if (endsAt.getTime() !== r.ends_at.getTime()) Object.assign(before, { endsAt: r.ends_at.toISOString() }), Object.assign(after, { endsAt: endsAt.toISOString() });
    const descriptionChanged = description !== r.description;
    if (Object.keys(after).length === 0 && !descriptionChanged) return { status: "ok" as const, id };

    await client.query(
      // A moved end re-arms nothing: the closing-soon stamp stays as it is (§48.9).
      `update campaigns set title = $2, summary = $3, description = $4, starts_at = $5, ends_at = $6, updated_at = now() where id = $1`,
      [id, title, summary, description, startsAt, endsAt],
    );
    await appendAudit(client, {
      actorUserId: viewer.userId,
      action: "campaign.updated",
      targetType: "campaign",
      targetId: id,
      before,
      after: { ...after, ...(descriptionChanged ? { descriptionChanged: true } : {}) },
    });
    return { status: "ok" as const, id };
  });
}

/** End now (§48.3): a running campaign's end becomes this moment. */
export async function endCampaign(pool: Pool, viewer: Viewer, id: string): Promise<CampaignWriteResult> {
  return inTransaction(pool, async (client) => {
    const loaded = await loadForWrite(client, viewer, id);
    if (loaded.status !== "ok") return loaded;
    if (campaignState(asScope(loaded.row), new Date()) !== "running") return { status: "conflict" as const, error: CAMPAIGN_MESSAGES.notRunning };
    await endRow(client, loaded.row, viewer.userId, "manual");
    return { status: "ok" as const, id };
  });
}

async function endRow(client: PoolClient, r: CampaignRecord, actorUserId: string, trigger: "manual" | "namespace_archived"): Promise<void> {
  const { rows } = await client.query<{ ends_at: Date }>(`update campaigns set ends_at = now(), ended_by = $2, updated_at = now() where id = $1 returning ends_at`, [r.id, actorUserId]);
  await appendAudit(client, {
    actorUserId,
    action: "campaign.ended",
    targetType: "campaign",
    targetId: r.id,
    before: { endsAt: r.ends_at.toISOString() },
    after: { endsAt: rows[0]!.ends_at.toISOString(), trigger },
  });
}

async function deleteRow(client: PoolClient, r: CampaignRecord, actorUserId: string, trigger: "manual" | "namespace_archived"): Promise<number> {
  await client.query(`delete from campaign_dismissals where campaign_id = $1`, [r.id]);
  const follows = await client.query(`delete from campaign_follows where campaign_id = $1`, [r.id]);
  // Unsent e-mails about it; its inbox rows go with the row (ON DELETE CASCADE).
  await client.query(`delete from notification_outbox where sent_at is null and payload->>'campaignId' = $1`, [r.id]);
  await client.query(`delete from campaigns where id = $1`, [r.id]);
  const followerCount = follows.rowCount ?? 0;
  await appendAudit(client, {
    actorUserId,
    action: "campaign.deleted",
    targetType: "campaign",
    targetId: r.id,
    before: { title: r.title, scope: r.scope, namespaceId: r.namespace_id, startsAt: r.starts_at.toISOString(), endsAt: r.ends_at.toISOString() },
    after: { followerCount, trigger },
  });
  return followerCount;
}

/** Delete (§48.3): only while no challenge — a trashed one counts — is in it. */
export async function deleteCampaign(pool: Pool, viewer: Viewer, id: string): Promise<CampaignWriteResult> {
  return inTransaction(pool, async (client) => {
    const loaded = await loadForWrite(client, viewer, id);
    if (loaded.status !== "ok") return loaded;
    const { rows } = await client.query(`select 1 from challenges where campaign_id = $1 limit 1`, [id]);
    if (rows.length > 0) return { status: "conflict" as const, error: CAMPAIGN_MESSAGES.hasChallenges };
    await deleteRow(client, loaded.row, viewer.userId, "manual");
    return { status: "ok" as const, id };
  });
}

/** §48.3 archiving a namespace, inside the archive's transaction: its running campaign ends now,
 *  its scheduled ones (which hold no challenge) are deleted. */
export async function settleCampaignsOnArchive(client: PoolClient, namespaceId: string, actorUserId: string): Promise<void> {
  const { rows } = await client.query<CampaignRecord>(
    `select ${CAMPAIGN_COLS} ${CAMPAIGN_FROM} where k.namespace_id = $1 and k.ends_at > now() for update of k`,
    [namespaceId],
  );
  const now = new Date();
  for (const r of rows) {
    const state = campaignState(asScope(r), now);
    if (state === "running") await endRow(client, r, actorUserId, "namespace_archived");
    else if (state === "scheduled") {
      const { rows: held } = await client.query(`select 1 from challenges where campaign_id = $1 limit 1`, [r.id]);
      if (held.length === 0) await deleteRow(client, r, actorUserId, "namespace_archived");
    }
  }
}

// ── The closing note (§48.7) ─────────────────────────────────────────────────────────────

export async function setCampaignNote(pool: Pool, viewer: Viewer, id: string, text: string | null): Promise<CampaignWriteResult> {
  return inTransaction(pool, async (client) => {
    const loaded = await loadForWrite(client, viewer, id);
    if (loaded.status !== "ok") return loaded;
    if (campaignState(asScope(loaded.row), new Date()) !== "closed") return { status: "conflict" as const, error: "The closing note can be written once the campaign has closed." };
    const hadNote = loaded.row.closing_note !== null;
    if (text === loaded.row.closing_note) return { status: "ok" as const, id };
    await client.query(
      `update campaigns set closing_note = $2, closing_note_by = case when $2::text is null then null else $3::uuid end,
              closing_note_at = case when $2::text is null then null else now() end
        where id = $1`,
      [id, text, viewer.userId],
    );
    await appendAudit(client, { actorUserId: viewer.userId, action: "campaign.note_changed", targetType: "campaign", targetId: id, after: { hadNote, hasNote: text !== null } });
    return { status: "ok" as const, id };
  });
}

/** §48.7 the AI draft's input, for a manager of a closed campaign. */
export async function campaignNoteDraftInput(
  pool: Pool,
  viewer: Viewer,
  id: string,
  allowRestricted: boolean,
): Promise<
  | { status: "ok"; campaign: { title: string; summary: string }; challenges: { title: string; description: string; status: string; impactArea: string }[]; omittedRestricted: boolean }
  | { status: "not_found" | "forbidden" | "not_closed" }
> {
  const r = await loadVisibleCampaign(pool, viewer, id);
  if (!r) return { status: "not_found" };
  if (!canManageCampaign(viewer.roles, asScope(r))) return { status: "forbidden" };
  if (campaignState(asScope(r), new Date()) !== "closed") return { status: "not_closed" };
  const visibilities = r.scope === "org" ? ["org"] : ["org", "namespace"];
  const { rows } = await pool.query<{ title: string; description: string; status: string; visibility: string; ia: string }>(
    `select c.title, left(c.description, 1000) as description, c.status, c.visibility, ia.name as ia
       from challenges c join impact_areas ia on ia.id = c.impact_area_id
      where c.campaign_id = $1 and c.trashed_at is null and c.status not in ('awaiting_triage', 'withdrawn')
        and c.visibility = any($2::text[])
      order by c.created_at desc limit 60`,
    [r.id, visibilities],
  );
  const restricted = rows.filter((x) => x.visibility === "namespace");
  const kept = allowRestricted ? rows : rows.filter((x) => x.visibility === "org");
  return {
    status: "ok",
    campaign: { title: r.title, summary: r.summary },
    challenges: kept.map((x) => ({ title: x.title, description: x.description, status: x.status, impactArea: x.ia })),
    omittedRestricted: !allowRestricted && restricted.length > 0,
  };
}

// ── Following and hiding (§48.5, §48.8) ──────────────────────────────────────────────────

export type ToggleResult = { status: "ok"; value: boolean } | { status: "not_found" } | { status: "scheduled" };

export async function setCampaignFollow(pool: Pool, viewer: Viewer, id: string, following: boolean): Promise<ToggleResult> {
  const r = await loadVisibleCampaign(pool, viewer, id);
  if (!r) return { status: "not_found" };
  if (following) {
    if (campaignState(asScope(r), new Date()) === "scheduled") return { status: "scheduled" };
    await pool.query(`insert into campaign_follows (user_id, campaign_id) values ($1, $2) on conflict do nothing`, [viewer.userId, id]);
  } else {
    await pool.query(`delete from campaign_follows where user_id = $1 and campaign_id = $2`, [viewer.userId, id]);
  }
  return { status: "ok", value: following };
}

export async function setCampaignHidden(pool: Pool, viewer: Viewer, id: string, hidden: boolean): Promise<ToggleResult> {
  const r = await loadVisibleCampaign(pool, viewer, id);
  if (!r) return { status: "not_found" };
  if (hidden) await pool.query(`insert into campaign_dismissals (user_id, campaign_id) values ($1, $2) on conflict do nothing`, [viewer.userId, id]);
  else await pool.query(`delete from campaign_dismissals where user_id = $1 and campaign_id = $2`, [viewer.userId, id]);
  return { status: "ok", value: hidden };
}

// ── A challenge's campaign (§48.4) ───────────────────────────────────────────────────────

/** §48.4 the author's pick at submission or in the edit window: the campaign must be running,
 *  visible to the author and eligible for the namespace. Null = fine; the 422 message otherwise. */
export async function checkAuthorCampaign(db: Db, viewer: Viewer, campaignId: string, namespaceId: string): Promise<string | null> {
  const { rows } = await db.query<CampaignRecord>(`select ${CAMPAIGN_COLS} ${CAMPAIGN_FROM} where k.id = $1`, [campaignId]);
  const r = rows[0];
  const now = new Date();
  if (!r) return CAMPAIGN_MESSAGES.notOpen;
  const visible = canSeeCampaign(viewer, asScope(r), now);
  if (!visible || campaignState(asScope(r), now) !== "running") return CAMPAIGN_MESSAGES.notOpen;
  if (!canAuthorPickCampaign(asScope(r), namespaceId, visible, now)) return CAMPAIGN_MESSAGES.otherNamespace;
  return null;
}

export type SetChallengeCampaignResult =
  | { status: "ok"; challengeId: string; campaign: CampaignRef | null; added: boolean; isValid: boolean }
  | { status: "unchanged"; challengeId: string; campaign: CampaignRef | null }
  | { status: "not_found" | "trashed" | "forbidden" }
  | { status: "ineligible"; reason: Exclude<CampaignEligibility, "ok"> };

/** An admin's curation (§48.4): replace one challenge's campaign. Not a content edit — neither
 *  `updated_at` nor `edited_at` moves. Audited `challenge.campaign_changed`. */
export async function setChallengeCampaign(
  pool: Pool,
  admin: Viewer,
  number: string,
  campaignId: string | null,
  via: "detail" | "bulk",
): Promise<SetChallengeCampaignResult> {
  if (!isEntityNumber(number)) return { status: "not_found" };
  return inTransaction(pool, async (client) => {
    const { rows } = await client.query<ChallengeVisibilityColumns & { created_at: Date; campaign_id: string | null; old_title: string | null }>(
      `select ${CHALLENGE_VIS_COLS}, c.created_at, c.campaign_id, (select k.title from campaigns k where k.id = c.campaign_id) as old_title
         from challenges c where c.number = $1 for update of c`,
      [number],
    );
    const row = rows[0];
    if (!row || !isChallengeRowVisible(admin, row)) return { status: "not_found" as const };
    if (row.trashed) return { status: "trashed" as const };
    if (!admin.roles.isNamespaceAdmin(row.namespace_id)) return { status: "forbidden" as const };
    const now = new Date();
    if (row.campaign_id === campaignId) {
      const current = campaignId ? await loadVisibleCampaign(client, admin, campaignId) : null;
      return { status: "unchanged" as const, challengeId: row.id, campaign: current ? { id: current.id, title: current.title, state: campaignState(asScope(current), now) } : null };
    }
    let next: CampaignRecord | null = null;
    if (campaignId !== null) {
      const { rows: k } = await client.query<CampaignRecord>(`select ${CAMPAIGN_COLS} ${CAMPAIGN_FROM} where k.id = $1`, [campaignId]);
      const r = k[0];
      const eligibility: CampaignEligibility = r
        ? checkCampaignEligibility(asScope(r), { namespaceId: row.namespace_id, createdAt: row.created_at }, canSeeCampaign(admin, asScope(r), now), now)
        : "not_available";
      if (eligibility !== "ok") return { status: "ineligible" as const, reason: eligibility };
      next = r!;
    }
    await client.query(`update challenges set campaign_id = $2 where id = $1`, [row.id, campaignId]);
    await appendAudit(client, {
      actorUserId: admin.userId,
      action: "challenge.campaign_changed",
      targetType: "challenge",
      targetId: row.id,
      before: { from: row.campaign_id ? { id: row.campaign_id, title: row.old_title } : null },
      after: { to: next ? { id: next.id, title: next.title } : null, via },
    });
    return {
      status: "ok" as const,
      challengeId: row.id,
      campaign: next ? { id: next.id, title: next.title, state: campaignState(asScope(next), now) } : null,
      added: next !== null,
      isValid: (row.status as ChallengeStatus) === "valid",
    };
  });
}

export type BulkCampaignOutcome = "ok" | "unchanged" | "not_eligible" | "not_found" | "forbidden";

/** §48.10 bulk Add to / Remove from campaign (remove takes each challenge out of whatever campaign
 *  it is in): each changed item audited on its own (`via: "bulk"`);
 *  `onAdded` fires event 33 for each challenge put into the campaign, as the single control does. */
export async function bulkChangeCampaign(
  pool: Pool,
  admin: Viewer,
  numbers: string[],
  action: "add" | "remove",
  campaignId: string | null,
  onAdded: (challengeId: string) => Promise<void>,
): Promise<{ number: string; status: BulkCampaignOutcome }[]> {
  const out: { number: string; status: BulkCampaignOutcome }[] = [];
  for (const number of numbers) {
    let status: BulkCampaignOutcome;
    const result = await setChallengeCampaign(pool, admin, number, action === "add" ? campaignId : null, "bulk");
    if (result.status === "ok") {
      status = "ok";
      if (result.added && result.isValid) await onAdded(result.challengeId);
    } else if (result.status === "unchanged") status = "unchanged";
    else if (result.status === "ineligible") status = "not_eligible";
    else if (result.status === "trashed") status = "not_found";
    else status = result.status;
    out.push({ number: formatChallengeNumber(number), status });
  }
  return out;
}
