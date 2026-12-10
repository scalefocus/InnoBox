"use client";
// A closed campaign's closing note (INNOBOX_SPEC.md §48.7) — the text at the top of the results,
// and, for a manager, its editor: write, change or remove (an empty save removes it) through
// PUT /api/campaigns/:id/note. Saving notifies no one.
//
// Draft with AI follows the §22.10 flow: shown only while AI is available (`GET /api/ai/draft`,
// no switch of its own and no disabled ghost); clicked, never automatic; when the editor already
// holds text it asks first — Replace or Cancel — before anything is sent; while it runs the button
// reads "Drafting…" with Cancel and the text is read-only; a single-step Undo restores the text from
// before the draft and goes away on the next draft, on save, or as soon as the manager edits the
// text. Nothing is stored until the manager saves, and the saved note is their text, with no marker.
import { useEffect, useRef, useState } from "react";
import { CAMPAIGN_NOTE_MAX } from "@innobox/shared/campaigns";
import { useDateFmt } from "@/components/DateFormat";
import { readJson } from "@/lib/api-client";

export interface CampaignNote {
  text: string;
  by: { id: string; displayName: string } | null;
  at: string;
}

const DRAFT_ERROR = "Couldn't draft the note right now — try again later.";
const OMITTED_RESTRICTED = "Namespace-only challenges were left out.";

export function CampaignNoteBlock({
  campaignId,
  note,
  canManage,
  onSaved,
}: {
  campaignId: string;
  note: CampaignNote | null;
  canManage: boolean;
  onSaved: () => void;
}) {
  const fmt = useDateFmt();
  const [editing, setEditing] = useState(false);

  if (!note && !canManage) return null;

  return (
    <div className="campaign-note" data-testid="campaign-note">
      <h3 className="campaign-subheading">Closing note</h3>
      {!editing && note && (
        <>
          <p className="campaign-note-text">{note.text}</p>
          <div className="sub">{note.by ? `${note.by.displayName}, ${fmt.date(note.at)}` : fmt.date(note.at)}</div>
        </>
      )}
      {!editing && !note && <p className="muted campaign-note-empty">No closing note yet.</p>}
      {!editing && canManage && (
        <button type="button" className="btn btn-sm" style={{ marginTop: 10 }} onClick={() => setEditing(true)}>
          {note ? "Edit note" : "Write a closing note"}
        </button>
      )}
      {editing && (
        <NoteEditor
          campaignId={campaignId}
          initial={note?.text ?? ""}
          onDone={(saved) => {
            setEditing(false);
            if (saved) onSaved();
          }}
        />
      )}
    </div>
  );
}

function NoteEditor({ campaignId, initial, onDone }: { campaignId: string; initial: string; onDone: (saved: boolean) => void }) {
  const [text, setText] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ai, setAi] = useState<{ available: boolean; displayName: string } | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [undo, setUndo] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [omitted, setOmitted] = useState(false);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    let live = true;
    fetch("/api/ai/draft", { headers: { accept: "application/json" } })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (live && json) setAi({ available: !!json.available, displayName: String(json.displayName ?? "AI") });
      })
      .catch(() => {});
    return () => {
      live = false;
      abort.current?.abort();
    };
  }, []);

  const runDraft = async () => {
    setConfirming(false);
    setUndo(null);
    setAiError(null);
    setOmitted(false);
    const before = text;
    const ctl = new AbortController();
    abort.current = ctl;
    setDrafting(true);
    try {
      const res = await fetch(`/api/campaigns/${encodeURIComponent(campaignId)}/note/draft`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
        signal: ctl.signal,
      });
      const json = await readJson(res);
      if (!res.ok || typeof json.text !== "string") throw new Error(json.error ?? DRAFT_ERROR);
      setText(json.text);
      setOmitted(json.omittedRestricted === true);
      if (json.text !== before) setUndo(before);
    } catch (err) {
      if (!ctl.signal.aborted) setAiError(err instanceof Error ? err.message : DRAFT_ERROR);
    } finally {
      if (abort.current === ctl) abort.current = null;
      setDrafting(false);
    }
  };

  const startDraft = () => {
    if (drafting) return;
    if (text.trim() !== "") setConfirming(true);
    else void runDraft();
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    setUndo(null);
    try {
      const res = await fetch(`/api/campaigns/${encodeURIComponent(campaignId)}/note`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const json = await readJson(res);
      if (!res.ok) throw new Error(json.error ?? "Could not save the note");
      onDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the note");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="campaign-note-editor">
      <label className="sr-only" htmlFor="campaign-note-text">
        Closing note
      </label>
      <textarea
        id="campaign-note-text"
        className="field"
        style={{ width: "100%", minHeight: 140, resize: "vertical" }}
        value={text}
        readOnly={drafting}
        maxLength={CAMPAIGN_NOTE_MAX}
        onChange={(e) => {
          setText(e.target.value);
          setUndo(null);
        }}
      />
      {ai?.available && (
        <div className="ai-draft" data-testid="campaign-note-ai">
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            {drafting ? (
              <>
                <span className="btn btn-sm" aria-live="polite" role="status">
                  <span className="spinner" aria-hidden="true" /> Drafting…
                </span>
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => abort.current?.abort()}>
                  Cancel
                </button>
              </>
            ) : (
              <button type="button" className="btn btn-sm" onClick={startDraft} disabled={saving}>
                ✨ Draft with {ai.displayName}
              </button>
            )}
            {undo !== null && !drafting && (
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => {
                  setText(undo);
                  setUndo(null);
                }}
              >
                Undo
              </button>
            )}
          </div>
          {omitted && !drafting && (
            <p className="sub" style={{ margin: "6px 0 0" }}>
              {OMITTED_RESTRICTED}
            </p>
          )}
          {aiError && (
            <p className="muted" role="alert" style={{ color: "var(--danger)", fontSize: 13, margin: "6px 0 0" }}>
              {aiError}
            </p>
          )}
          {confirming && (
            <div role="dialog" aria-modal="false" aria-labelledby="campaign-note-confirm" className="ai-draft-confirm">
              <p id="campaign-note-confirm" style={{ margin: "0 0 10px", fontSize: 14 }}>
                The note already has text. Replace it with a draft from {ai.displayName}?
              </p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" className="btn btn-sm btn-primary" onClick={() => void runDraft()}>
                  Replace
                </button>
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => setConfirming(false)}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      {error && (
        <p className="muted" role="alert" style={{ color: "var(--danger)", margin: "8px 0 0" }}>
          {error}
        </p>
      )}
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={saving || drafting}>
          {saving ? "Saving…" : text.trim() === "" && initial.trim() !== "" ? "Remove note" : "Save note"}
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={saving}
          onClick={() => {
            abort.current?.abort();
            onDone(false);
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
