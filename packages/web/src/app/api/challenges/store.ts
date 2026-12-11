// Data layer for challenges/solutions/likes (INNOBOX_SPEC.md §13.1 first slice). Visibility
// (§4.3, invariant 2) and anonymity masking (§9, invariant 3) are applied here, not left to
// the caller — every read path funnels through canSeeChallenge/canSeeSolution/maskAuthor so
// there is exactly one place that can get it wrong. Every write commits atomically with its
// audit row (§15). Imports stay relative (not @/) so the gated dbtest can run under the
// plain node test runner (mirrors packages/web/src/app/api/admin/store.ts).
import type { Pool, PoolClient } from "pg";
import {
  CAMPAIGN_MESSAGES,
  addAccessForAssignment,
  areLikesFrozen,
  auditMentions,
  bindMentions,
  blocksAcceptedInternally,
  clearAccessList,
  deliverShareNotifications,
  isChallengeVisibility,
  listAccessEntries,
  parseAccessListInput,
  replaceAccessList,
  canAssignAtStatus,
  challengeAffectedPeopleSql,
  challengeReachSql,
  decideAffected,
  canAuthorEditChallenge,
  canAuthorEditSolution,
  canAuthorResubmit,
  canAuthorWithdrawChallenge,
  canAuthorWithdrawSolution,
  decideTeamChange,
  TEAM_MESSAGES,
  type TeamRefusal,
  canJoinChallengeTeam,
  canSeeChallenge,
  canSeeSolution,
  challengeAuthorIdsSql,
  challengeTargetsFor,
  challengeTeamJsonSql,
  decideTransition,
  decideDuplicateActor,
  isSettableByTransition,
  isSolutionOpen,
  escapeLike,
  formatChallengeNumber,
  formatSolutionNumber,
  isChallengeEnforcedTransition,
  isChallengeStatus,
  isStatusRefusedForExternal,
  isSolutionEnforcedTransition,
  isSolutionStatus,
  isBarredAsAuthor,
  isChallengeMemberSql,
  isJoiningOpen,
  isReviewEnforcer,
  isSolutionMemberSql,
  maskAuthor,
  maskTeam,
  mentionedUserIds,
  sameEditSql,
  siblingsToAutoClose,
  solutionAuthorIdsSql,
  solutionEnforcedTargets,
  solutionTeamJsonSql,
  stripMentionMarks,
  trashPurgesOn,
  validateChallengeFields,
  validateSolutionFields,
  viaAgentOf,
  withoutInnovationBoard,
  currencyFromSetting,
  mayClearImpact,
  mayRecordImpact,
  type ImpactView,
  type AccessEntryView,
  type AttachmentView,
  type ChallengeStatus,
  type ChallengeVisibility,
  type ChallengeVisibilityInput,
  type MaskedAuthor,
  type MentionCandidate,
  type RoleSet,
  type SolutionStatus,
  type TeamAuthor,
  type TeamMemberRow,
  type CampaignRef,
  type TopicRef,
  type TopicSetProblem,
  type TransitionMode,
  type ViaAgent,
} from "@innobox/shared";
import { challengeTopicIds, checkChallengeTopics, writeChallengeTopics } from "../topics/tagging";
import { CAMPAIGN_ROW_SQL, authorMayChangeCampaign, campaignRefFor, pushCampaignFilter, type CampaignRowJson } from "../campaigns/refs";
import { checkAuthorCampaign } from "../campaigns/store";
import { appendAudit } from "../../../lib/audit";
import { inTransaction } from "../../../lib/db";
import { isScanAvailable } from "../../../lib/clamav";
import { onChallengeStatusChanged, onSolutionImplemented } from "../../../lib/webhooks";
import {
  awardItemCreated,
  awardLikeReceived,
  challengeStatusAwards,
  replayOnSelfReveal,
  solutionStatusAwards,
  writeJoinAwards,
  writeLiveAwards,
} from "../../../lib/gamification";
import { recordInvitationPayoffs, type InvitationPayoff } from "../../../lib/invitation-payoffs";
import { impactEnabledFromSetting } from "../../../lib/impact-settings";
import {
  MentionCapError,
  areEligibleForMention,
  currentMentionCandidates,
  lockMentionSaver,
  mentionRowUserIds,
  serializeSolutionTexts,
  settlePendingMentions,
  syncMentionRows,
  type MentionView,
  type SettledMention,
} from "../../../lib/mentions";
import { getAttachmentLimits } from "../admin/settings/store";
import { bindStagedAttachments, claimStagedAttachments, listAttachmentsForParent } from "../attachments/store";
import { isEntityNumber, isUuid, type ChallengeListFilters } from "./validation";
import { featuredDetailFields, type FeaturedDetailFields } from "./featured-rules";
import { unpinOnStatusChange } from "./featured-unpin";
import { onExternalChallengeClosed, settleDuplicateOutcomes } from "./external";

export interface Viewer {
  userId: string;
  roles: RoleSet;
  /** §25.5: set for an AI agent's call while restricted content is not shared over MCP — every
   *  namespace-restricted challenge then behaves as if it did not exist (canSeeChallenge and
   *  pushChallengeVisibilityConditions both honour it). Never set for a browser request. */
  orgVisibleOnly?: boolean;
  /** §25: the call comes from an AI agent over MCP. An agent never sees an item in the §10.4
   *  trash — not even a platform admin's: the read-only trashed view is for the person in the
   *  browser, and trash, restore and delete are never done through an agent. */
  viaAgent?: boolean;
}

/** §25.8/§25.13: a write made through MCP — the client's registered name at that moment. Stored
 *  on what it creates (`mcp_client_name`) and added to the audit payload of every write. */
export interface AgentSource {
  clientName: string;
}

/** The audit-payload fields a write made through MCP adds (§25.13); nothing for the browser. */
export function agentAuditFields(via: AgentSource | undefined): { source?: "mcp"; client?: string } {
  return via ? { source: "mcp", client: via.clientName } : {};
}

/** §10.4: where a trashed item stands — sent to platform admins only (the trashed detail view). */
export interface TrashInfo {
  at: string;
  /** The display name of the platform admin who trashed it. */
  by: string;
  reason: string;
  /** `at + 30 days`: when the worker purges it unless it is restored first. */
  purgesOn: string;
}

export interface ChallengeListItem {
  id: string;
  number: string;
  title: string;
  /** The first member of the team (§39.7) — kept for every consumer that shows one name. */
  author: MaskedAuthor;
  /** §39.7: every member in team order, masked — the single anonymous or external shape otherwise. */
  authors: TeamAuthor[];
  namespaceSlug: string;
  impactAreaName: string;
  /** §34.6: the challenge's topics, alphabetical — retired ones included (`active: false`). */
  topics: TopicRef[];
  /** §50.10: the challenge's campaign — null unless the viewer can see the campaign. */
  campaign: CampaignRef | null;
  status: ChallengeStatus;
  createdAt: string;
  likeCount: number;
  likedByViewer: boolean;
  followedByViewer: boolean;
  solutionCount: number;
  /** §13.1: created after the viewer last left the Challenges surface (and visible to them). */
  isNew: boolean;
  /** §42.5: a duplicate's original — only when the viewer can see it (null otherwise, and on every
   *  challenge that is not a duplicate or whose original was deleted). */
  duplicateOf: DuplicateRef | null;
}

/** §42.5: a challenge named by a duplicate pointer — number and title, never an author. */
export interface DuplicateRef {
  number: string;
  title: string;
}

export interface SolutionListItem {
  id: string;
  number: string;
  /** §43.2: display text — a mention reads `@` and the person's current name, never a token. */
  description: string;
  costVsBenefits: string | null;
  /** §43.11: where each mention sits in the display text of its field, and whom it names. */
  mentions: MentionView[];
  /** §43.11: the room left under the per-solution cap — set by the detail route for a solution the
   *  viewer may edit, null otherwise. */
  mentionsLeft: number | null;
  /** The first member of the team (§39.7). */
  author: MaskedAuthor;
  /** §39.7: every member in team order, each with its `creator` flag — or the anonymous shape. */
  authors: TeamAuthor[];
  /** §39.10: the viewer is a member of the solution's team. */
  isMine: boolean;
  status: SolutionStatus;
  createdAt: string;
  /** §39.5: the `baseEditedAt` an edit sends back — null while the solution was never edited. */
  editedAt: string | null;
  likeCount: number;
  likedByViewer: boolean;
  followedByViewer: boolean;
  canOverrideStatus: boolean;
  /** §9 audited admin reveal — namespace admin of the parent's namespace / platform admin. */
  canReveal: boolean;
  /** §9 one-way self-reveal — the solution's own anonymous author. */
  canSelfReveal: boolean;
  /** §7.2/§8.2 enforced transitions this viewer (committee/assignee, non-admin) may take from
   *  the current status. Empty for admins (they use the free-set override) and everyone else. */
  allowedTransitions: SolutionStatus[];
  /** §39.5: a committee member who is an author of this solution — no control, the §13.1 line. */
  reviewBarred: boolean;
  /** §39.13: a member, joining open, not anonymous — the Team panel's add and ✕ controls. */
  canManageTeam: boolean;
  /** §39.13: a member who is not the only one. */
  canLeave: boolean;
  /** §10.1 author actions available to this viewer on their own solution. */
  canEdit: boolean;
  canWithdraw: boolean;
  canResubmit: boolean;
  /** §10.3 permanent delete — platform admins only, on any status, in the trash or not. */
  canDelete: boolean;
  /** §10.4 Move to trash — platform admins only, while neither it nor its challenge is trashed. */
  canTrash: boolean;
  /** §10.4 Restore — platform admins only, on a trashed solution (refused while its challenge is
   *  trashed too: `restoreBlocked`). */
  canRestore: boolean;
  /** §10.4: its challenge is in the trash, so Restore must wait for the challenge's. */
  restoreBlocked: boolean;
  /** §10.4: present for platform admins only — null unless this solution itself is trashed. */
  trashed?: TrashInfo | null;
  /** §11 attachments visible to this viewer (anonymity-safe; never carries uploaded_by). */
  attachments: AttachmentView[];
  /** §25.8 "via agent": null for the browser; the client name is masked on an anonymous item. */
  viaAgent: ViaAgent;
  /** §48.12: the solution's recorded impact — absent when there is none or impact tracking is off.
   *  It names nobody (§48 decision 8). */
  impact?: ImpactView;
  /** §48.3: the assignee, an author or an admin, while the solution is `implemented`. Absent while
   *  impact tracking is off. */
  canRecordImpact?: boolean;
  /** §48.3: an admin of the challenge's namespace or a platform admin, under the same conditions. */
  canClearImpact?: boolean;
  /** §48.12: the platform currency, for a viewer who may record — the form labels its money fields
   *  with it before any record exists. */
  impactCurrency?: string;
}

/** `FeaturedDetailFields`: the §13.2 `featured` / `canFeature` (+ admin-only provenance). */
export interface ChallengeDetail extends ChallengeListItem, FeaturedDetailFields {
  description: string;
  clientName: string | null;
  impactAreaId: string;
  visibility: ChallengeVisibility;
  /** §4.3 `people`: the access list — the item's namespace admins and platform admins only, and
   *  only while the visibility is `people`; null for everyone else and every other visibility. */
  access: AccessEntryView[] | null;
  namespaceId: string;
  assigneeId: string | null;
  assigneeDisplayName: string | null;
  /** §13.6: the assignee's `users.active` (greyed bubble when false); null when unassigned. */
  assigneeActive: boolean | null;
  /** §13.6: the assignee is GDPR-scrubbed ("Deleted User" bubble); null when unassigned. */
  assigneeScrubbed: boolean | null;
  updatedAt: string;
  editedAt: string | null;
  resolvedAt: string | null;
  isMine: boolean;
  /** §6.2/§13.1: the Propose button is shown to every viewer but enabled only while `valid`
   *  and the namespace is not archived (§4.1). */
  canPropose: boolean;
  /** §4.1: the challenge's namespace is archived — picks the Propose button's hint (§13.1). */
  namespaceArchived: boolean;
  /** §8.3: a `solved` challenge freezes likes on itself and on its solutions (counts stay shown). */
  likesFrozen: boolean;
  /** §9 audited admin reveal — namespace admin of this namespace / platform admin, anonymous item. */
  canReveal: boolean;
  /** §9 one-way self-reveal — the author of an anonymous item. */
  canSelfReveal: boolean;
  /** §7.3 assign/unassign — namespace/platform admin, non-terminal status only. */
  canAssign: boolean;
  canOverrideStatus: boolean;
  /** §7.2 enforced transitions this viewer (committee/assignee, non-admin) may take. */
  allowedTransitions: ChallengeStatus[];
  /** §39.5: a committee member who is an author of this challenge — no control, the §13.1 line. */
  reviewBarred: boolean;
  /** §39.13: a member, joining open, not anonymous — the Team panel's add and ✕ controls. */
  canManageTeam: boolean;
  /** §39.13: a member who is not the only one. */
  canLeave: boolean;
  /** §10.1 author actions available to this viewer on their own challenge. */
  canEdit: boolean;
  canWithdraw: boolean;
  canResubmit: boolean;
  /** §41.4: about how many people the challenge affects — the authors' estimate (1 when empty)
   *  plus every current mark's headcount. */
  reach: number;
  /** §41.4: how many colleagues have said it affects them (its current marks). */
  affectedPeople: number;
  /** §41.2: the authors' own estimate — null when they left it empty. */
  affectedEstimate: number | null;
  /** §10.3 permanent delete — platform admins only, on any status, in the trash or not. */
  canDelete: boolean;
  /** §10.4 Move to trash — platform admins only, while it is not already trashed. */
  canTrash: boolean;
  /** §10.4 Restore — platform admins only, on a trashed challenge. */
  canRestore: boolean;
  /** §10.4: present for platform admins only — null unless the challenge is in the trash, in
   *  which case every other control above is off (the read-only trashed view). */
  trashed?: TrashInfo | null;
  /** §24.6: set on a challenge accepted from the public form (for every viewer); null otherwise. */
  external: { company: string | null } | null;
  /** §24.6: the outside submitter's contact details — the item's namespace admins and platform
   *  admins only; null for everyone else and on every other challenge. */
  externalContact: ExternalContact | null;
  solutions: SolutionListItem[];
  /** §11 attachments on the challenge itself, visible to this viewer (anonymity-safe). */
  attachments: AttachmentView[];
  /** §25.8 "via agent": null for the browser; the client name is masked on an anonymous item. */
  viaAgent: ViaAgent;
  /** §34.3 Edit topics — the challenge's namespace admins and platform admins, in every status
   *  but the read-only trashed view. Curation, not a content edit. */
  canEditTopics: boolean;
  /** §50.4 Edit campaign — the same people as Edit topics. */
  canEditCampaign: boolean;
  /** §50.4: the author's edit form carries the campaign field (no campaign, or a running one the
   *  author can see); false shows the campaign as plain text or nothing. */
  canAuthorChangeCampaign: boolean;
  /** §42.3: Mark as duplicate — rules 1–3 (the actor and the status, not trashed, no open solution). */
  canMarkDuplicate: boolean;
  /** §42.5: the marker's note — only beside a non-null `duplicateOf` (it may name the original). */
  duplicateNote: string | null;
  /** §42.5: the duplicates pointing at this challenge that the viewer can see, lowest number first. */
  duplicates: DuplicateRef[];
  /** §42.5 / §10.2: a duplicate takes no new comment or reply, on itself or its solutions. */
  commentsClosed: boolean;
}

/** §24.6 "Submitted from outside": name and e-mail are null once erased (§24.8). */
export interface ExternalContact {
  /** For the platform admin's "Erase contact details" action (§24.8). */
  submissionId: string;
  name: string | null;
  email: string | null;
  confirmedAt: string | null;
  erasedAt: string | null;
}

export interface ChallengeRow {
  id: string;
  number: string;
  title: string;
  description: string;
  status: string;
  visibility: ChallengeVisibility;
  namespace_id: string;
  namespace_slug: string;
  namespace_archived: boolean;
  impact_area_id: string;
  impact_area_name: string;
  /** §34.6: `json_agg` of the challenge's topics, alphabetical. */
  topics: TopicRef[];
  /** §50: the campaign the challenge is in, raw — never sent without campaignRefFor. */
  campaign_row: CampaignRowJson | null;
  client_name: string | null;
  /** Null for a challenge accepted from the public form (§24.6); the author columns are then null. */
  author_id: string | null;
  author_display_name: string | null;
  author_active: boolean | null;
  author_scrubbed: boolean | null;
  is_anonymous: boolean;
  /** §39.2: the members, in team order (`challengeTeamJsonSql`) — never sent raw (anonymity). */
  team: TeamMemberRow[];
  /** §24.6: the submission behind an external challenge — company always, contact for admins only. */
  public_submission_id: string | null;
  external_company: string | null;
  external_name: string | null;
  external_email: string | null;
  external_confirmed_at: Date | null;
  external_erased_at: Date | null;
  assignee_id: string | null;
  assignee_display_name: string | null;
  assignee_active: boolean | null;
  assignee_scrubbed: boolean | null;
  created_at: Date;
  updated_at: Date;
  edited_at: Date | null;
  resolved_at: Date | null;
  like_count: string;
  liked_by_viewer: boolean;
  followed_by_viewer: boolean;
  solution_count: string;
  is_new: boolean;
  /** §13.2 Home pin (curation; never bumps updated_at). */
  featured_at: Date | null;
  featured_by_name: string | null;
  /** §10.4 trash (curation; never bumps updated_at). */
  trashed_at: Date | null;
  trashed_by_name: string | null;
  trash_reason: string | null;
  /** §25.8: the MCP client name at creation, null for the browser. */
  mcp_client_name: string | null;
  /** §41.2: the authors' estimate (null when empty). */
  affected_estimate: number | null;
  /** §41.4: `challengeReachSql` / `challengeAffectedPeopleSql`. */
  reach: number;
  affected_people: number;
  /** §42: the original a duplicate points to (null once deleted) and the marker's note. */
  duplicate_of_id: string | null;
  duplicate_note: string | null;
}

interface SolutionRow {
  id: string;
  number: string;
  challenge_id: string;
  /** §43.2: display text once fetchSolutionRows has run the serializer — never the stored form. */
  description: string;
  cost_vs_benefits: string | null;
  /** §43.11: set by the serializer in fetchSolutionRows. */
  mentions?: MentionView[];
  status: string;
  author_id: string;
  author_display_name: string;
  author_active: boolean;
  author_scrubbed: boolean;
  is_anonymous: boolean;
  /** §39.2: the members, in team order — never sent raw (anonymity). */
  team: TeamMemberRow[];
  created_at: Date;
  updated_at: Date;
  edited_at: Date | null;
  like_count: string;
  liked_by_viewer: boolean;
  followed_by_viewer: boolean;
  trashed_at: Date | null;
  trashed_by_name: string | null;
  trash_reason: string | null;
  mcp_client_name: string | null;
  /** §48: the recorded impact (null columns when there is none) and the two platform settings. */
  impact_hours: number | null;
  impact_cost: string | null;
  impact_revenue: string | null;
  impact_note: string | null;
  impact_updated_at: Date | null;
  impact_enabled: unknown;
  impact_currency: unknown;
}

export const CHALLENGE_SELECT = `
  select c.id, c.number::text, c.title, c.description, c.status, c.visibility,
         c.namespace_id, ns.slug as namespace_slug, ns.archived_at is not null as namespace_archived,
         c.impact_area_id, ia.name as impact_area_name,
         (select coalesce(json_agg(json_build_object('id', t.id, 'name', t.name, 'active', t.active) order by lower(t.name)), '[]'::json)
            from challenge_topics ct join topics t on t.id = ct.topic_id where ct.challenge_id = c.id) as topics,
         ${CAMPAIGN_ROW_SQL} as campaign_row,
         c.client_name, c.author_id, u.display_name as author_display_name, u.active as author_active, u.scrubbed_at is not null as author_scrubbed, c.is_anonymous,
         ${challengeTeamJsonSql("c")} as team,
         c.public_submission_id, ps.company as external_company, ps.submitter_name as external_name, ps.submitter_email as external_email,
         ps.confirmed_at as external_confirmed_at, ps.contact_erased_at as external_erased_at,
         c.assignee_id, au.display_name as assignee_display_name, au.active as assignee_active, au.scrubbed_at is not null as assignee_scrubbed,
         c.created_at, c.updated_at, c.edited_at, c.resolved_at,
         (select count(*) from likes l where l.parent_type = 'challenge' and l.parent_id = c.id) as like_count,
         exists(select 1 from likes lv where lv.parent_type = 'challenge' and lv.parent_id = c.id and lv.user_id = $viewer) as liked_by_viewer,
         exists(select 1 from follows fv where fv.parent_type = 'challenge' and fv.parent_id = c.id and fv.user_id = $viewer) as followed_by_viewer,
         (select count(*) from solutions s where s.challenge_id = c.id and s.trashed_at is null
            and s.status not in ('rejected','not_selected','withdrawn','proposed')) as solution_count,
         (c.created_at > coalesce((select su.challenges_seen_at from users su where su.id = $viewer), '-infinity'::timestamptz)) as is_new,
         c.featured_at, (select fu.display_name from users fu where fu.id = c.featured_by) as featured_by_name,
         c.mcp_client_name,
         c.trashed_at, c.trash_reason, (select tu.display_name from users tu where tu.id = c.trashed_by) as trashed_by_name,
         c.affected_estimate, ${challengeReachSql("c")} as reach, ${challengeAffectedPeopleSql("c")} as affected_people,
         c.duplicate_of_id, c.duplicate_note
    from challenges c
    left join users u on u.id = c.author_id
    left join public_submissions ps on ps.id = c.public_submission_id
    left join users au on au.id = c.assignee_id
    join namespaces ns on ns.id = c.namespace_id
    join impact_areas ia on ia.id = c.impact_area_id
`;

