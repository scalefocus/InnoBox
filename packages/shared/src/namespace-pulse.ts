// The namespace pulse (INNOBOX_SPEC.md §51) — PURE: constants, the week arithmetic, the two AI
// prompts and their output checks, the event-39 copy, and the per-reader filter that turns a stored
// brief into what one reader may see. No I/O; web and worker share it (the database half is
// ./namespace-pulse-db.ts).
//
// Data governance (§22.7, §51.4): a prompt carries each challenge's number, title and the first
// 500 characters of its description — never a person, the anonymity flag, a comment, a solution,
// an attachment, the client name or the namespace's name. Output is closed over the input: a number
// the model was not given is dropped. Everything returned is plain text, rendered escaped.
import { AI_DATA_RULES, aiOneLine, dataBlock, type AiPrompt } from "./ai-tasks.js";
import { canSeeChallenge, canSeeSolution, type ChallengeStatus, type ChallengeVisibility, type SolutionStatus, type ViewerContext } from "./challenges.js";
import { decideDuplicateActor } from "./duplicates.js";

export const PULSE_FEATURE = "namespace_pulse";
/** platform_settings key of the task's switch (`ai_<feature>_enabled`, §22.6). */
export const PULSE_SWITCH_KEY = "ai_namespace_pulse_enabled";
/** platform_settings key: the week (YYYY-MM-DD) whose Monday run has finished. */
export const PULSE_LAST_RUN_KEY = "pulse_last_run_week";
export const PULSE_NOTIFICATION_TYPE = "pulse_ready";

export const PULSE_WAITING_STORED = 20;
export const PULSE_WAITING_SHOWN = 5;
export const PULSE_THEME_INPUT_DAYS = 28;
export const PULSE_THEME_INPUT_MAX = 100;
export const PULSE_THEMES_MAX = 5;
export const PULSE_THEME_MIN_CHALLENGES = 2;
export const PULSE_THEME_NAME_MAX = 60;
export const PULSE_THEME_SUMMARY_MAX = 200;
export const PULSE_PAIR_MATCHES_PER_SUBJECT = 3;
export const PULSE_PAIR_CANDIDATES_MAX = 40;
export const PULSE_PAIRS_MAX = 10;
export const PULSE_PAIR_REASON_MAX = 200;
export const PULSE_EXCERPT_MAX = 500;
export const PULSE_BACKFILL_MAX_ATTEMPTS = 24;
export const PULSE_BACKFILL_INTERVAL_MINUTES = 60;
export const PULSE_REGENERATIONS_PER_DAY = 3;
export const PULSE_BRIEFS_KEPT = 12;
/** The Monday run's hour (UTC) — the weekly digest's slot (§12.1). */
export const PULSE_RUN_HOUR_UTC = 6;

/** §51.3: the states where the next move belongs to an admin, the committee or the assignee. */
export const PULSE_WAITING_CHALLENGE_STATUSES: readonly ChallengeStatus[] = ["awaiting_triage", "in_review", "meeting_scheduled"];
export const PULSE_WAITING_SOLUTION_STATUSES: readonly SolutionStatus[] = ["proposed", "in_review"];
/** §51.3: the open challenges a duplicate pair is looked for from. */
export const PULSE_PAIR_SUBJECT_STATUSES: readonly ChallengeStatus[] = ["awaiting_triage", "in_review", "needs_improvement", "meeting_scheduled", "valid"];
/** Never a theme input. */
export const PULSE_THEME_EXCLUDED_STATUSES: readonly ChallengeStatus[] = ["withdrawn", "duplicate"];
/** Never a pair candidate (§6.1, §42.5). */
export const PULSE_PAIR_EXCLUDED_STATUSES: readonly ChallengeStatus[] = ["rejected", "withdrawn", "duplicate"];
const TERMINAL_CHALLENGE: ReadonlySet<string> = new Set(["solved", "rejected", "withdrawn", "duplicate"]);

export type PulseSectionStatus = "pending" | "ready" | "failed" | "empty";

// ── The week (§51.3, §51.6) ──────────────────────────────────────────────────────────────

