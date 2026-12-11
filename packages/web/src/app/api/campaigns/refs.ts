// The campaign on a challenge, per viewer (INNOBOX_SPEC.md §50.10, §50.11): the raw columns the
// challenge reads select, the chip a viewer may see, the gallery/search filter, and the SQL twin of
// canSeeCampaign every campaign list runs. A campaign the viewer cannot see reads as none —
// `campaign: null`, and a filter by it matches nothing, exactly as an unknown id.
// Imports stay relative (not @/) so the gated dbtests can run under the plain node test runner.
import { campaignState, canSeeCampaign, type CampaignRef, type CampaignScope } from "@innobox/shared";
import type { Viewer } from "../challenges/store";

/** The `campaign_row` json of CHALLENGE_SELECT. */
export interface CampaignRowJson {
  id: string;
  title: string;
  scope: CampaignScope;
  namespaceId: string | null;
  startsAt: string;
  endsAt: string;
}

/** Over `challenges c`: the challenge's campaign as json, or null. */
export const CAMPAIGN_ROW_SQL = `(select json_build_object('id', k.id, 'title', k.title, 'scope', k.scope, 'namespaceId', k.namespace_id,
            'startsAt', k.starts_at, 'endsAt', k.ends_at) from campaigns k where k.id = c.campaign_id)`;

function asCampaign(raw: CampaignRowJson) {
  return { scope: raw.scope, namespaceId: raw.namespaceId, startsAt: new Date(raw.startsAt), endsAt: new Date(raw.endsAt) };
}

/** The chip for this viewer, or null when there is none or they cannot see it. */
export function campaignRefFor(viewer: Pick<Viewer, "roles" | "orgVisibleOnly">, raw: CampaignRowJson | null, now = new Date()): CampaignRef | null {
  if (!raw) return null;
  const c = asCampaign(raw);
  if (!canSeeCampaign(viewer, c, now)) return null;
  return { id: raw.id, title: raw.title, state: campaignState(c, now) };
}

/** §50.4: the author's edit form carries the field while there is no campaign, or the campaign is
 *  still running and the author can see it. */
export function authorMayChangeCampaign(viewer: Pick<Viewer, "roles" | "orgVisibleOnly">, raw: CampaignRowJson | null, now = new Date()): boolean {
  if (!raw) return true;
  const c = asCampaign(raw);
  return campaignState(c, now) === "running" && canSeeCampaign(viewer, c, now);
}

/** The namespace ids where the viewer holds one of `roles`. */
function namespacesWith(viewer: Pick<Viewer, "roles">, roles: readonly string[]): string[] {
  return viewer.roles.grants.filter((g) => g.namespaceId !== null && roles.includes(g.role)).map((g) => g.namespaceId!);
}

/** The SQL twin of canSeeCampaign over `campaigns <alias>` (§50.2): scheduled — its managers;
 *  started — its audience; platform admins see every one; an agent without restricted content
 *  sees org campaigns only. */
export function campaignVisibilitySql(viewer: Pick<Viewer, "roles" | "orgVisibleOnly">, push: (v: unknown) => string, alias = "k"): string {
  const a = alias;
  const parts: string[] = [];
  if (viewer.orgVisibleOnly) parts.push(`${a}.scope = 'org'`);
  if (!viewer.roles.isPlatformAdmin) {
    const members = push(viewer.roles.memberNamespaces());
    const admins = push(namespacesWith(viewer, ["namespace_admin"]));
    parts.push(`((${a}.scope = 'org' and ${a}.starts_at <= now())
      or (${a}.scope = 'namespace' and ${a}.namespace_id = any(${members}::uuid[])
          and (${a}.starts_at <= now() or ${a}.namespace_id = any(${admins}::uuid[]))))`);
  }
  return parts.length === 0 ? "true" : parts.join(" and ");
}

/** §50.10: the gallery's and search's campaign filter — the challenges in that campaign, only when
 *  the viewer can see it (otherwise nothing, as for an unknown id). */
export function pushCampaignFilter(
  filters: { campaignId?: string },
  viewer: Pick<Viewer, "roles" | "orgVisibleOnly">,
  push: (v: unknown) => string,
  conditions: string[],
): void {
  if (!filters.campaignId) return;
  const id = push(filters.campaignId);
  const visible = campaignVisibilitySql(viewer, push);
  conditions.push(`c.campaign_id = ${id} and exists (select 1 from campaigns k where k.id = ${id} and ${visible})`);
}
