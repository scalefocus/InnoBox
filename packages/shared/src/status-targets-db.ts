// The database half of stuck-item alerts (INNOBOX_SPEC.md §52) that the web tier and the worker
// share: the three settings, the SQL twins of the arithmetic, the one over-target list (the Over
// target tab, the console count, the weekly e-mail and its preview all read it) and the candidates
// of the weekly job. Server-only by convention (SQL text). Authorization is the caller's job —
// except the per-reviewer list, which applies the §52.3 reviewer rule itself.
//
// Every read takes the caller's clock as a bound parameter and the targets as one jsonb parameter,
// so one request judges every row against one instant and one set of targets, and the days a row
// carries are the days its WHERE clause compared.
import type { ChallengeStatus, ChallengeVisibility, SolutionStatus, ViewerContext } from "./challenges.js";
import type { DbClient } from "./email-graph.js";
import {
  OPEN_CHALLENGE_STATUSES,
  OPEN_SOLUTION_STATUSES,
  STATUS_TARGETS_KEY,
  STUCK_REPORT_ENABLED_KEY,
  STUCK_REPORT_LAST_SLOT_KEY,
  STUCK_REPORT_OUTBOX_TYPE,
  WAITING_SOLUTION_CHALLENGE_STATUSES,
  compareOverTarget,
  effectiveStatusTargets,
  isChallengeReviewer,
  isSolutionReviewer,
  type OverTargetEntry,
  type StatusTargetKind,
  type StatusTargets,
} from "./status-targets.js";

// ── Settings (§52.9) ─────────────────────────────────────────────────────────────────────

async function readSetting(db: DbClient, key: string): Promise<unknown> {
  const { rows } = await db.query<{ value: unknown }>(`select value from platform_settings where key = $1`, [key]);
  return rows[0]?.value;
}

/** The targets in force: the stored set, or the shipped defaults while the key is absent. */
export async function getStatusTargets(db: DbClient): Promise<StatusTargets> {
  return effectiveStatusTargets(await readSetting(db, STATUS_TARGETS_KEY));
}

/** The weekly e-mail's switch — off unless the stored value is exactly `true`. */
export async function getStuckReportEnabled(db: DbClient): Promise<boolean> {
  return (await readSetting(db, STUCK_REPORT_ENABLED_KEY)) === true;
}

/** The last slot the job handled, or null when none is recorded. */
export async function getStuckReportLastSlot(db: DbClient): Promise<Date | null> {
  const value = await readSetting(db, STUCK_REPORT_LAST_SLOT_KEY);
  if (typeof value !== "string") return null;
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? null : at;
}

/** Upsert of one `platform_settings` key; `$1` the key, `$2` the JSON text, `$3` the actor (or null). */
export const UPSERT_SETTING_SQL = `insert into platform_settings (key, value, updated_by, updated_at)
     values ($1, $2::jsonb, $3, now())
     on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now()`;

// ── SQL twins of the arithmetic (§52.2) ──────────────────────────────────────────────────

const sqlList = (values: readonly string[]): string => values.map((v) => `'${v}'`).join(", ");
const OPEN_CHALLENGE_SQL = sqlList(OPEN_CHALLENGE_STATUSES);
const OPEN_SOLUTION_SQL = sqlList(OPEN_SOLUTION_STATUSES);
const WAITING_PARENT_SQL = sqlList(WAITING_SOLUTION_CHALLENGE_STATUSES);

/** `int`: whole 24-hour periods since the row's last status change, never negative. `now` is a bound
 *  parameter (`$n`) holding the caller's clock. */
export function waitingDaysSql(alias: string, now: string): string {
  return `greatest(0, floor(extract(epoch from (${now}::timestamptz - ${alias}.status_changed_at)) / 86400))::int`;
}

/** `boolean`: the challenge has a solution — trashed ones aside — in an open status (decision 11). */
export function challengeHasOpenSolutionSql(alias: string): string {
  return `exists (select 1 from solutions wos where wos.challenge_id = ${alias}.id and wos.trashed_at is null and wos.status in (${OPEN_SOLUTION_SQL}))`;
}

/** `boolean`: the challenge has a waiting time — an open status, not in the trash. */
export function challengeHasWaitingTimeSql(alias: string): string {
  return `(${alias}.trashed_at is null and ${alias}.status in (${OPEN_CHALLENGE_SQL}))`;
}

