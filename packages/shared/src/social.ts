// Phase 3 domain logic (INNOBOX_SPEC.md §10.2 comments, §12 notifications/follows, §7.3
// assignment): pure rules only — DB access (followers, recipients, membership) stays in the
// caller. Comments/likes are never anonymous (§9); notifications must be anonymity-safe,
// which callers satisfy by building `message` from already-masked display data.
import { CHALLENGE_TERMINAL_STATUSES, type ChallengeStatus } from "./challenges.js";
import { stripMentionMarks } from "./mentions.js";

// ── Comments (§10.2) ─────────────────────────────────────────────────────────────────────

export const COMMENT_BODY_MAX = 5_000;
const COMMENT_EDIT_WINDOW_MS = 15 * 60 * 1000;

export type CommentResult<T> = { ok: true; value: T } | { ok: false; error: string };

/**
 * A submitted comment as display text (§44.5): U+E000 and U+E001 are removed first, so nothing a
 * person types or pastes can be read back as a mention; line breaks are stored as a single line
 * feed; and the 5 000-character limit is checked on what is left after trimming — the text as its
 * author typed it, before any mention becomes a token.
 */
export function validateCommentBody(body: unknown): CommentResult<string> {
  if (typeof body !== "string") return { ok: false, error: "comment body is required" };
  const trimmed = stripMentionMarks(body).replace(/\r\n?/g, "\n").trim();
  if (trimmed === "") return { ok: false, error: "comment body is required" };
  if (trimmed.length > COMMENT_BODY_MAX) {
    return { ok: false, error: `comment must be at most ${COMMENT_BODY_MAX} characters` };
  }
  return { ok: true, value: trimmed };
}

/** Owner edit/delete window: 15 minutes from posting (§10.2). Admin moderation bypasses this
 *  entirely via a separate permission check (isNamespaceAdmin), not this function. */
export function canEditOwnComment(comment: { authorId: string; createdAt: Date }, viewerId: string, now: Date): boolean {
  if (comment.authorId !== viewerId) return false;
  return now.getTime() - comment.createdAt.getTime() <= COMMENT_EDIT_WINDOW_MS;
}

// ── Assignment (§7.3) ────────────────────────────────────────────────────────────────────

/** Assignment is possible from awaiting_triage onward, blocked once terminal. */
export function canAssignAtStatus(status: ChallengeStatus): boolean {
  return !CHALLENGE_TERMINAL_STATUSES.has(status);
}

// ── Likes (§8.3) ─────────────────────────────────────────────────────────────────────────

/** §8.3: while a challenge is closed — `solved`, `rejected`, `withdrawn` or `duplicate` (§42) —
 *  likes are frozen, on the challenge itself and on its solutions. Existing counts stay displayed;
 *  no like or unlike lands. A move back to an open status (an admin override, or the §10.3
 *  winner-delete revert to `valid`) unfreezes them. */
export function areLikesFrozen(challengeStatus: ChallengeStatus): boolean {
  return challengeStatus === "solved" || challengeStatus === "rejected" || challengeStatus === "withdrawn" || challengeStatus === "duplicate";
}

// ── Notifications (§12.1) ────────────────────────────────────────────────────────────────

