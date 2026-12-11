"use client";
// Platform settings → Status targets (INNOBOX_SPEC.md §50.4). One number field per open status of a
// challenge and of a solution (1–365 days, or empty for no target), saved together; Restore defaults
// only fills the fields. Below them the *Weekly stuck-items e-mail* switch — the same pill switch,
// optimistic flip and slide-back as the Hype card — with its next send in the viewer's local time,
// and **Send me a preview**, which queues the acting admin's own report. Audited server-side.
import { useMemo, useState } from "react";
import {
  DEFAULT_STATUS_TARGETS,
  OPEN_CHALLENGE_STATUSES,
  OPEN_SOLUTION_STATUSES,
  OPEN_STATUS_LABEL,
  STATUS_TARGETS_COPY as COPY,
  parseTargetField,
  type StatusTargetKind,
  type StatusTargets,
} from "@innobox/shared/status-targets";
import { statusPillClass } from "@/app/challenges/status";
import { useDateFmt } from "@/components/DateFormat";

type Drafts = { challenge: Record<string, string>; solution: Record<string, string> };

function toDrafts(targets: StatusTargets): Drafts {
  const side = (rec: Record<string, number | null>) => Object.fromEntries(Object.entries(rec).map(([k, v]) => [k, v === null ? "" : String(v)]));
  return { challenge: side(targets.challenge), solution: side(targets.solution) };
}

/** The drafts as targets, or null while any field is invalid. */
function fromDrafts(drafts: Drafts): StatusTargets | null {
  const out = { challenge: {}, solution: {} } as StatusTargets;
  for (const kind of ["challenge", "solution"] as const) {
    for (const [status, text] of Object.entries(drafts[kind])) {
      const parsed = parseTargetField(text);
      if (!parsed.ok) return null;
      (out[kind] as Record<string, number | null>)[status] = parsed.value;
    }
  }
  return out;
}