const DAY_MS = 86_400_000;

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** The Monday 00:00 UTC that starts the ISO week containing `d`. */
export function mondayOf(d: Date): Date {
  const day = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const offset = (day.getUTCDay() + 6) % 7; // Monday = 0
  return new Date(day.getTime() - offset * DAY_MS);
}

/**
 * The most recent Monday run at or before `now` — Monday 06:00 UTC — and the week it covers: the
 * ISO week that ended at that Monday's start. Before 06:00 on a Monday, the run is last week's.
 */
export function pulseRunFor(now: Date): { runAt: Date; weekStart: string; weekEnd: Date } {
  let monday = mondayOf(now);
  let runAt = new Date(monday.getTime() + PULSE_RUN_HOUR_UTC * 3_600_000);
  if (runAt.getTime() > now.getTime()) {
    monday = new Date(monday.getTime() - 7 * DAY_MS);
    runAt = new Date(monday.getTime() + PULSE_RUN_HOUR_UTC * 3_600_000);
  }
  return { runAt, weekStart: isoDate(new Date(monday.getTime() - 7 * DAY_MS)), weekEnd: monday };
}

/** A stored week (YYYY-MM-DD, a Monday) → its bounds. */
export function pulseWeekBounds(weekStart: string): { start: Date; end: Date } {
  const start = new Date(`${weekStart}T00:00:00.000Z`);
  return { start, end: new Date(start.getTime() + 7 * DAY_MS) };
}

export function isPulseWeek(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && isoDate(d) === v && d.getUTCDay() === 1;
}

/** Whole days between `since` and `at` (never negative). */
export function pulseDaysWaiting(since: string | Date, at: string | Date): number {
  const ms = new Date(at).getTime() - new Date(since).getTime();
  return Math.max(0, Math.floor(ms / DAY_MS));
}

// ── Stored shapes (§51.9) ────────────────────────────────────────────────────────────────

export interface PulseWaitingRow {
  type: "challenge" | "solution";
  id: string;
  /** The status it was waiting in at generation. */
  statusAtGeneration: string;
  /** Its `status_changed_at` (ISO). */
  statusChangedAt: string;
}

export interface PulseTheme {
  name: string;
  summary: string;
  challengeIds: string[];
  newThisWeek: boolean;
}

export interface PulsePair {
  /** The two challenges, the lower-numbered first. */
  challengeIds: [string, string];
  reason: string;
}

