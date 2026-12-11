"use client";
// Campaigns (INNOBOX_SPEC.md §50.6): time-boxed calls for challenges on one theme. Three sections,
// each absent when empty — Scheduled (only the ones the viewer manages, soonest start first),
// Running (organization-wide first, each group by soonest end) and Closed (most recently closed
// first, 20 at a time with Show more) — in the order `GET /api/campaigns` sends them. A row: the
// title (a link), its scope, the summary, the dates, the viewer's own count (omitted at zero) and,
// once started, the Follow button. Anyone who manages some scope also gets New campaign (§50.3).
// Every list and count is the viewer's own (invariant 2): the API decides.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { CampaignScope, CampaignState } from "@innobox/shared/campaigns";
import { useDateFmt } from "@/components/DateFormat";
import { CampaignFollowButton } from "@/components/CampaignFollowButton";
import { campaignHref } from "@/components/CampaignChip";
import { readJson } from "@/lib/api-client";
import { CampaignForm, type CampaignCanCreate } from "./CampaignForm";

interface CampaignListItem {
  id: string;
  title: string;
  summary: string;
  scope: CampaignScope;
  namespace: { id: string; slug: string; name: string } | null;
  startsAt: string;
  endsAt: string;
  state: CampaignState;
  challengeCount: number;
  following: boolean;
  hidden: boolean;
  canManage: boolean;
  canSubmit: boolean;
}

interface CampaignsPayload {
  scheduled: CampaignListItem[];
  running: CampaignListItem[];
  closed: { items: CampaignListItem[]; nextCursor: string | number | null };
  canCreate: CampaignCanCreate;
}

export default function CampaignsPage() {
  const router = useRouter();
  const [data, setData] = useState<CampaignsPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    let live = true;
    fetch("/api/campaigns", { headers: { accept: "application/json" } })
      .then(async (res) => {
        const json = await readJson(res);
        if (!res.ok) throw new Error(json.error ?? "Could not load campaigns");
        if (live) setData(json as unknown as CampaignsPayload);
      })
      .catch((err) => {
        if (live) setError(err instanceof Error ? err.message : "Could not load campaigns");
      });
    return () => {
      live = false;
    };
  }, []);

  const showMore = async () => {
    if (!data || data.closed.nextCursor === null || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await fetch(`/api/campaigns?cursor=${encodeURIComponent(String(data.closed.nextCursor))}`, { headers: { accept: "application/json" } });
      const json = (await readJson(res)) as unknown as CampaignsPayload & { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Could not load more campaigns");
      setData((cur) =>
        cur
          ? {
              ...cur,
              closed: {
                items: [...cur.closed.items, ...json.closed.items.filter((c) => !cur.closed.items.some((x) => x.id === c.id))],
                nextCursor: json.closed.nextCursor,
              },
            }
          : cur,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load more campaigns");
    } finally {
      setLoadingMore(false);
    }
  };

  const setFollowing = (id: string, following: boolean) =>
    setData((cur) => {
      if (!cur) return cur;
      const upd = (list: CampaignListItem[]) => list.map((c) => (c.id === id ? { ...c, following } : c));
      return { ...cur, running: upd(cur.running), closed: { ...cur.closed, items: upd(cur.closed.items) } };
    });

  const canCreate = !!data && (data.canCreate.org || data.canCreate.namespaces.length > 0);
  const empty = !!data && data.scheduled.length === 0 && data.running.length === 0 && data.closed.items.length === 0;

  return (
    <>
      <div className="page-head reveal" style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
        <div>
          <div className="eyebrow">Discover</div>
          <h1 className="page-title">Campaigns</h1>
          <p className="page-sub">Time-boxed calls for challenges on one theme.</p>
        </div>
        {canCreate && !creating && (
          <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
            New campaign
          </button>
        )}
      </div>

      {creating && data && (
        <div style={{ marginBottom: 22 }}>
          <CampaignForm canCreate={data.canCreate} onSaved={(id) => router.push(campaignHref(id))} onCancel={() => setCreating(false)} />
        </div>
      )}

      {error && (
        <p className="muted" role="alert" style={{ color: "var(--danger)" }}>
          {error}
        </p>
      )}
      {!data && !error && <p className="muted">Loading…</p>}
      {empty && (
        <div className="card card-pad empty reveal">
          <div className="ico">📣</div>
          <p className="muted" style={{ margin: 0 }}>
            No campaigns yet.
          </p>
        </div>
      )}

      {data && data.scheduled.length > 0 && <CampaignSection heading="Scheduled" items={data.scheduled} onFollow={setFollowing} />}
      {data && data.running.length > 0 && <CampaignSection heading="Running" items={data.running} onFollow={setFollowing} />}
      {data && data.closed.items.length > 0 && (
        <CampaignSection heading="Closed" items={data.closed.items} onFollow={setFollowing}>
          {data.closed.nextCursor !== null && (
            <button type="button" className="btn btn-ghost btn-sm campaign-more" onClick={showMore} disabled={loadingMore}>
              {loadingMore ? "Loading…" : "Show more"}
            </button>
          )}
        </CampaignSection>
      )}
    </>
  );
}

function CampaignSection({
  heading,
  items,
  onFollow,
  children,
}: {
  heading: string;
  items: CampaignListItem[];
  onFollow: (id: string, following: boolean) => void;
  children?: React.ReactNode;
}) {
  const id = `campaigns-${heading.toLowerCase()}`;
  return (
    <section aria-labelledby={id} className="campaign-section">
      <h2 id={id} className="campaign-section-heading">
        {heading}
      </h2>
      <div className="rows" data-testid={id}>
        {items.map((c) => (
          <CampaignRow key={c.id} campaign={c} onFollow={onFollow} />
        ))}
      </div>
      {children}
    </section>
  );
}

function CampaignRow({ campaign: c, onFollow }: { campaign: CampaignListItem; onFollow: (id: string, following: boolean) => void }) {
  const fmt = useDateFmt();
  return (
    <div className="row campaign-row" data-testid="campaign-row">
      <div className="grow">
        <div className="campaign-row-head">
          <Link className="ttl" href={campaignHref(c.id)}>
            {c.title}
          </Link>
          <span className="sub mono">{c.scope === "org" ? "Organization-wide" : c.namespace ? `/${c.namespace.slug}` : ""}</span>
        </div>
        <div className="sub">{c.summary}</div>
        <div className="sub mono campaign-row-dates">
          {c.state === "scheduled" ? `Starts ${fmt.dateTime(c.startsAt)}` : `${fmt.date(c.startsAt)} – ${fmt.date(c.endsAt)}`}
        </div>
      </div>
      {c.challengeCount > 0 && (
        <span className="sub mono campaign-row-count">
          {c.challengeCount} challenge{c.challengeCount === 1 ? "" : "s"}
        </span>
      )}
      {c.state !== "scheduled" && <CampaignFollowButton campaignId={c.id} following={c.following} onChange={(f) => onFollow(c.id, f)} />}
    </div>
  );
}
