// @innobox/shared — SERVER-SIDE domain barrel: types, RBAC resolution, state machines,
// validation, and the e-mail engine (INNOBOX_SPEC.md §2, §12). This root import may pull
// in node-only code (node:crypto via the e-mail engine), so CLIENT components must import
// the client-safe subpaths instead — e.g. `@innobox/shared/version`.
//
// Phase 0 scaffolding: add domain modules (challenges, solutions, state machines, RBAC,
// validation, anonymity masking) to this barrel as they are implemented.
export { APP_VERSION } from "./version.js";

// Bundled e-mail engine carried over from a proven sibling project (INNOBOX_SPEC.md §12):
// crypto + Graph transport (also exposed at the `@innobox/shared/email` subpath) and the
// HTML wrapper templating (renderEmailText, renderWrappedEmailHtml, validateWrapperHtml, …).
export * from "./email.js";
export * from "./email-template.js";

// Phase 1 identity (ENTRA_AUTH_SPEC.md §5): layer-3 RBAC resolution and the shared
// append-only audit writer (packages/web/src/lib/audit.ts re-exports the latter).
export * from "./rbac.js";
export * from "./role-resolution-db.js";
export * from "./namespace-pulse.js";
export * from "./namespace-pulse-db.js";
export * from "./audit.js";

// Phase 2 first slice (INNOBOX_SPEC.md §13.1): challenge/solution status vocab,
// validation, anonymity masking, visibility gates, and the §8.3 single-winner gate.
export * from "./challenges.js";

// Phase 3 (INNOBOX_SPEC.md §10.2, §12, §7.3): comments, notifications, assignment.
export * from "./social.js";
// §10.2 replies: root resolution and thread grouping. Client-safe, also exposed at
// `@innobox/shared/comment-threads`.
export * from "./comment-threads.js";

// §11 attachments: content-type allowlist, object-key builder, ClamAV INSTREAM protocol,
// and the anonymity-safe client projection (invariant 3). Pure — storage/socket/DB live in
// the web store and worker sweep.
export * from "./attachments.js";

// Phase 4 (INNOBOX_SPEC.md §13.2-§13.4, §14.1, §14.3): dashboard/leaderboard vocab,
// platform date-format setting, CSV export escaping.
export * from "./discovery.js";

// §2 observability: pure Prometheus text-exposition helpers + the /metrics bearer-token gate,
// used by the web /metrics route and the worker /metrics handler.
export * from "./metrics.js";

// §3.1/§13.6 avatars: pure initials + deterministic fallback-color helpers (also exposed at the
// client-safe `@innobox/shared/avatars` subpath for the <AvatarBubble> component).
export * from "./avatars.js";

// §2.4 rate limiting: the worker's SCIM per-IP rule + the pure sliding-window limiter, and the
// RATE_LIMIT_MULTIPLIER resolver the web tier's token buckets also honour.
export * from "./ratelimit.js";

// §14.7 system log: which statuses are recorded, message sanitizing, the status chips, and the
// entity-in-path extraction behind anonymity masking. DB access lives in each tier.
export * from "./system-log.js";

// §15 audit browser: category chips (action prefixes), page size and export cap. Client-safe,
// also exposed at `@innobox/shared/audit-browser`.
export * from "./audit-browser.js";

// §14.6 system banner: validation, the fixed durations, lazy-expiry check. Client-safe, also
// exposed at `@innobox/shared/system-banner`.
export * from "./system-banner.js";

// §12.1 per-event notification preferences: the three follower-event toggles, the mute, and the
// PATCH parser. Client-safe, also exposed at `@innobox/shared/notification-preferences`.
export * from "./notification-preferences.js";

// §12.1 e-mail digests: the delivery choice, which events a digest holds, the fixed send slots and
// the digest's copy. Client-safe, also exposed at `@innobox/shared/email-digest`.
export * from "./email-digest.js";

// §14.10 identity sync diagnostics: the SCIM last-request settings key + throttle, and the pure
// explanation selection. Client-safe, also exposed at `@innobox/shared/identity-sync`.
export * from "./identity-sync.js";

// §15 audit hash chain: the canonical serialization v1, row-hash recomputation and the
// verification state machine behind "Verify integrity". Server-only (node:crypto).
export * from "./audit-chain.js";

// §12.4 channel webhooks: vocabulary, URL form rules + hint, the org-visible leak guard, both
// payload formats, the retry schedule and the SSRF address classifier. Client-safe, also exposed
// at `@innobox/shared/webhooks`. The transport is server-only at `@innobox/shared/webhook-send`.
export * from "./webhooks.js";
export * from "./webhook-address.js";

// §2.3 deployment config: the one canonical URL (also at the edge-safe `@innobox/shared/public-url`
// subpath) and the SMTP fallback rule web and worker share.
export * from "./public-url.js";
export * from "./smtp-env.js";
// §2.3 key validation: strict-base64 parsing of the four at-rest encryption keys and the startup
// check web and worker run (also at the edge-safe `@innobox/shared/enc-keys` subpath).
export * from "./enc-keys.js";

