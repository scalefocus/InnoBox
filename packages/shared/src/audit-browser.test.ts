// Unit tests for the §15 audit-browser vocabulary: the category parser and the prefix table.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AFFECTED_MODERATED_ACTION,
  AUDIT_CATEGORIES,
  AUDIT_CATEGORY_LABEL,
  AUDIT_CATEGORY_PATTERNS,
  AUDIT_EXPORT_CAP,
  AUDIT_PAGE_SIZE,
  LEGACY_TRIAGE_EXPORT_ACTION,
  parseAuditCategory,
} from "./audit-browser.js";

test("parseAuditCategory accepts the chips and falls back to All", () => {
  for (const c of AUDIT_CATEGORIES) assert.equal(parseAuditCategory(c), c);
  assert.equal(parseAuditCategory("nonsense"), "all");
  assert.equal(parseAuditCategory(null), "all");
});

test("every non-All category has a label and at least one LIKE pattern", () => {
  for (const c of AUDIT_CATEGORIES) {
    assert.ok(AUDIT_CATEGORY_LABEL[c]);
    if (c !== "all") assert.ok(AUDIT_CATEGORY_PATTERNS[c].length > 0, c);
  }
});

test("the spec's prefixes are covered", () => {
  assert.deepEqual(AUDIT_CATEGORY_PATTERNS.challenges, ["challenge.%"]);
  assert.ok(AUDIT_CATEGORY_PATTERNS.identity.includes("scim.%"));
  assert.ok(AUDIT_CATEGORY_PATTERNS.identity.includes("role_mapping.%"));
  assert.ok(AUDIT_CATEGORY_PATTERNS.admin.includes("%.exported"), "every export lands under Admin");
  assert.ok(AUDIT_CATEGORY_PATTERNS.admin.includes("system_banner.%"));
  assert.ok(AUDIT_CATEGORY_PATTERNS.admin.includes("audit.%"), "audit.chain_started / audit.verified land under Admin");
  assert.ok(AUDIT_CATEGORY_PATTERNS.admin.includes("webhook.%"), "channel-webhook changes land under Admin");
  assert.ok(AUDIT_CATEGORY_PATTERNS.admin.includes("ai.%"), "AI provider changes land under Admin");
  assert.ok(AUDIT_CATEGORY_PATTERNS.admin.includes("survey.%"), "survey response deletes land under Admin");
  assert.ok(AUDIT_CATEGORY_PATTERNS.admin.includes("gamification.%"), "the gamification backfill lands under Admin");
  assert.ok(AUDIT_CATEGORY_PATTERNS.admin.includes("public_submission.%"), "public submission decisions land under Admin");
  assert.ok(AUDIT_CATEGORY_PATTERNS.admin.includes("topic.%"), "topic curation lands under Admin (§34.2)");
  assert.equal(AUDIT_PAGE_SIZE, 100);
  assert.equal(AUDIT_EXPORT_CAP, 50_000);
});

/** SQL LIKE semantics for the patterns above (`%` = any run, `_` = any one char). */
function likeMatches(pattern: string, value: string): boolean {
  const re = pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*").replace(/_/g, ".");
  return new RegExp(`^${re}$`).test(value);
}
const inCategory = (category: keyof typeof AUDIT_CATEGORY_PATTERNS, action: string) =>
  AUDIT_CATEGORY_PATTERNS[category].some((p) => likeMatches(p, action));

test("every export lands under Admin — the triage export under its current and its legacy name", () => {
  for (const action of ["audit.exported", "triage.exported", LEGACY_TRIAGE_EXPORT_ACTION]) {
    assert.ok(inCategory("admin", action), action);
  }
  assert.equal(LEGACY_TRIAGE_EXPORT_ACTION, "admin.triage_exported", "historical rows carry exactly this name");
  assert.ok(!inCategory("admin", "challenge.status_changed"), "the Admin chip does not swallow domain events");
});

test("an admin's removal of a mark lands under Admin by name; a person's own marks stay under All only", () => {
  assert.equal(AFFECTED_MODERATED_ACTION, "affected.moderated");
  assert.ok(inCategory("admin", "affected.moderated"));
  for (const own of ["affected.marked", "affected.changed", "affected.removed"]) {
    for (const category of Object.keys(AUDIT_CATEGORY_PATTERNS) as (keyof typeof AUDIT_CATEGORY_PATTERNS)[]) {
      assert.ok(!inCategory(category, own), `${own} must not match ${category}`);
    }
  }
});

test("anonymity reveals have their own chip and land nowhere else", () => {
  assert.ok(AUDIT_CATEGORIES.includes("anonymity"));
  assert.equal(AUDIT_CATEGORY_LABEL.anonymity, "Anonymity");
  assert.deepEqual(AUDIT_CATEGORY_PATTERNS.anonymity, ["anonymity.%"]);
  for (const action of ["anonymity.revealed", "anonymity.self_revealed"]) {
    assert.ok(inCategory("anonymity", action), action);
    for (const other of Object.keys(AUDIT_CATEGORY_PATTERNS) as (keyof typeof AUDIT_CATEGORY_PATTERNS)[]) {
      if (other !== "anonymity") assert.ok(!inCategory(other, action), `${action} must not match ${other}`);
    }
  }
  assert.ok(!inCategory("anonymity", "challenge.status_changed"));
});

test("campaign actions land under Admin; a challenge's campaign change under Challenges", () => {
  for (const action of ["campaign.created", "campaign.updated", "campaign.ended", "campaign.deleted", "campaign.note_changed"]) {
    assert.ok(inCategory("admin", action), action);
    assert.ok(!inCategory("challenges", action), `${action} is not a challenge event`);
  }
  assert.ok(inCategory("challenges", "challenge.campaign_changed"));
  assert.ok(!inCategory("admin", "challenge.campaign_changed"), "curation of one challenge stays with the challenge");
});
