// Data layer for the year in review (INNOBOX_SPEC.md §49): the caller's own recap, their latest
// year for the account menu, the Home card's due test and the seen marker. Every function reads the
// given person's own rows only — no route takes a user id (§49.10). The counting SQL is shared with
// the worker's announcement job (@innobox/shared year-in-review-db), so the page and the job can
// never disagree about *something to show*.
import type { Pool } from "pg";
import {
  announcingYear,
  formatChallengeNumber,
  formatSolutionNumber,
  getYearInReviewEnabled,
  hasSomethingToShow,
  highlightCandidates,
  isYearFinal,
  LEADERBOARD_METRICS,
  markYearSeen,
  pickHighlightAsync,
  rankedPlaceOf,
  recapCounts,
  yearsFor,
  type HighlightKind,
  type HighlightRow,
  type LeaderboardMetric,
  type RecapAlong,
  type RecapRaised,
  type RecapRecognition,
  type RecapSolved,
  type RecapSwitches,
} from "@innobox/shared";
import { isGamificationOn } from "@/lib/gamification-read";
import { itemHref } from "@/lib/deep-link";
import { getHypeEnabled } from "@/lib/hype-settings";
import { loadParentVisibility, parentAccessFor, type Viewer } from "../../challenges/store";
import { getCachedYearLeaderboard } from "../../leaderboards/store";

/** A solution's title on a highlight row: the first 120 characters of its description (§49.5). */
const SOLUTION_TITLE_MAX = 120;

export interface RecapHighlight {
  kind: HighlightKind;
  type: "challenge" | "solution";
  /** `CH-12` / `SOL-34`. */
  number: string;
  title: string;
  parentTitle: string | null;
  /** The figure; null for first implemented, which carries `date`. */
  figure: number | null;
  date: string | null;
  anonymous: boolean;
  /** The item's deep link (§12.1). */
  href: string;
}

export interface Recap {
  year: number;
  years: number[];
  final: boolean;
  empty: boolean;
  anonymousItems: number;
  raised: RecapRaised;
  solved: RecapSolved;
  along: RecapAlong;
  highlights: RecapHighlight[];
  recognition: RecapRecognition | null;
  ranks: { metric: LeaderboardMetric; place: number }[];
}

async function switches(pool: Pool): Promise<RecapSwitches> {
  const [gamification, hype] = await Promise.all([isGamificationOn(pool), getHypeEnabled(pool)]);
  return { gamification, hype };
}

/** The person's years (§49.2), newest first. */
export async function personYears(pool: Pool, userId: string, now: Date = new Date()): Promise<number[]> {
  const { rows } = await pool.query<{ created_at: Date }>(`select created_at from users where id = $1`, [userId]);
  return rows[0] ? yearsFor(rows[0].created_at, now) : [];
}

/** `me.yearInReview` (§49.12): null while the feature is off, else the latest year (itself null
 *  while the person has none). */
export async function meYearInReview(pool: Pool, userId: string, now: Date = new Date()): Promise<{ year: number | null } | null> {
  if (!(await getYearInReviewEnabled(pool))) return null;
  const years = await personYears(pool, userId, now);
  return { year: years[0] ?? null };
}

/** `dashboard.yearInReview` (§49.7): set only while the Home card is due — the feature on, the
 *  window open, the person told about that year and not yet opened it. */
export async function dashboardYearInReview(pool: Pool, userId: string, now: Date = new Date()): Promise<{ year: number } | null> {
  const year = announcingYear(now);
  if (year === null) return null;
  if (!(await getYearInReviewEnabled(pool))) return null;
  const { rows } = await pool.query<{ due: boolean }>(
    `select (year_in_review_announced = $2 and (year_in_review_seen is null or year_in_review_seen < $2)) as due
       from users where id = $1`,
    [userId, year],
  );
  return rows[0]?.due ? { year } : null;
}