/** §39.7: the challenge's team, masked — `creatorFlag` on the detail payload only. */
function challengeAuthors(row: ChallengeRow, creatorFlag = false): TeamAuthor[] {
  const single = maskAuthor({
    isAnonymous: row.is_anonymous,
    authorId: row.author_id,
    authorDisplayName: row.author_display_name,
    authorActive: row.author_active,
    authorScrubbed: row.author_scrubbed,
    externalCompany: row.external_company,
  });
  return maskTeam(single, row.team ?? [], { creatorFlag });
}

/** The first member as the plain masked shape — `author`, without the Team panel's flag. */
function firstAuthor(authors: readonly TeamAuthor[]): MaskedAuthor {
  const { creator: _creator, ...author } = authors[0]!;
  return author;
}

/** The member ids of a row's team (§39.2). */
function memberIds(team: readonly TeamMemberRow[] | null | undefined): string[] {
  return (team ?? []).map((m) => m.id);
}

/** A list item from a row. `viewer` decides whether the campaign chip shows (§50.10); without one
 *  (a path that sends no chip) the campaign reads as none — fail closed. */
export function toListItem(row: ChallengeRow, viewer?: Viewer): ChallengeListItem {
  const authors = challengeAuthors(row);
  return {
    id: row.id,
    number: formatChallengeNumber(row.number),
    title: row.title,
    author: firstAuthor(authors),
    authors,
    namespaceSlug: row.namespace_slug,
    impactAreaName: row.impact_area_name,
    topics: row.topics ?? [],
    campaign: viewer ? campaignRefFor(viewer, row.campaign_row) : null,
    status: row.status as ChallengeStatus,
    createdAt: row.created_at.toISOString(),
    likeCount: Number(row.like_count),
    likedByViewer: row.liked_by_viewer,
    followedByViewer: row.followed_by_viewer,
    solutionCount: Number(row.solution_count),
    isNew: row.is_new,
    // §42.5: filled per viewer by attachDuplicateRefs — never from the row alone.
    duplicateOf: null,
  };
}

/**
 * §42.5: the challenges among `ids` that the viewer can see right now, with number and title — the
 * per-viewer filter behind every duplicate pointer (the banner, the card line, the "Also raised as"
 * line, the triage export). A trashed challenge is visible to nobody here, platform admins included:
 * it drops out of everything (§10.4).
 */
export async function visibleChallengeRefs(db: Pool | PoolClient, viewer: Viewer, ids: readonly (string | null | undefined)[]): Promise<Map<string, DuplicateRef>> {
  const unique = [...new Set(ids.filter((id): id is string => typeof id === "string"))];
  if (unique.length === 0) return new Map();
  const { rows } = await db.query<ChallengeVisibilityColumns & { number: string; title: string }>(
    `select ${CHALLENGE_VIS_COLS}, c.number::text, c.title from challenges c where c.id = any($1::uuid[])`,
    [unique],
  );
  return new Map(
    rows.filter((r) => !r.trashed && isChallengeRowVisible(viewer, r)).map((r) => [r.id, { number: formatChallengeNumber(r.number), title: r.title }]),
  );
}

/** §42.5: fill `duplicateOf` on list items from their rows' `duplicate_of_id`, per viewer. */
export async function attachDuplicateRefs<T extends { duplicateOf: DuplicateRef | null }>(
  db: Pool | PoolClient,
  viewer: Viewer,
  items: T[],
  originalIds: readonly (string | null)[],
): Promise<T[]> {
  const refs = await visibleChallengeRefs(db, viewer, originalIds);
  return items.map((item, i) => {
    const id = originalIds[i];
    return { ...item, duplicateOf: id ? (refs.get(id) ?? null) : null };
  });
}

/** The §39.5 review roles of a viewer on an item: committee of its namespace, the challenge's
 *  assignee, and an author of the item itself (a member of its team). */
export function reviewRoles(viewer: Viewer, namespaceId: string, assigneeId: string | null, authorIds: readonly string[]) {
  return {
    isCommittee: viewer.roles.isCommittee(namespaceId),
    isAssignee: assigneeId !== null && assigneeId === viewer.userId,
    isAuthor: authorIds.includes(viewer.userId),
  };
}

/** §2.4 existence-not-disclosed: the visibility gate every by-number write path runs BEFORE any
 *  permission (403) or state (409) check, so an item the caller cannot see answers exactly like
 *  one that does not exist. Takes the raw challenge columns the write paths already select. */
export function isChallengeRowVisible(viewer: Viewer, row: ChallengeVisibilityColumns): boolean {
  return canSeeChallenge(viewer, challengeVisibilityInput(row));
}

/** The §4.3 input for a row read with CHALLENGE_VIS_COLS. */
export function challengeVisibilityInput(row: ChallengeVisibilityColumns): ChallengeVisibilityInput {
  return {
    id: row.id,
    namespaceId: row.namespace_id,
    visibility: row.visibility,
    status: row.status as ChallengeStatus,
    authorIds: row.author_ids,
    assigneeId: row.assignee_id,
    trashed: row.trashed,
  };
}

/** The raw challenge columns the by-number write paths select for the visibility gate. */
export interface ChallengeVisibilityColumns {
  id: string;
  namespace_id: string;
  visibility: ChallengeVisibility;
  status: string;
  /** §4.3 `people`: the assignee may read it. */
  assignee_id: string | null;
  /** The creator — null for a challenge accepted from the public form (§24.6). Provenance only. */
  author_id: string | null;
  /** §39.2: the team's member ids, in team order — empty for a public-form challenge. */
  author_ids: string[];
  /** §10.4: `trashed_at is not null`. */
  trashed: boolean;
}

/** The ChallengeVisibilityColumns of `challenges c` — every by-number path selects these. */
export const CHALLENGE_VIS_COLS = `c.id, c.namespace_id, c.visibility, c.status, c.assignee_id, c.author_id,
            ${challengeAuthorIdsSql("c")} as author_ids, c.trashed_at is not null as trashed`;

/** The columns isSolutionRowVisible needs, as the `solutions s join challenges c` reads name them. */
export interface SolutionVisibilityColumns {
  status: string;
  /** The solution's creator — provenance, and the one person an anonymous solution's reveal names. */
  author_id: string;
  /** §39.2: the solution's team, in team order. */
  author_ids: string[];
  is_anonymous: boolean;
  challenge_id: string;
  namespace_id: string;
  visibility: ChallengeVisibility;
  challenge_status: string;
  /** §39.2: the parent challenge's team. */
  challenge_author_ids: string[];
  assignee_id: string | null;
  /** §10.4: the solution itself is trashed. */
  trashed: boolean;
  /** §10.4: its challenge is trashed. */
  challenge_trashed: boolean;
}

export const SOLUTION_VISIBILITY_SELECT = `s.status, s.author_id, ${solutionAuthorIdsSql("s")} as author_ids, s.is_anonymous,
            c.id as challenge_id, c.namespace_id, c.visibility, c.status as challenge_status,
            ${challengeAuthorIdsSql("c")} as challenge_author_ids, c.assignee_id,
            s.trashed_at is not null as trashed, c.trashed_at is not null as challenge_trashed`;

/** The solution counterpart: the parent challenge must be visible AND the solution itself (a
 *  `proposed` solution is narrower still, §4.3). */
export function isSolutionRowVisible(viewer: Viewer, row: SolutionVisibilityColumns): boolean {
  const challengeVisible = canSeeChallenge(viewer, {
    id: row.challenge_id,
    namespaceId: row.namespace_id,
    visibility: row.visibility,
    status: row.challenge_status as ChallengeStatus,
    authorIds: row.challenge_author_ids,
    assigneeId: row.assignee_id,
    trashed: row.challenge_trashed,
  });
  if (!challengeVisible) return false;
  return canSeeSolution(
    viewer,
    { namespaceId: row.namespace_id, assigneeId: row.assignee_id },
    { status: row.status as SolutionStatus, authorIds: row.author_ids, trashed: row.trashed },
  );
}

/** §10.4: true when a by-number write must be refused because the item (or, for a solution, its
 *  challenge) is in the trash. Runs AFTER the visibility gate, so only a platform admin ever gets
 *  this answer (409); everyone else was already told "not found". */
export function isRowTrashed(row: { trashed: boolean; challenge_trashed?: boolean }): boolean {
  return row.trashed || row.challenge_trashed === true;
}

/** §10.4: the trash state a platform admin sees on the detail payload. */
function toTrashInfo(row: { trashed_at: Date | null; trashed_by_name: string | null; trash_reason: string | null }): TrashInfo | null {
  if (row.trashed_at === null) return null;
  return {
    at: row.trashed_at.toISOString(),
    by: row.trashed_by_name ?? "",
    reason: row.trash_reason ?? "",
    purgesOn: trashPurgesOn(row.trashed_at).toISOString(),
  };
}

/** §24.6: the contact panel's data — for the item's namespace admins and platform admins only. */
function externalContactFor(row: ChallengeRow, isAdmin: boolean): ExternalContact | null {
  if (!isAdmin || row.public_submission_id === null) return null;
  return {
    submissionId: row.public_submission_id,
    name: row.external_name,
    email: row.external_email,
    confirmedAt: row.external_confirmed_at ? row.external_confirmed_at.toISOString() : null,
    erasedAt: row.external_erased_at ? row.external_erased_at.toISOString() : null,
  };
}

/** §42.5: what the detail needs about duplicates beyond the row — resolved per viewer by
 *  `duplicateContext`; the lean write paths pass none (the client re-reads right after). */
interface DuplicateContext {
  duplicateOf: DuplicateRef | null;
  duplicates: DuplicateRef[];
  /** §42.3 rule 3: a solution under it is still open (trashed ones are gone for everyone). */
  hasOpenSolution: boolean;
}

async function duplicateContext(db: Pool | PoolClient, viewer: Viewer, row: ChallengeRow, solutionRows: readonly SolutionRow[]): Promise<DuplicateContext> {
  const { rows: pointing } = await db.query<{ id: string }>(`select id from challenges where duplicate_of_id = $1 order by number`, [row.id]);
  const refs = await visibleChallengeRefs(db, viewer, [row.duplicate_of_id, ...pointing.map((p) => p.id)]);
  return {
    duplicateOf: row.duplicate_of_id ? (refs.get(row.duplicate_of_id) ?? null) : null,
    duplicates: pointing.map((p) => refs.get(p.id)).filter((r): r is DuplicateRef => r !== undefined),
    hasOpenSolution: solutionRows.some((s) => s.trashed_at === null && isSolutionOpen(s.status as SolutionStatus)),
  };
}

/** §42.3 rules 1–3 for this viewer: the actor and the status, live, no open solution. */
function canMarkDuplicateFor(viewer: Viewer, row: ChallengeRow, authorIds: readonly string[], hasOpenSolution: boolean | null): boolean {
  if (row.trashed_at !== null || hasOpenSolution !== false) return false;
  const roles = reviewRoles(viewer, row.namespace_id, row.assignee_id, authorIds);
  return decideDuplicateActor({
    status: row.status as ChallengeStatus,
    isAdmin: viewer.roles.isNamespaceAdmin(row.namespace_id),
    isEnforcer: isReviewEnforcer(roles),
    barredAsAuthor: isBarredAsAuthor(roles),
  }).allowed;
}

function toDetail(
  row: ChallengeRow,
  viewer: Viewer,
  solutions: SolutionListItem[],
  attachments: AttachmentView[] = [],
  access: AccessEntryView[] | null = null,
  dup: DuplicateContext | null = null,
): ChallengeDetail {
  // §10.4: a trashed challenge (seen by platform admins only) is read-only — every control is off
  // except Restore and Delete permanently.
  const live = row.trashed_at === null;
  const isAdmin = live && viewer.roles.isNamespaceAdmin(row.namespace_id);
  // §39: every member of the team is an author of the item, with the same rights.
  const authorIds = memberIds(row.team);
  const isMine = authorIds.includes(viewer.userId);
  const isLiveMine = live && isMine;
  const isPlatformAdmin = viewer.roles.isPlatformAdmin;
  const status = row.status as ChallengeStatus;
  const external = row.public_submission_id !== null;
  const roles = reviewRoles(viewer, row.namespace_id, row.assignee_id, authorIds);
  return {
    ...toListItem(row, viewer),
    authors: challengeAuthors(row, true),
    description: row.description,
    clientName: row.client_name,
    impactAreaId: row.impact_area_id,
    visibility: row.visibility,
    access: row.visibility === "people" && viewer.roles.isNamespaceAdmin(row.namespace_id) ? access : null,
    namespaceId: row.namespace_id,
    assigneeId: row.assignee_id,
    assigneeDisplayName: row.assignee_display_name,
    assigneeActive: row.assignee_id === null ? null : row.assignee_active,
    assigneeScrubbed: row.assignee_id === null ? null : row.assignee_scrubbed,
    updatedAt: row.updated_at.toISOString(),
    editedAt: row.edited_at ? row.edited_at.toISOString() : null,
    resolvedAt: row.resolved_at ? row.resolved_at.toISOString() : null,
    isMine,
    canPropose: live && row.status === "valid" && !row.namespace_archived,
    namespaceArchived: row.namespace_archived,
    likesFrozen: areLikesFrozen(status),
    canReveal: isAdmin && row.is_anonymous,
    canSelfReveal: isLiveMine && row.is_anonymous,
    canAssign: isAdmin && canAssignAtStatus(status),
    canOverrideStatus: isAdmin,
    allowedTransitions: live && !isAdmin && isReviewEnforcer(roles) ? challengeTargetsFor(status, external) : [],
    reviewBarred: live && !isAdmin && isBarredAsAuthor(roles),
    canManageTeam: isLiveMine && !row.is_anonymous && isJoiningOpen("challenge", status),
    canLeave: isLiveMine && authorIds.length > 1,
    canEdit: isLiveMine && canAuthorEditChallenge(status),
    canWithdraw: isLiveMine && canAuthorWithdrawChallenge(status),
    canResubmit: isLiveMine && canAuthorResubmit(status),
    reach: row.reach,
    affectedPeople: row.affected_people,
    affectedEstimate: row.affected_estimate,
    canDelete: isPlatformAdmin,
    canTrash: isPlatformAdmin && live,
    canRestore: isPlatformAdmin && !live,
    ...(isPlatformAdmin ? { trashed: toTrashInfo(row) } : {}),
    external: external ? { company: row.external_company } : null,
    // Read-only on a trashed challenge too: the contact panel shows, its Erase does not.
    externalContact: externalContactFor(row, viewer.roles.isNamespaceAdmin(row.namespace_id)),
    solutions,
    attachments,
    viaAgent: viaAgentOf(row.mcp_client_name, row.is_anonymous),
    // §34.3: curation by the item's admins; `isAdmin` is already false on a trashed challenge.
    canEditTopics: isAdmin,
    // §50.4: the same curators as topics.
    canEditCampaign: isAdmin,
    canAuthorChangeCampaign: isLiveMine && canAuthorEditChallenge(status) && authorMayChangeCampaign(viewer, row.campaign_row),
    // §42.5: the pointer, the note (only beside a visible original — it may name it) and the list of
    // duplicates are per viewer; without the context (a lean write path) they read as none.
    duplicateOf: dup?.duplicateOf ?? null,
    duplicateNote: dup?.duplicateOf ? row.duplicate_note : null,
    duplicates: dup?.duplicates ?? [],
    canMarkDuplicate: canMarkDuplicateFor(viewer, row, authorIds, dup ? dup.hasOpenSolution : null),
    commentsClosed: status === "duplicate",
    ...featuredDetailFields({
      isPlatformAdmin: isPlatformAdmin && live,
      status: row.status,
      featuredAt: row.featured_at,
      featuredByName: row.featured_by_name,
    }),
  };
}

/** The parent challenge as toSolutionItem needs it. `trashed` is the challenge's own trash flag. */
interface SolutionParentContext {
  namespaceId: string;
  assigneeId: string | null;
  trashed: boolean;
}

function solutionParentContext(row: { namespace_id: string; assignee_id: string | null; trashed_at: Date | null }): SolutionParentContext {
  return { namespaceId: row.namespace_id, assigneeId: row.assignee_id, trashed: row.trashed_at !== null };
}

function toSolutionItem(
  row: SolutionRow,
  viewer: Viewer,
  challenge: SolutionParentContext,
  attachments: AttachmentView[] = [],
): SolutionListItem {
  // §10.4: a solution in the trash, or under a trashed challenge, is read-only (platform admins
  // are the only ones who see either).
  const selfTrashed = row.trashed_at !== null;
  const live = !selfTrashed && !challenge.trashed;
  const isPlatformAdmin = viewer.roles.isPlatformAdmin;
  const isAdmin = live && viewer.roles.isNamespaceAdmin(challenge.namespaceId);
  // §39: every member of the team is an author of the solution, with the same rights.
  const authorIds = memberIds(row.team);
  const isMine = authorIds.includes(viewer.userId);
  const isLiveMine = live && isMine;
  const status = row.status as SolutionStatus;
  const roles = reviewRoles(viewer, challenge.namespaceId, challenge.assigneeId, authorIds);
  const authors = maskTeam(
    maskAuthor({
      isAnonymous: row.is_anonymous,
      authorId: row.author_id,
      authorDisplayName: row.author_display_name,
      authorActive: row.author_active,
      authorScrubbed: row.author_scrubbed,
    }),
    row.team ?? [],
    { creatorFlag: true },
  );
  return {
    id: row.id,
    number: formatSolutionNumber(row.number),
    description: row.description,
    costVsBenefits: row.cost_vs_benefits,
    mentions: row.mentions ?? [],
    mentionsLeft: null,
    author: firstAuthor(authors),
    authors,
    isMine,
    status,
    createdAt: row.created_at.toISOString(),
    editedAt: row.edited_at ? row.edited_at.toISOString() : null,
    likeCount: Number(row.like_count),
    likedByViewer: row.liked_by_viewer,
    followedByViewer: row.followed_by_viewer,
    canOverrideStatus: isAdmin,
    canReveal: isAdmin && row.is_anonymous,
    canSelfReveal: isLiveMine && row.is_anonymous,
    allowedTransitions: live && !isAdmin && isReviewEnforcer(roles) ? solutionEnforcedTargets(status) : [],
    reviewBarred: live && !isAdmin && isBarredAsAuthor(roles),
    canManageTeam: isLiveMine && !row.is_anonymous && isJoiningOpen("solution", status),
    canLeave: isLiveMine && authorIds.length > 1,
    canEdit: isLiveMine && canAuthorEditSolution(status),
    canWithdraw: isLiveMine && canAuthorWithdrawSolution(status),
    canResubmit: isLiveMine && canAuthorResubmit(status),
    canDelete: isPlatformAdmin,
    canTrash: isPlatformAdmin && live,
    canRestore: isPlatformAdmin && selfTrashed,
    restoreBlocked: selfTrashed && challenge.trashed,
    ...(isPlatformAdmin ? { trashed: toTrashInfo(row) } : {}),
    attachments,
    viaAgent: viaAgentOf(row.mcp_client_name, row.is_anonymous),
    ...impactFields(row, viewer, challenge, { live, isAuthor: isMine }),
  };
}

/** §48.12: the three impact fields of a solution — nothing at all while impact tracking is off. */
function impactFields(
  row: SolutionRow,
  viewer: Viewer,
  challenge: SolutionParentContext,
  ctx: { live: boolean; isAuthor: boolean },
): Pick<SolutionListItem, "impact" | "canRecordImpact" | "canClearImpact" | "impactCurrency"> {
  if (!impactEnabledFromSetting(row.impact_enabled)) return {};
  const access = {
    enabled: true,
    solutionStatus: row.status,
    trashed: !ctx.live,
    canSeeChallenge: true, // the item is only ever built for a viewer who can see it
    isAssignee: challenge.assigneeId === viewer.userId,
    isAuthor: ctx.isAuthor,
    isAdmin: viewer.roles.isNamespaceAdmin(challenge.namespaceId),
  };
  const impact: ImpactView | undefined = row.impact_updated_at
    ? {
        hoursSavedPerYear: row.impact_hours,
        costAvoidedPerYear: row.impact_cost === null ? null : Number(row.impact_cost),
        revenuePerYear: row.impact_revenue === null ? null : Number(row.impact_revenue),
        note: row.impact_note,
        currency: currencyFromSetting(row.impact_currency),
        updatedAt: row.impact_updated_at.toISOString(),
      }
    : undefined;
  const canRecordImpact = mayRecordImpact(access);
  return {
    ...(impact ? { impact } : {}),
    canRecordImpact,
    canClearImpact: mayClearImpact(access) && impact !== undefined,
    ...(canRecordImpact ? { impactCurrency: currencyFromSetting(row.impact_currency) } : {}),
  };
}

/** Build the full challenge detail for a viewer, including §11 attachments on the challenge
 *  and on each visible solution (anonymity-safe projection). Used by the two full read paths
 *  (`getChallengeByNumber`, `reloadChallengeDetail`); the leaner write paths return the detail
 *  without attachments (the client re-fetches immediately after a mutation). */
async function buildDetailWithAttachments(db: Pool | PoolClient, viewer: Viewer, row: ChallengeRow): Promise<ChallengeDetail> {
  const solutionRows = await fetchSolutionRows(db, row.id, viewer.userId);
  const challengeCtx = solutionParentContext(row);
  const solutions: SolutionListItem[] = [];
  for (const s of solutionRows) {
    if (!isSolutionListed(viewer, challengeCtx, s)) continue;
    const solutionAttachments = await listAttachmentsForParent(db, viewer, "solution", s.id);
    solutions.push(toSolutionItem(s, viewer, challengeCtx, solutionAttachments));
  }
  const challengeAttachments = await listAttachmentsForParent(db, viewer, "challenge", row.id);
  // §4.3: who is on a `people` list is the item's admins' business only.
  const access = row.visibility === "people" && viewer.roles.isNamespaceAdmin(row.namespace_id) ? await listAccessEntries(db, row.id) : null;
  const dup = await duplicateContext(db, viewer, row, solutionRows);
  return toDetail(row, viewer, solutions, challengeAttachments, access, dup);
}