/** `boolean`: the solution `s` under challenge `c` has a waiting time (decision 12). */
export function solutionHasWaitingTimeSql(s: string, c: string): string {
  return `(${s}.trashed_at is null and ${c}.trashed_at is null and ${s}.status in (${OPEN_SOLUTION_SQL}) and ${c}.status in (${WAITING_PARENT_SQL}))`;
}

/** `int` or null: the target of the row's status, from the targets parameter (`$n`, jsonb). */
export function targetDaysSql(kind: StatusTargetKind, alias: string, targets: string): string {
  return `(${targets}::jsonb -> '${kind}' ->> ${alias}.status)::int`;
}

/** `boolean`: the challenge is over target — a null target compares to null, which is not true. */
export function challengeOverTargetSql(alias: string, targets: string, now: string): string {
  return `(${challengeHasWaitingTimeSql(alias)}
           and ${waitingDaysSql(alias, now)} > ${targetDaysSql("challenge", alias, targets)}
           and (${alias}.status <> 'valid' or not ${challengeHasOpenSolutionSql(alias)}))`;
}

/** `boolean`: the solution `s` under challenge `c` is over target. */
export function solutionOverTargetSql(s: string, c: string, targets: string, now: string): string {
  return `(${solutionHasWaitingTimeSql(s, c)} and ${waitingDaysSql(s, now)} > ${targetDaysSql("solution", s, targets)})`;
}

// ── The over-target list (§52.5) ─────────────────────────────────────────────────────────

/** Which items a read is scoped to. */
export interface OverTargetScope {
  /** The namespaces whose items are in scope, or "all". */
  namespaceIds: readonly string[] | "all";
  /** Also in scope, whatever its namespace: an item whose challenge is assigned to this person. */
  orAssigneeId?: string;
}

export interface OverTargetFilters {
  type?: StatusTargetKind;
  /** `unassigned`, or the id of the assignee ("Assigned to me"). */
  assignee?: "unassigned" | { userId: string };
}

/** A list row: the entry the tab and the e-mail show, plus the facts the reviewer rule reads. */
export interface OverTargetRow extends OverTargetEntry {
  challengeId: string;
  namespaceId: string;
  visibility: ChallengeVisibility;
  challengeStatus: ChallengeStatus;
  challengeAuthorIds: string[];
  /** Null on a challenge row. */
  solutionAuthorIds: string[] | null;
  assigneeActive: boolean | null;
}

interface OverTargetQueryRow {
  type: StatusTargetKind;
  challenge_id: string;
  number: string;
  challenge_number: string;
  title: string;
  status: string;
  challenge_status: ChallengeStatus;
  namespace_id: string;
  namespace_slug: string;
  visibility: ChallengeVisibility;
  assignee_id: string | null;
  assignee_display_name: string | null;
  assignee_active: boolean | null;
  assignee_scrubbed: boolean | null;
  status_changed_at: Date;
  days: number;
  target: number;
  challenge_author_ids: string[];
  solution_author_ids: string[] | null;
  total_count?: number;
}

/** The union of over-target challenges and solutions, as the CTE `ot`. `$1` is the targets (jsonb)
 *  and `$2` the clock. The author arrays are read for the reviewer rule only — no caller shows them. */
const OVER_TARGET_CTE = `ot as (
    select 'challenge'::text as type, c.id as challenge_id, c.number::bigint as sort_number, c.number::text as number,
           c.number::text as challenge_number, c.title, c.status as status, c.status as challenge_status, c.namespace_id,
           c.visibility, c.assignee_id, c.status_changed_at,
           ${waitingDaysSql("c", "$2")} as days, ${targetDaysSql("challenge", "c", "$1")} as target,
           array(select ca.user_id::text from challenge_authors ca where ca.challenge_id = c.id) as challenge_author_ids,
           null::text[] as solution_author_ids
      from challenges c
     where ${challengeOverTargetSql("c", "$1", "$2")}
    union all
    select 'solution'::text, c.id, s.number::bigint, s.number::text, c.number::text, c.title, s.status, c.status, c.namespace_id,
           c.visibility, c.assignee_id, s.status_changed_at,
           ${waitingDaysSql("s", "$2")}, ${targetDaysSql("solution", "s", "$1")},
           array(select ca.user_id::text from challenge_authors ca where ca.challenge_id = c.id),
           array(select sa.user_id::text from solution_authors sa where sa.solution_id = s.id)
      from solutions s
      join challenges c on c.id = s.challenge_id
     where ${solutionOverTargetSql("s", "c", "$1", "$2")}
  )`;

