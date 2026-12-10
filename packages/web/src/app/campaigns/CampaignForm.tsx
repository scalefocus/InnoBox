"use client";
// The New campaign and Edit campaign form (INNOBOX_SPEC.md §48.2, §48.3). The scope — a platform
// admin chooses Organization-wide or a namespace, a namespace admin one of their namespaces, and a
// single choice shows as fixed text — exists on create only: it never changes. The start and the end
// are each a date and a time in the manager's own time zone, sent as UTC instants (invariant 10);
// an empty start means now. While the campaign runs, the start is fixed. The server applies every
// rule (lengths, the 1-to-90-day run, the cap) and its message is shown as is.
import { useState } from "react";
import {
  CAMPAIGN_DESCRIPTION_MAX,
  CAMPAIGN_MAX_DAYS,
  CAMPAIGN_SUMMARY_MAX,
  CAMPAIGN_TITLE_MAX,
  type CampaignScope,
  type CampaignState,
} from "@innobox/shared/campaigns";
import { isoToLocalParts, localDateTimeToIso, type CampaignNamespaceRef } from "@/lib/campaigns-client";
import { readJson } from "@/lib/api-client";

export interface CampaignCanCreate {
  org: boolean;
  namespaces: CampaignNamespaceRef[];
}

/** What the edit form starts from. */
export interface CampaignEditable {
  id: string;
  title: string;
  summary: string;
  description: string | null;
  startsAt: string;
  endsAt: string;
  state: CampaignState;
}

const LABEL: React.CSSProperties = {
  display: "block",
  fontFamily: "var(--font-mono)",
  fontSize: 11,
  letterSpacing: "0.1em",
  textTransform: "uppercase",
  color: "var(--faint)",
  marginBottom: 6,
};

const ORG = "org";

export function CampaignForm({
  canCreate,
  campaign,
  onSaved,
  onCancel,
}: {
  /** Create: the scopes the caller manages. */
  canCreate?: CampaignCanCreate;
  /** Edit: the campaign as it is. */
  campaign?: CampaignEditable;
  onSaved: (id: string) => void;
  onCancel: () => void;
}) {
  const editing = !!campaign;
  const scopeChoices: { value: string; label: string }[] = [
    ...(canCreate?.org ? [{ value: ORG, label: "Organization-wide" }] : []),
    ...(canCreate?.namespaces ?? []).map((ns) => ({ value: ns.id, label: `${ns.name} (/${ns.slug})` })),
  ];
  const [scopeValue, setScopeValue] = useState(scopeChoices[0]?.value ?? "");
  const [title, setTitle] = useState(campaign?.title ?? "");
  const [summary, setSummary] = useState(campaign?.summary ?? "");
  const [description, setDescription] = useState(campaign?.description ?? "");
  const start0 = isoToLocalParts(campaign?.startsAt);
  const end0 = isoToLocalParts(campaign?.endsAt);
  const [startDate, setStartDate] = useState(start0.date);
  const [startTime, setStartTime] = useState(start0.time);
  const [endDate, setEndDate] = useState(end0.date);
  const [endTime, setEndTime] = useState(end0.time);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const startFixed = editing && campaign!.state !== "scheduled";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const endsAt = localDateTimeToIso(endDate, endTime, "23:59");
    if (endsAt === null || endsAt === "invalid") {
      setError(endsAt === null ? "Enter the end." : "The end is not a valid date and time.");
      return;
    }
    const startsAt = startFixed ? undefined : localDateTimeToIso(startDate, startTime);
    if (startsAt === "invalid") {
      setError("The start is not a valid date and time.");
      return;
    }
    const body: Record<string, unknown> = {
      title,
      summary,
      description: description.trim() === "" ? null : description,
      endsAt,
    };
    if (!startFixed) body.startsAt = startsAt;
    if (!editing) {
      const scope: CampaignScope = scopeValue === ORG ? "org" : "namespace";
      body.scope = scope;
      if (scope === "namespace") body.namespaceId = scopeValue;
    }
    setSaving(true);
    try {
      const res = await fetch(editing ? `/api/campaigns/${encodeURIComponent(campaign!.id)}` : "/api/campaigns", {
        method: editing ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await readJson(res);
      if (!res.ok) throw new Error(json.error ?? "Could not save the campaign");
      const saved = json.campaign as { id?: string } | undefined;
      onSaved(saved?.id ?? campaign?.id ?? "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the campaign");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="card card-pad campaign-form reveal" onSubmit={submit} data-testid="campaign-form">
      <h2 className="campaign-form-title">{editing ? "Edit campaign" : "New campaign"}</h2>
      {!editing && (
        <div>
          <label style={LABEL} htmlFor="campaign-scope">
            Scope
          </label>
          {scopeChoices.length === 1 ? (
            <div id="campaign-scope" className="campaign-scope-fixed">
              {scopeChoices[0]!.label}
            </div>
          ) : (
            <select id="campaign-scope" className="field" style={{ width: "100%" }} value={scopeValue} onChange={(e) => setScopeValue(e.target.value)}>
              {scopeChoices.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          )}
        </div>
      )}
      <div>
        <label style={LABEL} htmlFor="campaign-title">
          Title
        </label>
        <input id="campaign-title" className="field" style={{ width: "100%" }} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={CAMPAIGN_TITLE_MAX} required />
      </div>
      <div>
        <label style={LABEL} htmlFor="campaign-summary">
          Summary
        </label>
        <input
          id="campaign-summary"
          className="field"
          style={{ width: "100%" }}
          value={summary}
          onChange={(e) => setSummary(e.target.value.replace(/[\r\n]+/g, " "))}
          maxLength={CAMPAIGN_SUMMARY_MAX}
          required
          aria-describedby="campaign-summary-hint"
        />
        <div id="campaign-summary-hint" className="sub" style={{ marginTop: 4 }}>
          One line, shown on the Home banner.
        </div>
      </div>
      <div>
        <label style={LABEL} htmlFor="campaign-description">
          Description <span style={{ textTransform: "none", letterSpacing: 0 }}>(optional)</span>
        </label>
        <textarea
          id="campaign-description"
          className="field"
          style={{ width: "100%", minHeight: 110, resize: "vertical" }}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={CAMPAIGN_DESCRIPTION_MAX}
        />
      </div>
      <div className="campaign-form-dates">
        <fieldset className="campaign-form-when" disabled={startFixed}>
          <legend style={LABEL}>Start</legend>
          <div className="campaign-form-pair">
            <input type="date" className="field" aria-label="Start date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            <input type="time" className="field" aria-label="Start time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          </div>
          <div className="sub" style={{ marginTop: 4 }}>
            {startFixed ? "The start can't change once the campaign has started." : "Leave empty to start now."}
          </div>
        </fieldset>
        <fieldset className="campaign-form-when">
          <legend style={LABEL}>End</legend>
          <div className="campaign-form-pair">
            <input type="date" className="field" aria-label="End date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
            <input type="time" className="field" aria-label="End time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
          </div>
          <div className="sub" style={{ marginTop: 4 }}>
            In your own time zone. A campaign runs for at least one day and at most {CAMPAIGN_MAX_DAYS} days.
          </div>
        </fieldset>
      </div>
      {error && (
        <p className="muted" role="alert" style={{ color: "var(--danger)", margin: 0 }}>
          {error}
        </p>
      )}
      <div style={{ display: "flex", gap: 10 }}>
        <button type="submit" className="btn btn-primary btn-sm" disabled={saving || (!editing && scopeChoices.length === 0)}>
          {saving ? "Saving…" : editing ? "Save changes" : "Create campaign"}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
      </div>
    </form>
  );
}
