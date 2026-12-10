"use client";
// Home → Campaigns (INNOBOX_SPEC.md §48.5): the first section of the signed-in dashboard, above
// Featured — a banner for each running campaign the viewer can see and has not hidden, at most
// three, as `GET /api/dashboard` sends them (already ordered and visibility-filtered, invariant 2).
// A banner: the title (a link to the campaign's page), a namespace campaign's `/<slug>`, the
// summary, the time left (computed here from the end), the per-viewer count (omitted at zero), a
// Submit a challenge button when the viewer can submit into it, and ✕ — which hides it from this
// person's Home on every device (POST /api/campaigns/:id/hidden) and says where it can still be
// found. Absent when there is nothing to show.
import Link from "next/link";
import { useEffect, useState } from "react";
import { CAMPAIGN_HIDDEN_TOAST, CAMPAIGNS_PATH, campaignCountSoFar, campaignTimeLeft, type CampaignScope } from "@innobox/shared/campaigns";
import { postJson } from "@/lib/api-client";
import { invalidateApi } from "@/lib/ui";
import { campaignHref } from "./CampaignChip";

export interface HomeCampaign {
  id: string;
  title: string;
  summary: string;
  scope: CampaignScope;
  namespace: { id: string; slug: string; name: string } | null;
  endsAt: string;
  challengeCount: number;
  canSubmit: boolean;
}

export function CampaignBanners({ items }: { items: HomeCampaign[] }) {
  const [hidden, setHidden] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The time left is the browser's own reading of the end; it is taken after mount, so the server
  // render and the first client render agree.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(t);
  }, []);

  const visible = items.filter((c) => !hidden.includes(c.id) && (now === null || campaignTimeLeft(new Date(c.endsAt), now) !== null));

  const hide = async (id: string) => {
    setError(null);
    setHidden((cur) => [...cur, id]);
    try {
      await postJson(`/api/campaigns/${encodeURIComponent(id)}/hidden`, { hidden: true });
      invalidateApi("/api/dashboard");
      setToast(CAMPAIGN_HIDDEN_TOAST);
      window.setTimeout(() => setToast((cur) => (cur === CAMPAIGN_HIDDEN_TOAST ? null : cur)), 3600);
    } catch (err) {
      setHidden((cur) => cur.filter((x) => x !== id));
      setError(err instanceof Error ? err.message : "Could not hide the campaign");
    }
  };

  if (visible.length === 0) {
    return toast ? (
      <div className="toast" role="status">
        {toast}
      </div>
    ) : null;
  }

  return (
    <section aria-labelledby="home-campaigns-heading" className="campaign-banners" data-testid="home-campaigns">
      <h2 id="home-campaigns-heading" className="sr-only">
        Campaigns
      </h2>
      {visible.map((c) => {
        const left = now ? campaignTimeLeft(new Date(c.endsAt), now) : null;
        const count = campaignCountSoFar(c.challengeCount);
        return (
          <article key={c.id} className="campaign-banner reveal" data-testid="campaign-banner">
            <div className="campaign-banner-body">
              <div className="campaign-banner-head">
                <span className="eyebrow campaign-banner-eyebrow">Campaign</span>
                {c.scope === "namespace" && c.namespace && <span className="sub mono">/{c.namespace.slug}</span>}
              </div>
              <Link href={campaignHref(c.id)} className="campaign-banner-title">
                {c.title}
              </Link>
              <p className="campaign-banner-summary">{c.summary}</p>
              <div className="campaign-banner-meta">
                {left && <span className="campaign-time-left">{left}</span>}
                {count && <span>{count}</span>}
              </div>
            </div>
            <div className="campaign-banner-actions">
              {c.canSubmit && (
                <Link href={`/challenges/new?campaign=${encodeURIComponent(c.id)}`} className="btn btn-primary btn-sm">
                  Submit a challenge
                </Link>
              )}
              <button type="button" className="campaign-banner-hide" aria-label="Hide this campaign from Home" title="Hide this campaign from Home" onClick={() => hide(c.id)}>
                ✕
              </button>
            </div>
          </article>
        );
      })}
      {error && (
        <p className="sub" role="alert" style={{ color: "var(--danger)", margin: "0 0 8px" }}>
          {error}
        </p>
      )}
      <Link href={CAMPAIGNS_PATH} className="campaign-banners-all">
        All campaigns
      </Link>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </section>
  );
}
