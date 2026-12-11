// The §12.1 status / assignment notification events (INNOBOX_SPEC.md §7.2, §7.3, §8.3, §12.1),
// built ONCE and shared by every path that can cause them: the detail-page PATCH / assign routes
// AND the §14.1 triage bulk actions ("a real transition fires the same §12.1 notifications
// regardless of mode"). Recipient rules (dedup, actor exclusion, visibility drop, preference
// mute) live in ./notify; this module only decides WHO the candidates are and WHAT the message
// says. Messages never carry an author's identity, so anonymity (§9) cannot leak through them.
// Relative imports only (no `@/`) so the gated .dbtest.ts suites run under the plain node runner.
import {
  BOARD_ADDED_SUBJECT,
  affectedRemovedNotificationMessage,
  boardAddedEmailText,
  boardAddedMessage,
  boardChallengeSubmittedMessage,
  challengeAuthorIdsSql,
  challengeTeamJsonSql,
  commentMentionedMessage,
  commentMentionedSubject,
  formatChallengeNumber,
  formatSolutionNumber,
  impactAskMessage,
  impactAskSubject,
  impactChangedMessage,
  inboxNote,
  invitationMessage,
  invitationPaidOffMessage,
  invitationSubject,
  mentionedMessage,
  mentionedSubject,
  solutionAuthorIdsSql,
  teamChangeMessage,
  teamDisplayText,
  type CampaignScope,
  type ChallengeVisibility,
  type ImpactChange,
  type NotificationEventNumber,
  type NotificationTarget,
  type TeamMemberRow,
} from "@innobox/shared";
import { CHALLENGE_STATUS_LABEL, SOLUTION_STATUS_LABEL } from "../app/challenges/status";
import { commentHref, itemHref } from "./deep-link";
import type { InvitationPayoff } from "./invitation-payoffs";
import type { SettledMention } from "./mentions";
import {
  dispatchCampaignNotices,
  dispatchClosedAsDuplicate,
  dispatchCoalescedAffected,
  dispatchCoalescedComment,
  dispatchCoalescedHype,
  dispatchCoalescedImpact,
  dispatchCommentMention,
  dispatchEvent,
  dispatchInAppEvent,
  dispatchInvitation,
  dispatchMention,
  dispatchTeamChange,
  dispatchTopicNotices,
  dispatchToUser,
  getFollowerUserIds,
  getInnovationBoardUserIds,
  getNamespaceAdminUserIds,
  getNamespaceCommitteeUserIds,
  getNamespaceOwnAdminUserIds,
  getOtherCommenterUserIds,
  type ClosedAsDuplicateNotification,
  type NotifyContext,
} from "./notify";

const digitsOf = (n: string | number): string => String(n).replace(/\D/g, "");
const humanStatus = (s: string): string => s.replace(/_/g, " ");

/** The three status-event flavours (§12.1 events 3/4/5) for a target status. */
function statusEventType(newStatus: string): "status_changed" | "rejected" | "needs_improvement" {
  if (newStatus === "rejected") return "rejected";
  if (newStatus === "needs_improvement") return "needs_improvement";
  return "status_changed";
}

/** The §12.1 event-matrix number of a status-event flavour — only event 3 can be held for a digest. */
const STATUS_EVENT_NUMBER: Record<ReturnType<typeof statusEventType>, NotificationEventNumber> = {
  status_changed: 3,
  rejected: 4,
  needs_improvement: 5,
};

/**
 * §12.1 events 3/4/5 for a CHALLENGE transition. Event 3 (plain status change) reaches the item's
 * authors (every member of its team, §39.8), the assignee and followers — mutable for
 * authors/followers, never for the assignee (per-item duty). Events 4 (rejected) and 5 (needs
 * improvement) are author-only, non-mutable. `challenge` is looked up by id or number (the bulk path
 * only has the number).
 */
export async function notifyChallengeStatusChanged(
  ctx: NotifyContext,
  challenge: { id: string } | { number: string },
  newStatus: string,
): Promise<void> {
  const byId = "id" in challenge;
  const { rows } = await ctx.pool.query<{ id: string; number: string; title: string; author_ids: string[]; assignee_id: string | null }>(
    `select c.id, c.number::text, c.title, ${challengeAuthorIdsSql("c")} as author_ids, c.assignee_id
       from challenges c where ${byId ? "c.id = $1" : "c.number = $1"}`,
    [byId ? challenge.id : digitsOf(challenge.number)],
  );
  const row = rows[0];
  if (!row) return;
  const label = `CH-${row.number}`;
  const type = statusEventType(newStatus);
  const message =
    type === "rejected"
      ? `${label} "${row.title}" was rejected.`
      : type === "needs_improvement"
        ? `${label} "${row.title}" needs improvement — edit and resubmit.`
        : `${label} "${row.title}" moved to ${humanStatus(newStatus)}.`;
  const assignee = row.assignee_id ? [row.assignee_id] : [];
  const recipients = type === "status_changed" ? [...row.author_ids, ...assignee, ...(await getFollowerUserIds(ctx.pool, "challenge", row.id))] : row.author_ids;
  await dispatchEvent(
    ctx,
    { parentType: "challenge", parentId: row.id },
    recipients,
    type,
    { message, link: itemHref(row.number) },
    type === "status_changed" ? { preference: "followedStatus", exempt: assignee } : undefined,
    {
      event: STATUS_EVENT_NUMBER[type],
      facts: { kind: "status", challengeNumber: row.number, challengeTitle: row.title, statusLabel: CHALLENGE_STATUS_LABEL[newStatus] ?? humanStatus(newStatus) },
    },
  );
}

/** §12.1 event 25 (§42.6): a challenge was closed as a duplicate — written by the mark route after
 *  commit, instead of events 3/4. Recipient routes and the per-recipient rendering live in
 *  ./notify (dispatchClosedAsDuplicate). */
export async function notifyClosedAsDuplicate(ctx: NotifyContext, notice: ClosedAsDuplicateNotification): Promise<void> {
  await dispatchClosedAsDuplicate(ctx, notice);
}

/** What the §8.3 auto-close cascade hands the event-8 dispatch. */
export interface AutoCloseInfo {
  challengeId: string;
  challengeNumber: string;
  challengeTitle: string;
  notSelectedAuthorIds: string[];
  /** The implemented solution plus every sibling just closed as not_selected. */
  solutionIds: string[];
}

/**
 * §12.1 events 3/4/5 for a SOLUTION transition, plus event 8 when the transition was
 * `implemented` and triggered the §8.3 auto-close. A solution has no assignee of its own — the
 * "assignee" of event 3 is the parent challenge's assignee (the per-challenge reviewer, §4.2),
 * exempt from the mute exactly like on a challenge.
 */
