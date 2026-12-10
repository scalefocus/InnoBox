// §48 campaign rules (INNOBOX_SPEC.md §48.2–§48.9, §48.13 unit list).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CAMPAIGN_MESSAGES,
  aiNoteCandidate,
  buildCampaignNotePrompt,
  campaignCountSoFar,
  campaignPeopleCount,
  campaignState,
  campaignTimeLeft,
  canAuthorPickCampaign,
  canManageCampaign,
  canSeeCampaign,
  checkCampaignCap,
  checkCampaignEligibility,
  compareRunningCampaigns,
  formatCampaignEndUtc,
  isClosingSoonDue,
  passesAudienceTest,
  rankTopContributors,
  validateCampaignSummary,
  validateCampaignTitle,
  validateNewCampaignDates,
} from "./campaigns.js";
import { buildRoleSet } from "./rbac.js";

const GLOBAL = "00000000-0000-0000-0000-000000000000";
const NS = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";
const DAY = 24 * 3600 * 1000;
const t0 = new Date("2026-11-01T00:00:00Z");
const at = (days: number) => new Date(t0.getTime() + days * DAY);

const member = buildRoleSet([], { globalNamespaceId: GLOBAL });
const nsMember = buildRoleSet([{ role: "member", namespaceId: NS }], { globalNamespaceId: GLOBAL });
const nsAdmin = buildRoleSet([{ role: "namespace_admin", namespaceId: NS }], { globalNamespaceId: GLOBAL });
const platform = buildRoleSet([{ role: "platform_admin", namespaceId: null }], { globalNamespaceId: GLOBAL });

test("title and summary rules", () => {
  assert.deepEqual(validateCampaignTitle("  Cut   cloud costs "), { ok: true, value: "Cut cloud costs" });
  assert.equal(validateCampaignTitle("").ok, false);
  assert.equal(validateCampaignTitle("x".repeat(81)).ok, false);
  assert.equal(validateCampaignTitle("x".repeat(80)).ok, true);
  assert.equal(validateCampaignSummary("one\ntwo").ok, false);
  assert.equal(validateCampaignSummary("x".repeat(161)).ok, false);
  assert.equal(validateCampaignSummary("x".repeat(160)).ok, true);
});

test("dates: empty start is now; 1-day and 90-day bounds", () => {
  const empty = validateNewCampaignDates("", at(1).toISOString(), t0);
  assert.ok(empty.ok && empty.value.startsAt.getTime() === t0.getTime());
  assert.equal(validateNewCampaignDates(undefined, new Date(t0.getTime() + DAY - 1).toISOString(), t0).ok, false);
  assert.equal(validateNewCampaignDates(undefined, at(90).toISOString(), t0).ok, true);
  assert.equal(validateNewCampaignDates(undefined, new Date(at(90).getTime() + 1).toISOString(), t0).ok, false);
  assert.equal(validateNewCampaignDates(undefined, "nope", t0).ok, false);
});

test("state from the dates", () => {
  const c = { startsAt: at(1), endsAt: at(5) };
  assert.equal(campaignState(c, t0), "scheduled");
  assert.equal(campaignState(c, at(1)), "running");
  assert.equal(campaignState(c, at(5)), "closed");
});

test("the cap: three overlapping org runs refuse a fourth; three in sequence inside a longer one fit", () => {
  const run = { startsAt: at(0), endsAt: at(30) };
  const three = [run, run, run];
  assert.equal(checkCampaignCap("org", run, three), CAMPAIGN_MESSAGES.orgCap);
  const sequence = [
    { startsAt: at(0), endsAt: at(10) },
    { startsAt: at(10), endsAt: at(20) },
    { startsAt: at(20), endsAt: at(30) },
    run,
  ];
  assert.equal(checkCampaignCap("org", run, sequence), null);
  assert.equal(checkCampaignCap("namespace", run, [{ startsAt: at(29), endsAt: at(40) }]), CAMPAIGN_MESSAGES.namespaceCap);
  assert.equal(checkCampaignCap("namespace", run, [{ startsAt: at(30), endsAt: at(40) }]), null);
});

