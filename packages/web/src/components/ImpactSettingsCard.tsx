"use client";
// Platform settings → Impact tracking (INNOBOX_SPEC.md §48.10, §14.3): the switch, on by default,
// and the one platform currency. Off hides every impact surface and closes its routes; the records
// are kept. The currency relabels existing figures and converts nothing, and stays editable while
// the switch is off. Audited server-side as `settings.impact_enabled_changed` and
// `settings.impact_currency_changed`. The same pill switch, optimistic flip and revert as the Hype
// card.
import { useMemo, useState } from "react";
import { IMPACT_COPY, supportedCurrencies } from "@innobox/shared/impact";
import { invalidateApi } from "@/lib/ui";

export function ImpactSettingsCard({
  enabled,
  currency,
  onChanged,
  onError,
}: {
  enabled: boolean;
  currency: string;
  onChanged: () => void;
  onError: (m: string) => void;
}) {
  const [on, setOn] = useState(enabled);
  const [code, setCode] = useState(currency);
  const [saving, setSaving] = useState(false);
  // The stored code is always offered, even if this browser's list does not know it.
  const options = useMemo(() => [...new Set([currency, ...supportedCurrencies()])].sort(), [currency]);

  const save = async (patch: { impactEnabled?: boolean; impactCurrency?: string }, revert: () => void) => {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Could not save the impact tracking setting");
      // The impact surfaces read these; refresh them on the next visit.
      invalidateApi("/api/dashboard");
      invalidateApi("/api/profile");
      invalidateApi("/api/implementation-board");
      invalidateApi("/api/challenges");
      onChanged();
    } catch (err) {
      revert();
      onError(err instanceof Error ? err.message : "Could not save the impact tracking setting");
    } finally {
      setSaving(false);
    }
  };

  const toggle = () => {
    const next = !on;
    setOn(next);
    void save({ impactEnabled: next }, () => setOn(!next));
  };

  const changeCurrency = (next: string) => {
    const before = code;
    setCode(next);
    void save({ impactCurrency: next }, () => setCode(before));
  };

  return (
    <div className="card card-pad reveal" style={{ marginBottom: 18 }} data-testid="impact-settings">
      <h3 style={{ fontFamily: "var(--font-display)", fontSize: 17, marginBottom: 12 }}>{IMPACT_COPY.settingsTitle}</h3>
      <div className="row" style={{ border: 0, padding: 0 }}>
        <div className="grow">
          <div className="ttl">{IMPACT_COPY.settingsTitle}</div>
          <div className="sub">{IMPACT_COPY.settingsSub}</div>
        </div>
        <div className="toggle-field">
          <span className={`toggle-state${on ? " is-on" : ""}`} aria-hidden="true">
            {on ? "On" : "Off"}
          </span>
          <button type="button" className="toggle toggle-pref" role="switch" aria-checked={on} aria-label={IMPACT_COPY.settingsTitle} disabled={saving} onClick={toggle}>
            <span className="toggle-knob" aria-hidden="true">
              {on ? "📈" : "·"}
            </span>
          </button>
        </div>
      </div>
      <div className="row" style={{ border: 0, padding: "14px 0 0" }}>
        <div className="grow">
          <label className="ttl" htmlFor="impact-currency">
            {IMPACT_COPY.currencyLabel}
          </label>
          <div className="sub">{IMPACT_COPY.currencySub}</div>
        </div>
        <select id="impact-currency" className="field" style={{ width: "auto" }} value={code} disabled={saving} onChange={(e) => changeCurrency(e.target.value)}>
          {options.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