export async function notifySolutionStatusChanged(
  ctx: NotifyContext,
  solutionId: string,
  newStatus: string,
  autoClose?: AutoCloseInfo,
): Promise<void> {
  const { rows } = await ctx.pool.query<{
    number: string;
    author_ids: string[];
    challenge_number: string;
    challenge_title: string;
    challenge_author_ids: string[];
    assignee_id: string | null;
  }>(
    `select s.number::text, ${solutionAuthorIdsSql("s")} as author_ids, c.number::text as challenge_number, c.title as challenge_title,
            ${challengeAuthorIdsSql("c")} as challenge_author_ids, c.assignee_id
       from solutions s join challenges c on c.id = s.challenge_id where s.id = $1`,
    [solutionId],
  );
  const row = rows[0];
  if (!row) return;

  const where = `SOL-${row.number} on CH-${row.challenge_number} "${row.challenge_title}"`;
  const type = statusEventType(newStatus);
  const message =
    type === "rejected"
      ? `Solution ${where} was rejected.`
      : type === "needs_improvement"
        ? `Solution ${where} needs improvement — edit and resubmit.`
        : `Solution ${where} moved to ${humanStatus(newStatus)}.`;
  const assignee = row.assignee_id ? [row.assignee_id] : [];
  const recipients = type === "status_changed" ? [...row.author_ids, ...assignee, ...(await getFollowerUserIds(ctx.pool, "solution", solutionId))] : row.author_ids;
  await dispatchEvent(
    ctx,
    { parentType: "solution", parentId: solutionId },
    recipients,
    type,
    { message, link: itemHref(row.challenge_number, row.number) },
    type === "status_changed" ? { preference: "followedStatus", exempt: assignee } : undefined,
    {
      event: STATUS_EVENT_NUMBER[type],
      facts: {
        kind: "status",
        challengeNumber: row.challenge_number,
        challengeTitle: row.challenge_title,
        solutionNumber: row.number,
        statusLabel: SOLUTION_STATUS_LABEL[newStatus] ?? humanStatus(newStatus),
      },
    },
  );

  if (autoClose) await notifyAutoClose(ctx, { ...autoClose, challengeAuthorIds: row.challenge_author_ids, implementedSolutionNumber: row.number });
}

/**
 * §12.1 event 8 (solution implemented → auto-close): the CHALLENGE's team, the teams of the
 * siblings just closed as not_selected (§39.8), and the followers of the challenge and of its
 * solutions (the implemented one and every closed sibling). Non-mutable. Deduplicated and
 * visibility-filtered against the challenge by dispatchEvent.
 */
async function notifyAutoClose(ctx: NotifyContext, info: AutoCloseInfo & { challengeAuthorIds: string[]; implementedSolutionNumber: string }): Promise<void> {
  const [challengeFollowers, ...solutionFollowers] = await Promise.all([
    getFollowerUserIds(ctx.pool, "challenge", info.challengeId),
    ...info.solutionIds.map((sid) => getFollowerUserIds(ctx.pool, "solution", sid)),
  ]);
  const number = digitsOf(info.challengeNumber);
  await dispatchEvent(
    ctx,
    { parentType: "challenge", parentId: info.challengeId },
    [...info.challengeAuthorIds, ...info.notSelectedAuthorIds, ...challengeFollowers!, ...solutionFollowers.flat()],
    "solution_implemented",
    {
      message: `CH-${number} "${info.challengeTitle}" was solved — a solution was implemented.`,
      link: itemHref(number),
    },
    undefined,
    {
      event: 8,
      facts: { kind: "implemented", challengeNumber: number, challengeTitle: info.challengeTitle, solutionNumber: info.implementedSolutionNumber },
    },
  );
}

/**
 * §12.1 event 7 (assigned / unassigned, §7.3). Each party hears about their own side of the
 * change: on a reassignment the previous assignee is told they were unassigned AND the new one
 * that they were assigned. Re-assigning the same person is no change and notifies nobody.
 */
export async function notifyAssignmentChanged(
  ctx: NotifyContext,
  challenge: { id: string; number: string; title: string },
  previousAssigneeId: string | null,
  newAssigneeId: string | null,
): Promise<void> {
  if (previousAssigneeId === newAssigneeId) return;
  const number = digitsOf(challenge.number);
  const link = itemHref(number);
  const target = { parentType: "challenge", parentId: challenge.id } as const;
  if (previousAssigneeId) {
    await dispatchToUser(ctx, previousAssigneeId, "challenge_assigned", {
      message: `You were unassigned from CH-${number} "${challenge.title}".`,
      link,
    }, target);
  }
  if (newAssigneeId) {
    await dispatchToUser(ctx, newAssigneeId, "challenge_assigned", {
      message: `You were assigned to CH-${number} "${challenge.title}".`,
      link,
    }, target);
  }
}

/**
 * §45.5: the innovation board route of events 1 and 2 — everyone on the board, less the members of
 * the new item's own team (they wrote it, or event 21 told them) and less `stronger`, the people a
 * stronger route of the same event already reaches. The actor, the deactivated and anyone who cannot
 * see the item are dropped by the dispatch, as for every recipient.
 */
async function boardRoute(ctx: NotifyContext, item: NotificationTarget, stronger: readonly string[] = []): Promise<string[]> {
  const board = await getInnovationBoardUserIds(ctx.pool);
  if (board.length === 0) return [];
  const { rows } = await ctx.pool.query<{ author_ids: string[] }>(
    item.parentType === "challenge"
      ? `select ${challengeAuthorIdsSql("c")} as author_ids from challenges c where c.id = $1`
      : `select ${solutionAuthorIdsSql("s")} as author_ids from solutions s where s.id = $1`,
    [item.parentId],
  );
  const skip = new Set([...stronger, ...(rows[0]?.author_ids ?? [])]);
  return board.filter((id) => !skip.has(id));
}

/**
 * §12.1 event 2 (solution proposed): namespace admins + committee, the challenge author and the
 * challenge's followers, and the innovation board (§45.5). Visible per the challenge (its followers
 * hear about it), but ABOUT the
 * new solution: the link scrolls to it (§12.1) and the row carries it as its target, so deleting
 * the solution takes the row with it (§10.3). Mutable for the author and followers; for admins
 * and the committee it is an attention event (triage is a duty), so they are exempt — and so is the
 * board route, which has no preference at all. A person on several routes gets one row, by the
 * strongest: admin or committee (immediate), then the board (held for a digest, never muted), then
 * author or follower (held, mutable).
 */