test("who manages and who sees each scope and state", () => {
  const org = { scope: "org" as const, namespaceId: null, startsAt: at(1), endsAt: at(5) };
  const ns = { scope: "namespace" as const, namespaceId: NS, startsAt: at(1), endsAt: at(5) };
  assert.equal(canManageCampaign(platform, org), true);
  assert.equal(canManageCampaign(nsAdmin, org), false);
  assert.equal(canManageCampaign(nsAdmin, ns), true);
  // Scheduled: managers only.
  assert.equal(canSeeCampaign({ roles: member }, org, t0), false);
  assert.equal(canSeeCampaign({ roles: platform }, org, t0), true);
  assert.equal(canSeeCampaign({ roles: nsMember }, ns, t0), false);
  assert.equal(canSeeCampaign({ roles: nsAdmin }, ns, t0), true);
  // Running: the audience.
  assert.equal(canSeeCampaign({ roles: member }, org, at(2)), true);
  assert.equal(canSeeCampaign({ roles: member }, ns, at(2)), false);
  assert.equal(canSeeCampaign({ roles: nsMember }, ns, at(2)), true);
  assert.equal(canSeeCampaign({ roles: platform }, ns, at(6)), true);
  assert.equal(canSeeCampaign({ roles: platform, orgVisibleOnly: true }, ns, at(2)), false);
});

test("eligibility and the late-add window at both edges", () => {
  const ns = { scope: "namespace" as const, namespaceId: NS, startsAt: at(1), endsAt: at(5) };
  const running = at(2);
  assert.equal(checkCampaignEligibility(ns, { namespaceId: OTHER, createdAt: at(2) }, true, running), "other_namespace");
  assert.equal(checkCampaignEligibility(ns, { namespaceId: NS, createdAt: t0 }, true, running), "ok");
  assert.equal(checkCampaignEligibility(ns, { namespaceId: NS, createdAt: t0 }, false, running), "not_available");
  assert.equal(checkCampaignEligibility(ns, { namespaceId: NS, createdAt: t0 }, true, t0), "not_available");
  const closed = at(6);
  assert.equal(checkCampaignEligibility(ns, { namespaceId: NS, createdAt: at(1) }, true, closed), "ok");
  assert.equal(checkCampaignEligibility(ns, { namespaceId: NS, createdAt: new Date(at(1).getTime() - 1) }, true, closed), "closed_not_during");
  assert.equal(checkCampaignEligibility(ns, { namespaceId: NS, createdAt: new Date(at(5).getTime() - 1) }, true, closed), "ok");
  assert.equal(checkCampaignEligibility(ns, { namespaceId: NS, createdAt: at(5) }, true, closed), "closed_not_during");
  assert.equal(canAuthorPickCampaign(ns, NS, true, closed), false);
  assert.equal(canAuthorPickCampaign(ns, NS, true, running), true);
  assert.equal(canAuthorPickCampaign({ ...ns, scope: "org", namespaceId: null }, OTHER, true, running), true);
});

test("banner order: org first, then by soonest end", () => {
  const list = [
    { scope: "namespace" as const, endsAt: at(1) },
    { scope: "org" as const, endsAt: at(9) },
    { scope: "org" as const, endsAt: at(3) },
  ].sort(compareRunningCampaigns);
  assert.deepEqual(list.map((c) => `${c.scope}${c.endsAt.getTime() / DAY - t0.getTime() / DAY}`), ["org3", "org9", "namespace1"]);
});

test("time-left copy at each boundary, and the count omitted at zero", () => {
  const end = at(10);
  assert.equal(campaignTimeLeft(end, new Date(end.getTime() - 2 * DAY)), "2 days left");
  assert.equal(campaignTimeLeft(end, new Date(end.getTime() - 2 * DAY + 1)), "1 day left");
  assert.equal(campaignTimeLeft(end, new Date(end.getTime() - DAY)), "1 day left");
  assert.equal(campaignTimeLeft(end, new Date(end.getTime() - DAY + 1)), "Less than a day left");
  assert.equal(campaignTimeLeft(end, end), null);
  assert.equal(campaignCountSoFar(0), null);
  assert.equal(campaignCountSoFar(1), "1 challenge so far");
  assert.equal(campaignCountSoFar(12), "12 challenges so far");
});

