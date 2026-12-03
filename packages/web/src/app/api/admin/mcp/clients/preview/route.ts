// POST /api/admin/mcp/clients/preview (INNOBOX_SPEC.md §47.4, §47.11): fetches an identity document
// for a platform admin's Preview and shows its name and every return address — each with where it
// leads, whether InnoBox can use it, and whether its box arrives ticked. `{ url }` previews a new
// client; `{ id }` previews a Refresh of that `metadata` client and adds `current` (its snapshot).
// Writes nothing. 422 `{ error, detail }` names the fetch or validation failure. Platform admin
// only; draws on the `mcp-client-fetch` bucket. The logic lives in lib/mcp/client-admin.ts.
import { requirePlatformAdmin } from "@/lib/auth";
import { pool } from "@/lib/db";
import { readJsonObject } from "@/lib/http";
import { previewClient } from "@/lib/mcp/client-admin";
import { rateLimit } from "@/lib/rate-limit";
import { withSystemLog } from "@/lib/system-log";

export const dynamic = "force-dynamic";

async function handlePOST(req: Request): Promise<Response> {
  const gate = await requirePlatformAdmin();
  if (!gate.ok) return gate.response;
  const read = await readJsonObject(req);
  if (!read.ok) return read.response;
  return previewClient(pool, read.value, { limit: (bucket) => rateLimit(gate.user.id, bucket) });
}

// §14.7: every handler is wrapped so refused requests and failures are recorded in the system log.
export const POST = withSystemLog("/api/admin/mcp/clients/preview", handlePOST);