export const NOTIFICATION_TYPES = [
  "challenge_submitted",
  "solution_proposed",
  "status_changed",
  "rejected",
  "needs_improvement",
  "comment_posted",
  "challenge_assigned",
  "challenge_unassigned",
  "solution_implemented",
  "attachment_scan_failed",
  // §14.7: the platform admins' coalesced system-log alert — in-app only, never e-mailed.
  "system_error",
  // §12.1 event 12: the successor's one summary item when a GDPR erasure (§3) hands over
  // the erased user's open assignments.
  "assignments_transferred",
  // §12.1 event 13 / §23.7: a badge, a badge tier or a level — in-app only, never e-mailed.
  "achievement_earned",
  // §12.1 event 14 / §24.5: a public submission was confirmed and waits for review — platform
  // admins only, an admin attention event (never muted).
  "public_submission_confirmed",
  // §12.1 event 15 / §4.3: a `people` challenge was shared with the recipient — written by the
  // shared challenge-access-db helper (web and worker), immediate, never digested.
  "challenge_shared",
  // §12.1 event 16 / §26.6: an item of yours received a hype — the author only, coalesced per item
  // while unread like comment_posted, e-mailed (digestable).
  "hyped",
  // §12.1 event 18 / §34.5: a challenge in a topic the recipient follows opened for solutions —
  // at most once per person per challenge, never coalesced, e-mailed (digestable).
  "topic_challenge",
  // §12.1 event 19 / §38.8: a platform admin approved, declined or merged your feature idea — the
  // proposer only, immediate. Written by the shared feature-ideas-db helper.
  "feature_idea_reviewed",
  // §12.1 event 20 / §38.8: a feature you proposed or upvoted is now available — written by the web
  // tier (a planned idea deleted as shipped) and the worker (a specified teaser shipped); digestable.
  "feature_available",
  // §12.1 event 21 / §39.8: another member added you to, or removed you from, an item's co-author
  // team — immediate, never digested, not mutable; at most one e-mail per item per UTC day.
  "coauthor_changed",
  // §12.1 event 22 / §40.6: someone invited you to propose a solution to a challenge — immediate,
  // never digested, muted by the Invitations preference; at most one e-mail per challenge per UTC day.
  "invitation",
  // §12.1 event 23 / §40.6: a person you invited answered with a solution — the inviter only,
  // in-app only (no outbox row), like achievement_earned.
  "invitation_paid_off",
  // §12.1 event 24 / §41.6: someone said your challenge affects them too — the authors only, on a
  // person's first mark, coalesced per challenge while unread like hyped, e-mailed (digestable).
  "affected",
  // §12.1 event 25 / §42.6: a challenge was closed as a duplicate — its authors (actionable,
  // immediate) and its assignee and followers (follower-type, digestable). Rendered per recipient:
  // the original is named only to those who can see it, and the inbox resolves it at read time.
  "closed_as_duplicate",
  // §12.1 event 26 / §43.6: you were mentioned in a solution's text — the mentioned person only,
  // once per solution, at the first moment they can see it. Immediate, never digested, muted by the
  // Mentions preference; names the sender unless the solution is anonymous.
  "mentioned",
  // §12.1 event 27 / §44.6: you were mentioned in a comment — the mentioned person only, once per
  // comment, at the save that mentions them, INSTEAD of event 6 for that comment. Immediate, never
  // digested, muted by the same Mentions preference; always names the commenter (§9).
  "mentioned_in_comment",
  // §12.1 event 28 / §45.6: a platform admin added you to the innovation board — the added person
  // only, on every add, never on a removal. Immediate, never digested, not mutable; names no item.
  "innovation_board_added",
  // §12.1 event 29 / §47.16: a person was refused for an AI tool no platform admin has approved (an
  // identity URL on the waiting list, or an older registration) — every platform admin but that
  // person, once per entry or client. An admin attention event: immediate, never digested, not
  // mutable. Names no item and nothing the caller chose. The key is kept from v1.33.0.
  "mcp_client_waiting",
  // §12.1 event 30 / §47.16: a platform admin approved the AI tool you were the first to be refused
  // for — that one person only. Immediate, never digested, not mutable; names no item either. The
  // key is kept from v1.33.0, where the step was called "verify".
  "mcp_client_verified",
  // §12.1 event 31 / §48.9: a solution was implemented and nobody has recorded what it delivered —
  // the challenge's assignee and the solution's authors, once per solution. Immediate, never
  // digested, not mutable.
  "impact_asked",
  // §12.1 event 32 / §48.9: a solution's impact was recorded, changed or cleared — the challenge's
  // assignee and its namespace's admins, never the actor. Names nobody and carries no figures;
  // coalesced per solution while unread like hyped, e-mailed (digestable).
  "impact_changed",
  // §12.1 event 33 / §41.11: an admin removed your "affects me too" mark — the marker only, one row
  // per removal, in-app only (no outbox row), like invitation_paid_off. Carries the admin's reason
  // and never their name.
  "affected_removed",
  // §12.1 event 34 / §49.8: your year in review is ready — one per person per year, written by the
  // worker's daily announcement job. Immediate, never digested, not mutable; names no item and no
  // number.
  "year_in_review",
  // §12.1 events 35 / 36 / 38 / §50.9: a campaign launched, closes soon, or closed with results —
  // written once per campaign by the worker's campaign sweep; follower-type (digestable). 35 and 36
  // are muted by the Campaign announcements preference; 38 has none. Rows carry the campaign in
  // `notifications.campaign_id` for the read-time gate.
  "campaign_launched",
  "campaign_closing",
  "campaign_results",
  // §12.1 event 37 / §50.9: a challenge in a campaign the recipient follows opened for solutions —
  // the campaign twin of event 18, sharing its `topic_notices` marker; digestable.
  "campaign_challenge",
  // §12.1 event 39 / §51.7: this week's namespace pulse is ready — the namespace admins and committee
  // members who see at least one entry, one combined row per person per week. Immediate, never
  // digested, muted by the Namespace pulse preference. Written by the worker; names no item.
  "pulse_ready",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/** The challenge or solution a notification is about (§10.3, §12.1). Stored in the payload as
 *  `parentType`/`parentId` — the same keys a comment row (event 6) names its item by — so the
 *  §10.3 delete cascade finds every row about a deleted item by its target, not its link text. */
export interface NotificationTarget {
  parentType: "challenge" | "solution";
  parentId: string;
}

/** Every payload carries an already anonymity-safe message and a relative deep link (§12.1),
 *  plus its target when it is about a challenge or solution; callers may add extra fields for
 *  richer future rendering. */
export interface NotificationPayload {
  message: string;
  link: string;
  parentType?: NotificationTarget["parentType"];
  parentId?: string;
  [key: string]: unknown;
}

/** §12.1 recipient rules: actors never notify themselves; recipients are deduplicated.
 *  Visibility-dropping (recipients outside the item's visibility) is applied by the caller,
 *  which has DB access to check namespace membership per candidate. */
export function finalizeRecipients(candidates: readonly (string | null | undefined)[], actorId: string | null): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of candidates) {
    // A challenge accepted from the public form has no author (§24.6): its author route is empty.
    if (!id) continue;
    if (id === actorId) continue;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

// ── Coalesced comment notifications (§12.1 event 6) ──────────────────────────────────────

/**
 * The inbox/e-mail line for a coalesced comment row. The write path renders the SAME text in SQL
 * when it refreshes an unread row (lib/notify.ts `COALESCED_MESSAGE_SQL`); a dbtest pins the two
 * together. Comments carry no anonymity option (§9), so naming the commenter is safe; the item's
 * own author is never named here. `repliesToYou` (§10.2) counts the coalesced comments that answer
 * one of the recipient's own comments.
 */
export function commentNotificationMessage(
  count: number,
  challengeNumber: string,
  challengeTitle: string,
  latestBy: string,
  repliesToYou = 0,
): string {
  if (count <= 1) {
    return repliesToYou > 0
      ? `New reply to you on ${challengeNumber} "${challengeTitle}" — by ${latestBy}.`
      : `New comment on ${challengeNumber} "${challengeTitle}" — by ${latestBy}.`;
  }
  return `${count} new comments on ${challengeNumber} "${challengeTitle}"${repliesClause(repliesToYou)} — latest by ${latestBy}.`;
}

/**
 * §26.6 event 16: the inbox/e-mail line for a coalesced "hyped" row. `itemLabel` names the item
 * the way the recipient knows it — `challenge CH-412 "Title"` or `solution SOL-34 on CH-412
 * "Title"`. Hypers are public (§26 decision 8), so naming them is safe; the recipient is the
 * item's author, so nothing here identifies an anonymous author to anyone else. The write path
 * renders the count ≥ 2 text in SQL too (lib/notify.ts `HYPED_MESSAGE_SQL`); a dbtest pins them.
 */
export function hypeNotificationMessage(count: number, itemLabel: string, latestBy: string, hype: number): string {
  if (count <= 1) return `${latestBy} hyped your ${itemLabel} — it now has ${hype} hype.`;
  return `${count} people hyped your ${itemLabel} — latest ${latestBy}.`;
}

/** §26.6: the e-mail subject for the first hype on an item while its inbox row is unread. */
export function hypeEmailSubject(latestBy: string, parentType: "challenge" | "solution", itemNumber: string): string {
  return `${latestBy} hyped your ${parentType} ${itemNumber}`;
}

/** §10.2: the coalesced row adds how many of its comments answer one of the recipient's own. */
function repliesClause(repliesToYou: number): string {
  if (repliesToYou <= 0) return "";
  return `, ${repliesToYou} ${repliesToYou === 1 ? "reply" : "replies"} to you`;
}

// ── Assignments transferred on erasure (§12.1 event 12) ──────────────────────────────────

/** At most this many challenge numbers are listed in the event-12 message; the rest are counted. */
export const ASSIGNMENTS_TRANSFERRED_LIST_MAX = 10;

/**
 * The inbox/e-mail line for the one summary item a successor receives when a GDPR erasure (§3)
 * hands over open assignments. `numbers` are display numbers ("CH-12"), lowest first. It never
 * names the erased person — the account is "a removed account" — and every listed challenge is
 * visible to the recipient by construction (the move was gated on it).
 */
export function assignmentsTransferredMessage(numbers: string[]): string {
  const n = numbers.length;
  const listed = numbers.slice(0, ASSIGNMENTS_TRANSFERRED_LIST_MAX).join(", ");
  const rest = n - Math.min(n, ASSIGNMENTS_TRANSFERRED_LIST_MAX);
  const head = n === 1 ? "1 challenge was reassigned to you" : `${n} challenges were reassigned to you`;
  return `${head} from a removed account: ${listed}${rest > 0 ? ` and ${rest} more` : ""}.`;
}
