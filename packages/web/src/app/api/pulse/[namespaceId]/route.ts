// GET /api/pulse/:namespaceId?week=YYYY-MM-DD (INNOBOX_SPEC.md §50.11): one namespace pulse brief
// (the newest by default), filtered entry by entry for the caller (§50.8). 404 for a namespace or
// week the caller may not read or that has no brief — never a distinguishable answer.
import { isPulseWeek } from "@innobox/shared";
import { requireUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { webAi } from "@/lib/ai";
import { withSystemLog } from "@/lib/system-log";
import { isUuid } from "../../challenges/validation";
import { readPulseFor } from "../store";

export const dynamic = "force-dynamic";

const NOT_FOUND = () => Response.json({ error: "not found" }, { status: 404 });

async function handleGET(req: Request, context: { params: Promise<{ namespaceId: string }> }): Promise<Response> {
  const gate = await requireUser();
  if (!gate.ok) return gate.response;
  const { namespaceId } = await context.params;
  if (!isUuid(namespaceId)) return NOT_FOUND();
  const week = new URL(req.url).searchParams.get("week");
  if (week !== null && !isPulseWeek(week)) return NOT_FOUND();
  const brief = await readPulseFor(pool, webAi(), gate.user, namespaceId.toLowerCase(), week);
  return brief ? Response.json(brief) : NOT_FOUND();
}

// §14.7: every handler is wrapped so refused requests and failures are recorded in the system log.
export const GET = withSystemLog("/api/pulse/[namespaceId]", handleGET);
