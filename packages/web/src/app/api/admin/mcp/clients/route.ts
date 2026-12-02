// GET /api/admin/mcp/clients (INNOBOX_SPEC.md §25.10, §25.14): the registered AI agent clients —
// name, destinations, state (blocked / verified / waiting / unverified), registration date, first
// opened by, last used and live connections; waiting clients first. Platform admin only — nobody
// else, and no agent tool, is ever given "first opened by".
import { requirePlatformAdmin } from "@/lib/auth";
import { pool } from "@/lib/db";
import { listAdminClients } from "@/lib/mcp/store";
import { withSystemLog } from "@/lib/system-log";

export const dynamic = "force-dynamic";

async function handleGET(): Promise<Response> {
  const gate = await requirePlatformAdmin();
  if (!gate.ok) return gate.response;
  return Response.json({ clients: await listAdminClients(pool) });
}

// §14.7: every handler is wrapped so refused requests and failures are recorded in the system log.
export const GET = withSystemLog("/api/admin/mcp/clients", handleGET);
