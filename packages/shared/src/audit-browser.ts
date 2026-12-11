// Audit browser vocabulary (INNOBOX_SPEC.md §15) — pure and CLIENT-SAFE (also exposed at the
// `@innobox/shared/audit-browser` subpath for the admin page). The category chips group audit
// actions by their dotted prefix; the store turns a category into `action LIKE` predicates.

export const AUDIT_CATEGORIES = ["all", "challenges", "solutions", "comments", "attachments", "identity", "admin", "anonymity"] as const;
export type AuditCategory = (typeof AUDIT_CATEGORIES)[number];

export const AUDIT_CATEGORY_LABEL: Record<AuditCategory, string> = {
  all: "All",
  challenges: "Challenges",
  solutions: "Solutions",
  comments: "Comments",
  attachments: "Attachments",
  identity: "Identity",
  admin: "Admin",
  anonymity: "Anonymity",
};

/** The pre-rename action of the triage CSV export (§14.1), still present in historical rows. */
export const LEGACY_TRIAGE_EXPORT_ACTION = "admin.triage_exported";

/** §41.11: an admin's removal of someone's "affects me too" mark — a moderation action, so the one
 *  `affected.*` row under the Admin chip; a person's own marks stay under All only, as likes do. */
export const AFFECTED_MODERATED_ACTION = "affected.moderated";

/** SQL LIKE patterns per category (`%` is the wildcard). Anything not covered by a chip — likes,
 *  probes — still appears under All. */
export const AUDIT_CATEGORY_PATTERNS: Record<Exclude<AuditCategory, "all">, readonly string[]> = {
  challenges: ["challenge.%"],
  solutions: ["solution.%"],
  comments: ["comment.%"],
  attachments: ["attachment.%"],
  identity: ["user.%", "scim.%", "role_mapping.%", "recon.%"],
  admin: [
    "settings.%",
    "namespace.%",
    "impact_area.%",
    // §34.2 the topic list: created, updated, retired, reactivated, deleted. An admin's re-tag of a
    // challenge is `challenge.topics_changed`, under Challenges by prefix.
    "topic.%",
    "system_banner.%",
    "presence.%",
    "email.%",
    "audit.%",
    "webhook.%",
    "ai.%",
    // §14.11: a platform admin deleting a survey response (the switch is under settings.%).
    "survey.%",
    // §23.11 the one-time gamification backfill (the switch itself is a settings.* row).
    "gamification.%",
    // §25.13 agent access: grants created/revoked and clients blocked/unblocked (the settings
    // themselves are a settings.* row).
    "mcp.%",
    // §24.9 the public submission review queue: accept, decline, discard and contact erasure.
    "public_submission.%",
    // §45.10 the innovation board: a member added or removed.
    "innovation_board.%",
    // §50.13 campaigns: created, updated, ended, deleted, note_changed. An admin putting a challenge
    // into or out of a campaign is `challenge.campaign_changed`, under Challenges by prefix.
    "campaign.%",
    // §49.12 the year in review's daily announcement (counts only; the switch is a settings.* row).
    "year_in_review.%",
    // §51.11 the namespace pulse: a pair dismissed as not a duplicate.
    "pulse.%",
    "%.exported",
    // The triage CSV export was once audited under this name (now `triage.exported`). Audit rows
    // are immutable, so the historical ones are kept under the same chip by name.
    LEGACY_TRIAGE_EXPORT_ACTION,
    // Matched by name: `affected.%` would pull every colleague's own mark under this chip.
    AFFECTED_MODERATED_ACTION,
  ],
  // Admin reveals and self-reveals (§9) — the most sensitive reads to review.
  anonymity: ["anonymity.%"],
};

export function parseAuditCategory(raw: string | null | undefined): AuditCategory {
  return (AUDIT_CATEGORIES as readonly string[]).includes(raw ?? "") ? (raw as AuditCategory) : "all";
}

/** Pages of 100, infinite scroll (§15). */
export const AUDIT_PAGE_SIZE = 100;
/** The CSV export cap, newest-first (§15). */
export const AUDIT_EXPORT_CAP = 50_000;
