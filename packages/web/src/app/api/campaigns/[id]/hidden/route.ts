// POST /api/campaigns/:id/hidden (INNOBOX_SPEC.md §49.5): `{ hidden: true | false }` hides the
// campaign's banner from the caller's own Home, or shows it again — the wanted state, so a repeated
// click is harmless. Kept on the server, per person and per campaign. 404 for a campaign the caller
// cannot see. Silent — not audited, and it changes nothing else (not a follow, not a notice).
import { requireUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { readJsonObject } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { withSystemLog } from "@/lib/system-log";
import { campaignIdParam, notFound, viewerOf } from "../../responses";
import { setCampaignHidden } from "../../store";

async function handlePOST(req: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  const gate = await requireUser();
  if (!gate.ok) return gate.response;
  const limited = rateLimit(gate.user.id, "mutation");
  if (limited) return limited;
  const id = campaignIdParam((await context.params).id);
  if (!id) return notFound();

  const read = await readJsonObject(req);
  if (!read.ok) return read.response;
  if (typeof read.value.hidden !== "boolean") return Response.json({ error: "hidden must be true or false" }, { status: 400 });

  const result = await setCampaignHidden(pool, viewerOf(gate.user), id, read.value.hidden);
  switch (result.status) {
    case "ok":
      return Response.json({ hidden: result.value });
    case "not_found":
    case "scheduled": // hiding has no scheduled refusal; the case only completes the shared result type
      return notFound();
  }
}

// §14.7: every handler is wrapped so refused requests and failures are recorded in the system log.
export const POST = withSystemLog("/api/campaigns/[id]/hidden", handlePOST);
