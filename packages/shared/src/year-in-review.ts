// The year in review (INNOBOX_SPEC.md §48) — pure and CLIENT-SAFE (also exposed at
// `@innobox/shared/year-in-review` for the page, the Home card and the account menu). This module
// owns the calendar: a year's UTC bounds, the moment it opens (1 December), the announcement window
// (1 December to 31 January), a person's list of years; the nothing-at-zero rule that decides
// whether a recap has something to show — the ONE rule the page and the worker's announcement job
// both use (§48.4, §48.8); the highlight and rank rules; and every line of copy. The counting itself
// is SQL (year-in-review-db.ts); the highlights' visibility test and the ranks live in the web tier.

import { levelFor } from "./gamification.js";

// ── The calendar (§48.2, §48.8) ──────────────────────────────────────────────────────────

/** December, as JavaScript counts months: the month a year opens in. */
const DECEMBER = 11;
/** February: the month the announcement window has closed by. */
const FEBRUARY = 1;

/** Year `Y` runs from `Y-01-01T00:00:00Z` up to, but not including, `(Y+1)-01-01T00:00:00Z`. */
export function yearBounds(year: number): { start: Date; end: Date } {
  return { start: new Date(Date.UTC(year, 0, 1)), end: new Date(Date.UTC(year + 1, 0, 1)) };
}

/** The moment year `Y` opens: `Y-12-01T00:00:00Z`. Before it the year does not exist. */
export function yearOpensAt(year: number): Date {
  return new Date(Date.UTC(year, DECEMBER, 1));
}

/** Whether year `Y` is open at `now` — from 1 December of that year, for good. */
export function isYearOpen(year: number, now: Date): boolean {
  return now.getTime() >= yearOpensAt(year).getTime();
}

/** Whether year `Y` is over at `now` — its page then drops the *so far* line. */
export function isYearFinal(year: number, now: Date): boolean {
  return now.getTime() >= yearBounds(year).end.getTime();
}

/** The latest open year at `now`: this year from 1 December, else last year. */
export function latestOpenYear(now: Date): number {
  const y = now.getUTCFullYear();
  return isYearOpen(y, now) ? y : y - 1;
}

/** The announcement window of year `Y`: `Y-12-01T00:00:00Z` up to `(Y+1)-02-01T00:00:00Z`. */
export function announcementWindow(year: number): { start: Date; end: Date } {
  return { start: yearOpensAt(year), end: new Date(Date.UTC(year + 1, FEBRUARY, 1)) };
}

/** The year whose announcement window is open at `now`, or null. Only one window is ever open. */
export function announcingYear(now: Date): number | null {
  const candidate = latestOpenYear(now);
  const w = announcementWindow(candidate);
  return now.getTime() >= w.start.getTime() && now.getTime() < w.end.getTime() ? candidate : null;
}

/**
 * A person's years, newest first: every open year from the UTC year their account was created to
 * the latest open one. Empty while they have none (an account created this year, before 1 December).
 */
export function yearsFor(accountCreatedAt: Date, now: Date): number[] {
  const first = accountCreatedAt.getUTCFullYear();
  const out: number[] = [];
  for (let y = latestOpenYear(now); y >= first; y--) out.push(y);
  return out;
}

/** A year in a URL: four digits, nothing else. Whether it is one of the person's is `yearsFor`'s. */
export function parseYearParam(raw: string): number | null {
  if (!/^\d{4}$/.test(raw)) return null;
  const year = Number(raw);
  return year >= 2000 ? year : null;
}

/** The daily announcement runs at the first pass at or after 06:00 UTC (the §12.1 daily slot). */
export const YEAR_IN_REVIEW_RUN_HOUR_UTC = 6;

/** The UTC day a run at `now` belongs to, or null before 06:00 UTC — the job runs once per such day. */
export function announcementRunDay(now: Date): string | null {
  if (now.getUTCHours() < YEAR_IN_REVIEW_RUN_HOUR_UTC) return null;
  return now.toISOString().slice(0, 10);
}

