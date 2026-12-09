// The database half of the year in review (INNOBOX_SPEC.md §48) that both tiers share: the
// platform switch, the §48.3 counting SQL — the ONE source of every number on the page and of the
// worker's *something to show* test (§48.8) — and event 31's rows. Server-only. Authorization is the
// caller's job: every function here reads the given person's own rows and nothing else's.
//
// "Your items" (§48.3) are the challenges and solutions the person is a member of today (the
// co-author tables, read live — someone who left counts nothing), neither withdrawn nor trashed, a
// solution also not while its challenge is trashed; anonymous and restricted ones included. For a
// member the time of an event is the later of the event's time and their join (`added_at`), so a
// late joiner is never backdated into a year (§13.3); likes and hypes given before the join count
// for them nowhere, as on the leaderboard.
import { challengeReachSql } from "./affected.js";
import type { DbClient } from "./email-graph.js";
import {
  hasSomethingToShow,
  levelChange,
  readyMessage,
  readySubject,
  yearBounds,
  yearPath,
  type HighlightCandidate,
  type HighlightKind,
  type RecapBadge,
  type RecapCounts,
} from "./year-in-review.js";

export const YEAR_IN_REVIEW_ENABLED_KEY = "year_in_review_enabled";
export const YEAR_IN_REVIEW_TYPE = "year_in_review";

/** §48.9: on unless the stored value is exactly `false` (the migration seeds `true`). */
export async function getYearInReviewEnabled(db: DbClient): Promise<boolean> {
  const { rows } = await db.query<{ value: unknown }>(`select value from platform_settings where key = $1`, [YEAR_IN_REVIEW_ENABLED_KEY]);
  return rows[0]?.value !== false;
}

/** The switches the counting depends on (§48.9). */
export interface RecapSwitches {
  gamification: boolean;
  hype: boolean;
}

/** Your challenges (§48.3), with the moment you joined each. Params: $1 the person. */
const MY_CHALLENGES = `
  select c.id, c.status, c.created_at, c.first_valid_at, c.resolved_at, c.is_anonymous, ca.added_at as joined
    from challenge_authors ca
    join challenges c on c.id = ca.challenge_id
   where ca.user_id = $1 and c.status <> 'withdrawn' and c.trashed_at is null`;

/** Your solutions (§48.3), with the moment you joined each and their first entry into `valid` —
 *  the first `valid` status audit row, as the §39.9 replay finds it, else (a row written before
 *  the audit existed) the status change of one still sitting in `valid`. Params: $1 the person. */
const MY_SOLUTIONS = `
  select s.id, s.status, s.created_at, s.status_changed_at, s.is_anonymous, sa.added_at as joined,
         coalesce(
           (select min(a.created_at) from audit_log a
             where a.target_type = 'solution' and a.target_id = s.id::text
               and a.action = 'solution.status_changed' and a.after->>'status' = 'valid'),
           case when s.status = 'valid' then coalesce(s.status_changed_at, s.created_at) end
         ) as valid_at
    from solution_authors sa
    join solutions s on s.id = sa.solution_id
    join challenges pc on pc.id = s.challenge_id
   where sa.user_id = $1 and s.status <> 'withdrawn' and s.trashed_at is null and pc.trashed_at is null`;

/** `expr` (already the later of the event and the join) inside the year [$2, $3). */
const inYear = (expr: string): string => `(${expr} >= $2 and ${expr} < $3)`;

interface CountRow {
  ch_raised: number;
  ch_validated: number;
  ch_solved: number;
  sol_proposed: number;
  sol_validated: number;
  sol_implemented: number;
  likes: number;
  hypes: number;
  comments: number;
  affected: number;
  as_assignee: number;
  invitations: number;
  anonymous_items: number;
}

/**
 * Every number of §48.3 for `userId` in `year`, under the switches of §48.9: `along.hypes` is null
 * while hype is off and `recognition` null while gamification is off. Computed live (decision 6).
 */
