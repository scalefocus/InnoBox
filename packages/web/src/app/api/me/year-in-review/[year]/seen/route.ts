// POST /api/me/year-in-review/:year/seen (INNOBOX_SPEC.md §48.7, §48.12): the caller opened that
// year's page — the seen marker moves up to it (never down), which removes the Home card, and the
// caller's event-31 row for the year is marked read. 204; the same 404s as the recap. An
// own-account display marker: not audited.
import { parseYearParam } from "@innobox/shared/year-in-review";
import { requireUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { withSystemLog } from "@/lib/system-log";
import { isRecapYear, markRecapSeen } from "../../store";

export const dynamic = "force-dynamic";

async function handlePOST(_req: Request, context: { params: Promise<{ year: string }> }): Promise<Response> {
  const gate = await requireUser();
  if (!gate.ok) return gate.response;
  const limited = rateLimit(gate.user.id, "mutation");
  if (limited) return limited;
  const year = parseYearParam((await context.params).year);
  if (year === null || !(await isRecapYear(pool, gate.user.id, year))) return Response.json({ error: "not found" }, { status: 404 });
  await markRecapSeen(pool, gate.user.id, year);
  return new Response(null, { status: 204 });
}

// §14.7: every handler is wrapped so refused requests and failures are recorded in the system log.
export const POST = withSystemLog("/api/me/year-in-review/[year]/seen", handlePOST);