// ── What is counted (§48.3) ──────────────────────────────────────────────────────────────

export interface RecapRaised {
  challenges: number;
  validated: number;
  solved: number;
}

export interface RecapSolved {
  proposed: number;
  validated: number;
  implemented: number;
  asAssignee: number;
}

export interface RecapAlong {
  likes: number;
  /** Null while hype is off (§48.9). */
  hypes: number | null;
  comments: number;
  affected: number;
  invitations: number;
}

export interface RecapBadge {
  key: string;
  /** The highest tier earned in the year; null for a one-off badge. */
  tier: number | null;
  earnedAt: string;
}

export interface RecapRecognition {
  points: number;
  levelFrom: number;
  levelTo: number;
  badges: RecapBadge[];
}

/** Every number of §48.3 for one person and one year, as the shared SQL counts them. */
export interface RecapCounts {
  raised: RecapRaised;
  solved: RecapSolved;
  along: RecapAlong;
  /** Null while gamification is off (§48.9). */
  recognition: RecapRecognition | null;
  /** How many anonymous items the totals include (§48.4 header). */
  anonymousItems: number;
}

/**
 * §48.4 nothing-at-zero, the test §48.8 calls *something to show*: at least one tile whose number is
 * not 0, or — while gamification is on — points earned or a badge earned in the year. The level is
 * shown only beside points or a badge, never alone. Highlights and ranks need no test of their own:
 * every highlight is an item that already counts under a tile, and every place rests on a count that
 * does (§48.5, §48.6).
 */
export function hasSomethingToShow(c: Pick<RecapCounts, "raised" | "solved" | "along" | "recognition">): boolean {
  const tiles = [
    c.raised.challenges,
    c.raised.validated,
    c.raised.solved,
    c.solved.proposed,
    c.solved.validated,
    c.solved.implemented,
    c.solved.asAssignee,
    c.along.likes,
    c.along.hypes ?? 0,
    c.along.comments,
    c.along.affected,
    c.along.invitations,
  ];
  if (tiles.some((n) => n > 0)) return true;
  return recognitionShows(c.recognition);
}

/** Whether the *Recognition* section renders: gamification on, and points or a badge in the year. */
export function recognitionShows(r: RecapRecognition | null): boolean {
  return r !== null && (r.points > 0 || r.badges.length > 0);
}

/** §48.4: the level a person held when the year began and when it ended, from their points. */
export function levelChange(pointsBeforeYear: number, pointsByYearEnd: number): { levelFrom: number; levelTo: number } {
  return { levelFrom: levelFor(pointsBeforeYear).level, levelTo: levelFor(pointsByYearEnd).level };
}

// ── Highlights (§48.5) ───────────────────────────────────────────────────────────────────

export const HIGHLIGHT_KINDS = ["most_liked", "first_implemented", "widest_reach", "most_hyped"] as const;
export type HighlightKind = (typeof HIGHLIGHT_KINDS)[number];

/** The least figure that wins a highlight; first implemented has a date, not a figure. */
export const HIGHLIGHT_MINIMUM: Record<HighlightKind, number> = {
  most_liked: 1,
  first_implemented: 0,
  widest_reach: 2,
  most_hyped: 1,
};

/** The outcomes that can never win a highlight (decision 5). */
export const SETBACK_STATUSES: readonly string[] = ["rejected", "duplicate", "not_selected"];

export interface HighlightCandidate {
  type: "challenge" | "solution";
  id: string;
  figure: number;
  status: string;
}

/**
 * The winner of one highlight: the first candidate — the caller passes them best first, ties to the
 * item created first — that meets the minimum, is not a setback and is still visible to the person.
 * An item they lost sight of is skipped and the next one takes its place.
 */
export function pickHighlight<T extends HighlightCandidate>(kind: HighlightKind, ordered: readonly T[], visible: (c: T) => boolean): T | null {
  for (const c of ordered) {
    if (highlightEligible(kind, c) && visible(c)) return c;
  }
  return null;
}

