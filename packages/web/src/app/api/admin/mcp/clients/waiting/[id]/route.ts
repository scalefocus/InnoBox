// DELETE /api/admin/mcp/clients/waiting/:id (INNOBOX_SPEC.md §47.16): Dismiss — removes one identity
// URL from the waiting list. Platform admin only, `Origin`-checked by the middleware, the `mutation`
// bucket; 204, or 404 for an unknown id. Not audited: an entry is not a client and grants nothing.
// Nobody is notified.
import { requirePlatformAdmin } from "@/lib/auth";
import { pool } from "@/lib/db";
import { dismissClientRequest } from "@/lib/mcp/store";
import { rateLimit } from "@/lib/rate-limit";
import { withSystemLog } from "@/lib/system-log";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

async function handleDELETE(_req: Request, context: Ctx): Promise<Response> {
  const gate = await requirePlatformAdmin();
  if (!gate.ok) return gate.response;
  const limited = rateLimit(gate.user.id, "mutation");
  if (limited) return limited;
  const { id } = await context.params;
  if (!(await dismissClientRequest(pool, id))) return Response.json({ error: "waiting entry not found" }, { status: 404 });
  return new Response(null, { status: 204 });
}

// §14.7: wrapped so refused requests and failures are recorded in the system log.
export const DELETE = withSystemLog("/api/admin/mcp/clients/waiting/[id]", handleDELETE);
