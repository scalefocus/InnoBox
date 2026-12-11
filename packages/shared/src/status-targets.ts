// Stuck-item alerts (INNOBOX_SPEC.md §50) — pure and CLIENT-SAFE (also exposed at
// `@innobox/shared/status-targets` for the settings card, the triage queue, the detail page and the
// implementation board). Every open status of a challenge and of a solution can have a target in
// days; the people who review an item see how long it has waited in its status, and a wait past the
// target is highlighted. This module owns the open statuses, the shipped defaults, the range, the
// arithmetic, the reviewer rule, the wordings, the weekly e-mail's slot and copy, and every string
// the feature shows. The rows, the settings and the outbox live in the web tier and the worker.
import {
  canSeeChallenge,
  canSeeSolution,
  type ChallengeStatus,
  type ChallengeVisibilityInput,
  type SolutionStatus,
  type SolutionVisibilityInput,
  type ViewerContext,
} from "./challenges.js";
import { isReviewEnforcer } from "./coauthors.js";
import { DELETED_USER_DISPLAY_NAME } from "./avatars.js";
import { latestDigestSlot, nextDigestSlot } from "./email-digest.js";
import type { RoleSet } from "./rbac.js";

// ── The open statuses (§50.2) ────────────────────────────────────────────────────────────

/** The challenge statuses with a waiting time, in lifecycle order — the order of the card. */
export const OPEN_CHALLENGE_STATUSES = [
  "awaiting_triage",
  "in_review",
  "meeting_scheduled",
  "needs_improvement",
  "valid",
] as const satisfies readonly ChallengeStatus[];
export type OpenChallengeStatus = (typeof OPEN_CHALLENGE_STATUSES)[number];

/** The solution statuses with a waiting time, in lifecycle order. */
export const OPEN_SOLUTION_STATUSES = [
  "proposed",
  "in_review",
  "needs_improvement",
  "valid",
  "accepted_internally",
  "waiting_for_resources",
  "in_implementation",
  "external_acceptance",
] as const satisfies readonly SolutionStatus[];
export type OpenSolutionStatus = (typeof OPEN_SOLUTION_STATUSES)[number];

/** Decision 12: a solution has a waiting time only under a challenge in one of these statuses. */
export const WAITING_SOLUTION_CHALLENGE_STATUSES = ["valid", "solved"] as const satisfies readonly ChallengeStatus[];

export type StatusTargetKind = "challenge" | "solution";

export function isOpenChallengeStatus(status: string): status is OpenChallengeStatus {
  return (OPEN_CHALLENGE_STATUSES as readonly string[]).includes(status);
}

export function isOpenSolutionStatus(status: string): status is OpenSolutionStatus {
  return (OPEN_SOLUTION_STATUSES as readonly string[]).includes(status);
}

/** The §7.1/§8.1 display names of the thirteen open statuses — the card's rows, the chip's `title`
 *  and the e-mail's second line. The web tier's pill labels are the same strings (tested there). */
export const OPEN_STATUS_LABEL: { challenge: Record<OpenChallengeStatus, string>; solution: Record<OpenSolutionStatus, string> } = {
  challenge: {
    awaiting_triage: "Awaiting triage",
    in_review: "In review",
    meeting_scheduled: "Meeting with author",
    needs_improvement: "Needs improvement",
    valid: "Valid — open for solutions",
  },
  solution: {
    proposed: "Proposed",
    in_review: "In review",
    needs_improvement: "Needs improvement",
    valid: "Valid",
    accepted_internally: "Accepted internally",
    waiting_for_resources: "Waiting for resources",
    in_implementation: "In implementation",
    external_acceptance: "External acceptance",
  },
};

/** The display name of an open status; the bare status for anything else. */
export function openStatusLabel(kind: StatusTargetKind, status: string): string {
  return (OPEN_STATUS_LABEL[kind] as Record<string, string>)[status] ?? status;
}

