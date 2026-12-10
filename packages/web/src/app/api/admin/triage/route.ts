// GET /api/admin/triage (INNOBOX_SPEC.md §14.1): the namespace triage queue. Namespace
// admins (own namespace) and platform admins (everywhere) only. The reply also carries the
// Campaign filter's options (§48.10).
import { requireUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { adminNamespaceIds, listTriageQueue } from "./store";
import { getHypeEnabled } from "@/lib/hype-settings";
import { parseTriageFilters, parseTriagePagination } from "./validation";
import { withSystemLog } from "@/lib/system-log";
import { webAi } from "@/lib/ai";
import { triageQueueNotes } from "../../ai/triage/store";
import { startedCampaignsForAdmin } from "../../campaigns/store";

export const dynamic = "force-dynamic";

async function handleGET(req: Request): Promise<Response> {
  const gate = await requireUser();
  if (!gate.ok) return gate.response;

  const admin = { userId: gate.user.id, roles: gate.user.roles };
  const adminNs = adminNamespaceIds(admin.roles);
  if (adminNs !== "all" && adminNs.length === 0) {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }

  const url = new URL(req.url);
  const parsed = parseTriageFilters(url.searchParams);
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });
  if (parsed.value.namespaceId && adminNs !== "all" && !adminNs.includes(parsed.value.namespaceId)) {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }
  const pagination = parseTriagePagination(url.searchParams);
  if (!pagination.ok) return Response.json({ error: pagination.error }, { status: 400 });

  // §26.5: the hype column, only while hype is on.
  const page = await listTriageQueue(pool, admin, parsed.value, pagination.value, { hype: await getHypeEnabled(pool) });
  // §22.11: the triage-notes indicator per row (the queue is admins-only, who may always read them).
  const notes = await triageQueueNotes(pool, webAi(), admin.userId, page.rows.map((r) => r.number));
  // §48.10: the Campaign filter's and the bulk pickers' options — every started campaign the admin
  // can see, closed ones marked by their state.
  const campaignOptions = await startedCampaignsForAdmin(pool, admin);
  return Response.json({ ...page, rows: page.rows.map((r) => ({ ...r, aiNotes: notes.get(r.number) ?? null })), campaignOptions });
}

// §14.7: every handler is wrapped so refused requests and failures are recorded in the system log.
export const GET = withSystemLog("/api/admin/triage", handleGET);