export async function notifySolutionProposed(
  ctx: NotifyContext,
  challengeNumber: string,
  solution: { id: string; number: string },
): Promise<void> {
  const number = digitsOf(challengeNumber);
  const { rows } = await ctx.pool.query<{ id: string; title: string; namespace_id: string; author_ids: string[] }>(
    `select c.id, c.title, c.namespace_id, ${challengeAuthorIdsSql("c")} as author_ids from challenges c where c.number = $1`,
    [number],
  );
  const challenge = rows[0];
  if (!challenge) return;
  const [admins, committee, followers, board] = await Promise.all([
    getNamespaceAdminUserIds(ctx.pool, challenge.namespace_id),
    getNamespaceCommitteeUserIds(ctx.pool, challenge.namespace_id),
    getFollowerUserIds(ctx.pool, "challenge", challenge.id),
    boardRoute(ctx, { parentType: "solution", parentId: solution.id }),
  ]);
  await dispatchEvent(
    ctx,
    { parentType: "challenge", parentId: challenge.id },
    [...admins, ...committee, ...challenge.author_ids, ...followers, ...board],
    "solution_proposed",
    {
      message: `A new solution was proposed on CH-${number} "${challenge.title}".`,
      link: itemHref(number, solution.number),
      parentType: "solution",
      parentId: solution.id,
    },
    { preference: "followedSolutions", exempt: [...admins, ...committee, ...board] },
    // Held for the author, followers and the board — to admins and the committee it is an attention event.
    { event: 2, adminRoute: [...admins, ...committee], facts: { kind: "solution", challengeNumber: number, challengeTitle: challenge.title } },
  );
}

/**
 * §12.1 event 1 (challenge submitted): the namespace's admins, to triage it, and the innovation
 * board members who can see it (§45.5), who are only told. Shared by the submit route, the §25
 * `submit_challenge` tool and a public submission's Accept (§24.6), so all three fire the same event.
 * Two routes, two wordings: an admin reads "needs triage" at once; a board member who is not also an
 * admin reads "was submitted", held for their digest when they chose one.
 */
export async function notifyChallengeSubmitted(
  ctx: NotifyContext,
  challenge: { id: string; number: string; title: string; namespaceId: string },
): Promise<void> {
  // Every caller passes the display number ("CH-412"); normalize so it is prefixed exactly once.
  const number = digitsOf(challenge.number);
  const scope = { parentType: "challenge", parentId: challenge.id } as const;
  const link = `/challenges/${number}`;
  const admins = await getNamespaceAdminUserIds(ctx.pool, challenge.namespaceId);
  await dispatchEvent(ctx, scope, admins, "challenge_submitted", {
    message: `New challenge ${formatChallengeNumber(number)} "${challenge.title}" needs triage.`,
    link,
  });
  const board = await boardRoute(ctx, scope, admins);
  if (board.length === 0) return;
  await dispatchEvent(
    ctx,
    scope,
    board,
    "challenge_submitted",
    { message: boardChallengeSubmittedMessage(number, challenge.title), link },
    undefined,
    { event: 1, facts: { kind: "challenge", challengeNumber: number, challengeTitle: challenge.title } },
  );
}

/**
 * §12.1 event 28 (§45.6): each person a platform admin just added to the innovation board — never
 * the admin themselves (the actor), never on a removal. Immediate, never digested, not mutable; the
 * row names no item, so no visibility gate applies. Called after the add committed.
 */
export async function notifyBoardMembersAdded(ctx: NotifyContext, userIds: readonly string[]): Promise<void> {
  if (!ctx.actorId || userIds.length === 0) return;
  const { rows } = await ctx.pool.query<{ display_name: string }>(`select display_name from users where id = $1`, [ctx.actorId]);
  const adminName = rows[0]?.display_name ?? "A platform admin";
  for (const userId of userIds) {
    await dispatchToUser(
      ctx,
      userId,
      "innovation_board_added",
      {
        message: boardAddedMessage(adminName),
        subject: BOARD_ADDED_SUBJECT,
        emailText: boardAddedEmailText(adminName),
        link: "/profile",
        addedById: ctx.actorId,
        addedByName: adminName,
      },
      null,
    );
  }
}

/** §12.1 event 9 (challenge resubmitted, §10.1): the namespace's admins + committee, the assignee
 *  and the challenge's followers. Shared by the resubmit route and the §25 `resubmit` tool. */
export async function notifyChallengeResubmitted(
  ctx: NotifyContext,
  number: string,
  result: { challengeId: string; namespaceId: string; title: string; assigneeId: string | null },
): Promise<void> {
  const [admins, committee, followers] = await Promise.all([
    getNamespaceAdminUserIds(ctx.pool, result.namespaceId),
    getNamespaceCommitteeUserIds(ctx.pool, result.namespaceId),
    getFollowerUserIds(ctx.pool, "challenge", result.challengeId),
  ]);
  const candidates = [...admins, ...committee, ...(result.assigneeId ? [result.assigneeId] : []), ...followers];
  await dispatchEvent(ctx, { parentType: "challenge", parentId: result.challengeId }, candidates, "status_changed", {
    message: `${formatChallengeNumber(number)} "${result.title}" was resubmitted for review.`,
    link: `/challenges/${digitsOf(number)}`,
  });
}

/** §12.1 event 9 for a solution: the parent namespace's admins + committee, the parent
 *  challenge's assignee and the solution's followers. */
export async function notifySolutionResubmitted(
  ctx: NotifyContext,
  number: string,
  result: { solutionId: string; namespaceId: string; challengeNumber: string; challengeTitle: string; assigneeId: string | null },
): Promise<void> {
  const [admins, committee, followers] = await Promise.all([
    getNamespaceAdminUserIds(ctx.pool, result.namespaceId),
    getNamespaceCommitteeUserIds(ctx.pool, result.namespaceId),
    getFollowerUserIds(ctx.pool, "solution", result.solutionId),
  ]);
  const candidates = [...admins, ...committee, ...(result.assigneeId ? [result.assigneeId] : []), ...followers];
  await dispatchEvent(ctx, { parentType: "solution", parentId: result.solutionId }, candidates, "status_changed", {
    message: `${formatSolutionNumber(number)} on ${result.challengeNumber} "${result.challengeTitle}" was resubmitted for review.`,
    link: `/challenges/${digitsOf(result.challengeNumber)}#SOL-${digitsOf(number)}`,
  });
}