export async function recapCounts(db: DbClient, userId: string, year: number, switches: RecapSwitches): Promise<RecapCounts> {
  const { start, end } = yearBounds(year);
  const { rows } = await db.query<CountRow>(
    `with my_ch as (${MY_CHALLENGES}),
          my_sol as (${MY_SOLUTIONS}),
          ch as (
            select id, is_anonymous,
                   ${inYear("greatest(created_at, joined)")} as raised,
                   (first_valid_at is not null and ${inYear("greatest(first_valid_at, joined)")}) as validated,
                   (status = 'solved' and resolved_at is not null and ${inYear("greatest(resolved_at, joined)")}) as solved
              from my_ch),
          sol as (
            select id, is_anonymous,
                   ${inYear("greatest(created_at, joined)")} as proposed,
                   (valid_at is not null and ${inYear("greatest(valid_at, joined)")}) as validated,
                   (status = 'implemented' and status_changed_at is not null and ${inYear("greatest(status_changed_at, joined)")}) as implemented
              from my_sol),
          reactions as (
            select 'challenge'::text as parent_type, m.id as parent_id, m.is_anonymous, m.joined from my_ch m
            union all
            select 'solution', m.id, m.is_anonymous, m.joined from my_sol m),
          liked as (
            select r.parent_type, r.parent_id, r.is_anonymous
              from likes l
              join reactions r on r.parent_type = l.parent_type and r.parent_id = l.parent_id
             where l.created_at >= r.joined and ${inYear("l.created_at")}
               and not exists (
                 select 1 from challenge_authors t where r.parent_type = 'challenge' and t.challenge_id = r.parent_id and t.user_id = l.user_id
                 union all
                 select 1 from solution_authors t where r.parent_type = 'solution' and t.solution_id = r.parent_id and t.user_id = l.user_id)),
          hyped as (
            select r.parent_type, r.parent_id, r.is_anonymous
              from hypes h
              join reactions r on r.parent_type = h.parent_type and r.parent_id = h.parent_id
             where $4::boolean and h.created_at >= r.joined and ${inYear("h.created_at")}),
          anon as (
            select id from ch where is_anonymous and (raised or validated or solved)
            union
            select id from sol where is_anonymous and (proposed or validated or implemented)
            union
            select parent_id from liked where is_anonymous
            union
            select parent_id from hyped where is_anonymous)
     select (select count(*) filter (where raised) from ch)::int as ch_raised,
            (select count(*) filter (where validated) from ch)::int as ch_validated,
            (select count(*) filter (where solved) from ch)::int as ch_solved,
            (select count(*) filter (where proposed) from sol)::int as sol_proposed,
            (select count(*) filter (where validated) from sol)::int as sol_validated,
            (select count(*) filter (where implemented) from sol)::int as sol_implemented,
            (select count(*) from liked)::int as likes,
            (select count(*) from hyped)::int as hypes,
            (select count(*) from comments cm
               left join challenges cc on cm.parent_type = 'challenge' and cc.id = cm.parent_id
               left join solutions cs on cm.parent_type = 'solution' and cs.id = cm.parent_id
               left join challenges csc on csc.id = cs.challenge_id
              where cm.author_id = $1 and cm.deleted_at is null and ${inYear("cm.created_at")}
                and coalesce(cc.trashed_at, cs.trashed_at, csc.trashed_at) is null
                and (cc.id is not null or cs.id is not null))::int as comments,
            (select count(*) from challenge_affected a join challenges ac on ac.id = a.challenge_id
              where a.user_id = $1 and a.removed_at is null and ac.trashed_at is null and ${inYear("a.created_at")})::int as affected,
            (select count(*) from gamification_ledger g
              where g.user_id = $1 and g.reason = 'assignment_solved' and ${inYear("g.occurred_at")})::int as as_assignee,
            (select count(*) from gamification_ledger g
              where g.user_id = $1 and g.reason = 'invite_fulfilled' and ${inYear("g.occurred_at")})::int as invitations,
            (select count(*) from anon)::int as anonymous_items`,
    [userId, start, end, switches.hype],
  );
  const r = rows[0]!;
  return {
    raised: { challenges: r.ch_raised, validated: r.ch_validated, solved: r.ch_solved },
    solved: { proposed: r.sol_proposed, validated: r.sol_validated, implemented: r.sol_implemented, asAssignee: r.as_assignee },
    along: { likes: r.likes, hypes: switches.hype ? r.hypes : null, comments: r.comments, affected: r.affected, invitations: r.invitations },
    recognition: switches.gamification ? await recapRecognition(db, userId, year) : null,
    anonymousItems: r.anonymous_items,
  };
}

