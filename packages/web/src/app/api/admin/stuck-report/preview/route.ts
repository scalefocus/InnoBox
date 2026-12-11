// POST /api/admin/stuck-report/preview (INNOBOX_SPEC.md §49.4, §49.6): queue the caller's own
// stuck-items report as a preview. Platform admins only; 202 `{ queued: true, count }`, 200
// `{ queued: false }` when nothing they review is over target, 409 without a transport or with the
// caller's own e-mail switched off. Unaudited — it mails only the caller.
import { STATUS_TARGETS_COPY } from "@innobox/shared";
import { requirePlatformAdmin } from "@/lib/auth";
import { pool } from "@/lib/db";
import { emailTransportAvailable } from "@/lib/public-intake-live";
import { rateLimit } from "@/lib/rate-limit";
import { withSystemLog } from "@/lib/system-log";
import { queueStuckReportPreview } from "../store";

export const dynamic = "force-dynamic";

async function handlePOST(): Promise<Response> {
  const gate = await requirePlatformAdmin();
  if (!gate.ok) return gate.response;
  const limited = rateLimit(gate.user.id, "mutation");
  if (limited) return limited;

  const result = await queueStuckReportPreview(pool, { userId: gate.user.id, roles: gate.user.roles }, { transportAvailable: await emailTransportAvailable() });
  switch (result.status) {
    case "queued":
      return Response.json({ queued: true, count: result.count }, { status: 202 });
    case "empty":
      return Response.json({ queued: false });
    case "no_email_transport":
      return Response.json({ error: STATUS_TARGETS_COPY.noTransport, code: "no_email_transport" }, { status: 409 });
    case "email_off":
      return Response.json({ error: STATUS_TARGETS_COPY.emailOff, code: "email_off" }, { status: 409 });
  }
}

// §14.7: every handler is wrapped so refused requests and failures are recorded in the system log.
export const POST = withSystemLog("/api/admin/stuck-report/preview", handlePOST);