/** The §4.3 solution gate as the detail builders apply it — a trashed solution (§10.4) is listed
 *  for platform admins only, read-only. */
function isSolutionListed(viewer: Viewer, challenge: SolutionParentContext, s: SolutionRow): boolean {
  return canSeeSolution(viewer, challenge, { status: s.status as SolutionStatus, authorIds: memberIds(s.team), trashed: s.trashed_at !== null });
}

async function fetchSolutionRows(db: Pool | PoolClient, challengeId: string, viewerId: string): Promise<SolutionRow[]> {
  const { rows } = await db.query<SolutionRow>(
    `select s.id, s.number::text, s.challenge_id, s.description, s.cost_vs_benefits, s.status,
            s.author_id, u.display_name as author_display_name, u.active as author_active, u.scrubbed_at is not null as author_scrubbed, s.is_anonymous,
            ${solutionTeamJsonSql("s")} as team,
            s.created_at, s.updated_at, s.edited_at, s.mcp_client_name,
            s.trashed_at, s.trash_reason, (select tu.display_name from users tu where tu.id = s.trashed_by) as trashed_by_name,
            (select count(*) from likes l where l.parent_type = 'solution' and l.parent_id = s.id) as like_count,
            exists(select 1 from likes lv where lv.parent_type = 'solution' and lv.parent_id = s.id and lv.user_id = $2) as liked_by_viewer,
            exists(select 1 from follows fv where fv.parent_type = 'solution' and fv.parent_id = s.id and fv.user_id = $2) as followed_by_viewer,
            si.hours_saved_per_year as impact_hours, si.cost_avoided_per_year::text as impact_cost, si.revenue_per_year::text as impact_revenue,
            si.note as impact_note, si.updated_at as impact_updated_at,
            (select ps.value from platform_settings ps where ps.key = 'impact_enabled') as impact_enabled,
            (select ps.value from platform_settings ps where ps.key = 'impact_currency') as impact_currency
       from solutions s
       join users u on u.id = s.author_id
       left join solution_impacts si on si.solution_id = s.id
      where s.challenge_id = $1
      order by s.created_at asc`,
    [challengeId, viewerId],
  );
  // §43.2 "one serializer": every detail read hands out display text and the mentions' ranges.
  await serializeSolutionTexts(db, rows);
  return rows;
}

// ── Impact areas ─────────────────────────────────────────────────────────────────────────

export interface ImpactAreaRecord {
  id: string;
  name: string;
  active: boolean;
}

export async function listActiveImpactAreas(pool: Pool): Promise<ImpactAreaRecord[]> {
  const { rows } = await pool.query<ImpactAreaRecord>(
    `select id, name, active from impact_areas where active = true order by name`,
  );
  return rows;
}

// ── List / detail ────────────────────────────────────────────────────────────────────────

/** The namespaces where the viewer holds an explicit grant of one of `roles`. */
function namespacesWithRole(viewer: Viewer, roles: readonly string[]): string[] {
  return viewer.roles.grants.filter((g) => roles.includes(g.role) && g.namespaceId !== null).map((g) => g.namespaceId as string);
}

/** The §4.3 row-level visibility predicate over `challenges c` — the SQL twin of
 *  `canSeeChallenge`, shared by the gallery list, the §13.1 new-count, search, the dashboard and
 *  the profile's follow lists so none of them can disagree with the detail page about what the
 *  viewer may see. awaiting_triage/withdrawn are visible to the authors (every member of the team,
 *  §39.6) and the namespace's admins
 *  — the state rule REPLACES the namespace rule, so an author who has lost membership of a
 *  restricted namespace still finds their own item; every other status is org-visible,
 *  member-only, or — for `people` — open to the access list, the namespace's admins and
 *  committee, and the assignee. Platform admins see everything — except the trash (§10.4): a trashed challenge
 *  is gone from every list for everyone, platform admins included (they reach it through the
 *  trash page instead). §45.3: an innovation board member is exempt from the state rule for
 *  `awaiting_triage` (never `withdrawn`) — for them such a row is judged by the visibility rule
 *  alone, exactly as `canSeeChallenge` does, so no restricted content opens. */
export function pushChallengeVisibilityConditions(viewer: Viewer, push: (v: unknown) => string, conditions: string[], alias = "c"): void {
  const a = alias;
  conditions.push(`${a}.trashed_at is null`);
  // §25.5: an agent's view while restricted content is not shared — before the platform-admin
  // shortcut, since the switch governs what leaves through MCP whoever the person is.
  if (viewer.orgVisibleOnly) conditions.push(`${a}.visibility = 'org'`);
  if (viewer.roles.isPlatformAdmin) return;
  const viewerParam = push(viewer.userId);
  const memberNamespaceIds = viewer.roles.memberNamespaces();
  const namespaceAdminIds = namespacesWithRole(viewer, ["namespace_admin"]);
  const reviewerNamespaceIds = namespacesWithRole(viewer, ["committee", "namespace_admin"]);
  // The §4.3 visibility rule alone — the ELSE arms below, and the board's whole test in triage.
  const visibilityRule = `(CASE WHEN ${a}.visibility = 'people'
           THEN ${a}.namespace_id = ANY(${push(reviewerNamespaceIds)}::uuid[]) OR ${a}.assignee_id = ${viewerParam}
                OR ${a}.id = ANY(${push(viewer.roles.accessListChallenges())}::uuid[])
           ELSE ${a}.visibility = 'org' OR ${a}.namespace_id = ANY(${push(memberNamespaceIds)}::uuid[]) END)`;
  const boardInTriage = viewer.roles.isInnovationBoardMember ? ` OR (${a}.status = 'awaiting_triage' AND ${visibilityRule})` : "";
  conditions.push(
    `(CASE WHEN ${a}.status IN ('awaiting_triage','withdrawn')
           THEN ${isChallengeMemberSql(a, viewerParam)} OR ${a}.namespace_id = ANY(${push(namespaceAdminIds)}::uuid[])${boardInTriage}
           ELSE ${visibilityRule} END)`,
  );
}

/** §39.12: "a member of the team's name contains <pattern>" over `challenges c` or `solutions s` — the
 *  author filters of the gallery, search and triage. Callers exclude anonymous items first. */
export function teamNameMatchSql(entity: "challenge" | "solution", pattern: string): string {
  return entity === "challenge"
    ? `exists (select 1 from challenge_authors fa join users fu on fu.id = fa.user_id where fa.challenge_id = c.id and fu.display_name ILIKE ${pattern})`
    : `exists (select 1 from solution_authors fa join users fu on fu.id = fa.user_id where fa.solution_id = s.id and fu.display_name ILIKE ${pattern})`;
}

/** §34.6: the topic filter the gallery and search share — the challenges carrying the topic. An
 *  id that names no topic (a deleted one) simply matches nothing. */
export function pushTopicFilter(filters: { topicId?: string }, push: (v: unknown) => string, conditions: string[]): void {
  if (!filters.topicId) return;
  conditions.push(`exists (select 1 from challenge_topics ct where ct.challenge_id = c.id and ct.topic_id = ${push(filters.topicId)})`);
}

/** The SQL twin of `canSeeSolution` over `solutions s join challenges c` (§4.3): a `proposed`
 *  solution is visible only to its authors (every member, §39.6), the challenge's assignee, and the namespace's
 *  committee/admins. It narrows only — pair it with pushChallengeVisibilityConditions for the
 *  parent, exactly as the JS gate is paired with canSeeChallenge. Running it inside the query
 *  keeps hidden rows from filling a `limit` ahead of visible ones. Platform admins see all but
 *  the trash (§10.4): a trashed solution is gone from every list for everyone. An innovation board
 *  member sees a `proposed` solution of any challenge they can see (§45.3), so nothing narrows. */
export function pushSolutionVisibilityConditions(viewer: Viewer, push: (v: unknown) => string, conditions: string[]): void {
  conditions.push(`s.trashed_at is null`);
  if (viewer.roles.isPlatformAdmin || viewer.roles.isInnovationBoardMember) return;
  const viewerParam = push(viewer.userId);
  const reviewerNamespaceIds = namespacesWithRole(viewer, ["committee", "namespace_admin"]);
  conditions.push(
    `(s.status <> 'proposed' OR ${isSolutionMemberSql("s", viewerParam)} OR c.assignee_id = ${viewerParam}
      OR c.namespace_id = ANY(${push(reviewerNamespaceIds)}::uuid[]))`,
  );
}

// ── §6.1 duplicate warning ───────────────────────────────────────────────────────────────

export interface SimilarChallenge {
  number: string;
  title: string;
  status: ChallengeStatus;
  author: MaskedAuthor;
  /** §41.5: the viewer may mark this match as affecting them (open past triage, not their own). */
  canMarkAffected: boolean;
  /** §41.5: the viewer's own current headcount on this match, or null. */
  affectedMine: number | null;
}

/** At most this many matches are shown in the warning. */
export const SIMILAR_LIMIT = 5;
/** The minimum rank: a candidate must share at least this many distinct stemmed terms with the
 *  submission (title + description). One shared word ("process", "team") is noise; two is the
 *  smallest overlap that reads as "about the same thing". A one-term submission needs one. */
export const SIMILAR_MIN_SHARED_TERMS = 2;
/** Terms the query is built from: every title term, then description terms, up to this cap. */
const SIMILAR_MAX_TERMS = 48;

/**
 * Ranks the viewer's VISIBLE challenges (the gallery's own predicate, invariant 2) against what
 * they are about to submit, over the §13.4 full-text index. Excludes rejected and withdrawn —
 * keeps solved, the most useful hit. Terms are OR-ed (a phrase-AND would match almost nothing
 * once a description is involved), candidates are ordered by ts_rank with the title weighted
 * highest, and only those sharing SIMILAR_MIN_SHARED_TERMS distinct terms survive. Authors are
 * masked per §9. Advisory: nothing here can block a submission.
 */
export async function findSimilarChallenges(pool: Pool, viewer: Viewer, input: { title: string; description: string }): Promise<SimilarChallenge[]> {
  return (await findSimilarChallengeCandidates(pool, viewer, input)).map(({ visibility: _v, excerpt: _e, ...publicFields }) => publicFields);
}

/** A §6.1 match plus what the §22.12 explanation step may send for it — never returned to the
 *  browser: the visibility (restricted candidates are dropped from the AI input while the switch
 *  is off) and the first 500 characters of the description. */
export interface SimilarCandidate extends SimilarChallenge {
  visibility: ChallengeVisibility;
  excerpt: string;
}

/** findSimilarChallenges with the internal fields the explanation step needs. Same set, same order. */
export async function findSimilarChallengeCandidates(
  pool: Pool,
  viewer: Viewer,
  input: { title: string; description: string },
  /** §42.3: the mark dialog asks for a few more, then keeps the eligible originals among them. */
  limit: number = SIMILAR_LIMIT,
): Promise<SimilarCandidate[]> {
  const rowLimit = Math.max(1, Math.min(20, Math.floor(limit)));
  // Distinct stems, title first, capped — computed by Postgres's own English parser so the query
  // terms are exactly the lexemes stored in challenges.search_vector.
  const { rows: termRows } = await pool.query<{ term: string }>(
    `select term from (
       select t.term, min(t.ord) as ord
         from (
           select l as term, 0 as ord from unnest(tsvector_to_array(to_tsvector('english', $1))) l
           union all
           select l as term, 1 as ord from unnest(tsvector_to_array(to_tsvector('english', $2))) l
         ) t
        group by t.term
     ) d
     order by ord, term
     limit ${SIMILAR_MAX_TERMS}`,
    [input.title, input.description],
  );
  const terms = termRows.map((r) => r.term);
  if (terms.length === 0) return [];
  const minShared = Math.min(SIMILAR_MIN_SHARED_TERMS, terms.length);

  const params: unknown[] = [];
  const push = (v: unknown): string => {
    params.push(v);
    return `$${params.length}`;
  };
  const termsParam = push(terms);
  // §41.5: whether the viewer is on the match's team, and their own current mark on it.
  const viewerParam = push(viewer.userId);
  // Each stem is quoted as a tsquery literal, so punctuation inside a lexeme can never be read
  // as tsquery syntax.
  const tsquery = `to_tsquery('simple', (select string_agg(quote_literal(t), ' | ') from unnest(${termsParam}::text[]) t))`;
  // §6.1/§42.5: rejected, withdrawn and duplicate challenges are never candidates — a duplicate's
  // original is one in its place.
  const conditions: string[] = [`c.search_vector @@ ${tsquery}`, `c.status not in ('rejected', 'withdrawn', 'duplicate')`];
  pushChallengeVisibilityConditions(viewer, push, conditions);

  const { rows } = await pool.query<{
    number: string;
    title: string;
    status: string;
    is_anonymous: boolean;
    author_id: string | null;
    author_display_name: string | null;
    author_active: boolean | null;
    author_scrubbed: boolean | null;
    external_company: string | null;
    team: TeamMemberRow[];
    visibility: "org" | "namespace";
    excerpt: string;
    shared: number;
    is_member: boolean;
    affected_mine: number | null;
  }>(
    `select * from (
       select c.number::text, c.title, c.status, c.is_anonymous, c.author_id, u.display_name as author_display_name,
              u.active as author_active, u.scrubbed_at is not null as author_scrubbed, ps.company as external_company,
              ${challengeTeamJsonSql("c")} as team,
              ${isChallengeMemberSql("c", viewerParam)} as is_member,
              (select ca.headcount from challenge_affected ca
                where ca.challenge_id = c.id and ca.user_id = ${viewerParam} and ca.removed_at is null) as affected_mine,
              c.visibility, left(c.description, 500) as excerpt,
              ts_rank(c.search_vector, ${tsquery}) as rank,
              (select count(*)::int from unnest(tsvector_to_array(c.search_vector)) l where l = any(${termsParam}::text[])) as shared
         from challenges c
         left join users u on u.id = c.author_id
         left join public_submissions ps on ps.id = c.public_submission_id
        where ${conditions.join(" and ")}
        order by rank desc, c.created_at desc
        limit 50
     ) ranked
     where shared >= ${push(minShared)}
     order by rank desc
     limit ${rowLimit}`,
    params,
  );
  return rows.map((r) => ({
    number: formatChallengeNumber(r.number),
    title: r.title,
    status: r.status as ChallengeStatus,
    // §39.7: the first member of the team.
    author: firstAuthor(
      maskTeam(
        maskAuthor({
          isAnonymous: r.is_anonymous,
          authorId: r.author_id,
          authorDisplayName: r.author_display_name,
          authorActive: r.author_active,
          authorScrubbed: r.author_scrubbed,
          externalCompany: r.external_company,
        }),
        r.team,
      ),
    ),
    // §41.5: the trash never reaches this list, so only the status and the team decide.
    canMarkAffected: decideAffected({ status: r.status as ChallengeStatus, isAuthor: r.is_member, trashed: false }).canMark,
    affectedMine: r.affected_mine,
    visibility: r.visibility,
    excerpt: r.excerpt,
  }));
}

/** §13.1: challenges visible to the viewer and created since they last left the Challenges
 *  surface. A bare count for the nav bubble — nothing else leaves this function. A viewer whose
 *  marker is NULL (never visited) counts everything they can see. */
export async function countNewChallenges(pool: Pool, viewer: Viewer): Promise<number> {
  const params: unknown[] = [];
  const push = (v: unknown): string => {
    params.push(v);
    return `$${params.length}`;
  };
  const conditions: string[] = [];
  pushChallengeVisibilityConditions(viewer, push, conditions);
  conditions.push(`c.created_at > coalesce((select su.challenges_seen_at from users su where su.id = ${push(viewer.userId)}), '-infinity'::timestamptz)`);
  const { rows } = await pool.query<{ count: string }>(`select count(*)::text as count from challenges c where ${conditions.join(" and ")}`, params);
  return Number(rows[0]?.count ?? 0);
}

/** A gallery row: the list item plus its §41.4 reach, which the gallery's cards and list show and
 *  nothing else that reuses the list item does (§41.5 — no reach on Home or the profile). */
export type GalleryListItem = ChallengeListItem & { reach: number };

export async function listChallenges(
  pool: Pool,
  viewer: Viewer,
  filters: ChallengeListFilters,
): Promise<GalleryListItem[]> {
  const params: unknown[] = [];
  const push = (v: unknown): string => {
    params.push(v);
    return `$${params.length}`;
  };
  const viewerParam = push(viewer.userId); // used by the $viewer placeholder in CHALLENGE_SELECT

  const conditions: string[] = [];
  pushChallengeVisibilityConditions(viewer, push, conditions);

  if (filters.tab === "open") {
    conditions.push(`c.status IN ('in_review','needs_improvement','meeting_scheduled','valid')`);
  } else if (filters.tab === "mine") {
    // §13.1 / §39.12: every item the viewer is a member of the team of.
    conditions.push(isChallengeMemberSql("c", push(viewer.userId)));
  } else {
    // §13.1 Completed: solved, rejected and — beside them — duplicate (§42.5).
    conditions.push(`c.status IN ('solved','rejected','duplicate')`);
  }

  if (filters.status) conditions.push(`c.status = ${push(filters.status)}`);
  if (filters.impactAreaId) conditions.push(`c.impact_area_id = ${push(filters.impactAreaId)}`);
  pushTopicFilter(filters, push, conditions);
  pushCampaignFilter(filters, viewer, push, conditions);
  if (filters.namespaceId) conditions.push(`c.namespace_id = ${push(filters.namespaceId)}`);
  if (filters.authorName) {
    // Anonymity-safety: a name filter must never distinguish "not a match" from "hidden
    // because anonymous" — so anonymous items are unconditionally excluded whenever this
    // filter is active, rather than matched against their (masked) true author name.
    // §2.4: the name is a literal substring — `%`, `_` and `\` match themselves. §39.12: it matches
    // any member of the team.
    conditions.push(`c.is_anonymous = false AND ${teamNameMatchSql("challenge", push(`%${escapeLike(filters.authorName)}%`))}`);
  }

  const orderBy =
    filters.sort === "most_liked"
      ? "like_count DESC, c.created_at DESC"
      : filters.sort === "most_solutions"
        ? "solution_count DESC, c.created_at DESC"
        : filters.sort === "most_hyped"
          ? // §26.5: the challenge's own all-time hype points, then newest.
            "(select coalesce(sum(h.weight), 0) from hypes h where h.parent_type = 'challenge' and h.parent_id = c.id) DESC, c.created_at DESC"
          : filters.sort === "widest_reach"
            ? // §41.5: the challenge's reach (the select's own column), then newest.
              "reach DESC, c.created_at DESC"
            : "c.created_at DESC";

  const whereClause = conditions.length ? `where ${conditions.join(" and ")}` : "";
  const sql = `${CHALLENGE_SELECT.replaceAll("$viewer", viewerParam)} ${whereClause} order by ${orderBy} limit 100`;

  const { rows } = await pool.query<ChallengeRow>(sql, params);
  // §42.5: a duplicate's card names its original only to a viewer who can see it.
  return attachDuplicateRefs(
    pool,
    viewer,
    rows.map((row) => ({ ...toListItem(row, viewer), reach: row.reach })),
    rows.map((row) => row.duplicate_of_id),
  );
}

/** Folds "doesn't exist" and "exists but not visible" into the same null result — an
 *  invisible item must never be distinguishable from a nonexistent one (no 404-vs-403
 *  existence oracle). */
export async function getChallengeByNumber(pool: Pool, viewer: Viewer, number: string): Promise<ChallengeDetail | null> {
  if (!isEntityNumber(number)) return null; // §2.4: a malformed number is "not found", no DB round-trip
  const { rows } = await pool.query<ChallengeRow>(
    `${CHALLENGE_SELECT.replaceAll("$viewer", "$2")} where c.number = $1`,
    [number, viewer.userId],
  );
  const row = rows[0];
  if (!row) return null;
  const visible = canSeeChallenge(viewer, {
    id: row.id,
    namespaceId: row.namespace_id,
    visibility: row.visibility,
    status: row.status as ChallengeStatus,
    authorIds: memberIds(row.team),
    assigneeId: row.assignee_id,
    trashed: row.trashed_at !== null,
  });
  if (!visible) return null;

  return buildDetailWithAttachments(pool, viewer, row);
}

// ── Create ───────────────────────────────────────────────────────────────────────────────

export type CreateChallengeResult =
  | { status: "ok"; challenge: ChallengeDetail }
  | { status: "unknown_namespace" }
  | { status: "namespace_archived" }
  | { status: "forbidden_namespace" }
  | { status: "unknown_impact_area" }
  | { status: "inactive_impact_area" }
  /** §34.3: the chosen topics break a tagging rule (→ 422). */
  | { status: "invalid_topics"; problem: TopicSetProblem }
  /** §50.4: the chosen campaign is not open to this author for this namespace (→ 422). */
  | { status: "invalid_campaign"; error: string }
  | { status: "attachments_not_clean" }
  | { status: "attachments_over_limit" }
  /** §39.2: a picked co-author can't be added (→ 422, one message for every reason). */
  | { status: "ineligible_coauthor" }
  | { status: "invalid"; error: string };

/** §6.1/§6.2 co-authors on a create: the ids (already shape-checked, `parseCoAuthorIds`) and the
 *  role resolver the eligibility check needs for each of them (invariant 1). */
export interface CreateCoAuthors {
  ids: string[];
  resolveRoles: ResolveAssigneeRoles;
}

/** §39.2: the picked people who are active, not erased users — in the order picked. */
async function activeCandidates(db: Pool | PoolClient, ids: readonly string[]): Promise<string[] | null> {
  if (ids.length === 0) return [];
  const { rows } = await db.query<{ id: string }>(`select id from users where id = any($1::uuid[]) and active and scrubbed_at is null`, [ids]);
  return rows.length === ids.length ? [...ids] : null;
}