/** §48.4 Recognition: the year's points, the level before and after, the badges earned in it. */
async function recapRecognition(db: DbClient, userId: string, year: number): Promise<RecapCounts["recognition"]> {
  const { start, end } = yearBounds(year);
  const { rows: totals } = await db.query<{ before: number; during: number }>(
    `select coalesce(sum(points) filter (where occurred_at < $2), 0)::int as before,
            coalesce(sum(points) filter (where occurred_at >= $2 and occurred_at < $3), 0)::int as during
       from gamification_ledger where user_id = $1`,
    [userId, start, end],
  );
  const { before, during } = totals[0] ?? { before: 0, during: 0 };
  // The highest tier of each badge earned in the year, newest first.
  const { rows: badges } = await db.query<{ badge_key: string; tier: number | null; earned_at: Date }>(
    `select * from (
       select distinct on (badge_key) badge_key, tier, earned_at
         from user_badges
        where user_id = $1 and earned_at >= $2 and earned_at < $3
        order by badge_key, coalesce(tier, 0) desc
     ) b order by earned_at desc, badge_key`,
    [userId, start, end],
  );
  const { levelFrom, levelTo } = levelChange(before, before + during);
  const list: RecapBadge[] = badges.map((b) => ({ key: b.badge_key, tier: b.tier, earnedAt: b.earned_at.toISOString() }));
  return { points: during, levelFrom, levelTo, badges: list };
}

/** §48.8 *something to show*: the page's own nothing-at-zero rule over the same counts. */
export async function hasRecap(db: DbClient, userId: string, year: number, switches: RecapSwitches): Promise<boolean> {
  return hasSomethingToShow(await recapCounts(db, userId, year, switches));
}

/**
 * §12.1 event 31: the inbox row and its outbox row for one person, immediate (never held for a
 * digest). The payload names no item and no number, so the 0051 trigger leaves both item columns
 * null and nothing in it needs masking.
 */
export async function writeYearInReviewReady(db: DbClient, userId: string, year: number): Promise<void> {
  const payload = { message: readyMessage(year), link: yearPath(year), subject: readySubject(year), year };
  const { rows } = await db.query<{ id: string }>(`insert into notifications (user_id, type, payload) values ($1, $2, $3::jsonb) returning id`, [
    userId,
    YEAR_IN_REVIEW_TYPE,
    JSON.stringify(payload),
  ]);
  await db.query(`insert into notification_outbox (user_id, type, payload) values ($1, $2, $3::jsonb)`, [
    userId,
    YEAR_IN_REVIEW_TYPE,
    JSON.stringify({ ...payload, notificationId: rows[0]!.id }),
  ]);
}

// ── Highlights (§48.5) ───────────────────────────────────────────────────────────────────

/** One item competing for a highlight, as the page renders it. */
export interface HighlightRow extends HighlightCandidate {
  /** The bare number (formatted CH-/SOL- by the caller). */
  number: string;
  /** For a solution, its challenge's bare number — the deep link needs it. */
  challengeNumber: string;
  /** A challenge's title, or a solution's description (the caller trims it). */
  title: string;
  /** A solution's challenge title; null for a challenge. */
  parentTitle: string | null;
  /** First implemented: when it entered `implemented`. */
  date: Date | null;
  anonymous: boolean;
}

/** How many candidates of each kind are read — enough to step past items the person lost sight of. */
const CANDIDATES = 25;

interface CandidateDbRow {
  type: "challenge" | "solution";
  id: string;
  number: string;
  challenge_number: string;
  title: string;
  parent_title: string | null;
  figure: number;
  date: Date | null;
  status: string;
  anonymous: boolean;
}

/**
 * The candidates of each §48.5 highlight, best first, ties to the item created first: the items
 * counted under *Challenges raised* and *Solutions proposed* (most liked, most hyped), the solutions
 * counted under *Solutions implemented* (first implemented), the challenges counted under raised
 * that are past triage (widest reach). The figure is the item's current one. The caller applies
 * the minimum, the setback rule and the visibility test (`pickHighlightAsync`).
 */
