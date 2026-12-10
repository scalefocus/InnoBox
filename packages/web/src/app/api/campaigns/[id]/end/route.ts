// POST /api/campaigns/:id/end (INNOBOX_SPEC.md §48.3): a manager ends a running campaign now — its
// end becomes this moment and its results are published. 409 unless it is running (a closed
// campaign is never reopened); 404 for one the caller cannot see; 403 for a viewer who does not
// manage it. Audited `campaign.ended` (`trigger: "manual"`).
import { requireUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { withSystemLog } from "@/lib/system-log";
import { campaignIdParam, notFound, viewerOf, writeRefusal } from "../../responses";
import { endCampaign, getCampaignDetail } from "../../store";

async function handlePOST(_req: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  const gate = await requireUser();
  if (!gate.ok) return gate.response;
  const limited = rateLimit(gate.user.id, "mutation");
  if (limited) return limited;
  const id = campaignIdParam((await context.params).id);
  if (!id) return notFound();
  const viewer = viewerOf(gate.user);
  const result = await endCampaign(pool, viewer, id);
  if (result.status !== "ok") return writeRefusal(result);
  return Response.json({ campaign: await getCampaignDetail(pool, viewer, id, 0) });
}

// §14.7: every handler is wrapped so refused requests and failures are recorded in the system log.
export const POST = withSystemLog("/api/campaigns/[id]/end", handlePOST);
