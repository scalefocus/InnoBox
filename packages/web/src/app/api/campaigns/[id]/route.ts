// /api/campaigns/:id (INNOBOX_SPEC.md §48.3, §48.6, §48.7, §48.13). 404 for a campaign the caller
// cannot see — the same as for an unknown or malformed id.
// GET — the campaign's page: the campaign, its description, the follower count for a manager, its
// challenges the caller can see (`?cursor=`, 20 at a time) and, once closed, its live results.
// Opening it reads the caller's event 31, 32 and 34 rows about it (§48.9).
// PATCH — a manager changes it: while scheduled every field but the scope; while running the text
// and the end; once closed nothing (409). The cap is checked again on a change of dates (409).
// DELETE — a manager deletes it, only while no challenge (a trashed one included) is in it (409).
import {
  parseInstant,
  validateCampaignDescription,
  validateCampaignSummary,
  validateCampaignTitle,
} from "@innobox/shared";
import { requireUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { readJsonObject } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { withSystemLog } from "@/lib/system-log";
import { badCursor, campaignIdParam, notFound, parseCursor, viewerOf, writeRefusal } from "../responses";
import { deleteCampaign, getCampaignDetail, markCampaignNoticesRead, patchCampaign } from "../store";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

async function handleGET(req: Request, context: Ctx): Promise<Response> {
  const gate = await requireUser();
  if (!gate.ok) return gate.response;
  const id = campaignIdParam((await context.params).id);
  if (!id) return notFound();
  const cursor = parseCursor(req);
  if (cursor === null) return badCursor();
  const campaign = await getCampaignDetail(pool, viewerOf(gate.user), id, cursor);
  if (!campaign) return notFound();
  await markCampaignNoticesRead(pool, gate.user.id, id);
  return Response.json({ campaign });
}

async function handlePATCH(req: Request, context: Ctx): Promise<Response> {
  const gate = await requireUser();
  if (!gate.ok) return gate.response;
  const limited = rateLimit(gate.user.id, "mutation");
  if (limited) return limited;
  const id = campaignIdParam((await context.params).id);
  if (!id) return notFound();

  const read = await readJsonObject(req);
  if (!read.ok) return read.response;
  const body = read.value;

  // Each field is optional: absent leaves it as it is.
  const patch: { title?: string; summary?: string; description?: string | null; startsAt?: Date | null; endsAt?: Date } = {};
  if (body.title !== undefined) {
    const title = validateCampaignTitle(body.title);
    if (!title.ok) return Response.json({ error: title.error }, { status: 422 });
    patch.title = title.value;
  }
  if (body.summary !== undefined) {
    const summary = validateCampaignSummary(body.summary);
    if (!summary.ok) return Response.json({ error: summary.error }, { status: 422 });
    patch.summary = summary.value;
  }
  if (body.description !== undefined) {
    const description = validateCampaignDescription(body.description);
    if (!description.ok) return Response.json({ error: description.error }, { status: 422 });
    patch.description = description.value;
  }
  if (body.startsAt !== undefined) {
    // An empty start means now (§48.2).
    if (body.startsAt === null || body.startsAt === "") patch.startsAt = null;
    else {
      const start = parseInstant(body.startsAt, "start");
      if (!start.ok) return Response.json({ error: start.error }, { status: 422 });
      patch.startsAt = start.value;
    }
  }
  if (body.endsAt !== undefined) {
    const end = parseInstant(body.endsAt, "end");
    if (!end.ok) return Response.json({ error: end.error }, { status: 422 });
    patch.endsAt = end.value;
  }

  const viewer = viewerOf(gate.user);
  const result = await patchCampaign(pool, viewer, id, patch);
  if (result.status !== "ok") return writeRefusal(result);
  return Response.json({ campaign: await getCampaignDetail(pool, viewer, id, 0) });
}

async function handleDELETE(_req: Request, context: Ctx): Promise<Response> {
  const gate = await requireUser();
  if (!gate.ok) return gate.response;
  const limited = rateLimit(gate.user.id, "mutation");
  if (limited) return limited;
  const id = campaignIdParam((await context.params).id);
  if (!id) return notFound();
  const result = await deleteCampaign(pool, viewerOf(gate.user), id);
  if (result.status !== "ok") return writeRefusal(result);
  return Response.json({ deleted: true });
}

// §14.7: every handler is wrapped so refused requests and failures are recorded in the system log.
export const GET = withSystemLog("/api/campaigns/[id]", handleGET);
export const PATCH = withSystemLog("/api/campaigns/[id]", handlePATCH);
export const DELETE = withSystemLog("/api/campaigns/[id]", handleDELETE);
