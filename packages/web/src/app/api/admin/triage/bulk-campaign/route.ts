// POST /api/admin/triage/bulk-campaign (INNOBOX_SPEC.md §14.1, §48.10): bulk *Add to campaign* /
// *Remove from campaign* over a selection — `{ numbers, action: "add" | "remove", campaignId? }`.
// Each changed challenge is curated in its own transaction and audited on its own
// (`challenge.campaign_changed`, `via: "bulk"`); per item the outcome is ok, unchanged or
// not_eligible (another namespace, or a closed campaign the challenge was not created during). A
// `valid` challenge put into a campaign tells the campaign's followers, exactly as the detail page's
// control does (§48.9 event 33). Removing takes each challenge out of whatever campaign it is in.
import { CAMPAIGN_MESSAGES, campaignState } from "@innobox/shared";
import { requireUser, resolveRolesForUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { readJsonObject } from "@/lib/http";
import { logNotifyFailure, notifyCampaignFollowers } from "@/lib/notify-events";
import { rateLimit } from "@/lib/rate-limit";
import { withSystemLog } from "@/lib/system-log";
import { bulkChangeCampaign, loadVisibleCampaign } from "../../../campaigns/store";
import { adminNamespaceIds } from "../store";
import { parseBulkCampaignBody } from "../validation";

async function handlePOST(req: Request): Promise<Response> {
  const gate = await requireUser();
  if (!gate.ok) return gate.response;
  const limited = rateLimit(gate.user.id, "mutation");
  if (limited) return limited;
  const admin = { userId: gate.user.id, roles: gate.user.roles };
  const adminNs = adminNamespaceIds(admin.roles);
  if (adminNs !== "all" && adminNs.length === 0) return Response.json({ error: "forbidden" }, { status: 403 });

  const read = await readJsonObject(req);
  if (!read.ok) return read.response;
  const parsed = parseBulkCampaignBody(read.value);
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });

  // §48.4: adding needs a campaign the admin can see that has started — an unknown, hidden or
  // scheduled one is refused as a whole, with the same answer for each.
  if (parsed.value.action === "add") {
    const campaign = await loadVisibleCampaign(pool, admin, parsed.value.campaignId!);
    if (!campaign || campaignState({ startsAt: campaign.starts_at, endsAt: campaign.ends_at }, new Date()) === "scheduled") {
      return Response.json({ error: CAMPAIGN_MESSAGES.notAvailable }, { status: 422 });
    }
  }

  const notify = { pool, actorId: admin.userId, resolveRoles: resolveRolesForUser };
  const outcomes = await bulkChangeCampaign(pool, admin, parsed.value.numbers, parsed.value.action, parsed.value.campaignId, (challengeId) =>
    notifyCampaignFollowers(notify, challengeId, { via: "campaign_added" }).catch(logNotifyFailure("bulk campaign notification failed")),
  );
  return Response.json({ outcomes });
}

// §14.7: every handler is wrapped so refused requests and failures are recorded in the system log.
export const POST = withSystemLog("/api/admin/triage/bulk-campaign", handlePOST);
