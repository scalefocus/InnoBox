// Data layer for PUT/DELETE /api/solutions/:number/impact (INNOBOX_SPEC.md §48.3, §48.4, §48.12):
// recording, editing and clearing what an implemented solution delivers each year. One transaction
// per write, under the same lock order as a status change (the challenge's row, then the
// solution's — §46.8), so a recording that crosses a move out of `implemented` is judged on the
// status it reads under the lock. Order of answers: not found (invisible, or impact tracking off),
// then forbidden, then the 409s — the trash, a solution that is not `implemented`, a stale copy.
// The row stores no person; the audit row is the only place the actor is named (§48 decision 8).
// Relative imports only (no `@/`) so the gated .dbtest.ts suite runs under the plain node runner.
import type { Pool, PoolClient } from "pg";
import {
  IMPACT_FIGURES,
  isStaleImpactBase,
  mayClearImpact,
  mayRecordImpact,
  sameImpact,
  type ImpactChange,
  type ImpactInput,
  type ImpactView,
} from "@innobox/shared";
import { appendAudit } from "../../../lib/audit";
import { inTransaction } from "../../../lib/db";
import { getImpactSettings } from "../../../lib/impact-settings";
import {
  SOLUTION_VISIBILITY_SELECT,
  agentAuditFields,
  isRowTrashed,
  isSolutionRowVisible,
  type AgentSource,
  type SolutionVisibilityColumns,
  type Viewer,
} from "../challenges/store";
import { isEntityNumber } from "../challenges/validation";

type Refusal =
  | { status: "not_found" }
  | { status: "forbidden" }
  | { status: "trashed" }
  | { status: "not_implemented" }
  | { status: "stale" };

export type RecordImpactResult =
  | {
      status: "ok";
      impact: ImpactView;
      /** What the save did — `unchanged` wrote nothing: no audit row, no notice (§48.4). */
      change: Exclude<ImpactChange, "cleared"> | "unchanged";
      solutionId: string;
    }
  | Refusal;

export type ClearImpactResult = { status: "ok"; solutionId: string } | Exclude<Refusal, { status: "stale" }> | { status: "no_record" };

/** What a caller may do to a solution's impact, before any body is looked at (§48.12). */
export type ImpactAccess = "not_found" | "forbidden" | "allowed";

interface ImpactRow {
  hours_saved_per_year: number | null;
  cost_avoided_per_year: string | null;
  revenue_per_year: string | null;
  note: string | null;
  updated_at: Date;
}

function toInput(row: ImpactRow): ImpactInput {
  return {
    hoursSavedPerYear: row.hours_saved_per_year,
    costAvoidedPerYear: row.cost_avoided_per_year === null ? null : Number(row.cost_avoided_per_year),
    revenuePerYear: row.revenue_per_year === null ? null : Number(row.revenue_per_year),
    note: row.note,
  };
}

const IMPACT_COLUMNS = `hours_saved_per_year, cost_avoided_per_year::text, revenue_per_year::text, note, updated_at`;

type SolutionGate = SolutionVisibilityColumns & { id: string };

const GATE_SQL = `select s.id, ${SOLUTION_VISIBILITY_SELECT} from solutions s join challenges c on c.id = s.challenge_id`;

/** The solution and its challenge, locked and read again — what every check below judges. */
async function lockSolution(client: PoolClient, number: string): Promise<SolutionGate | null> {
  const { rows: idRows } = await client.query<{ id: string; challenge_id: string }>(`select s.id, s.challenge_id from solutions s where s.number = $1`, [number]);
  const target = idRows[0];
  if (!target) return null;
  await client.query(`select 1 from challenges where id = $1 for update`, [target.challenge_id]);
  await client.query(`select 1 from solutions where id = $1 for update`, [target.id]);
  const { rows } = await client.query<SolutionGate>(`${GATE_SQL} where s.id = $1`, [target.id]);
  return rows[0] ?? null;
}

function accessOf(actor: Viewer, row: SolutionVisibilityColumns) {
  return {
    enabled: true,
    solutionStatus: row.status,
    trashed: isRowTrashed(row),
    canSeeChallenge: true,
    isAssignee: row.assignee_id === actor.userId,
    isAuthor: row.author_ids.includes(actor.userId),
    isAdmin: actor.roles.isNamespaceAdmin(row.namespace_id),
  };
}

/**
 * The 404 and the 403 of the route, without a lock and without a body: the route asks this before
 * it answers a malformed body with 422, so a bad request tells nobody that a solution they cannot
 * see exists. `clear` asks for the admin-only permission.
 */
export async function impactAccess(pool: Pool, actor: Viewer, number: string, clear = false): Promise<ImpactAccess> {
  if (!isEntityNumber(number)) return "not_found";
  if (!(await getImpactSettings(pool)).enabled) return "not_found";
  const { rows } = await pool.query<SolutionGate>(`${GATE_SQL} where s.number = $1`, [number]);
  const row = rows[0];
  if (!row || !isSolutionRowVisible(actor, row)) return "not_found";
  const access = accessOf(actor, row);
  const permitted = clear ? access.isAdmin : access.isAssignee || access.isAuthor || access.isAdmin;
  return permitted ? "allowed" : "forbidden";
}

