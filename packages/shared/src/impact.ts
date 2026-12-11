// §48 Impact tracking — what an implemented solution delivers each year (INNOBOX_SPEC.md §48).
// Pure rules only: the ranges, the validation, who may record and clear, when a record counts,
// the formatting of a figure and every string the feature shows. DB access stays in the caller.
// Client-safe subpath export (`@innobox/shared/impact`): no node deps.
//
// "Impact" here is a solution's record of figures — nothing to do with a challenge's impact AREA.

/** §48.2 — the ranges, fixed in code. Every figure is a whole number, or empty. */
export const IMPACT_HOURS_MAX = 1_000_000;
export const IMPACT_MONEY_MAX = 1_000_000_000;
export const IMPACT_NOTE_MAX = 500;

/** §48.10 — the two platform settings and their defaults. */
export const IMPACT_ENABLED_KEY = "impact_enabled";
export const IMPACT_CURRENCY_KEY = "impact_currency";
export const IMPACT_DEFAULT_CURRENCY = "EUR";

/** The three figures, in the order every surface shows them. */
export const IMPACT_FIGURES = ["hoursSavedPerYear", "costAvoidedPerYear", "revenuePerYear"] as const;
export type ImpactFigure = (typeof IMPACT_FIGURES)[number];

export interface ImpactFigures {
  hoursSavedPerYear: number | null;
  costAvoidedPerYear: number | null;
  revenuePerYear: number | null;
}

/** What a recording stores (§48.2). */
export interface ImpactInput extends ImpactFigures {
  note: string | null;
}

/** A solution's impact as every payload carries it (§48.12). No person, by design (decision 8). */
export interface ImpactView extends ImpactInput {
  currency: string;
  updatedAt: string;
}

/** A total over several solutions (§48.6, §48.7). */
export interface ImpactTotals {
  hoursSavedPerYear: number;
  costAvoidedPerYear: number;
  revenuePerYear: number;
  solutionCount: number;
  currency: string;
}

export const IMPACT_FIGURE_MAX: Record<ImpactFigure, number> = {
  hoursSavedPerYear: IMPACT_HOURS_MAX,
  costAvoidedPerYear: IMPACT_MONEY_MAX,
  revenuePerYear: IMPACT_MONEY_MAX,
};

/** The form's field labels and the headings of a total (§48.2, §48.6). */
export const IMPACT_FIGURE_LABEL: Record<ImpactFigure, string> = {
  hoursSavedPerYear: "Hours saved per year",
  costAvoidedPerYear: "Costs avoided per year",
  revenuePerYear: "Revenue won per year",
};

/** Every string the feature shows. No `§` here: these reach users (§21.9). */
export const IMPACT_COPY = {
  heading: "Impact",
  homeHeading: "Value delivered",
  prompt: "What did this solution deliver? Record its impact.",
  record: "Record impact",
  edit: "Edit",
  clear: "Clear",
  save: "Save",
  cancel: "Cancel",
  hint: "Estimate per year",
  noteLabel: "Note",
  notCounted: "Not counted while this solution is not implemented.",
  noneRecorded: "No impact recorded",
  stale: "The impact was changed while you were editing. Reload to see the latest figures.",
  notImplemented: "Impact can be recorded only while the solution is implemented.",
  forbidden: "Only the assignee, the solution's authors or an admin can record its impact.",
  clearForbidden: "Only an admin can remove a recorded impact.",
  noFigure: "Enter at least one figure: hours saved, costs avoided or revenue won.",
  noteTooLong: `The note must be at most ${IMPACT_NOTE_MAX} characters.`,
  settingsTitle: "Impact tracking",
  settingsSub: "Let the assignee, the authors and admins record what an implemented solution delivers each year, and show the totals on Home.",
  currencyLabel: "Currency",
  currencySub: "Money figures are shown in this currency. Changing it relabels existing figures; it does not convert them.",
} as const;

/** §48.4: the confirmation before an admin clears a record. `number` is the display number. */
export function impactClearConfirm(solutionNumber: string): string {
  return `Remove the recorded impact of ${solutionNumber}? This cannot be undone.`;
}

// ── Validation (§48.2) ───────────────────────────────────────────────────────────────────

export type ImpactParsed = { ok: true; value: ImpactInput } | { ok: false; error: string };

function figureError(figure: ImpactFigure): string {
  return `${IMPACT_FIGURE_LABEL[figure]} must be a whole number from 1 to ${groupDigits(IMPACT_FIGURE_MAX[figure])}, or left empty.`;
}

/**
 * A recording's body. A missing or `null` figure is empty; anything else must be a whole number in
 * its range — 0, a negative, a fraction and a numeric string are all refused, so a figure that does
 * not apply is left empty rather than typed as zero. At least one figure is required: a note alone
 * is not a record. The note is trimmed, and an empty one is stored as null.
 */