/** The tab's order: most days over first; then the earlier status change; then challenges before
 *  solutions; then the lower number. The SQL twin of `compareOverTarget`. */
const OVER_TARGET_ORDER = `(ot.days - ot.target) desc, ot.status_changed_at asc, ot.type asc, ot.sort_number asc`;

function scopeConditions(scope: OverTargetScope, filters: OverTargetFilters, params: unknown[]): string[] | null {
  const push = (v: unknown): string => {
    params.push(v);
    return `$${params.length}`;
  };
  const conditions: string[] = [];
  if (scope.namespaceIds !== "all") {
    const inNamespaces = scope.namespaceIds.length > 0 ? `ot.namespace_id = any(${push([...scope.namespaceIds])}::uuid[])` : null;
    const assigned = scope.orAssigneeId ? `ot.assignee_id = ${push(scope.orAssigneeId)}` : null;
    if (!inNamespaces && !assigned) return null;
    conditions.push(inNamespaces && assigned ? `(${inNamespaces} or ${assigned})` : (inNamespaces ?? assigned)!);
  }
  if (filters.type) conditions.push(`ot.type = ${push(filters.type)}`);
  if (filters.assignee === "unassigned") conditions.push(`ot.assignee_id is null`);
  else if (filters.assignee) conditions.push(`ot.assignee_id = ${push(filters.assignee.userId)}`);
  return conditions;
}

function toOverTargetRow(row: OverTargetQueryRow): OverTargetRow {
  return {
    type: row.type,
    number: row.number,
    challengeNumber: row.challenge_number,
    title: row.title,
    status: row.status,
    namespaceSlug: row.namespace_slug,
    statusChangedAt: row.status_changed_at,
    waiting: { days: row.days, targetDays: row.target, daysOver: row.days - row.target },
    assigneeId: row.assignee_id,
    assigneeDisplayName: row.assignee_display_name,
    assigneeActive: row.assignee_id === null ? null : row.assignee_active,
    assigneeScrubbed: row.assignee_id === null ? null : row.assignee_scrubbed,
    challengeId: row.challenge_id,
    namespaceId: row.namespace_id,
    visibility: row.visibility,
    challengeStatus: row.challenge_status,
    challengeAuthorIds: row.challenge_author_ids ?? [],
    solutionAuthorIds: row.type === "solution" ? (row.solution_author_ids ?? []) : null,
  };
}

/**
 * The over-target items in `scope`, in the tab's order, with the total the filters match. An empty
 * scope — no namespace and no assignee — is an empty list. `page` absent reads every row.
 */
export async function listOverTarget(
  db: DbClient,
  input: { targets: StatusTargets; now: Date; scope: OverTargetScope; filters?: OverTargetFilters; page?: { limit: number; offset: number } },
): Promise<{ rows: OverTargetRow[]; total: number }> {
  const params: unknown[] = [JSON.stringify(input.targets), input.now.toISOString()];
  const conditions = scopeConditions(input.scope, input.filters ?? {}, params);
  if (conditions === null) return { rows: [], total: 0 };
  const where = conditions.length > 0 ? `where ${conditions.join(" and ")}` : "";
  const paging = input.page ? `limit ${Math.max(1, Math.floor(input.page.limit))} offset ${Math.max(0, Math.floor(input.page.offset))}` : "";
  const { rows } = await db.query<OverTargetQueryRow>(
    `with ${OVER_TARGET_CTE}
     select ot.*, ns.slug as namespace_slug, au.display_name as assignee_display_name, au.active as assignee_active,
            au.scrubbed_at is not null as assignee_scrubbed, count(*) over()::int as total_count
       from ot
       join namespaces ns on ns.id = ot.namespace_id
       left join users au on au.id = ot.assignee_id
       ${where}
      order by ${OVER_TARGET_ORDER}
      ${paging}`,
    params,
  );
  // A page past the end has no row to carry the window count; the caller's count read covers it.
  return { rows: rows.map(toOverTargetRow), total: rows[0]?.total_count ?? 0 };
}

