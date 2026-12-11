// Pure request-shape parsing for /api/challenges (INNOBOX_SPEC.md §13.1). Field-level
// semantic validation (title/description length, clientName<->Client pairing) lives in
// @innobox/shared's validateChallengeFields/validateSolutionFields, called from store.ts
// where the impact-area lookup it needs is available. This module only handles the bits
// that don't need a DB round-trip: list filters and id-shaped fields.
import { CHALLENGE_STATUSES, isChallengeStatus, isSolutionStatus, type ChallengeStatus } from "@innobox/shared";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

/** A challenge/solution number path segment (§2.4): a positive integer in canonical form (no
 *  sign, no leading zeros) that fits the `bigint` column. Anything else is a 404 without a DB
 *  round-trip — a non-numeric value would otherwise surface as a Postgres cast error (500). */
const ENTITY_NUMBER_RE = /^[1-9]\d{0,17}$/;

export function isEntityNumber(value: string): boolean {
  return ENTITY_NUMBER_RE.test(value);
}

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

export const CHALLENGE_TABS = ["open", "mine", "completed"] as const;
export type ChallengeTab = (typeof CHALLENGE_TABS)[number];

// `most_hyped` (§26.5) is always accepted; the route falls it back to newest while hype is off.
// `widest_reach` (§41.5) orders by the challenge's reach — always on.
export const CHALLENGE_SORTS = ["newest", "most_liked", "most_solutions", "most_hyped", "widest_reach"] as const;
export type ChallengeSort = (typeof CHALLENGE_SORTS)[number];

/** The §13.1 gallery filters (status / impact area / topic / namespace / author name). Shared by
 *  the gallery (`/api/challenges`) and search (`/api/search`, §13.4), which narrows its results
 *  by the same filters. */
export interface GalleryFilters {
  status?: ChallengeStatus;
  impactAreaId?: string;
  /** §34.6: `?topic=<id>`. */
  topicId?: string;
  /** §50.10: `campaign=<id>` — the challenges in that campaign, when the viewer can see it. */
  campaignId?: string;
  namespaceId?: string;
  authorName?: string;
}

export interface ChallengeListFilters extends GalleryFilters {
  tab: ChallengeTab;
  sort: ChallengeSort;
}

/** Parses the /api/challenges GET query string. Unknown/malformed values fail closed
 *  with a 400 rather than silently falling back, so a typo'd filter is never mistaken
 *  for "no filter" (which would return a broader, unintended result set). */
export function parseChallengeListFilters(params: URLSearchParams): Parsed<ChallengeListFilters> {
  const tabRaw = params.get("tab") ?? "open";
  if (!(CHALLENGE_TABS as readonly string[]).includes(tabRaw)) {
    return fail(`tab must be one of: ${CHALLENGE_TABS.join(", ")}`);
  }
  const sortRaw = params.get("sort") ?? "newest";
  if (!(CHALLENGE_SORTS as readonly string[]).includes(sortRaw)) {
    return fail(`sort must be one of: ${CHALLENGE_SORTS.join(", ")}`);
  }
  const gallery = parseGalleryFilters(params);
  if (!gallery.ok) return gallery;
  return { ok: true, value: { tab: tabRaw as ChallengeTab, sort: sortRaw as ChallengeSort, ...gallery.value } };
}

/** Parses just the §13.1 gallery filters, failing closed exactly like the gallery does. */
export function parseGalleryFilters(params: URLSearchParams): Parsed<GalleryFilters> {
  const value: GalleryFilters = {};

  const status = params.get("status");
  if (status !== null) {
    if (!(CHALLENGE_STATUSES as readonly string[]).includes(status)) {
      return fail(`status must be one of: ${CHALLENGE_STATUSES.join(", ")}`);
    }
    value.status = status as ChallengeStatus;
  }

  const impactAreaId = params.get("impactAreaId");
  if (impactAreaId !== null) {
    if (!isUuid(impactAreaId)) return fail("impactAreaId must be a uuid");
    value.impactAreaId = impactAreaId;
  }

  const campaignId = params.get("campaign");
  if (campaignId !== null) {
    if (!isUuid(campaignId)) return fail("campaign must be a campaign id");
    value.campaignId = campaignId.toLowerCase();
  }

  const topicId = params.get("topic");
  if (topicId !== null) {
    if (!isUuid(topicId)) return fail("topic must be a topic id");
    value.topicId = topicId.toLowerCase();
  }

  const namespaceId = params.get("namespaceId");
  if (namespaceId !== null) {
    if (!isUuid(namespaceId)) return fail("namespaceId must be a uuid");
    value.namespaceId = namespaceId;
  }

  const authorName = params.get("authorName");
  if (authorName !== null && authorName.trim() !== "") {
    value.authorName = authorName.trim();
  }

  return { ok: true, value };
}

export interface RawChallengeCreate {
  title: unknown;
  description: unknown;
  impactAreaId: string;
  clientName: unknown;
  namespaceId: string;
  visibility: unknown;
  isAnonymous: unknown;
}

