// The namespace pulse's web store (INNOBOX_SPEC.md §49.5, §49.11): who may read which namespace's
// briefs, the per-reader brief, Regenerate and Not a duplicate. The gate is here and in the
// routes; the rows and the entry filter are the shared module's (shared/namespace-pulse*.ts).
//
// Relative imports only (no `@/`) so the gated .dbtest.ts suites run under the plain node runner.
import type { Pool } from "pg";
import {
  PULSE_REGENERATIONS_PER_DAY,
  appendAudit,
  buildPulseBrief,
  canManagePulse,
  canReadPulse,
  canSeeChallenge,
  claimPulseRegeneration,
  dismissPulsePair,
  filterPulseBrief,
  listPulseWeeks,
  loadPulseDismissals,
  loadPulseFacts,
  pulseCitedIds,
  pulseEffective,
  pulsePairInBrief,
  pulseRegenerationsLeft,
  pulseRunFor,
  readPulseBrief,
  type PulseBriefView,
  type RoleSet,
} from "@innobox/shared";
import type { AiClient } from "@innobox/shared/ai";
import { inTransaction } from "../../../lib/db";

export interface PulseViewer {
  id: string;
  roles: RoleSet;
}

/** The namespaces whose briefs the viewer may read by role; null = every namespace (platform admin). */
export function pulseRoleNamespaces(roles: RoleSet): string[] | null {
  if (roles.isPlatformAdmin) return null;
  return [...new Set(roles.grants.filter((g) => (g.role === "namespace_admin" || g.role === "committee") && g.namespaceId).map((g) => g.namespaceId as string))];
}

/** Whether the viewer holds any role that reads briefs at all. */
export function hasPulseRole(roles: RoleSet): boolean {
  const ns = pulseRoleNamespaces(roles);
  return ns === null || ns.length > 0;
}

/** The namespaces and weeks the viewer may read — the pickers; empty for anyone else. */
export async function listReadablePulse(pool: Pool, viewer: PulseViewer): Promise<{ id: string; name: string; weeks: string[] }[]> {
  const ns = pulseRoleNamespaces(viewer.roles);
  if (ns !== null && ns.length === 0) return [];
  return listPulseWeeks(pool, ns);
}

export interface PulseBriefResponse extends PulseBriefView {
  namespaceId: string;
  canRegenerate: boolean;
  regenerationsLeft: number;
  effective: boolean;
}

/** One brief filtered for the viewer, or null — a namespace or week they may not read, or no brief. */
export async function readPulseFor(pool: Pool, ai: AiClient, viewer: PulseViewer, namespaceId: string, week: string | null, now: Date = new Date()): Promise<PulseBriefResponse | null> {
  if (!canReadPulse(viewer.roles, namespaceId)) return null;
  const brief = await readPulseBrief(pool, namespaceId, week);
  if (!brief) return null;
  const { challengeIds, solutionIds } = pulseCitedIds(brief);
  const facts = await loadPulseFacts(pool, challengeIds, solutionIds);
  const dismissed = await loadPulseDismissals(pool, [...facts.challenges.keys()]);
  const view = filterPulseBrief({ brief, ...facts, dismissed, viewer: { userId: viewer.id, roles: viewer.roles } });
  const effective = await pulseEffective(pool, ai);
  const current = brief.weekStart === pulseRunFor(now).weekStart;
  const newest = (await readPulseBrief(pool, namespaceId, null))?.id === brief.id;
  return {
    ...view,
    namespaceId,
    effective,
    canRegenerate: effective && current && newest && canManagePulse(viewer.roles, namespaceId),
    regenerationsLeft: pulseRegenerationsLeft(brief, now),
  };
}

/** Whether the viewer can read at least one published brief (the console card, the menu item). */
export async function canReadAnyPulse(pool: Pool, roles: RoleSet): Promise<boolean> {
  const ns = pulseRoleNamespaces(roles);
  if (ns !== null && ns.length === 0) return false;
  const { rows } = await pool.query(
    `select 1 from pulse_briefs where published_at is not null ${ns === null ? "" : "and namespace_id = any($1::uuid[])"} limit 1`,
    ns === null ? [] : [ns],
  );
  return rows.length > 0;
}

