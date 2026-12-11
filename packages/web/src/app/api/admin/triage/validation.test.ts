import { test } from "node:test";
import assert from "node:assert/strict";
import { isChallengeStatus } from "@innobox/shared";
import { parseBulkAssignBody, parseBulkCampaignBody, parseBulkStatusBody, parseBulkTopicBody, parseOverTargetFilters, parseTriageFilters, parseTriagePagination } from "./validation.js";
import { TRIAGE_SORTS, triageOrderBy } from "./store.js";

test("parseTriageFilters: empty query yields no filters", () => {
  const parsed = parseTriageFilters(new URLSearchParams());
  assert.equal(parsed.ok, true);
  if (parsed.ok) assert.deepEqual(parsed.value, {});
});

test("parseTriageFilters: accepts status/authorName/assigneeId=unassigned/number", () => {
  const parsed = parseTriageFilters(new URLSearchParams("status=valid&authorName=Jane&assigneeId=unassigned&number=CH-12"));
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.value.status, "valid");
    assert.equal(parsed.value.authorName, "Jane");
    assert.equal(parsed.value.assigneeId, "unassigned");
    assert.equal(parsed.value.number, "12");
  }
});

test("parseTriageFilters: rejects a malformed namespaceId or unknown status", () => {
  assert.equal(parseTriageFilters(new URLSearchParams("namespaceId=not-a-uuid")).ok, false);
  assert.equal(parseTriageFilters(new URLSearchParams("status=bogus")).ok, false);
});

test("parseTriageFilters: the §34.6 topic filter — a topic id or 'none'", () => {
  const id = "33333333-3333-3333-3333-333333333333";
  assert.deepEqual(parseTriageFilters(new URLSearchParams(`topic=${id}`)), { ok: true, value: { topicId: id } });
  assert.deepEqual(parseTriageFilters(new URLSearchParams("topic=none")), { ok: true, value: { topicId: "none" } });
  assert.equal(parseTriageFilters(new URLSearchParams("topic=ai")).ok, false);
});

test("parseTriageFilters: the §41.5 sort — newest (the default, left out), widest_reach or most_people; anything else is a 400", () => {
  assert.deepEqual(parseTriageFilters(new URLSearchParams("sort=widest_reach")), { ok: true, value: { sort: "widest_reach" } });
  assert.deepEqual(parseTriageFilters(new URLSearchParams("sort=most_people")), { ok: true, value: { sort: "most_people" } });
  assert.equal(parseTriageFilters(new URLSearchParams("sort=people")).ok, false);
  assert.deepEqual(parseTriageFilters(new URLSearchParams("sort=newest")), { ok: true, value: {} });
  assert.equal(parseTriageFilters(new URLSearchParams("sort=reach")).ok, false);
  assert.equal(parseTriageFilters(new URLSearchParams("sort=")).ok, false);
});

test("parseBulkTopicBody: numbers, add or remove, and a topic id", () => {
  const id = "33333333-3333-3333-3333-333333333333";
  assert.deepEqual(parseBulkTopicBody({ numbers: ["CH-12", "13"], action: "add", topicId: id.toUpperCase() }), {
    ok: true,
    value: { numbers: ["12", "13"], action: "add", topicId: id },
  });
  assert.equal(parseBulkTopicBody({ numbers: [], action: "add", topicId: id }).ok, false);
  assert.equal(parseBulkTopicBody({ numbers: ["12"], action: "toggle", topicId: id }).ok, false);
  assert.equal(parseBulkTopicBody({ numbers: ["12"], action: "remove", topicId: "ai" }).ok, false);
});

test("parseTriageFilters: rejects a number that doesn't look like CH-123", () => {
  const parsed = parseTriageFilters(new URLSearchParams("number=abc"));
  assert.equal(parsed.ok, false);
});

test("parseTriagePagination: defaults to page 1, the default page size", () => {
  const parsed = parseTriagePagination(new URLSearchParams());
  assert.equal(parsed.ok, true);
  if (parsed.ok) assert.deepEqual(parsed.value, { page: 1, pageSize: 50 });
});

test("parseTriagePagination: accepts explicit page/pageSize within bounds", () => {
  const parsed = parseTriagePagination(new URLSearchParams("page=3&pageSize=25"));
  assert.equal(parsed.ok, true);
  if (parsed.ok) assert.deepEqual(parsed.value, { page: 3, pageSize: 25 });
});

test("parseTriagePagination: rejects non-positive page, non-integer, or pageSize over the cap", () => {
  assert.equal(parseTriagePagination(new URLSearchParams("page=0")).ok, false);
  assert.equal(parseTriagePagination(new URLSearchParams("page=1.5")).ok, false);
  assert.equal(parseTriagePagination(new URLSearchParams("pageSize=0")).ok, false);
  assert.equal(parseTriagePagination(new URLSearchParams("pageSize=101")).ok, false);
});

test("parseBulkStatusBody: accepts a non-empty numbers array + valid status", () => {
  const parsed = parseBulkStatusBody({ numbers: ["CH-1", "2"], status: "valid" }, isChallengeStatus);
  assert.equal(parsed.ok, true);
  if (parsed.ok) assert.deepEqual(parsed.value, { numbers: ["1", "2"], status: "valid" });
});

test("parseBulkStatusBody: rejects an empty array, non-string entries, or an invalid status", () => {
  assert.equal(parseBulkStatusBody({ numbers: [], status: "valid" }, isChallengeStatus).ok, false);
  assert.equal(parseBulkStatusBody({ numbers: [1], status: "valid" }, isChallengeStatus).ok, false);
  assert.equal(parseBulkStatusBody({ numbers: ["1"], status: "bogus" }, isChallengeStatus).ok, false);
});