/** Whether `year` is one of the caller's years with the feature on — the 404 test of both routes. */
export async function isRecapYear(pool: Pool, userId: string, year: number, now: Date = new Date()): Promise<boolean> {
  if (!(await getYearInReviewEnabled(pool))) return false;
  return (await personYears(pool, userId, now)).includes(year);
}

/** The caller's recap for `year`, or null for a 404 (the feature off, or not one of their years). */
export async function getRecap(pool: Pool, viewer: Viewer, year: number, now: Date = new Date()): Promise<Recap | null> {
  if (!(await getYearInReviewEnabled(pool))) return null;
  const years = await personYears(pool, viewer.userId, now);
  if (!years.includes(year)) return null;
  const sw = await switches(pool);
  const counts = await recapCounts(pool, viewer.userId, year, sw);
  const empty = !hasSomethingToShow(counts);
  const [highlights, ranks] = empty ? [[], []] : await Promise.all([recapHighlights(pool, viewer, year, sw), recapRanks(pool, viewer.userId, year, sw)]);
  return {
    year,
    years,
    final: isYearFinal(year, now),
    empty,
    anonymousItems: counts.anonymousItems,
    raised: counts.raised,
    solved: counts.solved,
    along: counts.along,
    highlights,
    recognition: counts.recognition,
    ranks,
  };
}

const HIGHLIGHT_ORDER: readonly HighlightKind[] = ["most_liked", "first_implemented", "widest_reach", "most_hyped"];

/** §49.5: up to four rows, each the first eligible candidate the person can still see. */
async function recapHighlights(pool: Pool, viewer: Viewer, year: number, sw: RecapSwitches): Promise<RecapHighlight[]> {
  const candidates = await highlightCandidates(pool, viewer.userId, year, sw);
  const seen = new Map<string, boolean>();
  const visible = async (c: HighlightRow): Promise<boolean> => {
    const key = `${c.type}:${c.id}`;
    const known = seen.get(key);
    if (known !== undefined) return known;
    const ok = parentAccessFor(viewer, await loadParentVisibility(pool, c.type, c.id)) === "live";
    seen.set(key, ok);
    return ok;
  };
  const out: RecapHighlight[] = [];
  for (const kind of HIGHLIGHT_ORDER) {
    const winner = await pickHighlightAsync(kind, candidates[kind], visible);
    if (winner) out.push(toHighlight(kind, winner));
  }
  return out;
}

function toHighlight(kind: HighlightKind, c: HighlightRow): RecapHighlight {
  const solution = c.type === "solution";
  return {
    kind,
    type: c.type,
    number: solution ? formatSolutionNumber(c.number) : formatChallengeNumber(c.number),
    title: solution ? c.title.slice(0, SOLUTION_TITLE_MAX) : c.title,
    parentTitle: c.parentTitle,
    figure: kind === "first_implemented" ? null : c.figure,
    date: kind === "first_implemented" && c.date ? c.date.toISOString() : null,
    anonymous: c.anonymous,
    href: solution ? itemHref(c.challengeNumber, c.number) : itemHref(c.number),
  };
}

/** §49.6: the caller's places 1–10 on the year's boards, points only while gamification is on. */
async function recapRanks(pool: Pool, userId: string, year: number, sw: RecapSwitches): Promise<Recap["ranks"]> {
  const metrics = LEADERBOARD_METRICS.filter((m) => m !== "points" || sw.gamification);
  const boards = await Promise.all(metrics.map((m) => getCachedYearLeaderboard(pool, m, year)));
  const out: Recap["ranks"] = [];
  metrics.forEach((metric, i) => {
    const place = rankedPlaceOf(boards[i]!, userId);
    if (place !== null) out.push({ metric, place });
  });
  return out;
}

/** POST …/seen: the marker and the inbox row (§49.7). */
export async function markRecapSeen(pool: Pool, userId: string, year: number): Promise<void> {
  await markYearSeen(pool, userId, year);
}