/**
 * §12.1 event 6 (comment posted), coalesced: the item author, its other commenters and followers —
 * never the commenter. Messages reference the parent CHALLENGE (solutions have no title); the
 * recipients are scoped to the comment's actual parent. A reply (§10.2) also counts as a reply for
 * the author of the comment it answers (`replyToAuthorId`). Shared by the comments route and the
 * §25 `post_comment` tool. `mentionedIds` are the people this comment's event 27 was written for
 * (§44.6): they get that notice INSTEAD of this one, so they are left out here — the comment opens
 * no row for them and neither refreshes nor counts in one they already hold.
 */
export async function notifyCommentPosted(
  ctx: NotifyContext,
  parentType: "challenge" | "solution",
  parentId: string,
  commenterId: string,
  replyToAuthorId: string | null = null,
  mentionedIds: readonly string[] = [],
): Promise<void> {
  const item =
    parentType === "challenge"
      ? await ctx.pool
          .query<{ id: string; number: string; title: string; author_ids: string[] }>(
            `select c.id, c.number::text, c.title, ${challengeAuthorIdsSql("c")} as author_ids from challenges c where c.id = $1`,
            [parentId],
          )
          .then((r) =>
            r.rows[0]
              ? { id: r.rows[0].id, authorIds: r.rows[0].author_ids, challengeId: r.rows[0].id, challengeNumber: r.rows[0].number, challengeTitle: r.rows[0].title, solutionNumber: null }
              : null,
          )
      : await ctx.pool
          .query<{ id: string; number: string; author_ids: string[]; challenge_id: string; challenge_number: string; challenge_title: string }>(
            `select s.id, s.number::text as number, ${solutionAuthorIdsSql("s")} as author_ids, c.id as challenge_id, c.number::text as challenge_number,
                    c.title as challenge_title
               from solutions s join challenges c on c.id = s.challenge_id where s.id = $1`,
            [parentId],
          )
          .then((r) =>
            r.rows[0]
              ? {
                  id: r.rows[0].id,
                  authorIds: r.rows[0].author_ids,
                  challengeId: r.rows[0].challenge_id,
                  challengeNumber: r.rows[0].challenge_number,
                  challengeTitle: r.rows[0].challenge_title,
                  // §12.1 deep link: a solution resolves to its parent challenge page, scrolled to it.
                  solutionNumber: r.rows[0].number,
                }
              : null,
          );
  if (!item) return;
  const { rows: who } = await ctx.pool.query<{ display_name: string }>(`select display_name from users where id = $1`, [commenterId]);

  const [otherCommenters, followers] = await Promise.all([
    getOtherCommenterUserIds(ctx.pool, parentType, item.id),
    getFollowerUserIds(ctx.pool, parentType, item.id),
  ]);
  await dispatchCoalescedComment(
    ctx,
    // The author of a comment answered is always among the other commenters (§10.2). The item's
    // authors are its whole team (§39.8). §44.6: a person told by event 27 is not told again here.
    [...item.authorIds, ...otherCommenters, ...followers].filter((id) => !mentionedIds.includes(id)),
    {
      parentType,
      parentId: item.id,
      challengeId: item.challengeId,
      challengeNumber: formatChallengeNumber(item.challengeNumber),
      challengeTitle: item.challengeTitle,
      latestBy: who[0]?.display_name ?? "Someone",
      link: itemHref(item.challengeNumber, item.solutionNumber),
      replyToAuthorId,
    },
    // §12.1: mutable for every recipient route — an author who mutes it hears no comments on
    // their own item either.
    { preference: "followedComments" },
  );
}

/**
 * §12.1 event 16 (hyped, §26.6): the hyped item's authors only — every member of its team (§39.8).
 * Shared by the hype route; called after the hype committed. `hype` is the item's points after this
 * hype.
 */
export async function notifyHyped(ctx: NotifyContext, parentType: "challenge" | "solution", parentId: string, hyperId: string, hype: number): Promise<void> {
  const { rows } = await ctx.pool.query<{
    author_ids: string[];
    challenge_id: string;
    challenge_number: string;
    challenge_title: string;
    solution_number: string | null;
  }>(
    parentType === "challenge"
      ? `select ${challengeAuthorIdsSql("c")} as author_ids, c.id as challenge_id, c.number::text as challenge_number, c.title as challenge_title,
                null::text as solution_number
           from challenges c where c.id = $1`
      : `select ${solutionAuthorIdsSql("s")} as author_ids, c.id as challenge_id, c.number::text as challenge_number, c.title as challenge_title,
                s.number::text as solution_number
           from solutions s join challenges c on c.id = s.challenge_id where s.id = $1`,
    [parentId],
  );
  const item = rows[0];
  if (!item) return;
  const { rows: who } = await ctx.pool.query<{ display_name: string }>(`select display_name from users where id = $1`, [hyperId]);
  const challengeNumber = formatChallengeNumber(item.challenge_number);
  const itemNumber = item.solution_number ? formatSolutionNumber(item.solution_number) : challengeNumber;
  const itemLabel = item.solution_number
    ? `solution ${itemNumber} on ${challengeNumber} "${item.challenge_title}"`
    : `challenge ${challengeNumber} "${item.challenge_title}"`;
  await dispatchCoalescedHype(ctx, item.author_ids, {
    parentType,
    parentId,
    challengeId: item.challenge_id,
    itemNumber,
    itemLabel,
    latestBy: who[0]?.display_name ?? "Someone",
    hype,
    link: itemHref(item.challenge_number, item.solution_number),
    challengeNumber,
    challengeTitle: item.challenge_title,
    solutionNumber: item.solution_number,
  });
}

/**
 * §12.1 event 24 (affects them too, §41.6): the challenge's authors only — every member of its team
 * (§39.8). The route calls it after the commit, and only for a person's FIRST mark on the challenge,
 * so a mark toggled off and on never notifies twice. An external challenge has no author: nobody.
 */
export async function notifyAffected(
  ctx: NotifyContext,
  challengeId: string,
  markerId: string,
  numbers: { headcount: number; reach: number; people: number },
): Promise<void> {
  const { rows } = await ctx.pool.query<{ author_ids: string[]; number: string; title: string }>(
    `select ${challengeAuthorIdsSql("c")} as author_ids, c.number::text, c.title from challenges c where c.id = $1`,
    [challengeId],
  );
  const item = rows[0];
  if (!item || item.author_ids.length === 0) return;
  const { rows: who } = await ctx.pool.query<{ display_name: string }>(`select display_name from users where id = $1`, [markerId]);
  await dispatchCoalescedAffected(ctx, item.author_ids, {
    challengeId,
    challengeNumber: formatChallengeNumber(item.number),
    challengeTitle: item.title,
    latestBy: who[0]?.display_name ?? "Someone",
    headcount: numbers.headcount,
    reach: numbers.reach,
    people: numbers.people,
    link: itemHref(item.number),
  });
}

