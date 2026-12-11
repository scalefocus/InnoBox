// Unit tests for stuck-item alerts (INNOBOX_SPEC.md §49): the arithmetic at its edges, the open
// statuses, the valid-challenge rule, the reviewer rule for every role, target validation, the
// defaults, every wording, the weekly slot and watermark, and the e-mail. The rows, the settings and
// the job are integration-tested.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CHALLENGE_STATUSES,
  SOLUTION_STATUSES,
  DEFAULT_STATUS_TARGETS,
  OPEN_CHALLENGE_STATUSES,
  OPEN_SOLUTION_STATUSES,
  STUCK_REPORT_COPY,
  STUCK_REPORT_MAX_ITEMS,
  buildRoleSet,
  challengeWaiting,
  changedStatusTargets,
  compareOverTarget,
  effectiveStatusTargets,
  isChallengeReviewer,
  isSolutionReviewer,
  isStuckReportCandidateByRole,
  latestStuckReportSlot,
  nextStuckReportSlot,
  overByText,
  overTargetCellText,
  overTargetChipText,
  overTargetItemLabel,
  overTargetItemPath,
  overTargetTabLabel,
  overTargetCountLine,
  parseStatusTargets,
  parseTargetField,
  renderStuckReport,
  solutionWaiting,
  stuckItemsPreferenceShown,
  stuckReportSlotDue,
  stuckReportSubject,
  targetTitle,
  waitingAccessibleName,
  waitingDays,
  waitingLongText,
  waitingShortText,
  type OverTargetEntry,
  type RoleGrant,
} from "./index.js";

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const NOW = new Date("2026-12-09T12:00:00Z");
const ago = (ms: number) => new Date(NOW.getTime() - ms);
const T = DEFAULT_STATUS_TARGETS;

// ── The arithmetic ──────────────────────────────────────────────────────────────────────

test("days are whole 24-hour periods, and a negative difference is 0", () => {
  assert.equal(waitingDays(ago(0), NOW), 0);
  assert.equal(waitingDays(ago(23 * HOUR), NOW), 0);
  assert.equal(waitingDays(ago(DAY), NOW), 1);
  assert.equal(waitingDays(ago(-5 * DAY), NOW), 0);
  assert.equal(waitingDays(ago(3 * DAY).toISOString(), NOW), 3);
});

test("with a target of 7: not over at 7 days 23 hours, over by 1 at 8 days", () => {
  const at = (ms: number) => challengeWaiting({ status: "awaiting_triage", statusChangedAt: ago(ms), trashed: false, hasOpenSolution: false }, T, NOW);
  assert.deepEqual(at(7 * DAY + 23 * HOUR), { days: 7, targetDays: 7, daysOver: 0 });
  assert.deepEqual(at(8 * DAY), { days: 8, targetDays: 7, daysOver: 1 });
});

test("a status with no target is never over target", () => {
  const w = challengeWaiting({ status: "needs_improvement", statusChangedAt: ago(400 * DAY), trashed: false, hasOpenSolution: false }, T, NOW);
  assert.deepEqual(w, { days: 400, targetDays: null, daysOver: 0 });
});

test("every open status of both kinds has a key, and no other status does", () => {
  assert.deepEqual(Object.keys(T.challenge).sort(), [...OPEN_CHALLENGE_STATUSES].sort());
  assert.deepEqual(Object.keys(T.solution).sort(), [...OPEN_SOLUTION_STATUSES].sort());
  for (const s of CHALLENGE_STATUSES) {
    const w = challengeWaiting({ status: s, statusChangedAt: ago(DAY), trashed: false, hasOpenSolution: false }, T, NOW);
    assert.equal(w !== null, (OPEN_CHALLENGE_STATUSES as readonly string[]).includes(s), s);
  }
  for (const s of SOLUTION_STATUSES) {
    const w = solutionWaiting({ status: s, statusChangedAt: ago(DAY), trashed: false, challengeStatus: "valid", challengeTrashed: false }, T, NOW);
    assert.equal(w !== null, (OPEN_SOLUTION_STATUSES as readonly string[]).includes(s), s);
  }
});

test("a trashed challenge has no waiting time", () => {
  assert.equal(challengeWaiting({ status: "in_review", statusChangedAt: ago(DAY), trashed: true, hasOpenSolution: false }, T, NOW), null);
});

