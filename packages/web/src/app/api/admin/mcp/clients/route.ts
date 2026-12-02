// GET/POST /api/admin/mcp/clients (INNOBOX_SPEC.md §47.9, §47.11, §47.16). Platform admin only (403
// for everyone else, namespace admins included).
//   GET  — the approved clients; the clients that registered themselves before approval was
//          required (the 200 most recently used, waiting ones first, plus the total), with *first
//          opened by* — which nobody else, and no agent tool, is ever given; and the waiting list of
//          identity URLs.
//   POST — approve a client: `{ source: "metadata", url, redirectUris, clientName?, app? }` fetches
//          the identity document AGAIN and accepts only ticked addresses it lists (never the list
//          the browser sent); `{ source: "manual", clientName, redirectUris, app? }` issues a client
//          ID. 201 with the client; 409 `client_exists` for an identity URL that already has a row;
//          422 `{ error, detail }` for anything invalid. Audited `mcp.client_approved`. A metadata
//          approval draws on the `mcp-client-fetch` bucket (it fetches from the internet), and one
//          for a waiting identity URL tells its first opener (event 30). The logic lives in
//          lib/mcp/client-admin.ts.
import { requirePlatformAdmin } from "@/lib/auth";
import { pool } from "@/lib/db";
import { readJsonObject } from "@/lib/http";
import { createClientFromBody } from "@/lib/mcp/client-admin";
import { listAdminClients } from "@/lib/mcp/store";
import { rateLimit } from "@/lib/rate-limit";
import { withSystemLog } from "@/lib/system-log";

export const dynamic = "force-dynamic";

async function handleGET(): Promise<Response> {
  const gate = await requirePlatformAdmin();
  if (!gate.ok) return gate.response;
  return Response.json(await listAdminClients(pool));
}

async function handlePOST(req: Request): Promise<Response> {
  const gate = await requirePlatformAdmin();
  if (!gate.ok) return gate.response;
  const read = await readJsonObject(req);
  if (!read.ok) return read.response;
  return createClientFromBody(pool, read.value, gate.user.id, { limit: (bucket) => rateLimit(gate.user.id, bucket) });
}

// §14.7: every handler is wrapped so refused requests and failures are recorded in the system log.
export const GET = withSystemLog("/api/admin/mcp/clients", handleGET);
export const POST = withSystemLog("/api/admin/mcp/clients", handlePOST);
