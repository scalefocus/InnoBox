// Client-side campaign helpers (INNOBOX_SPEC.md §48): the form's date and time in the manager's own
// time zone to and from the API's UTC instants (§48.2, invariant 10), the submit and edit forms'
// Campaign choices (§48.4), and an admin's Edit campaign choices on the detail page (§48.4,
// decision 6). Pure — no DOM, no fetch — so it is unit-tested; the server re-checks every pick.
import { compareRunningCampaigns, type CampaignScope, type CampaignState } from "@innobox/shared/campaigns";

export interface CampaignNamespaceRef {
  id: string;
  slug: string;
  name: string;
}

/** A running campaign the author may pick (`GET /api/campaigns/options` → `pickable`). */
export interface PickableCampaign {
  id: string;
  title: string;
  scope: CampaignScope;
  namespace: CampaignNamespaceRef | null;
  endsAt: string;
}

/** The subset of a `GET /api/campaigns` row the admin's choices read. */
export interface ListedCampaign {
  id: string;
  title: string;
  scope: CampaignScope;
  namespace: CampaignNamespaceRef | null;
  startsAt: string;
  endsAt: string;
  state: CampaignState;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * A date (`YYYY-MM-DD`) and a time (`HH:MM`) read in the browser's own time zone, as a UTC ISO
 * instant. An empty date is null (for the start: *now*). An empty time takes `fallbackTime`.
 * Anything unparsable is `"invalid"`.
 */
export function localDateTimeToIso(date: string, time: string, fallbackTime = "00:00"): string | null | "invalid" {
  if (date.trim() === "") return null;
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  const t = /^(\d{2}):(\d{2})$/.exec((time.trim() || fallbackTime).slice(0, 5));
  if (!d || !t) return "invalid";
  const [y, m, day] = [Number(d[1]), Number(d[2]), Number(d[3])];
  const [hh, mm] = [Number(t[1]), Number(t[2])];
  if (m < 1 || m > 12 || day < 1 || day > 31 || hh > 23 || mm > 59) return "invalid";
  const local = new Date(y, m - 1, day, hh, mm, 0, 0);
  // A day that does not exist (31 April) rolls over — refuse it rather than move it.
  if (local.getFullYear() !== y || local.getMonth() !== m - 1 || local.getDate() !== day) return "invalid";
  return local.toISOString();
}

/** A UTC ISO instant as the form's local date and time inputs. */
export function isoToLocalParts(iso: string | null | undefined): { date: string; time: string } {
  if (!iso) return { date: "", time: "" };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: "", time: "" };
  return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}

/** §48.4: the running campaigns open to a challenge of `namespaceId` — organization-wide ones
 *  first, each group by soonest end. */
export function eligiblePickable(pickable: readonly PickableCampaign[], namespaceId: string): PickableCampaign[] {
  return pickable
    .filter((c) => c.scope === "org" || c.namespace?.id === namespaceId)
    .sort((a, b) => compareRunningCampaigns({ scope: a.scope, endsAt: new Date(a.endsAt) }, { scope: b.scope, endsAt: new Date(b.endsAt) }));
}

/** The option label: a namespace campaign is followed by its `/<slug>`. */
export function campaignOptionLabel(c: { title: string; scope: CampaignScope; namespace: CampaignNamespaceRef | null }): string {
  return c.scope === "namespace" && c.namespace ? `${c.title} /${c.namespace.slug}` : c.title;
}

/**
 * §48.4 an admin's choices for a challenge: every running campaign it is eligible for, and every
 * closed one during whose run it was created (`starts_at ≤ created_at < ends_at`) — never a
 * scheduled one. Running first (organization-wide first, by soonest end), then closed, most
 * recently closed first.
 */
export function adminCampaignChoices(campaigns: readonly ListedCampaign[], challenge: { namespaceId: string; createdAt: string }): ListedCampaign[] {
  const created = new Date(challenge.createdAt).getTime();
  const eligible = (c: ListedCampaign) => c.scope === "org" || c.namespace?.id === challenge.namespaceId;
  const running = campaigns
    .filter((c) => c.state === "running" && eligible(c))
    .sort((a, b) => compareRunningCampaigns({ scope: a.scope, endsAt: new Date(a.endsAt) }, { scope: b.scope, endsAt: new Date(b.endsAt) }));
  const closed = campaigns
    .filter((c) => c.state === "closed" && eligible(c) && new Date(c.startsAt).getTime() <= created && created < new Date(c.endsAt).getTime())
    .sort((a, b) => new Date(b.endsAt).getTime() - new Date(a.endsAt).getTime());
  return [...running, ...closed];
}
