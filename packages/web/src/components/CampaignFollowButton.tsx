"use client";
// The Follow button for a campaign (INNOBOX_SPEC.md §50.8) — on a started campaign's page and its
// row on `/campaigns`. The same button as a topic's (§34.4): *Follow*, or *Following* while followed
// (and *Unfollow* on hover or focus then), `aria-pressed`, and it sets the wanted state through
// POST /api/campaigns/:id/follow, so a repeated click is harmless. Following is silent. The flip
// is optimistic: a refused request slides it back and says why.
import { useEffect, useState } from "react";
import { postJson } from "@/lib/api-client";

export function CampaignFollowButton({ campaignId, following, onChange }: { campaignId: string; following: boolean; onChange?: (following: boolean) => void }) {
  const [on, setOn] = useState(following);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [armed, setArmed] = useState(false);

  useEffect(() => setOn(following), [following]);

  const toggle = async () => {
    if (busy) return;
    const next = !on;
    setError(null);
    setOn(next);
    setBusy(true);
    try {
      await postJson(`/api/campaigns/${encodeURIComponent(campaignId)}/follow`, { following: next });
      onChange?.(next);
    } catch (err) {
      setOn(!next);
      setError(err instanceof Error ? err.message : "Could not update the campaign");
    } finally {
      setBusy(false);
    }
  };

  const label = on ? (armed ? "Unfollow" : "Following") : "Follow";
  return (
    <span className="topic-follow">
      <button
        type="button"
        className={on ? "btn btn-sm" : "btn btn-sm btn-primary"}
        aria-pressed={on}
        onClick={toggle}
        onMouseEnter={() => setArmed(true)}
        onMouseLeave={() => setArmed(false)}
        onFocus={() => setArmed(true)}
        onBlur={() => setArmed(false)}
        data-testid="campaign-follow"
      >
        {label}
      </button>
      {error && (
        <span className="sub" style={{ color: "var(--danger)" }} role="status">
          {error}
        </span>
      )}
    </span>
  );
}