export function parseImpactInput(body: unknown): ImpactParsed {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return { ok: false, error: "request body must be a JSON object" };
  const rec = body as Record<string, unknown>;
  const value: ImpactInput = { hoursSavedPerYear: null, costAvoidedPerYear: null, revenuePerYear: null, note: null };
  for (const figure of IMPACT_FIGURES) {
    const raw = rec[figure];
    if (raw === undefined || raw === null) continue;
    if (typeof raw !== "number" || !Number.isInteger(raw) || raw < 1 || raw > IMPACT_FIGURE_MAX[figure]) {
      return { ok: false, error: figureError(figure) };
    }
    value[figure] = raw;
  }
  if (IMPACT_FIGURES.every((f) => value[f] === null)) return { ok: false, error: IMPACT_COPY.noFigure };
  const note = rec.note;
  if (note !== undefined && note !== null) {
    if (typeof note !== "string") return { ok: false, error: "note must be text" };
    const trimmed = note.trim();
    if ([...trimmed].length > IMPACT_NOTE_MAX) return { ok: false, error: IMPACT_COPY.noteTooLong };
    value.note = trimmed === "" ? null : trimmed;
  }
  return { ok: true, value };
}

/** §48.4: the `updatedAt` an edit was opened with. Absent or null for a first recording. */
export function parseBaseUpdatedAt(raw: unknown): { ok: true; value: string | null } | { ok: false; error: string } {
  if (raw === undefined || raw === null) return { ok: true, value: null };
  if (typeof raw !== "string" || Number.isNaN(Date.parse(raw))) return { ok: false, error: "baseUpdatedAt must be a timestamp" };
  return { ok: true, value: raw };
}

/**
 * §48.4 "a stale copy is refused": an edit must name the record's current `updatedAt`, and a first
 * recording must find none. `currentUpdatedAt` null = no record.
 */
export function isStaleImpactBase(currentUpdatedAt: Date | null, baseUpdatedAt: string | null): boolean {
  if (currentUpdatedAt === null) return baseUpdatedAt !== null;
  if (baseUpdatedAt === null) return true;
  return new Date(baseUpdatedAt).getTime() !== currentUpdatedAt.getTime();
}

/** True when a save would change nothing — it then writes nothing (§48.4). */
export function sameImpact(a: ImpactInput, b: ImpactInput): boolean {
  return IMPACT_FIGURES.every((f) => a[f] === b[f]) && (a.note ?? null) === (b.note ?? null);
}

// ── Who may record and clear (§48.3) ─────────────────────────────────────────────────────

export interface ImpactAccessInput {
  /** §48.10: the platform switch. */
  enabled: boolean;
  solutionStatus: string;
  /** The solution or its challenge is in the trash (§10.4). */
  trashed: boolean;
  /** The caller can see the challenge under the visibility rule. */
  canSeeChallenge: boolean;
  isAssignee: boolean;
  /** A member of the solution's team. */
  isAuthor: boolean;
  /** An admin of the challenge's namespace, or a platform admin. */
  isAdmin: boolean;
}

function impactWritable(a: ImpactAccessInput): boolean {
  return a.enabled && a.solutionStatus === "implemented" && !a.trashed && a.canSeeChallenge;
}

/** Recording and editing are one permission: the assignee, the solution's authors and admins — never
 *  a committee member as such — while the solution is `implemented`. */
export function mayRecordImpact(a: ImpactAccessInput): boolean {
  return impactWritable(a) && (a.isAssignee || a.isAuthor || a.isAdmin);
}

/** Clearing removes the record: admins only, under the same conditions. */
export function mayClearImpact(a: ImpactAccessInput): boolean {
  return impactWritable(a) && a.isAdmin;
}

// ── When a record counts (§48.5) ─────────────────────────────────────────────────────────

/** A record counts toward a total only while the switch is on, its solution is `implemented` and
 *  neither the solution nor its challenge is in the trash. */
export function impactCounts(a: { enabled: boolean; hasImpact: boolean; solutionStatus: string; trashed: boolean }): boolean {
  return a.enabled && a.hasImpact && a.solutionStatus === "implemented" && !a.trashed;
}

/** The SQL twin of `impactCounts` for a `solutions s join solution_impacts si` read; the switch is
 *  the caller's (it skips the query while off). */
export const IMPACT_COUNTS_SQL = `s.status = 'implemented' and s.trashed_at is null and c.trashed_at is null`;

/** An empty total in `currency`. */
export function emptyImpactTotals(currency: string): ImpactTotals {
  return { hoursSavedPerYear: 0, costAvoidedPerYear: 0, revenuePerYear: 0, solutionCount: 0, currency };
}

// ── Currency (§48.10) ────────────────────────────────────────────────────────────────────

/** Three uppercase letters — the shape of an ISO 4217 code. The list itself is the runtime's. */
export function isCurrencyCodeShape(v: unknown): v is string {
  return typeof v === "string" && /^[A-Z]{3}$/.test(v);
}