/** §39.2: every picked co-author passes `canJoin` with their own roles, resolved from SCIM-synced
 *  membership (invariant 1). Null when any of them fails — one 422 for every reason. */
async function eligibleCoAuthors(
  db: Pool | PoolClient,
  coAuthors: CreateCoAuthors | undefined,
  canJoin: (candidate: Viewer) => boolean,
): Promise<string[] | null> {
  if (!coAuthors || coAuthors.ids.length === 0) return [];
  const active = await activeCandidates(db, coAuthors.ids);
  if (!active) return null;
  for (const userId of active) {
    if (!canJoin({ userId, roles: await coAuthors.resolveRoles(userId) })) return null;
  }
  return active;
}

/** §39.2: writes the picked co-authors' member rows in the create's transaction, after the creator's
 *  (the insert trigger's) — `clock_timestamp()` keeps the creator first and the picks in order — and
 *  audits each add (`via: "submit"`). */
async function insertCoAuthors(client: PoolClient, entity: "challenge" | "solution", itemId: string, creatorId: string, ids: readonly string[]): Promise<void> {
  for (const userId of ids) {
    await client.query(
      entity === "challenge"
        ? `insert into challenge_authors (challenge_id, user_id, added_at, added_by) values ($1, $2, clock_timestamp(), $3)`
        : `insert into solution_authors (solution_id, user_id, added_at, added_by) values ($1, $2, clock_timestamp(), $3)`,
      [itemId, userId, creatorId],
    );
    await appendAudit(client, {
      actorUserId: creatorId,
      action: `${entity}.author_added`,
      targetType: entity,
      targetId: itemId,
      after: { userId, via: "submit" },
    });
  }
}

export async function createChallenge(
  pool: Pool,
  author: Viewer,
  input: {
    impactAreaId: string;
    namespaceId: string;
    title: unknown;
    description: unknown;
    clientName: unknown;
    visibility: unknown;
    isAnonymous: unknown;
    draftKey?: unknown;
    /** §6.1: the similar challenges the submitter saw and submitted past (already parsed). */
    similarAcknowledged?: string[];
    /** §34.3: the optional topics, already shape-checked (`parseTopicIds`). */
    topicIds?: string[];
    /** §6.1 / §39: up to four co-authors — never through an agent (§39.10). */
    coAuthors?: CreateCoAuthors;
    /** §41.2: the authors' estimate of how many people it affects, already parsed — null or absent
     *  when left empty. */
    affectedEstimate?: number | null;
    /** §50.4: the optional campaign, already shape-checked (a uuid) — null or absent for none. */
    campaignId?: string | null;
  },
  via?: AgentSource,
): Promise<CreateChallengeResult> {
  const { rows: nsRows } = await pool.query<{ id: string; archived: boolean }>(
    `select id, archived_at is not null as archived from namespaces where id = $1`,
    [input.namespaceId],
  );
  if (!nsRows[0]) return { status: "unknown_namespace" };
  // §4.1: archiving blocks new submissions — a distinct 409, not the unknown-id 400.
  if (nsRows[0].archived) return { status: "namespace_archived" };
  // Submission targeting (§4.3): a user may submit into any namespace they are a member
  // of (everyone can use global).
  if (!author.roles.isMemberOf(input.namespaceId)) return { status: "forbidden_namespace" };

  const { rows: areaRows } = await pool.query<{ id: string; name: string; active: boolean }>(
    `select id, name, active from impact_areas where id = $1`,
    [input.impactAreaId],
  );
  const area = areaRows[0];
  if (!area) return { status: "unknown_impact_area" };
  if (!area.active) return { status: "inactive_impact_area" };

  const validated = validateChallengeFields({
    title: input.title,
    description: input.description,
    clientName: input.clientName,
    visibility: input.visibility,
    isAnonymous: input.isAnonymous,
    impactAreaIsClient: area.name === "Client",
  });
  if (!validated.ok) return { status: "invalid", error: validated.error };

  // §39.3: an anonymous item has exactly one member, its author.
  if (validated.value.isAnonymous && (input.coAuthors?.ids.length ?? 0) > 0) return { status: "invalid", error: TEAM_MESSAGES.anonymousCreate };
  // §39.2: the challenge does not exist yet, so eligibility follows the form's namespace and visibility.
  const prospective: ChallengeVisibilityInput = {
    id: "",
    namespaceId: input.namespaceId,
    visibility: validated.value.visibility,
    status: "awaiting_triage",
    authorIds: [],
    assigneeId: null,
    trashed: false,
  };
  const coAuthorIds = await eligibleCoAuthors(pool, input.coAuthors, (candidate) => canJoinChallengeTeam(candidate, prospective));
  if (!coAuthorIds) return { status: "ineligible_coauthor" };

  // §34.3: optional topics, at most three, each active now.
  const topicIds = input.topicIds ?? [];
  const topicCheck = topicIds.length > 0 ? await checkChallengeTopics(pool, topicIds, []) : null;
  if (topicCheck?.problem) return { status: "invalid_topics", problem: topicCheck.problem };

  // §50.4: a campaign must be running now, visible to the author and eligible for the namespace —
  // one answer for an unknown, a hidden, a scheduled and a closed one.
  const campaignId = input.campaignId ?? null;
  if (campaignId) {
    const refusal = await checkAuthorCampaign(pool, author, campaignId, input.namespaceId);
    if (refusal) return { status: "invalid_campaign", error: refusal };
  }

  // §11 staging: bind any files staged during the form to this challenge (in-transaction).
  const draftKey = typeof input.draftKey === "string" && isUuid(input.draftKey) ? input.draftKey : null;
  // §11 scan gate: when a scanner is available, refuse to submit while any staged file is still
  // scanning, infected, or unscannable — so a challenge is only ever born with clean attachments. When ClamAV
  // is unavailable the platform fails open and pending files bind as before (scanned later). The
  // probe runs here (a network call, never inside the transaction); the checks run in it.
  const requireClean = draftKey ? await isScanAvailable() : false;
  const maxPerItem = draftKey ? (await getAttachmentLimits(pool)).maxPerItem : 0;

  return inTransaction(pool, async (client): Promise<CreateChallengeResult> => {
    // Claim (lock + check) the staged rows before anything is written, so a refusal leaves no trace.
    const staged = draftKey ? await claimStagedAttachments(client, author, "challenge", draftKey, { maxPerItem, requireClean }) : null;
    if (staged && staged.status !== "ok") return staged;
    const affectedEstimate = input.affectedEstimate ?? null;
    const { rows } = await client.query<{ id: string }>(
      `insert into challenges (namespace_id, visibility, title, description, impact_area_id, client_name, is_anonymous, author_id, mcp_client_name, affected_estimate, campaign_id)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       returning id`,
      [
        input.namespaceId,
        validated.value.visibility,
        validated.value.title,
        validated.value.description,
        input.impactAreaId,
        validated.value.clientName,
        validated.value.isAnonymous,
        author.userId,
        via?.clientName ?? null,
        affectedEstimate,
        campaignId,
      ],
    );
    const id = rows[0]!.id;
    if (topicCheck) await writeChallengeTopics(client, id, [], topicIds, topicCheck.topics, author.userId);
    await appendAudit(client, {
      actorUserId: author.userId,
      action: "challenge.created",
      targetType: "challenge",
      targetId: id,
      after: {
        title: validated.value.title,
        namespaceId: input.namespaceId,
        visibility: validated.value.visibility,
        isAnonymous: validated.value.isAnonymous,
        ...(topicIds.length > 0 ? { topicIds } : {}),
        // §50.4: the author's campaign, when they picked one.
        ...(campaignId ? { campaignId } : {}),
        // §41.10: the authors' estimate, when they gave one.
        ...(affectedEstimate !== null ? { affectedEstimate } : {}),
        // §6.1: present only when the author submitted past a duplicate warning.
        ...(input.similarAcknowledged && input.similarAcknowledged.length > 0 ? { similarAcknowledged: input.similarAcknowledged } : {}),
        ...agentAuditFields(via),
      },
    });
    await insertCoAuthors(client, "challenge", id, author.userId, coAuthorIds);
    // §23.2 / §39.9: challenge_submitted for every member (none while anonymous).
    await awardItemCreated(client, "challenge", { id, authorIds: [author.userId, ...coAuthorIds], isAnonymous: validated.value.isAnonymous });
    if (draftKey && staged) await bindStagedAttachments(client, author, "challenge", id, draftKey, staged.ids);
    const { rows: full } = await client.query<ChallengeRow>(`${CHALLENGE_SELECT.replaceAll("$viewer", "$2")} where c.id = $1`, [
      id,
      author.userId,
    ]);
    const attachments = await listAttachmentsForParent(client, author, "challenge", id);
    return { status: "ok", challenge: toDetail(full[0]!, author, [], attachments) };
  });
}

/** §43.2: the mentions a save names — the form's list, each with the name as it stands in the text —
 *  and the role resolver for the §43.5 eligibility check (invariant 1). `candidates: null` is "no
 *  list": a create then has no mentions, an edit binds the current ones. */
export interface SaveMentions {
  candidates: MentionCandidate[] | null;
  resolveRoles: ResolveAssigneeRoles;
}

/** §43.2: a submitted text with any mention mark removed — the first thing done to it, before
 *  validation, so the length limits are checked on what the author typed. */
function stripMarks(value: unknown): unknown {
  return typeof value === "string" ? stripMentionMarks(value) : value;
}

/** §43.2: a solution's two validated texts as stored text, and the people they name. */
function bindSolutionTexts(
  fields: { description: string; costVsBenefits: string | null },
  candidates: readonly MentionCandidate[],
): { description: string; costVsBenefits: string | null; userIds: string[] } {
  const description = bindMentions(fields.description, candidates).text;
  const costVsBenefits = fields.costVsBenefits === null ? null : bindMentions(fields.costVsBenefits, candidates).text;
  return { description, costVsBenefits, userIds: mentionedUserIds(description, costVsBenefits) };
}

export type CreateSolutionResult =
  /** `mentioned`: §43.4 — the mentions the create settled, for event 26 after the commit. */
  | { status: "ok"; solution: SolutionListItem; mentioned: SettledMention[] }
  | { status: "not_found" }
  | { status: "trashed" }
  | { status: "namespace_archived" }
  | { status: "not_valid_status" }
  | { status: "attachments_not_clean" }
  | { status: "attachments_over_limit" }
  /** §39.2: a picked co-author can't see the challenge (→ 422). */
  | { status: "ineligible_coauthor" }
  /** §43.5: a mentioned person can't be mentioned here (→ 422). */
  | { status: "ineligible_mention" }
  /** §43.5: the mentions break the per-solution or the daily cap (→ 409). */
  | { status: "mention_cap"; reason: "solution_cap" | "daily_cap" }
  | { status: "invalid"; error: string };

export async function createSolution(
  pool: Pool,
  author: Viewer,
  challengeNumber: string,
  input: { description: unknown; costVsBenefits: unknown; isAnonymous: unknown; draftKey?: unknown; coAuthors?: CreateCoAuthors; mentions?: SaveMentions },
  via?: AgentSource,
): Promise<CreateSolutionResult> {
  if (!isEntityNumber(challengeNumber)) return { status: "not_found" };
  const { rows } = await pool.query<ChallengeVisibilityColumns & { namespace_archived: boolean }>(
    `select ${CHALLENGE_VIS_COLS}, n.archived_at is not null as namespace_archived
       from challenges c join namespaces n on n.id = c.namespace_id
      where c.number = $1`,
    [challengeNumber],
  );
  const challenge = rows[0];
  if (!challenge || !isChallengeRowVisible(author, challenge)) return { status: "not_found" };
  if (challenge.trashed) return { status: "trashed" }; // §10.4
  // §4.1: an archived namespace takes no new solution on any of its challenges.
  if (challenge.namespace_archived) return { status: "namespace_archived" };
  // §6.2: proposing is allowed ONLY while the challenge is `valid`.
  if (challenge.status !== "valid") return { status: "not_valid_status" };

  // §43.2: marks are removed before validation, so the limits apply to the text as typed.
  const validated = validateSolutionFields({ ...input, description: stripMarks(input.description), costVsBenefits: stripMarks(input.costVsBenefits) });
  if (!validated.ok) return { status: "invalid", error: validated.error };
  // §39.3: an anonymous item has exactly one member; §39.2: a solution's team is joined by whoever
  // can see its challenge under the full §4.3 predicate.
  if (validated.value.isAnonymous && (input.coAuthors?.ids.length ?? 0) > 0) return { status: "invalid", error: TEAM_MESSAGES.anonymousCreate };
  const parent = challengeVisibilityInput(challenge);
  const coAuthorIds = await eligibleCoAuthors(pool, input.coAuthors, (candidate) => canSeeChallenge(candidate, parent));
  if (!coAuthorIds) return { status: "ineligible_coauthor" };

  // §43.2 / §43.5: the texts as stored text; everyone they name is new, so everyone is checked — the
  // same full §4.3 predicate as a co-author. A create with no list has no mentions.
  const mentions = input.mentions;
  const bound = bindSolutionTexts(validated.value, mentions?.candidates ?? []);
  if (
    bound.userIds.length > 0 &&
    !(await areEligibleForMention(pool, bound.userIds, author.userId, async (userId) => canSeeChallenge({ userId, roles: await mentions!.resolveRoles(userId) }, parent)))
  ) {
    return { status: "ineligible_mention" };
  }

  // §11 staging: bind any files staged during the propose form to this solution (in-transaction).
  const draftKey = typeof input.draftKey === "string" && isUuid(input.draftKey) ? input.draftKey : null;
  // §11 scan gate + cap re-check (see createChallenge): block submit on unclean staged files when
  // a scanner is up, and on more staged files than the cap allows.
  const requireClean = draftKey ? await isScanAvailable() : false;
  const maxPerItem = draftKey ? (await getAttachmentLimits(pool)).maxPerItem : 0;

  try {
    return await inTransaction(pool, async (client): Promise<CreateSolutionResult> => {
      // §43.5: the daily cap's lock, ahead of every write and of the audit chain's lock.
      if (bound.userIds.length > 0) await lockMentionSaver(client, author.userId);
      const staged = draftKey ? await claimStagedAttachments(client, author, "solution", draftKey, { maxPerItem, requireClean }) : null;
      if (staged && staged.status !== "ok") return staged;
      const { rows: inserted } = await client.query<{ id: string }>(
        `insert into solutions (challenge_id, description, cost_vs_benefits, is_anonymous, author_id, mcp_client_name)
         values ($1, $2, $3, $4, $5, $6)
         returning id`,
        [challenge.id, bound.description, bound.costVsBenefits, validated.value.isAnonymous, author.userId, via?.clientName ?? null],
      );
      const id = inserted[0]!.id;
      // §43.4: one row per mentioned person; over a cap, the whole create rolls back.
      if (bound.userIds.length > 0) await syncMentionRows(client, id, author.userId, bound.userIds);
      await appendAudit(client, {
        actorUserId: author.userId,
        action: "solution.created",
        targetType: "solution",
        targetId: id,
        after: {
          challengeId: challenge.id,
          isAnonymous: validated.value.isAnonymous,
          ...(bound.userIds.length > 0 ? { mentions: bound.userIds } : {}),
          ...agentAuditFields(via),
        },
      });
      await insertCoAuthors(client, "solution", id, author.userId, coAuthorIds);
      // §23.2 / §39.9: solution_proposed for every member (none while anonymous).
      await awardItemCreated(client, "solution", { id, authorIds: [author.userId, ...coAuthorIds], isAnonymous: validated.value.isAnonymous });
      if (draftKey && staged) await bindStagedAttachments(client, author, "solution", id, draftKey, staged.ids);
      // §43.4: the check — a `proposed` solution settles the mentioned people who can already see it
      // (its co-authors, in silence; its reviewers, with event 26 after the commit).
      const mentioned = await settlePendingMentions(client, id, mentions?.resolveRoles);
      const solutionRows = await fetchSolutionRows(client, challenge.id, author.userId);
      const row = solutionRows.find((s) => s.id === id)!;
      return {
        status: "ok",
        solution: toSolutionItem(row, author, { namespaceId: challenge.namespace_id, assigneeId: challenge.assignee_id, trashed: false }),
        mentioned,
      };
    });
  } catch (err) {
    if (err instanceof MentionCapError) return { status: "mention_cap", reason: err.reason };
    throw err;
  }
}

// ── Status transitions: admin override + committee/assignee enforced (§7.2/§8.2, invariant 6) ─

export type SetChallengeStatusResult =
  /** `opened`: the challenge's first entry into `valid` — its §34.5 opening (event 18). */
  | { status: "ok"; challenge: ChallengeDetail; changed: boolean; previousStatus: string; opened: boolean }
  | { status: "not_found" }
  | { status: "trashed" }
  | { status: "forbidden" }
  /** §39.5: a committee member asked to move a challenge they are an author of (→ 403). */
  | { status: "own_item" }
  | { status: "illegal_transition" }
  | { status: "invalid_status" }
  | { status: "external_no_author" }
  /** §42.2: `duplicate` is set only by Mark as duplicate, never by a transition (→ 422). */
  | { status: "use_mark_duplicate" };

/** The actual mutation + audit, shared by the full (`setChallengeStatus`) and lean
 *  (`setChallengeStatusLean`, used by bulk actions) variants — a no-op when the status is
 *  unchanged. `mode` records whether this was an admin free-set (`override: true`) or a
 *  committee/assignee enforced transition (`override: false`) in the audit trail (§7.2). Returns
 *  true when the transition was the challenge's first entry into `valid` (§34.5 opening). */
async function applyChallengeStatusChange(
  client: PoolClient,
  actor: Viewer,
  current: { id: string; status: string },
  newStatus: string,
  mode: TransitionMode,
): Promise<boolean> {
  if (current.status === newStatus) return false;
  // §13.2: a move out of valid/solved clears any Home pin first (same transaction, audited).
  await unpinOnStatusChange(client, actor.userId, current.id, newStatus);
  // §7.2: entering `solved` sets resolved_at; any transition out of `solved` clears it.
  const resolvedAtClause =
    newStatus === "solved" ? `, resolved_at = coalesce(resolved_at, now())` : current.status === "solved" ? `, resolved_at = null` : "";
  // §42.7: any transition out of `duplicate` clears the link and the note; the audit row's `before`
  // records which original it pointed to. Moved follows and copied marks stay where they are.
  let leftDuplicateOf: string | null | undefined;
  if (current.status === "duplicate") {
    const { rows } = await client.query<{ number: string | null }>(
      `select o.number::text from challenges c left join challenges o on o.id = c.duplicate_of_id where c.id = $1`,
      [current.id],
    );
    leftDuplicateOf = rows[0]?.number ? formatChallengeNumber(rows[0].number) : null;
  }
  const duplicateClause = current.status === "duplicate" ? `, duplicate_of_id = null, duplicate_note = null` : "";
  await client.query(`update challenges set status = $2, updated_at = now(), status_changed_at = now()${resolvedAtClause}${duplicateClause} where id = $1`, [
    current.id,
    newStatus,
  ]);
  // §12.4: stamp first_valid_at on the first `valid`, enqueue channel-webhook milestones.
  const opened = await onChallengeStatusChanged(client, current.id, newStatus);
  // §24.7/§24.8: an external challenge's first close queues the outcome mail and the erasure date.
  await onExternalChallengeClosed(client, current.id, newStatus);
  await appendAudit(client, {
    actorUserId: actor.userId,
    action: "challenge.status_changed",
    targetType: "challenge",
    targetId: current.id,
    before: leftDuplicateOf === undefined ? { status: current.status } : { status: current.status, duplicateOf: leftDuplicateOf },
    after: { status: newStatus, override: mode === "override" },
  });
  // §23.2: entering valid/solved awards its milestones (first entry only — the award key), whether
  // the move was enforced or an admin override.
  await writeLiveAwards(client, await challengeStatusAwards(client, current.id, newStatus));
  // §12.1 event 15: a `people` challenge leaving triage (or withdrawal) tells everyone on its list
  // who has not been told yet. A no-op for any other visibility or a status that still hides it.
  if (newStatus !== "awaiting_triage" && newStatus !== "withdrawn") await deliverShareNotifications(client, current.id, actor.userId);
  return opened;
}

async function loadChallengeForStatusChange(
  pool: Pool,
  actor: Viewer,
  number: string,
  newStatus: string,
): Promise<
  | { status: "ok"; current: { id: string; namespace_id: string; status: string }; mode: TransitionMode }
  | { status: "not_found" | "trashed" | "forbidden" | "own_item" | "illegal_transition" | "invalid_status" | "external_no_author" | "use_mark_duplicate" }
> {
  if (!isChallengeStatus(newStatus)) return { status: "invalid_status" };
  if (!isEntityNumber(number)) return { status: "not_found" };
  // §42.2: refused for every caller before anything is read — the status needs an original.
  if (!isSettableByTransition(newStatus)) return { status: "use_mark_duplicate" };
  const { rows } = await pool.query<ChallengeVisibilityColumns & { public_submission_id: string | null }>(
    `select ${CHALLENGE_VIS_COLS}, c.public_submission_id from challenges c where c.number = $1`,
    [number],
  );
  const current = rows[0];
  // §2.4: a challenge the actor cannot see is "not found", never "forbidden".
  if (!current || !isChallengeRowVisible(actor, current)) return { status: "not_found" };
  if (current.trashed) return { status: "trashed" }; // §10.4: read-only until restored
  // §24.6: an outside submission has no author who could improve it — refused for every role.
  // Checked after the role gate, so it tells nobody without review rights anything.
  const roles = reviewRoles(actor, current.namespace_id, current.assignee_id, current.author_ids);
  const permitted = actor.roles.isNamespaceAdmin(current.namespace_id) || isReviewEnforcer(roles);
  if (permitted && current.public_submission_id !== null && current.status !== newStatus && isStatusRefusedForExternal(newStatus)) {
    return { status: "external_no_author" };
  }
  const decision = decideTransition({
    from: current.status,
    to: newStatus,
    isAdmin: actor.roles.isNamespaceAdmin(current.namespace_id),
    isEnforcer: isReviewEnforcer(roles),
    isLegalArrow: isChallengeEnforcedTransition(current.status as ChallengeStatus, newStatus),
    // §39.5: a committee member never moves a challenge they are an author of.
    barredAsAuthor: isBarredAsAuthor(roles),
  });
  if (!decision.allowed) return { status: decision.reason };
  return { status: "ok", current, mode: decision.mode };
}

