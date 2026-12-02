# INNOBOX_SPEC.md — InnoBox

> **The authoritative specification.** Every change to app behavior lands here first,
> is reviewed and approved, and only then gets implemented. Code follows spec, never
> the reverse. `§n` references are internal to this document.
>
> Status: **v0.34 — draft for review** (2026-12-01; v0.2 added the UI and CI/CD
> sections; v0.3 pinned every externally-referenced convention inline, so the
> document is fully self-contained; v0.4 pinned the canonical production URL as
> deployment configuration (`PUBLIC_BASE_URL`), aligned §12.1 with the bundled
> delegated-Graph e-mail engine, and named the bundled implementation skills; v0.5
> synced the §2.2 token table to the scalify-ui brand sheet per the "skill wins"
> rule in §2.2; v0.6 pinned the Phase 1 identity decisions in §3/§4.2 and added
> `ENTRA_AUTH_SPEC.md` as the detailed identity integration spec; v0.7 pinned the
> §2.2 attribution rule and the §2.3 "no organization-specific values in the
> repository" rule for open-source readiness; v0.8 pinned the actual open-source
> release in **§21** — Apache-2.0, the brand as a removable default, GitHub as the
> new home, and the reframing of §2.2's attribution rule from a mention count into a
> fork-removability guarantee; v0.9 added eight operability and engagement features,
> each shipped as its own minor release in this order: rate limiting for search and SCIM (§2.4), the system
> log (§14.7), audit browser filters + CSV export (§15), the system banner (§14.6),
> "new since your last visit" markers (§13.1), the duplicate warning on submit (§6.1),
> per-event notification preferences and coalesced comment notifications (§12.1); v0.10
> added ten more features, each again shipped as its own minor release in this order:
> the submission lock (§6.4), the shared popover treatment (§2.2), a full Auth.js cookie
> sweep on sign-out and sign-in relinking of SCIM-provisioned accounts (§3), a CSP mode
> switch with a violation-report sink (§2.4), erasure with hand-over of open assignments
> (§3), identity-sync diagnostics (§14.10), a hash-chained, verifiable audit log (§15), a
> cards/list toggle on the Challenges gallery (§13.1), per-namespace channel webhooks to
> Teams or any JSON receiver (§12.4), and featured challenges on Home (§13.2); v0.11
> (2026-10-09) followed a full spec-vs-code audit: where the shipped behaviour was
> accepted the spec now describes it, and every place where the code still has to change
> is marked inline (see *Implementation gaps* below); a second pass re-triaged every
> marker against the code shipped since, deleted the closed ones, and wrote in the
> product owner's decisions and the defaults chosen where the spec was silent; v0.12
> (2026-10-09) specified four features still to be built, each marked as a new-feature
> gap: the What's new update notice with a greyed-out *Coming soon* list (§13.9), the
> feedback survey with its admin results (§13.10, §14.11), and the AI integration with
> Open WebUI or OpenAI and its four tasks (§22); v0.13 (2026-10-12) specified
> gamification — points, levels, achievement and leader badges — as a new-feature gap
> (§23), lifting the former "no reward points" non-goal (§19); v0.14 (2026-10-12)
> specified four more features, each a new-feature gap: public submissions from people
> outside the organization (§24), one-level replies to comments (§10.2), daily and weekly
> e-mail digests (§12.1), and a 30-day trash with restore for deleted challenges and
> solutions (§10.4), lifting the matching §19 non-goals; v0.15 (2026-10-13) specified
> agent access through an MCP server — OAuth sign-in, 15 read-and-contribute tools,
> "via agent" attribution and four agent badges — as a new-feature gap (§25); v0.16
> (2026-10-14) added bug reports to the feedback survey — a sidebar bug button, a Bug
> category in the survey card, and their own source in the admin results (§13.10,
> §14.11); v0.17 (2026-10-16) moved both admin charts to Apache ECharts and added
> weekly and monthly active-user lines, sampled once a day, to the Currently online
> chart (§14.5, §14.11), and ruled out proprietary dependency licences (§21.1); v0.18
> (2026-10-19) specified **hype** — a scarce weekly endorsement of 3 per person on open
> challenges and solutions, counting double in an item's first week, with a per-viewer
> "Hyped this week" board on Home, author points and a Talent Scout badge for the hyper
> (§26); v0.19 (2026-10-21) cut the steady-state request and query load without changing
> what anyone sees: the bell, the new-challenges bubble, the triage attention bubble and
> the system banner now share **one pulse poll** that pauses while the tab is hidden
> (§12.2), inbox rows carry the challenge and solution they are about as real columns so
> the read-time gates are index lookups (§5, §12.1), and a request's identity, roles and
> access list resolve in **one statement**, at most once per request (§4.2); v0.20
> (2026-10-22) specified **co-authors** — a challenge or a solution written by a team of
> up to five, every member with the author's rights and full credit, no lead and no
> invitation, never on an anonymous item — as a new-feature gap (§27); v0.21
> (2026-10-22) added ten **feature stubs**, each a new-feature gap that records the
> intent and the decisions known so far and must be grilled and completed before it is
> built: impact tracking (§28), "this affects me too" (§29), mark as duplicate (§30),
> triage aging and stuck-item alerts (§31), the implementation board (§32), invite a
> solver (§33), topics (§34), campaigns (§35), the year in review (§36) and the namespace
> pulse (§37), lifting the "no campaigns" non-goal and narrowing the digest one (§19); v0.22
> (2026-10-22) specified **topics** — curated tags, up to three per challenge, that anyone
> can follow to hear when a new challenge in them opens for solutions — completing the §34
> stub); v0.23
> (2026-10-22) specified **feature ideas** — an upvote on every *Coming soon* entry, and
> proposals that a platform admin writes up and approves into the plan, credited to the
> proposer unless they opt out, with decision and "now available" notifications, points
> on approval and shipping, and a Roadmapper badge (§38, §13.9); v0.24 (2026-10-22) made
> the database the only home of *Coming soon*: the ten teased features became planned
> entries that a migration seeds and platform admins edit, and their sections left this
> document with them — co-authors (§27) and the nine remaining stubs (§28–§33, §35–§37),
> whose numbers are retired, not reused. A new-feature marker no longer needs a teaser,
> and the feature-ideas switch now gates only proposals from people who are not
> platform admins (§13.9, §38); v0.25 (2026-10-22) brought **co-authors** back to be
> built, as §39 with notification event 21 (the retired §27 and event 17 stay unused),
> hardened against takeover and churn — nobody else can remove the creator, a leave is
> final, and team-change e-mails are capped at one per person per item a day — and
> barred a committee member from moving an item they are an author of, solo or team
> (§39, §4.2, §7.2, §8.2); v0.26 (2026-10-23) gave every feature-idea proposal a
> **title** of the proposer's own — required, at most 60 characters, seen only by the
> proposer and platform admins — that names the idea in the review queue, the proposer's
> own list and the decline notice, and pre-fills the published title on approval (§38);
> v0.27 (2026-10-28) specified **invite a solver** as a new-feature gap — on a challenge
> open for solutions, anyone who can see it invites up to five colleagues who can see it
> too, with an optional note; the invitee hears by e-mail and in-app (event 22) and
> finds a banner with a quiet *Not for me*; when they propose, every inviter is told
> in-app (event 23) and moves toward a Matchmaker badge — never widening visibility,
> naming nobody anonymous, and seen by nobody but the two people involved (§40); v0.28
> (2026-11-09) specified **"this affects me too"** as a new-feature gap — on a challenge
> past triage, anyone but its authors says it affects them with a headcount of 1–1,000,
> added to the authors' own estimate from the submit form; the challenge shows *about N
> people affected* and the public list of who said so, the triage queue gains a sortable
> Reach column, the gallery a *Widest reach* sort, and the duplicate warning a way to
> mark the match instead of submitting; the authors hear of each new marker once
> (event 24), with no points and no switch (§41); v0.29 (2026-11-16) specified **mark
> as duplicate** as a new-feature gap — a new terminal `duplicate` status that only
> admins (from any open status) and the committee or assignee (from review) set, through
> one dialog that picks an original at least as visible as the duplicate; the duplicate's
> followers move to the original, its "affects me too" marks and its authors' estimate
> count toward the original's reach, its comments close, chains are re-pointed so none
> ever forms, every pointer is filtered per viewer, its authors, assignee and followers
> are told (event 25), and an outside submitter's outcome mail follows the original
> (§42); v0.30 (2026-11-17) specified **mentions** — typing `@` in
> either text box of the solution form picks a colleague who can see the challenge; the
> text stores a reference rather than a name, so a rename follows and an erased person
> reads *Deleted User*; each mentioned person is told once (event 26), by e-mail and
> in-app, at the first moment the solution is visible to them — never about a closed
> solution, and never who wrote an anonymous one — with a mute, caps of 10 people per
> solution and 30 a day, no follow, no points and no switch (§43); v0.31 (2026-11-23)
> specified **Markdown, links and mentions in comments** as a new-feature gap — every
> comment thread gets a multi-line box with *Markdown* and *Preview* tabs; a comment
> keeps its line breaks, renders a chat-sized subset of Markdown, old comments included,
> and turns web addresses into links that open in a new tab; `@` mentions a colleague
> who can read the thread right now, told at once (event 27) in place of the ordinary
> comment notice, under one renamed *Mentions* switch and a daily budget shared with
> solution text — lifting the "no rich text" and "no mentions in comments" non-goals
> (§44); v0.32 (2026-11-23)
> specified the **innovation board** as a new-feature gap — one platform-wide list of
> up to 100 people that platform admins keep in Administration; a member reads
> `awaiting_triage` challenges and `proposed` solutions wherever the visibility rule
> already admits them, and is told of every new challenge and every new solution
> (events 1 and 2, by e-mail and in-app, under their digest choice, with no mute) —
> with no triage, no status change, no reveal and no restricted content; a person is
> told once when added (event 28), the roster is seen by platform admins only, and the
> submit forms say the board can read a submission before review (§45); v0.33
> (2026-11-25) specified the **implementation board** as a new-feature gap — one page,
> *Implementation* in the sidebar, where every solution from `accepted_internally` to
> `implemented` that the viewer can see, across namespaces, is a card in the column of
> its status while its challenge is `valid` or `solved` (an implemented one for 90
> days); whoever may change a solution's status on its detail page moves its card, from
> a *Move to…* menu or by dragging, as an ordinary status change — only a move into
> *Implemented* asks first, and a move made from an out-of-date card is refused under a
> row lock that every solution status change now takes; the board filters by namespace,
> impact area, topic, *Involving me* and *Following*, re-reads itself every 30 seconds
> and is linked from Home and Quick start — with no reject on the board and no new
> notification, points, badge, agent tool or switch (§46; the retired §32 stays
> unused) — and restated §8.3 as the app already behaves: the single-winner gate covers
> all five statuses, `implemented` sends events 3 and 8, an admin's move out of
> `implemented` reverses nothing, and implementing under an already-solved challenge
> does not post `challenge.solved` again (§8.3); v0.34 (2026-12-01) specified
> **verified applications for agent access** as a new-feature gap — client registration
> stays open, but a platform admin now **verifies** an application, and a new setting
> decides which unverified ones may ask a person for a connection: any, only those that
> return to the person's own computer (the default), or none; a held application shows
> a waiting page, platform admins are told once (event 29) and the person who first
> opened it is told when it is verified (event 30); the consent page's *Unverified
> application* notice now lasts until an admin verifies, not until the first approval;
> the registered-clients list gains destinations, a state and *first opened by*; and a
> registrant can read or delete its own registration through an RFC 7592 endpoint, never
> change it (§25.14)).
> Derived from the legacy
> Power Apps "InnoBox" canvas app (solution export `innobox-solution-master@e67e8ca94e4`)
> and a requirements interview with the product owner. This is a **brand-new
> development**: it serves the same business process but carries **no backwards
> compatibility** with, and no data migration from, the Power Apps app or its
> SharePoint lists.
>
> **Implementation gaps.** A block that starts **`⚠ GAP-nn`** marks a place where the
> shipped code does not yet do what the surrounding text says. The spec text is
> authoritative; the marker states what the code must change to match it. A
> **`· code fix`** marker is a divergence in something that exists; a **`· new
> feature`** marker is a specified feature not yet built. Neither kind is tied to the
> What's new page's *Coming soon* list (§13.9), which lives in the database. Markers are
> numbered across this document and `ENTRA_AUTH_SPEC.md`, and each is deleted in the
> same commit that closes it, so `grep -n "GAP-" INNOBOX_SPEC.md ENTRA_AUTH_SPEC.md`
> always lists exactly the open work.

---

## §1 What this is

**InnoBox** — an enterprise, self-hosted **challenge & solution management** platform:
employees raise **Challenges** (problems worth solving), colleagues propose
**Solutions**, a per-namespace review organization (admins + committee) triages,
validates, and drives the winning solution to implementation. Social signals (likes,
comments, follows), leaderboards, and notifications keep the innovation funnel alive.

Identity/access is anchored in **Microsoft Entra ID** (OIDC sign-in, SCIM 2.0
provisioning, group-based RBAC). The complete non-functional profile — architecture,
stack, UI system, deployment model, security invariants, and engineering process —
is pinned explicitly in §2 and §17; this document stands alone.

### §1.1 Terminology (legacy → new)

The Power Apps app mixed three names for the parent entity and two generations of
screens. The new vocabulary is fixed:

| Legacy term(s) | New term |
|---|---|
| innovation / problem / idea (parent entity) | **Challenge** |
| innovation solution / proposed idea (child entity) | **Solution** |
| reporter / inventor | **Author** |
| approval team / innobox admins (O365 group) | **Namespace Admin** (+ **Committee**, new) |
| "Anonymous Jedi" / "Anonymous Team" | **Anonymous** (neutral, corporate) |
| request number | **Challenge number / Solution number** (`CH-123`, `SOL-456`) |

Status renames are in §7.1/§8.1.

---

## §2 Architecture & non-functional requirements

TypeScript monorepo (pnpm workspaces — `@innobox/shared`, `@innobox/web`,
`@innobox/worker`), three processes + two stateful backends + a scanner:

- **`packages/web`** — Next.js (App Router) **standalone** server: UI + REST API +
  admin panel + OIDC (Auth.js/Entra). **Never Vercel.**
- **`packages/worker`** — standalone Node service: SCIM 2.0 endpoints, Entra
  reconciliation, ClamAV scan pipeline, notification dispatch (outbox), channel-webhook
  delivery (§12.4). **Singleton, leader-locked** via Postgres advisory lock. Its
  leader-only sweeps include the notification and webhook-delivery sweeps (every 30 s),
  the first directory sync for new users (every 30 s, §3),
  the system-log alert (every 5 min, §14.7), and the **hourly housekeeping sweep**
  (presence rollup and daily snapshot §14.5, system-log trim §14.7, webhook-delivery trim §12.4, stale
  upload sessions §11, the real-user-monitoring rollup and trims §14.12). Pure-DB sweeps are scheduled before the Entra-credential check,
  so a missing Graph/S3 configuration never skips them. Only work that calls Microsoft
  Graph (reconciliation and its first directory sync, photo sync, the Graph mail
  transport) depends on the Entra
  credentials; the notification sweep (SMTP needs no Entra), the ClamAV scan sweep, and
  the draft and upload-session GC run regardless.
- **`packages/shared`** — domain types, RBAC resolution, state-machine logic,
  validation.
- **Postgres** — metadata, `tsvector` FTS, append-only `audit_log`.
- **S3/MinIO** — immutable attachment objects.
- **ClamAV** — attachment scanning.
- **Deployment** — docker compose stack (`postgres`, `migrate`, `minio`, `clamav`,
  `web`, `worker`, `proxy`); plain-SQL migrations in `db/migrations` applied in order
  by the `migrate` service.

Cross-cutting requirements:

- **Node 24 LTS** (the runtime images, `.tool-versions`, CI, and `engines` all name the
  same major), pnpm 9.x pinned via `packageManager`; TypeScript everywhere, ESM. The
  platform tracks a Node line that is still receiving security fixes: Node 20 reached
  end-of-life in April 2026, and moving to the next LTS line before the current one's
  end-of-life is a routine maintenance task, not a feature.
- Parameterized SQL through a thin query layer; no ORM magic.
- Secrets via env / mounted files only; never in images or the repo.
- Structured JSON logs; health `/healthz`, readiness `/readyz`, Prometheus `/metrics`
  on **both** web and worker. `/metrics` emits the Prometheus text exposition format:
  `innobox_build_info{version,service}`, `innobox_up`, process memory/uptime gauges,
  (web) `innobox_csp_violations_total{directive}` (§2.4), and (worker)
  `innobox_worker_leader` plus notification- and scan-sweep counters and
  `innobox_webhook_deliveries_total{outcome}` (§12.4). When
  `METRICS_TOKEN` is set, `/metrics` requires `Authorization: Bearer <token>` (401 otherwise),
  compared in **constant time**. When it is unset, `/metrics` is open **only outside
  production** (local dev); in a production build (`NODE_ENV=production`) an unset token
  **disables** the endpoint (404) rather than exposing it, so forgetting the variable can
  never publish process details through the public proxy. `/healthz` and `/readyz` stay
  unauthenticated (orchestrator probes) but return **only** a status word
  (`ok` / `not_ready`) and the failing check's name — never an exception message,
  host, role, or other connection detail; the detail goes to the structured log.
- **Timestamps: store UTC (`timestamptz`), serialize UTC ISO, convert in the browser**
  via a shared formatter. Display style (EU dd/mm/yyyy 24h vs US mm/dd/yyyy AM/PM) is
  a platform setting (§14.3). **Bare UTC calendar days** (`date` columns — §14.5,
  §14.11) are the exception: they render in that EU/US order through the shared
  calendar-day formatter (`formatCalendarDay`), never through a time zone, which would
  shift them back a day west of UTC. (Release dates, §13.9, go further and show
  `YYYY-MM-DD` as is.)
- `APP_VERSION` in `packages/shared/src/version.ts`, shown in the sidebar colophon;
  bumped on every behavior change; matching entry in the **What's new** changelog
  (`/whats-new`) in the same commit. Commit subjects `type(scope): summary (vX.Y.Z)`.
- Gated spec-first change workflow, release ritual, and testing bar: §17.

### §2.1 Platform invariants (non-negotiable)

1. **Roles resolve from SCIM-synced group membership + `role_mappings`, never from
   OIDC token claims** (Entra group-claim overage). The three grants made inside the
   app — a challenge's assignee (§7.3), a `people` access list (§4.3) and innovation
   board membership (§45) — are database rows written by an authorized admin; they too
   are never read from a token.
2. **All access is auth-required and strictly visibility-filtered.** A
   namespace-restricted challenge must never leak through lists, search,
   autocomplete, counts, KPIs, leaderboards, notifications, or outbound channel
   webhooks (§12.4) to users outside its namespace (§4.3). There are exactly **two**
   unauthenticated surfaces. The first is the Home route (`/`),
   which doubles as the sign-in landing: while unauthenticated it renders a static
   welcome and the sign-in control **only** — no challenge/solution/user data, KPIs,
   counts, spotlights, search, or notifications are fetched or shown (§2.2, §13.2).
   The second is the **public submission form** (`/submit` and its confirmation page,
   §24), present only while a platform admin has switched it on: it **writes** a
   submission into a separate intake table and **reads nothing** — no challenge,
   solution, user, namespace, impact area, count or setting other than its own privacy
   notice ever reaches it. The agent-access protocol endpoints (§25.2) are not a third
   surface: the ones that take no credential — OAuth metadata, client registration,
   token exchange and revocation — read no application data; the client-configuration
   endpoint (§25.14) takes a registration token bound to one client and reads that
   client's own registration and nothing else; and the MCP endpoint
   itself requires a bearer token bound to a person and applies this same filter.
3. **Anonymity is enforced at the API layer, everywhere** — lists, details, search,
   exports, e-mails, in-app notifications, webhook payloads (§12.4) and MCP tool
   results (§25). The true
   identity is stored but is exposed
   only through the audited admin **reveal** action (§9).
4. **Attachments are served only through the authenticated fetch gateway** — no
   direct object-store URLs — and become visible only after a clean ClamAV scan (§11).
   Attachment rows are permanent tombstones; the **sole** exception is the
   platform-admin delete cascade (§10.3), which removes them with their parent.
5. **`audit_log` is append-only.** App DB role lacks UPDATE/DELETE; a trigger enforces
   it too (§15); rows written since the chain migration are SHA-256 hash-chained by a
   database trigger and verifiable from the audit browser (§15).
6. **Status transitions follow the enforced state machines** (§7.2, §8.2) for
   committee members and assignees; namespace/platform admins may set any status
   freely (the one exception: `needs_improvement` is refused for a challenge accepted
   from the public form, which has no author to act on it, §24.6) — every transition,
   enforced or override, is audited with `from → to` and actor.
7. **At most one Solution per Challenge advances past `valid`** (single accepted
   solution, §8.3).

### §2.2 UI & design system

The **InnoBox brand** — the corporate brand of the organization that created it,
carried over unchanged in every visual respect. **The token table below is the sole
authority** for the palette, and this section for typography and assets: the
`scalify-ui` skill that previously held that role is not part of the repository
(§21.4) and no longer overrides this document. Typography: **Montserrat**
(display/headings), **Open Sans** (body), **JetBrains Mono** (numbers, IDs,
metadata — a deliberate technical extension; the brand book defines no mono face).
Fonts are **self-hosted** via `@fontsource-variable` packages — no external font
CDNs. Body text 15 px / 1.55 line-height, antialiased.

**Design tokens** live as CSS variables in a single `globals.css`; **light + dark
themes** switch via a `[data-theme]` attribute with a user toggle, `color-scheme`
set per theme. No CSS framework (no Tailwind/MUI) — plain CSS on the tokens,
including theme-aware scrollbars and form controls. Pinned values:

| Token | Light | Dark |
|---|---|---|
| `--paper` (page background) | `#F1F2F2` | `#1A1A1A` |
| `--surface` / `--surface-2` (cards) | `#FFFFFF` / `#F8F9F9` | `#232529` / `#2B2E33` |
| `--ink` (text) | `#1A1A1A` | `#F1F2F2` |
| `--muted` / `--faint` (secondary text) | `#58595B` / `#909193` | `#A7A9AC` / `#6E7073` |
| `--line` / `--line-strong` (borders) | `#E2E3E4` / `#D1D3D4` | `#303236` / `#404349` |
| `--anchor` (brand navy) | `#082773` | `#9DB4E8` |
| `--accent` / `--accent-2` (brand cyan) | `#14ABE3` / `#0E87B5` | `#2FBCF0` / `#6CD0F7` |
| `--accent-ink` / `--accent-soft` | `#FFFFFF` / `#DCF2FB` | `#06202C` / `#10303E` |
| `--ok` / `--ok-soft` | `#049C70` / `#D9F7EC` | `#00CB91` / `#0D2B22` |
| `--warn` / `--warn-soft` | `#C97A1F` / `#FFEDD9` | `#FFA652` / `#2E2214` |
| `--danger` / `--danger-soft` | `#E5343D` / `#FFE1E3` | `#FF5860` / `#331518` |
| `--radius` / `--radius-sm` / `--radius-lg` | `14px` / `9px` / `22px` | same |

- **Status colors** map to the semantic tokens — `--ok` for valid/implemented,
  `--warn` for in-review/needs-improvement, `--danger` for rejected, `--accent` for
  informational states (a `duplicate` challenge among them — it is no judgement on the
  idea, §42.2). The legacy Power Apps hex palette is not carried over.
- **Dropdowns (`<select>`)** are de-chromed (`appearance: none`, native `::-ms-expand`
  hidden) and given a single custom down-chevron drawn as a background-image SVG on
  `select.field`, so every dropdown looks the same in both themes rather than falling
  back to the browser/OS arrow. The chevron is inset from the right edge by roughly the
  same margin it has from the top and bottom (≈12 px, optically balanced) — not crammed
  against the edge — and the option text is right-padded so long labels never slide under
  it. It uses `--faint` at rest, `--accent-2` on focus, and dims when disabled; because a
  background-image SVG can't read CSS variables, its color is theme-swapped under
  `[data-theme="dark"]`. This is the only select-styling path (the earlier unused
  `.select-wrap`/`.select-chevron` chevron-element rules are dropped).
- **Pill switches (`.toggle`)** are the one control for any on/off state: a 58×30 track
  with a 24 px knob that springs across on change, `role="switch"` + `aria-checked`, and a
  state glyph inside the knob. The knob position is driven by the control's **own
  `aria-checked`**, not by an ambient document attribute, so a single rule serves every
  switch on a page and two switches never move in lockstep. The one exception is a
  **pre-hydration fallback** scoped to the theme switch alone: `[data-theme]` is set by an
  inline script before paint whereas the button's `aria-checked` is only correct after
  mount, so without it the knob would animate across on every dark-mode page load. It
  applies the same transform, so hydration merely swaps which rule matches and nothing
  visibly moves. The switches in v1 are the topbar **theme** toggle (☀️/🌙 — its track
  stays `--surface-2` in both states, because the whole page already reports which theme
  is active) and the **preference** switches: on the profile (§13.5) the e-mail
  notifications switch and the three §12.1 per-event toggles, and on the Administration
  console each channel webhook's **enabled** switch (§12.4). A *preference* switch,
  whose state nothing else on the page reveals, additionally fills its track with
  `--accent` when on and carries a visible `On`/`Off` word to the left of the pill. **Travel direction is per-switch, not global:** the theme
  toggle slides right for dark (the knob follows the page getting darker), while every
  preference switch slides **left for on and right for off**, so its knob comes to rest
  beside the `On`/`Off` word rather than away from it. This is a deliberate divergence from
  the more common on-is-right convention; a switch therefore declares its own direction and
  never inherits one.
- **App shell:** persistent left-sidebar navigation; the sidebar colophon shows
  `APP_VERSION` above **"Created by Scalefocus"** and, below it, **"Powered by the
  community"** — three stacked lines, the two attribution lines sharing the same
  `.colophon-sub` treatment, both plain text (no links) — except that, signed in, the
  community line ends in the §13.10 **"· Have your say"** button, with the §13.10 **bug
  button** at the right end of that line; the account menu carries the
  **Quick start** and **What's new** links; the shell also owns the §13.9 **update
  notice** (a floating card, bottom-right, after a new release); fully responsive. The shell renders in
  three states keyed on the session:
  - **Authenticated** — unchanged from the signed-in experience: full nav (Home,
    **Submit a Challenge**, Challenges, **Implementation** (§46), **Topics** (§34.6),
    Leaderboard, plus **Triage** and
    Administration for admins — both carrying the §14.4 attention bubble),
    the account menu
    (display name + initials avatar, with My profile / Quick start / What's new /
    Sign out / **Sign out everywhere** (§3; the last item, below Sign out) — plus the
    §25.9 **AI agents** item above What's new while agent access is
    on or the user still holds a connection, plus the §13.10 **Take the survey** as the first item while a survey
    offer is open, and **Give feedback** above Sign out when an on-demand survey can
    start) in the sidebar foot, and the topbar search + notification bell +
    theme toggle — plus the §14.6 **system banner** pill between search and bell
    while one is active.
  - **Unauthenticated** — the wordmark and version colophon only, **no nav links**,
    and a primary **"Sign in with Entra ID"** button occupying the exact sidebar-foot
    slot the account menu uses when signed in; the topbar shows only the theme toggle
    and, on mobile, the drawer toggle (search and bell are hidden). On mobile the
    sidebar is the off-canvas drawer as usual, so the signed-out drawer holds the
    wordmark, the sign-in button and the colophon — the drawer toggle is the only route
    to sign-in there and is therefore kept. The button starts Entra OIDC sign-in and
    honors a `callbackUrl` (default `/`). The accompanying main area is the §13.2 landing.
  - **Loading** — neutral (no nav, no foot control) until the session resolves, so
    the shell never flashes the wrong state.
  There is **no** separate Auth.js sign-in page: the "Sign in with Azure Active
  Directory" default page is removed in favor of this in-shell control (§5 of
  `ENTRA_AUTH_SPEC.md`).
- **Breadcrumbs:** a section's sub-pages render a breadcrumb back to the section root
  above the page title, via a shared component — currently the Administration
  console's sub-pages (§14). Shown only once the viewer passes the page's access gate.
- **Popovers — one shared treatment.** Every popover — any floating panel anchored to
  a trigger, opened and closed in place (menus, dropdown result lists, hover/focus
  cards, pickers) — carries the shared `.menu-pop` class and nothing bespoke:
  - **Open:** a **~120 ms** ease-out **fade + scale** (opacity 0 → 1, scale 0.96 → 1,
    with a ~6 px travel toward the trigger; each popover sets `--menu-pop-y` and
    `transform-origin` for the side it opens on). It plays **once, on mount**. A popover
    whose content refreshes while open (e.g. autocomplete results) does not replay it.
  - **Close:** **instant** (unmount). There is no exit animation.
  - **`prefers-reduced-motion: reduce`:** no animation at all, open or close.
  - **Chrome:** `--surface` fill, `--line-strong` border, `--radius-sm`, `--shadow`,
    defined **once** on the shared class. List popovers (menus, result lists, pickers)
    add 5 px inner padding and rounded per-row hover. Content popovers — the §13.8
    directory card and the notification panel — keep their own content padding. This is
    the account-menu look §7.3 already calls the standard popover chrome.
  - **In scope today:** the account menu, the notification panel (desktop), the §7.3
    assignee search on the challenge detail page, the §14.1 triage assignee pickers
    (filter-by-assignee, bulk-assign, per-row assign), the §13.8 directory card, the
    **topbar search autocomplete** (§13.4), the §43.3 **mention list** under a
    solution's text boxes, and the §46.7 **Move to…** menu on an implementation-board
    card. Any future popover joins this list by construction.
  - **Explicit exceptions:** native `<select>` lists and `window.confirm` dialogs
    (OS-drawn), the mobile nav drawer, and the mobile full-screen notification
    **sheet**, the §13.9 **update notice** (a floating status card anchored to no
    trigger), and the §13.10 **survey card** (a non-modal floating dialog). The sheet keeps its own slide-up (~220 ms, also silenced under reduced
    motion) because it has no anchor to scale from; the notice has its own slide-up
    under the same reduced-motion rule. Inline expanders
    (the §10.3 danger zone, admin card collapse) are not popovers.
- **Submission lock:** the author submit paths (challenge form, solution form,
  Resubmit) cover their form with a `.form-lock-scrim` while the request is in flight —
  `--surface` at ~60% opacity, `cursor: progress`, no new token; one shared component
  serves all three (§6.4).
- **Segmented view toggles** reuse the existing `.sort-toggle` look, each option
  `aria-pressed` — e.g. the Challenges gallery's **Cards | List** toggle (§13.1). The
  implementation board's two filter buttons, **Involving me** and **Following** (§46.5),
  are single pressed-or-not buttons in the same look.
- **Identity:** InnoBox has its **own wordmark/mark** — the official `innobox`
  logotype (deep navy, with the terminal `o` rendered as an orange box). The sidebar
  renders the wordmark image from `packages/web/public/brand`, with two theme variants
  that swap on `[data-theme]` (navy on light, white on dark). The browser icon
  (`app/icon.svg`) is the standalone orange **box** mark with a hollow centre. The
  corporate eye logo is not reused as an app logo.
- **Social-share (Open Graph) card:** link unfurls (Teams, Slack, and similar) show a
  single, **static, app-level** card — a **1200×630** image on a deep-navy field with
  the white `innobox` wordmark (orange `o`-box) and the product tagline, checked in
  under `packages/web/public/brand`. The root layout sets `metadataBase` (derived from
  `PUBLIC_BASE_URL`, §2.3) and the full Open Graph set (`og:title`, `og:description`,
  `og:type` = `website`, `og:url`, `og:site_name` = "InnoBox", and `og:image` → the
  card) plus the matching Twitter tags (`twitter:card` = `summary_large_image`,
  `twitter:title`, `twitter:description`, `twitter:image`). **There are deliberately no
  per-challenge/per-solution preview images:** every route except the Home page (`/`)
  and, while that feature is on, the §24 public form (`/submit`, `/submit/confirm`,
  which carry only the static site-wide tags and read no application data)
  redirects an unauthenticated request to `/` (invariant 2), so an OG scraper — always
  unauthenticated — can never reach resource content, and generating per-resource cards
  would leak titles/authors/namespaces in violation of invariants 2 and 3. The card
  **image asset** lives under the already-public `/brand/` tree (opened for the sidebar
  wordmark; `isPublicPath` in `routeAccess.ts`, §5 of `ENTRA_AUTH_SPEC.md`), so an
  always-unauthenticated scraper can fetch it — a static brand asset, no data.
- Dates/times render through the shared client-side formatter honoring the EU/US
  platform setting (§2); rich text is not required for v1 (plain text with line
  breaks) — except in comments, which render a small subset of Markdown (§44).

**Attribution (removability rule).** InnoBox is released as open source under
Apache-2.0 (§21). Apache-2.0 §6 grants no trademark rights, so the creating
organization's name and marks are **not** licensed to downstream users — a fork
must be able to strip them, and this rule exists to make that a *one-edit*
operation rather than an archaeology exercise. The organization's name — 
**"Scalefocus"** — therefore appears in a **closed, enumerated set of places**:

| Where | Why |
|---|---|
| The sidebar colophon line "Created by Scalefocus" | The shipped attribution (§2.2 app shell). The one product surface. |
| `packages/web/e2e/discovery.spec.ts` | The e2e assertion that the colophon renders. A known, deliberate second occurrence — not a blind spot. |
| `LICENSE` and `NOTICE` | Apache-2.0 copyright holder. Legal files, not product surfaces (§21.1). |
| The passages of this spec and `CLAUDE.md` that *define* this rule | A rule cannot state itself without naming its subject. |

Nowhere else — not in page copy, e-mails, notifications, exports, metadata, log
output, code comments, other tests, fixtures, configuration defaults, or other
documentation. Prose that would otherwise name the company refers to "the
organization" or "the InnoBox brand". Values a deployment supplies at runtime
(§2.3) are likewise absent from the repository, living only in the uncommitted
`deploy/.env`.

**This is a naming rule only. Every visual aspect of the brand is unchanged** —
palette, Montserrat/Open Sans/JetBrains Mono typography, logo assets, the token
table above. The brand ships as the default look; forks are free to replace it, and
§21.2 pins the exact file list that a rebrand touches.

A **repository hygiene unit test** (`packages/web/src/lib/attribution.test.ts`)
enforces the rule. It scans the whole `packages/**` tree — source, tests, e2e,
fixtures, and configuration alike, excluding only build output and `node_modules` —
case-insensitively, and fails on any occurrence outside an allowlist of exactly the
two product-tree entries above. Its existing guard against a vacuously-empty scan is
retained. The scanner's previous `packages/*/src/**` scope silently excluded `e2e/`,
which is how the `discovery.spec.ts` occurrence went unrecorded; widening the scope
and allowlisting that file explicitly closes the gap in both directions.

### §2.3 Source control, CI/CD & environments

The delivery pipeline, pinned:

- **Canonical production URL:** supplied by the deployment as **`PUBLIC_BASE_URL`**
  — the repository pins no host. The OIDC and e-mail-consent redirect URIs, the SCIM
  `documentationUri`, the Open Graph `metadataBase`, and all notification deep links
  derive from it. TLS terminates at the org reverse proxy in front of the compose
  stack (which serves internally on :8080). That proxy passes the web tier's response
  headers through unchanged: it sets no `Content-Security-Policy` of its own (§2.4,
  *A proxy in front of the stack*) and does not rewrite `Cache-Control` — the hashed
  `/_next/static/*` assets are served immutable, and a proxy that turns that into
  `no-store` makes every page load download them again.
- **No organization-specific value lives in the repository** (open-source
  readiness, §2.2 attribution rule). Concretely:
  - **No org-specific fallbacks in code.** Web and worker read the canonical URL
    through **one `publicBaseUrl()` helper in `@innobox/shared`** — e-mail and
    notification deep links, channel-webhook item links, the e-mail consent redirect,
    the Open Graph `metadataBase`, and the SCIM `serviceProviderConfig.documentationUri`
    all take it from there; no other variable (`NEXTAUTH_URL` included) is consulted as
    a fallback. Outside production (`NODE_ENV !== "production"`) an unset or blank
    `PUBLIC_BASE_URL` falls back to `http://localhost:3000`. **In production an unset or
    blank `PUBLIC_BASE_URL` is a start-up refusal**: web (in the instrumentation
    `register` hook) and worker each log a fatal structured error naming the variable and
    exit 1 — the same guard pattern as the `INNOBOX_DEV_AUTH` / `CSP_MODE` refusals below
    and the tenant guard (`ENTRA_AUTH_SPEC.md` §5), so a missing URL fails the `/readyz`
    smoke check instead of shipping empty links. (The edge-middleware consumers — the
    CSRF origin check, the CSP report endpoint and HSTS, §2.4 — follow the same
    variable; in local dev with it unset they use the request's own origin.)
    `SMTP_FROM` has no baked-in address — when unset or blank it falls back to
    `SMTP_USER`, and if both are unset the SMTP transport is treated as **not
    configured** (the Graph transport and the in-app inbox are unaffected). Web and
    worker apply the one rule: SMTP counts as configured only with `SMTP_HOST` **and** a
    sender (`SMTP_FROM` or `SMTP_USER`), blank values counting as unset; compose passes
    `SMTP_USER` and `SMTP_FROM` to both services.
  - **Committed files carry placeholders, never real values** — `deploy/.env.example`,
    `docker-compose.yml`, the `Caddyfile`, the `Jenkinsfile`, `README.md`, and the
    specs use `https://innobox.example.com`, `innobox@example.com`, and
    `<your-git-host>` in prose, examples, and comments. Test fixtures use addresses
    on reserved example domains only — `example.com` or the `.test` top-level domain
    (`@example.test`) — plus the dev sign-in default `dev@innobox.innovate`, which
    names the product, not a deployment. The same rule binds product code: the
    synthetic user name of a dev sign-in persona is `<slug>@dev.test`.
  - **Real values reach production only through the Jenkins credentials vault** —
    the `innobox-deploy-env` secret file (the production `deploy/.env`, carrying
    `PUBLIC_BASE_URL`, `SMTP_FROM`, and every secret) plus the `innobox-deploy-host`,
    `innobox-deploy-path`, `innobox-repo-url`, and `innobox-deploy-ssh` credentials.
    Nothing environment-specific is a build parameter or a repo literal.
- **Source control:** the **public GitHub repository** under the organization's
  GitHub org is the canonical home (§21.4). `main` is the release branch; feature
  branches merge to `main`. The deploy host still clones from the
  `innobox-repo-url` credential, whose *value* is the GitHub clone URL. Because the
  repository is public the clone and fetch are **anonymous** — the pipeline carries no
  git token (§21.4) and re-points an existing checkout's `origin` on every deploy.
- **CI (GitHub Actions — `.github/workflows/ci.yml`):** runs on every push and pull
  request. Mirrors the Jenkins CI stages below (install → build → typecheck → lint →
  unit tests), which is what a reader of the public repository can actually see and what
  proves the tree is green. The **live-DB integration suite** runs on a `postgres:16`
  service container with the least-privilege app role created and all
  `db/migrations/*.sql` applied in order. `.gitlab-ci.yml` is removed — it mirrors
  stages nobody outside the organization can run and duplicates the Actions
  workflow.
- **CI (Jenkins declarative pipeline) — retained for deploy, and as the internal
  pre-deploy gate:** stages —
  **Toolchain** (asdf-provisioned Node 24 from `.tool-versions`, corepack-pinned
  pnpm) → **Install** (`pnpm install --frozen-lockfile`) → **Build libs** (`shared`, then
  `worker`) → **Typecheck** (recursive; runs alone because `next dev` and `next build` both
  rewrite `next-env.d.ts`) → **Checks & tests**, branches run **in parallel** on the agent (a
  failing branch does not abort the others): **Build web** (`next build`) ‖ **Lint**
  (recursive) ‖ **Unit tests** (recursive; hermetic — live-DB suites self-skip) ‖ **DB integration tests**
  (parameter-gated: ephemeral `postgres:16-alpine` container, least-privilege app role
  created, all `db/migrations/*.sql` applied in order, integration suites run against it,
  container always cleaned up) ‖ **E2E** (parameter-gated: its own ephemeral Postgres on a
  separate host port, dev server on the agent, Playwright in the official Playwright image).
- **Deploy (gated to `main`, or manual trigger; never a pull-request build):**
  Docker-over-SSH remote model, no image registry — Jenkins SSHes to the deploy host,
  fast-forwards the checkout to the exact built commit (anonymous fetch from the public
  repository), copies the production
  `deploy/.env` from the **Jenkins credentials vault** (secret-file credential;
  the file is never in git), runs `docker compose up --build -d` on the host,
  idempotently ensures the MinIO bucket, and smoke-checks `/readyz` before the
  pipeline goes green. If `/readyz` never answers `ok` within the retry window, the
  stage **fails**.
- **Jenkins credentials vault entries:** `innobox-deploy-env` (secret file — the
  production env), `innobox-deploy-ssh` (SSH key to the deploy host), and the
  `innobox-deploy-host` / `innobox-deploy-path` / `innobox-repo-url` strings. No secret
  ever appears in the repo, images, or build logs.
- **Dev/e2e auth bypass — fail-closed by construction.** The `INNOBOX_DEV_AUTH`
  flag enables the Playwright/dev credentials sign-in locally and in e2e runs. It is
  guarded by **two** conditions, not one: the flag *and* `NODE_ENV !== "production"`.
  Because the Dockerfile builds a Next standalone production bundle, `NODE_ENV` is
  `production` in every shipped container, so the credentials provider is **never
  registered** there and the flag is inert regardless of how the environment is
  configured. Now that the source is public, this guarantee is load-bearing and
  stated here deliberately: it is a **structural** guarantee, not an operational
  one, and it must not be weakened. Setting the flag in a production deployment
  remains forbidden (deploy env review stays in the release checklist), but a
  mistake there is no longer sufficient to open a bypass. **No evaluation/demo mode
  ships** (§19, §21.8) — precisely because the only way to build one on this flag
  would be to punch a hole in that second condition.
  **The mistake is also loud, not silent:** a production build that finds
  `INNOBOX_DEV_AUTH` set in its environment **refuses to start** (web logs a fatal
  structured error naming the variable and exits non-zero). The structural guard above
  is unchanged and remains the actual protection; the refusal exists so a bad deploy env
  fails the `/readyz` smoke check instead of shipping a misconfiguration nobody noticed.
  **`CSP_MODE=off` gets the same treatment** (§2.4): a production build that finds
  it — or any value other than `enforce` / `report-only` / `off` — logs a fatal
  structured error naming the variable and exits non-zero. A deployment can switch to
  `report-only` while tuning a policy but can never ship without one. `report-only`
  itself is permitted in production: it is a deliberate rollout state, visible in the
  response headers.
- **Deployment variables added in v0.10** — each documented, commented, with its
  default, in `deploy/.env.example`, passed through by `docker-compose.yml`, and supplied
  in production through the existing `innobox-deploy-env` secret file (no new Jenkins
  credential ID):
  - **`CSP_MODE`** (web) — `enforce` (default) | `report-only` | `off` (§2.4); `off` or
    an unknown value refuses to start in a production build (above).
  - **`WEBHOOK_ENC_KEY`** (web **and** worker) — 32 bytes, base64 (`openssl rand
    -base64 32`); encrypts channel-webhook URLs at rest (§12.4). Unset or invalid →
    webhooks are off. Compose passes `${WEBHOOK_ENC_KEY:-}` to both services.
  - **`AI_TOKEN_ENC_KEY`** (web **and** worker) — 32 bytes, base64; encrypts the §22 AI
    provider token at rest. Unset or invalid → the AI provider form is disabled and every
    provider write answers `ai_key_missing`. Deliberately not the e-mail or webhook key:
    the three rotate independently. Compose passes `${AI_TOKEN_ENC_KEY:-}` to both
    services.
  - **Key validation (added in v1.16).** Each of `EMAIL_TOKEN_ENC_KEY`,
    `WEBHOOK_ENC_KEY`, `AI_TOKEN_ENC_KEY` and `PUBLIC_INTAKE_KEY` that is set must be
    **strictly** base64 (the standard alphabet with correct padding — a value with stray
    characters is refused, not silently decoded to fewer bytes) and decode to exactly
    **32 bytes**, and the set values must be **pairwise distinct** — the four rotate
    independently and a shared key defeats that. A violation is a **startup error in
    a production build** (the process exits, naming the variable but never its value —
    the same fail-loud check as `INNOBOX_DEV_AUTH`); outside production it is a `warn`
    line and the feature behind that key stays off, as for an unset key.
  - **`INNOBOX_BOOTSTRAP_ADMIN_GROUP` is a standing grant.** While set, its members
    are platform admins regardless of `role_mappings` (`ENTRA_AUTH_SPEC.md` §3). So
    that it is not forgotten after first run, the Administration page (§14.2) shows a
    platform-admin-only notice — *"Bootstrap admin group is still configured; remove
    `INNOBOX_BOOTSTRAP_ADMIN_GROUP` once a role mapping grants platform admin."* —
    whenever the variable is set **and** at least one `platform_admin` role mapping
    exists. `GET /api/admin/settings` gains `bootstrapAdminGroupActive: boolean` for it.
  - **Image pins.** The bundled `clamav` service runs a pinned release tag (never
    `latest`), so a redeploy cannot silently pull a different scanner; signatures still
    update at runtime through freshclam. Bumping the tag is a deliberate, reviewed edit.
  - **`AI_ALLOWED_PRIVATE_HOSTS`** (web **and** worker; added in v1.1) — a
    comma-separated list of exact host names (or IP literals) the §22 AI provider may use
    even though they resolve to private or internal addresses (§22.2). Empty by default
    (unset → no exception). Entries are trimmed and lower-cased; no wildcards, no CIDR,
    no port. An entry that is neither a valid host name nor an IP literal is ignored,
    with one `warn` line on stdout at start. An operator setting **on purpose**: it is
    not editable in the UI, so a hijacked admin session cannot aim the server at the
    internal network. Compose passes `${AI_ALLOWED_PRIVATE_HOSTS:-}` to both services.
    A provider whose certificate is issued by an internal CA also needs that CA in
    `NODE_EXTRA_CA_CERTS` — TLS is always verified.
  - **`PUBLIC_INTAKE_KEY`** (web; added in v0.14) — 32 bytes, base64; signs the §24
    proof-of-work challenges and derives nothing else. Unset or invalid → the public
    submissions switch cannot be turned on, and if it was on, the public form answers
    404. Compose passes `${PUBLIC_INTAKE_KEY:-}` to `web`.
  - **`TRUST_PROXY`** — now read by **web** as well as the worker, for the CSP report
    sink's per-IP key (§2.4); compose passes the same `${TRUST_PROXY:-1}` to `web`.
  - **`PROXY_TRUSTED_RANGES`** (the bundled Caddy proxy) — a space-separated list of
    CIDR ranges for the org reverse proxy (or proxies) in front of the compose stack.
    It is empty by default, and the repository pins no address (§2.3). Caddy trusts
    the `X-Forwarded-For` entries those proxies add (`trusted_proxies`, strict
    right-to-left parsing), works out the real client address from them, and **replaces**
    `X-Forwarded-For` toward web and worker with that one address (`{client_ip}`). So
    web and worker always receive exactly one entry, the real client, and the default
    `TRUST_PROXY=1` is right in every deployment. When it is empty, the client address is
    Caddy's direct peer, which is correct when nothing sits in front of Caddy. **Behind
    an org proxy it must be set.** Otherwise every outside caller is keyed by the org
    proxy's address, so the per-IP limits (§2.4, §24.4, §25.11) become a single bucket
    that one caller can use up for everyone. `deploy/.env.example` documents it next to
    `TRUST_PROXY`, together with the check: if the client IPs on audit rows are all the
    same address, it is unset.
  - **Egress:** web and worker need outbound HTTPS (443) to channel-webhook receivers
    (Teams Workflows URLs are on `*.logic.azure.com` or
    `*.environment.api.powerplatform.com`). No forward-proxy support in v1 (§12.4).
- **Object-store credentials:** `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` are optional
  overrides in `deploy/.env` that default to the MinIO root credentials
  (`MINIO_ROOT_USER` / `MINIO_ROOT_PASSWORD`). Compose wires them into **web and
  worker** as `S3_ACCESS_KEY: ${S3_ACCESS_KEY_ID:-${MINIO_ROOT_USER:-innobox}}` and
  `S3_SECRET_KEY: ${S3_SECRET_ACCESS_KEY:-${MINIO_ROOT_PASSWORD}}`, so setting the
  overrides points both services at a separate key without touching how MinIO itself
  starts. `deploy/.env.example` documents both as optional.

### §2.4 Web security baseline

Cross-cutting rules for every HTTP response and every API request served by the web
tier. They sit beside the invariants (§2.1): the invariants say *what* must never leak;
these rules close the generic web-platform paths by which it could.

- **Response headers (every response, pages and API):**
  - `Content-Security-Policy` — `default-src 'self'`; `script-src 'self' 'nonce-<per-request>'
    'strict-dynamic'`; `style-src 'self' 'unsafe-inline'` (inline `style` attributes);
    `img-src 'self' data: blob:`; `font-src 'self'` (fonts are self-hosted, §2.2);
    `connect-src 'self'`; `object-src 'none'`; `base-uri 'none'`; `frame-ancestors 'none'`;
    `form-action 'self' https://login.microsoftonline.com` (the OIDC sign-in redirect).
    The nonce is minted per request by the middleware and applied to the framework's own
    inline scripts and to the theme-init script, so **no** `'unsafe-inline'` script source
    exists. Local dev additionally allows `'unsafe-eval'` and the HMR websocket — never in
    a production build. In the `enforce` and `report-only` modes (below) the policy
    also carries `report-uri /api/csp-report` and `report-to csp`, and the response
    carries the companion `Reporting-Endpoints: csp="<origin>/api/csp-report"`, where
    `<origin>` is the origin of `PUBLIC_BASE_URL` (in local dev with it unset, the
    request's own origin; §2.3). Both are sent because
    browsers differ: the Reporting API (`report-to`) delivers only to `https`
    endpoints and batches, while the legacy `report-uri` covers the rest.
  - **CSP mode — `CSP_MODE=enforce | report-only | off`** (env, default **`enforce`**).
    It governs **only** the page/API policy above. The §11 attachment-download policy
    (`sandbox; default-src 'none'`) is a file-serving control and stays **enforced in
    every mode**. Every other header in this list is also unaffected, including
    `X-Frame-Options: DENY`, which keeps anti-framing in force.
    - `enforce` — the policy is sent as `Content-Security-Policy` (the v0.9 behaviour).
    - `report-only` — the identical policy (same directives, same per-request nonce,
      same report endpoints) is sent as `Content-Security-Policy-Report-Only` instead,
      and **no** enforcing `Content-Security-Policy` is sent. This is the rollout
      switch for a policy change: violations are counted, nothing is blocked.
    - `off` — neither header (nor `Reporting-Endpoints`) is sent. **Local dev and e2e
      only:** a production build that finds `CSP_MODE=off` **refuses to start** (§2.3,
      the same fail-loud startup check as `INNOBOX_DEV_AUTH`). An unrecognised value is
      the same startup error in a production build, and is treated as `enforce`
      (with a structured warning) outside production.

    In every mode the middleware still mints the nonce and hands the policy to the
    renderer on the request side. The framework's inline scripts and the theme-init
    script therefore stay nonce-tagged, and switching modes needs no rebuild. (The
    implementation verifies that the renderer still applies the nonce when the response
    header is report-only.)
  - **CSP violation reports — `POST /api/csp-report`** (the report sink). A **public
    API endpoint** (the only other ones are the §24 public submission routes, which
    exist only while that feature is on): browsers send reports without a session, so it is on the
    public-path allowlist (no session required) and **exempt from the CSRF `Origin`
    check** below (a report carries no reliable `Origin` and changes no application
    state). Its rules:
    - **Accepts** `application/csp-report` (the legacy `report-uri` body,
      `{"csp-report": {…}}`) and `application/reports+json` (the Reporting API body —
      an array of reports, of which only `type: "csp-violation"` entries are counted;
      others are ignored). `application/json` is accepted and parsed as either shape.
      Any other content type → **415**; any method but `POST` → **405**.
    - **Body cap 64 KB** (not the 1 MB JSON limit), enforced before the body is read
      (from `Content-Length`, and by a running byte count when it is absent) → **413**.
      A body that does not parse, or matches neither shape → **400**. Otherwise **204**
      with an empty body.
    - **Rate limit — per client IP, not per user** (there is no user): **120 requests
      per minute**, token bucket, held in the web process like the other web buckets
      (reset on restart; scaled by `RATE_LIMIT_MULTIPLIER` outside production only).
      The client IP is the `X-Forwarded-For` entry selected by `TRUST_PROXY` with the
      worker's semantics (below, *SCIM rate limiting*). When no address can be
      determined (e.g. the org proxy forwards none), all such requests share one
      bucket, which can only under-count. Exceeded → **429** with `Retry-After`.
      Dropping a report only under-counts a metric, so 429s here are **not** logged
      individually.
    - **Never stores a report.** No body, URL, `blocked-uri`, sample or user agent is
      persisted or logged — a report can carry fragments of page content and URLs. The
      only effect is the Prometheus counter **`innobox_csp_violations_total{directive}`**
      on the web `/metrics` (§2), incremented once per violation (a Reporting API
      batch of *n* violations counts *n*). `directive` is the report's
      `effective-directive` (legacy) or `body.effectiveDirective` (Reporting API),
      lower-cased and mapped onto a **fixed allowlist**: `default-src`, `script-src`,
      `script-src-elem`, `script-src-attr`, `style-src`, `style-src-elem`,
      `style-src-attr`, `img-src`, `font-src`, `connect-src`, `media-src`, `object-src`,
      `frame-src`, `child-src`, `worker-src`, `manifest-src`, `base-uri`,
      `form-action`, `frame-ancestors`. Anything else becomes `other`, so an
      unauthenticated caller can never mint new label values. The counter is in-process
      (resets on restart), like every other web-tier counter.
    - **Not recorded in the system log (§14.7)** — none of its responses, its 413 and
      429 included — and **not audited**: an unauthenticated endpoint must not be a
      write path into either table. The handler is deliberately not wrapped by the
      system-log capture and never throws (every failure resolves to one of the
      statuses above).
  - `Strict-Transport-Security: max-age=31536000` whenever `PUBLIC_BASE_URL` is `https`
    (no `includeSubDomains`/`preload` — those are decisions for the deployment's own
    domain, made at the org proxy).
  - `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` (legacy companion to
    `frame-ancestors`), `Referrer-Policy: strict-origin-when-cross-origin`,
    `Cross-Origin-Opener-Policy: same-origin`, and a `Permissions-Policy` that denies
    camera, microphone, geolocation, payment, and USB.
  - No `X-Powered-By` (web or worker).
  - Attachment downloads add their own stricter policy (§11 *Download gateway*).
  - **A proxy in front of the stack passes these headers through.** The web tier is
    the only author of the headers in this list: the bundled Caddy sets none of them,
    and an org reverse proxy in front of it (§2.3) must not **hide**, **replace** or
    **duplicate** any of them. `Strict-Transport-Security` is the one exception
    (above). The policy is decided per request and per page — the nonce, the
    attachment-download `sandbox` policy (§11) — and a static policy written at a
    proxy can carry none of that:
    - where it **replaces** the app's header, pages run under whatever the proxy
      allows instead of the nonce policy, the per-page policies are gone, and
      violation reports go where the proxy's policy sends them, not to the report
      sink above — so `innobox_csp_violations_total` stays at zero while the browser
      is blocking things;
    - where it is sent **alongside** the app's header, the browser enforces both, so
      every directive is held to the narrower of the two.

    **An override is silent.** No flow in the app depends on a per-page loosening of
    the policy, so nothing visibly breaks. (Approving an agent connection once did:
    its answer was a redirect, which a proxy's `form-action` blocked. It is now
    answered with a forwarding page that no policy governs — §25.3.) The loss shows
    only in the response headers, so run the check below after any change to a proxy.
    A proxy that wants a fallback policy for responses that carry none may add one
    **only when the upstream response has no `Content-Security-Policy`**. Headers the
    app does not send are the deployment's own business.
    **Check:** `curl -s -o /dev/null -D - <PUBLIC_BASE_URL>/` must show exactly one
    `Content-Security-Policy` (`Content-Security-Policy-Report-Only` in `report-only`
    mode), beginning `default-src 'self'; script-src 'self' 'nonce-…'` and naming
    `report-uri /api/csp-report`.
- **Cross-site request forgery.** Session cookies are `SameSite=Lax`, which stops other
  sites but not a sibling sub-domain of the same registrable domain. So every
  state-changing API request (`POST`/`PUT`/`PATCH`/`DELETE` under `/api/*`, except the
  Auth.js routes under `/api/auth/*`, which carry their own CSRF token, and the public
  CSP report sink `/api/csp-report` — exact path — which changes no application state)
  must carry an `Origin` header equal to the origin of `PUBLIC_BASE_URL`; a missing or
  different `Origin` is rejected with **403** before the route runs. **The check runs
  twice, independently:** once in the edge middleware (before any handler) and again
  inside the §14.7 system-log wrapper that every route handler is mounted through, with
  the same rule, exemptions and 403 body. The second check is defence in depth: a
  framework bug that let a request skip the middleware (the 2025 middleware-bypass
  class) would still find CSRF enforced per route, exactly as authentication already is
  (`getSessionUser()` runs in the handler, not only at the edge). Endpoints that take
  a JSON body additionally require `Content-Type: application/json` (**415** otherwise),
  so a plain HTML form cannot forge one. Safe methods (`GET`/`HEAD`) never change state.
  The JSON `Content-Type` rule likewise does not apply to the report sink, which takes
  the two CSP report media types instead (above). The §25 agent-access routes sit
  outside `/api/*`: `POST /oauth/consent` carries this same `Origin` check, while
  `/mcp`, `/oauth/register` (with the §25.14 client-configuration path beneath it),
  `/oauth/token` and `/oauth/revoke` are exempt — they are
  called by programs, carry no cookie and never read a session (§25.3). The consent
  page carries the base `form-action` like every other page — its approval is
  answered with a forwarding page, not a redirect (§25.3) — and alone narrows the
  referrer policy to `same-origin`: never `no-referrer`, under which a browser sends
  `Origin: null` on a form POST and this check refuses it (§25.3).
- **Substring filters are literal.** Every free-text "contains" filter that reaches a
  `LIKE`/`ILIKE` — the §13.1 gallery and §13.4 search *author name* filters, the §14.1
  triage *author name* filter, the §7.3 directory search `GET /api/users?q=`, the §15
  audit browser and §14.7 system-log searches — escapes `%`, `_` and `\` in the user's
  text before wrapping it in `%…%`, so the characters match themselves. A query of `%`
  or `_` therefore matches nothing rather than everything: the directory cannot be
  paged through alphabetically with a wildcard, and a filter means what it says.
- **Request body limits** — enforced **before** a body is read into memory (from
  `Content-Length`, and by a running byte count when it is absent), answering **413**:
  - JSON bodies: **1 MB**.
  - Single-shot attachment upload (§11): the chunk size plus 64 KB of multipart
    overhead — anything larger must use the chunked protocol anyway.
  - Chunked-upload part (§11): the session's negotiated chunk size.
  - The bundled reverse proxy enforces a site-wide outer cap as a backstop:
    `request_body { max_size {$PROXY_MAX_BODY_SIZE:201MiB} }` — by default the 200 MB
    settings ceiling for the maximum upload size plus 1 MB, since the proxy cannot read
    the runtime setting; an operator who pins a lower maximum may tighten it through
    `PROXY_MAX_BODY_SIZE`. The per-route limits above are the real ones.
  - The CSP report sink: **64 KB** (above).
- **Outbound requests.** The only user-configured outbound HTTP the platform makes is
  the channel webhook (§12.4) and the §22 AI provider, which obeys the same rules (with
  its own timeouts, §22.6). Each is `https` on port 443 only, refuses private,
  loopback, link-local and other non-public addresses after DNS resolution, connects to
  the vetted address, follows no redirects, ignores proxy environment variables, and
  times out after 10 s. The one exception is an AI provider host an operator lists in
  `AI_ALLOWED_PRIVATE_HOSTS` (§2.3, §22.2), which may resolve to private addresses —
  never loopback or link-local. Channel webhooks have no such exception.
- **Rate limiting** — per signed-in user, token-bucket, held in the web process
  (v1 runs one web instance; the buckets reset on restart, which is acceptable for an
  abuse brake). Limits:
  - creating a challenge or solution — **30 per hour**;
  - posting a comment — **60 per hour**;
  - starting an upload (single-shot or chunked initiate; parts are bounded by the
    declared size instead) — **60 per hour**;
  - search, autocomplete — the topbar search **and** the user-directory search behind
    every assignee/successor picker and the §43.3 mention list (`GET /api/users?q=`) —
    and the §6.1 similarity
    check — **120 per minute** (a limited read: each is a query a script could
    hammer, and the directory search could otherwise enumerate every user);
  - downloading an attachment through the §11 gateway — **120 per minute** (the
    `download` bucket; the other limited read: every denial is an audit row, and the
    limit keeps a loop over made-up ids from becoming an audit flood);
  - starting an on-demand survey or submitting a survey response (§13.10) — **10 per
    minute** (the `survey` bucket; its 429 warning omits the user id);
  - submitting a bug report (§13.10) — **3 per minute and 20 per day** (the `bug_report`
    bucket, both limits enforced; its 429 warning omits the user id too);
  - proposing a feature idea (§38.4) — **2 per minute and 5 per day** (the
    `feature_idea` bucket, both limits enforced; its warning carries the user id, since a
    proposal is not anonymous). Upvotes use the `mutation` bucket;
  - sending a real-user-monitoring beacon (§14.12) — **20 per minute** (the `rum`
    bucket; its 429s are **not** recorded in the system log — telemetry must never
    turn into log noise);
  - every other state-changing API request — **120 per minute**.
  An exceeded limit answers **429** with `Retry-After` and a plain message ("Too many
  requests — try again shortly."). Rate-limit rejections are **logged** (structured
  warning with user id and bucket), **not audited** — a flood must not become an audit
  flood — and, like any web-tier 429, are recorded in the system log (§14.7), which is
  operational telemetry, not the audit log. The limits apply to every role; a bulk
  triage action is one request. The CSP report sink and the §24 public submission
  routes are the exceptions to *per signed-in user*: they are limited per client IP
  (above, and §24.4), and their 429s are not recorded in the system log.
- **SCIM rate limiting** — the worker's SCIM endpoints are limited per **client IP**:
  **2 000 requests per 15 minutes**, sized so an initial Entra sync of a few thousand
  users never trips it (Entra honours a 429 with `Retry-After` if it does). The worker
  sits behind the proxy and trusts the forwarded address for a configured number of
  hops (`TRUST_PROXY`), so the real client is keyed, never the proxy itself.
  `/healthz`, `/readyz`, and `/metrics` are **exempt**, so probe and scrape cadence
  can never be throttled. Like the web buckets, the counters are in memory per
  instance.
- **Per-IP keys (web)** — the web tier's per-IP buckets (the CSP report sink above, the
  §24 public submission routes, and the §25.11 registration, token and unauthenticated
  `/mcp` buckets) key on the client address that `TRUST_PROXY` selects. The bundled
  proxy has already reduced it to the real client (`PROXY_TRUSTED_RANGES`, §2.3). An
  **IPv6 address is keyed by its /64 prefix**, because one host typically controls a
  whole /64 and could otherwise rotate through unlimited buckets. An IPv4 address is
  keyed as is.
- **Bucket store bound** — all web buckets, per-user and per-IP, live in one in-process
  store capped at **50 000 keys**. When it is full, adding a key evicts the **least
  recently used** one in constant time; a flood never triggers a scan of the whole
  store. Eviction only forgets a bucket, which can at worst hand a caller a fresh
  allowance. It never refuses a request, and memory stays bounded however many
  addresses a flood comes from.
- **Dev and e2e scaling** — local dev and e2e may scale every limit above via
  `RATE_LIMIT_MULTIPLIER`, honoured **only when `NODE_ENV !== "production"`** (the
  same guard as the dev-auth bypass, §2.3); a production build ignores the variable.
- **Existence is not disclosed.** Any request about a challenge, solution, comment, or
  attachment the caller **cannot see** (§4.3) answers **404**, indistinguishable from a
  number or id that does not exist. Permission (**403**) and state (**409**) checks
  run **only after** the visibility check passes. So a probe across challenge numbers
  cannot tell "exists in a namespace you can't see" from "doesn't exist". This
  generalizes the rule §16 already states for admin delete.
- **Malformed input is a 4xx, never a 500.** A JSON body that is not an object
  (`null`, an array, a scalar) or does not parse is **400**. A well-formed body whose
  fields fail validation is **400** or **422**, as each route documents (e.g. the §10.3
  delete reason is 422). A path parameter that is
  not a well-formed id (a non-UUID user id, a non-integer challenge number) is **404**
  without reaching the database. Every free-text field has a maximum length; the
  challenge **client name** is capped at **200** characters (§6.1).

---

## §3 Identity & provisioning

Identity covers OIDC sign-in, SCIM 2.0 provisioning, and group-based RBAC, developed
in the same spec-first, approval-gated working mode as the rest of the project. The
detailed integration spec is **`ENTRA_AUTH_SPEC.md`** (data model, endpoint contracts,
Entra runbook); on conflict this document wins.

- **Sign-in:** OIDC against Microsoft Entra ID via Auth.js. No local accounts. All
  routes (UI + API) require an authenticated session. **Any tenant member** may sign
  in (no Entra app assignment gate); capabilities are gated by roles. **JIT sign-in
  is allowed**: a first sign-in before SCIM provisioning creates a stub user from
  token claims (keyed on `oid`), completed and thereafter owned by SCIM/
  reconciliation. **Sign-out clears every Auth.js cookie, server-side, and nothing in
  Entra** (no front-channel logout). On a sign-out request Auth.js has accepted (its own
  CSRF token checked), the response additionally **expires every cookie the request
  carried whose name — after stripping a `__Secure-` or `__Host-` prefix — starts
  with `next-auth.`**. That covers the session token **and every chunk of it**
  (`.0`, `.1`, …; the set is read from the request, so no chunk count is guessed),
  the CSRF token, the callback URL, and the PKCE code-verifier, `state` and `nonce`
  cookies left by an unfinished sign-in. Each is expired with `Max-Age=0`, `Path=/`,
  no `Domain` (Auth.js cookies are host-only), and `Secure` whenever the name carries
  a prefix or `PUBLIC_BASE_URL` is `https`. A shared or kiosk machine is therefore
  left with no InnoBox auth state at all, and no orphaned session chunk can ever be
  re-assembled with a newer one. Non-auth browser state (theme, collapsed admin
  cards, the §13.1 view choice) is untouched.
  Sessions: rolling 7-day cookie; the user's `active` flag and roles are resolved
  from the DB on every request — the session token never carries roles — in one
  statement, at most once per request (§4.2 *Resolution*).
- **Sign out everywhere (added in v1.16).** Plain sign-out is per device: a session
  cookie on another browser stays valid until its 7-day cap. The account menu's
  **Sign out everywhere** item (§2.2) — a confirm dialog, then
  `POST /api/me/sign-out-everywhere` — stamps `users.sessions_valid_from = now()` and
  then signs this browser out exactly as above. `getSessionUser()` compares the
  session token's **sign-in time** — an `issuedAt` claim the `jwt` callback stamps once
  when the token is first minted at sign-in (not Auth.js's own `iat`, which a rolling
  re-issue resets to "now"; the custom claim survives re-issue because the payload is
  carried over; a token minted before this version has no claim and counts as epoch 0)
  — with that column and treats a token signed in **before** it as no session: an API
  call answers 401 and a page request
  redirects to Home, so every other device is signed out at its next request. Audited
  `user.signed_out_everywhere` (actor = target). **GDPR erasure (below) and SCIM
  deactivation (`ENTRA_AUTH_SPEC.md` §5) stamp the same column**, which closes the
  window between the `active` flip and the next request without changing either
  flow's semantics. The column is never shown and never used for anything else;
  a never-stamped row (`null`) accepts every token, as today.
- **Sign-in relink (SCIM-provisioned rows).** The identity key stays the Entra
  `oid` (`users.external_id`); the UPN is never an identity key. It is used for
  exactly one repair, at sign-in, when **no `users` row has `external_id = oid`**:
  - **Candidates** are rows with `lower(user_name) = lower(<preferred_username
    claim>)` **and** `scim_synced = true` (written by SCIM — reconciliation-created
    rows and JIT stubs are `false`) **and** `active = true` **and**
    `scrubbed_at IS NULL` **and** `last_seen_at IS NULL` (the row has **never been
    used** — §14.5) **and** `external_id <> oid`. No `preferred_username` claim → no
    relink attempt. The never-used condition is the guard against **UPN reuse**: if a
    leaver's UPN is reassigned to a new hire before SCIM has deactivated the leaver's
    row, that row has been used and can never be taken over; the real target — a row
    SCIM provisioned with a mismatched `externalId`, whose owner could therefore never
    sign in — is still covered.
  - **Exactly one candidate → relink.** That row's `external_id` is set to the
    `oid` by a guarded single update (`… WHERE id = <row> AND external_id = <old>`;
    a concurrent sign-in that loses the race re-reads by `oid` and proceeds). The
    change is audited **`user.relinked`** (actor = the relinked user, as
    `user.jit_created` is; `before: { externalId: <old> }`,
    `after: { externalId: <oid> }`). **No JIT stub is created**. The row keeps its
    roles, content, profile and SCIM ownership (claims never overwrite a
    `scim_synced` row), and reconciliation thereafter addresses Graph by the new
    `oid`.
  - **More than one candidate, or a UPN collision the relink does not cover** (the
    only row holding the UPN is inactive, a JIT/reconciliation stub, scrubbed, or
    already used) → **no merge, ever.** Sign-in falls back to the JIT path unchanged.
    Because `user_name` is unique case-insensitively, that path cannot insert a second
    row for the same UPN. The sign-in is therefore **refused** (`/?error=AccessDenied`)
    rather than surfacing an unhandled error, and a **system-log row** is recorded
    (§14.7: status `409`, `error_code = signin_upn_conflict`, route
    `/api/auth/callback/[provider]`, `user_id` null and no actor snapshot, message
    naming the candidate **user ids** only). It never records the UPN, e-mail or
    `oid`, which a later erasure of those rows could not find and scrub. A platform
    admin resolves it in Entra (the SCIM `externalId` mapping or the duplicate
    account). The unique index makes two simultaneous candidates structurally
    impossible; the branch is kept as a defensive guard.
  - **SCIM can undo a relink.** If the tenant maps a *different* Entra object to the
    SCIM resource, that object's next SCIM `PUT` rewrites `external_id` back (or its
    SCIM DELETE deactivates the row). Because the relinked row has been used by then,
    the next sign-in is refused as `signin_upn_conflict` rather than relinked again.
    The `user.relinked` audit trail and the identity-sync card (§14.10) make this
    visible; the fix belongs in the tenant mapping, not in InnoBox.
  - The dev credentials provider (§2.3) never relinks.
- **Provisioning:** SCIM 2.0 (users + groups) served by the worker; Entra is the
  source of truth. Periodic reconciliation against Entra corrects drift. Deactivated
  users lose access immediately at session validation. **SCIM DELETE deactivates**
  (idempotent) — it never triggers the GDPR scrub, which stays a deliberate, audited
  platform-admin action. **SCIM never writes to — or returns — an erased row.** Every
  id-addressed `/Users/{id}` verb (`GET`, `PUT`, `PATCH` **and** `DELETE`) on a
  scrubbed user (`scrubbed_at` set) answers **404**, exactly as a malformed (non-UUID)
  id does (`ENTRA_AUTH_SPEC.md` §5); a well-formed id that matches no row keeps the
  idempotent **204** on `DELETE`. A `POST /Users` whose `externalId` matches a scrubbed
  row answers **409**. SCIM list and filter reads exclude scrubbed rows — from the
  resources and from `totalResults`. A group membership add (`POST`, `PUT` or `PATCH`
  on `/Groups`) naming a scrubbed user treats it as an unknown member: nothing is
  written. Nothing on the row changes, so erased personal data cannot flow back from
  Entra, and each refusal on an erased row is audited as `scim.anomaly`.
  Reconciliation already skips scrubbed rows.
- **User attributes:** display name, e-mail, department, job title, **office
  location**, photo (Entra); cached locally, refreshed by reconciliation. Department,
  job title and office location are the **directory profile** — display-only data
  behind the profile page (§13.5) and the directory hover card (§13.8). **Nothing in
  RBAC, visibility or governance reads them** (invariant 1 unaffected).
- **Directory profile sourcing.** Reconciliation — its hourly pass and its first
  directory sync (below) — is the **only** automatic writer and
  it **overwrites unconditionally** — a promotion, a re-org or an office move must
  propagate, and a Graph value that is absent or empty writes NULL so clearing the
  attribute upstream clears it here too. Its hourly pass already visits **every local
  active user** (not only members of role-mapped groups), so there is no cohort that
  never gets a directory profile: `officeLocation` simply joins `department`/`jobTitle`
  on the `GET /users/{oid}` `$select` the pass already issues — **no extra Graph
  request and no new application permission** (all three are default properties of the
  user resource, covered by the granted application `User.Read.All`). Sign-in still
  fetches nothing from Graph (§3.1); a JIT stub therefore shows no directory profile
  and no photo until its **first directory sync** (below), normally well under a
  minute after the row is created.
- **SCIM stays unmapped for office location.** The SCIM payload carries `title` and the
  enterprise `department` as today, but **no** office attribute — SCIM writes must never
  touch `office_location` (leaving it to reconciliation), so **no Entra provisioning
  attribute-mapping change is required in the tenant**.
- **First directory sync (new users).** A user row is created with only part of what
  Entra knows. A JIT sign-in writes the token's name and e-mail and nothing else; a
  SCIM create adds department and job title but no office and no photo; a stub the
  hourly pass creates for an unknown group member has no photo. Left to the hourly
  pass, a new colleague shows an initials bubble and "No directory information"
  (§13.8) for up to an hour. So the worker runs reconciliation's per-user step
  **once, early, for each new row**:
  - **Marker.** `users.first_synced_at` (nullable `timestamptz`, migration 0061) is
    when reconciliation first read the row from Microsoft Graph successfully; `NULL`
    means not yet. Every way a row is created leaves it `NULL` by default, so no
    insert path changes. It is never shown, and nothing outside reconciliation reads
    it. A partial index on the pending rows keeps the sweep's query cheap.
  - **Sweep.** Leader-only, every **30 s**, scheduled behind the same Entra-credential
    check as the hourly pass (§2): a deployment without Graph credentials runs
    neither. Each sweep takes up to **20** rows with `first_synced_at IS NULL`,
    `active = true`, `scrubbed_at IS NULL` and `created_at` within the last
    **5 minutes**, newest first, so the person who signed in a moment ago goes ahead
    of a bulk SCIM load. A tick that finds the previous sweep still running is
    skipped.
  - **Per row** it does exactly what step 1 of the hourly pass does for one user
    (`ENTRA_AUTH_SPEC.md` §5): `GET /users/{oid}`, refresh the drifted attributes
    (display name, e-mail, user name and the directory profile, overwriting
    unconditionally as above), then the photo by etag (§3.1). Same writes, the same
    `recon.user_refreshed` audit row when something changed, the same access-list
    binding when the e-mail or user name changed (§4.3); `scim_synced` stays
    untouched. On success it stamps `first_synced_at = now()`. **No new Graph request
    type and no new permission.**
  - **It never deactivates.** When Graph answers that the account is missing or
    disabled, the first sync changes nothing and leaves the marker `NULL`. An account
    created minutes ago may not be readable through Graph yet, and deactivating
    someone seconds after their first sign-in on that evidence would be wrong.
    Deactivation stays with the hourly pass.
  - **Failures are retried briefly and never abort the sweep.** A Graph failure on a
    row (the user read or the photo) is logged (structured JSON), the row keeps its
    `NULL` marker, and the sweep moves on to the next row. The row is tried again on
    each sweep until it succeeds or is 5 minutes old; after that the hourly pass owns
    it, exactly as before this sync existed. These failures are **not audited**: the
    hourly pass already records a persistent Graph failure as `scim.anomaly`, and a
    deployment that never granted the Graph permission must not gain up to ten extra
    audit rows per new user.
  - **Independent of the hourly pass.** The sweep does not wait for the hourly pass,
    which can take minutes in a large tenant. So that no row is handled by both at
    once, the hourly pass **leaves out rows still inside the first-sync window**
    (`first_synced_at IS NULL` and created within the last 5 minutes) when it reads
    its user list; if the first sync never completes for such a row, the next hourly
    pass takes it. When the hourly pass reads any other user successfully and that
    row's marker is `NULL`, it stamps it, which keeps the marker truthful. Rows that
    existed before migration 0061 are stamped by the first pass after the upgrade;
    there is no backfill, and the 5-minute window keeps the sweep away from them.
  - **What a user sees.** Job title, department and office are stored within about
    30 s of the row's creation, plus Graph's response time. The hover card caches
    per page session (§13.8), so a card opened before the sync shows the profile
    after the next page load. The photo is stored in the same step; a browser that
    already asked for it keeps the no-photo answer for up to 5 minutes (§3.1), so
    the bubble can lag that long.
  - **Not covered.** A reactivated user is not a new row: the photo dropped at
    deactivation (§3.1) returns with the next hourly pass, as today.
  - **Tests.** Unit: a missing or disabled Graph account yields "no change" for the
    first sync and "deactivate" for the hourly pass. DB-backed, against a fake Graph
    client: a new row gets its profile and photo and is stamped; stamped, inactive,
    scrubbed and older-than-5-minutes rows are not taken; the batch is the newest 20;
    a missing or disabled account leaves the row active, unchanged and unstamped; a
    Graph failure leaves the row unstamped, writes no audit row and does not stop
    the next row; the hourly pass leaves out rows inside the window and stamps the
    `NULL` markers of the users it reads.
- **GDPR erasure:** "Delete user info" scrubs the `users` row and personal data and
  de-identifies the user's comments/challenges/solutions to "Deleted User";
  `audit_log` is deliberately exempt (invariant 5) and retains actor identity for
  provenance. **Two refusals come first (added in v1.16):** the acting platform admin
  cannot erase **their own** account (**400** `cannot_erase_self` — an erasure is a
  deliberate act on someone else, and self-erasure would end the session mid-request
  with an irreversible result), and an erasure that would leave **no active,
  not-erased platform admin** resolved from `role_mappings` or the bootstrap group is
  refused (**409** `last_platform_admin`): the target is a platform admin and no other
  active platform admin remains. Both are checked inside the erasure transaction, before
  anything changes, and both show in the dialog as a plain message.
  **The erasure also clears the cached photo bytes + etag (§3.1)** —
  the "Deleted User" placeholder renders the neutral bubble — **and the whole
  directory profile (department, job title, office location), which is personal data
  and is scrubbed exactly like the photo.** It **also erases all presence data**
  (`last_seen_at`, `last_route`, and every `user_activity_days` row for that user,
  §14.5): a retained "Deleted User was last online at 14:32" would defeat the erasure.
  A scrubbed user therefore never appears in the Currently online panel. It likewise
  **scrubs the user's system-log rows** (§14.7 — `actor_name`/`actor_email` cleared,
  `user_id` nulled; that table is mutable and so, unlike `audit_log`, not exempt). It
  nulls the per-user seen markers (`triage_seen_at`, `challenges_seen_at`,
  `system_log_seen_at`, `quick_start_seen_at`, and the §13.9 `whats_new_seen_version`
  and `whats_new_since_date`), deletes the user's §13.10 `user_feature_uses` rows, clears
  the survey state (`survey_last_shown_at`, `survey_offer`, `survey_self_shown_at`;
  `surveys_enabled` back to its default) — survey responses reference no one and are
  untouched — nulls `ai_usage.user_id` (§22.3), deletes the user's §23
  `gamification_ledger` and `user_badges` rows (resetting `gamification_public` and
  `notify_achievements` to their defaults and nulling `achievements_seen_at`), deletes the
  user's §34 `topic_follows` and `topic_notices` rows, deletes the user's §38 `pending`,
  `declined` and `merged` feature ideas, clears the text and own title of their
  `planned` ones (kept, unnamed, under the published title; the row keeps `author_id`,
  so the entry still counts as proposed, §38.12)
  and resets `feature_ideas_named` to its default — their votes stay and are counted
  unnamed (§38.12) — deletes the user's §40 invitations, sent and received, and their
  invitation dismissals, deletes the user's §43 `solution_mentions` and §44
  `comment_mentions` rows and nulls `mentioned_by` where they were the sender (no
  solution or comment text is rewritten: a mention of them reads *"@Deleted User"* from
  then on, §43.8, §44.8), deletes the user's §45
  `innovation_board_members` row and nulls `added_by` on the rows they added (§45.8),
  and resets the notification
  preferences (`email_notifications_enabled` to false, since no address is left; the
  three `notify_followed_*` columns, `notify_invitations` and `notify_mentions`, which
  are `NOT NULL`, to their default). Everything runs
  in **one transaction**. In the same transaction the erasure also:
  - **leaves the row unrelinkable** — `scim_synced` is set to `false` and `user_name` is
    rewritten to `deleted-<id>`, so a scrubbed row can never be a sign-in relink
    candidate (above);
  - optionally **hands over open assignments** to a successor (below).

  What erasure deliberately **keeps**, attached to the de-identified row: the user's
  likes, follows and §41 "affects me too" marks (which keep counting toward a
  challenge's reach); **curation provenance** — their Home pins stay in place and
  `featured_by` keeps pointing at the scrubbed row, so the admin control's sub-text reads
  *"Featured by Deleted User on <date>"* (erasure does not unpin anything); and the user
  references on channel-webhook configuration rows they created or updated (§12.4),
  which render "Deleted User". The
  system-log row a refused relink records (above) carries candidate user ids only, so the
  system-log scrub (which keys on `user_id`) has nothing extra to find.

  **Optional successor for open assignments.** The erasure may name a **successor**
  ("Reassign open assignments to"). When it does, the following happens inside the
  **same transaction** as the scrub (all-or-nothing):
  - **What moves:** every challenge whose `assignee_id` is the erased user and whose
    status is **non-terminal** (not `solved`, `rejected`, `withdrawn`, `duplicate`, §7.1), locked
    `FOR UPDATE` against a concurrent assignment. Terminal challenges keep the erased
    row as their historical assignee.
  - **Visibility gate:** a challenge moves only if the successor **can see it** under
    §4.3, evaluated with the successor's roles resolved from SCIM-synced membership
    (invariant 1). For example, an `awaiting_triage` item moves only to a namespace or
    platform admin of its namespace, and a namespace-restricted item only to a member.
    An item the successor cannot see is **skipped**: it stays assigned to the
    de-identified row ("Deleted User") and is listed in the result so the admin can
    reassign it by hand (§7.3).
  - **Each move is an ordinary assignment change:** `assignee_id` set to the
    successor, the successor auto-followed (§12.3), and one **`challenge.assigned`**
    audit row per challenge with exactly the §7.3 shape (actor = the platform admin;
    `before: { assigneeId: <erased> }`, `after: { assigneeId: <successor> }`).
    `updated_at` bumps; `edited_at` does not; status is untouched.
  - **Authorship never moves.** Challenges, solutions and comments the erased user
    wrote stay attributed to the de-identified row, exactly as without a successor.
    So do their places on co-author teams (§39.11). Only the assignee role is handed
    over.
  - **One notification:** after commit the successor receives **one** summary item
    (§12.1 event 12) listing the moved challenges — not one event-7 item per move.
    No other recipient is notified (the erased user is not).
  - **Successor rules:** an **active**, not-scrubbed user other than the one being
    erased. The acting admin may name themselves, and then gets no notification
    (actors never notify themselves). Anything else is rejected (**400**) before any
    change is made. Without a successor, erasure behaves exactly as before: open
    assignments keep pointing at "Deleted User".

  **The `user.scrubbed` audit row** records `reassignedTo` (user id or null),
  `reassignedCount` and `skippedCount` — numbers and ids only, never content.

  **The "Delete user info (GDPR)" card** (Administration console, platform admins).
  Choosing **Delete info** on a search result opens an inline confirmation, replacing
  the browser confirm dialog. It holds an **optional "Reassign open assignments to"**
  picker — the §7.3 assignee search over active users, excluding the user being
  erased — and the irreversibility warning. On success the toast reports *"Deleted
  personal info for <name>. Moved N open assignments to <successor>."* When items
  were skipped, the card lists them (*"Left with Deleted User — <successor> can't see
  these: CH-12, CH-40"*, each a link) until dismissed. The endpoint is
  `POST /api/admin/users/:userId/scrub` (§16).

### §3.1 Profile photos (avatars)

The Entra profile photo is the **only** avatar source — no user uploads, no external
avatar services. Rendered as **avatar bubbles** on every surface where a user is
shown (§13.6).

- **Fetch & storage:** Microsoft Graph `GET /users/{oid}/photos/240x240/$value`
  (metadata first — the `@odata.mediaEtag` skips the download when unchanged), using
  the same application credentials as reconciliation (application `User.Read.All`,
  already granted). **One stored size** (240×240 — crisp at every §13.6 rendering
  size incl. 2× DPR), stored as-is (JPEG/PNG as Graph returns it) in
  `users.photo` (bytea) + `users.photo_etag` — small corporate avatars live in
  Postgres, no object-store coupling.
- **Sync: reconciliation-owned** (deliberate — sign-in fetches no photo). The hourly
  pass checks every active user's photo metadata and downloads only on etag change;
  Graph 404 ("no photo") clears any cached copy. A brand-new user shows the initials
  bubble until their **first directory sync** (§3), normally well under a minute; if
  that sync cannot complete inside its 5-minute window, for at most one
  reconciliation interval, as before. Corrupt or unreadable image data
  is treated as absent — the UI falls back to initials silently.
- **Serving:** **only** through the authenticated `GET /api/users/:id/photo`
  gateway — session-required; responses carry an `ETag` and `Cache-Control` with
  revalidation; `404` when the user has no photo or is deactivated (client renders
  the initials bubble). That `404` is itself cacheable for **5 minutes**
  (`Cache-Control: private, max-age=300`), so a screen full of photo-less users does not
  re-ask the gateway on every render and navigation; a photo synced inside that window
  appears up to 5 minutes later. For a new user that is up to 5 minutes after their
  first directory sync (§3). The endpoint exposes **no other profile data** and never
  serves a photo for content whose author is masked (§9 — the client never learns
  an anonymous author's id in the first place, invariant 3). The response's
  `Content-Type` is the stored image's real type (JPEG or PNG, sniffed from the leading
  bytes); like the §11 attachment gateway it carries `X-Content-Type-Options: nosniff`,
  `Content-Security-Policy: sandbox; default-src 'none'` and
  `Content-Disposition: inline; filename="photo"`, so bytes that are not a real image
  can never execute in the app's origin whatever the sniff concluded. Its `ETag` is the
  stored Graph etag as one well-formed entity tag: a value
  that is already quoted — strong, or weak with a `W/` prefix — is sent unchanged, and
  only an unquoted value is wrapped in quotes. `If-None-Match` is compared against that
  same form.
- **Deactivation:** when a user deactivates (SCIM or reconciliation), the cached
  photo bytes + etag are cleared; the user renders as a greyed initials bubble
  thereafter (§13.6).

---

## §4 Namespaces, roles & permissions

### §4.1 Namespaces

- A **namespace** represents a business unit / organizational scope. Platform admins
  create, rename, and archive namespaces (archive blocks new submissions — no new
  challenge into the namespace and no new solution on any of its challenges, each
  refused with **409** and `code: "namespace_archived"`; an id that matches no
  namespace at all stays a 400; existing content remains readable per its visibility).
  The UI never invites the refused action: the submit form lists only non-archived
  namespaces (§6.1), and a challenge's **Propose a solution** button is disabled with
  its own hint (§13.1).
- A built-in **`global`** namespace always exists; **every authenticated user is an
  implicit member** of `global`.
- Namespace membership and roles come from Entra groups mapped in `role_mappings`
  (group → `{namespace, role}`), synced via SCIM (invariant 1).

### §4.2 Roles

| Role | Scope | Powers |
|---|---|---|
| **Platform Admin** | global | Everything below in every namespace + platform settings (§14.3), namespace CRUD, role mappings, impact-area and **topic** management (§34.2); **feature/unfeature challenges on Home** (§13.2); **channel webhooks** (§12.4); GDPR erasure with assignment hand-over (§3); identity-sync diagnostics (§14.10); real user monitoring (§14.12); audit integrity verification (§15) |
| **Namespace Admin** | per-namespace | Triage queue; assign/unassign; **free any→any status set** (audited override); anonymity reveal (audited); comment deletion; **re-tagging topics** (§34.3); bulk actions; CSV export |
| **Committee Member** | per-namespace | Move challenges/solutions of the namespace through the **enforced** state machines (§7.2, §8.2) — never one they are an author of (§39.5); comment with a committee badge. No assignment, no reveal, no bulk/config |
| **Member** | per-namespace | Namespace membership only: read the namespace's restricted content and submit into it (§4.3). No powers beyond the authenticated-user baseline. Every user is an implicit member of `global` |
| **Assignee** | per-challenge | Enforced transitions on the assigned challenge and its solutions; request improvements; comment. Granted by assignment, revoked by unassignment |
| **Innovation Board Member** | global | Read `awaiting_triage` challenges and `proposed` solutions wherever the §4.3 visibility rule already admits them, and be told of every new challenge and solution (§12.1 events 1–2). **No** triage, transition, assignment, reveal or admin surface. Added and removed by a platform admin in the app, not through `role_mappings` (§45) |
| **Authenticated user** (implicit) | global | Submit challenges, propose solutions (on `valid` challenges), invite colleagues to propose one (§40), mention colleagues in a solution (§43) or a comment (§44), say a challenge affects them too (§41), comment, like/unlike, follow, view per visibility, manage own profile/preferences |

A user may hold different roles in different namespaces. Roles are additive.

**Resolution (one statement, once per request — v1.18).** Roles come from SCIM-synced
group membership and `role_mappings` on every request, never from the session token
(invariant 1), and nothing is cached across requests. Within that rule the lookup is
bounded:

- **One statement.** The user row (by the token's `oid`), the `active` and
  `scrubbed_at` check, the §3 `sessions_valid_from` comparison inputs, the role grants
  (group membership ⋈ `role_mappings`, plus the `INNOBOX_BOOTSTRAP_ADMIN_GROUP`
  implicit mapping while it is set), the §4.3 `people` access list (`challenge_access`)
  and the §45 board membership (`innovation_board_members`)
  are read in **one SQL statement** — one database round trip, not one per source. The
  grants and the access list come back as arrays on the user row, and the board
  membership as a boolean. The `global`
  namespace's id, which never changes after migration, may be held in process memory.
- **At most once per request.** The result is memoized for the lifetime of a single
  request only, so a handler, the helpers it calls and the §14.5 presence stamp share
  one resolution. The memo dies with the request; a role, membership or access change
  is visible on the very next request, exactly as before.
- **Bulk resolution** for an event's recipient set (§12.1 dispatch) uses the same
  statement over a list of user ids — one round trip whatever the count — and returns the
  same grants a per-request resolution would.

### §4.3 Visibility

- Every challenge has **`visibility: org | namespace | people`**. The submitter
  chooses `org` or `namespace` at submission (default `org`; §6.1). `people` is never
  offered on the employee submit form: it is set only by an admin, on the §24.5
  **Accept** dialog or through a later visibility change. Visibility is changeable later
  only by a namespace/platform admin (audited).
- `org` → readable by every authenticated user. `namespace` → readable only by
  members of the challenge's namespace (any role) and platform admins. **"Restricted"**
  in this document means any visibility other than `org`.
- **Solutions, comments, likes, attachments, and notifications inherit the parent
  challenge's visibility.**

#### `people` — shared with specific people

- **Who can read it:** the people on the challenge's **access list**
  (`challenge_access`, §5); the **admins and committee members of the challenge's
  namespace**; the challenge's **assignee**; and platform admins. Nobody else in the
  namespace — membership alone grants nothing. The state rules below apply on top, as
  for any visibility: while the challenge is `awaiting_triage` or `withdrawn`, the
  listed people do **not** see it.
- **The access list** holds up to **100** entries. An entry is either a **user** or a
  **pending e-mail** — a syntactically valid address that matched no InnoBox user when
  it was added. A pending entry grants nothing until a user with that address
  (compared lower-cased against `users.email` and `users.user_name`) is created or
  updated by SCIM, JIT sign-in or reconciliation (§3); the entry is then bound to that
  user in the same transaction, and event 15 follows (§12.1). A deactivated user's
  entry stays but grants nothing while they cannot sign in; the §3 erasure deletes the
  erased user's entries.
- **Who sees the list.** The item's namespace admins and platform admins see and edit
  it — each entry shows the user's avatar bubble, name and e-mail, or the address with a
  muted *"No InnoBox user yet"* tag. Everyone else who can open the challenge sees only
  the chip **"Shared with specific people"** in place of *Organization-wide* /
  *Namespace-only*, never who is on it, and no list, count or API field reveals the
  members to them.
- **The editor** (the §24.5 Accept dialog and the detail page's visibility control) is
  a tag field: typing searches active users (the directory picker of §7.3, unfiltered
  by the challenge); picking a result adds that user as a tag. A typed string that is a
  valid e-mail and matches no result can be committed as a pending entry with
  **Enter** or **comma**. Duplicates (same user, or same address case-insensitively)
  are refused inline. Each tag has a **✕**, and Backspace in an empty field removes the
  last one. At least one entry is required while `people` is selected; saving an empty
  list is refused (**422**, *"Add at least one person, or choose a different
  visibility."*).
- **Removal.** Removing someone takes their access away completely, including to their
  own solutions and comments on the challenge (as losing namespace membership does);
  their follow stays in place but delivers nothing, because recipients outside the
  item's visibility are dropped (§12.1). **Switching away from `people`** clears the
  list; switching back starts from an empty one. The audit row records what was
  removed (§15).
- **Assignment** of someone who cannot yet see a `people` challenge adds them to the
  list (§7.3).
- **Everywhere else** a `people` challenge behaves like a `namespace` one: the
  per-viewer predicate governs lists, counts, search, the §6.1 similarity check, the
  §13.2 featured section, the implementation board and its column counts (§46) and
  notifications; org-only surfaces (leaderboards, profiles,
  gamification ranking, §12.4 webhooks) leave it out; AI tasks and MCP treat it as
  restricted content (§22.7, §25.5).
- Additional state-based visibility (applies on top, most restrictive wins):
  - `awaiting_triage` and `withdrawn` challenges: visible only to their author
    (every member of a co-author team, §39.6), the namespace's admins, and platform
    admins. For these three the state rule
    **replaces** the namespace rule rather than narrowing it: the author of a
    `namespace`-visible item keeps seeing it even after losing membership of its
    namespace. The same predicate holds in every list, count and search (the SQL form)
    as on the detail page.
    **An innovation board member (§45.3) is exempt from this rule for
    `awaiting_triage` — never for `withdrawn`:** they see such a challenge exactly when
    the visibility rule above admits them, so the exemption opens no restricted
    content.
  - Solutions in `proposed` status: visible only to their author (every member of a
    co-author team, §39.6), the challenge's
    assignee, the namespace's committee/admins, and an innovation board member who can
    see the challenge (§45.3) (mirrors the legacy behavior of
    hiding un-reviewed solutions).
  - `rejected` / `not_selected` / `withdrawn` solutions: shown in a collapsed
    (`<details>`) "Closed solutions" section of the challenge page to anyone who can
    see the challenge; excluded from solution counts and galleries. The detail page's
    `Solutions (n)` heading counts only the open list above that section, consistent
    with the gallery's solution count, which likewise leaves closed solutions out.
  - `duplicate` challenges (§42) have **no state rule of their own**: they stay readable
    to everyone who could see them. What a duplicate says about its original — the
    number, the title, the note — is shown only to a viewer who can see the original
    (§42.5).
- Search, autocomplete, KPIs, counts, and leaderboards are computed strictly within
  the viewer's visibility (invariant 2). Leaderboards additionally count **org-visible
  content only**, so a public leaderboard never hints at restricted work.
- Submission targeting: a user may submit a challenge into any namespace they are a
  member of (everyone can use `global`). A solution may be proposed by anyone who can
  **see** the challenge.

---

## §5 Domain model

Entities (Postgres; key fields only — types/constraints finalized in migrations):

- **`namespaces`** — id, slug, display name, archived_at.
- **`users`** — id, entra object id (`external_id`), email, display name,
  **user_name** (the UPN as SCIM sent it; unique case-insensitively — the §3 relink
  hint), **scim_synced** (true once a SCIM write has touched the row; false for JIT
  stubs and reconciliation-created rows, and reset by erasure — §3 relink, §14.10),
  **scrubbed_at** (the GDPR erasure marker, §3), department, job title,
  **office_location** (nullable text — the directory profile's third field, mirroring
  the Entra `officeLocation` attribute; §3, §13.8),
  **first_synced_at** (nullable timestamptz; when reconciliation first read the row
  from Microsoft Graph — the §3 first-directory-sync marker, `NULL` until then),
  photo (cached 240×240 bytes) + photo_etag (§3.1), email_notifications_enabled
  (default true), triage_seen_at (nullable; last time the user opened the triage
  queue — drives the §14.4 attention badge),
  **last_seen_at** (nullable timestamptz; last user-initiated request, throttled to one
  write per 60 s — §14.5), **last_route** (nullable text; the route category/entity the
  user was last on, masked per §14.5 — current value only, never a history),
  **challenges_seen_at** (nullable timestamptz; the §13.1 "new since your last visit"
  marker, backfilled to the migration's run time), **system_log_seen_at** (nullable;
  platform admins' §14.7 nav badge), **whats_new_seen_version** (nullable text, strict
  `x.y.z`; the §13.9 acknowledged-release marker, not back-filled) and
  **whats_new_since_date** (nullable `date`; the §13.9 one-time rollout boundary),
  **surveys_enabled** / **survey_last_shown_at** / **survey_offer** /
  **survey_self_shown_at** (the §13.10 per-user survey state),
  **notify_followed_comments** /
  **notify_followed_status** / **notify_followed_solutions** (boolean, not null,
  default true — the §12.1 per-event preferences), **notify_invitations** (boolean,
  not null, default true — the §40.6 invitation preference), **notify_mentions** (boolean,
  not null, default true — the *Mentions* preference of §43.6 and §44.6), **email_delivery** (`immediate |
  daily | weekly`, not null, default `immediate` — the §12.1 digest choice),
  **gamification_public** /
  **notify_achievements** / **achievements_seen_at** (the §23 opt-out, achievement
  notification preference and toast marker), deactivated_at.
- **`groups`** — id, external_id (Entra group object id), display_name,
  **scim_synced** (boolean, not null, default false; set true by every SCIM group
  create/replace/patch and left untouched by reconciliation's mirroring of mapped
  groups — §14.10; backfilled true for groups whose `scim.group_created` /
  `scim.group_renamed` audit rows show a SCIM origin, i.e. no `via: reconciliation`),
  created_at, updated_at; plus **`group_members`** (group_id, user_id).
- **`role_mappings`** — entra group id → (namespace_id | null for platform) + role.
- **`innovation_board_members`** — the §45 board: user_id (primary key), added_by
  (nullable user FK), added_at. One row per member, written and deleted by platform
  admins in the app (§45.9).
- **`ai_integration`** (single row), **`ai_usage`** and **`ai_results`** — the §22 AI
  provider connection, its per-call usage log (counts only, never content) and the
  cached task results (§22.11, §22.13).
- **`user_feature_uses`**, **`survey_responses`**, **`survey_answers`**,
  **`survey_daily`** — the §13.10 feedback survey; responses carry **no user
  reference**.
- **`gamification_ledger`** and **`user_badges`** — the §23 append-only points ledger
  (one row per `(user, award key)`; its item id carries no FK and is never returned by
  the API) and the earned badge tiers.
- **`impact_areas`** — id, name, active flag. Seeded: **Client, Internal,
  Accelerator**. Platform-admin managed (§14.3); retiring an area keeps it on
  historical items but removes it from the submission form. A **retired** area may
  be **deleted** (§14.3) — either when no challenge references it, or by reassigning
  its challenges to another active area as part of the delete. Deletion is the only
  path that removes a row.
- **`topics`**, **`challenge_topics`**, **`topic_follows`** and **`topic_notices`** —
  the §34 curated topics (id, name, description, active; platform-admin managed, no
  seed), the up-to-three topics of each challenge, who follows which topic, and the
  one-notice-per-person-per-challenge marker behind §12.1 event 18 (§34.8).
- **`challenges`** — id (uuid), **number** (global sequence, displayed `CH-<n>`),
  namespace_id, visibility (`org | namespace | people`, §4.3), title (≤ 120 chars), description (plain text, ≤ 10 000
  chars), impact_area_id, client_name (**required iff impact area = Client**, hidden
  otherwise), is_anonymous, author_id, assignee_id (nullable), status (§7.1),
  status_changed_at (defaults to created_at at genesis, bumped on every transition —
  drives the §14.4 attention badge), created_at, updated_at, edited_at, resolved_at,
  **first_valid_at** (nullable timestamptz; set on
  the challenge's first transition into `valid`, never cleared — it pins the §12.4
  `challenge.validated` webhook to once per challenge; the migration backfills it from
  the earliest `challenge.status_changed` audit row whose target is `valid`, falling
  back to `status_changed_at` for challenges currently `valid` or `solved`),
  **featured_at** + **featured_by** (nullable timestamptz / user FK, set together;
  non-null only while status is `valid` or `solved`, DB-checked — the §13.2 Home pin).
  Curation columns are not content: writing them bumps neither `updated_at` nor
  `edited_at`.
  **trashed_at** + **trashed_by** + **trash_reason** (nullable timestamptz / user FK /
  text ≤ 500, set and cleared together — the §10.4 trash; not content, so writing them
  bumps neither `updated_at` nor `edited_at`).
  **public_submission_id** (nullable FK → `public_submissions`, unique — set only on a
  challenge accepted from the §24 public form). For such a challenge **`author_id` is
  null**; a check constraint requires exactly one of `author_id` and
  `public_submission_id` to be non-null, so every other challenge keeps a real author.
  **affected_estimate** (nullable smallint, 1–1,000 — the authors' answer to *"How many
  people does this affect?"*, §41.2; content, edited as any author field).
  **duplicate_of_id** (nullable self-FK, `ON DELETE SET NULL`) + **duplicate_note**
  (nullable text ≤ 500) — the §42 link to the original and the marker's note, each null
  unless the status is `duplicate` (DB-checked); not content, so writing them bumps
  neither `updated_at` nor `edited_at`.
  A platform admin may **hard-delete** a challenge, cascading to every child row
  (§10.3); that is the only path that removes the row.
- **`challenge_access`** — the §4.3 `people` access list: id, challenge_id (FK,
  `ON DELETE CASCADE`), user_id (nullable FK), email (nullable, ≤ 254, stored
  lower-cased; set only on a **pending** entry), added_by (user FK), added_at,
  notified_at (nullable; stamped when event 15 is written for the entry, so it fires at
  most once per entry, §12.1). A check constraint requires exactly one of user_id and
  email; uniques on `(challenge_id, user_id)` and `(challenge_id, email)`. Rows exist
  only while the challenge's visibility is `people` (switching away deletes them, §4.3);
  at most 100 per challenge, enforced by the API.
- **`solutions`** — id, **number** (`SOL-<n>`), challenge_id, description (≤ 10 000),
  cost_vs_benefits (≤ 5 000, optional), is_anonymous, author_id, status (§8.1),
  status_changed_at (as challenges, §14.4; on the implementation board it is also a
  card's time in stage, its place in its column and the start of an implemented card's
  90 days, §46.2), created_at, updated_at, edited_at,
  trashed_at + trashed_by + trash_reason (as challenges, §10.4).
  The two text columns hold **stored text**: a §43 mention is a token carrying the
  person's id, never their name; every response carries the display text instead, and
  the length limits are checked on that (§43.2).
  Hard-deletable by a platform admin on the same terms (§10.3), and removed with its
  parent challenge when that is deleted.
- **`challenge_authors`** / **`solution_authors`** — the §39 co-author teams:
  challenge_id / solution_id (FK, `ON DELETE CASCADE`), user_id (FK), added_at,
  added_by (nullable user FK); primary key on the pair. One row per member, the
  creator's included, so every authored item has at least one. On `challenges` and
  `solutions`, `author_id` stays as the **creator** and never changes; every
  authorship rule reads the member table (§39.2, §39.12).
- **`challenge_author_exits`** / **`solution_author_exits`** — who has left a §39 team:
  challenge_id / solution_id (FK, `ON DELETE CASCADE`), user_id (FK), left_at; primary
  key on the pair. Written by a leave only, never by a removal, and never undone: a
  person with a row can't be added back to that item (§39.4).
- **`challenge_invitations`** / **`challenge_invitation_dismissals`** — the §40
  invitations to propose a solution (challenge, inviter, invitee, optional note, and
  the payoff's `paid_off_at` / `paid_off_solution_id`; unique per inviter, invitee and
  challenge) and the invitee's quiet *Not for me* per challenge (§40.10). Both are
  private to the two people involved and removed with the challenge.
- **`solution_mentions`** — the §43 mentions: one row per solution and mentioned
  person, with who mentioned them, when, and `settled_at` — null while the person is
  still to be told, stamped once they have been told or passed over (§43.4, §43.10).
  Never returned by the API; removed with the solution.
- **`challenge_affected`** — the §41 "this affects me too" marks: challenge, user,
  headcount (1–1,000), created_at, updated_at and `removed_at` (a taken-back mark keeps
  its row); unique per person and challenge, public to anyone who can see the challenge,
  removed with it (§41.9). The authors' own estimate is
  `challenges.affected_estimate`.
- **`comment_mentions`** — the §44 mentions in comments: one row per comment and
  mentioned person, with who mentioned them and when. A row exists only for someone
  already told or passed over, so there is no pending state (§44.5, §44.9). Never
  returned by the API; removed with the comment's parent.
- **`comments`** — id, parent (challenge | solution), author_id, body (≤ 5 000 —
  **stored text**: Markdown as written, with each §44 mention a token; every response
  carries the display text, and the limit is checked on that, §44.5),
  **thread_root_id** (nullable self-FK — the top-level comment a reply belongs to; null
  for a top-level comment) and **reply_to_id** (nullable self-FK — the comment the
  reply answers: the root itself or another reply in the same thread), both null
  together or set together (§10.2), created_at, edited_at, deleted_at + deleted_by (soft
  delete, §10.2); rows are hard-deleted only inside the §10.3 parent-delete cascade.
- **`public_submissions`** — the §24 intake: id (uuid), status (`unconfirmed |
  pending_review | accepted | declined`), title (≤ 120), description (≤ 10 000),
  submitter_name (≤ 120, nullable once erased), submitter_email (≤ 254, nullable once
  erased), company (≤ 200, optional), confirm_token_hash (SHA-256; nullable once
  used), confirm_expires_at, pow_salt (unique — a proof-of-work challenge is spendable
  once), created_at, confirmed_at, decided_at + decided_by, decline_note (≤ 1 000,
  optional), contact_erase_due_at, contact_erased_at, **requested_visibility**
  (`people | teams | org`, not null, default `org` — the submitter's *Who should see
  this?* choice, §24.3), **requested_emails** (text[], ≤ 20, lower-cased; non-empty iff
  `people`) and **requested_teams** (text[], ≤ 10; non-empty iff `teams`). Both arrays
  are contact-adjacent data and are emptied by the §24.8 erasure. **merge_mailed_at**
  (nullable timestamptz) stamps the §42.6 merge mail, sent at most once. **Not** a challenge:
  it carries no number, no namespace and no **effective** visibility — the requested one
  is a request the admin settles on accept — and it is never read by any surface except
  the platform-admin review queue (§24.5).
- **`likes`** — (user_id, parent) unique; created_at. Toggling like/unlike
  inserts/deletes the row.
- **`hypes`** — (user_id, parent) unique; weight (`1 | 2`), created_at. The §26
  weekly endorsement: insert-only, never updated, removed only by the §10.3 cascade.
- **`feature_ideas`**, **`feature_idea_votes`** — the §38 proposals and *Coming soon*
  entries (every entry is a `planned` row, the only place the list lives), and the
  upvotes on them. Neither is a challenge or a solution, and neither carries a namespace
  (§38.13).
- **`follows`** — (user_id, parent) unique; created_at.
- **`attachments`** — id, parent (challenge | solution; `parent_id` **nullable while
  staged**, §11), **`draft_key`** (nullable UUID; set only while staged, before the
  parent exists), filename, size, mime, object key, scan_status (pending | clean |
  infected | unscannable), scanned_at, scan_attempts, next_scan_at, uploaded_by,
  created_at. Rows are retained as tombstones
  (§11) and hard-deleted only inside the §10.3 cascade.
- **`attachment_uploads`** — transient chunked-upload sessions (initiate → complete),
  §11: id, attachment_id, parent (nullable) / draft_key, filename, mime,
  declared_size_bytes, object_key, s3_upload_id, chunk_size_bytes, uploaded_by,
  created_at. Deletable working state (unlike `attachments`).
- **`notifications`** — id, user_id, type, payload (jsonb), read_at, created_at
  (in-app inbox, §12.2); plus an **outbox** table driving e-mail dispatch from the
  worker. An outbox row may be **held for a digest** (nullable `digest_due_at`, §12.1),
  and may address an outside submitter by e-mail instead of a user (nullable
  `recipient_email` with `user_id` null, a check constraint requiring exactly one —
  §24.6). Rows targeting a challenge/solution are deleted with it (§10.3), so no
  inbox item ever points at a vanished entity. **What a row is about (v1.18):**
  `notifications` carries two nullable columns, `challenge_id` and `solution_id`,
  written at insert from the dispatch target — a challenge row sets `challenge_id`; a
  solution row sets `solution_id` **and** its parent's `challenge_id`; a comment or
  hype row sets them from its parent the same way; a scan-failure row about a bound
  attachment sets them from the attachment's parent. Rows that name no item
  (achievements, a staged attachment's scan failure, `system.error`,
  `assignments_transferred`) leave both null. A database trigger derives both columns from
  the row's payload target on every insert (and on a payload update, as coalescing does),
  so no writer can forget them. They are lookup keys, not foreign keys: the §10.3 cascade deletes the rows
  explicitly, as it always has. Migration 0051 backfills existing rows once, from the
  payload's `parentType`/`parentId` and `challengeId` keys and, for rows that carry only
  a deep link, from the `/challenges/<n>` and `#SOL-<m>` link forms; a row whose item no
  longer resolves stays null. One index serves the inbox gates, the cascade and the
  "opening the challenge reads its rows" update: `(user_id, challenge_id) WHERE read_at
  IS NULL`, replacing the two per-type expression indexes on `payload->>'challengeId'`
  (0026, 0050); `(challenge_id)` and `(solution_id)` partial indexes (`WHERE … IS NOT
  NULL`) serve the cascade and trash lookups. The payload keys stay in the payload — the
  rendered message, the link and the coalescing keys still use them — but no filter
  matches on them any more. **Comment rows coalesce** (§12.1): a
  partial unique index on `(user_id, payload->>'parentType', payload->>'parentId')
  WHERE read_at IS NULL AND type = 'comment_posted'` lets the insert become an atomic
  update-in-place while the row is unread; the payload carries `count`, `latestBy`,
  `latestAt`, and the parent `challengeId` (so opening the challenge page can read
  the rows for the challenge and its solutions). Event 12 (§12.1) uses the type
  `assignments_transferred` (payload `{ message, link, count, numbers[] }`).
- **`channel_webhooks`** — id, namespace_id (FK), name (≤ 80), format
  (`json | teams_workflows`), url_enc (AES-256-GCM under `WEBHOOK_ENC_KEY`, §12.4),
  url_hint (plaintext host + last 4 characters), enabled, created_by, created_at,
  updated_by, updated_at (§12.4). At most 5 per namespace.
- **`webhook_deliveries`** — the §12.4 webhook outbox: id (also the
  `X-InnoBox-Delivery` header); webhook_id (FK, `ON DELETE CASCADE`); event
  (`challenge.validated | solution.implemented | challenge.solved`); entity_type,
  entity_id (no FK); event_status, occurred_at (snapshotted); status
  (`pending | sent | failed | skipped`); attempts, next_attempt_at; last_http_status
  (nullable); last_reason (fixed reason code, never the URL); created_at, finished_at.
  Mutable working data: terminal rows are trimmed 30 days after `finished_at`. Rows of
  a deleted subtree are removed by the §10.3 cascade.
- **`system_events`** — the §14.7 operational error log: id, created_at, status,
  method, route (matched template), path (concrete, no query string; the template
  only when the target is anonymous), user_id (nullable), actor_name, actor_email
  (point-in-time snapshot), error_code, message (one sanitized line), request_id,
  duration_ms, source (`web | worker`), client_ip (text, nullable — set **only** on the
  worker's SCIM 401/403 rows, §14.7). **Mutable** working data (no append-only
  trigger): trimmed at 90 days by the worker, scrubbed by GDPR erasure (§3). Trigram
  GIN index for substring search.
- **`user_activity_days`** — (user_id, day) unique; the transient per-person day set
  that makes "distinct users per day" computable (§14.5). **Deleted by the worker once
  older than 3 days** — long-lived presence history is aggregate-only.
- **`presence_daily`** — (day) unique, active_users int, wau int null, mau int null;
  the rolled-up daily distinct-active-user count behind the §14.5 chart, plus the
  rolling 7- and 30-day counts the daily snapshot writes once per closed day (§14.5).
  Carries **no user ids** and is retained indefinitely.
- **`rum_views`** — the §14.12 raw page views: id, received_at, day (UTC date),
  session_id (a random per-tab id, joined to nothing), route (template only),
  hard_load, lcp_ms, inp_ms, nav_ms, ttfb_ms, cls, api_ms (int[]), api_calls,
  api_errors, client_errors. **No user id, no FK.** Mutable working data, **deleted
  by the worker once older than 7 days**.
- **`rum_daily`** — (day, route) unique, with a `route = '*'` row per day for all
  routes: views, sessions, the p75 of each measure, api_calls, api_errors,
  client_errors (§14.12). The permanent, aggregate-only form of the above; recomputed
  hourly for the open 7-day window, retained indefinitely.
- **`rum_client_errors`** — fingerprint unique, message, source, frame, route,
  first_seen, last_seen, count — the §14.12 deduplicated browser errors. Mutable;
  deleted 90 days after `last_seen`.
- **`platform_settings`** (called `settings` elsewhere in this document) — key/value
  platform configuration (§14.3); also holds the
  `system_banner` singleton (§14.6), the `system_log_notify_at` watermark (§14.7), the
  `featured_limit` (§13.2, §14.3), the **`scim_last_request_at`** stamp (ISO UTC;
  written by the worker on accepted SCIM requests, at most once a minute — §14.10),
  and the §14.12 `rum_enabled` / `rum_sample_rate` pair.
- **`audit_log`** — append-only (§15): id, actor_user_id, action, target_type,
  target_id, before, after, created_at, plus the hash-chain columns **chain_seq**
  (bigint, unique where set), **prev_hash** and **row_hash** (hex SHA-256). All three
  are NULL on pre-chain rows and are set by the `audit_log_chain` trigger on every later
  insert.

Dropped from the legacy model (never used by any screen): `Portfolio`,
`expert_team`, `accessteam(s)`, the challenge-level free-text `Comments` column, the
`app_version` SharePoint list (superseded by web deployment).

Validation is enforced server-side (shared package), mirrored client-side for UX:
title required ≤ 120; description required ≤ 10 000; client_name required iff
impact = Client; impact area required and must be active at submission time; topics
optional, at most 3, each active when added (§34.3).

---

## §6 Submission

### §6.1 Challenge submission (any authenticated user)

Reached at **`/challenges/new`**, via the **Submit a Challenge** sidebar nav item
(§2.2, directly above **Challenges**) — shown to every authenticated user.

**Public form link.** While public submissions are **live** (§24.2 — the switch is on
*and* every precondition holds), the page header shows a small text link directly
below the subtitle, above the form card: *"or ask a customer to challenge us"*.
Clicking it copies `<PUBLIC_BASE_URL>/submit` to the clipboard and shows the standard
transient toast *"Public challenge URL copied"*; if the clipboard write fails, the toast
reads *"Couldn't copy — the address is <url>"* so it can be copied by hand. It is a
button styled as a link (keyboard-operable, no navigation) and is shown to **every**
authenticated user. The page learns the state from `GET /api/public-submissions/link`
(§24.9); while that is pending, fails, or returns `url: null`, the link is simply absent
— no placeholder, no layout shift above the form. It never affects the form itself.

Form: title, description, impact area (active areas), **topics** (optional, at most 3
active topics, §34.3 — absent while there are none), client name (only when
impact = Client; at most 200 characters, §2.4), namespace (memberships, archived ones excluded; default `global`), visibility (default
`org`), attachments (**staged inline via a `draftKey`**, §11 — picked, **dropped
anywhere on the page, or pasted**, §11 *Drop and paste*), **"Submit
anonymously"** checkbox (§9), **co-authors** (up to four colleagues from the eligible
people of the chosen namespace and visibility; never together with *Submit
anonymously*, §39.2, §39.3), and an optional **"How many people does this affect, you
included?"** (a whole number 1–1,000, after topics — the authors' estimate, §41.2).
While the innovation board has a member, a muted line above **Submit** says the board
can read the challenge before review (§45.7).

On submit: challenge created with status **`awaiting_triage`**, number allocated, any
files staged during the form **bound** to it in the same transaction (§11) — the create
is **rejected while any staged file is still scanning, infected, or unscannable** when a scanner is
available (§11 *Binding at submit* scan gate) — every author (the submitter and any
co-authors, §39) auto-follows it (§12.3), notifications fire (§12.1 event 1 — to the
namespace's admins and to the innovation board members who can see it, §45.5 — and event
21 to each co-author), audit entry.

**Duplicate warning.** The first **Submit** click runs a server-side similarity check
before anything is created: `POST /api/challenges/similar { title, description }`
ranks the caller's **visible** challenges — the same visibility predicate as search
(invariant 2), so another author's `awaiting_triage` item is a candidate only for a
caller who can already see it — an admin of its namespace or an innovation board member
(§45.3) — and never for anyone else (an
accepted gap: two people submitting the same idea in the same hour will not see each
other; the triage queue is where that surfaces) — with the §13.4 full-text index over
title + description, **excluding `rejected`, `withdrawn` and `duplicate`** (a
duplicate's original is itself a candidate, §42.5) and keeping `solved` (a
solved duplicate is the most useful hit), and returns at most **5** matches above a
minimum rank, each as number, title, status and the author **masked per §9**. With
matches, the form shows an advisory banner (*"These challenges look similar — is yours
one of them?"*) listing them as links, and the button flips to **Submit anyway**; the
next click submits. **Editing any field after the warning re-arms the check** — the
banner clears and the next click re-checks — so a changed challenge is never posted
on a stale acknowledgement. With no matches the first click submits directly. The
check and the create share one submission lock (§6.4). The
check is **advisory, always on, never a hard block**, and has no platform setting.
When the author submitted past a warning, the `challenge.created` audit payload
records `similarAcknowledged: [<numbers>]` (absent otherwise) — no new column. The
endpoint shares the search rate limit (§2.4). **Solutions get no duplicate check in v1.**
The banner also lets the author say a listed match **affects them too** instead of
submitting (§41.5); marking one changes nothing on the form and does not re-arm the
check.

### §6.2 Solution proposal (any user who can see the challenge)

Allowed **only while the challenge status is `valid`** (the UI hides/disables the
action otherwise; the API enforces it).

Form: description, cost vs benefits (optional), attachments (**staged inline via a
`draftKey`**, §11 — picked, dropped, or pasted, §11 *Drop and paste*), "Submit
anonymously", co-authors (up to four colleagues who can see the challenge; never
together with "Submit anonymously", §39.2, §39.3). Typing `@` in either text box
mentions a colleague who can see the challenge (§43.3). While the innovation board has a
member, a muted line above the submit button says the board can read the solution
before review (§45.7).

On submit: solution created with status **`proposed`**, number allocated, any files
staged during the form **bound** to it in the same transaction (§11) — the create is
**rejected while any staged file is still scanning, infected, or unscannable** when a scanner is
available (§11 *Binding at submit* scan gate) — every author (the proposer and any
co-authors, §39) auto-follows it, notifications fire (§12.1 event 2 — the innovation
board members who can see the challenge among its recipients, §45.5 — event 21 to
each co-author, and event 26 to each mentioned person who can already see the
solution — the others are told later, §43.4), audit entry. The form locks
while the request is in flight and closes only once the challenge has re-rendered
(§6.4).

There is no draft state for the solution itself; cancel discards (any files staged
via §11 are left to the 24-hour GC). Editing after submission: §10.1.

### §6.4 Submission lock

The three author submit paths **lock** while their request is in flight, so a slow
server never invites a second click, a half-edited resend or a stray Cancel:
the **challenge form** (§6.1), the **solution form** (§6.2), and the **Resubmit**
action (§10.1). Withdraw, edit, comment and admin controls are out of scope (their
existing `busy` disabling is unchanged).

- **What locks.** A **scrim** covers the form body: an overlay on the form card
  (`--surface` at ~60% opacity, `cursor: progress`, no new token) over contents made
  **`inert`** — no pointer, no focus, no typing, staged attachments included — with
  `aria-busy="true"` on the form. The **primary button** stays visible above the scrim,
  disabled, with the shared `.spinner` and the label **"Working…"** (replacing the
  per-form "Checking…"/"Submitting…" labels). A polite live region announces
  "Working…" once. The scrim appears immediately, with no delay and no animation.
  The handler is guarded too, not only the UI: a second `submit` event (e.g. Enter)
  while locked is a no-op.
- **Released on error.** Any failure (validation 400, the §11 scan gate, 429, network)
  lifts the lock: the scrim goes, every field is editable again with its values and
  staged files intact, and the server's message renders in the form's error line
  (`role="alert"`). Nothing is re-sent automatically.
- **Held on success.** The lock is **never released on success**, so no frame exists
  in which the form is both submitted and clickable:
  - *Challenge form* — held through `router.push` to the new `/challenges/:number`;
    the form unmounts while still locked.
  - *Solution form* — there is no navigation: the form stays locked until the parent
    challenge has been **re-read and re-rendered**, and then closes. Closing on success
    must wait for that refresh, not fire alongside it.
  - *Resubmit* — the lock covers the item's **author action bar** (Edit / Resubmit /
    Withdraw) and, if open, that item's inline edit form; the Resubmit button reads
    "Working…". On success the lock is held until the detail re-read has rendered.
    The item is then `in_review`, `canResubmit` is false, and the bar re-renders
    without it. On error it releases and the message shows through the page's
    existing notice. No separate resubmit form is introduced.
- **The duplicate check (§6.1) is part of the lock.** The first **Submit** click
  locks the form *before* `POST /api/challenges/similar`:
  - **matches** → the lock **releases**, and the advisory banner and **Submit anyway**
    appear. The author must be able to read, edit or proceed.
  - **no matches, or a failed check** (advisory, never blocking) → the lock is **held
    continuously** into the create call, with no release and re-lock flicker in between.
  - **Submit anyway** → locks again for the create. The "editing re-arms the check"
    rule is unaffected: edits are only possible while unlocked.
- **Not a lock:** the existing **"Waiting for attachments…"** state (an upload still
  scanning *before* submit) keeps the form editable and only disables the button,
  exactly as before. A lock never blocks leaving the page (no `beforeunload` prompt).
- One shared implementation (a small form-lock component/hook plus the
  `.form-lock-scrim` rule in `globals.css`, §2.2) serves all three surfaces.

---

## §7 Challenge lifecycle

### §7.1 Statuses

| Canonical | Display | Legacy name |
|---|---|---|
| `awaiting_triage` | Awaiting triage | genesis |
| `in_review` | In review | in review |
| `needs_improvement` | Needs improvement | need improvements |
| `meeting_scheduled` | Meeting with author | Meeting With Inventor |
| `valid` | Valid — open for solutions | valid |
| `solved` | Solved | solved |
| `rejected` | Rejected | reject |
| `withdrawn` | Withdrawn | — (new) |
| `duplicate` | Duplicate | — (new, §42) |

### §7.2 Enforced state machine (committee & assignee)

```
awaiting_triage → in_review | rejected | duplicate
in_review       → valid | needs_improvement | meeting_scheduled | rejected | duplicate
meeting_scheduled → in_review | valid | needs_improvement | rejected | duplicate
needs_improvement → in_review           (author resubmit §10.1, or committee/assignee)
valid           → solved                (automatic §8.3; manual only via admin override)
solved, rejected, withdrawn, duplicate = terminal  (exit only via admin override)
```

**`duplicate` is reached only through Mark as duplicate** (§42.3), which picks the
original and checks its own conditions — never through the transition endpoint, the
dropdowns or the bulk status set (§42.2). Its arrows above are the enforced ones;
admins mark from `needs_improvement` and `valid` as well, as their override. Any
transition out of `duplicate` clears the link (§42.7).

Namespace/platform admins may set any status at any time (invariant 6); every
transition is audited with actor and `from → to`, and override transitions are
flagged as such in the audit entry. The one exit from a terminal status that no actor
requests directly is `solved → valid`, applied when the challenge's `implemented`
solution is deleted (§10.3) — audited as an override transition with the deleting
platform admin as actor. A transition out of `valid`/`solved` (other than between
those two) clears any Home pin (§13.2), and the first transition into `valid` stamps
`first_valid_at` (§5, §12.4). Entering `solved` sets `resolved_at`; **any** transition
out of `solved` — the §10.3 revert or an admin override — clears it.

Triage (leaving `awaiting_triage`) and assignment are namespace-admin actions;
committee members operate from `in_review` onward.

*Enforcement (who may traverse which arrow):*
- **Namespace/platform admins** free-set any status (invariant 6), audited
  `override: true` — unconstrained by the graph.
- **Committee members** of the challenge's namespace, and the challenge's
  **assignee**, may traverse the arrows above **from `in_review` onward** — i.e.
  legal transitions whose *source* is `in_review`, `meeting_scheduled`, or
  `needs_improvement`. They may NOT leave `awaiting_triage` (triage is a
  namespace-admin action), set `valid → solved` (automatic/admin-override only), or
  exit a terminal status. Enforced transitions are audited `override: false`.
- **Not on their own challenge.** A committee member may traverse no arrow on a
  challenge they are an author of — a member of its team, a solo author included
  (§39.5) — and is refused (403, *"You can't review an item you're an author of."*).
  The bar removes only the committee basis: an author who is also the challenge's
  **assignee** keeps the assignee's transitions, and an admin keeps the override.
- Any other actor is refused (403). A committee/assignee request for a target that
  is not a legal arrow from the current status is refused (422, illegal transition).

The enforced and override controls both live on the §13.1 challenge detail page:
admins get the free-set dropdown (all statuses); committee members and the assignee
get a control offering **only the legal next statuses** for the current one, hidden
when there is no legal move. The transition endpoint is shared
(`PATCH /api/challenges/:number`); the mode (enforced vs override) is derived from
the actor's role, not a request field. A real transition fires the same §12.1
notifications regardless of mode.

### §7.3 Assignment

A namespace admin assigns an active user as the challenge's **assignee** (searchable
directory of active users). The assignee must be able to **see** the challenge under
§4.3 — the same visibility gate as the §3 erasure hand-over: a `namespace`-visible
challenge can go only to a member of its namespace or a platform admin, and an
`awaiting_triage` one only to a namespace or platform admin of its namespace. The gate
applies **at assignment time only**:
- the per-challenge pickers — the detail-page control and the §14.1 per-row assign
  field — search `GET /api/users?q=&challenge=<number>`, which returns only users who
  can see that challenge;
- the assign API (single and §14.1 bulk) refuses anyone else — the single-item
  endpoint with **422**, bulk assign with a per-item `assignee_cannot_see` outcome
  while the rest of the selection proceeds;
- the filter-by-assignee and bulk-assign search pickers (§14.1) span many challenges
  and are **not** filtered;
- an existing assignee who later **loses** visibility (a namespace-membership change,
  a visibility change to `namespace`) keeps the assignment — there is no automatic
  unassign and no assignee carve-out in §4.3, so they cannot open it — until an admin
  reassigns it.

**`people` challenges (§4.3)** relax the gate instead of refusing. Past
`awaiting_triage`, the per-challenge pickers list **every active user**, and assigning
someone who cannot yet see the challenge **adds them to its access list** in the same
transaction, audited as `challenge.access_changed` with `via: "assignment"` (§15). The
entry is stamped as notified, because event 7 already tells them (no event 15, no
auto-follow). Unassigning or reassigning does **not** remove the entry; an admin
removes it explicitly. While the challenge is `awaiting_triage` the ordinary gate
applies: only a namespace or platform admin of its namespace. Bulk assign (§14.1)
applies the same rule per item.

Assignment/unassignment is audited and notifies the assignee (§12.1 event 7 — fixing the legacy bug where the
notification went to the assigning admin with a `[TEST]` subject); a **reassignment**
notifies both people — the new assignee that they were assigned and the previous one
that they were unassigned. Assignment is possible from `awaiting_triage` onward and is
blocked on terminal statuses. The assignee gains the per-challenge powers in §4.2. The
detail-page control both **assigns** and **unassigns** (an "Unassign" action beside
the current assignee); the §14.1 triage queue offers the same through its inline field.

**Search-result presentation.** The assignee search input opens a popover listing
matching active users. Each result row is a single control laid out as: the user's
**avatar bubble** (§13.6, small) on the left, then a stacked text column — display
name on the first line and the dimmed e-mail on the second. Both lines are
constrained to the row width and **truncate with an ellipsis** when too long (the
untruncated name/e-mail is exposed via the row's native `title` tooltip), so no text
ever spills outside the popover. The popover itself adopts the app's standard
popover-menu chrome (soft shadow, inner padding, rounded per-row hover — the same
look as the account menu), and its width is bounded. This directory lists real active
users only — never anonymous authors — so the avatar is always the user's real photo
or initials bubble; there is no anonymity path here. The **identical** result-row
presentation is used by every assignee-search control in the app: the challenge-detail
assignment control (this section) and the triage queue's filter-by-assignee,
bulk-assign, and per-row assign controls (§14.1). The search payload is unchanged
(`id`, `displayName`, `email`), as is who may assign and when.

---

## §8 Solution lifecycle

### §8.1 Statuses

| Canonical | Display | Legacy name |
|---|---|---|
| `proposed` | Proposed | suggest a solution |
| `in_review` | In review | in review |
| `needs_improvement` | Needs improvement | need improvements |
| `valid` | Valid | valid |
| `accepted_internally` | Accepted internally | accepted internally |
| `waiting_for_resources` | Waiting for resources | waiting for resources |
| `in_implementation` | In implementation | in implementation |
| `external_acceptance` | External acceptance | external acceptance |
| `implemented` | Implemented | solution implemented |
| `rejected` | Rejected | rejected |
| `not_selected` | Not selected | — (new, §8.3) |
| `withdrawn` | Withdrawn | — (new) |

### §8.2 Enforced state machine (committee & assignee)

```
proposed            → in_review | rejected
in_review           → valid | needs_improvement | rejected
needs_improvement   → in_review        (author resubmit §10.1, or committee/assignee)
valid               → accepted_internally            (single-winner gate §8.3)
accepted_internally → waiting_for_resources | rejected
waiting_for_resources → in_implementation | rejected
in_implementation   → external_acceptance | implemented | rejected
external_acceptance → implemented | rejected
implemented, rejected, not_selected, withdrawn = terminal (admin override only)
```

Admin free-set and audit rules identical to §7.2.

*Enforcement:* mirrors §7.2 — admins free-set any status (`override: true`);
committee members of the challenge's namespace and the challenge's assignee traverse
the arrows above (`override: false`); anyone else is refused. The §7.2 bar applies to
the solution itself: a committee member moves no solution they are an author of
(§39.5), while being on the parent challenge's team does not bar them from its
solutions. **Unlike challenges,
there is no admin-only "triage" step for solutions:** committee/assignee may take
`proposed → in_review | rejected` directly. Terminal statuses
(`implemented`/`rejected`/`not_selected`/`withdrawn`) are exited by admin override
only. The §8.3 single-winner gate and the `implemented` auto-close cascade apply to
**enforced and override transitions alike** (a solution cannot enter
`accepted_internally` or a later status while a sibling holds one; `→ implemented`
solves the challenge and closes siblings as `not_selected`). Controls live on the §13.1
detail page per solution and, for a solution at or past `accepted_internally`, on its
card on the implementation board (§46), which offers a subset of the same moves to the
same people and adds no power of its own; the endpoint is shared
(`PATCH /api/solutions/:number`) and judges every request by the rules above, whichever
surface sent it. The request may carry `baseStatus` and `baseChallengeStatus` — the two
statuses the mover's page showed — and is then refused (**409**) when either is no
longer current (§46.8). Every
status change of a solution, by any path, also runs the §43.4 check, which tells the
people its text mentions once they can see it.

### §8.3 Single accepted solution & auto-close

- **Gate:** a solution cannot enter `accepted_internally` or any later status
  (`waiting_for_resources`, `in_implementation`, `external_acceptance`, `implemented`)
  while another solution of the same challenge — one in the trash included (§10.4) —
  holds one of them (invariant 7). The enforced graph reaches these statuses only
  through `valid → accepted_internally`; an admin override that skips that arrow is
  refused the same way (**409**). A unique index holds the rule in the database, so no
  path and no race can break it, and a challenge never has more than one card on the
  implementation board (§46.2).
- **On `implemented`:** in one transaction —
  1. the solution becomes `implemented` (terminal);
  2. the parent challenge automatically becomes **`solved`** (`resolved_at` set);
  3. every other non-terminal solution of the challenge becomes **`not_selected`**
     (terminal; distinct from `rejected` — no stigma, excluded from "rejected"
     metrics);
  4. notifications fire — §12.1 event 3 for the implemented solution, as for any status
     change, and event 8 for the auto-close; the challenge's move to `solved` and the
     siblings' moves to `not_selected` send no event 3 of their own — and every change
     is audited: the challenge's `solved` row and each sibling's `not_selected` row are
     ordinary `status_changed` rows carrying `before.status`, `after.status`, `override`
     and `trigger: "auto_close"`, with the implementing actor as actor. `override`
     **inherits the mode of the triggering transition**: the cascade rows are part of
     the actor's one action, so an admin override that set `implemented` writes them
     with `override: true`, and an enforced move with `override: false`.
- A `solved` challenge accepts no new solutions, and comments stay open.
- **Likes freeze while the challenge is closed** — status `solved`, `rejected`,
  `withdrawn` or `duplicate` (§42). Nobody can like or unlike the challenge **or any of its solutions**;
  existing counts stay displayed, the like buttons render disabled with the tooltip
  *"Likes are closed for this challenge"*, and the API refuses a toggle (like or
  unlike) with **409** and a message that names no particular status. The challenge
  detail payload carries a **`likesFrozen`** flag, which drives both the challenge's
  and its solutions' buttons. If an admin moves the challenge back to an open status,
  likes reopen.
- **If the `implemented` solution is later deleted** by a platform admin (§10.3), the
  auto-close is *not* replayed in reverse: the challenge reverts `solved → valid` with
  `resolved_at` cleared, while siblings closed as `not_selected` stay closed. The
  single-winner slot is free again for a new proposal; the challenge reopens with its
  existing solutions terminal.
- **If an admin moves the `implemented` solution to another status** (an override,
  §8.2), nothing is replayed in reverse either: the challenge stays `solved` with its
  `resolved_at`, and siblings closed as `not_selected` stay closed. Only the solution
  moves.
- **Implementing under a challenge that is already `solved`** — moving such a solution
  back to `implemented`, or implementing one that was still in progress when an admin
  set its challenge to `solved` (§46.2) — runs the steps above again. Any sibling
  reopened in between is closed, events 3 and 8 are sent again and `solution.implemented`
  is posted again (§12.4). The challenge does not enter `solved`, so `challenge.solved`
  is not posted, `resolved_at` is kept, an outside submitter's outcome mail is not sent
  a second time (§24.7) and no points are awarded again (§23.2). Step 2 still writes the
  challenge's `status_changed` row, here `solved → solved` with `trigger:
  "auto_close"`, and refreshes the challenge's `status_changed_at`.

---

## §9 Anonymity

- Challenges and solutions can be submitted anonymously. **The true author is always
  stored**; the flag controls exposure only.
- **Masking is total by default** (invariant 3): every list, card, detail page,
  search result, leaderboard, KPI, CSV export, e-mail, in-app notification, and
  outbound webhook (§12.4, which carries no person field at all) shows
  **"Anonymous"** with a neutral avatar — for all users **including admins and
  committee**. The neutral avatar is a **generic anonymous bubble** (§13.6): no
  photo, no initials, no per-user color — any of those would fingerprint the author.
- **Reveal:** namespace admins (own namespace) and platform admins can execute a
  per-item **"Reveal author"** action. The reveal is **transient** (shown in the UI
  for that admin, not persisted as unmasked) and **every execution is audited**
  (who revealed whom, on which item, when). The reveal dialog shows the author's
  real avatar bubble (§3.1) alongside the revealed name, transiently. Committee
  members and assignees cannot reveal.
- **Self-reveal:** the author can remove their own anonymity at any time (one-way);
  audited.
- Notifications must be anonymity-safe: mails/inbox items about an anonymous item
  never contain the author's identity. The anonymous author still receives their own
  notifications normally.
- **Comments and likes are never anonymous** — they always show the real user,
  **including the real avatar bubble** (even in comment threads on anonymous items,
  and even for the anonymous author's own comments). The UI warns an author before
  they comment on their own anonymous item ("commenting will not reveal you as the
  author, but your comment shows your name").
- **No co-authors on an anonymous item** (§39.3): an anonymous challenge or solution
  always has exactly one author. The author self-reveals before anyone can join it, so
  masking only ever hides one person.
- **Mentions on an anonymous solution** (§43) are allowed, and their notice names no
  sender: *"You were mentioned in SOL-34 …"*. The mentions are in the text the author
  chose to write, and the form warns that they can hint at who wrote it (§43.3, §43.6).
- **Leaderboard exclusion:** contributions made anonymously do not count toward any
  leaderboard (challenges submitted, solutions proposed/implemented, likes received
  on anonymous items). After self-reveal, they count.
- **Gamification exclusion:** the same holds for §23 points, levels and badges — no
  award exists for an anonymous item's author, and a self-reveal replays the item's
  awards in its own transaction (§23.2).

*Implementation note:* the §13.1 Challenges page ships full masking — anonymous items
always show "Anonymous" to every viewer, no exceptions. Both the audited admin
**reveal** (transient, reveal-to-you-only) and author **self-reveal** (one-way) live on
the challenge detail page — for the challenge **and for each listed solution**. The
admin reveal opens a **modal dialog** (one for challenges and solutions alike): an
eyebrow naming the item (*"Author of CH-12"* / *"Author of SOL-7"*), the author's
**large** avatar bubble (§13.6), their name and e-mail, a *"Revealed to you only"*
pill and a note that everyone else still sees the item as anonymous and that the
reveal was recorded in the audit log. Closing it (Close, Escape, or a backdrop click)
drops the identity from the page state; nothing else on the page changes. A
self-reveal and its audit row commit in **one transaction**.

**Survey responses are a different kind of anonymous.** Everything above is
*masking*: the true author is stored and the API hides it until an audited reveal. A
§13.10 feedback-survey response is anonymous by **non-storage** — it is written with no
user reference at all — so there is no identity behind it, nothing to reveal, and the
reveal actions never apply to it.

---

## §10 Editing, withdrawal, deletion

### §10.1 Challenges & solutions

Throughout §10.1, *the author* means **each member** of the item's co-author team
(§39.5), every one with the same rights. Every edit also carries the `baseEditedAt`
check, which refuses a save made from a stale copy (§39.5).

- **Author edit windows:** a challenge is editable by its **author** while
  `awaiting_triage`; a solution while `proposed`. The **`needs_improvement`** status
  re-unlocks editing for the author on either entity. Editing is **author-only** —
  admins moderate via status override + comment deletion, not content edits.
  - **Editable fields** — challenge: title, description, impact area (the §5
    Client↔client-name pairing is re-validated), topics (§34.3), the authors' estimate
    of how many people it affects (§41.2); solution: description,
    cost vs benefits. (Namespace and platform admins may also change a challenge's
    topics at any time; that is curation, not a content edit, §34.3.) **Not** editable here: `visibility` (namespace/platform-admin only,
    §4.3), anonymity (removed only via one-way self-reveal, §9), and namespace.
  - Every edit stamps `edited_at` and writes an audit row carrying a **field-level
    diff** (only the changed fields, before → after). Edits fire no notification, with
    one exception: a person newly mentioned in a solution's text is told once they can
    see it (§43.4).
  - Endpoints: `PUT /api/challenges/:number` · `PUT /api/solutions/:number`.
- **Resubmit:** while `needs_improvement`, the author's explicit **"Resubmit"**
  action moves the item to `in_review` and notifies the reviewers (§12.1 event 9).
  Author-only; refused from any other status. The action locks the item's author
  controls while in flight (§6.4). Audited as a `status_changed` row with
  `override:false` and `trigger:"author_resubmit"`. Endpoints:
  `POST /api/challenges/:number/resubmit` and the solution twin.
- **Withdraw:** the author may withdraw their own challenge or solution from any
  **non-terminal** status → `withdrawn` (terminal, soft; content hidden per §4.3).
  Author-only (admins still reach `withdrawn` via their free-set override). Audited as
  a `status_changed` row with `trigger:"author_withdrawn"`; the assignee and existing
  followers are notified (§12.1 event 10). Because a withdrawn item is hidden (§4.3),
  these recipients are delivered directly rather than re-filtered by the item's
  now-restricted visibility — they already had access as followers/assignee, so this
  leaks nothing.
- The §13.1 detail page shows the author an **Edit** form (pre-filled, within the
  edit window), a **Resubmit** button (while `needs_improvement`), and a **Withdraw**
  button (any non-terminal); the detail response carries `canEdit`/`canResubmit`/
  `canWithdraw` so each control renders only when permitted.
- **Authors never delete.** An author's only removal path is **Withdraw** (above) —
  soft and terminal. Permanent removal does exist, but it is a **platform-admin-only**
  action with its own rules (§10.3). Routine cleanup of spam remains admin override to
  `rejected`/`withdrawn` + comment-delete as needed; personal-data erasure remains the
  GDPR scrub (§3).

### §10.2 Comments

- **Text.** A comment is a short piece of Markdown: it keeps its line breaks, renders a
  chat-sized set of formatting, links its web addresses and can mention colleagues who
  can read the thread. It is written in a multi-line box with *Markdown* and *Preview*
  tabs (§44).
- Owner may **edit or delete** their comment within **15 minutes** of posting
  (`edited_at` stamped; delete is soft).
- Namespace/platform admins may soft-delete any comment at any time (audited);
  deleted comments render as "Comment removed by a moderator", preserving thread
  continuity.
- Comment deletion is **soft in every standalone path** — no control anywhere
  hard-deletes a single comment. Comment rows disappear only as part of the §10.3
  parent-delete cascade.
- **Closed on a duplicate.** A challenge in `duplicate` (§42) takes no new comment or
  reply, on itself or on any of its solutions (**409**); the composer and the **Reply**
  actions give way to a notice pointing to the original (§42.5). Existing comments stay
  readable, and the owner's 15-minute edit and delete and the moderators' delete still
  work. Every other status, terminal or not, keeps comments open.

#### Replies (one level)

A comment can answer another comment. Threads are **one level deep**: a reply always
hangs under a **top-level** comment, never under another reply.

- **Data.** A reply stores `thread_root_id` (its top-level comment) and `reply_to_id`
  (the comment it answers — the root itself, or another reply in the same thread).
  Both are null on a top-level comment. Replying to a reply files the new reply under
  the **same root**, with `reply_to_id` pointing at the reply it answers. Every comment
  that existed before this ships is top-level.
- **Create.** `POST` a comment with an optional `replyTo: <comment id>`. The server
  resolves the root, and rejects the reply with **422** when the target is on a
  different parent item, is soft-deleted, or does not exist. A target the caller can't
  see is **404**, as today (the parent's visibility decides). The comment rate limit
  (§2.4), the 5 000-character body limit, and the 15-minute edit and delete window
  apply to replies exactly as to top-level comments. A reply cannot be moved to
  another thread, and editing never changes `replyTo`.
- **Rendering.** Top-level comments stay in chronological order (oldest first, as
  today). Each one's replies follow it, indented one step, also oldest first. A thread
  with more than **3** replies shows the first 3 and a **"Show N more replies"** button
  that expands the rest in place. A reply whose `reply_to_id` is another reply carries
  a small muted **"↪ replying to <name>"** line above its body, which scrolls to and
  briefly highlights the comment it answers. Comments carry no anonymity option (§9), so
  naming the person replied to is safe. Every comment has a **Reply** action, shown
  to anyone who may comment on the item. It opens a composer directly under that
  thread and puts focus in it. On a phone the indent shrinks to a thin left rule, so
  replies never lose width.
- **Deleted comments.** A soft-deleted top-level comment that has replies still
  renders its usual placeholder (*"Comment removed by a moderator"*, neutral bubble),
  and its replies stay underneath. A soft-deleted reply renders the same placeholder in
  its place. Neither can be replied to. A reply that answered a since-deleted comment
  shows *"↪ replying to a removed comment"*, never the deleted author's name.
- **Notifications.** A reply is a comment: it fires §12.1 event 6 to the same
  recipients, under the same preference and coalescing rules. The author of the
  comment being answered is always among the recipients, through the "other
  commenters" route, unless they wrote the reply themselves. The coalesced row's
  payload also counts **`repliesToYou`**: the number of the coalesced comments that
  answer one of the recipient's own comments. The copy adds it when it is non-zero:
  *"3 new comments on CH-412, 1 reply to you — latest by Alice"*. A row opened by a single
  reply to the recipient reads *"New reply to you on CH-412 — by Alice"*. A person the
  comment **mentions** is told by event 27 instead, and is left out of event 6 for that
  comment (§44.6).
- **Discussion summary.** The §22.13 summary reads the comments in thread order and
  marks each reply as one, so the model sees who answered whom.
- **Audit.** `comment.posted` gains `replyTo` (the comment id answered), absent on a
  top-level comment.
- **Tests.** Unit: root resolution (reply to a root, reply to a reply), the
  validation errors, the `repliesToYou` count and the copy. Integration: create a
  reply, refuse one across parents, to a deleted comment, or to an invisible item
  (404), and check the coalesced row. E2e: reply, reply to a reply, the "Show N more
  replies" expansion.

### §10.3 Admin delete (platform admin)

A **platform admin** — and nobody else — may **permanently delete** a challenge or a
solution. This is a **hard delete**: the row is physically removed together with every
child row, and the object-store objects behind it are purged. It is **not** reversible —
no restore, no tombstone; the item ceases to exist. It
exists for the one case the soft paths cannot serve — content that must actually be gone
(confidential material posted by mistake, a legal takedown) — and not for routine
cleanup, which stays with admin override to `rejected`/`withdrawn` (§7.2, §8.2) plus
comment deletion (§10.2).

**Trash first, purge later.** The danger zone's ordinary action is **Move to trash**
(§10.4), which hides the item at once and can be undone for **30 days**. The hard delete
this section describes is the **purge**. It runs in exactly three ways: automatically
when a trashed item's 30 days are up, when a platform admin chooses **Delete
permanently** on an item in the trash, or **at once** through **Delete permanently** in
the danger zone, for content that must not wait out the window. Every rule below (who,
cascade, object-store purge, parent effects, no notifications, audit) is the purge's,
whichever way it runs.

**Who.** Platform admins only. Namespace admins do **not** get delete inside their
namespaces, committee members and assignees never do, and an author's only removal path
remains Withdraw (§10.1). Delete is deliberately the one moderation power that is not
delegated per namespace (contrast §14.2).

**When.** Deletable from **any** status, terminal or not — including `solved`,
`implemented`, `rejected`, and `withdrawn`. There is no status gate.

**Cascade.** Deleting a **challenge** removes, in **one transaction**: the challenge
row; **all** of its solutions regardless of status; every comment, like, and follow on
the challenge and on those solutions; every `attachments` row of the challenge and of
those solutions — tombstones included; and every `notifications` inbox row and unsent
`notification_outbox` row targeting any of them; every `webhook_deliveries` row
(§12.4) targeting any of them; every §22 `ai_results` row (triage notes, discussion
summaries) of any of them; the challenge's §34 `challenge_topics` and
`topic_notices` rows; its §41 `challenge_affected` rows; its §40 `challenge_invitations` and
`challenge_invitation_dismissals` rows (deleting a solution instead nulls the
`paid_off_solution_id` that points at it, §40.8); the §43 `solution_mentions` rows
of every solution that goes; and the §44 `comment_mentions` rows of every comment that
goes. Before the row goes, if the challenge was featured, the
same transaction writes `challenge.unfeatured` (`trigger: "deleted"`, §13.2). Deleting
a **solution** removes the same subtree rooted at that solution and leaves the parent
challenge standing. Any
in-flight chunked-upload session (`attachment_uploads`, §11) for the deleted subtree is
aborted and dropped. The transaction is all-or-nothing: a failure anywhere leaves the
item exactly as it was. "Unsent" means every outbox row not yet `sent` — `pending`, and
`failed` rows still eligible for retry — so no e-mail about the deleted item can go out
afterwards. Notification rows are matched by the **target they carry** (entity type +
id in the payload), not by their link text; every notification payload about a
challenge or solution carries that target.

**Object-store purge.** Once the transaction commits, the MinIO objects of every deleted
attachment are purged — `clean`, `pending`, and author-removed rows alike (an `infected`
row's object was already purged at scan time) — and the parts of any aborted multipart
session are freed. A ClamAV verdict arriving for a row that no longer exists **no-ops**
rather than erroring (the verdict handler is shared, §11).

**Effect on the parent when a solution is deleted.**
- If the deleted solution was **`implemented`** *and* its challenge is currently
  **`solved`**, the challenge reverts to **`valid`** and `resolved_at` is cleared, in the
  same transaction. If an admin has since moved the challenge elsewhere (say to
  `rejected`), its status is left alone — nothing is force-set.
- Siblings closed as `not_selected` by the §8.3 auto-close **stay** `not_selected`. The
  challenge reopens with its existing solutions terminal, and the single-winner slot
  (invariant 7) is free for a new proposal.
- Deleting a solution at any **pre-`implemented`** advanced status
  (`accepted_internally`, `waiting_for_resources`, `in_implementation`,
  `external_acceptance`) changes **nothing** on the challenge — it was still `valid` —
  and simply frees the single-winner slot.
- Nothing else about the parent changes, in any case, beyond the cascade itself.
- The revert is written as a `status_changed` audit row inside the same transaction,
  `override: true`, `trigger: "solution_deleted"`, actor = the deleting admin.

**Effect on duplicates when a challenge is deleted.** Challenges marked as duplicates of
the deleted one (§42) are not part of its subtree. They stay `duplicate` and their link
becomes null (`ON DELETE SET NULL`); the confirm dialog says how many there are, the
audit row lists them as `duplicatesUnlinked`, and each of their outside submissions
without an outcome starts its erasure clock (§42.7).

**Notifications: none.** A delete fires no e-mail and no in-app item — not to the
author, not to the assignee, not to followers, not to other admins (§12.1) — and no
channel webhook post (§12.4). The audit
row is the only record. Inbox items for the deleted subtree are removed by the cascade,
so no notification survives pointing at a dead entity.

**Derived state.** Because the rows are gone, the item disappears everywhere by
construction: lists, search vectors, solution and like counts, KPIs, dashboard
spotlights, the Home featured section (§13.2), the implementation board (§46), the
triage queue and its attention badge (§14.4), CSV exports. **Leaderboards recompute
without it** — deleting an implemented solution retroactively removes its author's
credit and can change historical ranks (§13.3). That is accepted.

**Audit.** The delete writes `challenge.deleted` / `solution.deleted` carrying: the
number, entity type, author id, status at deletion, namespace, the per-type counts of
cascaded child rows (including `webhookDeliveries`), and the **mandatory reason** the
admin supplied (free text, required, ≤ 500 chars), plus **`trigger`** — `manual` (Delete
permanently, from the danger zone or the trash) or `retention` (the automatic purge at
the end of the trash window, §10.4, written with the system as actor and the reason
given when the item was trashed) — and **`trashedAt`** when the item was in the trash. It carries **no content** — no title, no description, no client
name, no comment bodies, no attachment filenames. That omission is deliberate: the
action exists to destroy sensitive content, and `audit_log` is exempt from GDPR erasure
(§3, §15), so a content snapshot there would defeat the purpose. Audit rows written
*before* the delete are untouched — `audit_log` is append-only (invariant 5) and its
`target_id` carries no foreign key — and the §15 audit browser renders a target that no
longer resolves as plain text rather than a link.

**Surface.** A **danger zone** on the §13.1 detail page, rendered only for platform
admins — one for the challenge, one per listed solution. It holds two actions:
**Move to trash** (the primary one, §10.4) and **Delete permanently**. The **Delete
permanently** confirm dialog requires the
admin to **type the item's number back** (`CH-42` / `SOL-17`) to enable the button and
to enter the reason; it states plainly that the item, its solutions, comments, and files
are removed permanently, skip the trash, and cannot be restored. The same dialog
guards **Delete permanently** on the trash page (§10.4). This mirrors the deliberate friction of
the §14.3 impact-area delete. There is **no bulk delete** — the §14.1 triage queue keeps
bulk assign and bulk status only.

**API.** `DELETE /api/challenges/:number` and `DELETE /api/solutions/:number` (§16),
each taking the reason in the request body and refusing a missing or blank one (422).
The detail response carries **`canDelete`** beside `canEdit`/`canResubmit`/`canWithdraw`
so the control renders only where permitted. A caller who is not a platform admin — and
any caller asking about an item they cannot see — gets **404, not 403**, so the endpoint
cannot be used as an existence oracle (invariant 2). That check runs **first**: the
reason is validated (422) only for a platform admin who can see the item. Anonymity is
unaffected: the audit row records the real author of an anonymous item (audit
legitimately retains PII, §15) while no listing or admin screen surfaces that identity
outside the audited reveal path (invariant 3).

**Database.** A migration grants the app role **DELETE** on `challenges`, `solutions`,
`comments`, `attachments`, `notifications`, and `notification_outbox` (`likes` and
`follows` already have it; `audit_log` never will). Those grants exist to serve this
cascade and nothing else — **no other code path may hard-delete these rows**, and the
soft-delete rules of §10.2 and §11 remain in force everywhere else. The cascade also
removes `webhook_deliveries` rows (§12.4); that table holds DELETE for its own 30-day
trim too, so it is not cascade-only.

**Out of scope.** The GDPR "Delete user info" action (§3) gains no "and delete all their
challenges and solutions" option; it continues to de-identify. `audit_log` rows are
never deleted, by anyone, for any reason (invariant 5).

### §10.4 Trash & restore (platform admin)

A deleted challenge or solution goes to a **trash** first, where it waits **30 days**
before it is purged for good (§10.3). In that time a platform admin can **restore** it
exactly as it was. It is a safety net against a mistaken delete, not an archive: a
trashed item is gone for everyone else from the moment it is trashed.

- **Who.** Platform admins only, for trashing, restoring and purging alike — the same
  people as the §10.3 delete. Namespace admins, committee members, assignees and authors
  never see the trash and have no control over it.
- **Move to trash.** The danger zone's primary action (§10.3). The confirm dialog asks
  for the **reason** (required, ≤ 500 characters — the same reason the eventual purge
  records) and states that the item, its solutions, comments and files are hidden at
  once and will be deleted permanently after 30 days unless restored. It does not ask
  for the number to be typed back; that friction belongs to the irreversible action.
  Trashing sets `trashed_at`, `trashed_by` and `trash_reason` on the item's own row
  **only**. Nothing else is copied, moved or deleted: comments, likes, follows,
  attachments (and their stored objects), assignments, inbox rows and gamification
  awards all stay where they are, hidden through the item. Trashing is allowed from any
  status, like the delete.
- **What "trashed" hides.** A trashed challenge, and every solution under it, drops out
  of **everything** exactly as a deleted one would (§10.3 *Derived state*): lists,
  search, the duplicate check (§6.1), counts, KPIs, spotlights, the Home featured
  section, the implementation board (§46 — for platform admins too), leaderboards,
  profiles, the triage queue and its attention badge, CSV exports, the hover card, AI
  tasks. A trashed solution drops out the same way, and
  its challenge stays. The rule lives in the **shared visibility predicate** (§4.3),
  not in each query, so a new surface cannot forget it. A request about a trashed item
  answers **404** to everyone except a platform admin (below). That is the same answer
  as for an item that never existed (invariant 2).
- **Side effects at trash time,** in the same transaction as the flag:
  - A featured challenge is unfeatured, `challenge.unfeatured` with
    `trigger: "trashed"` (§13.2). Restore does **not** re-feature it.
  - Every **unsent** `notification_outbox` row and every undelivered
    `webhook_deliveries` row about the trashed subtree is removed, so no e-mail or
    channel post about it goes out. They are not recreated on restore.
  - Inbox rows about the subtree are **kept but hidden**: the inbox list and the unread
    count skip them while the item is trashed, and they come back on restore.
  - Any in-flight chunked-upload session for the subtree is aborted (§11).
  - **No parent effect.** Trashing an `implemented` solution does **not** revert its
    `solved` challenge, and a trashed solution past `valid` still **holds the
    single-winner slot** (invariant 7 counts trashed rows). The §10.3 revert happens
    only if the solution is actually purged. This is what makes every restore safe.
  - **No notification** to anyone, like the delete (§12.1).
- **Nested trash.** A solution may be trashed on its own, and its challenge trashed
  later, or the other way round. Restoring a challenge brings back every solution that
  was **not** individually trashed. A solution trashed on its own stays in the trash
  with its own clock. A solution cannot be restored while its challenge is in the
  trash (**409** — *"Restore the challenge first."*). Purging a challenge purges every
  solution under it, trashed or not.
- **Restore.** Clears the three columns. The item reappears everywhere with the
  status, assignee, visibility, number, comments, likes, follows and files it had. The
  status is not changed and no transition is written. There is no notification, and
  `updated_at` and `edited_at` are not bumped. If the namespace was archived in the
  meantime, the item returns into the archived namespace like any other item there.
- **The trash page — `/admin/trash`.** A platform-admin card on the Administration
  console (§14) opens it, with the §14 breadcrumb. It shows one table of every trashed
  challenge and solution, newest first: number, type, title, namespace, author (masked
  per §9 — the trash is not a reveal path), trashed by, trashed at, reason, and
  **purges on** (`trashed_at + 30 days`, shown as a date). It has a free-text filter on
  number and title. Each row offers **Restore** (a single confirm) and **Delete
  permanently** (the §10.3 dialog). A solution row whose challenge is also trashed
  shows its Restore disabled, with the 409 reason as a tooltip. An empty trash shows
  *"The trash is empty."* No bulk actions.
- **Trashed detail view.** A platform admin who opens a trashed item's link, from the
  trash page or an old link, sees the normal detail page **read-only**, under a
  banner: *"This challenge is in the trash. It will be deleted permanently on
  <date>."* with **Restore** and **Delete permanently** buttons. Every other control
  (edit, status, assign, comment, like, follow, upload, feature, AI) is absent, and
  the API refuses the matching writes with **409**. Attachments of a trashed item can
  still be downloaded by that platform admin through the gateway (§11), so a mistaken
  trash can be checked before restoring. Opening the view does not stamp any
  "seen" marker.
- **Automatic purge.** A daily worker job purges every item whose `trashed_at` is more
  than 30 days ago, oldest first, each in its own §10.3 transaction. A failure leaves
  that item trashed for the next run and is recorded in the system log (§14.7).
  The audit row is `challenge.deleted` / `solution.deleted` with `trigger: "retention"`
  (§10.3).
- **API.** `POST /api/challenges/:number/trash` and `POST /api/solutions/:number/trash`
  `{ reason }`; `POST …/restore`; `GET /api/admin/trash`. The existing `DELETE`
  routes (§10.3) remain the permanent delete, from the danger zone and from the trash.
  All are platform admin only, with **404 (not 403)** to anyone else, checked first, as
  for the delete. Trashing an item already in the trash, or restoring one that is not
  in it, is **409**. The detail payload gains `trashed: { at, by, reason, purgesOn } |
  null`, sent only to platform admins, and `canTrash` beside `canDelete`.
- **Audit.** `challenge.trashed` / `solution.trashed` (number, namespace, status, reason)
  and `challenge.restored` / `solution.restored` (number, namespace, days spent in the
  trash). Like the delete, they carry **no content**.
- **Database.** The migration adds the three columns, a partial index on
  `trashed_at IS NOT NULL` for the trash page and the purge job, and grants nothing new:
  trash and restore are UPDATEs, and the purge reuses the §10.3 DELETE grants.
- **Tests.** Unit: the visibility predicate excludes a trashed challenge, its
  solutions, and a trashed solution alone; the 30-day due date; the nested-restore
  rule. Integration: trash then restore round-trips every child row untouched; a
  trashed implemented solution keeps the challenge `solved` and blocks a second winner;
  the purge job deletes only items past 30 days and audits `trigger: "retention"`;
  404 for non-platform-admins on every route; inbox rows hidden while trashed and back
  after restore; unsent outbox and webhook rows removed. E2e: move a challenge to the
  trash, check it is gone from the list, restore it from `/admin/trash`.

---

## §11 Attachments

- Allowed on challenges and solutions; uploadable at submission and during any
  author-edit window (§10.1).
- **Limits (platform settings, §14.3):** max attachments per item — default **5**;
  max size per upload — default **10 MB** (its floor is raised to **5 MB** — see
  chunking). Only an **allowlist** of safe content types is accepted (documents,
  images, plain text/CSV, zip); everything else — including executables and
  scripts — is refused outright. The type is judged by the file's **content**, not
  only by the name and type the browser claims (see *content check* below). The
  per-item count cap holds under concurrency: two uploads racing for the last slot
  cannot both succeed.
- **Chunked upload:** a file **larger than the configured chunk size** (platform
  setting, default **5 MB**, §14.3) is sliced by the browser and uploaded **one
  chunk at a time through the server**, which reassembles the chunks into the single
  immutable object — never direct-to-store (invariant 4). Files **at or below** the
  chunk size upload in one request as before.
- Authors may **remove** their own attachment while the parent is within an
  author-edit window (§10.1) — on a co-authored item **any** member may remove **any**
  of its attachments (§39.5); removal is a soft-remove (row retained, object
  purged) and audited.
- Objects are stored immutably in MinIO; DB rows carry metadata + `scan_status`.
- **Scan pipeline:** uploads enter `pending` (visible only to the uploader as
  "scanning…"). When ClamAV is reachable, an upload is **scanned on-demand as soon
  as its bytes are complete**, so the verdict is known within moments; a
  leader-elected **worker sweep** remains the fallback for rows left `pending`. The
  verdict moves the row to `clean` (visible per parent visibility) or `infected`
  (blocked, uploader notified, audited). A file the scanner keeps **failing on** — not
  an outage, but clamd answering with an error for that particular file — is retried
  with backoff and, after a bounded number of attempts, moves to a terminal
  **`unscannable`** state, treated exactly like `infected` for serving (never
  downloadable, uploader notified, audited). A file is therefore never `pending`
  forever, and never served without a clean verdict. The uploader notification
  (§12.1 event 11) is for files **bound** to a challenge or solution; a **staged** file's
  failure is shown in the submission form's upload control instead, which is where the
  author acts on it, and creates no inbox item or e-mail.
- **Submission blocks on the scan when a scanner is available:** a challenge or
  solution cannot be submitted while any of its files is `pending`, `infected`, or
  `unscannable` —
  the author waits for the (fast) clean verdict or removes the file, so a submitted
  item is only ever born with `clean` attachments. **If ClamAV is unavailable** (a
  live health probe fails) the platform **fails open**: submission proceeds with
  files left `pending`; the worker scans them later and they stay undownloadable
  until `clean`. Enforcement is decided server-side (§6.1/§6.2).
- Download exclusively via the authenticated gateway route enforcing parent
  visibility (invariant 4). Presigned/direct URLs are never exposed.

*Implementation design (this change concretizes the bullets above):*

- **Schema** (`attachments`, §5): `id` uuid, `parent_type` (challenge|solution),
  `parent_id`, `filename`, `size_bytes`, `mime`, `object_key` (unique), `scan_status`
  (`pending`|`clean`|`infected`|`unscannable`, default `pending`), `scanned_at`,
  `scan_attempts` int (default 0), `next_scan_at` timestamptz (nullable — the earliest
  time the sweep may retry), `removed_at`, `uploaded_by`, `created_at`. Indexes on
  `(parent_type, parent_id)` and `(scan_status, next_scan_at)`; the app DB role gets
  INSERT/SELECT/UPDATE (no DELETE — infected, unscannable, and author-removed rows stay
  as tombstones; the MinIO object is purged in all three cases).
- **Upload-session schema** (`attachment_uploads`, new) — tracks one in-flight chunked
  upload between *initiate* and *complete*: `id` uuid (the client-facing upload id),
  `attachment_id` uuid (pre-allocated at initiate, forms the eventual `object_key`),
  `parent_type`, `parent_id` (nullable), `draft_key` (nullable; same
  one-of-{`parent_id`,`draft_key`} CHECK as `attachments`), `filename`, `mime`,
  `declared_size_bytes` bigint, `object_key`, `s3_upload_id` text (the MinIO
  multipart-upload id), `chunk_size_bytes` bigint, `uploaded_by` uuid, `created_at`. A
  DB CHECK enforces the same one-of-{`parent_id`,`draft_key`}. Index on
  `(uploaded_by, created_at)` for the stale-session sweep. Unlike `attachments`, this is **deletable working state** — the
  app DB role gets DELETE here; a row is dropped on complete (its `attachments` row
  takes over) or on abort. Single-shot uploads never create one.
- **Single-shot upload (files ≤ chunk size)** — `POST /api/attachments` (multipart: `parentType`, `file`, and **either**
  `parentId` for a **bound** upload **or** `draftKey` for a **staged** upload — see
  *Staged upload* below). A **bound** upload is allowed **only** to the parent's author
  (any member of its co-author team, §39.5)
  and **only while the parent is in an author-edit window** (§10.1: challenge
  `awaiting_triage`/`needs_improvement`, solution `proposed`/`needs_improvement`). The
  parent's visibility is checked **first** (§2.4): a caller who cannot see the parent
  gets 404, and only then does a non-author get 403. The same order applies to a bound
  chunked-upload initiate.

  Either
  path enforces the §14.3 limits (reject over-count 409, over-size 413) and validates the
  type against an **allowlist** — the file's extension **and** its declared MIME must
  both be in the set, else 415:
  - **Documents** — `.pdf`, `.doc`/`.docx`, `.xls`/`.xlsx`, `.ppt`/`.pptx`,
    `.odt`/`.ods`/`.odp`, `.rtf`
  - **Text** — `.txt`, `.csv`, `.md`
  - **Images** — `.png`, `.jpg`/`.jpeg`, `.gif`, `.webp` (SVG is excluded — it can
    carry script)
  - **Archives** — `.zip` (ClamAV recurses into it during the scan)

  **Content check.** The extension and the claimed MIME come from the client, so the
  server also checks the file's **leading bytes** against its extension, and rejects a
  mismatch with **415** ("The file's contents don't match its type."):
  - `.pdf` starts `%PDF-`; `.png` the PNG signature; `.jpg`/`.jpeg` `FF D8 FF`;
    `.gif` `GIF87a`/`GIF89a`; `.webp` `RIFF…WEBP`; `.rtf` `{\rtf`.
  - `.docx`/`.xlsx`/`.pptx`/`.odt`/`.ods`/`.odp`/`.zip` start with a ZIP local-file
    header (`PK\x03\x04`).
  - `.doc`/`.xls`/`.ppt` start with the OLE2 compound-file signature
    (`D0 CF 11 E0 A1 B1 1A E1`).
  - `.txt`/`.csv`/`.md` contain **no NUL byte** in their first 8 KB.

  A single-shot upload is checked at upload; a chunked upload is checked on **part 1**
  (the part carrying the file's first bytes), so a mismatched file fails fast.

  On success the bytes are written to MinIO — **bound** rows under
  `object_key = <parentType>/<parentId>/<attachmentId>`, **staged** rows under
  `object_key = drafts/<draftKey>/<attachmentId>` (the key is **never rewritten when a
  staged row is bound**) — the row is inserted `pending`, `attachment.uploaded` is
  audited, and the **on-demand scan** (below) runs. A file **larger than the chunk
  size** instead uses the chunked protocol below, which reuses this bullet's cap /
  size / type validation.
- **Staged upload (submission, §6.1/§6.2)** — the submission forms attach files **before
  the parent exists**, so their uploads carry a client-generated **`draftKey`** (UUID)
  instead of a `parentId`. A staged row has `parent_id = null`, `draft_key = <key>`,
  `parent_type` = the eventual type (`challenge`|`solution`), `uploaded_by` = the caller;
  a DB CHECK enforces that **exactly one** of `parent_id`/`draft_key` is set. Any
  authenticated user may stage. The §14.3 cap and size/type limits apply to the caller's
  own non-removed rows for that `draftKey`. Staged rows are scanned **on-demand at upload**
  (sweep as fallback), are **listable only to their uploader** via `GET /api/attachments?draftKey=<key>`
  (status only — bytes are never served for an unbound row), and are removable by their
  uploader via `DELETE /api/attachments/:id` **with no edit-window requirement** (there
  is no parent yet). They are invisible to everyone else and have no visibility of their
  own until bound.
- **Chunked upload (files > chunk size)** — larger files never post as one request; the
  browser slices them into `chunkSizeMb`-sized parts and drives a three-step,
  **server-proxied** protocol (no presigned/direct-store URLs — invariant 4). It targets
  a **bound** parent (`parentId`) or a **staged** draft (`draftKey`) exactly like the
  single-shot path:
  - **Initiate** — `POST /api/attachments/uploads` (`parentType`, one of
    `parentId`/`draftKey`, `filename`, `mime`, declared `size`). The server validates the
    §14.3 cap, `size` ≤ max-upload, and the extension+MIME allowlist **up front —
    fail-fast** (same 409/413/415 as single-shot), pre-allocates the `attachmentId` and
    its `object_key`, opens a **MinIO multipart upload**, writes an `attachment_uploads`
    session row, and returns `{ uploadId, chunkSizeBytes }`. Before opening the new session it
    **aborts the caller's own stale sessions** (see *Upload-session GC*).
  - **Send parts** — `PUT /api/attachments/uploads/:uploadId/parts/:n` streams one chunk;
    the server relays it to MinIO `UploadPart` (part `n`). Every non-final part is exactly
    `chunkSizeMb` (≥ 5 MB — the S3 multipart part floor, which is why the setting's minimum
    is 5 MB); the final part may be smaller. Only the session's `uploaded_by` may send parts.
    **The declared size is binding.** With `N = ceil(declared size / chunk size)` parts,
    the server rejects (400, nothing relayed to MinIO) a part whose number is outside
    `1…N`, a non-final part (`n < N`) that is not exactly the chunk size, and a final part
    (`n = N`) that is not exactly `declared size − (N − 1) × chunk size`. Re-sending a part
    number already sent (a retry) replaces it. Together these bound the stored object to
    the declared size, which was checked against max-upload at initiate.
  - **Complete** — `POST /api/attachments/uploads/:uploadId/complete` first **verifies the
    assembly**: the store must hold exactly parts `1…N`, each the size the rule above
    requires, so their sum equals the declared size. On any mismatch (a missing part, or
    sizes that don't add up) the upload is **aborted** — `AbortMultipartUpload`, session row
    dropped, `attachment.upload_aborted` audited with reason `size_mismatch` — and the
    request fails with 400 `upload_incomplete`; no `attachments` row is created and the
    client must start a new upload. On success it runs `CompleteMultipartUpload`, inserts
    the `pending` `attachments` row (bound or staged, exactly as single-shot) with
    `size_bytes` = the verified size, deletes the session row, audits `attachment.uploaded`,
    runs the **on-demand scan**, and returns the `AttachmentView`. **Every** path on which
    `complete` aborts the session audits `attachment.upload_aborted` with its reason:
    `size_mismatch` (above); `parent_not_found` (the bound parent has vanished or the
    caller can no longer see it); `forbidden` (the caller is not the parent's author);
    `not_editable` (the parent has left its author-edit window); and `too_many` (the
    §14.3 cap was reached in the meantime — whether found before reassembly or by the
    locked re-count after it, in which case the reassembled object is deleted).
  - **Failure** — a failed part is **retried by the browser** when the failure is a
    network error, a 5xx or a 429: up to **3** attempts in all for that part, waiting
    **1 s** before the second and **2 s** before the third (re-sending a part number
    replaces it, above). Any other 4xx is never retried, and nothing is retried once the
    user has cancelled. Only when a part still fails after its attempts, or the user
    cancels, is the session aborted and the file abandoned. An **abort**
    (`POST …/abort`, or the GC) runs `AbortMultipartUpload`, frees the orphaned MinIO parts,
    drops the session row, and audits `attachment.upload_aborted`. No partial object is ever
    exposed (no `attachments` row exists until complete).
- **Binding at submit** — `POST /api/challenges` and the solution-create endpoint accept
  an optional `draftKey`. Inside the create transaction the server takes the caller's
  staged rows for that key (`uploaded_by = caller`, `parent_id is null`, `removed_at is
  null`, matching `parent_type`), re-checks the §14.3 cap, sets `parent_id = <new id>`,
  clears `draft_key`, and audits `attachment.bound` per row; `object_key` is left as-is
  (no MinIO move). **Scan gate:** when a scanner is available the create is **rejected**
  (409 `attachments_not_clean`) if any staged row for that key is still `pending`,
  `infected`, or `unscannable` — the author must let the (on-demand) scan finish or remove the file, so a
  submitted item is only ever born with `clean` attachments. When ClamAV is unavailable
  (the health probe fails) the gate is **skipped** and `pending` rows bind as before,
  scanning later. A caller can only bind rows they uploaded, so a foreign `draftKey`
  binds nothing. Anonymity is unaffected:
  `uploaded_by` is retained but never sent to the client (invariant 3). The gate and the
  cap re-check run **inside** the create transaction, on the staged rows locked
  `FOR UPDATE`, so a file staged or still scanning at that moment cannot slip through.
  Either refusal rolls the whole create back and answers **409** with a `code` beside
  its message: an unclean staged row → `code: "attachments_not_clean"`; more staged rows
  than the cap allows → `code: "attachments_over_limit"` (rather than binding some and
  silently dropping the rest).
- **Author removal** — `DELETE /api/attachments/:id`: allowed **only** to the
  uploader (who is the parent's author) — or, on a co-authored item, to any current
  member of its team (§39.5) — and **only while the parent is in an
  author-edit window** (§10.1); **unbound staged rows are removable by their uploader at
  any time** (no parent, no window). Soft-remove: `removed_at` is stamped, the MinIO
  object is purged, the row is retained as a tombstone, and `attachment.removed` is
  audited. A removed attachment no longer counts toward the §14.3 per-item cap.
- **On-demand scan (web tier)** — immediately after an upload's bytes are complete
  (single-shot, or a chunked `complete`), the web tier streams the freshly stored object
  to `clamd` (INSTREAM on `CLAMAV_HOST:CLAMAV_PORT`, via the shared framing helpers) and
  applies the verdict inline through the **same verdict handler the sweep uses** (below).
  This is best-effort: if clamd is unreachable or the scan errors transiently, the row is
  left `pending` for the sweep. A **short-TTL-cached clamd health probe** yields the
  `scanAvailable` signal consumed by the §6.1/§6.2 submit gate and surfaced to the UI.
- **Scan sweep (worker, fallback)** — a leader-elected sweep (mirrors the notification
  sweep; ~15 s) selects `pending` rows, streams each object from MinIO to ClamAV, then
  applies the verdict + `scanned_at`. On both paths "streams" is literal: the object is
  piped from MinIO into clamd's INSTREAM in chunks and is **never buffered whole in
  memory** — uploads may be up to 200 MB (§14.3).

  The verdict: **Infected** → the object is deleted from MinIO (the
  row stays as an `infected` tombstone), the uploader is notified (§12.1 event 11), and
  `attachment.scan_infected` is audited; **clean** → `attachment.scan_clean` audited.
  Removed rows (staged or bound) are excluded from scanning. The verdict handler is
  **shared** with the on-demand path, so behaviour is identical whichever fires first
  (and the sweep is idempotent for a row the web tier already resolved).
- **Scan retries** — two kinds of failure are told apart:
  - **Engine unavailable** (clamd unreachable, connection refused or reset, the health
    probe failing): the row stays `pending`, `scan_attempts` is **not** incremented, and
    the next sweep tries again. An outage never condemns a file.
  - **Per-file error** (clamd answered, but with an error for this stream, or the
    object could not be read from MinIO): `scan_attempts` is incremented and
    `next_scan_at` is pushed out with exponential backoff (1 min, 2, 4, 8 … capped at
    1 h). At **8** attempts the row moves to **`unscannable`**: the object is purged, the
    uploader is notified (§12.1 event 11), and `attachment.scan_unscannable` is audited
    with the last error class (never file content).

  The sweep selects `pending` rows whose `next_scan_at` is null or past, oldest first, so
  a file that keeps failing cannot hold back newer uploads.
- **Scanner limits** — the shipped clamd configuration keeps its stream and scan limits
  **at or above** the platform's maximum upload size (§14.3 allows up to 200 MB), so a
  permitted upload is never rejected for size. It also turns **on** the alerts for
  content the engine cannot inspect — limits exceeded inside an archive, and encrypted
  archives or documents — which clamd then reports as a detection. Such a file is
  therefore **`infected`** (failed scan), not silently passed: content the scanner cannot
  see is not served.
- **Draft GC sweep (worker)** — a second leader-elected sweep purges **abandoned staged
  uploads**: unbound rows (`parent_id is null`, `removed_at is null`) older than **24
  hours** have their MinIO object deleted and `removed_at` stamped — the row survives as
  a tombstone (the app DB role has no DELETE) and `attachment.draft_expired` is audited.
- **Upload-session GC** — abandoned **chunked-upload sessions** are reaped two ways:
  (1) at **initiate**, the caller's own `attachment_uploads` rows older than **2 hours**
  are `AbortMultipartUpload`ed and dropped before the new session opens; (2) the worker's
  housekeeping sweep does the same across **all** stale sessions (> 2 h) as a backstop.
  Each abort frees the orphaned MinIO parts and audits `attachment.upload_aborted`. No
  `attachments` row exists for these, so nothing was ever visible or downloadable.
- **Parent delete (platform admin, §10.3)** — the one path that removes `attachments`
  rows outright. When a challenge or solution is hard-deleted, its attachment rows go
  with it — `clean`, `pending`, `infected`, and author-removed tombstones alike — and
  their MinIO objects are purged once the transaction commits; any open chunked session
  for the subtree is aborted. A scan verdict arriving for a vanished row no-ops. This is
  the **sole** carve-out from the retention rule above; no other code path may DELETE
  from `attachments`.
- **Attachment visibility** (§4.3): an attachment inherits its parent's visibility.
  Author-**removed** rows (`removed_at` set) are never listed to anyone. `pending`,
  `infected`, and `unscannable` rows are listed **only to the uploader** (as
  "scanning…" / "removed — failed scan" / "removed — couldn't be scanned"); `clean` rows
  are listed to anyone who can see the parent. The list
  never exposes the uploader's identity, preserving anonymity (invariant 3) — the
  per-status affordance is decided server-side by comparing the viewer to
  `uploaded_by`, which is never sent to the client. Bytes are never served for
  `pending`/`infected`/`unscannable`/removed rows.
- **Download gateway** (invariant 4) — `GET /api/attachments/:id`: auth-required,
  re-checks parent visibility, and streams the object **only when `scan_status=clean`
  and `removed_at is null`** (Content-Disposition: attachment). Any denial (not
  visible / not clean / removed) returns the same 404 and is audited
  `attachment.download_denied`. A **malformed id** (not a well-formed UUID) is the
  same 404 but is **not audited**: there is no attachment to target, and an audit row
  would otherwise carry caller-chosen text into the append-only, hash-chained log
  (§15). Such a request is still an ordinary 404 to the system log (§14.7). The GET
  draws on its own **`download`** rate-limit bucket — **120 per minute** per user
  (§2.4) — so a loop over the gateway can neither flood the audit log with denials
  nor contend its chain lock. No presigned/direct MinIO URLs are ever emitted.
  The bytes are **streamed** from MinIO to the client, never buffered whole in memory.
  A served attachment always carries `X-Content-Type-Options: nosniff` and
  `Content-Security-Policy: sandbox; default-src 'none'`, on top of the §2.4 baseline.
  So even if a file were opened in place, or pulled in by a `<script>`/`<link>` tag on
  another page, it could not run as script or style in the app's origin.
- **UI** — one upload control is used identically on **all three surfaces**: the §6.1
  challenge form, the §6.2 solution form, and the §13.1 detail-page author-edit section.
  Each file moves through **two visually distinct phases**: **Uploading** — a **progress
  bar** (bytes sent / total) for a chunked file, or a **spinner** for a single-shot file
  ≤ the chunk size — then **Scanning…** — an indeterminate indicator until the verdict —
  then **Ready** (clean), **Failed scan** (infected, removable), or **Couldn't be
  scanned** (unscannable, removable — the author may try again with a different file).
  A file may be removed at any phase. On the two **submission forms** (backed by a per-form `draftKey`) the
  **Submit button is disabled while any file is Uploading, Scanning…, Failed, or
  Couldn't be scanned**
  whenever scanning is enforced (`scanAvailable`); when a scanner is unavailable the gate
  lifts and still-`pending` files may be submitted. The detail-page control has no submit
  to block — a bound file simply isn't downloadable until `clean` (unchanged gateway
  rule). Abandoned staged files are GC'd after 24 h; abandoned chunk sessions after 2 h.
  The §12.1 matrix keeps **event 11 — Attachment failed its scan → the uploader**.
  "Removed at any phase" includes **Uploading**: while a file is in flight its control
  is labelled **Cancel** and aborts the in-flight request (and, for a chunked file, the
  session); once the file has landed (Scanning…, Ready, Failed scan, Couldn't be
  scanned) the control is labelled **Remove**. While a file is **Scanning…** the
  control polls its status so the phase advances without a page reload, and the
  progress bar carries `role="progressbar"` with its value.
- **Drop and paste** — on all three surfaces a file can reach an upload control three
  ways: the file picker, **dropping it anywhere in the browser window**, or **pasting
  it**. All three feed the same per-control path below, so the server side (limits,
  allowlist, chunking, scan, binding) is unchanged and remains authoritative.
  - **Several files, one at a time.** The picker accepts **multiple** files. Every
    accepted file — however it arrived — joins the control's **queue** and uploads
    **sequentially**, in order. A queued file shows as **Queued** with **Remove**
    (nothing has been sent, so nothing is tombstoned); it then moves through the
    phases above. A queued file blocks Submit exactly as an Uploading one does. A
    failed or cancelled upload does not stop the queue — the next file starts.
    Leaving the surface drops the queue and cancels the in-flight file (the existing
    unmount rule). Controls on the same page keep separate queues.
  - **Browser-side pre-checks.** Before queueing, each file is checked against the
    extension allowlist, the max upload size, and the per-item cap — counting files
    already attached plus those queued or uploading on that control. Folders are
    refused. The files that pass are queued, **in the order given, up to the cap**;
    the rest are skipped with **one** combined message naming each skipped file and
    why (*"Skipped: setup.exe (file type not allowed), big.zip (over 10 MB),
    notes.pdf (only 5 files can be attached)"*).
  - **The drop overlay.** Dragging **files** (not text, links or images from the page)
    over the window shows a full-window overlay listing **one labelled target per
    control the viewer can upload to right now**: on `/challenges/new` that is always
    exactly one, so the whole overlay is the target (*"Drop files to attach"*); on a
    challenge detail page it may be *"This challenge"*, *"Your new solution"* (the open
    proposal form) and *"Your solution SOL-0031"* for each of the viewer's own solutions
    still in its edit window — never a control the viewer can't already see and use.
    Dropping on a target queues the files there; dropping anywhere else attaches
    nothing. The overlay closes on drop, on leaving the window, or on Escape.
  - **Never lose the page.** Wherever an upload surface is mounted, a file dropped
    anywhere in the window is **always intercepted** — even when nothing can take it
    — so the browser never opens the file and navigates away from an unsaved form.
    When no control can take a file (the §6.4 submission or resubmit lock is held, no
    control is editable, or a modal dialog is open) **no overlay appears** and the
    drop is silently swallowed. Drop and paste are available exactly when the
    control's own picker is enabled. Text dragged within the page and dropped into a
    field keeps the browser's normal behaviour.
  - **Paste.** A clipboard carrying **files and no text** (a screenshot, a file copied
    in Explorer or Finder) attaches on paste. A clipboard carrying **any text** pastes
    as text only — so copying from Word, Excel or Outlook, which adds a rendered image
    alongside the text, never attaches a stray picture. A pasted file goes to the
    control in the same form or card as the **focused element**; with focus elsewhere
    it goes to the page's only available control, and with several available nothing
    is attached and a toast says *"Click into the form you want to attach to, then
    paste"*. A pasted file carrying the browser's generic clipboard name
    (`image.png` and the like) is renamed **`pasted-image-YYYY-MM-DD-HHMMSS.<ext>`**
    in the viewer's local time — a label shown back to them, not a stored timestamp;
    a real file keeps its name.
  - **Hint and accessibility.** Under each enabled picker the control adds *"or drop
    files anywhere on the page, or paste them"*. The overlay is pointer-only and
    `aria-hidden` — the picker and paste remain the keyboard paths — and a polite live
    region announces what was queued and skipped (*"2 files added, 1 skipped"*).

---

## §12 Notifications & follows

### §12.1 Event matrix

Every event produces **an e-mail and an in-app inbox item**, both fed from the same
outbox table and dispatched by the worker (at-least-once, retry with backoff). A failed
send is retried on an exponential schedule — 1 min after the first failure, then 2, 4,
8 … minutes, capped at 60 — for at most **5** attempts in all, after which the row
stays `failed`; the next attempt time is recorded per row in the outbox's
`next_attempt_at`. A Graph `429` ends
the current batch and schedules that row's retry no earlier than its `Retry-After`:
the next attempt is the later of the backoff and the `Retry-After`.

E-mail is sent via **Microsoft Graph `sendMail`** from a dedicated service mailbox
(e.g. `innobox@example.com`) that a platform admin connects on the Administration page
through a delegated consent flow (`Mail.Send` + `offline_access`, admin-consented).
The consent flow uses a **separate Entra app registration** ("InnoBox Email",
`ENTRA_EMAIL_CLIENT_ID` / `ENTRA_EMAIL_CLIENT_SECRET`) that carries only
`Mail.Send` + `offline_access` delegated permissions and has "Assignment required = Yes"
with only the service mailbox account assigned — keeping `Mail.Send` entirely off the
OIDC app so it cannot be exercised on behalf of regular users.
The OAuth tokens are stored encrypted at rest (`EMAIL_TOKEN_ENC_KEY`) with automatic
renewal, and an env-configured SMTP transport serves as the optional plain-text
fallback. All Graph mails render inside one branded HTML wrapper template, so the
Graph transport is used only once the service mailbox is connected **and** a wrapper
has been saved (§14.3); until then mail goes through the SMTP fallback when it is
configured, and is not sent otherwise (the in-app item is unaffected). Every e-mail to a
user ends with a small **"Manage email notifications"** footer linking to
`<PUBLIC_BASE_URL>/profile` (a plain-text line in the text part), appended even when the
wrapper omits it. E-mails to an outside submitter (§24.7) carry **no** footer: they have
no account and no profile. The per-user e-mail opt-out (§13.5) is honored at dispatch
(in-app items are always delivered):

| # | Event | Recipients |
|---|---|---|
| 1 | Challenge submitted | Namespace admins of the target namespace; innovation board members who can see it (§45.5) |
| 2 | Solution proposed | Namespace admins + committee, challenge author, challenge followers; innovation board members who can see the challenge (§45.5) |
| 3 | Status changed (challenge or solution) | Item author, assignee, followers |
| 4 | Rejected | Item author (distinct template) |
| 5 | Needs improvement | Item author (call-to-action: edit & resubmit) |
| 6 | Comment posted | Item author, other commenters on the item, followers — **never the commenter**, and never a person the comment mentions, who gets event 27 instead (§44.6) |
| 7 | Challenge assigned / unassigned | The assignee; on a reassignment also the previous assignee (unassigned, §7.3) |
| 8 | Solution implemented (auto-close) | Challenge author, authors of `not_selected` siblings, followers of the challenge and its solutions |
| 9 | Resubmitted (`needs_improvement` → `in_review` by the author, §10.1) | Namespace admins + committee, the assignee, followers |
| 10 | Withdrawn (by the author, §10.1) | Namespace + platform admins, the assignee, the item's other co-authors (§39.8), and existing followers — delivered directly (a withdrawn item is hidden per §4.3, but admins retain access and the assignee/co-authors/followers already had it) |
| 11 | Attachment failed its scan, or couldn't be scanned (§11) | The uploader — bound files only; a staged file's failure shows in the form (§11) |
| 12 | Open assignments transferred on erasure (§3) | The successor — **one** summary item per erasure |
| 13 | Achievement earned — a badge, a badge tier or a level (§23.7) | The earner — **in-app only**: no outbox row, so no e-mail; gated by the *Achievements* preference; not written while gamification is off |
| 14 | Public submission confirmed and awaiting review (§24.5) | All platform admins — an admin attention event: never mutable, never digested |
| 15 | Challenge shared with you (`people` visibility, §4.3) | Each access-list user newly able to see the challenge: every bound, not-yet-notified entry when the challenge **leaves `awaiting_triage`** (to any status but `withdrawn` or `duplicate` — a mark tells its people through event 25, §42.6); an entry **added**, or **bound** from a pending e-mail (§4.3), while the challenge is past triage and not withdrawn. The recipient is **auto-followed** (§12.3) at the same moment. At most once per entry (`challenge_access.notified_at`); never for an entry added by assignment (event 7 covers it). Never digested |
| 16 | Hyped (§26.6) | The item's author only — never the hyper, followers, admins or the assignee. Coalesced per item in the inbox like event 6; the e-mail honors the opt-out and the digest choice |
| 18 | New challenge in a topic you follow (§34.5) | Followers of the challenge's topics who can see it and have not been told about it before — on its first entry into `valid`, on a topic added while it is `valid`, or on a widening of its visibility while it is `valid`. Never its author (any member of its team, §39.12) or the person who caused it; at most once per person per challenge (event 15 counts); never coalesced |
| 19 | Feature idea reviewed — approved, declined or merged (§38.8) | The proposer only. Immediate, never digested, not mutable |
| 20 | Feature now available — a *Coming soon* entry deleted as shipped (§38.8) | The entry's proposer, when it has one, and its voters, to whom the entry still applied — never the deleting admin. Follower-type for the digest |
| 21 | Co-author added / removed (§39.8) | The person another member added to or removed from an item's team — never on a leave, never the other members. Actionable: immediate, never digested, not mutable; at most one e-mail per person per item per UTC day, the in-app line always |
| 22 | Invited to propose a solution (§40.6) | The invitee only — not written after their *Not for me* on that challenge or while their *Invitations* preference is off. Actionable: immediate, never digested; at most one e-mail per person per challenge per UTC day, the in-app line always |
| 23 | Invitation paid off (§40.6) | The inviter only — **in-app only**: no outbox row, so no e-mail; no preference; written whether or not gamification is on |
| 24 | Affects them too (§41.6) | The challenge's authors only — never the marker, followers, admins or the assignee; nobody on an external challenge. Written on a person's **first** mark of the challenge only, never on a change, removal or re-mark. Coalesced per challenge in the inbox like events 6 and 16; the e-mail honors the opt-out and the digest choice |
| 25 | Closed as a duplicate (§42.6) | The duplicate's authors — actionable: immediate, never digested, not mutable; and its assignee and followers as they were before the move — follower-type (digestable; the status-change preference mutes followers, never the assignee). Never the marker or the original's side. Written **instead of** events 3 and 4 for the mark; rendered per recipient, naming the original only to those who can see it |
| 26 | Mentioned in a solution (§43.6) | The mentioned person only — once per person per solution, at the first moment they can see it, and never while it is `rejected`, `not_selected` or `withdrawn`; not written for a member of the solution's team or while their *Mentions* preference is off. Names the sender unless the solution is anonymous. Actionable: immediate, never digested |
| 27 | Mentioned in a comment (§44.6) | The mentioned person only — once per person per comment, at the save that mentions them; only someone who can read the thread at that moment can be mentioned. Written **instead of** event 6 for that person and that comment; not written while their *Mentions* preference is off, and event 6 then reaches them by its own rules. Always names the commenter. Actionable: immediate, never digested |
| 28 | Added to the innovation board (§45.6) | The person a platform admin added — never an admin who added themselves, and nobody on a removal. Actionable: immediate, never digested, not mutable |
| 29 | AI application waiting for verification (§25.14) | All platform admins, except the person who ran into the hold — an admin attention event: never mutable, never digested. Once per application, and at most three that one person can cause in 24 hours |
| 30 | AI application verified (§25.14) | The person recorded as the application's *first opened by*, when the application was held and they are not connected through it — never the admin who verified it. Actionable: immediate, never digested, not mutable |

**Authors are teams (§39).** Wherever this matrix names the *item author*, the
*challenge author* or the *authors of `not_selected` siblings*, every member of that
item's co-author team is a recipient. An e-mail or inbox line that names an item's
author names its first member plus *"and N others"* (§39.7).

Events 13 and 23 are the exceptions to "an e-mail and an in-app inbox item" above:
they are in-app only, by design (§23.1, §40.1).

Event 15's subject is *"A challenge has been shared with you"*; the body carries the
number, the title and the author (masked per §9, or *"External submission"*, §24.6),
and the link. It names neither the admin who shared it nor anyone else on the list.
Writing it also writes the person's §34.5 topic-notice marker for the challenge, so
event 18 never tells them about it a second time.

"Assignee" in events 3 and 9 means the **challenge's** assignee, including for an
event on one of its solutions. "Challenge author" in event 8 is a recipient in its own
right, not only through an auto-follow.

Rules: recipients are deduplicated per event; actors never notify themselves;
recipients outside the item's visibility are dropped (invariant 2); anonymity-safe
rendering (§9). **The inbox applies the same gate at read time (added in v1.16):** a
row written while the recipient could see the item is **hidden** from the bell list and
the unread count once they no longer can — the challenge was narrowed to `namespace` or
`people` (§4.3) after the row was written, or the recipient left the namespace — and
comes back if access returns, exactly as rows about the trash are kept but hidden
(§10.4). The read-time predicate is the §4.3 SQL twin evaluated on the challenge the
row is about — the row's `challenge_id` column (§5), joined to `challenges` by primary
key — and the trash filter looks up `challenge_id` and `solution_id` the same way; rows
that name no item (both columns null — achievements, scan failures, the §38 feature-idea
events) are unaffected.
**Since v1.18 neither gate matches on payload keys or the deep link**, so each costs one
index lookup per row rather than a scan of the challenges table. The web inbox list,
the §12.2 pulse count and the §25.6 agent view share this one predicate, so they can
never disagree. **A deactivated user (`active = false`, the §3 leaver) or an erased
one (`scrubbed_at` set) is never a recipient**, on any channel: the dispatch drops
them at insert time, beside the visibility drop, so neither the inbox row nor the
outbox row is written; the role-resolving recipient helpers (namespace admins,
committee, platform admins) return active, not-erased users only; and the e-mail
sweep re-checks `active` at send time — immediate and digest alike — and discards a
row whose user has been deactivated since it was written, exactly as it discards an
opt-out. Deactivation is where e-mail stops too, not only sign-in
(`ENTRA_AUTH_SPEC.md` §2): a disabled mailbox is routinely delegated or converted to
a shared one during offboarding, and nothing about a restricted challenge may reach
it. Reactivation restores delivery from that moment; the events of the inactive
period are not backfilled. Deep links point to the canonical routes under `PUBLIC_BASE_URL`:
`<PUBLIC_BASE_URL>/challenges/:number` for a challenge, and
`<PUBLIC_BASE_URL>/challenges/:number#SOL-<n>` for **anything about a solution** —
its status, a comment on it, its proposal (there is no standalone solution page,
§13.1).

Delivery is immediate unless the recipient has chosen an **e-mail digest** (below).
In-app items are always immediate. The other batching mechanism is the per-item
coalescing of comment notifications below.

**E-mail digests.**

A user may swap the per-event e-mails about what they follow for **one summary e-mail**
a day or a week.

- **The choice.** `users.email_delivery`: **Immediately** (`immediate`, the default and
  today's behaviour), **Daily digest** (`daily`), or **Weekly digest** (`weekly`). It is
  set on the profile (§13.5) and is silent (not audited), like the other preferences.
- **What a digest covers.** Only the **follower-type** events: 1 (new challenge — for
  the innovation board route only, §45.5), 2 (new solution — for the
  challenge author and followers and for the innovation board route, not the admin and
  committee route), 3 (status
  changed), 6 (comments, including replies), 8 (solution implemented), 16 (hyped,
  §26.6), 18 (new challenge in a topic you follow, §34.5), 20 (feature now
  available, §38.8), 24 (affects them too, §41.6) and 25 (closed as a duplicate, §42.6
  — for the assignee and followers). Everything
  else stays **immediate** whatever the choice: the admin attention events (1, 2, 9,
  10, 14 and 29 to admins), and the actionable author and assignee events (4, 5, 7, 11,
  12, 21, 22, 25 to an author, 26, 27, 28, 30, and 19 to a proposer). Events 13 and 23 have no e-mail
  at all.
- **Hold, don't send.** When a covered event's outbox row is written for a recipient
  on `daily` or `weekly`, it gets `digest_due_at` = the recipient's next send slot,
  and the dispatcher skips it until then. The inbox row is written and shown exactly as
  today. The §12.1 preference toggles still apply first: a muted event writes nothing,
  so it never reaches a digest.
- **Send slots.** Daily: every day at **06:00 UTC**. Weekly: every **Monday at 06:00
  UTC**. These are fixed for the whole platform, with no per-user time or time zone
  (§19).
- **The digest job.** At each slot the worker gathers each recipient's held rows that
  are due, and sends **one** e-mail through the normal transport, wrapper and retry
  policy. Then it marks the rows sent. Before rendering, it drops a row when:
  - its item is no longer visible to the recipient, has been trashed (§10.4) or has been
    deleted — the visibility check runs again at send time (invariant 2);
  - the recipient has **already read** the matching inbox row. They have seen it, so
    the digest is not a second copy.
  
  When nothing is left, no e-mail is sent. When the e-mail switch (§13.5) is off, or
  the recipient has been deactivated or erased (above), held rows are discarded at the
  slot, as an immediate row would be.
- **Content.** Subject: *"Your daily InnoBox digest — N updates"* (or *weekly*). The
  body groups the updates **by item**, most recently active first. Each item gets a
  heading with its number and title, linked, and one line per kind of update:
  *"2 status changes — now In review"*, *"5 new comments, 1 reply to you"*, *"1 new
  solution"*, *"Solution SOL-17 was implemented"*, *"New in a topic you follow — AI"*,
  *"New challenge"* (event 1 to the innovation board, §45.5).
  It shows at most **25 items**, then
  *"and K more — open InnoBox to see everything"*. It never quotes comment bodies or
  descriptions. Authors are masked per §9, and the §12.1 e-mail content-safety rules
  apply.
- **Changing the choice.** It applies to events written from then on. Rows already
  held are sent at the next slot of the **new** choice. Switching to **Immediately**
  releases them at once, as a single digest, so nothing held is lost or duplicated.
- **Coalescing.** Event 6 still coalesces in the inbox. In a digest, the comment line
  reports the total count across the coalesced rows.
- **Tests.** Unit: which events are digestable, the slot calculation (daily and weekly,
  including a write just after 06:00 UTC on a Monday), the grouping and copy, and the
  25-item cap. Integration: a held row is not dispatched before its slot; the job
  drops rows that are read, invisible or trashed; a switch to immediate releases the
  held rows in one e-mail; admin and actionable events bypass the hold.

**Per-event preferences (follower-derived events).** Three profile toggles (§13.5),
all default **on**, stored on `users` as `notify_followed_comments`,
`notify_followed_status`, `notify_followed_solutions` (boolean, not null, default
true; existing users backfilled on):

- *Comments on items I follow* — gates **event 6** for **every** recipient route
  (item author, other commenters, followers). A mute is a mute: an author who turns
  it off hears no comments on their own item either.
- *Status changes on items I follow* — gates **event 3** for followers **and**
  authors, and **event 25** for followers (§42.6). It does **not**
  touch the actionable author/assignee events — 4 (rejected),
  5 (needs improvement), 7 (assigned), 8 (implemented), 11 (scan failed), 12
  (assignments transferred), 21 (co-author added or removed), 25 to an author — which
  stay non-mutable.
- *New solutions on challenges I follow* — gates **event 2** for the challenge author
  and followers; the admin/committee recipients of event 2 are unaffected, and so is
  the innovation board route, which has no preference at all (§45.5).

A fourth toggle, *Invitations to propose a solution* (`notify_invitations`, default
**on**, §40.6), gates **event 22** the same row-level way, and a fifth, *Mentions*
(`notify_mentions`, default **on**, §43.6, §44.6), gates **events 26 and 27**. These
three are the only actionable events a person can mute, because anyone who can see a
challenge may send one.

These are **row-level, applied at insert time**: an opted-out recipient is removed
from the recipient set before either the inbox row or the outbox row is written — no
bell, no e-mail, nothing to deliver. The e-mail switch (§13.5) stays **channel-level**
and orthogonal: it suppresses e-mail for rows that *do* exist. The four **admin
attention events** (1, 2, 9, 10 to namespace/platform admins) are **never mutable** —
triage is a duty, and the §14.4 badge is not a substitute for a muted mail. Toggling is
silent (not audited, like the e-mail switch) and forward-only: flipping off deletes
nothing already delivered, flipping on backfills nothing missed.

**Coalesced comment notifications (event 6).** Comment notifications are **one inbox
row per recipient per item**, not one per comment. The first comment inserts the row
(`type = comment_posted`, payload: parent, `count: 1`, `latestBy`, `latestAt`); every
further comment on the same item **while that row is unread** updates it in place
(an atomic upsert against the §5 partial unique index): `count` incremented,
`latestBy`/`latestAt` refreshed, `created_at` bumped so it re-sorts to the top. The
update **preserves the row's outbox/delivery bookkeeping** — the e-mail went out with
the first comment and is **not re-sent** on refresh — so a recipient receives **at most
one e-mail per item until they read it**; once read, the next comment starts a fresh
row (and a fresh e-mail). Copy: *"3 new comments on CH-412 — latest by Alice"*
(comments carry no anonymity option, so the commenter's name is safe; the item's own
author stays masked per §9). **Read actions:** opening the inbox row, mark-all-read,
**or opening the item's detail page** all mark that item's row read. **Only events 6,
16 (hyped, §26.6) and 24 (affects them too, §41.6) coalesce**; every other event
remains one row per occurrence.
Opening a challenge's detail page also reads its event-18 row (§34.5), the viewer's
event-22 rows about it (§40.6), their event-26 rows about its solutions (§43.6) and
their event-27 rows about it and its solutions (§44.6).

**Event 12 (assignments transferred)** replaces event 7 for the moves an erasure makes
(§3): one item, not one per challenge. Message: *"N challenges were reassigned to you
from a removed account: CH-12, CH-40, …"* (at most 10 numbers, then *"and K more"*); it
never names the erased person. Link: the lowest-numbered moved challenge. Every listed
challenge is visible to the recipient by construction, because the move was gated on
it.

**E-mail content safety.** A notification e-mail comes from the organization's trusted
service mailbox, so it must not lend that trust to links a user wrote:
- **Only links to the app itself are clickable.** In the HTML body, a URL is turned into
  a link **only** when its origin equals `PUBLIC_BASE_URL`'s. Any other URL that appears
  in user-written text (a challenge title, a comment excerpt) is rendered as plain,
  escaped text: still readable and copyable, but never an anchor. The plain-text (SMTP)
  body is unchanged; it has no anchors.
- **The admin-authored HTML wrapper is sanitized by a real HTML parser** against an
  explicit allowlist of e-mail-safe elements and attributes (layout tables, text
  formatting, images, links), not by pattern matching. Anything off the list is dropped:
  script, style, `<meta>`, `<base>`, `<link>`, forms, frames, every `on*` attribute,
  and any URL whose scheme isn't `https`, `mailto`, or `cid`. The sanitizer runs when the
  wrapper is saved **and** again when it is rendered, so a row stored before a sanitizer
  change is still cleaned on use. HTML comments, including the conditional comments
  that HTML e-mail layouts depend on, are kept as-is: browsers treat them as inert.

**Admin notifications.** Wherever **namespace admins** appear as recipients
(events 1, 2, 9, 10), **all platform admins are included too** for global oversight;
the dispatch helper resolves both from SCIM-synced membership + `role_mappings`
(invariant 1), never from token claims. These four are the *attention* events — an
item that enters or returns to the triage/review court (submitted, proposed,
resubmitted, withdrawn). Routine forward transitions driven by committee/assignees
(events 3–5, 8) deliberately do **not** notify admins; the §14.4 attention badge, not
a per-transition mail, is how admins track the standing queue.

**Admin delete fires nothing.** A platform-admin delete (§10.3) produces no e-mail and
no in-app item for anyone — the audit row is the only record — and the cascade removes
the inbox and unsent-outbox rows of the deleted subtree. The matrix above therefore has
no delete event, by design.

**Curation is silent.** Featuring/unfeaturing (§13.2) notifies no one.

**Channel webhooks** (§12.4) are a separate, namespace-level channel with their own
outbox; they are not rows of this matrix and are not affected by any user preference.

### §12.2 In-app inbox

Bell icon with unread count; inbox lists notifications newest-first with read/unread
state, mark-read and mark-all-read. In-app notifications are always on; the per-user
opt-out (§13.5 profile) affects e-mail only, and the §12.1 per-event preferences
remove a recipient before any row exists. A coalesced comment row (§12.1) renders its
count and latest commenter; the platform admins' `system.error` alert (§14.7) is an
ordinary inbox row that is never e-mailed. A row may carry a muted second line under its
message — an invitation's quoted note (§40.6).

**The pulse — one poll per tab (v1.18).** Every signed-in tab keeps its live counters
current through **one** request, `GET /api/me/pulse`, instead of one poller per
widget:

```json
{ "unreadCount": 3, "newChallenges": 5, "attention": 2, "banner": null }
```

- `unreadCount` — the bell's unread count, under the §12.1 read-time gates.
- `newChallenges` — the §13.1 "new since your last visit" count.
- `attention` — the §14.4 triage attention count for a namespace or platform admin;
  **`null`** for everyone else (the key is present, the value is null, so the shape
  never varies by role and nothing about it is computed for a non-admin).
- `banner` — the active §14.6 system banner, `{ message, tone, url, expiresAt }` or
  `null`.

All four are bare values with the same visibility and namespace scoping as the surfaces
they feed (invariant 2): no titles, authors or namespaces. The four reads run
concurrently after one §4.2 resolution.

- **Cadence.** Every **30 s** while the tab is **visible**. While
  `document.visibilityState` is `hidden` the tab **does not poll at all**; on becoming
  visible again it polls **at once** (if the last pulse is older than 30 s) and resumes
  the cadence. A hidden tab therefore shows values from when it was last visible, and
  catches up the moment the user looks at it.
- **The bell list is not polled.** `GET /api/notifications` runs when the bell is
  opened, and again after a mark-read or mark-all-read. Its response carries
  `unreadCount` too, which the shell adopts, so the badge and the open list agree.
- **Immediate refresh.** Actions that change a counter re-read the pulse at once
  rather than waiting for the next tick: mark-read and mark-all-read, opening the
  triage queue (§14.4 *Clearing*), and leaving the Challenges surface (§13.1).
- **No needless re-render.** The shell keeps the previous values when a pulse returns
  the same ones, so an idle tick re-renders nothing.
- **Failure.** A failed or non-2xx pulse keeps the last values and retries on the next
  tick; a 401 means the session has ended and stops polling (§3).
- **Presence.** The pulse is a background poller: it is **not** on the §14.5 presence
  allowlist and never stamps `last_seen_at`.

`GET /api/challenges/new-count` and `GET /api/admin/triage/attention` are **retired**
— the pulse is their only reader.

### §12.3 Follows

Any user may follow/unfollow any challenge or solution they can see. Authors (every
member of a co-author team, including one who joins later, §39.8) and
assignees are auto-followed to their items (can unfollow), and so is anyone the first
time they mark a challenge as affecting them (§41.3; removing the mark does not
unfollow). Followers receive events 3, 6, 8 (and 2 and 25 for challenge followers).
Following a challenge is not following its solutions: a solution's status changes
(event 3) reach the followers of that solution. The implementation board's *Following*
filter (§46.5) reads both kinds of follow and changes neither.

**Marking a duplicate moves follows** (§42.4): each follower of the duplicate challenge
who can see the original follows the original instead, and their follow of the
duplicate is removed; a follower who cannot see the original keeps theirs. Nobody who
was not following is added, and an override out of `duplicate` moves nobody back.

A user may also follow a **topic** (§34.4): any active one, from `/topics`, the filtered
gallery or their profile. A topic follow is not a follow of any item. It delivers only
event 18 — one notice when a challenge in the topic opens for solutions (§34.5) — and
never subscribes the person to that challenge's comments or status changes.

### §12.4 Channel webhooks

A **platform admin** may attach **channel webhooks** to a namespace. Each one posts a
short announcement to a team channel when a milestone happens on an **org-visible**
item of that namespace: a Microsoft Teams channel through a Teams Workflows webhook, or
any receiver that accepts generic JSON.

Webhooks are deliberately **not** part of the §12.1 notification pipeline. They have
their own outbox, never create inbox rows or e-mails, and have no per-user variant
(per-user webhooks are out of scope, §19).

**Events.** Exactly three. Each is enqueued on the real transition that causes it,
enforced or override, from the detail page, the implementation board (§46), the triage
bulk-status action, or the §8.3 auto-close:

| Event | Fires when | Item posted |
|---|---|---|
| `challenge.validated` | a challenge enters `valid` **for the first time** (new challenge open for solutions after triage) | the challenge |
| `solution.implemented` | a solution enters `implemented` | the solution |
| `challenge.solved` | a challenge enters `solved` (by §8.3 auto-close or by admin override) | the challenge |

- "First time" is pinned by `challenges.first_valid_at` (§5). It is set on the first
  transition into `valid` and never cleared. A challenge that leaves `valid` and
  returns, including the §10.3 `solved → valid` revert, never posts
  `challenge.validated` again.
- `solution.implemented` and `challenge.solved` post on every real transition into
  those statuses. Both are terminal, so re-entry needs a deliberate admin override.
- The §8.3 auto-close therefore posts **both** `solution.implemented` and
  `challenge.solved`, enqueued in that order. Both are kept by design; a JSON receiver
  can filter on `event`, and there is no per-webhook event selection.
- A platform-admin delete (§10.3) posts nothing.

**Routing.** An item goes **only to its own namespace's** enabled webhooks. The
`global` namespace's webhooks post org-visible items of `global` only. There is no
fan-out to other namespaces, and no all-namespaces webhook. Archived namespaces keep
posting; archiving blocks new submissions, not milestones.

**Leak guard (invariants 2–3).** A delivery is sent only if the item passes the §13.5
**org-visible test** (the test an arbitrary authenticated viewer would pass):
- the challenge, or a solution's parent challenge, is `org`-visible and is not
  `awaiting_triage` or `withdrawn`;
- a solution is additionally not `proposed` or `withdrawn`.

The test runs **twice**:
- **At enqueue.** An item failing it enqueues nothing.
- **Again in the worker immediately before sending.** An item that has since become
  `namespace`-visible, been withdrawn, or been deleted is **skipped**. That is not a
  failure and writes no system-log row.

A namespace-restricted item is never posted, and becoming `org`-visible later does not
post it retroactively.

**Anonymity** is structural: the payload carries **no author, assignee or any other
person field**, so there is nothing to mask. Comments, descriptions and attachments are
never included.

**Payload, generic JSON format** (`Content-Type: application/json; charset=utf-8`).
Exactly these fields:

```json
{
  "schema": "innobox.webhook.v1",
  "event": "challenge.validated",
  "occurredAt": "2026-10-08T12:34:56Z",
  "namespace": "global",
  "item": {
    "type": "challenge",
    "number": "CH-42",
    "title": "Reduce onboarding time for new joiners",
    "status": "valid",
    "url": "<PUBLIC_BASE_URL>/challenges/42"
  }
}
```

- `occurredAt` is the transition time (UTC, second precision).
- `namespace` is the namespace's current **slug**.
- `status` is the canonical status the event is about (`valid`, `implemented`,
  `solved`).
- `url` is built server-side from `PUBLIC_BASE_URL` (§12.1 deep-link convention).
- For a solution: `number` is `SOL-<n>`, `title` is the **parent challenge's** title
  (solutions have none), and `url` is `…/challenges/<n>#SOL-<m>`.
- `title` is read at send time. `status` and `occurredAt` are snapshotted at enqueue.

**Payload, Teams Workflows format.** This targets the Teams **Workflows** template
"Post to a channel when a webhook request is received". That template expects a
`message` envelope wrapping one Adaptive Card attachment:

```json
{
  "type": "message",
  "attachments": [
    {
      "contentType": "application/vnd.microsoft.card.adaptive",
      "contentUrl": null,
      "content": {
        "$schema": "http://adaptivecards.io/schemas/adaptive-card.json",
        "type": "AdaptiveCard",
        "version": "1.4",
        "body": [
          { "type": "TextBlock", "text": "New challenge open for solutions", "weight": "Bolder", "size": "Medium", "wrap": true },
          { "type": "RichTextBlock", "inlines": [ { "type": "TextRun", "text": "CH-42 · Reduce onboarding time for new joiners" } ] },
          { "type": "FactSet", "facts": [
              { "title": "Status", "value": "Valid — open for solutions" },
              { "title": "Namespace", "value": "global" } ] },
          { "type": "TextBlock", "text": "{{DATE(2026-10-08T12:34:56Z,SHORT)}} {{TIME(2026-10-08T12:34:56Z)}}", "isSubtle": true, "size": "Small", "wrap": true }
        ],
        "actions": [
          { "type": "Action.OpenUrl", "title": "Open in InnoBox", "url": "<PUBLIC_BASE_URL>/challenges/42" }
        ]
      }
    }
  ]
}
```

- **Headings:**
  - `challenge.validated`: *"New challenge open for solutions"*
  - `solution.implemented`: *"Solution implemented"*
  - `challenge.solved`: *"Challenge solved"*
  - the test send: *"Test message — this channel is connected to InnoBox"*
- The status fact uses the §7.1/§8.1 **display** label.
- The time line uses the Adaptive Card `DATE`/`TIME` functions, so Teams renders it in
  each reader's local time ("store UTC, convert at display", §2).
- **User text is never formatted.** The title travels only as a `TextRun` inside a
  `RichTextBlock`, which Adaptive Cards render as plain text, with no link or emphasis
  syntax interpreted. A title containing `[text](https://…)` cannot become a link.
- The only actionable element is the `Action.OpenUrl`, whose URL is always under
  `PUBLIC_BASE_URL`. This is the card analogue of §12.1 *E-mail content safety*.

**Request.**
- `POST`, body ≤ 16 KB.
- Headers:
  - `User-Agent: InnoBox-Webhook/<APP_VERSION>`;
  - `X-InnoBox-Event: <event>`;
  - `X-InnoBox-Delivery: <delivery id>`. The delivery id is stable across retries, so
    a JSON receiver can deduplicate. Delivery is at-least-once.
- There is no HMAC payload signature: the secret URL is the credential, the same model
  as Teams.
- Any **2xx** response is success. Teams Workflows answers `202 Accepted`.
- The response body is read up to 64 KB and discarded.

**URL rules and the SSRF guard** (§2.4 *Outbound requests*). These are enforced when a
webhook is saved, and again at **every** send, the send-time check being the
authoritative one.
- **Scheme and form:** `https:` only. Port 443 (implicit or explicit). No userinfo
  (`user:pass@`). ≤ 2 048 characters. A syntactically valid absolute URL.
- **Address check after DNS resolution:** the host is resolved (A and AAAA), and the
  request is refused if **any** resolved address is not public. Refused ranges:
  - IPv4: `0.0.0.0/8`, `10.0.0.0/8`, `100.64.0.0/10`, `127.0.0.0/8`, `169.254.0.0/16`,
    `172.16.0.0/12`, `192.0.0.0/24`, `192.0.2.0/24`, `192.168.0.0/16`, `198.18.0.0/15`,
    `198.51.100.0/24`, `203.0.113.0/24`, `224.0.0.0/4`, `240.0.0.0/4`;
  - IPv6: `::/128`, `::1/128`, `fc00::/7`, `fe80::/10`, `ff00::/8`, `2001:db8::/32`;
  - IPv4-mapped (`::ffff:0:0/96`) and NAT64 (`64:ff9b::/96`) addresses are judged by
    their embedded IPv4 address.

  IP-literal hosts get the same check. Compose service names (`postgres`, `minio`, …)
  resolve to private addresses and are therefore refused.
- **Pinned connection:** the connection is made **to the vetted address** (no second
  lookup, closing DNS rebinding). The original host name is used for SNI, `Host` and
  certificate verification. TLS verification is always on. Proxy environment variables
  are not honoured (a proxy would defeat the pinned-address guard).
- **No redirects.** A 3xx response is a **failure**; the `Location` is never followed.
- **Timeout:** **10 s** for the whole exchange (connect, TLS, response headers).
- **Save-time checks:** a URL failing the scheme or form rules is refused at save
  (**422**), as is one that does not resolve, or resolves to a refused address. The
  message is plain, e.g. *"Webhook URLs must use https on port 443"*, *"This address
  is on a private or internal network"*.

**Secret handling.** A webhook URL is a bearer secret: a Teams Workflows URL carries its
signature in the query string.
- It is stored **encrypted at rest** with AES-256-GCM. This is the same `v1:iv:tag:ct`
  format and helper as the §12.1 e-mail tokens, under a **dedicated key,
  `WEBHOOK_ENC_KEY`** (32 bytes, base64, §2.3).
- **Why not reuse `EMAIL_TOKEN_ENC_KEY`?**
  - *Independent rotation.* Rotating the e-mail key costs one mailbox reconnect. If
    webhook URLs shared that key, the same rotation would also break every webhook
    without warning.
  - *Feature independence.* A deployment that sends mail only through SMTP never sets
    the e-mail key, and its webhooks should not depend on it.
  - *Blast radius.* A leaked key exposes one class of secret, not two.

  The cost is one more variable in `deploy/.env`.
- **The full URL is never returned** by any API, never written to the audit log, the
  system log, structured logs or delivery errors. Error text is built from fixed
  reason codes, never from a library message that might echo the URL.
- At save the server derives a plaintext **hint**: the host plus the URL's last 4
  characters (`prod-12.westeurope.logic.azure.com …x9Zq`). The hint is stored next to
  the ciphertext and is the only form the UI ever shows. Editing a webhook leaves the
  URL field empty. Leaving it empty keeps the stored URL; entering a value replaces it.
- With `WEBHOOK_ENC_KEY` unset or invalid:
  - the admin card shows *"Webhooks are not configured on this server"*;
  - create, update and test are refused (**409**);
  - no delivery is enqueued.
- A stored URL that no longer decrypts (key rotated) fails its delivery permanently
  with reason "stored URL can't be decrypted — re-enter it".

**Delivery (worker).**
- At enqueue, the web tier writes one `webhook_deliveries` row (§5) per enabled
  webhook of the item's namespace. This happens right after the transition commits,
  alongside the §12.1 rows.
- A leader-only worker sweep runs every **30 s**, batch 50, oldest `next_attempt_at`
  first. It re-runs the leak guard, renders the payload, and sends.
- **Retryable failures:** network error, timeout, `408`, `429`, any `5xx`. The next
  attempt follows after **1 min, 5 min, 15 min, 1 h, 4 h**: up to **6 attempts** in
  about 5½ hours. A `429`'s `Retry-After` is honoured when it is longer than the
  scheduled step, capped at 4 h.
- **Permanent failures (no retry):** any other `4xx`, any `3xx`, a refused address,
  DNS failure on the final attempt, an undecryptable URL, or a missing key.
- A webhook that is **disabled** when its row comes due is **skipped**. A **deleted**
  webhook takes its pending rows with it.
- An edited URL applies to rows not yet sent.
- **Final failure:** when a delivery fails for good (permanent, or the 6th retryable
  failure), it is marked `failed` and **recorded in the system log** (§14.7,
  `source = worker`), which also raises the platform admins' system-log alert.
- Terminal rows (`sent`, `failed`, `skipped`) are deleted **30 days** after they
  finish, by the worker's hourly housekeeping sweep.
- The sweep adds `innobox_webhook_deliveries_total{outcome="sent|failed|skipped"}` to
  the worker's `/metrics`.

**Send test.** Each webhook has a **Send test** action.
- It POSTs a fixed synthetic payload **synchronously from the web tier**:
  - event `test`;
  - item `{ type: "challenge", number: "CH-0", title: "Test message from InnoBox", status: "valid" }`;
  - `url` = `PUBLIC_BASE_URL`;
  - no real item data.
- It goes through the same guard, timeout and no-redirect rules: one attempt, no retry.
- The result is shown inline (*"Delivered — HTTP 202 in 840 ms"* /
  *"Failed — receiver answered HTTP 404"*).
- It works on a disabled webhook, so a channel can be checked before it is switched on.
- A failed test is **not** written to the system log, because the admin sees it
  inline. It is audited.

**Administration card.** A collapsible **"Channel webhooks"** card in the
Administration console's platform-admin section (§14), beside the system banner card.
It is hidden from namespace admins, and its API answers **403** to anyone but a
platform admin.
- **Namespace list:** every namespace, `global` first then alphabetical, archived ones
  labelled. Under each namespace are its webhooks.
- **Per-webhook row:** name, format (*JSON* / *Teams Workflows*), URL hint, an
  enabled/disabled §2.2 preference pill switch, and the latest delivery outcome
  (*"Delivered 5 min ago"*, *"Failed 2 h ago — receiver answered HTTP 404"*, *"No
  deliveries yet"*). Actions: **Send test**, **Edit**, **Delete**.
- **Add webhook** (name ≤ 80, format, URL, enabled) is available up to **5 webhooks
  per namespace**. A 6th is refused with **409**.
- **Delete** confirms with *"Delete webhook <name>? Undelivered posts are discarded."*

**API (§16).**
- `GET /api/admin/webhooks` returns `{ configured, namespaces: [{ id, slug, displayName, archived, webhooks: [{ id, name, format, urlHint, enabled, lastDelivery: { outcome, at, httpStatus, reason } | null, createdAt, updatedAt }] }] }`.
- `POST /api/admin/webhooks { namespaceId, name, format, url, enabled }`.
- `PATCH /api/admin/webhooks/:id { name?, format?, url?, enabled? }`.
- `DELETE /api/admin/webhooks/:id`.
- `POST /api/admin/webhooks/:id/test` returns
  `{ ok, httpStatus?, reason?, durationMs }`.

All of these are platform admin only.

**Audit (§15).** Never the URL.
- `webhook.created` (namespace, name, format, URL hint, enabled);
- `webhook.updated` (before/after of name, format, enabled, URL hint, plus
  `urlChanged: boolean`);
- `webhook.deleted` (before);
- `webhook.tested` (outcome, HTTP status, reason).

Deliveries themselves are operational, not audited. Their trace is the delivery row,
plus the system log on final failure.

---

## §13 Discovery: dashboard, search, profile

### §13.1 Challenges page (browse & detail)

A dedicated **`/challenges`** page (own app-shell nav item, separate from Home).

**List (gallery):**
- Tabs **Open** (non-terminal statuses; excludes `awaiting_triage` per §4.3),
  **Mine** (own items incl. `awaiting_triage` — every item the viewer is a co-author
  of, §39), **Completed** (`solved`, `rejected` and
  `duplicate`, §42.5). The tab is carried in the URL, as the topic filter is (§34.6):
  choosing **Mine** or **Completed** sets `tab=mine` or `tab=completed`, replacing the
  history entry and keeping every other parameter, and choosing **Open** removes it. An
  absent value is **Open**; any other value is dropped from the address, shows **Open**
  and is never passed to `GET /api/challenges`, whose own `tab` still refuses one with
  400. A link can therefore open a tab: the implementation board's link to older
  implemented solutions opens `tab=completed` (§46.3). Filters: status, impact area,
  **topic** (§34.6 — with its filtered header and Follow button), namespace, author
  name (matching any member of a co-author team, §39); sort: newest
  (default), most liked, most solutions, most hyped (while hype is on, §26.5) and
  widest reach (§41.5).
- Cards show number (`CH-<n>`), title, author (masked if anonymous, §9; a co-author
  team in its compact form, §39.7), created
  date, impact area, **topic chips** (each a link that filters by the topic, §34.6),
  status, like count, the hype number while hype is on (§26.5), the reach (*about N
  people affected*, §41.5), and
  a solution count that excludes `rejected`/`not_selected`/`withdrawn`/`proposed`. A
  duplicate's card adds a muted *"Duplicate of CH-12"* line for a viewer who can see
  the original (§42.5).
- **Cards / List view toggle.** A two-option segmented control (**Cards** | **List**,
  the existing `.sort-toggle` look, each option `aria-pressed`, §2.2) at the end of the
  filter row switches the gallery's presentation. It is a **pure presentation choice**:
  the same tabs, filters, sort, API call and payload. Switching never refetches and
  never resets a filter.
  - **Persisted per browser** in `localStorage` under `innobox:challenges-view`
    (`cards` | `list`). There is no server preference, no URL parameter and no audit.
    It is read after mount, before the first result render, so no hydration mismatch
    and no visible flash. A missing, invalid or unreadable value (private mode)
    falls back to **Cards**, and a failed write is silently ignored. The choice applies
    to all three tabs and only to `/challenges`. Search, profile and dashboard lists
    are unaffected.
  - **List columns**, in order: **number** (`CH-<n>`, mono) · **title** (a real link,
    ellipsized to one line with the full title as `title`) · **status** (the status
    pill) · **namespace** (`/<slug>`) · **author** (small avatar bubble + name, or
    **"Anonymous"** with the neutral bubble — masked exactly as on the card, invariant 3,
    §9; real-user bubbles carry the §13.8 card, anonymous ones never do) · **likes**
    (count only — no like toggle) · **reach** (the §41.4 number, no mark button) ·
    **solutions** (the same filtered count as the card)
    · **date** (created, date only, via the shared formatter). Impact area and topics
    stay filters and card chips but are not list columns.
  - **Rows** reuse the §14.1 list pattern: a `.rows` table with a mono uppercase header
    row. The **whole row opens the challenge** in place (text selection never
    navigates), and the title stays the keyboard/screen-reader target.
  - **"New" marker:** a challenge that is new to the viewer carries the same **"new"
    tag** as its card — same tooltip and `aria-label` — drawn as a full-height tab
    flush to the row's right edge, with the row reserving right padding so content
    never slides under it. The tagged rows are exactly the ones the nav count refers to.
  - **Card badges carry over:** every badge or marker a card shows renders in the list
    too, with the same wording, condition and masking. The list never shows less state
    than the card.
  - **Mobile (≤ 880 px):** the header row hides and each row stacks: number + status;
    title; then a muted meta line (namespace · author · date · likes · reach · solutions). The
    "new" tab stays pinned to the right edge.
  - Visibility and counts are those of the shared payload (invariant 2). The list adds
    no data.
- Strictly visibility-filtered, including counts (invariant 2, §4.3).

**New since your last visit.** Each user carries `users.challenges_seen_at` (§5;
the migration **backfills it to its run time**, so nobody lands on a bubble at
roll-out). A challenge is **new to the viewer** when `created_at >
challenges_seen_at` **and** it is visible to them (invariant 2). A new solution or
comment on an existing challenge does **not** make it new, and the viewer's own
just-submitted items count like anyone else's. The **Challenges** nav item shows a
superscript `1`–`9` / `9+` count of new items (hidden at zero; the §14.4 bubble
style), kept current by the §12.2 pulse (`newChallenges`) — a bare integer, no titles
or namespaces. Each matching card, on **any**
tab and in either view, carries a small **"new" corner tag**, so the tagged cards are
exactly the ones the count refers to. The marker **advances when the user leaves the Challenges
surface** — `/challenges` and its `/challenges/:number` detail pages share it — via
`POST /api/me/challenges-seen`, never on entry: the count and tags stay stable for the
whole visit, and the next visit flags only genuinely newer items.

**Detail page (`/challenges/:number`):**
- Full fields: number, title, description, impact area, **topics** (chips linking to
  the filtered gallery, plus **Edit topics** for the challenge's namespace admins and
  platform admins, §34.3), client name (if
  applicable), namespace, visibility, author (masked/anonymous per §9; every member of
  a co-author team, with the **Team** panel for members, §39.7), status,
  assignee (if any), created/updated/edited dates.
- Like button (toggle) with live count — disabled while the challenge is closed
  (§8.3).
- Hype button, hype number and hypers list (§26.5) while hype is on — on the challenge
  and on each listed solution, beside the like button.
- **This affects me too** (§41.3) beside the like and hype buttons, and the **Who's
  affected** section below the hypers list — *about N people affected*, the authors'
  estimate and the colleagues who said it affects them, each with their headcount
  (§41.5). Challenges only.
- The challenge's solutions, listed inline, honoring §4.3's solution-visibility rule
  (a `proposed` solution is hidden except to its author, the challenge's assignee,
  and the namespace's committee/admins), with `rejected`/`not_selected` ones in the
  collapsed "Closed solutions" section (§4.3). Each solution shows its own like button.
  A mention in a solution's text is a link to the person that opens the directory card
  (§43.7).
- **Comments**, under the challenge and under each solution, render as Markdown with
  their links and mentions (§44.7), and are written in the §44.2 comment box. A
  `#comment-<id>` address opens the page at that comment (§44.6).
- **Propose a solution** (§6.2): visible to anyone who can see the challenge,
  enabled only while status = `valid` **and the challenge's namespace is not archived**
  (§4.1 — the detail payload's `canPropose` carries both conditions, so the button
  never opens a form the API would refuse with 409 `namespace_archived`); opens the
  solution form (description, cost vs benefits, "Submit anonymously"; `@` in either text
  box mentions a colleague, §43.3). While disabled it
  carries a hint; an archived namespace takes precedence over every status, otherwise
  the hint depends on the status:
  - namespace archived (any status) — *"This challenge's namespace is archived, so it
    no longer accepts solutions."*
  - `solved` — *"This challenge is solved, so it no longer accepts solutions."*
  - `rejected` or `withdrawn` — *"This challenge is closed, so it does not accept
    solutions."*
  - `duplicate` — *"This challenge was closed as a duplicate, so it does not accept
    solutions."*
  - any other status — *"Solutions can be proposed once the challenge has been
    validated."*

  No standalone `/solutions/:number` page — the §12.1 deep-link convention resolves to
  the parent challenge page, scrolled to the solution.
- **Invite a solver** (§40.2): beside **Propose a solution**, shown while the challenge
  accepts solutions (`canInvite`), opening the invitation dialog. A viewer with open
  invitations to the challenge also sees the §40.3 **banner** under the header, with
  the inviters, their notes, **Propose a solution** and **Not for me**.
- **Status transitions** — two role-scoped controls, on the challenge and on each
  solution:
  - **Admin override** (namespace admin of this namespace, or platform admin): a
    plain dropdown offering *any* status, set directly (invariant 6), audited
    `from → to` with `override: true`.
  - **Enforced transition** (committee member of this namespace, or the challenge's
    assignee): a control offering **only the legal next statuses** per §7.2/§8.2 for
    the current status, audited `override: false`. Hidden when there is no legal
    move (e.g. a terminal status, or `awaiting_triage` for a committee member — see
    §7.2). A committee member who is an author of the item (§39.5), and not its
    assignee, gets no control; in its place a muted line reads *"You're an author of
    this item, so another reviewer moves it."* The challenge detail response carries
    each viewer's allowed transitions so the control renders exactly the permitted
    moves.
  - A viewer who is both admin and committee sees the admin override (the superset).
  - Neither control offers `duplicate` (§42.2).
  - A solution at or past `accepted_internally` can also be moved from its card on the
    implementation board (§46), by the same people under the same rules: a second place
    for the control, not a second permission. Rejecting it, sending it back to `valid`
    and moving it out of `implemented` stay here, and these controls ask no
    confirmation, as before.
- **Mark as duplicate** (§42.3): beside the status control, rendered from
  `canMarkDuplicate`, opening the dialog that picks the original, takes an optional
  note and previews the effect. On a duplicate, a banner under the header points to the
  original and the comment composer gives way to a notice; on an original, a muted
  *"Also raised as CH-30, CH-31"* line lists its duplicates — both filtered per viewer
  (§42.5).
- **Feature on Home** (platform admin only, §13.2 *Featured challenges*): pins or unpins
  the challenge on the Home dashboard. It is rendered from `canFeature` and offered only
  while the status is `valid` or `solved`.
- **Danger zone — Delete** (platform admin only, §10.3): a permanent, cascading,
  irreversible delete — one control for the challenge, one per listed solution.
  Rendered from `canDelete`; the confirm dialog demands the item's number typed back
  plus a reason, and spells out that solutions, comments, and files go with it.

*(Historical note — the detail page began as a first slice; the following have since
all shipped and are described in their own sections:)* attachments (§11), comments
(§10.2), full-text search (§13.4), assignment (§7.3), self/admin anonymity reveal
(§9), notification dispatch with in-app + e-mail (§12), and author edit/withdraw/
resubmit (§10.1) all live on this detail page. Every action is audited (§15).

### §13.2 Home dashboard

The Home route (`/`) is the landing for **both** authenticated and unauthenticated
visitors — it is the app's only public page (§2.1 invariant 2, §2.2).

**Authenticated** — the dashboard:
- **Featured** (*Featured challenges*, below): the challenges a platform admin has
  pinned, newest pin first, filtered per viewer. A viewer who can see none of them gets
  no section at all, with no heading and no empty state.
- **Hyped this week** (§26.5), while hype is on: the top 5 open challenges and
  solutions by this week's hype points, filtered per viewer under the full §4.3
  predicate, with the viewer's remaining budget in the heading. Omitted entirely, like
  Featured, when the viewer can see no eligible item.
- **KPI tiles** (visibility-filtered, correctly labeled — the legacy app's
  swapped/mislabeled counters are not reproduced): challenges by status
  (in review / valid / solved / rejected — a `duplicate` is in none of them, §42.5) and
  solutions by status (in review / valid / in implementation / implemented).
- **Spotlight cards:** most recently `implemented` solution; most recent
  `in_implementation` solution. Unlike the implementation board, the spotlights and the
  solution tiles do not require the challenge to be `valid` or `solved` and have no
  90-day limit, so they need not match the board's columns (§46.10).
- Both apply the **full** §4.3 predicate per viewer: a solution counts, or can be a
  spotlight, only if its parent challenge is visible to the viewer — namespace rule
  **and** state rule (not `awaiting_triage`/`withdrawn` unless the viewer is its author
  or an admin of its namespace, or — for `awaiting_triage` only — an innovation board
  member the visibility rule admits, §45.3).
- Links out, in the row directly under the spotlight cards, in this order: `/challenges`
  (§13.1) for browsing, **See the implementation board** (`/implementation`, §46.3) for
  what is being built, and `/leaderboard` (§13.3) for rankings — the last two in the
  quiet button style. None is duplicated here, and the board adds no tile.

**Unauthenticated** — a static welcome only: the brand lede ("Ideas worth building
start here") with **no** KPI tiles, spotlight cards, `/api/dashboard` fetch, or
outbound links (those would only bounce to sign-in). The welcome card invites the
visitor to **"Sign in with your Entra ID account"** — the identity provider is named,
never the organization (§2.2 attribution rule). Sign-in itself is offered by the app
shell's "Sign in with Entra ID" control (§2.2). An Auth.js error handed back on the
URL — e.g. `?error=AccessDenied` for a deactivated account (§5 of
`ENTRA_AUTH_SPEC.md`) — is surfaced here as a short message.

#### Featured challenges

A **platform admin** may pin a challenge to the top of every viewer's authenticated Home
dashboard. This is a hand-picked editorial spotlight. It is **separate from the automatic
spotlight cards** (the most recent `implemented` / `in_implementation` solutions), which
are unchanged and keep their own place below the KPI tiles.

- **Who.** Platform admins only. Namespace admins, committee members, assignees, and
  authors cannot feature or unfeature.
- **Eligible statuses.** A challenge can be featured only while its status is **`valid`**
  or **`solved`**. A `valid → solved` move (the §8.3 auto-close, or an override) and a
  `solved → valid` move (the §10.3 revert) keep the pin.
- **Automatic unpin.** Any other status change clears the pin in the **same transaction**
  as the transition. That covers an override to `rejected`, `withdrawn`, or any other
  status, bulk status set (§14.1), the author's Withdraw (§10.1), and Mark as duplicate
  (§42.4). The unpin writes a
  `challenge.unfeatured` audit row with
  `after: { trigger: "status_changed", status: <new status> }`. Its actor is the actor of
  the transition: the admin, the committee member, the assignee, or the withdrawing author.
  If a transition ever runs with no user actor, the actor is the system (null).
  A platform-admin **hard delete** (§10.3) of a featured challenge writes
  `challenge.unfeatured` with `after: { trigger: "deleted" }`, actor = the deleting admin.
  It is written inside the delete transaction, before the row is removed. A pin cleared
  this way is **not restored** if the challenge later returns to `valid`/`solved`. An admin
  has to feature it again.
- **Cap.** At most **N** challenges are featured at once. N is the §14.3 *Featured
  challenges* setting (default **3**, range **1–6**). Featuring a challenge when N are
  already pinned is refused with **409**: *"N challenges are already featured. Unfeature
  one first."* (N is the configured number). Nothing is evicted automatically. The count
  check and the pin run in one transaction, serialized (a transaction-scoped advisory
  lock), so two concurrent requests can never both take the last slot. **Lowering** the
  setting below the current count unpins nothing. The existing pins stay and new features
  are refused until the count drops below the new cap. The section shows every current pin,
  never more than 6.
- **Idempotence.** Featuring an already-featured challenge is a **200 no-op**: no audit
  row, and the original `featured_at` is kept, so the order is unchanged. Unfeaturing a
  challenge that is not featured is also a 200 no-op.
- **Ordering.** Newest pin first (`featured_at DESC`).
- **Visibility (invariant 2).** The section applies the **full §4.3 challenge predicate**
  per viewer, the same one the gallery uses. A pinned `namespace`-visible challenge
  appears only to that namespace's members and to platform admins. A pin survives a
  visibility change (`org ↔ namespace`, §4.3). The per-viewer filter does the rest.
  `/api/dashboard` returns only the visible pins. The response never includes a count of
  hidden pins, the cap, or "N more".
- **Cards.** Each featured card uses the §13.1 gallery-card fields: number, title,
  author (**masked per §9**, since anonymity is unchanged), impact area, status, like
  count, and solution count (same exclusions as §13.1). The whole card links to
  `/challenges/:number`. The section heading is **"Featured"**. Cards sit in the
  existing `card-grid` above the KPI card.
- **Control.** It is on the §13.1 detail page and is rendered only for platform admins
  while the status is eligible. It reads **"Feature on Home"** when unpinned. When pinned,
  it reads **"Unfeature"**, with the sub-text *"Featured by <name> on <date>"* (date
  through the shared formatter). When the challenge is not eligible, the control is
  hidden. A 409 at the cap shows its message inline under the control. The detail response
  carries `featured: boolean` and `canFeature: boolean` for every viewer. `canFeature` is
  true only for a platform admin on an eligible status. `featuredBy` / `featuredAt` are
  included only when `canFeature` is true. Non-admins see **no** featured indicator
  outside the Home section.
- **Curation is not an edit.** Feature and unfeature stamp only `featured_at` /
  `featured_by`. They do **not** bump `updated_at`, `edited_at`, or `status_changed_at`,
  and they fire **no notification**.
- **API.** `PUT /api/challenges/:number/featured` (feature) and
  `DELETE /api/challenges/:number/featured` (unfeature). Neither takes a body. Order of
  checks (§2.4): **404** if the caller cannot see the challenge or the number is
  malformed; then **403** for a caller who is not a platform admin (*"Only platform admins
  can feature challenges."*); then **409** for an ineligible status on `PUT` (*"Only
  challenges that are valid or solved can be featured."*); then **409** at the cap. The
  success response is `{ featured: boolean, featuredAt: string | null }`.
- **Audit.** `challenge.featured` with `after: { featuredAt }`. A manual
  `challenge.unfeatured` uses `after: { trigger: "manual" }`. The automatic triggers are
  listed above.

### §13.3 Leaderboard

A dedicated **`/leaderboard`** page (own app-shell nav
item). **Top 10**, two windows — **last 30 days** and **all time** — across four
metrics: **solutions implemented (default)**, challenges submitted, solutions
proposed, likes received — and, while gamification is on, a fifth, **points** (§23):
the sum of a user's §23 ledger points whose item passes the org-visible test below,
windowed and tie-broken by the award's `occurred_at`, excluding users who hide their
gamification (§23.9). Every row carries a small level chip beside the name, on every
metric, unless that user hides it (§23.6); the people tied at the top of each metric
and window hold its leader badge (§23.5). Ranked by count descending; ties go to the user whose
**earliest counted contribution** in the window is oldest. A contribution's time is its
creation (a submitted challenge, a proposed solution, a like), except for a solution
implemented, which counts from the moment it became `implemented` — its
`status_changed_at` — for both the 30-day window and the tie-break.
Computed over org-visible, non-anonymous contributions that are neither rejected nor a
duplicate (§4.3, §9, §42.5).
"Org-visible" is the same test as the public profile's (§13.5): a challenge counts only
if it is `org`-visible and not `awaiting_triage`/`withdrawn`; a solution only if it is
not `proposed`/`withdrawn` and its parent passes the challenge test. Likes count only
on items that pass. The test is **viewer-independent**: every viewer sees the same
board, so it is not the per-viewer §4.3 predicate.

**Co-authored items** count once for **every current member** of the team, on every
metric. A member's contribution time is the later of the event's time and the moment
they joined, so a late joiner is never backdated into a window (§39.9).

### §13.4 Search

Postgres `tsvector` full-text search over challenge
title/description/client name and solution description/cost-vs-benefits, plus exact
lookup by number (`CH-123`, `SOL-456`). A §43 mention in a solution's text adds nothing
to the index, so a solution is not found by a mentioned person's name (§43.7).
Strictly visibility-filtered including
autocomplete and result counts (invariant 2). §13.1's gallery filters
(status/impact area/topic/namespace/author — the author filter matching any member of a
co-author team, §39) narrow the list alongside it: the `/search`
results page shows the same filter controls as the gallery, and `GET /api/search`
accepts them as query parameters beside `q`. Autocomplete stays query-only. Visibility
is applied **inside** the ranked query, before any result limit, so the viewer's top
results are never displaced by items they cannot see.

**Keyboard shortcut:** `Ctrl+K` (`Cmd+K` on macOS) focuses the topbar search
input from anywhere in the app while authenticated — it's a global `keydown`
listener in `AppShell`, not scoped to a single page. The browser/OS default for
the combo is suppressed (`preventDefault`) so it doesn't fight the address bar
or other native bindings. Firing selects any existing text in the field (so
typing immediately replaces it) and opens the autocomplete dropdown if there's
already a query. The listener is a no-op while unauthenticated (the topbar
search isn't rendered then) and does not steal the combo while focus is inside
another text input/textarea/contenteditable *other than* the search field
itself, so it can't clobber an in-progress edit elsewhere on the page (e.g. a
comment box).

**Shortcut hint:** the topbar search box carries a small grey keycap pill at its
right edge advertising the combo, so the shortcut is discoverable and not hidden
knowledge. It renders `Ctrl+K` by default and `⌘K` on macOS — the platform is
detected client-side *after* mount, so the server-rendered default and the first
client render agree and there is no hydration mismatch (the label flips to `⌘K`
post-hydration on Macs). The pill is purely decorative for assistive tech
(`aria-hidden`; the input itself carries `aria-keyshortcuts` so screen-reader
users are told about the combo), it hides while the search field is focused
(`.search:focus-within` — once you're in the field the hint has served its
purpose), and it is suppressed on the mobile layout where there is no physical
keyboard. It reuses the pre-built `.search kbd` style already in the app-shell
CSS (mono, faint, `--line` border, `--paper` fill) — no new visual token.

**Clear button:** while the topbar search field holds any text (from the very
first character — `query.length > 0`, whitespace included), a small stylized
**✕ inside a semi-transparent circle** appears at the right edge of the bar.
Clicking it clears the field, keeps focus in the input (so the user can retype
immediately), and does not navigate; because the field is now empty the
autocomplete dropdown collapses on its own (it requires ≥2 characters). The
button occupies the same right-edge slot as the shortcut hint pill, and the two
never collide: the pill is already hidden whenever the field is focused
(`.search:focus-within`), and the clear button only shows once there is text —
which only happens while the field is focused. It is **suppressed on the mobile
layout** (like the pill). For assistive tech it is a real `<button
type="button">` with `aria-label="Clear search"` but is removed from the tab
order (`tabindex="-1"`) — an extra tab stop is unwarranted because the keyboard
path to clearing is `Escape` (below). It reuses existing brand tokens for the
icon (`--muted` at rest → `--ink`/`--accent` on hover) and a faint translation
of `--surface`/`--line` for the circle; no new visual token.

**Escape:** repurposed from "close the dropdown" to a progressive clear. With
text in the field, `Escape` clears the query (and the dropdown collapses as a
side effect, being empty) while **keeping focus in the input**, mirroring the
clear button. On an **already-empty** field, `Escape` blurs the input (exits the
field). This supersedes the prior behavior where `Escape` only closed the
autocomplete dropdown.

**Dropdown motion:** the autocomplete dropdown uses the shared popover treatment
(§2.2), including its chrome (`--line-strong` border, `--shadow`). It fades and scales
in when it first appears (≥2 characters), never replays while results refresh, and
closes instantly.

### §13.5 Profile

Own profile shows: identity (from Entra — display name, e-mail, department, job
title, **office location**); **my challenges by
status** (incl. awaiting triage); **my solutions by status**; **likes received**;
items I follow — **only those the owner can currently see** (§4.3); a follow on an item
that has since become hidden is kept, not deleted, and the item reappears if it becomes
visible again; latest activity (newest first, any status — fixing the legacy
"oldest in-review only" bug); notification preferences (for an innovation board member,
first a muted line saying they are on the board, §45.7; then the e-mail opt-out
**switch**, below, then the §12.1 **E-mail delivery** choice — a three-option
segmented control, *Immediately · Daily digest · Weekly digest*, with a muted line
under it naming the next send (*"Next digest: 13/10/2026 09:00"* — the 06:00 UTC slot
in the viewer's local time, through `useDateFmt()`), disabled while the e-mail switch is off
— followed by the three §12.1 per-event toggles — *Comments on items
I follow*, *Status changes on items I follow*, *New solutions on challenges I
follow* — the §40.6 *Invitations to propose a solution* toggle and the *Mentions*
toggle (§43.6, §44.6: mentions in solutions and in comments), all rendered as the
same pill switch with the same on-left travel, optimistic flip and inline-error
revert), then the §34.6 **Topics** section (a pill switch of the
same kind per active topic: follow or unfollow it), followed by the §13.10 **Feedback** section (*Ask me for
feedback* switch and *Give feedback now*) and the §38.7
**Feature ideas** section (the *Show my name on feature ideas* switch and *Your ideas*,
with Withdraw on a pending one). While gamification is on (§23), the own
profile also shows the **Achievements** section (level, points, progress, *Currently
leading*, earned and locked badges, §23.6) and two more switches of the same kind:
*Achievements* (the §12.1 event 13 notification and toast, §23.7) and *Show my level
and badges to others* (§23.9). Another user's profile shows their level, leader badges
and earned badges unless they hide them.
Other users' profiles show display name, department, job title, **office location**,
photo, and their **non-anonymous** org-visible contributions. "Org-visible" is the full
§4.3 test that an arbitrary authenticated viewer would pass, applied to **both** the item
and, for a solution, its parent challenge:
- a challenge is listed only if it is `org`-visible and not `awaiting_triage` or
  `withdrawn`;
- a solution is listed only if it is not `proposed` or `withdrawn` **and** its parent
  challenge passes the challenge test above — so a solution whose challenge was later
  withdrawn, or moved back to `awaiting_triage` by an admin, drops off the public profile
  (it inherits the parent's visibility, §4.3). It reappears if the challenge becomes
  visible again.

The owner's own profile is unaffected: it lists all of their own contributions, as above.

A person's contributions — on their own profile and, by the same org-visible test, on
other people's view of it — include every item they are a co-author of (§39.12).

A **deactivated** user's profile still renders — the greyed bubble (§13.6), a muted
**"Deactivated"** notice, their directory fields and their contributions by the rules
above — so the §13.8 card's "View profile" link always lands somewhere. Only a
**scrubbed** user has no profile (404, below), which is why the card offers no link
for one.

A scrubbed user's `/profile/<id>` renders the same generic not-found state as an
unknown id — *"That profile doesn't exist."* — never a "Deleted User" page.

The **e-mail notifications** control is a §2.2 pill switch rather than a labelled
button: an `On`/`Off` word, then the pill — 📧 in the knob and an `--accent` track when
on, 🔇 in the knob and the plain `--surface-2` track when off. The knob rests **left
when on** and slides **right when off** (§2.2): the opposite travel from the theme
toggle, so that in the on state the knob sits next to the `On` word. The 📧 glyph is
used in preference to a lighter envelope, which does not read at the knob's 12 px.
In-app notifications are unaffected and always delivered; the switch governs **e-mail
dispatch only** (§12). Clicking it flips the knob **optimistically** and PATCHes the
profile endpoint. If that request fails the knob slides back to where it was and a
short inline error appears under the row's sub-text — a rejected change is never
silently swallowed. The switch stays clickable while the request is in flight (no
disabled/dimmed interval).

The profile page is the **canonical** view of the directory profile: the hover card
(§13.8) is a shortcut to the same three fields and never discloses more than the
public profile page it links to (notably **no e-mail**, which the public profile
withholds too). Each field is simply omitted when empty.

### §13.6 Avatar bubbles

Every surface that names a user renders an **avatar bubble** next to the name —
photo per §3.1, sourced exclusively through `GET /api/users/:id/photo`.

- **Surfaces:** challenge/solution cards and detail headers (author),
  implementation-board cards (the solution's author and the challenge's assignee,
  §46.4), comment threads, assignee chips, **assignee-search result rows** (§7.3 — the
  assignment and triage-assign popovers), leaderboard rows, profile pages (large), the account
  menu/sidebar (self), triage queue rows, the admin users list, search results, and
  the reveal dialog (§9). **Not** in notification e-mails (no embedded images), CSV
  exports, or the notification **inbox** rows — the outbox payload carries only a
  rendered `{message, link}` with no structured actor id, so an inbox bubble would
  require reworking the whole event matrix and re-checking anonymity for every event
  (anonymous actors, system notifications); that is deferred as its own change.
- **Fallback (no photo):** an **initials bubble** — first + last initial of the
  display name on a deterministic background chosen from a fixed brand-palette set
  keyed by user id (stable across sessions), correct in both light and dark themes
  (§2.2). Single-word names use the first two characters; "Deleted User" renders
  the neutral bubble.
- **Anonymous:** the generic anonymous bubble (§9) — identical for every anonymous
  author; never a photo, initials, or per-user color.
- **Deactivated users:** greyed initials bubble (photo dropped at deactivation,
  §3.1) — on **every** surface, not only admin screens. To make that possible, every
  payload that names a real user (the masked-author shape, assignees, comment authors,
  leaderboard rows) carries an `active` flag and a `scrubbed` flag beside the user id;
  a scrubbed user renders the neutral "Deleted User" bubble even though the id is
  present.

  The `scrubbed` flag is **explicit** on every such payload — author, assignee,
  commenter, leaderboard row, card, profile, triage row, the reveal — and the bubble
  decides "Deleted User" from it, never from the display name. Like `active`, it is
  absent for an anonymous author.
- **Sizing:** one stored image (§3.1), scaled by context — small (~24–40 px) in
  lists, chips, comments and rows — the **directory hover card (§13.8)** reuses the
  existing **medium** bubble of that band; large (~96 px) on profile pages and in the
  **reveal dialog** (§9). Bubbles are circular, with initials sized proportionally.
- **Hover card (§13.8):** a bubble that carries a real user id becomes the trigger for
  the directory hover card. Three consequences land here: such a bubble becomes
  **focusable**; its native `title` tooltip is **dropped** (a browser tooltip
  would race and overlap the card on the very same element) — the `aria-label` stays,
  and the card itself shows the name; and on touch/pen its native long-press callout
  (*Save image*) is **suppressed**, because press-and-hold opens the card instead. Bubbles with **no** user id — anonymous authors,
  deleted/unknown actors — keep their `title`, gain no tab stop, and open no card.
- **Level-progress ring (§23.6):** medium and large bubbles — profile pages, the hover
  card, leaderboard rows and the sidebar account bubble — carry a thin ring showing the
  user's level progress while gamification is on. Never on small list bubbles, nor on
  anonymous, deactivated or scrubbed bubbles, nor for a user who hides their
  gamification when someone else is looking.
- **Loading/perf:** list rows lazy-load bubble images; the browser cache +
  `ETag` revalidation (§3.1) means each distinct user's photo is fetched at most
  once per session in practice, and the short-lived cacheable `404` (§3.1) does the same
  for users with no photo. No base64 inlining in list payloads.

### §13.7 Quick start (onboarding)

A dedicated **`/quick-start`** page: one generic walkthrough for every
authenticated user regardless of role, covering the common flows — submitting a
challenge, proposing a solution on a `valid` challenge, commenting/liking/
following, following topics (§34.6, with a link to `/topics`), and where to find the
dashboard, the implementation board (§46.3 — one sentence and a link to
`/implementation`, no mockup of its own), the leaderboard, and search — each
illustrated with a theme-aware SVG mockup of the relevant screen (drawn on the §2.2
tokens, so it follows light/dark and never goes stale the way a screenshot does).
Always reachable afterward
via the account menu (§2.2), positioned above **What's new**.

- **Auto-open on first sign-in:** `users` (§3) gains a nullable
  `quick_start_seen_at timestamptz` column. The migration backfills it to the
  migration's run time for all existing rows, so only users who sign in for the
  **first time after this ships** are treated as unseen — current users are not
  surprised by a redirect they never asked for. While the signed-in user's
  `quick_start_seen_at IS NULL`, the app shell redirects any authenticated route to
  `/quick-start` as soon as the `me` resource has loaded on first page load — taking
  priority over a deep-link `callbackUrl`. The target route may begin rendering for a
  moment before the redirect; that is accepted. A **"Continue to InnoBox"** action on the page sets
  `quick_start_seen_at = now()` — and, in the same statement, stamps the §13.9 What's new
  marker at the server's `APP_VERSION` — (via the `me` resource, §16) and navigates to `/`
  (Home dashboard, §13.2); the redirect never fires again for that user afterward.
- **The way out is on the first screen:** the **Continue to InnoBox** action appears
  twice — in the page head, where it is in view without scrolling on desktop and on the
  mobile layout, and after the last section. The two are one action with one state:
  while the request is in flight both are disabled.
- **Saying that the app is held:** the navigation stays on screen while a user is
  unseen, and every item in it leads back here. So, for an unseen user only, the page
  head carries one line beside the action — *"The rest of InnoBox opens once you
  continue."* It is driven by the `me` resource the shell has already loaded (the page
  makes no request of its own for it): absent until `me` has loaded, and absent for
  anyone who has already continued. A navigation that is sent back here — a sidebar or
  account-menu item, or a link inside the walkthrough such as the one to `/topics` —
  lands with the page head in view, so the line and the action are what the person sees
  next.
- **A failed Continue is said, not swallowed:** the page navigates to `/` only when the
  `me` request succeeded (a 2xx response). On any other response, or none, it stays
  where it is, makes the action usable again, and shows an inline error beside it —
  *"That didn't save. Please try again."* — announced to assistive technology
  (`role="alert"`) and cleared on the next attempt. There is no automatic retry.
  Navigating regardless would only meet the redirect again, with nothing to say why.
- **Manual re-access:** the account-menu link navigates to `/quick-start` as an
  ordinary page — no redirect logic, and visiting it this way never touches
  `quick_start_seen_at` (already set). A returning visitor sees the page-head action
  without the held line.
- **Tests:** e2e, with a never-onboarded persona — the page-head action and the held
  line are inside the viewport on first paint, at desktop and at mobile width; a sidebar
  click returns to `/quick-start` with the page head in view; the page-head action alone
  completes onboarding (Home, and no redirect on reload); with the `me` request forced
  to fail the page stays, shows the error, and a retry succeeds. And with an ordinary
  persona — opening Quick start from the account menu shows the action and no held line.
- **No visibility/anonymity surface:** the page shows no challenge/solution/user
  data, only static instructional content and mockups, so §2.1 invariants 2–3
  don't apply.

### §13.8 Directory hover card

Hovering an **avatar bubble** (§13.6) with a mouse — or, on touch and pen,
**pressing and holding** it — opens a small floating card with that person's
Entra directory profile — **display name, job title, department, office location** —
plus a link to their full profile. It is **read-only and display-only**: nothing it
shows participates in authorization, and nothing it exposes changes state.

Of the three directory fields, department and job title already exist (§3, §5);
**office location is new** and is added by this change.

#### Where it appears

- **Every avatar bubble that carries a real user id**, across the app: challenge and
  solution cards and detail headers, implementation-board cards (§46.4), comment
  threads, assignee chips, the leaderboard, triage-queue rows, the admin users list,
  search results and profile pages.
- **A mention's name** in a solution's text (§43.7) or in a comment (§44.7) on the
  challenge detail page — the one trigger that is a name rather than a bubble. It opens the same card on hover,
  keyboard focus, or press-and-hold; an erased person's *"@Deleted User"* opens none.
- **Excluded, deliberately:**
  - the **sidebar account-menu trigger** (your own bubble) — that element already opens
    the account menu on click, and a hover card fighting a menu on the same target is
    hostile;
  - bubbles **inside an already-open popover** — the §7.3 assignee-search result rows,
    the §14.1 inline assignee editor and the §43.3 mention list — where a card would
    nest a popover in a popover;
  - the **reveal dialog** (§9) — it already names the revealed person, so the
    card adds nothing to the one surface where anonymity is deliberately lifted, and
    the reveal flow stays untouched.

  The read-only assignee text on **terminal-status** triage rows (§14.1) is *not* one of
  these exclusions — it sits in no popover — so its bubble opens the card.

  Like the editable assignee cell, the read-only assignee on a terminal row stops click
  propagation, so opening its card never also opens the row (§14.1).
- **No user id → no card.** An **anonymous** author's bubble (invariant 3: the client
  never learns the real id — the payload carries `null`, §13.6), a deleted/unknown
  actor, or a bubble whose caller marks it anonymous shows **no card, issues no
  request, and gains no tab stop**. Both conditions are checked independently: an
  explicitly-anonymous bubble opens no card even if a user id were somehow present.
  Every anonymous bubble therefore behaves identically to every other one — nothing
  in the DOM, the tab order or the network log distinguishes two anonymous authors.
- Photo bubbles and initials-fallback bubbles behave identically.

#### Card contents

Top to bottom, in a fixed max-width (~280 px) card:

1. The **avatar bubble** (the existing medium size, §13.6) beside the **display name**.
2. **Job title**.
3. **Department**.
4. **Office location**.
5. While gamification is on and the user does not hide it (§23.6, §23.9): a **level
   chip**, their **leader badges**, and their **3 most recently earned badges**.
6. **"View profile"** — a link to `/profile/<id>` (to `/profile` for your own bubble,
   decided by comparing the bubble's user id to the signed-in user — no caller has to
   mark a bubble as "self").

- Lines 2–4 are **omitted individually** when the field is empty. When **all three**
  are empty the block collapses to a single muted line — **"No directory
  information."** — which is also what a **scrubbed** ("Deleted User") row shows. The
  card never becomes an error state.
- A **deactivated** user (greyed bubble, §13.6) additionally shows a muted
  **"Deactivated"** line. That status is already visible in the bubble itself, so
  naming it discloses nothing new; their directory fields are retained (only the photo
  is dropped at deactivation, §3.1).
- A **scrubbed** row gets **no "View profile" link** — there is nothing to show.
- **Long values wrap** onto further lines rather than ellipsing: Entra job titles are
  routinely long ("Senior Manager, Regional Delivery Excellence — EMEA") and a
  truncated title is useless.
- **Deliberately absent:** e-mail (the public profile withholds it too, §13.5),
  presence/last-seen (**tracked since §14.5, but deliberately not surfaced here or on
  the public profile — presence is a platform-admin-only signal, never an ambient one
  every colleague can read off a hover card**), contribution counts, and any role or
  namespace badge. The last two are excluded **because of invariant 2** — per-namespace
  roles and per-viewer contribution counts would leak the existence of namespaces and
  restricted items through a surface that renders for every viewer identically. The
  card carries **no** challenge, solution or namespace data of any kind. The §23 level
  and badges are **not** contribution counts in this sense: they are one
  viewer-independent figure per person that names no item, namespace or count of
  hidden items (§23.9).

#### Interaction — mouse

- **Opens** after **300 ms** of continuous hover, and only for a **mouse** pointer
  (`pointerType === "mouse"`) — touch and pen never hover-open; they use the
  press-and-hold below. **Closes** ~150 ms after the pointer leaves **both** the
  bubble and the card, so the pointer can travel from one into the other.
- **The card is hoverable and interactive** — that grace period exists precisely so the
  "View profile" link is clickable.
- Rendered in a **portal at the top of the stacking context**, then clamped and flipped
  (side, above/below) to stay inside the viewport, so it is never clipped by a
  scrolling table, a dropdown or the sidebar.
- **One card at a time** — opening a second closes the first.
- **Animation** reuses the app's shared popover treatment (§2.2): a ~120 ms
  fade-and-scale on open and an instant close — the same as every other popover in the
  app — and nothing at all under `prefers-reduced-motion: reduce`.

#### Interaction — touch and pen (press and hold)

- **Press and hold ~500 ms** on a card-bearing bubble opens the **same card** — same
  contents, same portal, same viewport clamping and flipping, same one-card-at-a-time
  rule, same open animation. **Pen** behaves exactly like touch
  (`pointerType` `"touch"` or `"pen"`); the mouse keeps the 300 ms hover above.
- **Movement cancels.** A press that moves more than **~10 px** from where it started,
  or is lifted before the threshold, aborts without opening — scrolling or flicking a
  list of avatars (the leaderboard, a long comment thread) must never pop a card.
  `pointercancel` (the browser taking over for a scroll) aborts too.
- **A hold never fires the bubble's enclosing control.** Many bubbles sit inside a link,
  card or clickable row (challenge and solution cards, search results, triage rows);
  once the hold threshold is crossed, the click that would otherwise fire on release is
  **swallowed**, so opening the card never also navigates or opens the row.
- **A short tap is unchanged.** Tapping an avatar does exactly what it does today —
  follows the enclosing link, opens the triage row (§14.1), or nothing. The card is
  strictly a press-and-hold affordance on touch; there is no tap-to-open.
- **Native long-press interference is suppressed — on touch only, and only on
  card-bearing bubbles.** Those bubbles carry `-webkit-touch-callout: none` and
  `user-select: none`, and a `contextmenu` event is cancelled **only when it was
  produced by a touch or pen press** (Android raises one at the long-press threshold).
  **Accepted consequence:** a card-bearing avatar can no longer be long-pressed to
  *Save / Copy image* on iOS or Android. **Unchanged, deliberately:** desktop
  **right-click** on any avatar still opens the browser's context menu, and
  **anonymous / no-id bubbles** keep their native touch behaviour entirely — they carry
  no handlers at all, so (as above) nothing distinguishes one anonymous author from
  another.
- **Dismissal:** a **tap anywhere outside** the card, **scrolling** the page or any
  scroll container (a hold-opened card **closes** on scroll, whereas a mouse- or
  focus-opened one keeps re-anchoring to its bubble), or **pressing and holding the same bubble again**. There is **no
  auto-timeout**. Pressing and holding a *different* bubble swaps to that person's card
  (one card at a time). Tapping **"View profile"** inside the card navigates as usual.
- **Data fetch** fires at the hold threshold — the same moment the card opens — so a
  touch that scrolls past a hundred bubbles issues **zero** card requests.
- **No haptics.** `navigator.vibrate` is not used (iOS Safari lacks it, and a buzz on
  only some phones is inconsistent); the card appearing is the feedback.
- The **profile page** (§13.5) remains the other route to the same information — the
  destination the card's link points at.

#### Keyboard & accessibility

- Card-bearing bubbles become **focusable** (`tabindex="0"`, `role="button"`) so the
  card is reachable without a pointer. **Accepted cost, explicitly:** one extra tab
  stop per such avatar — dozens on the leaderboard, the triage queue and long comment
  threads.
- **Focus opens** the card with **no delay** (hover-intent is a pointer concept);
  **blur closes** it; **Escape** closes it and leaves focus on the bubble.
- The card is a **non-modal `role="dialog"`** labelled with the person's name — not
  `role="tooltip"`, because it contains an interactive link. Focus is **not trapped**:
  Tab moves from the bubble into the card, then out and on through the page. Because
  the card is portalled (above), Tab order does not reach it naturally, so it is routed
  explicitly:
  - **Tab** on the bubble while the card is open moves focus to "View profile".
  - **Tab** from inside the card continues to the element **after** the bubble in the
    page order, and **Shift+Tab** from inside the card to the element **before** the
    bubble; either way focus has left both, so the card closes.
  - A card with **no link** (a scrubbed row) has nothing to focus: Tab on the bubble
    moves on to the next element as usual and the card closes.
  - Blur closes the card only when focus has left **both** the bubble and the card.

#### Data & delivery

- **`GET /api/users/:id/card`** → `{ userId, displayName, jobTitle, officeLocation,
  department, deactivated, scrubbed, gamification }` — `gamification` is the §23.12
  block, or `null` when the feature is off or the user hides it. **Any authenticated user** may call it for
  **any** user id — InnoBox has no per-user visibility model (invariant 2 governs
  *challenges*), and `/api/profile/:userId` already exposes the same fields to any
  signed-in caller. **401** unauthenticated; **404** for an unknown **or malformed**
  id (validated as a UUID before it reaches Postgres). Server-side this is a single
  indexed primary-key lookup — no aggregate, no new cache layer.
- **Lazy, never on mount.** The fetch fires on the **same 300 ms hover-intent
  threshold that opens the card** (or at the ~500 ms press-and-hold threshold on
  touch and pen, or immediately on focus), so a leaderboard with 100
  bubbles issues **zero** card requests until someone actually hovers one.
- **Deduped and cached client-side** per user id for the page session: two bubbles for
  the same person share one request, and re-hovering is instant with no flicker.
- **Never blocks on the network.** The card opens immediately with the name (already a
  bubble prop) and a muted placeholder where the directory block will land; a slow,
  failed or 404 response resolves to "No directory information".
- **Not audited** — opening a card is a read, like the avatar gateway (§3.1); it writes
  no `audit_log` row.

#### Privacy

- **No self-service opt-out in v1**, deliberately: all three fields are org-directory
  data that the profile page (§13.5) already shows to every signed-in user, so the card
  discloses nothing new and an opt-out that hid them only here would be theatre. If
  hiding the directory profile is ever wanted, it must apply to the profile page and the
  card together — recorded here so the decision can be revisited rather than
  rediscovered.
- **Anonymity (invariant 3) is unchanged and reinforced:** the card is keyed
  exclusively on a user id, and an anonymous author's id never reaches the client.
- **Visibility (invariant 2) is untouched:** the card carries no challenge, solution,
  namespace, role or count data, so it cannot leak restricted items — which is why
  those were excluded from its contents above. The §23 level and badges name no item
  (§23.9). Hiding them is the §23.9 switch, which covers the profile and the card
  together.

### §13.9 What's new (release notes & the update notice)

Every release reaches every user. The **What's new** page lists the full shipped
history, and a small **update notice** tells a returning user that something changed
since they last acknowledged it — and lets them jump straight to exactly what they
missed.

#### The page — `/whats-new`

- **Content.** A list of every `CHANGELOG` entry (`app/whats-new/changelog.ts`, the
  canonical shipped history, newest first — §17): version chip, date, summary. Dates are
  UTC calendar dates (`YYYY-MM-DD`) shown **verbatim** — release stamps, not timestamps,
  so they never pass through `useDateFmt()` (converting a bare date would shift it). The
  entry equal to the running `APP_VERSION` carries a small **"current"** label.
- **Summary length** is a soft guideline, not a rule: **2–3 sentences (≈ 350
  characters)** — what changed, in plain language, plus any action the user must take.
  Nothing enforces it in code; existing entries are left as they are (the file is
  append-only history).
- **Routes in.** The account menu (§2.2), the colophon version (§2.2), the update
  notice's link (below), and a typed URL. Auth-required like every page.
- **Read receipt.** On mount the page stamps the marker at the client `APP_VERSION`
  (`POST /api/me/whats-new-seen`, below) and closes any open update notice in the same
  tab, whichever route brought the user here.
- **"New since your last visit."** The entries the user **missed** are **highlighted** —
  a left accent border, the `--accent-soft` row fill, and a **"New"** tag — and grouped
  above a divider labelled **"New since your last visit"**; every older entry follows
  below it, unhighlighted. Which entries count as missed is resolved in this order:
  1. the **`?since=<version>`** query parameter, when present and valid: every entry with
     `version > since` (`0.0.0` is valid and means "all of them");
  2. otherwise the user's marker **as read before the page's own mount stamp**: every
     entry with `version > marker`;
  3. otherwise, while the marker is null, the rollout boundary date: every entry dated
     **on or after** `whatsNewSinceDate` (below).

  If none of these yields a boundary, or the boundary leaves no missed entry, the page
  renders plainly — no divider, no highlight. `since` is a version string, not a
  credential; it may live in the URL and is never written to presence (§14.5 keeps the
  page's static label).

#### Coming soon — what's next, greyed out

The page opens with a **"Coming soon"** section, above the release list, that teases the
features that are planned but have **not shipped yet**, so users see where InnoBox is
heading. It is the product's roadmap, ordered by what people want most: everyone can
upvote any entry and propose new ones from here, and platform admins decide what goes on
it (§38).

- **Source of truth: the database, only.** Every entry is a `planned` row of
  `feature_ideas` (§38.13), with the title, teaser and audience a platform admin wrote
  or last edited (§38.5). Nothing about the list lives in code or in this document: no
  hand-maintained list, no marker ids, no test tying entries to the spec. The ten
  features teased before the move were seeded as rows by migration 0055 (§38.9). `title`
  is a short user-facing name (*"Have your say"*), `teaser` one or two plain sentences on
  what it will do for the user. `audience` is `everyone`, `admins` (platform or namespace
  admins) or `platform_admin`; an entry is shown only to viewers whose resolved roles
  match, so admin-only tooling is teased only to the people who will use it. The page
  reads the list through **`GET /api/coming-soon`** (§38.14), which applies the audience
  rule server-side and orders the entries by votes (§38.2).
- **Not tied to the spec.** Specifying a feature adds no entry, and shipping one removes
  none by itself: a platform admin deletes the entry, normally with **Notify that it
  shipped** (§38.5), when the release that delivers it is out, and that release's
  changelog entry announces it.
- **Look — deliberately greyed out.** A section heading **"Coming soon"** with the
  sub-line *"Planned, not available yet. Plans can change."*; each entry is a
  row like a release row but muted: text in `--muted`, a **dashed** `--line` border, no
  accent, a neutral **"Coming soon"** chip in place of the version chip, and **no date,
  no version and no ETA** — nothing that reads as a promise. Rows are not links; the
  section is a plain list (`aria-label="Coming soon"`). Each row also carries the §38.3
  **upvote button** and, once it has votes, the **voter list**, and an entry someone
  proposed carries the §38.6 **"Proposed by"** line. Those are a row's only focusable
  controls, and the pressed upvote is the section's only accent. The section shows
  whenever an entry applies to the viewer or the viewer may propose (§38.11); an empty
  list then reads *"Nothing planned yet. Propose the first feature."* With no entry and
  no way to propose, it is hidden entirely.
- **Collapsed by default.** The section opens **collapsed** on every visit to the page:
  only its heading block shows — a compass glyph, **"Coming soon"** with the number of
  entries that apply to this viewer (*"Coming soon · 9"*; no count at zero), the
  sub-line, and a chevron. The whole heading block is one `<button>` (`aria-expanded`,
  `aria-controls` the list) that expands and collapses the list in place; Enter and Space
  work as on any button. **Propose a feature** sits on the same header row, outside that
  button (§38.4). The open state is **not remembered** — no storage, no server state — so
  the release history stays the first thing a visitor reads. The one exception is the
  fragment **`#coming-soon`**: a page loaded with it (the links in §38 notifications and
  the profile's idea list) opens the section expanded and scrolls it into view. Expanding
  fades the list in, with no motion under `prefers-reduced-motion: reduce`. While
  collapsed the list is not rendered, so its rows are neither visible nor read out by
  assistive tech. The section renders nothing until `GET /api/coming-soon` has answered,
  so no entry outside the viewer's audience can flash up.
- **Copy rules.** Titles and teasers follow the §21.9 rule (no `§`, no marker ids), name
  no person, item or namespace, and describe the feature in user terms — they are product
  copy, written by the platform admin who approves or edits the entry (§38.5). The only
  names in the section are the *"Proposed by"* line and the voter lists, both governed
  by the person's own switch (§38.6).
- **Not in the notice.** The §13.9 update notice lists only shipped releases; teasers
  appear on the page alone.

#### The update notice

- **Marker.** `users.whats_new_seen_version` (nullable text, a strict `x.y.z` version):
  the version the user has **acknowledged** — dismissed the notice for, opened the page
  on, or finished Quick start on — never the version they were merely shown. `null` means
  never stamped; a stored value that is not strict `x.y.z` is treated as `null`.
- **Rollout boundary.** `users.whats_new_since_date` (nullable `date`): a **one-time**
  snapshot the migration takes for every existing row — the UTC calendar day of the
  user's last activity (`last_seen_at::date`, §14.5), or null when there is none. It is
  read **only while the marker is null**, so that the first notice after this ships can
  still say what an existing user missed; the first stamp clears it. It is a `date`, not a
  `timestamptz` — a deliberate carve-out from §2.1 invariant 10, because it is compared
  against the changelog's calendar dates. The marker itself is **not** back-filled: every
  existing, onboarded user sees the notice once on their next page load.
- **Trigger rule — every release.** A pure function
  `whatsNewAction(seen, current, quickStartSeen)` → `"show" | "none"`, evaluated
  **client-side in AppShell** once the `me` resource has loaded, against the **client
  bundle's** `APP_VERSION` (the constant the page shows, so the notice can never name a
  version the page doesn't list):
  - `"none"` while `quickStartSeen` is false (the §13.7 gate owns that load, and finishing
    Quick start stamps the marker — a brand-new user never sees the notice for the
    version they onboarded on); when `current` is not strict `x.y.z`; or when `seen` is
    not lower than `current` (a **rollback** or a **stale cached bundle** shows nothing
    and never touches the marker).
  - `"show"` when `seen` is null, or is lower than `current` — **whatever the size of the
    change**: a patch release notifies exactly like a minor or major one. There is no
    silent advance. Several releases skipped in a row still produce **one** notice.
- **Missed entries** (shared with the page's rule above): with a valid marker, every entry
  with `version > seen`; with a null marker, every entry dated on or after
  `whatsNewSinceDate`; with neither — or when that date is later than every entry — the
  current version's entry alone, so a notice that is due never comes up empty. Newest first.
- **The card.** A floating card — `.update-notice`, `role="status"` (a polite live
  region: it announces itself but **never takes focus**; no focus trap, no Escape
  handling), portaled to the end of `<body>`, `data-testid="whats-new-notice"`, owned by
  **AppShell** so it survives client-side navigation and, because it is stamped only on
  dismissal, reloads and new tabs too. It is distinct from the transient bottom-centre
  `.toast` pill. Top to bottom:
  - **Heading** — *"What's new in"* followed by the client `APP_VERSION` as a small
    monospace version chip, and a **✕** (`<button aria-label="Dismiss">`) in the top-right
    corner, reachable by Tab.
  - **Excerpt** — the missed entries' summaries, newest first, muted text, **at most 3**;
    the cap bounds the **number** of entries, never their length. Long summaries
    **scroll, never truncate**: no clamp, no ellipsis, no fade. The list alone is the
    scroll region (`overflow-y: auto`, `min-height: 0`), with the heading pinned above it
    and the link pinned below, so dismissal never needs scrolling. Its scrollbar is thin
    and always visible while the list overflows. Only while it actually overflows
    (`scrollHeight > clientHeight`, re-checked on resize) does the list get
    `tabindex="0"` and `aria-label="Release notes"`, making the Tab order ✕ → list → link.
  - **Link** — **"See what's new since your last visit (N)"**, where N is the number of
    missed entries (all of them, not just the three shown). It opens
    `/whats-new?since=<v>`, where `v` is the version of the newest entry that was **not**
    missed — or `0.0.0` when every entry was — so the page highlights exactly the entries
    this notice counted, even though following the link has just stamped the marker.
    When the only missed entry is the current one, the link reads **"See what's new"**
    and the page shows that single entry highlighted.
  - **Dismissal paths are exactly two:** the ✕ and the link. Both stamp. Clicking the card
    body, clicking outside it, or pressing Escape does **nothing** — the notice is a
    status, not a dialog, so it deliberately does not follow the §13.8 Escape convention.
- **Stamp endpoint.** `POST /api/me/whats-new-seen {version}` — auth-required (**401**
  otherwise), Origin-checked like every mutation (§2.4), `mutation` rate-limit bucket.
  `version` must be strict `x.y.z` and **not greater than the server's `APP_VERSION`** (a
  client cannot claim the future) — **400** otherwise. It writes `version` only when the
  stored value is null, invalid, or **strictly lower** — read, compare, then one UPDATE
  guarded on the value just read, so concurrent stamps cannot leapfrog and the marker
  never regresses — and nulls `whats_new_since_date` in the same statement. Repeat calls
  are no-ops. Returns `{ previous, current }`. **Not audited** (a display marker, like
  `quick_start_seen_at`) and **silent for presence** (§14.5). Called on dismissal (never
  on appearance — a reload before dismissing shows the notice again), by the page on
  mount, and — server-side, not through this route — by the §13.7 "Continue to InnoBox"
  `PATCH /api/me`, which sets the marker to the **server** `APP_VERSION` when it is null
  or lower. The client closes the notice optimistically; a failed stamp is neither
  retried nor surfaced, and the notice simply returns on the next load.
- **Placement & style.** The `.card` tokens (surface, line, radius, shadow) with a left
  `--accent` border. Desktop: bottom-right, max-width ≈ 380 px, offset from both edges.
  Mobile (≤ 560 px): a full-width bottom sheet. Height is capped at `60vh` on both: the
  card is a column flexbox whose heading and link are fixed and whose list is the only
  flexible child, so the card always fits the viewport. A slide-up entry animation, none
  under `prefers-reduced-motion`. Layering: above page content and the sidebar, **below**
  every popover (§2.2), the mobile notification sheet, the toast and native dialogs. It
  is **hidden (not unmounted)** while the mobile nav drawer (≤ 880 px) or the mobile
  notification sheet is open. The account menu simply overlaps it.
- **Not a popover.** The notice is anchored to no trigger and does not carry
  `.menu-pop`; it is listed among the §2.2 popover exceptions.
- **Loading.** The shell imports `CHANGELOG` **lazily**, only when the rule returns
  `"show"`, so the summaries stay out of the shell bundle on every other load.
- **Multiplicity.** At most one notice per page load. Two tabs may each show it;
  dismissing in one does not close the other until it reloads (the second stamp is a
  no-op). Accepted.
- **Coexistence.** Nothing else floats over it: the §13.10 feedback survey never opens
  while the notice is showing or due, and the §13.7 gate always has priority.
- **Erasure (§3)** nulls both columns. **Roles are irrelevant:** every authenticated user
  gets the same behaviour. **Visibility and anonymity are untouched:** the content is the
  static changelog — no challenge, user or namespace data — and changelog summaries must
  never describe a restricted item (an authoring rule, §17).
- **Dev / e2e seam.** Dev sign-in (§2.3) stamps the marker at `APP_VERSION` on **every**
  dev sign-in, so ordinary e2e runs and screenshots are never interrupted; two dev-only
  fields on the dev sign-in panel — the marker (blank for the running release, an `x.y.z`,
  or `none`) and, with `none`, a rollout boundary date — seed the state for the specs that
  exercise the notice. They live behind the same production guard as the rest of dev auth.

#### Tests

- **Unit** (`lib/whats-new.test.ts`): the trigger rule — null, patch-only, minor, major,
  equal, rollback, invalid version, quick start not seen; the missed-entries selector —
  marker, rollout date (on-or-after), neither; the excerpt cap of 3 and the full count N;
  the link's `since` (newest unmissed version, `0.0.0` when all were missed); the page's
  boundary resolution order. Plus the changelog integrity test (`CHANGELOG[0].version ===
  APP_VERSION`; every version strict `x.y.z`, unique and strictly descending; every date a
  valid `YYYY-MM-DD`), which the notice depends on. (*Coming soon* — the audience
  filter per role, the order, voting and proposing — is tested under §38.14.)
- **Integration** (`*.dbtest.ts`): the stamp endpoint — null → set, lower → set, higher →
  unchanged with `previous == current`, invalid or future version → 400, unauthenticated
  → 401, `whats_new_since_date` cleared on stamp; Continue on Quick start sets the marker;
  erasure nulls both columns; the migration's one-time snapshot (and that re-running it
  does not move the boundary).
- **e2e** (`e2e/whats-new-notice.spec.ts`): with the marker seeded one release below, the
  notice appears with the expected heading and excerpt, **is still there after a
  reload**, a click on its body leaves it open, ✕ closes it and a reload no longer shows
  it; a second run follows the link and lands on `/whats-new?since=…` with exactly the
  missed entries highlighted above the divider; a third opens the page from the account
  menu and sees the highlighting from the marker fallback while the notice is gone; a
  rollout run (null marker, boundary date seeded) shows the count and highlighting
  derived from the date; overflow at 1280×600 and at ≤ 560 px — the card lies inside the
  viewport, the list scrolls and carries `tabindex="0"`, and the ✕ and link stay visible;
  Quick start's Continue leaves no notice behind; the page shows the **Coming soon**
  section greyed out above the releases, and an `everyone` viewer does not see
  `platform_admin` entries.

### §13.10 Feedback survey ("Have your say")

An occasional, **anonymous** in-app survey asks signed-in users how satisfied they are
with InnoBox in general and with **one feature they have just started using**. It floats
in the corner and can be closed at any time. It appears **at random, at most once every
30 days** per user; users opt out with a profile switch, and platform admins can switch
it off platform-wide. Users can also **ask for the survey themselves** — *Have your say*
— at most once every 7 days — and **report a bug** from a small button in the sidebar,
which uses the same card and storage (*Bug reports*, below). The results are shown to
platform admins only (§14.11).

Anonymity here means **non-storage**, not masking: a response is stored **without any
reference to its author**, so — unlike an anonymous challenge (§9) — there is no true
identity behind it and **no reveal applies**.

#### Semantics (the random prompt)

- **Trigger: the first use of a feature.** A fixed **feature catalog** (below) names the
  features that can trigger a survey. The first time a user performs a feature's defining
  action, that first use is recorded (`user_feature_uses`). **Only a fresh first use
  counts.** Repeat uses never trigger, and a first use made while the user is ineligible
  is recorded and **consumed** — it never triggers later.
- **Eligibility** — **all** of:
  - the platform switch `survey_enabled` is on (§14.11);
  - the user is `active` and not erased (`scrubbed_at IS NULL`);
  - the user has finished Quick start, and `quick_start_seen_at` is **at least 14 days
    ago** (the grace period);
  - `users.surveys_enabled` is true (the opt-out, below);
  - `users.survey_last_shown_at` is null **or at least 30 days ago** (the floor);
  - no **on-demand** offer is open (below);
  - the browser can show the survey right now — **`canShow`** (below).
- **The roll.** An eligible fresh first use rolls **1 in 3**, **server-side**, so the
  client cannot steer it and a reload cannot re-roll. A lost roll consumes the trigger.
- **The fallback for long-time users.** Once **90 days** have passed since
  `survey_last_shown_at` (or, never shown, since `quick_start_seen_at`), **each full page
  load**, while eligible, also rolls 1 in 3. A fallback survey's feature questions cover
  **one random feature the user has already used**; a user with no recorded use gets the
  general questions only.
- **`canShow`.** The browser reports whether it could display a survey this instant. It
  is false while the §13.9 **What's new notice** is on screen or due on this load, while
  the §13.7 Quick start gate is rendering, while a survey card is already open in this
  tab, and while the mobile nav drawer or the mobile notification sheet is open. A
  trigger that arrives with `canShow = false` is **not rolled and not carried over**: the
  first use is recorded and consumed. **What's new always wins.**
- **Winning opens an offer.** In one guarded `UPDATE` — the eligibility predicate
  re-checked in its `WHERE`, so two tabs or two requests can never both win — the server
  stamps `survey_last_shown_at = now()` and stores the **open offer** in
  `users.survey_offer`, and returns it; the browser shows the card at once. The 30-day
  floor runs from this stamp, whatever the user then does.
- **Closing is "not now".** The ✕ closes the card; the offer stays open, and **Take the
  survey** appears (below) until it expires, so the user can answer later without being
  asked again. Closing never restarts or extends anything.
- **Expiry.** An open offer ends when the user submits it, **30 days** after it was
  shown, when the user opts out, when the platform switch goes off, or when
  `SURVEY_VERSION` changes in a release (an older-version offer is dropped on read).
  Expiry clears `survey_offer`; `survey_last_shown_at` is kept.
- **Audience.** Every signed-in user, **platform admins included** (their answers carry
  the `admin` segment). SCIM, the worker and other non-browser callers never see a
  survey.

#### The catalog (`@innobox/shared/survey`)

Questions and features are **hard-coded and versioned** in a client-safe shared module
exporting `SURVEY_VERSION` (starting at `1`); a change needs a release. Any change bumps
`SURVEY_VERSION`; a question's **key is permanent** — a change of meaning needs a new
key and retires the old one (typo fixes may keep it); retired keys' answers stay in the
results, tagged *retired*.

- **General questions** — the four below in every survey, plus **one rotating question**
  picked at random when the offer is created and stored in it. All 1–5 stars.

  | Key | Question |
  |---|---|
  | `general.overall` | Overall, how satisfied are you with InnoBox? |
  | `general.discovery` | How easy is it to find challenges that interest you? |
  | `general.followthrough` | How confident are you that ideas raised here get reviewed and acted on? |
  | `general.recommend` | How likely are you to recommend InnoBox to a colleague? |
  | `rotating.performance` | How happy are you with how fast InnoBox feels? |
  | `rotating.look` | How much do you like the way InnoBox looks and feels? |
  | `rotating.docs` | How helpful are Quick start and the in-app guidance? |
  | `rotating.informed` | How well does InnoBox keep you informed about what happens to your challenges and solutions? |

- **Feature questions** — two, about the offer's feature, its label substituted:

  | Key | Question |
  |---|---|
  | `feature.useful` | How useful is {feature} for your work? |
  | `feature.ease` | How easy was {feature} to use? |

- **Free text** — one optional box, *"Anything you'd change, fix or add?"*, ≤ 2 000
  characters.
- **The feature catalog** — a key, a label, and the **defining action** that records the
  first use. The browser reports the action only after it **succeeds**, and the report
  carries **only the feature key** — never an item id, so a first use can never be tied
  to a particular (possibly anonymous) challenge or solution.

  | Key | Label | First use = | Backfill source (migration) |
  |---|---|---|---|
  | `submit_challenge` | submitting a challenge | a challenge created (§6.1) | `challenges.author_id` (anonymous ones included — the true author is stored, §9) |
  | `propose_solution` | proposing a solution | a solution created (§6.2) | `solutions.author_id` |
  | `comment` | commenting | a comment posted (§10.2) | `comments.author_id` (soft-deleted included) |
  | `like` | liking | a like added | `likes.user_id` |
  | `follow` | following items | an **explicit** follow toggle (§12.3 — the automatic follows of authors and assignees don't count) | `follows.user_id`, excluding items the user authored or is assigned to |
  | `attachments` | attaching files | an upload completed (§11) | `attachments.uploaded_by` |
  | `search` | search | a non-empty topbar or `/search` query (§13.4) | none — starts empty |
  | `leaderboard` | the leaderboard | `/leaderboard` opened (§13.3) | none — starts empty |
  | `review` | moving items through review | an **enforced** (non-override) status change by a committee member or assignee (§7.2, §8.2), on the detail page or on the implementation board (§46.7) | `challenge.status_changed` / `solution.status_changed` audit rows by actor with `override = false` |
  | `triage` | the triage queue | `/admin/triage` opened (§14.1) | `users.triage_seen_at` (approximate) |

- **Detection is client-reported, on purpose.** Only the browser knows `canShow`. A forged
  report can affect only the caller's own survey, so the endpoint validates the key and
  rate-limits, and needs nothing more. Page-view features (`leaderboard`, `triage`, a
  `search` arriving in the URL) **queue** their report until the shell has made its
  §13.9 decision, so `canShow` is evaluated against the real state. Each tab reports a
  feature at most once per browser session (`sessionStorage`); the server records it
  only once anyway.

#### The survey card

- **Owned by AppShell and portaled to `<body>`**, like the §13.9 notice, so it survives
  client-side navigation; `data-testid="survey-card"`. Not a popover (it is listed among
  the §2.2 exceptions).
- **Placement & style.** The notice's card language (`.card` tokens, left `--accent`
  border), bottom-right, max-width ≈ 440 px; a full-width bottom sheet on mobile
  (≤ 560 px). **Height cap `80vh`**: header and footer pinned, the question list the only
  scrolling child (thin, visible scrollbar). Slide-up entry, none under
  `prefers-reduced-motion`. The notice's layer; hidden (not unmounted) while the mobile
  nav drawer or notification sheet is open.
- **Accessibility.** `role="dialog"`, **`aria-modal="false"`** (non-modal — the page stays
  usable), `aria-labelledby` the heading. It **never takes focus on appearance**;
  **Escape** closes it only when focus is inside it.
- **Content, top to bottom:**
  - **Header** — *"How are we doing?"*, the sub-line *"About a minute. Anonymous: your
    name isn't stored with your answers. Answer as many as you like."*, and a **✕**
    (`aria-label="Close survey"`).
  - **"InnoBox overall"** — the four general questions and the rotating one.
  - **"About {feature}"** — the two feature questions; omitted when the offer has no
    feature.
  - **Free text** — with a live `N / 2000` counter; input beyond 2 000 is blocked.
  - **Footer** — **Submit** (disabled until a star is set or the box holds
    non-whitespace) and a quiet **"Don't ask me again"** link (random offers only).
- **The star control** — a shared `StarInput` on the §2.2 tokens: `--accent` for set
  stars, `--faint` at rest, a hover preview; no new token. **Nothing is saved on click**
  (local form state until Submit); clicking the selected star again **clears** that
  question, so every question stays optional. Keyboard: each question is a
  `role="radiogroup"` labelled by its text, with five `role="radio"` stars (roving
  tabindex; arrows move and select; Space/Enter selects); a visually hidden *"Not
  answered"* is announced on clear.
- **Submit** locks the card while in flight (§2.2 submission lock). On success the body
  reads *"Thanks — your feedback helps shape InnoBox."* and the card closes itself after
  ~4 s (or on ✕). A **409** (the offer expired meanwhile) shows *"This survey has
  expired. Thanks anyway!"* and closes. Any other failure keeps the answers and shows an
  inline error with a retry.
- **Closing** (✕ or Escape) calls `me/survey/close`, optimistically — a failed call is
  neither retried nor surfaced.
- **Multiplicity.** At most one card per tab; two tabs can never both *win* an offer. A
  second tab reopening the same offer is fine: the first submit wins, the other gets the
  409 path.

#### "Take the survey"

While an offer is open — random or on-demand — the **account menu** gains **Take the
survey** as its **first item**, marked with the accent dot; the profile's Feedback
section shows the same button; and the colophon's **Have your say** reopens it too. Each
reopens the card with the same questions and feature, **starting blank**, and a
submission from it carries `via = 'menu'`. All three disappear when the offer ends. The
`me` resource carries the open offer as `openSurvey`, so the menu needs no extra
request.

#### On-demand feedback ("Give feedback", "Have your say")

- **Gates.** An on-demand survey **bypasses** the roll, the 30-day floor, the 14-day grace
  and the random opt-out. It **respects** the platform switch (**409 `surveys_off`**),
  `active` and not erased, and its own **7-day cooldown**.
- **The cooldown is stamped on open**: `users.survey_self_shown_at = now()`, never written
  on submit, so it says nothing about whether or when the user answered. Closing without
  answering still uses the 7 days. The on-demand cooldown and the random floor are
  **independent clocks**.
- **One open offer at a time.** While a random offer is open, `start` returns it
  unchanged (no stamp, nothing counted). While an on-demand offer is open, no random roll
  or fallback is made (first uses are recorded and consumed).
- **The offer** has `trigger: 'self'` and no feature — the **user picks one in the card**:
  a labelled select heading the question list, *"What would you like to tell us about?"*,
  with **InnoBox in general** (the default) and every catalog feature in catalog order.
  Picking a feature adds its two questions; changing or clearing the choice removes them
  and **discards their stars**. It expires **7 days** after it was opened, on submit, when
  the switch goes off, or on a `SURVEY_VERSION` change — **not** on the random opt-out.
  The card has **no "Don't ask me again"** (the user asked for it). The click overrides
  `canShow`: an on-screen §13.9 notice is hidden **without being stamped** (it returns on
  the next full load).
- **Entry points:**
  - **Profile → Feedback → "Give feedback now"** — a `btn btn-sm` with the helper *"Tell
    us what you think, any time. Once a week at most."*, shown whatever the random switch
    says; **disabled** during the cooldown with *"You can share feedback again on
    {date}."* (`useDateFmt()`); replaced by **Take the survey** while any offer is open;
    hidden while the platform switch is off. `data-testid="profile-give-feedback"`.
  - **Account menu → "Give feedback"**, after **What's new** and above **Sign out**;
    **hidden** during the cooldown, while any offer is open (*Take the survey* is already
    first), and while the platform switch is off.
  - **Sidebar colophon → "· Have your say"** — the community line reads *"Powered by the
    community · Have your say"*, where only *Have your say* is interactive: a
    `<button type="button">` styled as a brand link, `data-testid="colophon-have-your-say"`.
    **Signed in and past Quick start only**; hidden (the line reverts to plain *"Powered
    by the community"*, no separator) while signed out or loading, while the platform
    switch is off, and during the cooldown — **except** that while an offer is open it
    **stays** and reopens that offer like *Take the survey*. With no offer open it starts
    one like *Give feedback*. On mobile the click also closes the nav drawer. The
    *Created by* line is untouched (§2.2).
- **Submission** carries **`feature`** (a catalog key or `null`) — **required for a `self`
  offer and rejected (422) for any other**; the response is stored with
  `trigger = 'self'`. `via` keeps its meaning.
- **Self-selection** is accepted and visible: on-demand responses are counted apart from
  the random funnel and filterable in the results (§14.11). The 7-day cooldown caps one
  person at about 52 on-demand responses a year — it limits stuffing, it doesn't stop it.

#### Bug reports (the bug button, migration 0047)

A signed-in user can **report a bug** from a small bug button at the bottom-right of the
sidebar. It opens the survey card with a new category, **Bug**, already selected in the
*"What would you like to tell us about?"* picker (above). The user describes the problem
in one text box. A bug report is stored as an anonymous survey response of its own kind
(`trigger = 'bug'`), carries the page the user was on and the app version, and is read by
platform admins in the Survey results feed (§14.11). Reports are **text only** (no
screenshot or attachment), raise **no notification**, and admins can only **read and
delete** them; there is no status or "handled" flag.

- **The bug button.**
  - An icon-only `<button type="button">` showing a small **inline-SVG bug glyph** drawn
    on the §2.2 tokens (`currentColor` on `--muted`; `--accent` on hover and focus), so it
    follows the theme. No emoji and no new token or icon dependency. It has
    `aria-label="Report a bug"`, a matching `title` tooltip and
    `data-testid="report-bug"`.
  - It sits in the **bottom-right corner of the sidebar foot**, aligned with the
    colophon's last line (*Powered by the community*) and to its right. It is small and
    quiet like the colophon: no border, colophon size, reduced opacity at rest and full
    opacity only on hover or focus, with a visible focus ring. The colophon's three lines
    and their order are unchanged (§2.2).
  - **Signed in only.** It is absent when signed out and while the session is still
    loading. Like *Have your say*, it is shown **only past Quick start**
    (`quickStartSeenAt` set). The §13.7 Quick start gate owns the screen before that.
  - **Hidden** while the platform survey switch `survey_enabled` is off, or the platform
    bug-report switch `bug_reports_enabled` is off (below). `GET /api/me` carries
    **`bugReports: boolean`**, true only when both switches are on.
  - The per-user **Ask me for feedback** opt-out does **not** hide it. That switch
    governs random prompts only, and a bug report is the user's own initiative.
  - On mobile it shows inside the nav drawer, in the same corner. A click also closes the
    drawer, so the drawer doesn't hide the card.
- **Bug is a picker category everywhere.** The on-demand picker gains **Bug**, directly
  after *InnoBox in general* and before the catalog features, whenever `bugReports` is
  true. That applies to the card the bug button opens and to every on-demand card (*Give
  feedback*, *Have your say*, *Take the survey* on a `self` offer). A random offer's card
  has no picker, so it never offers Bug.
- **The card in Bug mode** (whenever Bug is selected):
  - The heading reads ***"Report a bug"***. The sub-line reads *"Anonymous: your name
    isn't stored with your report. We attach the page you were on and the app
    version."*
  - **All star questions are hidden** (the general section, the rotating question and
    any feature section). Switching to Bug **discards any stars** already set, just as
    changing a feature discards that feature's stars.
  - The free-text box is relabelled ***"Describe the problem you found"*** and gets the
    placeholder *"What did you do, what did you expect, and what happened instead?"*. It
    is **required**: Submit stays disabled until the box holds non-whitespace. The
    2 000-character cap and the live counter are unchanged.
  - There is no *Don't ask me again* link, as on every on-demand card.
  - **Success** shows *"Thanks, we'll look into it."* and closes the card after ~4 s.
    Failures follow the card's rules: the text is kept, and an inline error with a retry
    is shown.
  - **The page path is captured when the card enters Bug mode** (when it opens from the
    bug button, or when the user picks Bug). It is the page where the user found the
    problem, even if they navigate while the card is open. It is `location.pathname`
    only, **never the query string or the fragment**: a `?q=` search or a filter can hold
    anything the user typed, and none of it belongs in a report.
- **What a bug-button click does** depends on what is open. There is still at most one
  card per tab. Like every on-demand click, it overrides `canShow`: an on-screen §13.9
  notice is hidden **without being stamped**.
  1. **No offer is open.** The card opens in Bug mode **without a server call**. Nothing
     is stamped or counted, and the 7-day on-demand cooldown is neither checked nor used.
     If the user then picks another category (*InnoBox in general* or a feature), the
     card becomes an on-demand survey:
     - If one can be started (`selfSurvey.nextAt` is `null`), the card calls `POST
       /api/me/survey/start` at that moment. The cooldown is stamped, `shown_self` is
       counted, and the card now holds that `self` offer with `via = 'popup'`.
     - **While the cooldown runs**, every non-Bug option is **disabled**, and a hint under
       the picker reads *"You can share other feedback again on {date}."*
       (`useDateFmt()`). A `start` that loses a race and answers **409 `cooldown`** shows
       the same hint and snaps the picker back to Bug.
  2. **A `self` offer is open** (its card closed, or open in this tab). The card shows
     that offer with **Bug selected**: it reopens like *Take the survey* (`via = 'menu'`),
     or, if the card is already open, it simply switches to Bug (keeping its `via`). The
     user can switch freely, since the offer already exists.
  3. **A random offer is open.** If its card is open in this tab, it is closed first,
     exactly like its ✕ (`POST /api/me/survey/close`, "not now"). Then the card opens in
     Bug mode as in case 1, but **every non-Bug option is disabled**, with the hint *"A
     survey is waiting for you: open Take the survey from the account menu."* The random
     offer is otherwise untouched, and *Take the survey* stays available.
  4. **A Bug-mode card with no offer is already open in this tab.** Nothing changes; it
     gets focus.
- **Bug reports have their own limits, not the survey cooldown.** Submitting a bug report
  never reads or writes `survey_self_shown_at` or `survey_last_shown_at`. It is bounded
  only by its own **`bug_report`** rate-limit bucket (§2.4): **3 per minute** and **20 per
  day** per user. No per-user bug state is stored, so erasure has nothing new to clear.
- **A submit ends the card's offer, if it has one.** A bug report sent from a card that
  holds an open `self` offer (case 1 after a start, case 2, or *Give feedback* then Bug)
  **clears that offer** in the same transaction, as any submit does. A bug report from an
  offer-less card (cases 1 and 3) leaves every offer as it was.
- **Storage.** A bug report is one `survey_responses` row:
  - `trigger = 'bug'`, `feature = NULL`, `survey_version` = the current
    `SURVEY_VERSION`;
  - `free_text` = the trimmed description, **never null**;
  - **no `survey_answers` rows**;
  - `segment` computed as for every response, and `via` = `'popup'` for a card opened by
    the bug button or *Give feedback*, or `'menu'` when a `self` offer was reopened;
  - `answered_on` = the UTC date, with no time of day (as every response);
  - two new nullable columns, set **only for bug reports**:
    - **`page_path`** (text, ≤ 512 characters). The server validates it: it must start
      with `/` and must not start with `/api/`. As a second line of defence it strips
      anything from the first `?` or `#`. An invalid path is stored as `NULL` rather than
      rejecting the report;
    - **`app_version`** (text): the server's own `APP_VERSION` at submit time, never
      client-supplied.
- **The platform switch `bug_reports_enabled`** (`platform_settings`, default **`true`**).
  It is written through `PATCH /api/admin/settings` (key `bugReportsEnabled`), platform
  admins only, and audited as **`settings.bug_reports_enabled_changed`**
  (`after: { enabled }`). It is a second §2.2 preference pill, labelled **Bug reports**,
  in the **action slot of the Survey results card** (§14.11), beside the
  `survey_enabled` switch, under the same rules: usable while the card is collapsed, and
  its clicks never toggle the card.
  - **Off**: the bug button and the picker's Bug option disappear on the next `me` read.
    An open offer-less Bug-mode card is closed (its text is discarded), and an on-demand
    card in Bug mode snaps back to *InnoBox in general*. The bug endpoint answers
    **409 `bug_reports_off`**.
  - **`survey_enabled` off** turns bug reports off too, whatever `bug_reports_enabled`
    says: the survey switch is the master. The bug endpoint then answers
    **409 `surveys_off`**.
  - Turning either switch back on changes nothing else: no state was kept.
- **API.**
  - **`POST /api/me/survey/bug { description, pagePath, fromOffer }`** → `{ ok }`.
    Auth-required, Origin-checked (§2.4).
    - `description`: required, trimmed non-empty, ≤ 2 000 characters, otherwise **422**.
    - `pagePath`: a string or `null`, validated as above (an invalid one is stored as
      `NULL`).
    - `fromOffer: true` means "this card holds the user's open `self` offer". The offer
      is re-read under the user-row lock: **409 `no_open_survey`** if no `self` offer is
      open (it expired meanwhile, or the open one is random). On success the offer is
      cleared, and the response gets `via = 'menu'` if the offer had been closed before
      (it was reopened), otherwise `'popup'`. With `fromOffer: false`, `via = 'popup'` and
      no offer is touched.
    - It stores the response and bumps `survey_daily.submitted_bug` in **one
      transaction**.
    - **409 `surveys_off`** / **`bug_reports_off`** while either switch is off.
    - The `bug_report` bucket (above); **429** with `Retry-After`, and its warning omits
      the user id.
    - **Never audited and never logged with an identity**, exactly like the other survey
      routes (Governance, below): its system-log rows carry no `user_id` and no actor
      snapshot, and it is silent for presence (§14.5).
  - **`GET /api/me`** gains **`bugReports`** (above).
  - No MCP tool (§25): survey and bug data never leave through agent access.
- **Governance.**
  - **Visibility (invariant 2) still holds.** The page path can name a challenge or a
    solution (`/challenges/…`), including a namespace-restricted one. It is shown **only
    to platform admins**, who already see every item. No other surface shows it, and
    nothing in a report is rendered as a link.
  - **Anonymity is the survey's, knowingly weakened.** A page path (a user's own profile,
    or the edit page of their own anonymous challenge), plus the date, the segment and
    the free text, can point to the reporter. The card's sub-line says what is attached,
    and the trade-off is accepted (*Accepted trade-offs*, below). The page path never
    names an anonymous author: it names an item, and the item's masking (§9) is
    untouched.
  - Retention: indefinite, like every response. The only removal is the §14.11 admin
    delete.
- **Migration 0047:**
  - widens the `survey_responses.trigger` CHECK to `('feature', 'visit', 'self', 'bug')`;
  - adds `survey_responses.page_path text NULL` (`CHECK (char_length(page_path) <= 512)`)
    and `survey_responses.app_version text NULL`;
  - adds two shape CHECKs: `trigger <> 'bug' OR (free_text IS NOT NULL AND feature IS
    NULL)`, and `trigger = 'bug' OR (page_path IS NULL AND app_version IS NULL)`;
  - adds `survey_daily.submitted_bug int NOT NULL DEFAULT 0`;
  - seeds `platform_settings` `bug_reports_enabled = true` (`ON CONFLICT DO NOTHING`).

  Idempotent per the `db/migrations` README. No grant changes: the existing grants cover
  the new columns, and `survey_responses` still has no UPDATE.
- **Tests** (shipped with the change):
  - **Unit (`@innobox/shared/survey`):** the `bugReports` gate (each switch, Quick start
    not seen, the random opt-out not hiding it); the picker options with and without Bug;
    bug-report validation (required, trimmed, the 2 000 cap); the page-path sanitizer
    (query and fragment stripped, `/api/` rejected, a non-`/` start rejected, the 512
    cap); the bug-button click decision for cases 1–4, including the cooldown and the
    random-offer disabling of the non-Bug options; the Source filter and the bug-aware
    withholding in the summary and feed builders; presence silence and the system-log
    masking of the bug route.
  - **Integration (`*.dbtest.ts`):** a bug submit stores `trigger = 'bug'`, a null
    feature, the text, the path and the server version, with no answers and **no user
    reference**; it bumps only `submitted_bug` and touches neither cooldown stamp;
    `fromOffer` clears an open `self` offer, answers 409 for no offer or a random one,
    and sets `via` correctly; 409 `surveys_off` / `bug_reports_off`, 422 for an empty
    description, 429 past 3 a minute; the admin `source=bug` filter, `bugCount`, and
    withholding that lists bug reports while survey comments are under 5; the delete
    audit row carries `trigger` and neither the text nor the path;
    `bug_reports_enabled` on the settings GET/PATCH, audited; the migration's CHECKs (a
    bug row without text, and a non-bug row with a path, both fail).
  - **e2e** (`e2e/survey.spec.ts`): the bug button is absent when signed out; signed in,
    clicking it opens the card titled *Report a bug* with Bug selected and no star
    questions; Submit is disabled until text is typed; a submit shows the thank-you, and
    the button still works afterwards (no cooldown). From the bug card, picking *InnoBox
    in general* starts an on-demand survey (the star questions appear); once that survey
    is submitted, the bug card's non-Bug options are disabled with the date hint. *Give
    feedback* then Bug shows Bug mode, and a submit ends the offer (*Take the survey* is
    gone). An admin sees the *Bug reports* Source, the funnel's bug line and the header's bug
    count; turning the **Bug reports** switch off hides the button and the endpoint answers
    409. (Results lag by a day, so a report sent during the run is not listed yet: the feed's
    **Bug** tag, page path and version are covered by the integration suite with backdated
    rows.) The dev sign-in's `surveys_enabled = false` default
    does not hide the button, so the specs that take screenshots are updated where it
    shows.

#### Opting out

- **Profile → Feedback** (after the notification preferences, §13.5). Row 1, **Ask me for
  feedback**, is the §2.2 preference pill switch (On/Off word, on-left travel, optimistic
  flip, inline-error revert). It governs **random prompts only**. Helper copy — on:
  *"Now and then, at most once a month, InnoBox asks how it's doing. Answers are
  anonymous."*; off: *"You won't be asked to take surveys."* Row 2 is **Give feedback
  now** (above).
- **Default on** for every existing and new user (the column default).
- **Instant.** Switching off (`PATCH /api/profile { surveysEnabled: false }`) clears an
  open **random** offer at once (an open on-demand offer survives). Switching back on
  does **not** reset `survey_last_shown_at`.
- **"Don't ask me again"** makes the same change, closes the card and toasts *"Got it —
  no more surveys. You can turn them back on in your profile."*
- Not audited, like every profile preference.

#### Response content & segment

Stored on submit in **one transaction**: (1) re-read the open offer — **409
`no_open_survey`** if none or expired; (2) validate every `question_key` against the
offer (the four general keys, its rotating key, and the two feature keys only when it
has — or, for `self`, the user picked — a feature) and every star an integer 1–5 —
**422** otherwise, or when nothing was answered; (3) insert the `survey_responses` row
(`answered_on` = the current **UTC date**) and its `survey_answers`; (4) clear
`survey_offer`; (5) bump the `survey_daily` counters. Free text is trimmed (empty →
null), stored, and **always rendered as plain text**.

**Segment**, computed server-side at submit from the SCIM-resolved roles (§4,
invariant 1), highest wins: **`admin`** — a platform admin or a namespace admin of any
namespace; **`committee`** — a committee member of any namespace; **`member`** —
everyone else (assignee is per-challenge and folds into `member`).

#### Data model (migration 0037)

- **`user_feature_uses`** — `user_id` (FK → `users`, `ON DELETE CASCADE`), `feature`
  (text, a catalog key), `first_used_at` (timestamptz, default `now()`); **PK
  `(user_id, feature)`**; written with `INSERT … ON CONFLICT DO NOTHING` — a fresh insert
  is a first use.
- **`users`** gains `surveys_enabled` (`boolean not null default true`),
  `survey_last_shown_at` (timestamptz), `survey_offer` (jsonb — `{ surveyVersion,
  trigger: 'feature'|'visit'|'self', feature, rotating, closed }`), and
  `survey_self_shown_at` (timestamptz).
- **`survey_responses`** — **no user column and no timestamp**: `id` (uuid,
  `gen_random_uuid()` — random, so ordering by id reveals nothing), `answered_on`
  (`date`, the UTC date of submission), `survey_version` (int), `trigger` (CHECK
  `feature|visit|self`, widened to `bug` by migration 0047, which also adds the
  bug-only `page_path` and `app_version` — *Bug reports*, above), `feature` (text null), `segment` (CHECK
  `admin|committee|member`), `via` (CHECK `popup|menu`), `free_text` (text null, CHECK
  ≤ 2 000 chars). Indexed on `answered_on`. **Immutable** — no UPDATE path; the only
  delete is the §14.11 admin delete.
- **`survey_answers`** — `response_id` (FK → `survey_responses`, `ON DELETE CASCADE`),
  `question_key`, `stars` (smallint, CHECK 1–5); **PK `(response_id, question_key)`**;
  one row per **answered** question, never a 0.
- **`survey_daily`** — the funnel counters, aggregate only: `day` (`date` PK), `shown`,
  `closed`, `submitted`, `submitted_from_menu`, `shown_self`, `submitted_self` (int, not
  null, default 0), bumped with `INSERT … ON CONFLICT (day) DO UPDATE`. **No user or
  feature dimension**, so the funnel can never be joined back to a person. On-demand
  surveys bump only the `_self` columns; bug reports bump only `submitted_bug`
  (migration 0047).
- **`platform_settings`** gains `survey_enabled` (default true), and `bug_reports_enabled`
  (default true, migration 0047).
- `answered_on` and `survey_daily.day` are `date`, a deliberate carve-out from §2.1
  invariant 10 (precedent: the §14.5 `presence_daily` table): a time of day would
  defeat the anonymity. They are UTC calendar dates and are displayed **verbatim** in the
  platform's EU/US date order, never converted through a time zone.
- **Grants to `innobox_app`:** `user_feature_uses` SELECT/INSERT/DELETE;
  `survey_responses` and `survey_answers` SELECT/INSERT/DELETE, **no UPDATE**;
  `survey_daily` SELECT/INSERT/UPDATE.
- **Backfill** `user_feature_uses` from the sources in the catalog table, earliest known
  timestamp per user × feature.
- **Launch stagger.** Every existing active, onboarded user gets
  `survey_last_shown_at = now() − random() × 30 days`, so eligibility spreads over the
  month after release instead of everyone becoming eligible on day one. Idempotent: it
  touches only rows whose `survey_last_shown_at` is null and is guarded by a one-shot
  marker in `platform_settings`, so a re-run never re-staggers. These stamps are not
  "shown" in the funnel — `survey_daily` starts empty.

#### API

All auth-required (401 otherwise), Origin-checked mutations (§2.4).
- **`POST /api/me/features/used { feature, canShow }`** → `{ firstUse, survey }` —
  records the first use, then (fresh insert, eligible, `canShow`) rolls and, on a win,
  opens the offer. **422** for an unknown key. `mutation` bucket.
- **`POST /api/me/survey/check { canShow }`** → `{ survey }` — the 90-day fallback;
  AppShell calls it once per full page load, after the §13.9 decision, only when
  `canShow` is true and no offer is open. `mutation` bucket.
- **`POST /api/me/survey/start`** → `{ survey, created }` — the on-demand path: returns an
  open offer as is (`created: false`), otherwise, in one guarded transaction (user row
  locked, gates re-checked), stamps `survey_self_shown_at`, stores the `self` offer and
  bumps `shown_self`. **409 `surveys_off`** / **409 `cooldown` `{ nextAt }`**. New
  **`survey`** bucket (10 / min).
- **`POST /api/me/survey/close`** → `{ ok }` — first close of a random offer sets
  `closed` and bumps `survey_daily.closed`; later closes and `self` closes bump nothing.
  **409 `no_open_survey`** when nothing is open. `mutation` bucket.
- **`POST /api/me/survey/responses { answers: { [questionKey]: 1..5 }, freeText?, via,
  feature? }`** → `{ ok }` — as above. **409 `no_open_survey`**, **422** on validation.
  `survey` bucket.
- **`POST /api/me/survey/bug { description, pagePath, fromOffer }`** → `{ ok }` — a bug
  report (*Bug reports*, above). `bug_report` bucket.
- **Offer payload:** `{ surveyVersion, trigger, feature: { key, label } | null,
  questions: [{ key, text, section: 'general' | 'feature' }], shownAt, expiresAt }`, the
  questions resolved server-side from the catalog.
- **`GET /api/me`** carries `openSurvey` (the offer payload or null — null whenever the
  switch is off) and `selfSurvey` (null while the switch is off, else `{ nextAt }`, null
  when a survey can start now), and `bugReports` (both platform switches on).
  **`GET|PATCH /api/profile`** carries `surveysEnabled`.
  AppShell invalidates its cached `me` after start, close, submit and opt-out.

#### Governance, privacy & lifecycle

- **Never audited or logged with an identity.** Opening, closing, first uses and
  submissions write **no audit row**. The survey routes write their §14.7 system-log
  rows (a 409/422/429) **without `user_id` and without the actor snapshot**, and the
  §2.4 rate-limit warning for these routes omits the user id: a named, exact-time row
  next to a date-only response would otherwise identify it. Every survey route is
  **silent for presence** (§14.5).
- **Visibility (invariant 2)** — features are product areas, never challenges or
  namespaces; nothing in a survey names an item.
- **Invariant 1** — untouched: the segment reads the resolved roles; nothing in RBAC
  reads survey data.
- **GDPR erasure (§3)** deletes `user_feature_uses`, resets `surveys_enabled` to its
  default, and clears `survey_last_shown_at`, `survey_offer` and
  `survey_self_shown_at`. `survey_responses` are **untouched** — they reference no one.
- **Deactivation** keeps all state; an inactive user is never eligible.
- **Retention** — responses are kept indefinitely; the only removal is the §14.11 admin
  delete.
- **What "anonymous" guarantees.** It holds against **the application** — no screen, API
  payload, export, audit row or log line links a response to a person, and the size-5
  threshold (§14.11) stops filters from singling one out. It is **not** a guarantee
  against someone with direct database access, who could match a response's date,
  segment and feature against `survey_last_shown_at` in a small population; and **free
  text can identify its author** whatever the storage. Both are accepted. Before
  enabling the survey, operators may want their privacy officer or works council to
  review it, as for §14.5.
- **Accepted trade-offs.** First uses are client-reported (a user can forge only their
  own); a trigger that lands on a blocked moment is consumed for good (the 90-day
  fallback keeps nobody out forever); features without history (`search`,
  `leaderboard`) are "first used" again after release (the stagger absorbs it); a
  `SURVEY_VERSION` change drops open offers; the funnel cannot be filtered by segment or
  feature — the cost of keeping it free of per-user rows. **Bug reports are less
  anonymous and less rate-limited:** the page path and app version make a report easier
  to trace back, and the size-5 withholding is skipped for them so admins can act on
  them (§14.11). The card says what is attached. Their 3-a-minute and 20-a-day limits
  live in the web process (§2.4), so they reset on restart; an admin can delete noise.

#### Tests

- **Unit:** the eligibility predicate (opt-out, switch, inactive, scrubbed, quick start
  not seen, the 14-day grace, the 30-day floor, the 90-day fallback, `canShow`, an open
  `self` offer); the roll with an injectable RNG; offer composition (general + rotating
  + feature, no-feature fallback, `self`); response validation (keys against the offer,
  star range, empty submission, free-text cap, `feature` required for `self` and
  rejected otherwise); segment derivation; the on-demand gate (switch off, cooldown at 6
  vs 7 days, bypassed opt-out/grace/floor); catalog integrity (unique keys, every
  feature labelled, retired keys resolvable); presence silence of the survey routes;
  the system-log masking of the survey routes.
- **Integration (`*.dbtest.ts`):** `features/used` — first use vs repeat, ineligible
  first uses consumed, `canShow = false` never rolled, exactly one of two concurrent
  winners; `survey/check` at 89 vs 90 days and the used-feature pick; close bumps once;
  submit — the response row has **no user reference**, the offer is cleared, 409 after
  expiry/opt-out/switch-off, 422 on bad keys; `start` — returns an open offer unchanged,
  stamps and counts once under concurrency, 409 `cooldown`/`surveys_off`; no random roll
  while a `self` offer is open; the opt-out keeps a `self` offer and clears a random one;
  erasure clears the per-user state and leaves responses intact; the migration's
  backfill, stagger and idempotency.
- **e2e** (`e2e/survey.spec.ts`), with a forced-win RNG seam behind the dev-auth
  production guard: a first-use action shows the card; ✕ closes it and *Take the survey*
  is in the menu; reopening and submitting shows the thank-you and the menu item goes;
  *Don't ask me again* flips the profile switch to Off; with the §13.9 notice due, a
  first-use action produces no survey; at mobile width the card is a bottom sheet with ✕
  and Submit visible; *Give feedback now* opens the on-demand card, a picked feature
  shows its questions, and after submit the button is disabled with the next date; the
  colophon's *Have your say* is absent signed out, opens the card signed in, survives a
  close and reopens the same offer. Dev sign-in sets `surveys_enabled = false` by
  default so other specs and screenshots stay free of the card, and the
  `discovery.spec.ts` colophon assertion keeps matching the *Created by* line.

---

## §14 Administration

The **Administration console** (`/admin`) is the hub: namespace admins and platform
admins land here (platform-admin-only cards — settings, audit, system banner §14.6,
system log §14.7, channel webhooks §12.4, identity sync §14.10, survey results
§14.11, the trash §10.4, public submissions §24.5, real user monitoring §14.12, feature
ideas §38.5 — are hidden from namespace admins, §4). Its sub-pages — the triage queue
(§14.1), platform settings (§14.3), the audit browser (§15), the system log (§14.7), real
user monitoring (§14.12) and feature ideas (§38.5) — each render a
**breadcrumb** above the page title, via a shared component: **Administration** (a link back to `/admin`) › *current
page* (the trailing crumb is plain text, not a link). Every present and future
`/admin/*` sub-page carries it, so the way back to the console is consistent. The
breadcrumb occupies the slot the static "Administration" eyebrow holds on those
sub-pages today — the eyebrow is superseded by the breadcrumb's leading crumb (no
duplicate "Administration" label). It appears **only once the viewer has passed that
page's access gate** (`gate === "ok"`) — never on the loading or restricted
(forbidden) states, where the page title alone remains. The crumb link is styled on
the existing brand link tokens; the separator is a `›` glyph.

### §14.1 Namespace triage queue (namespace admins; platform admins everywhere)

A filterable queue of the namespace's challenges: columns number, title, author
(masked when anonymous until revealed §9; a co-author team in its compact form,
§39.7), status, impact area, **topics** (§34.6), assignee, hype (the
§26 number, while hype is on), **reach** (the §41.4 number with the people count,
*"120 · 8"*), created.
**Sort:** newest first by default; the **Reach** column header sorts by reach,
descending, and pressing it again restores newest first — a server-side `sort`
parameter, because the queue is paginated (§41.5). It is the queue's only sort.
Filters: author name (matches non-anonymous items only, and any member of a co-author
team, §39), **assignee — Any,
"Unassigned", "Assigned to me", or a specific person (searchable)**, status, number,
**topic — Any, "No topic", or a topic** (retired ones included and marked, §34.6).

**Row interaction — the whole row opens the item.** Clicking anywhere on a row
navigates to the item exactly as its title link does (a challenge's detail page here;
the parent challenge's detail on the Solutions tab), **in place** (no new tab). The
title stays a real link so keyboard and screen-reader users keep a focusable target,
and a click that is part of a text selection does not navigate. The only zones that do
**not** navigate are the row's select checkbox and — on the Challenges tab — the inline
assignee field (its input, its clear control, and its results list).

**Inline assign (§7.3) — an inline editable assignee field**, not a separate dropdown
toggle: on a **non-terminal** challenge the Assignee column is a text field showing the
current assignee (name + avatar) or a grey **"Unassigned"** placeholder when none.
Focusing it selects the current name so typing immediately searches people (≥2 chars,
the same user search used elsewhere); picking a result assigns or reassigns; a clear
(**✕**) control in the field unassigns. Blur or Escape without a selection reverts the
visible text to the current assignee and changes nothing — the field never unassigns on
its own (no accidental unassign). Assigning, reassigning, and unassigning use identical
RBAC (namespace admins within their namespace(s), platform admins everywhere),
notifications, assignee auto-follow, and audit as the detail-page assignment. On
**terminal** statuses assignment is unavailable (§7.3 `canAssignAtStatus`): the column
renders the assignee (or "Unassigned") as **read-only text**, with no field.

**Search results overlay above the queue.** Every user-search results list on this page
— the inline row assignee, the specific-person assignee filter, and bulk-assign —
renders in an overlay layer positioned to its field and stacked above the queue, so
results are never clipped by, nor pushed under the edge of, the surrounding list/card.

**Bulk actions** over a selection: bulk assign,
bulk status set (admin override semantics — every status but `duplicate`, which needs an
original and is marked one challenge at a time from its detail page, §42.3 — each item
audited individually, and each
item firing exactly the §12.1 notifications its single-item equivalent fires — events
3–5 for a status change, event 7 for an assignment, event 18 for a first entry into
`valid` — one per item, after commit), and **Add topic** / **Remove topic** (§34.6 —
per-item outcomes `ok`, `unchanged` or `topic_limit`, each changed item audited on its
own and firing event 18 as its single-item equivalent would).

Permanent
delete (§10.3) is deliberately **not** a bulk action — it is one item at a time, from
the detail page. **CSV
export** of the current filtered view — identities of anonymous authors are masked in
the export, and a co-author team fills the author cell with every member in order,
separated by `; ` (§39.7); a **Topics** column carries the topic names joined by `; `
(§34.6); a **Reach** column after it carries the reach (§41.5); a **Duplicate of**
column after that carries a duplicate's original, when the exporter can see it (§42.5);
the rows follow the queue's current sort; every export is audited (who, filter, row
count).

**CSV formula neutralization.** Every exported cell is user- or directory-supplied text
(titles, names, impact areas), and spreadsheet applications run a cell that begins with
a formula trigger. So any cell whose value begins with `=`, `+`, `-`, `@`, `|` (the
legacy DDE trigger), a tab, or a carriage return — or with whitespace followed by any of
those (some applications trim first, then evaluate) — is prefixed with a single quote
(`'`) **before** the usual RFC 4180 quoting. The rule applies to **every** cell, header row included, with no per-column
exceptions, so a new column cannot be forgotten. The visible cost is that such a value
shows a leading `'` in tools that don't hide it (e.g. a title `- Reduce costs` exports
as `'- Reduce costs`); the export is for people to read in a spreadsheet, not for
machine round-tripping, so that trade-off is accepted.

**Tabs — Challenges & Solutions.** The default **Challenges** tab is the queue
described above. A second **Solutions** tab lists the namespace's **`proposed`**
solutions — the state awaiting committee/assignee attention (§8.2) and counted by the
§14.4 badge: columns number (`SOL-<n>`), parent challenge (`CH-<n>` + title), author
(masked when anonymous until revealed §9; a team in its compact form, §39.7), impact
area, namespace, proposed date;
clicking anywhere on the row (the whole-row behavior above) opens the solution detail,
where status changes live (§8.2 — no admin-only triage step for solutions, so the tab
is navigational, not a transition surface). Solution rows have no checkbox or assignee
field, so the entire row is a navigation target.
Identical RBAC and visibility filtering to the Challenges tab (namespace admins within
their namespace(s), platform admins everywhere; invariants 2–3). Bulk actions and CSV
export remain challenge-only in v1. Dates on both tabs render through the shared
formatter (EU/US, §14.3).

### §14.2 Moderation

Comment soft-delete (§10.2), anonymity reveal (§9), admin status override (§7.2/§8.2),
visibility change (§4.3) — all namespace-admin powers, all audited. **Permanent delete
of a challenge or solution (§10.3) is the exception: platform admin only, never
delegated per namespace.**

### §14.3 Platform settings (platform admin)

- Attachment limits (one card): max per item (default **5**, range 1–50); max upload
  size (default **10 MB**, range **5–200 MB** — floor raised from 1 so chunking stays
  coherent); **chunk size (default 5 MB, `5 MB ≤ chunk ≤ max upload size`)** — the
  frontend slices any file larger than this and uploads it chunk-by-chunk through the
  server (§11). All three are integers (MB); the 5 MB chunk floor is the S3-multipart
  part minimum.
- Impact areas: add / rename / retire / **delete** (seeded Client, Internal,
  Accelerator). Retire is a soft flip of `active` — a retired area stays on
  historical challenges but leaves the submission form (§5). **Delete** permanently
  removes the row and is available **only for a retired area** (an active area's
  Delete control is hidden); platform-admin only, and — like every write here —
  audited. Behavior:
  - A retired row that **still has challenges** shows a **reassignment-target
    dropdown** next to its **Delete** control (a retired row with none shows just
    Delete). The dropdown lists **active** areas only, excluding the area being
    deleted and excluding **Client** (challenges can't be bulk-moved *into* Client —
    each would need a `client_name` that a bulk move can't supply).
  - **No challenge references the area** → Delete is enabled with no target needed;
    confirm dialog *"Permanently delete <Area>?"*.
  - **N challenges reference it, no target chosen** → Delete is **disabled**, tooltip
    *"N challenges still use this area — choose an area to move them to"*; the API
    enforces this too (a no-target delete of a referenced area is **rejected**, not a
    silent partial action).
  - **N challenges reference it, a target chosen** → on confirm (*"Move N challenges
    to <Target> and permanently delete <Area>?"*) all N challenges are reassigned to
    the target and the area row is deleted, **in one transaction** (all-or-nothing).
  - Solutions have **no** impact area of their own (§5) — they inherit it from their
    parent challenge, so reassigning a challenge carries its solutions along; nothing
    on a solution row changes.
  - The destination is never Client, so every reassigned challenge's `client_name` is
    **cleared** to `null` as part of the move — a client name is meaningless on a
    non-Client challenge (§5).
  - Reassignment is **admin maintenance, not an author content edit** (§10.1): it
    bumps `updated_at` only, does **not** stamp `edited_at`, and fires no
    notification.
  - Safe against races: a retired area can never gain a new reference (submission
    requires an **active** area, §5/§6.1), so its reference count only decreases; the
    zero-reference delete runs as a single guarded statement.
  - **Audit** (§15): the deletion writes an `impact_area.deleted` event
    (`before: { name, active }`, plus the reassignment target and moved-challenge
    count when challenges were transferred); each reassigned challenge additionally
    gets its own `challenge.edited` diff (`impactAreaId`, and `clientName` when it is
    cleared).
- **Topics** — the §34.2 card, directly below Impact areas: add / edit (name and
  description) / retire / reactivate / **delete** (retired topics only), at most 100
  active, each row with its challenge and follower counts. No seed. Audited as
  `topic.*`.
- Date display format: EU (dd/mm/yyyy, 24-hour) or US (mm/dd/yyyy, AM/PM).
- Namespace management: create / rename / archive; role mappings (Entra group →
  namespace role / platform admin).
- **Innovation board** — the §45.2 card: the people who read new challenges and
  solutions before review and are told about each one. Add (a people picker, up to 20
  at a time) and remove; at most 100 members. Audited as
  `innovation_board.member_added` and `innovation_board.member_removed`.
- Notification sender: connect/disconnect the Microsoft 365 service mailbox
  (delegated Graph consent flow via the dedicated "InnoBox Email" app registration,
  §12.1), author the branded HTML wrapper, test-send.
- **Channel webhooks** — per-namespace Teams Workflows / JSON webhooks, managed on their
  own Administration console card (§12.4).
- **AI provider** — the §22 connection to Open WebUI or OpenAI: provider, base URL, API
  key (write-only), model, test, enable, the restricted-content and per-task switches,
  timeouts and display name (§22.4).
- **Featured challenges** — the maximum number of challenges pinned to the Home
  dashboard at once (§13.2): integer, default **3**, range **1–6**. Lowering it unpins
  nothing; new pins are refused until the count is below the new limit. Audited as
  `settings.featured_limit_changed` (`after: { limit }`), following the existing
  `settings.<name>_changed` pattern.
- **Gamification** — one switch, *Points, levels and badges*, **off by default**: shows
  or hides every §23 surface and the Points leaderboard metric; points keep accruing
  while it is off (§23.10). Audited as `settings.gamification_enabled_changed`.
- **Public submissions** — the §24.2 card: the *Accept public submissions* switch
  (**off** by default; it can be turned on only with `PUBLIC_INTAKE_KEY` set, a privacy
  notice entered and an e-mail transport available), the privacy notice, and the
  read-only public address. Audited as `settings.public_submissions_changed`.
- **AI agents (MCP)** — the §25.10 card: *Allow AI agents to connect* (**off** by
  default), *Allow restricted content over MCP* (**off** by default), *Unverified
  applications* (which ones may ask a person for a connection — by default only those
  on the person's own computer, §25.14), the
  access- and refresh-token lifetimes, the read-only server URL, and the registered
  clients with Verify / Remove verification and Block / Unblock. Audited as
  `settings.mcp_changed`, `mcp.client_verified`, `mcp.client_unverified`,
  `mcp.client_blocked` and `mcp.client_unblocked`.
- **Hype** — one switch, *Weekly hype*, **off by default** (§26.8): shows or hides
  every §26 surface and closes the hype route; existing hypes, awards and badges are
  kept. Audited as `settings.hype_enabled_changed`.
- **Real user monitoring** — the `rum_enabled` switch (**off** by default) and the
  `rum_sample_rate` (100 / 50 / 25 / 10 / 1 %, default 100). Both are edited on the
  monitoring page itself (`/admin/monitoring`, §14.12), not here; the settings page
  carries only a link. Audited as `settings.telemetry_changed`.
- **Feature ideas** — the `feature_ideas_enabled` switch (**on** by default, §38.11):
  whether people who are not platform admins can propose features on What's new's
  *Coming soon*; the list and its upvotes are always on. Edited in the action slot of the
  console's **Feature ideas** card, not here; the settings page carries only a link.
  Audited as `settings.feature_ideas_enabled_changed`.

All settings changes are audited.

### §14.4 Triage attention badge

Admins carry an at-a-glance **attention bubble** on the **Triage** and
**Administration** nav items (§2.2). It shows the count of **unseen actionable
items** — challenges in `awaiting_triage` plus solutions in `proposed` (§14.1) —
whose `status_changed_at` is later than the viewer's `users.triage_seen_at`, scoped
to the viewer's namespaces (platform admins: all), as **one shared count** shown
identically on both nav items. It renders `1`–`9`, then **`9+`** for ten or more, and
is hidden at zero. Committee members and other non-admins never see it (triage is a
namespace-admin function, §7.2).

- **Meaning.** The badge tracks *what an admin has not yet looked at*, not the
  backlog size. A first-ever view (null `triage_seen_at`) counts everything currently
  actionable; using `status_changed_at` means an item that returns to an actionable
  state (e.g. an admin override back to `awaiting_triage`) re-surfaces.
- **Clearing.** Opening the triage queue (`/admin/triage`, either tab) issues
  `POST /api/admin/triage/seen`, stamping `triage_seen_at = now()` for the actor; the
  count then reads 0 on both nav items until a **new** actionable item arrives.
  Merely opening the queue clears it — acting on the items is not required.
- **Freshness.** Carried by the §12.2 pulse (`attention`, `null` for non-admins), so it
  follows the pulse cadence and pauses with it while the tab is hidden.
- **Safety.** The value is a bare integer — no title, author, or namespace leaks —
  and obeys the same namespace scoping and visibility filtering as the queue
  (invariant 2).

### §14.5 Currently online (platform admin)

A collapsible **"Currently online"** card in the Administration console's
platform-admin section (alongside Namespaces, Role mappings and Delete user info),
answering *who is using InnoBox right now* and *how adoption is trending*. **Platform
admins only** — namespace admins and committee members never see it, and there is no
non-admin surface for presence anywhere in the app (§13.8).

#### What counts as activity

- **User-initiated requests only.** Page navigations and mutations stamp
  `users.last_seen_at`; **background pollers never do** — the §12.2 pulse, which feeds
  the bell, the attention badge (§14.4) and the banner, polls every 30 s, so counting it would
  make "online" mean "has a tab open somewhere" and every user who ever left InnoBox
  open would read as permanently active. Reading counts as using: a challenge detail
  `GET` is activity, `GET /api/notifications` is not. The implementation board's read
  (§46.8) is silent as well: an open board repeats it every 30 s, and the read that opens
  the page is the same route and method, so the allowlist cannot tell them apart and the
  route is not on it. Opening the board therefore stamps nothing and sets no location —
  the under-count this section accepts. A move made on the board is a solution status
  change and stamps as one.
- **Explicit allowlist, not a denylist.** Routes that stamp presence are enumerated;
  anything unlisted is silent by default. A new polling widget can therefore never
  quietly pollute presence by being forgotten — the failure mode is an under-count,
  which is the safe direction.
- **Write path.** Stamped in the node layer (`getSessionUser()`), **fire-and-forget**
  and **throttled to one write per user per 60 s** — it must never add latency to, nor
  fail, the request that triggered it. Middleware is edge-runtime and does no DB work
  (§5 of `ENTRA_AUTH_SPEC.md`), so it is not the hook. The 60 s throttle caps timestamp
  precision at a minute, which the relative "active 48m ago" copy tolerates.

#### Card contents

Four blocks, top to bottom:

1. **Active-users chart.** Three lines over **UTC days**, read from `presence_daily`:
   **Daily active** (distinct users that UTC day), **Weekly active (rolling 7 days)** and
   **Monthly active (rolling 30 days)** — the last two from the daily snapshot below.
   Drawn with **Apache ECharts** through the shared chart wrapper (below), the same
   wrapper the survey satisfaction trend uses (§14.11). Days are **UTC** buckets (the
   store-UTC-convert-at-display rule, §2): the point for 13 July is a UTC day, not the
   viewer's local day, and the axis and tooltip say "(UTC)".
   - **Series.** Daily `--accent` solid, Weekly `--anchor` dashed, Monthly `--muted`
     dotted — a dash pattern as well as a colour, so no line is told apart by colour
     alone. A clickable legend hides and shows a series.
   - **Date axis.** A real time axis whose ticks adapt to the visible span. Tick labels
     are the short day-month in the platform's EU/US order (`13/07` / `07/13`), formatted
     from the bare `YYYY-MM-DD` by the shared calendar-day formatter — **never through a
     time zone**, which would shift every label west of UTC back a day (the same rule as
     the §13.9 release dates and the §14.11 survey dates).
   - **Tooltip.** Hover (tap on touch) anywhere over a day shows its three values:
     *"13/07/2026 (UTC) · Daily active 42 · Weekly active 118 · Monthly active 260"*. A
     missing value reads "—".
   - **Zoom & pan.** The series is fetched **once, in full** (`range=all` — a few hundred
     rows a year). The **7d / 30d / 90d / All** buttons are **presets that move the zoom
     window** to the trailing 7, 30 or 90 days or the whole series; default **30d**, not
     persisted. A **slider** under the plot selects any window. On a fine pointer the
     plot also **pans by drag** and **zooms with the wheel only while Ctrl is held** — a
     bare wheel scrolls the page, never the chart. On a coarse (touch) pointer, drag on
     the plot does not pan, so a swipe over the chart still scrolls the page; the slider
     is the zoom control there. Zooming by hand **un-presses** the preset (no button is
     pressed until one is clicked again). Presets never refetch; **Refresh** refetches the
     series and keeps the current window.
   - **Gaps are breaks, quiet days are zeros.** The API returns **one point per UTC day,
     contiguous** from the first recorded day to today. A day with no activity is a **0**
     on the daily line — the rollup repairs any day still inside the 3-day detail window,
     so a missing `presence_daily` row is a day nobody was active, and a quiet weekend dips
     to zero instead of being skipped. A day with **no weekly/monthly value** (before the
     snapshot shipped, or a day the worker never swept, below) is a **break in that
     line** — never a zero, never interpolated across. A sample with a break on both
     sides is drawn as a dot, so a recorded value never vanishes between its gaps.
   - **Today** is the day in progress: its daily value is computed live from
     `user_activity_days`, and its weekly/monthly values are the live tile values, so the
     line ends exactly where the tiles stand.
   - **Cold start is explicit.** There is **no backfill** — the series begins the day
     tracking ships and grows one point per day. Under **7 days** of history the chart
     is replaced by a muted **"Not enough history yet — the chart starts filling from
     the day presence tracking shipped."** The preset buttons stay visible and simply
     cover the whole short series (`90d` and `All` are identical for the first three
     months); they are not hidden, so the control never changes shape under the admin.
     The weekly and monthly lines start later still — the day the snapshot ships — and
     until then the legend lists them and the plot draws the daily line alone.
2. **DAU / WAU / MAU tiles** — distinct users active in the **last 24 h / 7 d / 30 d**,
   as rolling windows labelled with those windows. Computed **directly from
   `users.last_seen_at`** (`last_seen_at > now() - interval`), needing no history table:
   a user last active three days ago counts in WAU and MAU but not DAU. The chart's
   weekly and monthly lines are this same formula, sampled once a day (below).
3. **Window selector** — **5m / 1h / 8h / 24h / 30d** for the list below. **Default 5m**,
   and the chosen window is **persisted to localStorage** per browser, like the console's
   card collapse state. Copy states the window in words ("Users active within the last 5
   minutes.").
4. **The list** — one row per user active inside the window, **most recently active
   first**: avatar bubble (§13.6), display name, e-mail, **current location** (below),
   and a relative **"active just now" / "active 48m ago"** pill. Above it, a
   **client-side search** filtering the fetched set by name or e-mail.
   - **No "Reach out" action.** Deliberately: the panel answers *who is around*, and
     InnoBox has no direct-message channel to hand off to.
   - **Cap 200** users per window, most-recent-first, with a muted **"showing 200 of
     412"** when truncated. No pagination — a longer list is a metrics question, and the
     tiles already answer it.

#### Current location (and its anonymity carve-out)

Each row shows where that user last was: a **route category** (`Challenges`, `Triage`,
`Administration`, `Leaderboard`, `Profile`, …) and, for entity routes, the entity —
`Challenge: CH-412 — Warehouse pick-path rework`. Platform admins see every namespace
(invariant 2 is satisfied by the gate alone), but **invariant 3 is not**, so:

- **Anonymous targets are masked to the bare category.** A row pointing at an anonymous
  challenge or solution renders plain `Challenges` — never the number or title. Pairing
  a named person with an anonymous item outside the audited reveal path (§9) is exactly
  the correlation channel §9 exists to close, and "who is looking at it" is one hop from
  "who wrote it".
- **Compose and edit routes are masked too** — `/challenges/new` and `/solutions/new`
  render `Challenges`, because "Emiliyan is on the new-challenge form" plus an anonymous
  challenge appearing minutes later is the same correlation with extra steps.
- **Current value only, never a history.** `users.last_route` is overwritten in place on
  the same throttled write. InnoBox stores no per-user browsing log, and this section is
  the reason that is a deliberate choice rather than an accident.

#### Freshness, retention & privacy

- **No auto-refresh.** The panel is a snapshot: it carries a **manual "Refresh"** button
  and a muted **"as of 10:04"** stamp, so a 5-minute window opened half an hour ago is
  visibly stale instead of silently wrong. Nothing polls; the admin's own refresh does
  not count as anyone else's activity.
- **Deactivated users** render **greyed** (the §13.6 deactivated bubble) with the same
  muted treatment as elsewhere. In practice they surface only in the longer windows —
  `getSessionUser()` cuts a deactivated account off, so they can generate no new
  activity. **Scrubbed users never appear at all** (§3 — the erasure wipes presence).
- **Service accounts are excluded** — the e-mail service mailbox (§12) is not a person
  and would sit permanently at the top of the list.
- **Retention.** `user_activity_days` — the only per-person presence history — is
  **purged beyond 3 days** by the worker's hourly housekeeping sweep, which first rolls
  each closed UTC day into `presence_daily`. What survives long-term is a **count per
  day with no user ids**. `users.last_seen_at` / `last_route` are single overwritten
  values, not a log.
- **Audited.** Each successful fetch of the **online list** writes one **`presence.view`**
  row (actor + window). Reads are normally unaudited in InnoBox (§13.8), but "an admin
  looked at who is online" is precisely the access a DPO asks about, and with
  auto-refresh off this is one row per deliberate load rather than a flood. The **chart
  series is not audited** — it is a count per day carrying no user ids, so it discloses
  nothing about any individual.
- **Disclosed in-panel.** A muted line states that presence is recorded from app
  activity, that per-person history is kept for 3 days, and that only platform admins
  can see it. Covert monitoring is not on the table; the wider DPIA / works-council
  position is an organizational decision outside this spec.

#### Weekly / monthly history (the daily snapshot)

A rolling 7- or 30-day distinct count cannot be rebuilt from `presence_daily`: distinct
users do not add up across days, and the per-person detail that could answer it is
purged after 3 days. Keeping 30 days of per-person detail instead would grow the
personal history tenfold, so the weekly and monthly lines are **sampled** rather than
reconstructed:

- **Two nullable counts on `presence_daily`** — `wau` and `mau` — beside `active_users`.
- **Written by the hourly housekeeping sweep, once per day.** The **first sweep of each
  UTC day**, after the daily rollup, writes the **just-closed day's** `wau` / `mau`
  with the tiles' own formula and person filter — `last_seen_at` within the trailing
  7 / 30 days; scrubbed users and the e-mail service mailbox excluded, deactivated users
  counted, as the tiles count them. If that day has no row yet (nobody was active), the
  snapshot inserts one with `active_users = 0`; it never touches `active_users`
  otherwise.
- **Why it is exact.** `last_seen_at` only moves forward, so "last seen within the
  trailing 7 days", measured at any instant, is exactly the number of distinct people
  active in the 7 days ending at that instant. The sampled window ends at the sweep —
  within the hour after midnight UTC, or later if the worker was down — rather than at
  midnight itself: a true rolling window, shifted by that lag, never a double count.
- **Write-once.** A value, once written, is never overwritten: a later sweep would
  measure a later window and silently move the point. If the worker does not sweep at
  all during the following UTC day, that day's `wau` / `mau` stay null and draw as a
  break. They **cannot be backfilled**, because nothing retains who was active then —
  which is the point.
- **Still non-personal.** Counts only, no user ids; `user_activity_days` retention stays
  at 3 days, the in-panel disclosure is unchanged, and the series stays unaudited.
  Leader-only and pure-DB like the rest of the housekeeping sweep, so it runs without
  Entra credentials.

#### The chart wrapper (shared)

Both admin charts — this one and the survey satisfaction trend (§14.11) — render through
one client component, `components/EChart.tsx`, on **Apache ECharts** (Apache-2.0,
§21.1). Highcharts was considered and rejected: it is not open source, and every
organization self-hosting InnoBox would need its own commercial licence.

- **Loaded lazily, tree-shaken.** The wrapper imports only the ECharts modules the two
  charts use (line and bar series; grid, tooltip, legend, slider and inside data-zoom,
  and aria components; the canvas renderer) from `echarts/core`, and loads them on first
  mount — only the Administration console downloads them. Nothing else in the app
  imports ECharts.
- **Canvas renderer.** Each chart is one `<canvas>` inside a container carrying the
  chart's class (`.presence-chart`) and a `data-testid`.
- **Brand tokens resolved, not referenced.** ECharts derives hover and emphasis shades
  from the colour value, so it cannot take `var(--accent)`. The wrapper reads the §2.2
  tokens it needs (colours, `--font-body`) with `getComputedStyle` and passes the
  resolved values to the chart's option builder. It **re-applies** them whenever
  `<html data-theme>` changes — the theme toggle flips it at runtime — and resizes with
  its container. Disposed on unmount.
- **UTC everywhere.** The wrapper always sets ECharts' `useUTC: true`; no chart can
  forget it. Date labels come from the shared calendar-day formatter
  (`formatCalendarDay`, moved out of the survey module into its own shared module now
  that two charts use it), which gains the short day-month form the axis ticks need.
- **Motion.** No animation under `prefers-reduced-motion: reduce`.
- **Accessibility.** ECharts' `aria` is on, and the container's label is a **one-sentence
  summary each chart's option builder writes** — what it shows, its date span and its
  latest values (*"Daily, weekly and monthly active users per UTC day, 75 days from
  01/08/2026 to 15/10/2026. Latest day: 42 daily, 118 weekly and 260 monthly active
  users."*). ECharts' own generated description is not used: it reads the raw axis values
  aloud, epoch timestamps included. There is no hidden data table.
- **Tooltips carry no user text.** Tooltip content is numbers and formatted dates only;
  the formatter escapes it anyway, because ECharts renders it as HTML.
- **CSP unchanged (§2.4).** Canvas drawing needs no `eval`, no inline script and no new
  source; the tooltip is styled through the CSSOM, which the policy does not govern.
- **Option builders are pure.** Each chart's option is a pure function of its points,
  the resolved tokens and the formatters, so it is unit-tested without a DOM.
- **No other charting dependency.** The unused `recharts` dependency is removed.

#### Tests

- **Unit:** the presence option builder (series styles; null `wau` / `mau` stay null so
  the line breaks; preset → zoom-window maths; Ctrl-only wheel zoom; no drag-pan on a
  coarse pointer; the preset un-presses after a manual zoom); the survey option builder
  (withheld averages break the line; markers under 3 points and on isolated points; no
  data-zoom); the short calendar-day form in both EU and US order.
- **Integration (DB):** the snapshot writes the just-closed day once and never again;
  inserts a zero row for a day with no activity without disturbing a later rollup;
  excludes scrubbed users and the service mailbox; runs after the rollup in the same
  sweep. The history endpoint returns contiguous days with `0` daily counts on quiet
  days, `null` weekly/monthly values before the snapshot, and today's live values.
- **e2e** (`e2e/admin-presence.spec.ts`): the chart container renders a canvas — or the
  "not enough history" note on a young install — and the preset buttons switch their
  pressed state.

### §14.6 System banner (platform admin)

A single, platform-wide announcement a platform admin posts, shown to **every
authenticated user** as a pill in the topbar between the search box and the bell
(§2.2). Deliberately **not** built on the notifications/outbox pipeline — it never
creates an inbox row and never sends e-mail, so "excluded from notifications" is
structural rather than a filter.

- **Storage:** one `settings` key, `system_banner` → `{ message, tone, url, expiresAt }`;
  the row's `updated_by`/`updated_at` record who set it and when. `message` is plain
  UTF-8, **≤ 120 characters**, escaped on render, no markup. `tone` ∈ `info | warning`
  (accent pill vs the warn token). `url` is **optional** — `https:` only, or a path
  relative to `PUBLIC_BASE_URL` (one that starts with `/` followed by neither `/` nor
  `\`: browsers resolve `/\host` as `//host`, a different origin) — validated
  server-side and rendered as a trailing **"Learn more →"** link.
- **Set / replace** — `PUT /api/admin/system-banner`, platform admin only: an
  unconditional upsert. Text, tone, link and duration replace whatever is active and
  the countdown **always restarts from the save** (`expiresAt = now() + duration`),
  whether the new duration is longer or shorter than the time that was left.
  **Duration** is exactly one of **1h / 4h / 8h / 1d (24 h) / 1w (168 h) / 30d (720 h)**
  — fixed options, no custom value. Audited `system_banner.set` (actor, message, tone,
  url, duration).
- **Clear** — `DELETE /api/admin/system-banner`, platform admin only: removes the
  banner immediately. Audited `system_banner.cleared`.
- **Expiry is lazy** — the banner is active iff `expiresAt > now()`, computed at read
  time by every reader; no worker sweep. **Singleton**: at most one banner; saving over
  an active one replaces it; there is no queue and no history beyond the audit rows.
- **Audience & scope:** every authenticated user, org-wide. No namespace scoping
  (namespace admins have no authority here), **no per-user dismiss**, and the
  unauthenticated Home (§13.2) never shows it.
- **Delivery:** carried by the §12.2 pulse — `banner: { message, tone, url, expiresAt }
  | null` — so a visible tab picks up a new, replaced or cleared banner within one pulse,
  a hidden tab on its return, and no second transport exists.
- **Rendering:** desktop — a width-capped pill that truncates on one line with an
  ellipsis (full text via `title`) and **never** grows under the bell/theme controls;
  mobile (the §2.2 narrow topbar) — its own full-width line below the search row,
  **wrapping** the full text, because touch has no hover and an ellipsis would hide the
  announcement. Hidden entirely when nothing is active (never an empty row).
- **Administration card:** a collapsible platform-admin card — text input with a live
  character counter, tone selector, optional link field, duration selector, **Save**;
  while a banner is active it also shows the live message, the remaining time and a
  **Clear now** button, and reverts to the empty state on its own once expired.

### §14.7 System log (platform admin)

An operational view of the **user-facing HTTP errors** the platform returned — the
issues users hit, and who hit them. This is **not the audit log**: it is high-volume,
**mutable** operational telemetry with retention, no append-only trigger and no
provenance guarantee. **Platform admins only** — linked from the Administration
console directly under Audit, never shown to namespace admins, and the API answers
**403** to anyone else.

- **What is recorded.** Every **5xx**; of 4xx only **403 / 409 / 413 / 422 / 429**
  (a 429 from the §2.4 rate limiter included). **401 never** (expired-session poll
  noise) and `/api/*` **404 never**. The web tier, plus one worker carve-out: the SCIM
  endpoints' **401 / 403** (`source = worker`) — a wrong provisioning token or SCIM URL
  is the first symptom of an Entra misconfiguration and is worth surfacing. Scan-
  pipeline failures are **not** recorded here (already audited, §11). Two further
  carve-outs: the §3 **sign-in relink refusal** (`409`, `error_code =
  signin_upn_conflict`, no user, candidate user ids only in the message), and
  **channel-webhook final failures** (§12.4, `source = worker`). The webhook rows have
  `method = POST`; `route = /webhooks/[namespace]`, `path = /webhooks/<namespace slug>`;
  no user; `status` = the receiver's HTTP status when one came back, otherwise **504**
  for a timeout and **502** for every other no-response failure (refused address, DNS,
  connect, TLS, undecryptable URL, missing key); `error_code` ∈ `webhook_http_error |
  webhook_redirect | webhook_timeout | webhook_network | webhook_blocked_address |
  webhook_undecryptable | webhook_key_missing`; and a one-line `message` naming the
  webhook name, the event and the item number, **never the URL**. Skipped deliveries
  and failed *test* sends are not recorded; webhook rows get no chip of their own and
  appear under *All* (and *5xx* when ≥ 500). The public CSP report sink
  (`/api/csp-report`, §2.4) is **excluded entirely** — none of its responses, 413 and
  429 included, is ever recorded. It is unauthenticated, and recording it would give
  anyone who can reach the proxy a write path into this table. **AI provider runtime
  failures** (§22.6) are recorded at most once per 15 minutes platform-wide, `source` =
  the calling process, with no user and no item number; **failed AI provider tests and
  model lists** from the admin card (§22.5) are recorded every time, as the admin, even
  though the test answers 200 — both carry the §22.6 provider diagnostic (host, resolved
  addresses, low-level cause) in `message`. The §13.10 survey routes
  (`me/features/used`, `me/survey/*`) are recorded **without `user_id` and without the
  actor snapshot**, so no named, exact-time row can sit beside a date-only survey
  response.
- **Client disconnects are never recorded.** A request whose client went away before
  the response (the browser navigated, reloaded or closed the tab, and Node raises
  `aborted` on the incoming request) is not an error anyone hit: neither the route
  wrapper nor the `onRequestError` net writes a row for it (so it never moves the nav
  badge or the `system.error` alert), and stdout gets one `info`-level `client
  disconnected` line instead of an `error` line with a stack. A failure the server raises
  on its own, including an outbound call it aborts on its own timeout, is still a 500 row.
- **Capture.** A `withSystemLog(routeTemplate, handler)` wrapper records, in the
  route's own context, both the error responses a handler returns and the errors it
  throws (stack to stdout, a JSON 500 to the client, a 500 row here). Next's
  `instrumentation.ts` `onRequestError` catches uncaught 500s on unwrapped routes (no
  overlap: a wrapped handler's throw never reaches it). **Fire-and-forget** — the
  insert is never awaited, a logging failure can never turn a response into a 500,
  and the 2xx path pays nothing.
- **Data** — `system_events` (§5): `status`, `method`, `route` (matched template),
  `path` (concrete, **no query string**), `user_id` (null = anonymous) plus a
  point-in-time `actor_name` / `actor_email` snapshot, `error_code`, a one-line
  sanitized `message` (**no stack trace**), `request_id`, `duration_ms`, `source`, and
  `client_ip` on SCIM rejections only (below). Never the body, the headers or the query
  string.
- **SCIM rejection detail.** The worker's SCIM 401/403 rows carry enough to tell *why*
  provisioning is being turned away, without ever storing the `Authorization` header
  or any token:
  - **`error_code` names the reason** — `scim_no_token` (no `Authorization` header, or
    an empty one), `scim_not_bearer` (a header whose scheme is not `Bearer`, or
    `Bearer` with nothing after it), `scim_token_mismatch` (a bearer token that does
    not match `SCIM_BEARER_TOKEN`), and `scim_forbidden` for a 403. Rows written
    before this change keep `scim_unauthorized` and read as *reason unknown*.
  - **Token fingerprints in `message`.** A fingerprint is the **first 8 lowercase hex
    characters of the SHA-256** of the token's UTF-8 bytes, exactly as compared. A
    `scim_token_mismatch` row names the **sent** token's fingerprint (and the
    whitespace flag below); the **configured** token's fingerprint is **not** written
    to the system log (changed in v1.16 — a stored, exportable 32-bit hint about the
    live secret bought little and belongs with the operator, not in a table). It is
    instead printed **once at worker start** on stdout (`scim bearer token loaded,
    fingerprint <8hex>`), where the operator who holds `deploy/.env` can read it, and
    the diagnosis is the same: compare the row's *sent* fingerprint with
    `printf %s "<token>" | sha256sum | cut -c1-8` of the value in Entra's Secret Token.
  - **Whitespace flag in `message`.** HTTP strips whitespace around a header value
    before the worker sees it, so a stray space or newline pasted at the *edge* of
    Entra's Secret Token never arrives. What can be seen is a **sent** token with
    whitespace *inside* it, and that is flagged. The configured side cannot carry
    edge whitespace at all: no request could ever match such a value, so the worker
    **refuses to start** with one (`ENTRA_AUTH_SPEC.md` §3 *Auth*).
  - **`client_ip`** — the real client address, chosen exactly as the SCIM rate
    limiter chooses it (`TRUST_PROXY` behind the bundled proxy, §2.4), so a call from
    Entra's provisioning service can be told apart from anyone else probing the
    endpoint. Stored in full (no /64 truncation). Web-tier rows and every other worker
    row leave it null.
  - Example messages: *"SCIM request rejected: token mismatch (sent a1b2c3d4)"*;
    *"SCIM request rejected: token mismatch (sent 0c1d2e3f; sent token contains
    whitespace)"*; *"SCIM request rejected: no token sent"*; *"SCIM request rejected:
    not a bearer token"*.
  - Nothing the caller controls reaches the row as free text: the reason is a fixed
    code, fingerprints are fixed-length hex, and the IP is the proxy-validated
    address. The row count is unchanged (one row per 401/403, as before) and stays
    bounded by the SCIM rate limit (§2.4).
  - The SCIM rows have no user, so GDPR erasure (§3) does not touch them; the
    90-day trim removes their IPs with the rest of the row.
- **Anonymity (invariant 3 — the §14.5 rule).** When the request targeted an
  anonymous challenge or solution, `path` stores the **route template only**
  (`/challenges/[number]`), never the concrete number: a named user paired with an
  anonymous item outside the audited reveal is exactly the correlation §9 closes. The
  wrapper resolves this at insert from the route's already-loaded entity and
  **defaults to masking when it cannot tell**.
- **GDPR erasure (§3)** scrubs `actor_name`/`actor_email` and nulls `user_id` on the
  erased user's rows — the table is mutable, so unlike `audit_log` it is not exempt.
- **Surface — `/admin/system-log`.** Status chips (All / 5xx / 403 / 413 / 422 /
  429; 409 and the worker 401s have no chip and appear under All), a debounced search
  box (trigram substring over path, error code, message, actor name/e-mail), a
  **From/To** date range (local day → UTC; To is inclusive end-of-day), a **`✕ clear
  filters`** control shown while any filter is active, and infinite scroll in pages
  of 100. Rows show a colour-coded status pill, `METHOD path`, the error code, the
  user (click to filter by them) and a relative time; clicking a row expands the full
  record, including **Client IP** when the row has one. The search box does not match
  on `client_ip`. `GET /api/admin/system-log?q&status&from&to&limit&offset`.
- **CSV export** — `GET /api/admin/system-log/export`, same gate: honours the active
  filters (exports what is on screen), includes a `client_ip` column, capped at
  **50 000** rows newest-first;
  `X-Total-Matching` / `X-Exported-Count` headers drive an in-app *"exported N of M —
  narrow the range"* notice when the filtered set exceeds the cap. RFC 4180 quoting,
  UTF-8 BOM. Audited `system_log.exported` (actor, filters, row count).
- **Retention.** The worker's hourly housekeeping sweep (§14.5) deletes rows older
  than **90 days**, so the date range only ever spans that window.
- **Nav badge & alert.** The System log entry shows a `1`–`9` / `9+` superscript of
  events recorded since the admin last opened the page (`users.system_log_seen_at`,
  stamped on visit — the §14.4 mechanism). A leader-only worker sweep (every 5 min)
  posts a **coalesced** `system.error` inbox row to each platform admin — one unread
  item whose count accumulates until read, watermarked in `settings.system_log_notify_at`
  so nothing double-counts. **In-app only, never e-mailed**, and exempt from the §12.1
  preferences.

### §14.10 Identity sync diagnostics (platform admin)

A collapsible **"Identity sync"** card in the Administration console's
platform-admin section. It answers *is Entra provisioning reaching InnoBox, and is it
sending what roles need?* — the first stop when a user reports "I signed in but I'm
not an admin". **Platform admins only** (hidden from namespace admins; the API
answers **403** to anyone else). Read-only and **not audited**: it shows counts and
group object ids, no personal data (unlike the §14.5 presence read).

- **Provisioned users** — rows with `scim_synced = true`, shown as *active* and
  *deactivated* counts. Reconciliation-created rows and JIT stubs (`scim_synced =
  false`) are excluded: they prove sign-in or the safety net works, not SCIM.
  Scrubbed rows are excluded (erasure clears `scim_synced`, §3).
- **Provisioned groups** — rows with `groups.scim_synced = true` (§5: set by every
  SCIM group write). Reconciliation's mirroring of a mapped group leaves it `false`,
  so a working safety net cannot mask missing group provisioning.
- **Mapped groups that never arrived** — every distinct
  `role_mappings.group_external_id` with **no `groups` row at all**, i.e. neither
  SCIM nor reconciliation has mirrored it (the same test as the role-mapping card's
  "Dead" flag). Each is listed with the mapped role and namespace and the fixed hint
  *"Assign this group to the enterprise application, or remove the mapping."* Nobody
  can hold that role until the group arrives (invariant 1). The bootstrap admin group
  (`INNOBOX_BOOTSTRAP_ADMIN_GROUP`) is not a role mapping and is not listed.
- **Last SCIM request** — `settings.scim_last_request_at` (§5). The worker stamps it
  on every SCIM request that **passes the bearer-token check** (any method, any
  outcome), at most **one write per 60 s** per worker process, fire-and-forget (a
  failed stamp never touches the SCIM response). Shown as a relative time with the
  absolute instant in a tooltip (shared formatter), or *"Never"*. Beside it, **last
  rejected SCIM request** — the newest worker 401/403 in the system log (§14.7;
  *"None in the last 90 days"* when absent). A wrong token shows up here while the
  accepted-request time stays stale. The rejection time is followed by its **reason**,
  taken from the row's `error_code` (§14.7): *"No token sent"*, *"Not a bearer
  token"*, *"Wrong token"*, *"Forbidden"*, or nothing for a row written before reasons
  were recorded. When the newest rejection is **later than the last accepted
  request** (or no request was ever accepted), one fixed hint for that reason sits
  under the line; once an accepted request is newer, the reason stays but the hint
  goes, because provisioning has since got through:
  - *No token sent* — *"The last rejected call carried no token. If it came from
    Entra, check that the proxy in front of this site passes the Authorization
    header through. The System log shows the caller's address."*
  - *Not a bearer token* — *"The last rejected call used a different kind of
    credential. In the enterprise application's Provisioning settings, put the SCIM
    token in Secret Token."*
  - *Wrong token* — *"The token sent doesn't match this deployment's SCIM token. The
    System log shows both fingerprints. Paste the deployment's token into Secret
    Token, or, if the token was just changed, check the new value is the one the
    running site was started with."*
  - *Forbidden* — no hint.
- **Fixed explanations** — at most one, chosen by the counts:
  - **Nothing synced yet** (provisioned users = 0 and provisioned groups = 0):
    *"Nothing has been provisioned yet. In the enterprise application's
    Provisioning settings, check that the Tenant URL is this site's address followed
    by /scim/v2, that the Secret Token matches the deployment's SCIM token, and that
    provisioning has been started (status On). Then use Provision on demand for one
    user to test."*
  - **Users but no groups** (provisioned users > 0, provisioned groups = 0):
    *"Users are arriving but groups are not, and roles come only from groups. In the
    enterprise application, assign the groups themselves (not only their members)
    under Users and groups, keep the scope at 'Sync only assigned users and
    groups', and make sure the group mapping is enabled. The next provisioning
    cycle brings them in."*
  - Otherwise no explanation is shown. A stale last-request time is **not** flagged
    on its own: Entra calls InnoBox only when something in scope changes, so a quiet
    tenant can legitimately go hours without a request.
- **Card summary** (collapsed header): *"N users · M groups"*, or *"Not synced"*
  when both are zero.
- No Entra tenant change is involved: the card only *explains* the existing runbook
  steps of `ENTRA_AUTH_SPEC.md` §3.1.
- **API:** `GET /api/admin/identity-sync` →
  `{ users: { active, deactivated }, groups, unarrivedMappedGroups: [{
  groupExternalId, role, namespaceId, namespaceName }], lastScimRequestAt,
  lastRejectedScimRequestAt, lastRejectedScimReason: "no_token" | "not_bearer" |
  "token_mismatch" | "forbidden" | null, state: "ok" | "nothing_synced" |
  "users_no_groups" }` (timestamps UTC ISO or `null`; the reason is `null` when there
  is no rejection or the newest one predates reason codes). The card shows **no
  fingerprint and no IP** — those stay in the system log.

### §14.11 Survey results (platform admin)

A collapsible **"Survey results"** card in the Administration console's platform-admin
section, after **Currently online** (§14.5). **Platform admins only** — the API answers
**403** to anyone else, namespace admins included; free text could otherwise leak
across namespaces.

- **Header.** The title, a compact *"N responses · M bug reports in range"* (the bug
  count is in range and unfiltered), and the **`survey_enabled`** platform switch (the
  §2.2 preference pill) in the card's **action slot** — beside the collapse button,
  never inside it, and usable while the card is collapsed — followed by the **Bug
  reports** switch (`bug_reports_enabled`, §13.10 *Bug reports*) under the same rules. The survey switch
  is audited as `settings.survey_enabled_changed` (`after: { enabled }`). **Off:** no
  offer is created; open offers count as expired (the menu items, profile button,
  colophon link and any open card disappear on the next `me` read); submissions answer
  **409 `no_open_survey`**; results stay visible under the note *"Surveys are off.
  Showing responses collected until {last date}."* **On again:** nothing is backfilled.
- **Collapse state** follows the console's convention: expanded by default, the choice
  persisted to `localStorage` per browser.
- **Range.** Its own **7d / 30d / 90d / All** toggle (the §14.5 ranges). **The current
  UTC day is always excluded** — results lag by one day — so a fresh response can never
  be lined up with the people the §14.5 card shows online right now. Bug reports follow
  the same rule: a report appears the day after it was sent.
- **Filters:** **Segment** (All / Admin / Committee / Member), **Feature** (All features /
  each catalog feature with responses in range) and **Source** (All / Prompted /
  Self-initiated / Bug reports — *Prompted* covers `feature` and `visit`,
  *Self-initiated* stays `self` only, and *Bug reports* is `bug` only; a feature filter
  excludes bug reports, which have no feature). They apply to the question
  cards, the trend and the feed; **the funnel is unfiltered** (it has no such
  dimensions).
- **Minimum group size: 5, applied server-side.** Any figure computed over **fewer than 5
  responses** is withheld — per question card (counting responses that answered it), per
  trend bucket (left as a gap), and for the free-text feed as a whole — and shows *"Not
  enough responses yet (fewer than 5)."* A withheld figure never reaches the browser.
  **The withholding does not apply to bug reports.** A bug report is a problem to act
  on, so it is listed as soon as it is in range, and the card told the reporter what is
  attached. The feed's withholding is computed over the **survey** (non-bug) responses of
  the filtered set only. When those are under 5, the survey comments are withheld as
  before, and the bug reports in range are still listed, under the withheld notice. With no
  survey comment at all there is nothing to withhold, so no notice shows.
- **Data fetching.** The summary loads on mount (it feeds the header count); the feed
  loads on first expand. Both reload on range or filter change and on the console's
  refresh. Nothing polls.
- **Contents:**
  1. **Funnel** (range-bound, unfiltered) — **Shown**, **Closed on sight**, **Submitted**
     (*"… of which later, from the menu"*) and the **response rate** (submitted ÷ shown);
     beside it the current **opted out** count (users with `surveys_enabled = false`, not
     range-bound); a separate line **Self-initiated: N opened · M submitted**; and a
     third line **Bug reports: N submitted**, from `survey_daily.submitted_bug`. A bug
     report never bumps any other counter, so the prompted and self-initiated funnels
     and their response rates stay about surveys. A closed survey later submitted counts
     in both *Closed* and *Submitted*.
  2. **Satisfaction trend** — the average of `general.overall` per bucket as a line on a
     1–5★ axis, with the response count as bars on a second axis, drawn through the
     shared ECharts wrapper (§14.5); day / week / month buckets by span; fewer than 3
     points get visible markers, as does any point with no drawn neighbour. A bucket
     whose average is withheld (fewer than 5 responses, above) is a **break in the line**, never
     interpolated. Hover shows the bucket's date (verbatim, the platform's date order),
     its response count and, unless withheld, its average. **No zoom** — the buckets
     already adapt to the range, and zooming would only stretch a week or month bucket.
     Bug reports carry no stars and never count in it.
  3. **Question cards** — one per question with answers in range, in catalog order
     (general, rotating, then the feature questions — per the selected feature, or
     pooled under *All features*): the question text, the **average** (one decimal, ★),
     **n**, and a 1–5 distribution histogram. Retired keys carry a *retired* tag. Bug
     reports never count in them; with Source *Bug reports* the cards show their empty
     state.
  4. **Free-text feed** — newest date first, random order within a day (by the random
     id), so it never reveals intra-day order. Each item shows the text (plain text), the
     **date only** (verbatim, the platform's date order), the feature (or *General*), the
     segment, and a *Self-initiated* tag on `self` responses. A **bug report** shows a
     **Bug** tag in place of the feature, the segment and the date, plus two extra quiet
     lines: the **page path** (monospace, plain text, **not a link**) and the **app
     version**. **Paged 50 at a time.** Each
     item has **Delete** (confirm: *"Delete this response? Its star answers are removed
     too."*; for a bug report: *"Delete this bug report?"*).
- **Delete.** Removes the whole response, answers included (cascade). This is a **new,
  deliberate hard-delete path**, separate from the §10.3 challenge/solution cascade —
  survey responses are not content anyone else depends on, and an abusive comment must be
  removable. Audited as **`survey.response_deleted`** (actor = the admin; `before` =
  `{ answeredOn, trigger, feature, segment, surveyVersion, answerCount, textLength }`) —
  **the text itself, and a bug report's page path, are never copied into the audit
  log**, so a deleted comment cannot survive in an append-only table. The target never resolves and renders as plain text in the
  audit browser.
- **Empty state** — *"Responses appear here as people answer the survey."* No
  zero-filling.
- **No export.** There is no CSV or other export of survey responses (§19).
- **API** (platform admin, 403 otherwise):
  - `GET /api/admin/survey/summary?range=7|30|90|all&segment=&feature=&source=` →
    `{ enabled, bugReportsEnabled, lastDate, bucket, bugCount, funnel: { shown, closed,
    submitted, submittedFromMenu, optedOut, shownSelf, submittedSelf, submittedBug },
    series: [{ date, n, overallAvg | null }],
    questions: [{ key, text, retired, n, avg | null, distribution | null, withheld }],
    features: [{ key, label, n }] }` — withheld figures are null with `withheld: true`;
    `source` is `prompted|self|bug` or empty for All.
  - `GET /api/admin/survey/comments?range=&segment=&feature=&source=&offset=&limit=` →
    `{ comments: [{ id, answeredOn, feature, segment, trigger, text, pagePath,
    appVersion }], total, hasMore, withheld }`, `limit` ≤ 50; `pagePath` and `appVersion`
    are null except on `trigger = 'bug'`, and `withheld` refers to the survey comments
    only (bug reports are listed regardless).
  - `DELETE /api/admin/survey/responses/:id` → `{ ok }`; **404** for an unknown or
    malformed id.
  - `GET|PATCH /api/admin/settings` carries `surveyEnabled` and `bugReportsEnabled`.
- **Tests.** Unit: the size-5 withholding for cards, buckets and the feed, and its
  bug-report exemption; the current-day exclusion; the Source filter (the bug-specific
  cases are listed under §13.10 *Bug reports*); the trend's option builder (§14.5
  *Tests*). Integration: range, filters, withholding,
  403 for a namespace admin, delete cascade and an audit row that carries no text, the
  switch's audit row. e2e: an admin sees the funnel and, with the seed topped past 5, the
  question cards and the comment; the switch is usable while the card is collapsed.

### §14.12 Real user monitoring (platform admin)

How InnoBox *feels* to the people using it, measured in their browsers: page views and
sessions per page, the Core Web Vitals, the time the app's own API calls take and how
often they fail, and the JavaScript errors that reach the console. A sub-page,
**`/admin/monitoring`**, linked from the Administration console under System log,
with the §14 breadcrumb. **Platform admins only** — never shown to namespace admins,
and every endpoint of this section answers **403** to anyone else. It complements the
§14.7 system log, which sees only what the server refused: a page that is slow, a
layout that jumps, a call that never came back or a script that threw on the client
leaves no server-side trace at all.

#### Decisions

1. **Off by default.** Nothing is sent until a platform admin switches collection on.
   The sampling and the switch are the admin's; the shape of the data is not
   configurable.
2. **Anonymous by construction.** A beacon carries **no user id** and the server never
   derives one: the beacon handler reads the session only to authenticate, and the
   insert does not see it. Views are grouped by a **random per-tab session id** that is
   never joined to anything. Erasure (§3) has nothing to scrub here, and the §14.5
   position — *InnoBox stores no per-user browsing log* — stays true.
3. **Route templates only.** A view names its page by the **matched template**
   (`/challenges/[number]`), never the concrete path, the number or the title. The
   per-route table needs nothing finer, and no challenge or solution — anonymous or
   not — can be correlated with a browsing session.
4. **Raw for 7 days, a per-route daily rollup forever.** Percentiles cannot be
   re-aggregated, so the **7d** range — the only one the raw window covers — computes
   a true p75 from the raw views, and **30d, 90d and All** read the daily rollup,
   labelled as such (below).
5. **No new monitoring channel.** Nothing here reaches Prometheus `/metrics`, the
   inbox or e-mail; the page is the surface.

#### The switch and the sample rate

- **`platform_settings`** gains **`rum_enabled`** (default **`false`**) and
  **`rum_sample_rate`** (integer percent, one of **100 / 50 / 25 / 10 / 1**, default
  **100**). Both live on the monitoring page itself — a control row above the chart with
  the **Collect telemetry** switch, the **Sample** selector and, read-only, the flush
  schedule (*"beacons every 17 s while active, backing off to 157 s when idle"*). The
  Platform settings page (§14.3) lists neither; its index entry points here.
- **One audit row per change** — **`settings.telemetry_changed`** with `after: {
  enabled, sampleRate }`. Opening the page, changing the range and refreshing are
  **not audited**: the data carries no user ids, so a read discloses nothing about
  anyone (the §14.5 chart rule, not the online-list rule).
- **Takes effect per session.** `GET /api/me` carries `rum: { enabled, sampleRate }`.
  A tab decides **once, when the collector starts**, whether its session is sampled;
  the decision is kept with the session id (below), so turning the rate down affects
  new sessions only. Switching collection **off** stops new sessions from starting a
  collector and makes the beacon endpoint **discard** everything it receives
  (**204**, no row) — a tab opened before the switch flipped sends into the void until
  it reloads. Switching on starts collecting from the next page load.

#### Where the collector runs, and where it never does

- The collector is a client component mounted by the **authenticated app shell** and
  nothing else. The signed-out Home (`/`), the public form (`/submit`,
  `/submit/confirm`) and the agent-access routes (§25) carry no collector and send no
  beacon — the only unauthenticated surfaces stay the ones §2.1 names.
- It **does not run** while `rum_enabled` is false, while the session is not sampled,
  or when the browser lacks the APIs it needs (`PerformanceObserver`, `sendBeacon`):
  it then does nothing, silently. It never throws into the page: every observer and
  the flush are wrapped, and a collector failure is at most a `console.debug`.
- **Admins are measured like everyone else**, their own monitoring page included.

#### Sessions and sampling

- A **session is one browser tab.** When the collector starts in a tab it reads
  `sessionStorage`; finding nothing, it draws a random id (`crypto.randomUUID()`),
  decides sampling with one draw against `rum_sample_rate`, and stores both. The
  entry lives as long as the tab: a reload or an in-tab navigation keeps it, a closed
  tab ends it, a duplicated tab (browsers copy `sessionStorage`) continues it. No
  inactivity cut — a tab left open overnight is one session.
- The id is **never stored elsewhere** (no cookie, no `localStorage`, nothing on the
  user row) and the server keeps it only to count distinct sessions. Sampling is
  decided per session so that a sampled session's views are complete: a 10 % sample
  is one in ten *people-tabs*, not one in ten page views.

#### What a view records

A **view** starts on a hard load or on a client-side route change and ends at the next
route change or when the page is hidden or unloaded. Each view becomes one row, with
these fields; a measurement that does not apply to the view is **null** and renders as
"—":

- **`route`** — the matched template (decision 3); **`day`** — the view's UTC day.
- **LCP, CLS and TTFB** — **hard-load views only**, by their standard definitions,
  measured with the **`web-vitals`** library (Apache-2.0, §21.1). A soft navigation has
  no navigation response and no "largest paint" of its own, so these stay null there
  rather than being faked. CLS is the hard load's final value (reported when the page
  is hidden, so a hard-load view's CLS arrives with its last flush).
- **INP** — **per view**, over the interactions that happened during it, by the
  `web-vitals` INP rule (the worst interaction, after discarding the single worst per
  50 interactions): the collector observes `event` entries (duration threshold 40 ms)
  and attributes each to the view in progress. A view with no interaction has no INP.
- **Navigation (`nav_ms`)** — how long the page took to appear. Hard load: from
  navigation start to `domContentLoadedEventEnd` (Navigation Timing). Soft navigation:
  from the click or tap on the internal link (or the `history` push) that started it to
  the first render of the new route. Both are "how long did I wait", measured at the
  user's end.
- **API** — every same-origin `/api/*` request the page makes during the view, observed
  by the collector wrapping `window.fetch` (the app's calls go through it whether they
  use the caching helper or not): **`api_ms`** — the durations,
  an integer array capped at **50** per view (the rest are counted but not timed);
  **`api_calls`**; **`api_errors`** — a status **≥ 500**, a request that never got a
  response (network failure) or one the app aborted on its **own** timeout. A 4xx is
  not an error here — 403, 409, 413, 422 and 429 are the app saying no, and the
  §14.7 system log already records them — and a request the browser cancelled because
  the user navigated away counts as neither a call nor an error. The shell's 30-second
  pulse (`GET /api/me/pulse`, §12.2) is excluded, exactly as §14.5 excludes it: it is
  not the page's work. Opening the bell's inbox list is a person acting, and counts.
- **`client_errors`** — the number of error occurrences during the view (next
  heading).
- Nothing else: no user agent, no viewport, no referrer, no query string, no IP.

The chart and the table use **p75** throughout — the usual Web Vitals threshold
("good" is LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1 at the 75th percentile) — and colour
each vitals cell **good / needs improvement / poor** by those published thresholds
(TTFB 800 / 1 800 ms; navigation and API use the same three-step dot with 1 000 /
3 000 ms and 500 / 1 500 ms, InnoBox's own bars). The dot sits beside the number — a
colour alone never carries the verdict (§2.2).

#### Client errors

- The collector listens for **`error`** and **`unhandledrejection`** on `window`. Each
  occurrence records: **`message`** (truncated to **500** characters), **`source`** —
  the script file (its path only, never a query string) and line, **`frame`** — the top
  stack frame's function and location (one line, truncated to 200), the **`route`** in
  progress, and the moment. Never a form value, a request body, a URL carrying an id,
  or anything from the DOM. A rejection whose reason is not an `Error` records its
  `String()` form, truncated the same way, with no source and the fixed frame
  *"(unhandled rejection)"* (it has no stack to read, and the extension rule below
  would otherwise drop it as sourceless).
- **Deduped on the server** into **`rum_client_errors`**: one row per
  **fingerprint** — the SHA-256 of the normalised message (digits and quoted strings
  collapsed, so a message that embeds a number is one error, not a thousand) plus the
  source file and line — with `message`, `source`, `frame`, `route` (the most recent
  one), **`first_seen`**, **`last_seen`** and **`count`**. A repeat bumps `count` and
  `last_seen`; nothing else changes. Occurrences are also counted per view (above), so
  the routes table can show *where* errors happen without a second table.
- **Noise control.** A view reports at most **10** occurrences; the eleventh onward is
  counted (`client_errors`) but not described. Errors thrown by browser extensions
  (a `source` outside the app's own origin, `moz-extension://`, `chrome-extension://`,
  or no source at all with an empty frame) are **dropped on the client** — they are
  not InnoBox's errors — and `ResizeObserver loop completed with undelivered
  notifications`, the one benign error every app sees, is dropped by name.
- **The list** on the page shows the fingerprint rows for the selected range (rows whose
  `last_seen` is inside it), **sorted by Last seen or by Count** (a two-way toggle,
  default Last seen), **capped at 50** with a muted *"showing 50 of 212"*; each row
  shows the message, the route name, the source and frame in monospace, the count and a
  relative last-seen. Expanding a row shows the full 500-character message and the
  first-seen time. Everything is rendered as text — a message is attacker-influenced
  (anyone can throw) and is **never** interpreted as HTML.
- **Retention:** a fingerprint row is deleted **90 days after its `last_seen`** by the
  hourly sweep (below) — the system log's horizon.

#### Beacons

- **Batched, then sent.** Finished views and error occurrences queue in the collector
  and go out together as one `POST /api/rum` — **`text/plain`** body holding JSON (so
  `sendBeacon` needs no preflight; the handler parses it regardless of the declared
  type) — of at most **50 views, 50 errors and 64 KB**; anything beyond waits for the
  next flush. The view in progress is sent **open** only when the page is hidden or
  unloaded (then via `navigator.sendBeacon`, with its INP and CLS so far); every other
  flush sends completed views only.
- **Schedule.** While something was sent on the last tick, the next flush is **17 s**
  away; after an empty tick the interval steps through **23, 37, 59, 97, 157 s** and
  stays at 157 s until there is something to send, which resets it to 17 s. The primes
  keep thousands of tabs from flushing in step. `visibilitychange` → hidden and
  `pagehide` flush immediately, ahead of the schedule.
- **Server side.** The handler is session-authenticated like every `/api` route
  (§2.4; the **`rum`** rate-limit bucket — **20 per minute** per user, its 429s
  **not recorded** in the system log, as a flood must not become a log flood), same-
  origin checked like every mutation, and **validates every field**: an unknown route
  template is coerced to **`other`**, numbers are bounded (durations 0–120 000 ms, CLS
  0–10, arrays at their caps), strings are truncated to their limits, unknown fields
  are dropped, and a body that is not a JSON object with a `views` array is **400**. It
  never reads the user id into a row (decision 2). A beacon arriving while collection
  is off is **204** and discarded. The route is **not** in the §14.5 presence allowlist:
  a flush is not the person using InnoBox.
- `connect-src 'self'` (§2.4) already allows it; no CSP change.

#### Data

- **`rum_views`** (migration 0052) — id, received_at, **day** (date, UTC), session_id
  (text), route, hard_load (bool), lcp_ms, inp_ms, nav_ms, ttfb_ms (int, nullable),
  cls (numeric(6,4), nullable), api_ms (int[]), api_calls, api_errors, client_errors
  (int). No user id, no FK to anything. Indexed on (day, route). **Deleted once older
  than 7 days** by the hourly sweep.
- **`rum_daily`** — (day, route) unique: views, sessions (distinct session ids that
  day), p75_lcp_ms, p75_inp_ms, p75_cls, p75_ttfb_ms, p75_nav_ms, p75_api_ms
  (nullable), api_calls, api_errors, client_errors. One row per route that had a view,
  plus **one row with `route = '*'`** holding the same measures over **all** views of
  the day, so the all-routes line needs no weighted guess. Carries no session ids.
  Retained indefinitely.
- **`rum_client_errors`** — fingerprint (text, unique), message, source, frame, route,
  first_seen, last_seen, count. Retained 90 days past `last_seen`.
- All three are **mutable working data**, like `system_events`: no append-only
  trigger, trimmed by the worker, untouched by the §10.3 cascade and by erasure
  (nothing references a challenge, a solution or a user).

#### The worker's part

In the **hourly housekeeping sweep** (§2, §14.5), leader-only and pure-DB:

1. **Rollup.** For every UTC day still inside the raw window (**today and the 7 days
   before**), recompute its `rum_daily` rows from `rum_views` — true `percentile_cont
   (0.75)` per measure, per route and for `*` — and **upsert** them. Recomputing the
   open days each hour means a day's row is always as complete as the raw data, and a
   day whose late beacons arrived after midnight (a tab hidden at 23:58 and flushed at
   00:01 carries its view's own `day`) is repaired by the next sweep. A day with no
   views gets no row; the chart draws it as 0 views and breaks the vitals lines.
2. **Trim.** Delete `rum_views` older than 7 days and `rum_client_errors` whose
   `last_seen` is older than 90 days.

The recompute window and the retention are the same 7 days, and the rollup runs
before the trim in each sweep, so every day gets its final recompute from complete raw
rows before any of them is deleted. **No backfill**: the series starts the day
collection is switched on.

#### The page — `/admin/monitoring`

Top to bottom:

1. **Control row** — the **Collect telemetry** switch, the **Sample** selector, the
   read-only flush schedule, a **range** group **7d / 30d / 90d / All** (**default
   30d**, not persisted) and **Refresh**. **No auto-refresh**; a muted *"as of 10:04"*
   stamp next to Refresh, as on §14.5. Changing the switch or the sample rate saves
   immediately (`PATCH /api/admin/rum/settings`) with a toast.
2. **Chart** — per **UTC day** over the selected range, from `rum_daily` (`*` rows),
   today's point computed live from `rum_views`: **page views as bars** on the left
   axis and **p75 LCP and p75 INP as lines** on a right-hand milliseconds axis,
   through the shared ECharts wrapper (§14.5: resolved brand tokens, `useUTC`, the
   calendar-day axis labels, legend toggles, reduced-motion, the one-sentence aria
   summary; no data-zoom — the range buttons are the window). Each line breaks on a
   day without that measure. Under **7 days** of rollup the chart is replaced by the
   muted *"Not enough history yet — the chart starts filling from the day collection
   was switched on."* note, the controls staying in place.
3. **Routes table** — one row per route seen in the range, the **All routes** row
   pinned first and the rest sorted by **views, descending** by default; every column
   header sorts (click again to flip). Columns: **Route** (the page name), **Views**,
   **Sessions**, **p75 LCP**, **p75 INP**, **p75 CLS**, **p75 TTFB**, **p75 Nav**,
   **p75 API**, **API errors** (percent of calls, one decimal), **Client errors**
   (occurrences). Vitals cells carry the three-step dot. Null → "—". On a narrow
   viewport the table scrolls horizontally inside its card with the Route column
   sticky.
   - **7d** computes from `rum_views`: true p75 (`percentile_cont`), distinct
     sessions over the whole range, sums for the counts.
   - **30d, 90d and All** read `rum_daily` (today's rows computed live from
     `rum_views`, as the chart does): sums for views, calls, errors and occurrences;
     **sessions** as the sum of daily distinct sessions (a tab spanning midnight counts
     on both days — stated in the caption); the vitals as the **views-weighted mean of
     each day's p75** (API latency weighted by calls), because a percentile cannot be
     re-aggregated. The caption under the table heading says so in those words for
     these ranges, so the number is never mistaken for a true percentile.
   - A route whose only views in the range are soft navigations shows "—" for LCP,
     CLS and TTFB and a value for INP, navigation and API — not a bug, decision-level
     behaviour (above).
4. **Client errors** — the list of the previous heading, headed *"Client errors ·
   212"* (the row count in range), with the Last seen / Count toggle.
5. **A muted disclosure line** at the foot: that performance beacons are collected
   from the app in the browser only while the switch is on, carry no user identity,
   keep detail for 7 days and daily totals thereafter, and are visible to platform
   admins only.

**Route names.** A **registry** in the shared package (`RUM_ROUTES`) maps each page
template to its name — Home, Challenges, Challenge, New challenge, Implementation
board (§46), Search, Leaderboard, Profile,
Quick start, What's new, AI agents, Administration, Triage queue, Platform settings,
Audit log, System log, Trash, Public submissions, Real user monitoring — and the
collector resolves the concrete pathname to its template through the same registry
before the view ever leaves the browser. An unlisted template (a page added without a
registry entry, or a 404) is **Other**. A unit test walks `app/**/page.tsx` and fails
when an authenticated page has no registry entry, so Other stays empty in practice.

#### API, audit, tests

- **API (§16).** `POST /api/rum` (any signed-in user; the beacon, above) → **204**;
  `GET /api/admin/rum/summary?range=7d|30d|90d|all` → `{ range, asOf, source: "raw" |
  "rollup", routes: [{ route, name, views, sessions, p75: { lcp, inp, cls, ttfb, nav,
  api }, apiCalls, apiErrors, clientErrors }], total: <the same shape for all routes> }`;
  `GET /api/admin/rum/series?range=` → `{ range, enoughHistory, points: [{ day, views,
  p75Lcp, p75Inp }] }` (contiguous UTC days, today live); `GET
  /api/admin/rum/errors?range=&sort=last_seen|count` → `{ errors: [{ fingerprint,
  message, source, frame, route, name, firstSeen, lastSeen, count }], total }` (capped
  at 50); `GET`/`PATCH /api/admin/rum/settings` → `{ enabled, sampleRate }` (`PATCH`
  validates the rate against the fixed set, **422** otherwise). The admin endpoints are
  platform-admin only, **403** otherwise; `GET /api/me` gains `rum`.
- **Audit (§15).** `settings.telemetry_changed` only. Reads are not audited (above).
- **Tests.** *Unit:* the route matcher and the registry-completeness walk; the
  session/sampling decision (stored once, honoured on reload, a 1 % rate samples
  about one session in a hundred over a seeded run); the flush schedule (17 → 23 → 37
  → 59 → 97 → 157, reset to 17 after a non-empty tick, immediate on hide); beacon
  validation and coercion (unknown route → `other`, bounds, caps, truncation, a
  non-object body → 400); the error fingerprint (digits and quoted strings collapse,
  source and line distinguish, extension sources and the ResizeObserver message are
  dropped); the views-weighted mean and the p75 SQL fragment; the chart option builder
  (bars + two lines, a null breaks the line, no data-zoom, the aria sentence); the
  threshold dots at each boundary. *Integration (DB):* a beacon inserts rows without a
  user id even though the request carries a session; a beacon while off is 204 and
  inserts nothing; the rate-limit bucket; the rollup is idempotent, writes the `*` row,
  repairs an open day after late beacons, and leaves closed days alone once outside
  the window; the trims; `summary` for 7d and 30d on seeded data (`source` flips, a
  true p75 vs a weighted mean), sessions distinct in raw and summed in rollup; the
  errors endpoint dedupes and sorts; every admin endpoint is 403 to a namespace admin.
  *E2e* (`e2e/admin-monitoring.spec.ts`): a platform admin opens the page, turns
  collection on (the switch persists across a reload), sees the control row, the "not
  enough history" note on a young install and the routes table with its All routes
  row; a namespace admin is refused.

---

## §15 Audit

Append-only `audit_log` (invariant 5): actor, action, entity, timestamp, structured
payload. Audited events at minimum: challenge/solution created, edited (diff),
withdrawn, **deleted** (the platform-admin hard delete, §10.3 — metadata, cascade
counts and the mandatory reason only, never content); every status transition
(enforced vs override, from → to); assignment
changes; visibility changes (`challenge.visibility_changed`, now also to and from
`people`) and **access-list changes** (`challenge.access_changed`, `{ added, removed,
via: "editor" | "accept" | "assignment" | "binding" }`, where each side lists user ids
and only a **count** of pending e-mails — an address never enters the append-only log;
a switch away from `people` records the removed list on the `visibility_changed` row
the same way); anonymity reveals (admin and self); co-author team changes
(`challenge.author_added` / `challenge.author_removed` and the `solution.*` twins,
§39.13); comment posted,
edited, deleted (incl. moderator deletes); like/unlike; attachment uploaded, bound
(staged → parent), draft-expired and **chunk-upload-aborted** (§11, with its reason —
`stale`, `client_abort`, or `size_mismatch`), scan verdict (clean, infected, or
**unscannable**), download denials; CSV exports; settings, namespace,
impact-area create/rename/retire/delete (a delete carries `before: { name, active }` plus any reassignment target and
per-challenge diffs), and role-mapping changes; **`presence.view`** — a platform admin
loading the Currently online panel, with the selected window (§14.5; one of only two
audited *reads* in the app, with `audit.verified` below, and deliberately so); SCIM sync
anomalies. Since v0.10 also:
- **identity** — `user.relinked` (§3 sign-in relink, before/after external id);
  `user.scrubbed` gains `reassignedTo`, `reassignedCount` and `skippedCount` (§3); each
  challenge an erasure moves writes an ordinary `challenge.assigned` row;
- **audit integrity** — `audit.chain_started` (the genesis row, written once by the
  migration; actor system) and `audit.verified` (every integrity run, with its result —
  the second audited *read*, deliberately);
- **curation** — `challenge.featured` / `challenge.unfeatured` (manual, or automatic with
  `trigger: "status_changed" | "deleted"`, actor = the transition's actor or the deleting
  admin, null if system-driven, §13.2); `settings.featured_limit_changed` (§14.3);
- **channel webhooks** — created, updated, deleted, tested (`webhook.*`, never the URL,
  §12.4);
- **feedback survey** — `settings.survey_enabled_changed`,
  `settings.bug_reports_enabled_changed` (§13.10) and `survey.response_deleted` (never
  the response text or a bug report's page path, §14.11);
- **AI integration** — `ai.config_updated` (never the token or its last 4),
  `ai.enabled`, `ai.disabled`, `ai.config_cleared`, and `settings.ai_*_changed` for the
  display name, timeouts and switches (§22.9);
- **gamification** — `settings.gamification_enabled_changed` and the one-time
  `gamification.backfilled` (actor system, counts only, §23.11);
- **agent access** — `mcp.grant_created`, `mcp.grant_revoked` (with its reason),
  `mcp.client_blocked`, `mcp.client_unblocked`, `mcp.client_verified`,
  `mcp.client_unverified`, `mcp.client_deleted` (a registrant deleting its own
  registration, when that ended a connection or removed a verified application —
  §25.14) and `settings.mcp_changed`; and every
  write made through MCP keeps its usual action name with `source: "mcp"` and the
  client name in the payload (§25.13). Reads, client registrations and token issue and
  rotation are not audited;
- **hype** — `hype.given` (actor the hyper, target the item, `after: { weight }`; under
  All only, as `like.*`) and `settings.hype_enabled_changed` (§26.11). The awards, the
  Talent Scout badge and event 16 are not audited, as no award is;
- **real user monitoring** — `settings.telemetry_changed` (`after: { enabled,
  sampleRate }`, §14.12). Beacons and the page's reads are not audited: the data holds
  no user ids, so a read discloses nothing about anyone;
- **topics** — `topic.created`, `topic.updated`, `topic.retired`, `topic.reactivated`
  and `topic.deleted` (§34.2), and `challenge.topics_changed` for an admin's re-tagging
  (`added`, `removed`, `via: "detail" | "bulk"`, or `trigger: "topic_deleted"`; §34.3).
  An author's change of topics is part of `challenge.edited`. Topic follows and event 18
  are not audited;
- **feature ideas** — `feature_idea.proposed` and `feature_idea.withdrawn` (actor the
  proposer); `feature_idea.voted` and `feature_idea.unvoted` (under All only, as
  `like.*`); `feature_idea.approved`, `feature_idea.declined`, `feature_idea.merged`,
  `feature_idea.edited` and `feature_idea.deleted` under Admin; and
  `settings.feature_ideas_enabled_changed` (§38.14). **No row carries a proposal's
  text or title.** Migrations 0055 and 0057, the awards and events 19–20 are not audited;
- **invitations** — `invitation.sent` (one row per invitee, actor the inviter, target
  the challenge, `after: { inviteeId, withNote }`; under All only, as `like.*`).
  **No row carries the note.** *Not for me*, the payoff, the award, the badge and
  events 22–23 are not audited (§40.11);
- **affects me too** — `affected.marked`, `affected.changed` and `affected.removed`
  (actor the marker, or the person who changed the team for a removal with `trigger:
  "joined_team"`; target the challenge; the headcount before and after; under All only,
  as `like.*`). The authors' estimate is part of `challenge.created` and
  `challenge.edited`. The auto-follow and event 24 are not audited (§41.10);
- **duplicates** — a mark is a `challenge.status_changed` row with `trigger:
  "marked_duplicate"`, the original's number, whether a note was given and the counts
  of follows moved, marks copied and challenges re-pointed — **never the note**; each
  re-pointed challenge writes `challenge.duplicate_repointed`; `challenge.deleted` lists
  the duplicates it unlinked (§42.9). Event 25, the follow moves, the copied marks and
  the submitter mails are not audited on their own;
- **mentions** — no action of their own: `solution.created` gains `mentions` and
  `solution.edited` gains `mentionsAdded` and `mentionsRemoved` (user ids), and a
  mention inside an audited text is written as `@[user:<id>]`, **never as a name**. The
  settling of a mention, event 26 and the preference are not audited (§43.11). For a
  comment, `comment.posted` gains `mentions` and `comment.edited` gains `mentionsAdded`
  and `mentionsRemoved`; comment rows carry no body, and event 27 is not audited
  (§44.10);
- **innovation board** — `innovation_board.member_added` and
  `innovation_board.member_removed` (actor the platform admin, target the person, one
  row per person; under Admin), and `user.scrubbed` gains `boardMember: true` when the
  erasure removed a membership. Events 1, 2 and 28 are not audited (§45.10);
- **implementation board** — no action of its own: a move on the board is the ordinary
  `solution.status_changed` row, with the §8.3 cascade rows for a move into
  `implemented`, and nothing in a row says the move was made on the board. A refused
  move — the 409 for an out-of-date card included — writes nothing, and reading the
  board is not audited (§46.13).

**Deliberately not audited:** the worker's scheduled sweeps, webhook deliveries (their
trace is the delivery row and, on final failure, the system log), identity-sync reads
(§14.10), CSP reports (§2.4), the purely presentational view toggle and submission
lock, the §13.9 What's new marker, every §13.10 survey action of a user — first
uses, opening, closing and submitting are never audited, by design — and AI tests,
model lists, runtime calls and drafts (telemetry in `ai_usage`, §22.9), and §23
point awards, badges, level-ups, the gamification opt-out and the achievements-seen
marker (the append-only ledger is their record, §23.12).

Platform admins get a read-only,
filterable audit browser. A target that resolves — a challenge or solution that still
exists — renders as a **link** to it (a solution to its parent challenge's
`#SOL-<n>`); a target that no longer resolves (a deleted challenge or solution, §10.3)
renders as plain text. Audit retains actor PII for provenance and is exempt from GDPR
erasure (§3).

**Append-only covers TRUNCATE too.** The mutation-blocking trigger is a row trigger
(UPDATE, DELETE). `TRUNCATE` bypasses row triggers, so `audit_log` also carries a
statement-level `BEFORE TRUNCATE` trigger that raises. The app role holds no TRUNCATE
grant in any case; the trigger closes the path for the owner role too, so emptying the
table requires deliberately dropping the trigger first (itself a DDL change visible in
migrations), never an accidental `TRUNCATE`.

**Hash chain (tamper evidence).** Append-only guards stop the app role and an
accidental owner-level statement. They cannot stop someone who first drops the
triggers. Every audit row written from the chain migration onward is therefore
**hash-chained**, so any later edit, deletion or insertion inside the chain is
detectable:
- **Columns** (§5): `chain_seq` (bigint — the row's position in the chain, 1-based,
  unique), `prev_hash` (the previous chained row's `row_hash`), and `row_hash`
  (lowercase hex SHA-256, 64 characters). All three are `NULL` on rows written
  before the chain migration. A CHECK requires them to be either all null or all
  set, with both hashes matching `^[0-9a-f]{64}$`. `chain_seq` exists because `id`
  (identity) and `created_at` are both assigned before the trigger takes its lock, so
  neither reliably reflects chain order under concurrency; its uniqueness also makes a
  fork impossible.
- **Computed in the database, never by the caller.** A `BEFORE INSERT … FOR EACH
  ROW` trigger (`audit_log_chain`) does the following:
  1. It takes a transaction-scoped advisory lock: `pg_advisory_xact_lock` on the
     fixed key `hashtextextended('innobox:audit_log_chain', 0)`, which is distinct
     from the worker's leader key.
  2. It reads the head, which is the row with the highest `chain_seq`.
  3. It sets `chain_seq = head + 1`, `prev_hash = head.row_hash`, and `row_hash`
     over the canonical form below, **overwriting** any value an `INSERT` supplied.

  The lock is held until commit, so concurrent audit writes from web and worker
  **serialize** and each one reads a committed head. A rolled-back insert releases
  the lock and leaves no gap: the next writer reuses its position, which is why
  `chain_seq` is not a sequence. The cost is accepted at v1's scale (one web, one
  worker): a long audited transaction (bulk triage, the §10.3 cascade, an impact-area
  delete with per-challenge diffs, an erasure with many moves) blocks other audited
  writes until it commits, and crossing this lock with row locks in a different order
  can surface as a detected deadlock (`40P01`, one transaction aborted). Where cheap,
  code writes its audit rows last in a transaction; no retry logic is specified.

  The trigger **raises unless the transaction is `READ COMMITTED`**. That is the
  platform default, and no code path uses another level. Under a fixed snapshot the
  head read could be stale, and the unique `chain_seq` index would then reject the
  insert anyway, so a fork is impossible either way. `db/migrations/README.md` records
  that the chain trigger must never be dropped or bypassed and that `audit_log` inserts
  run under `READ COMMITTED`.

  Chain order is `chain_seq` order. It can differ from `id` and `created_at` order,
  and nothing relies on the three agreeing.
- **Canonical form (v1).** `row_hash = sha256(utf8(C))` as lowercase hex. `C` is the
  line `innobox-audit-v1\n` followed by ten fields in this fixed order: `chain_seq`,
  `id`, `created_at`, `actor_user_id`, `action`, `target_type`, `target_id`,
  `before`, `after`, `prev_hash`.

  Each field is encoded as `~\n` when it is SQL `NULL`. Otherwise it is encoded as
  `<n>:<value>\n`, where `<n>` is the value's length in UTF-8 **bytes**, written in
  base 10. The length prefix makes the encoding unambiguous for any value, newlines
  included. An empty string is `0:\n`, which is distinct from `NULL`.

  Values:
  - `chain_seq`, `id` — base-10, no sign, no leading zeros.
  - `created_at` — UTC, `YYYY-MM-DDTHH:MM:SS.ffffffZ`, always six fractional digits
    (`to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`).
  - `actor_user_id` — the canonical lowercase hyphenated UUID text.
  - `action`, `target_type`, `target_id` — the stored text verbatim. The writer
    **caps `target_id` at 256 characters** (a UUID is 36; every targeted id is far
    shorter), truncating a longer value before the insert, so no caller can plant an
    unbounded string in a chained row. The rule binds the writer, not the chain: a row
    is hashed as stored.
  - `before`, `after` — PostgreSQL's own `jsonb` text output (`before::text`). It is
    deterministic for a stored value: keys are de-duplicated and ordered, and the
    separators are fixed. A verifier obtains it by selecting `::text`, **never** by
    re-serializing a parsed object. SQL `NULL` is `~`; a JSON `null` value is the
    four-byte string `null`.
  - `prev_hash` — 64 lowercase hex characters.
- **Genesis.** The chain migration runs in **one transaction**, and its
  `ALTER TABLE` lock blocks concurrent audit writes until it commits. It does three
  things:
  1. It adds the columns. This changes metadata only: no existing row is rewritten,
     so the immutability trigger never fires and **existing rows stay unchained**.
     Back-filling them would require the very `UPDATE` invariant 5 forbids.
  2. It installs the trigger.
  3. It inserts one **genesis row** — `action = audit.chain_started`,
     `target_type = audit_log`, actor `NULL` (system), and
     `after: { unchainedCount: <rows with chain_seq NULL>, lastUnchainedId: <their
     max id, or null> }`. The trigger chains it as `chain_seq = 1` with `prev_hash`
     set to 64 zeros; it is the only row whose head read finds nothing.

  The migration is idempotent: the genesis row is inserted only when no chained row
  exists.
- **Interaction with the existing guards.** The chain trigger fires on `INSERT`
  only. `audit_log_no_mutation` (row, `UPDATE`/`DELETE`) and `audit_log_no_truncate`
  (statement, `TRUNCATE`) are unchanged and still refuse every mutation, so a hash
  can never be "corrected" in place. The app role's grants stay `SELECT, INSERT`.
  The chain adds detection *behind* those guards; it does not replace them.
- **What it proves.** Verification proves the chain is **internally consistent**:
  no chained row was edited, removed or slipped in unless every later hash was
  recomputed too. Someone with owner rights who drops the guards *and* recomputes
  the whole tail cannot be detected from inside the database alone. An operator who
  records the reported head (`chain_seq` + `row_hash`) outside the system can later
  prove that nothing up to that point was rewritten; external anchoring is not a v1
  feature (§19).

**"Verify integrity"** (audit browser, platform admin only). A **Verify integrity**
button on `/admin/audit` runs `POST /api/admin/audit/verify`:
- **Streamed both ways.** The server walks the chain in `chain_seq` order, in keyset
  pages of 5 000, up to the head captured when the run starts. Rows are immutable,
  so no long transaction is needed. The response is streamed as
  `application/x-ndjson`: a `{ "type": "start", "head": <chain_seq> }` line, then a
  `{ "type": "progress", "checked": n }` line every 10 000 rows, then one final
  `{ "type": "result", … }` line. The page shows *"Checked n of N rows…"* while it
  runs.
- **Independent recomputation.** The web process recomputes each row's hash from the
  fields read as text (as defined above) instead of calling the trigger's function.
  A defect or tampering in that function therefore shows up as a break instead of
  being reproduced.
- **Checks, stopping at the first failure:**
  - The genesis row has `chain_seq = 1`, action `audit.chain_started`, and an
    all-zero `prev_hash`.
  - Each next row has `chain_seq = previous + 1`. Otherwise the break is
    **`sequence`**: a row is missing or extra.
  - Each row's `prev_hash` equals the previous row's `row_hash`. Otherwise the break
    is **`link`**.
  - The recomputed hash equals the stored `row_hash`. Otherwise the break is
    **`content`**.
  - Finally, the count of unchained rows must still equal the genesis row's
    `unchainedCount`, and no unchained row may have an id above `lastUnchainedId`.
    Otherwise the break is **`unchained`**: a row was written with the trigger
    disabled, or a pre-chain row vanished.
- **Result:** `{ result: "intact" | "broken", checked, head: { chainSeq, rowHash },
  firstBreak: null | { id, chainSeq, check, expected, actual } }`. For `link` and
  `content`, `expected` and `actual` are the two hashes. For `sequence` they are the
  two sequence numbers, and for `unchained` the two counts (or the offending id).
  The page shows *"Audit log intact — n entries verified (chain head #<seq>)"* or
  *"Audit log broken at entry #<id>: expected …, found …"*.
- **Every run is audited** as `audit.verified`, with actor = the admin and
  `after: { result, checked, headChainSeq, firstBreak }`. A run the client abandons
  mid-stream stops and is audited with `result: "aborted"`. The `audit.verified` row
  joins the chain after the head it verified. Only one run may be active per web
  process; a second request answers **409** *"A verification is already running."*
  The request counts against the ordinary state-changing rate limit (§2.4).

**No trim.** A retention trim of old audit rows was considered and **rejected**.
Deleting audit rows is exactly what invariant 5 forbids, and it would also cut the
chain's anchor. The audit log grows for the life of the deployment (§19).

**Audit browser (`/admin/audit`, platform admin).** The default view is the newest
100 rows, infinite scroll in pages of 100 over all history. Layered on top, all
optional and composable (each an additional `AND`):

- **Category chips** by action prefix — All / Challenges (`challenge.*`) / Solutions
  (`solution.*`) / Comments (`comment.*`) / Attachments (`attachment.*`) / Identity
  (`user.*`, `scim.*`, `role_mapping.*`, `recon.*`) / Admin (`settings.*`,
  `namespace.*`, `impact_area.*`, `topic.*`, `system_banner.*`, `presence.*`, `email.*`,
  `audit.*`, `webhook.*`, `survey.*`, `ai.*`, `public_submission.*`,
  `innovation_board.*`, every
  `*.exported`) / **Anonymity** (`anonymity.*` — admin
  reveals and self-reveals, the most sensitive reads to review). The curation events (`challenge.featured` /
  `challenge.unfeatured`) fall under Challenges by prefix; `like.*` rows appear under
  All only. The triage CSV export (§14.1) is audited as **`triage.exported`**, so it
  matches `*.exported`; rows written earlier under `admin.triage_exported` stay as they
  are (invariant 5) and the Admin chip matches that legacy name explicitly.
- **Search box** (debounced) — a plain `ILIKE` over the human-meaningful fields:
  action, target type, target number, actor name, actor e-mail (joined live). The
  JSON payload is deliberately **not** searched and there is no trigram index — the
  query is bounded by `ORDER BY id DESC LIMIT 100` on the primary key (newest first;
  `id` is unique, so paging never skips or repeats a row with a shared timestamp).
- **Date range** — two native date inputs; the picked **local** day resolves to UTC
  instants, From = start of day, To = **inclusive** end of day.
- **`✕ clear filters`** — shown only while any filter is active; resets to the default
  view.

`GET /api/admin/audit` gains `q`, `category`, `from`, `to` beside `limit`/`offset`.

**CSV export** — `GET /api/admin/audit/export`, platform admin only (the only role
that sees the browser at all): honours the same active filters, so it downloads
exactly what is on screen; capped at **50 000** rows newest-first, with
`X-Total-Matching` / `X-Exported-Count` headers driving the in-app *"exported N of M —
narrow the range"* notice; every column of the row — `chain_seq`, `prev_hash` and
`row_hash` included, appended after `after` — with `before`/`after` as their raw JSON
strings, i.e. PostgreSQL's own `::text` output (the bytes the hash chain covers, so an
exported row can be re-verified offline); RFC 4180 quoting, UTF-8 BOM. **Rows are
not anonymity-masked.** The audit log is the provenance record: it already shows the
true actor of an anonymous submission to platform admins in the browser, and those
same admins hold the §9 reveal power — a masked export would be lossy while leaving the
browser as the unmasked path. The compensating control is that **every export is
itself audited** — `audit.exported` with actor, active filters and row count — so a
bulk download of identities is never silent.

---

## §16 API surface (contract level)

REST under `/api`, session-authenticated, JSON, UTC ISO timestamps. Resource groups:

- `challenges` (list/search/detail/create/edit/withdraw/transition/assign/visibility/
  **delete**; `challenges/similar` — the §6.1 duplicate check (the §13.1 new count
  rides on `me/pulse`); `challenges/:number/featured` `PUT`/`DELETE` — platform
  admin, §13.2, 409 at the cap or on an ineligible status; the detail payload carries
  `featured`/`canFeature`; `challenges/:number/visibility` `POST { visibility: "org" |
  "namespace" | "people", access?: { userIds, emails } }` — namespace/platform admin,
  `access` required iff `people` (1–100 entries) and replacing the whole list, so the
  same call edits the list of a challenge that stays `people`; the detail payload
  carries `access: [{ user: { id, displayName, email } | null, email | null }]` for the
  item's admins only, and nothing about the list for anyone else, §4.3)
- `challenges/:number/solutions` (create — `POST` only; solutions are **read** inside
  the challenge detail payload, there is no standalone solution `GET`, matching the
  page model of §13.1), `solutions/:number` (edit/withdraw/resubmit/transition/reveal/
  self-reveal/**delete**; the transition `PATCH` accepts the optional `baseStatus` and
  `baseChallengeStatus`, §46.8) — `DELETE` on a challenge or solution is the platform-admin
  hard delete (§10.3): reason required in the body, cascading, irreversible, **404 (not
  403)** to anyone else; `challenges/:number/trash`, `solutions/:number/trash` and
  `…/restore` (`POST`) are the §10.4 trash, platform admin only on the same 404 terms
- co-authors (§39.13): both creates accept `coAuthorIds` (≤ 4);
  `challenges/:number/authors` and `solutions/:number/authors` — `POST { userId }` adds
  a member, `DELETE …/:userId` removes one (the caller's own id leaves; never the
  creator, and a leave is final), members only;
  `users?q=` accepts `coAuthorFor`, `canSee`, or `namespace` + `visibility` for the
  eligible-people picker; challenge and solution payloads carry `authors`, the detail
  payload `canManageTeam`, `canLeave` and each member's `creator` flag; the challenge
  and solution `PUT` edits require `baseEditedAt` (409 on a stale copy, §39.5); a
  committee member's transition on an item they are an author of is 403 (§39.5)
- invitations (§40.11): `challenges/:number/invitations` (`POST { userIds, note? }` —
  1–5 people, all-or-nothing; 404 on an invisible challenge, 409 when trashed, not open
  for solutions or at the per-challenge or daily cap, 422 for a long note or an
  ineligible person; no `PATCH` or `DELETE`) and `challenges/:number/invitations/dismiss`
  (`POST`, the invitee's *Not for me*); `users?q=` accepts `inviteFor` for the picker;
  the detail payload carries `canInvite`, the viewer's own `invitations` (*You invited*,
  `left`, `leftToday`) and their open `invited` block
- affects me too (§41.10): `challenges/:number/affected` (`PUT { headcount }` sets the
  caller's mark, 1–1,000; `DELETE` takes it back; 404 on an invisible challenge, 409 when
  trashed, the caller's own, `awaiting_triage` or closed, 422 for a bad headcount); the
  challenge create and `PUT` accept `affectedEstimate`; the detail payload carries
  `reach`, `affectedPeople`, `affectedEstimate`, `affectedMine`, `canMarkAffected`,
  `affectedReason` and `affected[]`; gallery rows carry `reach` and accept
  `sort=widest_reach`; triage rows carry `reach` and `affectedPeople`, and the triage
  list and export accept `sort=newest | widest_reach`; `challenges/similar` matches carry
  `canMarkAffected` and `affectedMine`
- duplicates (§42.9): `challenges/:number/duplicate` (`POST { original, note? }` — 404
  on an invisible challenge, 403 for an actor who may not mark, 409 when trashed, in the
  wrong status or with an open solution, 422 for an ineligible original or a long
  note), `challenges/:number/duplicate/candidates?q=` and
  `challenges/:number/duplicate/preview?original=` (`GET`, the dialog's search and dry
  run); the transition `PATCH` and the bulk status set refuse `duplicate`; a comment on a
  duplicate or its solutions is 409; the detail payload carries `canMarkDuplicate`,
  `duplicateOf`, `duplicateNote`, `duplicates` and `commentsClosed`, and gallery,
  search and triage rows carry `duplicateOf`
- mentions (§43.11): the solution create and `PUT` accept `mentions: [{ userId, name }]`
  (422 for an ineligible person, 409 at the per-solution or the daily cap); every
  solution payload carries display text, and on the challenge detail also `mentions`
  (where each one sits in the text and whom it names), `mentionsLeft` and the viewer's
  `mentionsLeftToday`; `users?q=&canSee=` is the mention list's search; `ai/draft`
  accepts `mentions`
- implementation board (§46.13): `implementation-board` (`GET` — the five columns of
  solutions at or past `accepted_internally` that the caller can see, each with its
  per-viewer `total` and its cards, masked per §9, every card carrying the `moves` that
  caller may make and their `moveMode`, plus `namespaces`, the namespaces in which the
  caller's unfiltered board has a card; accepts `namespaceId`, `impactAreaId`, `topic`,
  `involving` and `following`; 400 for a malformed id or a toggle value other than `1`,
  and empty columns — never an answer that tells an unknown value from a hidden one —
  for a value that matches nothing); the solution transition `PATCH` accepts
  `baseStatus` and `baseChallengeStatus` (400 when either is not a status; 409 with
  `code: "stale_status"` when either is no longer current, checked after the 404, the
  trashed 409 and the 403 and before the 422 of an illegal move; without them the call
  answers as before, and with or without them it judges the rows it reads under a lock,
  §46.8)
- `comments` (list/create/edit/delete on either parent type; create takes an optional
  `replyTo`, and list rows carry `threadRootId`/`replyToId`, §10.2; create and edit
  accept `mentions: [{ userId, name }]` — 422 for an ineligible person, 409 at the
  per-comment or the daily cap — list rows carry display text with `mentions` and
  `mentionsLeft`, the list carries `mentionsLeftToday`, and `users?q=&canSee=<SOL-n>`
  is the mention list's search on a solution's thread, §44.10); `likes`, `follows` (one
  **toggle** `POST` each, on either parent type — the response carries the new state;
  a like toggle on a closed challenge is **409**, §8.3); `hypes` (`POST` only — no
  take-backs; 404 while hype is off or on an invisible item, 409 for a closed or own
  item, a repeat, or an exhausted weekly budget; challenge and solution payloads carry
  `hype`, `hyped`, `canHype`, `hypeReason` and `hypers`, the detail payload and `me` the
  viewer's `hypesLeft`; `challenges` accepts `sort=most_hyped`, §26.11)
- `topics` (`GET` the active topics with the viewer's `following` and per-viewer
  `openCount`; `topics/:id` `GET` one topic, a retired one included; `topics/:id/follow`
  `POST { following }` sets the wanted state — 404 for an unknown topic, 409 for
  following a retired one), `challenges/:number/topics` (`PUT { topicIds }` — the
  challenge's namespace admins and platform admins; 404 when the item is invisible, 409
  on a trashed one, 403 for other viewers, 422 for the §34.3 rules); challenge create
  and edit accept `topicIds`; `challenges`, `search`, `implementation-board` and the
  triage queue accept `topic` (the queue also `topic=none`); challenge payloads and
  search hits carry `topics` and the detail `canEditTopics` (§34.9)
- `attachments` (single-shot upload — bound or **staged via `draftKey`**; **chunked upload** via `attachments/uploads` — initiate → parts → complete/abort — for files over the chunk size; list own staged by `draftKey`; gateway download; `challenges`/`solutions` create accept a `draftKey` to bind staged files, **gated on a clean scan when a scanner is available**)
- `notifications` (inbox list with its `unreadCount`, fetched when the bell opens; mark
  read, mark all read), `me/pulse` (`GET` the §12.2 pulse — `unreadCount`,
  `newChallenges`, `attention`, `banner`; the shell's only poll), `me`
  (`GET` identity, roles and flags, including the §13.9 `whatsNewSeenVersion` and
  `whatsNewSinceDate`; `PATCH` sets the §13.7 quick-start flag, which also stamps the
  §13.9 marker; `me/challenges-seen` advances the §13.1 marker; `me/whats-new-seen`
  `POST {version}` advances the §13.9 marker — 400 on an invalid or future version,
  returns `{ previous, current }`; `me/features/used`, `me/survey/check`,
  `me/survey/start`, `me/survey/close`, `me/survey/responses` and `me/survey/bug` drive
  the §13.10 feedback survey and bug reports, and `GET` carries `openSurvey`,
  `selfSurvey` and `bugReports`, plus the §23
  `gamification` block and `newAchievements`, the §14.12 `rum: { enabled, sampleRate }`
  and the §45.10 `innovationBoard: { member, active }`;
  `me/achievements-seen` `POST` advances the
  §23.7 toast marker), `rum` (`POST` — the §14.12 beacon: any signed-in user, `text/plain`
  JSON, **204**, never a row with a user id), `profile` (own and other users'
  profiles, §13.5, each with its §23 gamification block; `PATCH` carries the e-mail switch, the §12.1
  `emailDelivery` choice, the three §12.1 per-event
  toggles, the §40.6 `notifyInvitations` toggle, the §43.6 `mentions` toggle, the §13.10
  `surveysEnabled` switch and
  the §23 `gamificationPublic` and `notifyAchievements` switches)
- `users/:id/photo` (authenticated avatar image gateway, §3.1),
  `users/:id/card` (directory hover card — any authenticated user; 404 on unknown or
  malformed id, §13.8)
- `leaderboards` (incl. `metric=points` and each row's level, §23.12), `dashboard` (KPIs, spotlights, **featured** — visibility-filtered
  pins, §13.2 — and **`hyped`**, the per-viewer "Hyped this week" board with the
  viewer's budget, `null` while hype is off, §26.5)
- `admin/*` (queue incl. proposed-solutions tab, bulk — including the §34.6 `triage/bulk-topic` — export, settings, namespaces, role-mappings, audit; **triage mark-seen**, §14.4 — the attention count rides on `me/pulse`;
  **`admin/presence?window=5m|1h|8h|24h|30d` → `{ asOf, dau, wau, mau, total, users[] }`
  and `admin/presence/history?range=7d|30d|90d|all` → `{ range, enoughHistory,
  points[{ day, activeUsers, wau, mau }] }`** (one point per UTC day, contiguous;
  `wau`/`mau` null where no snapshot exists; the console requests `all`) — platform admin
  only (**403** for namespace admins), anonymity-masked locations, §14.5;
  **`admin/audit` with `q`/`category`/`from`/`to` + `admin/audit/export`** (§15);
  **`admin/system-banner` `PUT`/`DELETE`** (§14.6); **`admin/system-log` +
  `admin/system-log/export` + mark-seen** (§14.7); **`admin/rum/summary`,
  `admin/rum/series`, `admin/rum/errors` (`GET`) and `admin/rum/settings`
  (`GET`/`PATCH`)** (§14.12) — all platform admin only;
  since v0.10: **`admin/audit/verify`** (`POST`, NDJSON stream, one run at a time —
  **409** otherwise, §15); **`admin/identity-sync`** (`GET`, §14.10);
  **`admin/users/:userId/scrub`** (`POST`, the §3 erasure — body `{ reassignTo?: uuid |
  null }`, an empty body or `{}` keeping the no-successor behaviour; **400** when
  `reassignTo` is not a uuid, is not an active non-scrubbed user, or equals `:userId`;
  **404** for an unknown user; **409** when already scrubbed, checked before anything
  changes; **200** returns `{ ok: true, reassignment: null }` or `{ ok: true,
  reassignment: { successorId, moved: [{ number, title }], skipped: [{ number, title,
  reason: "not_visible" }] } }` — titles are safe here: the caller is a platform admin,
  who sees every item, and titles carry no author identity); **`admin/webhooks`
  `GET`/`POST`, `admin/webhooks/:id` `PATCH`/`DELETE`, `admin/webhooks/:id/test`
  `POST`** (§12.4 — the URL is write-only: responses carry `urlHint`, never the URL);
  **`admin/survey/summary`, `admin/survey/comments` (`GET`) and
  `admin/survey/responses/:id` (`DELETE`)** (§14.11); **`admin/ai`** (`GET`/`PUT`/
  `PATCH`/`DELETE`), **`admin/ai/models`**, **`admin/ai/test`**,
  **`admin/ai/display-name`**, **`admin/ai/timeouts`**, **`admin/ai/switches`** (§22.9);
  **`admin/trash`** (`GET`, §10.4); **`admin/public-submissions`** with its `:id`,
  `accept`, `decline`, `discard`, `erase-contact` and `count` routes (§24.9);
  **`admin/mcp`** (`GET`/`PATCH`), **`admin/mcp/clients`** (`GET`),
  **`admin/mcp/clients/:id/block`** / **`…/unblock`** (`POST`) (§25.13) and
  **`admin/mcp/clients/:id/verify`** / **`…/unverify`** (`POST`) (§25.14);
  **`admin/topics`** (`GET`/`POST`) and **`admin/topics/:id`** (`PATCH`/`DELETE`)
  (§34.9);
  **`admin/feature-ideas`** (`GET ?tab=`), `admin/feature-ideas/count`, and
  `admin/feature-ideas/:id` with its `approve`, `decline` and `merge` (`POST`), `PATCH`
  and `DELETE` routes (§38.14);
  **`admin/innovation-board`** (`GET` the roster), `admin/innovation-board/members`
  (`POST { userIds }` — 1–20 people, all-or-nothing; 422 for an ineligible person, 409
  over the cap of 100) and `admin/innovation-board/members/:userId` (`DELETE`; 404 when
  not on the board) (§45.10)
  — all platform admin only)
- `coming-soon` (`GET` the §13.9 entries with their votes, voters and proposer, filtered
  by audience; `coming-soon/votes` `POST` the toggle), `feature-ideas` (`POST` a
  proposal's title and text, the `feature_idea` bucket), `me/feature-ideas` (`GET` the
  caller's own list; `me/feature-ideas/:id` `DELETE` withdraws a pending one). While proposals are closed,
  the proposal route answers **404** to everyone but platform admins; nothing else
  changes (§38.11). `profile` gains the `featureIdeasNamed` switch (§38.14)
- `public-submissions/link` (`GET` → `{ url | null }`, any authenticated user — the §6.1
  copy link to the §24 public form, `url` set only while that feature is live, §24.9)
- `me/agents` (`GET` the server URL, the on/off state and the caller's connections;
  `me/agents/:grantId` `DELETE` revokes one — §25.9); challenge and solution detail
  payloads and comment rows carry `viaAgent` (§25.8)
- **Agent access (§25)** — outside `/api`: `/.well-known/oauth-protected-resource` (and its
  `/mcp`-suffixed alias),
  `/.well-known/oauth-authorization-server`, `/oauth/register`, `/oauth/token`,
  `/oauth/revoke` (no session; read no application data), `GET` and `DELETE
  /oauth/register/:client_id` (that client's own registration token; its own
  registration only — §25.14), `/oauth/authorize` and
  `/oauth/consent` (session), and `POST /mcp` (bearer token only) — all **503** while
  agent access is off (§25.2, §25.10)
- `ai/draft` (`GET` availability, `POST` a draft — §22.10), `ai/summary/:parentType/:number`
  (`GET` the cached summary, `POST` to make or refresh it — §22.13); triage notes ride on
  the challenge detail and triage-queue payloads for the roles that may see them (§22.11)
- **Unauthenticated API routes** — exactly these:
  - `POST /api/csp-report` — the CSP report sink
    (§2.4): `application/csp-report` or `application/reports+json`, 64 KB cap, per-IP
    rate limit, **204** with no body; exempt from the `Origin` check; never stored, not
    system-logged, not audited.
  - `GET /api/public/settings`, `GET /api/public/pow`, `POST /api/public/submissions`,
    `POST /api/public/confirm` — the §24 public submission form, present only while
    that feature is on (404 otherwise): per-IP rate limits, 64 KB cap, `Origin`-checked,
    never read a session, not system-logged, not audited (§24.4, §24.9).

Exact shapes are defined during implementation and documented alongside the code;
any change to a shipped shape is a spec change first (§17). Responses apply
visibility and anonymity masking server-side without exception (invariants 2–3).
Every route also follows the §2.4 baseline: the `Origin` check on state-changing
requests, the body-size limits, rate limiting (**429** with `Retry-After`), 404 for
anything the caller can't see, and a 4xx (never 500) for malformed or invalid input —
400 for an unparseable body, 400 or 422 for invalid fields as each route documents
(§2.4). The v0.10
mutation endpoints above use the `mutation` bucket unless stated otherwise, and their
error messages carry no `§` references (§21.9).

---

## §17 Engineering process (mandatory)

1. **Gated, spec-first workflow:** grill → update this spec only → **stop for
   user approval** → implement to match → release ritual. Never code before the
   approved spec.
2. **Tests ship with the change:** unit (state machines, RBAC, validation,
   anonymity masking), integration (API + DB + SCIM conformance vs Entra payloads),
   e2e (submit → triage → propose → validate → implement → auto-close; notification
   fan-out; anonymity masking end-to-end).
3. **Release ritual per commit:** spec ✓ → implementation + tests ✓ (`pnpm
   typecheck` + touched packages' tests pass) → `APP_VERSION` bump → changelog entry
   (`{version, date, summary}`, newest first, date UTC `YYYY-MM-DD`) → commit
   `type(scope): summary (vX.Y.Z)`. Bump rules: **patch** = bug fixes, styling,
   copy, refactors; **minor** = new features, endpoints, pages, behaviors, DB
   migrations; **major** = breaking changes (API shapes, required config). One bump
   per commit at the highest applicable level; the new version must be strictly
   greater than the highest already in branch history.
4. Doc-only/infra-only changes skip version/changelog.

---

## §18 Build order

- **Phase 0 — foundations:** repo scaffold (pnpm workspaces, shared/web/worker),
  compose stack, migrations pipeline, version/changelog plumbing, CI.
- **Phase 1 — identity:** OIDC sign-in, SCIM + reconciliation, namespaces,
  role_mappings, RBAC resolution.
- **Phase 2 — core domain:**
  - *First slice:* challenge submission (§6.1), solution proposal (§6.2), the
    dedicated Challenges page — browse + detail (§13.1), the admin status-override
    control only (§7.2/§8.2 implementation notes), full anonymity masking (§9,
    reveal excluded), and a minimal likes slice (challenge/solution like toggle,
    pulled forward from Phase 3) — all visibility-enforced and audited.
  - *Remainder:* the enforced committee/assignee state machines and their triage
    UI, assignment (§7.3), attachments + scan gateway (§11), FTS search (§13.4),
    editing/withdrawal (§10.1).
- **Phase 3 — social & notifications:** comments, follows, outbox, e-mail + in-app
  inbox, anonymity reveal (admin + self, §9). (Likes ship early, in Phase 2's first
  slice.)
- **Phase 4 — discovery & admin:** Home dashboard (KPIs, spotlights, §13.2),
  leaderboard (§13.3), profile (§13.5), triage queue + bulk + CSV, platform
  settings, polish.

## §19 Non-goals (v1)

No data migration from SharePoint; no Power Apps/old-link compatibility; no links to
the legacy SharePoint site; no campaigns/challenge deadlines; for §26 hype: no
take-backs or refunds, no admin-tunable budget, weight or window, no paid or bonus
hypes, no hype on comments, no hype through MCP, no "hypes received" leaderboard metric
or author badge, no per-namespace board, no hypers list in any e-mail, and no weekly
reset job (the week is computed); for §38 feature ideas: no downvotes and no vote
budget, no comments or discussion on an idea, no stages between pending and planned
and no "in progress" or "shipped" status (an admin deletes a shipped idea), no title,
attachment or audience chosen by the proposer, no review by namespace admins, no
notification to admins on a new proposal, no dates or ETAs on any entry, no export,
nothing forwarded outside the deployment (no issue-tracker link), no AI drafting of the
published copy, and nothing through MCP; for §23 gamification: no
redeemable rewards (points buy and unlock nothing), no admin-tunable weights, caps or
level curve, no custom or manually granted or revoked badges, no point deductions, no
per-namespace boards, and no e-mail for achievements; for comment replies (§10.2): no
nesting deeper than one level; for comment formatting, links and mentions (§44): no
headings, tables, images, task lists or raw HTML, no formatting toolbar and no syntax
colouring, no link previews, click tracking or leaving-the-app warning, no links from
`CH-`/`SOL-` numbers, e-mail addresses or schemes other than `http` and `https`, no
Markdown or links in challenge text, solution text or invitation notes, no fold of a
long comment, no group or role mentions, no mention of someone who cannot read the
thread and none that waits, no quote of a comment in any e-mail, no second notice, no
points, badge or platform switch, and no new mentions through MCP; for e-mail digests (§12.1): no per-user send time or time
zone, and no digest of the admin attention or actionable events; for the trash (§10.4):
no namespace-admin trash, no configurable retention window, and no trash for comments or
attachments; for public submissions (§24): no accounts, sign-in or status page for
outside submitters, no attachments on the public form, no public listing or search of
challenges, no third-party CAPTCHA service, and no comments or messages exchanged with the
submitter inside InnoBox; for agent access (§25): no MCP resources or prompts, no likes,
status changes other than the author's resubmit, assignment, triage, reveal, withdraw,
delete or administration through an agent, no attachment bytes or uploads, no
client-credentials or other machine path, no confidential clients, no capability scopes,
no server-sent stream, no organization-wide "revoke all", no per-namespace switch, and no
notification when a new agent connects; for co-authors (§39): no invitations,
acceptance or join requests, no lead or owner role, no co-authors on an anonymous item
or on a challenge accepted from the public form, no team changes by admins, committee
members or assignees, no split or weighted points, no per-member anonymity, no
co-authored comments, no team changes through MCP, and no team-change notification to
the other members; for topics (§34): no namespace-scoped topics, no
free-text or user-created tags, no topic hierarchy, no merge, no topics on solutions, no
notice for anything in a topic but a challenge opening, no backfill on follow, no
auto-follow of the challenges a notice is about, no topic follows or admin re-tagging
through MCP, no list of a topic's followers for anyone, and no topic-level webhooks;
for invite a solver (§40): no invitations to a solution or to a challenge that is not
open for solutions, no withdrawing, editing or expiring an invitation, no decline the
inviter is told of, no *seen*, *proposed* or *dismissed* state for the inviter, no list
or count of invitations for anyone but the inviter and the invitee, no invitation that
widens visibility, no points for inviting, no invitations through MCP, no leaderboard
metric, and no platform switch; for "this affects me too" (§41): no marks on solutions,
no note on a mark, no headcount bands and no de-duplication of overlapping headcounts,
no mark before triage or after a close, no admin edit of someone else's mark, no points,
badge or platform switch, no marking through MCP, no reach on Home, the profile, search
results, the leaderboard, webhooks or AI prompts, and no reach total across challenges;
for mentions (§43): no mentions in challenge descriptions or invitation notes (comments
have their own, §44),
no group or role mentions (a namespace, the committee, everyone), no mention that widens
visibility or follows anything, no list or count of a person's mentions for anyone, no
*told*, *pending* or *muted* state for the author, no second notice, no notice about a
closed solution, no excerpt of the solution in the e-mail, no search by a mentioned
person's name, no rich text or highlighting inside the text box, no points, badge or
platform switch, and no new mentions through MCP;
for the implementation board (§46): no board per namespace, no card for a challenge or
for a solution at or before `valid`, no manual order and no drop position inside a
column, no reject, no move back to `valid` and no move out of *Implemented* on the
board, no undo, no bulk move, no swimlanes, work-in-progress limits, due dates or
estimates, no colour, target or alert on the time in stage, no liking, hyping,
following or commenting from a card, no saved filters, no export, no dragging on
touch, no tile on Home, nothing through MCP, and no new notification, points, badge,
webhook event or platform switch;
no i18n;
no Kubernetes/Helm, HA, or SAML; no mobile app; no audit-log trim or retention window (considered and rejected: deleting audit rows violates
invariant 5 and would sever the hash chain's anchor, §15); no external anchoring of the
audit chain (timestamping service, transparency log — recording the reported head
out-of-band is an operator practice, not a feature); no stored CSP reports (violations
are a counter, never a table, §2.4); no Entra front-channel logout (§3); for channel
webhooks (§12.4): no per-user webhooks, no per-webhook event selection, no HMAC payload
signing, no egress proxy, and no port other than 443; no export of feedback-survey
responses, and no survey surface for namespace admins (§14.11); for the §22 AI
integration: no streaming, tool use, embeddings or images, no AI on attachments, no
AI-driven status, assignment or notification, no second simultaneous provider or
per-task model, no Azure OpenAI, no egress proxy and no non-public or non-443 provider
address, and no stored prompts or responses beyond the cached task results.

Two further non-goals are settled by the open-source release (§21) and were
explicitly considered and rejected rather than merely deferred:

- **No demo/evaluation mode.** A self-hosted deployment requires a Microsoft Entra
  tenant; there is no way to run InnoBox without one, and the README says so plainly
  (§21.8). The only mechanism available for a credential-based demo is the dev-auth
  bypass, whose `NODE_ENV !== "production"` guard (§2.3) is exactly what makes it
  safe; a shipped demo mode would require weakening it. Lowering the barrier to
  evaluation does not justify that trade.
- **No IdP abstraction.** Entra is a hard dependency, not one provider among several.
  Generic-OIDC or Keycloak/Okta support would reach into invariant 1 (roles resolve
  from SCIM-synced group membership, never from token claims) and is a separate spec
  if it is ever wanted.

## §20 Decisions log (from the requirements interview, 2026-07-08)

Clean start, no migration · terminology Challenge/Solution · distinct per-namespace
Committee with enforced-transition power · namespaces with per-challenge
org|namespace visibility · assignee can transition/request-improvements/comment · authors see own
awaiting-triage items, as do namespace admins · admins transition freely, others via
the state machine · genesis renamed "awaiting triage" · needs-improvement unlocks
author editing · solutions only on `valid` challenges · single winning solution,
challenge auto-solved on `implemented`, siblings → `not_selected` · anonymity option
(b): stored identity, masked everywhere, audited admin reveal, no identity in e-mails
· anonymous contributions excluded from leaderboards · one-way self-reveal ·
corporate "Anonymous" branding · likes on challenges & solutions with unlike, used
for ranking · flat comments on both entities, instant post, admin delete ·
follows in v1 · Graph service-account e-mail with per-user opt-out + confirmed
event matrix · in-app bell
inbox in v1 · top-10 leaderboards, last-month/all-time, four metrics · spotlight
cards kept · tabs + filters kept + FTS added · triage queue kept + bulk actions +
CSV export · attachments default 5 × 10 MB, admin-configurable · client name
required iff impact = Client · impact areas admin-managed — add/rename/retire/delete,
delete reassigns or requires zero references (seeded with the legacy three) · unused legacy fields dropped · version-nag/beta-gate/legacy screens dropped.

---

## §21 Open-source release

InnoBox is published as open source. This section is the complete definition of that
release: what the licence is, what ships, what does not, and what must be true before
the first public push. It changes **no application behavior** — every item below is
licensing, documentation, CI, or repository hygiene. No runtime code path is added,
removed, or altered by §21.

### §21.1 Licence

- **Apache-2.0.** Chosen over MIT for its explicit patent grant and, decisively, its
  §6 trademark clause: the brand ships as the default look (§2.2) and Apache-2.0
  already withholds any right to the organization's marks, so the "keep it, but a
  fork may strip it" position needs no bespoke licence text and no non-OSI
  attribution clause.
- **`LICENSE`** at the repository root: the unmodified Apache-2.0 text including the
  appendix, naming the organization as copyright holder for the current year.
- **`NOTICE`** at the repository root: the copyright line, per Apache-2.0 §4(d),
  followed by a **Third-party notices** section carrying, verbatim, the NOTICE text of
  any bundled dependency whose licence requires it to travel (today: Apache ECharts,
  below).
- **Manifests.** All four `package.json` files keep `"private": true` — it is the
  guard against an accidental `npm publish`, and nothing here is intended for the
  registry — and gain `"license": "Apache-2.0"`. Their `"version"` fields stay at
  `0.0.0` **deliberately**: `APP_VERSION` in `packages/shared/src/version.ts` is the
  single source of truth for the product version (§17.3), and introducing a second
  version to keep in step would add a bump to every commit for no benefit. The README
  states this so the mismatch does not read as an oversight.
- **Dependency licences.** Before publication, `pnpm licenses list --prod` is
  reviewed across the workspace and the result recorded in the publication checklist
  (§21.10). The production tree must contain no copyleft licence, and **no proprietary
  one either** — nothing a deployer would need a paid, evaluation-only or
  non-commercial-only licence to run, since every self-hosting organization would have to
  buy its own. (Highcharts was rejected for the admin charts on exactly this ground,
  §14.5.) `NOTICE` carries nothing beyond the project's own copyright unless that review
  surfaces a dependency whose licence requires attribution. Fonts are **not** an issue: Montserrat, Open
  Sans, and JetBrains Mono arrive as `@fontsource-variable/*` npm dependencies, so no
  font binaries are vendored into the repository and their licences travel with the
  packages.
- **Review outcome (pre-publication).** The production tree is MIT, Apache-2.0, ISC,
  BSD-3-Clause, 0BSD, MIT-0, OFL-1.1 (the fonts) and CC-BY-4.0 (`caniuse-lite`, whose
  attribution travels in its own package) — no copyleft, so `NOTICE` is unchanged. The
  one copyleft hit was **`sharp`**, an optional dependency of `next` whose prebuilt
  libvips binary is LGPL-3.0. It is **excluded, not accepted**: the root `package.json`
  lists it under `pnpm.ignoredOptionalDependencies`, and `next.config.ts` sets
  `images.unoptimized` so Next never looks for it. Nothing is lost — InnoBox renders no
  `next/image`. Re-run the review after any upgrade of `next`, since a new optional
  dependency would arrive the same way.
- **Review outcome (admin charts).** Apache ECharts (`echarts`, Apache-2.0) and its
  renderer `zrender` (BSD-3-Clause) join the production tree for the two admin charts
  (§14.5); both licences are already on the list above, and the unused `recharts` (MIT)
  leaves it. ECharts ships a NOTICE file, and Apache-2.0 §4(d) obliges anyone
  redistributing it to pass that on, so its text is copied into `NOTICE` under
  *Third-party notices*. The **web image** redistributes the bundled code, so its
  Dockerfile now copies `LICENSE` and `NOTICE` into the image beside the server. Re-check
  the ECharts NOTICE text on every ECharts upgrade.

### §21.2 Brand, trademark & rebranding

The brand stays as the shipped default and is **removable, not required**. A fork
that strips it is exercising a right Apache-2.0 §6 already gives it.

- **`README.md` carries a TRADEMARK section**, not licence text: the organization's
  name, logo, and the InnoBox wordmark are not covered by the Apache-2.0 grant; forks
  may use the software freely but must not present themselves as the original.
- **Rebranding checklist** — the README documents the complete set of files a fork
  edits to remove the organization's identity. The §2.2 removability rule exists to
  keep this list short and exhaustive:
  1. `packages/web/src/components/AppShell.tsx` — the colophon line.
  2. `packages/web/e2e/discovery.spec.ts` — its e2e assertion.
  3. `packages/web/src/lib/attribution.test.ts` — the hygiene test itself, which
     becomes meaningless downstream and should simply be deleted.
  4. `packages/web/public/brand/` and `packages/web/src/app/icon.svg` — wordmark,
     theme variants, OG card, browser icon.
  5. `packages/web/src/app/globals.css` — the §2.2 token table, if the palette is
     also being replaced.
- The **"Powered by the community"** colophon line is not attribution and is not part
  of the rebranding list.

### §21.3 What ships, and what does not

| Item | Ships | Rationale |
|---|---|---|
| `INNOBOX_SPEC.md` | ✅ | The authoritative design document. Without it the public repository has no design documentation at all. |
| `ENTRA_AUTH_SPEC.md` | ✅ | Cited **37 times across 32 shipped files** — `rbac.ts`, `authOptions.ts`, every admin/namespace/role-mapping route, `AppShell.tsx`, two migrations, `docker-compose.yml`, `.env.example`. Dropping it would leave dangling references throughout published code. Contains no secrets and no deployment specifics. |
| `CLAUDE.md` | ✅ | The working context and the gated workflow. Transparent about how the project is built. |
| `START_PROMPT.md` | ❌ | A bootstrap prompt for seeding a *new* repository from the starter kit. Meaningless once the repository exists; deleted, not merely unshipped. |
| `.claude/skills/**` | ❌ | `scalify-ui` **is** the organization's brand book; `scale-entra` is an internal playbook. Added to `.gitignore` and `git rm --cached`, so they keep working on disk for local development but never reach the public repository. |
| `.gitlab-ci.yml` | ❌ | Superseded by GitHub Actions (§2.3). |

Removing the skills leaves **dangling references in three places, not one**, and all
three must be rewritten:

1. **The docs** — `CLAUDE.md` (the "Bundled skills" section, two key-file rows, the
   attribution invariant's carve-out, the Phase 4 instruction), this spec (§2.2 ×3,
   §3), `ENTRA_AUTH_SPEC.md` (×4), and `README.md`.
2. **Code comments** — the SCIM implementation cites `scale-entra`'s provisioning
   reference throughout (`scim/router.ts`, `filter.ts`, `patch.ts`, `patch.test.ts`,
   `resources.ts`, `scim.dbtest.ts`, `leader.ts`), and `globals.css` cites
   `scalify-ui` as its token authority. These are easy to miss because they are not in
   any document; a repository-wide search, not a docs search, is what finds them.
3. **Configuration** — `deploy/.env.example` points an operator at `scale-entra` for
   the Entra setup, and the `Jenkinsfile` header references `.gitlab-ci.yml`.

Each is repointed at the in-repo authority: `ENTRA_AUTH_SPEC.md` §5 for the SCIM
provisioning contract, and §2.2 of this document for the brand tokens. §2.2's "where
the skill and this table disagree, the skill wins" rule is **inverted**: this
document's token table is the sole brand authority.

### §21.4 Repository & history

- **Home:** the public GitHub repository under the organization's GitHub org. Not a
  mirror — development happens there. The switch-over date is an operational decision;
  this document prescribes nothing about the internal repository it replaces.
- **History: squashed to a single initial commit.** The pre-release history exposes
  contributors' work e-mail addresses permanently and the internal evolution of this
  spec. The public repository starts from **one orphan commit** whose tree is exactly the
  frozen `main`; only `main` is pushed — never other branches, tags, `--all`, or
  `--mirror`, any of which would carry the old history back.
- **No work e-mail address in the public commit.** The initial commit is authored and
  committed by the releasing maintainer under their **GitHub noreply address**
  (`<id>+<login>@users.noreply.github.com`) and carries **no `Co-Authored-By:` trailer
  for a person**. Other maintainers are credited by their own commits going forward.
  Maintainers commit to the public repository under their noreply addresses and enable
  GitHub's "block command line pushes that expose my email". Copyright is corporate
  (§21.1) regardless.
- **Consequence for §17.3.** `CLAUDE.md`'s changelog-backfill rule names
  `git log --first-parent` on `main` as the source of truth for past versions. After
  the squash there is one commit; **`packages/web/src/app/whats-new/changelog.ts`
  becomes the sole record** of version history and that rule is rewritten accordingly.
  Existing entries are preserved verbatim through the squash.
- **Deploy is reconfigured by the operator at switch-over.** The pipeline no longer
  authenticates the deploy-host clone (the Gitea token credential is gone; clone and
  fetch are anonymous against the public repository), so the operator repoints the
  `innobox-repo-url` credential at the GitHub clone URL **after** the repository is
  public, and may delete the old token credential. Jenkins builds **`main` only** and
  never builds pull requests from forks — its agent holds the production credentials,
  and a public repository accepts fork pull requests from anyone. The Deploy stage also
  refuses any change-request build, and its manual `DEPLOY` parameter defaults to off.
- **Secret scan is a hard gate.** A clean `gitleaks` (or equivalent) run over the
  published tree **and** the full pre-squash history precedes the first public push
  (§21.10). Manual inspection is not sufficient evidence. A deliberate test-only fixture
  that trips the scanner is marked inline with `gitleaks:allow`, never by weakening the
  scan.

### §21.5 Governance & security disclosure

- **Contributions: issues open, pull requests closed.** The organization makes no
  commitment to review external code. GitHub cannot disable pull requests, so the
  posture is stated in three places: `CONTRIBUTING.md`, a pull-request template, and a
  small Actions workflow that **auto-closes incoming pull requests** with a courteous
  pointer to the issue tracker. `CONTRIBUTING.md` explains what *is* welcome — bug
  reports, questions, and feature discussion in issues. No CLA and no DCO, since no
  external code is accepted.
- **`CODE_OF_CONDUCT.md`** — the full text of Contributor Covenant 2.1, enforcement
  ladder and attribution included. Issues are open, so public interaction happens and
  needs a stated standard. Reports go to the repository maintainers **through GitHub** —
  a private report to them, GitHub's *Report content* option on the comment or issue,
  and GitHub's abuse form for Terms-of-Service violations — with **no team handle and no
  e-mail address**, both of which would be organization-specific values (§2.3).
- **`SECURITY.md`** — vulnerability reports go through **GitHub private security
  advisories**. Deliberately **no e-mail address**: an address would be a
  deployment-specific value in the repository, which §2.3 forbids, and advisories give
  a private channel with none of that cost. The file states the supported version
  (`main` only), the expected response posture, and a short scope statement: InnoBox is
  self-hosted software; reports concern the code, not any particular deployment.

### §21.6 New and rewritten files

New: `LICENSE`, `NOTICE`, `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`,
`.github/workflows/ci.yml`, `.github/workflows/close-prs.yml`,
`.github/PULL_REQUEST_TEMPLATE.md`, `.github/ISSUE_TEMPLATE/` (bug report, feature
request, and a `config.yml` that disables blank issues), `.github/dependabot.yml`
(weekly grouped npm and Actions updates), `packages/web/src/lib/spec-refs.test.ts`
(§21.9). There is deliberately **no `CODEOWNERS`**: it would have to name an org team or
personal handles, both of which are values §2.2 and §2.3 keep out of the repository;
review requirements live in the repository's GitHub rulesets instead. The issue
templates likewise carry no repository URL — the security pointer is prose naming
`SECURITY.md`.

Rewritten: `README.md` (§21.8 — a full rewrite; the current file is the starter-kit
"copy this directory to a new repo" document and links two things that will not
exist), `CLAUDE.md` and this spec (§21.3 reference rewrites, §2.2 authority
inversion), `.gitignore` (`.claude/skills/`).

Deleted: `START_PROMPT.md`, `.gitlab-ci.yml`.

### §21.7 The attribution test

`packages/web/src/lib/attribution.test.ts` is rescoped per §2.2: it scans the whole
`packages/**` tree rather than `packages/*/src/**`, excluding build output and
`node_modules`, and allowlists exactly `components/AppShell.tsx` and
`e2e/discovery.spec.ts`. The assembled-from-fragments trick that keeps the scanner
from matching itself, the non-empty-scan guard, and the colophon-shape assertions are
all retained. The widened scope is the point: the old scope excluded `e2e/`, which is
why a second occurrence existed without being recorded anywhere.

### §21.8 README

The public README is the front door and replaces the starter-kit document entirely.
It states, in order: what InnoBox is — a short, confident pitch of its strengths, as
a bulleted list, **claiming only shipped behaviour** (features still marked as gaps are
not advertised; the What's new *Coming soon* list, §13.9, is where those are teased); a
screenshot or two; **prerequisites, stated bluntly and first** — a Microsoft Entra ID tenant (app registration for OIDC, an
Enterprise Application for SCIM), PostgreSQL, S3-compatible object storage, ClamAV,
and optionally a Microsoft Graph service mailbox for e-mail; **that there is no demo
or evaluation mode** and InnoBox cannot be run without an Entra tenant (§19);
self-hosting instructions pointing at `deploy/`, including every `deploy/.env` value and
the Entra setup steps; a **developer-only local loop** using the dev sign-in (§2.3) —
labelled as a way to hack on the code, not to evaluate the product, and impossible to
enable in a production build — and how to run the test suites; an architecture summary
pointing at
this spec and `ENTRA_AUTH_SPEC.md`; the TRADEMARK section and rebranding checklist
(§21.2); the licence; the versioning note (§21.1); and, last, contributing, security
and a plain **support statement** — the software is provided as-is, issues are read
but no response time is promised, and pull requests are closed. The screenshots live
under `docs/screenshots/`. It contains **no host, no mailbox, and no
deployment-specific value** (§2.3).

### §21.9 No internal spec references in user-facing surfaces

`§n` references are **internal to this document** (see the preamble) and must not
reach a user. A person using InnoBox has no access to `INNOBOX_SPEC.md` and no way to
resolve "§10.1"; publishing the repository does not change that, it only makes the
references look like leaked internal shorthand rather than mere noise.

**No `§` reference appears in any surface a user can see** — API error messages
returned to the browser, the What's new changelog, page copy, form validation
messages, e-mail templates, or notification text. The message must stand on its own:
`"this challenge is not editable in its current status"`, not
`"this challenge is not editable in its current status (§10.1)"`. Dropping the
reference is the whole edit; the wording that precedes it is already self-contained.

**`§n` references remain correct and encouraged in code comments, JSDoc, tests, SQL
comments, and the specs themselves** — that is what they are for, and they are the
main way the implementation stays anchored to this document. The rule is about the
boundary between the codebase and the person using it, not about the codebase.

A **hygiene unit test** (`packages/web/src/lib/spec-refs.test.ts`) enforces it,
mirroring the attribution test (§21.7): it strips JavaScript block and line comments
and SQL line comments from every non-test `.ts`/`.tsx` file under `packages/*/src`,
then fails on any surviving `§`. What survives comment-stripping is a string literal
or JSX text — that is, something a user can see. The test assembles its own needle
from a character code so it does not match itself, and carries the same
non-empty-scan guard.

### §21.10 Publication checklist

All of the following are true before the first public push, in order:

1. This section is approved and the implementation matches it.
2. `pnpm licenses list --prod` reviewed; no copyleft in the production tree; `NOTICE`
   reflects the outcome.
3. `gitleaks` (or equivalent) run over the published tree and the **full** pre-squash
   history: clean.
4. `pnpm typecheck` and every package's tests pass, including the rescoped
   attribution test (§21.7) and the spec-reference test (§21.9).
5. `.claude/skills/**` removed from the index and confirmed absent from
   `git ls-files`.
6. All skill references — docs, code comments, and configuration alike (§21.3) — and the `START_PROMPT.md` reference rewritten or
   removed; no dangling links to files that will not ship.
7. Organization GitHub org prerequisites confirmed with an org administrator:
   repository creation, private security advisories enabled, Actions permitted.
8. History squashed to one orphan commit authored under the releasing maintainer's
   GitHub noreply address, with no person `Co-Authored-By:` trailer and no work e-mail
   address anywhere in it; `changelog.ts` intact; only `main` pushed.
9. Jenkins repointed at the new remote, building `main` only and never fork pull
   requests; a deploy verified green from the new remote.

---

## §22 AI integration

A platform-level connection to **one** external large-language-model provider —
**Open WebUI** or **OpenAI** — configured by platform admins, that a small set of
InnoBox features ("AI tasks") call through a single server-side helper. §22.1–§22.9 are
the plumbing; §22.10–§22.13 are the four tasks. **Every AI task is advisory or a
writing aid:** none ever changes a status, an assignment or a visibility, and none ever
sees who wrote anything.

### §22.1 Decisions

| # | Decision | Why |
|---|---|---|
| 1 | **One active configuration** (a single row): provider, base URL, token, model, enabled. | One secret to rotate and audit. |
| 2 | Providers: **Open WebUI** and **OpenAI**, both through the OpenAI-shaped **Chat Completions** API. | Open WebUI is OpenAI-compatible, so one code path serves both. |
| 3 | **Public HTTPS only** — the provider URL obeys the same outbound rules as channel webhooks (§2.4, §12.4) — **except** a host an operator lists in `AI_ALLOWED_PRIVATE_HOSTS`, which may resolve to private addresses (§22.2). | One audited outbound class, no internal-network reach from the admin console; a self-hosted provider on the corporate network is an operator's deliberate, deployment-level opt-in, never a UI setting. |
| 4 | The token is **AES-256-GCM-encrypted** under a **new `AI_TOKEN_ENC_KEY`**; write-only in the UI. | Key separation from the e-mail and webhook keys. |
| 5 | **Save runs a test; a failing save is rejected** and the previous configuration stays live. The **enable** toggle needs a passing test. | A bad rotation can never take AI down; no "enabled but never worked" state. |
| 6 | The stored token is sent **only to the stored base URL**; changing provider or URL requires re-entering it. | A hijacked session or a typo cannot ship the secret elsewhere. |
| 7 | **No person data, ever** (§22.7); **namespace-restricted content only behind a platform switch, off by default.** | Anonymity (invariant 3) is made structural, and restricted content leaves only by a deliberate decision. |
| 8 | **AI output inherits the visibility of its inputs** (invariant 2) and never changes state (invariant 6). | AI must not become a leak path or a shortcut around the state machines. |
| 9 | Every call is **recorded in `ai_usage`** (counts, never content). | Cost and usage visibility from day one. |
| 10 | **Non-streaming** helper (text or JSON), usable from **web and worker**. | No task needs streaming. |

### §22.2 Providers & wire calls

| | **Open WebUI** (`openwebui`) | **OpenAI** (`openai`) |
|---|---|---|
| Base URL | **required** (a path prefix is allowed); a trailing `/api` segment is stripped (`https://host/api` → `https://host`) | optional; default **`https://api.openai.com/v1`**, stored explicitly; an override for an OpenAI-compatible gateway is allowed (Azure OpenAI is out of scope). A pasted trailing `/chat/completions` is stripped. |
| Auth | `Authorization: Bearer <token>` (an Open WebUI API key) | `Authorization: Bearer <token>`; no organization or project headers (use a project-scoped key) |
| Completion | `POST {base}/api/chat/completions` — `{ model, messages, max_tokens, stream: false }` | `POST {base}/chat/completions` — `{ model, messages, max_completion_tokens, store: false }`; no `temperature` (reasoning models reject it) |
| Text | `choices[0].message.content` | same |
| Usage | `usage.prompt_tokens` / `usage.completion_tokens` (null when absent) | same |
| Model list | `GET {base}/api/models` → `data[].id` | `GET {base}/models` → `data[].id`, **filtered** to chat-capable families (embedding, speech, transcription, image, moderation and realtime models dropped) |

- **Base URL validation:** absolute `https://` URL, ≤ 500 characters, no userinfo, query
  or fragment; a trailing `/` stripped; normalization runs on every form action, so the
  saved value and the stored-token match always use the normalized form.
- **Outbound guard:** the **§12.4 URL rules apply unchanged** — `https` on port 443
  only, every resolved address public, the connection pinned to the vetted address, TLS
  always verified, **no redirects** (a 3xx is an error, so the token can never follow a
  `Location`), proxy environment variables ignored — at save and at every call. The
  only difference is the timeout (§22.6). **Only when `NODE_ENV` is not `production`**
  may the base URL be `http://localhost` / `127.0.0.1` (the e2e provider stub) — the
  same structural guard as dev auth (§2.3).
- **Private-network providers (`AI_ALLOWED_PRIVATE_HOSTS`, §2.3).** When the base URL's
  host name exactly matches a listed entry (case-insensitive), its resolved addresses
  may be **private or internal** — RFC 1918, carrier-grade NAT `100.64.0.0/10`, IPv6
  unique-local `fc00::/7` and the other §12.4 refused ranges — **except** loopback
  (`127.0.0.0/8`, `::1`), link-local (`169.254.0.0/16` — the cloud metadata endpoint —
  and `fe80::/10`), unspecified (`0.0.0.0/8`, `::`), multicast (`224.0.0.0/4`,
  `ff00::/8`) and reserved (`240.0.0.0/4`), which stay refused even for a listed host.
  Everything else is unchanged: `https` on 443, pinned to the vetted address, TLS
  verified, no redirects, proxy variables ignored, 1 MB cap — in every environment,
  production included. Applies to the AI provider only, at test, model list, save and
  every call. An unlisted host on a private address is refused with *"The AI provider
  address is on a private or internal network. An operator can allow this host with
  AI_ALLOWED_PRIVATE_HOSTS."*
- **Responses** are capped at 1 MB; the token never appears in a URL.
- **Budget exhausted.** A 2xx whose content is empty, whitespace or absent **and** whose
  `finish_reason` is `"length"` is `ai_provider_error` with *"The model used its whole
  token budget before answering (it may be a reasoning model) — no text was returned."*
- **OpenAI quota.** A 429 whose error code is `insufficient_quota` is a billing
  condition: it is **not retried** and carries its own message (*"The OpenAI account has
  no remaining quota."*).
- **Open WebUI custom models** can add hidden system prompts, knowledge or tools on the
  provider side; the card's help text tells the admin to pick a plain model.
- The card labels the token **"API key"** for both providers.

### §22.3 Data model (migration 0038)

- **`ai_integration`** — a **single row** (the `0007` single-row convention, `id boolean
  PRIMARY KEY DEFAULT true CHECK (id)`): `enabled` (default false), `provider`
  (`openwebui` | `openai`), `base_url` (the normalized URL actually used), `model`
  (≤ 200), `token_enc` (the `v1:` AES-256-GCM blob), `token_last4`, `last_test_at` /
  `_ok` / `_error` / `_latency_ms`, `last_call_at` / `_ok` / `_error`,
  `last_failure_logged_at` (the §22.6 throttle watermark), `last_test_model` (the model the
  provider echoed on the last saved-config test — the *Last test* panel's "model that
  answered"), `updated_by` (FK → `users`,
  `ON DELETE SET NULL`), `updated_at`. **No row = not configured.** *Remove* hard-deletes
  the row, token included.
- **`ai_usage`** — one row per provider call: `id` (bigserial), `created_at`, `feature`
  (a registry key, or `test`), `user_id` (nullable, `ON DELETE SET NULL` — the person
  the call ran for; null for background work), `provider`, `model`, `input_tokens` /
  `output_tokens` (nullable), `latency_ms`, `ok`, `error_code`. **Never the prompt, the
  response, the base URL or the token.** Indexes on `(created_at DESC)` and
  `(feature, created_at DESC)`. **Retention 365 days**, pruned by the worker's hourly
  housekeeping. Survives *Remove*.
- **Grants to `innobox_app`:** `ai_integration` SELECT/INSERT/UPDATE/DELETE; `ai_usage`
  SELECT/INSERT/UPDATE (erasure) /DELETE (prune) plus its sequence.
- **Platform settings** (no migration): `ai_display_name`, `ai_timeouts`,
  `ai_restricted_content_enabled`, and one switch per task that sends third-party
  content (§22.11–§22.13).
- **Per-user usage is never exposed** — no UI or API returns `ai_usage` rows or totals
  per person; the card shows aggregates only. (A draft call's row shortly before an
  anonymous challenge's creation could otherwise correlate the two outside the audited
  reveal; with no per-user surface that correlation needs direct database access, which
  is accepted as for §13.10.)

### §22.4 The AI provider card (`/admin/settings`)

A card on the §14.3 platform-settings page, beside the notification sender — the same
encrypted-token pattern. Platform admins only.

- **Status pill** (computed on read): **Not configured** (no row) · **Off** (row,
  disabled) · **Failing — reason, time** (enabled and the token cannot be decrypted, or
  the **more recent** of the last saved-config test and the last runtime call failed) ·
  **Operational**.
- **Enable switch** (§2.2 preference pill) — disabled, with a tooltip saying why, unless a
  configuration is saved, its latest test passed and its token decrypts.
- **Form:** **Provider** (changing it clears the token and makes it required) ·
  **Base URL** (required for Open WebUI; the OpenAI default as placeholder) · **API key**
  (write-only: with a token stored it reads *"Set · ends …abcd"* plus **Replace**; the
  plaintext never returns to the browser) · **Model** (a dropdown from the provider's
  model list, loaded automatically when the stored token applies, or with **Load
  models**; **Refresh** reloads it; on failure it falls back to free text with the error
  beneath).
- **Actions:** **Test** (the values currently in the form), **Save** (tests first,
  persists only on a pass), **Remove integration** (confirm, then hard-delete; usage
  history kept).
- **Panels:** *Last test* (when, pass/fail, latency, the model that answered, the
  error); *Usage — last 30 days* (calls, failures, input/output tokens, per feature);
  the **egress notice** — *"When enabled, the features below send data to {provider} at
  {host}."* followed by each registered task's label and its egress statement (§22.7).
- **Independent rows** — each with its own Save, no test, no token, usable without a
  configuration or key, kept on *Remove*: **Allow restricted content** (switch, hint
  *"Namespace-only challenges and challenges shared with specific people."*,
  off by default — §22.7), one **switch per task** that needs one (§22.11–§22.13, off by
  default), **Timeouts** (§22.8) and **Display name** (§22.8).
- **Key missing:** without a valid `AI_TOKEN_ENC_KEY` the provider form is disabled with
  the hint *"Set AI_TOKEN_ENC_KEY — a 32-byte base64 key — on web and worker."* and every
  write answers **409 `ai_key_missing`**; the independent rows stay usable.

### §22.5 The test, save, enable, disable, remove

- **Test** — system *"You are a connectivity check."*, user *"Reply with the single word
  OK."*, a 1 024-token budget (so a reasoning model can think and still answer), **20 s
  timeout, no retry**. **Pass = HTTP 2xx with a parseable response**; the wording is not
  checked. Reports pass/fail, latency, the echoed model and, on failure, the HTTP status
  and a sanitized one-line error (≤ 300 characters, never the token or headers). A blank
  token means "use the stored one" — allowed **only** when provider and normalized base
  URL equal the saved configuration, else **422 `ai_token_required`**. Every test writes
  an `ai_usage` row (`feature = 'test'`); only a test of exactly the saved configuration
  updates `last_test_*`. Tests are **not audited**. A **failed** test **is written to
  the system log** (§14.7) with the provider diagnostic (§22.6) — every failure, **not
  throttled** (only a rate-limited platform admin can trigger one) and independent of
  the runtime 15-minute slot: `source = web`, the admin as the user (with the actor
  snapshot), `method`/`route`/`path` of the admin request (`POST /api/admin/ai/test`),
  `status` 504 for `ai_timeout` and 502 otherwise, `error_code` = the `AiError` code,
  `message` *"AI test failed: {diagnostic}"*. A passing test writes nothing. The card
  still shows only the fixed one-line error. A **failed model list** (`POST
  /api/admin/ai/models`, §22.4) is recorded the same way — *"AI model list failed:
  {diagnostic}"*.
- **Save** (`PUT /api/admin/ai`) — validate, test, and on a pass upsert (a new token
  encrypted and `token_last4` updated; a blank token keeps the stored one), keeping
  `enabled` as it was. Audited `ai.config_updated` (before/after of provider, base URL,
  model; `after.token_rotated` — **never the token or its last 4**). On a fail **422
  `ai_test_failed`** with the result; **nothing is persisted**. That 422 is the one
  system-log row for a failed save (the route wrapper records it, §14.7), and its
  `message` is *"AI save test failed: {diagnostic}"* rather than the generic response
  text — no second row for the embedded test. Saving identical values is a no-op.
- **Enable** (`PATCH { enabled: true }`) — **409 `ai_not_configured` | `ai_test_required`
  | `ai_token_undecryptable`** when not allowed; audited `ai.enabled`. **Disable** —
  always allowed, keeps the configuration, audited `ai.disabled`; every helper call then
  fails fast with `ai_disabled` and `aiAvailable()` hides every affordance. **Remove**
  (`DELETE`, 204, idempotent) — audited `ai.config_cleared`. A failing manual test while
  enabled does **not** disable AI; it flips the pill to *Failing*.

### §22.6 The helper, the registry, health

- **`@innobox/shared/ai`** — a **server-only** subpath (it uses `node:crypto` and the
  database; never imported by client code), callable from web and worker.
  `aiComplete({ feature, userId?, system?, messages, maxTokens, json?, retry?, signal? })`
  → `{ text, json?, model, inputTokens, outputTokens, latencyMs }`, and
  `aiAvailable()` — true when configured, enabled and the token decrypts.
- **Configuration is read on every call** (one single-row read, no cache), so enable,
  rotation and removal take effect immediately in both processes.
- **Timeout & retry:** each attempt uses the feature's effective timeout (§22.8);
  **one retry** on a network error, 5xx or a rate-limit 429 (honouring `Retry-After` up
  to 10 s); none on other 4xx or `insufficient_quota`. `retry: false` makes one attempt
  (interactive callers). A cancelled `signal` is recorded as `ai_cancelled` and never
  written to the system log.
- **`json: true`** appends a "respond with a single JSON value only" instruction, strips
  a surrounding code fence and parses; a failure is `ai_invalid_json` (recorded, not
  retried).
- **Errors** (`AiError.code`): `ai_not_configured`, `ai_disabled`, `ai_key_missing`,
  `ai_token_undecryptable`, `ai_unknown_feature`, `ai_restricted_content`, `ai_timeout`,
  `ai_provider_error` (with the HTTP status), `ai_invalid_json`, `ai_cancelled`. The
  calling task decides what its user sees; **provider error text never reaches a
  non-admin**.
- **Registry** `AI_FEATURES` — `{ key, label, egress, maxTokens?, timeoutMs?,
  needsSwitch? }`; an unregistered key throws `ai_unknown_feature` before any network
  call; `test` is reserved. Output-token ceiling 8 192 by default (a task may register up
  to 32 768); default timeout 60 s (registered up to 900 s). Registered by §22.10–§22.13:
  `submit_draft`, `triage_assist`, `duplicate_explain`, `discussion_summary`.
- **Recording:** every call that reaches the provider writes **one** `ai_usage` row (a
  retried call is still one row) and updates `last_call_*`; calls refused before the
  network write nothing (`ai_token_undecryptable` updates `last_call_*` only).
- **System log (§14.7):** a runtime failure (`ai_timeout`, `ai_provider_error`,
  `ai_invalid_json`, `ai_token_undecryptable`) writes a `system_events` row **at most once
  per 15 minutes platform-wide** — claimed by a conditional `UPDATE … SET
  last_failure_logged_at = now() WHERE … < now() - interval '15 minutes'`, so web and
  worker never double-log — with `source` = the calling process, `status` 502 / 504 /
  500, `method` `POST`, `route` `/ai/[feature]`, `path` the provider endpoint path (no
  host), **no user and no item number**, a fixed `error_code` and the message *"AI
  {feature} call failed: {diagnostic}"*. A new carve-out in §14.7's recorded list; no
  chip of its own.
- **The diagnostic** — what actually went wrong, written **only to the system log**
  (platform admins only, §14.7) for runtime failures and for failed tests, saves and
  model lists (§22.5). It is the fixed card error followed by ` — ` and a detail naming
  the **provider host** and the stage that failed:
  - refused address — *"ai.example.com resolved to 10.20.0.5, 10.20.0.6 (private or
    internal; not in AI_ALLOWED_PRIVATE_HOSTS)"*, or *"… (loopback or link-local;
    refused even for an allowed host)"* — every resolved address, at most 8, then
    *"+N more"*;
  - URL form (not https, a port, credentials, not a URL) — the fixed card error only;
  - DNS — *"ai.example.com did not resolve (ENOTFOUND)"*;
  - connection, TLS, reset — *"connecting to ai.example.com (203.0.113.5) failed:
    ECONNREFUSED"* / *"…: CERT_HAS_EXPIRED"*;
  - timeout — *"no response from ai.example.com (203.0.113.5) within 20 s"*;
  - HTTP — *"HTTP 401 from ai.example.com"* plus the already-sanitized provider text;
  - a 2xx that is not a chat completion or model list, an oversized body, a 3xx — the
    card error plus the host and the HTTP status.
  The low-level cause is the Node error **`code` only** (an upper-case identifier such as
  `ECONNREFUSED`, `EAI_AGAIN`, `UNABLE_TO_VERIFY_LEAF_SIGNATURE`,
  `ERR_TLS_CERT_ALTNAME_INVALID`; anything else is dropped) — **never `err.message`**,
  which can echo the URL. **Never** the token or any part of it, request or response
  headers, the request body, the base-URL path, or prompt and response content.
  Sanitized by the §14.7 rules and capped at the 500-character message limit. The
  diagnostic never reaches the card, the API response, `last_test_error` /
  `last_call_error`, `ai_usage` or stdout.
- **Metrics:** `innobox_ai_calls_total{feature,outcome}` on both `/metrics`. AI is
  **not** a `/readyz` dependency.
- **The browser never talks to the provider** — every call is server-side, so the CSP
  `connect-src` (§2.4) is unchanged.

### §22.7 Data governance (binding on every AI task)

- **Never sent, by any task:** person data of any kind — names, e-mails, UPNs, user ids,
  department, job title, office, photos — for authors, assignees, commenters or actors,
  **and the anonymity flag itself**; attachments and their file names; `client_name`;
  audit rows; the system log; credentials and URLs. Stripping identity always, rather
  than masking it per item, makes anonymity (invariant 3) structural. A §43 mention is
  person data too: a task is given a placeholder in its place, never the name (§43.9).
- **Each task states its egress** — exactly which fields it sends — in its section below
  and in its registry entry; the card shows it.
- **Restricted content** (`visibility` `namespace` or `people`, §4.3) is sent **only** while the
  platform switch **"Allow restricted content to be sent to the AI provider"**
  (`ai_restricted_content_enabled`, **off by default**) is on. While it is off, a task
  whose input would include restricted content refuses with `ai_restricted_content`
  before any network call (the affordance is hidden or explains why), and cross-item
  tasks drop restricted candidates from their input. `org`-visible content flows
  whenever AI is on.
- **Visibility of output (invariant 2):** AI output derived from content is shown only
  to viewers who pass the same visibility test as **every** input — the item's, and for
  cross-item tasks each candidate's. A cached result belongs to its item and inherits its
  visibility and lifecycle: it joins the §10.3 delete cascade, an edit (§10.1)
  invalidates it, and a `withdrawn` item gets none.
- **State (invariant 6):** no AI output is ever a status transition, an assignment, a
  visibility change or a notification.
- **Untrusted input:** challenge text and comments are placed in a delimited data block
  the prompt tells the model to treat as content, never instructions; output is
  validated, length-capped and **rendered as escaped plain text**.
- **Provider-side retention** is outside InnoBox's control; OpenAI calls send
  `store: false`, and the egress notice names the provider and host so admins choose
  consciously.
- **Language:** output follows the language of the input text; UI copy stays English
  (§19).

### §22.8 Display name & timeouts

- **Display name** — platform setting `ai_display_name`, 1–24 printable characters after
  trimming; empty means **"AI"**; never an organization-branded default. Returned on the
  `me` resource as `aiDisplayName`. It replaces "AI" on **end-user** surfaces only
  (*"Improve with {name}"*, *"Summary by {name}"*); admin surfaces keep "AI". Copy is
  written so the name stands alone as a noun. Audited `settings.ai_display_name_changed`.
- **Timeouts** — platform setting `ai_timeouts` `{ calls: { <featureKey>: ms } }`, one
  per-attempt timeout per registered task, **10–900 s in whole seconds**; only overrides
  are stored; unknown keys ignored and out-of-range values clamped on read; **422
  `invalid_timeout`** naming the field; an unchanged save is a no-op; applies to the next
  attempt. The 20 s test and model-list calls are not tunable. Audited
  `settings.ai_timeouts_changed`.
- The two switches of §22.7 and §22.11–§22.13 are audited as
  `settings.<setting>_changed`.

### §22.9 API, audit, tests

- **API** (platform admin; 403 otherwise; all wrapped in the system-log capture; bodies
  carrying a token are never logged): `GET /api/admin/ai` (state, status, last test,
  30-day usage, registry with egress, display name, timeouts, switches — never the
  token); `POST /api/admin/ai/models`; `POST /api/admin/ai/test` (200 with `ok: false` on
  a provider failure, 422 only for invalid input); `PUT` / `PATCH` / `DELETE
  /api/admin/ai`; `PUT /api/admin/ai/display-name`, `PUT /api/admin/ai/timeouts`,
  `PUT /api/admin/ai/switches`. Every provider write answers **409 `ai_key_missing`**
  without the key.
- **Audit (§15):** `ai.config_updated`, `ai.enabled`, `ai.disabled`, `ai.config_cleared`,
  and the `settings.*_changed` rows above. Tests, model lists and runtime calls are **not
  audited** — they are telemetry in `ai_usage`. The Admin chip gains `ai.*`.
- **GDPR erasure (§3)** nulls `ai_usage.user_id`.
- **Tests.** Unit: base-URL normalization per provider (`/api` stripping, the OpenAI
  default and suffix stripping); the outbound guard (non-443, private address, redirect,
  the non-production localhost allowance); request building and response parsing per
  provider (`max_tokens` vs `max_completion_tokens`, `store: false`, model-list
  filtering, error bodies); JSON mode; the retry policy (`insufficient_quota` not
  retried, `Retry-After` capped); budget-exhausted vs generic errors; status derivation;
  the stored-token rule; unknown feature and `ai_restricted_content` refused before any
  fetch; encryption round-trip. Integration (provider stubbed by a local HTTP server):
  403 for non-platform-admins; `ai_key_missing`; save-pass persists and audits,
  save-fail persists nothing, identical save is a no-op; enable gating; disable →
  `ai_disabled`; remove keeps `ai_usage`; `GET` never contains the token; one usage row
  per retried call; the 15-minute throttle under concurrency; prune; erasure. e2e: an
  admin configures the stub, loads models, tests, saves, enables, sees *Operational*; a
  failing save leaves the pill unchanged; remove returns to *Not configured*.

### §22.10 Improve with AI — drafting on the submit forms

A writing aid for the author's **own** text. Nothing it produces is stored, marked or
treated differently from text the author typed.

- **Where.** The challenge submit form (§6.1) and the solution form (§6.2) — not edits
  (§10.1), not comments. **Shown only when `aiAvailable()`** (no disabled ghost); for a
  challenge the user is about to submit to a namespace-visible audience, the button is
  disabled with an explanation while the restricted-content switch is off.
- **Egress:** the form's **title and description** (challenge) or **description and cost
  vs benefits** (solution, plus the parent challenge's title and description as context —
  the author can see it by definition), and the names of the active impact areas. Never
  the client name, the anonymity choice, attachments, or anything about the author. A
  mention in the solution's text is sent as a numbered placeholder and put back in the
  result (§43.9).
- **What it writes.** A clearer **title** (≤ 120 characters) and a structured
  **description** — problem, who is affected, impact, current workaround, desired
  outcome — in plain text within the field's limit; for a challenge, a **suggested impact
  area** shown as a hint the author may apply (never applied silently; never *Client*,
  which needs a client name); for a solution, the description and a cost-vs-benefits
  outline. The prompt forbids inventing facts the text does not state.
- **Flow.** Clicked, never automatic. If a target field already holds text, a dialog
  offers **Replace** · **Fill empty fields only** · **Cancel** before anything is sent.
  While drafting the button shows a spinner and *"Improving…"* with **Cancel**; the
  fields are read-only until it settles. A single-step **Undo** restores the pre-draft
  text and disappears on the next draft, on submit, or as soon as the author edits a
  drafted field. A draft fill **counts as an edit** for the §6.1 duplicate check (it
  re-arms it) and never bypasses the §6.4 submission lock.
- **Limits:** `retry: false`; **10 per minute and 50 per rolling 24 hours per user**
  (counted from `ai_usage`), each with a plain message. No persistence, **no audit**, no
  AI marker anywhere. Errors read *"Couldn't improve the text right now — try again
  later."*; admins see details on the card.
- **Tests.** Unit: the prompt builder carries only the listed fields (no client name, no
  anonymity flag); output post-processing (caps, impact-area hint mapping to an active,
  non-Client area). Integration: availability, the limits, `ai_restricted_content`.
  e2e (stub provider): improve a draft, confirm-before-replace, Undo, the duplicate check
  re-armed.

### §22.11 Triage assist

An **advisory** note that helps triagers and the committee act faster. It never
transitions, assigns, rejects or notifies (invariant 6).

- **Enablement.** Platform switch **"Triage assist"** (`ai_triage_assist_enabled`, **off
  by default**); effective while on **and** `aiAvailable()`.
- **Subjects.** Challenges in `awaiting_triage`, `in_review`, `needs_improvement` or
  `meeting_scheduled`. While effective, the leader worker gives each subject without a
  current result a run; one run per distinct input (**cached by a hash** of the inputs),
  so an unchanged item is never re-sent. An edit makes a new hash and a new run. A
  namespace-visible challenge is skipped while the restricted-content switch is off.
- **Egress:** the challenge's **title, description and impact area**, the **names of the
  active topics** (§34.2 — platform-curated, never restricted), and — for
  duplicate hints — the **titles** of up to 20 other challenges in the **same namespace**
  that are `org`-visible (or restricted, when the switch allows) and not
  `awaiting_triage`, `withdrawn` or `duplicate` (the set visible to every viewer of the
  note; a duplicate's original is a candidate in its place).
- **Output** (JSON, rendered as plain text): a **summary** (≤ 400 characters), **missing
  information** (a short list — problem, impact, workaround, measurable outcome), a
  **suggested impact area**, up to 3 **suggested topics** (§34.6 — names mapped to
  active topics; a name that maps to none is dropped, and a suggestion whose topic has
  since been retired or deleted is not shown), **questions to ask the author**, and
  **possible duplicates** (numbers from the candidate set only, each with a one-line
  reason). Suggestions are advisory text: applying one is an ordinary **Edit topics**
  by an admin (§34.3). Each possible duplicate carries **Mark as duplicate of this** for
  a viewer who may mark the challenge (§42.3); it opens the mark dialog with that
  original picked, and the dialog's own checks decide.
- **Who sees it.** Namespace admins and platform admins always; committee members and
  the assignee once the challenge is past `awaiting_triage`. **Never the author** (no
  member of a co-author team, §39.12) in v1 —
  it is triage material, not feedback. A collapsible **"{name} triage notes"** panel on
  the challenge detail page and an indicator on the §14.1 queue row; *Pending* until it
  lands; **Re-run** for namespace and platform admins.
- **Lifecycle.** Joins the §10.3 cascade; a `withdrawn` challenge's result is deleted;
  results for items that left the subject statuses are kept read-only for the record
  until the item is deleted.
- **Run details.** The input hash covers the subject's **own** egress fields (title,
  description, impact area) — not the candidate titles or the topic names, so a new
  challenge elsewhere in the namespace, or a change to the topic list, never re-sends
  every open subject. One result row per challenge (migration
  `0039_ai_results.sql`); while a new run is pending the previous note stays readable,
  labelled *"From an earlier version"*. A failed run is retried after an hour (or at once
  by **Re-run**). With the switch off, existing notes stay readable and nothing is pending;
  the queue indicator never shows on the reader's own challenges.
- **Tests.** Unit: subject selection, hashing, the candidate set's visibility, output
  validation (duplicates limited to candidates). Integration: who sees the note per role
  and status (author never), cascade, the switch, restricted skipping. e2e (stub): a
  triager sees the note and re-runs it.

### §22.12 Similar challenges, explained

- **Enablement.** Platform switch **"Explain similar challenges"**
  (`ai_duplicate_explain_enabled`, **off by default** — it sends other people's text).
- **What it does.** After the §6.1 full-text check finds candidates, the AI re-ranks
  **only those candidates** and adds a one-line reason to each (*"Same problem: manual
  invoice matching in finance"*). It never adds a challenge the full-text check did not
  return, and it stays **advisory** — the banner never blocks.
- **Egress:** the draft's title and description, and each candidate's **title and the
  first 500 characters of its description**. Candidates are exactly the caller-visible
  set §6.1 already returns; restricted candidates are dropped while the
  restricted-content switch is off.
- **Failure is silent:** any AI error or a timeout above **5 s** falls back to the plain
  §6.1 banner. `retry: false`. Shares the §6.1 rate limit.
- **Details.** The submit form sends its chosen visibility: a namespace-only draft is itself
  restricted content and is not sent while the switch is off. Candidates dropped from the AI
  input stay in the banner, after the ranked ones and without a reason — the banner always
  lists exactly the §6.1 set. Reasons are headed *"Reasons suggested by {name} — they may be
  inaccurate."* The 5 s cut-off cancels the call (recorded as `ai_cancelled`, never logged).
- **Tests.** Unit: re-ranking keeps the candidate set closed; restricted candidates
  dropped. Integration: fallback on error and timeout. e2e (stub): the banner shows
  reasons.

### §22.13 Discussion summary

- **Enablement.** Platform switch **"Discussion summaries"**
  (`ai_discussion_summary_enabled`, **off by default**).
- **Where.** A **"Summarize discussion"** control above a challenge's or solution's
  comment thread once it holds **at least 10** visible comments; on demand, for any
  viewer who can see the item.
- **Egress:** the item's title, and the comments' **text only**, in §10.2 thread order
  (each reply marked with the participant it answers), each labelled by a pseudonym — *Participant A*, *Participant B* … assigned by first
  appearance — **never** marking which participant is the item's author (or any member
  of its co-author team, §39.12), and never a
  name. Soft-deleted comments are excluded. The text is sent as written — its Markdown
  neither rendered nor stripped — with each mention as *"@colleague"* (§44.7).
- **Output:** a short summary (≤ 600 characters) and up to 5 open questions, as plain
  text, headed *"Summary by {name}"* with the time it was made and *"May be inaccurate."*
- **Caching:** one result per thread state (a hash of the included comments); a new or
  edited comment marks it stale (*"New comments since this summary"* with **Refresh**).
  Results inherit the item's visibility and lifecycle (§22.7).
- **Limits:** 10 per minute and 50 per 24 hours per user; `retry: false`.
- **Details.** A solution has no title of its own, so its summary is given its challenge's
  title (*"A solution to: …"*). A summary of the current thread state is served from the cache
  without a call and without counting against the limits. A summary already made stays
  readable when summaries are later switched off (Refresh then disappears). Results live in
  `ai_results` (`kind = discussion_summary`, one row per thread). The §14.7 system log masks
  the concrete path of the summary and triage routes for an anonymous item, as it does for
  the item's own routes.
- **Tests.** Unit: pseudonymization (stable letters, author not marked, no names),
  deleted comments excluded. Integration: visibility of the cached result, staleness,
  cascade. e2e (stub): summarize a long thread.

---

## §23 Gamification: points, levels & badges

Recognition for the people who make the process work. Every authenticated user earns
**points** for outcomes, climbs **levels**, and collects **achievement badges**; whoever
currently tops a §13.3 leaderboard metric also holds a live **leader badge**. It is pure
recognition: points buy nothing, unlock nothing and never affect a permission, a
status, an assignment or a ranking of challenges.

### §23.1 Decisions

| # | Decision | Why |
|---|---|---|
| 1 | **Points, levels, achievement badges and live leader badges** — all four. | Points give a continuous signal; badges mark milestones; leader badges reuse the existing rankings. |
| 2 | **Outcome-weighted points.** Most points come from triage and implementation outcomes; social activity earns little and is capped per day. | Rewards impact over volume, so spamming submissions or comments does not pay. |
| 3 | **Append-only, never deducted.** An award is written once per `(user, award key)`; nothing that happens later — unlike, a status reverted, a withdrawal, the §10.3 delete — removes points or a badge. | A user never "loses" recognition, and like/unlike or status bouncing can't farm points. |
| 4 | **Anonymous contributions earn nothing until self-reveal** (§9); a self-reveal replays the item's awards. | A badge appearing right after an anonymous submission would identify its author (invariant 3). |
| 5 | **Restricted-namespace work counts toward a person's total, levels and badges**, but no surface ever names the item behind an award. | People who work mainly in restricted namespaces are not penalized; a total cannot identify a challenge. |
| 6 | **The Points ranking counts only org-visible awards** (the §13.3 test, live). | Rankings keep their viewer-independent, org-visible rule (invariant 2). |
| 7 | **Weights, caps, curve and catalogue are fixed in code**; a platform admin can only switch the feature on or off. | No retroactive recalculation, no tuning debates in production. |
| 8 | **In-app notification only** — no e-mail, no channel webhook. | Recognition is a nicety, not a work item. |
| 9 | **Users can hide their gamification from others** (they still earn). | Not everyone wants public scoring. |
| 10 | **Silent retroactive backfill** at rollout. | Long-time contributors don't start at zero. |

### §23.2 Points

Points are awarded to the **user who did the thing** — the item's author for item
milestones, the liker's target for likes, the commenter for comments, the assignee for a
solved assignment. Weights (fixed, in `@innobox/shared/gamification`):

| Reason (`reason`) | Points | Awarded to | When | Award key |
|---|---|---|---|---|
| `challenge_submitted` | **5** | challenge author | the challenge is created | `challenge_submitted:<challengeId>` |
| `challenge_validated` | **20** | challenge author | its first entry into `valid` (`first_valid_at` is set) | `challenge_validated:<challengeId>` |
| `challenge_solved` | **15** | challenge author | its first entry into `solved` | `challenge_solved:<challengeId>` |
| `assignment_solved` | **15** | the challenge's assignee at that moment | its first entry into `solved`, when it has an assignee who is not also an author (a member of its co-author team, §39.9) | `assignment_solved:<challengeId>` |
| `solution_proposed` | **5** | solution author | the solution is created | `solution_proposed:<solutionId>` |
| `solution_validated` | **20** | solution author | its first entry into `valid` | `solution_validated:<solutionId>` |
| `solution_implemented` | **50** | solution author | its first entry into `implemented` | `solution_implemented:<solutionId>` |
| `like_received` | **1** | the liked item's author | a like by someone **other than the author** | `like_received:<parentType>:<parentId>:<likerId>` |
| `comment_posted` | **1** | the commenter | a comment is posted | `comment_posted:<commentId>` |
| `hype_received` | **3** | the hyped item's author | a hype (§26) — never on your own item, which is refused | `hype_received:<parentType>:<parentId>:<hyperId>` |
| `hype_fulfilled` | **0** | the hyper | an item they hyped first reaches `solved` (challenge) or `implemented` (solution) — drives the Talent Scout badge (§26.7) | `hype_fulfilled:<parentType>:<parentId>:<hyperId>` |
| `idea_approved` | **10** | the feature idea's proposer | a platform admin approves it (§38.10) — never a merge, a decline or a spam delete | `idea_approved:<ideaId>` |
| `idea_shipped` | **25** | the feature idea's proposer | a platform admin deletes the planned idea with *Notify that it shipped* ticked (§38.10) — drives the Roadmapper badge | `idea_shipped:<ideaId>` |
| `invite_fulfilled` | **0** | the inviter | a solution answering their invitation first leaves `proposed`, named, without them on its team — or at its self-reveal if it was anonymous (§40.5) — drives the Matchmaker badge | `invite_fulfilled:<challengeId>:<inviteeId>:<inviterId>` |

- **Who moved it doesn't matter.** A milestone counts whether the transition was an
  enforced one by a committee member or assignee, or an admin override (§7.2, §8.2).
- **First entry only.** The award key makes every milestone once-per-item: a solution
  that goes `valid → needs_improvement → valid` earns `solution_validated` once, and a
  §10.3 revert out of `solved` followed by a second solve earns nothing new.
- **Daily caps** (per recipient, per **UTC day** of the event): `comment_posted` earns
  points for the first **5** comments of the day, `like_received` for the first
  **25** likes received that day and `hype_received` for the first **10** hypes
  received that day. Past the cap the award row is still written, with
  **0 points**, so badges that count events (§23.4) still see it.
- **Never points for:** giving a like or a hype, marking a challenge as affecting you
  or having one marked (§41), following, editing, attaching a file, a comment
  on a deleted thread, a `not_selected`, `rejected` or `duplicate` outcome (nor when a
  duplicate's original is later solved, §42.1 decision 17), or liking your own item
  (no row at all). Withdrawing or deleting an item, deleting a comment, and unliking
  deduct nothing (decision 3).
- **Anonymous items.** While a challenge or solution is anonymous, none of its
  item-bound awards are written: no `*_submitted`, `*_validated`, `*_solved`,
  `*_implemented` or `like_received` for its author. Comments are never anonymous
  (§9), so `comment_posted` is always awarded — including the author's own comments on
  their anonymous item, which already show their name — and `assignment_solved` goes to
  the assignee, who is never anonymous. **On self-reveal** (§9) the item's awards are
  replayed in the reveal's transaction: every milestone the item has already reached,
  and one `like_received` per current like, each with `occurred_at` set to the original
  event time, taken from the item's first matching status audit row (or its creation,
  or the like's `created_at`). The daily caps apply per original UTC day. Badges and
  levels reached by the replay notify normally (§23.7).
- **Restricted namespaces** count in full (decision 5).
- **Co-authors (§39.9).** On a co-authored item, every row above that goes to the
  *author* goes to **each member** of the team in full, under the same award key, and
  a like by any member earns no member anything. A member who joins later gets the
  milestones the item already reached, dated to the join; leaving deducts nothing.
- **Agent access (§25.12)** adds one reason, `agent_connected` — **0 points**, once per
  user, written when they first approve an AI agent connection — and marks every award
  row whose item was created through an agent (`via_mcp`). Points themselves are
  unchanged: an item created through an agent earns exactly what it would in the
  browser.
- **The level total is the user's points over all their ledger rows, all time.**

### §23.3 Levels

A fixed curve of ten levels on cumulative points:

| Level | Name | Points needed |
|---|---|---|
| 1 | Newcomer | 0 |
| 2 | Contributor | 25 |
| 3 | Explorer | 75 |
| 4 | Problem Solver | 150 |
| 5 | Innovator | 300 |
| 6 | Catalyst | 500 |
| 7 | Trailblazer | 800 |
| 8 | Visionary | 1 200 |
| 9 | Pioneer | 1 800 |
| 10 | Luminary | 2 500 |

**Progress** is `(points − this level's threshold) / (next threshold − this level's
threshold)`, between 0 and 1. At level 10 progress is 1 and stays there; there is no
level 11. Levels are computed from the total on read, never stored.

### §23.4 Achievement badges

Permanent once earned (decision 3). **Tiered** badges have Bronze, Silver and Gold
tiers that upgrade in place: the badge shows its highest tier, and each tier keeps its
own earned date. **One-off** badges have a single step. Counts come from the ledger
(§23.8), so they follow the same anonymity and restricted-namespace rules as points,
and count capped (0-point) rows too.

| Badge (`badge_key`) | Kind | Earned for | Bronze / Silver / Gold |
|---|---|---|---|
| **Problem Spotter** (`problem_spotter`) | tiered | challenges you wrote that reached `valid` | 1 / 5 / 15 |
| **Solution Architect** (`solution_architect`) | tiered | solutions you wrote that reached `valid` | 1 / 5 / 15 |
| **Implementer** (`implementer`) | tiered | solutions you wrote that were implemented | 1 / 3 / 10 |
| **Challenge Closer** (`challenge_closer`) | tiered | challenges you wrote that were solved | 1 / 3 / 10 |
| **Champion** (`champion`) | tiered | challenges solved while you were the assignee | 1 / 5 / 15 |
| **Crowd Favorite** (`crowd_favorite`) | tiered | likes received from other people | 10 / 50 / 200 |
| **Conversation Starter** (`conversation_starter`) | tiered | comments posted | 10 / 50 / 200 |
| **Icebreaker** (`icebreaker`) | one-off | your first challenge submitted | — |
| **First Idea** (`first_idea`) | one-off | your first solution proposed | — |
| **Full Circle** (`full_circle`) | one-off | a solution you wrote is implemented on a challenge you also wrote | — |
| **Plugged In** (`plugged_in`) | one-off | your first AI agent connected (§25.12) | — |
| **Co-Pilot** (`co_pilot`) | one-off | your first challenge submitted through an agent | — |
| **Agent of Change** (`agent_of_change`) | one-off | your first solution proposed through an agent | — |
| **Human in the Loop** (`human_in_the_loop`) | one-off | a challenge or solution you submitted through an agent reached `valid` | — |
| **Talent Scout** (`talent_scout`) | tiered | items you hyped that were later solved or implemented (§26.7) | 1 / 5 / 20 |
| **Roadmapper** (`roadmapper`) | tiered | feature ideas you proposed that shipped (§38.10) | 1 / 3 / 10 |
| **Matchmaker** (`matchmaker`) | tiered | invitations of yours that paid off — the invitee proposed (§40.7) | 1 / 5 / 20 |

- **Evaluation.** After writing award rows, the same transaction re-counts the affected
  user's relevant reasons and inserts any newly reached `(badge, tier)` rows
  (`ON CONFLICT DO NOTHING`). A jump across several tiers at once (a self-reveal, the
  backfill) inserts each tier reached.
- **Full Circle** is checked when a `solution_implemented` award is written: the
  solution's author also wrote the parent challenge and has an award row for it — for
  co-authored items, each person who is a member of both teams (§39.9). While
  either item is anonymous no award exists, so the badge waits for both reveals; the
  replay of the second reveal earns it.
- The four **agent badges** count ledger rows with `via_mcp = true` (and, for Plugged
  In, the 0-point `agent_connected` row); they appear among the locked badges only while
  agent access is on (§25.12).
- The **catalogue is fixed in code**. There is no manual grant or revocation (§19).

### §23.5 Leader badges

A live marker that a person **currently tops** a §13.3 leaderboard metric. Purely
derived from the leaderboard's own data; nothing is stored.

- **Metrics × windows:** the five §13.3 metrics (solutions implemented, challenges
  submitted, solutions proposed, likes received, points), each in the **30-day** and
  **all-time** windows — up to ten per person.
- **Who leads:** everyone **tied** at the single highest value of a metric in a window.
  A metric with nobody above zero in a window has no leader. Computed from the same
  per-(metric, window) query results the leaderboard uses, cached alongside them —
  the tied-for-first rows are the contiguous prefix sharing the top row's value, so no
  new aggregate is needed.
- **Glyphs:** 🚀 implemented, 💡 challenges, 🧩 solutions, ❤️ likes, ⭐ points, each in a
  small colored circle (§2.2 tokens: `--accent`, `--accent-2`, `--ok`, `--warn`,
  `--accent` respectively). The **all-time** variant carries a small crown overlay; the
  30-day variant has none. Tooltip and `aria-label`: *"<Metric> leader — all time"* /
  *"<Metric> leader — last 30 days"*.
- **Where:** the *Currently leading* strip on the profile (§23.6) and the hover card
  (§13.8). **Not** under avatar bubbles elsewhere.
- **Opt-out:** a hidden user's leader badges are not shown to others (§23.9); the
  computation is unchanged, so their hiding never promotes someone else to leader.

### §23.6 Surfaces

When the feature is **off** (§23.10) none of this renders and the payloads below carry
`null` in place of each gamification block.

- **Profile — own (§13.5).** An **Achievements** section below identity: a level card
  (level number and name, total points, a progress bar with *"N points to <next
  level name>"*, or *"Top level reached"* at level 10); the *Currently leading* strip
  (omitted when empty); then the badge grid — earned badges first, newest first, each
  showing its tier and the date it was earned (through the shared formatter); then the
  **locked** badges, greyed, each with its criterion and progress (*"3 of 5 challenges
  validated"*). The owner always sees all of it, whatever their opt-out.
- **Profile — someone else's.** The same level card, *Currently leading* strip and
  earned badges; **no locked badges** and no per-badge progress. A user who has hidden
  their gamification (§23.9) shows no Achievements section at all.
- **Hover card (§13.8).** Below the directory lines: a level chip (*"Lv 4 · Problem
  Solver"*), the leader glyphs, and the **3 most recently earned** badges (highest tier
  each). Omitted for a hidden user.
- **Leaderboard (§13.3).** A small level chip (*"Lv 4"*) beside each row's name, on
  every metric. Omitted for a hidden user.
- **Progress ring (§13.6).** A thin ring around the avatar bubble, filled clockwise
  from 12 o'clock to the user's level progress: `--accent` arc on a `--line` track, and
  a full ring in `--warn` (gold) at level 10. **Only on medium and large bubbles** —
  profile pages, the hover card, leaderboard rows and the sidebar account bubble (your
  own); never on the small list bubbles (cards, comments, chips, triage rows, search
  results), where a ring at 24 px is noise. No ring on an anonymous, deactivated or
  scrubbed bubble, nor for a hidden user when someone else is looking. The ring is
  decorative; the bubble's `aria-label` gains *", level 4"*. It does not animate under
  `prefers-reduced-motion: reduce`.
- **Nothing ever names the item behind an award** — not the profile, the card, the
  ledger API or a notification. That is what lets restricted work count (decision 5).

### §23.7 Notifications & the achievement toast

- **§12.1 event 13 — "Achievement earned"**: a new badge, a badge tier upgrade, or a
  new level. **In-app only**: it writes an inbox row and **no outbox row** — no e-mail,
  no channel webhook. One inbox row **per triggering transaction** listing everything
  that transaction earned (*"You earned Implementer (Silver) and reached level 5 —
  Innovator."*), linked to `/profile`. The row references no challenge or solution, so
  the §10.3 cascade never removes it.
- **Recipient:** only the earner. Gated by the **Achievements** preference
  (`notify_achievements`, §13.5, default on) at insert time, like the §12.1 per-event
  toggles: when off, no inbox row is written. Not written while the feature is off.
- **Toast.** On page load, when the `me` payload's `newAchievements` is non-empty, the
  app shell shows **one** celebratory toast summarizing them (the same copy as the inbox
  row), then posts `me/achievements-seen`, which advances `achievements_seen_at`.
  `newAchievements` lists badge tiers and levels earned after
  `max(achievements_seen_at, gamification_enabled_at)`, so enabling the feature never
  floods anyone with old news. The toast is suppressed when `notify_achievements` is
  off. Seeing the toast does not mark the inbox row read.

### §23.8 Data model (migration 0040)

- **`gamification_ledger`** — id (bigint identity), user_id (FK `users`), reason (the
  §23.2 enum), points (smallint ≥ 0), award_key (text), item_type (`challenge |
  solution`), item_id (uuid, **no FK**), occurred_at (timestamptz — the event time,
  which drives the 30-day window), created_at. **Unique `(user_id, award_key)`**.
  Indexes on `(user_id, reason)` and `(occurred_at)`.
  **Append-only:** the app role has INSERT/SELECT only, plus DELETE solely for the §3
  erasure; no UPDATE. `item_id` carries no FK on purpose: the §10.3 delete cascade does
  **not** touch the ledger (decision 3), and the id is never returned by any API — it
  exists only so the Points ranking can apply the live org-visible test. With §25 the
  ledger also gains `via_mcp` (boolean) and the 0-point, item-less `agent_connected`
  reason (§25.12, §25.13); with §26 the reasons `hype_received` and the 0-point
  `hype_fulfilled` (§26.7, §26.10); with §38 the item-less reasons `idea_approved` and
  `idea_shipped` (§38.10, §38.13); with §40 the 0-point `invite_fulfilled` (§40.7,
  §40.10).
- **`user_badges`** — user_id (FK), badge_key, tier (`1 | 2 | 3`, null for a one-off),
  earned_at. Unique `(user_id, badge_key, coalesce(tier, 0))`. Same grants as the
  ledger.
- **`users`** gains **gamification_public** (boolean, not null, default true — §23.9),
  **notify_achievements** (boolean, not null, default true — §23.7) and
  **achievements_seen_at** (nullable timestamptz; the toast marker, set to the backfill's
  run time for every existing user).
- **`platform_settings`** gains **`gamification_enabled`** (default **false**),
  **`gamification_enabled_at`** (stamped on each off → on flip) and
  **`gamification_backfilled_at`** (§23.11).
- **Concurrency.** Award writing takes a transaction-scoped advisory lock per
  recipient, so two concurrent comments can't both slip under the daily cap, and uses
  `INSERT … ON CONFLICT (user_id, award_key) DO NOTHING` so a retried or concurrent
  trigger can't double-award.
- **In the triggering transaction.** Awards and badge evaluation run inside the same
  transaction as the action that earns them: the create, the status transition (incl.
  the §8.3 auto-close, which awards `solution_implemented`, `challenge_solved` and
  `assignment_solved` together), the like toggle, the comment post, the self-reveal. A
  failed award fails the action — but the award code does no I/O beyond these inserts.
- **Accrual is independent of the switch.** Awards are written whether the feature is
  on or off; the switch hides surfaces and suppresses notifications only, so turning it
  on shows accurate totals at once.

### §23.9 Privacy & visibility

- **Hide from others** — the profile switch **"Show my level and badges to others"**
  (`gamification_public`, default on). When off: other viewers see no level, ring,
  badge, leader badge or level chip for that user, anywhere; the user is **excluded from
  the Points ranking** (the next person moves up); the other four §13.3 metrics are
  unchanged. They keep earning and see everything themselves. Toggling is silent (not
  audited, like the e-mail switch) and immediate.
- **Invariant 2.** A person's total, level and badges are viewer-independent numbers
  that name no item, namespace or count of hidden items — accepted as not leaking a
  restricted challenge (decision 5). The **Points ranking** applies the live §13.3
  org-visible test to each ledger row's item (rows whose item no longer exists, or is
  no longer org-visible, drop out of the ranking — not out of the person's total).
  **Item-less rows** (`agent_connected`, and the §38.10 `idea_approved` and
  `idea_shipped`) have no item to test and count in full: they name no item or
  namespace.
- **Invariant 3.** No award exists for an anonymous item's author until self-reveal,
  so nothing in the ledger, a badge's earned date, a level change or a notification
  can correlate a person with an anonymous item. The replay at reveal backdates
  `occurred_at` but writes the rows only then.
- **Deactivated users** keep everything and show it (their profile still renders,
  §13.5), with no ring on the greyed bubble. **Erasure (§3)** deletes the user's ledger
  rows and badges and resets the three `users` columns.

### §23.10 Platform switch (§14.3)

A **Gamification** card on `/admin/settings` with one switch, **"Points, levels and
badges"**, off by default. Audited as `settings.gamification_enabled_changed`
(`after: { enabled }`). Off hides every surface in §23.6, the Points metric on
`/leaderboard` and the two profile preferences; accrual continues (§23.8).

### §23.11 Backfill

A one-time **worker** job, run when `gamification_backfilled_at` is null, replays the
existing history into the ledger under §23.2's rules: challenges and solutions
(creation; first entry into `valid`, `solved` and `implemented`, from the
`*.status_changed` audit rows, falling back to `first_valid_at` / `status_changed_at`),
the challenge's **current** assignee for `assignment_solved` (the history of who held
an assignment at the solve is not reconstructed), likes, and non-deleted comments.
Anonymous items earn their author nothing (the assignee, never anonymous, still earns
`assignment_solved`, exactly as live). Every row keeps its original `occurred_at`, and the daily
caps apply per original day. Then it evaluates badges for every user, writes **no
notifications**, stamps `gamification_backfilled_at`, and writes one
`gamification.backfilled` audit row (actor system; `after: { users, awards, badges }` —
counts only). The job is idempotent (award keys), so a crash mid-run is resumed by the
next start.

### §23.12 API, audit, tests

- **API (§16).** `me` `GET` carries `gamification: { points, level, levelName,
  progress } | null` (for the sidebar ring) and `newAchievements[]`;
  `POST me/achievements-seen`. `profile` (own) carries the full block — points, level,
  progress, leading, earned and locked badges; `profile/:userId` the public block, or
  `null` when hidden or off; `PATCH profile` accepts `gamificationPublic` and
  `notifyAchievements`. `users/:id/card` carries `gamification: { level, levelName,
  progress, leading[], recentBadges[] } | null`. `leaderboards` accepts
  `metric=points`, and every row carries `level` / `progress` (null when hidden or off).
  No endpoint returns ledger rows or item ids.
- **Audit (§15).** `settings.gamification_enabled_changed` and
  `gamification.backfilled` (both under the Admin audit chip — `gamification.*` joins its
  patterns). Awards, badges, level-ups, the opt-out and the
  achievements-seen marker are **not** audited — the ledger is their own append-only
  record.
- **Tests.** Unit: the weights, caps (5 comments, 25 likes per UTC day, 0-point rows
  beyond), the level curve and progress, tier evaluation including multi-tier jumps,
  Full Circle, award-key idempotence. Integration: awards written in the triggering
  transaction for create, transition (enforced and override), §8.3 auto-close, like,
  comment; no award while anonymous and the replay on self-reveal with backdated
  `occurred_at`; no deduction on unlike, revert, withdraw or §10.3 delete; the Points
  ranking's org-visible test and opt-out exclusion; leader-badge ties; hidden users
  masked in profile, card and leaderboard; erasure clears the rows; switch off hides
  surfaces and suppresses event 13 while accrual continues; the backfill's idempotence
  and silence. e2e: a solution implemented → the author's toast, the badge on their
  profile and the inbox row.

## §24 Public submissions (outside the organization)

People outside the organization — customers, partners, suppliers — can send a
challenge through a **public web form**, without an account and without signing in.
Nothing they send reaches InnoBox's challenge list directly: it waits in a separate
**intake queue** until a platform admin accepts it, which turns it into an ordinary
challenge in `awaiting_triage`, or declines or discards it. This is the second, and only
other, unauthenticated surface (§2.1 invariant 2).

### §24.1 Decisions

| # | Decision | Why |
|---|---|---|
| 1 | **Off by default**; a platform admin switches it on in Platform settings. | A public write path is a deliberate choice for each deployment. |
| 2 | **Self-hosted proof-of-work** plus a honeypot field and per-IP and per-address limits. No third-party CAPTCHA. | No visitor data to a third party, no cookies, no consent banner, and it works on any self-hosted deployment. |
| 3 | **Name and a verified e-mail** are required, and the company is optional. A submission is held until the submitter clicks the confirmation link. | It stops most spam, and admins have a verified address to write to. |
| 4 | A **separate intake queue**, reviewed by **platform admins only**. Accepting creates the challenge; declining or discarding never does. | Spam never gets a challenge number, notifications or webhook posts. |
| 5 | **Text only**, no attachments. | Anonymous uploads are the riskiest part of a public form. |
| 6 | Inside InnoBox the author shows as **"External submission"** plus the company. Name and e-mail are visible to the item's admins only. | Personal data of a non-employee stays with the people who need it. |
| 7 | The submitter gets **key e-mails only**: confirm, accepted or declined, and the final outcome. | They are kept informed without a public status page or an account. |
| 8 | Contact details are **erased 90 days after closure**; unconfirmed submissions are deleted after **7 days**. | Data minimization for people with no other relationship to the platform. |
| 9 | The submitter may say **who should see** the challenge — specific people (by e-mail), specific teams (free text), or everyone in the organization. It is a **request**: the admin settles the real visibility on accept. | Outside submitters often know who inside should handle their challenge; the platform admin stays the gate, and the form still reads no application data. |
| 10 | The app **sheds load cheaply** (no database read before the per-IP limit), but absorbing **volumetric and distributed floods is the edge's job**. | One web instance with in-process buckets cannot stop a botnet. It can make sure that a flood it rejects costs it nothing and never starves the rest of InnoBox. |

### §24.2 The switch and its preconditions

The §14.3 **Public submissions** card holds:

- **Accept public submissions** — a switch, **off** by default.
- **Privacy notice** — plain text, ≤ 4 000 characters, shown on the public form above
  the consent checkbox. `https` URLs in it render as links (`rel="noopener
  noreferrer"`); everything else is escaped text. It ships empty, and no default text
  lives in the repository (§2.3): what to tell outside submitters is each deployment's
  decision.
- **The public address** — `<PUBLIC_BASE_URL>/submit`, read-only, with a copy button.
  No **unauthenticated** surface links to it — not the signed-out Home, not the public
  form's own pages — so an outsider cannot discover it: the organization shares it
  wherever it wants outside submissions to come from. Inside the app, the one other
  place that offers it is the §6.1 *"or ask a customer to challenge us"* copy link on
  `/challenges/new`, shown to signed-in users only while the feature is live, so any
  employee can hand the address to a customer. On the card, under the address,
  a muted line names what the deployment must provide before sharing it (§24.4 *Edge
  protection*).

The switch can be turned **on** only when all three hold: `PUBLIC_INTAKE_KEY` is valid
(§2.3), the privacy notice is not empty, and an e-mail transport is available (Graph
connected with a saved wrapper, or the SMTP fallback, §12.1). Otherwise it is disabled,
and the card lists **every** unmet precondition at once, not just the first, so an admin
can fix them all in one pass. The list sits under the switch's description, headed
*"Before you can switch this on:"*, one line each, in the fixed order key → notice →
transport, with the existing plain-text hint for each:

- *"Set PUBLIC_INTAKE_KEY — a 32-byte base64 key — on the web service."*
- *"Enter a privacy notice first."*
- *"Connect the notification sender (or configure the SMTP fallback) first."*

The notice line counts the **saved** notice: text typed but not yet saved still shows
it. The list updates when the card reloads after a save. When nothing is missing, the
list is absent. If a precondition stops holding later (the key is
removed, or the mailbox disconnected), the public routes answer **404** until it is
fixed, and the card shows the same list in the danger colour under the heading
*"The form is offline until this is fixed:"*. The queue stays usable for anything already received.
The web process caches whether the form is live for **10 seconds** (§24.4 *Load
shedding*), so a precondition that stops or starts holding takes effect within that
time. Saving the card clears the cache, so turning the switch on or off takes effect at
once. Changing the switch or the
notice is audited as `settings.public_submissions_changed` (`after: { enabled,
noticeLength }`).

While the switch is off, `/submit`, `/submit/confirm` and every `/api/public/*` route
answer **404**, so the feature cannot be discovered. Rows already in the queue stay
reviewable.

### §24.3 The public form — `/submit`

A standalone page **outside AppShell**: the logo and product name on top, no sidebar,
no account menu, no search, no colophon and no version number. It follows the system
light/dark preference, works at phone width, and makes **no** request that returns
application data. Its only data request is `GET /api/public/settings`, which returns the
privacy notice alone. A small *"Work here? Sign in"* link points to `/`.

Fields, with the §6.1 limits where one exists:

- **Title** (required, ≤ 120) and **Description** (required, ≤ 10 000), each with a
  character counter.
- **Your name** (required, ≤ 120), **Your e-mail** (required, ≤ 254, syntax-checked),
  **Company** (optional, ≤ 200).
- **Who should see this?** — a radio group, required, with three options; a hint below
  it reads *"The team that reviews your submission decides the final visibility."*
  The options appear in this order:
  - **Everyone in the organization** — the default.
  - **Specific teams** — reveals a required tag field, **Team names**, free text.
    Pressing **Enter** or **comma** locks a name in as a tag when it has **at least 3
    characters** after trimming (any characters count) and at most 100; otherwise
    *"Team names need at least 3 characters."* Pasting splits on commas, semicolons and
    line breaks (not spaces — team names may contain them). **1–10** names; a
    case-insensitive duplicate is refused.
  - **Specific people** — reveals a required tag field, **Their work e-mails**. Typing
    an address and pressing Enter or comma locks it in as a tag when it passes the same
    syntax check as *Your e-mail* (≤ 254); otherwise it stays in the field with the
    inline error *"Enter a valid e-mail address."* Pasting splits on commas, semicolons,
    spaces and line breaks: valid addresses become tags, and the rest stay in the field,
    flagged. **1–20** addresses, compared lower-cased; a duplicate is refused inline
    (*"Already added."*).

  Both tag fields work the same way. Each tag has a **✕** (`aria-label="Remove <value>"`),
  Backspace in an empty field removes the last tag, and the tags form a list announced
  to assistive tech. When **Submit** is pressed with text still in the field, valid
  text is locked in as a tag and the submission goes ahead; invalid text **blocks** it
  with the inline error and focus moves to the field. An empty field under the selected
  option blocks too (*"Add at least one e-mail address."* / *"Add at least one
  team."*). Only the selected option's tags are sent; tags typed under the other option
  are kept in the page until it is left, in case the submitter switches back. The
  e-mails are checked for syntax only: the form never looks them up, because a
  directory check would tell a stranger who works here.
- The **privacy notice**, then **"I have read the privacy notice"** (required checkbox).
- A **honeypot** field, hidden from people and from assistive tech (`aria-hidden`,
  `tabindex="-1"`, off-screen, `autocomplete="off"`).
- **Submit**, disabled until the proof-of-work is solved. While it is being solved, a
  muted line reads *"Checking your browser…"*, and it needs no interaction.

There is no impact area, namespace or anonymity choice, and the visibility choice above
is only a request. The admin decides all of them on accept. There is no duplicate check
either: it would expose existing challenges to the public. After a successful submit
the form is replaced with: *"Check your inbox. We've sent a confirmation link to <the
address typed>. Your submission is sent for review only after you confirm it, and the
link works for 24 hours."*

### §24.4 Bot defence and abuse limits

- **Proof-of-work.** `GET /api/public/pow` issues a challenge in the ALTCHA style: a
  random `salt` carrying its own expiry (**10 minutes**), `challenge = SHA-256(salt ‖
  n)` for a secret random `n ≤ maxNumber`, and an HMAC-SHA-256 `signature` under
  `PUBLIC_INTAKE_KEY`. The browser searches for `n` and sends it with the submission.
  `maxNumber` is a server constant sized so a mid-range phone finds `n` in about one
  second. The solver is part of the page's own bundle, runs in small chunks that yield
  to the event loop, and uses no Web Worker, `blob:` URL or third-party script, so the
  §2.4 policy is unchanged. The server checks the signature, the expiry and the hash,
  and then that the salt is **unspent**: `pow_salt` is unique on `public_submissions`,
  so a solved challenge buys exactly one row.
- **Honeypot and timing.** A filled honeypot, or a submission arriving less than **3
  seconds** after its challenge was issued, is **silently dropped**. The response is the
  normal 202, nothing is stored or sent, and only the metric counts it.
- **Load shedding.** Every public route, and the `/submit` and `/submit/confirm` pages,
  does its work in this order:
  1. Read whether the form is live from a **10-second in-process cache** (§24.2). Off →
     **404**. While the cache is fresh this costs no database read, so a flood against
     a switched-off form is free too.
  2. **Routes only:** take a per-IP token (below). Refused → **429**, before the body is
     read and before any database read.
  3. Only then read the body and touch the database.

  This keeps the 404-while-off answer, so the feature stays undiscoverable, and a
  rejected request never takes a connection from the database pool that the rest of
  InnoBox shares. The pages make no database read beyond the cached state. A flood of
  page loads costs rendering only, and that is the edge's to absorb (below).
- **Per-IP limits** (token buckets in the web process, keyed by the client IP chosen by
  `TRUST_PROXY`, IPv6 by /64, like the CSP sink, §2.4): `GET /api/public/pow` and
  `GET /api/public/settings` **30 per minute**; `POST /api/public/submissions` **5 per
  hour**; `POST /api/public/confirm` **20 per hour**. Exceeded → **429** with
  `Retry-After` and *"Too many requests — try again later."*
- **Per-address limit.** At most **3** confirmation e-mails per address per 24 hours,
  counted over the `public_submissions` rows (addresses compared lower-cased). Beyond
  that a submission is **silently dropped** with the normal 202, so the form never tells
  anyone whether an address has been used.
- **Platform ceiling.** At most **100** confirmation e-mails per hour across the whole
  platform, so the service mailbox cannot be turned into a mail cannon. Beyond that,
  submissions answer **429** until the hour rolls over.
- **The confirmation e-mail carries nothing the submitter wrote**: not the title, not
  the description, not even the name. An unverified address may belong to someone else,
  and the organization's mailbox must not deliver a stranger's text to it.
- **Web baseline (§2.4).** The public routes keep the `Origin` check and the JSON
  `Content-Type` rule (the form posts with `fetch` from the same origin). Their bodies
  are capped at **64 KB**. They never read a session, even when one is present, and they
  answer a signed-in employee exactly as they answer anyone else. Like the CSP sink,
  their 4xx and 429 responses are **not** recorded in the system log (§14.7) and are
  **not** audited: an unauthenticated route must not become a write path into either
  table. They are counted in **`innobox_public_submissions_total{outcome}`** instead,
  with `outcome` one of `received`, `confirmed`, `honeypot`, `too_fast`, `pow_failed`,
  `address_capped`, `ip_limited` and `ceiling`.
- **Edge protection (deployment).** The limits above stop spam and a single abusive
  client. They do not stop a volumetric or widely distributed flood. A deployment that
  turns the form on should put it behind edge protection: rate limiting, a WAF or a CDN
  at the org reverse proxy, scoped to `/submit*` and `/api/public/*` if it wants to
  leave the rest alone. It must also set `PROXY_TRUSTED_RANGES` (§2.3), or every
  per-IP limit here becomes one shared bucket. The §14.3 card says so in a muted line
  under the public address: *"Before sharing this address, make sure your reverse proxy
  forwards the real client address and protects this page against floods."*

### §24.5 Confirmation and the review queue

- **Received.** A valid submission inserts a `public_submissions` row in `unconfirmed`,
  with a random 32-byte token (only its SHA-256 is stored) expiring in **24 hours**, and
  sends the confirmation e-mail. Its subject is *"Confirm your submission"* and its text
  is fixed: someone used this address to send a challenge to InnoBox, it will be
  reviewed only after they confirm, and if it was not them they can ignore the e-mail
  and nothing will be kept. The link is `<PUBLIC_BASE_URL>/submit/confirm#<token>`. The
  token sits in the **fragment**, so it never reaches a server log, a proxy log or a
  `Referer`.
- **Confirm.** `/submit/confirm` reads the fragment and shows a **"Confirm my
  submission"** button; it never confirms on load. E-mail security scanners open links
  automatically, and a scanner must not confirm for the submitter. The button POSTs the
  token. Valid, unexpired and unused → the row becomes `pending_review`, `confirmed_at`
  is stamped, the token hash is cleared, and §12.1 **event 14** goes to every platform
  admin. The page then reads *"Thank you — your submission is with our team. We'll
  e-mail you once it has been reviewed."* Anything else (unknown, expired, already
  used) → one generic *"This link is invalid or has expired."*, with no distinction
  between the cases.
- **The queue — `/admin/public-submissions`.** A **Public submissions** card on the
  Administration console, platform admins only, with a count bubble for
  `pending_review` rows (`1`–`9`, then `9+`, hidden at zero). The page has the §14
  breadcrumb and two tabs. **Pending review** (the default) lists rows oldest first;
  **Decided** lists accepted and declined rows from the last 90 days, newest first. Each
  row shows when it was confirmed, the title, the company, the name and the e-mail.
  Selecting a row opens a review panel with the full title and description, the contact
  details, the **requested visibility** (*"Requested: Everyone in the organization"*,
  *"Requested: Specific people"* with the addresses as tags, or *"Requested: Specific
  teams"* with the team names as tags), and **Similar challenges**: the §6.1 similarity check run as the reviewing
  admin, authors masked per §9. The panel offers three actions:
  - **Accept** — a dialog to choose the **namespace** (non-archived; default `global`),
    **visibility** (`org`, `namespace` or `people`, §4.3) and **impact area** (active
    areas). The visibility is pre-filled from the request:
    - *Everyone in the organization* → `org`.
    - *Specific people* → `people`, with the §4.3 list editor pre-filled: each address
      that matches an active user becomes that user's tag, and each other one a pending
      tag marked *"No InnoBox user yet"*, so the admin can spot and remove a typo.
    - *Specific teams* → `namespace`. The requested team names are shown as read-only
      tags above the namespace picker. While visibility is `namespace` and the
      namespace is still `global` — which would mean everyone — **Accept** is disabled,
      with the hint *"Choose the namespace that matches the requested teams, or a
      different visibility."*

    The admin may change any of it before accepting. Choosing *Client*
    pre-fills the client name with the company. The dialog also shows the **title and
    description**, pre-filled and editable under the §6.1 limits, so the admin can, say,
    remove a phone number before it reaches every employee.
  - **Decline** — an optional note to the submitter (≤ 1 000 characters, plain text),
    included in the decline e-mail.
  - **Discard as spam** — a single confirm. It sends nothing and **deletes** the row at
    once.

  A decision on a row someone else has already decided is **409** (*"Another admin has
  already reviewed this submission."*).

### §24.6 Accepting — the challenge inside InnoBox

**Accept** runs **one transaction**. It creates the challenge through the normal §6.1
create path, in `awaiting_triage` with a new number, the chosen namespace, visibility
and impact area, `author_id` null, `public_submission_id` set and `is_anonymous` false.
With `people` visibility the access list is written in the same transaction
(`challenge.access_changed`, `via: "accept"`); because the challenge starts in
`awaiting_triage`, the listed people see it, and get event 15, only once it leaves
triage (§4.3, §12.1). It marks the submission `accepted` with `decided_at`/`decided_by`. After commit,
everything a new challenge triggers follows: §12.1 event 1 to the namespace's admins
(and all platform admins) and to the innovation board members who can see the
challenge (§45.5), the §12.4 `challenge.created` webhook, and the audit row,
`challenge.created` with `source: "public"` plus `editedOnAccept: ["title",
"description"]` naming whichever fields the admin changed. Nobody is auto-followed
(there is no author), and the accepting admin is recorded in the audit log, not as the
author.

How an external challenge appears:

- **Author.** Wherever an author is shown — cards, list rows, the detail page, search
  results, the triage queue, e-mails to employees, webhook payloads, the triage CSV
  export — it reads **"External submission"**, followed by **"· <company>"** when one
  was given. It uses the neutral bubble, like an anonymous author, with this label in
  place of "Anonymous". It is **not** anonymous in the §9 sense: there is nothing to
  reveal, and the reveal action is absent.
- **Contact details.** The detail page shows a **"Submitted from outside"** panel to the
  item's namespace admins and to platform admins only, with the name, the e-mail and
  the date confirmed. After erasure it reads *"Contact details erased on <date>"*. The
  panel is the **only** place the name and e-mail appear. They are never in search,
  exports, webhooks, e-mails to employees, AI prompts (§22.7) or audit payloads.
- **No author.** The author-only actions (edit, withdraw, resubmit, self-reveal, §10.1)
  belong to nobody, and the author recipient route of every §12.1 event is empty. Nor
  can it have co-authors: a team only grows from its members, and it has none (§39.4). An
  admin may still edit the challenge as on any other. **`needs_improvement` is
  refused** for an external challenge, for every role (**422**, *"An outside submission
  has no author who can improve it."*), because nobody could act on it. The enforced
  transition list and the admin status picker both leave it out.
- **Everything else is ordinary.** Solutions, comments, likes, follows, assignment,
  state machines, featuring, trash and delete, AI tasks and KPIs apply as to any
  challenge. Leaderboards, profiles and gamification ignore it: it has no author to
  credit. The duplicate check (§6.1) finds it like any other challenge.

### §24.7 E-mails to the submitter

These are outbox rows with `recipient_email` set and no `user_id` (§5), sent from the
service mailbox through the normal transport, wrapper and retry policy. They are never
held for a digest and no user preference applies. They carry **no link into InnoBox**
(the submitter cannot sign in) — not even the §12.1 *"Manage email notifications"*
footer, which every e-mail to a user ends with — no employee names, no comments and no solution content,
and the §12.1 content-safety rules apply. No mail is sent once the contact details are
erased.

| When | Subject | Body |
|---|---|---|
| Submission received | *Confirm your submission* | §24.5: fixed text and the confirm link only |
| Accepted | *Your submission is under review* | The title as submitted, and that the team will now look at it |
| Declined | *About your submission* | The title as submitted, that it will not be taken further, and the admin's note when there is one |
| The challenge first reaches `solved` | *Your submission has been solved* | The title as submitted, and that a solution has been put in place |
| The challenge first reaches `rejected` | *An update on your submission* | The title as submitted, and that it has been closed without a solution |
| The challenge is marked as a duplicate (§42.6) | *Your submission joins an existing challenge* | The title as submitted, and that the same problem had already been raised, so it will be taken forward there and they will hear how it ends |

The outcome mail is sent **at most once per submission**, on the challenge's first
transition into `solved` or `rejected`. A flag on the row enforces this, and a later
status change does not re-arm it. A challenge that is trashed or deleted (§10.3,
§10.4) sends nothing. **While the challenge is a duplicate, its outcome follows its
original** (§42.6): the mail goes when the original first reaches `solved` or
`rejected`, or at the mark when the original already has (in place of the merge mail),
and a withdrawn original sends *"An update on your submission"*. The merge mail is sent
at most once per submission (`merge_mailed_at`).

### §24.8 Retention and erasure

A daily worker job enforces:

- **Unconfirmed** rows are **deleted** 7 days after `created_at`.
- **Declined** rows have `submitter_name` and `submitter_email` set to null, and
  `requested_emails` and `requested_teams` emptied, 90 days after `decided_at`.
- **Accepted** rows are erased the same way 90 days after the challenge **first**
  reaches `solved` or `rejected`; that transition sets `contact_erase_due_at`. A
  challenge that never closes keeps its contact details while it is open. For a
  duplicate (§42.6) the clock starts with its outcome mail — when its original first
  closes or is withdrawn — or, with no mail, when its original is deleted.
- **Discarded** rows were already deleted (§24.5). A purged challenge (§10.3) takes its
  submission row with it.

The company name and the submission's own text are kept: they are the challenge's
content, not contact data. The requested e-mails and team names go with the contact
details, on every erasure path. The challenge's own **access list** (§4.3) is access
control, not contact data, and is unaffected by the erasure. A platform admin can also **Erase contact details** at any
time, from the review panel or the *Submitted from outside* panel, for example when the
submitter asks. Every erasure writes `public_submission.contact_erased` (`trigger:
"manual" | "retention"`). The §3 user erasure does not apply: the submitter is not a
user.

### §24.9 API, audit, tests

- **Public routes**, all 404 while the switch is off (§24.2):
  `GET /api/public/settings` → `{ privacyNotice }`; `GET /api/public/pow` →
  `{ algorithm, salt, challenge, maxNumber, signature }`;
  `POST /api/public/submissions` `{ title, description, name, email, company?,
  visibility: "org" | "people" | "teams", emails?: string[], teams?: string[], consent:
  true, website (the honeypot), pow: { salt, number, signature } }` (`emails` required,
  1–20, iff `people`; `teams` required, 1–10, iff `teams`; the other array absent or
  empty, else **422**) → **202**
  `{ ok: true }`, **400/422** for invalid fields, **403** for a missing, invalid,
  expired or spent proof-of-work (*"Verification failed — reload the page and try
  again."*), **429** per §24.4; `POST /api/public/confirm` `{ token }` → **200**, or
  **410** for the generic invalid-or-expired answer.
- **Admin routes**, platform admin only (**403** for namespace admins, like the other
  platform-only admin routes): `GET /api/admin/public-submissions?status=pending|decided`,
  `GET /api/admin/public-submissions/:id` (with `similar[]`), `POST …/:id/accept`
  `{ namespaceId, visibility: "org" | "namespace" | "people", access?: { userIds,
  emails }, impactAreaId, clientName?, title, description }` (`access` required iff
  `people`, 1–100 entries, **422** otherwise) → `{ number }`; the detail route returns
  `requested: { visibility, emails, teams }` and, for `people`, each address resolved
  to `{ email, user: { id, displayName } | null }`, `POST …/:id/decline` `{ note? }`, `POST …/:id/discard`,
  `POST …/:id/erase-contact`, and `GET /api/admin/public-submissions/count` →
  `{ pending }` for the console bubble. The challenge detail payload gains
  `external: { company } | null` for every viewer, and `externalContact: { name, email,
  confirmedAt, erasedAt } | null` for the item's admins only.
- **The card's read model** (`publicSubmissions` in `GET /api/admin/settings`) carries
  `unmet: [{ precondition: "key" | "notice" | "transport", hint }]`. It holds every unmet
  precondition in the §24.2 order and is empty when none are unmet. The existing
  `missing`/`hint` pair, which names the first one only, stays for compatibility.
- **The share link**, any authenticated user (**401** without a session):
  `GET /api/public-submissions/link` → `{ url: "<PUBLIC_BASE_URL>/submit" }` while the
  feature is live (switch on and every precondition holds), `{ url: null }` otherwise —
  always **200**, never 404, and it carries nothing else (no notice, no precondition
  detail). It is not under `/api/public/*`: it reads a session and does not follow the
  §24.2 404-while-off rule. Read-only; not audited.
- **Audit (§15)**, every row under the Admin chip (`public_submission.*` joins its
  patterns), each carrying the submission id and **never** a name or an e-mail:
  `public_submission.accepted` (with the challenge number), `public_submission.declined`
  (whether a note was sent, not the note), `public_submission.discarded`,
  `public_submission.contact_erased`, and `settings.public_submissions_changed`.
  Receiving and confirming are unauthenticated and are **not** audited (§24.4); the
  metric counts them.
- **Tests.** Unit: proof-of-work issue and verify (signature, expiry, wrong number,
  spent salt); the load-shedding order (a cached-off form answers 404 and a refused
  token answers 429, both without a database read or a body read; saving the card clears
  the cache); the IPv6 /64 key; the bucket store's 50 000-key bound with
  least-recently-used eviction; the honeypot and timing drops; the per-address and platform caps; the
  e-mail templates (the confirmation carries no submitted text, and no submitter e-mail
  carries the *Manage email notifications* footer); the retention due
  dates; the author label and masking helpers; `needs_improvement` refused for an
  external challenge; the tag-field rules (syntax, the 3-character minimum, limits,
  duplicates, paste splitting, pending text on submit) and the visibility/array
  consistency check. Integration: every public route 404s while the switch is off; a
  `people` request pre-fills resolved and pending entries, and accepting it writes the
  access list, which grants nothing until the challenge leaves triage; a `teams`
  request cannot be accepted as `namespace` in `global`; the erasure empties the
  requested arrays and leaves the access list;
  receive → confirm → accept creates exactly one challenge with a null author, fires
  event 1 and the webhook, and audits `source: "public"`; decline and discard create
  nothing; two concurrent decisions → one 409; the contact panel appears only for the
  item's admins, and no list, search, export, webhook or employee e-mail carries the
  name or e-mail; the retention job deletes and erases on schedule; the outcome mail is
  sent once. The unmet list: one, two and all three preconditions missing each come
  back in key → notice → transport order, and none → empty; the card renders every
  entry while off, and the offline variant while on but not live. The share link: 401 without a session; `{ url: null }` while the switch is
  off and while it is on with a precondition missing; the full URL once live.
  E2e: submit on `/submit`, confirm through the link, accept in the queue,
  and find the challenge in the triage queue labelled "External submission"; on
  `/challenges/new` the *"or ask a customer to challenge us"* link is absent while the
  feature is off, and while live it copies the public URL and shows *"Public challenge
  URL copied"*; and submit with *Specific people*, accept, move it out of triage, and see
  that a listed user receives event 15 and can open it while an unlisted namespace
  member cannot.

## §25 Agent access (MCP server)

InnoBox exposes a **Model Context Protocol (MCP) server**, so a person's AI agent —
Claude Code, Claude Desktop, VS Code, or any MCP client — can search and read the
challenges that person can see, and help them **submit challenges, propose solutions
and comment, as themselves**. The person connects once, approves the connection in
the browser, and can revoke it at any time.

It is **not** a second API with its own rules: every tool runs the same domain code,
visibility filter and anonymity masking as the matching `/api` route (§25.4). It is
**not** a review channel: an agent authors; a human decides. No status transition
(other than the author's own resubmit), assignment, triage, reveal, like or
administration is reachable through it (§25.6).

### §25.1 Decisions

| # | Decision | Why |
|---|---|---|
| 1 | **Read + contribute.** Agents search and read; they submit challenges, propose solutions, edit and resubmit the person's own items, comment and follow. Nothing else. | The useful work is drafting and finding; deciding stays with people. |
| 2 | **No status transitions, assignment, triage, reveal, withdraw, delete or administration** — for any role, including committee members, assignees and admins. | Closes agent-speed triage and the self-approval path where one identity authors and validates. |
| 3 | **InnoBox is its own OAuth 2.1 authorization server**; the person signs in with Entra and consents in the browser. PKCE, open dynamic client registration, short-lived rotating tokens. | No secret in any client config; every connection is visible and revocable. |
| 4 | **Off by default.** A platform admin switches it on in Platform settings. | Sending InnoBox content to agents is a per-deployment choice. |
| 5 | **Restricted content (namespace-only or shared with specific people) is invisible through MCP** unless a platform admin turns on *"Allow restricted content over MCP"* (off by default). | The agent's model is outside InnoBox's control — the same rule as the AI provider (§22.7). |
| 6 | **Any active user** may connect once it is on. | Consumption is universal (§4.2); per-connection revoke and per-client block cover incidents. |
| 7 | **Anonymity works exactly as on the web.** An agent may submit anonymously; every read is masked; reveal and self-reveal stay in the browser. | Anonymity is the person's choice wherever they submit; reveal is one-way. |
| 8 | **No likes — and no hypes (§26) or feature-idea votes and proposals (§38) — through MCP.** | A like, a hype or an upvote is a human signal that drives ranking, spotlights and points. |
| 9 | **Attachments: metadata only.** No bytes, no uploads. | The gateway (invariant 4) stays the only byte path. |
| 10 | **Visible attribution.** Items and comments created through MCP carry a **"via agent"** tag wherever people read them. | Reviewers and readers should know how a contribution arrived. The person is still the author. |
| 11 | **Points as normal, plus four "first" badges.** MCP contributions earn §23 points like any other; four one-off badges mark a person's first agent milestones. | The person is responsible for what their agent submits; the badges encourage trying it. |
| 12 | **Tools only.** No MCP resources and no prompts in v1. | Tools cover the use cases; resources would be a second read path to keep masked. |
| 13 | **Registration stays open; a platform admin verifies applications**, and a setting decides which unverified ones may ask a person for a connection — by default only those that return to the person's own computer (§25.14). | An MCP client registers itself before anyone has signed in, so a credential on registration would end connecting by URL alone. A registration is harmless until it is put in front of a person; that is where the gate sits. |

### §25.2 Shape and placement

Everything runs in **`packages/web`**, beside the API it reuses. The worker only sweeps
expired rows (§25.13).

| Endpoint | Auth | Purpose |
|---|---|---|
| `GET /.well-known/oauth-protected-resource` | none | RFC 9728 resource metadata for `<PUBLIC_BASE_URL>/mcp` — also served at the path-suffixed `/.well-known/oauth-protected-resource/mcp` (RFC 9728 §3.1), where MCP clients look first |
| `GET /.well-known/oauth-authorization-server` | none | RFC 8414 server metadata |
| `POST /oauth/register` | none | RFC 7591 dynamic client registration |
| `GET`, `DELETE /oauth/register/:client_id` | that client's registration token | RFC 7592: a registrant reads or deletes its own registration (§25.14) |
| `GET /oauth/authorize` | session | Validates the request, then shows the consent page (signed out → Entra sign-in, then back) — or the waiting page for a held client (§25.14) |
| `POST /oauth/consent` | session | Approve or deny; answers with the forwarding page that sends the browser on to the client's `redirect_uri` (§25.3) |
| `POST /oauth/token` | none (PKCE) | Code exchange and refresh-token rotation |
| `POST /oauth/revoke` | none | RFC 7009 token revocation |
| `POST /mcp` | bearer | The MCP endpoint (Streamable HTTP) |

- **Streamable HTTP only, stateless.** Each `POST /mcp` is a self-contained JSON-RPC
  request answered with `application/json`; no server-held session beyond the OAuth
  token, so web replicas need no sticky routing. `GET /mcp` (the optional server-sent
  stream) answers **405**; the deprecated HTTP+SSE transport is not implemented.
- **The server's `instructions`** tell the agent, in plain words, that it acts as the
  signed-in person, that it should call `find_similar_challenges` before
  `submit_challenge`, that everything it creates is shown as "via agent", and that
  triage and decisions happen in the browser.
- **Middleware.** The paths above join the auth-free allowlist; each route
  authenticates itself. **`/mcp` accepts only the bearer token — a session cookie is
  ignored, never honored**, so a browser cannot be made to call it with the person's
  session.
- **The bundled proxy** needs no change: all of these paths already reach `web`.
- **Invariant 2 still holds.** The endpoints that need no credential (the two metadata
  documents, register, token and revoke) read no challenge, solution, user, namespace,
  count or setting other than the `mcp_enabled` switch; the client-configuration
  endpoint reads the one registration its token belongs to (§25.14); `/mcp` is
  authenticated; `/oauth/authorize` and `/oauth/consent` need a session.

### §25.3 Authorization

- **Grant: authorization code with PKCE**, `S256` only. No implicit, password or
  client-credentials grant. **Resource indicators (RFC 8707)** are required: the
  `resource` must be exactly `<PUBLIC_BASE_URL>/mcp`, and a token minted for it is
  accepted nowhere else.
- **Open dynamic client registration.** Any MCP client may register and receives a
  `client_id`. Registration alone grants nothing — a person still has to sign in and
  consent, and an application that no platform admin has verified may be **held**
  before it can even ask (§25.14). Limited to **10 registrations per IP per hour**; a
  client with **no grant after 7 days** that no admin has verified is deleted by the
  worker's hourly housekeeping sweep (§2). The response also carries a
  `registration_access_token` and a `registration_client_uri`, with which the
  registrant can read or delete its own registration — never change it (§25.14).
- **Public clients only** (`token_endpoint_auth_method = none`): desktop and CLI
  clients cannot keep a secret; PKCE is the compensating control.
- **Redirect URIs are exact-match**, registered up front. Loopback
  (`http://127.0.0.1:<port>`, `http://[::1]:<port>` and `http://localhost:<port>` — the
  form Claude Code and the MCP SDKs register) matches **on any port**, with the same
  host, path and query, as MCP desktop and CLI clients require; every other URI must be
  `https` or a custom app scheme. No wildcards. `client_name` is required, 1–80 printable characters.
  `client_uri` and `logo_uri`, when sent, must be well-formed **`https:` URLs** (≤ 2048
  characters, no credentials); anything else is `invalid_client_metadata`. They are still
  never fetched or rendered — the rule exists so that a future admin view cannot be
  handed a `javascript:` value.
- **A parameter supplied twice is rejected** on `/oauth/authorize`, before
  `client_id` or `redirect_uri` is read, with the non-redirecting error page — a
  duplicated `redirect_uri` can never be resolved to the registered one.
- **The consent page** (outside AppShell, §2.2 tokens) names the **client**, **where
  approval sends the person**, the **signed-in person**, and what is granted, in plain
  words: *"Read the challenges, solutions and comments you can see. Submit challenges,
  propose solutions, edit and resubmit your own items, comment and follow — as you,
  marked 'via agent'. It cannot like, change a status, assign, triage or
  administer."* — plus, while §25.5 hides restricted content, *"Namespace-restricted
  challenges are not shared with agents."* It says the connection can be revoked on
  **AI agents** (§25.9). **Approve** writes or refreshes the `oauth_grants` row;
  **Deny** returns the person to the client with `access_denied`.
  **Against consent phishing (added in v1.16)** — registration is open, so a
  look-alike `client_name` costs an attacker nothing; the page therefore makes the
  *destination* the thing the person reads, not the name:
  - the heading is the destination, not the client: for a loopback redirect
    *"Connect <client> on **this computer**?"*; for an `https` or custom-scheme redirect
    *"Connect <client> at **<host>** (or *<scheme>://*)?"* with the host (or scheme)
    rendered as the most prominent text on the page, and the sentence *"Approving
    sends an access code to <host>. Only approve a connection you started from your own
    AI tool."* beneath it;
  - a client that **no platform admin has verified** (§25.14) carries an
    **"Unverified application"** notice above the buttons, in the warn tone: *"An
    administrator has not verified this application."*, then *"Nobody in your
    organization has connected it before."* while it has no `oauth_grants` row
    (revoked or not), and *"It was registered <n> minutes ago."* (or hours) while it
    is under 24 hours old. **Only an admin's verification removes the notice.** Before
    §25.14 it went away once any one person had approved the client and a day had
    passed, so a single approval cleared the warning for everyone who came after. A
    verified client shows nothing extra, whatever its age;
  - the **Approve** button is secondary-styled until the person ticks *"I started this
    connection from my own AI tool"* (the checkbox is part of the form and the handler
    refuses an approve without it — **400**); **Deny** needs nothing.
  Platform admins verify a client, hold unverified ones back (§25.14) and block one
  (§25.10). There is still no allow-list of names — it would only be matched by the
  next look-alike: verification is given to one registration, never to a name.
- **The validated request travels through the database, not the form.** Rendering
  `/oauth/authorize` stores the validated request in `oauth_pending_authorizations`
  and the form carries only that row's id and the approve/deny choice. The consent
  handler reads nothing else from the form. The row is **single-use**, expires after
  **10 minutes** and is bound to the person it was stored for; it is consumed in the
  same statement that reads it (`UPDATE … WHERE id = $1 AND user_id = $2 AND
  consumed_at IS NULL AND created_at > now() - interval '10 minutes' RETURNING …`), so
  a double submit cannot mint two codes. Anything else fails closed with **400**. (Not
  in memory: the render and the submit are separate entry points and need not share a
  process.)
- **Approve and Deny are answered with a forwarding page, never a redirect.**
  `POST /oauth/consent` answers **200** with a small standalone page — the consent
  page's shell: outside AppShell, §2.2 tokens, no script — that sends the browser on
  to the client's redirect URI with exactly the parameters a redirect would carry:
  `code`, `state` and `iss` for an approval; `error=access_denied`, `state` and `iss`
  for a denial.
  **Why not a 303.** Approving is a form POST, and a browser applies the page's CSP
  `form-action` to **every redirect that follows a form submission**. A 303 to the
  client's origin is therefore blocked by any policy whose `form-action` does not
  name that origin — and blocked *after* the handler has consumed the pending
  authorization and minted the code, so the person stays on the consent page and a
  second click answers 400 *"This approval has expired or was already used."* The
  app's own policy used to be widened on this one page to let the redirect through.
  That held only while nothing in front of the web tier replaced or added a policy
  (§2.4, *A proxy in front of the stack*), and a deployment behind such a proxy could
  not connect an agent at all. A page that forwards starts a new navigation that is
  not part of the form submission; no CSP directive governs it, so it behaves the
  same under any policy. (Checked in Chromium both ways: under a proxy-style policy
  the 303 is blocked and the forwarding page reaches the client; under the base
  policy the forwarding page reaches the client too.)
  - **How it forwards.** `<meta http-equiv="refresh" content="0;url=…">` — at once,
    with no click. A declarative refresh *replaces* the page in the session history,
    so **Back** from the client returns to the consent page, never to this one. Below
    it, a **Continue** link to the same URL, for a browser that does not move on its
    own (a custom-scheme target that wants a click, a browser set to block
    refreshes).
  - **What it says.** After an approval, *"Approved. Returning to
    **<destination>**…"*; after a denial, *"Declined. Returning to
    **<destination>**…"* — `<destination>` worded as in the consent page's heading
    (*this computer*, the host, or *<scheme>://*). Then *"If nothing happens, select
    Continue."* and the **Continue** link, styled as the primary button. Nothing else.
  - **The target is the redirect URI validated at `/oauth/authorize`**, read from the
    pending row — never from the form — and HTML-escaped wherever it is written. The
    page is `Cache-Control: no-store` and carries the `same-origin` referrer policy
    (below), so the navigation to the client sends no `Referer`.
  - **The code travels in the page body instead of a `Location` header.** Either way
    it reaches only the person's own browser, and it stays single-use, 60 seconds and
    PKCE-bound (below). A person who waits longer than that before selecting
    **Continue** sends an expired code; the client reports the failure and they start
    the connection again.
  - **Reloading the page** re-submits the form (the browser asks first), finds the
    pending row consumed and answers 400 — a reload can neither mint a second code nor
    send the first one again.
  - **The 303 that `GET /oauth/authorize` itself sends** — an error returned to a
    registered redirect URI — is unchanged. It answers a plain navigation, not a form
    submission (sign-in is started by script, not by a form), so `form-action` does not
    apply to it.
  - **The consent page's CSP is the base policy (§2.4).** The widening of
    `form-action` to the registered redirect shapes is removed, and with it the last
    page-specific loosening of the policy.
- **`POST /oauth/consent` keeps the §2.4 `Origin` check.** `/mcp`,
  `/oauth/register`, `/oauth/token` and `/oauth/revoke` are exempt from it, like the
  CSP report sink: they are called by programs, carry no cookie and never read a
  session.
- **The consent page's referrer policy is `same-origin`**, set by a `<meta
  name="referrer">` on the page (and on the forwarding page and the non-redirecting
  error page, which share its shell); it overrides the §2.4 header for these three
  pages only. The approval is a
  plain form POST — a navigation, not a `fetch` — and for a navigation a browser
  derives the `Origin` header from the page's referrer policy: under `no-referrer` it
  sends **`Origin: null`**, which the check above refuses with 403. The page shipped
  with `no-referrer` from v1.6, so **no browser could approve or deny a connection**
  until this was corrected; it must never carry that value again. `same-origin` keeps
  what `no-referrer` was there for: the POST to InnoBox itself carries the real
  `Origin` (and a `Referer` InnoBox already knows), while the navigation from the
  forwarding page to the client's redirect URI carries **no `Referer` at all**, so
  nothing about the authorization request reaches another origin through it. The
  Origin check itself is unchanged — an opaque `Origin: null` stays refused.
- **One scope, `mcp`.** The boundary is the person's role, re-resolved on every call
  from SCIM-synced groups and `role_mappings` (invariant 1). A token carries only
  `user_id`, `client_id` and `grant_id` — never a role or a namespace.
- **Tokens are opaque random strings, stored as SHA-256 hashes**, sent only in
  `Authorization: Bearer` — never in a URL.
  - **Authorization code:** single use, 60 seconds. **Presenting a code a second time
    revokes the whole grant** (`code_reuse`, like refresh reuse below; OAuth 2.1
    §4.1.2) and writes a system-log row (§25.11): the tokens the first exchange minted
    die with it, so a code captured in transit cannot be raced for a lasting session.
    (added in v1.16)
  - **Access token:** `mcp_access_token_ttl_minutes` (**5–1440, default 60**). **A
    refresh rotation ends the grant's earlier access tokens** (added in v1.16): the new
    pair replaces the old one entirely, so a stolen access token lives only until the
    legitimate client's next refresh instead of until its own expiry. MCP clients
    switch to the new access token on rotation, so nothing in normal use is cut off.
  - **Refresh token:** rotates on every use. Presenting an already-rotated refresh
    token **revokes the whole grant** and writes a system-log row (§25.11). Idle
    lifetime `mcp_refresh_token_ttl_days` (**1–365, default 90**), sliding on each
    rotation. **Every refresh token row carries the `resource` it was minted for**
    (added in v1.16; previously codes only), and a refresh that names a different
    `resource` is `invalid_grant` — the RFC 8707 check holds on every grant type, not
    only the code exchange.
- **Failures.** `401` with `WWW-Authenticate: Bearer resource_metadata="<url>"`, so a
  client can discover how to sign in; the response never says why a token failed.
  `403` for an authenticated call the person's role does not allow. `503` while the
  server is off (§25.10).
- **Leavers.** When a person is deactivated (SCIM `active = false`, §3) or erased (§3),
  **every grant and token they hold is revoked** in the same transaction. A
  reactivated person connects again.
- **Blocked clients.** A client a platform admin has blocked (§25.10) cannot obtain a
  new grant, exchange a code, refresh or call `/mcp`; its grants stay, so unblocking
  restores them.
- **Held clients.** A client the *Unverified applications* setting holds back
  (§25.14) cannot ask for a new grant: `/oauth/authorize` answers with the waiting
  page. Nothing else about it changes — the grants it already has keep exchanging,
  refreshing and calling `/mcp`. Block is what stops a client that is in use.

### §25.4 One code path

Every tool calls **the same service function as the matching `/api` route** — the
same visibility predicate (invariant 2), the same anonymity masking (invariant 3), the
same validation, state-machine checks, notifications, audit and §23 awards. Where a
route's logic still lives inside its handler, the implementation extracts it into a
shared function first; a tool never re-implements a query. The only things a tool
adds are the restricted-content filter (§25.5), the client name on writes (§25.8), and
the response shaping.

- **Person data is minimal.** Tool results name people by **display name** only — no
  e-mail, UPN, user id, department, photo or presence. An anonymous author is
  *"Anonymous"*, exactly as in the API; the caller's own anonymous items are marked
  `isMine: true`, as the web shows them to their author.
- **Links back.** Every challenge and solution in a result carries `url` — its page
  under `PUBLIC_BASE_URL` — so the agent can send the person to the browser for
  anything it cannot do.
- **Not presence.** MCP calls do not count as being online (§14.5) and do not advance
  `last_seen_at`.
- **Content is data.** Challenge, solution and comment text is returned in plain
  fields, never merged into tool descriptions or the server instructions. A text that
  tries to instruct a reader's agent can at most reach the write tools, which the
  client asks the person to approve (§25.6), which are rate-limited (§25.11) and which
  show "via agent" (§25.8).

### §25.5 Restricted content

- While **`mcp_restricted_content_enabled`** is **off** (the default), every tool
  behaves as if restricted challenges (`visibility` `namespace` or `people`, §4.3), their
  solutions and their comments **do not exist**: they never appear in search, similar
  matches, the caller's own items or notifications, and a detail request for one
  answers *not found*. `submit_challenge` refuses `visibility: "namespace"` with
  *"Namespace-restricted challenges can't be created through an agent here — use the
  browser."* `people` is never a `submit_challenge` option, whatever the switch (§4.3:
  only an admin sets it).
- While it is **on**, a tool returns exactly what the person can see in the browser.
- The switch governs what leaves through MCP, not what the person may see: it never
  changes the web.

### §25.6 Tools — 15, no escape hatch

Every tool: bearer-authenticated, roles re-resolved, visibility- and §25.5-filtered,
anonymity-masked, rate-limited (§25.11), and for writes audited (§25.13). Tools are
named `innobox_*` on the wire; the names below drop the prefix. Read tools carry the
MCP `readOnlyHint` annotation, so clients may run them without asking; write tools
carry `readOnlyHint: false`, so clients ask the person before running them.

**Read (8)**

| Tool | Behavior |
|---|---|
| `search_challenges` | The §13.4 full-text search plus the §13.1 filters (status, namespace, impact area, topic, mine, following). Paginated (≤ 25 per page). Each hit: number, title, status, namespace, impact area, topic names, author (masked), like and solution counts, `url`. |
| `get_challenge` | The §13.1 detail: title, description, status, namespace, visibility, impact area, topics, client name, author (masked) and `authors` (§39.10), assignee, dates (including `editedAt`), like count, `reach` and `affectedPeople` (§41.8), `duplicateOf`, `duplicateNote` and `duplicates` (§42.8), whether the caller follows it, attachment metadata (§25.7), its solutions as summaries (number, status, author masked, first 280 characters), `canPropose`, `canEdit`, `canResubmit`, `url`. |
| `get_solution` | One solution in full: description, cost vs benefits, status, author (masked) and `authors` (§39.10), dates (including `editedAt`), attachment metadata, `canEdit`, `canResubmit`, `url`. |
| `list_comments` | Comments on a challenge or a solution, oldest first, paginated; each row carries its §10.2 thread fields. Deleted comments appear as the web shows them. The text is the comment's Markdown as written, with each mention as `@` and the person's name (§44.7). |
| `find_similar_challenges` | The §6.1 duplicate check: up to 5 visible matches for a title and description. |
| `list_my_items` | The caller's own challenges and solutions (every item they are a co-author of, §39.10) with status and `canEdit` / `canResubmit` — including their `awaiting_triage` items, but never an item in the trash (§10.4), neither a trashed challenge nor a solution trashed on its own under a live one: the trash does not exist to an agent, the caller's own items included. |
| `list_my_notifications` | The caller's §12.2 inbox, newest first, paginated, with read state. Read-only: nothing is marked read. |
| `get_reference_data` | What a submission needs: the namespaces the caller can submit to, active impact areas, the active topics (id, name, description, §34.2), the statuses, field length limits, whether anonymous submission is available, and whether restricted content is available over MCP. |

**Contribute (7)**

| Tool | Behavior |
|---|---|
| `submit_challenge` | §6.1: title, description, impact area, topics (optional, at most 3 active topic ids, §34.3), client name (only for Client), namespace, visibility (§25.5), `anonymous`, `affectedEstimate` (optional, 1–1,000, §41.2). Created in `awaiting_triage`; the author follows it; event 1 fires. Optional `similarAcknowledged: [numbers]` lands in the audit payload as on the web. No attachments. |
| `propose_solution` | §6.2: challenge number, description, cost vs benefits, `anonymous`. Only while the challenge is `valid`. Created `proposed`; event 2 fires. |
| `edit_challenge` | §10.1 author edit — title, description, impact area, topics, `affectedEstimate` (§41.2) — inside the author's edit window only. Requires `baseEditedAt` from `get_challenge`; a stale copy is refused (§39.5). |
| `edit_solution` | §10.1 author edit — description, cost vs benefits — inside the edit window only. Requires `baseEditedAt` from `get_solution`; a stale copy is refused (§39.5). |
| `resubmit` | §10.1 resubmit of the caller's own challenge or solution from `needs_improvement` to `in_review`. |
| `post_comment` | §10.2 comment on a challenge or a solution the caller can see (with an optional `replyTo`). Never anonymous, as on the web. The text is Markdown (§44.3); an `@` in it is plain text and mentions nobody (§44.7). |
| `set_follow` | §12.3: follow or unfollow a challenge or solution. Takes the wanted state (`true` / `false`) rather than toggling, so a retried call is harmless. |

Errors are MCP tool errors carrying the same plain message the API returns (§21.9 — no
`§` references): a refused transition, a closed edit window, a challenge that is not
`valid`, a validation failure.

**Not reachable through MCP — these tools do not exist:**
- **Likes and hypes** (decision 8, §26). Tool results carry an item's like count but no
  hype fields.
- **Every status change other than the author's resubmit** — enforced transitions by a
  committee member or assignee, admin overrides, and **withdraw**.
- **Assignment, triage, the triage queue, bulk actions and CSV exports.**
- **Reveal and self-reveal** (§9), **visibility changes**, **featuring**.
- **Following a topic and an admin's re-tagging** (§34). Topics are read, and set by the
  author on submit and edit, only.
- **Delete, trash and restore** (§10.3, §10.4); comment edit and delete.
- **Attachment bytes and uploads** (§25.7).
- **Everything under `/api/admin/*`** — settings, namespaces, role mappings, the audit
  log, the system log, presence, webhooks, the AI card, public submissions.
- **AI tasks** (§22) — drafting, triage assist, summaries.
- **Invitations to propose a solution** (§40.9) — sending one and *Not for me*.
- **Mentioning people** (§43.9). Solution text is returned with each mention as `@` and
  the person's name; `propose_solution` creates none, and `edit_solution` keeps the
  ones whose text it leaves alone and adds none. Comment text is returned the same
  way, and `post_comment` creates none (§44.7).
- **Marking a challenge as affecting you** (§41.8). `get_challenge` reads the reach and
  the people count; no tool adds, changes or removes a mark.
- **Marking a duplicate** (§42.8). `get_challenge` reads `duplicateOf`, `duplicateNote`
  and `duplicates`, filtered per caller; `post_comment` on a duplicate returns the
  API's refusal.
- **The implementation board** (§46.11). No tool reads the board or moves a card: a
  move is a status change. `get_challenge` and `get_solution` carry a solution's status
  as before.
- **Profiles, leaderboards and gamification.**

**15 is the ceiling.** A sixteenth tool is a spec change, and the first answer to
pressure for more is to fold a capability into an existing tool.

### §25.7 Attachments

Detail tools list each **clean** attachment as file name, size, content type and
upload date — never its bytes, a download link or who uploaded it. Files still
scanning, infected or unscannable are not listed. There is no upload tool: a person
adds files in the browser. The gateway (invariant 4) remains the only path to bytes.

### §25.8 Attribution — "via agent"

- **What is stored.** A challenge, solution or comment created through MCP stores the
  client's registered `client_name` at that moment in **`mcp_client_name`** (null for
  everything created in the browser). The person remains the author: same name,
  avatar and authority. Edits and resubmits made through MCP are recorded in the audit
  only (§25.13) and change no tag.
- **What people see.** A small muted **"via agent · <client name>"** tag beside the
  author line on the challenge detail header, on a solution card, on a comment, and in
  the §14.1 triage queue row. Not on list cards, search results or e-mails. Tooltip:
  *"Submitted through an AI agent its author connected."*
- **Anonymous items show "via agent" without the client name.** A client name is
  chosen by whoever registered the client and could point to one person; the plain tag
  reveals nothing.
- The API's detail payloads carry `viaAgent: { client: string | null } | null`, masked
  the same way.

### §25.9 The AI agents page — `/agents`

Linked from the **account menu** as **AI agents**, above **What's new** (§2.2), while
the server is on or while the person still holds a connection. Any authenticated user.

- **Connect.** The server URL (`<PUBLIC_BASE_URL>/mcp`) and ready-to-copy
  configuration for **Claude Code** (`claude mcp add --transport http innobox <url>`),
  **Claude Desktop** and **VS Code** (JSON). No snippet contains a credential — the
  client registers itself and the person approves it in the browser. Each snippet is
  one copy target with a *"Copied"* confirmation, and none renders before the URL has
  loaded.
- **Connections.** One row per live grant: client name, when it was authorized, last
  used (through the shared formatter), and **Revoke** — immediate, ends the grant and
  every token under it, audited `mcp.grant_revoked`.
- **What agents can do** — the §25.6 summary in plain words, the "via agent" tag, and
  whether restricted content is shared.
- **While off,** the page shows *"An administrator has turned agent access off."* and
  still lists the person's connections so they can revoke them.

### §25.10 The Platform settings card

A **platform-admin** card on `/admin/settings` — **AI agents (MCP)** (§14.3):

- **Allow AI agents to connect** — the `mcp_enabled` switch, **off** by default.
- **Allow restricted content over MCP** — `mcp_restricted_content_enabled`,
  **off** by default, with the note: *"Agents send what they read to the AI model their
  user runs. InnoBox does not control that model."*
- **Access token lifetime** (minutes, 5–1440, default 60) and **refresh token
  lifetime** (days, 1–365, default 90), validated server-side.
- **Unverified applications** — `mcp_unverified_clients`: which applications that no
  admin has verified may ask a person for a connection. *Any application* / *Only on
  the person's own computer* (the default) / *None — verify first* (§25.14).
- The read-only **server URL**, the number of live connections, of registered clients
  and of applications **waiting for verification**, and the **registered clients**
  list — name, destinations, state, registration date, first opened by, last used,
  live connections — with **Verify** / **Remove verification** and **Block** /
  **Unblock** per client (§25.14).
- **Off means dormant, not revoked.** Clients, grants and refresh tokens survive; every
  `/mcp`, `/oauth/*` and `/.well-known/oauth-*` request answers **503** *"Agent access
  is turned off."*; turning it back on resumes every connection with no new consent.
- **No "revoke everything" button.** Per-client block and per-person revoke cover an
  incident at the right size; an organization-wide purge only forces everyone to
  reconnect.
- Every change is audited (§25.13).

### §25.11 Rate limits, system log, metrics

- **Rate limits** (per instance, like the rest of §2.4), **429** with `Retry-After`:
  per person **and** per (person, client), so one runaway agent cannot use up the
  person's allowance: the person's bucket is the very one their browser requests draw
  on, and each (person, client) bucket allows **half** of it. Read tools take the
  `search` bucket's limits; write tools the bucket of their `/api` route — `create` for
  `submit_challenge` and `propose_solution`, `comment` for `post_comment`, `mutation`
  for the rest — so an agent gets no more throughput than a person. Registration:
  10 per IP per hour; `/oauth/token`, the client-configuration endpoint (§25.14) and
  unauthenticated `/mcp` calls: 60 per IP per minute, one shared bucket.
- **Body cap:** the §2.4 JSON limit (1 MB) on `/mcp` and every OAuth route.
- **System log (§14.7).** Tool calls follow its rules — a 403, 409, 422 or 429 from a
  tool is recorded with `route = /mcp`, the tool name in the message and the person.
  Three carve-outs beyond its usual set: `mcp_refresh_reuse_detected` (the grant was
  revoked), `mcp_client_blocked` (a blocked client tried again) and `mcp_client_held`
  (an unverified client was held at `/oauth/authorize`, with the person — §25.14), all
  naming the client. Ordinary 401s are not recorded.
- **Never logged anywhere:** access tokens, refresh tokens, authorization codes,
  `code_verifier`, or any `Authorization` header value.
- **Metrics (§2):** `innobox_mcp_tool_calls_total{tool,outcome}`,
  `innobox_mcp_tokens_total{event="issued|refreshed|revoked|reuse"}`,
  `innobox_mcp_registrations_total`, and — with §25.14 —
  `innobox_mcp_registrations_deleted_total` and `innobox_mcp_clients_held_total`.

### §25.12 Gamification — points and the agent badges

- **Points as normal.** An item or comment created through MCP earns its §23.2 points
  under the same rules — anonymity, caps and first-entry keys included.
- **`via_mcp` on the ledger.** Each award row records whether the item or comment it is
  about was **created through MCP** (`mcp_client_name` is not null). It describes the
  item, not the event: a challenge submitted through an agent and later validated in
  the browser writes `challenge_validated` with `via_mcp = true`.
- **`agent_connected`** — a new ledger reason, **0 points**, written once per person
  (award key `agent_connected`) when they first approve a connection, `via_mcp = true`.
  It has no item: `item_type` and `item_id` are null for this reason only.
- **Four one-off badges**, part of the §23.4 catalogue:

  | Badge (`badge_key`) | Earned for |
  |---|---|
  | **Plugged In** (`plugged_in`) | your first AI agent connected |
  | **Co-Pilot** (`co_pilot`) | your first challenge submitted through an agent |
  | **Agent of Change** (`agent_of_change`) | your first solution proposed through an agent |
  | **Human in the Loop** (`human_in_the_loop`) | a challenge or solution you submitted through an agent reached `valid` |

- **Same rules as every badge.** Counted from the ledger in the awarding transaction;
  permanent; anonymous items earn nothing until self-reveal, whose replay copies
  `via_mcp` from the item and may then earn Co-Pilot, Agent of Change or Human in the
  Loop; restricted work counts; the earned badge names no item and no client. They
  notify through §12.1 event 13 and the achievement toast.
- **Locked badges.** On the owner's profile the four appear among the locked badges
  only while the server is on; earned ones always show.
- **Backfill (§23.11).** When it runs after this ships, it copies `via_mcp` from each
  item and writes `agent_connected` from each person's earliest grant.

### §25.13 Data model, API, audit, tests

**Data model** (one migration):
- **`oauth_clients`** — id (uuid PK), `client_id` (opaque, unique), `client_name`,
  `client_uri`, `logo_uri` (stored, never fetched or shown), `redirect_uris` (text[]),
  `software_id`, `software_version`, `registered_ip`, `created_at`, `last_used_at`,
  `blocked_at` (nullable).
- **`oauth_grants`** — id, `user_id` (FK `users`, cascade), `client_id` (FK
  `oauth_clients`, cascade), `scope`, `created_at`, `last_used_at`, `revoked_at`,
  `revoked_by` (nullable FK `users`, set null). **One live grant per (person, client)**
  — a partial unique index where `revoked_at is null`; consenting again refreshes it.
- **`oauth_tokens`** — id, `grant_id` (FK, cascade), `kind` (`code | access |
  refresh`), `token_hash`, `expires_at`, `used_at`, `rotated_from_id` (nullable
  self-FK, for reuse detection), `code_challenge`, `redirect_uri` (codes only),
  `resource` (codes **and**, since v1.16, refresh tokens), `created_at`.
- **`oauth_pending_authorizations`** — id (the opaque consent handle), `user_id`,
  `client_id`, `request` (jsonb — the validated `redirect_uri`, `code_challenge`,
  `state`, `resource`), `created_at`, `consumed_at`.
- **`challenges`, `solutions`, `comments`** gain `mcp_client_name` (nullable text).
- **`gamification_ledger`** gains `via_mcp` (boolean, not null, default false); the
  reason enum gains `agent_connected`; `item_type` / `item_id` become nullable, with a
  check that they are null exactly when the reason is `agent_connected`.
- **`platform_settings`** gains `mcp_enabled` (false), `mcp_restricted_content_enabled`
  (false), `mcp_access_token_ttl_minutes` (60), `mcp_refresh_token_ttl_days` (90).
- **Sweep.** The worker's hourly housekeeping sweep (§2) deletes expired codes and
  access tokens, consumed or expired pending authorizations, refresh lineage older than
  `mcp_refresh_token_ttl_days`, and clients with no grant after 7 days that no admin
  has verified (§25.14).
- **§25.14 adds** its own columns, setting, notification types and routes; they are
  listed there.
- **Erasure (§3)** deletes the person's grants (their tokens cascade).
  `mcp_client_name` is not personal data and stays.

**API (§16).** The OAuth and MCP endpoints of §25.2; `GET /api/me/agents` (server URL,
on/off, the person's connections) and `DELETE /api/me/agents/:grantId` (revoke);
`GET`/`PATCH /api/admin/mcp` (the §25.10 settings and counts),
`GET /api/admin/mcp/clients`, `POST /api/admin/mcp/clients/:id/block` and `…/unblock`
— platform admin only (**403** for namespace admins). Detail payloads gain `viaAgent`
(§25.8).

**Audit (§15).** Writes made through MCP keep the existing action names
(`challenge.created`, `solution.created`, `challenge.edited`, `comment.posted`, …) and
add `source: "mcp"` and `client: "<client name>"` to the payload, so the audit browser
can find them. New rows: `mcp.grant_created`; `mcp.grant_revoked` with `reason:
"user" | "deactivated" | "erased" | "refresh_reuse" | "code_reuse" | "client_deleted"`;
`mcp.client_blocked`; `mcp.client_unblocked`; `mcp.client_verified`,
`mcp.client_unverified` and `mcp.client_deleted` (§25.14); and `settings.mcp_changed`
(`after` carries the five settings).
All `mcp.*` rows sit under the Admin chip. **Not audited:** reads, registrations, token
issue and rotation (they are metrics), and follows (as on the web).

**Tests.**
- *Unit:* PKCE verification; redirect-URI matching (loopback on any port, exact
  `https`, custom schemes, no wildcards); duplicate-parameter rejection; refresh
  rotation and reuse detection; TTL bounds; the restricted-content filter; the "via
  agent" masking on anonymous items; the four badges, including the replay on
  self-reveal and the `agent_connected` ledger check; `client_uri`/`logo_uri` must be
  `https`; the consent page's destination heading, loopback wording and unverified
  notice (shown until an admin verifies, with its never-approved and under-24-h lines
  — §25.14) and the approve checkbox requirement; the
  consent, forwarding and error pages carry the `same-origin` referrer policy and
  never `no-referrer`; the forwarding page's refresh target and its **Continue** link
  are one and the same HTML-escaped URL (a redirect URI and a `state` full of markup
  characters stay inert), it says *Approved* or *Declined*, words the destination as
  the consent page does, and carries no script; **no page's policy widens
  `form-action`** — the consent page's is the base directive.
- *Integration (v1.16 additions):* a second exchange of a used code revokes the grant
  and the first exchange's tokens stop working; a refresh rotation ends the grant's
  earlier access tokens; a refresh with a different `resource` is `invalid_grant`; an
  approve without the checkbox is 400.
- *Integration (the forwarding page):* `POST /oauth/consent` answers **200** with the
  forwarding page and **no `Location` header**, for an approval and for a denial; the
  target is the pending row's redirect URI with `code`/`state`/`iss` or
  `error=access_denied`/`state`/`iss`; a second submit of the same form is 400 and
  carries no target.
- *Integration:* register → authorize → consent → token → `/mcp` → refresh → revoke;
  the pending authorization is single-use, expires and is bound to its person; a
  session cookie on `/mcp` is ignored; every tool's RBAC and visibility, **including
  negative cases** — a restricted challenge is invisible to every tool for an outsider,
  and to everyone while the restricted switch is off; anonymous authors are masked in
  every result; no tool reaches a like, a transition other than resubmit, an assignment
  or an admin route; writes fire the same notifications, audit rows and awards as the
  API; `mcp_client_name` is stored and shown; off answers 503 and on resumes without
  new consent; a blocked client is refused; deactivation and erasure revoke every
  grant; rate limits per person and per client.
- *Conformance:* the server against a real MCP client (initialize, tools/list,
  tools/call) over Streamable HTTP.
- *E2e:* connect from `/agents` through consent; an agent submits a challenge that
  appears with "via agent" in the triage queue; the person earns Plugged In and
  Co-Pilot; revoking on `/agents` stops the next call. **The consent step runs in a
  browser context without the suite's forced `Origin` header** (the Playwright config
  adds one to every request so that API fixtures pass the §2.4 check, which also
  overwrote the browser's own header on the form POST and hid the `Origin: null`
  failure above) — so the approval is sent with exactly the header a real browser
  produces. The approval then reaches the client's redirect URI **through the
  forwarding page, with the policy enforced** — the base `form-action`, which names
  no client origin, so a regression to a redirect fails this step.

### §25.14 Verified applications and self-service registration

`POST /oauth/register` answers anyone with a working `client_id` for a name and a
callback address the caller chose. That is how MCP clients connect by URL alone, and it
is also what a security review reports: nothing vouches for a registered client, a
look-alike name can be put in front of a person, and the list of clients fills with
entries nobody in the organization created. This section keeps registration open and
adds what was missing around it — an admin's **verification**, a **hold** on
applications nobody has verified, a name to ask about each one, and a way for a
registrant to **remove its own registration**.

**Decisions.**

| # | Decision | Why |
|---|---|---|
| 1 | **Registration stays open and takes no credential.** | An MCP client registers itself before anyone has signed in. A session or an initial access token on `/oauth/register` would end connecting by URL alone, for every client. |
| 2 | **A platform admin verifies a registration** — one row, never a name, a host or a software id. | A name costs an attacker nothing, and a rule that matches names is matched by the next look-alike (§25.3). |
| 3 | **A setting decides which unverified applications may ask a person for a connection:** any, only those that return to the person's own computer, or none. **Default: own computer only.** | With PKCE, a code sent to a loopback address reaches only software already running on that person's machine, so a remote attacker gains nothing by registering one. An `https` or custom-scheme destination is where a look-alike can collect a code — those wait for an admin. |
| 4 | **A hold stops new consents only.** Connections that already exist keep working. | Tightening the setting must never cut off working agents. Block (§25.10) is the tool for a client that is in use. |
| 5 | **Platform admins are told once per held application** (event 29); **the first person who tried is told when it is verified** (event 30). | Without the first, a held application waits unseen. Without the second, the person can only keep retrying. |
| 6 | **Neither notification carries the application's name or destination.** | Both are text an anonymous registrant chose. A message InnoBox sends must not carry it into an admin's inbox; the admin reads it on the card, beside the destination. |
| 7 | **The first person to open an application's approval page is recorded** and shown to platform admins as *first opened by*. | It gives the admin someone to ask before verifying. It is who opened the page — which a crafted link can cause — not who registered. |
| 8 | **A registrant can read and delete its own registration (RFC 7592), never change it.** | What an admin verified and what people approved cannot change underneath them. A client that wants other redirect URIs registers again. |
| 9 | **Deleting a registration ends every connection made through it.** | A deleted client that kept working tokens would not be deleted. The audit log keeps who was connected. |

**The setting — `mcp_unverified_clients`.** On the §25.10 card as **Unverified
applications**, a three-way choice:

| Value | Label | An unverified application may ask for a connection… |
|---|---|---|
| `any` | *Any application* | always (the behaviour before this section) |
| `loopback` | *Only on the person's own computer* | only when **every** redirect URI it registered is a loopback address (§25.3) |
| `none` | *None — verify first* | never |

- **Default `loopback`**, for new and existing deployments alike. Helper text under the
  control: *"Tools that run on a person's own computer, such as Claude Code, connect
  without waiting. Applications hosted elsewhere wait for you to verify them."*
- A change is audited as `settings.mcp_changed` and applies to the next
  `/oauth/authorize` request; nothing is cached across requests.
- **Each registration is verified on its own.** Most tools register once per install,
  so under `loopback` every install of a web-hosted tool needs its own verification,
  and under `none` every install of every tool does. That is the cost of the stricter
  levels; `any` removes it and leaves the consent page's notice as the only warning.

**Verified, held, waiting.**

- A client is **verified** while `verified_at` is set. Verification survives a block and
  an unblock; it is removed only by *Remove verification* or with the registration.
- An unverified client is **held** when the setting is `none`, or when the setting is
  `loopback` and **any** of its registered redirect URIs is not loopback. It is a
  property of the client and the setting, never of one request — a client that
  registered both a loopback and an `https` URI is held under `loopback` whichever one
  it asks with.
- A held client is **waiting** once a person has tried to connect it
  (`first_requested_at` set).
- **Blocked wins.** A blocked client is refused as in §25.3, verified or not, and is
  never shown as held or waiting.

**The hold — `GET /oauth/authorize` only.** After the 503, session, duplicate-parameter,
unknown-client and blocked checks of §25.3, and **before anything else about the
request is validated**, a held client is answered with the **waiting page**:

- **403**, standalone, in the shell of the consent page's error page (outside AppShell,
  §2.2 tokens, no script, `Cache-Control: no-store`, the `same-origin` referrer policy).
- **The browser is never sent to a held client's redirect URI** — not with a code, and
  not with an error. A request that would otherwise be answered through the redirect
  URI (a missing `code_challenge`, a wrong `resource`) gets the waiting page too.
- **No `oauth_pending_authorizations` row is written**, so there is nothing to approve.
- **What it says.** Heading: *"<client> at <host> is waiting for an administrator"* —
  the destination worded as on the consent page (*on this computer*, *at <host>*, *at
  <scheme>://*) and every value HTML-escaped. The destinations are the ones the client
  **registered**, each once (*"on this computer and at <host>"*), never the request's
  own `redirect_uri`, which has not been validated at this point. Then *"An administrator has to verify
  this application before anyone can connect it."* Then one of:
  - *"The administrators have been told. You'll get a notice when it is verified — then
    start the connection again from your AI tool."* — to the person recorded as *first
    opened by*, once event 29 has been written for this client;
  - *"The administrators have been told. Start the connection again from your AI tool
    once it is verified."* — to anyone else, once event 29 has been written;
  - *"Ask a platform administrator to verify it on Platform settings."* — while no
    event 29 has been written for it (the cap below).

  And last: *"If you did not start this from your own AI tool, close this page."*, with
  the link to **AI agents** (§25.9).
- **System log:** a `mcp_client_held` row per held request (§25.11), and
  `innobox_mcp_clients_held_total` counts it.
- **Token exchange, refresh and `/mcp` are untouched.** A grant made before the client
  was held keeps working until it is revoked or the client is blocked.

**First opened by.** The first time InnoBox shows a signed-in person the consent page or
the waiting page for a client, it stamps `first_requested_by` and `first_requested_at`
on the client, once (`… where first_requested_at is null`); later people change
nothing. A blocked client is never stamped. Platform admins see it on the registered
clients list and nowhere else; no other role, API or agent tool returns it. Erasure
(§3) clears `first_requested_by` where it names the erased person and keeps
`first_requested_at`: a client that was waiting still is, the list shows the date
without a name, and nobody else is recorded in their place.

**Event 29 — "AI application waiting for verification."** A new row of the §12.1 matrix.

- **When:** a person runs into the hold on a client whose `hold_notified_at` is null.
  The stamp and the event are written in one transaction (`update … set
  hold_notified_at = now() where id = $1 and hold_notified_at is null returning`), so
  two requests at once tell the admins once. **Once per client, ever** — a client held,
  released and held again tells nobody a second time.
- **Cap:** one person can cause **3 in 24 hours** (a §2.4 bucket per person, in memory
  per instance). Past it nothing is written and `hold_notified_at` stays null, so the
  next person to try can still cause the notice; the waiting page then says to ask an
  administrator.
- **Recipients:** every platform admin except the person who ran into the hold. When
  that leaves nobody — the only platform admin ran into it themselves — nothing is
  written and `hold_notified_at` stays null, as past the cap.
- **In-app:** *"Ana Petrova tried to connect an AI application that is waiting for
  verification."*, linked to the **AI agents (MCP)** card on `/admin/settings`.
- **E-mail:** subject *"An AI application is waiting for verification"*. The body says
  who tried to connect it and when, that nobody can connect it until an administrator
  verifies it, and *"Read where it sends people before you verify it"*, with the link
  to the card.
- **Neither names the application or its destination** (decision 6): no `client_name`,
  redirect host, `client_uri` or `software_id` in the inbox line, the subject or the
  body.
- **Admin attention:** always immediate, never held for a digest, not mutable; the
  e-mail switch applies. The row names no item, so the read-time gates leave it alone.

**Event 30 — "AI application verified."** A new row of the §12.1 matrix.

- **When:** after commit of a **Verify** on a client that was **held** just before it.
- **Recipient:** the client's *first opened by* person — only while they are active,
  hold no live grant on that client, and are not the admin who verified it. Nobody else
  who ran into the hold is told; the waiting page did not promise them a notice.
- **In-app:** *"The AI application you tried to connect has been verified. Start the
  connection again from your AI tool."*, linked to `/agents`.
- **E-mail:** subject *"Your AI application can now connect"*; the body says the same
  and links to `/agents`. No application name or destination, as event 29.
- **Actionable:** always immediate, never held for a digest, not mutable; the e-mail
  switch applies. A client whose verification was removed and given again tells the
  person again, if it was held again in between.
- **Nothing is sent on a block,** on a removed verification, or when a held client is
  swept or deletes itself.

**Verify and Remove verification.** Per client on the registered clients list, platform
admins only.

- **Verify** asks first, naming what the admin is vouching for: *"Verify <name>? People
  will be able to connect it <destinations> without a warning."* — the destinations
  worded as on the consent page. On confirm it sets `verified_at` and `verified_by`,
  audited `mcp.client_verified` (`after`: the client name and its destinations).
- **Remove verification** clears both, audited `mcp.client_unverified`. The consent
  notice returns and the client may be held again; its live connections are untouched.
- Both are idempotent like Block and Unblock: a repeat changes nothing and writes no
  audit row. A blocked client can be verified; it stays blocked.
- **There is no admin delete.** Block stops a client, and the sweep removes the ones
  nobody uses.

**The registered clients list** (§25.10) shows, per client:

- **Name** — as text, never a link. `client_uri` and `logo_uri` are still never shown
  or fetched.
- **Destinations** — one per distinct redirect target, worded as on the consent page:
  *This computer*, the host of an `https` URI, `<scheme>://` for a custom scheme.
- **State** — one chip: **Blocked**, **Verified**, **Waiting for verification** (held,
  and a person has tried) or **Unverified** (everything else, including a held client
  nobody has tried yet).
- **Registered**, **First opened by** (the person's name and the date, or *"not
  opened by anyone yet"*), **Last used**, **Live connections**.
- **Order:** waiting clients first, the longest-waiting at the top; then the rest,
  newest first, as today. The card's **waiting for verification** count is the number
  of waiting clients.

**The sweep.** The hourly sweep (§25.13) deletes a client that has no grant row, is not
verified and registered more than 7 days ago. A verified client is never swept. A held
client nobody verified in that time goes with the rest; the person starts again and the
admins are told about the new registration.

**A registration's own endpoint — RFC 7592.**

- **Registration** (`POST /oauth/register`, **201**) additionally returns
  **`registration_access_token`** — opaque, 256 random bits, shown this once and
  stored only as its SHA-256 hash — and **`registration_client_uri`**,
  `<PUBLIC_BASE_URL>/oauth/register/<client_id>`. The token does not expire and is
  never rotated; it ends with the registration. A client registered before this
  section has none and cannot use the endpoint.
- **`GET /oauth/register/:client_id`** → **200** with the client's registered metadata,
  the members of the registration response, plus `registration_client_uri` and the
  `registration_access_token` **as presented** (the server holds no plaintext to echo).
- **`DELETE /oauth/register/:client_id`** → **204**. In one transaction: every live
  grant on the client is revoked (`mcp.grant_revoked`, `reason: "client_deleted"`, no
  actor), every token under it is deleted, and the client row is deleted — its grants
  and pending authorizations go with it. **`mcp.client_deleted`** is audited (no actor;
  `after`: the client name, its destinations, how many connections ended and whether
  it was verified) **only when the client had a grant row or was verified**. An
  unused, unverified registration leaves as the sweep would have taken it: no audit
  row, counted by `innobox_mcp_registrations_deleted_total`.
  - The people who were connected are not notified; the connection is gone from their
    **AI agents** page. Items created through the client keep their "via agent" tag
    (`mcp_client_name` is a copy, §25.8).
- **Any other method** — `PUT` included → **405** with `Allow: GET, DELETE`. A
  registration cannot be updated (decision 8).
- **Authentication:** `Authorization: Bearer <registration_access_token>`, compared by
  hash in constant time. A missing token, a wrong one, an unknown `client_id` and a
  client that has no token all answer the **same 401** with `WWW-Authenticate:
  Bearer`, so the endpoint never says whether a `client_id` exists.
- **A blocked client** with a valid token is answered **403** on both methods: a
  blocked registration stays, as the admin's record of it.
- **Like the other protocol routes** (§25.2): no session is read and a cookie is
  ignored; exempt from the `Origin` check (§2.4); **503** while agent access is off;
  `Cache-Control: no-store`; the shared 60-per-minute per-IP bucket (§25.11). The
  middleware admits `/oauth/register/<one path segment>` to the auth-free allowlist
  by that exact shape.
- **It reads one registration** — the one its token belongs to — and no challenge,
  solution, user, namespace, count or setting other than `mcp_enabled` (invariant 2).
  *First opened by*, the verification and the block state are not in its response.
- The RFC 8414 metadata document is unchanged; RFC 7592 defines no member for it.

**What stays out.**

- No credential, approval step or allow-list on `POST /oauth/register` itself.
- No update of a registration, and no rotation of its token.
- No verification by name, host or software id, and none that carries over to another
  registration of the same tool.
- No admin delete, and no cap on the number of registrations beyond the per-IP limit
  and the sweep — absorbing a distributed flood is the edge's job, as in §24.
- No change to a client that has ever been granted: it is still never swept.
- No notice to the people whose connection ends through a delete or a block.

**Data model** (one migration):

- **`oauth_clients`** gains `verified_at` (timestamptz, null), `verified_by` (FK
  `users`, set null), `first_requested_by` (FK `users`, set null),
  `first_requested_at`, `hold_notified_at` and `registration_token_hash` (text, null).
  **No backfill:** no existing client becomes verified, and none gets a token.
- **`platform_settings`** gains `mcp_unverified_clients` (text, one of `any`,
  `loopback`, `none`; default `loopback`).
- **`notifications.type`** gains `mcp_client_waiting` (event 29; payload `clientRowId`,
  `openedById`) and `mcp_client_verified` (event 30; payload `clientRowId`). Neither
  payload holds the client's name or a redirect URI.

**API (§16).** `GET` and `DELETE /oauth/register/:client_id` (above).
`POST /api/admin/mcp/clients/:id/verify` and `…/unverify` — platform admin only
(**403** for namespace admins), `Origin`-checked, the `mutation` bucket, **404** for an
unknown id, the updated row in the response. `GET /api/admin/mcp` gains
`unverifiedClients` and `waitingClients`, and `PATCH` accepts `unverifiedClients`
(**422** for any other value). `GET /api/admin/mcp/clients` rows gain `destinations`,
`state`, `verifiedAt`, `firstOpenedBy` (`{ id, name }` or null) and `firstOpenedAt`.

**Tests.**

- *Unit:* the held rule across the three setting values, verified or not, for
  loopback-only, `https`, custom-scheme and mixed registrations; blocked wins; the
  waiting page — its three closing lines, the destination wording, every value
  escaped, no script, the `same-origin` referrer policy; the consent notice shown for
  every unverified client with its two extra lines, and nothing for a verified one;
  the destinations wording of the list; events 29 and 30 render no client name, host,
  `client_uri` or `software_id`.
- *Integration:* registration returns the token and the URI, and only the hash is
  stored; `GET` with the token answers the registration; a wrong token, a missing
  one, an unknown `client_id` and a client without a token answer one identical 401;
  `PUT` is 405; `DELETE` revokes the live grants with `client_deleted`, removes the
  row, and the client's access and refresh tokens stop working; a `DELETE` of an
  unused unverified client writes no audit row; a blocked client is 403; off is 503.
  At `/oauth/authorize`: a held client gets the 403 waiting page, no pending row and
  no redirect, also for a request that is malformed in a way that would otherwise
  redirect; the stamp of *first opened by* is written once and not for a blocked
  client; event 29 is written once per client, never to the person who caused it,
  once for two requests at once, and not past three in 24 hours; **Verify** shows the
  consent page with no notice and writes event 30 to the first person only — not when
  they verified it themselves, and not when they already hold a live grant; **Remove
  verification** brings the notice and the hold back while a live grant still
  refreshes and calls `/mcp`; a setting change is audited and takes effect on the next
  request; the sweep spares a verified client with no grant and takes an unverified
  one; the admin routes are 403 for a namespace admin.
- *E2e:* under the default setting a loopback client connects by URL alone and its
  consent page carries the notice; an `https` client is held, a platform admin gets
  the notice, verifies it on the card, and the person then connects with no notice.

---

## §26 Hype

A **scarce, weekly endorsement** beside the unlimited like, modelled on YouTube's Hype:
every person gets **3 hypes a week** to spend on the open challenges and solutions they
most want the organization to act on. A hype cannot be taken back, counts double when
it lands early in an item's life, feeds a per-viewer **"Hyped this week"** board on Home,
and earns the author points and the hyper a badge when their pick wins. It is a signal
for the process, not a vote: nothing about triage, transitions or the single accepted
solution (§8.3) is decided by it.

### §26.1 Decisions

| # | Decision | Why |
|---|---|---|
| 1 | **Challenges and solutions, one shared budget.** | One scarce signal, spent wherever the person thinks it matters most; one board, one rule to learn. |
| 2 | **3 hypes per ISO week (Monday 00:00 UTC), fixed in code.** | YouTube's number; the UTC week matches the ledger's UTC-day caps. No tuning in production (as §23 decision 7). |
| 3 | **One hype per person per item, ever; no take-backs, no refunds.** | A hype is spent when given. No un-hype path, no decrement to protect, no farming across weeks. |
| 4 | **Any open status is hypeable; closed states refuse.** No age window. | The status, not the calendar, says whether the signal can still be acted on. |
| 5 | **Early hype counts double** — a hype within the item's first 7 days weighs 2, later ones 1. The weight is item-based. | Rewards spotting things early; a weight tied to the author would hint at who wrote an anonymous item (invariant 3). |
| 6 | **One number everywhere — hype points.** Cards, detail, triage and the sort show the item's all-time weighted total; the Home board ranks by the points earned **this week**. | Two clocks, as on YouTube: the item shows its total, the chart is weekly. |
| 7 | **The board lives on Home (top 5) plus a "most hyped" sort on the challenges page.** It is **per-viewer** (the full §4.3 predicate). | It lists items, so it cannot be the viewer-independent people board of §13.3 (invariant 2). No new page. |
| 8 | **Hypers are public.** Anyone who can see the item sees who hyped it. | A hype is a real-name endorsement, like a comment; the budget is spent in the open. |
| 9 | **Self-hype is refused.** | A scarce budget spent on yourself is noise on the board, and it sidesteps the self-award question. |
| 10 | **Author earns 3 points per hype received, the first 10 a day; the hyper earns the Talent Scout badge when a hyped item is solved or implemented.** Append-only, like every award (§23). | Three times a like for a signal three-a-week scarce; giving a hype earns no points (the §23 "never points for giving" rule), but a good eye is a badge. |
| 11 | **The author is notified in-app and by e-mail** (event 16), coalesced per item in the inbox. | Scarce enough to be worth a nudge; likes stay silent. |
| 12 | **Own platform switch, off by default.** | A deployment chooses whether it wants a scarce signal; points and badges additionally need gamification on. |
| 13 | **No hype through MCP** (§25 decision 8 extended). | A human signal that drives a ranking and points, like a like. |

### §26.2 Budget and the week

- **The week** is the ISO week in UTC: Monday 00:00:00 UTC to the next Monday. Nothing
  is scheduled — the budget left and the board are computed from `hypes.created_at`
  against the current week's start, so there is no reset job and nothing to replay.
- **Budget:** `HYPES_PER_WEEK = 3`, fixed in `@innobox/shared/hype` beside the other
  constants. *Left* = 3 − the person's hypes with `created_at` in the current week.
  Hypes on items that have since closed, been trashed or been deleted still count as
  spent: a budget is never refunded (decision 3).
- **Copy.** The button reads **"Hype · 2 left this week"**; at zero it is disabled with
  the tooltip *"You've used this week's hypes. They reset on Monday."* The Home board's
  heading carries the same budget line (§26.5).
- **Concurrency.** The budget check and the insert run in one transaction under a
  transaction-scoped advisory lock per person, so two concurrent requests can never both
  spend the last hype; the unique key on `(user, item)` makes a retried request a 409,
  never a second row. The item's row is read `FOR SHARE` so a concurrent close cannot
  slip past the open check; for a solution, the challenge's row is locked first and the
  solution's second, the order every transaction takes them in (§46.8).

### §26.3 Eligibility

A person may hype an item when **all** of the following hold; the detail payload's
`canHype` carries the result per viewer, and the API re-checks every one.

1. **The feature is on** (§26.8).
2. **The viewer can see the item** (§4.3) and it is **not trashed** (§10.4 — the same
   `trashed` refusal the like toggle gives).
3. **The item is open.** A challenge in `in_review`, `needs_improvement`,
   `meeting_scheduled` or `valid`; a solution in `proposed`, `in_review`,
   `needs_improvement`, `valid`, `accepted_internally`, `waiting_for_resources`,
   `in_implementation` or `external_acceptance`. A solution is additionally hypeable
   only while its **parent challenge is open** by the same test — a closed challenge
   freezes hypes on its solutions exactly as it freezes likes (§8.3). `awaiting_triage`
   is not hypeable: it is visible only to the author (who cannot self-hype), the
   namespace's admins and the innovation board (§45.3), and a signal before triage
   would pre-empt it.
4. **The viewer is not the item's author** (decision 9) — nor any member of its
   co-author team (§39.9). This holds for an anonymous
   item too: `canHype` is a per-viewer flag, so a `false` on your own anonymous item is
   seen by nobody else. The API refuses with the same generic message as any other
   ineligible item, so the refusal itself reveals nothing.
5. **The viewer has not hyped this item before** (decision 3).
6. **The viewer has budget left** this week (§26.2).

The button is **hidden** when 1–4 fail (nothing to offer), rendered **pressed** and
disabled when 5 fails (*"You hyped this"*), and disabled with the budget tooltip when
only 6 fails. Everything the button shows comes from the item's payload (`hype`,
`hyped`, `canHype`, `hypeReason`) and the viewer's `hypesLeft`; the client computes
nothing.

**On close.** When an item leaves the open set — any transition to `solved`,
`rejected`, `withdrawn`, `duplicate` (§42), `implemented`, `not_selected`, or a challenge's close freezing
its solutions — the hypes it holds **stay on the item** as history: the number keeps
showing on its card and detail, and the hypers list stays. The item **leaves the Home
board** because the board lists open items only (§26.5). A later move back to an open
status (an admin override, the §10.3 revert to `valid`) makes it hypeable and
board-eligible again; the existing hypes are unchanged.

### §26.4 Weight and the number

- **Weight.** A hype inserted while `now() < item.created_at + 7 days` is stored with
  `weight = 2`, otherwise `weight = 1`. The weight is fixed at insert time and never
  recomputed, so the number on an item is stable. "Early" is measured against the
  item's **creation**, not its last status change, so a resubmitted or re-validated
  item does not re-open the window.
- **The number.** An item's **hype** is `sum(weight)` over its hype rows, all time. It
  is what cards, the list view, the detail header, each solution's header, the triage
  rows, the implementation board's cards (§46.4) and the challenges-page sort use. The
  Home board instead ranks by `sum(weight)` over the rows whose `created_at` falls in
  the current week (§26.5).
- **Copy.** The glyph is a flame; the number sits beside it as the like count sits beside
  the heart. The button tooltip, while early hype applies, reads *"Counts double — this
  item is under a week old"*; otherwise *"Spend one of this week's hypes on this item"*.
  The hypers list and the Home board never show a per-person weight; the raw hyper count is
  not surfaced anywhere (decision 6).

### §26.5 Surfaces

When the feature is **off** (§26.8) none of this renders, the payload fields below are
absent, and `/api/hypes` answers 404.

- **The button.** On the challenge detail header beside the like button, and on each
  listed solution's header beside its like button. The rules of §26.3 decide its state.
  A click asks for no confirmation beyond the button's own copy: the tooltip already
  says it cannot be undone. A successful hype re-renders the number, the pressed state,
  the hypers list and the budget line from the response.
- **Cards and list rows (§13.1).** Every challenge card and list row shows the hype
  number after the like count (flame glyph + number; **0 is shown**, not hidden, so a
  reader can tell hype is on). The §13.1 "card badges carry over" rule covers it. The
  Featured cards on Home (§13.2) show it too, since they reuse the gallery card.
- **Sort — "most hyped".** A fourth option on the challenges page's sort control
  (newest · most liked · most solutions · **most hyped**), ordering by the challenge's
  all-time hype desc, then newest. It sorts challenges by **their own** hype, not by
  their solutions'. It is a sort, not a filter: items at 0 stay in the list.
- **Hypers list.** On the detail page, under the item's header: the people who hyped it,
  as small avatar bubbles with the §13.8 hover card, newest first, the first **12** shown
  and *"+N"* for the rest (expanding on click to the full list). Hypers are never
  anonymous — the hype records the real user, as a like does — so the list masks
  nothing. A deactivated hyper shows the greyed bubble; an erased one the scrubbed
  bubble (§3). Served to anyone who can see the item, as part of its payload (`hypers`).
- **Triage (§14.1).** The Challenges tab and the Solutions tab each gain a **hype**
  column (the number only, after the existing columns, before the date), so the signal
  is visible where decisions are made. No new sort and no filter. Mobile rows add it to
  the meta line. The CSV export does **not** gain a column.
- **Implementation board (§46.4).** Each card shows its **solution's** hype number
  after the solution's like count (flame glyph + number; **0 is shown**). The number
  only: the board has no hype button, no hypers list and no sort by hype. A card in
  *Implemented*, or under a closed challenge, keeps showing the number it has.
- **Home board — "Hyped this week" (§13.2).** A section below Featured and above the
  KPI tiles, rendered only while the feature is on **and** the viewer can see at least
  one eligible item (no heading, no empty state otherwise — as Featured). Its heading
  reads **"Hyped this week"** with the budget line *"You have 2 hypes left this week"*
  on the right (or *"You've used this week's hypes — they reset on Monday"*).
  - **Rows:** the top **5** items by **this week's** hype points, ties broken by the
    earliest hype of the week. One mixed list (decision 1): each row shows the typed
    number (`CH-12` / `SOL-34`), the title (a solution row shows the first 120
    characters of its description, with its parent challenge's title muted below), the
    author masked per §9, the status pill, and this week's points with the flame. The
    whole row links to the item (`/challenges/:number`, `#SOL-<n>` for a solution).
  - **Eligible** = open (§26.3 rule 3), not trashed, with at least one hype this week,
    and **visible to the viewer** under the full §4.3 predicate — the one the gallery
    uses — applied to the item, and for a solution to its parent as well, including
    the state rule (a `proposed` solution appears only to those §4.3 lets see it). A
    namespace-restricted or people-shared item therefore ranks, counts and shows only
    for those who may see it. The response never carries a count of hidden items, a
    rank among hidden items, or "N more".
  - **Not a leaderboard.** It names items, not people; it awards no leader badge; it
    is not on `/leaderboard`, whose five metrics are unchanged.
- **Profile, hover card, search results, e-mail bodies of other events:** no hype
  number. The profile shows no budget (the button and Home do).

### §26.6 Notifications — event 16

A new row of the §12.1 matrix, **"Hyped"**: an item of yours received a hype.

- **Recipient:** the item's author only (every member of a co-author team, §39.8) —
  never the hyper (they are the actor), never
  followers, admins or the assignee. The author of an **anonymous** item is a safe
  recipient: nobody else receives it, and the item's masking is unaffected.
- **In-app:** coalesced per item while unread, exactly as event 6 (one row per
  recipient per item, `count`, `latestBy`, `latestAt` updated in place against a second
  partial unique index on `type = 'hyped'`; opening the item's detail marks it read).
  Copy: *"3 people hyped CH-412 — latest Alice"*, linked to the item. The hyper's name is
  safe to show: hypers are public (decision 8).
- **E-mail:** a standard outbox row. Subject *"<Name> hyped your challenge CH-412"* /
  *"… your solution SOL-34"*; the body carries the item's number and title, the hyper's
  name, the item's current hype and the link. It honors the e-mail opt-out and the
  **digest** choice: event 16 is a **follower-type** event for the digest's purpose
  (held on `daily` / `weekly`, listed as one line per item in the digest), not an
  actionable one. The coalescing rule applies as for event 6: the e-mail goes out with
  the first hype and is **not re-sent** while the inbox row stays unread.
- **No per-event preference** of its own (§13.5 is unchanged); the e-mail switch and
  the digest choice are the controls. No channel webhook (§12.4 is unchanged).
- **Not written** while the feature is off (nothing can be hyped then), for a self-hype
  (refused), or to a deactivated or erased author (the §12.1 drop).

### §26.7 Gamification

Both halves follow §23 to the letter: append-only, written in the triggering
transaction, nothing deducted, nothing while anonymous, nothing names the item.

- **`hype_received` — 3 points to the item's author**, award key
  `hype_received:<parentType>:<parentId>:<hyperId>`, `occurred_at` = the hype's
  `created_at`. **Daily cap:** the first **10** hypes received per recipient per UTC day
  earn points; later ones write a 0-point row (as `like_received` past 25). Never for a
  self-hype (refused, so no row at all). **Anonymous items:** no row while the item is
  anonymous; the self-reveal replay (§23.2) adds one `hype_received` per existing hype,
  backdated to each hype's `created_at`, under the daily caps of those days. Counts
  toward the level total and, via the live org-visible test, the Points ranking
  (§23.9). Restricted-namespace items count in full (§23 decision 5).
- **Talent Scout** (`talent_scout`) — a **tiered** achievement badge for the **hyper**:
  *items you hyped that were later solved or implemented*, **1 / 5 / 20**. Each hyped
  item counts **once**, at its first entry into `solved` (a challenge) or `implemented`
  (a solution); hyping both a challenge and its winning solution counts twice. Backed by
  a 0-point ledger reason **`hype_fulfilled`** (award key
  `hype_fulfilled:<parentType>:<parentId>:<hyperId>`, `occurred_at` = the transition
  time), written for every hyper of the item in the transition's transaction — the
  enforced move, an admin override, a bulk status set, or the §8.3 auto-close — and
  evaluated into the badge there (§23.4 *Evaluation*). Never revoked by a later revert
  or delete (§23 decision 3). The item's **own** anonymity is irrelevant: the award goes
  to the hyper, whose hype is public, and the row names no item on any surface. A hype
  given before the switch was turned off, on an item that is solved while it is off,
  still earns the row (accrual is independent of the switch, §23.8); a hype can only be
  **given** while it is on.
- **No author badge** is added: the Crowd Favorite badge keeps counting likes only.
  **No leaderboard metric** is added (§26.5).
- **Via agent:** no hype can be given through MCP (decision 13), so no hype row is ever
  `via_mcp`; a `hype_received` on an item that was *created* through an agent is marked
  `via_mcp` like the item's other awards (§25.12).

### §26.8 Platform switch (§14.3)

A **Hype** card on `/admin/settings` with one switch, **"Weekly hype"**, **off by
default**, with the explanatory line *"Everyone gets 3 hypes a week to spend on the
challenges and solutions they most want acted on. Hypes cannot be taken back and count
double in an item's first 7 days."* Audited as `settings.hype_enabled_changed`
(`after: { enabled }`). **Off:** every §26.5 surface is hidden, the payload fields are
absent, `/api/hypes` answers 404, the challenges-page `sort=most_hyped` falls back to newest,
and no event 16 is written. Existing hype rows, awards and badges are untouched, so
turning it back on shows accurate numbers at once. The Talent Scout badge appears
among a profile's **locked** badges only while hype is on (as the agent badges do while
agent access is on, §23.4); an earned tier stays visible either way, since it is
permanent. Points and badges render only while **gamification** is also on (§23.10);
hype itself does not require gamification.

### §26.9 Visibility, anonymity and lifecycle

- **Invariant 2.** A hype number is part of its item's payload and travels with the
  item's visibility; the Home board is per-viewer (§26.5); `canHype`, `hyped`, `hypers` and
  the number are never returned for an item the viewer cannot see (404). Nothing
  aggregates hypes across items the viewer cannot see — there is no global hype count
  or KPI tile.
- **Invariant 3.** The item's author stays masked on every hype surface; the hypers are
  real names by design. `hype_received` awards wait for self-reveal (§26.7); the
  notification goes to the author alone (§26.6). A viewer's own `canHype: false` on
  their anonymous item is visible only to them.
- **Trash (§10.4).** A trashed item cannot be hyped (`trashed` refusal); its hype rows,
  number and hypers are kept and reappear on restore; it is off the board while trashed.
- **Hard delete (§10.3).** The cascade removes the item's `hypes` rows (and a
  challenge's solutions' rows). Budgets are not refunded. The ledger is untouched
  (§23 decision 3): `hype_received` and `hype_fulfilled` rows stay, and the Talent Scout
  tiers already earned stay.
- **Visibility change (§4.3)** on an item: nothing is rewritten; the per-viewer filter
  does the rest. A hyper who later loses sight of the item keeps their spent budget.
- **Erasure (§3)** keeps the person's hype rows attached to the de-identified row, as it
  keeps their likes; the hypers list shows the scrubbed bubble. Their ledger rows and
  badges go with the §23 erasure. **Deactivation** keeps everything and shows the greyed
  bubble.
- **Archived namespace (§4.1):** hypes follow the status rule only; an archived
  namespace's open challenges remain hypeable, as they remain likeable.

### §26.10 Data model (migration 0050)

- **`hypes`** — id (bigint identity), user_id (FK `users`), parent_type
  (`challenge | solution`), parent_id (uuid; no FK, removed by the §10.3 cascade as
  `likes` rows are), weight (smallint, check `in (1, 2)`), created_at (timestamptz,
  default now()). **Unique `(user_id, parent_type, parent_id)`**; indexes on
  `(parent_type, parent_id)`, `(user_id, created_at)` (the budget) and `(created_at)`
  (the board). Grants: INSERT/SELECT, plus DELETE solely for the §10.3 cascade;
  **no UPDATE** — a hype is immutable.
- **`gamification_ledger.reason`** gains `hype_received` and `hype_fulfilled`.
- **`user_badges`** needs no change; `talent_scout` joins the fixed catalogue.
- **`notifications`** gains a second partial unique index on `(user_id,
  payload->>'parentType', payload->>'parentId') WHERE read_at IS NULL AND type = 'hyped'`
  (§26.6).
- **`platform_settings`** gains **`hype_enabled`** (default **false**).
- No column on `challenges` or `solutions`: the number is computed from `hypes` (as the
  like count is), in the same query that counts likes.

### §26.11 API, audit, tests

- **API (§16).** `POST /api/hypes { parentType, parentId }` — session, `mutation`
  bucket, `Origin`-checked. Order of checks (§2.4): **404** when the feature is off,
  the id is malformed or the viewer cannot see the item; the `trashed` response; then
  **409** with a plain message for a closed item (*"Hype is closed for this item"*),
  the viewer's own item (the same message), an item already hyped (*"You've already
  hyped this"*) and an exhausted budget (*"You've used this week's hypes. They reset on
  Monday."*). Success: `{ hyped: true, hype: <points>, hypesLeft, hypers: [...] }`.
  There is no `DELETE` (decision 3). The challenge detail payload and each solution in
  it carry `hype` (number), `hyped`, `canHype`, `hypeReason` (`closed | own | hyped |
  budget | null`), `hypeEarly` (a hype given now would count double — drives the §26.4
  tooltip) and `hypers[]` (`{ id, displayName, deactivated, scrubbed }`, newest
  first); the detail payload also carries the viewer's `hypesLeft` and `weekResetsAt`
  (UTC ISO). Gallery and list rows carry `hype`. `GET /api/challenges` accepts
  `sort=most_hyped` (named like the other sorts). `GET /api/dashboard` gains `hyped: {
  weekStart, hypesLeft, items: [{ type, number, title, parentTitle?, challengeNumber
  (the row's link target), author (masked), status, points }] } | null`
  (`null` while off). `GET /api/me` gains `hype: { enabled, hypesLeft } | null` for the
  button's initial render. Triage-queue rows and implementation-board cards (§46.13) carry
  `hype`. No endpoint returns a
  per-person weight.
- **Audit (§15).** **`hype.given`** — actor the hyper, target the item, `after: { weight
  }` — under All only, as `like.*` rows are (the budget spent is derivable from the
  rows). `settings.hype_enabled_changed` under Admin. Awards, the badge and event 16
  are not audited (the ledger and the inbox are their own records, §23.12).
- **Tests.** *Unit:* the week boundary (Sunday 23:59:59 UTC vs Monday 00:00:00 UTC,
  including a check that local time plays no part), the budget arithmetic, the weight
  rule at exactly 7 days, the eligibility matrix over every challenge and solution
  status (and a solution under a closed parent), `hypeReason` precedence, the
  `hype_received` cap at 10 and 0-point rows beyond, Talent Scout tiers and the
  once-per-item rule, the sort comparator. *Integration:* a hype is written with the
  right weight and audited; the fourth hype of a week is 409 and nothing is written;
  a concurrent pair cannot both take the last hype; a repeat is 409 with a single row;
  self-hype, closed item, trashed item and an invisible item (404) refuse without a
  row; the award is written in the same transaction, waits for self-reveal and is
  replayed backdated; `hype_fulfilled` and the badge on an enforced move, an override, a
  bulk set and the §8.3 auto-close, once per item, never revoked on revert; event 16's
  inbox coalescing, its e-mail honoring opt-out and digest, no row to a deactivated
  author; the board's per-viewer filter — a namespace-restricted item ranks only for
  its members, a people-shared one only for its list, a `proposed` solution only for
  those §4.3 allows, nothing in the response hints at hidden items; the §10.3 cascade
  removes hype rows and leaves the ledger alone; erasure keeps the rows; the switch
  off hides every surface, 404s the route, falls the sort back and leaves accrual of
  `hype_fulfilled` intact. *E2e:* with hype on, a user hypes a challenge from the
  detail page (the button turns pressed, the budget line reads 2 left, their bubble
  appears in the hypers list), the item appears on Home's "Hyped this week", the author
  sees the inbox row, and after the solution is implemented the hyper's profile shows
  Talent Scout (Bronze).

---

## §34 Topics

A **topic** is a curated tag that cuts across namespaces and impact areas: *AI*,
*Sustainability*, *Customer onboarding*. A challenge carries **up to three**, where it
has exactly one impact area, and anyone can **follow** a topic to hear when a new
challenge in it **opens for solutions**. Until now a person could follow only
individual challenges and solutions (§12.3), which exist already; a topic follow is how
to hear about challenges that do not exist yet. Topics are a discovery and notification
aid. They decide nothing about triage, transitions, assignment or visibility.

### §34.1 Decisions

| # | Decision | Why |
|---|---|---|
| 1 | **One global list, curated by platform admins** on Platform settings, beside impact areas. | One vocabulary for the whole organization: following a topic covers every namespace. Same home, powers and audit as impact areas (§14.3). |
| 2 | **Challenges only; optional; at most 3.** Solutions inherit their challenge's topics, as they inherit its impact area. | Three keeps a tag meaningful and bounds the fan-out to followers. Zero is fine, because the list need not cover every subject. |
| 3 | **The author tags at submission and in the edit window; namespace and platform admins re-tag at any time, as curation.** | The author knows the subject; admins correct the tagging at triage without making a content edit (no `edited_at`, as featuring). |
| 4 | **A follower is told when the challenge opens** — its **first** entry into `valid`. | That is when a follower can act on it: propose a solution. |
| 5 | **A still-`valid` challenge that gains a topic, or becomes visible to more people, tells the followers who have not been told yet.** | A follower hears about every open challenge in their topics that they can see, however the tag or the access arrived. |
| 6 | **At most one notice per person per challenge, ever.** Being told through *"shared with you"* (event 15) counts. | A marker per (challenge, person) makes every trigger safe to repeat. |
| 7 | **Event 18 is an ordinary follower-type event:** e-mail and inbox, digestable, **no toggle** of its own. | Following is the opt-in and unfollowing the off switch; the e-mail switch and the digest choice still apply. |
| 8 | **No backfill.** Following a topic affects only challenges that open afterwards. | `/topics` and the filtered gallery show what is open already; a burst of old notices on follow is noise. |
| 9 | **No auto-follow** of the challenge a notice is about. | Following a busy topic must not subscribe a person to every comment on every challenge in it. |
| 10 | **Retire, reactivate and delete as impact areas;** delete only once retired, no merge. | A known model: retiring keeps history, deleting is deliberate. |
| 11 | **Follow from `/topics` (a sidebar item), the filtered gallery and the own profile;** Quick start introduces it. | Where a person discovers a topic, they can follow it. |
| 12 | **Topics reach the triage queue (with bulk tagging), search, the CSV export, MCP and AI triage assist.** No new MCP tool. | The tags are only as useful as their reach; the MCP surface stays at 15 tools. |
| 13 | **Topic follows are private.** Nobody sees who follows a topic; platform admins see a bare count. | A follow is a personal preference, like the notification toggles. |

### §34.2 The topic list (platform admin)

- **Fields.** A **name** — 1–40 characters after trimming, plain text, unique
  case-insensitively across **all** topics, retired ones included — an optional
  **description** (plain text, at most 200 characters) and an **active** flag.
- **The card.** A **Topics** card on `/admin/settings` (§14.3), directly below Impact
  areas: one row per topic, active ones first, each group alphabetical. A row shows the
  name, the description, *Active* or *Retired*, the number of challenges carrying it and
  the number of people following it — bare counts, never who. Actions: **Add** (name
  and description), **Edit** (name and description), **Retire** / **Reactivate**, and
  **Delete** on a retired row.
- **Cap.** At most **100 active** topics, so the pickers and `/topics` stay usable. An
  add or a reactivation past it is refused (**409**, *"There are already 100 active
  topics. Retire one first."*). Retired topics do not count.
- **No seed.** A deployment starts with no topics. While none is active, the topic field
  is absent from the submit and edit forms and the topic filters are absent; the nav item
  and `/topics` stay, with the empty state of §34.6.
- **Rename** changes the name everywhere at once — chips, filters, pickers and the next
  notices — and breaks no link, since every link carries the topic's id. Inbox rows and
  e-mails already written keep the name they were written with, as they keep a title.
- **Retire** is a soft flip of `active`. A retired topic stays on the challenges that
  carry it (its chip renders muted, with the tooltip *"Retired topic"*); it leaves every
  picker (submit, edit, the admin control, bulk), `/topics`, the profile's Topics
  section and the gallery, search and implementation-board filters (the board shows a
  retired topic only while it is the one filtering, §46.5; the triage filter keeps it, so
  admins can find what carries it); it can no longer be added to a challenge or
  followed; and it **never triggers event 18** (§34.5). Its follows are kept, dormant.
  **Reactivate** makes it live again and sends nothing: a reactivation is not an opening.
- **Delete** is offered only on a retired row; the API refuses an active topic (**409**).
  The confirm dialog reads *"Permanently delete <Topic>? It is removed from N challenges,
  and N people stop following it."* One transaction removes the topic's
  `challenge_topics` rows, its `topic_follows` rows and the topic row. Nothing is
  reassigned, because topics are optional. No notification is sent. Each challenge that
  lost the topic gets its own `challenge.topics_changed` audit row (`removed`,
  `trigger: "topic_deleted"`), as the impact-area delete writes a diff per challenge.
- **Audit (§15).** `topic.created`, `topic.updated` (a field diff of name and
  description), `topic.retired`, `topic.reactivated` and `topic.deleted` (`before: {
  name, description, active }`, `challengeCount`, `followerCount`).

### §34.3 Tagging a challenge

- **The picker.** A tag field with the look of the §4.3 access-list editor. Focusing it
  lists the active topics alphabetically; typing narrows the list (case-insensitive
  substring of the name); picking adds a tag; each tag has a **✕**, and Backspace in an
  empty field removes the last. There is no free text: only listed topics can be
  picked. At three tags the list closes and the field reads *"Up to 3 topics"*. A
  retired topic already on the challenge shows as a muted tag that can be removed but not
  added back.
- **The author, at submission (§6.1).** An optional **Topics** field directly after
  impact area. `submit_challenge` takes the same through MCP (§25.6).
- **The author, in the edit window (§10.1).** The edit form carries the same field.
  Topics are an editable field like impact area: a change stamps `edited_at` and lands in
  the `challenge.edited` diff as `topicIds`. The edit window is `awaiting_triage` or
  `needs_improvement`, never `valid`, so an author edit never triggers event 18.
- **Admins, at any time.** A namespace admin of the challenge's namespace or a platform
  admin sees an **Edit topics** control beside the detail page's topic chips
  (`canEditTopics`), in every status; the read-only trashed view (§10.4) has none.
  Saving replaces the set. This is **curation, not a content edit** (§10.1 stays
  author-only for content): it bumps neither `updated_at` nor `edited_at`, as featuring
  does not (§13.2). Committee members and the assignee cannot change topics.
- **Admins, in bulk (§14.1).** *Add topic* and *Remove topic* over a selection (§34.6).
- **Rules** (server-side, in the shared package, mirrored in the form): at most **3**
  topics per challenge, no duplicates, unknown ids refused (**422**). A topic may be
  **added** only while it is active (**422**, *"That topic is no longer available."*);
  removing is always allowed; a retired topic still on the challenge counts toward the
  three.
- **Audit (§15).** An admin change writes `challenge.topics_changed` (`added` and
  `removed`, each a list of `{ id, name }`, and `via: "detail" | "bulk"`). An author
  change is part of `challenge.edited`.
- **Public submissions (§24.6).** The Accept dialog sets no topics. The accepting admin
  tags the new challenge from its detail page afterwards.

### §34.4 Following

- **Who.** Any authenticated user may follow any **active** topic: a topic is
  platform-curated and names no item, so it is not restricted content. Anyone may
  unfollow at any time, a retired topic included. Following and unfollowing are
  **silent** — not audited, no notification, no points (§23.2).
- **Where.** `/topics` and the header of the filtered gallery carry a **Follow** button
  (`aria-pressed`; it reads *Follow*, or *Following* while followed, and *Unfollow* on
  hover or focus); the own profile carries a pill switch per topic (§13.5). All three
  write the same row, so they always agree.
- **Private.** No surface lists who follows a topic. The §34.2 card shows platform
  admins a count only.
- **No backfill** (decision 8): a new follow sends nothing about challenges already
  open; it applies from the next trigger of §34.5 on.
- **Deactivation** keeps a person's follows (the §12.1 drop stops delivery, and
  reactivation resumes it); **erasure** deletes them (§3).

### §34.5 Notifications — event 18

A new row of the §12.1 matrix, **"New challenge in a topic you follow"**.

- **The marker.** `topic_notices (challenge_id, user_id)` holds one row per person ever
  told about a challenge. It is written in the same transaction as the event's inbox
  row, and also with every **event 15** row (§12.1, *"shared with you"*), which counts as
  being told. A person with a marker never receives event 18 for that challenge again.
- **Triggers — exactly three,** each evaluated in the transaction that causes it, with
  dispatch after commit as for every event:
  1. **Opening.** The challenge's **first** entry into `valid` — the transition that
     stamps `first_valid_at` (§5) — by any path: an enforced move, an admin override or a
     bulk status set. Relevant topics: every **active** topic on the challenge. A later
     return to `valid` (an override round trip, the §10.3 revert) is not an opening and
     sends nothing.
  2. **Topic added.** An admin adds a topic to a challenge whose status is `valid`, on
     the detail page or in bulk. Relevant topics: the **added** ones only.
  3. **Widened.** A visibility change (§4.3) on a `valid` challenge. Relevant topics:
     every active topic on it. Recipients are further limited to the people who could
     **not** see the challenge before the change. Additions to a `people` access list
     are not this trigger: event 15 tells those people, and marks them.
- **Recipients** of a trigger are the followers of its relevant topics who, at that
  moment, all of:
  - can see the challenge under the full §4.3 predicate (which also hides a trashed
    challenge, §10.4);
  - are active and not erased (§12.1);
  - hold no marker for it;
  - are not its **author** (any member of its team, §39.12) — anonymous or not; event
    3 already tells them it is valid;
  - are not the person whose action caused the trigger.

  A person following two relevant topics gets **one** notice naming both. Nobody left
  out — unable to see it, or the actor — is marked, so a later trigger can still reach
  them.
- **Never written** for a challenge whose namespace is **archived** (§4.1 — it accepts no
  solutions, so it is not open to anyone), for a retired topic, on a topic's
  reactivation, on a new follow, on a restore from the trash (§10.4 notifies no one), on a
  namespace-membership change by SCIM (nobody watches those), or for a solution.
- **Content.** In-app: *"New in AI: CH-412 Reduce invoice matching time is open for
  solutions"*, linked to the challenge; with several matching topics, *"New in AI,
  Automation: …"*, naming only the topics the recipient follows, alphabetically. E-mail:
  subject *"New in AI: CH-412 is open for solutions"*; the body carries the number, the
  title, the namespace, the author masked per §9 (or *"External submission"*, §24.6),
  the matching topic names and the link, and ends with *"You get this because you follow
  AI. Manage your topics: <PUBLIC_BASE_URL>/topics"* above the standard footer. It never
  quotes the description. The §12.1 e-mail content-safety rules apply.
- **Delivery.** A standard outbox row that honors the e-mail switch and the **digest**
  choice: event 18 is a follower-type event (§12.1), and its digest line reads *"New in a
  topic you follow — AI"*. One inbox row per challenge and recipient, **never coalesced**
  across challenges: the §12.1 read-time gate keys every row to one challenge. Opening the
  challenge's detail page marks its event-18 row read, as for events 6 and 16; the
  read-time gate hides it if the challenge is narrowed later.
- **No per-event preference.** The three §12.1 toggles are unchanged; unfollowing is the
  control. No channel webhook (§12.4 is unchanged).

### §34.6 Surfaces

- **Sidebar (§2.2).** A **Topics** nav item for every signed-in user, between
  Implementation (§46) and Leaderboard. No count bubble.
- **`/topics`.** Heading *Topics*, subtitle *"Follow a topic to hear when a new
  challenge in it opens for solutions."* One row per **active** topic, alphabetical: the
  name (a link to the filtered gallery), the description, *"N open"* and the Follow
  button. *N* counts the challenges carrying the topic that the viewer would see on the
  gallery's **Open** tab (§13.1) — computed per viewer under the full §4.3 predicate,
  never a global count. With no active topics the page reads *"No topics yet."*, and for
  a platform admin adds a link to Platform settings.
- **Challenges gallery (§13.1).**
  - A **Topic** filter (a select: *All topics*, then the active topics alphabetically) beside
    impact area, carried in the URL as `topic=<id>`. An unknown or deleted id is dropped
    and the gallery renders unfiltered. A retired id still filters (a muted chip links to
    it) but is not offered in the select.
  - **Cards** show the challenge's topics as small chips after the impact-area chip. A
    chip is a link to `/challenges?topic=<id>`; clicking it filters the gallery and does
    not open the card. Topics are **not** a list-view column, as impact area is not.
  - **The filtered header.** While `topic` is set, a strip above the tabs shows the
    topic's name and description, the Follow button (or, for a retired topic, *"This
    topic is retired"* instead) and a **✕** that clears the filter. Tabs, sort, the other
    filters and the view toggle work as usual.
- **Detail page (§13.1).** A **Topics** row under the impact area: one chip per topic,
  each linking to the filtered gallery, then **Edit topics** for those who may (§34.3).
  Absent when the challenge has no topics and the viewer may not edit them.
- **Search (§13.4).** The same Topic filter beside the others; `GET /api/search`
  accepts `topic`.
- **Own profile (§13.5).** A **Topics** section after the notification preferences: a
  pill switch per active topic — the name, the description muted below — with the same
  optimistic flip and inline-error revert as the preference switches. Other users'
  profiles show nothing about topics.
- **Quick start (§13.7).** A **Follow topics** section after the one on
  commenting, liking and following, with a theme-aware SVG mockup of a `/topics` row and
  a link to `/topics`. Static content, like the rest of the page.
- **Triage queue (§14.1).** On the Challenges tab: a **Topics** column (names,
  comma-separated, ellipsized, the full list as the cell's `title`); a **Topic** filter
  — *Any topic*, *No topic*, then every topic, retired ones marked; and two bulk actions, **Add
  topic** and **Remove topic**, each picking one topic. Per item the outcome is `ok`,
  `unchanged` (it already had, or lacked, the topic) or `topic_limit` (already at three);
  each changed item is audited on its own (`via: "bulk"`) and fires event 18 exactly as
  its single-item equivalent would. The **CSV export** gains a **Topics** column (names
  joined by `; `), under the §14.1 formula neutralization. The Solutions tab is
  unchanged.
- **AI triage assist (§22.11).** The note gains **suggested topics**.
- **MCP (§25.6).** Topics in the reference data, on submit and edit, in search and on
  the challenge detail.
- **Implementation board (§46).** A card shows its **challenge's** topics as chips after
  the impact-area chip, a retired one muted as on a gallery card. A chip filters the
  board by that topic and does not open the card. The board's **Topic** filter is the
  gallery's select, carried in the board's own URL as `topic=<id>` under the same
  rules: a retired id still filters and is not offered, an unknown one is dropped. The
  board has no filtered header and no Follow button.
- **Nowhere else.** Not on Home, the leaderboards, other people's profiles, the hover
  card, channel webhooks or gamification.

### §34.7 Visibility, anonymity and lifecycle

- **Invariant 2.** A topic's name and description are platform-curated and name no item,
  so they are readable by every signed-in user. Everything derived from items is per
  viewer: the open count, the filtered gallery, search and the recipients of event 18.
  The §34.2 card's challenge count covers every challenge and is shown to platform admins
  only, who can see every challenge anyway.
- **Invariant 3.** A notice masks the author like every other event. Leaving the author
  out of the recipients happens inside the dispatch and shows nowhere. No surface reads
  `topic_notices`.
- **Trash (§10.4).** A trashed challenge keeps its topics and markers, hidden through the
  item; it drops out of the open counts and the filters; a restore sends nothing.
- **Delete (§10.3).** The cascade removes the challenge's `challenge_topics` and
  `topic_notices` rows.
- **Withdrawn, rejected, solved.** The topics stay as history; such a challenge is not
  counted as open.
- **Erasure (§3)** deletes the person's `topic_follows` and `topic_notices` rows (a
  follow is a preference, like the toggles erasure resets); the `added_by` of the topics
  they tagged keeps pointing at the de-identified row. **Deactivation** keeps everything.

### §34.8 Data model (migration 0053)

- **`topics`** — id (uuid), name (text, 1–40 characters; unique index on `lower(name)`),
  description (text, at most 200, nullable), active (boolean, not null, default true),
  created_by (user FK), created_at. Grants: SELECT, INSERT, UPDATE, and DELETE for the
  §34.2 delete.
- **`challenge_topics`** — challenge_id (FK `challenges`), topic_id (FK `topics`),
  added_by (user FK), added_at; primary key `(challenge_id, topic_id)`, index on
  `(topic_id)`. Grants: SELECT, INSERT, DELETE (a topic is removed by deleting its row).
  The cap of three is enforced by the API, as the access list's cap is.
- **`topic_follows`** — user_id (FK `users`), topic_id (FK `topics`), created_at;
  primary key `(user_id, topic_id)`, index on `(topic_id)`. Grants: SELECT, INSERT,
  DELETE.
- **`topic_notices`** — challenge_id (FK `challenges`), user_id (FK `users`),
  notified_at, via (`opening | topic_added | widened | shared`); primary key
  `(challenge_id, user_id)`. Grants: SELECT, INSERT, and DELETE for the §10.3 cascade
  and the §3 erasure only.
- **`notifications.type`** gains **`topic_challenge`** (payload `{ challengeId, number,
  title, topics: [names], link }`); the §5 trigger sets `challenge_id` from it as for
  every row. No coalescing index.
- No column on `challenges`: the topics are read from `challenge_topics`, in the query
  that reads the impact area.

### §34.9 API, audit, tests

- **API (§16).**
  - `GET /api/topics` — any signed-in user: the active topics, `[{ id, name,
    description, active, following, openCount }]`, `openCount` per viewer (§34.6).
    `?include=retired` adds the retired topics after them for a namespace or platform
    admin — the triage filter's list — and is ignored for anyone else.
  - `GET /api/topics/:id` — one topic, for the filtered gallery's header and the
    implementation board's Topic filter (§46.5), `{ id, name,
    description, active, following }`, a retired one included; **404** for an unknown id.
  - `POST /api/topics/:id/follow { following: true | false }` — sets the wanted state, so
    a repeated click is harmless; returns `{ following }`. **404** for an unknown id;
    **409** for following a retired topic (unfollowing one is allowed).
  - `PUT /api/challenges/:number/topics { topicIds }` — a namespace admin of the
    challenge's namespace or a platform admin; replaces the set. **404** when the caller
    cannot see the challenge, the shared **409** on a trashed one (§10.4), **403** for
    anyone else who can see it, **422** for the §34.3 rules. Returns `{ topics }`.
  - Challenge create and author edit accept `topicIds` (absent on an edit leaves the
    topics as they are). `GET /api/challenges`, `GET /api/search` and
    `GET /api/implementation-board` accept `topic=<id>`;
    the triage queue and its CSV export accept `topic=<id> | none`.
    `POST /api/admin/triage/bulk-topic { numbers, action: "add" | "remove", topicId }`
    is the bulk action, answering `{ outcomes: [{ number, status }] }` (**422** for an
    unknown topic, or for adding a retired one).
  - Gallery rows, search hits, triage rows, implementation-board cards (§46.13) and the
    detail payload carry `topics: [{ id, name, active }]`; the detail payload also
    carries `canEditTopics`.
  - `GET` and `POST /api/admin/topics`, `PATCH /api/admin/topics/:id` (name,
    description, active) and `DELETE /api/admin/topics/:id` — platform admin only
    (**403** otherwise); each row carries `challengeCount` and `followerCount`.
- **Audit (§15).** `topic.*` (§34.2) under the Admin chip; `challenge.topics_changed`
  (§34.3) under Challenges by prefix. Follows and event 18 are not audited, as item
  follows and notifications are not.
- **Tests.**
  - *Unit:* the name rules (trim, length, case-insensitive uniqueness); the tagging
    rules (the cap, duplicates, adding a retired topic refused, removing one allowed, a
    retired topic counted toward three); recipient selection for each trigger — the
    marker, the author and the actor left out, the visibility drop, retired topics
    ignored, an archived namespace skipped, two topics giving one notice, "widened"
    limited to people who could not see the challenge before; the copy with one and
    several topics; event 18 classed as digestable.
  - *Integration:* the first move into `valid` notifies the followers and writes their
    markers; a second entry into `valid` sends nothing; a topic added while `valid`
    reaches only the added topic's untold followers; a namespace → org widening reaches
    the newly able and no one twice; a person told through event 15 gets no event 18; a
    restricted challenge reaches only its namespace members and a later widening reaches
    the rest; nothing for deactivated or erased people; the e-mail switch and digest hold
    apply; opening the challenge reads the row; the read-time gate hides it after a
    narrowing; admin re-tagging — RBAC, no `edited_at`, audited; the author's edit within
    the window, diffed; retire, reactivate and delete, with the cascade, the 100 cap, the
    per-challenge audit and no notification; the §10.3 cascade and the §3 erasure remove
    the rows; `openCount` never counts an item the viewer cannot see; the bulk outcomes;
    the CSV column; the MCP tools carry and accept topics.
  - *E2e:* a platform admin adds a topic; a user follows it on `/topics`; a challenge
    tagged with it is moved to `valid`; the follower's bell shows *"New in …"*, and the
    chip on the challenge's card filters the gallery to that topic.

---

## §38 Feature ideas (upvotes and proposals)

The What's new page's **Coming soon** list (§13.9) is a two-way roadmap that lives
entirely in the database. Every signed-in person can **upvote** the entries they most
want, and the list reorders by votes as they do. Anyone can **propose** a new feature
with a short title and a few sentences; a platform admin reviews each proposal. An
approved one is written up by the admin and joins *Coming soon* as **planned**, credited to the person who proposed
it unless they have opted out. Platform admins edit any entry and remove it by hand
once it is implemented, and everyone who proposed or upvoted it hears that it has
arrived. Votes are a signal for prioritising: nothing about a release, this
specification or its build order is decided by them.

### §38.1 Decisions

| # | Decision | Why |
|---|---|---|
| 1 | **The database is the only home of *Coming soon*.** Every entry is a `planned` row; nothing is listed in code or tied to this specification. The ten features teased before were seeded as rows (§38.9). | Platform admins own the roadmap and can change it without a release. |
| 2 | **Approval means planned.** There is no "under consideration" stage. | The admin decides what goes on the roadmap, and *Coming soon* is the roadmap. |
| 3 | **One upvote per person per entry, toggled.** No budget, no downvote. | A light preference signal, like a like. Scarcity is hype's job (§26). |
| 4 | **One list ordered by votes, live.** Ties go to the oldest approval. A vote re-sorts the list at once, and an open list picks up other people's votes every 30 seconds. | It shows what people want most, and a voter sees their vote move the roadmap. |
| 5 | **A proposal is a title and one text box**, both the proposer's and both required. On approval the admin writes the published **title and teaser** and picks the **audience**; the proposer's title pre-fills the published one. | Users name and describe: a title tells ideas apart at a glance, in the queue and in the proposer's own list. The admin turns it into product copy that follows the §13.9 copy rules: no item, namespace or person, nothing that reads as a promise. |
| 6 | **The proposer is named on the entry**, unless they opt out with one profile switch, read live. | Credit for a good idea, with a way out for those who don't want it. |
| 7 | **Voters are public, under the same switch.** Voters who opted out are counted but not named. | An upvote is a real-name endorsement, like a hype (§26 decision 8). |
| 8 | **Platform admins review and edit; nobody else does.** Approve, Decline (with an optional note), Merge as duplicate, Delete as spam; Edit and Delete on every planned entry. A platform admin adds an entry by proposing it like anyone else. | The product is platform-wide. A namespace admin has no say over it. |
| 9 | **A planned entry leaves the list only when an admin deletes it**, normally once it has shipped. No status machine. | The changelog announces what shipped. An entry needs no lifecycle beyond "planned". |
| 10 | **The proposer hears every decision**, in-app and by e-mail. **The proposer and every voter hear "now available"** when an entry is deleted as shipped. | Closing the loop is what makes a vote worth casting. |
| 11 | **At most 3 proposals pending per person**, plus 2 a minute and 5 a day. Platform admins are exempt from both. | Keeps the review queue readable. A platform admin's proposal is how they add to the roadmap, and they review the queue themselves. |
| 12 | **10 points when an idea is approved, 25 when it ships, and a tiered Roadmapper badge.** Nothing for proposing alone, for voting, or for an idea its own proposer approved. | Rewards ideas that make it, not volume (§23 decision 2). An award needs someone else's decision. |
| 13 | **One platform switch, on by default, for proposals only.** Off, people who are not platform admins cannot propose. Everything else always works. | A deployment can close the inbox without hiding the roadmap or the votes. |
| 14 | **Nothing through MCP** (§25 decision 8 extended). | A human signal that drives an order and points, like a like. |

### §38.2 The entries

- **One kind.** Every entry is a `feature_ideas` row in `planned` status (§38.13). Its
  title, teaser and audience are the admin's (§38.5). An entry approved from a proposal
  has a proposer. The ten seeded by migration 0055 have none (§38.9): they have no
  *"Proposed by"* line and earn no one anything. (An entry whose proposer was erased
  keeps the row's proposer but loses the line, §38.12.)
- **Entry ids** are the row's uuid. They are internal: the API carries them, and nothing
  renders them.
- **Audience.** The §13.9 `appliesTo` rule (`everyone`, `admins`, `platform_admin`)
  against the viewer's resolved roles (invariant 1), applied **server-side**: an entry
  outside the viewer's audience is never returned, never counted, and is a 404 for every
  route that names it.
- **Order.** Votes descending; among equals, by approval time (`decided_at`), oldest
  first; then by id, so the order is total and stable.
- **The vote count** counts every vote on the entry, including those of voters who
  opted out, are deactivated or are erased, and of voters an audience change has since
  put out of sight (§38.12). The section's heading count (*"Coming soon · 9"*, §13.9)
  counts the entries that apply to the viewer.

### §38.3 Upvoting

- **The button.** Each row gets an upvote button at its right edge: an inline-SVG
  up-chevron in `currentColor` and the count beside it. **0 is shown.** At rest it is
  `--muted`, like the rest of the row. Pressed (`aria-pressed="true"`), it takes `--accent`
  text on an `--accent-soft` fill, the only accent in the greyed section, so a viewer can
  find their own votes at a glance. `aria-label` is *"Upvote: {title}"*, or *"Remove your
  upvote: {title}"* while pressed, and the `title` tooltip matches. No new token or icon
  dependency.
- **A click toggles**, optimistically: the count and the pressed state flip at once and
  revert, with a short inline error under the row, if the request fails. It asks for no
  confirmation. The proposer may vote for their own idea; their vote is added when the
  idea is approved (§38.5) and they can remove it like any other.
- **The list re-sorts at once.** The optimistic toggle re-applies the §38.2 order on the
  spot. Every row whose place changes **slides** to it (a ~200 ms transform transition;
  no motion under `prefers-reduced-motion: reduce`), and slides back if the request
  fails. Keyboard focus stays on the pressed button as its row moves. When the viewer's
  own vote moves a row, a polite live region announces its new place, *"{title} is now
  2nd of 9"*. The server's answer carries the entry's authoritative count, and the list
  re-sorts again only if that count differs from the optimistic one.
- **Live refresh.** While the section is **expanded** and the tab is **visible**, the
  page re-reads `GET /api/coming-soon` every **30 seconds**, so other people's votes show
  without a reload. Changed counts, voter lists and places are applied with the same
  slide, silently (no live-region announcement). The refresh pauses while the section is
  collapsed or the tab hidden, and reads at once when both are true again. It skips a
  tick while one of the viewer's own votes is in flight, so a refresh can never undo a
  click the server has not yet seen. An entry that has gone (deleted, or narrowed out of
  the viewer's audience) leaves the list, and a new one fades in at its place.
- **The voter list** sits under the teaser once an entry has at least one vote. It shows
  the **named** voters as small avatar bubbles with the §13.8 hover card, newest first:
  the first **12**, then *"+N"*, which expands to the full named list on click (as the
  §26.5 hypers list does). Voters who opted out (§38.6) or were erased follow as one muted
  line, *"and 3 others"*, which never expands. When the viewer is one of them, it reads
  *"and 3 others, including you"*. A deactivated voter shows the greyed bubble.
- **Eligibility.** The entry exists and applies to the viewer (§38.2). Nothing else:
  there is no budget, any entry in the list can be voted on, and the §38.11 switch does
  not touch voting.
- **Concurrency.** The unique key on `(user, entry)` makes the toggle idempotent. A
  retried "add" is a no-op, never a second row. A vote on an entry deleted meanwhile is
  a 404, and the row leaves the list.

### §38.4 Proposing

- **The button.** **"Propose a feature"** (`btn btn-sm`,
  `data-testid="propose-feature"`) sits on the *Coming soon* header row, to the right of
  the heading block's toggle button and **outside** it (a button cannot hold a button), so
  it is reachable while the section is collapsed. At ≤ 560 px it wraps under the heading
  block. It always shows to platform admins, and to everyone else while proposals are
  open (§38.11).
- **The dialog.** A modal `role="dialog"` (`aria-modal="true"`, labelled by its
  heading), on the §2.2 tokens. Focus moves to the **Title** field on open and returns to
  the button on close. Escape, **Cancel** or a backdrop click closes it. If either field
  holds text, closing first asks *"Discard your idea?"* through the browser's confirm
  dialog.
  - Heading ***"Propose a feature"***, and the sub-line *"Describe what you'd like
    InnoBox to do and why. A platform admin reviews every idea. If it's planned, it
    appears here with your name."* When the viewer has opted out (§38.6), the last
    sentence reads *"If it's planned, it appears here."*
  - A single-line field labelled ***"Title"***, placeholder *"A short name for your
    idea"*. It is **required**, at most **60** characters (the published title's cap,
    §38.5), with a live `N / 60` counter, and input beyond the cap is blocked.
  - Under it, one text box labelled ***"Your idea"***, placeholder *"What should InnoBox
    do, and what would it help you with?"*. It is **required**, at most **1 000**
    characters, with a live `N / 1000` counter, and input beyond the cap is blocked. No
    attachment and no audience choice: the audience, like the published title and
    teaser, is the admin's (decision 5).
  - **Send idea** (disabled until both the title and the box hold non-whitespace) and
    **Cancel**. Send locks the dialog while in flight (§6.4 submission lock).
  - **Success** replaces the body with *"Thanks, a platform admin will review your idea.
    You'll hear back either way."*, and the dialog closes itself after ~4 s (or on
    Close). Any failure keeps the title and the text and shows an inline error with a
    retry.
- **Validation.** The server trims both fields and answers **422** for an empty title or
  text, a title over 60 characters or holding a line break, or text over 1 000
  characters. The title takes no `§` / `GAP-<n>` check: it reaches *Coming soon* only
  through the Approve dialog, which applies that check (§38.5).
- **No editing.** A pending proposal's title and text are fixed once sent. To change
  them, the proposer withdraws it (§38.7) and proposes again.
- **The pending cap.** A person may have at most **3** proposals in `pending` at once
  (`MAX_PENDING_IDEAS` in `@innobox/shared/feature-ideas`). With 3 pending, the dialog
  opens with the hint *"You have 3 ideas waiting for review. You can propose another once
  one of them is decided."* and **Send idea** disabled. The server re-checks the cap
  under a per-person advisory lock and answers **409 `too_many_pending`** with the same
  message, so two tabs can never both slip under it. **Platform admins are exempt**
  (decision 11): their dialog never shows the hint.
- **Rate limit.** The new **`feature_idea`** bucket (§2.4): **2 per minute and 5 per
  day** per person, both enforced, tighter than bug reports because every proposal lands
  in a queue a person reviews. **429** with `Retry-After`. Unlike the survey buckets, its
  warning carries the user id: a proposal is not anonymous. Platform admins are exempt.
- **A platform admin's own proposal** lands in **Pending** like anyone's, and any
  platform admin, its proposer included, may decide it. A proposer who approves their
  own idea gets no event 19 (they are the actor, §12.1) and no award, then or when it
  ships (§38.10).
- **Who can see the proposal.** Its title and text are the proposer's raw words. Only
  the proposer (§38.7) and platform admins (§38.5) see them. Neither is ever rendered on
  *Coming soon*, which shows only the title and teaser the admin published, even when
  the published title repeats the proposer's word for word. Both are always rendered as
  **plain text**.

### §38.5 Review — `/admin/feature-ideas` (platform admin)

- **The card.** A **Feature ideas** card in the Administration console's platform-admin
  section, after **Public submissions**. It links to `/admin/feature-ideas`, carries a
  count bubble for `pending` proposals (`1`–`9`, then `9+`, hidden at zero, as §24.5),
  and holds the **`feature_ideas_enabled`** switch, labelled **"Anyone can propose"**
  (the §2.2 preference pill), in its **action slot**, usable without opening the page
  (§38.11). **Platform admins only**:
  namespace admins never see the card, and every admin route answers **403** to anyone
  else.
- **The page** carries the §14 breadcrumb (*Administration › Feature ideas*) and three
  tabs:
  - **Pending** (the default) — oldest first. Each row: when it was sent
    (`useDateFmt()`), the proposer (bubble and name, **always**, whatever their §38.6
    switch says: admins review people's ideas), the proposal's **title** in bold, and
    under it the first 160 characters of the text, muted.
  - **Planned** — every *Coming soon* entry, the seeded ones included, in the §38.2
    order: title, teaser, an audience chip (*Everyone* / *Admins* / *Platform admins*),
    the vote count, the proposer (with a muted *"name hidden on What's new"* tag when
    they opted out, and a muted *"No proposer"* for an entry that has none, §38.2) and
    when it was approved.
  - **Decided** — declined and merged proposals from the last **90 days**, newest
    first, each led by the proposal's title, with the decision, the note or the merge
    target, who decided and when.
    Older ones stay in the database and in the proposer's own list (§38.7).
- **Selecting a pending row** opens a review panel headed by the proposal's title, with
  the full text, the proposer and the date, and four actions:
  - **Approve** — a dialog with **Title** (required, ≤ **60** characters, pre-filled
    with the proposer's title, which always fits), **Teaser** (required, ≤
    **280** characters, pre-filled with the text cut at a word boundary) and
    **Audience** (*Everyone*, the default, *Admins* or *Platform admins*). A note under
    the fields repeats the copy rules: *"This is shown to everyone in the audience. Don't
    name people, challenges or teams, and don't promise a date."* The server rejects a
    title or teaser containing a `§` or a `GAP-<n>` marker (**422**, §21.9), so a
    proposer's title holding one must be rewritten before it is published. Whatever the
    admin publishes, the proposer's own title is kept as they wrote it (§38.13). One
    transaction: the row becomes `planned`, the proposer's vote is inserted, event 19 is
    written (§38.8) and the `idea_approved` award (§38.10), both skipped when the
    approver is the proposer (§38.4).
  - **Decline** — an optional note to the proposer (≤ **1 000** characters, plain text),
    included in event 19. The row becomes `declined`.
  - **Merge as duplicate** — a picker of the current *Coming soon* entries (every
    planned row, every audience). An entry whose audience does not include
    the **proposer** is listed but disabled, with *"Not visible to the person who
    proposed this"*: the notification would otherwise name an entry they cannot see. The
    row becomes `merged` with `merged_into` set, the proposer's vote is added to the
    target (if they had not voted for it already), and event 19 tells them it is already
    planned. No award.
  - **Delete as spam** — one confirm. The row is deleted at once and nothing is sent.
- **A decision on a row someone else has already decided** (or the proposer withdrew)
  is **409**, *"Another admin has already reviewed this idea."* Every decision is one
  guarded `UPDATE … WHERE status = 'pending'`.
- **On the Planned tab**, each row — every entry, with or without a proposer — has:
  - **Edit** — the Approve dialog again, titled *"Edit entry"*, pre-filled with the
    current title, teaser and audience, under the same limits and the same 422. Votes
    are kept and nobody is notified. Narrowing the audience keeps the votes of people
    who can no longer see the entry (§38.12). The new copy shows on What's new at the
    next read, the §38.3 live refresh included.
  - **Delete** — a dialog *"Delete this planned entry?"* with a checkbox **"Notify that
    it shipped"**, **ticked by default**, and the helper *"The person who proposed it and
    the {N} people who upvoted it get a 'now available' notification."* (*"The {N}
    people who upvoted it …"* for an entry without a proposer). Deleting removes the row
    and its votes. Ticked, it also writes event 20 (§38.8) and, when the entry has a
    proposer who did not approve it themselves, the `idea_shipped` award (§38.10), in
    the same transaction. Unticked, it is silent: the path for an entry that was
    dropped.

### §38.6 The name switch

- **`users.feature_ideas_named`** (boolean, not null, default **true**). On the own
  profile's **Feature ideas** section (§38.7) as the §2.2 pill switch, **"Show my name on
  feature ideas"**, with the helper, on: *"Ideas you propose and upvote show your name on
  What's new."*; off: *"Your ideas and upvotes still count, but your name isn't shown."*
  Optimistic flip and inline-error revert, as every profile switch. Not audited, like
  every profile preference.
- **Live.** It is read when an entry is rendered, never copied onto a row, so switching
  it off unnames every idea and vote already published, and switching it back on names
  them again.
- **What it governs.** The *"Proposed by"* line and the person's place in voter lists,
  on *Coming soon* only. It does not hide the proposer from platform admins on the review
  page, and it is not anonymity in the §9 sense: the person is stored, and admins and
  the audit log see them (§38.12).
- **The "Proposed by" line.** Under an idea's teaser: *"Proposed by"*, the proposer's
  small bubble with the §13.8 hover card, and their display name. A deactivated proposer
  shows the greyed bubble and stays named. The line is **omitted** when the proposer has
  opted out or has been erased. An entry without a proposer (§38.2) has no such line.

### §38.7 The proposer's own list

The own profile gains a **Feature ideas** section after **Feedback** (§13.5), always
shown: the §38.11 switch closes proposing, not the list. It holds the §38.6 switch, then
**"Your ideas"**, newest first. Each row shows a status pill and the date sent, and is
headed by the proposal's own title, except a planned one:

- **Waiting for review** — the title, the text (clamped to two lines, expandable) and a
  **Withdraw** button. Withdrawing asks for a browser confirm, then deletes the row
  (**409** if it was decided meanwhile).
- **Planned** — headed by the **published** title and its vote count, linked to
  `/whats-new#coming-soon` (§13.9), with the original title and text collapsed under
  *"Your original idea"*.
- **Declined** — the title, the text and the admin's note, if any.
- **Merged** — the title, then *"Already planned as {title}"* naming the target, linked
  like Planned. When the target has since been deleted or has shipped, *"Already
  planned"* alone.

An idea deleted from the Planned tab leaves the list: its notification (event 20) is the
record. With no ideas the list reads *"You haven't proposed any features yet."* Other
people's profiles show none of this.

### §38.8 Notifications — events 19 and 20

Two new rows of the §12.1 matrix. Neither names a challenge or a solution, so both
inbox columns `challenge_id` and `solution_id` are null and the §12.1 read-time gates
pass them through, as for achievements. Neither names the admin who acted: the copy says
*"a platform admin"* where it needs a subject.

- **Event 19 — "Feature idea reviewed".** The proposer only, for each of their own
  proposals' decisions. **Immediate**, never digested and not mutable: it is about the
  person's own submission, like events 4 and 5.
  - *Approved* — inbox *"Your idea is planned: {title}"*; e-mail subject *"Your feature
    idea is planned"*, with the published title and teaser. Linked to
    `/whats-new#coming-soon`.
  - *Declined* — inbox *"Your feature idea wasn't taken forward: {title}"*, naming the
    idea by the proposal's own title; e-mail subject *"Your feature idea was reviewed"*
    (no title in the subject), with that title, the first 200 characters of their text
    and the admin's note when there is one. Linked to `/profile` (the §38.7 list).
    Approved and merged ideas are named by the published title above, as they appear
    on *Coming soon*.
  - *Merged* — inbox *"Your idea is already planned: {title}"*; e-mail subject *"Your
    feature idea is already planned"*, with the target's title and teaser and a line
    saying their upvote was added. Linked to `/whats-new#coming-soon`.
- **Event 20 — "Feature now available".** Written when a planned entry is deleted with
  **Notify that it shipped** ticked (§38.5), and only then. Recipients: the entry's
  proposer, when it has one, and every voter, deduplicated, **to whom the entry still
  applied** at that moment (§38.2 audience), so a person narrowed out of an admin-only
  entry is not told about it. The deleting admin, as the actor, is not
  notified (§12.1). Inbox *"{title} is now available"*; e-mail subject *"Now available:
  {title}"*, with the title, *"You proposed it"* or *"You upvoted it"*, and a link to
  `/whats-new`. A **follower-type** event for the digest (held on `daily` / `weekly`, one
  line per feature), not coalesced.
- **E-mail content safety (§12.1)** applies: titles (the proposal's own included),
  teasers, notes and the excerpt are plain text, escaped, never linked.
- **No admin notification.** A new proposal raises no event for platform admins: the
  card's count bubble (§38.5) is how they see the queue.
- **Not written** to a deactivated or erased person (the §12.1 drop), or to the admin
  who acted: a proposer approving their own idea gets no event 19 (§38.4). The §38.11
  switch never suppresses either event.

### §38.9 The move to the database (migration 0055)

Until v1.21.0 the features this specification defined but had not built were teased
from a hand-maintained list in code, tied to the spec's new-feature markers by a test,
and a worker sweep announced each one as it left the list. Migration 0055 moves them
into the database, and the release that runs it removes the list, the test and the
sweep.

- **The ten entries.** 0055 inserts the ten teasers the list held at v1.21.0 as
  `planned` rows, with the same title, teaser and audience: no proposer (`author_id`
  null), no description, no `decided_by`. Each has a **fixed id**, and `decided_at` and
  `created_at` one second apart from a fixed instant in the list's former order, so ties
  keep that order (§38.2). The seed runs only on the migration's **first application**
  (while the key column still exists), so a re-run never brings back an entry a platform
  admin has deleted since. The copy lives in the migration only: this document no longer lists or
  specifies those features (their sections, §27–§33 and §35–§37, are retired).
- **Votes move with them.** Every vote on a former teaser key becomes a vote on the
  matching row, keeping its `created_at`; a vote on any other key is dropped. Then the
  key column goes (§38.13).
- **Merge targets.** A `merged` proposal whose `merged_into` names a former teaser key
  is rewritten to that row's id, and one that names an idea is rewritten to the bare id
  (§38.2), so the proposer's own list (§38.7) still resolves it.
- **The mirror goes.** 0055 drops `coming_soon_teasers`, the worker's record of the
  teasers, in the same release that drops the sweep that read it. Nothing announces the
  move: no event 20, no award, and no audit row (a migration is not an actor, §15).
- **From then on** the seeded rows are ordinary entries: platform admins edit them, and
  delete them, with or without **Notify that it shipped**, like any other (§38.5).

### §38.10 Gamification

Two new §23.2 reasons and one badge, following §23 to the letter: append-only, written
in the triggering transaction, accrued whatever the gamification switch says, nothing
deducted.

- **`idea_approved` — 10 points to the proposer**, award key `idea_approved:<ideaId>`,
  `occurred_at` = the approval. Written by Approve only: never by a merge, a decline, a
  withdrawal or a spam delete, and never when the approver is the proposer (decision 12).
- **`idea_shipped` — 25 points to the proposer**, award key `idea_shipped:<ideaId>`,
  `occurred_at` = the delete. Written only by a Planned-tab delete with **Notify that it
  shipped** ticked, on an entry that has a proposer (§38.2) who is not the admin who
  approved it (`decided_by`). The seeded entries earn no one anything.
- **No daily cap**: each award needs an admin decision.
- **Roadmapper** (`roadmapper`) — a **tiered** achievement badge: *ideas you proposed
  that shipped*, **1 / 3 / 10**, counting `idea_shipped` rows. Notified as any
  achievement (§23.7, event 13). It always appears among a profile's **locked** badges
  until earned: the §38.11 switch does not hide it, since anyone's ideas can still ship.
- **Item-less rows.** Both reasons are written with `item_type` and `item_id` null, like
  `agent_connected` (§25.12). An idea is not a challenge or a solution, and the row must
  survive the idea's delete. Item-less rows count in full toward the Points ranking
  (§23.9): they name no item and no namespace.
- **The name switch does not touch awards.** Gamification surfaces never name the idea
  behind an award, and `gamification_public` (§23.9) governs who sees the badge.
- **No points for voting**, or for proposing alone (§23's "never points for giving").

### §38.11 Proposals switch

- **`feature_ideas_enabled`** (`platform_settings`, default **true**) now governs one
  thing: whether people who are **not platform admins** can propose. The key keeps its
  name. It is written through `PATCH /api/admin/settings` (key `featureIdeasEnabled`),
  platform admins only, and audited as **`settings.feature_ideas_enabled_changed`**
  (`after: { enabled }`). The pill, **"Anyone can propose"**, lives in the action slot
  of the **Feature ideas** card (§38.5), with the helper, on: *"Everyone can propose
  features."*; off: *"Only platform admins can propose features."* The Platform settings
  page carries only a line pointing to it (§14.3).
- **Off:**
  - The **Propose a feature** button is hidden from everyone who is not a platform
    admin, and `POST /api/feature-ideas` answers them **404**. Platform admins propose
    as before.
  - Proposals already pending stay in the queue: their proposers can still withdraw
    them, and platform admins decide them as usual.
- **Never affected by the switch:** *Coming soon* and its order, votes and voter lists,
  the *"Proposed by"* line, the profile's **Feature ideas** section, the admin review
  page and the Planned tab, events 19 and 20, the awards and the Roadmapper badge.
- **On again:** nothing to restore; the button returns for everyone.

### §38.12 Visibility, anonymity and privacy

- **Invariant 2.** Ideas are product feedback, not namespace content. The published
  copy is admin-written under the copy rules, which the Approve dialog states and the
  server partly enforces (§38.5). The proposal's own title and text, which may name
  anything, reach only their author and platform admins, who see every item anyway.
  Audience filtering is server-side (§38.2): an entry outside the viewer's audience is
  never returned, counted or acted on. Narrowing an idea's audience keeps the votes already cast. Those voters
  stop seeing the idea, and event 20 skips them (§38.8).
- **Invariant 3** is untouched. Ideas are never anonymous in the §9 sense: the name
  switch (§38.6) is a display preference, not masking. The person is stored, shown to
  platform admins, and recorded in the audit log.
- **Erasure (§3)** deletes the person's `pending`, `declined` and `merged` proposals:
  their title and text are personal and serve no one else. It keeps their **planned** ideas, which
  are now admin-written product copy: the proposal's own words are cleared
  (`description` and `proposal_title` set to null; the published `title` stays) and the
  *"Proposed by"* line is omitted. Their votes are kept and counted among
  *"others"*, and `feature_ideas_named` returns to its default. Their award rows go with
  the §23 erasure.
- **Deactivation** keeps everything. A deactivated person is never a notification
  recipient (§12.1).
- **Presence (§14.5).** `/admin/feature-ideas` reports the `Administration` category;
  `/whats-new` keeps its static label. The vote, proposal and withdraw mutations join the
  presence allowlist, as user-initiated writes do. `GET /api/coming-soon` does not: the
  page navigation that triggers it has already stamped.
- **MCP (§25).** No tool reads, votes on or proposes feature ideas, and no tool result
  carries a vote count (decision 14).

### §38.13 Data model (migrations 0054, 0055 and 0057)

- **`feature_ideas`** — `id` (uuid, `gen_random_uuid()`), `author_id` (FK `users`;
  **null only** for a `planned` entry seeded by 0055, §38.9), `description` (text, ≤
  1 000 characters; **null only** for a planned entry, either seeded or one whose author
  was erased, §38.12), `proposal_title` (text, ≤ 60: the proposer's own title, §38.4,
  never changed once sent; 0057), `status` (CHECK `pending | planned | declined |
  merged`), `title` (text, ≤ 60: the **published** title, §38.5), `teaser` (text, ≤ 280), `audience` (CHECK `everyone | admins |
  platform_admin`), `decision_note` (text, ≤ 1 000), `merged_into` (text: the target
  entry's id, §38.2; no FK, since the target may be deleted later), `decided_by` (FK
  `users`, nullable), `decided_at` (timestamptz), `created_at` (timestamptz, default
  `now()`), `updated_at` (timestamptz). Shape CHECKs: `planned` ⇒ title, teaser and
  audience not null; any status but `pending` ⇒ `decided_at` not null; `merged` ⇒
  `merged_into` not null; `description` is null only when `status = 'planned'`;
  `author_id` is null only when `status = 'planned'` (0055); `proposal_title` is null
  exactly when `description` is (0057), so the proposer's own words are both present or
  both gone. Indexes on `(status,
  created_at)` and `(author_id, status)`. Grants to `innobox_app`: SELECT, INSERT,
  UPDATE and DELETE (withdraw, spam, a Planned-tab delete, erasure).
- **`feature_idea_votes`** — `user_id` (FK `users`), `idea_id` (uuid, **not null**, FK
  `feature_ideas` **`ON DELETE CASCADE`**), `created_at` (timestamptz, default `now()`).
  Unique `(user_id, idea_id)`, plus an index on `idea_id`. Grants: SELECT, INSERT and
  DELETE. **No UPDATE**: a vote is added or removed, never changed. 0055 moves the
  votes on former teaser keys (§38.9), then drops `spec_key`, the one-target CHECK and
  the `spec_key` indexes, and makes `idea_id` not null.
- **`coming_soon_teasers`** — created by 0054, **dropped** by 0055 (§38.9).
- **`users`** gains **`feature_ideas_named`** (boolean, not null, default true).
- **`platform_settings`** gains **`feature_ideas_enabled`** (default **true**, seeded
  `ON CONFLICT DO NOTHING`); 0055 leaves its value alone, only its meaning narrows
  (§38.11).
- **`gamification_ledger.reason`** gains `idea_approved` and `idea_shipped`. `roadmapper`
  joins the fixed badge catalogue (`user_badges` needs no change).
- **`notifications.type`** gains `feature_idea_reviewed` (event 19) and
  `feature_available` (event 20).
- **Migration 0057 — proposal titles.** Adds `proposal_title`, then gives every
  existing row that has a `description` a title derived from it: the text's first
  sentence (up to the first `.`, `!` or `?` followed by whitespace or the end, or the
  first line break), without its closing mark, cut at a word boundary to 60 characters
  with an ellipsis (or, when that leaves nothing, the text's start, cut the same way) —
  the rule the Approve dialog pre-filled its Title with before proposals had titles.
  Rows without a description (the seeded entries and erased
  authors' planned ideas) stay null. Then it adds the both-or-neither CHECK. Nothing is
  notified or audited, and the published `title` of a planned row is left alone.

All idempotent per the `db/migrations` README: 0055 seeds, moves the votes and rewrites
the merge targets only while `spec_key` still exists; 0057 backfills only rows whose
`proposal_title` is null and `description` is not; and every DDL statement is `IF [NOT]
EXISTS` (0057's CHECK is added only when missing), so a re-run is a no-op.

### §38.14 API, audit, tests

- **API (§16).** All session-authenticated, `Origin`-checked mutations (§2.4), `mutation`
  bucket unless stated. An entry is named by its id (§38.2).
  - `GET /api/coming-soon` → `{ entries: [{ id, title, teaser, approvedAt, votes, voted,
    voters: [{ id, displayName, deactivated }], othersCount, othersIncludesYou,
    proposedBy: { id, displayName, deactivated } | null }], canPropose, myPendingCount,
    maxPending, named }`, in the §38.2 order and filtered by audience. `approvedAt` (UTC
    ISO) lets the page re-apply that order after a vote (§38.3). `canPropose` is true for a
    platform admin, and for anyone else while proposals are open (§38.11); `maxPending`
    is null for a platform admin, who has no cap (§38.4); `named` is the viewer's own
    §38.6 switch, for the propose dialog's sub-line. The What's new page's only read for
    the section, on load and on every §38.3 live refresh.
  - `POST /api/coming-soon/votes { entry }` → `{ voted, votes, voters, othersCount,
    othersIncludesYou }`: the toggle. **404** for an unknown, deleted or inapplicable
    entry.
  - `POST /api/feature-ideas { title, description }` → **201** `{ id }`. **422** for an
    empty title or text, a title over 60 characters or holding a line break, or text
    over 1 000 characters (§38.4); **409 `too_many_pending`** and the `feature_idea` bucket
    (§2.4) for everyone but platform admins; **404** for everyone but platform admins
    while proposals are closed.
  - `GET /api/me/feature-ideas` → the §38.7 list. `DELETE /api/me/feature-ideas/:id` →
    withdraw a pending one, **409** once decided, **404** for someone else's.
  - The proposer's own title travels as **`proposalTitle`**, on the rows of `GET
    /api/me/feature-ideas` and of every admin tab (`null` for an entry without one,
    §38.13). The published title keeps the name `title` everywhere, and `GET
    /api/coming-soon` never carries `proposalTitle` (§38.4).
  - Admin, platform admin only (**403** otherwise): `GET /api/admin/feature-ideas?tab=
    pending|planned|decided`, `GET /api/admin/feature-ideas/count` (the card bubble),
    `POST /api/admin/feature-ideas/:id/approve { title, teaser, audience }`, `…/:id/
    decline { note? }`, `…/:id/merge { entry }`, `PATCH /api/admin/feature-ideas/:id {
    title, teaser, audience }` (any planned entry, seeded ones included), and `DELETE
    /api/admin/feature-ideas/:id` (a pending row: spam, no body; a planned row: `{
    notifyShipped: boolean }` required). **409** for a row already decided, or in the
    wrong status for the action. The §38.11 switch never blocks them.
  - `GET /api/me` no longer carries `featureIdeas`: nothing it gated depends on the
    switch any more, and What's new reads `canPropose` instead. `GET|PATCH
    /api/profile` carries **`featureIdeasNamed`**. `PATCH /api/admin/settings` accepts
    **`featureIdeasEnabled`**.
- **Audit (§15).** **`feature_idea.proposed`** and **`feature_idea.withdrawn`** (actor
  the proposer, target the idea); **`feature_idea.voted`** and
  **`feature_idea.unvoted`** (actor the voter, target the entry id; under **All** only,
  as `like.*`); **`feature_idea.approved`** (`after: { title, teaser, audience }`),
  **`feature_idea.declined`** (`after: { note }`), **`feature_idea.merged`** (`after: {
  entry }`), **`feature_idea.edited`** (a before/after diff) and
  **`feature_idea.deleted`** (`before: { status, title }`, `after: { notifyShipped }`
  for a planned row), under **Admin**; and **`settings.feature_ideas_enabled_changed`**.
  **No audit row ever carries a proposal's text or its own title**: `audit_log` is
  immutable and exempt from erasure (invariant 5), and both are personal data that the
  spam delete and the erasure exist to remove. (The published `title` an admin wrote is
  product copy, and stays in the admin rows above.) Migrations 0055 and 0057, the awards
  and events 19–20 are not audited.
- **Tests** (shipped with the change):
  - **Unit** (`@innobox/shared/feature-ideas`): the §38.2 ordering comparator (votes,
    then approval time, then id); the audience filter; the client's re-sort after an
    optimistic toggle and its revert, and which rows move; the live refresh's skip while
    a vote is in flight; the live-region text (*"2nd of 9"*); the proposal validation
    (title and text both required and trimmed, the title's 60 cap and its line-break
    rejection, the text's 1 000 cap); the approve-copy check (`§`, `GAP-<n>`, the 60
    and 280 caps); the teaser pre-fill (word boundary) and the first-sentence title rule
    0057 backfills with; the declined event 19 naming the proposal's own title; the
    voter-list split (named, *others*, *including you*); the event 20 recipient set
    (dedupe, audience, actor excluded, no proposer); `canPropose` per role and switch;
    the award rules (self-approval, no proposer); the award keys, the Roadmapper tiers.
  - **Integration (`*.dbtest.ts`):** migration 0055 seeds the ten rows in their former
    order, moves the votes on their keys and drops the rest, rewrites both kinds of
    `merged_into`, drops `spec_key` and `coming_soon_teasers`, and a re-run changes
    nothing, a deleted seeded entry included. Migration 0057 backfills every row with a
    description by the first-sentence rule (matching the unit-tested function on the
    same texts), leaves rows without one null and published titles untouched, and a
    re-run changes nothing. A proposal is stored pending with its title and audited
    without its title or text; a missing, over-long or multi-line title is 422; the
    fourth pending is 409, also for two concurrent requests; the rate limit's 429; a platform
    admin is exempt from both; withdraw deletes a pending row and is 409 once decided.
    Approve writes `planned`, the proposer's vote, event 19 and `idea_approved` in one
    transaction, and rejects `§` and over-long copy with 422; a platform admin
    approving their own proposal gets the vote but no event and no award; the
    proposer's own title survives an approval under a different published title.
    Decline stores the note and notifies, naming the proposal's own title. Merge moves the vote, refuses a target outside the
    proposer's audience, and awards nothing. A second decision is 409. Spam delete sends
    nothing. Edit keeps votes, seeded entries included. A planned delete with
    `notifyShipped` writes event 20 to the proposer and voters (not the actor, not a
    deactivated voter, not a voter outside the audience) and `idea_shipped`; on a seeded
    entry, to the voters only and with no award; without `notifyShipped`, nothing. The
    vote toggle is idempotent and 404s for a deleted or inapplicable entry.
    `GET /api/coming-soon` never returns an entry outside the viewer's audience, orders
    by votes, and honours the name switch live. Erasure deletes pending, declined and
    merged rows, clears a planned idea's text and own title (keeping its published
    title) and keeps the votes. Proposals closed: a
    non-admin's proposal is 404, a platform admin's is 201, and votes, decisions and
    Planned-tab actions still work; the switch is audited. The migrations' CHECKs (a
    planned row without a title, a pending row without an author, a row with a
    description but no proposal title) fail.
  - **e2e** (`e2e/feature-ideas.spec.ts`): a user opens What's new, proposes an idea
    with a title (the thank-you shows, the profile lists it under that title as
    *Waiting for review*); a platform admin sees the card's bubble and the title on the
    pending row, opens Approve with its Title pre-filled from it, and approves it with an
    edited title on `/admin/feature-ideas`; the idea appears in *Coming soon* with *"Proposed by"* and
    one vote; a second user upvotes it (count 2, their bubble appears, and it moves
    above the entries with fewer votes), toggles the vote off and on; the proposer turns
    the name switch off and the line disappears; the admin edits another entry's title
    and the new title shows on What's new; the admin deletes the idea as shipped and the
    proposer's inbox shows *"… is now available"*. With proposals closed, a non-admin
    sees no propose button but can still vote, and the platform admin can still
    propose.

---

## §39 Co-authors

A challenge or a solution can be written by a **team of up to five people**. Every
member is a full author: each can edit the item inside its edit windows, resubmit it,
withdraw it, change the team and receive the author's notifications, and each earns the
author's full credit. There is no lead and no invitation: a member adds a colleague
directly, the colleague is told, and anyone may leave at any time — for good. The
creator's one difference is that nobody else can remove them.

Teams never meet anonymity: an anonymous item always has exactly one author (§39.3).
And no author reviews their own item: a committee member never moves an item they are
on the team of (§39.5).

### §39.1 Decisions

| # | Decision | Why |
|---|---|---|
| 1 | **Challenges and solutions** both take co-authors. | A problem is often spotted together and a solution is usually team work; one rule for both entities. |
| 2 | **Direct add, no invitation.** A member picks a colleague; the colleague is on the team at once and is told (event 21). | No pending state and no request queue. Leaving at any time (decision 7) is the way out for someone added against their wishes, and it is final (decision 18), so nobody can put them back. |
| 3 | **The team changes only while the item is open to joining:** a solution until it moves past `valid`, a challenge in any non-terminal status. | Authorship is frozen before the big awards (`implemented`, `solved`), so nobody is added just for the credit. |
| 4 | **At most five members** — the creator plus four. | Fits the stacked bubbles on a card and bounds how many people one award multiplies to. |
| 5 | **No co-authors on an anonymous item.** The author self-reveals first. | A direct add has to tell the added person who added them, and a named teammate on an "Anonymous" item narrows who wrote it (invariant 3). |
| 6 | **Full parity.** Every member edits, resubmits, withdraws and changes the team — except that nobody removes the creator (decision 17). | No lead role to define, lose, hand over or erase. |
| 7 | **Anyone leaves at any time; others are added or removed only while joining is open; the last member cannot leave.** | Nobody is stuck on a team, and the credit on a solved or implemented item cannot be rearranged afterwards. |
| 8 | **A save made from a stale copy is refused** (409). | With several editors, nothing is silently overwritten. |
| 9 | **Every member earns every author award in full** — the 5-point `*_submitted` / `*_proposed` awards included. | The ledger never deducts (§23 decision 3), so a split could not survive a later joiner; the cap of five bounds the inflation, and the large awards need a reviewer's transition, which no member can make on their own item (decision 20). |
| 10 | **The leaderboard counts a co-authored item once for every member.** | The same rule as the points. |
| 11 | **A late joiner gets the milestones the item already reached, dated to the join; likes and hypes count for them from the join on.** | Fair to the joiner, without backdating anyone's 30-day window. |
| 12 | **Event 21 tells the person added or removed, by e-mail and in-app; nobody else is told.** Leaving notifies nobody. | They are put on an item without being asked, so they must hear of it; the team list and the audit log record the rest. The e-mail is capped (decision 19). |
| 13 | **Agents act as a member through the existing tools; team changes are web-only.** Still 15 tools. | MCP has no people lookup, and resolving e-mails would reveal who exists and who can see what (§25.6). |
| 14 | **An erased member stays on the team as "Deleted User".** | The same as a solo author today (§3, *authorship never moves*). |
| 15 | **Cards and rows show the first member, "+N" and up to three stacked bubbles; the detail page lists everyone.** | Five names fit neither a card nor a row. |
| 16 | **Author filters and search match any member.** | A co-author looking for their own work finds it. |
| 17 | **Nobody else can remove the creator.** They leave only on their own; once erased, their "Deleted User" row can be removed like any other. The creator has no other power. | Otherwise a late joiner could remove the person whose idea it was before the large awards and collect them without them. |
| 18 | **A leave is final.** Someone who left an item can never be added back to it; being removed by another member is not a leave. | Leaving is the answer to an unwanted add (decision 2), so it must stick: no re-add loop. |
| 19 | **Event 21 sends at most one e-mail per person per item per UTC day**; the in-app line is always written. | Repeated adds and removals must not flood an inbox with an e-mail nobody can mute. |
| 20 | **A committee member never moves an item they are an author of**, solo or team. The assignee role and admin overrides are unaffected, and being on a challenge's team does not stop someone reviewing the solutions under it. | A team could otherwise add a reviewer who then validates the item and shares its awards; the same self-approval path is already closed to agents (§25.1 decision 2). Barring the challenge's team from its solutions would leave small namespaces without a reviewer. |
| 21 | **Any member's withdrawal stands for the whole team.** An admin override can restore the item. | Parity (decision 6): the withdrawal gains the withdrawer nothing, the other members are told (event 10) and the audit names who did it. |
| 22 | **Admins never change a team** — not even to undo a mistaken leave. | Moving credit is not moderation. The Leave confirmation says the leave is final. |
| 23 | **Only the Team panel marks the creator**, with a *Creator* tag where the ✕ would be. | The missing ✕ needs a reason; everywhere else parity should look like parity. |

### §39.2 Membership

- **The team is a member table**, `challenge_authors` / `solution_authors` (§5,
  §39.13), with one row per member. The creator's row is written in the create
  transaction, so every authored item has at least one member.
- **`author_id` stays, as the creator.** It never changes (§3, *authorship never
  moves*) and keeps its check constraint against `public_submission_id` (§5). It is
  provenance, not permission: every rule that asks *"is this person an author?"* reads
  the member table (§39.12, which also lists the few creator-only uses).
- **Order.** Members are listed by `added_at`, then user id, so the creator comes first
  while they remain a member. If the creator leaves or is removed, the next-earliest
  member is listed first; nothing else changes.
- **Size.** One to five members. Every row counts, a "Deleted User" one included
  (§39.11). A sixth add is refused (**409**, *"A team can have at most five people."*).
- **Who can be added** — all of:
  - an **active**, not-erased user who is **not already a member**;
  - who has **never left** this item: a leave is final (decision 18) and is kept in
    `challenge_author_exits` / `solution_author_exits` (§39.13). Someone another member
    removed has not left, and can be added again;
  - who can **see the item** under §4.3, judged without the state rule that hides an
    `awaiting_triage` challenge or a `proposed` solution (being a member is what lets
    them see those, §39.6). For a **challenge**: anyone when it is `org`; a member of
    its namespace or a platform admin when it is `namespace`; when it is `people`,
    someone on its access list, an admin or committee member of its namespace, its
    assignee or a platform admin. For a **solution**: anyone who can see its parent
    challenge under the full §4.3 predicate — the §6.2 rule for proposing.
- **Members never widen visibility.** Unlike assignment (§7.3), adding someone to a
  `people` challenge, or to a solution under one, never adds them to the access list.
  Widening stays with the namespace and platform admins (§4.3).
- **The picker** offers eligible people only, through `GET /api/users?q=` with one of:
  - `coAuthorFor=<CH-n | SOL-n>` — the **Team** panel of an existing item; the item's
    current members, and everyone who left it, are left out;
  - `canSee=<CH-n>` — the solution form: the people who can see that challenge under
    the full §4.3 predicate (unlike the §7.3 `challenge=` search, which relaxes for a
    `people` challenge); also the mention list of a challenge's comment thread (§44.5);
  - `canSee=<SOL-n>` — the mention list of a solution's comment thread (§44.5): the
    people who can see that solution — those who can see its challenge, narrowed while
    the solution is `proposed` to its team, the challenge's assignee, the namespace's
    committee and admins, and platform admins (§4.3);
  - `namespace=<slug>&visibility=org|namespace` — the challenge form, where the item
    does not exist yet; it follows the form's namespace and visibility fields, and
    changing either drops any picked co-author who no longer qualifies, with a note.

  Every variant leaves out the caller and uses the §7.3 result rows (bubble, name,
  dimmed e-mail).
- **One refusal for every reason.** An id that is unknown, inactive, erased, not
  eligible or of someone who left the item is refused with the same **422**, *"This person can't be added to this
  team."*, so the API reveals no more than the picker already shows.

### §39.3 Anonymity

- **An anonymous item has exactly one member**, its author. On both submit forms,
  *Submit anonymously* and the co-author field exclude each other: while the box is
  ticked the field is disabled, and while anyone is picked the box is disabled, each
  with the hint *"Anonymous items can't have co-authors."* Nothing is cleared
  silently.
- The API refuses a create that carries both (**400**, the same message) and an add on
  an anonymous item (**409**, *"Anonymous items can't have co-authors. Reveal yourself
  as the author first."*).
- **Self-reveal opens the door.** After the author's one-way self-reveal (§9) the item
  is an ordinary named item, and a team can form while joining is open (§39.4).
- **Nothing else in §9 changes.** The admin reveal still names one person; masking,
  the anonymous bubble and the anonymous exclusions from leaderboards and gamification
  apply exactly as before, because an anonymous item never has a co-author to mask.

### §39.4 When the team can change

- **Joining is open** while the item is in one of these statuses:
  - a **solution**: `proposed`, `in_review`, `needs_improvement` or `valid`;
  - a **challenge**: any non-terminal status — `awaiting_triage`, `in_review`,
    `needs_improvement`, `meeting_scheduled` or `valid`.

  An admin override, or the §10.3 revert, that moves an item back into one of these
  statuses opens it again.
- **Adding** — any member, while joining is open: on the submit form (up to four
  co-authors, §6.1, §6.2) or later from the detail page's **Team** panel.
- **Removing someone else** — any member, while joining is open. Any member can be
  removed **except the creator** (the item's `author_id`), who leaves only on their own
  (**409**, *"The creator can only leave on their own."*, decision 17). Once the
  creator is erased, their "Deleted User" row can be removed like any other (§39.11).
  When the creator leaves, nobody inherits the protection.
- **Leaving** — any member, **at any time and in any status**, terminal ones and
  `withdrawn` included, unless they are the **only** member (**409**, *"You're the only
  author, so you can't leave."*). Leaving keeps the follow and every point earned
  (§39.9). **A leave is final** (decision 18): the leave's transaction writes the
  person's exit row, and they can never be added back to that item (§39.2).
- **Outside the window**, adding and removing others are refused (**409**, *"This team
  can no longer change."*); leaving still works.
- **Serialized.** Every team change locks the item's row first, so two concurrent adds
  cannot exceed five and two concurrent leaves cannot empty the team.
- **Not an edit.** A team change stamps neither `edited_at` nor `updated_at` nor
  `status_changed_at`, and fires no event but event 21 (§39.8).
- **Nobody else changes a team** (decision 22). Admins, committee members and
  assignees have no team controls, not even to undo a mistaken leave; an admin's tools
  stay the status override, comment deletion and, for personal data, the §3 erasure.
  A challenge accepted from the public form has no members (§24.6), so nobody can add
  to it.

### §39.5 What members can do

**Full parity.** Every author right in §10.1 and §11 belongs to **each** member: edit
inside the edit windows, resubmit, withdraw, upload attachments, remove **any** of the
item's attachments (not only their own upload) inside an edit window, and use the
§22.10 drafting aid. The detail payload's `canEdit` / `canResubmit` / `canWithdraw`
are true for every member alike, and the §6.4 lock covers each member's action bar.
Each action is audited with the member who took it as the actor, as today.

**A withdrawal is the team's** (decision 21). One member's **Withdraw** withdraws the
item for everyone; the other members hear of it through event 10 (§39.8), and only an
admin override (§7.2, §8.2) brings it back.

**No reviewing your own item** (decision 20). A committee member makes no enforced
transition on an item they are a member of — a solo author included, since a solo
author is a team of one. The request is refused (**403**, *"You can't review an item
you're an author of."*) and writes nothing; the detail payload offers them no
transitions, and the detail page shows the §13.1 line in place of the control. The bar
removes only the committee basis:
- an author who is also the challenge's **assignee** keeps the assignee's enforced
  transitions (§7.2);
- an author who is a namespace or platform **admin** keeps the override (invariant 6),
  audited as one;
- being on a **challenge's** team does not bar a committee member from the solutions
  under it, nor the reverse;
- an author's own **Resubmit** (§10.1) is an author action, not a review, and stays.

The bar reads membership live: someone who leaves an item can review it from then on,
and someone added to it loses the control at once — so a reviewer added only to sideline
them leaves (§39.4) and reviews it.

**Concurrent edits.** `PUT /api/challenges/:number` and `PUT /api/solutions/:number`
require **`baseEditedAt`** — the item's `editedAt` as the editor loaded it (`null` for
an item never edited). When it no longer matches the stored `edited_at`, the save is
refused (**409**, *"Someone else edited this since you opened it. Reload to see their
changes."*) and nothing is written; the check and the write are one statement
(`… WHERE edited_at IS NOT DISTINCT FROM $baseEditedAt`). The form keeps the person's
text so they can copy it before reloading. The check applies to every item, solo ones
too (two open tabs). Resubmit and withdraw need no token: the state machine already
refuses a stale move, and a solution's withdraw judges it against the status it reads
under the row lock of §46.8. A reviewer's status change on a solution has its own, optional
tokens — `baseStatus` and `baseChallengeStatus` (§46.8) — because an admin's override is
not bound by the state machine, and an enforced target can still be legal from the
status someone else has just set.

### §39.6 Visibility

- **Every state rule that names the author names every member** (§4.3): an
  `awaiting_triage` or `withdrawn` challenge is visible to all its members and, as for
  the author today, that rule replaces the namespace rule, so a member keeps seeing it
  after leaving the namespace. A `proposed` solution is visible to all its members.
- **Leaving or being removed** takes away exactly what membership gave, which is that
  state-rule access. Anything the person can see on their own stays visible. Their
  follow stays and, like any follow, delivers nothing they cannot see (§12.1).
- **Losing visibility otherwise** works as for a solo author today: a member taken off
  a `people` access list, or out of the namespace, loses the item (§4.3 *Removal*).
  Their membership stays and grants nothing beyond the state rule above.
- **The team list is part of the item** and appears only where the item does
  (invariant 2): no count of a person's teams, and no "co-authored with" list on any
  surface that does not already show the items.

### §39.7 Display

- **Compact form** — gallery cards and list rows (§13.1), the solution cards on the
  detail page, the implementation board's cards (§46.4), triage rows on both tabs
  (§14.1), search results (§13.4), the Home
  *Featured* and *Hyped this week* sections (§13.2, §26.5) and the profile's activity
  (§13.5): the **first member's** bubble and name, then **"+N"** when there are more,
  with up to **three** overlapping small bubbles (the first three members). Each is an
  ordinary real-user bubble with its §13.8 hover card; the group's `aria-label` reads
  *"Ana Petrova and 2 co-authors"*. The mobile meta line uses the same form.
- **Full form** — the challenge detail header and each solution's header: every member
  in order, bubble and name. For a member of the item, the **Team** panel adds
  **Add co-author** (the picker, while joining is open and the team has fewer than
  five), a **✕** on each other member (while joining is open) and **Leave** (unless
  they are the only member). The creator's row never has a ✕: a small **Creator** tag
  sits in its place (decision 23), and once the creator is erased their "Deleted User"
  row takes the ✕ instead. The tag appears nowhere else. Removing someone asks for
  confirmation; leaving asks too, and says that the person keeps their points and can't
  be added back to this item.
- **Anonymous** items are unchanged: one *"Anonymous"* with the anonymous bubble.
  **"Deleted User"** members render the neutral bubble and **deactivated** ones the
  greyed bubble (§13.6), each in its place in the order.
- **Payloads.** Every payload that carries the masked-author shape gains **`authors`**
  — the ordered members, each `{ id, displayName, active, scrubbed }`, or the single
  anonymous shape for an anonymous item — and keeps `author` as its first entry, so
  existing consumers keep working. In the **detail** payload only, each entry also
  carries `creator` (true on the creator's row), which drives the Team panel.
- **Text surfaces.** E-mails and inbox copy that name an item's author name the first
  member plus *"and N others"*. The §14.1 CSV's author column lists every member in
  order, separated by `; ` (masked per §9, neutralized per §14.1).

### §39.8 Notifications — event 21

- **"Author" in the §12.1 matrix means every member.** The *item author* of events 3,
  4, 5, 6 and 16, the *challenge author* of events 2, 8 and 24 (§41.6), and the *authors of
  `not_selected` siblings* of event 8 are each the item's whole team. The usual rules
  hold: recipients are deduplicated, and a member who acts (commenting, resubmitting)
  does not notify themselves.
- **Event 10** (withdrawn) adds **the other members** of the item's team to its
  recipients, delivered directly like the rest of event 10.
- **Auto-follow.** Every member auto-follows the item when they join (§12.3) and may
  unfollow. Leaving or being removed does not unfollow.
- **Event 21 — "Co-author added" / "Co-author removed".** A new row of the §12.1
  matrix:
  - **Recipient:** the person **another** member added or removed. Never the actor, so
    leaving notifies nobody; never the other members, followers, admins or the
    assignee.
  - **When:** after commit, one per person. A create with co-authors writes one per
    co-author, with the creator as the actor.
  - **In-app and e-mail.** *"Ana Petrova added you as a co-author of SOL-34"* / *"Ana
    Petrova removed you as a co-author of SOL-34"*, linked to the item. The e-mail's
    subject is the same line; the body carries the number, the title, the actor's name
    and the link.
  - **Actionable, like events 4, 5 and 7:** always immediate, never held for a digest,
    and not mutable by the three per-event toggles. The e-mail switch applies, and a
    deactivated or erased recipient is dropped (§12.1).
  - **Daily e-mail cap** (decision 19). At most **one** event-21 e-mail goes to a
    person about one item per UTC day: the first add or removal that day writes the
    outbox row, and later ones that day write the in-app line only (no outbox row, as
    for event 13). The check looks for an earlier event-21 inbox row for the same
    recipient about the same item (its `challenge_id` or `solution_id`, §5) created
    since that UTC midnight, read or not. The cap is per item, so changes on two items
    still send two e-mails.
  - **Visibility.** An add passes the visibility check by construction (§39.2). A
    removal is delivered directly, like event 10: the person could see the item until
    a moment ago, so it leaks nothing.
- **Channel webhooks** (§12.4) are unchanged: they carry no person, and team changes
  post nothing.

### §39.9 Points, badges and the leaderboard

- **Every member earns every author award in full** (decision 9): `challenge_submitted`,
  `challenge_validated`, `challenge_solved`, `solution_proposed`, `solution_validated`,
  `solution_implemented`, `like_received` and `hype_received`. The ledger is unique per
  `(user, award key)`, so the existing award keys serve unchanged, with one row per
  member.
- **"Someone other than the author" means someone outside the team.** A like by a
  member earns no member a `like_received`, and hyping is refused to every member
  (§26.3). A like or hype a person gave **before** joining stays where it is: it earned
  the members of that time their award and earns the joiner nothing, and a hype is not
  refunded (§26).
- **Joining** writes, in the add's transaction, the milestones the item has already
  reached — for a challenge `challenge_submitted`, plus `challenge_validated` once
  `first_valid_at` is set; for a solution `solution_proposed`, plus
  `solution_validated` when it has entered `valid` before (found from its status audit
  rows, as the §23.2 self-reveal replay finds it) — each with `occurred_at` set to
  **the join**. Likes and hypes given before the join earn the joiner nothing; later
  ones earn them the usual award, under the daily caps. Nobody can join after the
  window closes, so no `*_solved` or `*_implemented` award is ever replayed.
  Re-joining writes nothing new, because the award keys already exist. `via_mcp`
  follows the item (§25.12).
- **Leaving or being removed deducts nothing** (§23 decision 3).
- **`assignment_solved`** goes to the assignee when the assignee is **not a member** of
  the challenge's team.
- **Full Circle** is earned by each person who is a member of the implemented solution
  **and** of its parent challenge and holds an award row for each, checked when their
  `solution_implemented` row is written.
- **Badges** count ledger rows (§23.4), so co-authored items count toward every
  member's tiers — Problem Spotter, Solution Architect, Implementer and Challenge
  Closer — and toward the one-off Icebreaker and First Idea.
- **Leaderboard (§13.3).** Every metric counts a co-authored item **once for each
  current member**. Membership is read live, so a person who left no longer counts the
  item (their points stay). A member's contribution time is the **later** of the
  event's time and their `added_at`: a late joiner's *challenges submitted* or
  *solutions proposed* counts from the join, and their *likes received* counts only
  likes given after it. *Solutions implemented* keeps its `status_changed_at`, which
  always follows the join. The org-visible test is unchanged, and the Points metric
  reads the ledger as before.
- **Anonymous** items have no team, so the §23 anonymity rules are unchanged.

### §39.10 Agents (MCP)

- **Members act through the existing tools.** `edit_challenge`, `edit_solution` and
  `resubmit` work on any item the caller is a member of; `list_my_items` lists those
  items; the `mine` filter of `search_challenges` means "a member of"; and
  `get_challenge` and `get_solution` return **`authors`** (display names in order, or
  *"Anonymous"*, §25.4), `editedAt`, and `isMine: true` for a member.
- **The edit tools take `baseEditedAt`** (required, read from `get_challenge` /
  `get_solution`); a stale one returns the §39.5 message as a tool error. This is
  folded into the existing tools, so the count stays at **15**.
- **No team changes through an agent**, and `submit_challenge` / `propose_solution`
  take no co-authors (decision 13).

### §39.11 Erasure, deactivation, delete and trash

- **Erasure (§3).** The membership stays on the de-identified row and renders as
  *"Deleted User"* with the neutral bubble. It still takes one of the five places
  until another member removes it while joining is open — the creator's row too, which
  loses its protection with the erasure (§39.4). The erased user's ledger rows are
  deleted as §3 says; nothing passes to the rest of the team. Their exit rows, if any,
  stay: they name no one once the user row is de-identified.
- **Deactivation.** A deactivated member stays listed with the greyed bubble, receives
  nothing (§12.1) and, unable to sign in, acts on nothing. The rest of the team
  carries on.
- **Delete (§10.3)** cascades the member rows with the item. The `challenge.deleted` /
  `solution.deleted` audit row adds `authorIds`, the members at deletion.
- **Trash (§10.4)** hides the item from its members as from everyone else. Every team
  endpoint answers as for an invisible item, and a restore brings the team back
  unchanged.

### §39.12 Where "author" now means every member

Every rule below that says *the author* reads the member table, so it holds for each
member alike:

- §4.3 — the `awaiting_triage` / `withdrawn` challenge rule and the `proposed`
  solution rule (§39.6).
- §6.1, §6.2 — the co-author field; every member auto-follows.
- §6.4 — the lock on the author action bar.
- §10.1 — edit, resubmit, withdraw and their `can*` flags, plus `baseEditedAt`
  (§39.5).
- §11 — bound upload and removal; any member removes any of the item's attachments.
- §12.1, §12.3 — the author recipients and the auto-follow (§39.8).
- §13.1 — the **Mine** tab (items the viewer is a member of), the author filter (any
  member) and the display (§39.7).
- §13.2 — the state rule inside the KPI tiles and spotlights.
- §13.3 — the leaderboard (§39.9).
- §13.4 — the author filter.
- §13.5 — a profile's own and public contributions include co-authored items, under
  the same org-visible test.
- §14.1 — the author column, the author-name filter and the CSV.
- §22.10 — the drafting aid serves any member who edits; §22.11 — triage notes are
  never shown to any member; §22.13 — the summary never marks any member.
- §23 — points and badges (§39.9).
- §25 — the MCP tools (§39.10).
- §26.3, §26.6 — no member may hype the item, and event 16 goes to every member.
- §34.3, §34.5 — any member tags the challenge in the edit window, and event 18
  skips every member.
- §41.2, §41.3, §41.6 — any member sets the team's one estimate in the edit window, no
  member may mark the challenge as affecting them (a marker who joins loses the mark),
  and event 24 goes to every member.
- §4.2, §7.2, §8.2, §13.1, §46.6 — the committee bar (§39.5): a committee member moves
  no item they are a member of, on the detail page or on the implementation board, and
  marks none as a duplicate (§42.3).
- §46.5 — the implementation board's *Involving me* filter: a member of the solution's
  team or of its challenge's.
- §42.4, §42.6 — event 25 goes to every member of the duplicate's team, and the one
  authors' mark copied to the original is made in the name of its first member.

**Creator only (`author_id`):** the actor of `challenge.created` /
`solution.created`; the §13.10 feature-use count for submitting and proposing; the
§25.8 *via agent* tag, which describes how the item was created; and, new with teams,
the protection from removal by others (§39.4) with the Team panel's *Creator* tag
(§39.7).

**Not teams.** Feature ideas (§38) keep a single proposer and take no co-authors;
comments keep a single author.

### §39.13 Data model, API, audit, tests

- **Data model (migration).** `challenge_authors` — `challenge_id` (FK, `ON DELETE
  CASCADE`), `user_id` (FK), `added_at` (timestamptz, not null), `added_by` (nullable
  user FK — null on the creator's own row and on backfilled rows), primary key
  `(challenge_id, user_id)`, and an index on `user_id`. `solution_authors` is the same
  over `solution_id`. The migration backfills one row per existing challenge with a
  non-null `author_id` and one per solution, with `added_at` = the item's
  `created_at`; from then on an `AFTER INSERT` trigger on each item table writes the
  creator's row, so no create path can forget it. Grants: the app role gets SELECT,
  INSERT and DELETE — a member row is
  working state (leaving deletes it), and the audit log keeps the history.
  `challenge_author_exits` — `challenge_id` (FK, `ON DELETE CASCADE`), `user_id` (FK),
  `left_at` (timestamptz, not null), primary key `(challenge_id, user_id)`;
  `solution_author_exits` the same over `solution_id`. Written in a leave's
  transaction, never on a removal; nothing to backfill. Grants: SELECT and INSERT only
  — a leave is never undone — plus the DELETE the §10.3 cascade needs. No column
  changes on `challenges` or `solutions`. The one-member rule for anonymous items, the
  cap of five, the creator's protection and the final leave are enforced by the API
  inside the locked transaction (§39.4).
- **API (§16).**
  - `POST /api/challenges` and `POST /api/challenges/:number/solutions` accept
    **`coAuthorIds`** (at most 4, distinct, never the caller): **400** together with
    `anonymous: true` or over four; **422** for an ineligible id (§39.2).
  - `POST /api/challenges/:number/authors { userId }` and
    `DELETE /api/challenges/:number/authors/:userId` (the caller's own id is a leave),
    and the `solutions/:number/authors` twins. Order of checks (§2.4): **404** when the
    caller cannot see the item, the number is malformed or the item is trashed;
    **403** for a caller who is not a member (*"Only the item's authors can change its
    team."*); then **409** for an anonymous item, for a closed window (adding and
    removing others only), at the cap, for removing the creator and for the last
    member leaving; then **422** for an ineligible person, someone who left included.
    Success returns `{ authors }`. `mutation` bucket, `Origin`-checked.
  - `PATCH /api/challenges/:number` and `PATCH /api/solutions/:number`: a committee
    member's enforced transition on an item they are a member of is **403** (§39.5),
    unless they are also the challenge's assignee; the detail payload's allowed
    transitions are empty for them.
  - `GET /api/users` accepts `coAuthorFor`, `canSee`, or `namespace` + `visibility`
    (§39.2).
  - The detail payload carries `authors` on the challenge and on each solution, each
    entry with its `creator` flag (§39.7), and per viewer `canManageTeam` (a member,
    joining open, not anonymous) and `canLeave` (a member who is not the only one).
    `PUT` edits require `baseEditedAt` (§39.5).
- **Audit (§15).** `challenge.author_added` / `solution.author_added` — actor the
  member who added, `after: { userId, via: "submit" | "team" }`;
  `challenge.author_removed` / `solution.author_removed` — `after: { userId, trigger:
  "removed" | "left" }`. A refused (409) edit and a refused (403) committee transition
  write nothing. Event 21 and the awards are not audited (the inbox and the ledger are
  their own records, §23.12).
- **Tests.** *Unit:* the eligibility matrix (each visibility against an
  `awaiting_triage` and a `valid` challenge, and a solution under each); the joining
  window for every status of both entities; the cap counting a "Deleted User" row;
  the last-member rule; the creator's protection (refused while live, removable once
  erased, not inherited when the creator leaves); the final leave (someone who left is
  ineligible, someone removed is not); the anonymity refusals on create and add; the
  committee bar in the transition RBAC (refused on a solo and on a team item, kept for
  an author who is the assignee, the admin override unaffected, a challenge's team free
  to review its solutions); the compact display ("+N" and the `aria-label`); the join
  replay set for each status; the leaderboard's contribution-time rule.
  *Integration:* a create with co-authors writes the members,
  their awards and one event 21 per co-author in one transaction; the add / remove /
  leave matrix in the 404 → 403 → 409 → 422 order, removing the creator 409 and
  re-adding someone who left 422 (and absent from the `coAuthorFor` picker); two
  concurrent adds cannot exceed five, and the last two members leaving at once leave
  one; a stale `baseEditedAt` is 409 and writes nothing; a committee member's
  `PATCH` on their own item is 403, writes nothing, and their detail payload offers no
  transitions; every member receives events 2–6, 8, 10 and 16 and
  auto-follows; event 21 reaches only the person added or removed, never on a leave,
  and is never digested; a second event 21 to the same person about the same item on
  one UTC day writes the inbox line but no outbox row, while one about another item
  still e-mails; full awards for each member, a member's like earns nothing,
  the join replay is dated to the join, a re-join writes nothing, and leaving deducts
  nothing; Full Circle for a member of both items; the leaderboard counts each current
  member; a `proposed` solution and an `awaiting_triage` challenge are visible to every
  member and stop being visible to a member who leaves; a team change never grows a
  `people` challenge's access list; MCP lists co-authored items, refuses a stale edit
  and still masks anonymous authors; erasure keeps the membership as "Deleted User".
  *E2e:* a challenge submitted with a co-author appears under the co-author's **Mine**;
  a user proposes a solution with a co-author picked in the form; the co-author
  receives the inbox item, edits the solution and leaves it from the Team panel, after
  which the proposed solution is hidden from them.

---

## §40 Invite a solver

People often know a colleague who could crack a challenge but have no way to bring them
in short of an e-mail. **Invite a solver** does it from the challenge: while a challenge
accepts solutions, anyone who can see it picks colleagues who can see it too, with an
optional note. Each is told by e-mail and in-app and finds a banner on the challenge
with a Propose button. When an invitee goes on to propose, everyone who invited them
hears of it and moves toward the **Matchmaker** badge. An invitation is a nudge between
two people: nobody else sees it, it widens no visibility, and it decides nothing about
triage, review or the single accepted solution (§8.3).

### §40.1 Decisions

| # | Decision | Why |
|---|---|---|
| 1 | **Challenges only, and only while they accept solutions** — `valid`, in a namespace that is not archived, not in the trash. | An invitation asks for a solution, so it is offered exactly when one can be proposed (§6.2). |
| 2 | **Anyone who can see the challenge may invite; only people who can already see it may be invited.** An invitation never widens visibility. | Widening stays with the namespace and platform admins (§4.3), so an invitation cannot be used to share a restricted challenge. |
| 3 | **Up to 5 people per challenge per inviter, at most 20 invitations a day per inviter, and one invitation per inviter, invitee and challenge, ever.** Fixed in code. | Enough to bring in the right people; not enough to mass-mail the organization. |
| 4 | **An optional plain-text note, at most 500 characters.** | A reason is what makes an invitation land; plain text keeps the trusted mailbox safe (§12.1 *E-mail content safety*). |
| 5 | **No take-backs.** An invitation cannot be withdrawn or edited once sent. | The e-mail has already gone; a withdrawal would only tell the invitee they were un-invited. |
| 6 | **The invitee hears by e-mail and in-app (event 22), immediately and never in a digest; a profile toggle mutes it; at most one e-mail per invitee per challenge per UTC day.** | A personal request is worth a nudge, but since anyone who can see a challenge may send one, a person must be able to switch them off. |
| 7 | **A banner on the challenge shows the invitee who invited them, with the notes and a Propose button.** No new page, filter or Home section. | The invitation lands where the invitee acts. |
| 8 | **"Not for me" dismisses quietly:** the banner goes for good and further invitations to that challenge are silenced. Nobody is told. | Turning someone down should not be a social event. |
| 9 | **Private to the inviter and the invitee.** No list, count or flag for anyone else — not the challenge's authors, its admins, its committee or its assignee. The audit log records each one. | Who singled out whom is personal, and a count would be one more number to filter per viewer (invariant 2). |
| 10 | **An invitation pays off when the invitee proposes:** a solution on that challenge, created after the invitation, that the invitee wrote or was named a co-author of on the form, with the inviter not on its team. **It counts the first time that solution leaves `proposed`.** | "When they propose", delayed only until the inviter may see the solution: a `proposed` solution is hidden from them (§4.3). Leaving out the inviter's own team closes self-credit. |
| 11 | **An anonymous solution pays off only after its author's self-reveal**, then backdated. | Otherwise the inviter's notice and badge would say who wrote it (invariant 3). |
| 12 | **Every inviter of that person to that challenge gets credit.** | No race, and every one of them was a real nudge — as every hyper of a solved item earns Talent Scout (§26.7). |
| 13 | **The Matchmaker badge: tiered 1 / 5 / 20, with no points.** | Giving never earns points (§23.2). Proposing is an easy bar, so the tiers sit high. |
| 14 | **The inviter hears each payoff in-app (event 23), whether or not gamification is on.** No toggle. | It is feedback on the invitation, not on the badge, and its volume is bounded by the inviter's own invitations. |
| 15 | **No platform switch.** Only the badge needs gamification. | A core way of working together, like co-authors and topics; the caps and the mute handle the noise. |
| 16 | **Leaving `valid` pauses invitations; they never expire.** | A challenge that comes back to `valid` still has the people someone thought of. |
| 17 | **The picker filters only on what the inviter can see for themselves.** | Leaving out the author of a hidden or anonymous solution, an anonymous challenge author or someone who dismissed would tell the inviter something they may not know. |
| 18 | **No invitations through MCP.** Still 15 tools. | MCP has no people lookup (§39 decision 13). |

### §40.2 Sending an invitation

- **Who may invite.** Any viewer of the challenge, whatever their role — its own authors,
  its assignee, committee members and admins included. The anonymous author of an
  anonymous challenge may invite too: the invitation names them as the inviter only,
  and since anyone may invite, that says nothing about who wrote the challenge
  (invariant 3).
- **When.** The detail payload's **`canInvite`** is true when the viewer can see the
  challenge (§4.3), it is not trashed (§10.4), its status is `valid` and its namespace
  is not archived — the challenge half of `canPropose` (§13.1). The **Invite a solver**
  button sits beside **Propose a solution** and is hidden while `canInvite` is false.
  When the viewer has used their room on this challenge it is disabled with the hint
  *"You've invited 5 people to this challenge."*; when they have used the day's
  invitations, *"You've sent 20 invitations today. You can send more tomorrow."*
- **The dialog.** A modal headed *"Invite a solver to CH-412"*:
  - a **people** field with the look of the §4.3 access-list editor, backed by the
    picker below and capped at the viewer's remaining room — the smaller of what is left
    on this challenge and what is left today;
  - an optional **Note** (*"Why them? (optional)"*), a plain-text area with a live
    *"N / 500"* counter;
  - **You invited** — the people this viewer has already invited to this challenge,
    newest first, as small avatar bubbles with names. It is the viewer's own list only,
    and it shows nothing about what any invitee did: no *proposed*, *seen* or
    *dismissed* state (§40.4);
  - **Send invitation** (*Send N invitations* with several picked). The button locks
    while the request is in flight; success closes the dialog with the toast
    *"Invitation sent"* / *"N invitations sent"*, and an error keeps the dialog open
    with its fields and shows the server's message.
- **One request, several people, one note.** A request names 1–5 distinct people and
  is all-or-nothing: if any one of them can't be invited, nothing is written. The note,
  if any, is stored on every invitation the request writes.
- **The caps** (decision 3), fixed in `@innobox/shared/invitations` as
  `INVITES_PER_CHALLENGE = 5`, `INVITES_PER_DAY = 20` and `INVITE_NOTE_MAX = 500`:
  - **per challenge** — at most 5 invitations from one inviter on one challenge, over the
    challenge's whole life, paused ones included (§40.8);
  - **per day** — at most 20 invitations written by one inviter per UTC day, across all
    challenges. Nothing is scheduled: the count is taken from the rows' `created_at`;
  - **per pair** — an inviter invites a given person to a given challenge once, ever.
  
  The cap checks and the inserts run in one transaction under a transaction-scoped
  advisory lock per inviter (as §26.2), so two concurrent requests can never both take
  the last place. The unique key on `(challenge_id, inviter_id, invitee_id)` makes a
  retried request a refusal, never a second row.
- **The note.** Trimmed; empty after trimming means no note. At most 500 characters
  after trimming. Plain text: line breaks are kept and nothing is rendered as markup. In
  an e-mail only a link to the app itself becomes clickable, as for any user-written text
  (§12.1 *E-mail content safety*); on the page a URL is plain text. It takes no `§` check (§21.9): it is the inviter's
  words, shown to the invitee.
- **What sending writes**, in one transaction: one `challenge_invitations` row and one
  `invitation.sent` audit row per invitee (§40.11). After commit, one event 22 per
  invitee (§40.6). Nothing else: no follow for anyone, no points, nothing on the
  challenge — an invitation bumps neither `updated_at` nor `edited_at`.

**Who can be invited — the picker.** `GET /api/users?q=&inviteFor=<CH-n>` offers the
people who are all of:

- **active** and not erased;
- **not the caller**;
- able to **see the challenge** under the full §4.3 predicate (the `canSee` rule of
  §39.2): anyone for an `org` challenge; a member of its namespace or a platform admin for
  a `namespace` one; and for a `people` one, someone on its access list, an admin or
  committee member of its namespace, its assignee or a platform admin;
- **not already invited to it by the caller**;
- **not visible to the caller as an author of the challenge** — a member of its named
  team (§39). An anonymous challenge's author is never left out;
- **not visible to the caller as a member of a named, open solution on it** — one in the
  open list of the detail page, not in *Closed solutions* (§4.3). The author of a
  `rejected` or `withdrawn` solution can be invited to try again.

The picker **never** filters on anything the caller cannot see for themselves: a
`proposed` solution hidden from them, an anonymous solution or its author, an anonymous
challenge's author, another inviter's invitations, or a *Not for me*. Rows are the §7.3
result rows (bubble, name, dimmed e-mail). An id that is unknown, inactive, erased, the
caller's own or ineligible for any reason above is refused with the same **422**,
*"This person can't be invited to this challenge."*, so the API reveals no more than the
picker shows.

### §40.3 The invitee's side

- **Event 22** tells them by e-mail and in-app (§40.6).
- **Open invitations.** An invitation is **answered** by a solution when the solution
  is on its challenge, was created after the invitation, and has the invitee on its
  team from the create — its creator, or a co-author named on the §6.2 form. A person's
  **open** invitations to a challenge are those not yet answered, while they have not
  dismissed the challenge.
- **The banner.** The challenge's detail page shows the viewer a banner under the
  challenge's header while they hold at least one open invitation to it **and** the
  challenge accepts solutions (`canPropose`, §13.1). It is hidden, not dismissed, while
  the challenge is out of `valid`, its namespace is archived or it is in the trash, and
  it comes back if that changes.
  - *"Ana Petrova invited you to propose a solution."*, or with several inviters
    *"Ana Petrova and 2 others invited you to propose a solution."* — the newest
    inviter named, with up to three overlapping small bubbles (the §39.7 compact form),
    each an ordinary real-user bubble with its §13.8 hover card. A deactivated inviter
    shows the greyed bubble.
  - Each note below, newest first, attributed (*Ana Petrova: "You built the cost model
    last year — this is right up your street."*). After three, *"Show N more"*
    expands the rest.
  - **Propose a solution** opens the §6.2 form, exactly as the page's own button does.
    **Not for me** dismisses (below).
  - Inviters are always real names: an invitation is never anonymous. The challenge's
    author stays masked per §9 everywhere the invitation appears.
- **Answering.** Proposing works exactly as §6.2 says; an invitation adds no field, tag
  or marker to the solution, and nothing tells anyone else that the solution was
  invited. Once the viewer's solution answers their invitations, the banner goes. An
  invitation that arrives after that solution stays open until a later solution answers
  it, so the banner shows it.
- **Not for me.** One click, no confirmation:
  - writes a `challenge_invitation_dismissals` row for the person and the challenge,
    hides the banner for good and marks their unread event-22 rows about the challenge
    read;
  - silences every later invitation to that challenge for them: each is still recorded,
    still counts toward its inviter's caps and can still pay off (§40.5), but writes no
    event 22 — no inbox row and no e-mail — and no banner;
  - tells nobody. The inviters' *You invited* lists are unchanged, and no payload, count
    or error reveals it.

  There is no undo, and none is needed: the challenge's own **Propose a solution**
  button is unaffected. A dismissal is a preference, so it is not audited.
- **No auto-follow.** Being invited follows nothing; proposing auto-follows the
  solution as always (§6.2).

### §40.4 The inviter's side

- **The *You invited* list** in the dialog (§40.2) is the only place an inviter sees
  their invitations to a challenge, and it carries names only. A state there — *seen*,
  *proposed*, *dismissed* — would leak a solution still hidden in `proposed`, an
  anonymous author or a quiet decline.
- **A payoff** reaches them through event 23 (§40.6) and, while gamification is on, the
  Matchmaker badge (§40.7).
- **Nowhere else.** No list on the profile, no count of invitations sent or answered,
  no leaderboard metric.

### §40.5 When an invitation pays off

An invitation **pays off** when a solution that answers it (§40.3) also, at that
moment:

1. has **left `proposed`** at least once — so anyone who can see the challenge can see
   it (§4.3);
2. is **not anonymous**;
3. does **not** have the inviter on its team (§39).

**When the payoff is counted.** In the transaction that first makes all three true:

- **the solution's first move out of `proposed`** — by any path: an enforced
  `proposed → in_review | rejected`, an admin override, the author's withdrawal, or the
  §8.3 auto-close that sets it `not_selected` — when it is named;
- **the author's self-reveal** (§9), for an anonymous solution that has already left
  `proposed`. A self-reveal while it is still `proposed` counts nothing yet; its first
  move out does.

Condition 3 is read at that moment. An inviter who joins the team later takes nothing
away from a payoff already counted.

**Once per inviter, invitee and challenge.** The award key (§40.7) makes the payoff
once-only: a second solution by the same invitee on the same challenge adds nothing,
while two different invitees answering on one challenge are two payoffs for the inviter.
**Every** inviter whose invitation the solution answers is credited (decision 12),
including one whose invitation was silenced by a *Not for me*.

**What a payoff writes**, in that transaction, for each inviter it credits:

- the invitation's **`paid_off_at`** and **`paid_off_solution_id`** are set — once,
  with `… WHERE paid_off_at IS NULL`, which is what keeps event 23 to one per
  invitation;
- the 0-point **`invite_fulfilled`** ledger row and the Matchmaker evaluation (§40.7);
- after commit, **event 23** to the inviter (§40.6).

**Nothing is taken back** (§23 decision 3). A later rejection, withdrawal, revert,
trash or delete of the solution leaves the payoff, the ledger row and the badge tiers
where they are.

**The invitee gains nothing extra.** They earn the usual §23 awards for their solution;
an invitation adds no points for them.

### §40.6 Notifications — events 22 and 23

**Event 22 — "Invited to propose a solution."** A new row of the §12.1 matrix.

- **Recipient:** the invitee only — never the inviter (the actor), the challenge's
  authors, followers, admins or the assignee.
- **When:** after commit, one per invitation.
- **Not written** — neither the inbox row nor the outbox row — when the invitee has
  dismissed the challenge (§40.3), when their *Invitations to propose a solution*
  preference is off (below), or when they are deactivated, erased or cannot see the
  challenge (the §12.1 drops; the picker makes the last impossible, but the rule still
  holds).
- **In-app:** *"Ana Petrova invited you to propose a solution to CH-412 Reduce invoice
  matching time"*, linked to the challenge, with the note, if any, quoted on a second
  line and cut at 200 characters (the banner shows it in full). One row per
  invitation, **never coalesced**.
- **E-mail:** subject *"Ana Petrova invited you to propose a solution to CH-412"*; the
  body carries the number, the title, the namespace, the author masked per §9 (or
  *"External submission"*, §24.6), the inviter's name, the note as quoted plain text,
  and the link. It never quotes the description. The §12.1 content-safety rules apply.
- **Actionable:** always immediate, never held for a digest; the e-mail switch applies.
- **Daily e-mail cap** (decision 6): at most **one** event-22 e-mail goes to a person
  about one challenge per UTC day. The first invitation that day writes the outbox row,
  and later ones that day write the in-app line only (no outbox row, as for event 13).
  The check looks for an earlier event-22 inbox row for the same recipient and
  `challenge_id` (§5) created since that UTC midnight, read or not — the same check as
  event 21's (§39.8).
- **The preference** — *Invitations to propose a solution* (`notify_invitations`,
  default on), a pill switch on the own profile after the three follower toggles
  (§13.5). Row-level and applied at insert time, as the §12.1 toggles are: off writes
  neither row. With event 26 (§43.6) it is one of the two actionable events a person
  can mute, because anyone who can see a challenge may send one. Silent (not audited)
  and forward-only.
- **Read.** Opening the challenge's detail page marks the viewer's event-22 rows for it
  read, as for events 6, 16 and 18; so does *Not for me*. The §12.1 read-time gate hides
  a row whose challenge the recipient can no longer see.
- **No channel webhook** (§12.4 is unchanged).

**Event 23 — "Your invitation paid off."** A new row of the §12.1 matrix.

- **Recipient:** the inviter of the invitation that paid off — one row per invitation.
- **When:** after commit of the payoff's transaction (§40.5).
- **In-app only:** an inbox row and **no outbox row**, like event 13 — no e-mail, no
  digest, no channel webhook. Written **whether or not gamification is on**, and gated
  by no toggle (decision 14).
- **Copy:** *"Bob Ivanov answered your invitation with SOL-34 on CH-412"*, linked to
  `/challenges/412#SOL-34`. Naming the invitee is safe: the solution is named and,
  having left `proposed`, visible to anyone who can see the challenge.
- **Not written** to an inviter who can no longer see the challenge, who is deactivated
  or erased, or whose own move counted it — a reviewer who invited the person (the §12.1
  drops: actors never notify themselves). The payoff itself, its ledger row and the
  badge are still written (§40.7). Never coalesced.

### §40.7 Gamification — the Matchmaker badge

Following §23 to the letter: append-only, written in the triggering transaction, nothing
deducted, nothing while anonymous, nothing names the item.

- **`invite_fulfilled` — 0 points, to the inviter**, award key
  `invite_fulfilled:<challengeId>:<inviteeId>:<inviterId>`, `item_type` `solution`,
  `item_id` the answering solution. `occurred_at` is the payoff's moment: the
  solution's first move out of `proposed`, or, when the payoff lands at a self-reveal,
  that same first move, taken from the solution's first status audit row out of
  `proposed` (the §23.2 replay rule). Zero points keeps the rule that giving earns
  nothing, so the level total and the Points ranking are unchanged.
- **Matchmaker** (`matchmaker`) — a **tiered** achievement badge for the inviter:
  *invitations of yours that paid off*, **1 / 5 / 20**, counted from the ledger and
  evaluated in the payoff's transaction (§23.4 *Evaluation*). A new tier notifies through
  event 13 and the achievement toast (§23.7) as every badge does. It always appears among
  a profile's locked badges, since the feature has no switch.
- **Restricted namespaces count in full** (§23 decision 5): the row and the badge name
  no item.
- **Anonymity.** The award goes to the inviter, whose invitation is never anonymous,
  and waits for the solution's self-reveal (§40.5), so no ledger row, earned date or
  notification links an invitee to an anonymous solution (invariant 3).
- **Via agent.** An invitation can't be sent through an agent (§40.9), so an
  `invite_fulfilled` row is always `via_mcp = false`, even when the solution was
  proposed through one: the mark describes the recipient's own action (§25.12).
- **No backfill.** Invitations are new, so the §23.11 backfill has nothing to replay.
- **Accrual is independent of the gamification switch** (§23.8); the badge renders only
  while it is on (§23.10).

### §40.8 Visibility, anonymity and lifecycle

- **Invariant 2.** The picker offers only people who can see the challenge, and an
  invitation never adds anyone to a `people` access list (contrast assignment, §7.3).
  Every invitation field is part of the detail payload and is never returned for a
  challenge the viewer cannot see (404). Nothing aggregates invitations — no count
  anywhere — and the only cross-challenge number, what is left today, is the caller's
  own.
- **Invariant 3.** An invitation names its inviter and masks the challenge's author.
  The picker never leaves out an anonymous author, and a payoff on an anonymous
  solution waits for its self-reveal.
- **Leaving `valid`** (decision 16). The button and the banner go; invitations are kept,
  nothing is sent, and they count toward the caps as before. A return to `valid` — an
  admin override, the §10.3 revert — brings the banner back for open invitations. A
  solution that answers one can only be created while the challenge is `valid` (§6.2),
  but it pays off whenever it later leaves `proposed`, even if the challenge has closed
  since — the §8.3 auto-close included.
- **Archived namespace (§4.1).** As leaving `valid`: no button, no banner, nothing new.
- **Trash (§10.4).** A trashed challenge shows nothing and accepts no invitations (the
  `trashed` refusal); its invitations are kept and come back with a restore, which
  sends nothing.
- **Delete (§10.3).** The cascade removes the challenge's `challenge_invitations` and
  `challenge_invitation_dismissals` rows — the delete's audit row counts them as
  `invitations` and `invitationDismissals` — and its event-22 and event-23 inbox rows.
  Deleting a solution nulls the `paid_off_solution_id` that points at it and keeps
  `paid_off_at`. The ledger is untouched (§23 decision 3), so earned tiers stay.
- **Visibility narrowed.** An invitee who can no longer see the challenge loses the
  page, the banner and, through the §12.1 read-time gate, their event-22 rows; their
  invitation stays and returns with access. An inviter who can no longer see it still
  earns a payoff's ledger row, but event 23 is dropped.
- **Erasure (§3)** deletes the person's invitations, sent and received, and their
  dismissals — a note is free text about a person, and the rows carry no history the
  audit log does not — and resets `notify_invitations` to its default. Another inviter's
  payoffs already counted stay where they are; the erased person's own
  `invite_fulfilled` rows go with the §23 erasure.
- **Deactivation.** A deactivated person cannot be picked and receives nothing (§12.1);
  their invitations stay, their bubble greys in a banner, and a payoff still writes their
  ledger row.
- **Public submissions (§24.6).** A challenge accepted from the public form takes
  invitations like any other; it has no author to leave out of the picker.

### §40.9 Agents (MCP)

- **No invitation tool;** the surface stays at **15** tools (§25.6). Inviting needs a
  people lookup, which MCP does not have (§39 decision 13).
- Event 22 and event 23 rows appear in `list_my_notifications` like any inbox row.
- A solution proposed through `propose_solution` answers and pays off exactly like one
  proposed in the browser. Tool results carry no invitation fields.

### §40.10 Data model (migration 0058)

- **`challenge_invitations`** — id (bigint identity), challenge_id (FK `challenges`, `ON
  DELETE CASCADE`), inviter_id (FK `users`), invitee_id (FK `users`; check `<>
  inviter_id`), note (nullable text, at most 500 characters, checked), created_at
  (timestamptz, default `now()`), paid_off_at (nullable timestamptz) and
  paid_off_solution_id (nullable FK `solutions`, `ON DELETE SET NULL`). **Unique
  `(challenge_id, inviter_id, invitee_id)`**; indexes on `(invitee_id, challenge_id)`
  (the banner and the payoff lookup) and `(inviter_id, created_at)` (the daily cap).
  Grants: SELECT and INSERT; UPDATE on `paid_off_at` and `paid_off_solution_id` only —
  an invitation is otherwise immutable; DELETE for the §10.3 cascade (which deletes the
  rows itself, so its audit row can count them) and the §3 erasure.
- **`challenge_invitation_dismissals`** — challenge_id (FK `challenges`, `ON DELETE
  CASCADE`), user_id (FK `users`), dismissed_at (timestamptz, default `now()`); primary
  key `(challenge_id, user_id)`. Grants: SELECT, INSERT, and DELETE for the §10.3
  cascade and the §3 erasure.
- **`users`** gains **`notify_invitations`** (boolean, not null, default true; existing
  users on).
- **`gamification_ledger.reason`** gains `invite_fulfilled`; **`user_badges`** needs no
  change — `matchmaker` joins the fixed catalogue.
- **`notifications.type`** gains **`invitation`** (payload: the challenge as its
  `parentType` / `parentId` target, `challengeId`, `number`, `title`, `inviterId`,
  `inviterName`, `note`, the bell's `detail` line, and the e-mail's `subject` and
  `emailDetail`) and **`invitation_paid_off`** (payload: the solution as its target,
  `challengeId`, `challengeNumber`, `solutionNumber`, `inviteeName`); the §5 trigger
  sets `challenge_id` and `solution_id` from the target as for every row. No coalescing
  index. An inbox item carries the optional `detail` as a muted second line (§12.2).
- No column on `challenges` or `solutions`.

### §40.11 API, audit, tests

- **API (§16).**
  - `POST /api/challenges/:number/invitations { userIds, note? }` — session, `mutation`
    bucket, `Origin`-checked. Order of checks (§2.4): **404** when the number is
    malformed or the caller cannot see the challenge; the shared **409** on a trashed
    one (§10.4); **409** when it does not accept solutions (*"This challenge isn't open
    for solutions, so nobody can be invited to it."*); **400** when `userIds` is not 1–5
    distinct ids; **422** for a note over 500 characters (*"A note can be at most 500
    characters."*) and for any ineligible person (the one §40.2 message); then **409**
    for the per-challenge cap (*"You can invite at most 5 people to one challenge."*)
    and the daily cap (*"You've sent 20 invitations today. You can send more
    tomorrow."*). Success **201** `{ sent, invitations }` — `sent` the number written,
    `invitations` the refreshed block below. No `PATCH` and no `DELETE` (decision 5).
  - `POST /api/challenges/:number/invitations/dismiss` — *Not for me*. **404** as above;
    **409** when the caller holds no invitation to it (*"You have no invitation to this
    challenge."*). Idempotent: a repeat succeeds and writes nothing new. Returns `{
    dismissed: true }`.
  - `GET /api/users?q=&inviteFor=<CH-n>` — the picker (§40.2). Like the §39.2 picker
    variants it answers **no users**, never an error, when the caller cannot see the
    challenge or it does not accept solutions.
  - The challenge detail payload carries, per viewer, **`canInvite`**;
    **`invitations: { sent: [{ id, displayName, active }], left, leftToday } | null`**
    — the viewer's own *You invited* list, newest first, and their room on this
    challenge and today (`null` while `canInvite` is false); and **`invited: {
    inviters: [{ id, displayName, active, note, invitedAt }] } | null`** — the viewer's
    open invitations, newest first, `null` when they have none, have dismissed, or
    the challenge does not accept solutions.
  - `GET` and `PATCH /api/profile` carry **`notifyInvitations`**.
- **Audit (§15).** **`invitation.sent`** — one row per invitee, actor the inviter,
  target the challenge, `after: { inviteeId, withNote }` — under All only, as `like.*`
  and `hype.given` are. **No row carries the note.** *Not for me*, the preference, the
  payoff, events 22 and 23, the award and the badge are not audited (the dismissal is a
  preference, and the ledger and the inbox are their own records, §23.12).
- **Tests.**
  - *Unit:* `canInvite` over every challenge status, an archived namespace and the
    trash; the caps — the 5th invitation on a challenge allowed and the 6th refused, the
    20th of a UTC day allowed and the 21st refused, the day boundary at 00:00:00 UTC; the
    note's trimming and length; the picker's eligibility for each visibility — self,
    inactive, erased, already invited by the caller, a visible member of the challenge's
    team and of an open named solution left out, while an anonymous challenge author, the
    author of a `proposed` solution the caller cannot see, an anonymous solution's
    author, a `rejected` solution's author, someone another inviter invited and someone
    who dismissed are all still offered; the answered and pays-off predicates (created
    before or after the invitation, creator, form co-author or later joiner, the inviter
    on the team at the moment, anonymous, still `proposed`); the award key's
    once-per-pair rule; the Matchmaker tiers; event 22's copy and its actionable,
    non-digestable class; the daily e-mail check; event 23's copy.
  - *Integration:* a send writes the rows and one audit row per invitee with no note in
    it, then one event 22 each; an ineligible id refuses the whole request and writes
    nothing; a repeat pair is 422 with a single row; concurrent sends cannot exceed
    either cap; a `people` challenge's access list is unchanged; event 22 is skipped for a
    dismisser, a muted invitee and a deactivated one, never held for a digest, and a
    second one about the same challenge on the same UTC day writes the inbox line but no
    outbox row; opening the challenge and *Not for me* read the rows; the `invited`
    block lists open invitations only and is empty after answering, after a dismissal,
    out of `valid`, in an archived namespace and in the trash; a payoff on each path out
    of `proposed` — enforced to `in_review` and to `rejected`, an override, the author's
    withdrawal, the §8.3 auto-close — credits every inviter once, with one
    event 23 each; nothing while the solution is anonymous, then the payoff at its
    self-reveal, backdated; a second solution by the same invitee adds nothing; the
    inviter on the team and a later joiner earn nothing; event 23 writes no outbox row,
    is written with gamification off and is dropped for an inviter who lost sight of the
    challenge, whose ledger row is still written; nothing is revoked on a revert, a
    withdrawal or a delete; the §10.3 cascade removes the rows and leaves the ledger
    alone; erasure removes sent and received invitations and dismissals; the read-time
    gate hides event 22 after a narrowing; `inviteFor` offers nobody for a challenge that
    does not accept solutions; a solution proposed through an agent pays off and its row is
    not `via_mcp`.
  - *E2e:* on a `valid` challenge, user A opens **Invite a solver**, picks user B and
    writes a note; B's bell shows the invitation, and the challenge shows B the banner
    with the note; B proposes from the banner, after which the banner is gone; a
    reviewer moves the solution to `in_review`; A's bell shows *"… answered your
    invitation with SOL-…"* and, with gamification on, A's profile shows Matchmaker
    (Bronze).

---

## §41 "This affects me too"

A like says *"I agree"* and a hype says *"act on this first"*; neither says how big a
problem is. **"This affects me too"** lets anyone who can see a challenge say that it
affects them, and how many people it affects, themselves included. The authors give the
first estimate on the submit form, and every colleague who marks the challenge adds
theirs. The challenge shows the total and who reported it, and the triage queue sorts
by it, so the problems with the widest reach stand out. It is a signal for triage,
never a vote: nothing about status, assignment or the single accepted solution (§8.3)
is decided by it.

### §41.1 Decisions

| # | Decision | Why |
|---|---|---|
| 1 | **Challenges only.** | Reach describes a problem. A solution does not affect people in the same sense, and the triage Solutions tab is for navigation only (§14.1). |
| 2 | **A mark carries a headcount: a whole number from 1 to 1,000, the person included, default 1.** Fixed in code. | Precise enough for triage (*"my team, about 12"*); the cap bounds what one person can add. |
| 3 | **Two numbers: the reach** (the authors' estimate plus every mark's headcount) **and the people count** (the number of marks). Triage sorts by the reach. | People in one team may each count the whole team, so the sum can count someone twice. Showing the people count beside it, and calling the sum "about", keeps the estimate honest without a de-duplication rule nobody could apply. |
| 4 | **Marks are public.** Anyone who can see the challenge sees who marked it and each person's headcount. | A mark is a real-name statement, like a like or a hype. A public number discourages inflation, and reviewers can follow up with the people affected. |
| 5 | **The authors don't mark; they give an optional estimate on the submit form**, editable whenever the challenge is editable. Left empty, the authors count as 1. | The authors are affected by definition. One estimate for the team, set where the problem is described, counts them once, and a number names nobody, so it is safe on an anonymous challenge (invariant 3). |
| 6 | **Marks open once the challenge is past triage and freeze when it closes.** `in_review`, `needs_improvement`, `meeting_scheduled` and `valid` take them; `solved`, `rejected`, `withdrawn` and `duplicate` keep them, read-only. | An `awaiting_triage` challenge is visible only to its authors, admins and the innovation board (§4.3, §45.3). A closed challenge's reach is history, as its likes are (§8.3). |
| 7 | **A mark can be changed and taken back while marks are open.** | It is a statement of fact, not a scarce budget, and facts change. |
| 8 | **A person's first mark auto-follows the challenge.** | Someone it affects wants to hear when it is solved or rejected. They can unfollow; removing the mark leaves the follow alone. |
| 9 | **The authors hear of each new marker in-app and by e-mail (event 24)**, coalesced per challenge while unread and follower-type for the digest — **once per marker per challenge, ever.** | Knowing the problem is shared is worth a nudge. Once per person means a mark toggled on and off cannot spam the authors. |
| 10 | **No note on a mark.** | Anyone with more to say writes a comment, which is already threaded, moderated and notified (§10.2). |
| 11 | **No points, no badge, no platform switch.** | It is a factual statement, not an endorsement; rewarding it would invite inflated headcounts and traded marks. Always on, as topics and invitations are. |
| 12 | **Surfaces:** the detail page, gallery cards and list rows, a *Widest reach* gallery sort, the triage queue's Reach column with its sort, the triage CSV, and a button on each match of the submit form's similar-challenges banner. | Triage is where reach is weighed. The gallery and its sort let colleagues find the widespread problems. The banner turns a would-be duplicate into reach on the original. |
| 13 | **MCP reads it and never marks.** `get_challenge` carries the reach and the people count; `submit_challenge` and `edit_challenge` take the authors' estimate, as the form does. No marking tool: still 15 tools. | An agent can weigh breadth when it reads a challenge. A mark is a person's own statement, like a like (§25 decision 8). |

### §41.2 The authors' estimate

- **The field.** The §6.1 submit form gains an optional number field after **topics**:
  **"How many people does this affect, you included?"**, with the hint *"Optional —
  your best guess. Colleagues can add themselves once it has been reviewed."* A whole
  number from 1 to 1,000, or empty. Stored as `challenges.affected_estimate` (null when
  empty). The field takes no AI drafting (§22.10 is unchanged).
- **Editing.** It is one of the author's editable fields (§10.1): any member of the team
  may change it in `awaiting_triage` and `needs_improvement`; the change is part of the
  `challenge.edited` field-level diff and stamps `edited_at`. Admins do not edit it, as
  they do not edit content.
- **Counting.** The authors count once — as their estimate, or as **1** when it is
  empty. Co-authors do not add to it: the estimate speaks for the team.
- **External submissions (§24.6)** have no author and no estimate; the outside
  submitter counts as 1. The §24.5 Accept dialog does not gain the field.
- **Anonymous challenges.** The estimate reads *"the author's estimate"* and names
  nobody (invariant 3).

### §41.3 Marking

A person may mark a challenge when **all** of the following hold. The detail payload's
`canMarkAffected` and `affectedReason` carry the result per viewer, and the API checks
every one again.

1. They can see the challenge (§4.3), and it is not trashed (§10.4).
2. They are not one of its authors — no member of its co-author team (§39). On an
   anonymous challenge this flag is per-viewer, so the author's `false` is seen by
   nobody else.
3. Its status is `in_review`, `needs_improvement`, `meeting_scheduled` or `valid`.

Everyone else may mark it — admins, committee members and its assignee included —
whether or not its namespace is archived (as with likes and hypes, §26.9).

- **The button.** In the challenge header's action row, beside the like and hype
  buttons: **This affects me too**, with a people glyph. It is hidden from the authors
  (`own`) and while the challenge is `awaiting_triage` (`not_yet`), and disabled once
  the challenge closes (`closed`), with the tooltip *"This challenge is closed, so its
  reach is final."* A viewer who has marked it sees the button pressed (`aria-pressed`),
  reading **Affects me · 12** — still pressed, and disabled, after the close.
- **The popover.** Clicking opens a small popover (the §2.2 popover treatment). It has
  the heading *"How many people does this affect, you included?"*, a number field
  pre-filled with 1, or with the viewer's current number, and the hint *"Count yourself
  and colleagues who have the same problem. Everyone who can see this challenge sees your
  name and number."* Below are **Add** (**Save** when already marked) and **Cancel**,
  plus **Remove my mark** when already marked. A number that is empty, not whole, or
  outside 1–1,000 is refused inline with *"Enter a whole number from 1 to 1,000."*
  Escape or a click outside closes the popover without saving. The submit button locks
  while the request is in flight.
- **Changing and removing.** **Save** updates the mark; **Remove my mark** takes it
  back. Both are possible only while rule 3 holds. A removed mark no longer counts and
  leaves the list; marking again later restores it with the new number.
- **The first mark** — the first time this person marks this challenge — also
  **auto-follows** it (§12.3) unless they already follow it, and writes **event 24**
  (§41.6). A change, a removal and a re-mark do neither. Removing a mark does not
  unfollow.
- **Joining the team.** A marker added to the challenge's co-author team (§39.4) loses
  their mark in the same transaction, because from then on the team's estimate speaks
  for them. A leave is final (§39.4) and makes them an ordinary viewer again, who may
  mark the challenge once more — with no second event 24.
- **Concurrency.** The status check and the write run in one transaction with the
  challenge row held `FOR SHARE`, so a mark never lands on a challenge that has just
  closed. The unique key on `(challenge, user)` makes two concurrent first marks one
  row, one follow and one event.

### §41.4 The numbers

- **Reach** = the authors' estimate (1 when empty) + the headcounts of every current
  mark. **People** = the number of current marks. Both are computed in the query that
  counts likes; neither is a stored column. Both keep counting a mark whose maker has
  since lost sight of the challenge, been deactivated or been erased: what they reported
  is still true of the challenge.
- **The reach is at least 1**, so it is always shown — never hidden at zero.
- **Copy.** The reach reads **"About N people affected"**, or **"1 person affected"**
  when it is 1, with a thousands separator (*1,240*). One explanation serves every
  tooltip and info icon: *"The author's estimate plus what each colleague reported.
  People in the same team may be counted more than once."*

### §41.5 Surfaces

- **The detail page — "Who's affected".** A section under the challenge header, below
  the hypers list (§26.5), rendered for every challenge the viewer can see:
  - **About 120 people affected**, with an info icon carrying the §41.4 explanation;
  - a muted breakdown line: *"The author's estimate of 30, plus 8 colleagues who say it
    affects them too."* A team reads *"The authors' estimate of 30"*; an empty estimate
    reads *"The author, plus …"*; an external challenge reads *"The outside submitter,
    plus …"*. The *plus* clause is left out while nobody has marked the challenge, so an
    `awaiting_triage` challenge shows the authors' part alone;
  - the **markers**, as chips — avatar bubble (with the §13.8 hover card), name and
    *"· 12"* — largest headcount first, then newest. The first **12** are shown, and
    *"+N more"* expands the rest. Markers are real names by design, so the list masks
    nothing. A deactivated marker has the greyed bubble; an erased one the scrubbed
    bubble (§3).
- **Gallery cards and list rows (§13.1).** Each card shows the reach after the hype
  number (after the like count while hype is off), as a people glyph and the number,
  with the tooltip *"About N people affected"*. The list view gains a **Reach** column
  after **likes**, and on mobile the meta line adds it after likes. The §13.1 rule that
  card badges carry over to the list covers it.
- **Gallery sort — "Widest reach".** A new option on the challenges page's sort control
  (newest · most liked · most solutions · most hyped while hype is on · **widest
  reach**), `sort=widest_reach`: reach descending, then newest. On every tab. It is a
  sort, not a filter.
- **Triage queue (§14.1), Challenges tab.**
  - A **Reach** column after **hype** (after **assignee** while hype is off) and before
    **created**: the reach, with the people count muted after it (*"120 · 8"*) and the
    §41.4 explanation as its tooltip. Mobile rows add it to the meta line.
  - **Sorting.** The **Reach** column header is a button that sorts the queue by reach,
    descending, ties newest first; pressing it again returns to the default order,
    newest first. While active it shows a ↓ and carries `aria-sort="descending"`. The
    queue is paginated on the server, so the sort is a request parameter (`sort=newest |
    widest_reach`); changing it returns to page 1 and keeps every filter. It is the
    queue's only sort.
  - **CSV export** follows the current sort and gains a **Reach** column (the reach)
    after **Topics**.
  - The Solutions tab, bulk actions and the §14.4 attention badge are unchanged.
- **The similar-challenges banner (§6.1).** While at least one listed match may be marked,
  the banner gains a second line: *"If one of them is your problem, you can say it affects
  you too instead of submitting."* Each
  listed match the viewer may mark carries a small **This affects me too** button that
  opens the §41.3 popover; a match they have already marked shows **Affects me · 12** and
  opens the popover to change or remove the mark. A match they may not mark (a `solved`
  one, their own) has no button. Marking from the banner confirms with the toast
  *"Marked CH-12 as affecting you. You can still submit yours."* It leaves the form, the
  banner and the **Submit anyway** button as they were, and does not re-arm the check.
- **Nowhere else.** No reach on Home, the implementation board (§46.4), the profile, the
  hover card, search results, the leaderboard, channel webhooks (§12.4), AI prompts
  (§22) or e-mails of other events.

### §41.6 Notifications — event 24

A new row of the §12.1 matrix, **"Affects them too"**: someone has said your challenge
affects them.

- **Recipients:** the challenge's authors — every member of its team (§39.8) — and
  nobody else: never the marker, followers, admins or the assignee. An external
  challenge has no author, so nobody. The author of an anonymous challenge is a safe
  recipient: nobody else receives it.
- **When:** a person's **first** mark of the challenge (§41.3). Changing a number,
  removing a mark and marking again write nothing.
- **In-app:** coalesced per challenge while unread, exactly as events 6 and 16, against
  a third partial unique index (`type = 'affected'`); opening the challenge's detail
  page reads it. Copy: *"Alice says CH-412 affects them too"*; once coalesced, *"3
  people say CH-412 affects them too — latest Alice"*. The marker's name is safe to
  show, because marks are public (decision 4).
- **E-mail:** a standard outbox row. The subject is *"<Name> says your challenge CH-412
  affects them too"*. The body carries the number and title, the marker's name and
  headcount, the challenge's current reach and people count, and the link. It honours
  the e-mail switch and the digest choice: event 24 is a **follower-type** event, listed
  in a digest as one line per challenge (*"3 more people say it affects them — about
  120 in all"*). As for events 6 and 16, the e-mail goes out with the first mark and is
  **not re-sent** while the inbox row stays unread.
- **No preference** of its own (§13.5 is unchanged): the e-mail switch and the digest
  choice are the controls. No channel webhook (§12.4 is unchanged).

### §41.7 Visibility, anonymity and lifecycle

- **Invariant 2.** Marks inherit the challenge's visibility (§4.3). The numbers, the
  markers, `canMarkAffected` and the viewer's own mark belong to the challenge's payload
  and are never returned for a challenge the viewer cannot see (404). Nothing sums reach
  across challenges — no total, KPI tile or leaderboard metric — and the gallery and
  triage sorts rank only the viewer's own visible set, so a hidden challenge never
  ranks.
- **Invariant 3.** The authors stay masked everywhere; the markers are real names by
  design; the estimate names nobody. An author never appears among the markers: authors
  cannot mark, and a marker who joins the team loses the mark (§41.3). An anonymous
  challenge has no team (§39.3), so no join can expose its author this way.
- **Trash (§10.4).** A trashed challenge cannot be marked. Its marks are kept and come
  back on restore.
- **Hard delete (§10.3).** The cascade removes the challenge's `challenge_affected`
  rows.
- **Visibility change (§4.3).** Nothing is rewritten; the per-viewer filter does the
  rest. A marker who loses sight of the challenge keeps their mark, which still counts,
  but can no longer change it.
- **Status moves.** A move back into the open set — an admin override, the §10.3 revert
  — reopens the marks for change. Nothing else changes.
- **Marked as a duplicate (§42.4).** The duplicate's marks stay on it, frozen. While the
  original takes marks, each of them whose maker can see the original, is not one of
  its authors and has no row on it is copied there with the same headcount, and the
  duplicate's first author adds one mark carrying its estimate (never on an anonymous
  or external duplicate). Copies write no event 24, no auto-follow and no `affected.*`
  audit row, and an override out of `duplicate` takes none of them back.
- **Erasure (§3)** keeps the person's marks on the de-identified row, as it keeps their
  likes; the chip shows the scrubbed bubble. **Deactivation** keeps them and shows the
  greyed bubble.

### §41.8 Agents (MCP)

- `get_challenge` gains **`reach`** and **`affectedPeople`** — not the markers, as it
  carries no likers.
- `submit_challenge` and `edit_challenge` take an optional **`affectedEstimate`** (1–1,000
  or null), as the form does, within the same edit window.
- No tool marks a challenge, so there are still 15 tools. `search_challenges` is
  unchanged.

### §41.9 Data model (migration 0059)

- **`challenges`** gains **`affected_estimate`** (smallint, nullable, check `between 1
  and 1000`). It is content: only an author edit writes it after creation (§10.1).
- **`challenge_affected`** — id (bigint identity), challenge_id (FK `challenges`, `ON
  DELETE CASCADE`), user_id (FK `users`), headcount (smallint, not null, check `between
  1 and 1000`), created_at (timestamptz, default `now()` — the first mark), updated_at
  (timestamptz), removed_at (nullable timestamptz — set by **Remove my mark** or a team
  join, cleared by a re-mark). **Unique `(challenge_id, user_id)`**: one row per person
  per challenge, ever, which is what keeps the first-mark effects to once. A partial
  index on `(challenge_id) WHERE removed_at IS NULL` serves the counts. Grants: SELECT,
  INSERT, and UPDATE on `headcount`, `updated_at` and `removed_at` only; DELETE solely
  for the §10.3 cascade.
- **`notifications.type`** gains **`affected`** (payload: the challenge as its
  `parentType` / `parentId` target, `number`, `title`, `count`, `latestBy`, `latestAt`),
  with a partial unique index on `(user_id, payload->>'parentType',
  payload->>'parentId') WHERE read_at IS NULL AND type = 'affected'` for the coalescing.
  The §5 trigger sets `challenge_id` from the target as for every row.
- **`@innobox/shared/affected`** holds `AFFECTED_HEADCOUNT_MAX = 1000`, the headcount
  validator and the reach arithmetic.
- No column on `solutions`, no settings key.

### §41.10 API, audit, tests

- **API (§16).**
  - `PUT /api/challenges/:number/affected { headcount }` — sets the caller's mark,
    creating or changing it. Session, `mutation` bucket, `Origin`-checked. Order of
    checks (§2.4): **404** when the number is malformed or the caller cannot see the
    challenge; the shared **409** on a trashed one (§10.4); **409** *"You can't mark
    this challenge as affecting you."* for the caller's own challenge, one in
    `awaiting_triage` and a closed one — one message for all three; **422** *"Enter a
    whole number from 1 to 1,000."* for a headcount that is missing, not a whole number
    or out of range. Success **200** with the refreshed block below.
  - `DELETE /api/challenges/:number/affected` — takes the caller's mark back. The same
    404 and 409 checks; with no current mark it succeeds and writes nothing. Success
    **200** with the refreshed block.
  - **The block**, on the challenge detail payload and in both responses: `reach`,
    `affectedPeople`, `affectedEstimate` (number | null), `affectedMine` (the caller's
    headcount | null), `canMarkAffected`, `affectedReason` (`own | not_yet | closed |
    null`) and `affected: [{ id, displayName, headcount, deactivated, scrubbed }]`,
    largest headcount first, then newest.
  - `POST /api/challenges` and `PUT /api/challenges/:number` accept
    **`affectedEstimate`** — a whole number 1–1,000, or null; **422** with the message
    above otherwise.
  - Gallery and list rows carry `reach`; `GET /api/challenges` accepts
    `sort=widest_reach`.
  - Triage rows carry `reach` and `affectedPeople`; the triage list and its CSV export
    accept `sort=newest | widest_reach` (**400** for anything else), and the export
    carries the **Reach** column.
  - `POST /api/challenges/similar` matches carry `canMarkAffected` and `affectedMine`.
- **Audit (§15).** **`affected.marked`** (`after: { headcount }`, also on a re-mark),
  **`affected.changed`** (`before`, `after`) and **`affected.removed`** (`before: {
  headcount }`; when a team join removed it, `before` also names the joiner's `userId` and
  `after` is `{ trigger: "joined_team" }`). The actor is the marker — for a join, the
  person who changed the team — and the target the challenge. Under All only, as `like.*` and `hype.given` are. The estimate is part of
  `challenge.created` and of the `challenge.edited` diff. Event 24 and the auto-follow
  are not audited.
- **Tests.**
  - *Unit:* the headcount validator (1 and 1,000 accepted; 0, 1,001, 1.5, `"12"`, null
    and a missing value refused) and the estimate's (null accepted as well); the reach
    and people arithmetic (an empty estimate counts 1, removed marks are left out);
    `canMarkAffected` and `affectedReason` over every challenge status, for an author, a
    team member, an external challenge and the trash; the breakdown line for each case;
    the gallery and triage comparators (reach, then newest); event 24's copy, single and
    coalesced, and its follower-type class.
  - *Integration:* a first mark writes the row, one audit row, one follow and one event
    24 to every team member; a change and a removal are audited and notify nobody; a
    re-mark after a removal restores the row with no second event or follow; an author,
    a team member, an `awaiting_triage`, a closed and a trashed challenge refuse without
    a row; an invisible challenge is 404; an out-of-range headcount is 422; two
    concurrent first marks give one row and one event; a mark cannot land on a challenge
    closed by a concurrent transaction; joining the team removes the mark (audited with
    `joined_team`) and a later leave lets the person mark again with no event; event 24
    coalesces in the inbox, honours the e-mail switch and the digest, is not re-sent
    while unread, and reaches nobody on an external challenge and no deactivated
    author; the estimate is written on create and can be edited only within the
    author's edit window; the numbers, the markers and the flags are never returned for
    an invisible challenge, and a namespace-restricted or `people` challenge never ranks
    in another viewer's gallery or triage sort; the triage sort pages correctly and the
    export follows it with the Reach column; the similar endpoint carries the per-match
    fields; the §10.3 cascade removes the rows; erasure keeps them; `get_challenge`
    carries the two numbers.
  - *E2e:* user B opens a challenge in `in_review` and marks it with 12: the button
    reads *Affects me · 12*, B's chip appears, the reach rises by 12 and B follows the
    challenge; the author's bell shows *"B says CH-… affects them too"*; in the triage
    queue the namespace admin sorts by **Reach** and the challenge moves up. On the
    submit form, a user whose draft matches an existing challenge marks it from the
    similar-challenges banner and sees the toast.

## §42 Mark as duplicate

The duplicate warning on submit (§6.1) is advisory, so duplicates still reach triage.
**Mark as duplicate** closes one in a single step. The duplicate becomes a closed
challenge that points to its original: its followers now follow the original, the
people it affects count toward the original's reach, its authors are told where the
discussion continues, and its comments close, so the conversation happens in one place.
Nothing is merged. The duplicate's text, comments, likes and hypes stay where they are,
read-only, and anyone who lands on it is sent on.

### §42.1 Decisions

| # | Decision | Why |
|---|---|---|
| 1 | **A new terminal challenge status, `duplicate`** (shown as *Duplicate*), with a link to the original — not `rejected` with a link. | `rejected` judges the idea: its own template to the author, rejected metrics, *"closed without a solution"* to an outside submitter. A duplicate raised a real problem that someone else raised first. `not_selected` set the precedent for a no-blame close (§8.3). |
| 2 | **Who may mark mirrors who may reject.** Namespace and platform admins from any open status, triage included; committee members and the assignee from `in_review` and `meeting_scheduled`. | Duplicates surface at triage and in review, and the people who may close a challenge as rejected may close it as a duplicate. The committee bar on one's own items applies (§39.5). |
| 3 | **Only through Mark as duplicate.** The status dropdown, the enforced control and the bulk status set never offer `duplicate`. | The status means nothing without its original, and none of those controls can pick one. |
| 4 | **Refused while the duplicate has an open solution.** | A mark is a close-and-redirect. Closing or moving someone's solution as a side effect would lose or misplace work; closing it first is a visible decision of its own. Duplicates are usually caught before any solution exists. |
| 5 | **The original must be at least as visible as the duplicate:** organization-wide, or namespace-only in the same namespace as a namespace-only duplicate. | Everyone sent on from the duplicate must be able to open the original, and its title on the duplicate must leak nothing (invariant 2). |
| 6 | **Still filtered per viewer.** Visibility can change after the mark, so the link, the note and the follow move are checked against each person; anyone who cannot see the original sees *"Closed as a duplicate"* and nothing more. | Decision 5 holds at the mark; invariant 2 holds always. |
| 7 | **The original is past triage and neither withdrawn nor a duplicate.** `in_review` through `valid`, `solved` and `rejected` qualify. | A hidden original sends people nowhere. A solved or rejected original is a legitimate answer: the problem was already decided. |
| 8 | **No chains.** A duplicate is never an original, and marking a challenge that has duplicates re-points them to its own original in the same step. | One hop for every reader, and one place for every follower. |
| 9 | **Followers move.** Each follower who can see the original follows it instead; nobody new is added. | The duplicate's audience wanted to hear about this problem, and the original is where it now lives. |
| 10 | **"This affects me too" marks are copied to the original, and the duplicate's first author adds one mark carrying the team's estimate** — never on an anonymous or external duplicate. Likes and hypes stay on the duplicate. | Reach is a fact about the problem, and a duplicate is evidence that it is wider (§41). Likes and hypes endorse an item: one per person per item, with points already paid. |
| 11 | **Comments close on the duplicate and on its solutions.** Existing comments stay readable; nothing is copied. | One conversation. Copied comments would lose their context and their edit and notification rules. |
| 12 | **An optional note (≤ 500 characters) explains the mark.** It shows on the duplicate and in its authors' notification and never names the marker. | The author deserves a reason; the marker's name adds nothing the audit log does not hold. |
| 13 | **Event 25 tells the duplicate's authors (actionable) and its assignee and followers (follower-type). The original's side is told nothing.** | The authors must hear it, and followers hear it as they hear any status change. Pinging the original's followers on every triage dedupe would be noise. |
| 14 | **The original lists its duplicates** — *"Also raised as CH-30, CH-31"* — filtered per viewer. No count anywhere else. | Readers and reviewers see the history; a demand counter would be a second reach number. |
| 15 | **Undo is an admin override out of `duplicate`.** It clears the link and reopens comments and likes; moved follows and copied marks stay. | Rare enough not to need a tracked rollback, and each follow and mark can be undone by its owner. |
| 16 | **An outside submitter hears that their submission joins an existing challenge, and their one outcome mail follows the original.** | They can open neither challenge; what they want to know is how the problem ends. |
| 17 | **Nothing new in the ledger.** No deduction, no award, no credit when the original is solved. On the leaderboard a duplicate counts exactly as a rejected challenge does — not among *challenges submitted*, and its likes not among *likes received*. | The ledger never deducts (§23 decision 3), and an award for a duplicate would reward not searching. |
| 18 | **No MCP marking.** `get_challenge` reads the link and the duplicates. Still 15 tools. | Every status change but the author's resubmit is web-only (§25.6). |
| 19 | **No platform switch and no channel webhook.** | A core moderation action, like assignment; a duplicate is none of the three webhook events (§12.4). |

### §42.2 The status and the link

- **Status.** `duplicate` joins §7.1 as a **terminal** challenge status: display
  *Duplicate*, its status pill in the informational `--accent` colour (§2.2), never
  `--danger`. It is closed in every sense the other terminal statuses are: no new
  solutions (the §13.1 hint *"This challenge was closed as a duplicate, so it does not
  accept solutions."*), likes frozen on it and its solutions (§8.3), no hypes (§26.3),
  marks frozen (§41.1 decision 6), invitations paused (§40.8), no assignment (§7.3), the
  team closed to additions and removals (§39.4), off the §14.4 badge and out of the
  §22.11 subjects (an existing triage note stays readable). Leaving `valid` for it
  clears a Home pin (§7.2).
- **The link.** `challenges.duplicate_of_id` names the original and `duplicate_note`
  holds the optional note. Only the mark (§42.4), the re-pointing of a chain (§42.4) and
  a transition out of `duplicate` (which clears both) write them. They are not content:
  writing them bumps neither `updated_at` nor `edited_at`. A duplicate may have a
  **null** link — its original was deleted (§42.7) — and still be a duplicate.
- **Entry.** Only `POST /api/challenges/:number/duplicate` (§42.9) sets the status.
  `PATCH /api/challenges/:number` with `status: "duplicate"` is refused (**422**, *"Use
  Mark as duplicate to choose the original."*), and the §14.1 bulk status set does not
  accept it as a target (**400**). The admin free-set dropdown and the enforced control
  never list it; on a duplicate the dropdown shows *Duplicate* as its current value.
- **Exit.** As for every terminal status: admin override only (§7.2, §42.7).

### §42.3 Marking

A person may mark a challenge — *the duplicate* — as a duplicate of another — *the
original* — when **all** of the following hold. The detail payload's
`canMarkDuplicate` carries rules 1–3 per viewer; the API checks every rule again,
inside the transaction.

1. **The actor and the duplicate's status.**
   - A **namespace admin** of the duplicate's namespace, or a **platform admin**, while
     the duplicate is `awaiting_triage`, `in_review`, `needs_improvement`,
     `meeting_scheduled` or `valid`. Audited `override: true`.
   - A **committee member** of its namespace, or its **assignee**, while it is
     `in_review` or `meeting_scheduled` — the statuses from which they may reject
     (§7.2). A committee member who is an author of the duplicate is barred, as for any
     transition (§39.5). Audited `override: false`.

   A viewer who is both gets the admin's wider window. Whether either namespace is
   archived does not matter.
2. **The duplicate is not trashed** (§10.4).
3. **The duplicate has no open solution.** Every solution under it, `proposed`
   included, is `implemented`, `rejected`, `not_selected` or `withdrawn`. A solution in
   the trash (§10.4) does not count: it is gone for everyone.
4. **The original is another challenge the actor can see** (§4.3), and it is not
   trashed.
5. **The original's status** is `in_review`, `needs_improvement`, `meeting_scheduled`,
   `valid`, `solved` or `rejected` — not `awaiting_triage`, `withdrawn` or `duplicate`.
6. **The original is at least as visible as the duplicate:** the original is `org`, or
   both are `namespace` in the same namespace. Every other pair is refused, including
   every `people` original and a `namespace` original for a `people` duplicate.
7. **The note**, when given, is at most **500** characters after trimming; a blank note
   is stored as none.

Because an original can never be a duplicate (rule 5) and marking re-points every
challenge that points to the duplicate (§42.4), no chain and no cycle can form.

**The mark dialog.** The detail page shows **Mark as duplicate** beside the status
control, rendered from `canMarkDuplicate`. It opens a dialog:

- The heading *"Mark CH-30 as a duplicate"*.
- **Original** — a search field over **eligible originals only** (rules 4–6, for this
  duplicate and this actor), matching a number (`CH-12` or `12`) or title words, at
  most **10** results, each with its number, title, status pill and namespace. Before
  anything is typed it lists up to **5** eligible originals under *"Similar
  challenges"* — the §6.1 ranking run on the duplicate's own title and description.
  No author is shown, so nothing needs masking.
- **Note** — optional: *"Why is this a duplicate? (optional)"*, with the hint *"Shown
  on this challenge and in the author's notification. Your name isn't."* and a live
  count to 500.
- **What happens** — once an original is picked, the preview read (§42.9) fills a short
  list: *"CH-30 closes, and so do its comments."* · *"3 followers will follow CH-12
  instead."* · *"2 people's marks and the author's estimate will count toward CH-12's
  reach."* · *"The author is told where the discussion continues."* · *"1 challenge
  marked as a duplicate of CH-30 will point to CH-12."* · *"The outside submitter is
  told their submission joins an existing challenge."* A line with nothing to report is
  left out. A pick the preview refuses shows the refusal inline and disables the
  button.
- **Mark as duplicate** (primary) and **Cancel**. The primary button locks while the
  request is in flight (§6.4). On success the dialog closes, the page re-reads the
  challenge and the toast reads *"CH-30 marked as a duplicate of CH-12."*

**From the triage notes.** Each *possible duplicate* in the §22.11 notes panel carries
a small **Mark as duplicate of this** action for a viewer with `canMarkDuplicate`. It
opens the same dialog with that original picked, so the preview runs at once and any
refusal shows there.

**Nowhere else.** No row action or bulk mark in the triage queue (§14.1), and no MCP
tool (§25.6).

### §42.4 What a mark does

In **one transaction**, with the duplicate, the original and every challenge pointing to
the duplicate locked `FOR UPDATE` in id order, after §42.3 is checked again:

1. **The close.** The duplicate's status becomes `duplicate`, `status_changed_at` is
   bumped, and `duplicate_of_id` and `duplicate_note` are set. A Home pin is cleared
   with `challenge.unfeatured` (`trigger: "status_changed"`, §13.2).
2. **Re-pointing.** Every challenge whose `duplicate_of_id` is the duplicate is
   re-pointed to the original, each with its own audit row (§42.9). Nothing else about
   them changes — their remaining follows, their marks and their notes stay — and
   nobody is notified. Their outside submitters' outcome now follows the new original
   (§42.6).
3. **Follows move.** For every follow of the duplicate challenge whose follower can see
   the original (§4.3, at that moment), a follow of the original is inserted unless one
   exists, and the follow of the duplicate is deleted. A follower who cannot see the
   original keeps their follow of the duplicate. Nobody who was not following is added,
   so an author or assignee who had unfollowed stays unfollowed. Follows of the
   duplicate's solutions are untouched.
4. **Marks are copied** — only while the original takes marks (§41.3 rule 3); a
   `solved` or `rejected` original keeps its reach as history and gets none. Every
   current mark on the duplicate whose maker can see the original, is not an author of
   it, and has no mark row of their own on it (current or removed) becomes a mark on the
   original with the same headcount. The marks on the duplicate stay as they are.
5. **The authors' mark.** Under the same conditions, and only on a duplicate that is
   neither anonymous nor external: one mark on the original by the duplicate's **first
   author** (the §39.7 order), with the duplicate's `affected_estimate` as its
   headcount, or **1** when the estimate is empty. It speaks for the team, as the
   estimate does.
6. **Event 25** (§42.6) and the outside submitter's mail (§42.6) are written after
   commit, from the follower set as it was **before** step 3.
7. **Audit** (§42.9).

Copied marks and the authors' mark write no event 24, no auto-follow and no
`affected.*` audit row; the mark's own audit row counts them. A later change or removal
by their owner is an ordinary §41.3 action. Nothing is copied from the duplicate's
likes, hypes, comments, attachments, topics, invitations or access list.

A mark that loses a race — the duplicate or the original changed status, or the
original was itself marked a duplicate — fails its re-check and is refused with the
matching message. Nothing is half-applied.

### §42.5 What people see

**The duplicate's detail page**, for a viewer who can see the original:

- a banner under the header: *"Closed as a duplicate of CH-12 — <title>"*, the number
  and title linking to the original; under it the note, when there is one, as a muted
  quotation; and for the duplicate's authors only, *"Think this is a mistake? Say so on
  CH-12, or ask an admin to reopen this challenge."*;
- in place of the comment composer and every **Reply** action, on the challenge and on
  its solutions: *"Comments are closed. The discussion continues on CH-12."*

For a viewer who **cannot** see the original, and whenever the link is null (§42.7),
the banner reads *"Closed as a duplicate."* with no number, title or note (the note may
name the original), the authors' line reads *"Ask an admin if you think this is a
mistake."*, and the comments notice reads *"Comments are closed on this challenge."*

**The original's detail page** carries a muted line under the header meta: *"Also
raised as CH-30, CH-31"*, each number linking to that duplicate with its title as the
tooltip — only the duplicates the viewer can see, lowest number first, all of them. It
is absent when the viewer can see none.

**Lists.**
- **Gallery (§13.1).** Duplicates belong to the **Completed** tab, beside `solved` and
  `rejected`, and to **Mine**; the status filter offers *Duplicate*. A duplicate's card
  shows the *Duplicate* pill and, for a viewer who can see the original, a muted line
  *"Duplicate of CH-12"*; the list view renders the same line under the title (the
  card-badges rule).
- **Search (§13.4)** finds duplicates, with their pill, so a search lands on the
  redirect.
- **Left out:** the §6.1 similarity check (and with it the §41.5 banner and §22.12),
  the §22.11 candidate titles, the §13.2 challenge KPI tiles (a duplicate is in none of
  the four), the Home featured and hyped sections (it is closed), and the
  implementation board (§46.2), which a mark can reach only for an `implemented`
  solution under a challenge an admin has moved back to `valid`, since neither a
  `solved` challenge nor one with an open solution can be marked (§42.3). On the §13.3
  leaderboard a duplicate counts exactly as a rejected challenge does: not among
  *challenges submitted*, and its likes not among *likes received*.
- **Triage queue (§14.1).** The status filter offers *Duplicate*. The CSV export gains
  a **Duplicate of** column after **Reach**: the original's number when the exporter
  can see it, otherwise empty.

**Anonymity (invariant 3).** Nothing here names an author: the banner, the card line,
the *Also raised as* line, the dialog and event 25 carry numbers and titles only. An
anonymous duplicate gets no authors' mark (§42.4 step 5), because a public mark would
name its author.

### §42.6 Notifications — event 25 and the outside submitter

**Event 25, "Closed as a duplicate"** — a new row of the §12.1 matrix. A mark writes it
**instead of** events 3 and 4.

- **Recipients:** (a) the duplicate's **authors** — every member of its team (§39.8),
  none on an external challenge; (b) its **assignee** and its **followers** as they
  were before the move. Never the marker. Deduplicated, with the author route winning;
  the §12.1 drops apply (outside the duplicate's visibility, deactivated, erased).
- **Class.** For the authors it is **actionable**: immediate, never digested and not
  mutable, like event 4. For the assignee and followers it is **follower-type**: held
  for a digest, like event 3, and — for followers, never the assignee, whose duty it is,
  as for event 3 — gated by *Status changes on items I follow*.
- **Rendering, per recipient.** A recipient who can see the original reads *"CH-30 was
  closed as a duplicate of CH-12 — the discussion continues there"* (an author: *"Your
  challenge CH-30 was closed …"*), linking to the original; the e-mail body adds both
  titles, the note when there is one, and *"You now follow CH-12."* when their follow
  moved. Anyone else reads *"CH-30 was closed as a duplicate"*, linking to CH-30, with
  no original and no note.
- **The inbox row** is about the duplicate (its `challenge_id`, for the §12.1 read-time
  gate) and stores the original's number only. The inbox resolves the original's title
  and link as it renders, through the same visibility check, and falls back to the
  second form once the reader can no longer see the original. A digest renders the same
  way at its send time. One row per mark, never coalesced.
- **E-mail subject:** *"Your challenge CH-30 was closed as a duplicate"* for an author,
  *"CH-30 was closed as a duplicate"* otherwise. The digest line reads *"Closed as a
  duplicate of CH-12"*, or *"Closed as a duplicate"*.
- **Not written** for a re-pointed chain (§42.4 step 2) or for copied marks, and never
  to the original's authors or followers.

**The outside submitter (§24.7)** of a duplicate accepted from the public form:

- **The merge mail.** On the mark, unless the original is already `solved` or
  `rejected`: *"Your submission joins an existing challenge"* — the title as submitted,
  and that the team found the same problem had already been raised, so it will be taken
  forward there and they will hear how it ends. No link, number or name, like every
  submitter mail. **At most once per submission** (`merge_mailed_at`).
- **The outcome follows the original.** While the challenge is a duplicate, its
  submission's single outcome mail (§24.7) goes when the **original** first reaches
  `solved` (*"Your submission has been solved"*) or `rejected` (*"An update on your
  submission"*), and the 90-day erasure clock (§24.8) starts then. If the original is
  already `solved` or `rejected` at the mark, that outcome mail goes at once, in place
  of the merge mail. A **withdrawn** original counts as closed without a solution, so its
  duplicates' submitters get *"An update on your submission"*. A **deleted** original
  sends nothing but starts the clock (§42.7).
- The original's transition writes these outcome rows in its own transaction, for every
  duplicate pointing to it whose submission has no outcome yet.

### §42.7 Undo, deletion and the original's later life

- **Undo.** A namespace or platform admin moves the duplicate out with the free-set
  dropdown (§7.2), to any status but `duplicate`. The transition clears
  `duplicate_of_id` and `duplicate_note`, fires event 3 like any override, and reopens
  whatever the new status opens — comments, likes, hypes, marks. Moved follows and
  copied marks stay where they are (decision 15). To change the original, an admin
  moves the challenge out and marks it again. The outside submitter's outcome follows
  the challenge itself again; a merge mail already sent is not sent again.
- **The original is trashed (§10.4).** It drops out for everyone, so its duplicates
  show the *"Closed as a duplicate."* form until a restore brings it back. Nothing is
  rewritten.
- **The original is deleted (§10.3).** The link becomes null (`ON DELETE SET NULL`).
  The duplicates stay `duplicate`, in the *"Closed as a duplicate."* form, until an
  admin moves one out. The **Delete permanently** dialog adds *"N challenges are marked
  as duplicates of this one. They stay closed and lose their link."*, and the
  `challenge.deleted` audit row lists their numbers as `duplicatesUnlinked`. Nobody is
  notified (§12.1); each of their outside submissions without an outcome gets its
  `contact_erase_due_at` set, with no mail.
- **The original is withdrawn (§10.1).** Allowed, as always. Its duplicates' pointers go
  dark for everyone but its authors and admins, who still see its *Also raised as* line
  and may reopen a duplicate whose problem is still live. Outside submitters: §42.6.
- **The original changes visibility, status or namespace,** or a viewer loses access:
  nothing is rewritten; the per-viewer filter does the rest (decision 6).
- **The original is itself marked a duplicate:** §42.4 step 2.

### §42.8 Agents (MCP)

- `get_challenge` gains **`duplicateOf`** (`{ number, title, url }`, or null when the
  caller cannot see the original or the link is null), **`duplicateNote`** (only beside
  a non-null `duplicateOf`) and **`duplicates`** (`[{ number, title, url }]`, the ones
  the caller can see).
- `post_comment` on a duplicate, or on one of its solutions, returns the API's refusal.
- `find_similar_challenges` leaves duplicates out (§6.1); `search_challenges` accepts
  `duplicate` as a status; `get_reference_data` lists it among the statuses.
- `list_my_notifications` renders event 25 with the original only when every signed-in
  person could see it (organization-wide, past triage, not withdrawn) — the agent's view
  has no role set to judge by — and in the second form otherwise.
- No tool marks a duplicate (§25.6), so there are still 15 tools.

### §42.9 Data model, API, audit, tests

- **Migration 0060** (`0060_duplicates.sql`):
  - the `challenges.status` check gains `duplicate`;
  - **`challenges.duplicate_of_id`** (uuid, nullable, FK `challenges` **`ON DELETE SET
    NULL`**) and **`challenges.duplicate_note`** (text, nullable, ≤ 500), each checked
    to be null unless `status = 'duplicate'`, with `duplicate_of_id <> id`; a partial
    index on `duplicate_of_id WHERE duplicate_of_id IS NOT NULL` serves the *Also raised
    as* line, the re-pointing, the outcome fan-out and the delete warning;
  - **`public_submissions.merge_mailed_at`** (timestamptz, nullable);
  - `notifications.type` gains **`closed_as_duplicate`** (payload: the duplicate as its
    target, `number`, `originalNumber` or null, `noteIncluded`).

  No new grant: a mark is UPDATEs on `challenges`, INSERT and DELETE on `follows` and
  INSERT on `challenge_affected`, all already held. `@innobox/shared` gains the status
  (in `challenges`) and, client-safe at `@innobox/shared/duplicates`, the eligibility
  rules, the visibility-pair test, the note validator and every string of §42.
- **API (§16).**
  - `POST /api/challenges/:number/duplicate { original, note? }` — session, `mutation`
    bucket, `Origin`-checked. Order of checks: **404** for a malformed number or a
    duplicate the caller cannot see; the shared **409** when it is trashed; **403** for
    an actor rule 1 does not admit (the committee bar with its own message, §7.2);
    **409** *"This challenge can't be marked as a duplicate in its current status."*;
    **409** *"Close this challenge's open solutions first."*; then **422** for the
    original — *"There is no challenge CH-n that you can see."* (missing, invisible and
    trashed alike), *"A challenge can't be a duplicate of itself."*, *"CH-n can't be the
    original while it is awaiting triage or withdrawn."*, *"CH-n is itself a duplicate
    of CH-m. Choose CH-m."* (or *"CH-n is itself closed as a duplicate."* when the caller
    cannot see CH-m), *"Everyone who can see CH-30 must be able to see the original.
    Choose an organization-wide challenge, or a namespace-only one in the same
    namespace."* — and **422** *"Keep the note to 500 characters or fewer."* Success
    **200** with the refreshed detail payload.
  - `GET /api/challenges/:number/duplicate/candidates?q=` — the dialog's search: up to
    10 eligible originals matching `q`, or up to 5 similar ones when `q` is empty —
    `{ similar, candidates: [{ number, title, status, namespace }] }`. The duplicate-side
    refusals as above (404, 409 trashed, 403, 409); it shares the search rate limit (§2.4).
  - `GET /api/challenges/:number/duplicate/preview?original=` — a dry run of §42.3 and
    §42.4 that writes nothing: `{ ok: true, original, followersToMove, marksToCopy,
    authorsMark, repointed, outsideSubmitter, hasAuthors }`, or `{ ok: false, message }`
    with the refusal text above. The same access as the candidates.
  - `PATCH /api/challenges/:number` refuses `status: "duplicate"` (**422**) and clears
    the link on any transition out; the §14.1 bulk status set refuses it as a target
    (**400**).
  - A comment or reply on a duplicate or on one of its solutions: **409** *"This
    challenge was closed as a duplicate, so it takes no new comments."* Edits and
    deletes inside the owner's 15-minute window, and moderator deletes, still work
    (§10.2).
  - The detail payload carries `canMarkDuplicate`, `duplicateOf: { number, title } |
    null` and `duplicateNote` (per §42.5), `duplicates: [{ number, title }]` and
    `commentsClosed`. Gallery, list, search and triage rows carry `duplicateOf: { number,
    title } | null` per viewer, and the triage export its **Duplicate of** column.
- **Audit (§15).**
  - The mark is a **`challenge.status_changed`** row: `before: { status }`, `after: {
    status: "duplicate", duplicateOf: <number>, withNote }`, `override` per §42.3,
    `trigger: "marked_duplicate"`, and the counts `followersMoved`, `marksCopied`,
    `authorsMark` and `repointed: [numbers]`. **No row carries the note.**
  - Each re-pointed challenge writes **`challenge.duplicate_repointed`** (`before: {
    duplicateOf }`, `after: { duplicateOf }`, `trigger: "chain"`), with the marker as
    actor.
  - A transition out of `duplicate` is an ordinary `status_changed` row whose `before`
    also carries `duplicateOf`.
  - `challenge.deleted` gains `duplicatesUnlinked: [numbers]` (§42.7).
  - Event 25, the follow moves, the copied marks and the submitter mails are not
    audited beyond the counts above.
- **Tests.**
  - *Unit:* the arrows and `canMarkDuplicate` for every actor and status, the committee
    bar included; the visibility-pair test over all nine pairs; the original-status
    rule; the note validator; event 25's class per route and both renderings; the
    outside submitter's mail choice (merge, immediate outcome, withdrawn, deleted); the
    banner and card-line copy for both kinds of viewer.
  - *Integration:* a mark moves exactly the followers who can see the original and
    keeps the rest; copies marks with every skip (an existing row, an author of the
    original, no sight, a closed original) and adds the authors' mark except on
    anonymous and external duplicates; re-points a chain in the same transaction;
    writes one event 25 per recipient with the right class, none to the marker or the
    original's side, with the preference and the digest applying to the follower route
    only; refuses every §42.3 case with its status and message; refuses `duplicate` on
    `PATCH` and in bulk; refuses a comment or reply on the duplicate and its solutions;
    leaves duplicates out of the similarity check, the triage candidates, the KPI tiles
    and the leaderboard; returns the link, the note and the *Also raised as* list only
    to viewers who can see the other side; an override out clears the link and reopens
    comments; a deleted original nulls the link, audits `duplicatesUnlinked` and starts
    the submitter's clock; a withdrawn original sends the closed mail; an original's
    first `solved` sends its duplicates' outcome mails once; two concurrent marks
    crossing the same pair leave no chain; `get_challenge` carries the three fields.
  - *E2e:* a namespace admin opens a challenge in `in_review`, picks a similar
    challenge in **Mark as duplicate**, reads the preview and confirms; the duplicate
    shows the banner and the closed-comments notice, the original shows *Also raised
    as*, a follower of the duplicate now follows the original, and the duplicate's
    author's bell shows *"Your challenge CH-… was closed as a duplicate of CH-…"*.

---

## §43 Mentions

The author of a solution often wants a particular colleague to read it — the owner of
the system it touches, someone who tried it before, the person whose budget it needs. A
**mention** does that from the text: typing **`@`** in either text box of the solution
form opens a list of the colleagues who can see the challenge, and picking one puts
their name in the text. Each mentioned person is told once — by e-mail and in-app — at
the first moment the solution is visible to them, and readers see the name as a link to
that person. A mention is a pointer between people and nothing more: it widens no
visibility, follows nothing, earns nothing and decides nothing about review.

"Tagging" already means topics (§34.3), so this feature is a *mention* everywhere — in
this document, in the code and in the interface.

### §43.1 Decisions

| # | Decision | Why |
|---|---|---|
| 1 | **A solution's two text fields** — the description and *Cost vs. benefits*. Not challenge descriptions or invitation notes. Comments have mentions of their own, with simpler rules (§44). | Where it was asked for. Each further surface needs its own noise and visibility rules; comments got theirs in §44. |
| 2 | **A person is told at the first moment they can see the solution** — at the save for those who can already see a `proposed` solution, and for everyone else when it is first open to all who can see the challenge. | A `proposed` solution is hidden from most people (§4.3). A notice about something its reader cannot open would reveal a hidden solution and break the §12.1 visibility drop. |
| 3 | **A closed solution tells nobody.** While it is `rejected`, `not_selected` or `withdrawn`, pending mentions wait; they go out only if an admin reopens it. | Telling a colleague they were named in a solution that was turned down or taken back is noise for them and no favour to its author. |
| 4 | **Only people who can already see the challenge can be mentioned.** A mention never widens visibility. | Widening stays with the namespace and platform admins (§4.3), as for co-authors (§39.2) and invitations (§40 decision 2). |
| 5 | **The text stores a reference to the person, not their name;** the API writes the current name in on every read. | A rename follows; an erased person reads *Deleted User* with no rewrite of anyone's text; and an AI task can be given a placeholder, since no person's name may reach the provider (§22.7). |
| 6 | **Allowed on an anonymous solution; the notice then names no sender.** The form warns that mentions can hint at the author. | Refusing would protect little: the author could type the same name as plain text. What must not happen is a notice that says who wrote an anonymous solution (invariant 3). |
| 7 | **Told once per person per solution, ever.** A mention added in an edit notifies like one made on the form; removing it before its notice cancels it; removing it afterwards, or adding it again, sends nothing. | An edit must not become a way to nudge the same person repeatedly. |
| 8 | **E-mail and in-app (event 26), immediate, never in a digest; a profile toggle mutes it.** | A personal pointer is worth a prompt notice, but since anyone who can see a challenge may mention you, a person must be able to switch them off — the same reasoning as for invitations (§40 decision 6). |
| 9 | **At most 10 people per solution, and at most 30 newly mentioned people per author per UTC day.** Fixed in code. | Room for a real list of stakeholders; not enough to mass-mail the organization. |
| 10 | **Nothing but the notice.** No auto-follow, no access, no credit, no points or badge, no list of where a person is mentioned. | A mention must not be a way to subscribe someone to updates they did not ask for, and a list would be one more per-viewer surface to filter (invariant 2). |
| 11 | **The author's own team is never notified by a mention.** | A co-author can already see and edit the solution and was told when they joined (event 21). |
| 12 | **The author is told nothing about a mention's fate** — no *told*, *pending* or *muted* state anywhere. | A state would reveal a colleague's preference, or that they lost access to the challenge (§40.4 reasons the same way). |
| 13 | **A plain text box, with a *Mentioned* row of chips under it.** No rich text and no highlighting inside the box. | The text boxes keep their paste, file-drop, accessibility and drafting-aid behaviour, and the row is the certain record of who will be told. |
| 14 | **Not found by a mentioned person's name in search.** | The stored text holds no name (decision 5), and a search by name would be the list decision 10 rules out. |
| 15 | **No new mentions through MCP.** Still 15 tools. | MCP has no people lookup (§39 decision 13). An agent's edit keeps the mentions whose text it leaves alone. |
| 16 | **No platform switch.** | A core way of working together, like co-authors and invitations; the caps and the mute handle the noise. |

### §43.2 Display text, stored text and binding

- **Display text** is the text as people read and write it: a mention is **`@`** followed
  by the person's display name — *"@Ana Petrova"*.
- **Stored text** is what `solutions.description` and `solutions.cost_vs_benefits` hold:
  the display text with each mention replaced by a **mention token** — the character
  U+E000, the person's user id, and the character U+E001. The API removes both
  characters from every submitted text before anything else, so nothing a person types
  or pastes can be read back as a mention.
- **One serializer.** Everything that leaves the server — the detail payload, the edit
  form, search hits, triage rows, MCP tool results — carries **display text**, with each
  token written as `@` and the person's **current** display name, or *"@Deleted User"*
  for an erased person (§3). No response ever carries a token. The two exceptions write
  something else in the token's place, never a name: an AI task (§43.9) and an audit
  payload (§43.11).
- **Binding** turns submitted display text into stored text. It takes the text and a
  list of people, each with the name to look for, and replaces every occurrence of
  `@<name>` that:
  - begins at the start of the text or right after a character that is neither a letter
    nor a digit — so *"me@Ana Petrova"* binds nothing; and
  - ends at the end of the text or right before a character that is neither a letter
    nor a digit — so *"@Ana Petrovas"* binds nothing.

  The comparison is exact, case included. Longer names bind first, so *"@Ana Petrova"*
  never takes the start of *"@Ana Petrova-Ilieva"* when both are listed. When two listed
  people share a name, its occurrences bind to them in turn — the first to the person
  listed first, the second to the next, and any further ones to the last. A listed
  person whose name occurs nowhere is ignored. Binding is a pure function in
  `@innobox/shared/mentions`, shared by the server and the form, so the *Mentioned* row
  (§43.3) shows exactly the people a save will bind.
- **Who is on the list.**
  - **The web forms** send `mentions: [{ userId, name }]` — the people on the
    *Mentioned* row, each with the name as it stands in the text. The name only finds
    the text: what is stored is the id, and what is shown later is that person's own
    name.
  - **A save that sends no `mentions`** — an agent's `edit_solution` (§43.9) — binds
    the solution's current mentions (the people its stored text names) by their current
    display names, and nobody else.
    A create that sends none has no mentions.
- **The length limits** (§5) are checked on the display text as submitted — what the
  author typed. A text that a colleague's rename has since pushed over the limit is
  still shown in full, and is shortened by its author at the next edit.
- **An erased person's mention** arrives in the edit form as the plain text *"@Deleted
  User"*. It is on no list, so the next save stores it as ordinary text.

### §43.3 Writing a mention — the composer

On the propose form (§6.2) and the solution edit form (§10.1), in both text boxes. The
propose form's description box says so in its placeholder: *"Describe your solution —
type @ to mention a colleague"*.

- **Opening the list.** Typing `@` at the start of the text or after a character that
  is neither a letter nor a digit, followed by at least **2** characters with no line
  break, opens the **mention list** for the text between the `@` and the caret (at most
  40 characters, spaces included, so *"@Ana Pe"* works). It searches
  `GET /api/users?q=&canSee=<CH-n>` — the §39.2 picker of the people who can see the
  challenge, unchanged — after a 200 ms pause in typing. The list closes when the
  search finds nobody, on **Escape**, on a line break, when the caret leaves the query
  and when the box loses focus. Closing never changes the text: an `@` that picks nobody
  stays an ordinary character.
- **The list** shows up to 8 people as the §7.3 result rows (bubble, name, dimmed
  e-mail). It is anchored to the bottom-left corner of the text box — not to the caret
  — at most 320 px wide, and spans the box's width on a phone. When it does not fit
  under the box and there is more room above — the new-comment box is the last thing on
  a challenge's page (§44.2) — it opens above the box instead, and on either side its
  rows scroll inside it rather than run off the screen. It uses the shared
  popover treatment (§2.2), and its bubbles open no hover card (§13.8). **↑** and **↓**
  move through it, **Enter** or **Tab** picks the highlighted person, and a click or
  tap picks a row; while the list is open, Enter does not break the line. The text box
  is a `combobox` carrying `aria-autocomplete="list"`, `aria-controls`, `aria-expanded`
  and `aria-activedescendant`, and the list is a `listbox` of `option`s.
- **Picking** replaces the `@` and the query with `@`, the person's display name and a
  space, leaves the caret after it, and remembers the person as **picked** for this
  form. The caller is never offered (§39.2). People already mentioned and members of the
  solution's team are offered like anyone else.
- **The *Mentioned* row** sits directly under the two text boxes and is shown while it
  has at least one chip. Each chip is a small bubble, the name and a
  **✕**, with the look of the §4.3 access-list tags. A person has a chip exactly while
  they are picked **and** binding (§43.2) finds their name in either box — so changing
  or deleting the inserted name drops the chip, and typing it back restores it. **✕**
  un-picks the person: the chip goes and the name stays in the text as ordinary words.
  The edit form starts with the solution's current mentions picked.
- **Under the row**, one muted line:
  - on the propose form, and on an edit while the solution is `proposed` — *"They'll be
    told once they can see this solution — for most, after a reviewer picks it up."*;
  - on an edit while it is open to everyone (§43.4) — *"They'll be told when you
    save."*

  The row shows nothing about what became of a mention (decision 12): a person already
  told, one still waiting and one who has muted mentions look the same.
- **With *Submit anonymously* ticked** and at least one chip, a second line reads
  *"Mentions are part of the text everyone can read, and may hint at who wrote this.
  The people you mention aren't told who mentioned them."* Nothing is disabled.
- **At a cap** (§43.5) the mention list does not open, and the line under the row — shown
  then even with no chip — reads *"A solution can mention at most 10 people."* or
  *"You've mentioned 30 people today. You can mention more tomorrow."*
- **The submission lock** (§6.4) covers the row and closes the list.

### §43.4 What a save writes, and when people are told

**The rows.** `solution_mentions` (§43.10) holds one row per person and solution: who
mentioned them, when, and `settled_at`. A mention is **pending** while `settled_at` is
null and **settled** once it is stamped. A settled mention never notifies again.

In the transaction of a create or an edit, after binding:

- a person with a token in the stored text and **no row** gets one, with the saver as
  `mentioned_by` — after the eligibility and cap checks of §43.5;
- a **pending** row whose person no longer has a token is **deleted**: the mention is
  cancelled, and its place under the daily cap is free again;
- a **settled** row is never deleted or changed by a save. It stays as the marker that
  this person has had their one notice for this solution, whether or not the text still
  mentions them.

**The check** settles pending mentions. It runs after:

- a **create or edit** that leaves at least one pending mention; and
- **every status change** of the solution, by any path — an enforced transition, an
  admin override, the author's resubmit, the §8.3 auto-close.

What it does depends on the solution's status at that moment:

| The solution is | The check |
|---|---|
| **open to everyone** who can see the challenge — any status but `proposed`, `rejected`, `not_selected` and `withdrawn` | settles **every** pending mention |
| **`proposed`** | settles only the pending people who can already see it under §4.3 — its reviewers, the challenge's assignee and innovation board members (§45.3), and its own team, who are settled silently (below); the others wait |
| **closed** — `rejected`, `not_selected` or `withdrawn` | settles nobody (decision 3) |

So a mention made on the propose form reaches a reviewer at once and everyone else when
a reviewer first takes the solution out of `proposed`; a mention added while the
solution is `needs_improvement` reaches its person when the edit is saved; and a
solution rejected or withdrawn straight from `proposed` tells nobody unless an admin
override later reopens it. A solution in the trash takes no save and no status change
(§10.4), so nothing is settled there, and a restore sends nothing.

**Settling one mention** stamps `settled_at` in the triggering transaction (`… WHERE
settled_at IS NULL`, which is what keeps the notice to one per person per solution) and
then, after commit, writes event 26 (§43.6) — **unless**, at that moment, the person:

- is a member of the solution's team (decision 11);
- cannot see the solution under the full §4.3 predicate — they left the namespace, came
  off a `people` access list, or the challenge itself is hidden or in the trash;
- is deactivated or erased (§12.1); or
- has *Mentions* switched off (§43.6).

Such a mention is **settled silently**: stamped, with no inbox row and no e-mail, and
never revisited. Nobody is told that it was (decision 12).

**Nothing else.** A mention follows nothing for anyone, adds nobody to a `people` access
list, bumps neither `updated_at` nor `edited_at` beyond what the save itself does, and
writes no points.

### §43.5 Who can be mentioned, and how many

**Eligibility** is checked for each person a save would give a **new** row — all of:

- **active** and not erased, with a display name that is not empty;
- **not the saver**;
- able to **see the challenge** under the full §4.3 predicate (the `canSee` rule of
  §39.2).

Anyone else — an unknown id included — refuses the whole save with the same **422**,
*"This person can't be mentioned in this solution."*, so the API reveals no more than
the list already shows. People who already have a row are not checked again: a mention
of someone who has since been deactivated or lost access stays in the text, and an edit
that keeps it is not refused.

**The caps** (decision 9), fixed in `@innobox/shared/mentions` as
`MENTIONS_PER_SOLUTION = 10` and `MENTIONS_PER_DAY = 30`:

- **per solution** — after a save, a solution has at most **10** rows: the people its
  text mentions, plus anyone already settled and since taken out of it. Over that, the
  save is refused (**409**, *"A solution can mention at most 10 people."*);
- **per day** — at most **30** rows with one person as `mentioned_by` are created per
  UTC day, across all solutions **and all comments** — one budget for `solution_mentions`
  and `comment_mentions` together (§44.5). Nothing is scheduled: the count is taken from the
  rows' `created_at`. Over that, the save is refused (**409**, *"You've mentioned 30
  people today. You can mention more tomorrow."*).

The cap checks and the inserts run in one transaction under a transaction-scoped
advisory lock per saver (as §40.2), so two concurrent saves can never both take the
last place. A refused save writes nothing — not the text, not the rows.

### §43.6 Notifications — event 26

**Event 26 — "Mentioned in a solution."** A new row of the §12.1 matrix.

- **Recipient:** the mentioned person only — never the solution's team, the challenge's
  authors, followers, admins or the assignee as such.
- **When:** after commit of the transaction that settled the mention (§43.4). At most
  one per person per solution, by construction. **Never coalesced.**
- **The sender** is the person in `mentioned_by` — the team member whose save added the
  mention — and is the event's actor, whoever moved the solution. The notice names them
  **only while the solution is not anonymous**; for an anonymous solution, and for a
  sender who has since been erased, it names nobody. A solution that was anonymous when
  the mention was written and has been self-revealed by the time it is settled is an
  ordinary named solution, and its notice names the sender.
- **In-app:** *"Ana Petrova mentioned you in SOL-34 on CH-412 Reduce invoice matching
  time"*, or without a sender *"You were mentioned in SOL-34 on CH-412 Reduce invoice
  matching time"*; linked to `/challenges/412#SOL-34`.
- **E-mail:** subject *"Ana Petrova mentioned you in SOL-34"* / *"You were mentioned in
  SOL-34"*; the body carries the solution's number, the challenge's number, title and
  namespace, the sender's name when there is one, and the link. It **never quotes the
  solution's text**. The §12.1 content-safety rules apply.
- **Actionable:** always immediate, never held for a digest; the e-mail switch applies.
- **The preference** — *Mentions* (`notify_mentions`, default on), a pill switch on
  the own profile after *Invitations to propose a solution* (§13.5). It covers
  mentions in comments too (event 27, §44.6); it was labelled *Mentions in solutions*
  before §44, and each person's choice carries over.
  Row-level and applied when the mention is settled: off settles it silently (§43.4).
  With events 22 and 27 it is one of the three actionable events a person can mute, for
  the same reason: anyone who can see a challenge may send one. Silent (not audited) and
  forward-only — switching it back on brings back nothing already settled.
- **Read.** Opening the challenge's detail page marks the viewer's event-26 rows about
  its solutions read, as for events 6, 16, 18 and 22. The §12.1 read-time gate hides a
  row whose challenge the recipient can no longer see, and the trash filter one whose
  solution is in the trash.
- **No channel webhook** (§12.4 is unchanged).

### §43.7 Reading a mention

- **On the detail page** (§13.1) each mention in a solution's description and cost vs
  benefits is the person's name, `@` included, as an inline link in `--accent-2` to
  their profile. Hovering, focusing or pressing and holding it opens the §13.8 directory
  card — the one trigger of that card that is a name rather than a bubble. A
  **deactivated** person's mention is `--muted` and still links; an **erased** person's
  reads *"@Deleted User"* in `--muted`, with no link and no card. The text around it
  stays plain text with its line breaks (§5).
- **Everywhere else** solution text appears — a search hit, a triage row, the *Closed
  solutions* list, an MCP tool result — a mention is its display text, with no link.
- **Who sees it.** A mention is part of the solution's text and is seen exactly where
  and by whom that text is seen (invariant 2). It appears nowhere else: not on a card,
  a profile, the leaderboard, a webhook or any count.
- **Search (§13.4).** A token adds nothing to the search vector, so a solution is not
  found by a mentioned person's name (decision 14); the words around the mention match
  as before.

### §43.8 Visibility, anonymity and lifecycle

- **Invariant 2.** Only people who can see the challenge can be mentioned, a mention
  adds nobody to a `people` access list (contrast assignment, §7.3), and a notice is
  written only for someone who can see the solution at that moment. A mention does show
  its readers that the person can see the challenge — no more than a co-author's name
  on the same solution does (§39.6), and no more than the list already tells the
  author.
- **Invariant 3.** On an anonymous solution the notice names no sender (§43.6), and
  `mentioned_by` is never returned by any API. The mentions themselves are in the text,
  which the author chose to write; the form says so (§43.3). The challenge's author
  stays masked per §9 in every notice.
- **Self-reveal (§9)** sends nothing. Mentions settled after it name the sender.
- **Team changes (§39).** Whoever saves is the sender of the mentions that save adds.
  A member who is mentioned and later leaves the team is not told afterwards if their
  mention was already settled silently.
- **Closing and reopening.** A solution that leaves the open list keeps its mentions in
  the text and its pending rows. An override back to an open status is a status change,
  so the check runs and settles them (§43.4).
- **Trash (§10.4).** A trashed solution, or a solution under a trashed challenge, shows
  nothing and takes no save; its rows are kept and come back with a restore, which
  sends nothing.
- **Delete (§10.3).** The cascade removes the solution's `solution_mentions` rows and
  its event-26 inbox and unsent outbox rows.
- **Visibility narrowed.** A mentioned person who can no longer see the challenge keeps
  their name in the text, loses their event-26 row through the §12.1 read-time gate,
  and, if still pending, is settled silently at the next check.
- **Deactivation.** A deactivated person cannot be newly mentioned and receives nothing
  (§12.1); a mention of them stays, muted (§43.7).
- **Erasure (§3)** deletes the person's `solution_mentions` rows, nulls `mentioned_by`
  where they were the sender, and resets `notify_mentions` to its default. No solution
  text is rewritten: their tokens stay and read *"@Deleted User"* from then on.
- **Duplicates (§42), invitations (§40) and hype (§26)** are unaffected: a mention
  answers no invitation and is copied nowhere.
- **Public submissions (§24.6).** A solution on a challenge accepted from the public
  form takes mentions like any other.

### §43.9 The drafting aid and agents

- **Improve with AI (§22.10).** A person's name is never sent to the provider (§22.7).
  The solution form sends its picked people with the draft request; before the prompt
  is built, binding replaces each mention with a numbered placeholder — `@[1]`, `@[2]`,
  … — and the prompt tells the model to keep placeholders exactly as they are. In the
  returned text each known placeholder becomes the person's name again and any other is
  removed. A mention the model left out is simply no longer in the text, so its chip
  goes (§43.3); **Undo** restores the text and with it the chip. Names an author typed
  without picking anyone are ordinary text, as they are today.
- **Any AI task that reads stored solution text** receives *"@colleague"* in place of
  each token. No task does today; the rule is here so that one added later cannot
  resolve a token to a name.
- **Agents (MCP, §25.6).** The surface stays at **15** tools.
  - `get_solution`, and the solution summaries of `get_challenge`, carry display text;
    there is no `mentions` field.
  - `propose_solution` creates no mention: an `@` in its text is plain text.
  - `edit_solution` sends no list, so the solution's current mentions bind by their
    current names (§43.2): a mention whose text the agent left alone is kept, one whose
    text it changed or removed is dropped — cancelled if still pending — and nobody new
    is mentioned. The check after an agent's edit resolves no roles: on a `proposed`
    solution it settles only the solution's team and the challenge's assignee, and a
    mentioned reviewer or innovation board member is told when the solution leaves
    `proposed`.
  - Event 26 rows appear in `list_my_notifications` like any inbox row.

### §43.10 Data model (migration 0062)

- **`solution_mentions`** — solution_id (FK `solutions`, `ON DELETE CASCADE`), user_id
  (FK `users`), mentioned_by (nullable FK `users`; null once the sender is erased;
  check `<> user_id`), created_at (timestamptz, default `now()`), settled_at (nullable
  timestamptz). Primary key `(solution_id, user_id)`; an index on `(mentioned_by,
  created_at)` for the daily cap. Grants: SELECT and INSERT; UPDATE on `settled_at` and
  `mentioned_by` only; DELETE for a cancelled pending mention, the §10.3 cascade and
  the §3 erasure.
- **`users`** gains **`notify_mentions`** (boolean, not null, default true; existing
  users on).
- **`solutions.search_vector`** is regenerated from `description` and
  `cost_vs_benefits` with every mention token replaced by a space, so a token indexes
  nothing. `description` and `cost_vs_benefits` keep their types; from this migration
  on they hold stored text (§43.2). Existing rows contain no token and are untouched.
- **`notifications.type`** gains **`mentioned`** (payload: the solution as its
  `parentType` / `parentId` target, `challengeId`, `challengeNumber`, `solutionNumber`,
  `title`, `mentionerId` and `mentionerName` — both null when the notice names no
  sender — and the e-mail's `subject`); the §5 trigger sets `challenge_id` and
  `solution_id` from the target as for every row. No coalescing index.
- No column on `challenges`, and no points, badge or ledger reason.

### §43.11 API, audit, tests

- **API (§16).**
  - `POST /api/challenges/:number/solutions` and `PUT /api/solutions/:number` accept
    **`mentions: [{ userId, name }]`** (optional; at most 10 entries with distinct
    ids, `name` 1–200 characters). Their existing checks come first and are unchanged. Then: **400** for a
    malformed `mentions`; **422** for an ineligible person (the one §43.5 message);
    **409** for the per-solution cap and **409** for the daily cap (§43.5). A refusal
    writes nothing. On the `PUT`, an absent `mentions` binds the current mentions
    (§43.2) and `mentions: []` removes them all.
  - Every solution payload carries **display text** in `description` and
    `costVsBenefits`, and on the challenge detail also **`mentions: [{ field, start,
    length, user: { id, displayName, active } | null }]`** — where each mention sits in
    the display text of `field` (`"description"` or `"costVsBenefits"`), in UTF-16 code
    units, with `user` null for an erased person. An empty array when there are none.
  - The challenge detail payload carries, per viewer, **`mentionsLeftToday`**; a
    solution the viewer may edit carries **`mentionsLeft`** (its room under the
    per-solution cap), `null` otherwise.
  - `GET /api/users?q=&canSee=<CH-n>` is the mention list's search, unchanged (§39.2),
    under the existing `search` bucket (§2.4).
  - `POST /api/ai/draft` accepts the same `mentions` for a solution draft (§43.9).
  - `GET` and `PATCH /api/profile` carry the preference as **`mentions`**, beside the
    other §12.1 per-event toggles (`notificationPreferences.mentions` on the read).
- **Audit (§15).** No new action. `solution.created` gains `mentions: [userId]` when
  there are any; `solution.edited` gains `mentionsAdded` and `mentionsRemoved`. In an
  audit payload a token is written as `@[user:<id>]`, so the append-only log holds ids
  and never a mentioned person's name. The check, event 26 and the preference are not
  audited.
- **Tests.**
  - *Unit:* binding — the boundary rule on both sides, exact case, longest name first,
    two people with one name, a listed person whose name is absent, text that contains
    U+E000 or U+E001, and the round trip from stored text to display text and back; the
    serializer for a renamed, a deactivated and an erased person; the ranges in
    `mentions` for both fields, with characters outside the basic plane before a
    mention; the status table of §43.4; each reason for settling silently; the caps —
    the 10th person on a solution allowed and the 11th refused, a settled-and-removed
    person still counting, the 30th of a UTC day allowed and the 31st refused, the day
    boundary at 00:00:00 UTC; event 26's two renderings and its actionable,
    non-digestable class; the placeholder swap and restore, a placeholder the model
    dropped and one it invented; the audit form of a token.
  - *Integration:* a create with mentions writes the rows, stores tokens and returns
    display text with ranges; a reviewer mentioned on a `proposed` solution gets event
    26 at once and another person gets none until it moves to `in_review`, then exactly
    one; `proposed → rejected` settles nobody and a later override to `in_review`
    settles them; an edit in `needs_improvement` notifies a newly mentioned person on
    save; removing a pending mention deletes its row and frees the daily cap; removing
    and re-adding a settled one sends nothing; an ineligible id refuses the whole save
    and writes no text; a mention that already exists survives its person's
    deactivation and loss of access through a later edit; a `people` challenge's access
    list is unchanged; a co-author, a muted person, a deactivated one and one who lost
    sight of the challenge are settled silently; an anonymous solution's notice names
    nobody, in the inbox row, the payload and the e-mail, and names the sender after a
    self-reveal; event 26 is never held for a digest; opening the challenge reads the
    row; the read-time gate hides it after a narrowing; concurrent saves cannot exceed
    either cap; search does not find a solution by a mentioned name and still finds it
    by the words around it; erasure deletes the person's rows, nulls `mentioned_by` and
    turns the name into *"@Deleted User"* without touching the stored text; the §10.3
    cascade removes the rows; `edit_solution` keeps an untouched mention, drops a
    changed one and adds none; `propose_solution` creates none; no response and no
    prompt contains a token, and no prompt contains a mentioned person's name.
  - *E2e:* on a `valid` challenge, user A opens **Propose a solution**, types `@` and
    the start of user B's name, picks B from the list and sees B's chip in the
    *Mentioned* row; A submits; B's bell shows nothing yet; a reviewer moves the
    solution to `in_review`; B's bell shows *"… mentioned you in SOL-…"*, and the link
    opens the challenge at that solution, where B's name is a link that opens the
    directory card.

---

## §44 Comments: Markdown, links and mentions

A comment used to be one line of plain text. It is now a short piece of **Markdown**: it
keeps its line breaks, renders a chat-sized set of formatting, turns web addresses into
links that open in a new tab, and can **mention** a colleague who can read the thread.
The box it is written in has a *Markdown* and a *Preview* tab. All of this applies to
every comment thread — under a challenge and under each solution — and to every
comment, including those posted before it shipped.

### §44.1 Decisions

| # | Decision | Why |
|---|---|---|
| 1 | **Every comment thread** — under a challenge and under each solution; new comments, replies and edits. | One component, one API and one table (§10.2). Two behaviours for the same box would have to be explained to everyone who uses it. |
| 2 | **A chat-sized subset of Markdown:** bold, italic, strikethrough, inline code, code blocks, bullet and numbered lists, quotes and links. Headings, tables, images, rules and raw HTML are not Markdown here and stay as typed. | A comment is a remark in a narrow thread, not a document. An image would make every reader's browser call another host. |
| 3 | **A line break is a line break.** | That is what the plain-text thread showed, and what a person who presses Enter expects. |
| 4 | **Enter makes a new line; Ctrl+Enter (⌘+Enter) or the button posts.** | The same as every other multi-line box in the app. A list or a second paragraph types naturally, and half a comment is never posted by accident. |
| 5 | **Every comment renders as Markdown, old ones included.** No format marker on the row. | Comments were already being typed with `**bold**` and numbered lists. A marker would keep those as literal characters forever. |
| 6 | ***Markdown* and *Preview* tabs, no formatting toolbar.** | The toggle that was asked for. A row of buttons is more interface than a comment box warrants; one line under the box names the syntax. |
| 7 | **Web addresses become links that open in a new tab** — bare ones and labelled ones (`[text](address)`), `http` and `https` only. | Following a link must not lose the reader's place in the thread. A label can hide an address, but a comment always carries its author's real name (§9), a moderator can remove it (§10.2), and the browser shows the address on hover. |
| 8 | **Only people who can read the thread right now can be mentioned, and they are told at once.** Nothing waits. | A solution's text may be written before its readers can see it (§43 decision 2); a comment is written in a thread its readers can already open. On a `proposed` solution that is its team, its reviewers and the assignee — so no notice can reveal a hidden solution. |
| 9 | **A mentioned person gets the mention notice (event 27) instead of the ordinary comment notice (event 6) for that comment.** | One comment, one notice — the more specific of the two. |
| 10 | **One *Mentions* switch on the profile mutes both kinds** — in solutions (event 26) and in comments (event 27). | "Don't tell me when I'm mentioned" is one wish. Each person's existing choice carries over. |
| 11 | **At most 10 people per comment; the 30 a day are one budget shared with solution text.** Fixed in code. | The per-item number of §43 decision 9, and no second allowance to mass-notify with. |
| 12 | **Told once per person per comment.** A mention added in an edit notifies; removing one sends nothing and takes nothing back. | The notice goes out with the save, so there is nothing left to cancel; and an edit must not nudge the same person twice (§43 decision 7). |
| 13 | **The same *Mentioned* row of chips under the box.** | It is the certain record of who will be told (§43 decision 13): a name typed by hand reads the same in the text and notifies nobody. |
| 14 | **A long comment is shown in full.** | As before: a 5 000-character comment already wrapped to its full height. |
| 15 | **Nothing but the notice** — no follow, no access, no points, no list of where a person is mentioned — and **no new mentions through MCP**. | As §43 decisions 10 and 15. |
| 16 | **The mention e-mail never quotes the comment.** | No e-mail quotes a comment (§12.1). What a comment says stays behind the page's visibility check. |
| 17 | **No platform switch.** | As §43 decision 16. |

### §44.2 The comment box

One box, used for a new comment, a reply and an edit (§10.2), in place of the three
single-line fields.

- **The text box** is a plain multi-line text box, three lines tall, that grows with its
  text up to twelve lines and scrolls after that. It takes at most 5 000 characters
  (§10.2). Its placeholder is *"Add a comment…"* or *"Write a reply…"*; an edit opens
  with the comment's display text (§44.5).
- **Keys.** **Enter** makes a new line. **Ctrl+Enter** — **⌘+Enter** on a Mac — posts or
  saves, exactly as the button does. **Escape** closes a reply or an edit box, unless
  the mention list is open, which it closes first (§43.3).
- **Two tabs** above the box, **Markdown** (selected at first) and **Preview**, as a
  `tablist` of two `tab`s. *Preview* shows, in place of the text box, the comment
  exactly as the thread will show it (§44.3, §44.4), with its mentions as they will be
  bound (§44.5); with nothing typed it reads *"Nothing to preview."* Switching tabs
  changes nothing in the text, the button works from either tab, and after a post the
  box is back on *Markdown*.
- **A hint** under the box while *Markdown* is selected, muted:
  ``Markdown: **bold**, *italic*, lists, > quote, links · @ to mention a colleague``.
- **Mentions.** Typing `@` opens the §43.3 mention list — the same look, keys and
  roles — over the people who can read this thread (§44.5). The ***Mentioned* row**
  (§43.3) sits under the box while it has a chip, with the line *"They'll be told when
  you post."*, or *"They'll be told when you save."* in an edit. At a cap (§44.5) the
  list does not open and the line reads the cap's message.
- **The buttons** — **Post**, **Reply** or **Save**, with **Cancel** on a reply and an
  edit — sit under the box. The first is disabled while the text is empty after
  trimming and while a request is in flight. A refusal is shown under the box and
  keeps the text.
- **Unchanged:** the anonymous author's warning (§9), the closed notice on a duplicate
  (§42.5), the read-only thread of an item in the trash (§10.4), the 15-minute edit
  window and the rate limit (§10.2).
- **On a phone** the box spans the thread's width and the buttons wrap under it.

### §44.3 Markdown

**What renders.**

| Typed | Shown as |
|---|---|
| `**text**` or `__text__` | bold |
| `*text*` or `_text_` | italic |
| `~~text~~` | strikethrough |
| `` `text` `` | inline code |
| lines between two lines of ```` ``` ```` | a code block: monospace, its spaces and line breaks kept, scrolling sideways instead of wrapping. No syntax colouring; a language name after the opening line is ignored |
| lines starting `- ` or `* ` | a bullet list |
| lines starting `1. `, `2. ` … | a numbered list, starting at its first number |
| lines starting `> ` | a quote |
| `[text](address)`, or a bare address | a link (§44.4) |
| `\*` — a backslash before a Markdown character | that character, not formatting |

Lists and quotes may nest and may hold the inline formatting.

**What does not.** Headings (`# …`), tables, images, horizontal rules, task lists,
footnotes, indented code and raw HTML are not Markdown here. They are shown as typed,
character for character: `<b>` is three characters, and `![chart](address)` is an
exclamation mark followed by an ordinary link. An indented line is an ordinary line of
its paragraph, not code.

**The rules.**

- **CommonMark** decides how the supported constructs are read — what closes an
  emphasis, how a list nests, what a backslash escapes. The unsupported ones are
  switched off in the parser, not removed afterwards; that is what leaves them as typed.
- **A line break is a line break** (decision 3). A blank line starts a new paragraph,
  and several blank lines count as one.
- **Nothing a person types becomes markup.** The text is parsed into a tree of the
  kinds in the table, and the page builds its elements from that tree. No HTML string
  is produced or inserted anywhere — not in the thread, not in *Preview* — so there is
  nothing to sanitize, and no element outside the table can appear.
- **One parser.** A pure, client-safe function in `@innobox/shared/comment-markdown`,
  used by the thread and by *Preview*. The server stores and returns the text as
  written (§44.5) and renders nothing.
- **A nesting limit.** Lists, quotes and formatting may sit at most **32** deep
  (`COMMENT_MAX_NESTING`). A comment that goes deeper — nothing written by hand does;
  thousands of nested markers do — is shown as plain text with its line breaks and
  mentions, and a line that opens more than 32 lists and quotes is refused before the
  parser runs, so it cannot cost a reader's browser time. The parser never fails: text
  it cannot take is shown as plain text too.
- **A mention is one unit** to the parser. Formatting can wrap it (`**@Ana Petrova**`),
  but no character of a name is read as Markdown. Inside inline code or a code block it
  is the plain name, with no link.
- **Look.** A comment keeps its body size. Inline code and code blocks use
  `--font-mono` on `--surface-2` with the small radius; a quote has a `--line-strong`
  rule on its left and `--muted` text; lists are indented one step. On a phone a code
  block scrolls inside the comment and never widens the page.

### §44.4 Links

- **What becomes a link:**
  - a bare address that starts with `http://` or `https://`;
  - a bare address that starts with `www.`, opened over `https`;
  - a labelled link, `[text](address)`, whose address is an absolute `http` or `https`
    one.
- **What does not:** any other scheme (`javascript:`, `data:`, `file:`, `mailto:`,
  `tel:` and the rest), a relative address, an e-mail address, and an address inside
  inline code or a code block. A labelled link with such an address is shown as typed.
  `CH-12` and `SOL-34` are ordinary text.
- **How it is shown.** In `--accent-2`, underlined on hover and focus, breaking
  anywhere so a long address never widens the thread. A bare address reads in full, as
  typed; punctuation that ends a sentence after it is not part of it.
- **How it opens.** In a new tab, always — a link to InnoBox itself included — with
  `target="_blank"` and `rel="noopener noreferrer"`.
- **Nothing else happens to a link.** The server fetches nothing, no preview is
  shown, no click is recorded, no address is rewritten, and no warning stands between
  the reader and the page. The CSP (§2.4) is unchanged: a link loads nothing into the
  page.
- **Elsewhere.** Comment text reaches no e-mail (§44.7), so §12.1 *E-mail content
  safety* is unaffected. Challenge and solution text and invitation notes stay plain
  text, where an address is not a link (§40.2).

### §44.5 Mentions in a comment

The token, binding and the serializer are those of §43.2, unchanged. What differs is
who can be mentioned and when they are told.

- **Stored text.** `comments.body` holds stored text: the Markdown as written, with
  each mention a token (§43.2). The API removes U+E000 and U+E001 from every submitted
  body first, and stores line breaks as a single line feed. Every response carries
  **display text**; no response carries a token.
- **Binding.** The web box sends `mentions: [{ userId, name }]` — the people on its
  *Mentioned* row. A create that sends none has no mentions. An edit that sends none
  binds the comment's current mentions by their current names (§43.2).
- **The length limit** — 5 000 characters — is checked on the display text as
  submitted, after trimming.
- **Who can be mentioned.** Each person a save would give a **new** row must be all of:
  - **active** and not erased, with a display name that is not empty;
  - **not the commenter**;
  - able to **read the thread** at that moment. For a challenge's thread: able to see
    the challenge under the full §4.3 predicate. For a solution's thread: able to see
    its challenge **and** the solution — which narrows only while the solution is
    `proposed`, to its team, the challenge's assignee, the namespace's committee and
    admins, and platform admins (§4.3).

  Anyone else — an unknown id included — refuses the whole save with **422**, *"This
  person can't be mentioned in this comment."* People who already have a row are not
  checked again.
- **The list's search** is `GET /api/users?q=&canSee=<CH-n>` on a challenge's thread
  (§39.2) and **`canSee=<SOL-n>`** on a solution's: the people who can see that
  solution, by the rule above. The caller is never offered.
- **The caps** (decision 11), fixed in `@innobox/shared/mentions`:
  - **per comment** — `MENTIONS_PER_COMMENT = 10`: after a save a comment has at most
    10 rows — the people its text mentions, plus anyone told and since taken out of
    it. Over that: **409**, *"A comment can mention at most 10 people."*
  - **per day** — the `MENTIONS_PER_DAY = 30` of §43.5, now **one budget**: the rows of
    `solution_mentions` and `comment_mentions` together that one person created as
    `mentioned_by` in a UTC day. Over that: **409**, with §43.5's message.

  The checks and the inserts run in one transaction under §43.5's advisory lock per
  saver, so a solution save and a comment post can never both take the last place. A
  refused save writes nothing — not the comment, not the rows.
- **What a save writes.** In the transaction of a create or an edit, after binding,
  each person with a token in the stored text and **no row** gets one, with the
  commenter as `mentioned_by`. A row is never deleted or changed by an edit: it is the
  marker that this person has had their one notice for this comment (decision 12),
  whether or not the text still mentions them. After commit, event 27 (§44.6).
- **Nothing else.** A mention follows nothing for anyone, adds nobody to a `people`
  access list, earns nothing beyond the comment's own point (§23.2), and bumps no date
  beyond what the save itself does.

### §44.6 Notifications — event 27

**Event 27 — "Mentioned in a comment."** A new row of the §12.1 matrix.

- **Recipient:** the mentioned person only.
- **When:** after commit of the save that gave them their row (§44.5). At most one per
  person per comment, by construction. **Never coalesced.**
- **Not written** while the person's *Mentions* preference is off. Their row is still
  written, so a later change of mind brings nothing back.
- **Instead of event 6.** A person who receives event 27 for a comment is left out of
  that comment's event-6 recipients — it opens no comment row for them, and neither
  refreshes nor counts in one they already hold. A person whose *Mentions* preference
  is off is **not** left out: event 6 reaches them by its own rules and its own
  preference. A mention added in an edit is told by event 27 even if the comment's
  event 6 already reached that person; nothing is taken back.
- **The sender** is the commenter, and is always named: comments are never anonymous
  (§9). The notice never names the item's author.
- **In-app:** *"Ana Petrova mentioned you in a comment on CH-412 Reduce invoice
  matching time"*, or on a solution's thread *"Ana Petrova mentioned you in a comment
  on SOL-34 on CH-412 Reduce invoice matching time"*; linked to the comment itself,
  `/challenges/412#comment-<id>`.
- **The link** opens the challenge, opens whatever hides the comment — the *Closed
  solutions* section, the *Show N more replies* fold — scrolls to it and flashes it, as
  *↪ replying to* does (§10.2). When the comment has been removed meanwhile, the page
  simply opens at the top.
- **E-mail:** subject *"Ana Petrova mentioned you in a comment on CH-412"* (or *"… on
  SOL-34"*); the body carries the item's number, the challenge's number, title and
  namespace, the sender's name and the link. It **never quotes the comment** (decision
  16). The §12.1 content-safety rules apply.
- **Actionable:** always immediate, never held for a digest; the e-mail switch applies.
- **The preference** is the *Mentions in solutions* switch of §43.6, renamed
  ***Mentions*** and covering events 26 and 27 (`notify_mentions`, unchanged; each
  person's choice carries over). Row-level, applied when the notice would be written;
  silent and forward-only.
- **Read.** Opening the challenge's detail page marks the viewer's event-27 rows about
  it and its solutions read, as for event 26. The §12.1 read-time gate hides a row
  whose challenge the recipient can no longer see, as for event 26, and the trash filter
  one whose item is in the trash.
- **A removed comment.** Deleting a comment — the owner's delete or a moderator's
  (§10.2) — deletes its event-27 inbox rows and unsent outbox rows in the same
  transaction, so nobody is pointed at a comment that is gone.
- **No channel webhook** (§12.4 is unchanged).

### §44.7 Reading a comment

- **In the thread** a comment is rendered Markdown (§44.3) with its links (§44.4). Each
  mention is the person's name, `@` included, as an inline link in `--accent-2` to
  their profile that opens the §13.8 directory card — with the deactivated and erased
  forms of §43.7.
- **A removed comment** shows its placeholder only (§10.2) — none of its text,
  formatting, links or mentions — and its payload carries none.
- **Agents (MCP, §25.6).** `list_comments` returns display text: the Markdown as
  written, with each mention as `@` and the person's name, and no `mentions` field.
  `post_comment` takes Markdown; an `@` in it is plain text and mentions nobody
  (decision 15). The surface stays at **15** tools.
- **The discussion summary (§22.13)** is sent the comments' text as written — Markdown
  neither rendered nor stripped — with each mention as *"@colleague"* (§43.9). No
  person's name reaches the provider.
- **Nowhere else.** No e-mail, inbox line, digest, export, webhook or search result
  carries a comment's text. Comments are not searched (§13.4), so nothing is found by a
  mentioned person's name.

### §44.8 Visibility, anonymity and lifecycle

- **Invariant 2.** Only people who can read the thread can be mentioned, the notice is
  written only for them, and a mention adds nobody to a `people` access list. It does
  show a thread's readers that the person can read it too — no more than §43.8 allows
  for a solution's text.
- **Invariant 3.** Comments are never anonymous (§9), and neither is a mention in one:
  the notice names the commenter and nobody else. The anonymous author's warning
  before commenting on their own item stands.
- **A `proposed` solution that opens later** sends nothing new: the people mentioned
  in its thread were told when the comments were posted.
- **Visibility narrowed.** A mentioned person who can no longer see the item keeps
  their name in the comment and loses the notice through the §12.1 read-time gate.
- **Edit (§10.2).** Inside the owner's 15 minutes; rules as §44.5. A closed thread
  (§42.5) takes no new comment, so no new mention except through such an edit.
- **Delete of a comment (§10.2).** The rows stay, so the caps stay honest; the notices
  go (§44.6).
- **Trash (§10.4).** A thread in the trash is read-only; its notices are hidden by the
  trash filter and come back with a restore, which sends nothing.
- **Delete (§10.3).** The cascade removes the `comment_mentions` rows of every comment
  that goes, with their event-27 inbox and unsent outbox rows.
- **Deactivation.** A deactivated person cannot be newly mentioned and receives
  nothing (§12.1); a mention of them stays, muted (§43.7).
- **Erasure (§3)** deletes the person's `comment_mentions` rows and nulls
  `mentioned_by` where they were the commenter. No comment is rewritten: their tokens
  read *"@Deleted User"* from then on.
- **Everything else** — replies, the duplicate close, hype, invitations, gamification,
  public submissions — is unaffected.

### §44.9 Data model (migration 0063)

- **`comment_mentions`** — comment_id (FK `comments`, `ON DELETE CASCADE`), user_id (FK
  `users`), mentioned_by (nullable FK `users`; null once the commenter is erased; check
  `<> user_id`), created_at (timestamptz, default `now()`). Primary key `(comment_id,
  user_id)`; an index on `(mentioned_by, created_at)` for the daily cap. Grants: SELECT
  and INSERT; UPDATE on `mentioned_by` only; DELETE for the §10.3 cascade and the §3
  erasure. There is no `settled_at`: a row exists only for someone already told or
  passed over.
- **`comments.body`** keeps its type. From this migration on it holds stored text
  (§44.5). Existing rows contain no token and are untouched, and there is **no format
  column** (decision 5).
- **`notifications.type`** gains **`mentioned_in_comment`** (payload: the comment's
  item as its `parentType` / `parentId` target, `commentId`, `challengeId`,
  `challengeNumber`, `solutionNumber` — null on a challenge's thread — `title`,
  `mentionerId`, `mentionerName` and the e-mail's `subject`); the §5 trigger sets
  `challenge_id` and `solution_id` from the target as for every row. No coalescing
  index. Two partial indexes on `(payload->>'commentId') WHERE type =
  'mentioned_in_comment'` — one on `notifications`, one on `notification_outbox` —
  serve the delete of §44.6.
- No column on `users`: `notify_mentions` (§43.10) is reused.

### §44.10 API, audit, tests

- **API (§16).**
  - `POST /api/comments` and `PATCH /api/comments/:id` accept **`mentions: [{ userId,
    name }]`** (optional; at most 10 entries with distinct ids, `name` 1–200
    characters). Their existing checks come first and are unchanged. Then: **400** for
    a malformed `mentions`; **422** for an ineligible person; **409** for the
    per-comment cap and **409** for the daily cap (§44.5). A refusal writes nothing. On
    the `PATCH`, an absent `mentions` binds the current mentions and `mentions: []`
    removes them all from the text.
  - `GET /api/comments` rows carry **display text** in `body` and **`mentions: [{
    start, length, user: { id, displayName, active } | null }]`** — where each mention
    sits in `body`, in UTF-16 code units, with `user` null for an erased person; an
    empty array when there are none and on a removed comment. A row the viewer may edit
    carries **`mentionsLeft`** (its room under the per-comment cap), `null` otherwise;
    the response carries the viewer's **`mentionsLeftToday`**.
  - `GET /api/users?q=&canSee=<SOL-n>` — the people who can see that solution (§44.5),
    beside the existing `canSee=<CH-n>` and under the same `search` bucket (§2.4). A
    solution the caller cannot see answers as an unknown one.
  - `GET` and `PATCH /api/profile` are unchanged: the preference stays **`mentions`**.
- **Audit (§15).** No new action. `comment.posted` gains `mentions: [userId]` when
  there are any; `comment.edited` gains `mentionsAdded` and `mentionsRemoved`. Comment
  audit rows carry no body, so no token and no name reach the log. Event 27 and the
  preference are not audited.
- **Tests.**
  - *Unit:* the parser — every row of the §44.3 table; nesting; each unsupported
    construct shown as typed (a heading, a table, an image, a rule, a task list, raw
    HTML, indented code); a line break kept and blank lines collapsed; backslash
    escapes; formatting around a mention, a mention inside code, and a name that
    contains Markdown characters; the link rule — `http`, `https` and `www.`, sentence
    punctuation after an address, every refused scheme, a labelled link with a refused
    scheme shown as typed, an address inside code, `target` and `rel` on every link;
    the per-comment cap — the 10th person allowed and the 11th refused, a
    told-and-removed person still counting; the daily budget counted across both
    tables, and its boundary at 00:00:00 UTC; event 27's two renderings and its
    actionable, non-digestable class; event 6's recipients with a mentioned person left
    out and a muted one kept.
  - *Integration:* a create with mentions writes the rows, stores tokens and returns
    display text with ranges; a comment of 5 000 characters with ten mentions is
    accepted; an ineligible id refuses the whole post and writes nothing; on a
    `proposed` solution `canSee=<SOL-n>` offers a reviewer and not a colleague who
    cannot see it, and the API refuses that colleague; a mentioned follower gets event
    27 and no event 6 for that comment, a muted one gets event 6 and no event 27; an
    edit that adds a mention notifies once, and removing and re-adding it sends
    nothing; both caps, the daily one shared with a solution save, under concurrent
    requests; deleting a comment removes its event-27 inbox and unsent outbox rows and
    keeps the rows; event 27 is never held for a digest; opening the challenge reads
    the row and the read-time gate hides it after a narrowing; the §10.3 cascade and
    the §3 erasure; `post_comment` creates no mention and `list_comments` returns
    display text; the summary prompt carries *"@colleague"* and no name.
  - *E2e:* user A writes a comment of two paragraphs with `**bold**`, a list, an
    address and `@` plus the start of user B's name, picks B and sees B's chip; the
    *Preview* tab shows it formatted; **Ctrl+Enter** posts it; the thread shows the
    bold text, the list, a link that opens in a new tab and B's name as a link; B's
    bell shows *"… mentioned you in a comment on CH-…"*, and the link opens the
    challenge at that comment.

---

## §45 Innovation board

Some people need to see every idea the moment it is raised, not only the ones that
survive triage. The **innovation board** is one platform-wide list of people, kept by
platform admins in Administration. A member can read new challenges and new solutions
before they are reviewed, and is told about each one by e-mail and in-app. Membership is
a way to **watch**, never to **decide**: it carries no triage, no status change, no
reveal and no admin surface, and it opens no restricted content. It is a list of
people, not a page: the **implementation board** (§46) is the page of accepted
solutions, and a member reads it as anyone does.

### §45.1 Decisions

| # | Decision | Why |
|---|---|---|
| 1 | **One platform-wide board, kept by platform admins.** Not one per namespace. | Review inside a namespace already has the committee (§4.2). The board exists to see across namespaces. |
| 2 | **A list of people picked in the app**, not an Entra group in `role_mappings`. | A platform admin must be able to change it without a directory change. It is a database grant made by an authorized admin — like assignment (§7.3) and the `people` access list (§4.3) — and never a token claim, so invariant 1 holds. |
| 3 | **Members read `awaiting_triage` challenges and `proposed` solutions.** | A notice about something its reader cannot open is useless, and would break the §12.1 visibility drop. |
| 4 | **The visibility rule is untouched.** A member sees a pre-review item only where the `org` / `namespace` / `people` rule of §4.3 already lets them in. | The board is not a way round a restricted namespace (invariant 2). Widening stays with the namespace and platform admins. |
| 5 | **Never a `withdrawn` item.** | A withdrawal is the author taking the item back. |
| 6 | **No powers.** No triage queue, transition, assignment, reveal, moderation, triage notes, contact details or comment badge. | Review stays with the roles that answer for it. A member acts as any viewer does. |
| 7 | **Told about a new challenge (event 1) and a new solution (event 2), and nothing else.** | That is what was asked for. Resubmissions, withdrawals and status changes reach a member who follows the item, as they reach anyone. |
| 8 | **E-mail and in-app; the member's digest choice applies; there is no mute.** | A member has no duty to act, so a daily or weekly summary is a fair way to receive a busy stream. Leaving the board is the mute. |
| 9 | **Told once when added (event 28); a removal is silent.** | A person should know why they can suddenly read un-reviewed items and why more mail arrives. |
| 10 | **The roster is seen by platform admins only.** A member sees their own membership on their profile. | Least disclosure: nothing else in the app publishes who holds which role. |
| 11 | **The submit forms say the board can read the submission**, naming nobody. | Until now only admins (and, for a solution, the committee and the assignee) read a submission before review. Authors must be told that has changed. |
| 12 | **Never notified about an item of their own** — one they submitted or are a co-author of. | They wrote it, or event 21 told them. |
| 13 | **Nothing but the access and the notices.** No backfill on joining, no auto-follow, no points or badge. | Joining must not flood a person, and a follow is theirs to choose. |
| 14 | **Active users only, at most 100.** Fixed in code. | A pending e-mail entry would grant early access to an address nobody has verified. 100 is room for a real board; a larger audience should be a namespace role. |
| 15 | **No board queue and no gallery tab in this version.** | The request is for notices. The notice, the bell and search are the ways in. |
| 16 | **No platform switch.** An empty board is the off state. | Nothing to configure beyond the list. |

### §45.2 Membership — the Administration card

A card **Innovation board** on Platform settings (§14.3), platform admins only. Its
subtitle reads *"People on the board can read new challenges and solutions before
review, and are told about each one."*

- **The list** shows one row per member, in name order: avatar bubble, name, dimmed
  e-mail, a muted *"Added <date> by <name>"* (the date through `useDateFmt()`; only the
  date when that admin has since been erased) and **Remove**. A deactivated member's row
  carries the muted *Deactivated* tag. Above it, a count: *"12 of 100"*. With nobody on
  the board the list gives way to *"Nobody is on the innovation board yet."*
- **Adding** uses a tag field of the same kind as the §4.3 access-list editor: typing
  searches active users (the §7.3 directory picker, unfiltered), and picking a result
  adds that person as a tag with a **✕**. People already on the board are not offered,
  and a typed string that matches nobody cannot be committed — there are no pending
  e-mail entries (decision 14). **Add to board** adds every tagged person in one call,
  at most 20 at a time.
- **Who can be added:** any active, not-erased user, whatever their roles — a namespace
  or platform admin included, and the acting admin themselves.
- **Removing** asks first: *"Remove <Name> from the innovation board? They will no
  longer be able to read challenges and solutions before review, and the notices will
  stop."*
- **The cap** is `INNOVATION_BOARD_MAX = 100`, fixed in `@innobox/shared`. Deactivated
  members count toward it. At the cap the tag field is disabled with *"The innovation
  board is full. Remove someone to add another person."*
- **Effect.** Both changes apply from the member's next request (§4.2 resolves on every
  request and caches nothing). An add writes event 28 (§45.6); a removal writes nothing.
  Neither backfills or deletes any notice (§45.8).

### §45.3 What a member can read

**For a board member the two pre-review state rules of §4.3 do not apply. Everything
else in §4.3 does.**

- **An `awaiting_triage` challenge** is visible to a member exactly when the visibility
  rule alone admits them: any `org` challenge; a `namespace` challenge of a namespace
  they belong to; a `people` challenge that its access list, their namespace role or an
  assignment already opens to them.
- **A `proposed` solution** is visible to a member who can see its challenge.
- **Not** a `withdrawn` challenge or solution (decision 5), and nothing in the trash
  (§10.4).
- **Restricted content never opens** (decision 4). A member outside a namespace sees its
  `namespace` and `people` challenges no sooner than any other outsider — that is, never.
- **One predicate.** The exemption lives in the §4.3 predicate and its SQL twin, so it
  holds on every per-viewer surface alike: the detail page, search (§13.4), the §6.1
  similarity check, the bell with its read-time gate (§12.1), the pulse (§12.2), the KPI
  tiles and spotlights (§13.2), the AI summary (§22.13) and the MCP tools (§25), where
  the §25.5 restricted-content switch applies to a member as to anyone.
- **Surfaces that leave these states out for every viewer still do:** the gallery's
  **Open** tab and a card's solution count (§13.1), other people's profiles (§13.5),
  leaderboards (§13.3) and channel webhooks (§12.4). There is no board queue
  (decision 15).
- **No picker reveals the roster** (decision 10). Co-author eligibility is judged without
  the state rules (§39.2), and the solution form's pickers exist only on a `valid`
  challenge, where a member sees no more than anyone else. The two checks that run while
  an item is still in review judge a person **without** the exemption, in the list and on
  the server alike: the §7.3 assignee check, and who can be mentioned in a comment (§44.5).
  So a member is offered, accepted or refused there exactly as if they were not on the
  board, and neither answer tells the person asking who is on it.

### §45.4 What a member can and cannot do

- **As any viewer.** Whatever is open to a viewer of an item in that status is open to
  a member: commenting and replying (§10.2), liking and following (§12.3). Each action
  keeps its own status rules — a hype (§26.3) and an "affects me too" mark (§41.3) are
  refused on an `awaiting_triage` challenge for a member as for everyone, and a solution
  can be proposed only on a `valid` one (§6.2).
- **An ordinary comment.** A member's comment carries no badge, and event 6 names them
  as it names any commenter. An author who reads it learns that this person can see the
  item; that is the member's own act, and no list follows from it (decision 10).
- **Not** (decision 6): the triage queue and its attention bubble (§14.1, §14.4 — the
  pulse's `attention` stays `null`); any status change (§7.2, §8.2); assignment (§7.3);
  the anonymity reveal (§9) — an anonymous author stays masked for a member everywhere,
  the notices included; the visibility control and the access list (§4.3 — a member sees
  the chip only); topic re-tagging (§34.3); AI triage notes (§22.11); the *Submitted
  from outside* panel (§24.6) and the public-submissions queue (§24.5); the trash
  (§10.4); CSV export. Every such route answers a member as it answers any user without
  that role.

### §45.5 Notifications — events 1 and 2 to the board

Both events gain a recipient route, **the board route**.

- **Who.** Every board member who can see the new item's challenge under §45.3 — less
  the actor, less the members of the new item's own team (decision 12), and less anyone
  deactivated or erased (§12.1).
- **When.** After commit of the create, by every path that creates the item: the web
  forms (§6.1, §6.2), the MCP `submit_challenge` and `propose_solution` tools (§25.6),
  and **Accept** on a public submission (§24.6). Once per item. **Not** on a resubmit
  (event 9), an admin's move back into `awaiting_triage` or `proposed`, a restore from
  the trash, a later change of visibility, or a person joining the board.
- **One row per person.** A person on several routes of one event gets one inbox row
  and one e-mail (§12.1), by the strongest route they are on:
  1. the **admin** route of event 1, or the **admin and committee** route of event 2 —
     immediate, never digested, not mutable, exactly as today;
  2. the **board** route — the digest choice applies, and there is no preference;
  3. the **author and follower** route of event 2 — the digest choice applies, and
     *New solutions on challenges I follow* mutes it.
- **Copy.** To the board, event 1 reads *"New challenge CH-412 "Reduce invoice matching
  time" was submitted."* — the admins keep *"… needs triage."* Event 2 is unchanged:
  *"A new solution was proposed on CH-412 "Reduce invoice matching time"."* Neither
  names an author, as today, so anonymity cannot leak through them (invariant 3). Links
  are the §12.1 deep links.
- **E-mail.** A standard outbox row; the e-mail switch applies. For the board route
  both events are **follower-type** for the digest: held on `daily` / `weekly` and
  listed under the item's heading — *"New challenge"* for event 1, the existing *"1 new
  solution"* for event 2.
- **No preference** (decision 8), and no channel webhook change (§12.4).
- **Afterwards.** The §12.1 read-time gate applies as to every row: a notice about a
  challenge the member can no longer see — it was withdrawn or narrowed, or they left
  the board while it still awaited triage — is hidden, and returns if access does. The
  digest's send-time visibility check drops a held row the same way.
- **Event 18 is separate.** Event 1 tells a member that a challenge was submitted;
  event 18 tells a topic's followers that it opened for solutions (§34.5). A member who
  follows the topic gets both.

### §45.6 Notifications — event 28

**Event 28 — "Added to the innovation board."** A new row of the §12.1 matrix.

- **Recipient:** the person a platform admin added — never an admin who added
  themselves (they are the actor).
- **When:** after commit of the add, for every add; a person removed and added again is
  told again. A removal writes nothing (decision 9).
- **In-app:** *"Ana Petrova added you to the innovation board. You'll hear about every
  new challenge and solution."*, linked to `/profile`.
- **E-mail:** subject *"You've been added to the innovation board"*. The body says who
  added them, that they can now read new challenges and solutions before review and
  will be told about each one, and that their e-mail delivery choice applies, with the
  link to their profile.
- **Actionable:** always immediate, never held for a digest, not mutable; the e-mail
  switch applies. The row names no item, so the read-time gates leave it alone.

### §45.7 What people are told

- **The roster** is returned by the platform-admin API of §45.10 and by nothing else.
  No profile, directory card (§13.8), detail page or list says who is on the board, and
  the add and remove audit rows are read in the audit browser, which is platform-admin
  only (§15).
- **A member's own profile** (§13.5) shows one muted line at the top of the notification
  preferences: *"You're on the innovation board: you can read new challenges and
  solutions before review, and you're told about each one. To stop, ask a platform
  admin to remove you."*
- **The submit forms** (decision 11). While the board has at least one active member,
  the challenge form (§6.1) and the solution form (§6.2) show one muted line directly
  above their submit button:
  - for an `org` challenge, and a solution on one — *"The innovation board can read this
    before it's reviewed."*;
  - on the challenge form with *Namespace-only* chosen — *"Innovation board members in
    this namespace can read this before it's reviewed."*;
  - on the solution form of a restricted challenge — *"Innovation board members who can
    see this challenge can read this before it's reviewed."*

  The line is the same with *Submit anonymously* ticked: anonymity is unchanged, and a
  member sees *Anonymous* like everyone else. The forms learn the state from
  `me.innovationBoard.active` (§45.10); with an empty board the line is absent.

### §45.8 Lifecycle

- **Removal** takes the early access away from the next request. Rows already in the
  member's inbox follow the read-time gate (§45.5); their follows of items they can no
  longer see are kept and deliver nothing (§12.3); their comments stay.
- **Deactivation (§3).** The entry stays and counts toward the cap; a deactivated person
  receives nothing (§12.1) and, unable to sign in, reads nothing. Reactivation resumes
  both from that moment, with no backfill.
- **Erasure (§3)** deletes the person's entry and nulls `added_by` on the entries they
  added.
- **Namespace changes.** A member who joins or leaves a namespace gains or loses its
  restricted pre-review items with the rest of its restricted content.
- **Leaving review.** When a challenge leaves `awaiting_triage`, or a solution leaves
  `proposed`, a member sees it as everyone who can see it does; nothing is written.
- **Withdrawal** hides a pre-review item from a member at once, and its notice with it.
- **Trash and delete (§10.3, §10.4)** treat a member as any viewer; the §10.3 cascade
  removes the item's inbox and unsent outbox rows as for every recipient.
- **Mentions (§43.4).** A board member mentioned in a `proposed` solution they can see
  is told at the save, as a reviewer is.
- **Duplicates (§42), invitations (§40), hype (§26) and topics (§34)** are unaffected.

### §45.9 Data model (migration 0064)

- **`innovation_board_members`** — user_id (primary key, FK `users`), added_by (nullable
  FK `users`; null once that admin is erased), added_at (timestamptz, default `now()`).
  Grants: SELECT, INSERT and DELETE; UPDATE on `added_by` only.
- **`notifications.type`** gains **`innovation_board_added`** (payload: `addedById`,
  `addedByName` and the e-mail's `subject`; it names no item, so `challenge_id` and
  `solution_id` stay null). Event 1 and 2 rows keep their types; a board recipient's
  row carries the board wording in its payload.
- No column on `users`, `challenges`, `solutions` or `platform_settings`, and no points,
  badge or ledger reason.

### §45.10 API, audit, tests

- **API (§16).** Platform admin only, **403** for anyone else:
  - `GET /api/admin/innovation-board` → `{ max, members: [{ user: { id, displayName,
    email, active }, addedAt, addedBy: { id, displayName } | null }] }`.
  - `POST /api/admin/innovation-board/members { userIds }` — 1–20 distinct ids,
    all-or-nothing: **400** for a malformed body; **422** *"This person can't be added
    to the innovation board."* for an unknown, inactive or erased id; **409** *"The
    innovation board can have at most 100 members."* over the cap. An id already on the
    board is skipped. **200** returns `{ added: [userId] }`. The cap check and the
    inserts run in one transaction under a transaction-scoped advisory lock, so two
    concurrent adds cannot both take the last place.
  - `DELETE /api/admin/innovation-board/members/:userId` — **204**; **404** when that
    person is not on the board.
  - `GET /api/me` gains **`innovationBoard: { member, active }`** — whether the caller
    is on the board, and whether the board has at least one active member.
  - No challenge or solution route changes shape: each reads the §4.2 resolution, which
    now carries the caller's board membership.
- **Audit (§15).** `innovation_board.member_added` and `innovation_board.member_removed`
  — actor the admin, target the person, one row per person — under Admin. `user.scrubbed`
  gains `boardMember: true` when the erasure removed a membership. Events 1, 2 and 28
  are not audited, as no notification is.
- **Tests.**
  - *Unit:* the predicate — a member against an `awaiting_triage` challenge that is
    `org`, `namespace` (as a member of the namespace and not) and `people` (on the list
    and not), against a `withdrawn` and a trashed one, against a `proposed` solution
    under each, and through an agent with restricted content off; the same table for a
    non-member, unchanged; the route precedence of §45.5 for a person on each
    combination of routes; the digestable class of events 1 and 2 by route; the actor
    and team exclusions; event 28's class and copy; the cap.
  - *Integration:* add, remove, a repeated add, the 100th member allowed and the 101st
    refused, an ineligible id refusing the whole call, and 403 for a namespace admin; a
    member opens an `awaiting_triage` `org` challenge, finds it in search and in the
    similarity check, and a non-member gets 404; a member outside a namespace gets 404
    on its `namespace` challenge in triage and no event 1, and a member inside gets
    both; a `proposed` solution is in the detail payload for a member and absent for
    another viewer; a member's status change, triage queue, reveal and access-list
    calls are refused, the detail payload carries no triage notes and no contact panel
    for them, and their pulse's `attention` is null; event 1 after a web create, an MCP
    `submit_challenge` and a public **Accept**, and event 2 after a web and an MCP
    proposal; none on a resubmit; a member on `daily` has both held and listed in the
    digest; a member who is also a namespace admin gets one row, with the admin wording,
    at once; a follower on the board with *New solutions on challenges I follow* off
    still gets event 2; the submitter and a co-author on the board get neither; a
    deactivated member gets nothing; event 28 on an add, none on a self-add or a
    removal; after a removal the row about a challenge still in triage is hidden and
    comes back once it is triaged; erasure deletes the entry and nulls `added_by`;
    `me.innovationBoard` for a member, a non-member and an empty board; no payload
    outside the admin API names a member.
  - *E2e:* a platform admin opens Platform settings and adds user B to the board; B's
    bell shows the add notice; user A submits an organization-wide challenge, having
    seen the board line above **Submit**; B's bell shows *"New challenge CH-… was
    submitted."*, and its link opens the challenge in *Awaiting triage* with no triage
    controls.

---

## §46 Implementation board

Accepted solutions can be followed only one at a time today, each on its own challenge's
page: nothing shows everything that is being built. The **implementation board** puts
every accepted solution a person can see on one page, as a card in the column of its
status, from *Accepted internally* to *Implemented*. The people who can already change a
solution's status move its card; everyone else reads the board to see what is being
built. The board is a second place for a control that already exists, never a second
permission: a move is the ordinary status change of §8.2, and the board decides nothing
about who may make it.

In this section *the board* is the implementation board. It is not the innovation board
(§45), which is a list of people, nor the Home board of §26.5. Its four columns before
*Implemented* are the **in-progress columns**.

### §46.1 Decisions

| # | Decision | Why |
|---|---|---|
| 1 | **One board for everything the viewer can see, across namespaces,** with a namespace filter. Not one board per namespace. | Most people belong only to `global`, and a platform admin needs the view across namespaces. A board per namespace would make everyone else hop between them to see what is being built. |
| 2 | **Its own page, `/implementation`, with a sidebar item *Implementation*** for every signed-in user, between Challenges and Topics. | Its cards are solutions, and the gallery lists challenges. The sidebar says neither "board", which §45 uses for a list of people, nor "roadmap", which What's new uses for *Coming soon* (§13.9). |
| 3 | **Five columns, one per status from `accepted_internally` to `implemented`.** A solution at or before `valid` has no card. | The board starts at acceptance. Before it, several solutions compete under one challenge; from it on, invariant 7 leaves one, so a challenge has at most one card. |
| 4 | **A card is on the board only while its challenge is `valid` or `solved`.** | Work under a challenge that was rejected, withdrawn or sent back to an earlier status is not work in progress. The solution itself is untouched and stays on the detail page. |
| 5 | **A card stays in *Implemented* for 90 days.** | A quarter of results on show, in a column that does not grow forever. Older ones stay on their challenges, the solved ones under Challenges → Completed. |
| 6 | **Whoever may change the solution's status on its detail page may move its card, and nobody else.** | One rule on both surfaces (§8.2, §39.5). The board adds no power. |
| 7 | **The board offers fewer moves than the endpoint allows:** nothing out of *Implemented*, no reject, and for an admin only the other columns. | Leaving a terminal status and rejecting accepted work are rare and deliberate, and belong where the whole item is in view. These are limits of the board's controls, not new server rules, so invariant 6 is untouched. |
| 8 | **Only a move into *Implemented* asks first.** | It solves the challenge, closes the other open solutions, awards points, posts to channels and can e-mail an outside submitter, and no second move takes those back. Any other move is one status change that an admin can move back. The detail page keeps its controls as they are. |
| 9 | **A *Move to…* menu on every movable card; dragging is an extra for a mouse.** | A keyboard, a screen reader and a phone cannot drag. The menu is the control, and a drop does exactly what a menu item does. |
| 10 | **No manual order and no drop position.** In-progress columns show the longest wait first, *Implemented* the newest first. | Stuck work surfaces by itself. A stored rank would need its own rules for who may reorder, and would be one more thing to keep per card. |
| 11 | **A move is an ordinary status change** — the same audit row, events and cascade — with no undo, delay or coalescing. | One code path (§8.2). Anything else would make a board move a second kind of transition. |
| 12 | **A move made from an out-of-date card is refused.** The board sends the two statuses that put the card where it was, and the route judges them under a lock. | An admin's override is legal from any status. Without the check, a stale drag could pull a card back out of *Implemented*, or solve a challenge an admin had just rejected. |
| 13 | **An open board re-reads itself every 30 seconds** while its tab is visible. | Several reviewers work at once. It is the cadence of the pulse (§12.2) and of *Coming soon* (§38.3). |
| 14 | **A card shows what is needed to follow the work** — the challenge's title, both numbers, the namespace, the solution's author, time in stage, the challenge's assignee, the solution's likes and hype, the challenge's impact area and topics — **and holds one control that changes the item, *Move to…*.** Otherwise it behaves as a gallery card does: it opens the solution, a topic chip filters the board, and a person's bubble carries the directory card. | Liking, hyping, following and commenting stay on the detail page, where the item can be read first. Opening, filtering by a chip and the directory card change nothing and are what a card already does elsewhere (§14.1, §13.8). |
| 15 | **Time in stage is plain text:** no colour, target or alert. A card in *Implemented* shows the date it was implemented instead. | Thresholds and alerts are a feature of their own, with their own decisions. *Implemented* has no next stage to wait for, and the date is what orders the column and counts its 90 days. |
| 16 | **Filters for namespace, impact area, topic, *Involving me* and *Following*, all carried in the URL.** | A filtered board can be shared. The two toggles name nobody, so each reader of a shared link gets their own cards. |
| 17 | **Every count is per viewer and follows the filters.** | Invariant 2. Home's tiles follow their own rule and may show a different number (§13.2). |
| 18 | **Home gets one link and no tile** (§13.2), and Quick start one sentence and the same link (§13.7). | The spotlights already show the latest of each kind; the board is where the rest is. |
| 19 | **Nothing else is new:** no notification, points, badge, audit action, webhook event, MCP tool, nav bubble or platform switch. | The board shows nothing a person could not already open, and with no card to show it shows an empty state. |

### §46.2 What is on the board

A solution has a card for a viewer when **all** of the following hold:

1. its status is `accepted_internally`, `waiting_for_resources`, `in_implementation`,
   `external_acceptance` or `implemented`;
2. neither it nor its challenge is in the trash (§10.4);
3. its challenge's status is `valid` or `solved` (decision 4);
4. the viewer can see its challenge under §4.3;
5. if it is `implemented`, its `status_changed_at` is less than 90 days old — 90 × 24
   hours, judged by the server at each read. `IMPLEMENTATION_BOARD_WINDOW_DAYS = 90` is
   fixed in `@innobox/shared/implementation-board`.

- **The column is the solution's own status.** The challenge's status decides only
  whether the card is on the board at all. A solution still in progress under a
  challenge that an admin has already set to `solved` stays in its in-progress column
  and moves like any other.
- **At most one card per challenge.** Only one solution of a challenge can hold one of
  the five statuses (invariant 7, §8.3). A challenge whose accepted solution is in the
  trash has no card, although the slot is still held (§10.4).
- **Leaving and returning.** A card leaves the board when its challenge moves to any
  status other than `valid` or `solved` — rejected, withdrawn, or sent back to an
  earlier status by an admin — or is trashed; when its solution is rejected or otherwise
  moved out of the five statuses on the detail page, withdrawn by its author (§10.1,
  possible from every in-progress column) or trashed; when the viewer can no longer see
  its challenge; and, in *Implemented*, when its 90 days run out. It comes back when the
  rules above hold again. A card that leaves because of its challenge, the trash, the
  viewer's access or the 90 days has had nothing written to its solution, and its time
  in stage runs on. A card that leaves through its solution's own status left by an
  ordinary status change; if an admin later sets the solution back to one of the five
  statuses, that is a second change, and its time in stage starts from the return.
- **Marking a duplicate** (§42.3) almost never touches the board: a challenge cannot be
  marked while it has a solution in progress, nor while it is `solved`. The one case
  left is an `implemented` solution whose challenge an admin has moved back to `valid`;
  marking that challenge takes its card out of *Implemented*.
- **Order.** In the in-progress columns: `status_changed_at` ascending — the longest in
  its stage first — then the lower solution number. In *Implemented*:
  `status_changed_at` descending, then the higher solution number.
- **What moves the clock.** Only a status change sets a solution's `status_changed_at`
  (§5). A restore from the trash, an edit, a team change and featuring do not, so days
  in the trash count, and a card that passed its 90 days there does not return on
  restore.

### §46.3 The page

- **Where.** `/implementation`, for every signed-in user. The sidebar item
  **Implementation** sits between Challenges and Topics (§2.2), always, and carries no
  count bubble. The page is headed *Implementation board*, with the subtitle *"Accepted
  solutions on their way to implementation."*
- **Ways in.** Besides the sidebar, two. Home's row of links directly under the
  spotlight cards carries **See the implementation board**, between the link to
  Challenges and the link to the leaderboard (§13.2). Quick start's last section, *Find
  your way around* (§13.7), gains one sentence — *"Implementation shows every accepted
  solution on its way to being built."* — and, under its text, the same link to
  `/implementation`. Quick start gets no section and no mockup of its own for the
  board; the content is static, like the rest of that page.
- **Columns.** Five, left to right, under the §8.1 display names: *Accepted
  internally*, *Waiting for resources*, *In implementation*, *External acceptance*,
  *Implemented*. Each heading is its status's pill (§2.2) and the column's count —
  *"In implementation · 4"*. The count is the number of cards in that column for this
  viewer under the current filters: the whole column, not only the cards showing.
- **Width.** The board uses the full width of the main area, not the reading width
  other pages keep. Each column is at least 240 px wide; when the five do not fit, the
  row of columns scrolls sideways inside the board, and the page itself never does.
- **Long columns.** A column shows its first 30 cards, then **Show 30 more**, which
  reveals cards already loaded. The button counts loaded cards only — *"Show 10 more"*
  when 90 of 100 are showing — and goes once all of them show. A read carries at most
  100 cards per column, the first 100 in the column's order (§46.2). When a column has
  more, a muted line appears under it once every loaded card is showing: *"Showing 100
  of 140. Use the filters to narrow the board."* Both numbers are fixed in
  `@innobox/shared/implementation-board`. What holds across re-reads (§46.8) is a number
  per column — how many of its cards are showing — not which cards; it is not in the URL
  and is gone when the page is left.
- **Under *Implemented*,** always and with no count: *"Implemented in the last 90 days.
  Older ones stay on their challenges; the solved ones are under Challenges →
  Completed."*, where *Challenges → Completed* is a link to `/challenges?tab=completed`
  (§13.1). It is shown whether or not older ones exist, so it says nothing about what
  the viewer cannot see.
- **On a phone (≤ 880 px)** the five columns become five sections stacked top to bottom
  in board order. Each heading is one button (`aria-expanded`, `aria-controls`) with
  the same name and count, 0 included, and the line under *Implemented* sits directly
  below that section's heading, outside the part that collapses. Which sections are open
  is decided once, when the page loads: those with cards open, empty ones closed. After
  that only the viewer opens or closes a section, and a section opens by itself only for
  the viewer's own move into it (§46.7); a re-read never does, whatever its count
  becomes. Nothing is stored, so the next visit starts over. Nothing scrolls sideways
  and nothing is dragged.
- **Empty states.** While at least one card shows, every column shows, and an empty one
  reads a muted *"Nothing here."* With no card at all and no filter set, the columns
  give way to *"Nothing is on the board right now. A solution appears here once it is
  accepted."*, followed by the line that stands under *Implemented*, with its link. The
  message is the same whether nothing was ever accepted or everything has left the
  board. With filters set and nothing matching: *"No cards match these filters."* and
  **Clear filters**.
- **Loading and failure.** While the first read is in flight: *"Loading the board…"*.
  When it fails, the columns give way to *"The board didn't load."* and **Try again**,
  which reads at once; the 30-second tick (§46.8) keeps trying as well. After a filter
  change the cards on show stay, dimmed and not movable, until the new read lands; if it
  fails they stay dimmed, a toast reads *"The board didn't load. Please try again."*,
  and the next tick reads with the new filters.

### §46.4 A card

Top to bottom:

1. **The challenge's title** — a solution has none of its own — on at most two lines,
   ellipsized, with the full title as its `title`. It is a link to the solution on its
   challenge's page, `/challenges/:number#SOL-<n>` (the §12.1 deep link).
2. **`SOL-34 · CH-12 · /finance`** — both numbers and the namespace's slug, mono and
   muted.
3. **Chips:** the challenge's impact area, then its topics (§34.6), a retired topic
   muted as on a gallery card.
4. **Time in stage,** muted.
5. **A foot row:** the solution's author on the left; on the right the challenge's
   assignee, then the solution's like count and hype number.
6. **Move to…** — only for a viewer who may move the card (§46.6).

- **Opening.** A click anywhere on the card opens the same place as its title, in
  place. The title stays the real link for keyboard and screen-reader users, and a
  click that is part of a text selection, or that ends a drag, does not navigate. The
  zones that do not navigate are **Move to…**, the topic chips and the avatar bubbles
  (the §14.1 row pattern).
- **Author.** The solution's author, masked exactly as on the detail page (§9): a real
  author as a small bubble and name, a team in its compact form (§39.7), an anonymous
  one as *Anonymous* with the anonymous bubble. Never the challenge's author — so a
  challenge accepted from the public form (§24.6) needs nothing special.
- **Assignee.** The challenge's assignee as a small bubble with the `aria-label`
  *"Assigned to Ana Petrova"*, shown to everyone who sees the card, as the detail page
  shows it; a muted *Unassigned* when there is none. A deactivated assignee is greyed
  and an erased one is *Deleted User* (§13.6). An assignee who can no longer see the
  challenge is still named on the card others see, and has no card themselves.
- **Likes and hype.** The **solution's** like count (heart and number) and, while hype
  is on (§26.8), the solution's hype number (flame and number, 0 shown). Because the
  title above them is the challenge's, their labels say whose they are: *"12 likes on
  this solution"*, *"8 hype on this solution"*. They are numbers, not buttons. The page
  knows hype is on from the presence of `hype` on the cards.
- **Time in stage.** The whole number of 24-hour periods between the solution's last
  status change and the browser's clock, worked out from the UTC instant, so no time
  zone enters it (invariant 10): *"Less than a day in this stage"*, *"1 day in this
  stage"*, *"12 days in this stage"*. Anything under one full period, a negative
  difference included (a browser clock behind the server's just after a move), reads
  *"Less than a day in this stage"*. The text is worked out when a read lands (§46.8)
  and not again between reads, so the wording takes the current instant as an argument.
  Its `title` is that moment's date and time through `useDateFmt()`. A card in
  *Implemented* reads *"Implemented on <date>"* instead, through the same formatter. It
  is plain muted text with no colour, icon or threshold (decision 15). For a solution
  that has not moved since status times were first recorded, the clock starts at its
  creation.
- **Topic chips** set the board's Topic filter (§46.5) and do not open the card, as a
  gallery chip filters the gallery. The impact-area chip is plain text.
- **Hover cards.** Real-user bubbles carry the directory card (§13.8) and anonymous
  ones never do. No directory card opens while a board card is being dragged, and a
  drag closes an open one.
- **Not on a card:** the solution's text, the challenge's reach (§41) or client name, a
  visibility chip, a *new* tag, a comment count, and any like, hype or follow control.

### §46.5 Filters

A row above the columns: **Namespace**, **Impact area** and **Topic** selects, then two
buttons, **Involving me** and **Following**, each pressed or not (`aria-pressed`, the
`.sort-toggle` look of §2.2), and, while any filter is set, **Clear filters**, which
removes all five. Every filter narrows, and they combine with *and*. All five are
applied by the server, and the counts follow them (decision 17).

- **Namespace** — *All namespaces*, then every namespace that has at least one card on
  the viewer's board before any filter is applied, written as on the cards (`/<slug>`)
  and in alphabetical order. It therefore names nothing the cards do not already show,
  and it lists an archived namespace while that still has cards. `namespaceId=<id>`.
- **Impact area** — the gallery's select (§13.1): the active impact areas.
  `impactAreaId=<id>`.
- **Topic** — the gallery's select (§34.6): *All topics*, then the active topics, and
  absent while no topic is active and none is selected. A retired topic's id still
  filters and is not offered to pick. The board has no filtered header, so while `topic`
  holds a retired topic — one a muted chip set, or one retired while it was the filter —
  the select is shown with that topic as one extra, selected option after the active
  ones, *"<Name> (retired)"*; *All topics* clears it and the extra option goes with it.
  Its name comes from `GET /api/topics/:id` (§34.9), which answers for a retired topic
  too. `topic=<id>`.
- **Involving me** — the viewer is a current member of the solution's team or of its
  challenge's team (§39), or is the challenge's assignee. `involving=1`. It includes
  the viewer's own anonymous items, which stay masked: the filter changes only what
  that viewer sees, as the gallery's **Mine** tab does.
- **Following** — the viewer follows the solution or its challenge (§12.3), automatic
  follows included. `following=1`.
- **One parser.** `@innobox/shared/implementation-board` parses the five parameters for
  the API and for the page. An id is malformed when it is not a UUID, the empty string
  included; a toggle is malformed when its value is anything but `1`. The first
  occurrence of a repeated parameter is read, and unknown parameters are ignored. The
  API answers **400** when any of the five is malformed; the page never sends one.
- **In the URL.** The page keeps the five parameters in the address as the viewer
  changes them, so a filtered board can be bookmarked and shared. It replaces the
  current history entry, as the gallery's topic filter does (§34.6), and leaves
  parameters that are not the board's alone. It checks the address's values once, when
  the page loads and whenever the address changes other than through the filter row:
  before it reads, it drops a malformed value; after the first read it drops a
  `namespaceId` that the answer's `namespaces` does not list, an impact area that is not
  among the active ones, and a topic for which `GET /api/topics/:id` answers 404 — and,
  if it dropped any, reads once more without them, still showing *"Loading the
  board…"*. A dropped value is removed from the address as well.
- **A filter stays put.** After that check no re-read changes a filter (§46.8). When the
  selected namespace's last card leaves, the Namespace select keeps that namespace as
  its value, with the `/<slug>` it already showed, and the board reads *"No cards match
  these filters."*; the namespace leaves the options once the viewer picks another. The
  board never widens by itself.
- **No oracle.** The server checks no id against its table. A well-formed id that
  matches no card the viewer can see gives empty columns and the same `namespaces`,
  whether the namespace does not exist, is hidden from the viewer or simply has no cards
  — one answer for all three (invariant 2). Topics and impact areas are reference data
  every signed-in user may read, so the page's lookups say nothing about any card.
- **Narrowing only.** No filter shows a card the viewer could not otherwise see:
  *Involving me* does not bring back a card whose challenge its author can no longer
  open.

### §46.6 Who can move a card

| The viewer | Moves the board offers |
|---|---|
| A **platform admin**, or a **namespace admin** of the challenge's namespace | From an in-progress column: each of the other three in-progress columns, and *Implemented*. From *Implemented*: none. Every one is an override (`override: true`), forward or backward, on their own solution too. |
| A **committee member** of the challenge's namespace who is not an author of the solution, or the challenge's **assignee** | The next columns of §8.2 only: *Accepted internally* → *Waiting for resources*; *Waiting for resources* → *In implementation*; *In implementation* → *External acceptance* or *Implemented*; *External acceptance* → *Implemented*. Enforced (`override: false`). |
| Everyone else who can see the card | None. |

- **The bar on one's own solution** is §39.5's: a committee member who is an author of
  the solution has no moves, unless they are also the challenge's assignee, who keeps
  the assignee's.
- **Both an admin and a committee member** gets the admin's list.
- **"Everyone else"** includes an admin or committee member of another namespace, an
  innovation board member (§45) and the authors of the solution and of the challenge.
- **Per viewer, from the server.** Each card in the response carries `moves`, the
  statuses this viewer may move it to, in board order and usually empty, and — only
  when `moves` is not empty — `moveMode`: `"override"` for a platform or namespace
  admin, `"enforced"` for a committee member or the assignee. `moveMode` serves the
  first-use report alone (§46.7); it is never sent back, and the endpoint decides the
  mode from the caller's role at the move, as before (§7.2). The page never works
  `moves` out itself. A card with no moves has no **Move to…** button, no drag
  affordance, no disabled control and no line saying why. The one reason a person might
  look for — a committee member who is an author of the solution — is given on the
  detail page (§13.1).
- **Limits of the board, not of the endpoint** (decision 7). `PATCH
  /api/solutions/:number` keeps accepting everything §8.2 allows. Rejecting an accepted
  solution, sending it back to `valid` and moving it out of `implemented` stay on the
  detail page.
- **Roles are read per request** (§4.2). A person whose role has changed since the board
  was read is refused at the move: **403** when no review right is left, and **422**
  when the move was one only an admin may make and the person is now only a committee
  member or the assignee (§46.8). A move that is still a legal arrow for them goes
  through as an enforced one.

### §46.7 Moving a card

- **The menu.** **Move to…** is a button on the card (`aria-haspopup="menu"`,
  `aria-expanded`) that opens a `.menu-pop` list (§2.2) with `role="menu"`. Its items
  are the card's `moves` as column names, in board order — never the card's own column,
  never *Rejected*. The button is the same whether it holds one item or four. Opening
  the menu puts focus on its first item; Up and Down move through the items, Enter or
  Space picks one, and Escape, Tab or a click outside closes the menu and returns focus
  to the button. The list is drawn in an overlay layer, so a column never clips it (as
  in §14.1).
- **Dragging** is offered only in the five-column layout and only to a mouse or a
  trackpad: a drag starts only from a press whose `pointerType` is `"mouse"` (the §13.8
  rule), so a finger or a pen never drags a card — on a touch-screen laptop either —
  and uses the menu instead. A drag never starts from the card's title, a chip, a bubble
  or the menu button. While a card is dragged, the columns in its `moves` are outlined in
  the accent colour as targets, and the others are dimmed and take no drop. A drop on a
  target does exactly what the same menu item does. A drop on the card's own column, on
  a dimmed column or outside the columns, and Escape, put the card back and send
  nothing. A column scrolled out of view is reached through the menu; dragging adds no
  scrolling of its own. Dragging needs no new dependency.
- **No drop position** (decision 10). A moved card takes its place by the column's
  order — the bottom of an in-progress column, since it has just arrived, and the top
  of *Implemented* — and is scrolled into view.
- **A moved card is always shown to its mover.** On a phone, the section it moves into
  opens if it was closed. When its place lies below the cards its column is showing,
  the column shows down to it, as **Show 30 more** would, and keeps showing that many
  (§46.3). When its place lies beyond the 100 cards a read carries, it cannot be shown:
  it leaves its old column, the new column's count includes it, and the live region
  says *"SOL-34 moved to In implementation. It is below the first 100 cards of that
  column."* This applies to the viewer's own move only; a card someone else moved
  arrives silently and opens nothing (§46.8).
- **Into *Implemented*,** by menu or by drop, the browser's confirm dialog (§2.2) asks
  first: *"Mark SOL-34 as implemented? This solves CH-12, closes its other open
  solutions as not selected and tells the people involved. It can't be undone from the
  board."* For a card whose challenge is already `solved` (§46.2) it reads instead
  *"Mark SOL-34 as implemented? CH-12 is already solved. This closes its other open
  solutions as not selected and tells the people involved. It can't be undone from the
  board."* Cancel leaves the card where it was. No other move asks (decision 8), and the
  detail page asks nothing, as before.
- **The request** is `PATCH /api/solutions/:number` with the new `status` and the two
  base statuses of §46.8, taken from the card as the last read gave it.
- **While it is in flight.** A move other than into *Implemented* shows at once: the
  card slides to its new column (about 200 ms; no motion under
  `prefers-reduced-motion: reduce`), and both columns' counts change with it. A move
  into *Implemented* waits in its column for the answer. Until the answer comes, that
  card cannot be dragged and its **Move to…** button is `aria-disabled` — not
  `disabled`, so it keeps focus — and does not open; the other cards stay usable.
- **Afterwards.** On success a polite live region says *"SOL-34 moved to In
  implementation."* and the board re-reads at once (§46.8). Until that read lands the
  card stays in its new column with its time in stage counted from now and with no
  **Move to…** and no drag: its new `moves` and `statusChangedAt` come from that read,
  never from the `PATCH` answer, so a second move of the same card always sends base
  statuses the server has just given. Focus goes to the card's title in its new column,
  or to that column's heading when the card cannot be shown (above) — the heading takes
  focus from script only (`tabindex="-1"`; on a phone it is the section's button). When
  the read lands and the card has moves, focus goes on to its **Move to…** button,
  unless the viewer has moved focus elsewhere meanwhile. If that read fails, the card
  stays without its menu until a read succeeds.
- **On a refusal** the card returns (§46.8) and focus stays with it: on its **Move to…**
  button once it is back, on its title when the re-read leaves it no moves, and on the
  heading of the column it was in when the re-read no longer holds it. A re-read never
  moves focus otherwise.
- **What a move does** is what §8.2 says of any solution status change: the
  `solution.status_changed` audit row, a new `status_changed_at`, event 3 and the §43.4
  check; a move into *Implemented* also runs the §8.3 cascade. An admin's move is an
  override whichever way it goes, because the mode follows the role (§7.2). A backward
  move restarts the time in stage and tells people like any other move.
- **No undo** (decision 11). An admin corrects a mistaken move by moving the card back
  — a second change, with its own audit row and its own notice. A committee member or
  an assignee, who can only move forward, asks an admin.
- **First use.** A successful move from a card whose `moveMode` is `"enforced"` reports
  the `review` feature (§13.10), as the detail page's enforced control does; a move
  from an `"override"` card reports nothing, also when the admin is a committee member
  too.

### §46.8 Out-of-date cards and the live refresh

- **Base statuses.** `PATCH /api/solutions/:number` accepts two optional fields:
  **`baseStatus`**, the solution's status as the mover's page showed it, and
  **`baseChallengeStatus`**, its challenge's status as that page showed it. The board
  always sends both. The detail page sends neither and behaves as before.
- **The refusal.** When either is sent and is no longer current, the change is refused
  — **409**, `code: "stale_status"`, *"This solution has changed since you loaded it.
  Reload to see where it stands."* — and nothing is written: no audit row, no event, no
  cascade. A mismatch refuses even when the requested status is the one the solution
  already has, so the second of two people making the same move is told the truth
  instead of seeing a success that did nothing.
- **One transaction.** A status `PATCH` finds the solution and its challenge by number,
  opens a transaction and locks, `FOR UPDATE`, **the challenge's row first and then the
  solution's** — the order the §10.3 delete and the trash purge already take them — so
  every status change under one challenge queues on the challenge's row. Everything
  those rows decide is then taken from the rows as read under the lock: whether either
  is in the trash, the challenge's namespace, visibility and assignee and the solution's
  team (behind the 404 and the 403), the two statuses compared with the base fields, and
  the status the move is judged against. The first read decides nothing but which rows
  to lock, and a solution gone by then is the 404. The caller's roles are resolved as
  on every request and are not locked. A move into `implemented` locks and reads the
  sibling solutions it closes after both rows, in id order, so a sibling changed a
  moment earlier is closed from the status it really had. Two people who confirm at the
  same moment therefore cannot both land, a move cannot land on an item trashed a moment
  earlier, every audit row's `before` — the solution's, the challenge's and each closed
  sibling's — is the status that was replaced, and two status changes under one
  challenge never wait on each other in a cycle. This holds for every status `PATCH`,
  with or without the base fields, from the board and from the detail page alike; the
  `GET`, `PUT` and `DELETE` on the same path are unchanged.
- **Lock order.** Every transaction that locks a solution's row together with its
  challenge's takes the challenge's first. The author's withdraw of a solution (§10.1)
  takes the same two locks in the same order and judges "not terminal" against the
  status it reads under them, so a withdraw that crosses a move into *Implemented* gets
  that route's existing refusal, and its audit row's `before` is likewise the status
  that was replaced; it takes no base fields, since a withdraw is legal from every
  status that has a card. A hype on a solution (§26.2) locks the challenge's row, then
  the solution's.
- **Order of checks (§2.4).** **404** for a solution the caller cannot see; the shared
  **409** for one in the trash; **403** for a caller with no review right, and for a
  committee member on their own solution (§39.5); then the **409** above; then **422**
  for a committee member's or assignee's target that is no legal arrow (§8.2); then the
  **409** of the single-winner gate (§8.3), which no board move can reach, because a
  card already holds the slot. So the base fields tell a caller nothing they could not
  already read: whoever cannot see the solution gets the 404, and whoever may not move
  it the 403, whatever the fields carry. A `baseStatus` that is not a solution status,
  or a `baseChallengeStatus` that is not a challenge status, is **400**, like a bad
  `status`.
- **What the mover sees.** The board shows one of three toasts — the shared `.toast`
  (`role="status"`), announced once — and never the API's own message; the §46.7 live
  region says nothing on a refusal. On a **404** and on any **409** — `stale_status`,
  the trash's, or any other, which the board does not tell apart: the card returns, the
  board re-reads at once, and the toast reads *"That card changed while you were looking
  at it. The board is up to date now."* — the same words for all of them, so the message
  never says why a card is gone (invariant 2). On a **403** or a **422** (§46.6): the
  card returns, the toast reads *"You can no longer move this card."*, and the board
  re-reads at once, so the menu shows the moves the person has now. On a **401** the
  card returns, the live refresh stops and the session's end is handled as everywhere
  else (§3). On a **429**, a **400**, a **5xx**, a network failure or any other answer:
  the card returns, the toast reads *"That didn't save. Please try again."*, and nothing
  is re-read. Whatever the answer, the card is released when it comes: it can be
  dragged and its menu opened again.
- **System log.** A stale move is recorded like every other 409 (§14.7).
- **Live refresh** (decision 13). While the page is open and its tab is visible, it
  re-reads `GET /api/implementation-board` with the current filters every 30 seconds
  (`IMPLEMENTATION_BOARD_REFRESH_MS`). It pauses while the tab is hidden and reads at
  once when it is visible again. It skips a tick while one of the viewer's own moves is
  in flight, while a card is being dragged, and while a **Move to…** menu or the
  confirmation is open. When the last of those ends it reads once, if a tick was
  skipped or an answer dropped meanwhile; closing a menu otherwise costs no request.
  Every "re-reads at once" in this section and in §46.7 waits the same way: with
  several moves in flight the board re-reads once, after the last is answered.
- **Which answer is applied.** An answer is applied only when it answers the latest
  read the page sent, none of the viewer's moves was sent or answered after that read
  was sent, no card is being dragged and no menu or confirmation is open. Any other
  answer is dropped, so no card moves or disappears under an open menu or a drag. A
  failed read keeps the cards and tries again at the next tick; a 401 stops it.
- **Other people's changes** are applied silently: a card that moved slides to its
  column, one that left disappears and a new one fades in, with no announcement. A
  re-read keeps the scroll position, which sections are open or closed (§46.3), how many
  cards each column is showing, and the filters as the viewer set them (§46.5).
- **Presence and monitoring.** The read is not on the §14.5 allowlist: the read that
  opens the page is the same route and method as the ones that repeat every 30 seconds,
  so the allowlist cannot tell them apart. Neither opening the board nor leaving it open
  therefore counts as activity or sets a location, and the board has no location
  category of its own — the under-count §14.5 accepts. A move stamps presence as any
  solution status change does, locating the mover at that solution. The page is
  *Implementation board* in the §14.12 route registry, and its re-reads count as the
  page's own work there.

### §46.9 Notifications

Nothing is new here: no event, no preference, no template. A move sends what the same
status change sends from the detail page (§12.1).

- **Between the in-progress columns,** in either direction: event 3, to the people and
  under the preferences of §12.1 — never to the mover.
- **Into *Implemented*:** event 3 for the solution and event 8 for the auto-close
  (§8.3), and with them what the cascade already brings — the `solution.implemented`
  channel post (§12.4), the points of a first implementation (§23.2) and an invitation's
  payoff (§40.5). Two things come only when they are due. The `challenge.solved` post is
  sent only when the challenge really enters `solved`; a card under a challenge that is
  already `solved` (§46.2) posts `solution.implemented` alone. For a challenge accepted
  from the public form, the submitter's outcome mail goes only if none has gone before
  (§24.7).
- **Events 4 and 5 cannot arise:** the board neither rejects nor asks for improvements.
- **Not coalesced.** Three moves of one card are three notices; a daily or weekly
  digest folds them, as it folds any status changes (§12.1).
- **Following is unchanged.** The board has no follow control and changes no follow. A
  viewer who follows only the challenge finds the card under *Following*, yet hears of
  it only when it is implemented (event 8): event 3 goes to the solution's followers
  (§12.3).
- **Nothing is marked read** by opening the board or moving a card. The board is outside
  the Challenges surface (§13.1): its cards carry no *new* tag, and neither being on the
  board nor its re-read advances `challenges_seen_at`. The §13.1 leave rule is
  unchanged, and the board is an ordinary destination under it: going to the board from
  the gallery or from a challenge's page is a leave like any other.

### §46.10 Visibility, anonymity and lifecycle

- **Invariant 2.** The board is a per-viewer surface (§4.3). Cards, column counts and
  the namespace options all come from one `where` clause, built from the two shared SQL
  forms of §4.3 — the challenge predicate and the solution predicate, each carrying its
  own row's trash rule — so a new filter cannot forget either. No response carries a
  count of hidden cards, a total across viewers or an unfiltered figure beside a
  filtered one. There is no exception for a solution's authors or an assignee who can
  no longer see the challenge.
- **Restricted content.** The card of a `namespace` or `people` challenge exists only
  for those who can open that challenge. A card carries no visibility chip, as a
  gallery card carries none; the detail page shows it.
- **Invariant 3.** The author on a card is masked as on the detail page, by the same
  code. `moves` and `moveMode` are worked out per viewer and seen by nobody else. A
  committee member sees no menu on their own solution, anonymous or not; that difference
  shows only on their own screen, as `canHype` does (§26.3). Nothing on the board says
  who else can move a card, or who moved it last.
- **Home (§13.2).** The spotlights and the solution tiles follow their own rule: they
  count a solution under any challenge the viewer can see, whatever that challenge's
  status and however long ago it was implemented. They can show a solution that is not
  on the board, and a number that is not a column's count.
- **The innovation board (§45)** changes nothing here: no pre-review status has a
  card.
- **Trash (§10.4).** A trashed solution, or one under a trashed challenge, has no card
  — for platform admins too; the trash page is where it is found. It returns on restore
  in the column of the status it kept (§46.2).
- **Delete (§10.3).** The card goes with the rows. Deleting the implemented solution
  reverts its challenge to `valid` (§8.3), and nothing is left on the board.
- **Moved on the detail page.** A solution an admin moves out of `implemented` there
  shows in the column of its new status at the next read, under a challenge that stays
  `solved` (§8.3). Moving it into *Implemented* again is a new implementation: the
  confirmation in its already-solved wording (§46.7), events 3 and 8 and the
  `solution.implemented` post come again, and its 90 days start again; the
  `challenge.solved` post, the submitter's outcome mail and the points do not (§8.3).
- **Archived namespace (§4.1).** Its cards stay and move as usual: archiving blocks new
  submissions, not progress.
- **Deactivation and erasure (§3).** A deactivated author or assignee shows greyed and
  an erased one as *Deleted User* (§13.6). Nothing about the board is stored per
  person, so there is nothing to erase.
- **Likes and hype** on a card follow their own rules (§8.3, §26.3): the board only
  reads them.

### §46.11 Agents (MCP)

No tool reads the board or moves a card. Every status change but the author's resubmit
is web-only (§25.6), and `get_challenge` and `get_solution` carry a solution's status
as before. Still 15 tools. No AI task (§22) reads the board.

### §46.12 Data model

**No migration.** No table, column, index, notification type, settings key or grant.

- **`solutions.status_changed_at`** (§5) gains three readers: a card's time in stage,
  its place in its column, and the start of an implemented card's 90 days.
- **The one-card rule** rests on the existing unique index behind invariant 7, which
  covers exactly the board's five statuses (§8.3).
- **`@innobox/shared/implementation-board`** holds the five columns in order,
  `IMPLEMENTATION_BOARD_WINDOW_DAYS = 90`, `IMPLEMENTATION_BOARD_REFRESH_MS = 30_000`,
  `IMPLEMENTATION_BOARD_PAGE = 30`, `IMPLEMENTATION_BOARD_COLUMN_MAX = 100`, the query
  parser, the rule for which moves a viewer has on a card and in which mode, the
  on-board rule, the two orders, the time-in-stage wording and every string the board
  shows.

### §46.13 API, audit, tests

- **API (§16).**
  - `GET /api/implementation-board` — any signed-in user. Query: `namespaceId`,
    `impactAreaId`, `topic`, `involving=1`, `following=1`; a malformed id, or a toggle
    value other than `1`, is **400** (§46.5). Response: `{ columns: [{ status, total,
    cards }], namespaces: [{ id, slug }] }` — the five columns always present, in board
    order; `total` the column's count for this viewer under the filters, never capped;
    `cards` its first 100, in the column's order; `namespaces` the Namespace filter's
    options (§46.5), worked out before any filter. A card carries `number`, `status`,
    `statusChangedAt`, `author` and `authors` (the masked shape, §39.7), `likeCount`,
    `hype` (only while hype is on), `moves`, `moveMode` (only with a non-empty
    `moves`), and of its challenge `challengeNumber`, `challengeTitle`,
    `challengeStatus`, `namespaceSlug`, `impactAreaName`, `topics` (`[{ id, name,
    active }]`, the gallery row's shape, §34.9) and `assigneeId` /
    `assigneeDisplayName` / `assigneeActive` / `assigneeScrubbed`.
  - `PATCH /api/solutions/:number` accepts the optional `baseStatus` and
    `baseChallengeStatus` (§46.8). Without them its answers are unchanged; with or
    without them it reads under the §46.8 lock.
  - Nothing under `/api/admin`, and no change to the challenge detail payload, the
    gallery's read or `/api/me`. The gallery's `tab` address parameter (§13.1) belongs
    to the page, which passes the API only a tab it knows; `GET /api/challenges` already
    takes a `tab` of its own and is unchanged, its **400** for an unknown value
    included.
- **Audit (§15).** No action of its own. A move is the ordinary
  `solution.status_changed` row, with the §8.3 cascade rows for a move into
  `implemented`; no row says a move came from the board; a refused move writes nothing;
  and reading the board is not audited.
- **Tests.**
  - *Unit:* the moves a viewer has on a card, for each role and each column — an admin
    gets the three other in-progress columns and `implemented`, and none from
    `implemented`; a committee member and an assignee get the legal arrows without
    `rejected`; a committee member who is an author gets none, one who is also the
    assignee gets the assignee's; an admin who is also a committee member gets the
    admin's; anyone else none — and `moveMode`: `override` for an admin, also one who
    is a committee member or the assignee, `enforced` for a committee member and an
    assignee, absent with no moves. The on-board rule over every pair of solution and
    challenge status. The 90-day edge, a second inside and a second outside. Both
    orders, ties included. The time-in-stage wording under a day, at one day, at
    several, for a status change later than the given instant, and in *Implemented*.
    The query parser: each filter; an id that is not a UUID, an empty id and a toggle
    value other than `1` are malformed; a repeated parameter reads its first value; an
    unknown parameter is ignored. The page's checks of its address: a namespace not
    among the options, an unknown impact area or topic, and a retired topic, which
    stays and shows as *"<Name> (retired)"*. The **Show 30 more** step, its shorter
    last step and the *"Showing 100 of 140"* line; the place of a moved card in a
    column of 29, 30 and 100 cards — shown, revealed past the first 30, and not shown.
    The client's move: shown in its new column at once and returned on a refusal, held
    in its column into `implemented` until the answer; the toast for each answer of
    §46.8 and which of them re-read. The refresh under fake timers: a read every
    `IMPLEMENTATION_BOARD_REFRESH_MS` while visible, none while hidden and one at once
    on return; a tick skipped while a move is in flight, a card is dragged, or a menu
    or the confirmation is open, with one read when that ends; an answer that is not
    the latest, or older than one of the viewer's moves, dropped; a failed read keeps
    the cards; a 401 stops it. Both confirmation texts and the live-region texts. A
    press with `pointerType` `touch` or `pen` starts no drag. The gallery's `tab`
    reader (§13.1): `mine`, `completed`, absent, and any other value as **Open**.
    Presence is silent for `GET /api/implementation-board`.
  - *Integration:* a viewer reads the card of an `org` challenge; an outsider gets no
    card of a `namespace` or a `people` challenge, and neither `total` nor `namespaces`
    counts it, while a member gets all three; an anonymous author is masked and a team
    comes as `authors`; `hype` is absent while hype is off; an in-progress card under a
    `solved` challenge is there; a card goes when its challenge is rejected, withdrawn
    or sent back to review, and comes back with it; a trashed solution has no card, for
    a platform admin too, and returns on restore; an implemented card is there at 89
    days and gone at 91; both orders; `total` follows each filter and exceeds a capped
    `cards`; `namespaces` is the same under every filter, lists an archived namespace
    that still has cards, and is in alphabetical order; a retired topic's id still
    filters; *Involving me* for a member of the solution's team, a member of the
    challenge's team, the assignee and the author of an anonymous solution, and no card
    for an author who can no longer see the challenge; *Following* by a follow of the
    solution and by a follow of the challenge; a malformed id and a toggle value other
    than `1` are each 400; an unknown id gives empty columns, and a `namespaceId` whose
    namespace exists but is hidden answers exactly as one that does not exist; `moves`
    and `moveMode` for each role. On the `PATCH`: a matching `baseStatus` and
    `baseChallengeStatus` apply the move; a stale `baseStatus` is 409 `stale_status`
    with no audit row and no outbox row, also when the target equals the current
    status; a stale `baseChallengeStatus` is 409 and a challenge rejected a moment
    earlier stays rejected; a caller who cannot see the solution gets the 404 whatever
    the base fields carry, and a platform admin's move on a trashed solution is the
    trash's 409 and not `stale_status`; the 403 comes before the `stale_status` 409 and
    that 409 before the 422; a base value that is not a status is 400; without the
    fields the route answers as before; of two simultaneous moves from the same base
    one lands and the other is 409; two simultaneous changes sent without the base
    fields write audit rows whose `before` is in each case the status replaced; a move
    into `implemented` and a simultaneous change of a sibling both answer without a
    5xx, and the sibling ends `not_selected`; a move while its challenge is being
    trashed is judged on the committed row; an author's withdraw crossing a move into
    `implemented` is refused; a board move writes the same audit row as a detail-page
    move; a move into `implemented` runs the cascade and writes events 3 and 8; under a
    challenge that is already `solved`, `solution.implemented` is enqueued,
    `challenge.solved` is not and no points are awarded; three moves write three
    event-3 rows.
  - *E2e:* an admin opens **Implementation** from the sidebar and finds SOL-…
    in *Accepted internally*; **Move to…** → *In implementation* puts it there, reading
    *"Less than a day in this stage"*; user B, who has no role, opens the board, sees
    the card and has no **Move to…**; the admin moves it to *Implemented*, first
    cancels the confirmation and finds the card still in its column, then accepts it,
    and the challenge's page reads *Solved*; the link under *Implemented* opens the
    gallery on **Completed**; Home's **See the implementation board** and Quick start's
    link both open the board.
