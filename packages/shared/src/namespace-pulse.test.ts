// Unit tests for the namespace pulse's pure rules (INNOBOX_SPEC.md §51): the week, the two prompts
// and their closed-set output checks, the per-reader entry filter, the §10.3 scrub, event 39's copy
// and the reader gates.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildRoleSet, type RoleGrant } from "./rbac.js";
import {
  PULSE_WAITING_SHOWN,
  buildPulsePairsPrompt,
  buildPulseThemesPrompt,
  canManagePulse,
  canReadPulse,
  filterPulseBrief,
  isPulseWeek,
  processPulsePairs,
  processPulseThemes,
  pulseCitedIds,
  pulseDaysWaiting,
  pulseDismissKey,
  pulseHasEntries,
  pulseNamespaceList,
  pulseReadyEmailText,
  pulseReadyMessage,
  pulseRegenerationsLeft,
  pulseRunFor,
  scrubPulseBrief,
  type PulseChallengeFacts,
  type PulsePairCandidate,
  type PulseSolutionFacts,
  type PulseStoredBrief,
  type PulseWaitingRow,
} from "./namespace-pulse.js";

const GLOBAL = "00000000-0000-0000-0000-000000000000";
const NS = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";

function roles(grants: RoleGrant[]) {
  return buildRoleSet(grants, { globalNamespaceId: GLOBAL });
}
const admin = { userId: "admin", roles: roles([{ role: "namespace_admin", namespaceId: NS }]) };
const committee = { userId: "cm", roles: roles([{ role: "committee", namespaceId: NS }]) };
const member = { userId: "m", roles: roles([{ role: "member", namespaceId: NS }]) };

function ch(id: string, over: Partial<PulseChallengeFacts> = {}): PulseChallengeFacts {
  return {
    id,
    number: id.replace(/\D/g, "") || "1",
    title: `Title ${id}`,
    status: "in_review",
    visibility: "org",
    namespaceId: NS,
    namespaceName: "Finance",
    assigneeId: null,
    assignee: null,
    authorIds: ["author"],
    trashed: false,
    duplicateOfId: null,
    ...over,
  };
}

function brief(over: Partial<PulseStoredBrief> = {}): PulseStoredBrief {
  return {
    namespaceId: NS,
    weekStart: "2026-11-30",
    generatedAt: "2026-12-07T06:00:00.000Z",
    waiting: [],
    themes: [],
    pairs: [],
    themesStatus: "ready",
    pairsStatus: "ready",
    ...over,
  };
}

// ── The week ────────────────────────────────────────────────────────────────────────────

test("the Monday run covers the ISO week just ended, and only from 06:00 UTC", () => {
  // Monday 7 Dec 2026, 06:00 → the week of Monday 30 Nov.
  assert.deepEqual(pulseRunFor(new Date("2026-12-07T06:00:00Z")).weekStart, "2026-11-30");
  assert.deepEqual(pulseRunFor(new Date("2026-12-09T12:00:00Z")).weekStart, "2026-11-30", "a missed slot later the same week");
  assert.deepEqual(pulseRunFor(new Date("2026-12-07T05:59:00Z")).weekStart, "2026-11-23", "before 06:00 it is last week's run");
  assert.deepEqual(pulseRunFor(new Date("2026-12-13T23:59:00Z")).weekStart, "2026-11-30", "Sunday night");
  assert.equal(pulseRunFor(new Date("2026-12-09T12:00:00Z")).runAt.toISOString(), "2026-12-07T06:00:00.000Z");
});

test("a week is a real Monday date", () => {
  assert.equal(isPulseWeek("2026-11-30"), true);
  assert.equal(isPulseWeek("2026-12-01"), false, "a Tuesday");
  assert.equal(isPulseWeek("2026-02-30"), false);
  assert.equal(isPulseWeek("30/11/2026"), false);
  assert.equal(isPulseWeek(null), false);
});

test("waiting days are whole days, never negative", () => {
  assert.equal(pulseDaysWaiting("2026-11-14T06:00:00Z", "2026-12-07T06:00:00Z"), 23);
  assert.equal(pulseDaysWaiting("2026-12-07T05:00:00Z", "2026-12-07T06:00:00Z"), 0);
  assert.equal(pulseDaysWaiting("2026-12-08T00:00:00Z", "2026-12-07T06:00:00Z"), 0);
});

// ── Prompts and output ──────────────────────────────────────────────────────────────────

