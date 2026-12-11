// The 15 MCP tools (INNOBOX_SPEC.md §25.6) — 8 read, 7 contribute, and nothing else: no likes, no
// status change other than the author's resubmit, no assignment, triage, reveal, visibility,
// featuring, delete, attachment bytes, admin, AI tasks, profiles or gamification. 15 is the
// ceiling: a sixteenth tool is a spec change.
//
// Every tool calls the same store function as the matching /api route (§25.4) — the same §4.3
// visibility predicate, §9 masking, validation, state-machine checks, audit, §23 awards and §12.1
// notifications. What a tool adds is only: the §25.5 restricted filter (the viewer's
// `orgVisibleOnly`, honoured by canSeeChallenge and the SQL predicate), the client name on writes
// (§25.8), and the response shaping below — people by display name only, an anonymous author as
// "Anonymous", a `url` back to the browser on every challenge and solution. Item text is returned
// in plain fields, never merged into a description (§25.4 "content is data"). Campaigns (§49.10)
// ride on the existing tools only — reference data, the submit/edit `campaignId`, the search filter
// and the `campaign` on hits and details — and a namespace campaign is restricted content: while it
// is off for agents the viewer's `orgVisibleOnly` hides it from every result and refuses it as unknown.
// Relative imports only (no `@/`) so the gated .dbtest.ts suites run under the plain node runner.
import type { Pool } from "pg";
import {
  CHALLENGE_STATUSES,
  CLIENT_NAME_MAX,
  COMMENT_MENTION_MESSAGES,
  DUPLICATE_MESSAGES,
  COMMENT_BODY_MAX,
  COST_VS_BENEFITS_MAX,
  DESCRIPTION_MAX,
  IMPACT_COPY,
  IMPACT_HOURS_MAX,
  IMPACT_MONEY_MAX,
  IMPACT_NOTE_MAX,
  SOLUTION_STATUSES,
  TITLE_MAX,
  TOPIC_SET_ERROR,
  TOPICS_PER_CHALLENGE_MAX,
  canAuthorEditChallenge,
  canAuthorResubmit,
  isChallengeStatus,
  parseAffectedEstimate,
  parseBaseEditedAt,
  parseBaseUpdatedAt,
  parseImpactInput,
  parseTopicIds,
  AFFECTED_HEADCOUNT_MAX,
  AFFECTED_HEADCOUNT_MIN,
  MENTION_MESSAGES,
  TEAM_MESSAGES,
  type AttachmentView,
  type McpSettings,
  type MaskedAuthor,
  type RoleSet,
} from "@innobox/shared";
import {
  createChallenge,
  createSolution,
  editChallenge,
  editSolution,
  findSimilarChallenges,
  getChallengeByNumber,
  listActiveImpactAreas,
  listChallenges,
  listOwnSolutions,
  resolveVisibleParent,
  resubmitChallenge,
  resubmitSolution,
  type AgentSource,
  type Viewer,
} from "../../app/api/challenges/store";
import { getSolutionByNumber } from "../../app/api/solutions/store";
import { recordImpact } from "../../app/api/solutions/impact";
import { createComment, listComments } from "../../app/api/comments/store";
import { autoFollow, follow, unfollow } from "../../app/api/follows/store";
import { searchChallengePage } from "../../app/api/search/store";
import { listInboxPage } from "../../app/api/notifications/store";
import { listNamespaces } from "../../app/api/admin/store";
import { listActiveTopics } from "../../app/api/topics/store";
import { pickableCampaigns } from "../../app/api/campaigns/store";
import { parseSimilarAcknowledged } from "../../app/api/challenges/validation";
import type { RateLimitBucket } from "../rate-limit";
import type { NotifyContext } from "../notify";
import {
  logNotifyFailure,
  notifyChallengeResubmitted,
  notifyChallengeSubmitted,
  notifyCommentPosted,
  notifyImpactChanged,
  notifyMentioned,
  notifySolutionProposed,
  notifySolutionResubmitted,
} from "../notify-events";
import type { McpPrincipal } from "./store";

/** The prefix every tool carries on the wire (§25.6). */
export const TOOL_PREFIX = "innobox_";

export interface ToolContext {
  pool: Pool;
  /** The person, roles re-resolved for this call, `orgVisibleOnly` per §25.5. */
  viewer: Viewer;
  principal: McpPrincipal;
  settings: McpSettings;
  /** PUBLIC_BASE_URL — every `url` is built on it. */
  baseUrl: string;
  resolveRoles: (userId: string) => Promise<RoleSet>;
}

/** A tool's answer: data, or the same plain message (and HTTP-like status) the API gives. */
export type ToolResult = { ok: true; data: Record<string, unknown> } | { ok: false; status: 400 | 403 | 404 | 409 | 422; message: string };

export interface ToolDef {
  /** Without the `innobox_` prefix. */
  name: string;
  title: string;
  description: string;
  readOnly: boolean;
  /** §25.11: reads take the search bucket; writes the bucket of the matching /api route. */
  bucket: RateLimitBucket;
  inputSchema: Record<string, unknown>;
  run: (ctx: ToolContext, args: Record<string, unknown>) => Promise<ToolResult>;
}

// ── Argument helpers ─────────────────────────────────────────────────────────────────────

class ArgError extends Error {}

function str(args: Record<string, unknown>, key: string, opts: { required?: boolean; max?: number } = {}): string | undefined {
  const value = args[key];
  if (value === undefined || value === null) {
    if (opts.required) throw new ArgError(`${key} is required`);
    return undefined;
  }
  if (typeof value !== "string") throw new ArgError(`${key} must be a string`);
  if (opts.max !== undefined && value.length > opts.max) throw new ArgError(`${key} must be at most ${opts.max} characters`);
  return value;
}

function bool(args: Record<string, unknown>, key: string, required = false): boolean | undefined {
  const value = args[key];
  if (value === undefined || value === null) {
    if (required) throw new ArgError(`${key} is required`);
    return undefined;
  }
  if (typeof value !== "boolean") throw new ArgError(`${key} must be true or false`);
  return value;
}

function int(args: Record<string, unknown>, key: string, min: number, max: number, fallback: number): number {
  const value = args[key];
  if (value === undefined || value === null) return fallback;
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) throw new ArgError(`${key} must be a whole number from ${min} to ${max}`);
  return value;
}

