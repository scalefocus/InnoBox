// GET /api/me/agents (INNOBOX_SPEC.md §25.9, §47.8, §47.11): the AI agents page — the server URL,
// whether agent access is on, whether restricted content is shared, the caller's live connections
// (each marked `unreviewed` when its client registered itself and isn't approved), and the
// approved clients the Connect blocks render from: one per tool tag (null, blocked, or usable with
// the client ID a tool must paste — never a `metadata` client's URL) plus the untagged others. A
// client ID is an identifier, not a credential. Any authenticated user; while access is off the
// connections are still listed so they can be revoked.
import { publicBaseUrl } from "@innobox/shared/public-url";
import { requireUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { mcpResource } from "@/lib/mcp/oauth";
import { getMcpSettings, listConnections, toolClients } from "@/lib/mcp/store";
import { withSystemLog } from "@/lib/system-log";

export const dynamic = "force-dynamic";

async function handleGET(): Promise<Response> {
  const gate = await requireUser();
  if (!gate.ok) return gate.response;
  const [settings, connections, clients] = await Promise.all([getMcpSettings(pool), listConnections(pool, gate.user.id), toolClients(pool)]);
  const base = publicBaseUrl();
  return Response.json({
    enabled: settings.enabled,
    serverUrl: base ? mcpResource(base) : "",
    restrictedShared: settings.restrictedContentEnabled,
    connections,
    clients,
  });
}

// §14.7: every handler is wrapped so refused requests and failures are recorded in the system log.
export const GET = withSystemLog("/api/me/agents", handleGET);