test("the valid-challenge rule: over only while no solution is open; the days show either way", () => {
  const targets = effectiveStatusTargets({ ...T, challenge: { ...T.challenge, valid: 30 } });
  const w = (hasOpenSolution: boolean) => challengeWaiting({ status: "valid", statusChangedAt: ago(40 * DAY), trashed: false, hasOpenSolution }, targets, NOW);
  // No solution, or only closed / trashed ones (the caller passes false for both).
  assert.deepEqual(w(false), { days: 40, targetDays: 30, daysOver: 10 });
  // An open one.
  assert.deepEqual(w(true), { days: 40, targetDays: 30, daysOver: 0 });
});

test("a solution has a waiting time only under a valid or solved, untrashed challenge", () => {
  for (const cs of CHALLENGE_STATUSES) {
    const w = solutionWaiting({ status: "in_review", statusChangedAt: ago(20 * DAY), trashed: false, challengeStatus: cs, challengeTrashed: false }, T, NOW);
    assert.equal(w !== null, cs === "valid" || cs === "solved", cs);
  }
  assert.equal(solutionWaiting({ status: "in_review", statusChangedAt: ago(DAY), trashed: true, challengeStatus: "valid", challengeTrashed: false }, T, NOW), null);
  assert.equal(solutionWaiting({ status: "in_review", statusChangedAt: ago(DAY), trashed: false, challengeStatus: "valid", challengeTrashed: true }, T, NOW), null);
  assert.deepEqual(
    solutionWaiting({ status: "in_review", statusChangedAt: ago(20 * DAY), trashed: false, challengeStatus: "valid", challengeTrashed: false }, T, NOW),
    { days: 20, targetDays: 14, daysOver: 6 },
  );
});

// ── Targets ─────────────────────────────────────────────────────────────────────────────

test("the shipped defaults", () => {
  assert.deepEqual(T.challenge, { awaiting_triage: 7, in_review: 14, meeting_scheduled: 14, needs_improvement: null, valid: null });
  assert.deepEqual(T.solution, {
    proposed: 7,
    in_review: 14,
    needs_improvement: null,
    valid: 14,
    accepted_internally: 14,
    waiting_for_resources: 30,
    in_implementation: 90,
    external_acceptance: 30,
  });
});

test("the defaults apply while the key is absent, and an invalid stored set is ignored whole", () => {
  assert.deepEqual(effectiveStatusTargets(undefined), T);
  assert.deepEqual(effectiveStatusTargets(null), T);
  assert.deepEqual(effectiveStatusTargets({ challenge: { awaiting_triage: 3 } }), T);
  const stored = { challenge: { ...T.challenge, awaiting_triage: 1 }, solution: { ...T.solution } };
  assert.equal(effectiveStatusTargets(stored).challenge.awaiting_triage, 1);
});

test("target validation: 0, 366, 1.5, a string, a missing and an unknown status are refused; null and the bounds pass", () => {
  const withValue = (v: unknown) => ({ challenge: { ...T.challenge, in_review: v }, solution: { ...T.solution } });
  for (const bad of [0, 366, 1.5, "7", -1, true]) assert.equal(parseStatusTargets(withValue(bad)).ok, false, String(bad));
  for (const good of [null, 1, 365]) assert.equal(parseStatusTargets(withValue(good)).ok, true, String(good));
  const { in_review: _dropped, ...missing } = T.challenge;
  assert.equal(parseStatusTargets({ challenge: missing, solution: T.solution }).ok, false);
  assert.equal(parseStatusTargets({ challenge: { ...T.challenge, solved: 3 }, solution: T.solution }).ok, false);
  assert.equal(parseStatusTargets({ challenge: T.challenge, solution: T.solution, other: {} }).ok, false);
  assert.equal(parseStatusTargets({ challenge: T.challenge }).ok, false);
  assert.equal(parseStatusTargets("x").ok, false);
});

test("the card's field: empty is none, a whole number in range is kept, anything else is invalid", () => {
  assert.deepEqual(parseTargetField(""), { ok: true, value: null });
  assert.deepEqual(parseTargetField(" 14 "), { ok: true, value: 14 });
  for (const bad of ["0", "366", "1.5", "abc", "-3"]) assert.equal(parseTargetField(bad).ok, false, bad);
});

test("the audit diff carries only the targets that changed", () => {
  const after = { challenge: { ...T.challenge, in_review: 10 }, solution: { ...T.solution, valid: null } };
  assert.deepEqual(changedStatusTargets(T, after), {
    before: { "challenge.in_review": 14, "solution.valid": 14 },
    after: { "challenge.in_review": 10, "solution.valid": null },
  });
});

