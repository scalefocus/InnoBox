// POST /api/pulse/:namespaceId/regenerate (INNOBOX_SPEC.md §50.5, §50.11): rebuilds this week's
// brief in the background — 202. 404 for a caller who may not read it, 403 for a reader who may not
// regenerate, 409 while the pulse is off (or the newest brief is not this week's) or a rebuild is
// already running, 429 at three per namespace per UTC day. Writes no event 35; not audited.
import { requireUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { webAi } from "@/lib/ai";
import { rateLimit } from "@/lib/rate-limit";
import { withSystemLog } from "@/lib/system-log";
import { isUuid } from "../../../challenges/validation";
import { regeneratePulse } from "../../store";

export const dynamic = "force-dynamic";

async function handlePOST(_req: Request, context: { params: Promise<{ namespaceId: string }> }): Promise<Response> {
  const gate = await requireUser();
  if (!gate.ok) return gate.response;
  const limited = rateLimit(gate.user.id, "mutation");
  if (limited) return limited;
  const { namespaceId } = await context.params;
  if (!isUuid(namespaceId)) return Response.json({ error: "not found" }, { status: 404 });

  const result = await regeneratePulse(pool, webAi(), gate.user, namespaceId.toLowerCase());
  switch (result.status) {
    case "accepted":
      return Response.json({ accepted: true }, { status: 202 });
    case "not_found":
      return Response.json({ error: "not found" }, { status: 404 });
    case "forbidden":
      return Response.json({ error: "Only an admin of this namespace can regenerate its pulse." }, { status: 403 });
    case "off":
      return Response.json({ error: "The pulse is switched off, or this week's brief is not the newest." }, { status: 409 });
    case "busy":
      return Response.json({ error: "This pulse is already being regenerated." }, { status: 409 });
    case "capped":
      return Response.json({ error: "Regenerated 3 times today — try again tomorrow." }, { status: 429 });
  }
}

// §14.7: every handler is wrapped so refused requests and failures are recorded in the system log.
export const POST = withSystemLog("/api/pulse/[namespaceId]/regenerate", handlePOST);
