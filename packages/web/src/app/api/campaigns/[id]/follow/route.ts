// POST /api/campaigns/:id/follow (INNOBOX_SPEC.md §50.8): `{ following: true | false }` sets the
// wanted state, so a repeated click is harmless. Anyone who can see a started campaign may follow
// it (409 for a scheduled one); unfollowing is always allowed. 404 for a campaign the caller cannot
// see. Silent — not audited, no notification, no points.
import { CAMPAIGN_MESSAGES } from "@innobox/shared";
import { requireUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { readJsonObject } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { withSystemLog } from "@/lib/system-log";
import { campaignIdParam, notFound, viewerOf } from "../../responses";
import { setCampaignFollow } from "../../store";

async function handlePOST(req: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  const gate = await requireUser();
  if (!gate.ok) return gate.response;
  const limited = rateLimit(gate.user.id, "mutation");
  if (limited) return limited;
  const id = campaignIdParam((await context.params).id);
  if (!id) return notFound();

  const read = await readJsonObject(req);
  if (!read.ok) return read.response;
  if (typeof read.value.following !== "boolean") return Response.json({ error: "following must be true or false" }, { status: 400 });

  const result = await setCampaignFollow(pool, viewerOf(gate.user), id, read.value.following);
  switch (result.status) {
    case "ok":
      return Response.json({ following: result.value });
    case "not_found":
      return notFound();
    case "scheduled":
      return Response.json({ error: CAMPAIGN_MESSAGES.scheduledFollow }, { status: 409 });
  }
}

// §14.7: every handler is wrapped so refused requests and failures are recorded in the system log.
export const POST = withSystemLog("/api/campaigns/[id]/follow", handlePOST);