/** "CH-12", "12" or 12 → "12" (likewise SOL-). */
function itemNumber(args: Record<string, unknown>, key: string, prefix: "CH" | "SOL"): string {
  const value = args[key];
  const raw = typeof value === "number" ? String(value) : typeof value === "string" ? value.trim() : "";
  const m = new RegExp(`^(?:${prefix}-?)?(\\d{1,9})$`, "i").exec(raw);
  if (!m) throw new ArgError(`${key} must be a ${prefix === "CH" ? "challenge" : "solution"} number such as ${prefix}-12`);
  return String(Number(m[1]));
}

function parentType(args: Record<string, unknown>): "challenge" | "solution" {
  const value = args.parentType;
  if (value !== "challenge" && value !== "solution") throw new ArgError(`parentType must be "challenge" or "solution"`);
  return value;
}

/** §34.3: an optional `topicIds` array of topic ids from innobox_get_reference_data. */
function topicIdsArg(args: Record<string, unknown>): string[] | undefined {
  if (args.topicIds === undefined || args.topicIds === null) return undefined;
  const parsed = parseTopicIds(args.topicIds);
  if (!parsed.ok) throw new ArgError(parsed.error);
  return parsed.value;
}

const TOPIC_IDS_SCHEMA = {
  type: "array",
  items: { type: "string" },
  maxItems: TOPICS_PER_CHALLENGE_MAX,
  description: "Topic ids from innobox_get_reference_data, at most 3",
};

/** §41.2: the authors' optional estimate of how many people a challenge affects — undefined when
 *  absent (an edit keeps the current one), null to clear it, otherwise a whole number 1–1,000. */
function affectedEstimateArg(args: Record<string, unknown>): number | null | undefined {
  if (args.affectedEstimate === undefined) return undefined;
  const parsed = parseAffectedEstimate(args.affectedEstimate);
  if (!parsed.ok) throw new ArgError(parsed.error);
  return parsed.value;
}

const AFFECTED_ESTIMATE_SCHEMA = {
  type: ["integer", "null"],
  minimum: AFFECTED_HEADCOUNT_MIN,
  maximum: AFFECTED_HEADCOUNT_MAX,
  description: "How many people the challenge affects, the authors included — optional; null clears it on an edit",
};

function uuidArg(args: Record<string, unknown>, key: string, required = false): string | undefined {
  const value = str(args, key, { required });
  if (value === undefined) return undefined;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) throw new ArgError(`${key} must be an id from innobox_get_reference_data`);
  return value;
}

/** §49.10: `campaignId` — undefined when absent, null when cleared (an edit only), else an id from
 *  innobox_get_reference_data. Whether the campaign is open to the person is the store's check. */
function campaignIdArg(args: Record<string, unknown>, allowNull: boolean): string | null | undefined {
  if (args.campaignId === undefined) return undefined;
  if (args.campaignId === null) {
    if (allowNull) return null;
    return undefined;
  }
  return uuidArg(args, "campaignId")!.toLowerCase();
}

const PAGE_SIZE_MAX = 25;

function page(args: Record<string, unknown>): { limit: number; offset: number; page: number } {
  const pageNo = int(args, "page", 1, 10_000, 1);
  const limit = int(args, "pageSize", 1, PAGE_SIZE_MAX, PAGE_SIZE_MAX);
  return { limit, offset: (pageNo - 1) * limit, page: pageNo };
}

// ── Response shaping (§25.4) ─────────────────────────────────────────────────────────────

const digits = (n: string): string => n.replace(/\D/g, "");
const challengeUrl = (ctx: ToolContext, number: string) => `${ctx.baseUrl}/challenges/${digits(number)}`;
const solutionUrl = (ctx: ToolContext, challengeNumber: string, number: string) => `${ctx.baseUrl}/challenges/${digits(challengeNumber)}#SOL-${digits(number)}`;
/** People by display name only — never an id, e-mail or account state. */
const person = (author: MaskedAuthor): string => author.displayName;
/** §39.10: a team by display names in order — or ["Anonymous"]. */
const people = (authors: readonly MaskedAuthor[]): string[] => authors.map(person);
/** §39.10: the editedAt an edit tool sends back (`baseEditedAt`) — null for an item never edited. */
function baseEditedAtArg(args: Record<string, unknown>): string | null {
  const parsed = parseBaseEditedAt(args.baseEditedAt);
  if (!parsed.ok) throw new ArgError("baseEditedAt is required: pass editedAt from innobox_get_challenge or innobox_get_solution (null if never edited)");
  return parsed.value;
}
const BASE_EDITED_AT_SCHEMA = {
  type: ["string", "null"],
  description: "The item's editedAt as innobox_get_challenge / innobox_get_solution returned it (null if never edited). A stale value is refused: someone else edited it since.",
};
/** §25.7: clean attachments only, metadata only — no bytes, link or uploader. */
const attachmentMeta = (list: AttachmentView[]) =>
  list.filter((a) => a.status === "clean").map((a) => ({ fileName: a.filename, sizeBytes: a.sizeBytes, contentType: a.mime, uploadedAt: a.createdAt }));
const via = (ctx: ToolContext): AgentSource => ({ clientName: ctx.principal.clientName });
const notifyCtx = (ctx: ToolContext): NotifyContext => ({ pool: ctx.pool, actorId: ctx.viewer.userId, resolveRoles: ctx.resolveRoles });

const NOT_FOUND = (what: string): ToolResult => ({ ok: false, status: 404, message: `${what} not found` });
const fail = (status: 400 | 403 | 409 | 422, message: string): ToolResult => ({ ok: false, status, message });

/** The parent behind a (parentType, number) pair — visible, or null (§4.3, §25.5). */
async function parentId(ctx: ToolContext, args: Record<string, unknown>, key = "number"): Promise<{ type: "challenge" | "solution"; id: string | null }> {
  const type = parentType(args);
  const number = itemNumber(args, key, type === "challenge" ? "CH" : "SOL");
  return { type, id: await resolveVisibleParent(ctx.pool, ctx.viewer, type, number) };
}

/** §49.10 reference data: the running campaigns the person can see — a namespace campaign only
 *  while restricted content is shared with agents (`orgVisibleOnly` hides it otherwise). */