export async function setChallengeStatus(
  pool: Pool,
  actor: Viewer,
  number: string,
  newStatus: string,
): Promise<SetChallengeStatusResult> {
  const loaded = await loadChallengeForStatusChange(pool, actor, number, newStatus);
  if (loaded.status !== "ok") return loaded;
  const { current, mode } = loaded;

  return inTransaction(pool, async (client) => {
    const opened = await applyChallengeStatusChange(client, actor, current, newStatus, mode);
    const { rows: full } = await client.query<ChallengeRow>(`${CHALLENGE_SELECT.replaceAll("$viewer", "$2")} where c.id = $1`, [
      current.id,
      actor.userId,
    ]);
    const row = full[0]!;
    const ctx = solutionParentContext(row);
    const solutionRows = await fetchSolutionRows(client, row.id, actor.userId);
    const solutions = solutionRows.filter((s) => isSolutionListed(actor, ctx, s)).map((s) => toSolutionItem(s, actor, ctx));
    return {
      status: "ok",
      challenge: toDetail(row, actor, solutions),
      changed: current.status !== newStatus,
      previousStatus: current.status,
      opened,
    };
  });
}

export type SetChallengeStatusLeanResult =
  | { status: "ok"; changed: boolean; previousStatus: string; challengeId: string; opened: boolean }
  | { status: "not_found" }
  | { status: "trashed" }
  | { status: "forbidden" }
  | { status: "own_item" }
  | { status: "illegal_transition" }
  | { status: "invalid_status" }
  | { status: "external_no_author" }
  | { status: "use_mark_duplicate" };

/** Same auth/audit semantics as `setChallengeStatus`, without the full challenge+solutions
 *  re-fetch — for bulk admin actions (§14.1) that only need the outcome, not the detail
 *  payload, and would otherwise pay for N unused `CHALLENGE_SELECT` joins. */
export async function setChallengeStatusLean(pool: Pool, actor: Viewer, number: string, newStatus: string): Promise<SetChallengeStatusLeanResult> {
  const loaded = await loadChallengeForStatusChange(pool, actor, number, newStatus);
  if (loaded.status !== "ok") return loaded;
  const { current, mode } = loaded;

  return inTransaction(pool, async (client) => {
    const opened = await applyChallengeStatusChange(client, actor, current, newStatus, mode);
    return { status: "ok", changed: current.status !== newStatus, previousStatus: current.status, challengeId: current.id, opened };
  });
}

export type SetSolutionStatusResult =
  | {
      status: "ok";
      solution: SolutionListItem;
      changed: boolean;
      previousStatus: string;
      /** Present only when this transition triggered the §8.3 auto-close cascade. */
      autoClose?: { challengeId: string; challengeNumber: string; challengeTitle: string; notSelectedAuthorIds: string[]; solutionIds: string[] };
      /** §40.5: the invitations this move paid off — the solution's own, and any sibling the §8.3
       *  auto-close took out of `proposed`. Event 23 goes out after the commit. */
      payoffs: InvitationPayoff[];
      /** §43.4: the mentions this move settled — everyone still pending once the solution is open
       *  to all who can see the challenge. Event 26 goes out after the commit. */
      mentioned: SettledMention[];
      /** §48.9: this move entered `implemented` and the solution is asked for its impact — once
       *  ever. Event 31 goes out after the commit. */
      askImpact: boolean;
    }
  | { status: "not_found" }
  | { status: "trashed" }
  | { status: "forbidden" }
  /** §39.5: a committee member asked to move a solution they are an author of (→ 403). */
  | { status: "own_item" }
  | { status: "illegal_transition" }
  | { status: "invalid_status" }
  | { status: "blocked_single_winner" }
  /** §46.8: a base status the caller sent is no longer current (→ 409 `stale_status`). */
  | { status: "stale" };

/** §46.8: the two statuses the mover's page showed — the implementation board always sends both,
 *  the detail page neither. A field left undefined is not compared. */
export interface SolutionStatusBase {
  status?: string;
  challengeStatus?: string;
}

/** Thrown from inside the transaction when the DB's solutions_single_winner_idx (not
 *  just the application pre-check) catches a concurrent race on the §8.3 gate. */
class SingleWinnerRaceError extends Error {}

/** `resolveRoles` (§43.4): lets the mention check tell which pending people can already see a
 *  solution an override has moved back to `proposed`; every other target status needs none. */
/**
 * §46.8 One transaction: the solution and its challenge are found by number, then — inside the
 * transaction — the challenge's row is locked FOR UPDATE first and the solution's second (the order
 * every transaction that holds both takes: the §10.3 delete, the trash purge, the author's withdraw,
 * a hype on a solution), and everything those rows decide is read again under the lock: visibility
 * (404), the trash (409), the review roles (403), the base statuses (409 `stale`), the arrow (422)
 * and the single-winner gate (409). Two people who confirm at the same moment cannot both land, and
 * every audit row's `before` is the status it replaced. A move into `implemented` locks the
 * siblings it closes after both rows, in id order.
 */
export async function setSolutionStatus(
  pool: Pool,
  actor: Viewer,
  number: string,
  newStatus: string,
  resolveRoles?: ResolveAssigneeRoles,
  base?: SolutionStatusBase,
): Promise<SetSolutionStatusResult> {
  if (!isSolutionStatus(newStatus)) return { status: "invalid_status" };
  if (!isEntityNumber(number)) return { status: "not_found" };

  // The first read decides nothing but which rows to lock.
  const { rows: idRows } = await pool.query<{ id: string; challenge_id: string }>(`select s.id, s.challenge_id from solutions s where s.number = $1`, [number]);
  const target = idRows[0];
  if (!target) return { status: "not_found" };

  try {
    return await inTransaction(pool, async (client): Promise<SetSolutionStatusResult> => {
      await client.query(`select 1 from challenges where id = $1 for update`, [target.challenge_id]);
      await client.query(`select 1 from solutions where id = $1 for update`, [target.id]);
      const { rows } = await client.query<SolutionVisibilityColumns & { id: string; challenge_id: string; challenge_number: string; challenge_title: string }>(
        `select s.id, s.challenge_id, ${SOLUTION_VISIBILITY_SELECT}, c.number::text as challenge_number, c.title as challenge_title
           from solutions s
           join challenges c on c.id = s.challenge_id
          where s.id = $1`,
        [target.id],
      );
      const current = rows[0];
      if (!current || !isSolutionRowVisible(actor, current)) return { status: "not_found" };
      if (isRowTrashed(current)) return { status: "trashed" }; // §10.4
      // Enforcer of a solution = committee of the parent's namespace who is not an author of this
      // solution (§39.5 — being on the parent challenge's team does not bar them), or the parent
      // challenge's assignee (§8.2). Admins free-set (override); anyone else is refused.
      const roles = reviewRoles(actor, current.namespace_id, current.assignee_id, current.author_ids);
      const decision = decideTransition({
        from: current.status,
        to: newStatus,
        isAdmin: actor.roles.isNamespaceAdmin(current.namespace_id),
        isEnforcer: isReviewEnforcer(roles),
        isLegalArrow: isSolutionEnforcedTransition(current.status as SolutionStatus, newStatus),
        barredAsAuthor: isBarredAsAuthor(roles),
      });
      // §46.8 order of checks: the 403s, then the stale 409, then the 422 of an illegal arrow — so the
      // base fields tell nobody a status they could not already read.
      if (!decision.allowed && decision.reason !== "illegal_transition") return { status: decision.reason };
      const stale =
        base !== undefined &&
        ((base.status !== undefined && base.status !== current.status) ||
          (base.challengeStatus !== undefined && base.challengeStatus !== current.challenge_status));
      if (stale) return { status: "stale" };
      if (!decision.allowed) return { status: decision.reason };
      const mode = decision.mode;

      // §10.4: trashed siblings count too — a trashed solution past `valid` still holds the §8.3
      // single-winner slot, which is what makes its restore safe. `author_ids`: each sibling's team,
      // all told when it is closed as not_selected (§12.1 event 8, §39.8). A move into `implemented`
      // locks the siblings it closes, in id order, after the challenge and the solution (§46.8).
      const lockSiblings = newStatus === "implemented" && current.status !== newStatus;
      const { rows: siblingRows } = await client.query<{ id: string; status: string; author_ids: string[]; trashed: boolean }>(
        `select s.id, s.status, ${solutionAuthorIdsSql("s")} as author_ids, s.trashed_at is not null as trashed
           from solutions s where s.challenge_id = $1 and s.id <> $2
          order by s.id${lockSiblings ? " for update" : ""}`,
        [current.challenge_id, current.id],
      );

      if (newStatus === "accepted_internally" && current.status !== newStatus) {
        const blocked = blocksAcceptedInternally(siblingRows.map((s) => s.status as SolutionStatus));
        if (blocked) return { status: "blocked_single_winner" };
      }

      let autoClose: { challengeId: string; challengeNumber: string; challengeTitle: string; notSelectedAuthorIds: string[]; solutionIds: string[] } | undefined;
      const payoffs: InvitationPayoff[] = [];

      if (current.status !== newStatus) {
        try {
          await client.query(`update solutions set status = $2, updated_at = now(), status_changed_at = now() where id = $1`, [current.id, newStatus]);
        } catch (err) {
          const pgErr = err as { code?: string; constraint?: string };
          if (pgErr.code === "23505" && pgErr.constraint === "solutions_single_winner_idx") {
            throw new SingleWinnerRaceError();
          }
          throw err;
        }
        await appendAudit(client, {
          actorUserId: actor.userId,
          action: "solution.status_changed",
          targetType: "solution",
          targetId: current.id,
          before: { status: current.status },
          after: { status: newStatus, override: mode === "override" },
        });
        // §23.2: the solution's own milestone; the §8.3 auto-close adds the challenge's below, and
        // all of them are written together (one event 13 row per transaction).
        const awards = await solutionStatusAwards(client, current.id, newStatus);
        // §40.5: a solution leaving `proposed` pays off the invitations it answers — its awards join
        // the batch below.
        const payOff = async (solutionId: string) => {
          const outcome = await recordInvitationPayoffs(client, solutionId);
          payoffs.push(...outcome.payoffs);
          awards.push(...outcome.awards);
        };
        if (current.status === "proposed") await payOff(current.id);

        if (newStatus === "implemented") {
          // §8.3 auto-close cascade: the parent challenge becomes solved, and every other
          // non-terminal sibling becomes not_selected — triggered by the cascade, not a
          // direct admin action on those rows, so audited with a distinct trigger tag.
          await client.query(
            `update challenges set status = 'solved', resolved_at = coalesce(resolved_at, now()), updated_at = now(), status_changed_at = now() where id = $1`,
            [current.challenge_id],
          );
          await onExternalChallengeClosed(client, current.challenge_id, "solved"); // §24.7
          // Invariant 6: audited `from → to` like every transition. The cascade is part of the
          // actor's one action, so it carries that action's mode: an admin override that set
          // `implemented` makes the cascade rows overrides too; an enforced move does not.
          await appendAudit(client, {
            actorUserId: actor.userId,
            action: "challenge.status_changed",
            targetType: "challenge",
            targetId: current.challenge_id,
            before: { status: current.challenge_status },
            after: { status: "solved", override: mode === "override", trigger: "auto_close", solutionId: current.id },
          });

          const toClose = siblingsToAutoClose(
            [...siblingRows.map((s) => ({ id: s.id, status: s.status as SolutionStatus })), { id: current.id, status: "implemented" }],
            current.id,
          );
          for (const siblingId of toClose) {
            const before = siblingRows.find((s) => s.id === siblingId)!.status;
            await client.query(`update solutions set status = 'not_selected', updated_at = now(), status_changed_at = now() where id = $1`, [siblingId]);
            await appendAudit(client, {
              actorUserId: actor.userId,
              action: "solution.status_changed",
              targetType: "solution",
              targetId: siblingId,
              before: { status: before },
              after: { status: "not_selected", override: mode === "override", trigger: "auto_close", implementedSolutionId: current.id },
            });
            // §40.5: a sibling closed straight out of `proposed` was still proposed — it pays off too.
            if (before === "proposed") await payOff(siblingId);
          }
          // §10.4: a trashed sibling is closed like any other (its restore then matches §8.3), but
          // nobody is told about it — a trashed item sends no notification.
          const notifiable = toClose.filter((id) => !siblingRows.find((s) => s.id === id)!.trashed);
          autoClose = {
            challengeId: current.challenge_id,
            challengeNumber: current.challenge_number,
            challengeTitle: current.challenge_title,
            notSelectedAuthorIds: notifiable.flatMap((id) => siblingRows.find((s) => s.id === id)!.author_ids),
            // §12.1 event 8: "followers of the challenge AND its solutions" — the implemented
            // solution plus every sibling just closed as not_selected.
            solutionIds: [current.id, ...notifiable],
          };
          // §12.4: solution.implemented, then challenge.solved (when the parent really transitioned).
          await onSolutionImplemented(client, current.id, current.challenge_id, current.challenge_status === "solved");
          awards.push(...(await challengeStatusAwards(client, current.challenge_id, "solved")));
        }
        await writeLiveAwards(client, awards);
      }
      // §43.4: every status change runs the check on the solution that moved. A sibling the §8.3
      // auto-close just closed as not_selected is closed, so it settles nobody.
      const mentioned = current.status !== newStatus ? await settlePendingMentions(client, current.id, resolveRoles) : [];
      // §48.9 event 31: an entry into `implemented` asks for the impact once per solution — only
      // while impact tracking is on and nothing is recorded. The stamp is what makes it once.
      let askImpact = false;
      if (newStatus === "implemented" && current.status !== newStatus) {
        const asked = await client.query(
          `update solutions s set impact_asked_at = now()
            where s.id = $1 and s.impact_asked_at is null
              and not exists (select 1 from solution_impacts si where si.solution_id = s.id)
              and coalesce((select ps.value from platform_settings ps where ps.key = 'impact_enabled'), 'true'::jsonb) <> 'false'::jsonb`,
          [current.id],
        );
        askImpact = (asked.rowCount ?? 0) > 0;
      }
      const solutionRows = await fetchSolutionRows(client, current.challenge_id, actor.userId);
      const row = solutionRows.find((s) => s.id === current.id)!;
      return {
        status: "ok",
        solution: toSolutionItem(row, actor, { namespaceId: current.namespace_id, assigneeId: current.assignee_id, trashed: false }),
        changed: current.status !== newStatus,
        previousStatus: current.status,
        autoClose,
        payoffs,
        mentioned,
        askImpact,
      };
    });
  } catch (err) {
    if (err instanceof SingleWinnerRaceError) return { status: "blocked_single_winner" };
    throw err;
  }
}

// ── Likes (minimal slice pulled forward from Phase 3) ───────────────────────────────────

export type ToggleLikeResult = { status: "ok"; liked: boolean; count: number } | { status: "not_found" } | { status: "trashed" } | { status: "frozen" };

/** §8.3: a solved challenge freezes likes on itself and its solutions — neither a like nor an
 *  unlike lands. Reads the parent challenge's status under FOR SHARE so a concurrent auto-close
 *  (which updates the challenge row) cannot slip in between this check and the caller's write.
 *  Shared by the POST toggle and the DELETE unlike; call inside the write transaction. */
export async function lockLikeParent(
  client: PoolClient,
  parentType: "challenge" | "solution",
  parentId: string,
): Promise<"open" | "frozen" | "not_found"> {
  const { rows } = await client.query<{ status: string }>(
    parentType === "challenge"
      ? `select c.status from challenges c where c.id = $1 for share`
      : `select c.status from solutions s join challenges c on c.id = s.challenge_id where s.id = $1 for share of c`,
    [parentId],
  );
  if (!rows[0]) return "not_found";
  return areLikesFrozen(rows[0].status as ChallengeStatus) ? "frozen" : "open";
}

export async function toggleLike(
  pool: Pool,
  viewer: Viewer,
  parentType: "challenge" | "solution",
  parentId: string,
): Promise<ToggleLikeResult> {
  const access = await getParentAccess(pool, viewer, parentType, parentId);
  if (access !== "live") return { status: access };

  return inTransaction(pool, async (client) => {
    const gate = await lockLikeParent(client, parentType, parentId);
    if (gate !== "open") return { status: gate };

    const { rows: existing } = await client.query(
      `select 1 from likes where user_id = $1 and parent_type = $2 and parent_id = $3`,
      [viewer.userId, parentType, parentId],
    );
    let liked: boolean;
    if (existing.length > 0) {
      await client.query(`delete from likes where user_id = $1 and parent_type = $2 and parent_id = $3`, [
        viewer.userId,
        parentType,
        parentId,
      ]);
      await appendAudit(client, {
        actorUserId: viewer.userId,
        action: "like.removed",
        targetType: parentType,
        targetId: parentId,
      });
      liked = false;
    } else {
      await client.query(`insert into likes (user_id, parent_type, parent_id) values ($1, $2, $3)`, [
        viewer.userId,
        parentType,
        parentId,
      ]);
      await appendAudit(client, {
        actorUserId: viewer.userId,
        action: "like.added",
        targetType: parentType,
        targetId: parentId,
      });
      await awardLikeReceived(client, parentType, parentId, viewer.userId); // §23.2
      liked = true;
    }
    const { rows: countRows } = await client.query<{ count: string }>(
      `select count(*)::text as count from likes where parent_type = $1 and parent_id = $2`,
      [parentType, parentId],
    );
    return { status: "ok", liked, count: Number(countRows[0]!.count) };
  });
}

/** What a viewer may do with a challenge/solution parent: `live` (visible, writable per the
 *  caller's own rules), `trashed` (in the trash, or under a trashed challenge — reached only by a
 *  platform admin, who may read it but not write to it, §10.4) or `not_found` (missing or
 *  invisible — the two are never told apart, invariant 2). */
export type ParentAccess = "live" | "trashed" | "not_found";

/** Exported for reuse by the comments/follows/likes/attachments stores and the notification
 *  fan-out — any parent-scoped feature needs the same §4.3 gate. Writes require `live`. */
export async function getParentAccess(
  db: Pool | PoolClient,
  viewer: Viewer,
  parentType: "challenge" | "solution",
  parentId: string,
): Promise<ParentAccess> {
  return parentAccessFor(viewer, await loadParentVisibility(db, parentType, parentId));
}

/** A parent's §4.3 visibility columns, read once so many viewers can be checked against it —
 *  the notification fan-out checks every recipient of an event against the same item. */
export type ParentVisibility =
  | { parentType: "challenge"; row: ChallengeVisibilityColumns }
  | { parentType: "solution"; row: SolutionVisibilityColumns };

/** The parent's visibility columns, or null when it does not exist. */
export async function loadParentVisibility(
  db: Pool | PoolClient,
  parentType: "challenge" | "solution",
  parentId: string,
): Promise<ParentVisibility | null> {
  if (!isUuid(parentId)) return null;
  if (parentType === "challenge") {
    const { rows } = await db.query<ChallengeVisibilityColumns>(`select ${CHALLENGE_VIS_COLS} from challenges c where c.id = $1`, [parentId]);
    return rows[0] ? { parentType, row: rows[0] } : null;
  }
  const { rows } = await db.query<SolutionVisibilityColumns>(
    `select ${SOLUTION_VISIBILITY_SELECT}
       from solutions s
       join challenges c on c.id = s.challenge_id
      where s.id = $1`,
    [parentId],
  );
  return rows[0] ? { parentType, row: rows[0] } : null;
}

/** getParentAccess's verdict for a parent already loaded by loadParentVisibility (null = missing). */
export function parentAccessFor(viewer: Viewer, parent: ParentVisibility | null): ParentAccess {
  if (!parent) return "not_found";
  const visible = parent.parentType === "challenge" ? isChallengeRowVisible(viewer, parent.row) : isSolutionRowVisible(viewer, parent.row);
  if (!visible) return "not_found";
  return isRowTrashed(parent.row) ? "trashed" : "live";
}

/** The read gate: true when the viewer may SEE the parent — a platform admin sees a trashed one
 *  (the read-only trashed view and its attachments, §10.4). Writes use getParentAccess. */
export async function isParentVisible(pool: Pool, viewer: Viewer, parentType: "challenge" | "solution", parentId: string): Promise<boolean> {
  return (await getParentAccess(pool, viewer, parentType, parentId)) !== "not_found";
}

/** The namespace a challenge or solution belongs to (via its parent challenge for
 *  solutions) — used by comments/follows moderation checks (isNamespaceAdmin). Null when
 *  the parent doesn't exist. */
export async function getParentNamespaceId(
  pool: Pool | PoolClient,
  parentType: "challenge" | "solution",
  parentId: string,
): Promise<string | null> {
  if (parentType === "challenge") {
    const { rows } = await pool.query<{ namespace_id: string }>(`select namespace_id from challenges where id = $1`, [
      parentId,
    ]);
    return rows[0]?.namespace_id ?? null;
  }
  const { rows } = await pool.query<{ namespace_id: string }>(
    `select c.namespace_id from solutions s join challenges c on c.id = s.challenge_id where s.id = $1`,
    [parentId],
  );
  return rows[0]?.namespace_id ?? null;
}

/** The id of the challenge or solution with this number, when the viewer can see it (§4.3 and, on
 *  an agent's viewer, §25.5) — else null, whether missing or hidden (no existence oracle). */
