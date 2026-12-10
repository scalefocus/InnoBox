// POST /api/campaigns/:id/note/draft (INNOBOX_SPEC.md §48.7, §48.13): "Draft with AI" for a closed
// campaign's closing note → `{ text, omittedRestricted }`. A manager of the campaign only, closed
// only; 404 for a campaign the caller cannot see; the errors and limits of §22.10; 422 when no
// challenge is left to summarize. Nothing is stored or audited — the manager saves the note through
// PUT /api/campaigns/:id/note. A provider failure answers 200 `{ ok: false }` with the plain
// message, as §22.10's route does — the helper already records it.
import { requireUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { webAi } from "@/lib/ai";
import { withSystemLog } from "@/lib/system-log";
import { campaignIdParam, notFound, viewerOf } from "../../../responses";
import { CAMPAIGN_NOTE_DRAFT_MESSAGES, runCampaignNoteDraft } from "./store";

export const dynamic = "force-dynamic";

async function handlePOST(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const gate = await requireUser();
  if (!gate.ok) return gate.response;
  const id = campaignIdParam((await ctx.params).id);
  if (!id) return notFound();

  // The editor's Cancel aborts the request, which aborts the provider call too.
  const outcome = await runCampaignNoteDraft(pool, webAi(), viewerOf(gate.user), id, req.signal);
  switch (outcome.status) {
    case "ok":
      return Response.json({ ok: true, text: outcome.text, omittedRestricted: outcome.omittedRestricted });
    case "not_found":
      return notFound();
    case "forbidden":
      return Response.json({ error: CAMPAIGN_NOTE_DRAFT_MESSAGES.forbidden }, { status: 403 });
    case "not_closed":
      return Response.json({ error: CAMPAIGN_NOTE_DRAFT_MESSAGES.notClosed }, { status: 409 });
    case "nothing":
      return Response.json({ error: CAMPAIGN_NOTE_DRAFT_MESSAGES.nothingToSummarize }, { status: 422 });
    case "unavailable":
      return Response.json({ error: CAMPAIGN_NOTE_DRAFT_MESSAGES.unavailable, code: "ai_unavailable" }, { status: 409 });
    case "restricted":
      return Response.json({ error: CAMPAIGN_NOTE_DRAFT_MESSAGES.restricted, code: "ai_restricted_content" }, { status: 409 });
    case "minute":
    case "day":
      return Response.json({ error: CAMPAIGN_NOTE_DRAFT_MESSAGES[outcome.status], code: "ai_limit" }, { status: 429 });
    case "failed":
      return Response.json({ ok: false, error: CAMPAIGN_NOTE_DRAFT_MESSAGES.failed });
  }
}

// §14.7: every handler is wrapped so refused requests and failures are recorded in the system log.
// The wrapper records only the `{ error }` message — never the draft's text.
export const POST = withSystemLog("/api/campaigns/[id]/note/draft", handlePOST);