test("people count never merges an anonymous challenge with its named author", () => {
  assert.equal(
    campaignPeopleCount([
      { isAnonymous: false, memberIds: ["a", "b"] },
      { isAnonymous: true, memberIds: ["a"] },
      { isAnonymous: false, memberIds: ["a"] },
      { isAnonymous: false, memberIds: [] },
    ]),
    3,
  );
});

test("the audience test for each scope and visibility", () => {
  const base = { trashed: false, isAnonymous: false, firstValidAt: t0, status: "valid", visibility: "org" };
  assert.equal(passesAudienceTest("org", base), true);
  assert.equal(passesAudienceTest("org", { ...base, visibility: "namespace" }), false);
  assert.equal(passesAudienceTest("namespace", { ...base, visibility: "namespace" }), true);
  assert.equal(passesAudienceTest("namespace", { ...base, visibility: "people" }), false);
  assert.equal(passesAudienceTest("org", { ...base, isAnonymous: true }), false);
  assert.equal(passesAudienceTest("org", { ...base, firstValidAt: null }), false);
  assert.equal(passesAudienceTest("org", { ...base, status: "rejected" }), false);
  assert.equal(passesAudienceTest("org", { ...base, trashed: true }), false);
});

test("top contributors: order, ties to the earliest triage, co-authors each count", () => {
  const ranked = rankTopContributors([
    { userId: "a", firstValidAt: at(3) },
    { userId: "b", firstValidAt: at(1) },
    { userId: "a", firstValidAt: at(4) },
    { userId: "b", firstValidAt: at(5) },
    { userId: "c", firstValidAt: at(2) },
  ]);
  assert.deepEqual(ranked, [
    { userId: "b", count: 2 },
    { userId: "a", count: 2 },
    { userId: "c", count: 1 },
  ]);
  assert.equal(rankTopContributors(["a", "b", "c", "d", "e", "f"].map((userId) => ({ userId, firstValidAt: t0 }))).length, 5);
});

test("closing soon: at 72 hours, only for runs of 7 days, never after End now", () => {
  const c = { startsAt: at(0), endsAt: at(10), endedEarly: false };
  assert.equal(isClosingSoonDue(c, at(6.99)), false);
  assert.equal(isClosingSoonDue(c, at(7)), true);
  assert.equal(isClosingSoonDue({ ...c, endsAt: at(6.9) }, at(6)), false);
  assert.equal(isClosingSoonDue({ ...c, endedEarly: true }, at(8)), false);
  assert.equal(isClosingSoonDue(c, at(10)), false);
});

test("the end in UTC in the platform's date order", () => {
  const d = new Date("2026-11-30T23:59:00Z");
  assert.equal(formatCampaignEndUtc(d, false), "30/11/2026 23:59 UTC");
  assert.equal(formatCampaignEndUtc(d, true), "11/30/2026 23:59 UTC");
});

test("AI prompt carries only the listed fields; restricted candidates are marked", () => {
  const prompt = buildCampaignNotePrompt({ title: "Cut cloud costs", summary: "Ideas" }, [
    { title: "T1", description: "x".repeat(1500), status: "in_review", impactArea: "Cost" },
  ]);
  assert.match(prompt, /Title: T1/);
  assert.match(prompt, /Impact area: Cost/);
  assert.ok(!prompt.includes("x".repeat(1001)));
  assert.equal(aiNoteCandidate("org", { trashed: false, status: "valid", visibility: "namespace" }), null);
  assert.equal(aiNoteCandidate("namespace", { trashed: false, status: "valid", visibility: "namespace" }), "restricted");
  assert.equal(aiNoteCandidate("org", { trashed: false, status: "awaiting_triage", visibility: "org" }), null);
  assert.equal(aiNoteCandidate("org", { trashed: false, status: "solved", visibility: "people" }), null);
});
