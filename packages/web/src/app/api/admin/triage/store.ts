// Data layer for /api/admin/triage (INNOBOX_SPEC.md §14.1): the namespace triage queue,
// bulk assign/status actions, and CSV export. Namespace admins see their own namespace(s)
// in full (canSeeChallenge already grants namespace admins visibility into every status,
// including awaiting_triage/withdrawn, so this view needs no extra visibility gate beyond
// "is this namespace one the viewer administers") — platform admins see every namespace.
// Bulk actions delegate to challenges/store.ts's single-item functions so every change is
// audited individually, exactly as if done one row at a time from the detail page — and fire the
// same §12.1 notifications (events 3/4/5 on a real transition, event 7 on an assignment change)
// through the shared builders in lib/notify-events.
import type { Pool } from "pg";
import {
  canAssignAtStatus,
  challengeAffectedPeopleSql,
  challengeHasOpenSolutionSql,
  challengeOverTargetSql,
  challengeWaiting,
  countOverTarget,
  getStatusTargets,
  listOverTarget,
  solutionWaiting,
  challengeReachSql,
  challengeTeamJsonSql,
  escapeLike,
  formatChallengeNumber,
  formatSolutionNumber,
  maskAuthor,
  maskTeam,
  solutionTeamJsonSql,
  viaAgentOf,
  type ChallengeStatus,
  type ImpactFigures,
  type MaskedAuthor,
  type OverTargetFilters,
  type OverTargetScope,
  type StatusTargets,
  type Waiting,
  type RoleSet,
  type CampaignRef,
  type TeamMemberRow,
  type TopicRef,
  type ViaAgent,
} from "@innobox/shared";
import { appendAudit } from "../../../../lib/audit";
import { getImpactSettings } from "../../../../lib/impact-settings";
import { countingImpactByChallenge } from "../../../../lib/impact-totals";
import type { NotifyContext } from "../../../../lib/notify";
import { logNotifyFailure, notifyAssignmentChanged, notifyChallengeStatusChanged, notifyTopicFollowers } from "../../../../lib/notify-events";
import { attachDuplicateRefs, setChallengeAssigneeLean, setChallengeStatusLean, teamNameMatchSql, type DuplicateRef, type Viewer } from "../../challenges/store";
import { isEntityNumber } from "../../challenges/validation";
import { CAMPAIGN_ROW_SQL, campaignRefFor, campaignVisibilitySql, pushCampaignFilter, type CampaignRowJson } from "../../campaigns/refs";

export interface TriageRow {
  number: string;
  title: string;
  /** The first member of the team (§39.7), masked — the `author*` fields below describe them. */
  authorDisplayName: string;
  authorAnonymous: boolean;
  /** Anonymity-safe (§9/§13.6): null when the author is anonymous — never the real id. */
  authorId: string | null;
  /** §13.6 greyed bubble: the author's `users.active`. Absent when anonymous (invariant 3). */
  authorActive?: boolean;
  /** §13.6 "Deleted User" bubble: the author is GDPR-scrubbed. Absent when anonymous. */
  authorScrubbed?: boolean;
  /** §24.6: accepted from the public form — "External submission" with the neutral bubble. */
  authorExternal?: true;
  /** §39.7: every member in team order, masked — the compact form's "+N" and stacked bubbles, and
   *  the CSV's author cell. */
  authors: MaskedAuthor[];
  status: ChallengeStatus;
  impactAreaName: string;
  /** §34.6: the challenge's topics, alphabetical — retired ones included (`active: false`). */
  topics: TopicRef[];
  /** §50.10: the challenge's campaign — null unless the admin can see the campaign. */
  campaign: CampaignRef | null;
  namespaceSlug: string;
  assigneeDisplayName: string | null;
  assigneeId: string | null;
  /** §13.6: the assignee's `users.active`; null when unassigned. */
  assigneeActive: boolean | null;
  /** §13.6: the assignee is GDPR-scrubbed; null when unassigned. */
  assigneeScrubbed: boolean | null;
  createdAt: string;
  /** §25.8 "via agent" tag (client name masked on an anonymous item). */
  viaAgent: ViaAgent;
  /** §26.5 the challenge's all-time hype points — present only while hype is on. */
  hype?: number;
  /** §41.4: about how many people the challenge affects, and how many colleagues said so. */
  reach: number;
  affectedPeople: number;
  /** §42.5: a duplicate's original — only when the admin can see it (the export's Duplicate of). */
  duplicateOf: DuplicateRef | null;
  /** §48.8: the counting impact of the challenge's implemented solution — set by the export only. */
  impact?: ImpactFigures | null;
  /** §52.10: the waiting time against the targets — present only while the challenge has one. Every
   *  viewer of the queue administers the row's namespace and so reviews it (§52.3). */
  waiting?: Waiting;
  /** §52.5: the status change the wait counts from — present exactly when `waiting` is. */
  statusChangedAt?: string;
}