/** Extracts and shape-checks the two id fields; everything else passes through
 *  unvalidated to @innobox/shared's validateChallengeFields in the store layer. */
export function parseChallengeCreateIds(body: unknown): Parsed<{ impactAreaId: string; namespaceId: string }> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return fail("request body must be a JSON object");
  }
  const rec = body as Record<string, unknown>;
  if (typeof rec.impactAreaId !== "string" || !isUuid(rec.impactAreaId)) {
    return fail("impactAreaId must be a uuid");
  }
  if (typeof rec.namespaceId !== "string" || !isUuid(rec.namespaceId)) {
    return fail("namespaceId must be a uuid");
  }
  return { ok: true, value: { impactAreaId: rec.impactAreaId, namespaceId: rec.namespaceId } };
}

/** §50.4: a challenge's `campaignId` on create, an author's edit or the admins' curation — absent
 *  (undefined), `null` (or an empty string) for no campaign, or a campaign id. A malformed id is
 *  refused as an unknown one would be: "not open" for an author, "not available" for an admin. */
export function parseCampaignIdField(raw: unknown, unknownMessage: string): Parsed<string | null | undefined> {
  if (raw === undefined) return { ok: true, value: undefined };
  if (raw === null || raw === "") return { ok: true, value: null };
  if (typeof raw !== "string") return fail("campaignId must be a campaign id or null");
  if (!isUuid(raw)) return fail(unknownMessage);
  return { ok: true, value: raw.toLowerCase() };
}

export function parseStatusOverride(body: unknown, isValid: (s: string) => boolean): Parsed<string> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return fail("request body must be a JSON object");
  }
  const status = (body as Record<string, unknown>).status;
  if (typeof status !== "string" || !isValid(status)) {
    return fail("status must be a valid status value");
  }
  return { ok: true, value: status };
}

/** §46.8: the optional `baseStatus` (a solution status) and `baseChallengeStatus` (a challenge status)
 *  of a solution status change. Absent means not compared; present and not a status of its kind is a
 *  400 — `null` included. */
export function parseSolutionStatusBase(body: Record<string, unknown>): Parsed<{ status?: string; challengeStatus?: string } | undefined> {
  const hasStatus = "baseStatus" in body;
  const hasChallenge = "baseChallengeStatus" in body;
  if (!hasStatus && !hasChallenge) return { ok: true, value: undefined };
  const out: { status?: string; challengeStatus?: string } = {};
  if (hasStatus) {
    const v = body.baseStatus;
    if (typeof v !== "string" || !isSolutionStatus(v)) return fail("baseStatus must be a valid status value");
    out.status = v;
  }
  if (hasChallenge) {
    const v = body.baseChallengeStatus;
    if (typeof v !== "string" || !isChallengeStatus(v)) return fail("baseChallengeStatus must be a valid status value");
    out.challengeStatus = v;
  }
  return { ok: true, value: out };
}

export function parseLikeToggle(body: unknown): Parsed<{ parentType: "challenge" | "solution"; parentId: string }> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return fail("request body must be a JSON object");
  }
  const rec = body as Record<string, unknown>;
  if (rec.parentType !== "challenge" && rec.parentType !== "solution") {
    return fail("parentType must be 'challenge' or 'solution'");
  }
  if (typeof rec.parentId !== "string" || !isUuid(rec.parentId)) {
    return fail("parentId must be a uuid");
  }
  return { ok: true, value: { parentType: rec.parentType, parentId: rec.parentId } };
}

// ── §6.1 duplicate warning ───────────────────────────────────────────────────────────────

/** The similarity check reads the form as typed; it never fails on length (the create path does
 *  that), it just trims what it ranks on. */
const SIMILAR_TITLE_MAX = 120;
const SIMILAR_DESCRIPTION_MAX = 2_000;

export function parseSimilarRequest(body: unknown): Parsed<{ title: string; description: string; visibility: "org" | "namespace" }> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return { ok: false, error: "request body must be a JSON object" };
  const rec = body as Record<string, unknown>;
  const title = typeof rec.title === "string" ? rec.title.trim().slice(0, SIMILAR_TITLE_MAX) : "";
  const description = typeof rec.description === "string" ? rec.description.trim().slice(0, SIMILAR_DESCRIPTION_MAX) : "";
  if (title === "" && description === "") return { ok: false, error: "title or description is required" };
  // §22.12: the audience the draft is meant for — a namespace-only draft is restricted content
  // for the AI explanation step. Absent → org (the check itself never depends on it).
  const visibility = rec.visibility === "namespace" ? "namespace" : "org";
  return { ok: true, value: { title, description, visibility } };
}

/** The numbers a submitter saw in the warning and submitted past (`challenge.created` audit
 *  payload, §6.1). Advisory provenance only: malformed entries are dropped, never an error. */
export function parseSimilarAcknowledged(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const v of raw) {
    if (typeof v !== "string") continue;
    const m = /^CH-(\d{1,9})$/i.exec(v.trim());
    if (!m) continue;
    const n = `CH-${Number(m[1])}`;
    if (!out.includes(n)) out.push(n);
    if (out.length === 5) break;
  }
  return out;
}