export function StatusTargetsCard({
  targets,
  enabled,
  nextAt,
  onChanged,
  onError,
}: {
  targets: StatusTargets;
  enabled: boolean;
  nextAt: string | null;
  onChanged: () => void;
  onError: (m: string) => void;
}) {
  const fmt = useDateFmt();
  const [drafts, setDrafts] = useState<Drafts>(() => toDrafts(targets));
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [on, setOn] = useState(enabled);
  const [switchError, setSwitchError] = useState<string | null>(null);
  const [flipping, setFlipping] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [previewNote, setPreviewNote] = useState<string | null>(null);

  const saved = useMemo(() => JSON.stringify(toDrafts(targets)), [targets]);
  const parsed = fromDrafts(drafts);
  const dirty = JSON.stringify(drafts) !== saved;

  const save = async () => {
    if (!parsed) return;
    setSaving(true);
    setStatus(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ statusTargets: parsed }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Could not save the targets");
      setStatus(COPY.saved);
      onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not save the targets");
    } finally {
      setSaving(false);
    }
  };

  const toggle = async () => {
    const next = !on;
    setOn(next);
    setSwitchError(null);
    setFlipping(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ stuckReportEnabled: next }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Could not save the setting");
      onChanged();
    } catch (err) {
      setOn(!next);
      setSwitchError(err instanceof Error ? err.message : "Could not save the setting");
    } finally {
      setFlipping(false);
    }
  };

  const preview = async () => {
    setPreviewing(true);
    setPreviewNote(null);
    try {
      const res = await fetch("/api/admin/stuck-report/preview", { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Could not send the preview");
      setPreviewNote(json.queued ? COPY.previewSent : COPY.previewEmpty);
    } catch (err) {
      setPreviewNote(err instanceof Error ? err.message : "Could not send the preview");
    } finally {
      setPreviewing(false);
    }
  };

  const group = (kind: StatusTargetKind, statuses: readonly string[], title: string) => (
    <fieldset className="status-targets-group" style={{ border: 0, padding: 0, margin: 0 }}>
      <legend className="ttl" style={{ marginBottom: 8 }}>
        {title}
      </legend>
      {statuses.map((s) => {
        const text = drafts[kind][s] ?? "";
        const valid = parseTargetField(text).ok;
        const label = (OPEN_STATUS_LABEL[kind] as Record<string, string>)[s] ?? s;
        const id = `target-${kind}-${s}`;
        return (
          <div key={s} className="status-target-row" data-testid={id}>
            <label htmlFor={id} className={statusPillClass(s)}>
              {label}
            </label>
            <span className="status-target-field">
              <input
                id={id}
                className="input"
                inputMode="numeric"
                value={text}
                aria-invalid={!valid}
                aria-describedby={valid ? undefined : `${id}-error`}
                onChange={(e) => {
                  setStatus(null);
                  setDrafts((d) => ({ ...d, [kind]: { ...d[kind], [s]: e.target.value } }));
                }}
                style={{ width: 72 }}
              />
              <span className="muted">{COPY.daysUnit}</span>
            </span>
            {kind === "challenge" && s === "valid" && <div className="sub muted status-target-hint">{COPY.validChallengeHint}</div>}
            {!valid && (
              <div id={`${id}-error`} className="sub status-target-hint" style={{ color: "var(--danger)" }} role="status">
                {COPY.invalidField}
              </div>
            )}
          </div>
        );
      })}
    </fieldset>
  );

  return (
    <div className="card card-pad reveal" style={{ marginBottom: 18 }} data-testid="status-targets-card">
      <h3 style={{ fontFamily: "var(--font-display)", fontSize: 17, marginBottom: 6 }}>{COPY.cardTitle}</h3>
      <p className="muted" style={{ margin: "0 0 14px", fontSize: 13.5 }}>
        {COPY.cardSubtitle}
      </p>
      <div className="status-targets-grid">
        {group("challenge", OPEN_CHALLENGE_STATUSES, COPY.challengesGroup)}
        {group("solution", OPEN_SOLUTION_STATUSES, COPY.solutionsGroup)}
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 14 }}>
        <button type="button" className="btn btn-primary btn-sm" disabled={!dirty || !parsed || saving} onClick={save}>
          {COPY.save}
        </button>
        <button
          type="button"
          className="btn btn-sm"
          disabled={saving}
          onClick={() => {
            setStatus(null);
            setDrafts(toDrafts(DEFAULT_STATUS_TARGETS));
          }}
        >
          {COPY.restoreDefaults}
        </button>
        {status && (
          <span className="sub muted" role="status">
            {status}
          </span>
        )}
      </div>

      <div className="row" style={{ border: 0, borderTop: "1px solid var(--line)", padding: "14px 0 0", marginTop: 16 }}>
        <div className="grow">
          <div className="ttl">{COPY.emailSwitch}</div>
          <div className="sub">{COPY.emailSwitchText}</div>
          {on && nextAt && (
            <div className="sub muted" data-testid="stuck-report-next">
              {COPY.nextEmail} {fmt.dateTime(nextAt)}
            </div>
          )}
          {switchError && (
            <div className="sub" style={{ color: "var(--danger)" }} role="status">
              {switchError}
            </div>
          )}
        </div>
        <div className="toggle-field">
          <span className={`toggle-state${on ? " is-on" : ""}`} aria-hidden="true">
            {on ? "On" : "Off"}
          </span>
          <button type="button" className="toggle toggle-pref" role="switch" aria-checked={on} aria-label={COPY.emailSwitch} disabled={flipping} onClick={toggle}>
            <span className="toggle-knob" aria-hidden="true">
              {on ? "◷" : "·"}
            </span>
          </button>
        </div>
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 12 }}>
        <button type="button" className="btn btn-sm" disabled={previewing} onClick={preview}>
          {COPY.preview}
        </button>
        {previewNote && (
          <span className="sub muted" role="status" data-testid="stuck-report-preview-note">
            {previewNote}
          </span>
        )}
      </div>
    </div>
  );
}
