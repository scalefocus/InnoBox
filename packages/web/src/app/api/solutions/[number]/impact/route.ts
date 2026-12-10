// PUT/DELETE /api/solutions/:number/impact (INNOBOX_SPEC.md §48.12): record or replace what an
// implemented solution delivers each year, and — for an admin — remove the record. Order of
// answers: 404 for a caller who cannot see the solution and while impact tracking is off, 403 for
// one who may not record, then 422 for a malformed body and the 409s (the trash, a solution that
// is not `implemented`, a stale copy). A real change tells the assignee and the namespace's admins
// after commit (§12.1 event 32); a save that changes nothing tells nobody.
import { IMPACT_COPY, parseBaseUpdatedAt, parseImpactInput } from "@innobox/shared";
import { requireUser, resolveRolesForUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { readJsonObject, trashedResponse } from "@/lib/http";
import { logNotifyFailure, notifyImpactChanged } from "@/lib/notify-events";
import { rateLimit } from "@/lib/rate-limit";
import { withSystemLog } from "@/lib/system-log";
import { isEntityNumber } from "../../../challenges/validation";
import { clearImpact, impactAccess, recordImpact } from "../../impact";

export const dynamic = "force-dynamic";

const notFound = () => Response.json({ error: "solution not found" }, { status: 404 });

async function handlePUT(req: Request, context: { params: Promise<{ number: string }> }): Promise<Response> {
  const gate = await requireUser();
  if (!gate.ok) return gate.response;
  const limited = rateLimit(gate.user.id, "mutation");
  if (limited) return limited;
  const { number } = await context.params;
  if (!isEntityNumber(number)) return notFound();

  const read = await readJsonObject(req);
  if (!read.ok) return read.response;
  const actor = { userId: gate.user.id, roles: gate.user.roles };

  // The 404 and the 403 come before any answer about the body, so a bad request tells nobody that
  // a solution they cannot see exists.
  const access = await impactAccess(pool, actor, number);
  if (access === "not_found") return notFound();
  if (access === "forbidden") return Response.json({ error: IMPACT_COPY.forbidden }, { status: 403 });

  const base = parseBaseUpdatedAt(read.value.baseUpdatedAt);
  if (!base.ok) return Response.json({ error: base.error }, { status: 400 });
  const parsed = parseImpactInput(read.value);
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 422 });

  const result = await recordImpact(pool, actor, number, parsed.value, base.value);
  switch (result.status) {
    case "ok":
      if (result.change !== "unchanged") {
        await notifyImpactChanged({ pool, actorId: gate.user.id, resolveRoles: resolveRolesForUser }, result.solutionId, result.change).catch(
          logNotifyFailure("impact notification failed"),
        );
      }
      return Response.json({ impact: result.impact });
    case "not_found":
      return notFound();
    case "forbidden":
      return Response.json({ error: IMPACT_COPY.forbidden }, { status: 403 });
    case "trashed":
      return trashedResponse();
    case "not_implemented":
      return Response.json({ error: IMPACT_COPY.notImplemented, code: "not_implemented" }, { status: 409 });
    case "stale":
      return Response.json({ error: IMPACT_COPY.stale, code: "stale_impact" }, { status: 409 });
  }
}

async function handleDELETE(_req: Request, context: { params: Promise<{ number: string }> }): Promise<Response> {
  const gate = await requireUser();
  if (!gate.ok) return gate.response;
  const limited = rateLimit(gate.user.id, "mutation");
  if (limited) return limited;
  const { number } = await context.params;
  if (!isEntityNumber(number)) return notFound();

  const result = await clearImpact(pool, { userId: gate.user.id, roles: gate.user.roles }, number);
  switch (result.status) {
    case "ok":
      await notifyImpactChanged({ pool, actorId: gate.user.id, resolveRoles: resolveRolesForUser }, result.solutionId, "cleared").catch(
        logNotifyFailure("impact notification failed"),
      );
      return new Response(null, { status: 204 });
    case "not_found":
      return notFound();
    case "no_record":
      return Response.json({ error: "no impact is recorded for this solution" }, { status: 404 });
    case "forbidden":
      return Response.json({ error: IMPACT_COPY.clearForbidden }, { status: 403 });
    case "trashed":
      return trashedResponse();
    case "not_implemented":
      return Response.json({ error: IMPACT_COPY.notImplemented, code: "not_implemented" }, { status: 409 });
  }
}

// §14.7: every handler is wrapped so refused requests and failures are recorded in the system log.
export const PUT = withSystemLog("/api/solutions/[number]/impact", handlePUT);
export const DELETE = withSystemLog("/api/solutions/[number]/impact", handleDELETE);