export async function resolveVisibleParent(pool: Pool, viewer: Viewer, parentType: "challenge" | "solution", number: string): Promise<string | null> {
  if (!isEntityNumber(number)) return null;
  const { rows } = await pool.query<{ id: string }>(
    parentType === "challenge" ? `select id from challenges where number = $1` : `select id from solutions where number = $1`,
    [number],
  );
  const id = rows[0]?.id;
  if (!id || !(await isParentVisible(pool, viewer, parentType, id))) return null;
  return id;
}

export interface OwnSolutionItem {
  number: string;
  status: SolutionStatus;
  challengeNumber: string;
  challengeTitle: string;
  createdAt: string;
  canEdit: boolean;
  canResubmit: boolean;
}

/** §25.6 list_my_items: the viewer's own solutions — every one they are a member of the team of
 *  (§39.10) — newest first, whose parent challenge they can
 *  still see (the same §4.3 predicate; §25.5 on an agent's viewer) — never one in the trash
 *  (§10.4), whether through its challenge or trashed on its own: the trash does not exist to an
 *  agent, the author's own items included. */
export async function listOwnSolutions(pool: Pool, viewer: Viewer, limit = 100): Promise<OwnSolutionItem[]> {
  const params: unknown[] = [viewer.userId];
  const push = (v: unknown): string => {
    params.push(v);
    return `$${params.length}`;
  };
  const conditions = [isSolutionMemberSql("s", "$1"), `s.trashed_at is null`];
  pushChallengeVisibilityConditions(viewer, push, conditions);
  const { rows } = await pool.query<{ number: string; status: string; challenge_number: string; challenge_title: string; created_at: Date }>(
    `select s.number::text, s.status, c.number::text as challenge_number, c.title as challenge_title, s.created_at
       from solutions s join challenges c on c.id = s.challenge_id
      where ${conditions.join(" and ")}
      order by s.created_at desc limit ${limit}`,
    params,
  );
  return rows.map((r) => {
    const status = r.status as SolutionStatus;
    return {
      number: formatSolutionNumber(r.number),
      status,
      challengeNumber: formatChallengeNumber(r.challenge_number),
      challengeTitle: r.challenge_title,
      createdAt: r.created_at.toISOString(),
      canEdit: canAuthorEditSolution(status),
      canResubmit: canAuthorResubmit(status),
    };
  });
}

// ── Assignment (§7.3) ────────────────────────────────────────────────────────────────────

export type AssignResult =
  | { status: "ok"; challenge: ChallengeDetail; assigned: boolean; previousAssigneeId: string | null }
  | { status: "not_found" }
  | { status: "trashed" }
  | { status: "forbidden" }
  | { status: "unknown_user" }
  | { status: "assignee_cannot_see" }
  | { status: "terminal_status" };

/** Resolves an arbitrary user's RoleSet from SCIM-synced membership (invariant 1) — injected (the
 *  routes pass `resolveRolesForUser`) so this module does not pull in the session layer. */
export type ResolveAssigneeRoles = (userId: string) => Promise<RoleSet>;

/** §7.3: the challenge whose assignee picker is searching, as the §4.3 visibility input the
 *  candidate filter needs — or null when it does not exist, the CALLER cannot see it (§2.4), or the
 *  caller is not an admin of its namespace. The filtered result reveals who holds membership and
 *  admin roles there, so only those who may assign (the assign endpoint's own gate) get it. */
export async function getAssignmentAudience(pool: Pool, viewer: Viewer, number: string): Promise<ChallengeVisibilityInput | null> {
  if (!isEntityNumber(number)) return null;
  const { rows } = await pool.query<ChallengeVisibilityColumns>(`select ${CHALLENGE_VIS_COLS} from challenges c where c.number = $1`, [number]);
  const row = rows[0];
  // §10.4: a trashed challenge takes no assignee, so its picker offers nobody.
  if (!row || row.trashed || !isChallengeRowVisible(viewer, row) || !viewer.roles.isNamespaceAdmin(row.namespace_id)) return null;
  return challengeVisibilityInput(row);
}

/** Exported for the GDPR erasure hand-over (§3), whose every move is an ordinary §7.3 change. */
export async function applyChallengeAssigneeChange(
  client: PoolClient,
  admin: Pick<Viewer, "userId">,
  current: { id: string; assignee_id: string | null },
  assigneeUserId: string | null,
): Promise<void> {
  await client.query(`update challenges set assignee_id = $2, updated_at = now() where id = $1`, [current.id, assigneeUserId]);
  await appendAudit(client, {
    actorUserId: admin.userId,
    action: assigneeUserId ? "challenge.assigned" : "challenge.unassigned",
    targetType: "challenge",
    targetId: current.id,
    before: { assigneeId: current.assignee_id },
    after: { assigneeId: assigneeUserId },
  });
  if (assigneeUserId) {
    // §12.3: an assignee is auto-followed to their challenge (they may unfollow later).
    await client.query(`insert into follows (user_id, parent_type, parent_id) values ($1, 'challenge', $2) on conflict do nothing`, [assigneeUserId, current.id]);
  }
}

async function loadChallengeForAssignment(
  pool: Pool,
  admin: Viewer,
  number: string,
  assigneeUserId: string | null,
  resolveRoles: ResolveAssigneeRoles,
): Promise<
  | { status: "ok"; current: { id: string; namespace_id: string; status: string; assignee_id: string | null }; addToAccessList: boolean }
  | { status: "not_found" | "trashed" | "forbidden" | "terminal_status" | "unknown_user" | "assignee_cannot_see" }
> {
  if (!isEntityNumber(number)) return { status: "not_found" };
  const { rows } = await pool.query<ChallengeVisibilityColumns>(`select ${CHALLENGE_VIS_COLS} from challenges c where c.number = $1`, [number]);
  const current = rows[0];
  if (!current || !isChallengeRowVisible(admin, current)) return { status: "not_found" };
  if (current.trashed) return { status: "trashed" }; // §10.4
  if (!admin.roles.isNamespaceAdmin(current.namespace_id)) return { status: "forbidden" };
  if (!canAssignAtStatus(current.status as ChallengeStatus)) return { status: "terminal_status" };

  if (assigneeUserId !== null) {
    const { rows: userRows } = await pool.query<{ id: string }>(`select id from users where id = $1 and active = true`, [
      assigneeUserId,
    ]);
    if (!userRows[0]) return { status: "unknown_user" };
    // §7.3: the assignee must be able to see the challenge — checked at assignment time only,
    // with their roles resolved from SCIM-synced membership exactly as the §3 hand-over does.
    // §45.3: judged without the innovation board exemption, like the picker (its SQL twin), so a
    // refused or accepted assignment in triage never tells a namespace admin who is on the board.
    if (!isChallengeRowVisible({ userId: assigneeUserId, roles: withoutInnovationBoard(await resolveRoles(assigneeUserId)) }, current)) {
      // A `people` challenge past triage relaxes the gate instead: the assignment puts them on
      // its access list. In triage the ordinary gate holds (only its namespace's admins).
      if (isPeopleAutoAddable(current)) return { status: "ok", current, addToAccessList: true };
      return { status: "assignee_cannot_see" };
    }
  }
  return { status: "ok", current, addToAccessList: false };
}

/** §7.3: whether assigning someone who cannot yet see this challenge adds them to its list. */
function isPeopleAutoAddable(row: { visibility: ChallengeVisibility; status: string }): boolean {
  return row.visibility === "people" && row.status !== "awaiting_triage" && row.status !== "withdrawn";
}

/** `assigneeUserId: null` unassigns. Assignment is possible from awaiting_triage onward and
 *  blocked on terminal statuses (§7.3). Granted by a namespace/platform admin. */
export async function setChallengeAssignee(
  pool: Pool,
  admin: Viewer,
  number: string,
  assigneeUserId: string | null,
  resolveRoles: ResolveAssigneeRoles,
): Promise<AssignResult> {
  const loaded = await loadChallengeForAssignment(pool, admin, number, assigneeUserId, resolveRoles);
  if (loaded.status !== "ok") return loaded;
  const { current } = loaded;

  return inTransaction(pool, async (client) => {
    if (loaded.addToAccessList && assigneeUserId) await addAccessForAssignment(client, { challengeId: current.id, userId: assigneeUserId, actorId: admin.userId });
    await applyChallengeAssigneeChange(client, admin, current, assigneeUserId);
    const { rows: full } = await client.query<ChallengeRow>(`${CHALLENGE_SELECT.replaceAll("$viewer", "$2")} where c.id = $1`, [
      current.id,
      admin.userId,
    ]);
    const row = full[0]!;
    const ctx = solutionParentContext(row);
    const solutionRows = await fetchSolutionRows(client, row.id, admin.userId);
    const solutions = solutionRows.filter((s) => isSolutionListed(admin, ctx, s)).map((s) => toSolutionItem(s, admin, ctx));
    return { status: "ok", challenge: toDetail(row, admin, solutions), assigned: assigneeUserId !== null, previousAssigneeId: current.assignee_id };
  });
}

export type AssignLeanResult =
  | { status: "ok"; assigned: boolean }
  | { status: "not_found" }
  | { status: "trashed" }
  | { status: "forbidden" }
  | { status: "unknown_user" }
  | { status: "assignee_cannot_see" }
  | { status: "terminal_status" };

/** Same auth/audit semantics as `setChallengeAssignee`, without the full challenge+solutions
 *  re-fetch — for bulk admin actions (§14.1). */
export async function setChallengeAssigneeLean(
  pool: Pool,
  admin: Viewer,
  number: string,
  assigneeUserId: string | null,
  resolveRoles: ResolveAssigneeRoles,
): Promise<AssignLeanResult> {
  const loaded = await loadChallengeForAssignment(pool, admin, number, assigneeUserId, resolveRoles);
  if (loaded.status !== "ok") return loaded;
  const { current } = loaded;

  return inTransaction(pool, async (client) => {
    if (loaded.addToAccessList && assigneeUserId) await addAccessForAssignment(client, { challengeId: current.id, userId: assigneeUserId, actorId: admin.userId });
    await applyChallengeAssigneeChange(client, admin, current, assigneeUserId);
    return { status: "ok", assigned: assigneeUserId !== null };
  });
}

// ── Visibility change (§4.3, §14.2 moderation) ────────────────────────────────────────────

export type SetVisibilityResult =
  /** `previousVisibility`: set when the visibility actually changed — the §34.5 "widened" trigger
   *  compares who could see the challenge before with who can now. */
  | { status: "ok"; challenge: ChallengeDetail; previousVisibility?: ChallengeVisibility }
  | { status: "not_found" }
  | { status: "trashed" }
  | { status: "forbidden" }
  | { status: "invalid" }
  /** §4.3 `people`: the access list is missing, empty, too long or malformed (→ 422). */
  | { status: "invalid_access"; error: string };

/** §4.3: a challenge's visibility (org | namespace | people) is changeable after submission only by
 *  a namespace/platform admin, and every change is audited (§15 "visibility changes"). `people`
 *  takes the whole access list (`access`), which the same call also uses to edit the list of a
 *  challenge that stays `people`. Switching away from `people` clears the list, and the
 *  `visibility_changed` row records what was removed — user ids and a count of pending e-mails,
 *  never an address. */
export async function setChallengeVisibility(
  pool: Pool,
  admin: Viewer,
  number: string,
  visibility: string,
  accessRaw?: unknown,
): Promise<SetVisibilityResult> {
  if (!isChallengeVisibility(visibility)) return { status: "invalid" };
  const access = visibility === "people" ? parseAccessListInput(accessRaw) : null;
  if (access && !access.ok) return { status: "invalid_access", error: access.error };
  if (!isEntityNumber(number)) return { status: "not_found" };
  const { rows } = await pool.query<ChallengeVisibilityColumns>(`select ${CHALLENGE_VIS_COLS} from challenges c where c.number = $1`, [number]);
  const cur = rows[0];
  if (!cur || !isChallengeRowVisible(admin, cur)) return { status: "not_found" };
  if (cur.trashed) return { status: "trashed" }; // §10.4
  if (!admin.roles.isNamespaceAdmin(cur.namespace_id)) return { status: "forbidden" };
  if (cur.visibility === visibility && visibility !== "people") return { status: "ok", challenge: await reloadChallengeDetail(pool, admin, cur.id) };

  return inTransaction(pool, async (client): Promise<SetVisibilityResult> => {
    if (access?.ok) {
      const replaced = await replaceAccessList(client, { challengeId: cur.id, input: access.value, actorId: admin.userId, via: "editor" });
      if (replaced.status === "unknown_user") return { status: "invalid_access", error: "One of the people chosen is no longer an active user." };
    }
    if (cur.visibility !== visibility) {
      const removed = visibility === "people" ? null : await clearAccessList(client, cur.id);
      await client.query(`update challenges set visibility = $2, updated_at = now() where id = $1`, [cur.id, visibility]);
      await appendAudit(client, {
        actorUserId: admin.userId,
        action: "challenge.visibility_changed",
        targetType: "challenge",
        targetId: cur.id,
        before: { visibility: cur.visibility },
        after: removed && cur.visibility === "people" ? { visibility, removedAccess: removed } : { visibility },
      });
    }
    // §12.1 event 15 for whoever is newly on the list, if the challenge is past triage.
    if (visibility === "people") await deliverShareNotifications(client, cur.id, admin.userId);
    const challenge = await reloadChallengeDetail(client, admin, cur.id);
    return cur.visibility !== visibility ? { status: "ok", challenge, previousVisibility: cur.visibility } : { status: "ok", challenge };
  });
}

// ── Author edit / withdraw / resubmit (§10.1) ─────────────────────────────────────────────

/** Re-load the full detail payload for a viewer (the CHALLENGE_SELECT + visible-solutions
 *  build several write paths need after they mutate). */
export async function reloadChallengeDetail(db: Pool | PoolClient, viewer: Viewer, challengeId: string): Promise<ChallengeDetail> {
  const { rows } = await db.query<ChallengeRow>(`${CHALLENGE_SELECT.replaceAll("$viewer", "$2")} where c.id = $1`, [challengeId, viewer.userId]);
  const row = rows[0]!;
  return buildDetailWithAttachments(db, viewer, row);
}

/** Build the {before, after} field-level diff (§10.1) — only the columns that actually changed. */
function diffFields(pairs: { key: string; before: unknown; after: unknown }[]): { before: Record<string, unknown>; after: Record<string, unknown>; changed: boolean } {
  const before: Record<string, unknown> = {};
  const after: Record<string, unknown> = {};
  for (const p of pairs) {
    if (p.before !== p.after) {
      before[p.key] = p.before;
      after[p.key] = p.after;
    }
  }
  return { before, after, changed: Object.keys(after).length > 0 };
}

export type EditChallengeResult =
  | { status: "ok"; challenge: ChallengeDetail }
  | { status: "not_found" }
  | { status: "trashed" }
  | { status: "forbidden" }
  | { status: "not_editable" }
  /** §39.5: `baseEditedAt` no longer matches — someone saved since the editor loaded it (→ 409). */
  | { status: "stale" }
  | { status: "unknown_impact_area" }
  | { status: "inactive_impact_area" }
  /** §34.3: the chosen topics break a tagging rule (→ 422). */
  | { status: "invalid_topics"; problem: TopicSetProblem }
  /** §50.4: the chosen campaign is not open to this author, or the current one has closed (→ 422). */
  | { status: "invalid_campaign"; error: string }
  | { status: "invalid"; error: string };

/** §39.5: the stale-copy refusal when nothing changed — a no-op save from a stale copy is refused
 *  like any other, so the editor reloads before saving again. */
async function isStaleEdit(client: PoolClient, table: "challenges" | "solutions", id: string, baseEditedAt: string | null): Promise<boolean> {
  const { rows } = await client.query(`select 1 from ${table} where id = $1 and ${sameEditSql("edited_at", "$2")}`, [id, baseEditedAt]);
  return rows.length === 0;
}

/** Author content edit of a challenge (§10.1): allowed only by an author — any member of the team
 *  (§39.5) — within the edit window (awaiting_triage / needs_improvement), from a copy that is not
 *  stale (`baseEditedAt`, §39.5). Visibility, anonymity, and namespace are NOT
 *  editable here (§4.3/§9). Stamps `edited_at` and audits a field-level diff. `topicIds` (§34.3)
 *  replaces the challenge's topics when present; absent leaves them as they are. */
export async function editChallenge(
  pool: Pool,
  author: Viewer,
  number: string,
  input: {
    title: unknown;
    description: unknown;
    clientName: unknown;
    impactAreaId: string;
    topicIds?: string[];
    /** §41.2: the authors' estimate, already parsed — absent keeps the current one; null clears it. */
    affectedEstimate?: number | null;
    /** §50.4: the campaign, already shape-checked — absent keeps it; null clears it. */
    campaignId?: string | null;
    baseEditedAt: string | null;
  },
  via?: AgentSource,
): Promise<EditChallengeResult> {
  if (!isEntityNumber(number)) return { status: "not_found" };
  const { rows } = await pool.query<
    ChallengeVisibilityColumns & {
      impact_area_id: string;
      title: string;
      description: string;
      client_name: string | null;
      is_anonymous: boolean;
      affected_estimate: number | null;
      campaign_id: string | null;
      campaign_row: CampaignRowJson | null;
    }
  >(
    `select ${CHALLENGE_VIS_COLS}, c.impact_area_id, c.title, c.description, c.client_name, c.is_anonymous, c.affected_estimate,
            c.campaign_id, ${CAMPAIGN_ROW_SQL} as campaign_row
       from challenges c where c.number = $1`,
    [number],
  );
  const cur = rows[0];
  if (!cur || !isChallengeRowVisible(author, cur)) return { status: "not_found" };
  if (cur.trashed) return { status: "trashed" }; // §10.4
  if (!cur.author_ids.includes(author.userId)) return { status: "forbidden" };
  if (!canAuthorEditChallenge(cur.status as ChallengeStatus)) return { status: "not_editable" };

  const { rows: areaRows } = await pool.query<{ id: string; name: string; active: boolean }>(`select id, name, active from impact_areas where id = $1`, [input.impactAreaId]);
  const area = areaRows[0];
  if (!area) return { status: "unknown_impact_area" };
  if (!area.active) return { status: "inactive_impact_area" };

  const validated = validateChallengeFields({
    title: input.title,
    description: input.description,
    clientName: input.clientName,
    visibility: cur.visibility, // unchanged — §4.3 keeps visibility a namespace/platform-admin edit
    isAnonymous: cur.is_anonymous, // unchanged — anonymity is removed only via self-reveal (§9)
    impactAreaIsClient: area.name === "Client",
  });
  if (!validated.ok) return { status: "invalid", error: validated.error };

  // §41.2: absent keeps the authors' estimate; a value (or null) replaces it.
  const nextEstimate = input.affectedEstimate === undefined ? cur.affected_estimate : input.affectedEstimate;
  const diff = diffFields([
    { key: "title", before: cur.title, after: validated.value.title },
    { key: "description", before: cur.description, after: validated.value.description },
    { key: "clientName", before: cur.client_name, after: validated.value.clientName },
    { key: "impactAreaId", before: cur.impact_area_id, after: input.impactAreaId },
    { key: "affectedEstimate", before: cur.affected_estimate, after: nextEstimate },
  ]);

  // §34.3: topics are an editable field like impact area — the same rules as the admin's control.
  const currentTopics = input.topicIds ? await challengeTopicIds(pool, cur.id) : [];
  const topicCheck = input.topicIds ? await checkChallengeTopics(pool, input.topicIds, currentTopics) : null;
  if (topicCheck?.problem) return { status: "invalid_topics", problem: topicCheck.problem };
  const nextTopics = input.topicIds ?? currentTopics;
  const topicsChanged = input.topicIds !== undefined && !sameTopicSet(currentTopics, nextTopics);
  if (topicsChanged) {
    diff.before.topicIds = [...currentTopics].sort();
    diff.after.topicIds = [...nextTopics].sort();
  }

  // §50.4: the campaign, in the edit window — only while there is none, or it is still running and
  // the author can see it. An author who can no longer see it has no field: the save leaves it.
  let nextCampaign = cur.campaign_id;
  if (input.campaignId !== undefined && input.campaignId !== cur.campaign_id) {
    if (authorMayChangeCampaign(author, cur.campaign_row)) {
      if (input.campaignId !== null) {
        const refusal = await checkAuthorCampaign(pool, author, input.campaignId, cur.namespace_id);
        if (refusal) return { status: "invalid_campaign", error: refusal };
      }
      nextCampaign = input.campaignId;
    } else if (campaignRefFor(author, cur.campaign_row)?.state === "closed") {
      return { status: "invalid_campaign", error: CAMPAIGN_MESSAGES.closed };
    }
  }
  const campaignChanged = nextCampaign !== cur.campaign_id;
  if (campaignChanged) {
    diff.before.campaignId = cur.campaign_id;
    diff.after.campaignId = nextCampaign;
  }

  return inTransaction(pool, async (client): Promise<EditChallengeResult> => {
    if (diff.changed || topicsChanged || campaignChanged) {
      // §39.5: the stale-copy check and the write are one statement; a refusal writes nothing.
      const { rowCount } = await client.query(
        `update challenges set title = $2, description = $3, client_name = $4, impact_area_id = $5, affected_estimate = $7,
                campaign_id = $8, edited_at = now(), updated_at = now()
          where id = $1 and ${sameEditSql("edited_at", "$6")}`,
        [cur.id, validated.value.title, validated.value.description, validated.value.clientName, input.impactAreaId, input.baseEditedAt, nextEstimate, nextCampaign],
      );
      if (!rowCount) return { status: "stale" };
      if (topicsChanged && topicCheck) await writeChallengeTopics(client, cur.id, currentTopics, nextTopics, topicCheck.topics, author.userId);
      await appendAudit(client, {
        actorUserId: author.userId,
        action: "challenge.edited",
        targetType: "challenge",
        targetId: cur.id,
        before: diff.before,
        after: { ...diff.after, ...agentAuditFields(via) },
      });
    } else if (await isStaleEdit(client, "challenges", cur.id, input.baseEditedAt)) {
      return { status: "stale" };
    }
    return { status: "ok", challenge: await reloadChallengeDetail(client, author, cur.id) };
  });
}

