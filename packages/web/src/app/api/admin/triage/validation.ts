// Pure request-shape parsing for /api/admin/triage (INNOBOX_SPEC.md §14.1).
import { CHALLENGE_STATUSES, type ChallengeStatus } from "@innobox/shared";
import { isUuid } from "../../challenges/validation";
import {
  OVER_TARGET_ASSIGNEES,
  OVER_TARGET_TYPES,
  TRIAGE_PAGE_SIZE_DEFAULT,
  TRIAGE_PAGE_SIZE_MAX,
  TRIAGE_SORTS,
  type OverTargetFiltersInput,
  type TriageFilters,
  type TriageSort,
} from "./store";

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

// Matches the triage queue's own row cap (store.ts's `limit 500`) — a bulk action can never
// legitimately need to touch more rows than the queue can even display in one page, and
// capping here bounds a single request's connection-pool/transaction-count footprint.
const BULK_NUMBERS_MAX = 500;

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

export function parseTriageFilters(params: URLSearchParams): Parsed<TriageFilters> {
  const value: TriageFilters = {};

  const namespaceId = params.get("namespaceId");
  if (namespaceId !== null) {
    if (!isUuid(namespaceId)) return fail("namespaceId must be a uuid");
    value.namespaceId = namespaceId;
  }

  const status = params.get("status");
  if (status !== null) {
    if (!(CHALLENGE_STATUSES as readonly string[]).includes(status)) {
      return fail(`status must be one of: ${CHALLENGE_STATUSES.join(", ")}`);
    }
    value.status = status as ChallengeStatus;
  }

  const authorName = params.get("authorName");
  if (authorName !== null && authorName.trim() !== "") value.authorName = authorName.trim();

  const assigneeId = params.get("assigneeId");
  if (assigneeId !== null) {
    if (assigneeId === "unassigned") value.assigneeId = "unassigned";
    else if (isUuid(assigneeId)) value.assigneeId = assigneeId;
    else return fail("assigneeId must be a uuid or 'unassigned'");
  }

  const number = params.get("number");
  if (number !== null && number.trim() !== "") {
    const bare = number.trim().replace(/^ch-?/i, "");
    if (!/^\d+$/.test(bare)) return fail("number must look like CH-123");
    value.number = bare;
  }

  // §34.6: a topic, or "none" for the challenges that carry no topic.
  const topic = params.get("topic");
  if (topic !== null) {
    if (topic === "none") value.topicId = "none";
    else if (isUuid(topic)) value.topicId = topic.toLowerCase();
    else return fail("topic must be a topic id or 'none'");
  }

  // §50.10: a campaign, or "none" for the challenges in no campaign.
  const campaign = params.get("campaign");
  if (campaign !== null) {
    if (campaign === "none") value.campaignId = "none";
    else if (isUuid(campaign)) value.campaignId = campaign.toLowerCase();
    else return fail("campaign must be a campaign id or 'none'");
  }

  // §41.5: the queue's sort — by reach or by people; absent is newest first. Shared with the export.
  const sort = params.get("sort");
  if (sort !== null) {
    if (!(TRIAGE_SORTS as readonly string[]).includes(sort)) return fail(`sort must be one of: ${TRIAGE_SORTS.join(", ")}`);
    if (sort !== "newest") value.sort = sort as TriageSort;
  }

  // §52.5: the Waiting filter — "1" keeps the challenges that are over target; any other value is refused.
  const overTarget = params.get("overTarget");
  if (overTarget !== null) {
    if (overTarget !== "1") return fail("overTarget must be 1");
    value.overTarget = true;
  }

  return { ok: true, value };
}

/** §52.10: the Over target tab's filters — `type=challenge|solution`, `assignee=unassigned|me`. */
export function parseOverTargetFilters(params: URLSearchParams): Parsed<OverTargetFiltersInput> {
  const value: OverTargetFiltersInput = {};
  const type = params.get("type");
  if (type !== null) {
    if (!(OVER_TARGET_TYPES as readonly string[]).includes(type)) return fail(`type must be one of: ${OVER_TARGET_TYPES.join(", ")}`);
    value.type = type as OverTargetFiltersInput["type"];
  }
  const assignee = params.get("assignee");
  if (assignee !== null) {
    if (!(OVER_TARGET_ASSIGNEES as readonly string[]).includes(assignee)) return fail(`assignee must be one of: ${OVER_TARGET_ASSIGNEES.join(", ")}`);
    value.assignee = assignee as OverTargetFiltersInput["assignee"];
  }
  return { ok: true, value };
}