test("parseBulkStatusBody: rejects an array over the 500-item cap (DoS guard)", () => {
  const numbers = Array.from({ length: 501 }, (_, i) => String(i));
  const parsed = parseBulkStatusBody({ numbers, status: "valid" }, isChallengeStatus);
  assert.equal(parsed.ok, false);
  const atCap = parseBulkStatusBody({ numbers: numbers.slice(0, 500), status: "valid" }, isChallengeStatus);
  assert.equal(atCap.ok, true);
});

test("parseBulkAssignBody: accepts a uuid assigneeUserId or null", () => {
  const uuid = "11111111-1111-1111-1111-111111111111";
  assert.equal(parseBulkAssignBody({ numbers: ["1"], assigneeUserId: uuid }).ok, true);
  assert.equal(parseBulkAssignBody({ numbers: ["1"], assigneeUserId: null }).ok, true);
});

test("parseBulkAssignBody: rejects a non-uuid assigneeUserId", () => {
  assert.equal(parseBulkAssignBody({ numbers: ["1"], assigneeUserId: "nope" }).ok, false);
});

test("parseBulkAssignBody: rejects an array over the 500-item cap (DoS guard)", () => {
  const numbers = Array.from({ length: 501 }, (_, i) => String(i));
  assert.equal(parseBulkAssignBody({ numbers, assigneeUserId: null }).ok, false);
});

test("parseTriageFilters: the §50.10 campaign filter — a campaign id or 'none'", () => {
  const id = "4b0c8a3e-2f1d-4c6b-9a7e-1d2c3b4a5f60";
  assert.deepEqual(parseTriageFilters(new URLSearchParams(`campaign=${id.toUpperCase()}`)), { ok: true, value: { campaignId: id } });
  assert.deepEqual(parseTriageFilters(new URLSearchParams("campaign=none")), { ok: true, value: { campaignId: "none" } });
  assert.equal(parseTriageFilters(new URLSearchParams("campaign=cloud")).ok, false);
});

test("parseBulkCampaignBody: add needs a campaign id; remove takes none", () => {
  const id = "4b0c8a3e-2f1d-4c6b-9a7e-1d2c3b4a5f60";
  assert.deepEqual(parseBulkCampaignBody({ numbers: ["CH-12", "13"], action: "add", campaignId: id.toUpperCase() }), {
    ok: true,
    value: { numbers: ["12", "13"], action: "add", campaignId: id },
  });
  assert.deepEqual(parseBulkCampaignBody({ numbers: ["ch-7"], action: "remove" }), { ok: true, value: { numbers: ["7"], action: "remove", campaignId: null } });
  // A campaign id beside a remove is ignored: removing takes each challenge out of its campaign.
  assert.deepEqual(parseBulkCampaignBody({ numbers: ["7"], action: "remove", campaignId: id }), { ok: true, value: { numbers: ["7"], action: "remove", campaignId: null } });
  assert.equal(parseBulkCampaignBody({ numbers: ["12"], action: "add" }).ok, false);
  assert.equal(parseBulkCampaignBody({ numbers: ["12"], action: "add", campaignId: "cloud" }).ok, false);
  assert.equal(parseBulkCampaignBody({ numbers: ["12"], action: "remove", campaignId: 5 }).ok, false);
  assert.equal(parseBulkCampaignBody({ numbers: [], action: "add", campaignId: id }).ok, false);
  assert.equal(parseBulkCampaignBody({ numbers: ["12"], action: "toggle", campaignId: id }).ok, false);
  assert.equal(parseBulkCampaignBody({ numbers: Array.from({ length: 501 }, (_, i) => String(i + 1)), action: "remove" }).ok, false);
});

test("triageOrderBy: reach then newest; people then reach then newest; newest by default (§41.5)", () => {
  assert.equal(triageOrderBy("widest_reach", "t"), "t.reach desc, t.created_at desc");
  assert.equal(triageOrderBy("most_people", "t"), "t.affected_people desc, t.reach desc, t.created_at desc");
  assert.equal(triageOrderBy("newest", "t"), "t.created_at desc");
  assert.equal(triageOrderBy(undefined, "t"), "t.created_at desc");
  assert.deepEqual([...TRIAGE_SORTS], ["newest", "widest_reach", "most_people", "longest_wait"]);
});

test("parseTriageFilters: sort=longest_wait and overTarget=1; any other overTarget value is refused (§52.10)", () => {
  const parsed = parseTriageFilters(new URLSearchParams("sort=longest_wait&overTarget=1"));
  assert.equal(parsed.ok, true);
  if (parsed.ok) assert.deepEqual(parsed.value, { sort: "longest_wait", overTarget: true });
  for (const bad of ["0", "true", "yes", ""]) assert.equal(parseTriageFilters(new URLSearchParams({ overTarget: bad })).ok, false, bad);
});

test("parseOverTargetFilters: type and assignee take their listed values only (§52.10)", () => {
  const parsed = parseOverTargetFilters(new URLSearchParams("type=solution&assignee=me"));
  assert.equal(parsed.ok, true);
  if (parsed.ok) assert.deepEqual(parsed.value, { type: "solution", assignee: "me" });
  assert.deepEqual(parseOverTargetFilters(new URLSearchParams("")), { ok: true, value: {} });
  for (const q of ["type=idea", "assignee=someone", "type=", "assignee=Me"]) assert.equal(parseOverTargetFilters(new URLSearchParams(q)).ok, false, q);
});
