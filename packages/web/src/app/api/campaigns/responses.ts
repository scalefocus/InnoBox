// Shared HTTP plumbing for the campaign routes (INNOBOX_SPEC.md §48.13): the id and cursor checks,
// the viewer, and the mapping of a store result to a status. Every route answers 404 for a campaign
// the caller cannot see — the same as for an unknown or malformed id.
import type { RoleSet } from "@innobox/shared";
import { isUuid } from "../challenges/validation";
import type { CampaignWriteResult } from "./store";

export const CAMPAIGN_NOT_FOUND = "campaign not found";
export const CAMPAIGN_FORBIDDEN = "Only the people who manage this campaign can change it.";

export function notFound(): Response {
  return Response.json({ error: CAMPAIGN_NOT_FOUND }, { status: 404 });
}

/** The path id, lower-cased, or null for a malformed one (→ 404). */
export function campaignIdParam(raw: string): string | null {
  return isUuid(raw) ? raw.toLowerCase() : null;
}

/** `?cursor=` — an offset; absent is the first page. Null for a malformed one (→ 400). */
export function parseCursor(req: Request): number | null {
  const raw = new URL(req.url).searchParams.get("cursor");
  if (raw === null || raw === "") return 0;
  if (!/^\d{1,6}$/.test(raw)) return null;
  return Number(raw);
}

export function badCursor(): Response {
  return Response.json({ error: "cursor must be a non-negative integer" }, { status: 400 });
}

export function viewerOf(user: { id: string; roles: RoleSet }): { userId: string; roles: RoleSet } {
  return { userId: user.id, roles: user.roles };
}

/** A refused write: 404 / 403 / 422 / 409. */
export function writeRefusal(result: Exclude<CampaignWriteResult, { status: "ok" }>): Response {
  switch (result.status) {
    case "not_found":
      return notFound();
    case "forbidden":
      return Response.json({ error: CAMPAIGN_FORBIDDEN }, { status: 403 });
    case "invalid":
      return Response.json({ error: result.error }, { status: 422 });
    case "conflict":
      return Response.json({ error: result.error }, { status: 409 });
  }
}