/** §41.5, §52.5: the queue's sorts — newest first (the default), by reach, by the people count, or by
 *  longest wait. */
export const TRIAGE_SORTS = ["newest", "widest_reach", "most_people", "longest_wait"] as const;
export type TriageSort = (typeof TRIAGE_SORTS)[number];

export interface TriageFilters {
  namespaceId?: string;
  status?: ChallengeStatus;
  authorName?: string;
  assigneeId?: string | "unassigned";
  number?: string;
  /** §34.6: a topic's id, or "none" for challenges with no topic. */
  topicId?: string | "none";
  /** §50.10: a campaign's id, or "none" for challenges in no campaign the admin can see. */
  campaignId?: string | "none";
  /** §41.5: absent means newest first. Carried here so the export follows the queue's order. */
  sort?: TriageSort;
  /** §52.5: only the challenges that are over target (`overTarget=1`). */
  overTarget?: true;
}

/** The targets and the clock one read judges every row by (§52.2). */
export interface WaitingContext {
  targets: StatusTargets;
  now: Date;
}

async function waitingContext(pool: Pool): Promise<WaitingContext> {
  return { targets: await getStatusTargets(pool), now: new Date() };
}

/** §52.10: `waiting` is absent — not null — on an item with no waiting time. The status change it
 *  counts from rides beside it, for the waiting text's tooltip (§52.5), on the same terms. */
function waitingField(waiting: Waiting | null, statusChangedAt: Date): { waiting?: Waiting; statusChangedAt?: string } {
  return waiting ? { waiting, statusChangedAt: statusChangedAt.toISOString() } : {};
}

/** The ORDER BY of the queue and its export over the `TRIAGE_SELECT` subquery `alias` (§41.5): reach
 *  descending, ties newest first; the people count descending, ties by reach and then newest first —
 *  one mark of 1,000 cannot outrank many colleagues there; or newest first. */
export function triageOrderBy(sort: TriageSort | undefined, alias: string): string {
  if (sort === "widest_reach") return `${alias}.reach desc, ${alias}.created_at desc`;
  if (sort === "most_people") return `${alias}.affected_people desc, ${alias}.reach desc, ${alias}.created_at desc`;
  // §52.5: longest wait first — status_changed_at ascending, then the lower number; challenges with
  // no waiting time last, newest first. The queue never holds a trashed row, so the status decides.
  if (sort === "longest_wait") {
    const waits = `${alias}.status in ('awaiting_triage', 'in_review', 'needs_improvement', 'meeting_scheduled', 'valid')`;
    return `(case when ${waits} then 0 else 1 end), (case when ${waits} then ${alias}.status_changed_at end) asc, (case when ${waits} then ${alias}.number::bigint end) asc, ${alias}.created_at desc`;
  }
  return `${alias}.created_at desc`;
}

/** Namespace ids the viewer may administer, or "all" for platform admins. Empty array means
 *  the viewer has no admin namespace at all (route should 403/return nothing). */
export function adminNamespaceIds(roles: RoleSet): string[] | "all" {
  if (roles.isPlatformAdmin) return "all";
  return [...new Set(roles.grants.filter((g) => g.role === "namespace_admin" && g.namespaceId !== null).map((g) => g.namespaceId as string))];
}

/** Shared WHERE-clause construction for both the paginated queue view and the (unpaginated,
 *  capped) CSV export — one place decides what "matches this filter, for this viewer" means.
 *  `null` return means "viewer has no admin namespace at all" or "requested a namespace they
 *  don't administer" — both fold to an empty result, same anti-oracle treatment as elsewhere. */
