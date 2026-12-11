// Unit tests for the year in review's pure half (INNOBOX_SPEC.md §49): the calendar, the
// nothing-at-zero rule, the level pair, the highlight and rank rules, and event 34's copy.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  announcementRunDay,
  announcingYear,
  emptyLine,
  hasSomethingToShow,
  isYearFinal,
  isYearOpen,
  latestOpenYear,
  levelChange,
  parseYearParam,
  pickHighlight,
  privacyLine,
  rankHeading,
  rankLine,
  readyMessage,
  readySubject,
  recognitionShows,
  yearBounds,
  yearsFor,
  type RecapCounts,
} from "./year-in-review.js";
import { LEVELS } from "./gamification.js";
import { NOTIFICATION_TYPES } from "./social.js";

const at = (iso: string): Date => new Date(iso);
const inYear = (year: number, d: Date): boolean => {
  const { start, end } = yearBounds(year);
  return d >= start && d < end;
};

test("the year's bounds are UTC, end-exclusive (§49.2)", () => {
  assert.equal(inYear(2026, at("2026-12-31T23:59:59.999Z")), true);
  assert.equal(inYear(2026, at("2027-01-01T00:00:00Z")), false);
  assert.equal(inYear(2027, at("2027-01-01T00:00:00Z")), true);
  assert.equal(inYear(2026, at("2026-01-01T00:00:00Z")), true);
});

test("a year opens on 1 December and stays open (§49.2)", () => {
  assert.equal(isYearOpen(2026, at("2026-11-30T23:59:59.999Z")), false);
  assert.equal(isYearOpen(2026, at("2026-12-01T00:00:00Z")), true);
  assert.equal(isYearOpen(2026, at("2029-06-01T00:00:00Z")), true);
  assert.equal(latestOpenYear(at("2026-11-30T12:00:00Z")), 2025);
  assert.equal(latestOpenYear(at("2026-12-01T00:00:00Z")), 2026);
  assert.equal(latestOpenYear(at("2027-01-15T00:00:00Z")), 2026);
  assert.equal(isYearFinal(2026, at("2026-12-31T23:59:59Z")), false);
  assert.equal(isYearFinal(2026, at("2027-01-01T00:00:00Z")), true);
});

test("the announcement window runs from 1 December to 31 January (§49.8)", () => {
  assert.equal(announcingYear(at("2026-11-30T23:59:59Z")), null);
  assert.equal(announcingYear(at("2026-12-01T00:00:00Z")), 2026);
  assert.equal(announcingYear(at("2027-01-31T23:59:59Z")), 2026);
  assert.equal(announcingYear(at("2027-02-01T00:00:00Z")), null);
  assert.equal(announcingYear(at("2027-07-01T00:00:00Z")), null);
});

test("the daily run belongs to a UTC day from 06:00 (§49.8)", () => {
  assert.equal(announcementRunDay(at("2026-12-09T05:59:59Z")), null);
  assert.equal(announcementRunDay(at("2026-12-09T06:00:00Z")), "2026-12-09");
  assert.equal(announcementRunDay(at("2026-12-09T23:00:00Z")), "2026-12-09");
});

test("a person's years run from their account's year, newest first (§49.2)", () => {
  const now = at("2026-12-09T10:00:00Z");
  assert.deepEqual(yearsFor(at("2024-05-01T00:00:00Z"), now), [2026, 2025, 2024]);
  assert.deepEqual(yearsFor(at("2026-03-01T00:00:00Z"), now), [2026]);
  assert.deepEqual(yearsFor(at("2026-03-01T00:00:00Z"), at("2026-11-01T00:00:00Z")), []);
  assert.deepEqual(yearsFor(at("2026-12-05T00:00:00Z"), now), [2026]);
});

test("a year in a URL is four digits", () => {
  assert.equal(parseYearParam("2026"), 2026);
  for (const bad of ["26", "20260", "2026a", "-2026", "", " 2026", "0999"]) assert.equal(parseYearParam(bad), null, bad);
});

const zero = (): RecapCounts => ({
  raised: { challenges: 0, validated: 0, solved: 0 },
  solved: { proposed: 0, validated: 0, implemented: 0, asAssignee: 0 },
  along: { likes: 0, hypes: 0, comments: 0, affected: 0, invitations: 0 },
  recognition: { points: 0, levelFrom: 1, levelTo: 1, badges: [] },
  anonymousItems: 0,
});