/** True when two topic-id sets hold the same ids, in any order. */
function sameTopicSet(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}

export type EditSolutionResult =
  /** `mentioned`: §43.4 — the mentions the save settled, for event 26 after the commit. */
  | { status: "ok"; solution: SolutionListItem; mentioned: SettledMention[] }
  | { status: "not_found" }
  | { status: "trashed" }
  | { status: "forbidden" }
  | { status: "not_editable" }
  /** §39.5: `baseEditedAt` no longer matches (→ 409). */
  | { status: "stale" }
  /** §43.5: a newly mentioned person can't be mentioned here (→ 422). */
  | { status: "ineligible_mention" }
  /** §43.5: the new mentions break the per-solution or the daily cap (→ 409). */
  | { status: "mention_cap"; reason: "solution_cap" | "daily_cap" }
  | { status: "invalid"; error: string };

/** §43.11: an audited text carries a mention as `@[user:<id>]` — an id, never a name. */
function auditTextFields(fields: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, typeof value === "string" ? auditMentions(value) : value]));
}

/** Author content edit of a solution (§10.1) — any member of its team (§39.5), inside the edit
 *  window, from a copy that is not stale. `mentions` (§43.2) is the form's list; without one — an
 *  agent's edit — the solution's current mentions bind by their current names and nobody is added. */
export async function editSolution(
  pool: Pool,
  author: Viewer,
  number: string,
  input: { description: unknown; costVsBenefits: unknown; baseEditedAt: string | null; mentions?: SaveMentions },
  via?: AgentSource,
): Promise<EditSolutionResult> {
  if (!isEntityNumber(number)) return { status: "not_found" };
  const { rows } = await pool.query<SolutionVisibilityColumns & { id: string; challenge_id: string; description: string; cost_vs_benefits: string | null }>(
    `select s.id, s.challenge_id, ${SOLUTION_VISIBILITY_SELECT}, s.description, s.cost_vs_benefits
       from solutions s join challenges c on c.id = s.challenge_id where s.number = $1`,
    [number],
  );
  const cur = rows[0];
  if (!cur || !isSolutionRowVisible(author, cur)) return { status: "not_found" };
  if (isRowTrashed(cur)) return { status: "trashed" }; // §10.4
  if (!cur.author_ids.includes(author.userId)) return { status: "forbidden" };
  if (!canAuthorEditSolution(cur.status as SolutionStatus)) return { status: "not_editable" };

  // isAnonymous is not editable here; pass the field through validation with a fixed value it
  // won't apply (self-reveal owns anonymity, §9).
  // §43.2: marks are removed before validation, so the limits apply to the text as typed.
  const validated = validateSolutionFields({ description: stripMarks(input.description), costVsBenefits: stripMarks(input.costVsBenefits), isAnonymous: false });
  if (!validated.ok) return { status: "invalid", error: validated.error };

  // §43.2: the form's list, or — with none — the people the stored text already names. `cur` holds
  // STORED text, so the diff below compares like with like and sees a mention added or removed even
  // when the words around it did not change.
  const mentions = input.mentions;
  const candidates = mentions?.candidates ?? (await currentMentionCandidates(pool, [cur.description, cur.cost_vs_benefits]));
  const bound = bindSolutionTexts(validated.value, candidates);
  const namedBefore = mentionedUserIds(cur.description, cur.cost_vs_benefits);
  const mentionsAdded = bound.userIds.filter((id) => !namedBefore.includes(id));
  const mentionsRemoved = namedBefore.filter((id) => !bound.userIds.includes(id));

  // §43.5: only a person who would get a NEW row is checked; one who already has a row — still
  // mentioned, or settled and now mentioned again — stays, whatever became of their access since.
  const withRow = new Set(await mentionRowUserIds(pool, cur.id));
  const fresh = bound.userIds.filter((id) => !withRow.has(id));
  if (fresh.length > 0) {
    const parent: ChallengeVisibilityInput = {
      id: cur.challenge_id,
      namespaceId: cur.namespace_id,
      visibility: cur.visibility,
      status: cur.challenge_status as ChallengeStatus,
      authorIds: cur.challenge_author_ids,
      assigneeId: cur.assignee_id,
      trashed: cur.challenge_trashed,
    };
    // §45.3: judged without the innovation board exemption, like the mention list (its SQL twin) —
    // it only matters once an admin has moved the challenge back into triage, and then neither
    // answer may tell the author who is on the board.
    const eligible =
      mentions !== undefined &&
      (await areEligibleForMention(pool, fresh, author.userId, async (userId) =>
        canSeeChallenge({ userId, roles: withoutInnovationBoard(await mentions.resolveRoles(userId)) }, parent),
      ));
    if (!eligible) return { status: "ineligible_mention" };
  }

  const diff = diffFields([
    { key: "description", before: cur.description, after: bound.description },
    { key: "costVsBenefits", before: cur.cost_vs_benefits, after: bound.costVsBenefits },
  ]);

  try {
    return await inTransaction(pool, async (client): Promise<EditSolutionResult> => {
      let mentioned: SettledMention[] = [];
      if (diff.changed) {
        // §43.5: the daily cap's lock, ahead of every write and of the audit chain's lock.
        if (fresh.length > 0) await lockMentionSaver(client, author.userId);
        // §39.5: the stale-copy check and the write are one statement; a refusal writes nothing.
        const { rowCount } = await client.query(
          `update solutions set description = $2, cost_vs_benefits = $3, edited_at = now(), updated_at = now()
            where id = $1 and ${sameEditSql("edited_at", "$4")}`,
          [cur.id, bound.description, bound.costVsBenefits, input.baseEditedAt],
        );
        if (!rowCount) return { status: "stale" };
        // §43.4: a pending mention taken out of the text is cancelled, a new one gets its row; over a
        // cap, the whole save rolls back.
        if (bound.userIds.length > 0 || withRow.size > 0) await syncMentionRows(client, cur.id, author.userId, bound.userIds);
        await appendAudit(client, {
          actorUserId: author.userId,
          action: "solution.edited",
          targetType: "solution",
          targetId: cur.id,
          before: auditTextFields(diff.before),
          after: {
            ...auditTextFields(diff.after),
            ...(mentionsAdded.length > 0 ? { mentionsAdded } : {}),
            ...(mentionsRemoved.length > 0 ? { mentionsRemoved } : {}),
            ...agentAuditFields(via),
          },
        });
        // §43.4: the check — at once for a solution open to everyone (`needs_improvement`), and for
        // the people who can already see a `proposed` one.
        mentioned = await settlePendingMentions(client, cur.id, mentions?.resolveRoles);
      } else if (await isStaleEdit(client, "solutions", cur.id, input.baseEditedAt)) {
        return { status: "stale" };
      }
      const solutionRows = await fetchSolutionRows(client, cur.challenge_id, author.userId);
      const row = solutionRows.find((s) => s.id === cur.id)!;
      return {
        status: "ok",
        solution: toSolutionItem(row, author, { namespaceId: cur.namespace_id, assigneeId: cur.assignee_id, trashed: false }),
        mentioned,
      };
    });
  } catch (err) {
    if (err instanceof MentionCapError) return { status: "mention_cap", reason: err.reason };
    throw err;
  }
}

export type WithdrawChallengeResult =
  /** `authorIds`: the team, so the OTHER members hear of it (§12.1 event 10, §39.8). */
  | { status: "ok"; challengeId: string; namespaceId: string; title: string; previousStatus: string; assigneeId: string | null; authorIds: string[] }
  | { status: "not_found" }
  | { status: "trashed" }
  | { status: "forbidden" }
  | { status: "not_withdrawable" };

/** An author — any member of the team, for everyone (§39.5) — withdraws the challenge from any
 *  non-terminal status → withdrawn (§10.1). */
export async function withdrawChallenge(pool: Pool, author: Viewer, number: string): Promise<WithdrawChallengeResult> {
  if (!isEntityNumber(number)) return { status: "not_found" };
  const { rows } = await pool.query<ChallengeVisibilityColumns & { title: string }>(
    `select ${CHALLENGE_VIS_COLS}, c.title from challenges c where c.number = $1`,
    [number],
  );
  const cur = rows[0];
  if (!cur || !isChallengeRowVisible(author, cur)) return { status: "not_found" };
  if (cur.trashed) return { status: "trashed" }; // §10.4
  if (!cur.author_ids.includes(author.userId)) return { status: "forbidden" };
  if (!canAuthorWithdrawChallenge(cur.status as ChallengeStatus)) return { status: "not_withdrawable" };

  return inTransaction(pool, async (client) => {
    await unpinOnStatusChange(client, author.userId, cur.id, "withdrawn"); // §13.2 auto-unpin
    await client.query(`update challenges set status = 'withdrawn', updated_at = now(), status_changed_at = now() where id = $1`, [cur.id]);
    // §42.6: a withdrawn original counts as closed without a solution for its duplicates' submitters.
    await settleDuplicateOutcomes(client, cur.id, "withdrawn");
    // §22.7/§22.11: a withdrawn item keeps no AI output — its own, or its solutions'.
    await client.query(
      `delete from ai_results
        where (parent_type = 'challenge' and parent_id = $1)
           or (parent_type = 'solution' and parent_id in (select id from solutions where challenge_id = $1))`,
      [cur.id],
    );
    await appendAudit(client, {
      actorUserId: author.userId,
      action: "challenge.status_changed",
      targetType: "challenge",
      targetId: cur.id,
      before: { status: cur.status },
      after: { status: "withdrawn", trigger: "author_withdrawn" },
    });
    return {
      status: "ok",
      challengeId: cur.id,
      namespaceId: cur.namespace_id,
      title: cur.title,
      previousStatus: cur.status,
      assigneeId: cur.assignee_id,
      authorIds: cur.author_ids,
    };
  });
}

export type WithdrawSolutionResult =
  | {
      status: "ok";
      solutionId: string;
      challengeId: string;
      namespaceId: string;
      challengeNumber: string;
      challengeTitle: string;
      previousStatus: string;
      assigneeId: string | null;
      /** The team, so the OTHER members hear of it (§12.1 event 10, §39.8). */
      authorIds: string[];
      /** §40.5: a withdrawal straight out of `proposed` pays off the invitations it answers. */
      payoffs: InvitationPayoff[];
    }
  | { status: "not_found" }
  | { status: "trashed" }
  | { status: "forbidden" }
  | { status: "not_withdrawable" };

/** §46.8 Lock order: like a status change, the withdraw locks the challenge's row, then the
 *  solution's, and judges "not terminal" against the status it reads under them — so a withdraw that
 *  crosses a move into `implemented` is refused, and its audit `before` is the status it replaced. */
export async function withdrawSolution(pool: Pool, author: Viewer, number: string): Promise<WithdrawSolutionResult> {
  if (!isEntityNumber(number)) return { status: "not_found" };
  const { rows: idRows } = await pool.query<{ id: string; challenge_id: string }>(`select s.id, s.challenge_id from solutions s where s.number = $1`, [number]);
  const target = idRows[0];
  if (!target) return { status: "not_found" };

  return inTransaction(pool, async (client): Promise<WithdrawSolutionResult> => {
    await client.query(`select 1 from challenges where id = $1 for update`, [target.challenge_id]);
    await client.query(`select 1 from solutions where id = $1 for update`, [target.id]);
    const { rows } = await client.query<SolutionVisibilityColumns & { id: string; challenge_id: string; challenge_number: string; challenge_title: string }>(
      `select s.id, s.challenge_id, ${SOLUTION_VISIBILITY_SELECT}, c.number::text as challenge_number, c.title as challenge_title
         from solutions s join challenges c on c.id = s.challenge_id where s.id = $1`,
      [target.id],
    );
    const cur = rows[0];
    if (!cur || !isSolutionRowVisible(author, cur)) return { status: "not_found" };
    if (isRowTrashed(cur)) return { status: "trashed" }; // §10.4
    if (!cur.author_ids.includes(author.userId)) return { status: "forbidden" };
    if (!canAuthorWithdrawSolution(cur.status as SolutionStatus)) return { status: "not_withdrawable" };

    await client.query(`update solutions set status = 'withdrawn', updated_at = now(), status_changed_at = now() where id = $1`, [cur.id]);
    await client.query(`delete from ai_results where parent_type = 'solution' and parent_id = $1`, [cur.id]); // §22.7
    await appendAudit(client, {
      actorUserId: author.userId,
      action: "solution.status_changed",
      targetType: "solution",
      targetId: cur.id,
      before: { status: cur.status },
      after: { status: "withdrawn", trigger: "author_withdrawn" },
    });
    const payoff = cur.status === "proposed" ? await recordInvitationPayoffs(client, cur.id) : { payoffs: [], awards: [] };
    await writeLiveAwards(client, payoff.awards);
    // §43.4: a withdrawn solution is closed, so the check settles nobody — its pending mentions wait
    // for an admin override that reopens it (decision 3).
    return {
      status: "ok",
      solutionId: cur.id,
      challengeId: cur.challenge_id,
      namespaceId: cur.namespace_id,
      challengeNumber: cur.challenge_number,
      challengeTitle: cur.challenge_title,
      previousStatus: cur.status,
      assigneeId: cur.assignee_id,
      authorIds: cur.author_ids,
      payoffs: payoff.payoffs,
    };
  });
}

export type ResubmitChallengeResult =
  | { status: "ok"; challengeId: string; namespaceId: string; title: string; assigneeId: string | null }
  | { status: "not_found" }
  | { status: "trashed" }
  | { status: "forbidden" }
  | { status: "not_resubmittable" };

/** Author resubmits their own needs_improvement challenge → in_review (§10.1); notifies
 *  reviewers (route). Audited as an enforced status change (`override:false`). */
export async function resubmitChallenge(pool: Pool, author: Viewer, number: string, via?: AgentSource): Promise<ResubmitChallengeResult> {
  if (!isEntityNumber(number)) return { status: "not_found" };
  const { rows } = await pool.query<ChallengeVisibilityColumns & { title: string }>(
    `select ${CHALLENGE_VIS_COLS}, c.title from challenges c where c.number = $1`,
    [number],
  );
  const cur = rows[0];
  if (!cur || !isChallengeRowVisible(author, cur)) return { status: "not_found" };
  if (cur.trashed) return { status: "trashed" }; // §10.4
  if (!cur.author_ids.includes(author.userId)) return { status: "forbidden" }; // §39.5: any member
  if (!canAuthorResubmit(cur.status as ChallengeStatus)) return { status: "not_resubmittable" };

  return inTransaction(pool, async (client) => {
    await client.query(`update challenges set status = 'in_review', updated_at = now(), status_changed_at = now() where id = $1`, [cur.id]);
    await appendAudit(client, {
      actorUserId: author.userId,
      action: "challenge.status_changed",
      targetType: "challenge",
      targetId: cur.id,
      before: { status: cur.status },
      after: { status: "in_review", override: false, trigger: "author_resubmit", ...agentAuditFields(via) },
    });
    return { status: "ok", challengeId: cur.id, namespaceId: cur.namespace_id, title: cur.title, assigneeId: cur.assignee_id };
  });
}

export type ResubmitSolutionResult =
  /** `mentioned`: §43.4 — the mentions the move to `in_review` settled, for event 26. */
  | { status: "ok"; solutionId: string; namespaceId: string; challengeNumber: string; challengeTitle: string; assigneeId: string | null; mentioned: SettledMention[] }
  | { status: "not_found" }
  | { status: "trashed" }
  | { status: "forbidden" }
  | { status: "not_resubmittable" };

export async function resubmitSolution(pool: Pool, author: Viewer, number: string, via?: AgentSource): Promise<ResubmitSolutionResult> {
  if (!isEntityNumber(number)) return { status: "not_found" };
  const { rows } = await pool.query<SolutionVisibilityColumns & { id: string; challenge_number: string; challenge_title: string }>(
    `select s.id, ${SOLUTION_VISIBILITY_SELECT}, c.number::text as challenge_number, c.title as challenge_title
       from solutions s join challenges c on c.id = s.challenge_id where s.number = $1`,
    [number],
  );
  const cur = rows[0];
  if (!cur || !isSolutionRowVisible(author, cur)) return { status: "not_found" };
  if (isRowTrashed(cur)) return { status: "trashed" }; // §10.4
  if (!cur.author_ids.includes(author.userId)) return { status: "forbidden" }; // §39.5: any member
  if (!canAuthorResubmit(cur.status as SolutionStatus)) return { status: "not_resubmittable" };

  return inTransaction(pool, async (client) => {
    await client.query(`update solutions set status = 'in_review', updated_at = now(), status_changed_at = now() where id = $1`, [cur.id]);
    await appendAudit(client, {
      actorUserId: author.userId,
      action: "solution.status_changed",
      targetType: "solution",
      targetId: cur.id,
      before: { status: cur.status },
      after: { status: "in_review", override: false, trigger: "author_resubmit", ...agentAuditFields(via) },
    });
    // §43.4: a resubmit is a status change, so the check runs.
    const mentioned = await settlePendingMentions(client, cur.id);
    return {
      status: "ok",
      solutionId: cur.id,
      namespaceId: cur.namespace_id,
      challengeNumber: cur.challenge_number,
      challengeTitle: cur.challenge_title,
      assigneeId: cur.assignee_id,
      mentioned,
    };
  });
}

// ── Anonymity reveal (§9) ────────────────────────────────────────────────────────────────

export type RevealResult =
  | {
      status: "ok";
      realDisplayName: string;
      realEmail: string | null;
      realUserId: string;
      /** §13.6: the revealed author's account state, so the dialog's bubble is greyed or neutral. */
      realActive: boolean;
      realScrubbed: boolean;
    }
  | { status: "not_found" }
  | { status: "trashed" }
  | { status: "forbidden" }
  | { status: "not_anonymous" };

interface RevealUserRow {
  display_name: string;
  email: string | null;
  active: boolean;
  scrubbed: boolean;
}

const REVEAL_USER_SELECT = `select display_name, email, active, scrubbed_at is not null as scrubbed from users where id = $1`;

function toRevealResult(user: RevealUserRow | undefined, authorId: string): RevealResult {
  return {
    status: "ok",
    realDisplayName: user?.display_name ?? "",
    realEmail: user?.email ?? null,
    realUserId: authorId,
    realActive: user?.active ?? true,
    realScrubbed: user?.scrubbed ?? false,
  };
}

/** Admin reveal: transient (never persisted, is_anonymous stays true) — every execution is
 *  audited (§9). Namespace admins (own namespace) and platform admins only; committee and
 *  assignees cannot reveal. */
export async function revealChallengeAuthor(pool: Pool, admin: Viewer, number: string): Promise<RevealResult> {
  if (!isEntityNumber(number)) return { status: "not_found" };
  // §39.3: an anonymous item has exactly one member, its creator — the one person a reveal names.
  const { rows } = await pool.query<ChallengeVisibilityColumns & { is_anonymous: boolean }>(
    `select ${CHALLENGE_VIS_COLS}, c.is_anonymous from challenges c where c.number = $1`,
    [number],
  );
  const row = rows[0];
  // §2.4: visibility first — a non-admin probing a hidden challenge gets 404, never 403.
  if (!row || !isChallengeRowVisible(admin, row)) return { status: "not_found" };
  if (row.trashed) return { status: "trashed" }; // §10.4: the trash is not a reveal path
  if (!admin.roles.isNamespaceAdmin(row.namespace_id)) return { status: "forbidden" };
  // An external challenge (§24.6) is never anonymous, so it has no author to reveal.
  if (!row.is_anonymous || row.author_id === null) return { status: "not_anonymous" };

  const { rows: userRows } = await pool.query<RevealUserRow>(REVEAL_USER_SELECT, [row.author_id]);
  await appendAudit(pool, {
    actorUserId: admin.userId,
    action: "anonymity.revealed",
    targetType: "challenge",
    targetId: row.id,
    after: { revealedAuthorId: row.author_id },
  });
  return toRevealResult(userRows[0], row.author_id);
}

export async function revealSolutionAuthor(pool: Pool, admin: Viewer, number: string): Promise<RevealResult> {
  if (!isEntityNumber(number)) return { status: "not_found" };
  const { rows } = await pool.query<SolutionVisibilityColumns & { id: string }>(
    `select s.id, ${SOLUTION_VISIBILITY_SELECT}
       from solutions s join challenges c on c.id = s.challenge_id where s.number = $1`,
    [number],
  );
  const row = rows[0];
  if (!row || !isSolutionRowVisible(admin, row)) return { status: "not_found" };
  if (isRowTrashed(row)) return { status: "trashed" }; // §10.4
  if (!admin.roles.isNamespaceAdmin(row.namespace_id)) return { status: "forbidden" };
  if (!row.is_anonymous) return { status: "not_anonymous" };

  const { rows: userRows } = await pool.query<RevealUserRow>(REVEAL_USER_SELECT, [row.author_id]);
  await appendAudit(pool, {
    actorUserId: admin.userId,
    action: "anonymity.revealed",
    targetType: "solution",
    targetId: row.id,
    after: { revealedAuthorId: row.author_id },
  });
  return toRevealResult(userRows[0], row.author_id);
}

export type SelfRevealResult =
  /** `payoffs`: §40.5 — a solution's self-reveal counts the invitations it answers, once it has left
   *  `proposed`. */
  | { status: "ok"; challenge?: ChallengeDetail; payoffs?: InvitationPayoff[] }
  | { status: "not_found" }
  | { status: "trashed" }
  | { status: "forbidden" }
  | { status: "not_anonymous" };

/** Self-reveal: the author permanently removes their own anonymity (one-way, §9). An anonymous
 *  item's only member is its author (§39.3); after the reveal a team can form (§39.4). */