/**
 * §12.1 event 33 (§41.11): an admin removed a person's "affects me too" mark — that person only, in
 * the app only (an inbox row and no outbox row, so no e-mail and nothing for a digest), with no
 * preference. The line names the challenge and never the admin; the reason rides on the row's second
 * line. The usual drops apply: a deactivated or erased marker, or one who can no longer see the
 * challenge, gets nothing — the mark is gone all the same. Called after the removal committed.
 * Returns whether the row was written.
 */
export async function notifyAffectedRemoved(ctx: NotifyContext, challengeId: string, markerId: string, reason: string): Promise<boolean> {
  const { rows } = await ctx.pool.query<{ number: string; title: string }>(`select c.number::text, c.title from challenges c where c.id = $1`, [challengeId]);
  const item = rows[0];
  if (!item) return false;
  const number = formatChallengeNumber(item.number);
  const written = await dispatchInAppEvent(ctx, { parentType: "challenge", parentId: challengeId }, [markerId], "affected_removed", {
    message: affectedRemovedNotificationMessage(number, item.title),
    // The bell's muted second line (§12.2) — plain text, quoted.
    detail: `"${reason}"`,
    link: itemHref(item.number),
    parentType: "challenge",
    parentId: challengeId,
    number,
    title: item.title,
    reason,
  });
  return written > 0;
}

/** What caused an event-18 evaluation (§34.5): the challenge's opening (its first entry into
 *  `valid`), topics added while it is `valid`, or its visibility changing while it is `valid`. */
export type TopicTrigger =
  | { via: "opening" }
  | { via: "topic_added"; topicIds: readonly string[] }
  | { via: "widened"; previousVisibility: ChallengeVisibility };

/**
 * §12.1 event 18 (§34.5): tell the followers of a challenge's relevant topics — every active topic
 * on it, or only the added ones — that it is open for solutions. Called after the triggering change
 * committed, by every path that can cause one: a status change (detail page and bulk), an admin's
 * re-tag (detail page and bulk) and a visibility change. Sends nothing unless the challenge is
 * `valid`, not trashed, and its namespace is not archived (it then accepts no solutions, §4.1);
 * followers who were already told about it (`topic_notices`) are left out up front.
 */
export async function notifyTopicFollowers(ctx: NotifyContext, challengeId: string, trigger: TopicTrigger): Promise<void> {
  // §49.9 decision 18: the campaign route (event 36) is evaluated first and writes the shared
  // marker, so a person who follows both the campaign and a topic hears once — by event 36. A
  // re-tag is no campaign trigger. A failure there is logged and the topic route still runs.
  if (trigger.via === "opening" || trigger.via === "widened") {
    await notifyCampaignFollowers(ctx, challengeId, trigger).catch(logNotifyFailure("campaign notification failed"));
  }
  const { rows } = await ctx.pool.query<{
    number: string;
    title: string;
    status: string;
    trashed: boolean;
    archived: boolean;
    slug: string;
    author_id: string | null;
    is_anonymous: boolean;
    author_display_name: string | null;
    company: string | null;
    team: TeamMemberRow[];
  }>(
    `select c.number::text, c.title, c.status, c.trashed_at is not null as trashed, ns.archived_at is not null as archived, ns.slug,
            c.author_id, c.is_anonymous, u.display_name as author_display_name, ps.company, ${challengeTeamJsonSql("c")} as team
       from challenges c
       join namespaces ns on ns.id = c.namespace_id
       left join users u on u.id = c.author_id
       left join public_submissions ps on ps.id = c.public_submission_id
      where c.id = $1`,
    [challengeId],
  );
  const challenge = rows[0];
  if (!challenge || challenge.status !== "valid" || challenge.trashed || challenge.archived) return;

  const onlyTopics = trigger.via === "topic_added" ? [...trigger.topicIds] : null;
  if (onlyTopics !== null && onlyTopics.length === 0) return;
  // Each follower of a relevant ACTIVE topic, with the names of the relevant topics they follow;
  // a retired topic never triggers (§34.2).
  const { rows: follows } = await ctx.pool.query<{ user_id: string; names: string[] }>(
    `select f.user_id, array_agg(t.name order by lower(t.name)) as names
       from challenge_topics ct
       join topics t on t.id = ct.topic_id and t.active
       join topic_follows f on f.topic_id = t.id
      where ct.challenge_id = $1
        and ($2::uuid[] is null or t.id = any($2::uuid[]))
        and not exists (select 1 from topic_notices n where n.challenge_id = $1 and n.user_id = f.user_id)
      group by f.user_id`,
    [challengeId, onlyTopics],
  );
  if (follows.length === 0) return;

  await dispatchTopicNotices(ctx, {
    challenge: {
      id: challengeId,
      number: challenge.number,
      title: challenge.title,
      namespaceSlug: challenge.slug,
      // §39.7: the first member plus "and N others", masked per §9.
      author: teamDisplayText({
        isAnonymous: challenge.is_anonymous,
        authorId: challenge.author_id,
        authorDisplayName: challenge.author_display_name,
        externalCompany: challenge.company,
        team: challenge.team,
      }),
    },
    followers: new Map(follows.map((r) => [r.user_id, r.names])),
    authorIds: challenge.team.map((m) => m.id),
    via: trigger.via,
    ...(trigger.via === "widened" ? { previousVisibility: trigger.previousVisibility } : {}),
  });
}

/** What caused an event-36 evaluation (§49.9): the challenge's opening, its visibility widening
 *  while it is `valid`, or an admin putting a `valid` challenge into a campaign. A re-tag
 *  (`topic_added`) is accepted for convenience and sends nothing. */
export type CampaignTrigger = TopicTrigger | { via: "campaign_added" };

/**
 * §12.1 event 36 (§49.9): tell the followers of the challenge's campaign that it is open for
 * solutions. Called after the triggering change committed — by notifyTopicFollowers for an opening
 * or a widening (so every path that fires event 18 fires this first), and by the admin's campaign
 * curation (detail page and bulk) with `campaign_added`. Sends nothing unless the challenge is
 * `valid`, not trashed, its namespace is not archived, and it is in a campaign; followers who were
 * already told about it — by event 18 or 36 (`topic_notices`) — are left out up front.
 */