async function referenceCampaigns(ctx: ToolContext): Promise<Record<string, unknown>[]> {
  const running = await pickableCampaigns(ctx.pool, ctx.viewer);
  if (running.length === 0) return [];
  const { rows } = await ctx.pool.query<{ id: string; summary: string }>(`select id, summary from campaigns where id = any($1::uuid[])`, [running.map((c) => c.id)]);
  const summaries = new Map(rows.map((r) => [r.id, r.summary]));
  return running.map((c) => ({
    id: c.id,
    title: c.title,
    summary: summaries.get(c.id) ?? "",
    endsAt: c.endsAt,
    scope: c.scope,
    ...(c.namespace ? { namespace: { id: c.namespace.id, slug: c.namespace.slug, name: c.namespace.name } } : {}),
  }));
}

// ── Schemas ──────────────────────────────────────────────────────────────────────────────

const NUMBER_SCHEMA = (what: string) => ({ type: ["string", "integer"], description: `${what} number, e.g. ${what === "Challenge" ? "CH-12" : "SOL-7"}` });
const PARENT_SCHEMA = { type: "string", enum: ["challenge", "solution"] };
const PAGING = {
  page: { type: "integer", minimum: 1, description: "1-based page number" },
  pageSize: { type: "integer", minimum: 1, maximum: PAGE_SIZE_MAX },
};

// ── The tools ────────────────────────────────────────────────────────────────────────────