function buildTriageQuery(viewer: Viewer, filters: TriageFilters, ctx: WaitingContext): { whereClause: string; params: unknown[] } | null {
  const adminNs = adminNamespaceIds(viewer.roles);
  if (adminNs !== "all" && adminNs.length === 0) return null;

  const params: unknown[] = [];
  const push = (v: unknown): string => {
    params.push(v);
    return `$${params.length}`;
  };
  // §10.4: the queue, its CSV export and the bulk actions never see a trashed challenge.
  const conditions: string[] = [`c.trashed_at is null`];

  if (filters.namespaceId) {
    if (adminNs !== "all" && !adminNs.includes(filters.namespaceId)) return null;
    conditions.push(`c.namespace_id = ${push(filters.namespaceId)}`);
  } else if (adminNs !== "all") {
    conditions.push(`c.namespace_id = ANY(${push(adminNs)}::uuid[])`);
  }

  if (filters.status) conditions.push(`c.status = ${push(filters.status)}`);
  if (filters.number) conditions.push(`c.number::text = ${push(filters.number)}`);
  if (filters.authorName) {
    // Anonymity-safety (mirrors challenges/store.ts): the filter must never distinguish
    // "no match" from "hidden because anonymous", so anonymous rows are excluded outright.
    // §2.4: the name is a literal substring — `%`, `_` and `\` match themselves. §39.12: any member.
    conditions.push(`c.is_anonymous = false and ${teamNameMatchSql("challenge", push(`%${escapeLike(filters.authorName)}%`))}`);
  }
  if (filters.assigneeId === "unassigned") {
    conditions.push(`c.assignee_id is null`);
  } else if (filters.assigneeId) {
    conditions.push(`c.assignee_id = ${push(filters.assigneeId)}`);
  }
  if (filters.topicId === "none") {
    conditions.push(`not exists (select 1 from challenge_topics ct where ct.challenge_id = c.id)`);
  } else if (filters.topicId) {
    conditions.push(`exists (select 1 from challenge_topics ct where ct.challenge_id = c.id and ct.topic_id = ${push(filters.topicId)})`);
  }
  // §50.10, §50.11: a campaign the admin cannot see reads as none — "No campaign" includes it, and
  // filtering by its id matches nothing, exactly as an unknown id.
  if (filters.campaignId === "none") {
    conditions.push(`not exists (select 1 from campaigns k where k.id = c.campaign_id and ${campaignVisibilitySql(viewer, push)})`);
  } else if (filters.campaignId) {
    pushCampaignFilter({ campaignId: filters.campaignId }, viewer, push, conditions);
  }

  // §52.5: the over-target filter — the arithmetic's SQL twin, on this read's targets and clock.
  if (filters.overTarget) conditions.push(challengeOverTargetSql("c", push(JSON.stringify(ctx.targets)), push(ctx.now.toISOString())));

  return { whereClause: conditions.length ? `where ${conditions.join(" and ")}` : "", params };
}

interface TriageQueryRow {
  number: string;
  title: string;
  author_id: string | null;
  author_display_name: string | null;
  author_active: boolean | null;
  author_scrubbed: boolean | null;
  external_company: string | null;
  is_anonymous: boolean;
  team: TeamMemberRow[];
  status: ChallengeStatus;
  impact_area_name: string;
  topics: TopicRef[];
  campaign_row: CampaignRowJson | null;
  namespace_slug: string;
  assignee_id: string | null;
  assignee_display_name: string | null;
  assignee_active: boolean | null;
  assignee_scrubbed: boolean | null;
  created_at: Date;
  mcp_client_name: string | null;
  hype_points: number;
  reach: number;
  affected_people: number;
  duplicate_of_id: string | null;
  status_changed_at: Date;
  has_open_solution: boolean;
}

/** The `author*` fields of a triage row — the first member of the team, masked (§9, §39.7). */
function authorFields(author: MaskedAuthor) {
  return {
    authorDisplayName: author.displayName,
    authorAnonymous: author.anonymous,
    // Anonymity-safe: never expose the real author id — nor their account state — for an
    // anonymous item (§9, invariant 3).
    authorId: author.userId,
    ...(author.anonymous || author.external ? {} : { authorActive: author.active, authorScrubbed: author.scrubbed }),
    ...(author.external ? { authorExternal: true as const } : {}),
  };
}

function toTriageRow(row: TriageQueryRow, viewer: Viewer, ctx: WaitingContext, withHype = false): TriageRow {
  // The one projection (§9 masking, §24.6 external label, §39.7 team) every author surface uses.
  const authors = maskTeam(
    maskAuthor({
      isAnonymous: row.is_anonymous,
      authorId: row.author_id,
      authorDisplayName: row.author_display_name,
      authorActive: row.author_active,
      authorScrubbed: row.author_scrubbed,
      externalCompany: row.external_company,
    }),
    row.team ?? [],
  );
  return {
    number: formatChallengeNumber(row.number),
    title: row.title,
    ...authorFields(authors[0]!),
    authors,
    status: row.status,
    impactAreaName: row.impact_area_name,
    topics: row.topics ?? [],
    campaign: campaignRefFor(viewer, row.campaign_row),
    namespaceSlug: row.namespace_slug,
    assigneeDisplayName: row.assignee_display_name,
    assigneeId: row.assignee_id,
    assigneeActive: row.assignee_id === null ? null : row.assignee_active,
    assigneeScrubbed: row.assignee_id === null ? null : row.assignee_scrubbed,
    createdAt: row.created_at.toISOString(),
    viaAgent: viaAgentOf(row.mcp_client_name, row.is_anonymous),
    ...(withHype ? { hype: row.hype_points } : {}),
    reach: row.reach,
    affectedPeople: row.affected_people,
    // §42.5: resolved per viewer by withDuplicateRefs.
    duplicateOf: null,
    ...waitingField(
      challengeWaiting({ status: row.status, statusChangedAt: row.status_changed_at, trashed: false, hasOpenSolution: row.has_open_solution }, ctx.targets, ctx.now),
      row.status_changed_at,
    ),
  };
}