// §13.10/§14.11 feedback survey: the versioned catalog, offer composition, the eligibility
// predicate and roll, submission validation, and the results' privacy rules (minimum group size,
// current-day exclusion, trend buckets). Client-safe, also exposed at `@innobox/shared/survey` and
// `@innobox/shared/survey-results`.
export * from "./survey.js";
export * from "./survey-results.js";
// §2 bare UTC calendar days in the platform's EU/US order (client-safe, also at
// `@innobox/shared/calendar-day`), and the §14.5 presence person filter and window lengths web
// and worker share (also at `@innobox/shared/presence`).
export * from "./calendar-day.js";
export * from "./presence.js";
// §23 gamification: the fixed weights, caps, level curve and badge catalogue (client-safe, also at
// `@innobox/shared/gamification`) and the server-only award writer web and worker share.
export * from "./gamification.js";
export * from "./gamification-awards.js";
// §26 hype: the week, the budget, the early-hype weight, the eligibility matrix and the copy
// (client-safe, also at `@innobox/shared/hype`).
export * from "./hype.js";
// §34 topics: the field limits, the tagging rules, the bulk outcomes and the event-18 copy
// (client-safe, also at `@innobox/shared/topics`).
export * from "./topics.js";
// §50 campaigns: the field and date rules, the state, the cap, visibility, eligibility, the
// results rules, the notice copy and the closing-note prompt (client-safe, also at
// `@innobox/shared/campaigns`).
export * from "./campaigns.js";
// §39 co-authors: the team cap, the joining window, the team-change decision, the masked team and
// its compact and text forms (client-safe, also at `@innobox/shared/coauthors`).
export * from "./coauthors.js";
// …and the server-only SQL every read path uses to see an item's team.
export * from "./coauthors-db.js";
// §40 invite a solver: the caps, the request parser, the "answered" rule and the copy of the dialog,
// the banner and events 22–23 (client-safe, also at `@innobox/shared/invitations`).
export * from "./invitations.js";
// §41 "this affects me too": the headcount bounds and parsers, the eligibility matrix, the reach
// arithmetic and its SQL twin, and the copy (client-safe, also at `@innobox/shared/affected`).
export * from "./affected.js";
// §42 mark as duplicate: who may mark and from which status, which challenge may be the original,
// the note's validation and every string the feature shows (client-safe, also at
// `@innobox/shared/duplicates`).
export * from "./duplicates.js";
// §43 mentions: the token, binding and the serializer, the drafting aid's placeholders, the caps,
// the settling check's status table, the composer's query rule and the copy of the form and event
// 26 (client-safe, also at `@innobox/shared/mentions`).
export * from "./mentions.js";

// §14.12 real user monitoring: the route registry, beacon validation, error fingerprints, the INP
// rule, thresholds and the rollup arithmetic (client-safe, also at `@innobox/shared/rum`), and the
// aggregate SQL web and worker share (also at `@innobox/shared/rum-sql`).
export * from "./rum.js";
export * from "./rum-sql.js";

// §24 public submissions: the form's limits and validation, the abuse decisions, retention dates,
// the privacy-notice links and the submitter e-mails (client-safe, also at
// `@innobox/shared/public-intake`), and the server-only proof-of-work and confirmation token.
export * from "./public-intake.js";
export * from "./public-intake-pow.js";

// §4.3 `people` visibility: the access-list limits and tag-field rules (client-safe, also exposed
// at `@innobox/shared/challenge-access`) and the database half — writing the list, binding pending
// e-mails, the assignment auto-add and §12.1 event 15 — shared by the web tier and the worker.
export * from "./challenge-access.js";
export * from "./challenge-access-db.js";

// §25 agent access (MCP): the four settings with their bounds, the "via agent" projection (client-
// safe, also at `@innobox/shared/mcp`) and the server-only grant revocation + hourly sweep web and
// worker share.
export * from "./mcp.js";
export * from "./mcp-grants.js";

// §2.4 literal substring filters: the one LIKE/ILIKE escape every "contains" filter runs
// (gallery/search/triage author filters, directory search, audit and system-log searches).
export * from "./sql-like.js";

// §13.9 / §38 feature ideas: the audiences, limits, validation, order and copy (client-safe, also at
// `@innobox/shared/feature-ideas`), and the server-only switch, audience test and events 19–20 the
// web stores share. Coming soon itself lives only in the database.
export * from "./feature-ideas.js";
export * from "./feature-ideas-db.js";

// §45 the innovation board: the limits, the add request's validation and the copy (client-safe,
// also at `@innobox/shared/innovation-board`). The §4.3 exemption itself is in challenges.ts.
export * from "./innovation-board.js";

// §46 the implementation board: the columns, limits, query parser, moves, order and copy (client-safe,
// also at `@innobox/shared/implementation-board`). The rows and the status change live in the web tier.
export * from "./implementation-board.js";
// §48 impact tracking: the ranges, the validation, who may record and clear, when a record counts,
// the formatting and the copy (client-safe, also at `@innobox/shared/impact`).
export * from "./impact.js";

// §52 stuck-item alerts: the open statuses, the default targets, the waiting-time arithmetic, the
// reviewer rule, the wordings and the weekly e-mail (client-safe, also at
// `@innobox/shared/status-targets`), and the server-only settings, SQL twins, over-target list and
// job candidates web and worker share.
export * from "./status-targets.js";
export * from "./status-targets-db.js";
// §49 the year in review: the calendar, the nothing-at-zero rule, highlights, ranks and copy
// (client-safe, also at `@innobox/shared/year-in-review`), and the counting SQL both tiers share.
export * from "./year-in-review.js";
export * from "./year-in-review-db.js";