/** The async twin of `pickHighlight`, for a visibility test that reads the database. */
export async function pickHighlightAsync<T extends HighlightCandidate>(kind: HighlightKind, ordered: readonly T[], visible: (c: T) => Promise<boolean>): Promise<T | null> {
  for (const c of ordered) {
    if (highlightEligible(kind, c) && (await visible(c))) return c;
  }
  return null;
}

/** The pure half of the test: the minimum figure, and never a setback. */
export function highlightEligible(kind: HighlightKind, c: Pick<HighlightCandidate, "figure" | "status">): boolean {
  return c.figure >= HIGHLIGHT_MINIMUM[kind] && !SETBACK_STATUSES.includes(c.status);
}

// ── Where you finished (§48.6) ───────────────────────────────────────────────────────────

/** A place is shown only from 1 to this. */
export const RANK_SHOWN_MAX = 10;

export const RANK_METRIC_LABEL: Record<string, string> = {
  solutions_implemented: "solutions implemented",
  challenges_submitted: "challenges submitted",
  solutions_proposed: "solutions proposed",
  likes_received: "likes received",
  points: "points",
};

/** The person's place on a ranked board (best first), or null when they are not on it or are
 *  below the top 10. */
export function rankedPlaceOf(board: readonly { userId: string }[], userId: string): number | null {
  const i = board.findIndex((e) => e.userId === userId);
  return i < 0 || i >= RANK_SHOWN_MAX ? null : i + 1;
}

/** `"#4 for solutions implemented"`, or null below the top 10 — no place, no percentile. */
export function rankLine(metric: string, place: number | null): string | null {
  if (place === null || place < 1 || place > RANK_SHOWN_MAX) return null;
  return `#${place} for ${RANK_METRIC_LABEL[metric] ?? metric}`;
}

// ── Copy (§48.4, §48.7, §48.8) ───────────────────────────────────────────────────────────

export const YIR_COPY = {
  menuItem: "Year in review",
  notOpenYet: "Your year in review opens on 1 December.",
  soFar: "So far — this page keeps counting until 31 December.",
  private: "Only you can see this page.",
  rankNote: "Rankings count only work that everyone in the organization can see, so they may count fewer items than the numbers above.",
  anonymousTag: "Anonymous",
  anonymousTooltip: "You submitted this anonymously. Only you see it here.",
  raiseLink: "Raise a challenge",
  homeLine: "See what you raised, what you solved and what you earned this year.",
  homeButton: "See your year",
  settingsLine: "Each December everyone gets a private recap of their year, and is told when it is ready: in the app and by one e-mail.",
} as const;

/** The page title, e.g. *"Your 2026 in InnoBox"*. */
export function yearTitle(year: number): string {
  return `Your ${year} in InnoBox`;
}

/** The Home card's heading. */
export function homeCardTitle(year: number): string {
  return `Your ${year} in InnoBox is ready`;
}

/** The header's privacy line, with the anonymous clause when the totals include such items. */
export function privacyLine(anonymousItems: number): string {
  if (anonymousItems <= 0) return YIR_COPY.private;
  return `${YIR_COPY.private} It includes ${anonymousItems} ${anonymousItems === 1 ? "item" : "items"} you submitted anonymously.`;
}

/** The empty state: with a link while the year runs, without once it is over. */
export function emptyLine(year: number, final: boolean): string {
  return final ? `Nothing to look back on for ${year}.` : `Nothing to look back on for ${year} yet.`;
}

/** The rank section's heading. */
export function rankHeading(final: boolean): string {
  return final ? "Where you finished" : "Where you stand so far";
}

/** Event 31's in-app line (§48.8): no number, no item, no name. */
export function readyMessage(year: number): string {
  return `Your ${year} in InnoBox is ready. See what you raised, what you solved and what you earned.`;
}

/** Event 31's e-mail subject. */
export function readySubject(year: number): string {
  return `Your ${year} in InnoBox is ready`;
}

/** The page a year's recap lives at. */
export function yearPath(year: number): string {
  return `/year-in-review/${year}`;
}
