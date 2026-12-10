// GET /api/dashboard (INNOBOX_SPEC.md §13.2): visibility-filtered KPI tiles + spotlight
// cards for the Home page. Auth-required, no admin gate — every authenticated user sees
// their own visibility-scoped counts.
import { requireUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { getDashboard } from "./store";
import { dashboardYearInReview } from "../me/year-in-review/store";
import { withSystemLog } from "@/lib/system-log";

export const dynamic = "force-dynamic";

async function handleGET(): Promise<Response> {
  const gate = await requireUser();
  if (!gate.ok) return gate.response;

  const [dashboard, yearInReview] = await Promise.all([
    getDashboard(pool, { userId: gate.user.id, roles: gate.user.roles }),
    // §49.7: the Home card's year while it is due, else null.
    dashboardYearInReview(pool, gate.user.id),
  ]);
  return Response.json({ ...dashboard, yearInReview });
}

// §14.7: every handler is wrapped so refused requests and failures are recorded in the system log.
export const GET = withSystemLog("/api/dashboard", handleGET);