/** §42.5: fill each row's `duplicateOf` — the original's number only when the viewer can see it. */
async function withDuplicateRefs(pool: Pool, viewer: Viewer, raw: readonly TriageQueryRow[], rows: TriageRow[]): Promise<TriageRow[]> {
  return attachDuplicateRefs(pool, viewer, rows, raw.map((r) => r.duplicate_of_id));
}

const TRIAGE_SELECT = `
  select c.number::text, c.title, c.author_id, u.display_name as author_display_name, u.active as author_active, u.scrubbed_at is not null as author_scrubbed,
         ps.company as external_company, c.is_anonymous, ${challengeTeamJsonSql("c")} as team, c.status,
         ia.name as impact_area_name, ns.slug as namespace_slug, c.assignee_id, au.display_name as assignee_display_name,
         au.active as assignee_active, au.scrubbed_at is not null as assignee_scrubbed,
         c.created_at, c.mcp_client_name,
         (select coalesce(json_agg(json_build_object('id', t.id, 'name', t.name, 'active', t.active) order by lower(t.name)), '[]'::json)
            from challenge_topics ct join topics t on t.id = ct.topic_id where ct.challenge_id = c.id) as topics,
         ${CAMPAIGN_ROW_SQL} as campaign_row,
         (select coalesce(sum(h.weight), 0)::int from hypes h where h.parent_type = 'challenge' and h.parent_id = c.id) as hype_points,
         ${challengeReachSql("c")} as reach, ${challengeAffectedPeopleSql("c")} as affected_people,
         c.duplicate_of_id, c.status_changed_at, ${challengeHasOpenSolutionSql("c")} as has_open_solution
    from challenges c
    left join users u on u.id = c.author_id
    left join public_submissions ps on ps.id = c.public_submission_id
    join impact_areas ia on ia.id = c.impact_area_id
    join namespaces ns on ns.id = c.namespace_id
    left join users au on au.id = c.assignee_id
`;

export const TRIAGE_PAGE_SIZE_DEFAULT = 50;
export const TRIAGE_PAGE_SIZE_MAX = 100;
/** Export stays capped at the same ceiling the un-paginated queue used to have — a single
 *  filtered view is never realistically larger than this at InnoBox's scale, and it bounds
 *  the CSV response size regardless. */
const TRIAGE_EXPORT_MAX = 500;

export interface TriagePage {
  rows: TriageRow[];
  total: number;
  page: number;
  pageSize: number;
}

export async function listTriageQueue(
  pool: Pool,
  viewer: Viewer,
  filters: TriageFilters,
  pagination: { page: number; pageSize: number } = { page: 1, pageSize: TRIAGE_PAGE_SIZE_DEFAULT },
  opts: { hype?: boolean } = {},
): Promise<TriagePage> {
  const ctx = await waitingContext(pool);
  const query = buildTriageQuery(viewer, filters, ctx);
  const { page, pageSize } = pagination;
  if (!query) return { rows: [], total: 0, page, pageSize };

  const { whereClause, params } = query;
  const offset = (page - 1) * pageSize;
  // count(*) over() rides along in the same query — one round trip instead of a separate
  // count query — then gets stripped off before mapping to the public TriageRow shape.
  const { rows } = await pool.query<TriageQueryRow & { total_count: string }>(
    `select *, count(*) over()::text as total_count from (
       ${TRIAGE_SELECT}
       ${whereClause}
     ) t
     order by ${triageOrderBy(filters.sort, "t")}
     limit ${pageSize} offset ${offset}`,
    params,
  );

  return {
    rows: await withDuplicateRefs(pool, viewer, rows, rows.map((r) => toTriageRow(r, viewer, ctx, opts.hype === true))),
    total: rows.length > 0 ? Number(rows[0]!.total_count) : 0,
    page,
    pageSize,
  };
}