export async function highlightCandidates(
  db: DbClient,
  userId: string,
  year: number,
  switches: RecapSwitches,
): Promise<Record<HighlightKind, HighlightRow[]>> {
  const { start, end } = yearBounds(year);
  const outsideLikes = (type: "challenge" | "solution", alias: string) =>
    `(select count(*) from likes l where l.parent_type = '${type}' and l.parent_id = ${alias}.id
        and not exists (select 1 from ${type}_authors t where t.${type}_id = ${alias}.id and t.user_id = l.user_id))::int`;
  const hypeNumber = (type: "challenge" | "solution", alias: string) =>
    `(select coalesce(sum(h.weight), 0) from hypes h where h.parent_type = '${type}' and h.parent_id = ${alias}.id)::int`;
  const challengeCols = `'challenge'::text as type, c.id, c.number::text, c.number::text as challenge_number, c.title,
                         null::text as parent_title, c.status, c.is_anonymous as anonymous, c.created_at`;
  const solutionCols = `'solution'::text as type, s.id, s.number::text, pc.number::text as challenge_number, s.description as title,
                        pc.title as parent_title, s.status, s.is_anonymous as anonymous, s.created_at`;
  const raised = `from (${MY_CHALLENGES}) m join challenges c on c.id = m.id where ${inYear("greatest(m.created_at, m.joined)")}`;
  const proposed = `from (${MY_SOLUTIONS}) m join solutions s on s.id = m.id join challenges pc on pc.id = s.challenge_id
                     where ${inYear("greatest(m.created_at, m.joined)")}`;
  const read = async (sql: string): Promise<HighlightRow[]> => {
    const { rows } = await db.query<CandidateDbRow>(sql, [userId, start, end]);
    return rows.map((r) => ({
      type: r.type,
      id: r.id,
      number: r.number,
      challengeNumber: r.challenge_number,
      title: r.title,
      parentTitle: r.parent_title,
      figure: r.figure,
      date: r.date,
      status: r.status,
      anonymous: r.anonymous,
    }));
  };
  const bothKinds = (figure: (type: "challenge" | "solution", alias: string) => string) => `
    select * from (
      select ${challengeCols}, ${figure("challenge", "c")} as figure, null::timestamptz as date ${raised}
      union all
      select ${solutionCols}, ${figure("solution", "s")} as figure, null::timestamptz as date ${proposed}
    ) x order by figure desc, created_at asc, id limit ${CANDIDATES}`;

  const [mostLiked, firstImplemented, widestReach, mostHyped] = await Promise.all([
    read(bothKinds(outsideLikes)),
    read(`select ${solutionCols}, 0 as figure, s.status_changed_at as date
            from (${MY_SOLUTIONS}) m join solutions s on s.id = m.id join challenges pc on pc.id = s.challenge_id
           where m.status = 'implemented' and m.status_changed_at is not null and ${inYear("greatest(m.status_changed_at, m.joined)")}
           order by s.status_changed_at asc, s.created_at asc, s.id limit ${CANDIDATES}`),
    read(`select ${challengeCols}, ${challengeReachSql("c")} as figure, null::timestamptz as date ${raised}
             and c.status <> 'awaiting_triage'
           order by figure desc, c.created_at asc, c.id limit ${CANDIDATES}`),
    switches.hype ? read(bothKinds(hypeNumber)) : Promise.resolve([]),
  ]);
  return { most_liked: mostLiked, first_implemented: firstImplemented, widest_reach: widestReach, most_hyped: mostHyped };
}

// ── Markers (§48.7, §48.8) ───────────────────────────────────────────────────────────────

/** Opening a year's page: the seen marker moves up to `year` (never down), and the person's
 *  event-31 rows for that year are marked read. */
export async function markYearSeen(db: DbClient, userId: string, year: number): Promise<void> {
  await db.query(`update users set year_in_review_seen = $2 where id = $1 and (year_in_review_seen is null or year_in_review_seen < $2)`, [userId, year]);
  await db.query(
    `update notifications set read_at = now()
      where user_id = $1 and type = $2 and read_at is null and (payload->>'year')::int = $3`,
    [userId, YEAR_IN_REVIEW_TYPE, year],
  );
}
