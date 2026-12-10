"use client";
// Impact tracking on the page (INNOBOX_SPEC.md §48.4, §48.6, §48.7):
//   - ImpactBlock: a solution's recorded impact on its challenge's page — the figures, the note and
//     "Updated <date>"; the prompt and Record impact for a viewer who may record; Edit, and Clear for
//     an admin. Nothing in it names who recorded the figures (§48 decision 8).
//   - ImpactDialog: the one form for a first recording and an edit, a native modal <dialog>. A save
//     from a stale copy is refused and the form keeps what was typed.
//   - ImpactTotals: the three yearly totals and their muted line, for Home and a profile.
import { useEffect, useRef, useState } from "react";
import {
  IMPACT_COPY,
  IMPACT_FIGURES,
  IMPACT_FIGURE_LABEL,
  IMPACT_FIGURE_MAX,
  IMPACT_NOTE_MAX,
  impactClearConfirm,
  impactLongLines,
  impactTotalsLine,
  parseImpactInput,
  shownTotals,
  type ImpactFigure,
  type ImpactTotals as Totals,
  type ImpactView,
} from "@innobox/shared/impact";
import { useDateFmt } from "@/components/DateFormat";
import { readJson } from "@/lib/api-client";
import { invalidateApi } from "@/lib/ui";

/** The impact fields a solution carries — all absent while impact tracking is off (§48.12). */
export interface ImpactFields {
  impact?: ImpactView;
  canRecordImpact?: boolean;
  canClearImpact?: boolean;
  /** The platform currency, for a viewer who may record. */
  impactCurrency?: string;
}

/** The totals elsewhere read these; refresh them on the next visit after a change. */
function invalidateImpactReads(): void {
  invalidateApi("/api/dashboard");
  invalidateApi("/api/profile");
  invalidateApi("/api/implementation-board");
}