export interface BulkActionOutcome {
  number: string;
  /** `own_item` cannot occur for an admin (they free-set, §39.5); it keeps the union closed. */
  status: "ok" | "forbidden" | "own_item" | "not_found" | "invalid" | "terminal_status" | "unknown_user" | "assignee_cannot_see" | "external_no_author";
}

/** Bulk actions are independent per-item transactions (each individually audited) — running
 *  them fully sequentially wastes wall-clock time waiting on round-trips one at a time, but
 *  running all of them at once could exhaust the pool on a large selection. This chunks the
 *  concurrency to a modest width instead. */
const BULK_CONCURRENCY = 10;

async function runInChunks<T, R>(items: T[], concurrency: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  async function worker(): Promise<void> {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await fn(items[index]!);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}

/** How the bulk actions resolve a recipient's roles for the §12.1 visibility drop — injected (the
 *  route passes `resolveRolesForUser`) so this module stays free of the session layer. */
export type ResolveRoles = NotifyContext["resolveRoles"];

export async function bulkSetStatus(
  pool: Pool,
  admin: Viewer,
  numbers: string[],
  newStatus: string,
  resolveRoles: ResolveRoles,
): Promise<BulkActionOutcome[]> {
  const notify: NotifyContext = { pool, actorId: admin.userId, resolveRoles };
  return runInChunks(numbers, BULK_CONCURRENCY, async (number) => {
    const result = await setChallengeStatusLean(pool, admin, number, newStatus);
    // §7.2: "a real transition fires the same §12.1 notifications regardless of mode" — the bulk
    // path included. A no-op (already at that status) is not a transition and fires nothing.
    if (result.status === "ok" && result.changed) {
      await notifyChallengeStatusChanged(notify, { number }, newStatus).catch(logNotifyFailure("bulk status notification failed"));
    }
    // §34.5 event 18: a first entry into `valid` tells the followers of the challenge's topics.
    if (result.status === "ok" && result.opened) {
      await notifyTopicFollowers(notify, result.challengeId, { via: "opening" }).catch(logNotifyFailure("bulk topic notification failed"));
    }
    // Bulk actions are admin-only, so `illegal_transition` can't occur (admins free-set) — it's
    // folded into "invalid" alongside invalid_status purely to keep the outcome union closed.
    // `external_no_author` (§24.6) is its own outcome: the row is skipped, the rest proceed.
    // A trashed challenge is not on the queue (§10.4), so it answers like a missing one.
    return {
      number: formatChallengeNumber(number),
      status:
        result.status === "ok"
          ? "ok"
          : result.status === "invalid_status" || result.status === "illegal_transition" || result.status === "use_mark_duplicate"
            ? "invalid"
            : result.status === "trashed"
              ? "not_found"
              : result.status,
    };
  });
}

export async function bulkAssign(
  pool: Pool,
  admin: Viewer,
  numbers: string[],
  assigneeUserId: string | null,
  resolveRoles: ResolveRoles,
): Promise<BulkActionOutcome[]> {
  const notify: NotifyContext = { pool, actorId: admin.userId, resolveRoles };
  return runInChunks(numbers, BULK_CONCURRENCY, async (number) => {
    // The prior assignee is read first so a reassignment can tell them they were unassigned
    // (§12.1 event 7). The store's own load below re-checks visibility and RBAC, and nothing read
    // here reaches the caller unless that check passed.
    const prior = isEntityNumber(number)
      ? (await pool.query<{ id: string; assignee_id: string | null; title: string }>(`select id, assignee_id, title from challenges where number = $1`, [number])).rows
      : [];
    const result = await setChallengeAssigneeLean(pool, admin, number, assigneeUserId, resolveRoles);
    // The new assignee's auto-follow (§12.3) happens inside the store's shared assignment write,
    // exactly as on the detail page.
    if (result.status === "ok" && prior[0]) {
      await notifyAssignmentChanged(notify, { id: prior[0].id, number, title: prior[0].title }, prior[0].assignee_id, assigneeUserId).catch(
        logNotifyFailure("bulk assignment notification failed"),
      );
    }
    return { number: formatChallengeNumber(number), status: result.status === "ok" ? "ok" : result.status === "trashed" ? "not_found" : result.status };
  });
}

/** CSV export of the current filtered view (§14.1) — anonymous authors masked, audited with
 *  who/filter/row count. `canAssignAtStatus` is re-exported here purely so callers building
 *  the triage UI's assign-availability hint don't need a second import path. */
export { canAssignAtStatus };

/** The full filtered set (not the paginated queue view), capped at TRIAGE_EXPORT_MAX —
 *  exports must capture everything matching the filter, not just one page of it. */
export async function exportTriageCsv(
  pool: Pool,
  admin: Viewer,
  filters: TriageFilters,
): Promise<{ rows: TriageRow[]; /** §48.8: the platform currency while impact tracking is on, else null — no impact columns. */ impactCurrency: string | null }> {
  const ctx = await waitingContext(pool);
  const query = buildTriageQuery(admin, filters, ctx);
  const raw = query
    ? (
        await pool.query<TriageQueryRow>(
          // §41.5: the export follows the queue's current sort.
          `select * from (${TRIAGE_SELECT} ${query.whereClause}) t order by ${triageOrderBy(filters.sort, "t")} limit ${TRIAGE_EXPORT_MAX}`,
          query.params,
        )
      ).rows
    : [];
  // §42.5: the Duplicate of column names the original only when the exporter can see it.
  const rows = await withDuplicateRefs(pool, admin, raw, raw.map((r) => toTriageRow(r, admin, ctx)));
  // §48.8: three columns carry the counting impact of each challenge's implemented solution.
  const impactSettings = await getImpactSettings(pool);
  if (impactSettings.enabled) {
    const impacts = await countingImpactByChallenge(pool, raw.map((r) => r.number));
    raw.forEach((r, i) => {
      rows[i]!.impact = impacts.get(r.number) ?? null;
    });
  }

  await appendAudit(pool, {
    actorUserId: admin.userId,
    // `*.exported`, so the audit browser's Admin chip catches it (§15). Rows written under the
    // legacy name `admin.triage_exported` stay under that chip too — audit rows are immutable.
    action: "triage.exported",
    targetType: "challenge",
    after: { filters, rowCount: rows.length },
  });
  return { rows, impactCurrency: impactSettings.enabled ? impactSettings.currency : null };
}

// ── Attention badge (§14.4) ──────────────────────────────────────────────────────────────

/** The "unseen actionable items" count behind the Triage/Administration nav bubble (§14.4):
 *  `awaiting_triage` challenges + `proposed` solutions in the viewer's namespace(s) (platform
 *  admins: all) whose `status_changed_at` is newer than the viewer's `users.triage_seen_at`.
 *  A null `triage_seen_at` (never visited) counts everything currently actionable (epoch). The
 *  return is a bare integer — no identity leaks — and obeys the same namespace scoping as the
 *  queue (invariant 2). Zero for a non-admin (empty namespace set). */
export async function countTriageAttention(pool: Pool, viewer: Viewer): Promise<number> {
  const adminNs = adminNamespaceIds(viewer.roles);
  if (adminNs !== "all" && adminNs.length === 0) return 0;

  const params: unknown[] = [viewer.userId];
  let nsClause = "";
  if (adminNs !== "all") {
    params.push(adminNs);
    nsClause = `and c.namespace_id = any($${params.length}::uuid[])`;
  }
  const seen = `coalesce((select triage_seen_at from users where id = $1), 'epoch'::timestamptz)`;
  const { rows } = await pool.query<{ count: string }>(
    `select (
       (select count(*) from challenges c
          where c.status = 'awaiting_triage' and c.trashed_at is null and c.status_changed_at > ${seen} ${nsClause})
       +
       (select count(*) from solutions s join challenges c on c.id = s.challenge_id
          where s.status = 'proposed' and s.trashed_at is null and c.trashed_at is null and s.status_changed_at > ${seen} ${nsClause})
     )::text as count`,
    params,
  );
  return rows[0] ? Number(rows[0].count) : 0;
}

/** Stamp the viewer's triage_seen_at = now() — fired when they open the triage queue (§14.4),
 *  clearing the attention bubble until a newer actionable item arrives. */
export async function markTriageSeen(pool: Pool, userId: string): Promise<void> {
  await pool.query(`update users set triage_seen_at = now() where id = $1`, [userId]);
}

// ── Solutions tab (§14.1) ────────────────────────────────────────────────────────────────

export interface TriageSolutionRow {
  number: string;
  challengeNumber: string;
  challengeTitle: string;
  /** The first member of the solution's team (§39.7), masked. */
  authorDisplayName: string;
  authorAnonymous: boolean;
  /** Anonymity-safe (§9/§13.6): null when the solution author is anonymous. */
  authorId: string | null;
  /** §13.6 greyed bubble: the author's `users.active`. Absent when anonymous (invariant 3). */
  authorActive?: boolean;
  /** §13.6 "Deleted User" bubble: the author is GDPR-scrubbed. Absent when anonymous. */
  authorScrubbed?: boolean;
  /** §39.7: every member in team order, masked. */
  authors: MaskedAuthor[];
  impactAreaName: string;
  namespaceSlug: string;
  createdAt: string;
  /** §25.8 "via agent" tag (client name masked on an anonymous item). */
  viaAgent: ViaAgent;
  /** §26.5 the solution's all-time hype points — present only while hype is on. */
  hype?: number;
  /** §52.10: the waiting time — present only while the solution has one (its challenge `valid` or
   *  `solved`). */
  waiting?: Waiting;
  /** §52.5: the status change the wait counts from — present exactly when `waiting` is. */
  statusChangedAt?: string;
}

interface TriageSolutionQueryRow {
  number: string;
  challenge_number: string;
  challenge_title: string;
  author_id: string;
  author_display_name: string;
  author_active: boolean;
  author_scrubbed: boolean;
  is_anonymous: boolean;
  team: TeamMemberRow[];
  impact_area_name: string;
  namespace_slug: string;
  created_at: Date;
  mcp_client_name: string | null;
  hype_points: number;
  status_changed_at: Date;
  challenge_status: string;
}

function toTriageSolutionRow(row: TriageSolutionQueryRow, ctx: WaitingContext, withHype: boolean): TriageSolutionRow {
  const authors = maskTeam(
    maskAuthor({
      isAnonymous: row.is_anonymous,
      authorId: row.author_id,
      authorDisplayName: row.author_display_name,
      authorActive: row.author_active,
      authorScrubbed: row.author_scrubbed,
    }),
    row.team ?? [],
  );
  const { authorExternal: _external, ...author } = authorFields(authors[0]!);
  return {
    number: formatSolutionNumber(row.number),
    challengeNumber: formatChallengeNumber(row.challenge_number),
    challengeTitle: row.challenge_title,
    ...author,
    authors,
    impactAreaName: row.impact_area_name,
    namespaceSlug: row.namespace_slug,
    createdAt: row.created_at.toISOString(),
    viaAgent: viaAgentOf(row.mcp_client_name, row.is_anonymous),
    ...(withHype ? { hype: row.hype_points } : {}),
    ...waitingField(
      solutionWaiting({ status: "proposed", statusChangedAt: row.status_changed_at, trashed: false, challengeStatus: row.challenge_status, challengeTrashed: false }, ctx.targets, ctx.now),
      row.status_changed_at,
    ),
  };
}

export interface TriageSolutionsPage {
  rows: TriageSolutionRow[];
  total: number;
  page: number;
  pageSize: number;
}

/** The Solutions tab of the triage queue (§14.1): `proposed` solutions awaiting review, in the
 *  viewer's namespace(s) (platform admins: all). Same RBAC/visibility as the challenges tab;
 *  anonymous authors masked (§9). Navigational only — status changes live on the detail page. */
export async function listTriageSolutions(
  pool: Pool,
  viewer: Viewer,
  pagination: { page: number; pageSize: number } = { page: 1, pageSize: TRIAGE_PAGE_SIZE_DEFAULT },
  opts: { hype?: boolean } = {},
): Promise<TriageSolutionsPage> {
  const adminNs = adminNamespaceIds(viewer.roles);
  const { page, pageSize } = pagination;
  if (adminNs !== "all" && adminNs.length === 0) return { rows: [], total: 0, page, pageSize };
  const ctx = await waitingContext(pool);

  const params: unknown[] = [];
  const conditions = [`s.status = 'proposed'`, `s.trashed_at is null`, `c.trashed_at is null`];
  if (adminNs !== "all") {
    params.push(adminNs);
    conditions.push(`c.namespace_id = any($${params.length}::uuid[])`);
  }
  const offset = (page - 1) * pageSize;
  const { rows } = await pool.query<TriageSolutionQueryRow & { total_count: string }>(
    `select *, count(*) over()::text as total_count from (
       select s.number::text as number, c.number::text as challenge_number, c.title as challenge_title,
              s.author_id, u.display_name as author_display_name, u.active as author_active, u.scrubbed_at is not null as author_scrubbed, s.is_anonymous,
              ${solutionTeamJsonSql("s")} as team,
              ia.name as impact_area_name, ns.slug as namespace_slug, s.created_at, s.mcp_client_name,
              (select coalesce(sum(h.weight), 0)::int from hypes h where h.parent_type = 'solution' and h.parent_id = s.id) as hype_points,
              s.status_changed_at, c.status as challenge_status
         from solutions s
         join challenges c on c.id = s.challenge_id
         join users u on u.id = s.author_id
         join impact_areas ia on ia.id = c.impact_area_id
         join namespaces ns on ns.id = c.namespace_id
        where ${conditions.join(" and ")}
     ) t
     order by t.created_at desc
     limit ${pageSize} offset ${offset}`,
    params,
  );

  return {
    rows: rows.map((r) => toTriageSolutionRow(r, ctx, opts.hype === true)),
    total: rows.length > 0 ? Number(rows[0]!.total_count) : 0,
    page,
    pageSize,
  };
}

// ── Over target tab (§52.5) ──────────────────────────────────────────────────────────────

export const OVER_TARGET_TYPES = ["challenge", "solution"] as const;
export const OVER_TARGET_ASSIGNEES = ["unassigned", "me"] as const;

export interface OverTargetFiltersInput {
  type?: (typeof OVER_TARGET_TYPES)[number];
  assignee?: (typeof OVER_TARGET_ASSIGNEES)[number];
}

/** One row of the tab. No author: the tab names none (decision 21), so there is nothing to mask. */
export interface OverTargetItem {
  type: "challenge" | "solution";
  /** `CH-12`, or `SOL-34` for a solution. */
  number: string;
  challengeNumber: string;
  /** The challenge's title — a solution has none. */
  title: string;
  status: string;
  namespaceSlug: string;
  statusChangedAt: string;
  waiting: Waiting;
  assigneeId: string | null;
  assigneeDisplayName: string | null;
  assigneeActive: boolean | null;
  assigneeScrubbed: boolean | null;
}

export interface OverTargetPage {
  total: number;
  unfilteredTotal: number;
  page: number;
  pageSize: number;
  items: OverTargetItem[];
}

function overTargetScope(viewer: Viewer): OverTargetScope | null {
  const adminNs = adminNamespaceIds(viewer.roles);
  if (adminNs !== "all" && adminNs.length === 0) return null;
  return { namespaceIds: adminNs };
}

function overTargetFilters(viewer: Viewer, input: OverTargetFiltersInput): OverTargetFilters {
  return {
    ...(input.type ? { type: input.type } : {}),
    ...(input.assignee === "unassigned" ? { assignee: "unassigned" as const } : input.assignee === "me" ? { assignee: { userId: viewer.userId } } : {}),
  };
}

/**
 * Every over-target challenge and solution in the viewer's namespaces (a platform admin: all), most
 * days over first. An admin can see every untrashed item of a namespace they administer and so
 * reviews it (§52.3) — the namespace scope is the whole visibility rule here, as on the other tabs.
 */
export async function listOverTargetItems(
  pool: Pool,
  viewer: Viewer,
  input: OverTargetFiltersInput,
  pagination: { page: number; pageSize: number } = { page: 1, pageSize: TRIAGE_PAGE_SIZE_DEFAULT },
): Promise<OverTargetPage> {
  const { page, pageSize } = pagination;
  const scope = overTargetScope(viewer);
  if (!scope) return { total: 0, unfilteredTotal: 0, page, pageSize, items: [] };
  const ctx = await waitingContext(pool);
  const filters = overTargetFilters(viewer, input);
  const filtered = Object.keys(filters).length > 0;
  const [list, total, unfilteredTotal] = await Promise.all([
    listOverTarget(pool, { ...ctx, scope, filters, page: { limit: pageSize, offset: (page - 1) * pageSize } }),
    countOverTarget(pool, { ...ctx, scope, filters }),
    filtered ? countOverTarget(pool, { ...ctx, scope }) : null,
  ]);
  return {
    total,
    unfilteredTotal: unfilteredTotal ?? total,
    page,
    pageSize,
    items: list.rows.map((r) => ({
      type: r.type,
      number: r.type === "solution" ? formatSolutionNumber(r.number) : formatChallengeNumber(r.number),
      challengeNumber: formatChallengeNumber(r.challengeNumber),
      title: r.title,
      status: r.status,
      namespaceSlug: r.namespaceSlug,
      statusChangedAt: new Date(r.statusChangedAt).toISOString(),
      waiting: r.waiting,
      assigneeId: r.assigneeId,
      assigneeDisplayName: r.assigneeDisplayName,
      assigneeActive: r.assigneeActive,
      assigneeScrubbed: r.assigneeScrubbed,
    })),
  };
}

/** The tab's unfiltered count for the viewer — the tab label and the console card (§52.5). */
export async function countOverTargetItems(pool: Pool, viewer: Viewer): Promise<number> {
  const scope = overTargetScope(viewer);
  if (!scope) return 0;
  return countOverTarget(pool, { ...(await waitingContext(pool)), scope });
}