// ── Reviewers ───────────────────────────────────────────────────────────────────────────

const NS = "11111111-1111-4111-8111-111111111111";
const OTHER_NS = "22222222-2222-4222-8222-222222222222";
const GLOBAL = "99999999-9999-4999-8999-999999999999";
const ME = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SOMEONE = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function viewer(grants: RoleGrant[], opts: { board?: boolean } = {}) {
  return { userId: ME, roles: buildRoleSet(grants, { globalNamespaceId: GLOBAL, innovationBoardMember: opts.board }) };
}
function challenge(over: Partial<{ status: string; assigneeId: string | null; authorIds: string[]; visibility: "org" | "namespace" | "people" }> = {}) {
  return {
    id: "c1",
    namespaceId: NS,
    visibility: over.visibility ?? "org",
    status: (over.status ?? "in_review") as "in_review",
    assigneeId: over.assigneeId ?? null,
    authorIds: over.authorIds ?? [SOMEONE],
    trashed: false,
  };
}
const admin = [{ role: "namespace_admin" as const, namespaceId: NS }];
const committee = [{ role: "committee" as const, namespaceId: NS }];

test("a challenge's reviewers: admins, committee non-authors, the assignee", () => {
  assert.equal(isChallengeReviewer(viewer([{ role: "platform_admin", namespaceId: null }]), challenge()), true);
  assert.equal(isChallengeReviewer(viewer(admin), challenge()), true);
  assert.equal(isChallengeReviewer(viewer([{ role: "namespace_admin", namespaceId: OTHER_NS }]), challenge()), false);
  assert.equal(isChallengeReviewer(viewer(committee), challenge()), true);
  // A committee member who is an author is barred…
  assert.equal(isChallengeReviewer(viewer(committee), challenge({ authorIds: [ME] })), false);
  // …unless also the assignee, or an admin.
  assert.equal(isChallengeReviewer(viewer(committee), challenge({ authorIds: [ME], assigneeId: ME })), true);
  assert.equal(isChallengeReviewer(viewer([...committee, ...admin]), challenge({ authorIds: [ME] })), true);
  assert.equal(isChallengeReviewer(viewer([]), challenge({ assigneeId: ME })), true);
  // An author, a stranger, an innovation board member.
  assert.equal(isChallengeReviewer(viewer([]), challenge({ authorIds: [ME] })), false);
  assert.equal(isChallengeReviewer(viewer([]), challenge()), false);
  assert.equal(isChallengeReviewer(viewer([], { board: true }), challenge({ status: "awaiting_triage" })), false);
});

test("seeing comes first: committee and awaiting_triage, an assignee who cannot see a namespace challenge", () => {
  assert.equal(isChallengeReviewer(viewer(committee), challenge({ status: "awaiting_triage" })), false);
  assert.equal(isChallengeReviewer(viewer([]), challenge({ assigneeId: ME, visibility: "namespace" })), false);
});

test("a solution's reviewers: the bar is read on the solution's authors, not the challenge's", () => {
  const sol = (authorIds: string[]) => ({ status: "in_review" as const, authorIds, trashed: false });
  assert.equal(isSolutionReviewer(viewer(committee), challenge({ status: "valid", authorIds: [ME] }), sol([SOMEONE])), true);
  assert.equal(isSolutionReviewer(viewer(committee), challenge({ status: "valid" }), sol([ME])), false);
  assert.equal(isSolutionReviewer(viewer(admin), challenge({ status: "valid" }), sol([ME])), true);
  assert.equal(isSolutionReviewer(viewer([]), challenge({ status: "valid", assigneeId: ME }), sol([ME])), true);
  assert.equal(isSolutionReviewer(viewer([]), challenge({ status: "valid" }), sol([ME])), false);
  assert.equal(isSolutionReviewer(viewer([], { board: true }), challenge({ status: "valid" }), { ...sol([SOMEONE]), status: "proposed" as const }), false);
});