export function parseTriagePagination(params: URLSearchParams): Parsed<{ page: number; pageSize: number }> {
  const pageRaw = params.get("page");
  let page = 1;
  if (pageRaw !== null) {
    page = Number(pageRaw);
    if (!Number.isInteger(page) || page < 1) return fail("page must be a positive integer");
  }

  const pageSizeRaw = params.get("pageSize");
  let pageSize = TRIAGE_PAGE_SIZE_DEFAULT;
  if (pageSizeRaw !== null) {
    pageSize = Number(pageSizeRaw);
    if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > TRIAGE_PAGE_SIZE_MAX) {
      return fail(`pageSize must be an integer between 1 and ${TRIAGE_PAGE_SIZE_MAX}`);
    }
  }

  return { ok: true, value: { page, pageSize } };
}

export function parseBulkStatusBody(body: unknown, isValid: (s: string) => boolean): Parsed<{ numbers: string[]; status: string }> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return fail("request body must be a JSON object");
  const rec = body as Record<string, unknown>;
  if (!Array.isArray(rec.numbers) || rec.numbers.length === 0 || !rec.numbers.every((n) => typeof n === "string")) {
    return fail("numbers must be a non-empty array of challenge numbers");
  }
  if (rec.numbers.length > BULK_NUMBERS_MAX) return fail(`numbers must contain at most ${BULK_NUMBERS_MAX} items`);
  if (typeof rec.status !== "string" || !isValid(rec.status)) return fail("status must be a valid status value");
  return { ok: true, value: { numbers: rec.numbers.map((n) => n.replace(/^ch-?/i, "")), status: rec.status } };
}

/** §34.6 bulk *Add topic* / *Remove topic*: `{ numbers, action: "add" | "remove", topicId }`. */
export function parseBulkTopicBody(body: unknown): Parsed<{ numbers: string[]; action: "add" | "remove"; topicId: string }> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return fail("request body must be a JSON object");
  const rec = body as Record<string, unknown>;
  if (!Array.isArray(rec.numbers) || rec.numbers.length === 0 || !rec.numbers.every((n) => typeof n === "string")) {
    return fail("numbers must be a non-empty array of challenge numbers");
  }
  if (rec.numbers.length > BULK_NUMBERS_MAX) return fail(`numbers must contain at most ${BULK_NUMBERS_MAX} items`);
  if (rec.action !== "add" && rec.action !== "remove") return fail("action must be 'add' or 'remove'");
  if (typeof rec.topicId !== "string" || !isUuid(rec.topicId)) return fail("topicId must be a topic id");
  return { ok: true, value: { numbers: rec.numbers.map((n) => n.replace(/^ch-?/i, "")), action: rec.action, topicId: rec.topicId.toLowerCase() } };
}

/** §50.10 bulk *Add to campaign* / *Remove from campaign*: `{ numbers, action: "add" | "remove",
 *  campaignId? }` — the id is required to add; removing takes each challenge out of its campaign. */
export function parseBulkCampaignBody(body: unknown): Parsed<{ numbers: string[]; action: "add" | "remove"; campaignId: string | null }> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return fail("request body must be a JSON object");
  const rec = body as Record<string, unknown>;
  if (!Array.isArray(rec.numbers) || rec.numbers.length === 0 || !rec.numbers.every((n) => typeof n === "string")) {
    return fail("numbers must be a non-empty array of challenge numbers");
  }
  if (rec.numbers.length > BULK_NUMBERS_MAX) return fail(`numbers must contain at most ${BULK_NUMBERS_MAX} items`);
  if (rec.action !== "add" && rec.action !== "remove") return fail("action must be 'add' or 'remove'");
  let campaignId: string | null = null;
  if (rec.action === "add") {
    if (typeof rec.campaignId !== "string" || !isUuid(rec.campaignId)) return fail("campaignId must be a campaign id");
    campaignId = rec.campaignId.toLowerCase();
  } else if (rec.campaignId !== undefined && rec.campaignId !== null && (typeof rec.campaignId !== "string" || !isUuid(rec.campaignId))) {
    return fail("campaignId must be a campaign id");
  }
  return { ok: true, value: { numbers: rec.numbers.map((n) => n.replace(/^ch-?/i, "")), action: rec.action, campaignId } };
}

export function parseBulkAssignBody(body: unknown): Parsed<{ numbers: string[]; assigneeUserId: string | null }> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return fail("request body must be a JSON object");
  const rec = body as Record<string, unknown>;
  if (!Array.isArray(rec.numbers) || rec.numbers.length === 0 || !rec.numbers.every((n) => typeof n === "string")) {
    return fail("numbers must be a non-empty array of challenge numbers");
  }
  if (rec.numbers.length > BULK_NUMBERS_MAX) return fail(`numbers must contain at most ${BULK_NUMBERS_MAX} items`);
  if (rec.assigneeUserId !== null && (typeof rec.assigneeUserId !== "string" || !isUuid(rec.assigneeUserId))) {
    return fail("assigneeUserId must be a uuid or null");
  }
  return { ok: true, value: { numbers: rec.numbers.map((n) => n.replace(/^ch-?/i, "")), assigneeUserId: rec.assigneeUserId } };
}