// ── Targets (§50.2) ──────────────────────────────────────────────────────────────────────

/** A target is a whole number of days in this range, or none (`null`). */
export const STATUS_TARGET_MIN = 1;
export const STATUS_TARGET_MAX = 365;

export interface StatusTargets {
  challenge: Record<OpenChallengeStatus, number | null>;
  solution: Record<OpenSolutionStatus, number | null>;
}

/** The shipped defaults. They live here, not in a seed: a deployment that has never saved the card
 *  runs on them, and a save stores the whole set. */
export const DEFAULT_STATUS_TARGETS: StatusTargets = {
  challenge: {
    awaiting_triage: 7,
    in_review: 14,
    meeting_scheduled: 14,
    needs_improvement: null,
    valid: null,
  },
  solution: {
    proposed: 7,
    in_review: 14,
    needs_improvement: null,
    valid: 14,
    accepted_internally: 14,
    waiting_for_resources: 30,
    in_implementation: 90,
    external_acceptance: 30,
  },
};

/** The `platform_settings` keys (§50.9). None is seeded. */
export const STATUS_TARGETS_KEY = "status_targets";
export const STUCK_REPORT_ENABLED_KEY = "stuck_report_enabled";
export const STUCK_REPORT_LAST_SLOT_KEY = "stuck_report_last_slot";

/** The outbox row type of the weekly e-mail (event 35). */
export const STUCK_REPORT_OUTBOX_TYPE = "stuck_items_report";

