// Data layer for /api/leaderboards (INNOBOX_SPEC.md §13.3): top 10 per metric/window,
// computed over org-visible, non-anonymous contributions that are neither rejected nor a
// duplicate (§4.3, §9, §42.5) — so a public leaderboard never hints at restricted, un-triaged,
// un-reviewed or anonymous work.
//
// "Org-visible" is the full §4.3 test an arbitrary authenticated viewer would pass — the same
// predicate the public profile uses (§13.5) — applied to the item AND, for a solution (and a
// like on one), to its parent challenge:
//   - a challenge counts only if it is `org`-visible and not `awaiting_triage` / `withdrawn`;
//   - a solution counts only if it is not `proposed` / `withdrawn` AND its parent challenge
//     passes the challenge test (it inherits the parent's visibility, §4.3).
// A trashed item (§10.4) is not org-visible to anyone, so it drops out of every board while it
// waits in the trash and comes back on restore.
// On top of that every metric excludes anonymous items unconditionally (after a self-reveal,
// is_anonymous flips false and they start counting) and `rejected` contributions — a challenge
// closed as a `duplicate` counts exactly as a rejected one does (§42.5).
//
// Ranked by count descending; ties break by earliest achiever — the earliest qualifying
// timestamp ascending. For "solutions implemented" that timestamp is when the solution
// ENTERED `implemented` (`status_changed_at`), not its last edit (`updated_at`), so a later
// unrelated touch never reorders a tie or drops an achievement out of the 30-day window.
//
// §23 adds a fifth metric, **points**: the sum of a user's ledger points whose item passes the same
// live org-visible test, windowed and tie-broken by the award's occurred_at, excluding users who
// hide their gamification. The ranked boards are cached briefly per (metric, window) — the same
// results the §23.5 leader badges are derived from.
//
// §39.9 co-authors: every metric but points counts a co-authored item once for EACH CURRENT member
// of its team (membership is read live, so someone who left no longer counts it — their points
// stay). A member's contribution time is the later of the event's time and their `added_at`: a late
// joiner's submitted / proposed counts from the join, and their likes received only count likes
// given after it. A like by a member of the item's team counts for nobody, as for the points.
// Solutions implemented keeps its `status_changed_at`, which always follows the join.
import type { Pool } from "pg";
import { yearBounds, type LeaderboardMetric, type LeaderboardWindow } from "@innobox/shared";

export interface LeaderboardEntry {
  userId: string;
  displayName: string;
  /** §13.6: false for a deactivated user — the row renders the greyed bubble. */
  active: boolean;
  /** §13.6: true for a GDPR-scrubbed user — the row renders the neutral "Deleted User" bubble. */
  scrubbed: boolean;
  count: number;
}

export const LEADERBOARD_SIZE = 10;

/** §4.3 org-visible challenge test (alias `c`) — what every authenticated viewer can see. */
const CHALLENGE_ORG_VISIBLE = `c.visibility = 'org' and c.status not in ('awaiting_triage', 'withdrawn') and c.trashed_at is null`;
/** §4.3 org-visible solution test (alias `s`) — always paired with CHALLENGE_ORG_VISIBLE on its parent. */
const SOLUTION_ORG_VISIBLE = `s.status not in ('proposed', 'withdrawn') and s.trashed_at is null`;

function windowStart(window: LeaderboardWindow): Date | null {
  if (window === "all") return null;
  return new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
}

/** `limit` exists for the dbtest (which shares a database with other suites and so cannot rely
 *  on its fixtures ranking in the top 10); the route always uses the §13.3 top 10. */
export async function getLeaderboard(
  pool: Pool,
  metric: LeaderboardMetric,
  window: LeaderboardWindow,
  limit: number = LEADERBOARD_SIZE,
): Promise<LeaderboardEntry[]> {
  return rankedBoard(pool, metric, windowStart(window), null, limit);
}

/**
 * §49.6: a calendar year's board — exactly the §13.3 rule with the year as the window [start, end).
 * Never served as a board: the year in review reads only the caller's own place from it.
 */
export async function getYearLeaderboard(pool: Pool, metric: LeaderboardMetric, year: number, limit: number = LEADERBOARD_SIZE): Promise<LeaderboardEntry[]> {
  const { start, end } = yearBounds(year);
  return rankedBoard(pool, metric, start, end, limit);
}