export async function notifyCampaignFollowers(ctx: NotifyContext, challengeId: string, trigger: CampaignTrigger): Promise<void> {
  if (trigger.via === "topic_added") return;
  const { rows } = await ctx.pool.query<{
    number: string;
    title: string;
    status: string;
    trashed: boolean;
    archived: boolean;
    slug: string;
    author_id: string | null;
    is_anonymous: boolean;
    author_display_name: string | null;
    company: string | null;
    team: TeamMemberRow[];
    campaign_id: string | null;
    campaign_title: string | null;
    campaign_scope: CampaignScope | null;
    campaign_namespace_id: string | null;
    campaign_starts_at: Date | null;
    campaign_ends_at: Date | null;
  }>(
    `select c.number::text, c.title, c.status, c.trashed_at is not null as trashed, ns.archived_at is not null as archived, ns.slug,
            c.author_id, c.is_anonymous, u.display_name as author_display_name, ps.company, ${challengeTeamJsonSql("c")} as team,
            k.id as campaign_id, k.title as campaign_title, k.scope as campaign_scope, k.namespace_id as campaign_namespace_id,
            k.starts_at as campaign_starts_at, k.ends_at as campaign_ends_at
       from challenges c
       join namespaces ns on ns.id = c.namespace_id
       left join campaigns k on k.id = c.campaign_id
       left join users u on u.id = c.author_id
       left join public_submissions ps on ps.id = c.public_submission_id
      where c.id = $1`,
    [challengeId],
  );
  const challenge = rows[0];
  if (!challenge || challenge.status !== "valid" || challenge.trashed || challenge.archived || !challenge.campaign_id) return;

  const { rows: follows } = await ctx.pool.query<{ user_id: string }>(
    `select f.user_id from campaign_follows f
      where f.campaign_id = $1
        and not exists (select 1 from topic_notices n where n.challenge_id = $2 and n.user_id = f.user_id)`,
    [challenge.campaign_id, challengeId],
  );
  if (follows.length === 0) return;

  await dispatchCampaignNotices(ctx, {
    challenge: {
      id: challengeId,
      number: challenge.number,
      title: challenge.title,
      namespaceSlug: challenge.slug,
      // §39.7: the first member plus "and N others", masked per §9.
      author: teamDisplayText({
        isAnonymous: challenge.is_anonymous,
        authorId: challenge.author_id,
        authorDisplayName: challenge.author_display_name,
        externalCompany: challenge.company,
        team: challenge.team,
      }),
    },
    campaign: {
      id: challenge.campaign_id,
      title: challenge.campaign_title!,
      scope: challenge.campaign_scope!,
      namespaceId: challenge.campaign_namespace_id,
      startsAt: challenge.campaign_starts_at!,
      endsAt: challenge.campaign_ends_at!,
    },
    followers: follows.map((r) => r.user_id),
    authorIds: challenge.team.map((m) => m.id),
    via: trigger.via,
    ...(trigger.via === "widened" ? { previousVisibility: trigger.previousVisibility } : {}),
  });
}

/** What an event-21 message names: the item ("CH-12" / "SOL-34") and its parent challenge. */
interface TeamItemRef {
  itemNumber: string;
  challengeNumber: string;
  challengeTitle: string;
  solutionNumber: string | null;
}

/** The item a create's co-authors were added to, read after the commit. */
async function teamItemRef(ctx: NotifyContext, target: NotificationTarget): Promise<TeamItemRef | null> {
  const { rows } = await ctx.pool.query<{ challenge_number: string; challenge_title: string; solution_number: string | null }>(
    target.parentType === "challenge"
      ? `select c.number::text as challenge_number, c.title as challenge_title, null::text as solution_number from challenges c where c.id = $1`
      : `select c.number::text as challenge_number, c.title as challenge_title, s.number::text as solution_number
           from solutions s join challenges c on c.id = s.challenge_id where s.id = $1`,
    [target.parentId],
  );
  const r = rows[0];
  if (!r) return null;
  return {
    itemNumber: r.solution_number ? formatSolutionNumber(r.solution_number) : formatChallengeNumber(r.challenge_number),
    challengeNumber: r.challenge_number,
    challengeTitle: r.challenge_title,
    solutionNumber: r.solution_number,
  };
}

/**
 * §12.1 event 21 (§39.8): "Ana Petrova added you as a co-author of SOL-34" — to the one person another
 * member added or removed, in-app and by e-mail (the subject is the same line; the body carries the
 * number, the title, the actor's name and the link). Immediate, never digested, not mutable; the
 * daily e-mail cap and the drops live in dispatchTeamChange. Called after the change committed.
 */
export async function notifyTeamChange(
  ctx: NotifyContext,
  change: { userId: string; change: "added" | "removed"; target: NotificationTarget } & TeamItemRef,
): Promise<void> {
  if (!ctx.actorId) return;
  const { rows } = await ctx.pool.query<{ display_name: string }>(`select display_name from users where id = $1`, [ctx.actorId]);
  const message = teamChangeMessage(rows[0]?.display_name ?? "Someone", change.change, change.itemNumber);
  const where = change.solutionNumber
    ? `${change.itemNumber} on ${formatChallengeNumber(change.challengeNumber)} "${change.challengeTitle}"`
    : `${change.itemNumber} "${change.challengeTitle}"`;
  await dispatchTeamChange(
    ctx,
    change.userId,
    { message, subject: message, emailDetail: where, link: itemHref(change.challengeNumber, change.solutionNumber) },
    change.target,
  );
}

/** §12.1 event 21 for a create with co-authors: one per co-author, with the creator as the actor. */
export async function notifyCoAuthorsAdded(ctx: NotifyContext, target: NotificationTarget, coAuthorIds: readonly string[]): Promise<void> {
  if (coAuthorIds.length === 0) return;
  const ref = await teamItemRef(ctx, target);
  if (!ref) return;
  for (const userId of coAuthorIds) await notifyTeamChange(ctx, { userId, change: "added", target, ...ref });
}

/**
 * §12.1 event 22 (§40.6): each invitation of a send, to its invitee — "Ana Petrova invited you to
 * propose a solution to CH-412 …", the note quoted on the bell's second line. The e-mail adds the
 * namespace, the author masked per §9 (or the §24.6 label) and the note in full, never the
 * description. An invitee who chose *Not for me* on the challenge gets nothing (§40.3); the mute, the
 * drops and the daily e-mail cap live in dispatchInvitation. Called after the send committed.
 */