export const TOOLS: readonly ToolDef[] = [
  // ── Read (8) ──
  {
    name: "search_challenges",
    title: "Search challenges",
    description:
      "Full-text search over the challenges the signed-in person can see, with optional filters. Returns one page (at most 25) of hits with number, title, status, namespace, impact area, topics, campaign, author, like and solution counts, and a url.",
    readOnly: true,
    bucket: "search",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", maxLength: 200, description: "Words to search for, or an exact number like CH-12. Empty lists everything visible, newest first." },
        status: { type: "string", enum: [...CHALLENGE_STATUSES] },
        namespaceId: { type: "string", description: "A namespace id from innobox_get_reference_data" },
        impactAreaId: { type: "string", description: "An impact area id from innobox_get_reference_data" },
        topicId: { type: "string", description: "A topic id from innobox_get_reference_data" },
        campaign: { type: "string", description: "A campaign id — only the challenges in that campaign" },
        mine: { type: "boolean", description: "Only challenges the person is an author of (alone or as a co-author)" },
        following: { type: "boolean", description: "Only challenges the person follows" },
        ...PAGING,
      },
      additionalProperties: false,
    },
    async run(ctx, args) {
      const status = str(args, "status");
      if (status !== undefined && !isChallengeStatus(status)) throw new ArgError("status must be a challenge status");
      const paging = page(args);
      const { items, hasMore } = await searchChallengePage(ctx.pool, ctx.viewer, {
        query: str(args, "query", { max: 200 }) ?? "",
        filters: {
          status: status as never,
          namespaceId: uuidArg(args, "namespaceId"),
          impactAreaId: uuidArg(args, "impactAreaId"),
          topicId: uuidArg(args, "topicId")?.toLowerCase(),
          // §49.10: a campaign the person cannot see filters to nothing, as an unknown id.
          campaignId: uuidArg(args, "campaign")?.toLowerCase(),
        },
        mine: bool(args, "mine") ?? false,
        following: bool(args, "following") ?? false,
        limit: paging.limit,
        offset: paging.offset,
      });
      return {
        ok: true,
        data: {
          page: paging.page,
          hasMore,
          challenges: items.map((c) => ({
            number: c.number,
            title: c.title,
            status: c.status,
            namespace: c.namespaceSlug,
            impactArea: c.impactAreaName,
            topics: c.topics.map((t) => t.name),
            // §49.10: null unless the person can see the campaign.
            campaign: c.campaign,
            author: person(c.author),
            authors: people(c.authors),
            likeCount: c.likeCount,
            solutionCount: c.solutionCount,
            url: challengeUrl(ctx, c.number),
          })),
        },
      };
    },
  },
  {
    name: "get_challenge",
    title: "Get a challenge",
    description: "One challenge in full (its campaign included), with its visible solutions as summaries, its attachments' metadata, and what the person may do next (canPropose, canEdit, canResubmit).",
    readOnly: true,
    bucket: "search",
    inputSchema: { type: "object", properties: { number: NUMBER_SCHEMA("Challenge") }, required: ["number"], additionalProperties: false },
    async run(ctx, args) {
      const c = await getChallengeByNumber(ctx.pool, ctx.viewer, itemNumber(args, "number", "CH"));
      if (!c) return NOT_FOUND("challenge");
      return {
        ok: true,
        data: {
          number: c.number,
          title: c.title,
          description: c.description,
          status: c.status,
          namespace: c.namespaceSlug,
          visibility: c.visibility,
          impactArea: c.impactAreaName,
          topics: c.topics.map((t) => t.name),
          // §49.10: null unless the person can see the campaign.
          campaign: c.campaign,
          clientName: c.clientName,
          author: person(c.author),
          // §39.10: the team in order (or "Anonymous"), and whether the person is on it.
          authors: people(c.authors),
          isMine: c.isMine,
          assignee: c.assigneeDisplayName,
          createdAt: c.createdAt,
          updatedAt: c.updatedAt,
          editedAt: c.editedAt,
          resolvedAt: c.resolvedAt,
          likeCount: c.likeCount,
          // §41.8: the reach and how many colleagues said it affects them — never the markers.
          reach: c.reach,
          affectedPeople: c.affectedPeople,
          // §42.8: a duplicate's original and the note — only when the caller can see the original —
          // and the duplicates pointing here that the caller can see.
          duplicateOf: c.duplicateOf ? { ...c.duplicateOf, url: challengeUrl(ctx, c.duplicateOf.number) } : null,
          ...(c.duplicateOf ? { duplicateNote: c.duplicateNote } : {}),
          duplicates: c.duplicates.map((d) => ({ ...d, url: challengeUrl(ctx, d.number) })),
          following: c.followedByViewer,
          attachments: attachmentMeta(c.attachments),
          solutions: c.solutions.map((s) => ({
            number: s.number,
            status: s.status,
            author: person(s.author),
            authors: people(s.authors),
            isMine: s.isMine,
            summary: s.description.slice(0, 280),
            url: solutionUrl(ctx, c.number, s.number),
          })),
          canPropose: c.canPropose,
          canEdit: c.canEdit,
          canResubmit: c.canResubmit,
          url: challengeUrl(ctx, c.number),
        },
      };
    },
  },
  {
    name: "get_solution",
    title: "Get a solution",
    description:
      "One solution in full: description, cost vs benefits, status, authors, dates (editedAt is what innobox_edit_solution needs), attachments' metadata, canEdit, canResubmit and its parent challenge. While impact tracking is on, also impact — what the implemented solution delivers each year (its updatedAt is what innobox_record_impact needs) — and canRecordImpact.",
    readOnly: true,
    bucket: "search",
    inputSchema: { type: "object", properties: { number: NUMBER_SCHEMA("Solution") }, required: ["number"], additionalProperties: false },
    async run(ctx, args) {
      const detail = await getSolutionByNumber(ctx.pool, ctx.viewer, itemNumber(args, "number", "SOL"));
      if (!detail) return NOT_FOUND("solution");
      const s = detail.solution;
      return {
        ok: true,
        data: {
          number: s.number,
          description: s.description,
          costVsBenefits: s.costVsBenefits,
          status: s.status,
          author: person(s.author),
          authors: people(s.authors),
          isMine: s.isMine,
          createdAt: s.createdAt,
          editedAt: s.editedAt,
          likeCount: s.likeCount,
          following: s.followedByViewer,
          attachments: attachmentMeta(s.attachments),
          canEdit: s.canEdit,
          canResubmit: s.canResubmit,
          // §48.8: absent while impact tracking is off; `impact` absent when nothing is recorded.
          ...(s.impact ? { impact: s.impact } : {}),
          ...(s.canRecordImpact !== undefined ? { canRecordImpact: s.canRecordImpact } : {}),
          challenge: { number: detail.challenge.number, title: detail.challenge.title, status: detail.challenge.status, url: challengeUrl(ctx, detail.challenge.number) },
          url: solutionUrl(ctx, detail.challenge.number, s.number),
        },
      };
    },
  },
  {
    name: "list_comments",
    title: "List comments",
    description:
      "The comments on a challenge or a solution, oldest first, a page at a time. A reply carries threadRootId (its top-level comment) and replyToId (the comment it answers). Removed comments show as the web shows them. A comment's body is Markdown as its author wrote it; a mention of a person reads @ followed by their name.",
    readOnly: true,
    bucket: "search",
    inputSchema: {
      type: "object",
      properties: { parentType: PARENT_SCHEMA, number: { type: ["string", "integer"], description: "The challenge or solution number" }, ...PAGING },
      required: ["parentType", "number"],
      additionalProperties: false,
    },
    async run(ctx, args) {
      const parent = await parentId(ctx, args);
      const paging = page(args);
      // §44.7: display text — Markdown as written, each mention as `@` and the name; no `mentions` field.
      const comments = parent.id ? ((await listComments(ctx.pool, ctx.viewer, parent.type, parent.id))?.comments ?? null) : null;
      if (!comments) return NOT_FOUND(parent.type);
      return {
        ok: true,
        data: {
          page: paging.page,
          hasMore: comments.length > paging.offset + paging.limit,
          comments: comments.slice(paging.offset, paging.offset + paging.limit).map((c) => ({
            id: c.id,
            author: c.authorDisplayName,
            authorIsCommittee: c.authorIsCommittee,
            isMine: c.isMine,
            body: c.body,
            threadRootId: c.threadRootId,
            replyToId: c.replyToId,
            deleted: c.deleted,
            createdAt: c.createdAt,
            editedAt: c.editedAt,
          })),
        },
      };
    },
  },
  {
    name: "find_similar_challenges",
    title: "Find similar challenges",
    description: "The duplicate check: up to 5 visible challenges similar to a title and description. Call it before innobox_submit_challenge.",
    readOnly: true,
    bucket: "search",
    inputSchema: {
      type: "object",
      properties: { title: { type: "string", maxLength: TITLE_MAX }, description: { type: "string", maxLength: DESCRIPTION_MAX } },
      additionalProperties: false,
    },
    async run(ctx, args) {
      const title = (str(args, "title", { max: DESCRIPTION_MAX }) ?? "").trim().slice(0, 120);
      const description = (str(args, "description", { max: DESCRIPTION_MAX }) ?? "").trim().slice(0, 2_000);
      if (!title && !description) return fail(400, "title or description is required");
      const similar = await findSimilarChallenges(ctx.pool, ctx.viewer, { title, description });
      return {
        ok: true,
        data: { similar: similar.map((s) => ({ number: s.number, title: s.title, status: s.status, author: person(s.author), url: challengeUrl(ctx, s.number) })) },
      };
    },
  },
  {
    name: "list_my_items",
    title: "List my items",
    description:
      "The person's own challenges and solutions — every one they are an author of, alone or as a co-author — with their status and whether each can be edited or resubmitted now, including challenges still awaiting triage.",
    readOnly: true,
    bucket: "search",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    async run(ctx) {
      const [challenges, solutions] = await Promise.all([
        listChallenges(ctx.pool, ctx.viewer, { tab: "mine", sort: "newest" }),
        listOwnSolutions(ctx.pool, ctx.viewer),
      ]);
      return {
        ok: true,
        data: {
          challenges: challenges.map((c) => ({
            number: c.number,
            title: c.title,
            status: c.status,
            createdAt: c.createdAt,
            anonymous: c.author.anonymous,
            canEdit: canAuthorEditChallenge(c.status),
            canResubmit: canAuthorResubmit(c.status),
            url: challengeUrl(ctx, c.number),
          })),
          solutions: solutions.map((s) => ({ ...s, url: solutionUrl(ctx, s.challengeNumber, s.number) })),
        },
      };
    },
  },
  {
    name: "list_my_notifications",
    title: "List my notifications",
    description: "The person's in-app notifications, newest first, a page at a time, with read state. Reading them here marks nothing read.",
    readOnly: true,
    bucket: "search",
    inputSchema: { type: "object", properties: { unreadOnly: { type: "boolean" }, ...PAGING }, additionalProperties: false },
    async run(ctx, args) {
      const paging = page(args);
      const inbox = await listInboxPage(ctx.pool, ctx.viewer.userId, {
        limit: paging.limit,
        offset: paging.offset,
        unreadOnly: bool(args, "unreadOnly") ?? false,
        orgVisibleOnly: ctx.viewer.orgVisibleOnly,
      });
      return {
        ok: true,
        data: {
          page: paging.page,
          hasMore: inbox.hasMore,
          notifications: inbox.notifications.map((n) => ({
            type: n.type,
            message: n.message,
            // §12.2: the row's second line, when it has one — the reason an admin gave for removing
            // the caller's "affects me too" mark (§41.8), or the note on an invitation.
            ...(n.detail ? { detail: n.detail } : {}),
            read: n.read,
            createdAt: n.createdAt,
            url: n.link.startsWith("/") ? `${ctx.baseUrl}${n.link}` : null,
          })),
        },
      };
    },
  },
  {
    name: "get_reference_data",
    title: "Get reference data",
    description: "What a submission needs: the namespaces the person can submit to, active impact areas, active topics, the running campaigns the person can see, the statuses, field length limits, whether anonymous submission is available, and whether namespace-restricted content is shared with agents.",
    readOnly: true,
    bucket: "search",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    async run(ctx) {
      const [namespaces, impactAreas, topics, campaigns] = await Promise.all([
        listNamespaces(ctx.pool),
        listActiveImpactAreas(ctx.pool),
        listActiveTopics(ctx.pool),
        referenceCampaigns(ctx),
      ]);
      return {
        ok: true,
        data: {
          namespaces: namespaces
            .filter((ns) => !ns.archivedAt && ctx.viewer.roles.isMemberOf(ns.id))
            .map((ns) => ({ id: ns.id, slug: ns.slug, name: ns.displayName })),
          impactAreas: impactAreas.map((a) => ({ id: a.id, name: a.name, requiresClientName: a.name === "Client" })),
          topics: topics.map((t) => ({ id: t.id, name: t.name, description: t.description })),
          campaigns,
          challengeStatuses: [...CHALLENGE_STATUSES],
          solutionStatuses: [...SOLUTION_STATUSES],
          limits: {
            titleMax: TITLE_MAX,
            descriptionMax: DESCRIPTION_MAX,
            costVsBenefitsMax: COST_VS_BENEFITS_MAX,
            clientNameMax: CLIENT_NAME_MAX,
            commentMax: COMMENT_BODY_MAX,
          },
          anonymousSubmissionAvailable: true,
          restrictedContentShared: ctx.settings.restrictedContentEnabled,
        },
      };
    },
  },

  // ── Contribute (7) ──
  {
    name: "submit_challenge",
    title: "Submit a challenge",
    description:
      "Submits a new challenge as the signed-in person, shown as \"via agent\". It starts awaiting triage. Call innobox_find_similar_challenges first; pass the numbers you showed the person in similarAcknowledged. Optionally put it into a running campaign (campaignId from innobox_get_reference_data; a namespace campaign takes only challenges of its namespace). No attachments — the person adds files in the browser.",
    readOnly: false,
    bucket: "create",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", maxLength: TITLE_MAX },
        description: { type: "string", maxLength: DESCRIPTION_MAX },
        impactAreaId: { type: "string" },
        namespaceId: { type: "string" },
        clientName: { type: "string", maxLength: CLIENT_NAME_MAX, description: "Only for the Client impact area" },
        visibility: { type: "string", enum: ["org", "namespace"], default: "org" },
        anonymous: { type: "boolean", default: false },
        topicIds: TOPIC_IDS_SCHEMA,
        affectedEstimate: AFFECTED_ESTIMATE_SCHEMA,
        campaignId: { type: "string", description: "A running campaign's id from innobox_get_reference_data — optional" },
        similarAcknowledged: { type: "array", items: { type: "string" }, maxItems: 5 },
      },
      required: ["title", "description", "impactAreaId", "namespaceId"],
      additionalProperties: false,
    },
    async run(ctx, args) {
      const visibility = str(args, "visibility") ?? "org";
      if (visibility === "namespace" && ctx.viewer.orgVisibleOnly) {
        return fail(403, "Namespace-restricted challenges can't be created through an agent here — use the browser.");
      }
      const namespaceId = uuidArg(args, "namespaceId", true)!;
      const result = await createChallenge(
        ctx.pool,
        ctx.viewer,
        {
          impactAreaId: uuidArg(args, "impactAreaId", true)!,
          namespaceId,
          title: str(args, "title", { required: true }),
          description: str(args, "description", { required: true }),
          clientName: str(args, "clientName") ?? null,
          visibility,
          isAnonymous: bool(args, "anonymous") ?? false,
          similarAcknowledged: parseSimilarAcknowledged(args.similarAcknowledged),
          topicIds: topicIdsArg(args) ?? [],
          affectedEstimate: affectedEstimateArg(args) ?? null,
          // §49.4: checked by the store — running, visible to the person (restricted content
          // honoured) and eligible for the namespace, or refused with the same 422 as unknown.
          campaignId: campaignIdArg(args, false) ?? null,
        },
        via(ctx),
      );
      switch (result.status) {
        case "ok": {
          const c = result.challenge;
          await autoFollow(ctx.pool, ctx.viewer.userId, "challenge", c.id);
          await notifyChallengeSubmitted(notifyCtx(ctx), { id: c.id, number: c.number, title: c.title, namespaceId }).catch(
            logNotifyFailure("challenge.submitted notification failed"),
          );
          return { ok: true, data: { number: c.number, title: c.title, status: c.status, anonymous: c.author.anonymous, url: challengeUrl(ctx, c.number) } };
        }
        case "unknown_namespace":
          return fail(400, "namespace not found");
        case "namespace_archived":
          return fail(409, "this namespace is archived and accepts no new challenges");
        case "forbidden_namespace":
          return fail(403, "you are not a member of that namespace");
        case "unknown_impact_area":
          return fail(400, "impact area not found");
        case "inactive_impact_area":
          return fail(400, "impact area is retired");
        case "invalid_topics":
          return fail(422, TOPIC_SET_ERROR[result.problem]);
        case "invalid_campaign":
          return fail(422, result.error);
        case "attachments_not_clean":
        case "attachments_over_limit":
          return fail(409, "attachments can only be added in the browser");
        case "ineligible_coauthor": // §39.10: an agent adds no co-authors, so this cannot occur
          return fail(422, TEAM_MESSAGES.ineligible);
        case "invalid":
          return fail(400, result.error);
      }
    },
  },
  {
    name: "propose_solution",
    title: "Propose a solution",
    description: "Proposes a solution to a challenge as the signed-in person, shown as \"via agent\". Only possible while the challenge is valid (canPropose on innobox_get_challenge).",
    readOnly: false,
    bucket: "create",
    inputSchema: {
      type: "object",
      properties: {
        challengeNumber: NUMBER_SCHEMA("Challenge"),
        description: { type: "string", maxLength: DESCRIPTION_MAX },
        costVsBenefits: { type: "string", maxLength: COST_VS_BENEFITS_MAX },
        anonymous: { type: "boolean", default: false },
      },
      required: ["challengeNumber", "description"],
      additionalProperties: false,
    },
    async run(ctx, args) {
      const number = itemNumber(args, "challengeNumber", "CH");
      const result = await createSolution(
        ctx.pool,
        ctx.viewer,
        number,
        { description: str(args, "description", { required: true }), costVsBenefits: str(args, "costVsBenefits") ?? null, isAnonymous: bool(args, "anonymous") ?? false },
        via(ctx),
      );
      switch (result.status) {
        case "ok": {
          const s = result.solution;
          await autoFollow(ctx.pool, ctx.viewer.userId, "solution", s.id);
          await notifySolutionProposed(notifyCtx(ctx), number, s).catch(logNotifyFailure("solution.proposed notification failed"));
          return { ok: true, data: { number: s.number, status: s.status, anonymous: s.author.anonymous, url: solutionUrl(ctx, number, s.number) } };
        }
        case "trashed": // §10.4: an agent never sees the trash, so it reads as missing
        case "not_found":
          return NOT_FOUND("challenge");
        case "namespace_archived":
          return fail(409, "this challenge's namespace is archived and accepts no new solutions");
        case "not_valid_status":
          return fail(409, "solutions can only be proposed while the challenge is valid");
        case "attachments_not_clean":
        case "attachments_over_limit":
          return fail(409, "attachments can only be added in the browser");
        case "ineligible_coauthor": // §39.10: an agent adds no co-authors, so this cannot occur
          return fail(422, TEAM_MESSAGES.ineligible);
        case "ineligible_mention": // §43.9: an agent's create has no mentions, so neither can occur
          return fail(422, MENTION_MESSAGES.ineligible);
        case "mention_cap":
          return fail(409, result.reason === "solution_cap" ? MENTION_MESSAGES.solutionCap : MENTION_MESSAGES.dailyCap);
        case "invalid":
          return fail(400, result.error);
      }
    },
  },
  {
    name: "edit_challenge",
    title: "Edit my challenge",
    description:
      "Edits the title, description, impact area, client name, topics, campaign or the estimate of how many people it affects of a challenge the person is an author of, inside its edit window (awaiting triage or needs improvement). Pass baseEditedAt — the editedAt from innobox_get_challenge. Fields left out keep their value; topicIds replaces the topics; campaignId picks another running campaign and null takes it out of its campaign (not once that campaign has closed); affectedEstimate null clears the estimate.",
    readOnly: false,
    bucket: "mutation",
    inputSchema: {
      type: "object",
      properties: {
        number: NUMBER_SCHEMA("Challenge"),
        baseEditedAt: BASE_EDITED_AT_SCHEMA,
        title: { type: "string", maxLength: TITLE_MAX },
        description: { type: "string", maxLength: DESCRIPTION_MAX },
        impactAreaId: { type: "string" },
        clientName: { type: "string", maxLength: CLIENT_NAME_MAX },
        topicIds: TOPIC_IDS_SCHEMA,
        affectedEstimate: AFFECTED_ESTIMATE_SCHEMA,
        campaignId: { type: ["string", "null"], description: "A running campaign's id from innobox_get_reference_data; null takes the challenge out of its campaign" },
      },
      required: ["number", "baseEditedAt"],
      additionalProperties: false,
    },
    async run(ctx, args) {
      const number = itemNumber(args, "number", "CH");
      const baseEditedAt = baseEditedAtArg(args);
      const current = await getChallengeByNumber(ctx.pool, ctx.viewer, number);
      if (!current) return NOT_FOUND("challenge");
      const result = await editChallenge(
        ctx.pool,
        ctx.viewer,
        number,
        {
          title: str(args, "title") ?? current.title,
          description: str(args, "description") ?? current.description,
          clientName: args.clientName !== undefined ? str(args, "clientName") : current.clientName,
          impactAreaId: uuidArg(args, "impactAreaId") ?? current.impactAreaId,
          ...(args.topicIds !== undefined && args.topicIds !== null ? { topicIds: topicIdsArg(args) } : {}),
          // §41.8: absent keeps the authors' estimate; null clears it.
          ...(args.affectedEstimate !== undefined ? { affectedEstimate: affectedEstimateArg(args) } : {}),
          // §49.4: absent keeps the campaign; null clears it; an id picks another running one.
          ...(args.campaignId !== undefined ? { campaignId: campaignIdArg(args, true) } : {}),
          baseEditedAt,
        },
        via(ctx),
      );
      switch (result.status) {
        case "ok":
          return {
            ok: true,
            data: {
              number: result.challenge.number,
              title: result.challenge.title,
              status: result.challenge.status,
              editedAt: result.challenge.editedAt,
              url: challengeUrl(ctx, number),
            },
          };
        case "trashed": // §10.4: an agent never sees the trash, so it reads as missing
        case "not_found":
          return NOT_FOUND("challenge");
        case "forbidden":
          return fail(403, "only the author can edit this challenge");
        case "not_editable":
          return fail(409, "this challenge is not editable in its current status");
        case "stale":
          return fail(409, TEAM_MESSAGES.staleEdit);
        case "unknown_impact_area":
          return fail(400, "unknown impact area");
        case "inactive_impact_area":
          return fail(400, "that impact area is retired");
        case "invalid_topics":
          return fail(422, TOPIC_SET_ERROR[result.problem]);
        case "invalid_campaign":
          return fail(422, result.error);
        case "invalid":
          return fail(400, result.error);
      }
    },
  },
  {
    name: "edit_solution",
    title: "Edit my solution",
    description:
      "Edits the description or cost vs benefits of a solution the person is an author of, inside its edit window. Pass baseEditedAt — the editedAt from innobox_get_solution. Fields left out keep their value.",
    readOnly: false,
    bucket: "mutation",
    inputSchema: {
      type: "object",
      properties: {
        number: NUMBER_SCHEMA("Solution"),
        baseEditedAt: BASE_EDITED_AT_SCHEMA,
        description: { type: "string", maxLength: DESCRIPTION_MAX },
        costVsBenefits: { type: "string", maxLength: COST_VS_BENEFITS_MAX },
      },
      required: ["number", "baseEditedAt"],
      additionalProperties: false,
    },
    async run(ctx, args) {
      const number = itemNumber(args, "number", "SOL");
      const baseEditedAt = baseEditedAtArg(args);
      const current = await getSolutionByNumber(ctx.pool, ctx.viewer, number);
      if (!current) return NOT_FOUND("solution");
      const result = await editSolution(
        ctx.pool,
        ctx.viewer,
        number,
        {
          description: str(args, "description") ?? current.solution.description,
          costVsBenefits: args.costVsBenefits !== undefined ? str(args, "costVsBenefits") : current.solution.costVsBenefits,
          baseEditedAt,
        },
        via(ctx),
      );
      switch (result.status) {
        case "ok":
          // §43.9: the edit sent no list, so it kept the mentions whose text it left alone and added
          // none; the check still ran, and may have settled one whose person can see the solution now.
          await notifyMentioned(notifyCtx(ctx), result.solution.id, result.mentioned).catch(logNotifyFailure("mention notification failed"));
          return {
            ok: true,
            data: { number: result.solution.number, status: result.solution.status, editedAt: result.solution.editedAt, url: solutionUrl(ctx, current.challenge.number, number) },
          };
        case "trashed": // §10.4: an agent never sees the trash, so it reads as missing
        case "not_found":
          return NOT_FOUND("solution");
        case "forbidden":
          return fail(403, "only the author can edit this solution");
        case "not_editable":
          return fail(409, "this solution is not editable in its current status");
        case "stale":
          return fail(409, TEAM_MESSAGES.staleEdit);
        case "ineligible_mention": // §43.9: an agent's edit names nobody new, so neither can occur
          return fail(422, MENTION_MESSAGES.ineligible);
        case "mention_cap":
          return fail(409, result.reason === "solution_cap" ? MENTION_MESSAGES.solutionCap : MENTION_MESSAGES.dailyCap);
        case "invalid":
          return fail(400, result.error);
      }
    },
  },
  {
    name: "record_impact",
    title: "Record a solution's impact",
    description:
      "Records, or replaces, what an implemented solution delivers each year: hours saved, costs avoided and revenue won (whole numbers; money in the platform currency innobox_get_solution names), and a short note. At least one figure is required; a figure left out is empty. Only the challenge's assignee, the solution's authors and admins may record, and only while the solution is implemented. When an impact already exists, pass baseUpdatedAt — impact.updatedAt from innobox_get_solution. It cannot remove an impact.",
    readOnly: false,
    bucket: "mutation",
    inputSchema: {
      type: "object",
      properties: {
        number: NUMBER_SCHEMA("Solution"),
        hoursSavedPerYear: { type: ["integer", "null"], minimum: 1, maximum: IMPACT_HOURS_MAX },
        costAvoidedPerYear: { type: ["integer", "null"], minimum: 1, maximum: IMPACT_MONEY_MAX },
        revenuePerYear: { type: ["integer", "null"], minimum: 1, maximum: IMPACT_MONEY_MAX },
        note: { type: ["string", "null"], maxLength: IMPACT_NOTE_MAX },
        baseUpdatedAt: {
          type: ["string", "null"],
          description: "impact.updatedAt as innobox_get_solution returned it; leave out when no impact is recorded yet. A stale value is refused: someone changed it since.",
        },
      },
      required: ["number"],
      additionalProperties: false,
    },
    async run(ctx, args) {
      const number = itemNumber(args, "number", "SOL");
      const base = parseBaseUpdatedAt(args.baseUpdatedAt);
      if (!base.ok) throw new ArgError(base.error);
      const current = await getSolutionByNumber(ctx.pool, ctx.viewer, number);
      if (!current) return NOT_FOUND("solution");
      const parsed = parseImpactInput(args);
      if (!parsed.ok) return fail(422, parsed.error);
      const result = await recordImpact(ctx.pool, ctx.viewer, number, parsed.value, base.value, via(ctx));
      switch (result.status) {
        case "ok":
          if (result.change !== "unchanged") {
            await notifyImpactChanged(notifyCtx(ctx), result.solutionId, result.change).catch(logNotifyFailure("impact notification failed"));
          }
          return { ok: true, data: { number: current.solution.number, impact: result.impact, url: solutionUrl(ctx, current.challenge.number, number) } };
        case "trashed": // §10.4: an agent never sees the trash, so it reads as missing
        case "not_found": // also the answer while impact tracking is off
          return NOT_FOUND("solution");
        case "forbidden":
          return fail(403, IMPACT_COPY.forbidden);
        case "not_implemented":
          return fail(409, IMPACT_COPY.notImplemented);
        case "stale":
          return fail(409, IMPACT_COPY.stale);
      }
    },
  },
  {
    name: "resubmit",
    title: "Resubmit my item",
    description: "Resubmits the person's own challenge or solution from needs improvement back to in review, after it has been edited. The reviewers are notified.",
    readOnly: false,
    bucket: "mutation",
    inputSchema: {
      type: "object",
      properties: { parentType: PARENT_SCHEMA, number: { type: ["string", "integer"], description: "The challenge or solution number" } },
      required: ["parentType", "number"],
      additionalProperties: false,
    },
    async run(ctx, args) {
      const type = parentType(args);
      if (type === "challenge") {
        const number = itemNumber(args, "number", "CH");
        const result = await resubmitChallenge(ctx.pool, ctx.viewer, number, via(ctx));
        if (result.status === "ok") {
          await notifyChallengeResubmitted(notifyCtx(ctx), number, result).catch(logNotifyFailure("challenge resubmit notification failed"));
          return { ok: true, data: { number: `CH-${number}`, status: "in_review", url: challengeUrl(ctx, number) } };
        }
        if (result.status === "not_found") return NOT_FOUND("challenge");
        if (result.status === "forbidden") return fail(403, "only the author can resubmit this challenge");
        return fail(409, "only a challenge in 'needs improvement' can be resubmitted");
      }
      const number = itemNumber(args, "number", "SOL");
      const result = await resubmitSolution(ctx.pool, ctx.viewer, number, via(ctx));
      if (result.status === "ok") {
        await notifySolutionResubmitted(notifyCtx(ctx), number, result).catch(logNotifyFailure("solution resubmit notification failed"));
        // §43.4: a resubmit is a status change, so the mention check ran.
        await notifyMentioned(notifyCtx(ctx), result.solutionId, result.mentioned).catch(logNotifyFailure("mention notification failed"));
        return { ok: true, data: { number: `SOL-${number}`, status: "in_review", url: solutionUrl(ctx, result.challengeNumber, number) } };
      }
      if (result.status === "not_found") return NOT_FOUND("solution");
      if (result.status === "forbidden") return fail(403, "only the author can resubmit this solution");
      return fail(409, "only a solution in 'needs improvement' can be resubmitted");
    },
  },
  {
    name: "post_comment",
    title: "Post a comment",
    description:
      "Posts a comment as the signed-in person on a challenge or solution they can see, shown as \"via agent\". Pass replyTo (a comment id from innobox_list_comments) to reply to a comment. Comments are never anonymous. The body is Markdown: line breaks are kept, and bold, italic, strikethrough, inline code, fenced code blocks, lists, quotes and http(s) links are rendered; headings, tables, images and HTML are shown as typed. An @ in the body is plain text: it mentions and notifies nobody.",
    readOnly: false,
    bucket: "comment",
    inputSchema: {
      type: "object",
      properties: {
        parentType: PARENT_SCHEMA,
        number: { type: ["string", "integer"], description: "The challenge or solution number" },
        body: { type: "string", maxLength: COMMENT_BODY_MAX },
        replyTo: { type: "string", description: "The id of the comment this one answers (optional)" },
      },
      required: ["parentType", "number", "body"],
      additionalProperties: false,
    },
    async run(ctx, args) {
      const parent = await parentId(ctx, args);
      if (!parent.id) return NOT_FOUND(parent.type);
      const replyTo = str(args, "replyTo", { max: 100 }) ?? null;
      const result = await createComment(ctx.pool, ctx.viewer, parent.type, parent.id, str(args, "body", { required: true }), undefined, replyTo, via(ctx));
      if (result.status === "not_found" || result.status === "trashed") return NOT_FOUND(parent.type);
      // §42.8: a duplicate takes no new comment — the API's own refusal.
      if (result.status === "closed") return fail(409, DUPLICATE_MESSAGES.commentsClosed);
      if (result.status === "invalid") return fail(400, result.error);
      if (result.status === "unprocessable") return fail(422, result.error);
      // §44.7: an agent's comment sends no mention list, so it mentions nobody — an `@` in its text
      // is plain text. These two refusals therefore cannot happen here; they are answered all the same.
      if (result.status === "ineligible_mention") return fail(422, COMMENT_MENTION_MESSAGES.ineligible);
      if (result.status === "mention_cap") return fail(409, result.reason === "comment_cap" ? COMMENT_MENTION_MESSAGES.commentCap : COMMENT_MENTION_MESSAGES.dailyCap);
      await notifyCommentPosted(notifyCtx(ctx), parent.type, parent.id, ctx.viewer.userId, result.replyToAuthorId).catch(logNotifyFailure("comment notification failed"));
      return { ok: true, data: { id: result.comment.id, threadRootId: result.comment.threadRootId, replyToId: result.comment.replyToId, createdAt: result.comment.createdAt } };
    },
  },
  {
    name: "set_follow",
    title: "Follow or unfollow",
    description: "Follows (true) or unfollows (false) a challenge or solution, to be notified about it. Takes the wanted state, so repeating it is harmless.",
    readOnly: false,
    bucket: "mutation",
    inputSchema: {
      type: "object",
      properties: { parentType: PARENT_SCHEMA, number: { type: ["string", "integer"], description: "The challenge or solution number" }, following: { type: "boolean" } },
      required: ["parentType", "number", "following"],
      additionalProperties: false,
    },
    async run(ctx, args) {
      const wanted = bool(args, "following", true)!;
      const parent = await parentId(ctx, args);
      if (!parent.id) return NOT_FOUND(parent.type);
      const result = wanted ? await follow(ctx.pool, ctx.viewer, parent.type, parent.id) : await unfollow(ctx.pool, ctx.viewer, parent.type, parent.id);
      if (result.status === "not_found" || result.status === "trashed") return NOT_FOUND(parent.type);
      return { ok: true, data: { following: result.following } };
    },
  },
];

