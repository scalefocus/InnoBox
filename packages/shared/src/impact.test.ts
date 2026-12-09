// §48 impact tracking rules (INNOBOX_SPEC.md §48.2–§48.5, §48.8–§48.10): the validation edges, who
// may record and clear, when a record counts, the stale-copy check, the formatting and the copy.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SOLUTION_STATUSES } from "./challenges.js";
import {
  IMPACT_COPY,
  IMPACT_DEFAULT_CURRENCY,
  IMPACT_HOURS_MAX,
  IMPACT_MONEY_MAX,
  IMPACT_NOTE_MAX,
  currencyFromSetting,
  groupDigits,
  impactAskMessage,
  impactAskSubject,
  impactChangedMessage,
  impactClearConfirm,
  impactCounts,
  impactDigestLine,
  impactExportHeaders,
  impactLongLines,
  impactShortLine,
  impactTotalsLine,
  isStaleImpactBase,
  isSupportedCurrency,
  mayClearImpact,
  mayRecordImpact,
  parseBaseUpdatedAt,
  parseImpactInput,
  sameImpact,
  shownTotals,
  type ImpactAccessInput,
} from "./impact.js";

const value = (body: unknown) => {
  const parsed = parseImpactInput(body);
  assert.equal(parsed.ok, true, JSON.stringify(parsed));
  if (!parsed.ok) throw new Error("unreachable");
  return parsed.value;
};
const error = (body: unknown) => {
  const parsed = parseImpactInput(body);
  assert.equal(parsed.ok, false, JSON.stringify(body));
  return parsed.ok ? "" : parsed.error;
};

test("parseImpactInput: a missing or null figure is empty; the rest are kept", () => {
  assert.deepEqual(value({ hoursSavedPerYear: 1200 }), { hoursSavedPerYear: 1200, costAvoidedPerYear: null, revenuePerYear: null, note: null });
  assert.deepEqual(value({ hoursSavedPerYear: null, costAvoidedPerYear: 30000, revenuePerYear: 5000, note: "  From the pilot.  " }), {
    hoursSavedPerYear: null,
    costAvoidedPerYear: 30000,
    revenuePerYear: 5000,
    note: "From the pilot.",
  });
});