export async function notifyInvited(ctx: NotifyContext, challengeId: string, invitations: readonly { inviteeId: string; note: string | null }[]): Promise<void> {
  if (!ctx.actorId || invitations.length === 0) return;
  const { rows } = await ctx.pool.query<{
    number: string;
    title: string;
    slug: string;
    author_id: string | null;
    is_anonymous: boolean;
    author_display_name: string | null;
    company: string | null;
    team: TeamMemberRow[];
  }>(
    `select c.number::text, c.title, ns.slug, c.author_id, c.is_anonymous, u.display_name as author_display_name, ps.company,
            ${challengeTeamJsonSql("c")} as team
       from challenges c
       join namespaces ns on ns.id = c.namespace_id
       left join users u on u.id = c.author_id
       left join public_submissions ps on ps.id = c.public_submission_id
      where c.id = $1`,
    [challengeId],
  );
  const challenge = rows[0];
  if (!challenge) return;
  const { rows: who } = await ctx.pool.query<{ display_name: string }>(`select display_name from users where id = $1`, [ctx.actorId]);
  const inviterName = who[0]?.display_name ?? "Someone";
  const { rows: dismissed } = await ctx.pool.query<{ user_id: string }>(
    `select user_id from challenge_invitation_dismissals where challenge_id = $1 and user_id = any($2::uuid[])`,
    [challengeId, invitations.map((i) => i.inviteeId)],
  );
  const silenced = new Set(dismissed.map((r) => r.user_id));
  const author = teamDisplayText({
    isAnonymous: challenge.is_anonymous,
    authorId: challenge.author_id,
    authorDisplayName: challenge.author_display_name,
    externalCompany: challenge.company,
    team: challenge.team,
  });
  for (const invitation of invitations) {
    if (silenced.has(invitation.inviteeId)) continue;
    const note = invitation.note;
    await dispatchInvitation(ctx, invitation.inviteeId, challengeId, {
      message: invitationMessage(inviterName, challenge.number, challenge.title),
      subject: invitationSubject(inviterName, challenge.number),
      // The bell's second line (§40.6), and the e-mail's lines under the message.
      ...(note ? { detail: `"${inboxNote(note)}"` } : {}),
      emailDetail: `In /${challenge.slug} · submitted by ${author}${note ? `\n\n${inviterName}'s note:\n"${note}"` : ""}`,
      link: itemHref(challenge.number),
      parentType: "challenge",
      parentId: challengeId,
      challengeId,
      number: formatChallengeNumber(challenge.number),
      title: challenge.title,
      inviterId: ctx.actorId,
      inviterName,
      note,
    });
  }
}

/**
 * §12.1 event 23 (§40.6): each invitation a solution paid off, to its inviter — in-app only, written
 * whether or not gamification is on, with no preference. Naming the invitee is safe: the solution is
 * named and, out of `proposed`, visible to anyone who can see the challenge — which the visibility
 * drop checks for the inviter. Called after the transition or the self-reveal committed.
 */
export async function notifyInvitationPayoffs(ctx: NotifyContext, payoffs: readonly InvitationPayoff[]): Promise<void> {
  if (payoffs.length === 0) return;
  const { rows } = await ctx.pool.query<{ id: string; solution_number: string; challenge_number: string; invitee_name: string }>(
    `select i.id::text as id, s.number::text as solution_number, c.number::text as challenge_number, u.display_name as invitee_name
       from challenge_invitations i
       join solutions s on s.id = i.paid_off_solution_id
       join challenges c on c.id = s.challenge_id
       join users u on u.id = i.invitee_id
      where i.id = any($1::bigint[])`,
    [payoffs.map((p) => p.invitationId)],
  );
  const facts = new Map(rows.map((r) => [r.id, r]));
  for (const payoff of payoffs) {
    const f = facts.get(payoff.invitationId);
    if (!f) continue;
    await dispatchInAppEvent(ctx, { parentType: "solution", parentId: payoff.solutionId }, [payoff.inviterId], "invitation_paid_off", {
      message: invitationPaidOffMessage(f.invitee_name, f.solution_number, f.challenge_number),
      link: itemHref(f.challenge_number, f.solution_number),
      parentType: "solution",
      parentId: payoff.solutionId,
      challengeId: payoff.challengeId,
      inviteeName: f.invitee_name,
      challengeNumber: formatChallengeNumber(f.challenge_number),
      solutionNumber: formatSolutionNumber(f.solution_number),
    });
  }
}

/**
 * §12.1 event 26 (§43.6): each mention a save or a status change just settled, to its person — "Ana
 * Petrova mentioned you in SOL-34 on CH-412 …", or "You were mentioned in …" when the notice names
 * no sender: the solution is anonymous (invariant 3), or the sender has been erased. A member of the
 * solution's team is passed over (§43 decision 11); the other silent cases — deactivated, erased,
 * out of sight, muted — are dispatchMention's drops. The e-mail adds the namespace and never quotes
 * the solution's text. Called after the triggering transaction committed.
 */
export async function notifyMentioned(ctx: NotifyContext, solutionId: string, settled: readonly SettledMention[]): Promise<void> {
  if (settled.length === 0) return;
  const { rows } = await ctx.pool.query<{
    solution_number: string;
    is_anonymous: boolean;
    author_ids: string[];
    challenge_id: string;
    challenge_number: string;
    challenge_title: string;
    slug: string;
  }>(
    `select s.number::text as solution_number, s.is_anonymous, ${solutionAuthorIdsSql("s")} as author_ids,
            c.id as challenge_id, c.number::text as challenge_number, c.title as challenge_title, ns.slug
       from solutions s
       join challenges c on c.id = s.challenge_id
       join namespaces ns on ns.id = c.namespace_id
      where s.id = $1`,
    [solutionId],
  );
  const solution = rows[0];
  if (!solution) return;
  const senderIds = [...new Set(settled.map((m) => m.mentionedBy).filter((id): id is string => id !== null))];
  const { rows: senders } =
    solution.is_anonymous || senderIds.length === 0
      ? { rows: [] as { id: string; display_name: string }[] }
      : await ctx.pool.query<{ id: string; display_name: string }>(`select id, display_name from users where id = any($1::uuid[]) and scrubbed_at is null`, [senderIds]);
  const senderNames = new Map(senders.map((r) => [r.id, r.display_name]));
  for (const mention of settled) {
    if (solution.author_ids.includes(mention.userId)) continue;
    const senderName = mention.mentionedBy ? (senderNames.get(mention.mentionedBy) ?? null) : null;
    await dispatchMention(ctx, mention.userId, mention.mentionedBy, solutionId, {
      message: mentionedMessage(senderName, solution.solution_number, solution.challenge_number, solution.challenge_title),
      subject: mentionedSubject(senderName, solution.solution_number),
      emailDetail: `In /${solution.slug}`,
      link: itemHref(solution.challenge_number, solution.solution_number),
      parentType: "solution",
      parentId: solutionId,
      challengeId: solution.challenge_id,
      challengeNumber: formatChallengeNumber(solution.challenge_number),
      solutionNumber: formatSolutionNumber(solution.solution_number),
      title: solution.challenge_title,
      // Both null when the notice names no sender — the payload never holds what the line hides.
      mentionerId: senderName ? mention.mentionedBy : null,
      mentionerName: senderName,
    });
  }
}