test("nothing at zero: any tile, or points or a badge, is something to show (§49.4)", () => {
  assert.equal(hasSomethingToShow(zero()), false);
  const one = zero();
  one.along.comments = 1;
  assert.equal(hasSomethingToShow(one), true);
  const assignee = zero();
  assignee.solved.asAssignee = 1;
  assert.equal(hasSomethingToShow(assignee), true);
  const points = zero();
  points.recognition!.points = 5;
  assert.equal(hasSomethingToShow(points), true);
  const badge = zero();
  badge.recognition!.badges.push({ key: "first_steps", tier: null, earnedAt: "2026-03-01T00:00:00Z" });
  assert.equal(hasSomethingToShow(badge), true);
});

test("gamification off: points and badges are not something to show (§49.9)", () => {
  const off = zero();
  off.recognition = null;
  assert.equal(hasSomethingToShow(off), false);
  assert.equal(recognitionShows(null), false);
});

test("hype off: the hypes tile is null and shows nothing (§49.9)", () => {
  const off = zero();
  off.along.hypes = null;
  assert.equal(hasSomethingToShow(off), false);
  const on = zero();
  on.along.hypes = 2;
  assert.equal(hasSomethingToShow(on), true);
});

test("the level pair, changed and unchanged (§49.4)", () => {
  const second = LEVELS[1]!.threshold;
  assert.deepEqual(levelChange(0, second), { levelFrom: 1, levelTo: 2 });
  assert.deepEqual(levelChange(0, 0), { levelFrom: 1, levelTo: 1 });
});

test("highlights: the minimum, no setback, the next visible item (§49.5)", () => {
  const c = (id: string, figure: number, status = "valid") => ({ type: "challenge" as const, id, figure, status });
  assert.equal(pickHighlight("most_liked", [c("a", 0)], () => true), null);
  assert.equal(pickHighlight("most_liked", [c("a", 1)], () => true)?.id, "a");
  assert.equal(pickHighlight("widest_reach", [c("a", 1)], () => true), null);
  assert.equal(pickHighlight("widest_reach", [c("a", 2)], () => true)?.id, "a");
  for (const s of ["rejected", "duplicate", "not_selected"]) {
    assert.equal(pickHighlight("most_hyped", [c("a", 9, s), c("b", 1)], () => true)?.id, "b", s);
  }
  // The caller orders ties by creation; the first visible one wins.
  assert.equal(pickHighlight("most_liked", [c("a", 3), c("b", 3)], () => true)?.id, "a");
  assert.equal(pickHighlight("most_liked", [c("a", 3), c("b", 3)], (x) => x.id !== "a")?.id, "b");
  assert.equal(pickHighlight("first_implemented", [c("a", 0, "implemented")], () => true)?.id, "a");
});

test("a place is shown from 1 to 10 only (§49.6)", () => {
  assert.equal(rankLine("solutions_implemented", 1), "#1 for solutions implemented");
  assert.equal(rankLine("points", 10), "#10 for points");
  assert.equal(rankLine("points", 11), null);
  assert.equal(rankLine("points", null), null);
  assert.equal(rankHeading(true), "Where you finished");
  assert.equal(rankHeading(false), "Where you stand so far");
});

test("the header and the empty state (§49.4)", () => {
  assert.equal(privacyLine(0), "Only you can see this page.");
  assert.equal(privacyLine(1), "Only you can see this page. It includes 1 item you submitted anonymously.");
  assert.equal(privacyLine(2), "Only you can see this page. It includes 2 items you submitted anonymously.");
  assert.equal(emptyLine(2026, false), "Nothing to look back on for 2026 yet.");
  assert.equal(emptyLine(2026, true), "Nothing to look back on for 2026.");
});

test("event 34: its type, and copy with no number but the year, no item and no name (§49.8)", () => {
  assert.ok((NOTIFICATION_TYPES as readonly string[]).includes("year_in_review"));
  assert.equal(readyMessage(2026), "Your 2026 in InnoBox is ready. See what you raised, what you solved and what you earned.");
  assert.equal(readySubject(2026), "Your 2026 in InnoBox is ready");
  for (const text of [readyMessage(2026), readySubject(2026)]) {
    assert.equal(text.replace("2026", "").match(/\d/), null);
    assert.equal(/CH-|SOL-/.test(text), false);
  }
});
