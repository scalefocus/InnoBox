// PUT /api/challenges/:number/campaign (INNOBOX_SPEC.md §49.4, §49.13): `{ campaignId | null }` — a
// namespace admin of the challenge's namespace or a platform admin replaces its campaign. Curation,
// not a content edit: neither updated_at nor edited_at moves; audited `challenge.campaign_changed`
// (`via: "detail"`). 404 when the caller cannot see the challenge, the shared 409 on a trashed one
// (§10.4), 403 for any other viewer, 422 for the eligibility rules (unknown, hidden or scheduled;
// another namespace; a closed campaign the challenge was not created during). Putting a `valid`
// challenge into a campaign tells the campaign's followers (§49.9 event 36, via `campaign_added`).
import { CAMPAIGN_ELIGIBILITY_MESSAGE, CAMPAIGN_MESSAGES } from "@innobox/shared";
import { requireUser, resolveRolesForUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { logNotifyFailure, notifyCampaignFollowers } from "@/lib/notify-events";
import { readJsonObject, trashedResponse } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { withSystemLog } from "@/lib/system-log";
import { isEntityNumber, parseCampaignIdField } from "../../validation";
import { setChallengeCampaign } from "../../../campaigns/store";

export const dynamic = "force-dynamic";

async function handlePUT(req: Request, context: { params: Promise<{ number: string }> }): Promise<Response> {
  const gate = await requireUser();
  if (!gate.ok) return gate.response;
  const limited = rateLimit(gate.user.id, "mutation");
  if (limited) return limited;
  const { number } = await context.params;
  if (!isEntityNumber(number)) return Response.json({ error: "challenge not found" }, { status: 404 });

  const read = await readJsonObject(req);
  if (!read.ok) return read.response;
  if (read.value.campaignId === undefined) return Response.json({ error: "campaignId must be a campaign id or null" }, { status: 400 });
  const campaignId = parseCampaignIdField(read.value.campaignId, CAMPAIGN_MESSAGES.notAvailable);
  if (!campaignId.ok) return Response.json({ error: campaignId.error }, { status: 422 });

  const result = await setChallengeCampaign(pool, { userId: gate.user.id, roles: gate.user.roles }, number, campaignId.value ?? null, "detail");
  switch (result.status) {
    case "ok":
      if (result.added && result.isValid) {
        await notifyCampaignFollowers({ pool, actorId: gate.user.id, resolveRoles: resolveRolesForUser }, result.challengeId, {
          via: "campaign_added",
        }).catch(logNotifyFailure("campaign notification failed"));
      }
      return Response.json({ campaign: result.campaign });
    case "unchanged":
      return Response.json({ campaign: result.campaign });
    case "not_found":
      return Response.json({ error: "challenge not found" }, { status: 404 });
    case "trashed":
      return trashedResponse();
    case "forbidden":
      return Response.json({ error: "you must be a namespace or platform admin to change the campaign" }, { status: 403 });
    case "ineligible":
      return Response.json({ error: CAMPAIGN_ELIGIBILITY_MESSAGE[result.reason] }, { status: 422 });
  }
}

// §14.7: every handler is wrapped so refused requests and failures are recorded in the system log.
export const PUT = withSystemLog("/api/challenges/[number]/campaign", handlePUT);
