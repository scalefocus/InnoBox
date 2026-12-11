// GET /api/me/year-in-review/:year (INNOBOX_SPEC.md §49.12): the caller's own recap for one year —
// never anyone else's; no route takes a user id (§49.10). 404 while the feature is off and for an
// unknown year: malformed, not open yet, or before the caller's account (§49.2). Not cached: the
// page holds the caller's anonymous work.
import { parseYearParam } from "@innobox/shared/year-in-review";
import { requireUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { withSystemLog } from "@/lib/system-log";
import { getRecap } from "../store";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };

async function handleGET(_req: Request, context: { params: Promise<{ year: string }> }): Promise<Response> {
  const gate = await requireUser();
  if (!gate.ok) return gate.response;
  const year = parseYearParam((await context.params).year);
  const recap = year === null ? null : await getRecap(pool, { userId: gate.user.id, roles: gate.user.roles }, year);
  if (!recap) return Response.json({ error: "not found" }, { status: 404, headers: NO_STORE });
  return Response.json(recap, { headers: NO_STORE });
}

// §14.7: every handler is wrapped so refused requests and failures are recorded in the system log.
export const GET = withSystemLog("/api/me/year-in-review/[year]", handleGET);