function isTargetValue(v: unknown): v is number | null {
  return v === null || (typeof v === "number" && Number.isInteger(v) && v >= STATUS_TARGET_MIN && v <= STATUS_TARGET_MAX);
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export type ParsedStatusTargets = { ok: true; value: StatusTargets } | { ok: false; error: string };

/** The whole set, as the card saves it: exactly the thirteen open statuses, each a whole number
 *  from 1 to 365 or `null`. A missing or an unknown status, or any other value, is refused. */
export function parseStatusTargets(value: unknown): ParsedStatusTargets {
  if (!isPlainObject(value)) return { ok: false, error: "statusTargets must be an object with challenge and solution targets" };
  const out: StatusTargets = { challenge: { ...DEFAULT_STATUS_TARGETS.challenge }, solution: { ...DEFAULT_STATUS_TARGETS.solution } };
  const kinds: [StatusTargetKind, readonly string[]][] = [
    ["challenge", OPEN_CHALLENGE_STATUSES],
    ["solution", OPEN_SOLUTION_STATUSES],
  ];
  for (const key of Object.keys(value)) {
    if (key !== "challenge" && key !== "solution") return { ok: false, error: `statusTargets has an unknown group: ${key}` };
  }
  for (const [kind, statuses] of kinds) {
    const group = value[kind];
    if (!isPlainObject(group)) return { ok: false, error: `statusTargets.${kind} must be an object with one target per open status` };
    for (const key of Object.keys(group)) {
      if (!statuses.includes(key)) return { ok: false, error: `statusTargets.${kind} has an unknown status: ${key}` };
    }
    for (const status of statuses) {
      if (!(status in group)) return { ok: false, error: `statusTargets.${kind}.${status} is missing` };
      const v = group[status];
      if (!isTargetValue(v)) {
        return { ok: false, error: `statusTargets.${kind}.${status} must be a whole number from ${STATUS_TARGET_MIN} to ${STATUS_TARGET_MAX}, or null` };
      }
      (out[kind] as Record<string, number | null>)[status] = v;
    }
  }
  return { ok: true, value: out };
}

/** The set in force: the stored one, or the shipped defaults while the key is absent. A stored value
 *  that is not a complete, valid set is ignored whole — never half-applied. */
export function effectiveStatusTargets(stored: unknown): StatusTargets {
  if (stored === undefined || stored === null) return cloneTargets(DEFAULT_STATUS_TARGETS);
  const parsed = parseStatusTargets(stored);
  return parsed.ok ? parsed.value : cloneTargets(DEFAULT_STATUS_TARGETS);
}

export function cloneTargets(targets: StatusTargets): StatusTargets {
  return { challenge: { ...targets.challenge }, solution: { ...targets.solution } };
}

/** The target of one status, or `null` for a status with none — any status that is not open included. */
export function targetFor(targets: StatusTargets, kind: StatusTargetKind, status: string): number | null {
  return (targets[kind] as Record<string, number | null>)[status] ?? null;
}

/** The targets that differ, keyed `challenge.in_review`, `solution.valid` and so on — the audit
 *  row's `before` and `after` (§50.10). */
export function changedStatusTargets(before: StatusTargets, after: StatusTargets): { before: Record<string, number | null>; after: Record<string, number | null> } {
  const diff = { before: {} as Record<string, number | null>, after: {} as Record<string, number | null> };
  const kinds: [StatusTargetKind, readonly string[]][] = [
    ["challenge", OPEN_CHALLENGE_STATUSES],
    ["solution", OPEN_SOLUTION_STATUSES],
  ];
  for (const [kind, statuses] of kinds) {
    for (const status of statuses) {
      const b = targetFor(before, kind, status);
      const a = targetFor(after, kind, status);
      if (a === b) continue;
      diff.before[`${kind}.${status}`] = b;
      diff.after[`${kind}.${status}`] = a;
    }
  }
  return diff;
}

/** The card's field: empty is no target; anything else must be a whole number in range. */
export function parseTargetField(text: string): { ok: true; value: number | null } | { ok: false } {
  const trimmed = text.trim();
  if (trimmed === "") return { ok: true, value: null };
  if (!/^\d+$/.test(trimmed)) return { ok: false };
  const n = Number(trimmed);
  return isTargetValue(n) ? { ok: true, value: n } : { ok: false };
}

// ── The arithmetic (§50.2) ───────────────────────────────────────────────────────────────

const DAY_MS = 24 * 60 * 60 * 1000;

/** What a reviewer reads about an item's wait. `targetDays` is `null` for a status with no target;
 *  `daysOver` is 0 unless the item is over target. */
export interface Waiting {
  days: number;
  targetDays: number | null;
  daysOver: number;
}

/** Whole 24-hour periods since the last status change, on UTC instants; a negative difference is 0. */
export function waitingDays(statusChangedAt: Date | string, now: Date): number {
  const changed = typeof statusChangedAt === "string" ? new Date(statusChangedAt).getTime() : statusChangedAt.getTime();
  return Math.max(0, Math.floor((now.getTime() - changed) / DAY_MS));
}

/** Over target when the status has a target and the wait is GREATER than it — so a target of 7 reads
 *  "7 days" through the eighth day, and "over target" never reads "0 days over". */
export function daysOverTarget(days: number, targetDays: number | null): number {
  return targetDays !== null && days > targetDays ? days - targetDays : 0;
}

export function isOverTarget(waiting: Pick<Waiting, "daysOver"> | null | undefined): boolean {
  return !!waiting && waiting.daysOver > 0;
}

/** A challenge has a waiting time while it is in an open status and not in the trash. */
export function challengeHasWaitingTime(input: { status: string; trashed: boolean }): boolean {
  return !input.trashed && isOpenChallengeStatus(input.status);
}

/** A solution has one while it is in an open status, neither it nor its challenge is in the trash,
 *  and its challenge is `valid` or `solved` (decision 12). */
export function solutionHasWaitingTime(input: { status: string; trashed: boolean; challengeStatus: string; challengeTrashed: boolean }): boolean {
  if (input.trashed || input.challengeTrashed) return false;
  if (!isOpenSolutionStatus(input.status)) return false;
  return (WAITING_SOLUTION_CHALLENGE_STATUSES as readonly string[]).includes(input.challengeStatus);
}

/**
 * A challenge's waiting time against the targets, or `null` when it has none. A `valid` challenge is
 * over target only while none of its solutions — trashed ones aside — is in an open status
 * (decision 11): its days still show, and `daysOver` stays 0 while a solution is under way.
 */
export function challengeWaiting(
  input: { status: string; statusChangedAt: Date | string; trashed: boolean; hasOpenSolution: boolean },
  targets: StatusTargets,
  now: Date,
): Waiting | null {
  if (!challengeHasWaitingTime(input)) return null;
  const days = waitingDays(input.statusChangedAt, now);
  const targetDays = targetFor(targets, "challenge", input.status);
  const suppressed = input.status === "valid" && input.hasOpenSolution;
  return { days, targetDays, daysOver: suppressed ? 0 : daysOverTarget(days, targetDays) };
}

/** A solution's waiting time against the targets, or `null` when it has none. */
export function solutionWaiting(
  input: { status: string; statusChangedAt: Date | string; trashed: boolean; challengeStatus: string; challengeTrashed: boolean },
  targets: StatusTargets,
  now: Date,
): Waiting | null {
  if (!solutionHasWaitingTime(input)) return null;
  const days = waitingDays(input.statusChangedAt, now);
  const targetDays = targetFor(targets, "solution", input.status);
  return { days, targetDays, daysOver: daysOverTarget(days, targetDays) };
}

// ── Reviewers (§50.3) ────────────────────────────────────────────────────────────────────

/**
 * The reviewer rule, on resolved facts: someone who can see the item and is a platform admin or a
 * namespace admin of its namespace, a committee member of its namespace who is not an author of it
 * (§39.5), or the challenge's assignee. The bar removes only the committee basis. Innovation board
 * membership (§45) is not an input: it makes nobody a reviewer.
 */
export function isItemReviewer(input: { canSee: boolean; isAdmin: boolean; isCommittee: boolean; isAuthor: boolean; isAssignee: boolean }): boolean {
  if (!input.canSee) return false;
  return input.isAdmin || isReviewEnforcer({ isCommittee: input.isCommittee, isAssignee: input.isAssignee, isAuthor: input.isAuthor });
}

/** A reviewer of a challenge — the §4.3 predicate first, then the roles. */
export function isChallengeReviewer(viewer: ViewerContext, challenge: ChallengeVisibilityInput): boolean {
  return isItemReviewer({
    canSee: canSeeChallenge(viewer, challenge),
    isAdmin: viewer.roles.isNamespaceAdmin(challenge.namespaceId),
    isCommittee: viewer.roles.isCommittee(challenge.namespaceId),
    isAuthor: challenge.authorIds.includes(viewer.userId),
    isAssignee: challenge.assigneeId !== null && challenge.assigneeId === viewer.userId,
  });
}

/** A reviewer of a solution: the same terms read on the solution's challenge — its namespace and its
 *  assignee — with the committee bar read on the solution's own authors. */
export function isSolutionReviewer(viewer: ViewerContext, challenge: ChallengeVisibilityInput, solution: SolutionVisibilityInput): boolean {
  return isItemReviewer({
    canSee: canSeeChallenge(viewer, challenge) && canSeeSolution(viewer, challenge, solution),
    isAdmin: viewer.roles.isNamespaceAdmin(challenge.namespaceId),
    isCommittee: viewer.roles.isCommittee(challenge.namespaceId),
    isAuthor: solution.authorIds.includes(viewer.userId),
    isAssignee: challenge.assigneeId !== null && challenge.assigneeId === viewer.userId,
  });
}

/** §50.6: a candidate BY ROLE for the weekly e-mail — a platform admin, a namespace admin or a
 *  committee member of any namespace, or the assignee of at least one challenge in an open status. */
export function isStuckReportCandidateByRole(roles: Pick<RoleSet, "isPlatformAdmin" | "grants">, assigneeOfOpenChallenge: boolean): boolean {
  if (roles.isPlatformAdmin || assigneeOfOpenChallenge) return true;
  return roles.grants.some((g) => g.role === "namespace_admin" || g.role === "committee");
}

/** §50.6: the profile switch is shown only while the platform switch is on and the person is a
 *  candidate by role. The stored preference is kept while it is hidden. */
export function stuckItemsPreferenceShown(input: { platformEnabled: boolean; candidateByRole: boolean }): boolean {
  return input.platformEnabled && input.candidateByRole;
}

// ── Wording (§50.5) ──────────────────────────────────────────────────────────────────────

const daysText = (n: number): string => (n === 1 ? "1 day" : `${n} days`);

/** The long form: "Less than a day in this status", "1 day in this status", "12 days in this status". */
export function waitingLongText(days: number): string {
  if (days < 1) return "Less than a day in this status";
  return `${daysText(days)} in this status`;
}

/** The short form, for a table cell: "< 1 day", "1 day", "12 days". */
export function waitingShortText(days: number): string {
  return days < 1 ? "< 1 day" : daysText(days);
}

/** The over-target chip: "1 day over target", "5 days over target". */
export function overTargetChipText(daysOver: number): string {
  return `${daysText(daysOver)} over target`;
}

/** The chip in a table cell: "1 over", "5 over". */
export function overTargetCellText(daysOver: number): string {
  return `${daysOver} over`;
}

/** The Over target tab's *over by* cell: "1 day", "16 days". */
export function overByText(daysOver: number): string {
  return daysText(daysOver);
}

/** The chip's `title`: "Target for In review: 14 days". */
export function targetTitle(kind: StatusTargetKind, status: string, targetDays: number): string {
  return `Target for ${openStatusLabel(kind, status)}: ${daysText(targetDays)}`;
}

/** A waiting cell's accessible name: the long form, with the chip's long text when over target. */
export function waitingAccessibleName(waiting: Waiting): string {
  const long = waitingLongText(waiting.days);
  return waiting.daysOver > 0 ? `${long}, ${overTargetChipText(waiting.daysOver)}` : long;
}

/** The Over target tab's label: "Over target", or "Over target · 12" while the count is not zero. */
export function overTargetTabLabel(count: number): string {
  return count > 0 ? `${STATUS_TARGETS_COPY.overTargetTab} · ${count}` : STATUS_TARGETS_COPY.overTargetTab;
}

/** The console card's line: "12 over target". */
export function overTargetCountLine(count: number): string {
  return `${count} over target`;
}

/** An item's mono label on the Over target tab: "CH-12", or "SOL-34 · CH-12" for a solution. */
export function overTargetItemLabel(item: { type: StatusTargetKind; number: string | number; challengeNumber: string | number }): string {
  const ch = `CH-${digitsOf(item.challengeNumber)}`;
  return item.type === "solution" ? `SOL-${digitsOf(item.number)} · ${ch}` : ch;
}

/** Where an Over target row and an e-mail entry lead — the §12.1 deep links. */
export function overTargetItemPath(item: { type: StatusTargetKind; number: string | number; challengeNumber: string | number }): string {
  const base = `/challenges/${digitsOf(item.challengeNumber)}`;
  return item.type === "solution" ? `${base}#SOL-${digitsOf(item.number)}` : base;
}

/** The address of the Over target tab — the console card's link and the e-mail's closing link. */
export const OVER_TARGET_TAB_PATH = "/admin/triage?tab=over-target";

export const STATUS_TARGETS_COPY = {
  // The Status targets card (§50.4).
  cardTitle: "Status targets",
  cardSubtitle: "How many days an item may wait in a status before it counts as over target. Leave a status empty and nothing in it is ever over target.",
  challengesGroup: "Challenges",
  solutionsGroup: "Solutions",
  daysUnit: "days",
  validChallengeHint: "Counts only while no solution is under way.",
  save: "Save targets",
  restoreDefaults: "Restore defaults",
  invalidField: "Enter a whole number from 1 to 365, or leave it empty.",
  saved: "Targets saved.",
  emailSwitch: "Weekly stuck-items e-mail",
  emailSwitchText: "Every Monday at 06:00 UTC, each reviewer gets one e-mail listing the items they review that are over target. A reviewer with none gets nothing.",
  nextEmail: "Next e-mail:",
  noTransport: "Connect a mailbox or configure SMTP before switching this on.",
  preview: "Send me a preview",
  previewSent: "Preview sent to your mailbox.",
  previewEmpty: "Nothing you review is over target, so there is nothing to preview.",
  emailOff: "Your e-mail notifications are switched off on your profile.",
  // The triage queue (§50.5).
  waitingColumn: "Waiting",
  noWaitingTime: "—",
  waitingFilter: "Waiting",
  waitingFilterAny: "Any",
  waitingFilterOver: "Over target",
  overTargetTab: "Over target",
  itemColumn: "Item",
  overByColumn: "Over by",
  typeFilter: "Type",
  typeAll: "All",
  typeChallenges: "Challenges",
  typeSolutions: "Solutions",
  assigneeFilter: "Assignee",
  assigneeAny: "Any",
  assigneeUnassigned: "Unassigned",
  assigneeMe: "Assigned to me",
  clearFilters: "Clear filters",
  unassigned: "Unassigned",
  emptyOverTarget: "Nothing is over target. An item appears here once it has waited longer than the target for its status.",
  emptyOverTargetFiltered: "Nothing over target matches these filters.",
  csvWaitingDays: "Waiting days",
  csvDaysOver: "Days over target",
  // The profile preference (§50.6).
  preferenceTitle: "Weekly stuck-items e-mail",
  preferenceSub: "A Monday summary of the items you review that have waited past their target.",
} as const;

// ── The weekly slot (§50.6) ──────────────────────────────────────────────────────────────

/** The latest slot that has passed — Monday 06:00 UTC, the weekly digest's. A slot has passed from
 *  its own instant on. */
export function latestStuckReportSlot(now: Date): Date {
  return latestDigestSlot("weekly", now);
}

/** The next slot strictly after `now` — the card's "Next e-mail" line. */
export function nextStuckReportSlot(now: Date): Date {
  return nextDigestSlot("weekly", now);
}

/**
 * The slot the job owes, or `null` when the latest one is already handled. A worker that was down
 * at 06:00 still sends when it is back; weeks missed entirely are not made up — one report, for the
 * latest slot. Switching the e-mail on stamps the watermark with the latest slot that has passed,
 * so nothing is owed until the following Monday.
 */
export function stuckReportSlotDue(lastSlot: Date | null, now: Date): Date | null {
  const latest = latestStuckReportSlot(now);
  return lastSlot === null || lastSlot.getTime() < latest.getTime() ? latest : null;
}

// ── The list and the e-mail (§50.5, §50.6) ───────────────────────────────────────────────

/** One over-target item, as the Over target tab and the e-mail list it. It names no author. */
export interface OverTargetEntry {
  type: StatusTargetKind;
  /** Digits only: the challenge's number, or the solution's. */
  number: string;
  /** Digits only: the challenge the item is, or belongs to. */
  challengeNumber: string;
  /** The challenge's title — a solution has none. */
  title: string;
  status: string;
  namespaceSlug: string;
  statusChangedAt: Date | string;
  waiting: { days: number; targetDays: number; daysOver: number };
  assigneeId: string | null;
  assigneeDisplayName: string | null;
  assigneeScrubbed: boolean | null;
}

const digitsOf = (n: string | number): string => String(n).replace(/\D/g, "");
const oneLine = (s: string): string => s.replace(/\s+/g, " ").trim();
const timeOf = (at: Date | string): number => (typeof at === "string" ? new Date(at).getTime() : at.getTime());

/** The order of the Over target tab and of the e-mail: most days over first; then the earlier
 *  status change; then challenges before solutions; then the lower number. */
export function compareOverTarget(a: OverTargetEntry, b: OverTargetEntry): number {
  if (a.waiting.daysOver !== b.waiting.daysOver) return b.waiting.daysOver - a.waiting.daysOver;
  const at = timeOf(a.statusChangedAt);
  const bt = timeOf(b.statusChangedAt);
  if (at !== bt) return at - bt;
  if (a.type !== b.type) return a.type === "challenge" ? -1 : 1;
  return Number(digitsOf(a.number)) - Number(digitsOf(b.number));
}

/** At most this many items are listed in the e-mail; the rest are one "and K more" line. */
export const STUCK_REPORT_MAX_ITEMS = 25;

export const STUCK_REPORT_COPY = {
  opening: "These items have waited longer than the target for their status, the longest overdue first.",
  openList: "Open the Over target list",
  closing: "You get this e-mail on Mondays while something you review is over target. You can switch it off on your profile.",
  previewPrefix: "Preview: ",
  assignedToYou: "Assigned to you",
  unassigned: "Unassigned",
} as const;

/** "12 items you review are over target", or "1 item you review is over target". */
export function stuckReportSubject(count: number, preview = false): string {
  const subject = count === 1 ? "1 item you review is over target" : `${count} items you review are over target`;
  return preview ? `${STUCK_REPORT_COPY.previewPrefix}${subject}` : subject;
}

function assigneeLine(item: OverTargetEntry, recipientId: string): string {
  if (item.assigneeId === null) return STUCK_REPORT_COPY.unassigned;
  if (item.assigneeId === recipientId) return STUCK_REPORT_COPY.assignedToYou;
  const name = item.assigneeScrubbed ? DELETED_USER_DISPLAY_NAME : oneLine(item.assigneeDisplayName ?? "");
  return `Assigned to ${name || DELETED_USER_DISPLAY_NAME}`;
}

export interface RenderedStuckReport {
  subject: string;
  /** Plain text — the transport escapes it and links only the app's own URLs. */
  text: string;
  itemCount: number;
}

/**
 * The weekly e-mail for one recipient, from the items they review that are over target right now.
 * One entry per item in the Over target tab's order, at most 25 and then "and K more"; a closing
 * link to the Over target tab for a namespace or platform admin only. It names no author and quotes
 * no description. Null when the list is empty — nothing is sent.
 */
export function renderStuckReport(
  items: readonly OverTargetEntry[],
  opts: { recipientId: string; isAdmin: boolean; preview?: boolean; baseUrl: string },
): RenderedStuckReport | null {
  if (items.length === 0) return null;
  const base = opts.baseUrl.replace(/\/$/, "");
  const ordered = [...items].sort(compareOverTarget);
  const blocks = ordered.slice(0, STUCK_REPORT_MAX_ITEMS).map((item) => {
    const ch = `CH-${digitsOf(item.challengeNumber)}`;
    const label = item.type === "solution" ? `SOL-${digitsOf(item.number)} on ${ch}` : ch;
    const heading = `${label} · /${item.namespaceSlug} — ${oneLine(item.title)}`;
    const second = [
      openStatusLabel(item.type, item.status),
      `${daysText(item.waiting.days)}, ${item.waiting.daysOver} over target`,
      assigneeLine(item, opts.recipientId),
    ].join(" · ");
    return [heading, `${base}${overTargetItemPath(item)}`, second].join("\n");
  });
  const more = ordered.length - STUCK_REPORT_MAX_ITEMS;
  if (more > 0) blocks.push(`and ${more} more`);
  if (opts.isAdmin) blocks.push(`${STUCK_REPORT_COPY.openList}\n${base}${OVER_TARGET_TAB_PATH}`);
  blocks.push(STUCK_REPORT_COPY.closing);
  return {
    subject: stuckReportSubject(ordered.length, opts.preview === true),
    text: [STUCK_REPORT_COPY.opening, ...blocks].join("\n\n"),
    itemCount: ordered.length,
  };
}