export async function selfRevealChallenge(pool: Pool, viewer: Viewer, number: string): Promise<SelfRevealResult> {
  if (!isEntityNumber(number)) return { status: "not_found" };
  const { rows } = await pool.query<ChallengeVisibilityColumns & { is_anonymous: boolean }>(
    `select ${CHALLENGE_VIS_COLS}, c.is_anonymous from challenges c where c.number = $1`,
    [number],
  );
  const row = rows[0];
  if (!row || !isChallengeRowVisible(viewer, row)) return { status: "not_found" };
  if (row.trashed) return { status: "trashed" }; // §10.4
  if (!row.author_ids.includes(viewer.userId)) return { status: "forbidden" };
  if (!row.is_anonymous) return { status: "not_anonymous" };

  return inTransaction(pool, async (client) => {
    await client.query(`update challenges set is_anonymous = false, updated_at = now() where id = $1`, [row.id]);
    await appendAudit(client, {
      actorUserId: viewer.userId,
      action: "anonymity.self_revealed",
      targetType: "challenge",
      targetId: row.id,
    });
    // §23.2: the item's awards are replayed now, backdated to their original event times.
    await replayOnSelfReveal(client, "challenge", row.id);
    const { rows: full } = await client.query<ChallengeRow>(`${CHALLENGE_SELECT.replaceAll("$viewer", "$2")} where c.id = $1`, [
      row.id,
      viewer.userId,
    ]);
    const ctx = solutionParentContext(full[0]!);
    const solutionRows = await fetchSolutionRows(client, row.id, viewer.userId);
    const solutions = solutionRows.filter((s) => isSolutionListed(viewer, ctx, s)).map((s) => toSolutionItem(s, viewer, ctx));
    return { status: "ok", challenge: toDetail(full[0]!, viewer, solutions) };
  });
}

export async function selfRevealSolution(pool: Pool, viewer: Viewer, number: string): Promise<SelfRevealResult> {
  if (!isEntityNumber(number)) return { status: "not_found" };
  const { rows } = await pool.query<SolutionVisibilityColumns & { id: string }>(
    `select s.id, ${SOLUTION_VISIBILITY_SELECT}
       from solutions s join challenges c on c.id = s.challenge_id where s.number = $1`,
    [number],
  );
  const row = rows[0];
  if (!row || !isSolutionRowVisible(viewer, row)) return { status: "not_found" };
  if (isRowTrashed(row)) return { status: "trashed" }; // §10.4
  if (!row.author_ids.includes(viewer.userId)) return { status: "forbidden" };
  if (!row.is_anonymous) return { status: "not_anonymous" };

  // §9: the self-reveal and its audit row commit in one transaction.
  return inTransaction(pool, async (client) => {
    await client.query(`update solutions set is_anonymous = false, updated_at = now() where id = $1`, [row.id]);
    await appendAudit(client, {
      actorUserId: viewer.userId,
      action: "anonymity.self_revealed",
      targetType: "solution",
      targetId: row.id,
    });
    await replayOnSelfReveal(client, "solution", row.id); // §23.2
    // §40.5: the payoff waited for the reveal; it is dated to the solution's first move out of proposed.
    const payoff = await recordInvitationPayoffs(client, row.id);
    await writeLiveAwards(client, payoff.awards);
    return { status: "ok" as const, payoffs: payoff.payoffs };
  });
}

// ── Co-author teams (§39.2, §39.4, §39.13) ───────────────────────────────────────────────

/** §12.1 event 21 for the route to send after the commit — the person another member added or
 *  removed. Never written for a leave: leaving notifies nobody (§39.8). */
export interface TeamChangeNotice {
  userId: string;
  change: "added" | "removed";
  target: { parentType: "challenge" | "solution"; parentId: string };
  /** "CH-12" / "SOL-34". */
  itemNumber: string;
  challengeNumber: string;
  challengeTitle: string;
  solutionNumber: string | null;
}

export type TeamChangeResult =
  | { status: "ok"; authors: TeamAuthor[]; notice: TeamChangeNotice | null }
  | { status: "not_found" }
  | { status: "refused"; refusal: TeamRefusal };

/** The item a team change locks and checks, read once with its parent's §4.3 columns. */
interface TeamItem {
  entity: "challenge" | "solution";
  id: string;
  /** The creator (`author_id`) — protected from removal by others (§39.4). */
  creatorId: string | null;
  isAnonymous: boolean;
  status: string;
  authorIds: string[];
  /** The challenge whose §4.3 gate decides who may join — the item itself, or a solution's parent. */
  challenge: ChallengeVisibilityInput;
  challengeNumber: string;
  challengeTitle: string;
  solutionNumber: string | null;
  visible: boolean;
  trashed: boolean;
}

/** Who a co-author picker may offer (§39.2), for the users search: the challenge whose gate decides,
 *  whether that is the full §4.3 predicate (a solution's team) or the visibility rule alone (a
 *  challenge's), and who is left out — the item's members and everyone who left it. */
export interface CoAuthorPickerAudience {
  challenge: ChallengeVisibilityInput;
  full: boolean;
  exclude: string[];
  /** §44.5: set for the mention list of a `proposed` solution's comment thread — the solution's
   *  team. The audience then narrows to the people who can see that solution (§4.3). */
  proposedSolutionAuthorIds?: string[];
}

/**
 * §39.2 picker variants, each null — so the search returns nobody — unless the caller may use it:
 *  - `coAuthorFor` (CH-n / SOL-n): the Team panel — a member of the live, visible item;
 *  - `canSee` (CH-n): the solution form, and the mention list of a challenge's comment thread
 *    (§44.5) — someone who can see the live challenge;
 *  - `canSee` (SOL-n): the mention list of a solution's comment thread (§44.5) — someone who can see
 *    the live solution: whoever can see its challenge, narrowed while it is `proposed` to its team,
 *    the challenge's assignee, the namespace's committee and admins, and platform admins;
 *  - `namespace` + `visibility`: the challenge form — a member of that namespace.
 */
export async function getCoAuthorPickerAudience(
  pool: Pool,
  viewer: Viewer,
  query: { coAuthorFor?: string | null; canSee?: string | null; namespaceSlug?: string | null; visibility?: string | null },
): Promise<CoAuthorPickerAudience | null> {
  if (query.coAuthorFor) {
    const match = /^(CH|SOL)-(\d+)$/i.exec(query.coAuthorFor.trim());
    if (!match) return null;
    const entity = match[1]!.toUpperCase() === "CH" ? "challenge" : "solution";
    const item = await lockTeamItem(pool, viewer, entity, match[2]!, false);
    if (!item || !item.visible || item.trashed || !item.authorIds.includes(viewer.userId)) return null;
    const { rows } = await pool.query<{ user_id: string }>(
      entity === "challenge"
        ? `select user_id from challenge_author_exits where challenge_id = $1`
        : `select user_id from solution_author_exits where solution_id = $1`,
      [item.id],
    );
    return { challenge: item.challenge, full: entity === "solution", exclude: [...item.authorIds, ...rows.map((r) => r.user_id)] };
  }
  if (query.canSee && /^SOL-/i.test(query.canSee.trim())) {
    const number = query.canSee.trim().replace(/^SOL-/i, "");
    if (!isEntityNumber(number)) return null;
    // A solution the caller cannot see answers as an unknown one (§2.4).
    const item = await lockTeamItem(pool, viewer, "solution", number, false);
    if (!item || !item.visible || item.trashed) return null;
    return { challenge: item.challenge, full: true, exclude: [], ...(item.status === "proposed" ? { proposedSolutionAuthorIds: item.authorIds } : {}) };
  }
  if (query.canSee) {
    const number = query.canSee.replace(/^CH-/i, "");
    if (!isEntityNumber(number)) return null;
    const { rows } = await pool.query<ChallengeVisibilityColumns>(`select ${CHALLENGE_VIS_COLS} from challenges c where c.number = $1`, [number]);
    const row = rows[0];
    if (!row || row.trashed || !isChallengeRowVisible(viewer, row)) return null;
    return { challenge: challengeVisibilityInput(row), full: true, exclude: [] };
  }
  if (query.namespaceSlug && (query.visibility === "org" || query.visibility === "namespace")) {
    const { rows } = await pool.query<{ id: string }>(`select id from namespaces where slug = $1 and archived_at is null`, [query.namespaceSlug]);
    const namespaceId = rows[0]?.id;
    if (!namespaceId || !viewer.roles.isMemberOf(namespaceId)) return null;
    return {
      challenge: { id: "", namespaceId, visibility: query.visibility, status: "awaiting_triage", authorIds: [], assigneeId: null, trashed: false },
      full: false,
      exclude: [],
    };
  }
  return null;
}

// ── Invite a solver (§40.2) ──────────────────────────────────────────────────────────────

/** §40.2: a challenge as the invitation paths read it — only when the viewer can see it. */
export interface InvitationChallenge {
  id: string;
  number: string;
  title: string;
  /** §40 decision 1: `valid`, in a namespace that is not archived, not in the trash — the challenge
   *  half of `canPropose`. */
  open: boolean;
  trashed: boolean;
  isAnonymous: boolean;
  /** §39.2: the team's member ids, in team order. */
  authorIds: string[];
  visibility: ChallengeVisibilityInput;
}

/** Reads a challenge for an invitation path by number; null when it does not exist or the viewer
 *  cannot see it (§2.4: the same answer). `lock` reads it FOR SHARE, so a concurrent close cannot
 *  slip past the open check of a send. */
export async function loadInvitationChallenge(db: Pool | PoolClient, viewer: Viewer, number: string, lock = false): Promise<InvitationChallenge | null> {
  if (!isEntityNumber(number)) return null;
  const { rows } = await db.query<ChallengeVisibilityColumns & { number: string; title: string; is_anonymous: boolean; namespace_archived: boolean }>(
    `select ${CHALLENGE_VIS_COLS}, c.number::text as number, c.title, c.is_anonymous, n.archived_at is not null as namespace_archived
       from challenges c join namespaces n on n.id = c.namespace_id
      where c.number = $1${lock ? " for share of c" : ""}`,
    [number],
  );
  const row = rows[0];
  if (!row || !isChallengeRowVisible(viewer, row)) return null;
  return {
    id: row.id,
    number: row.number,
    title: row.title,
    open: !row.trashed && row.status === "valid" && !row.namespace_archived,
    trashed: row.trashed,
    isAnonymous: row.is_anonymous,
    authorIds: row.author_ids,
    visibility: challengeVisibilityInput(row),
  };
}

/** §40.2: the members of the named, open solutions on the challenge that `viewer` can see — in the
 *  detail page's open list, not under *Closed solutions*. A `proposed` solution hidden from them, an
 *  anonymous one and a trashed one never count, so the picker reveals nothing it filters on. */
export async function visibleOpenSolutionMemberIds(db: Pool | PoolClient, viewer: Viewer, challenge: InvitationChallenge): Promise<string[]> {
  const { rows } = await db.query<{ status: string; author_ids: string[] }>(
    `select s.status, ${solutionAuthorIdsSql("s")} as author_ids
       from solutions s
      where s.challenge_id = $1 and not s.is_anonymous and s.trashed_at is null
        and s.status not in ('rejected', 'not_selected', 'withdrawn')`,
    [challenge.id],
  );
  const parent = { namespaceId: challenge.visibility.namespaceId, assigneeId: challenge.visibility.assigneeId };
  return rows
    .filter((s) => canSeeSolution(viewer, parent, { status: s.status as SolutionStatus, authorIds: s.author_ids, trashed: false }))
    .flatMap((s) => s.author_ids);
}

/** Locks the item's row FIRST (§39.4 serialized: two concurrent adds cannot exceed five, two
 *  concurrent leaves cannot empty the team), then reads what the change needs. `lock: false` is the
 *  picker's plain read. */
async function lockTeamItem(client: Pool | PoolClient, viewer: Viewer, entity: "challenge" | "solution", number: string, lock = true): Promise<TeamItem | null> {
  const forUpdate = lock ? " for update" : "";
  if (entity === "challenge") {
    const { rows: locked } = await client.query<{ id: string }>(`select id from challenges where number = $1${forUpdate}`, [number]);
    if (!locked[0]) return null;
    const { rows } = await client.query<ChallengeVisibilityColumns & { is_anonymous: boolean; number: string; title: string }>(
      `select ${CHALLENGE_VIS_COLS}, c.is_anonymous, c.number::text as number, c.title from challenges c where c.id = $1`,
      [locked[0].id],
    );
    const row = rows[0]!;
    return {
      entity,
      id: row.id,
      creatorId: row.author_id,
      isAnonymous: row.is_anonymous,
      status: row.status,
      authorIds: row.author_ids,
      challenge: challengeVisibilityInput(row),
      challengeNumber: row.number,
      challengeTitle: row.title,
      solutionNumber: null,
      visible: isChallengeRowVisible(viewer, row),
      trashed: row.trashed,
    };
  }
  const { rows: locked } = await client.query<{ id: string }>(`select id from solutions where number = $1${forUpdate}`, [number]);
  if (!locked[0]) return null;
  const { rows } = await client.query<SolutionVisibilityColumns & { id: string; number: string; challenge_number: string; challenge_title: string }>(
    `select s.id, s.number::text as number, ${SOLUTION_VISIBILITY_SELECT}, c.number::text as challenge_number, c.title as challenge_title
       from solutions s join challenges c on c.id = s.challenge_id where s.id = $1`,
    [locked[0].id],
  );
  const row = rows[0]!;
  return {
    entity,
    id: row.id,
    creatorId: row.author_id,
    isAnonymous: row.is_anonymous,
    status: row.status,
    authorIds: row.author_ids,
    challenge: {
      id: row.challenge_id,
      namespaceId: row.namespace_id,
      visibility: row.visibility,
      status: row.challenge_status as ChallengeStatus,
      authorIds: row.challenge_author_ids,
      assigneeId: row.assignee_id,
      trashed: row.challenge_trashed,
    },
    challengeNumber: row.challenge_number,
    challengeTitle: row.challenge_title,
    solutionNumber: row.number,
    visible: isSolutionRowVisible(viewer, row),
    trashed: isRowTrashed(row),
  };
}

/** §39.2: may this person be added? Active, not erased, not a member, never left the item, and
 *  able to see it — a challenge under its visibility rule (the state rule aside), a solution's
 *  parent under the full §4.3 predicate. Roles resolved from SCIM-synced membership (invariant 1). */
async function isEligibleCoAuthor(client: PoolClient, item: TeamItem, userId: string, resolveRoles: ResolveAssigneeRoles): Promise<boolean> {
  if (!isUuid(userId) || item.authorIds.includes(userId)) return false;
  const exits = item.entity === "challenge" ? "challenge_author_exits x where x.challenge_id" : "solution_author_exits x where x.solution_id";
  const { rows } = await client.query<{ ok: boolean }>(
    `select u.active and u.scrubbed_at is null and not exists (select 1 from ${exits} = $2 and x.user_id = u.id) as ok
       from users u where u.id = $1`,
    [userId, item.id],
  );
  if (!rows[0]?.ok) return false;
  // §45.3: without the innovation board exemption, like the picker (its SQL twin) — for a solution
  // whose challenge an admin moved back into triage, neither answer may tell the team who is on it.
  const candidate: Viewer = { userId, roles: withoutInnovationBoard(await resolveRoles(userId)) };
  return item.entity === "challenge" ? canJoinChallengeTeam(candidate, item.challenge) : canSeeChallenge(candidate, item.challenge);
}

/** §39.7: the team as the Team panel shows it — every member in order, the creator flagged. Only
 *  called on a named item (an anonymous one never changes its team). */
async function teamAuthorsOf(db: Pool | PoolClient, entity: "challenge" | "solution", id: string): Promise<TeamAuthor[]> {
  const { rows } = await db.query<{ team: TeamMemberRow[] }>(
    entity === "challenge"
      ? `select ${challengeTeamJsonSql("c")} as team from challenges c where c.id = $1`
      : `select ${solutionTeamJsonSql("s")} as team from solutions s where s.id = $1`,
    [id],
  );
  return maskTeam({ userId: null, displayName: "", anonymous: false }, rows[0]?.team ?? [], { creatorFlag: true });
}

/** §41.3: a marker added to the challenge's team loses their current mark in the team change's
 *  transaction — audited as `affected.removed` with `trigger: "joined_team"`, the actor being the
 *  member who added them. A taken-back mark is left alone; the row itself stays (§41.9). */
async function removeAffectedOnJoin(client: PoolClient, challengeId: string, userId: string, actorId: string): Promise<void> {
  const { rows } = await client.query<{ headcount: number }>(
    `update challenge_affected set removed_at = now(), updated_at = now()
      where challenge_id = $1 and user_id = $2 and removed_at is null
      returning headcount`,
    [challengeId, userId],
  );
  if (!rows[0]) return;
  await appendAudit(client, {
    actorUserId: actorId,
    action: "affected.removed",
    targetType: "challenge",
    targetId: challengeId,
    before: { headcount: rows[0].headcount, userId },
    after: { trigger: "joined_team" },
  });
}

/**
 * §39.4 / §39.13: add a member, remove one, or — when `userId` is the caller's own — leave. Checks in
 * order: 404 (unseen, malformed, trashed; a removal of someone who is not a member), 403 (the caller
 * is not a member), 409 (anonymous, closed window, the cap, the creator, the last member), 422 (an
 * ineligible person). A change stamps neither `edited_at` nor `updated_at`; it is audited, an add
 * auto-follows and writes the joiner's replayed milestones (§39.9), and a leave is recorded for good.
 */
export async function changeTeam(
  pool: Pool,
  viewer: Viewer,
  entity: "challenge" | "solution",
  number: string,
  change: { op: "add" | "remove"; userId: string },
  resolveRoles: ResolveAssigneeRoles,
): Promise<TeamChangeResult> {
  if (!isEntityNumber(number)) return { status: "not_found" };
  if (change.op === "remove" && !isUuid(change.userId)) return { status: "not_found" };
  const targetId = change.userId.toLowerCase();
  const leaving = change.op === "remove" && targetId === viewer.userId.toLowerCase();

  return inTransaction(pool, async (client): Promise<TeamChangeResult> => {
    const item = await lockTeamItem(client, viewer, entity, number);
    if (!item || !item.visible || item.trashed) return { status: "not_found" };
    const callerIsMember = item.authorIds.includes(viewer.userId);
    if (callerIsMember && change.op === "remove" && !leaving && !item.authorIds.includes(targetId)) return { status: "not_found" };

    const base = { callerIsMember, isAnonymous: item.isAnonymous, joiningOpen: isJoiningOpen(entity, item.status), teamSize: item.authorIds.length };
    let decision: ReturnType<typeof decideTeamChange>;
    if (leaving) {
      decision = decideTeamChange({ ...base, change: { op: "leave" } });
    } else if (change.op === "remove") {
      const { rows } = await client.query<{ scrubbed: boolean }>(`select scrubbed_at is not null as scrubbed from users where id = $1`, [targetId]);
      decision = decideTeamChange({ ...base, change: { op: "remove", targetIsCreator: targetId === item.creatorId, targetErased: rows[0]?.scrubbed === true } });
    } else {
      // The 403/409 refusals first; eligibility (a role resolution) only when nothing else refuses.
      decision = decideTeamChange({ ...base, change: { op: "add", eligible: true } });
      if (decision.ok && !(await isEligibleCoAuthor(client, item, targetId, resolveRoles))) decision = { ok: false, refusal: "ineligible" };
    }
    if (!decision.ok) return { status: "refused", refusal: decision.refusal };

    const membersTable = entity === "challenge" ? "challenge_authors" : "solution_authors";
    const itemColumn = entity === "challenge" ? "challenge_id" : "solution_id";
    if (change.op === "add") {
      const { rows: added } = await client.query<{ added_at: Date }>(
        `insert into ${membersTable} (${itemColumn}, user_id, added_at, added_by) values ($1, $2, now(), $3) returning added_at`,
        [item.id, targetId, viewer.userId],
      );
      // §39.8: a member auto-follows the item when they join.
      await client.query(`insert into follows (user_id, parent_type, parent_id) values ($1, $2, $3) on conflict do nothing`, [targetId, entity, item.id]);
      await appendAudit(client, { actorUserId: viewer.userId, action: `${entity}.author_added`, targetType: entity, targetId: item.id, after: { userId: targetId, via: "team" } });
      // §41.3: from now on the team's estimate speaks for the joiner, so their mark is taken back.
      if (entity === "challenge") await removeAffectedOnJoin(client, item.id, targetId, viewer.userId);
      await writeJoinAwards(client, entity, item.id, targetId, added[0]!.added_at); // §39.9, after the audit row
    } else {
      await client.query(`delete from ${membersTable} where ${itemColumn} = $1 and user_id = $2`, [item.id, targetId]);
      // §39.4 decision 18: a leave is final — the exit row keeps the person off this team for good.
      if (leaving) {
        const exits = entity === "challenge" ? "challenge_author_exits" : "solution_author_exits";
        await client.query(`insert into ${exits} (${itemColumn}, user_id) values ($1, $2) on conflict do nothing`, [item.id, targetId]);
      }
      await appendAudit(client, {
        actorUserId: viewer.userId,
        action: `${entity}.author_removed`,
        targetType: entity,
        targetId: item.id,
        after: { userId: targetId, trigger: leaving ? "left" : "removed" },
      });
    }

    const notice: TeamChangeNotice | null = leaving
      ? null
      : {
          userId: targetId,
          change: change.op === "add" ? "added" : "removed",
          target: { parentType: entity, parentId: item.id },
          itemNumber: entity === "challenge" ? formatChallengeNumber(item.challengeNumber) : formatSolutionNumber(item.solutionNumber!),
          challengeNumber: item.challengeNumber,
          challengeTitle: item.challengeTitle,
          solutionNumber: item.solutionNumber,
        };
    return { status: "ok", authors: await teamAuthorsOf(client, entity, item.id), notice };
  });
}