/** The §13.3 ranking over contributions in [since, until); either bound may be open (null). */
async function rankedBoard(pool: Pool, metric: LeaderboardMetric, since: Date | null, until: Date | null, limit: number): Promise<LeaderboardEntry[]> {

  let sql: string;
  switch (metric) {
    case "solutions_implemented":
      sql = `
        select sa.user_id, count(*)::int as cnt, min(s.status_changed_at) as first_at
          from solutions s
          join solution_authors sa on sa.solution_id = s.id
          join challenges c on c.id = s.challenge_id
         where s.status = 'implemented' and s.is_anonymous = false
           and ${CHALLENGE_ORG_VISIBLE}
           and ($1::timestamptz is null or s.status_changed_at >= $1) and ($3::timestamptz is null or s.status_changed_at < $3)
         group by sa.user_id`;
      break;
    case "challenges_submitted":
      sql = `
        select ca.user_id, count(*)::int as cnt, min(greatest(c.created_at, ca.added_at)) as first_at
          from challenges c
          join challenge_authors ca on ca.challenge_id = c.id
         where c.is_anonymous = false and ${CHALLENGE_ORG_VISIBLE} and c.status not in ('rejected', 'duplicate')
           and ($1::timestamptz is null or greatest(c.created_at, ca.added_at) >= $1) and ($3::timestamptz is null or greatest(c.created_at, ca.added_at) < $3)
         group by ca.user_id`;
      break;
    case "solutions_proposed":
      sql = `
        select sa.user_id, count(*)::int as cnt, min(greatest(s.created_at, sa.added_at)) as first_at
          from solutions s
          join solution_authors sa on sa.solution_id = s.id
          join challenges c on c.id = s.challenge_id
         where s.is_anonymous = false and ${SOLUTION_ORG_VISIBLE} and s.status <> 'rejected'
           and ${CHALLENGE_ORG_VISIBLE}
           and ($1::timestamptz is null or greatest(s.created_at, sa.added_at) >= $1) and ($3::timestamptz is null or greatest(s.created_at, sa.added_at) < $3)
         group by sa.user_id`;
      break;
    case "points":
      // §23.9: rows whose item no longer exists, or is no longer org-visible, drop out of the
      // ranking (not out of the person's total); users who hide their gamification are excluded.
      // Item-less rows (agent_connected, the §38.10 idea awards) name no item and count in full.
      sql = `
        select gl.user_id, sum(gl.points)::int as cnt, min(gl.occurred_at) filter (where gl.points > 0) as first_at
          from gamification_ledger gl
          join users pu on pu.id = gl.user_id and pu.gamification_public
          left join challenges c on gl.item_type = 'challenge' and c.id = gl.item_id
          left join solutions s on gl.item_type = 'solution' and s.id = gl.item_id
          left join challenges sc on sc.id = s.challenge_id
         where ($1::timestamptz is null or gl.occurred_at >= $1) and ($3::timestamptz is null or gl.occurred_at < $3)
           and (
             gl.item_type is null
             or (gl.item_type = 'challenge' and ${CHALLENGE_ORG_VISIBLE})
             or (gl.item_type = 'solution' and ${SOLUTION_ORG_VISIBLE}
                 and sc.visibility = 'org' and sc.status not in ('awaiting_triage', 'withdrawn') and sc.trashed_at is null)
           )
         group by gl.user_id
        having sum(gl.points) > 0`;
      break;
    case "likes_received":
      sql = `
        select user_id, count(*)::int as cnt, min(liked_at) as first_at
          from (
            select ca.user_id, l.created_at as liked_at
              from likes l
              join challenges c on c.id = l.parent_id
              join challenge_authors ca on ca.challenge_id = c.id and l.created_at >= ca.added_at
             where l.parent_type = 'challenge'
               and c.is_anonymous = false and ${CHALLENGE_ORG_VISIBLE} and c.status not in ('rejected', 'duplicate')
               and not exists (select 1 from challenge_authors lm where lm.challenge_id = c.id and lm.user_id = l.user_id)
               and ($1::timestamptz is null or l.created_at >= $1) and ($3::timestamptz is null or l.created_at < $3)
            union all
            select sa.user_id, l.created_at as liked_at
              from likes l
              join solutions s on s.id = l.parent_id
              join solution_authors sa on sa.solution_id = s.id and l.created_at >= sa.added_at
              join challenges c on c.id = s.challenge_id
             where l.parent_type = 'solution'
               and s.is_anonymous = false and ${SOLUTION_ORG_VISIBLE} and s.status <> 'rejected'
               and ${CHALLENGE_ORG_VISIBLE}
               and not exists (select 1 from solution_authors lm where lm.solution_id = s.id and lm.user_id = l.user_id)
               and ($1::timestamptz is null or l.created_at >= $1) and ($3::timestamptz is null or l.created_at < $3)
          ) contributions
         group by user_id`;
      break;
  }

  const { rows } = await pool.query<{ user_id: string; display_name: string; active: boolean; scrubbed: boolean; cnt: number }>(
    `select t.user_id, u.display_name, u.active, u.scrubbed_at is not null as scrubbed, t.cnt
       from (${sql}) t
       join users u on u.id = t.user_id
      order by t.cnt desc, t.first_at asc, t.user_id asc
      limit $2`,
    [since, limit, until],
  );
  return rows.map((r) => ({ userId: r.user_id, displayName: r.display_name, active: r.active, scrubbed: r.scrubbed, count: r.cnt }));
}

/** How long a ranked board is reused. Every viewer sees the same board (it is viewer-independent),
 *  so a short process-local cache is safe; the leader badges (§23.5) read the same entries. */
export const BOARD_CACHE_MS = 30_000;
const boardCache = new Map<string, { at: number; entries: Promise<LeaderboardEntry[]> }>();

/** The §13.3 top 10 for a (metric, window), cached for BOARD_CACHE_MS. */
export function getCachedLeaderboard(pool: Pool, metric: LeaderboardMetric, window: LeaderboardWindow): Promise<LeaderboardEntry[]> {
  const key = `${metric}:${window}`;
  const hit = boardCache.get(key);
  if (hit && Date.now() - hit.at < BOARD_CACHE_MS) return hit.entries;
  const entries = getLeaderboard(pool, metric, window);
  boardCache.set(key, { at: Date.now(), entries });
  entries.catch(() => boardCache.delete(key)); // never cache a failure
  return entries;
}

/** §49.6: a year's board, cached as the leaderboard's are (key `metric:year:Y`). */
export function getCachedYearLeaderboard(pool: Pool, metric: LeaderboardMetric, year: number): Promise<LeaderboardEntry[]> {
  const key = `${metric}:year:${year}`;
  const hit = boardCache.get(key);
  if (hit && Date.now() - hit.at < BOARD_CACHE_MS) return hit.entries;
  const entries = getYearLeaderboard(pool, metric, year);
  boardCache.set(key, { at: Date.now(), entries });
  entries.catch(() => boardCache.delete(key));
  return entries;
}

/** Test hook: forget every cached board. */
export function clearLeaderboardCache(): void {
  boardCache.clear();
}
