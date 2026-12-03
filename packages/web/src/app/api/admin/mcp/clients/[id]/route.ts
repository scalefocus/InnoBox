// PATCH/DELETE /api/admin/mcp/clients/:id (INNOBOX_SPEC.md §47.9, §47.11). Platform admin only.
//   PATCH  — any of `clientName`, `app` (null clears it) and `redirectUris`, and `approved: true`
//            for a client that registered itself. For a `metadata` client, `redirectUris` is a
//            Refresh: the identity document is fetched again and only addresses it lists are
//            accepted (the `mcp-client-fetch` bucket). A `self_registered` client's addresses are
//            approved as they are, or it is deleted (422). Audited `mcp.client_approved` /
//            `mcp.client_updated`. The logic lives in lib/mcp/client-admin.ts.
//   DELETE — 204: the client goes, and its grants, tokens and pending consents with it. Audited
//            `mcp.client_deleted` with the live connections it ended.
import { requirePlatformAdmin } from "@/lib/auth";
import { pool } from "@/lib/db";
import { readJsonObject } from "@/lib/http";
import { patchClientFromBody } from "@/lib/mcp/client-admin";
import { deleteClient } from "@/lib/mcp/store";
import { rateLimit } from "@/lib/rate-limit";
import { withSystemLog } from "@/lib/system-log";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

async function handlePATCH(req: Request, context: Ctx): Promise<Response> {
  const gate = await requirePlatformAdmin();
  if (!gate.ok) return gate.response;
  const { id } = await context.params;
  const read = await readJsonObject(req);
  if (!read.ok) return read.response;
  return patchClientFromBody(pool, id, read.value, gate.user.id, { limit: (bucket) => rateLimit(gate.user.id, bucket) });
}

async function handleDELETE(_req: Request, context: Ctx): Promise<Response> {
  const gate = await requirePlatformAdmin();
  if (!gate.ok) return gate.response;
  const limited = rateLimit(gate.user.id, "mutation");
  if (limited) return limited;
  const { id } = await context.params;
  if (!(await deleteClient(pool, id, gate.user.id))) return Response.json({ error: "client not found" }, { status: 404 });
  return new Response(null, { status: 204 });
}

// §14.7: every handler is wrapped so refused requests and failures are recorded in the system log.
export const PATCH = withSystemLog("/api/admin/mcp/clients/[id]", handlePATCH);
export const DELETE = withSystemLog("/api/admin/mcp/clients/[id]", handleDELETE);
