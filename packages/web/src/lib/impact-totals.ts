// Read helpers for impact tracking (INNOBOX_SPEC.md §48.5–§48.8): the totals of the counting
// impacts under a caller's own visibility rule, and the records of a given set of solutions or
// challenges. Each surface supplies its own `where` — the per-viewer §4.3 predicate on Home, the
// org-visible test on another person's profile — so nothing here can add up an impact the viewer
// may not see (invariant 2). The switch is the caller's: none of these is called while it is off.
// Relative imports only (no `@/`) so the gated dbtests can load it.
import type { Pool, PoolClient } from "pg";
import { IMPACT_COUNTS_SQL, type ImpactFigures, type ImpactTotals, type ImpactView } from "@innobox/shared";

type Db = Pool | PoolClient;

/**
 * The totals of every counting impact (§48.5) among `solutions s join challenges c` rows matching
 * `where`. A figure that is empty adds nothing; `solutionCount` is the number of solutions the
 * totals come from. Null when nothing counts — the surface then shows no section at all.
 */
export async function sumImpact(db: Db, where: string, params: readonly unknown[], currency: string): Promise<ImpactTotals | null> {
  const { rows } = await db.query<{ hours: string; cost: string; revenue: string; n: number }>(
    `select coalesce(sum(si.hours_saved_per_year), 0)::text as hours,
            coalesce(sum(si.cost_avoided_per_year), 0)::text as cost,
            coalesce(sum(si.revenue_per_year), 0)::text as revenue,
            count(*)::int as n
       from solutions s
       join challenges c on c.id = s.challenge_id
       join solution_impacts si on si.solution_id = s.id
      where ${IMPACT_COUNTS_SQL} and (${where})`,
    [...params],
  );
  const row = rows[0];
  if (!row || row.n === 0) return null;
  return {
    hoursSavedPerYear: Number(row.hours),
    costAvoidedPerYear: Number(row.cost),
    revenuePerYear: Number(row.revenue),
    solutionCount: row.n,
    currency,
  };
}

interface ImpactRow {
  key: string;
  hours_saved_per_year: number | null;
  cost_avoided_per_year: string | null;
  revenue_per_year: string | null;
  note: string | null;
  updated_at: Date;
}

function figuresOf(row: ImpactRow): ImpactFigures {
  return {
    hoursSavedPerYear: row.hours_saved_per_year,
    costAvoidedPerYear: row.cost_avoided_per_year === null ? null : Number(row.cost_avoided_per_year),
    revenuePerYear: row.revenue_per_year === null ? null : Number(row.revenue_per_year),
  };
}

/** The recorded impact of each of `solutionIds` that has one, whatever its status — the caller has
 *  already decided those solutions are the viewer's to see. */
export async function impactsBySolution(db: Db, solutionIds: readonly string[], currency: string): Promise<Map<string, ImpactView>> {
  if (solutionIds.length === 0) return new Map();
  const { rows } = await db.query<ImpactRow>(
    `select si.solution_id as key, si.hours_saved_per_year, si.cost_avoided_per_year::text, si.revenue_per_year::text, si.note, si.updated_at
       from solution_impacts si where si.solution_id = any($1::uuid[])`,
    [[...solutionIds]],
  );
  return new Map(rows.map((r) => [r.key, { ...figuresOf(r), note: r.note, currency, updatedAt: r.updated_at.toISOString() }]));
}

/** §48.8 the triage export: each challenge's COUNTING impact — that of its `implemented` solution
 *  (invariant 7 leaves at most one), keyed by the challenge's number as digits. */
export async function countingImpactByChallenge(db: Db, challengeNumbers: readonly string[]): Promise<Map<string, ImpactFigures>> {
  if (challengeNumbers.length === 0) return new Map();
  const { rows } = await db.query<ImpactRow>(
    `select c.number::text as key, si.hours_saved_per_year, si.cost_avoided_per_year::text, si.revenue_per_year::text, si.note, si.updated_at
       from solutions s
       join challenges c on c.id = s.challenge_id
       join solution_impacts si on si.solution_id = s.id
      where ${IMPACT_COUNTS_SQL} and c.number::text = any($1::text[])`,
    [[...challengeNumbers]],
  );
  return new Map(rows.map((r) => [r.key, figuresOf(r)]));
}