test("the prompts carry number, title and excerpt only — no person, no anonymity flag, no restricted marker", () => {
  const inputs = [
    { number: 12, title: "Slow invoices", excerpt: "x".repeat(800), restricted: true },
    { number: 13, title: "Invoice approvals", excerpt: "Approvals take weeks" },
  ];
  const themes = buildPulseThemesPrompt(inputs);
  const body = themes.messages[0]!.content;
  assert.match(body, /#12 Slow invoices/);
  assert.ok(!body.includes("x".repeat(501)), "the excerpt is capped at 500");
  for (const word of ["author", "anonymous", "restricted", "assignee"]) assert.ok(!body.toLowerCase().includes(word), word);

  const pairs = buildPulsePairsPrompt([{ a: { id: "a", ...inputs[0]! }, b: { id: "b", ...inputs[1]! } }]);
  assert.match(pairs.messages[0]!.content, /PAIR 1/);
  assert.ok(!pairs.messages[0]!.content.includes("restricted"));
});

test("themes are closed over the input: unknown numbers dropped, under two dropped, at most five, capped text", () => {
  const map = new Map([
    [12, { id: "c12", newThisWeek: false }],
    [13, { id: "c13", newThisWeek: true }],
    [14, { id: "c14", newThisWeek: false }],
  ]);
  const out = processPulseThemes(
    {
      themes: [
        { name: "Invoicing", summary: "s".repeat(300), numbers: [12, "#13", 99] },
        { name: "Lonely", summary: "x", numbers: [14, 99, 98] },
        { name: "", summary: "no name", numbers: [12, 13] },
        { name: "n".repeat(90), summary: "dup ids", numbers: [12, 12, 14] },
        ...Array.from({ length: 6 }, (_, i) => ({ name: `T${i}`, summary: "", numbers: [12, 14] })),
      ],
    },
    map,
  );
  assert.ok(out);
  assert.equal(out.length, 5);
  assert.deepEqual(out[0], { name: "Invoicing", summary: "s".repeat(200), challengeIds: ["c12", "c13"], newThisWeek: true });
  assert.equal(out[1]!.name.length, 60);
  assert.deepEqual(out[1]!.challengeIds, ["c12", "c14"]);
  assert.equal(out[1]!.newThisWeek, false);
  assert.equal(processPulseThemes({ nope: [] }, map), null, "an unusable answer is a failure");
  assert.deepEqual(processPulseThemes({ themes: [] }, map), []);
});

test("pairs are closed over the candidate set, deduplicated, lower number first, at most ten", () => {
  const cand = (a: number, b: number): PulsePairCandidate => ({
    a: { id: `c${a}`, number: a, title: "", excerpt: "" },
    b: { id: `c${b}`, number: b, title: "", excerpt: "" },
  });
  const candidates = [cand(30, 12), cand(31, 13)];
  const out = processPulsePairs({ pairs: [{ pair: 1, reason: "r".repeat(250) }, { pair: 1, reason: "again" }, { pair: 7, reason: "no" }, { pair: "2", reason: "ok" }] }, candidates);
  assert.deepEqual(out, [
    { challengeIds: ["c12", "c30"], reason: "r".repeat(200) },
    { challengeIds: ["c13", "c31"], reason: "ok" },
  ]);
  const many = Array.from({ length: 15 }, (_, i) => cand(100 + i, i + 1));
  assert.equal(processPulsePairs({ pairs: many.map((_, i) => ({ pair: i + 1, reason: "" })) }, many)?.length, 10);
  assert.equal(processPulsePairs("nope", candidates), null);
});

// ── The per-reader filter ───────────────────────────────────────────────────────────────

test("an awaiting_triage citation hides a theme from a committee member, not from an admin", () => {
  const challenges = new Map([
    ["c1", ch("c1", { status: "awaiting_triage" })],
    ["c2", ch("c2")],
    ["c3", ch("c3")],
  ]);
  const b = brief({
    themes: [
      { name: "With triage", summary: "", challengeIds: ["c1", "c2"], newThisWeek: true },
      { name: "Open", summary: "", challengeIds: ["c2", "c3"], newThisWeek: false },
    ],
  });
  const input = { brief: b, challenges, solutions: new Map(), dismissed: new Set<string>() };
  assert.deepEqual(filterPulseBrief({ ...input, viewer: admin }).themes.map((t) => t.name), ["With triage", "Open"]);
  assert.deepEqual(filterPulseBrief({ ...input, viewer: committee }).themes.map((t) => t.name), ["Open"]);
});

test("a namespace-restricted citation hides an entry from someone outside the namespace", () => {
  const outsider = { userId: "o", roles: roles([{ role: "committee", namespaceId: OTHER }]) };
  const challenges = new Map([
    ["c2", ch("c2", { visibility: "namespace" })],
    ["c3", ch("c3")],
  ]);
  const b = brief({ themes: [{ name: "T", summary: "", challengeIds: ["c2", "c3"], newThisWeek: false }], pairs: [{ challengeIds: ["c2", "c3"], reason: "" }] });
  const view = filterPulseBrief({ brief: b, challenges, solutions: new Map(), dismissed: new Set(), viewer: outsider });
  assert.equal(view.themes.length, 0);
  assert.equal(view.pairs.length, 0);
});

test("a pair involving the reader's own challenge is hidden from them; a theme is not", () => {
  const challenges = new Map([
    ["c2", ch("c2", { authorIds: ["admin", "x"] })],
    ["c3", ch("c3")],
  ]);
  const b = brief({ themes: [{ name: "T", summary: "", challengeIds: ["c2", "c3"], newThisWeek: false }], pairs: [{ challengeIds: ["c2", "c3"], reason: "same" }] });
  const view = filterPulseBrief({ brief: b, challenges, solutions: new Map(), dismissed: new Set(), viewer: admin });
  assert.equal(view.pairs.length, 0, "own challenge — a co-author counts");
  assert.equal(view.themes.length, 1);
  assert.equal(filterPulseBrief({ brief: b, challenges, solutions: new Map(), dismissed: new Set(), viewer: committee }).pairs.length, 1);
});

test("a dismissed pair is hidden; a terminal or marked pair reads Resolved with no actions", () => {
  const challenges = new Map([
    ["c12", ch("c12")],
    ["c30", ch("c30")],
    ["c13", ch("c13", { status: "rejected" })],
    ["c31", ch("c31")],
    ["c14", ch("c14")],
    ["c32", ch("c32", { status: "duplicate", duplicateOfId: "c14" })],
  ]);
  const b = brief({
    pairs: [
      { challengeIds: ["c12", "c30"], reason: "a" },
      { challengeIds: ["c13", "c31"], reason: "b" },
      { challengeIds: ["c14", "c32"], reason: "c" },
    ],
  });
  const base = { brief: b, challenges, solutions: new Map(), viewer: admin };
  const open = filterPulseBrief({ ...base, dismissed: new Set() });
  assert.deepEqual(open.pairs.map((p) => [p.reason, p.resolved, p.canMarkDuplicate, p.canDismiss]), [
    ["a", false, true, true],
    ["b", true, false, false],
    ["c", true, false, false],
  ]);
  const dismissed = filterPulseBrief({ ...base, dismissed: new Set([pulseDismissKey("c30", "c12")]) });
  assert.deepEqual(dismissed.pairs.map((p) => p.reason), ["b", "c"]);
  assert.equal(pulseHasEntries({ ...open, waiting: [], themes: [], pairs: open.pairs.filter((p) => p.resolved) }), false, "resolved pairs alone are not an entry");
});

test("Mark as duplicate targets the newer challenge and follows its marking rules; Not a duplicate is admin-only", () => {
  const challenges = new Map([
    ["c12", ch("c12")],
    ["c30", ch("c30", { status: "needs_improvement" })],
  ]);
  const b = brief({ pairs: [{ challengeIds: ["c12", "c30"], reason: "" }] });
  const base = { brief: b, challenges, solutions: new Map(), dismissed: new Set<string>() };
  const asCommittee = filterPulseBrief({ ...base, viewer: committee }).pairs[0]!;
  assert.equal(asCommittee.canMarkDuplicate, false, "a reviewer may not mark from needs_improvement");
  assert.equal(asCommittee.canDismiss, false);
  assert.equal(filterPulseBrief({ ...base, viewer: admin }).pairs[0]!.canMarkDuplicate, true, "an admin may");
});

test("waiting rows: frozen status with a live note, trashed rows replaced, at most five shown, solutions gated", () => {
  const challenges = new Map<string, PulseChallengeFacts>();
  const waiting: PulseWaitingRow[] = [];
  for (let i = 1; i <= 8; i++) {
    challenges.set(`c${i}`, ch(`c${i}`, { status: i === 2 ? "valid" : "in_review", trashed: i === 1 }));
    waiting.push({ type: "challenge", id: `c${i}`, statusAtGeneration: "in_review", statusChangedAt: "2026-11-14T06:00:00.000Z" });
  }
  challenges.set("c9", ch("c9", { assigneeId: "asg", assignee: { id: "asg", displayName: "Asha" } }));
  const solutions = new Map<string, PulseSolutionFacts>([["s5", { id: "s5", number: "5", challengeId: "c9", status: "proposed", authorIds: ["sa"], trashed: false }]]);
  const withSolution = [{ type: "solution" as const, id: "s5", statusAtGeneration: "proposed", statusChangedAt: "2026-11-01T00:00:00.000Z" }, ...waiting];
  const view = filterPulseBrief({ brief: brief({ waiting: withSolution }), challenges, solutions, dismissed: new Set(), viewer: committee });
  assert.equal(view.waiting.length, PULSE_WAITING_SHOWN);
  assert.equal(view.waiting[0]!.number, "SOL-5");
  assert.equal(view.waiting[0]!.challengeNumber, "CH-9");
  assert.deepEqual(view.waiting[0]!.assignee, { id: "asg", displayName: "Asha" });
  assert.ok(!view.waiting.some((w) => w.number === "CH-1"), "trashed rows drop and the next takes the place");
  const c2 = view.waiting.find((w) => w.number === "CH-2")!;
  assert.equal(c2.status, "in_review");
  assert.equal(c2.nowStatus, "valid");
  assert.equal(c2.daysWaiting, 23);
  assert.ok(!("author" in c2), "no author on a row");

  const plain = filterPulseBrief({ brief: brief({ waiting: withSolution }), challenges, solutions, dismissed: new Set(), viewer: member });
  assert.ok(!plain.waiting.some((w) => w.type === "solution"), "a proposed solution is hidden from a plain member");
});

test("cited ids and the §10.3 scrub", () => {
  const b = brief({
    waiting: [
      { type: "challenge", id: "c1", statusAtGeneration: "in_review", statusChangedAt: "" },
      { type: "solution", id: "s1", statusAtGeneration: "proposed", statusChangedAt: "" },
    ],
    themes: [
      { name: "A", summary: "", challengeIds: ["c1", "c2", "c3"], newThisWeek: false },
      { name: "B", summary: "", challengeIds: ["c1", "c2"], newThisWeek: false },
    ],
    pairs: [
      { challengeIds: ["c1", "c4"], reason: "" },
      { challengeIds: ["c2", "c3"], reason: "" },
    ],
  });
  assert.deepEqual(pulseCitedIds(b), { challengeIds: ["c1", "c2", "c3", "c4"], solutionIds: ["s1"] });
  const scrubbed = scrubPulseBrief(b, new Set(["c1"]), new Set(["s1"]));
  assert.ok(scrubbed);
  assert.deepEqual(scrubbed.waiting, []);
  assert.deepEqual(scrubbed.themes?.map((t) => [t.name, t.challengeIds]), [["A", ["c2", "c3"]]], "B fell below two");
  assert.deepEqual(scrubbed.pairs?.map((p) => p.challengeIds), [["c2", "c3"]]);
  assert.equal(scrubPulseBrief(b, new Set(["c9"]), new Set()), null, "nothing cites it");
});

// ── Event 39 and the gates ──────────────────────────────────────────────────────────────

test("event 39 names up to three namespaces and nothing else", () => {
  assert.equal(pulseNamespaceList(["Finance"]), "Finance");
  assert.equal(pulseNamespaceList(["Finance", "Sales"]), "Finance and Sales");
  assert.equal(pulseNamespaceList(["Finance", "Sales", "HR"]), "Finance, Sales and HR");
  assert.equal(pulseNamespaceList(["Finance", "Sales", "HR", "IT", "Ops"]), "Finance, Sales, HR and 2 more");
  assert.equal(pulseReadyMessage(["Finance", "Sales"]), "This week's namespace pulse is ready for Finance and Sales.");
  const email = pulseReadyEmailText(["Finance"]);
  assert.match(email, /Finance/);
  assert.ok(!/CH-|SOL-|§/.test(email), "no item, no spec reference");
});

test("regenerations: three per UTC day, reset the next day", () => {
  const now = new Date("2026-12-09T10:00:00Z");
  assert.equal(pulseRegenerationsLeft({ regenerationsOn: null, regenerations: 0 }, now), 3);
  assert.equal(pulseRegenerationsLeft({ regenerationsOn: "2026-12-09", regenerations: 2 }, now), 1);
  assert.equal(pulseRegenerationsLeft({ regenerationsOn: "2026-12-09", regenerations: 3 }, now), 0);
  assert.equal(pulseRegenerationsLeft({ regenerationsOn: "2026-12-08", regenerations: 3 }, now), 3);
});

test("readers are the namespace's admins and committee and platform admins; managers its admins", () => {
  const pa = roles([{ role: "platform_admin", namespaceId: null }]);
  assert.equal(canReadPulse(admin.roles, NS), true);
  assert.equal(canReadPulse(committee.roles, NS), true);
  assert.equal(canReadPulse(committee.roles, OTHER), false);
  assert.equal(canReadPulse(member.roles, NS), false);
  assert.equal(canReadPulse(pa, OTHER), true);
  assert.equal(canManagePulse(committee.roles, NS), false);
  assert.equal(canManagePulse(admin.roles, NS), true);
  assert.equal(canManagePulse(pa, NS), true);
});