test("a candidate by role, and when the profile switch is shown", () => {
  const roles = (grants: RoleGrant[]) => buildRoleSet(grants, { globalNamespaceId: GLOBAL });
  assert.equal(isStuckReportCandidateByRole(roles([{ role: "platform_admin", namespaceId: null }]), false), true);
  assert.equal(isStuckReportCandidateByRole(roles(admin), false), true);
  assert.equal(isStuckReportCandidateByRole(roles(committee), false), true);
  assert.equal(isStuckReportCandidateByRole(roles([]), true), true);
  assert.equal(isStuckReportCandidateByRole(roles([{ role: "member", namespaceId: NS }]), false), false);
  assert.equal(stuckItemsPreferenceShown({ platformEnabled: true, candidateByRole: true }), true);
  assert.equal(stuckItemsPreferenceShown({ platformEnabled: false, candidateByRole: true }), false);
  assert.equal(stuckItemsPreferenceShown({ platformEnabled: true, candidateByRole: false }), false);
});

// ── Wording ─────────────────────────────────────────────────────────────────────────────

test("every wording, singular and plural", () => {
  assert.equal(waitingLongText(0), "Less than a day in this status");
  assert.equal(waitingLongText(1), "1 day in this status");
  assert.equal(waitingLongText(12), "12 days in this status");
  assert.equal(waitingShortText(0), "< 1 day");
  assert.equal(waitingShortText(1), "1 day");
  assert.equal(waitingShortText(12), "12 days");
  assert.equal(overTargetChipText(1), "1 day over target");
  assert.equal(overTargetChipText(5), "5 days over target");
  assert.equal(overTargetCellText(1), "1 over");
  assert.equal(overTargetCellText(5), "5 over");
  assert.equal(overByText(16), "16 days");
  assert.equal(targetTitle("challenge", "in_review", 14), "Target for In review: 14 days");
  assert.equal(targetTitle("solution", "proposed", 1), "Target for Proposed: 1 day");
  assert.equal(waitingAccessibleName({ days: 12, targetDays: 7, daysOver: 5 }), "12 days in this status, 5 days over target");
  assert.equal(waitingAccessibleName({ days: 3, targetDays: 7, daysOver: 0 }), "3 days in this status");
  assert.equal(overTargetTabLabel(0), "Over target");
  assert.equal(overTargetTabLabel(12), "Over target · 12");
  assert.equal(overTargetCountLine(12), "12 over target");
  assert.equal(overTargetItemLabel({ type: "challenge", number: "12", challengeNumber: "12" }), "CH-12");
  assert.equal(overTargetItemLabel({ type: "solution", number: "34", challengeNumber: "12" }), "SOL-34 · CH-12");
  assert.equal(overTargetItemPath({ type: "solution", number: "34", challengeNumber: "12" }), "/challenges/12#SOL-34");
});

// ── The weekly slot ─────────────────────────────────────────────────────────────────────

test("the latest passed slot and the next slot, including exactly Monday 06:00:00", () => {
  // 2026-12-07 is a Monday.
  const monday6 = new Date("2026-12-07T06:00:00Z");
  assert.equal(latestStuckReportSlot(monday6).toISOString(), monday6.toISOString());
  assert.equal(nextStuckReportSlot(monday6).toISOString(), "2026-12-14T06:00:00.000Z");
  assert.equal(latestStuckReportSlot(new Date("2026-12-07T05:59:59Z")).toISOString(), "2026-11-30T06:00:00.000Z");
  assert.equal(latestStuckReportSlot(NOW).toISOString(), "2026-12-07T06:00:00.000Z");
  assert.equal(nextStuckReportSlot(NOW).toISOString(), "2026-12-14T06:00:00.000Z");
});

test("the watermark: nothing owed after switching on, one report after two missed weeks", () => {
  // Switching on stamps the latest passed slot.
  const stamped = latestStuckReportSlot(NOW);
  assert.equal(stuckReportSlotDue(stamped, NOW), null);
  assert.equal(stuckReportSlotDue(stamped, new Date("2026-12-14T06:00:00Z"))?.toISOString(), "2026-12-14T06:00:00.000Z");
  // Two missed weeks: one report, for the latest slot.
  assert.equal(stuckReportSlotDue(new Date("2026-11-23T06:00:00Z"), NOW)?.toISOString(), "2026-12-07T06:00:00.000Z");
  assert.equal(stuckReportSlotDue(null, NOW)?.toISOString(), "2026-12-07T06:00:00.000Z");
});

// ── The e-mail ──────────────────────────────────────────────────────────────────────────