export function ImpactBlock({
  solution,
  onChanged,
  onError,
}: {
  /** `number` is "SOL-34". */
  solution: ImpactFields & { number: string; status: string };
  onChanged: () => void;
  onError: (m: string) => void;
}) {
  const fmt = useDateFmt();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const { impact } = solution;
  const implemented = solution.status === "implemented";
  // Absent flags = impact tracking is off: no block at all.
  if (solution.canRecordImpact === undefined) return null;
  // Nothing recorded: the prompt for those who may record, and no block for anyone else.
  if (!impact && !(implemented && solution.canRecordImpact)) return null;

  const digits = solution.number.replace(/\D/g, "");
  const clear = async () => {
    if (!window.confirm(impactClearConfirm(solution.number))) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/solutions/${digits}/impact`, { method: "DELETE" });
      if (!res.ok) throw new Error(((await readJson(res)).error as string) ?? "Could not remove the impact");
      invalidateImpactReads();
      onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not remove the impact");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={`impact-block${impact && !implemented ? " is-muted" : ""}`} aria-label={IMPACT_COPY.heading} data-testid="impact-block">
      <h4 className="impact-title">{IMPACT_COPY.heading}</h4>
      {impact ? (
        <>
          <ul className="impact-figures">
            {impactLongLines(impact, impact.currency).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {impact.note && <p className="impact-note">{impact.note}</p>}
          {implemented ? <p className="sub impact-updated">Updated {fmt.date(impact.updatedAt)}</p> : <p className="sub impact-updated">{IMPACT_COPY.notCounted}</p>}
        </>
      ) : (
        <p className="impact-prompt">{IMPACT_COPY.prompt}</p>
      )}
      {(solution.canRecordImpact || solution.canClearImpact) && (
        <div className="impact-actions">
          {solution.canRecordImpact && (
            <button type="button" className={`btn btn-sm${impact ? "" : " btn-primary"}`} disabled={busy} onClick={() => setOpen(true)} data-testid="impact-record">
              {impact ? IMPACT_COPY.edit : IMPACT_COPY.record}
            </button>
          )}
          {solution.canClearImpact && (
            <button type="button" className="btn btn-sm btn-ghost" disabled={busy} onClick={clear} data-testid="impact-clear">
              {IMPACT_COPY.clear}
            </button>
          )}
        </div>
      )}
      {open && (
        <ImpactDialog
          solutionNumber={solution.number}
          impact={impact ?? null}
          currency={impact?.currency ?? solution.impactCurrency ?? ""}
          onClose={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            invalidateImpactReads();
            onChanged();
          }}
          onReload={() => {
            setOpen(false);
            onChanged();
          }}
        />
      )}
    </section>
  );
}

/** A number field's text as a figure: empty → null; anything else must parse as a whole number. */
function figureOf(text: string): number | null | "invalid" {
  const trimmed = text.replace(/[\s,]/g, "");
  if (trimmed === "") return null;
  return /^\d+$/.test(trimmed) ? Number(trimmed) : "invalid";
}

function ImpactDialog({
  solutionNumber,
  impact,
  currency,
  onClose,
  onSaved,
  onReload,
}: {
  solutionNumber: string;
  impact: ImpactView | null;
  currency: string;
  onClose: () => void;
  onSaved: () => void;
  onReload: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [fields, setFields] = useState<Record<ImpactFigure, string>>({
    hoursSavedPerYear: impact?.hoursSavedPerYear?.toString() ?? "",
    costAvoidedPerYear: impact?.costAvoidedPerYear?.toString() ?? "",
    revenuePerYear: impact?.revenuePerYear?.toString() ?? "",
  });
  const [note, setNote] = useState(impact?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const body: Record<string, unknown> = { note: note.trim() === "" ? null : note };
    for (const figure of IMPACT_FIGURES) {
      const value = figureOf(fields[figure]);
      // An unparseable entry is sent as a string, which the shared check refuses with its message.
      body[figure] = value === "invalid" ? fields[figure] : value;
    }
    const parsed = parseImpactInput(body);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/solutions/${solutionNumber.replace(/\D/g, "")}/impact`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...parsed.value, baseUpdatedAt: impact?.updatedAt ?? null }),
      });
      const json = await readJson(res);
      if (res.status === 409 && json.code === "stale_impact") {
        setStale(true);
        setError((json.error as string) ?? IMPACT_COPY.stale);
        return;
      }
      if (!res.ok) {
        setError((json.error as string) ?? "Could not save the impact");
        return;
      }
      onSaved();
    } catch {
      setError("Could not save the impact");
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={ref}
      className="author-reveal-dialog propose-dialog"
      aria-labelledby="impact-dialog-title"
      data-testid="impact-dialog"
      onClose={onClose}
      onClick={(e) => {
        // A click on the backdrop lands on the dialog element itself.
        if (e.target === ref.current) ref.current?.close();
      }}
    >
      <form className="propose-body" onSubmit={submit} noValidate>
        <h2 id="impact-dialog-title" className="propose-title">
          {impact ? `Edit the impact of ${solutionNumber}` : `Record the impact of ${solutionNumber}`}
        </h2>
        <p className="muted propose-sub">{IMPACT_COPY.noFigure}</p>
        {IMPACT_FIGURES.map((figure) => (
          <div key={figure}>
            <label className="propose-label" htmlFor={`impact-${figure}`}>
              {IMPACT_FIGURE_LABEL[figure]}
            </label>
            <div className="impact-field">
              <input
                id={`impact-${figure}`}
                className="field"
                inputMode="numeric"
                autoComplete="off"
                placeholder={IMPACT_COPY.hint}
                aria-describedby={`impact-${figure}-hint`}
                value={fields[figure]}
                disabled={saving || stale}
                onChange={(e) => setFields((cur) => ({ ...cur, [figure]: e.target.value }))}
              />
              {figure !== "hoursSavedPerYear" && currency && <span className="mono impact-currency">{currency}</span>}
            </div>
            <p id={`impact-${figure}-hint`} className="sub" style={{ margin: "4px 0 0" }}>
              {IMPACT_COPY.hint} · up to {IMPACT_FIGURE_MAX[figure].toLocaleString("en-US")}
            </p>
          </div>
        ))}
        <label className="propose-label" htmlFor="impact-note">
          {IMPACT_COPY.noteLabel}
        </label>
        <textarea
          id="impact-note"
          className="field"
          style={{ minHeight: 70, resize: "vertical" }}
          maxLength={IMPACT_NOTE_MAX}
          value={note}
          disabled={saving || stale}
          onChange={(e) => setNote(e.target.value)}
        />
        <div className="propose-counter sub mono" aria-live="polite">
          {[...note].length} / {IMPACT_NOTE_MAX}
        </div>
        {error && (
          <p className="tag-error" role="alert" data-testid="impact-error">
            {error}
          </p>
        )}
        <div className="propose-actions">
          <button type="button" className="btn btn-sm btn-ghost" disabled={saving} onClick={() => ref.current?.close()}>
            {IMPACT_COPY.cancel}
          </button>
          {stale ? (
            <button type="button" className="btn btn-sm btn-primary" onClick={onReload}>
              Reload
            </button>
          ) : (
            <button type="submit" className="btn btn-sm btn-primary" disabled={saving} data-testid="impact-save">
              {saving ? "Saving…" : IMPACT_COPY.save}
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}

/** §48.6 / §48.7: the three yearly totals — a zero one left out — and the muted line. Renders
 *  nothing without totals, so the section has no heading and no empty state. */
export function ImpactTotals({ totals, heading }: { totals: Totals | undefined | null; heading: string }) {
  if (!totals) return null;
  const shown = shownTotals(totals);
  if (shown.length === 0) return null;
  return (
    <section className="card reveal impact-totals" aria-label={heading} data-testid="impact-totals">
      <h3 className="impact-totals-title">{heading}</h3>
      <div className="stat-row">
        {shown.map((t) => (
          <div className="stat" key={t.figure} data-testid={`impact-total-${t.figure}`}>
            <div className="stat-num">{t.value}</div>
            <div className="stat-label">{t.label}</div>
          </div>
        ))}
      </div>
      <p className="sub impact-totals-line">{impactTotalsLine(totals.solutionCount)}</p>
    </section>
  );
}