/**
 * Record a solution's impact, or replace it (§48.3: one permission). `baseUpdatedAt` is the
 * `updatedAt` the form was opened with — null for a first recording; a save from a stale copy, or a
 * first recording that finds a record already there, is refused and writes nothing.
 */
export async function recordImpact(
  pool: Pool,
  actor: Viewer,
  number: string,
  input: ImpactInput,
  baseUpdatedAt: string | null,
  via?: AgentSource,
): Promise<RecordImpactResult> {
  if (!isEntityNumber(number)) return { status: "not_found" };
  const settings = await getImpactSettings(pool);
  if (!settings.enabled) return { status: "not_found" };

  return inTransaction(pool, async (client): Promise<RecordImpactResult> => {
    const row = await lockSolution(client, number);
    if (!row || !isSolutionRowVisible(actor, row)) return { status: "not_found" };
    const access = accessOf(actor, row);
    if (!(access.isAssignee || access.isAuthor || access.isAdmin)) return { status: "forbidden" };
    if (access.trashed) return { status: "trashed" }; // §10.4 — only a platform admin gets this far
    if (!mayRecordImpact(access)) return { status: "not_implemented" };

    const { rows: existing } = await client.query<ImpactRow>(`select ${IMPACT_COLUMNS} from solution_impacts where solution_id = $1 for update`, [row.id]);
    const current = existing[0] ?? null;
    if (isStaleImpactBase(current?.updated_at ?? null, baseUpdatedAt)) return { status: "stale" };

    const view = (updatedAt: Date): ImpactView => ({ ...input, currency: settings.currency, updatedAt: updatedAt.toISOString() });
    if (current && sameImpact(toInput(current), input)) {
      return { status: "ok", impact: view(current.updated_at), change: "unchanged", solutionId: row.id };
    }

    const { rows: saved } = await client.query<{ updated_at: Date }>(
      `insert into solution_impacts (solution_id, hours_saved_per_year, cost_avoided_per_year, revenue_per_year, note)
       values ($1, $2, $3, $4, $5)
       on conflict (solution_id) do update set
         hours_saved_per_year = excluded.hours_saved_per_year,
         cost_avoided_per_year = excluded.cost_avoided_per_year,
         revenue_per_year = excluded.revenue_per_year,
         note = excluded.note,
         updated_at = now()
       returning updated_at`,
      [row.id, input.hoursSavedPerYear, input.costAvoidedPerYear, input.revenuePerYear, input.note],
    );

    if (current) {
      const before = toInput(current);
      const changed = ([...IMPACT_FIGURES, "note"] as const).filter((k) => before[k] !== input[k]);
      await appendAudit(client, {
        actorUserId: actor.userId,
        action: "solution.impact_changed",
        targetType: "solution",
        targetId: row.id,
        before: Object.fromEntries(changed.map((k) => [k, before[k]])),
        after: { ...Object.fromEntries(changed.map((k) => [k, input[k]])), ...agentAuditFields(via) },
      });
    } else {
      await appendAudit(client, {
        actorUserId: actor.userId,
        action: "solution.impact_recorded",
        targetType: "solution",
        targetId: row.id,
        after: { ...input, ...agentAuditFields(via) },
      });
    }
    return { status: "ok", impact: view(saved[0]!.updated_at), change: current ? "changed" : "recorded", solutionId: row.id };
  });
}

/** Remove a solution's impact — an admin of the challenge's namespace or a platform admin (§48.3). */
export async function clearImpact(pool: Pool, actor: Viewer, number: string): Promise<ClearImpactResult> {
  if (!isEntityNumber(number)) return { status: "not_found" };
  if (!(await getImpactSettings(pool)).enabled) return { status: "not_found" };

  return inTransaction(pool, async (client): Promise<ClearImpactResult> => {
    const row = await lockSolution(client, number);
    if (!row || !isSolutionRowVisible(actor, row)) return { status: "not_found" };
    const access = accessOf(actor, row);
    if (!access.isAdmin) return { status: "forbidden" };
    if (access.trashed) return { status: "trashed" };
    if (!mayClearImpact(access)) return { status: "not_implemented" };

    const { rows } = await client.query<ImpactRow>(`delete from solution_impacts where solution_id = $1 returning ${IMPACT_COLUMNS}`, [row.id]);
    const removed = rows[0];
    if (!removed) return { status: "no_record" };
    await appendAudit(client, {
      actorUserId: actor.userId,
      action: "solution.impact_cleared",
      targetType: "solution",
      targetId: row.id,
      before: { ...toInput(removed) },
    });
    return { status: "ok", solutionId: row.id };
  });
}