function entry(over: Partial<OverTargetEntry> & { daysOver: number }): OverTargetEntry {
  const { daysOver, ...rest } = over;
  return {
    type: "challenge",
    number: "12",
    challengeNumber: "12",
    title: "Faster onboarding",
    status: "in_review",
    namespaceSlug: "finance",
    statusChangedAt: ago((14 + daysOver) * DAY),
    waiting: { days: 14 + daysOver, targetDays: 14, daysOver },
    assigneeId: null,
    assigneeDisplayName: null,
    assigneeScrubbed: null,
    ...rest,
  };
}
const BASE = "https://x.test";

test("the e-mail: entries in order, the second line, the assignee, the closing link for an admin", () => {
  const items = [
    entry({ daysOver: 2, number: "5", challengeNumber: "5", assigneeId: ME, assigneeDisplayName: "Me" }),
    entry({ daysOver: 16, type: "solution", number: "34", challengeNumber: "12", status: "valid", assigneeId: SOMEONE, assigneeDisplayName: "Ana Petrova" }),
  ];
  const mail = renderStuckReport(items, { recipientId: ME, isAdmin: true, baseUrl: BASE })!;
  assert.equal(mail.subject, "2 items you review are over target");
  const blocks = mail.text.split("\n\n");
  assert.equal(blocks[0], STUCK_REPORT_COPY.opening);
  assert.equal(blocks[1], ["SOL-34 on CH-12 · /finance — Faster onboarding", `${BASE}/challenges/12#SOL-34`, "Valid · 30 days, 16 over target · Assigned to Ana Petrova"].join("\n"));
  assert.equal(blocks[2], ["CH-5 · /finance — Faster onboarding", `${BASE}/challenges/5`, "In review · 16 days, 2 over target · Assigned to you"].join("\n"));
  assert.equal(blocks[3], `Open the Over target list\n${BASE}/admin/triage?tab=over-target`);
  assert.equal(blocks[4], STUCK_REPORT_COPY.closing);
});

test("the e-mail: no closing link for a reviewer who is no admin; Unassigned and Deleted User", () => {
  const mail = renderStuckReport(
    [entry({ daysOver: 3 }), entry({ daysOver: 1, number: "7", challengeNumber: "7", assigneeId: SOMEONE, assigneeDisplayName: "Old Name", assigneeScrubbed: true })],
    { recipientId: ME, isAdmin: false, baseUrl: BASE },
  )!;
  assert.ok(!mail.text.includes("Open the Over target list"));
  assert.ok(mail.text.includes("· Unassigned"));
  assert.ok(mail.text.includes("Assigned to Deleted User"));
  assert.ok(!mail.text.includes("Old Name"));
});

test("the e-mail: the cap of 25 and 'and K more', the singular subject, the preview prefix, nothing when empty", () => {
  const many = Array.from({ length: 30 }, (_, i) => entry({ daysOver: i + 1, number: String(i + 1), challengeNumber: String(i + 1) }));
  const mail = renderStuckReport(many, { recipientId: ME, isAdmin: false, baseUrl: BASE })!;
  assert.equal(mail.text.split("\n\n").filter((b) => b.startsWith("CH-")).length, STUCK_REPORT_MAX_ITEMS);
  assert.ok(mail.text.includes("\n\nand 5 more\n\n"));
  assert.equal(stuckReportSubject(1), "1 item you review is over target");
  assert.equal(renderStuckReport([entry({ daysOver: 1 })], { recipientId: ME, isAdmin: false, preview: true, baseUrl: BASE })!.subject, "Preview: 1 item you review is over target");
  assert.equal(renderStuckReport([], { recipientId: ME, isAdmin: true, baseUrl: BASE }), null);
});

test("the e-mail names no author: an entry carries none to name", () => {
  const mail = renderStuckReport([entry({ daysOver: 1 })], { recipientId: ME, isAdmin: true, baseUrl: BASE })!;
  assert.ok(!/anonymous|author/i.test(mail.text));
});

test("the order: days over, then earlier status change, then challenges before solutions, then lower number", () => {
  const sameAt = ago(30 * DAY);
  const a = entry({ daysOver: 5, statusChangedAt: sameAt, type: "solution", number: "1" });
  const b = entry({ daysOver: 5, statusChangedAt: sameAt, number: "9" });
  const c = entry({ daysOver: 5, statusChangedAt: sameAt, number: "3" });
  const d = entry({ daysOver: 5, statusChangedAt: ago(40 * DAY), number: "50" });
  const e = entry({ daysOver: 9, number: "60" });
  assert.deepEqual([a, b, c, d, e].sort(compareOverTarget).map((x) => `${x.type[0]}${x.number}`), ["c60", "c50", "c3", "c9", "s1"]);
});
