// The detail page's waiting times (INNOBOX_SPEC.md §50.5, §50.10): `waiting` on the challenge and on
// each solution, for a reviewer of that item (§50.3) and only while it has a waiting time. Everyone
// else gets the payload exactly as before — the fields are absent, never null, so nothing says a
// target exists or who reviews the item. Runs after the store has already decided the viewer can
// open the challenge. Imports stay relative so the gated dbtest can run under the node runner.
import type { Pool } from "pg";
import {
  OPEN_SOLUTION_STATUSES,
  challengeWaiting,
  getStatusTargets,
  isChallengeReviewer,
  isSolutionReviewer,
  solutionWaiting,
  type ChallengeStatus,
  type ChallengeVisibility,
  type SolutionStatus,
  type ViewerContext,
  type Waiting,
} from "@innobox/shared";

interface DetailLike {
  id: string;
  namespaceId: string;
  visibility: ChallengeVisibility;
  status: ChallengeStatus;
  assigneeId: string | null;
  trashed?: unknown;
  solutions: { id: string; status: SolutionStatus; trashed?: unknown }[];
}

type WithWaiting<T> = T & { waiting?: Waiting; statusChangedAt?: string };

const isTrashed = (t: unknown): boolean => t !== undefined && t !== null && t !== false;

/** The detail with `waiting` (and the status change it counts from) on each item its viewer reviews. */
export async function decorateDetailWithWaiting<T extends DetailLike>(
  pool: Pool,
  viewer: ViewerContext,
  detail: T,
  now: Date = new Date(),
): Promise<WithWaiting<T> & { solutions: WithWaiting<T["solutions"][number]>[] }> {
  const { rows } = await pool.query<{
    status_changed_at: Date;
    author_ids: string[];
    solutions: { id: string; statusChangedAt: string; authorIds: string[] }[];
  }>(
    `select c.status_changed_at,
            array(select ca.user_id::text from challenge_authors ca where ca.challenge_id = c.id) as author_ids,
            (select coalesce(json_agg(json_build_object(
                      'id', s.id, 'statusChangedAt', s.status_changed_at,
                      'authorIds', array(select sa.user_id::text from solution_authors sa where sa.solution_id = s.id))), '[]'::json)
               from solutions s where s.challenge_id = c.id and s.id = any($2::uuid[])) as solutions
       from challenges c where c.id = $1`,
    [detail.id, detail.solutions.map((s) => s.id)],
  );
  const row = rows[0];
  if (!row) return detail as never;
  const targets = await getStatusTargets(pool);
  const challengeTrashed = isTrashed(detail.trashed);
  const challenge = {
    id: detail.id,
    namespaceId: detail.namespaceId,
    visibility: detail.visibility,
    status: detail.status,
    assigneeId: detail.assigneeId,
    authorIds: row.author_ids ?? [],
    trashed: challengeTrashed,
  };
  // Decision 11 reads the challenge's solutions as stored, not as this viewer sees them: a proposed
  // solution the viewer cannot see still means one is under way.
  const { rows: open } = await pool.query<{ yes: boolean }>(
    `select exists (select 1 from solutions where challenge_id = $1 and trashed_at is null and status = any($2::text[])) as yes`,
    [detail.id, [...OPEN_SOLUTION_STATUSES]],
  );
  const facts = new Map(row.solutions.map((s) => [s.id, s]));

  const challengeWait =
    isChallengeReviewer(viewer, challenge) &&
    challengeWaiting({ status: detail.status, statusChangedAt: row.status_changed_at, trashed: challengeTrashed, hasOpenSolution: open[0]?.yes === true }, targets, now);

  return {
    ...detail,
    ...(challengeWait ? { waiting: challengeWait, statusChangedAt: row.status_changed_at.toISOString() } : {}),
    solutions: detail.solutions.map((s) => {
      const f = facts.get(s.id);
      if (!f) return s;
      const trashed = isTrashed(s.trashed);
      const reviewer = isSolutionReviewer(viewer, challenge, { status: s.status, authorIds: f.authorIds ?? [], trashed });
      const wait =
        reviewer &&
        solutionWaiting({ status: s.status, statusChangedAt: f.statusChangedAt, trashed, challengeStatus: detail.status, challengeTrashed }, targets, now);
      return wait ? { ...s, waiting: wait, statusChangedAt: new Date(f.statusChangedAt).toISOString() } : s;
    }),
  };
}
