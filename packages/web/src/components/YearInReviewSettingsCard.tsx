"use client";
// Platform settings → Year in review (INNOBOX_SPEC.md §49.9, §14.3): one switch, on by default. Off
// removes the account-menu item and the Home card, answers the page and its API with 404 and stops
// the daily announcement; the per-person markers are kept, so turning it back on inside a window
// tells only the people not yet told. Audited server-side as `settings.year_in_review_enabled_changed`.
// The same pill switch, optimistic flip and revert as the Hype card.
import { useState } from "react";
import { YIR_COPY } from "@innobox/shared/year-in-review";
import { invalidateApi } from "@/lib/ui";

export function YearInReviewSettingsCard({ enabled, onChanged, onError }: { enabled: boolean; onChanged: () => void; onError: (m: string) => void }) {
  const [on, setOn] = useState(enabled);
  const [saving, setSaving] = useState(false);

  const toggle = async () => {
    const next = !on;
    setOn(next);
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ yearInReviewEnabled: next }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Could not save the year in review setting");
      // The menu item and the Home card read these; refresh them on the next visit.
      invalidateApi("/api/me");
      invalidateApi("/api/dashboard");
      onChanged();
    } catch (err) {
      setOn(!next);
      onError(err instanceof Error ? err.message : "Could not save the year in review setting");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card card-pad reveal" style={{ marginBottom: 18 }}>
      <h3 style={{ fontFamily: "var(--font-display)", fontSize: 17, marginBottom: 12 }}>Year in review</h3>
      <div className="row" style={{ border: 0, padding: 0 }}>
        <div className="grow">
          <div className="ttl">Year in review</div>
          <div className="sub">{YIR_COPY.settingsLine}</div>
        </div>
        <div className="toggle-field">
          <span className={`toggle-state${on ? " is-on" : ""}`} aria-hidden="true">
            {on ? "On" : "Off"}
          </span>
          <button
            type="button"
            className="toggle toggle-pref"
            role="switch"
            aria-checked={on}
            aria-label="Year in review"
            disabled={saving}
            onClick={toggle}
          >
            <span className="toggle-knob" aria-hidden="true">
              {on ? "✓" : "·"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
