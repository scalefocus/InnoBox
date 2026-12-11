// GET /api/campaigns/options (INNOBOX_SPEC.md §49.4, §49.10): the campaign choices the forms and
// the gallery read — `filter`, the gallery and search filter's options (the running campaigns the
// caller can see, then the closed ones, most recently closed first, at most 50), and `pickable`,
// the running campaigns the caller can see with the namespace each is for (null = any), which the
// submit and edit forms narrow by the chosen namespace. Nothing about a campaign the caller cannot
// see, and never a scheduled one.
import { requireUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { withSystemLog } from "@/lib/system-log";
import { viewerOf } from "../responses";
import { campaignFilterOptions, pickableCampaigns } from "../store";

export const dynamic = "force-dynamic";

async function handleGET(): Promise<Response> {
  const gate = await requireUser();
  if (!gate.ok) return gate.response;
  const viewer = viewerOf(gate.user);
  const [filter, pickable] = await Promise.all([campaignFilterOptions(pool, viewer), pickableCampaigns(pool, viewer)]);
  return Response.json({ filter, pickable });
}

// §14.7: every handler is wrapped so refused requests and failures are recorded in the system log.
export const GET = withSystemLog("/api/campaigns/options", handleGET);