export function findTool(wireName: unknown): ToolDef | null {
  if (typeof wireName !== "string" || !wireName.startsWith(TOOL_PREFIX)) return null;
  return TOOLS.find((t) => t.name === wireName.slice(TOOL_PREFIX.length)) ?? null;
}

/** Runs a tool, turning an argument error into a 400 tool error. Everything else propagates. */
export async function runTool(tool: ToolDef, ctx: ToolContext, args: unknown): Promise<ToolResult> {
  const record = args && typeof args === "object" && !Array.isArray(args) ? (args as Record<string, unknown>) : {};
  try {
    return await tool.run(ctx, record);
  } catch (err) {
    if (err instanceof ArgError) return { ok: false, status: 400, message: err.message };
    throw err;
  }
}

/** The `tools/list` entries: names prefixed, read tools `readOnlyHint: true` (clients may run them
 *  without asking), write tools `readOnlyHint: false` (clients ask the person first). */
export function toolListing(): Record<string, unknown>[] {
  return TOOLS.map((t) => ({
    name: `${TOOL_PREFIX}${t.name}`,
    title: t.title,
    description: t.description,
    inputSchema: t.inputSchema,
    annotations: {
      title: t.title,
      readOnlyHint: t.readOnly,
      destructiveHint: false,
      idempotentHint: t.readOnly || t.name === "set_follow",
      openWorldHint: false,
    },
  }));
}