/** The ISO 4217 codes the runtime knows, sorted; a runtime without the list offers the default. */
export function supportedCurrencies(): string[] {
  const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
  try {
    const list = intl.supportedValuesOf?.("currency") ?? [];
    return list.length > 0 ? [...list].sort() : [IMPACT_DEFAULT_CURRENCY];
  } catch {
    return [IMPACT_DEFAULT_CURRENCY];
  }
}

export function isSupportedCurrency(v: unknown): v is string {
  return isCurrencyCodeShape(v) && supportedCurrencies().includes(v);
}

/** The stored setting as a currency: anything that is not a code falls back to the default. */
export function currencyFromSetting(value: unknown): string {
  return isCurrencyCodeShape(value) ? value : IMPACT_DEFAULT_CURRENCY;
}

// ── Formatting (§48.2, §48.8) ────────────────────────────────────────────────────────────

/** Digit grouping with a comma, the same for every viewer: `1200` → `1,200`. */
export function groupDigits(n: number): string {
  return String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** A figure's value with its unit and nothing else: `1,200` hours, `30,000 EUR` — the currency is
 *  always its code, never a symbol. */
export function impactValue(figure: ImpactFigure, value: number, currency: string): string {
  return figure === "hoursSavedPerYear" ? groupDigits(value) : `${groupDigits(value)} ${currency}`;
}

/** The long form, one line per figure on the Impact block (§48.2). */
export function impactLongLine(figure: ImpactFigure, value: number, currency: string): string {
  if (figure === "hoursSavedPerYear") return `${groupDigits(value)} ${value === 1 ? "hour" : "hours"} saved per year`;
  if (figure === "costAvoidedPerYear") return `${groupDigits(value)} ${currency} in costs avoided per year`;
  return `${groupDigits(value)} ${currency} in revenue won per year`;
}

/** The long lines of the figures that are set, in order. */
export function impactLongLines(impact: ImpactFigures, currency: string): string[] {
  return IMPACT_FIGURES.filter((f) => impact[f] !== null).map((f) => impactLongLine(f, impact[f]!, currency));
}

/** The short form on an implementation-board card (§48.8): `1,200 h · 30,000 EUR avoided · 5,000 EUR
 *  won per year` — only the figures that are set. */
export function impactShortLine(impact: ImpactFigures, currency: string): string {
  const parts: string[] = [];
  if (impact.hoursSavedPerYear !== null) parts.push(`${groupDigits(impact.hoursSavedPerYear)} h`);
  if (impact.costAvoidedPerYear !== null) parts.push(`${groupDigits(impact.costAvoidedPerYear)} ${currency} avoided`);
  if (impact.revenuePerYear !== null) parts.push(`${groupDigits(impact.revenuePerYear)} ${currency} won`);
  return `${parts.join(" · ")} per year`;
}

/** The muted line under a total (§48.6): how many solutions it comes from. */
export function impactTotalsLine(solutionCount: number): string {
  return `Estimates per year, from ${groupDigits(solutionCount)} implemented ${solutionCount === 1 ? "solution" : "solutions"}.`;
}

/** The figures of a total that are above zero, in order — a zero total is left out (§48.6). */
export function shownTotals(totals: ImpactTotals): { figure: ImpactFigure; label: string; value: string }[] {
  return IMPACT_FIGURES.filter((f) => totals[f] > 0).map((f) => ({ figure: f, label: IMPACT_FIGURE_LABEL[f], value: impactValue(f, totals[f], totals.currency) }));
}

/** The triage export's three headers (§48.8): the money ones carry the current currency code. */
export function impactExportHeaders(currency: string): [string, string, string] {
  return [IMPACT_FIGURE_LABEL.hoursSavedPerYear, `${IMPACT_FIGURE_LABEL.costAvoidedPerYear} (${currency})`, `${IMPACT_FIGURE_LABEL.revenuePerYear} (${currency})`];
}

// ── Notifications (§48.9) ────────────────────────────────────────────────────────────────

/** Event 31: asked to record impact. */
export function impactAskSubject(solutionNumber: string): string {
  return `What did ${solutionNumber} deliver?`;
}

export function impactAskMessage(solutionNumber: string, challengeNumber: string, challengeTitle: string): string {
  return `${solutionNumber} on ${challengeNumber} "${challengeTitle}" was implemented. What did it deliver? Record its impact.`;
}

export type ImpactChange = "recorded" | "changed" | "cleared";

/** Event 32: names nobody and carries no figures (decision 8). */
export function impactChangedMessage(solutionNumber: string, change: ImpactChange): string {
  if (change === "recorded") return `The impact of ${solutionNumber} was recorded.`;
  if (change === "changed") return `The impact of ${solutionNumber} was changed.`;
  return `The impact of ${solutionNumber} was removed.`;
}

/** Event 32's digest line — one line however many changes the held row stands for. */
export function impactDigestLine(solutionNumber: string | null): string {
  return solutionNumber ? `SOL-${solutionNumber}: impact updated` : "Impact updated";
}
