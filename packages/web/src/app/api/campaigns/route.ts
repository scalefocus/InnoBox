// /api/campaigns (INNOBOX_SPEC.md §48.3, §48.6, §48.13).
// GET — the `/campaigns` page: the scheduled campaigns the caller manages, the running ones the
// caller can see, the closed ones 20 at a time (`?cursor=`), and where the caller may create one.
// Every count is the caller's own (invariant 2).
// POST — create a campaign: 403 for a caller who does not manage that scope, 422 for the field and
// date rules and for `global` or an archived namespace, 409 at the running cap. Audited.
import {
  validateCampaignDescription,
  validateCampaignSummary,
  validateCampaignTitle,
  validateNewCampaignDates,
} from "@innobox/shared";
import { requireUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { readJsonObject } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { withSystemLog } from "@/lib/system-log";
import { isUuid } from "../challenges/validation";
import { CAMPAIGN_FORBIDDEN, badCursor, parseCursor, viewerOf, writeRefusal } from "./responses";
import { createCampaign, getCampaignDetail, listCampaignsForViewer } from "./store";

export const dynamic = "force-dynamic";

async function handleGET(req: Request): Promise<Response> {
  const gate = await requireUser();
  if (!gate.ok) return gate.response;
  const cursor = parseCursor(req);
  if (cursor === null) return badCursor();
  return Response.json(await listCampaignsForViewer(pool, viewerOf(gate.user), cursor));
}

async function handlePOST(req: Request): Promise<Response> {
  const gate = await requireUser();
  if (!gate.ok) return gate.response;
  const limited = rateLimit(gate.user.id, "mutation");
  if (limited) return limited;
  const viewer = viewerOf(gate.user);

  const read = await readJsonObject(req);
  if (!read.ok) return read.response;
  const body = read.value;

  // The scope first, so a caller who manages nothing learns nothing from the field checks.
  const scope = body.scope;
  if (scope !== "org" && scope !== "namespace") return Response.json({ error: "Choose Organization-wide or a namespace." }, { status: 422 });
  let namespaceId: string | null = null;
  if (scope === "org") {
    if (!viewer.roles.isPlatformAdmin) return Response.json({ error: CAMPAIGN_FORBIDDEN }, { status: 403 });
  } else {
    if (typeof body.namespaceId !== "string" || body.namespaceId === "") return Response.json({ error: "Choose a namespace." }, { status: 422 });
    if (!isUuid(body.namespaceId)) return Response.json({ error: "That namespace does not exist." }, { status: 422 });
    namespaceId = body.namespaceId.toLowerCase();
    if (!viewer.roles.isNamespaceAdmin(namespaceId)) return Response.json({ error: CAMPAIGN_FORBIDDEN }, { status: 403 });
  }

  const title = validateCampaignTitle(body.title);
  if (!title.ok) return Response.json({ error: title.error }, { status: 422 });
  const summary = validateCampaignSummary(body.summary);
  if (!summary.ok) return Response.json({ error: summary.error }, { status: 422 });
  const description = validateCampaignDescription(body.description);
  if (!description.ok) return Response.json({ error: description.error }, { status: 422 });
  const dates = validateNewCampaignDates(body.startsAt, body.endsAt, new Date());
  if (!dates.ok) return Response.json({ error: dates.error }, { status: 422 });

  const result = await createCampaign(pool, viewer, {
    scope,
    namespaceId,
    title: title.value,
    summary: summary.value,
    description: description.value,
    startsAt: dates.value.startsAt,
    endsAt: dates.value.endsAt,
  });
  if (result.status !== "ok") return writeRefusal(result);
  const campaign = await getCampaignDetail(pool, viewer, result.id, 0);
  return Response.json({ id: result.id, campaign }, { status: 201 });
}

// §14.7: every handler is wrapped so refused requests and failures are recorded in the system log.
export const GET = withSystemLog("/api/campaigns", handleGET);
export const POST = withSystemLog("/api/campaigns", handlePOST);
