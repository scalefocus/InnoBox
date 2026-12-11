// GET /api/admin/triage/export (INNOBOX_SPEC.md §14.1): CSV export of the current filtered
// triage view — anonymous authors masked, audited (who, filter, row count).
import { STATUS_TARGETS_COPY, impactExportHeaders, teamCsvCell, toCsvRow } from "@innobox/shared";
import { requireUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { adminNamespaceIds, exportTriageCsv } from "../store";
import { parseTriageFilters } from "../validation";
import { withSystemLog } from "@/lib/system-log";

export const dynamic = "force-dynamic";

async function handleGET(req: Request): Promise<Response> {
  const gate = await requireUser();
  if (!gate.ok) return gate.response;
  const admin = { userId: gate.user.id, roles: gate.user.roles };
  const adminNs = adminNamespaceIds(admin.roles);
  if (adminNs !== "all" && adminNs.length === 0) return Response.json({ error: "forbidden" }, { status: 403 });

  const url = new URL(req.url);
  const parsed = parseTriageFilters(url.searchParams);
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });
  if (parsed.value.namespaceId && adminNs !== "all" && !adminNs.includes(parsed.value.namespaceId)) {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }

  const { rows, impactCurrency } = await exportTriageCsv(pool, admin, parsed.value);
  // §48.8: three impact columns after Duplicate of, the money headers carrying the currency code —
  // absent while impact tracking is off.
  const impactHeaders = impactCurrency ? impactExportHeaders(impactCurrency) : [];
  const figure = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));
  // §50.10: a Campaign column after Topics. §41.5: Reach and People columns after it; the rows follow the queue's current sort.
  // §42.5: a Duplicate of column after them — the original, when the exporter can see it.
  // §52.5: Waiting days and Days over target after the impact columns — both empty with no waiting
  // time, the second empty when the challenge is not over target.
  const header = toCsvRow([
    "Number",
    "Title",
    "Author",
    "Status",
    "Impact area",
    "Topics",
    "Campaign",
    "Reach",
    "People",
    "Duplicate of",
    ...impactHeaders,
    STATUS_TARGETS_COPY.csvWaitingDays,
    STATUS_TARGETS_COPY.csvDaysOver,
    "Namespace",
    "Assignee",
    "Created",
  ]);
  const body = [
    header,
    ...rows.map((r) =>
      toCsvRow([
        r.number,
        r.title,
        // §39.7: every member in order, joined by "; " — masked per §9 (the neutralization still applies).
        teamCsvCell(r.authors),
        r.status,
        r.impactAreaName,
        // §34.6: the topic names, alphabetical, joined by "; " (the neutralization still applies).
        r.topics.map((t) => t.name).join("; "),
        // §50.10: the campaign's title, when the exporter can see it (the neutralization still applies).
        r.campaign?.title ?? "",
        String(r.reach),
        String(r.affectedPeople),
        r.duplicateOf?.number ?? "",
        ...(impactCurrency ? [figure(r.impact?.hoursSavedPerYear), figure(r.impact?.costAvoidedPerYear), figure(r.impact?.revenuePerYear)] : []),
        r.waiting ? String(r.waiting.days) : "",
        r.waiting && r.waiting.daysOver > 0 ? String(r.waiting.daysOver) : "",
        r.namespaceSlug,
        r.assigneeDisplayName ?? "Unassigned",
        r.createdAt,
      ]),
    ),
  ].join("\r\n");

  return new Response(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="innobox-triage-export.csv"`,
    },
  });
}

// §14.7: every handler is wrapped so refused requests and failures are recorded in the system log.
export const GET = withSystemLog("/api/admin/triage/export", handleGET);