test("parseImpactInput: the edges of each range", () => {
  assert.equal(value({ hoursSavedPerYear: 1 }).hoursSavedPerYear, 1);
  assert.equal(value({ hoursSavedPerYear: IMPACT_HOURS_MAX }).hoursSavedPerYear, IMPACT_HOURS_MAX);
  assert.equal(value({ costAvoidedPerYear: IMPACT_MONEY_MAX }).costAvoidedPerYear, IMPACT_MONEY_MAX);
  assert.equal(value({ revenuePerYear: IMPACT_MONEY_MAX }).revenuePerYear, IMPACT_MONEY_MAX);
  for (const bad of [0, -1, 1.5, IMPACT_HOURS_MAX + 1, "12", true, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.match(error({ hoursSavedPerYear: bad }), /^Hours saved per year must be a whole number from 1 to 1,000,000/, String(bad));
  }
  assert.match(error({ costAvoidedPerYear: IMPACT_MONEY_MAX + 1 }), /^Costs avoided per year must be a whole number from 1 to 1,000,000,000/);
  assert.match(error({ revenuePerYear: 0 }), /^Revenue won per year/);
});

test("parseImpactInput: at least one figure — a note alone is not a record", () => {
  assert.equal(error({}), IMPACT_COPY.noFigure);
  assert.equal(error({ note: "Just words" }), IMPACT_COPY.noFigure);
  assert.equal(error({ hoursSavedPerYear: null, costAvoidedPerYear: null, revenuePerYear: null }), IMPACT_COPY.noFigure);
});

test("parseImpactInput: the note is plain text of at most 500 characters; empty is stored as null", () => {
  assert.equal(value({ hoursSavedPerYear: 1, note: "   " }).note, null);
  assert.equal(value({ hoursSavedPerYear: 1, note: "x".repeat(IMPACT_NOTE_MAX) }).note!.length, IMPACT_NOTE_MAX);
  assert.equal(error({ hoursSavedPerYear: 1, note: "x".repeat(IMPACT_NOTE_MAX + 1) }), IMPACT_COPY.noteTooLong);
  assert.equal(error({ hoursSavedPerYear: 1, note: 5 }), "note must be text");
  for (const bad of [null, "x", [1]]) assert.equal(parseImpactInput(bad).ok, false);
});

test("parseBaseUpdatedAt and the stale-copy check", () => {
  assert.deepEqual(parseBaseUpdatedAt(undefined), { ok: true, value: null });
  assert.deepEqual(parseBaseUpdatedAt(null), { ok: true, value: null });
  assert.equal(parseBaseUpdatedAt("nope").ok, false);
  assert.equal(parseBaseUpdatedAt(5).ok, false);
  const at = new Date("2026-12-01T10:00:00.000Z");
  assert.equal(isStaleImpactBase(null, null), false, "a first recording finds no record");
  assert.equal(isStaleImpactBase(null, at.toISOString()), true, "an edit of a record that is gone");
  assert.equal(isStaleImpactBase(at, null), true, "a first recording that finds a record");
  assert.equal(isStaleImpactBase(at, at.toISOString()), false);
  assert.equal(isStaleImpactBase(at, "2026-12-01T09:59:59.000Z"), true);
});

test("sameImpact: a save that changes nothing", () => {
  const a = { hoursSavedPerYear: 5, costAvoidedPerYear: null, revenuePerYear: null, note: null };
  assert.equal(sameImpact(a, { ...a }), true);
  assert.equal(sameImpact(a, { ...a, note: "x" }), false);
  assert.equal(sameImpact(a, { ...a, hoursSavedPerYear: 6 }), false);
});

const access = (over: Partial<ImpactAccessInput> = {}): ImpactAccessInput => ({
  enabled: true,
  solutionStatus: "implemented",
  trashed: false,
  canSeeChallenge: true,
  isAssignee: false,
  isAuthor: false,
  isAdmin: false,
  ...over,
});

test("mayRecordImpact: the assignee, an author and an admin — nobody else, and only while implemented", () => {
  assert.equal(mayRecordImpact(access()), false, "a committee member or bystander as such");
  for (const who of ["isAssignee", "isAuthor", "isAdmin"] as const) {
    assert.equal(mayRecordImpact(access({ [who]: true })), true, who);
    assert.equal(mayRecordImpact(access({ [who]: true, enabled: false })), false, `${who}: switch off`);
    assert.equal(mayRecordImpact(access({ [who]: true, trashed: true })), false, `${who}: in the trash`);
    assert.equal(mayRecordImpact(access({ [who]: true, canSeeChallenge: false })), false, `${who}: cannot see the challenge`);
    for (const status of SOLUTION_STATUSES) {
      assert.equal(mayRecordImpact(access({ [who]: true, solutionStatus: status })), status === "implemented", `${who} at ${status}`);
    }
  }
});

test("mayClearImpact: admins only, under the same conditions", () => {
  assert.equal(mayClearImpact(access({ isAdmin: true })), true);
  assert.equal(mayClearImpact(access({ isAssignee: true, isAuthor: true })), false);
  assert.equal(mayClearImpact(access({ isAdmin: true, solutionStatus: "in_implementation" })), false);
  assert.equal(mayClearImpact(access({ isAdmin: true, trashed: true })), false);
  assert.equal(mayClearImpact(access({ isAdmin: true, enabled: false })), false);
});

test("impactCounts: on, recorded, implemented and not in the trash", () => {
  const base = { enabled: true, hasImpact: true, solutionStatus: "implemented", trashed: false };
  assert.equal(impactCounts(base), true);
  assert.equal(impactCounts({ ...base, enabled: false }), false);
  assert.equal(impactCounts({ ...base, hasImpact: false }), false);
  assert.equal(impactCounts({ ...base, trashed: true }), false);
  for (const status of SOLUTION_STATUSES) assert.equal(impactCounts({ ...base, solutionStatus: status }), status === "implemented", status);
});

test("the long and short forms show only the figures that are set, the currency as its code", () => {
  const all = { hoursSavedPerYear: 1200, costAvoidedPerYear: 30000, revenuePerYear: 5000 };
  assert.deepEqual(impactLongLines(all, "EUR"), ["1,200 hours saved per year", "30,000 EUR in costs avoided per year", "5,000 EUR in revenue won per year"]);
  assert.deepEqual(impactLongLines({ hoursSavedPerYear: 1, costAvoidedPerYear: null, revenuePerYear: null }, "EUR"), ["1 hour saved per year"]);
  assert.equal(impactShortLine(all, "EUR"), "1,200 h · 30,000 EUR avoided · 5,000 EUR won per year");
  assert.equal(impactShortLine({ hoursSavedPerYear: null, costAvoidedPerYear: 250, revenuePerYear: null }, "USD"), "250 USD avoided per year");
  assert.equal(groupDigits(1_000_000_000), "1,000,000,000");
  assert.equal(groupDigits(999), "999");
});

test("totals: a zero total is left out, and the line counts the solutions", () => {
  const shown = shownTotals({ hoursSavedPerYear: 1500, costAvoidedPerYear: 0, revenuePerYear: 7000, solutionCount: 2, currency: "EUR" });
  assert.deepEqual(shown, [
    { figure: "hoursSavedPerYear", label: "Hours saved per year", value: "1,500" },
    { figure: "revenuePerYear", label: "Revenue won per year", value: "7,000 EUR" },
  ]);
  assert.equal(impactTotalsLine(1), "Estimates per year, from 1 implemented solution.");
  assert.equal(impactTotalsLine(12), "Estimates per year, from 12 implemented solutions.");
});

test("the export headers carry the currency code on the money columns", () => {
  assert.deepEqual(impactExportHeaders("USD"), ["Hours saved per year", "Costs avoided per year (USD)", "Revenue won per year (USD)"]);
});

test("currency: an ISO 4217 code the runtime knows; anything else falls back to the default", () => {
  assert.equal(isSupportedCurrency("EUR"), true);
  assert.equal(isSupportedCurrency("USD"), true);
  for (const bad of ["eur", "EURO", "", "€", 978, null, "ZZZ"]) assert.equal(isSupportedCurrency(bad), false, String(bad));
  assert.equal(currencyFromSetting("USD"), "USD");
  for (const bad of [null, undefined, "usd", 5]) assert.equal(currencyFromSetting(bad), IMPACT_DEFAULT_CURRENCY);
});

test("the notification copy names nobody, carries no figures and no spec reference", () => {
  assert.equal(impactAskSubject("SOL-34"), "What did SOL-34 deliver?");
  assert.equal(impactAskMessage("SOL-34", "CH-12", "Slow onboarding"), 'SOL-34 on CH-12 "Slow onboarding" was implemented. What did it deliver? Record its impact.');
  assert.equal(impactChangedMessage("SOL-34", "recorded"), "The impact of SOL-34 was recorded.");
  assert.equal(impactChangedMessage("SOL-34", "changed"), "The impact of SOL-34 was changed.");
  assert.equal(impactChangedMessage("SOL-34", "cleared"), "The impact of SOL-34 was removed.");
  assert.equal(impactDigestLine("34"), "SOL-34: impact updated");
  assert.equal(impactClearConfirm("SOL-34"), "Remove the recorded impact of SOL-34? This cannot be undone.");
  assert.ok(!JSON.stringify(IMPACT_COPY).includes("§"));
});