// ── Regenerate ───────────────────────────────────────────────────────────────────────────

/** Namespaces with a Regenerate running in this process (§49.11 409). */
const inFlight = new Set<string>();

export type RegenerateResult = { status: "accepted"; done: Promise<void> } | { status: "not_found" | "forbidden" | "off" | "busy" | "capped" };

/**
 * §49.5 Regenerate: the newest brief only, when it is this week's; a namespace admin of it or a
 * platform admin; while the pulse is effective; three per namespace per UTC day. The rebuild runs in
 * the background (202) and writes no event 34.
 */
export async function regeneratePulse(pool: Pool, ai: AiClient, viewer: PulseViewer, namespaceId: string, now: Date = new Date()): Promise<RegenerateResult> {
  if (!canReadPulse(viewer.roles, namespaceId)) return { status: "not_found" };
  const brief = await readPulseBrief(pool, namespaceId, null);
  if (!brief) return { status: "not_found" };
  if (!canManagePulse(viewer.roles, namespaceId)) return { status: "forbidden" };
  if (!(await pulseEffective(pool, ai)) || brief.weekStart !== pulseRunFor(now).weekStart) return { status: "off" };
  if (inFlight.has(namespaceId)) return { status: "busy" };
  if (!(await claimPulseRegeneration(pool, brief.id, now, PULSE_REGENERATIONS_PER_DAY))) return { status: "capped" };
  inFlight.add(namespaceId);
  const done = buildPulseBrief(pool, ai, { namespaceId, weekStart: brief.weekStart, now, userId: viewer.id, replace: true })
    .then(() => undefined)
    .catch((err: unknown) => {
      console.error(JSON.stringify({ level: "error", msg: "namespace pulse regenerate failed", error: String(err) }));
    })
    .finally(() => inFlight.delete(namespaceId));
  return { status: "accepted", done };
}

// ── Not a duplicate ──────────────────────────────────────────────────────────────────────

export type DismissResult = { status: "ok" } | { status: "not_found" | "forbidden" | "not_in_brief" };

/**
 * §49.5 Not a duplicate: 404 unless the viewer can see both challenges; 403 unless they are a
 * namespace admin of a subject's namespace or a platform admin; 422 unless the pair is in a brief of
 * such a namespace. Idempotent; audited once, on the write that creates the dismissal.
 */
export async function dismissPair(pool: Pool, viewer: PulseViewer, a: string, b: string): Promise<DismissResult> {
  if (a === b) return { status: "not_found" };
  const { challenges } = await loadPulseFacts(pool, [a, b], []);
  const ca = challenges.get(a);
  const cb = challenges.get(b);
  const ctx = { userId: viewer.id, roles: viewer.roles };
  const sees = (c: typeof ca) =>
    !!c && !c.trashed && canSeeChallenge(ctx, { id: c.id, namespaceId: c.namespaceId, visibility: c.visibility, status: c.status, assigneeId: c.assigneeId, authorIds: c.authorIds, trashed: false });
  if (!sees(ca) || !sees(cb)) return { status: "not_found" };
  const managed = [...new Set([ca!.namespaceId, cb!.namespaceId])].filter((ns) => canManagePulse(viewer.roles, ns));
  if (managed.length === 0) return { status: "forbidden" };
  if (!(await pulsePairInBrief(pool, managed, a, b))) return { status: "not_in_brief" };

  const [lower, higher] = Number(ca!.number) <= Number(cb!.number) ? [ca!, cb!] : [cb!, ca!];
  await inTransaction(pool, async (client) => {
    if (!(await dismissPulsePair(client, a, b, viewer.id))) return;
    await appendAudit(client, {
      actorUserId: viewer.id,
      action: "pulse.pair_dismissed",
      targetType: "challenge",
      targetId: lower.id,
      after: { pairedWith: `CH-${higher.number}` },
    });
  });
  return { status: "ok" };
}
