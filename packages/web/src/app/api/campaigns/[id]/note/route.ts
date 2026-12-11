// PUT /api/campaigns/:id/note (INNOBOX_SPEC.md §50.7): `{ text }` — a manager writes, changes or
// removes (an empty text) the closing note of a closed campaign. 409 unless closed, 422 over the
// limit, 404 for a campaign the caller cannot see, 403 for a viewer who does not manage it. Saving
// notifies no one; audited `campaign.note_changed` (`hadNote`, `hasNote` — never the text).
import { validateCampaignNote } from "@innobox/shared";
import { requireUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { readJsonObject } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { withSystemLog } from "@/lib/system-log";
import { campaignIdParam, notFound, viewerOf, writeRefusal } from "../../responses";
import { getCampaignDetail, setCampaignNote } from "../../store";

async function handlePUT(req: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  const gate = await requireUser();
  if (!gate.ok) return gate.response;
  const limited = rateLimit(gate.user.id, "mutation");
  if (limited) return limited;
  const id = campaignIdParam((await context.params).id);
  if (!id) return notFound();

  const read = await readJsonObject(req);
  if (!read.ok) return read.response;
  const note = validateCampaignNote(read.value.text);
  if (!note.ok) return Response.json({ error: note.error }, { status: 422 });

  const viewer = viewerOf(gate.user);
  const result = await setCampaignNote(pool, viewer, id, note.value);
  if (result.status !== "ok") return writeRefusal(result);
  const campaign = await getCampaignDetail(pool, viewer, id, 0);
  return Response.json({ note: campaign?.results?.note ?? null });
}

// §14.7: every handler is wrapped so refused requests and failures are recorded in the system log.
export const PUT = withSystemLog("/api/campaigns/[id]/note", handlePUT);
