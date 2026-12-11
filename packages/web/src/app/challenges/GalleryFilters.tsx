"use client";
// The §13.1 gallery filters — status, impact area, topic (§34.6), campaign (§49.10), namespace, author name — as one control row,
// shared by the Challenges gallery and the Search page (§13.4, where they narrow the results
// alongside the query). Pure presentation: the API applies the filters, visibility-filtered and
// anonymity-safe (an author filter never matches an anonymous item).
import { useEffect, useRef, useState } from "react";
import { cachedGet } from "@/lib/ui";
import { CHALLENGE_STATUS_LABEL } from "./status";

export interface GalleryFilterValues {
  status: string;
  impactAreaId: string;
  /** §34.6: a topic's id — the gallery keeps it in its URL as `topic`. */
  topicId: string;
  /** §49.10: a campaign's id — the gallery keeps it in its URL as `campaign`. */
  campaignId: string;
  namespaceId: string;
  authorName: string;
}

export const EMPTY_GALLERY_FILTERS: GalleryFilterValues = { status: "", impactAreaId: "", topicId: "", campaignId: "", namespaceId: "", authorName: "" };

/** §49.10: a filter option — `GET /api/campaigns/options` → `filter` (running, then closed). */
interface CampaignOption {
  id: string;
  title: string;
  state: string;
}

interface ImpactArea {
  id: string;
  name: string;
  active: boolean;
}

interface TopicOption {
  id: string;
  name: string;
}

interface NamespaceOption {
  id: string;
  slug: string;
  displayName: string;
}

/** Writes the non-empty filters onto a query string (the API's parameter names). */
export function applyGalleryFilters(params: URLSearchParams, filters: GalleryFilterValues): URLSearchParams {
  if (filters.status) params.set("status", filters.status);
  if (filters.impactAreaId) params.set("impactAreaId", filters.impactAreaId);
  if (filters.topicId) params.set("topic", filters.topicId);
  if (filters.campaignId) params.set("campaign", filters.campaignId);
  if (filters.namespaceId) params.set("namespaceId", filters.namespaceId);
  if (filters.authorName.trim()) params.set("authorName", filters.authorName.trim());
  return params;
}

/** Renders the filter controls as fragments, so the caller decides the surrounding row. */
export function GalleryFilterFields({
  value,
  onChange,
}: {
  value: GalleryFilterValues;
  onChange: (next: GalleryFilterValues) => void;
}) {
  const [impactAreas, setImpactAreas] = useState<ImpactArea[]>([]);
  const [topics, setTopics] = useState<TopicOption[]>([]);
  const [namespaces, setNamespaces] = useState<NamespaceOption[]>([]);
  const [campaigns, setCampaigns] = useState<CampaignOption[] | null>(null);
  const [extraCampaign, setExtraCampaign] = useState<CampaignOption | null>(null);

  useEffect(() => {
    cachedGet<{ impactAreas: ImpactArea[] }>("/api/impact-areas")
      .then((j) => setImpactAreas(j.impactAreas))
      .catch(() => {});
    // §34.6: the active topics only — a retired one still filters, but is not offered.
    cachedGet<{ topics: TopicOption[] }>("/api/topics")
      .then((j) => setTopics(j.topics))
      .catch(() => {});
    cachedGet<{ namespaces: NamespaceOption[] }>("/api/namespaces")
      .then((j) => setNamespaces(j.namespaces))
      .catch(() => {});
    // §49.10: campaigns come and go with their dates — read fresh, not from the shared cache.
    fetch("/api/campaigns/options", { headers: { accept: "application/json" } })
      .then((res) => (res.ok ? res.json() : { filter: [] }))
      .then((j: { filter?: CampaignOption[] }) => setCampaigns(Array.isArray(j.filter) ? j.filter : []))
      .catch(() => setCampaigns([]));
  }, []);

  // §49.10: an id the viewer cannot resolve is dropped, and the list renders unfiltered. One that
  // is visible but older than the options list keeps filtering, under its own title.
  const latest = useRef({ value, onChange });
  useEffect(() => {
    latest.current = { value, onChange };
  });
  const campaignId = value.campaignId;
  useEffect(() => {
    if (!campaignId || campaigns === null || campaigns.some((c) => c.id === campaignId)) return;
    let live = true;
    fetch(`/api/campaigns/${encodeURIComponent(campaignId)}`, { headers: { accept: "application/json" } })
      .then(async (res) => {
        if (!live) return;
        if (!res.ok) {
          const cur = latest.current;
          if (cur.value.campaignId === campaignId) cur.onChange({ ...cur.value, campaignId: "" });
          return;
        }
        const json = (await res.json()) as { id?: string; title?: string; state?: string; campaign?: { id: string; title: string; state: string } };
        const c = json.campaign ?? json;
        if (live && typeof c.id === "string") setExtraCampaign({ id: c.id, title: String(c.title ?? ""), state: String(c.state ?? "") });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [campaignId, campaigns]);
  const campaignOptions = [
    ...(campaigns ?? []),
    ...(extraCampaign && extraCampaign.id === campaignId && !(campaigns ?? []).some((c) => c.id === extraCampaign.id) ? [extraCampaign] : []),
  ];

  const set = (patch: Partial<GalleryFilterValues>) => onChange({ ...value, ...patch });

  return (
    <>
      <select className="field" aria-label="Status" value={value.status} onChange={(e) => set({ status: e.target.value })}>
        <option value="">All statuses</option>
        {Object.keys(CHALLENGE_STATUS_LABEL).map((s) => (
          <option key={s} value={s}>
            {CHALLENGE_STATUS_LABEL[s]}
          </option>
        ))}
      </select>
      <select className="field" aria-label="Impact area" value={value.impactAreaId} onChange={(e) => set({ impactAreaId: e.target.value })}>
        <option value="">All impact areas</option>
        {impactAreas.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
      {(topics.length > 0 || value.topicId) && (
        <select className="field" aria-label="Topic" value={value.topicId} onChange={(e) => set({ topicId: e.target.value })}>
          <option value="">All topics</option>
          {value.topicId && !topics.some((t) => t.id === value.topicId) && (
            <option value={value.topicId} disabled>
              Retired topic
            </option>
          )}
          {topics.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      )}
      {(campaignOptions.length > 0 || value.campaignId) && (
        <select className="field" aria-label="Campaign" value={value.campaignId} onChange={(e) => set({ campaignId: e.target.value })}>
          <option value="">All campaigns</option>
          {value.campaignId && !campaignOptions.some((c) => c.id === value.campaignId) && (
            <option value={value.campaignId} disabled>
              Campaign
            </option>
          )}
          {campaignOptions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.state === "closed" ? `${c.title} (closed)` : c.title}
            </option>
          ))}
        </select>
      )}
      <select className="field" aria-label="Namespace" value={value.namespaceId} onChange={(e) => set({ namespaceId: e.target.value })}>
        <option value="">All my namespaces</option>
        {namespaces.map((ns) => (
          <option key={ns.id} value={ns.id}>
            {ns.displayName}
          </option>
        ))}
      </select>
      <input
        className="field"
        aria-label="Author name"
        placeholder="Filter by author name"
        value={value.authorName}
        onChange={(e) => set({ authorName: e.target.value })}
      />
    </>
  );
}
