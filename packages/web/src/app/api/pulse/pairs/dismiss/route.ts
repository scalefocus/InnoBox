// POST /api/pulse/pairs/dismiss { challengeIds: [a, b] } (INNOBOX_SPEC.md §49.5, §49.11): Not a
// duplicate — hides the pair from every brief, for everyone. 204, idempotent. 404 when the caller
// cannot see both challenges, 403 when they are not a namespace admin of a subject's namespace nor a
// platform admin, 422 when the pair is not in such a namespace's brief. Audited once.
import { requireUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { readJsonObject } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { withSystemLog } from "@/lib/system-log";
import { isUuid } from "../../../challenges/validation";
import { dismissPair } from "../../store";

export const dynamic = "force-dynamic";

async function handlePOST(req: Request): Promise<Response> {
  const gate = await requireUser();
  if (!gate.ok) return gate.response;
  const limited = rateLimit(gate.user.id, "mutation");
  if (limited) return limited;
  const read = await readJsonObject(req);
  if (!read.ok) return read.response;
  const ids = read.value.challengeIds;
  if (!Array.isArray(ids) || ids.length !== 2 || !ids.every((id) => typeof id === "string" && isUuid(id))) {
    return Response.json({ error: "challengeIds must be two challenge ids" }, { status: 400 });
  }
  const [a, b] = (ids as string[]).map((id) => id.toLowerCase()) as [string, string];
  const result = await dismissPair(pool, gate.user, a, b);
  switch (result.status) {
    case "ok":
      return new Response(null, { status: 204 });
    case "not_found":
      return Response.json({ error: "not found" }, { status: 404 });
    case "forbidden":
      return Response.json({ error: "Only an admin of this namespace can hide a pair." }, { status: 403 });
    case "not_in_brief":
      return Response.json({ error: "This pair is not in a pulse you can manage." }, { status: 422 });
  }
}

// §14.7: every handler is wrapped so refused requests and failures are recorded in the system log.
export const POST = withSystemLog("/api/pulse/pairs/dismiss", handlePOST);