/** How many items are over target in `scope` — the tab's label and the console card's line. */
export async function countOverTarget(db: DbClient, input: { targets: StatusTargets; now: Date; scope: OverTargetScope; filters?: OverTargetFilters }): Promise<number> {
  const params: unknown[] = [JSON.stringify(input.targets), input.now.toISOString()];
  const conditions = scopeConditions(input.scope, input.filters ?? {}, params);
  if (conditions === null) return 0;
  const where = conditions.length > 0 ? `where ${conditions.join(" and ")}` : "";
  const { rows } = await db.query<{ n: number }>(`with ${OVER_TARGET_CTE} select count(*)::int as n from ot ${where}`, params);
  return rows[0]?.n ?? 0;
}

/**
 * Every over-target item of which `viewer` is a reviewer (§52.3) at this moment, each once however
 * many roles tie them to it, in the tab's order — the weekly e-mail's list and the preview's. The
 * SQL narrows to the namespaces where the viewer is an admin or a committee member plus the
 * challenges assigned to them; the reviewer rule (seeing first, the committee bar) is then applied
 * per row by the same pure predicate the pages use.
 */
export async function reviewerOverTargetList(db: DbClient, viewer: ViewerContext, targets: StatusTargets, now: Date): Promise<OverTargetRow[]> {
  const namespaceIds: readonly string[] | "all" = viewer.roles.isPlatformAdmin
    ? "all"
    : [...new Set(viewer.roles.grants.filter((g) => (g.role === "namespace_admin" || g.role === "committee") && g.namespaceId !== null).map((g) => g.namespaceId as string))];
  const { rows } = await listOverTarget(db, { targets, now, scope: { namespaceIds, orAssigneeId: viewer.userId } });
  return rows
    .filter((row) => {
      const challenge = {
        id: row.challengeId,
        namespaceId: row.namespaceId,
        visibility: row.visibility,
        status: row.challengeStatus,
        assigneeId: row.assigneeId,
        authorIds: row.challengeAuthorIds,
        trashed: false,
      };
      if (row.type === "challenge") return isChallengeReviewer(viewer, challenge);
      return isSolutionReviewer(viewer, challenge, { status: row.status as SolutionStatus, authorIds: row.solutionAuthorIds ?? [], trashed: false });
    })
    .sort(compareOverTarget);
}

// ── The weekly job's candidates (§52.6) ──────────────────────────────────────────────────

/** `boolean`: the user `u` is the assignee of at least one challenge in an open status. */
export function assigneeOfOpenChallengeSql(user: string): string {
  return `exists (select 1 from challenges ac where ac.assignee_id = ${user} and ${challengeHasWaitingTimeSql("ac")})`;
}

/** True when the person is the assignee of a challenge in an open status — half of "a candidate by
 *  role"; the other half is read off their resolved roles. */
export async function isAssigneeOfOpenChallenge(db: DbClient, userId: string): Promise<boolean> {
  const { rows } = await db.query<{ yes: boolean }>(`select ${assigneeOfOpenChallengeSql("$1")} as yes`, [userId]);
  return rows[0]?.yes === true;
}

/**
 * One outbox row per candidate of the weekly e-mail, for `slot`: an active, not-erased user whose
 * e-mail switch and *Weekly stuck-items e-mail* preference are both on, and who is a platform admin
 * (the bootstrap group included while it is configured), a namespace admin or a committee member of
 * any namespace — resolved from SCIM-synced groups and role_mappings, never a token (invariant 1) —
 * or the assignee of a challenge in an open status. The row carries the slot and nothing about any
 * item, no `digest_due_at`, and no inbox row is written. Returns the number of rows.
 */
export async function insertStuckReportRows(db: DbClient, slot: Date, bootstrapAdminGroup: string | undefined): Promise<number> {
  const { rowCount } = await db.query(
    `insert into notification_outbox (user_id, type, payload)
     select u.id, $1, jsonb_build_object('slot', $2::text)
       from users u
      where u.active and u.scrubbed_at is null and u.email_notifications_enabled and u.notify_stuck_items
        and (exists (select 1
                       from group_members gm
                       join groups g on g.id = gm.group_id
                      where gm.user_id = u.id
                        and (exists (select 1 from role_mappings rm
                                      where rm.group_external_id = g.external_id
                                        and rm.role in ('platform_admin', 'namespace_admin', 'committee'))
                             or ($3::text is not null and g.external_id = $3)))
             or ${assigneeOfOpenChallengeSql("u.id")})`,
    [STUCK_REPORT_OUTBOX_TYPE, slot.toISOString(), bootstrapAdminGroup || null],
  );
  return rowCount ?? 0;
}
