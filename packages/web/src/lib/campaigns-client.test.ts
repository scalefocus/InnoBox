// Unit tests for the client-side campaign helpers (INNOBOX_SPEC.md §48.2, §48.4).
import { test } from "node:test";
import assert from "node:assert/strict";
import { adminCampaignChoices, campaignOptionLabel, eligiblePickable, isoToLocalParts, localDateTimeToIso, type ListedCampaign, type PickableCampaign } from "./campaigns-client";

test("a local date and time become the UTC instant of that wall-clock moment, and back", () => {
  const iso = localDateTimeToIso("2026-11-01", "09:30");
  assert.equal(typeof iso, "string");
  const local = new Date(iso as string);
  assert.equal(local.getFullYear(), 2026);
  assert.equal(local.getMonth(), 10);
  assert.equal(local.getDate(), 1);
  assert.equal(local.getHours(), 9);
  assert.equal(local.getMinutes(), 30);
  assert.deepEqual(isoToLocalParts(iso as string), { date: "2026-11-01", time: "09:30" });
});

test("an empty date is null (the start: now); an empty time takes the fallback", () => {
  assert.equal(localDateTimeToIso("", "10:00"), null);
  const end = localDateTimeToIso("2026-11-30", "", "23:59");
  assert.deepEqual(isoToLocalParts(end as string), { date: "2026-11-30", time: "23:59" });
});

test("an impossible date or time is refused, not rolled over", () => {
  assert.equal(localDateTimeToIso("2026-04-31", "10:00"), "invalid");
  assert.equal(localDateTimeToIso("2026-13-01", "10:00"), "invalid");
  assert.equal(localDateTimeToIso("2026-11-01", "24:00"), "invalid");
  assert.equal(localDateTimeToIso("yesterday", "10:00"), "invalid");
  assert.deepEqual(isoToLocalParts("not a date"), { date: "", time: "" });
  assert.deepEqual(isoToLocalParts(null), { date: "", time: "" });
});

const ns = (id: string) => ({ id, slug: `ns-${id}`, name: `Namespace ${id}` });

test("the author's choices: org first, then the namespace's own, each by soonest end; other namespaces left out", () => {
  const pickable: PickableCampaign[] = [
    { id: "n1", title: "Ns one", scope: "namespace", namespace: ns("a"), endsAt: "2026-11-10T00:00:00Z" },
    { id: "o2", title: "Org late", scope: "org", namespace: null, endsAt: "2026-12-20T00:00:00Z" },
    { id: "n2", title: "Other ns", scope: "namespace", namespace: ns("b"), endsAt: "2026-11-05T00:00:00Z" },
    { id: "o1", title: "Org soon", scope: "org", namespace: null, endsAt: "2026-11-20T00:00:00Z" },
  ];
  assert.deepEqual(eligiblePickable(pickable, "a").map((c) => c.id), ["o1", "o2", "n1"]);
  assert.deepEqual(eligiblePickable(pickable, "c").map((c) => c.id), ["o1", "o2"]);
  assert.equal(campaignOptionLabel(pickable[0]!), "Ns one /ns-a");
  assert.equal(campaignOptionLabel(pickable[1]!), "Org late");
});

test("the admin's choices: running eligible ones, and closed ones only when the challenge was created during the run", () => {
  const campaigns: ListedCampaign[] = [
    { id: "run", title: "Running", scope: "org", namespace: null, startsAt: "2026-11-01T00:00:00Z", endsAt: "2026-12-31T00:00:00Z", state: "running" },
    { id: "runOther", title: "Other ns", scope: "namespace", namespace: ns("b"), startsAt: "2026-11-01T00:00:00Z", endsAt: "2026-12-31T00:00:00Z", state: "running" },
    { id: "during", title: "Closed during", scope: "namespace", namespace: ns("a"), startsAt: "2026-10-01T00:00:00Z", endsAt: "2026-10-20T00:00:00Z", state: "closed" },
    { id: "startEdge", title: "Starts at creation", scope: "org", namespace: null, startsAt: "2026-10-10T12:00:00Z", endsAt: "2026-10-15T00:00:00Z", state: "closed" },
    { id: "endEdge", title: "Ends at creation", scope: "org", namespace: null, startsAt: "2026-10-01T00:00:00Z", endsAt: "2026-10-10T12:00:00Z", state: "closed" },
    { id: "before", title: "Before", scope: "org", namespace: null, startsAt: "2026-09-01T00:00:00Z", endsAt: "2026-09-20T00:00:00Z", state: "closed" },
    { id: "sched", title: "Scheduled", scope: "org", namespace: null, startsAt: "2027-01-01T00:00:00Z", endsAt: "2027-01-31T00:00:00Z", state: "scheduled" },
  ];
  const choices = adminCampaignChoices(campaigns, { namespaceId: "a", createdAt: "2026-10-10T12:00:00Z" });
  assert.deepEqual(choices.map((c) => c.id), ["run", "during", "startEdge"]);
});
