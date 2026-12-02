// The shared handler behind POST /api/admin/mcp/clients/:id/verify and …/unverify (INNOBOX_SPEC.md
// §25.14). Platform admin only (403 for namespace admins); an unknown client is a 404; the updated
// row is in the response. After a Verify that released a held client commits, the first person who
// tried to connect it is told (§12.1 event 30) — a failed notice never fails the verification.
import { requirePlatformAdmin } from "@/lib/auth";
import { pool } from "@/lib/db";
import { notifyClientVerified } from "@/lib/mcp/hold";
import { setClientVerified } from "@/lib/mcp/store";
import { rateLimit } from "@/lib/rate-limit";
import { withSystemLog } from "@/lib/system-log";

export function verifyRoute(verified: boolean) {
  return withSystemLog(`/api/admin/mcp/clients/[id]/${verified ? "verify" : "unverify"}`, async (_req: Request, context: { params: Promise<{ id: string }> }) => {
    const gate = await requirePlatformAdmin();
    if (!gate.ok) return gate.response;
    const limited = rateLimit(gate.user.id, "mutation");
    if (limited) return limited;
    const { id } = await context.params;
    const result = await setClientVerified(pool, id, verified, gate.user.id);
    if (!result) return Response.json({ error: "client not found" }, { status: 404 });
    await notifyClientVerified(pool, id, result.releasedFor, gate.user.id).catch((err: unknown) =>
      console.error(JSON.stringify({ level: "error", msg: "client-verified notice failed", error: String(err) })),
    );
    return Response.json({ client: result.client });
  });
}