/** The two ids of a pair in the order `pulse_dismissed_pairs` keys them (low id, high id). */
export function dismissalKey(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

// ── The AI sections (§51.3) ──────────────────────────────────────────────────────────────

export interface PulsePromptChallenge {
  number: number;
  title: string;
  /** The first 500 characters of the description. */
  excerpt: string;
  /** Not `org`-visible — decides the call's restricted-content flag; never sent. */
  restricted?: boolean;
}

function challengeLine(c: PulsePromptChallenge): string {
  return `#${c.number} ${c.title}\n${c.excerpt.slice(0, PULSE_EXCERPT_MAX)}`;
}

export function buildPulseThemesPrompt(challenges: readonly PulsePromptChallenge[]): AiPrompt {
  const system = [
    "You read the challenges (problems worth solving) recently raised in one part of an internal innovation platform and name the THEMES that are emerging.",
    'Answer as JSON: {"themes": [{"name": "<at most 60 characters>", "summary": "<one line, at most 200 characters>", "numbers": [<challenge numbers>]}]}.',
    `Give at most ${PULSE_THEMES_MAX} themes. Each theme groups at least ${PULSE_THEME_MIN_CHALLENGES} challenges from the list that share a problem, a process or an area; use only numbers from the list, and leave out challenges that fit no theme.`,
    "Return an empty list when no theme groups two or more challenges.",
    AI_DATA_RULES,
  ].join("\n");
  const user = dataBlock("CHALLENGES", challenges.map(challengeLine).join("\n\n"));
  return { system, messages: [{ role: "user", content: user }] };
}

function parseNumber(raw: unknown): number {
  if (typeof raw === "number") return raw;
  if (typeof raw === "string") return Number(raw.trim().replace(/^#|^CH-/i, ""));
  return NaN;
}

/**
 * The model's themes, closed over the input: a number not given is dropped, a theme left with fewer
 * than two challenges is dropped, at most five, capped text. `inputs` maps each sent number to its
 * challenge id and whether it was created in the brief's week. Null when the answer is unusable.
 */
export function processPulseThemes(json: unknown, inputs: ReadonlyMap<number, { id: string; newThisWeek: boolean }>): PulseTheme[] | null {
  const raw = json && typeof json === "object" && !Array.isArray(json) ? (json as { themes?: unknown }).themes : null;
  if (!Array.isArray(raw)) return null;
  const out: PulseTheme[] = [];
  for (const t of raw) {
    if (!t || typeof t !== "object") continue;
    const o = t as { name?: unknown; summary?: unknown; numbers?: unknown };
    const name = aiOneLine(o.name, PULSE_THEME_NAME_MAX);
    if (!name || !Array.isArray(o.numbers)) continue;
    const ids: string[] = [];
    let fresh = false;
    for (const n of o.numbers) {
      const hit = inputs.get(parseNumber(n));
      if (!hit || ids.includes(hit.id)) continue;
      ids.push(hit.id);
      fresh = fresh || hit.newThisWeek;
    }
    if (ids.length < PULSE_THEME_MIN_CHALLENGES) continue;
    out.push({ name, summary: aiOneLine(o.summary, PULSE_THEME_SUMMARY_MAX), challengeIds: ids, newThisWeek: fresh });
    if (out.length >= PULSE_THEMES_MAX) break;
  }
  return out;
}

export interface PulsePairCandidate {
  a: PulsePromptChallenge & { id: string };
  b: PulsePromptChallenge & { id: string };
}

export function buildPulsePairsPrompt(candidates: readonly PulsePairCandidate[]): AiPrompt {
  const system = [
    "You review PAIRS of challenges (problems raised on an internal innovation platform) that a text search found similar, and decide which pairs describe the same problem.",
    `Answer as JSON: {"pairs": [{"pair": <a pair number>, "reason": "<one line, at most ${PULSE_PAIR_REASON_MAX} characters, naming what they share>"}]}.`,
    `List at most ${PULSE_PAIRS_MAX} pairs, most likely first, and only pairs that really describe the same problem. Use only pair numbers from the list. Return an empty list when none do.`,
    AI_DATA_RULES,
  ].join("\n");
  const body = candidates.map((c, i) => `PAIR ${i + 1}\n${challengeLine(c.a)}\n---\n${challengeLine(c.b)}`).join("\n\n");
  return { system, messages: [{ role: "user", content: dataBlock("PAIRS", body) }] };
}

/** The model's pairs, closed over the candidate set (by pair number), deduplicated, at most ten. */
export function processPulsePairs(json: unknown, candidates: readonly PulsePairCandidate[]): PulsePair[] | null {
  const raw = json && typeof json === "object" && !Array.isArray(json) ? (json as { pairs?: unknown }).pairs : null;
  if (!Array.isArray(raw)) return null;
  const out: PulsePair[] = [];
  const used = new Set<number>();
  for (const p of raw) {
    if (!p || typeof p !== "object") continue;
    const n = parseNumber((p as { pair?: unknown }).pair);
    if (!Number.isInteger(n) || n < 1 || n > candidates.length || used.has(n)) continue;
    used.add(n);
    const c = candidates[n - 1]!;
    const [first, second] = c.a.number <= c.b.number ? [c.a, c.b] : [c.b, c.a];
    out.push({ challengeIds: [first.id, second.id], reason: aiOneLine((p as { reason?: unknown }).reason, PULSE_PAIR_REASON_MAX) });
    if (out.length >= PULSE_PAIRS_MAX) break;
  }
  return out;
}

// ── Event 39 (§51.7) ─────────────────────────────────────────────────────────────────────

export const PULSE_READY_SUBJECT = "Your weekly namespace pulse is ready";

/** "Finance and Sales", "Finance, Sales and HR", "Finance, Sales, HR and 2 more". */
export function pulseNamespaceList(names: readonly string[]): string {
  const shown = names.slice(0, 3);
  const more = names.length - shown.length;
  if (more > 0) return `${shown.join(", ")} and ${more} more`;
  if (shown.length <= 1) return shown[0] ?? "";
  return `${shown.slice(0, -1).join(", ")} and ${shown[shown.length - 1]}`;
}

export function pulseReadyMessage(names: readonly string[]): string {
  return `This week's namespace pulse is ready for ${pulseNamespaceList(names)}.`;
}

export function pulseReadyEmailText(names: readonly string[]): string {
  return `This week's namespace pulse is ready for ${pulseNamespaceList(names)}: the items that have waited longest for a reviewer, emerging themes and challenges that look like duplicates. Open it in InnoBox to read it.`;
}

export function pulseLink(namespaceId: string): string {
  return `/admin/pulse?namespace=${encodeURIComponent(namespaceId)}`;
}

// ── Regenerate (§51.5) ───────────────────────────────────────────────────────────────────

/** How many regenerations remain today for a brief whose counter was last bumped on `on`. */
export function pulseRegenerationsLeft(brief: { regenerationsOn: string | null; regenerations: number }, now: Date): number {
  const today = isoDate(now);
  const used = brief.regenerationsOn === today ? brief.regenerations : 0;
  return Math.max(0, PULSE_REGENERATIONS_PER_DAY - used);
}

// ── Readers (§51.1 #1, §51.5) ────────────────────────────────────────────────────────────

/** May this person read this namespace's briefs: its admins and committee, and platform admins. */
export function canReadPulse(roles: ViewerContext["roles"], namespaceId: string): boolean {
  return roles.isPlatformAdmin || roles.isNamespaceAdmin(namespaceId) || roles.isCommittee(namespaceId);
}

/** Regenerate and Not a duplicate: a namespace admin of the brief's namespace, or a platform admin. */
export function canManagePulse(roles: ViewerContext["roles"], namespaceId: string): boolean {
  return roles.isNamespaceAdmin(namespaceId);
}

// ── The per-reader filter (§51.3, §51.8) ─────────────────────────────────────────────────

/** What the filter needs about each challenge a brief cites. */
export interface PulseChallengeFacts {
  id: string;
  number: string;
  title: string;
  status: ChallengeStatus;
  visibility: ChallengeVisibility;
  namespaceId: string;
  namespaceName: string;
  assigneeId: string | null;
  assignee: { id: string; displayName: string } | null;
  authorIds: readonly string[];
  trashed: boolean;
  duplicateOfId: string | null;
}

export interface PulseSolutionFacts {
  id: string;
  number: string;
  challengeId: string;
  status: SolutionStatus;
  authorIds: readonly string[];
  trashed: boolean;
}

export interface PulseStoredBrief {
  namespaceId: string;
  weekStart: string;
  generatedAt: string;
  waiting: readonly PulseWaitingRow[];
  themes: readonly PulseTheme[] | null;
  pairs: readonly PulsePair[] | null;
  themesStatus: PulseSectionStatus;
  pairsStatus: PulseSectionStatus;
}

export interface PulseChallengeRef {
  number: string;
  title: string;
  status: ChallengeStatus;
  namespaceId: string;
  namespaceName: string;
}

export interface PulseWaitingView {
  type: "challenge" | "solution";
  /** `CH-12` or `SOL-34`. */
  number: string;
  challengeNumber: string;
  /** A solution shows its challenge's title. */
  title: string;
  status: string;
  /** The current status, when it differs from the one it was waiting in. */
  nowStatus: string | null;
  daysWaiting: number;
  assignee: { id: string; displayName: string } | null;
}

export interface PulseThemeView {
  name: string;
  summary: string;
  newThisWeek: boolean;
  challenges: PulseChallengeRef[];
}

export interface PulsePairView {
  challenges: [PulseChallengeRef, PulseChallengeRef];
  reason: string;
  resolved: boolean;
  /** Mark the newer (higher-numbered) challenge as a duplicate of the older one. */
  canMarkDuplicate: boolean;
  canDismiss: boolean;
  /** Opaque ids for the dismiss call. */
  challengeIds: [string, string];
}

export interface PulseBriefView {
  weekStart: string;
  generatedAt: string;
  waiting: PulseWaitingView[];
  themes: PulseThemeView[];
  themesStatus: PulseSectionStatus;
  pairs: PulsePairView[];
  pairsStatus: PulseSectionStatus;
}

export interface PulseFilterInput {
  brief: PulseStoredBrief;
  challenges: ReadonlyMap<string, PulseChallengeFacts>;
  solutions: ReadonlyMap<string, PulseSolutionFacts>;
  /** `low|high` keys of the dismissed pairs among the brief's. */
  dismissed: ReadonlySet<string>;
  viewer: ViewerContext;
}

function visibleChallenge(viewer: ViewerContext, c: PulseChallengeFacts | undefined): c is PulseChallengeFacts {
  // A trashed challenge is hidden from everyone here, platform admins included (§51.8).
  if (!c || c.trashed) return false;
  return canSeeChallenge(viewer, { id: c.id, namespaceId: c.namespaceId, visibility: c.visibility, status: c.status, assigneeId: c.assigneeId, authorIds: c.authorIds, trashed: false });
}

function ref(c: PulseChallengeFacts): PulseChallengeRef {
  return { number: `CH-${c.number}`, title: c.title, status: c.status, namespaceId: c.namespaceId, namespaceName: c.namespaceName };
}

export function pulseDismissKey(a: string, b: string): string {
  return dismissalKey(a, b).join("|");
}

/**
 * The brief as one reader may see it. Every row and entry is filtered at read time by the §4.3
 * predicate (decision 2): a waiting row by its item; a theme only when the reader can see EVERY
 * challenge it cites; a pair only when they can see both and are an author of neither (decision 14)
 * and it was not dismissed. Trashed and missing (deleted) challenges hide what cites them.
 */
export function filterPulseBrief(input: PulseFilterInput): PulseBriefView {
  const { brief, challenges, solutions, viewer } = input;

  const waiting: PulseWaitingView[] = [];
  for (const row of brief.waiting) {
    if (waiting.length >= PULSE_WAITING_SHOWN) break;
    if (row.type === "challenge") {
      const c = challenges.get(row.id);
      if (!visibleChallenge(viewer, c)) continue;
      waiting.push({
        type: "challenge",
        number: `CH-${c.number}`,
        challengeNumber: `CH-${c.number}`,
        title: c.title,
        status: row.statusAtGeneration,
        nowStatus: c.status !== row.statusAtGeneration ? c.status : null,
        daysWaiting: pulseDaysWaiting(row.statusChangedAt, brief.generatedAt),
        assignee: c.assignee,
      });
    } else {
      const s = solutions.get(row.id);
      if (!s || s.trashed) continue;
      const c = challenges.get(s.challengeId);
      if (!visibleChallenge(viewer, c)) continue;
      if (!canSeeSolution(viewer, { namespaceId: c.namespaceId, assigneeId: c.assigneeId }, { status: s.status, authorIds: s.authorIds, trashed: false })) continue;
      waiting.push({
        type: "solution",
        number: `SOL-${s.number}`,
        challengeNumber: `CH-${c.number}`,
        title: c.title,
        status: row.statusAtGeneration,
        nowStatus: s.status !== row.statusAtGeneration ? s.status : null,
        daysWaiting: pulseDaysWaiting(row.statusChangedAt, brief.generatedAt),
        assignee: c.assignee,
      });
    }
  }

  const themes: PulseThemeView[] = [];
  for (const t of brief.themes ?? []) {
    const cited = t.challengeIds.map((id) => challenges.get(id));
    if (cited.length < PULSE_THEME_MIN_CHALLENGES || !cited.every((c) => visibleChallenge(viewer, c))) continue;
    themes.push({ name: t.name, summary: t.summary, newThisWeek: t.newThisWeek, challenges: (cited as PulseChallengeFacts[]).map(ref) });
  }

  const pairs: PulsePairView[] = [];
  for (const p of brief.pairs ?? []) {
    const [a, b] = [challenges.get(p.challengeIds[0]), challenges.get(p.challengeIds[1])];
    if (!visibleChallenge(viewer, a) || !visibleChallenge(viewer, b)) continue;
    if (a.authorIds.includes(viewer.userId) || b.authorIds.includes(viewer.userId)) continue;
    if (input.dismissed.has(pulseDismissKey(a.id, b.id))) continue;
    const resolved = TERMINAL_CHALLENGE.has(a.status) || TERMINAL_CHALLENGE.has(b.status) || a.duplicateOfId === b.id || b.duplicateOfId === a.id;
    const newer = Number(a.number) > Number(b.number) ? a : b;
    const decision = decideDuplicateActor({
      status: newer.status,
      isAdmin: viewer.roles.isNamespaceAdmin(newer.namespaceId),
      // The reader is an author of neither (above), so no author bar applies.
      isEnforcer: viewer.roles.isCommittee(newer.namespaceId) || newer.assigneeId === viewer.userId,
    });
    pairs.push({
      challenges: [ref(a), ref(b)],
      reason: p.reason,
      resolved,
      canMarkDuplicate: !resolved && decision.allowed,
      canDismiss: !resolved && canManagePulse(viewer.roles, brief.namespaceId),
      challengeIds: [a.id, b.id],
    });
  }

  return { weekStart: brief.weekStart, generatedAt: brief.generatedAt, waiting, themes, themesStatus: brief.themesStatus, pairs, pairsStatus: brief.pairsStatus };
}

/** Whether a reader sees at least one entry of the brief — event 39 goes only to such readers. */
export function pulseHasEntries(view: PulseBriefView): boolean {
  return view.waiting.length > 0 || view.themes.length > 0 || view.pairs.some((p) => !p.resolved);
}

/** Every challenge and solution id a stored brief cites (what the reader-side lookup loads). */
export function pulseCitedIds(brief: Pick<PulseStoredBrief, "waiting" | "themes" | "pairs">): { challengeIds: string[]; solutionIds: string[] } {
  const challengeIds = new Set<string>();
  const solutionIds = new Set<string>();
  for (const w of brief.waiting) (w.type === "challenge" ? challengeIds : solutionIds).add(w.id);
  for (const t of brief.themes ?? []) for (const id of t.challengeIds) challengeIds.add(id);
  for (const p of brief.pairs ?? []) for (const id of p.challengeIds) challengeIds.add(id);
  return { challengeIds: [...challengeIds], solutionIds: [...solutionIds] };
}

/**
 * §10.3: what a stored brief becomes once the given challenges and solutions are deleted — their
 * waiting rows go, a theme loses their numbers (and is dropped below two), a pair citing one goes.
 * Null when nothing in the brief cites them.
 */
export function scrubPulseBrief(
  brief: Pick<PulseStoredBrief, "waiting" | "themes" | "pairs">,
  challengeIds: ReadonlySet<string>,
  solutionIds: ReadonlySet<string>,
): Pick<PulseStoredBrief, "waiting" | "themes" | "pairs"> | null {
  let changed = false;
  const waiting = brief.waiting.filter((w) => {
    const gone = w.type === "challenge" ? challengeIds.has(w.id) : solutionIds.has(w.id);
    if (gone) changed = true;
    return !gone;
  });
  const themes =
    brief.themes === null
      ? null
      : brief.themes.flatMap((t) => {
          const ids = t.challengeIds.filter((id) => !challengeIds.has(id));
          if (ids.length === t.challengeIds.length) return [t];
          changed = true;
          return ids.length >= PULSE_THEME_MIN_CHALLENGES ? [{ ...t, challengeIds: ids }] : [];
        });
  const pairs =
    brief.pairs === null
      ? null
      : brief.pairs.filter((p) => {
          const gone = challengeIds.has(p.challengeIds[0]) || challengeIds.has(p.challengeIds[1]);
          if (gone) changed = true;
          return !gone;
        });
  return changed ? { waiting, themes, pairs } : null;
}