/**
 * §12.1 event 27 (§44.6): each person a comment save just gave a mention row, told at once — "Ana
 * Petrova mentioned you in a comment on CH-412 …", or "… on SOL-34 on CH-412 …" on a solution's
 * thread. Comments are never anonymous (§9), so the commenter is always named; the item's own author
 * never is. The link opens the challenge at the comment itself. The e-mail adds the namespace and
 * never quotes the comment (§44 decision 16). The silent cases — muted, deactivated, erased, out of
 * sight — are dispatchCommentMention's drops. Called after the save committed; returns the people
 * who were told, whom the caller leaves out of the comment's event 6.
 */
export async function notifyCommentMentioned(
  ctx: NotifyContext,
  comment: { id: string; parentType: "challenge" | "solution"; parentId: string; authorId: string },
  userIds: readonly string[],
): Promise<string[]> {
  if (userIds.length === 0) return [];
  // §44.6: nobody is pointed at a comment that is gone — a delete that landed after the save
  // already ran its cleanup, so a removed comment is not notified about at all.
  const { rows: live } = await ctx.pool.query(`select 1 from comments where id = $1 and deleted_at is null`, [comment.id]);
  if (live.length === 0) return [];
  const { rows } = await ctx.pool.query<{ challenge_id: string; challenge_number: string; challenge_title: string; solution_number: string | null; slug: string; sender: string | null }>(
    comment.parentType === "challenge"
      ? `select c.id as challenge_id, c.number::text as challenge_number, c.title as challenge_title, null::text as solution_number, ns.slug,
                (select display_name from users where id = $2) as sender
           from challenges c join namespaces ns on ns.id = c.namespace_id where c.id = $1`
      : `select c.id as challenge_id, c.number::text as challenge_number, c.title as challenge_title, s.number::text as solution_number, ns.slug,
                (select display_name from users where id = $2) as sender
           from solutions s join challenges c on c.id = s.challenge_id join namespaces ns on ns.id = c.namespace_id where s.id = $1`,
    [comment.parentId, comment.authorId],
  );
  const item = rows[0];
  if (!item) return [];
  const place = { challengeNumber: item.challenge_number, solutionNumber: item.solution_number, challengeTitle: item.challenge_title };
  const senderName = item.sender || "Someone";
  const told: string[] = [];
  for (const userId of userIds) {
    const written = await dispatchCommentMention({ ...ctx, actorId: comment.authorId }, userId, { parentType: comment.parentType, parentId: comment.parentId }, {
      message: commentMentionedMessage(senderName, place),
      subject: commentMentionedSubject(senderName, place),
      emailDetail: `In /${item.slug}`,
      link: commentHref(item.challenge_number, comment.id),
      parentType: comment.parentType,
      parentId: comment.parentId,
      commentId: comment.id,
      challengeId: item.challenge_id,
      challengeNumber: formatChallengeNumber(item.challenge_number),
      solutionNumber: item.solution_number === null ? null : formatSolutionNumber(item.solution_number),
      title: item.challenge_title,
      mentionerId: comment.authorId,
      mentionerName: senderName,
    });
    if (written) told.push(userId);
  }
  return told;
}

/** Notification failures are logged, never thrown — the state change already committed. */
// ── §48.9: impact tracking — events 31 and 32 ───────────────────────────────────────────

interface ImpactSolutionRef {
  number: string;
  author_ids: string[];
  challenge_id: string;
  challenge_number: string;
  challenge_title: string;
  namespace_id: string;
  assignee_id: string | null;
}

async function impactSolutionRef(ctx: NotifyContext, solutionId: string): Promise<ImpactSolutionRef | null> {
  const { rows } = await ctx.pool.query<ImpactSolutionRef>(
    `select s.number::text, ${solutionAuthorIdsSql("s")} as author_ids, c.id as challenge_id, c.number::text as challenge_number,
            c.title as challenge_title, c.namespace_id, c.assignee_id
       from solutions s join challenges c on c.id = s.challenge_id where s.id = $1`,
    [solutionId],
  );
  return rows[0] ?? null;
}

/**
 * §12.1 event 31: a solution just became `implemented` and nobody has recorded what it delivered —
 * the challenge's assignee and the solution's team, never the person who made the status change.
 * The caller decides WHETHER (the store stamps `impact_asked_at`, so it is once per solution).
 * Actionable: immediate, never digested, not mutable.
 */
export async function notifyImpactAsked(ctx: NotifyContext, solutionId: string): Promise<void> {
  const row = await impactSolutionRef(ctx, solutionId);
  if (!row) return;
  const sol = formatSolutionNumber(row.number);
  await dispatchEvent(ctx, { parentType: "solution", parentId: solutionId }, [row.assignee_id, ...row.author_ids], "impact_asked", {
    message: impactAskMessage(sol, formatChallengeNumber(row.challenge_number), row.challenge_title),
    subject: impactAskSubject(sol),
    link: itemHref(row.challenge_number, row.number),
  });
}

/**
 * §12.1 event 32: a solution's impact was recorded, changed or cleared — the challenge's assignee
 * and the admins of its namespace, never the actor, the solution's authors or platform admins as
 * such. The line names nobody and carries no figures, so an anonymous author who recorded their own
 * solution's impact stays anonymous (§48 decision 8).
 */
export async function notifyImpactChanged(ctx: NotifyContext, solutionId: string, change: ImpactChange): Promise<void> {
  const row = await impactSolutionRef(ctx, solutionId);
  if (!row) return;
  const admins = await getNamespaceOwnAdminUserIds(ctx.pool, row.namespace_id);
  await dispatchCoalescedImpact(ctx, [row.assignee_id, ...admins], {
    solutionId,
    challengeId: row.challenge_id,
    message: impactChangedMessage(formatSolutionNumber(row.number), change),
    link: itemHref(row.challenge_number, row.number),
    challengeNumber: row.challenge_number,
    challengeTitle: row.challenge_title,
    solutionNumber: row.number,
  });
}

export function logNotifyFailure(msg: string): (err: unknown) => void {
  return (err) => console.error(JSON.stringify({ level: "error", msg, error: String(err) }));
}
