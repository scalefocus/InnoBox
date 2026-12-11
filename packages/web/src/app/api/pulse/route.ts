// GET /api/pulse (INNOBOX_SPEC.md §50.11): the namespaces and weeks of namespace pulse briefs the
// caller may read, and whether the pulse is effective. 404 for anyone who may read no brief — never a
// distinguishable answer.
import { requireUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { webAi } from "@/lib/ai";
import { withSystemLog } from "@/lib/system-log";
import { pulseEffective } from "@innobox/shared";
import { listReadablePulse } from "./store";

export const dynamic = "force-dynamic";

async function handleGET(): Promise<Response> {
  const gate = await requireUser();
  if (!gate.ok) return gate.response;
  const namespaces = await listReadablePulse(pool, gate.user);
  if (namespaces.length === 0) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json({ effective: await pulseEffective(pool, webAi()), namespaces });
}

// §14.7: every handler is wrapped so refused requests and failures are recorded in the system log.
export const GET = withSystemLog("/api/pulse", handleGET);
