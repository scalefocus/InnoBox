// GET /api/admin/triage/over-target (INNOBOX_SPEC.md §50.5, §50.10): every challenge and solution
// that is over target in the viewer's namespaces (platform admins: all), most days over first.
// Namespace and platform admins only. `count=1` answers `{ unfilteredTotal }` alone — the tab label
// and the console card.
import { requireUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { withSystemLog } from "@/lib/system-log";
import { adminNamespaceIds, countOverTargetItems, listOverTargetItems } from "../store";
import { parseOverTargetFilters, parseTriagePagination } from "../validation";

export const dynamic = "force-dynamic";

async function handleGET(req: Request): Promise<Response> {
  const gate = await requireUser();
  if (!gate.ok) return gate.response;
  const viewer = { userId: gate.user.id, roles: gate.user.roles };
  const adminNs = adminNamespaceIds(viewer.roles);
  if (adminNs !== "all" && adminNs.length === 0) return Response.json({ error: "forbidden" }, { status: 403 });

  const url = new URL(req.url);
  const count = url.searchParams.get("count");
  if (count !== null) {
    if (count !== "1") return Response.json({ error: "count must be 1" }, { status: 400 });
    return Response.json({ unfilteredTotal: await countOverTargetItems(pool, viewer) });
  }
  const filters = parseOverTargetFilters(url.searchParams);
  if (!filters.ok) return Response.json({ error: filters.error }, { status: 400 });
  const pagination = parseTriagePagination(url.searchParams);
  if (!pagination.ok) return Response.json({ error: pagination.error }, { status: 400 });

  return Response.json(await listOverTargetItems(pool, viewer, filters.value, pagination.value));
}

// §14.7: every handler is wrapped so refused requests and failures are recorded in the system log.
export const GET = withSystemLog("/api/admin/triage/over-target", handleGET);
