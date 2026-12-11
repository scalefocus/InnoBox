// POST /api/challenges/:number/affected/:userId/remove (INNOBOX_SPEC.md §41.10, §41.11): an admin of
// the challenge — a namespace admin of its namespace or a platform admin — removes that person's
// "this affects me too" mark, with a required reason. `:userId` is the `id` of an `affected[]` entry.
// Order of checks (§2.4): 404 for a malformed number or id, or a challenge the caller cannot see; 403
// for a caller who is no admin of it; the shared 409 on a trashed one; 422 for a reason that is
// missing, blank, over 200 characters or holds a line break; 409 for the caller's own mark; 409 when
// the mark is gone or no longer carries the headcount the caller read. The marker is told in the app
// (§12.1 event 33) after the commit; nobody else is.
import { AFFECTED_MESSAGES } from "@innobox/shared";
import { requireUser, resolveRolesForUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { logNotifyFailure, notifyAffectedRemoved } from "@/lib/notify-events";
import { readJsonObject, trashedResponse } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { withSystemLog } from "@/lib/system-log";
import { moderateAffected } from "../../../../affected";
import { isEntityNumber, isUuid } from "../../../../validation";

export const dynamic = "force-dynamic";

const NOT_FOUND = () => Response.json({ error: "challenge not found" }, { status: 404 });

async function handlePOST(req: Request, context: { params: Promise<{ number: string; userId: string }> }): Promise<Response> {
  const gate = await requireUser();
  if (!gate.ok) return gate.response;
  const limited = rateLimit(gate.user.id, "mutation");
  if (limited) return limited;
  const { number, userId } = await context.params;
  if (!isEntityNumber(number) || !isUuid(userId)) return NOT_FOUND();

  const read = await readJsonObject(req);
  if (!read.ok) return read.response;
  // The body is judged inside the write, after the 404/403/409 gate: a bad reason on a hidden
  // challenge is still a 404, and from someone who is no admin of it still the 403.
  const result = await moderateAffected(pool, { userId: gate.user.id, roles: gate.user.roles }, number, userId, {
    reason: read.value.reason,
    headcount: read.value.headcount,
  });
  switch (result.status) {
    case "not_found":
      return NOT_FOUND();
    case "forbidden":
      return Response.json({ error: "forbidden" }, { status: 403 });
    case "trashed":
      return trashedResponse();
    case "invalid_reason":
      return Response.json({ error: result.error, code: "invalid_reason" }, { status: 422 });
    case "own":
      return Response.json({ error: AFFECTED_MESSAGES.ownMark, code: "affected_own" }, { status: 409 });
    case "changed":
      return Response.json({ error: AFFECTED_MESSAGES.markChanged, code: "affected_changed" }, { status: 409 });
  }

  // §41.11: event 33 — the marker only, in the app only. A failed notice never fails the removal.
  await notifyAffectedRemoved({ pool, actorId: gate.user.id, resolveRoles: resolveRolesForUser }, result.challenge.id, result.markerId, result.reason).catch(
    logNotifyFailure("affected-removed notification failed"),
  );
  return Response.json(result.block);
}

// §14.7: every handler is wrapped so refused requests and failures are recorded in the system log.
export const POST = withSystemLog("/api/challenges/[number]/affected/[userId]/remove", handlePOST);
