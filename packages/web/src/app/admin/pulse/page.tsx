"use client";
// The namespace pulse (INNOBOX_SPEC.md §51.5): one namespace's weekly brief — what has waited longest
// for a reviewer, emerging themes and likely duplicates — with a namespace picker (carried in the
// URL) and a week picker. Readers are the namespace's admins and committee and platform admins; the
// API is the gate (404 to anyone else) and filters every entry for the reader. Themes and pairs are
// AI suggestions, shown as escaped plain text. The only actions are Mark as duplicate (the existing
// dialog, whose own checks decide), Not a duplicate and Regenerate.
import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { cachedGet } from "@/lib/ui";
import { readJson } from "@/lib/api-client";
import { Breadcrumb, adminCrumbs } from "@/components/Breadcrumb";
import { useDateFmt } from "@/components/DateFormat";
import { MarkDuplicateButton } from "@/components/MarkDuplicate";
import { CHALLENGE_STATUS_LABEL, SOLUTION_STATUS_LABEL, statusPillClass } from "@/app/challenges/status";

interface MeResponse {
  roles: { platformAdmin: boolean; namespaceAdmin: string[] };
  aiDisplayName?: string;
}

interface PulseIndex {
  effective: boolean;
  namespaces: { id: string; name: string; weeks: string[] }[];
}

interface ChallengeRef {
  number: string;
  title: string;
  status: string;
  namespaceId: string;
  namespaceName: string;
}

interface Brief {
  namespaceId: string;
  weekStart: string;
  generatedAt: string;
  effective: boolean;
  canRegenerate: boolean;
  regenerationsLeft: number;
  waiting: {
    type: "challenge" | "solution";
    number: string;
    challengeNumber: string;
    title: string;
    status: string;
    nowStatus: string | null;
    daysWaiting: number;
    assignee: { id: string; displayName: string } | null;
  }[];
  themes: { name: string; summary: string; newThisWeek: boolean; challenges: ChallengeRef[] }[];
  themesStatus: "pending" | "ready" | "failed" | "empty";
  pairs: { challenges: [ChallengeRef, ChallengeRef]; reason: string; resolved: boolean; canMarkDuplicate: boolean; canDismiss: boolean; challengeIds: [string, string] }[];
  pairsStatus: "pending" | "ready" | "failed" | "empty";
}

const digits = (n: string) => n.replace(/\D/g, "");
const challengeHref = (number: string) => `/challenges/${digits(number)}`;

export default function PulsePage() {
  return (
    <Suspense fallback={<p className="muted">Loading…</p>}>
      <PulseGate />
    </Suspense>
  );
}

function PulseGate() {
  const [state, setState] = useState<{ status: "loading" } | { status: "forbidden" } | { status: "ok"; index: PulseIndex; admin: boolean; aiName: string }>({ status: "loading" });

  useEffect(() => {
    let live = true;
    Promise.all([cachedGet<MeResponse>("/api/me"), fetch("/api/pulse", { headers: { accept: "application/json" } })])
      .then(async ([me, res]) => {
        if (!live) return;
        if (!res.ok) return setState({ status: "forbidden" });
        const index = (await res.json()) as PulseIndex;
        if (live) setState({ status: "ok", index, admin: me.roles.platformAdmin || me.roles.namespaceAdmin.length > 0, aiName: me.aiDisplayName ?? "AI" });
      })
      .catch(() => {
        if (live) setState({ status: "forbidden" });
      });
    return () => {
      live = false;
    };
  }, []);

  return (
    <>
      <div className="page-head reveal">
        {state.status === "ok" && state.admin && <Breadcrumb items={adminCrumbs("Namespace pulse")} />}
        <h1 className="page-title">Namespace pulse</h1>
        <p className="page-sub">A weekly brief of each namespace: what has waited longest for a reviewer, emerging themes and challenges that look like duplicates.</p>
      </div>
      {state.status === "loading" && <p className="muted">Loading…</p>}
      {state.status === "forbidden" && (
        <div className="card card-pad empty reveal">
          <div className="ico">🔒</div>
          <p className="muted" style={{ margin: 0 }}>
            The namespace pulse is for namespace admins and committee members.
          </p>
        </div>
      )}
      {state.status === "ok" && <PulseBrowser index={state.index} aiName={state.aiName} />}
    </>
  );
}

function PulseBrowser({ index, aiName }: { index: PulseIndex; aiName: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const fmt = useDateFmt();
  const requested = params.get("namespace");
  const ns = index.namespaces.find((n) => n.id === requested) ?? index.namespaces[0]!;
  const [week, setWeek] = useState<string>(ns.weeks[0] ?? "");
  const [brief, setBrief] = useState<Brief | null | "missing">(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast((cur) => (cur === message ? null : cur)), 3200);
  };

  // A new namespace starts at its newest week — adjusted while rendering, not in an effect.
  const [seenNs, setSeenNs] = useState(ns.id);
  if (seenNs !== ns.id) {
    setSeenNs(ns.id);
    setWeek(ns.weeks[0] ?? "");
  }

  const load = useCallback(async () => {
    const res = await fetch(`/api/pulse/${ns.id}?week=${encodeURIComponent(week)}`, { headers: { accept: "application/json" } });
    setBrief(res.ok ? ((await res.json()) as Brief) : "missing");
  }, [ns.id, week]);

  useEffect(() => {
    let live = true;
    fetch(`/api/pulse/${ns.id}?week=${encodeURIComponent(week)}`, { headers: { accept: "application/json" } })
      .then(async (res) => {
        const next = res.ok ? ((await res.json()) as Brief) : "missing";
        if (live) setBrief(next);
      })
      .catch(() => {
        if (live) setBrief("missing");
      });
    return () => {
      live = false;
    };
  }, [ns.id, week]);

  const regenerate = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/pulse/${ns.id}/regenerate`, { method: "POST" });
      const json = await readJson(res);
      if (!res.ok) return notify(json.error ?? "Couldn't regenerate the pulse.");
      notify(`${aiName} is rewriting this week's brief — reload in a minute or two.`);
      await load();
    } finally {
      setBusy(false);
    }
  };

  const dismiss = async (ids: [string, string]) => {
    if (!window.confirm("Hide this pair from every future pulse?")) return;
    setBusy(true);
    try {
      const res = await fetch("/api/pulse/pairs/dismiss", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ challengeIds: ids }) });
      if (!res.ok) {
        const json = await readJson(res);
        return notify(json.error ?? "Couldn't hide the pair.");
      }
      notify("Pair hidden.");
      await load();
    } finally {
      setBusy(false);
    }
  };

  const pendingLine = `Not written yet — ${aiName} will try again within the hour.`;
  const failedLine = `${aiName} couldn't write this section this week.`;

  return (
    <>
      <div className="card card-pad reveal" style={{ marginBottom: 18, display: "flex", gap: 14, flexWrap: "wrap", alignItems: "end" }}>
        <label className="field" style={{ margin: 0 }}>
          <span className="label">Namespace</span>
          <select
            className="input"
            value={ns.id}
            data-testid="pulse-namespace"
            onChange={(e) => router.replace(`/admin/pulse?namespace=${encodeURIComponent(e.target.value)}`)}
          >
            {index.namespaces.map((n) => (
              <option key={n.id} value={n.id}>
                {n.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field" style={{ margin: 0 }}>
          <span className="label">Week</span>
          <select className="input" value={week} data-testid="pulse-week" onChange={(e) => setWeek(e.target.value)}>
            {ns.weeks.map((w) => (
              <option key={w} value={w}>
                Week of {fmt.date(`${w}T12:00:00Z`)}
              </option>
            ))}
          </select>
        </label>
        {brief && brief !== "missing" && brief.canRegenerate && (
          <div style={{ marginLeft: "auto" }}>
            {brief.regenerationsLeft > 0 ? (
              <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void regenerate()} data-testid="pulse-regenerate">
                Regenerate
              </button>
            ) : (
              <span className="muted" style={{ fontSize: 13.5 }}>
                Regenerated 3 times today — try again tomorrow.
              </span>
            )}
          </div>
        )}
      </div>

      {!index.effective && (
        <p className="muted reveal" data-testid="pulse-off">
          The pulse is switched off — no new briefs are being written.
        </p>
      )}

      {brief === null && <p className="muted">Loading…</p>}
      {brief === "missing" && <p className="muted">There is no brief for this week.</p>}
      {brief && brief !== "missing" && (
        <>
          <p className="muted reveal" style={{ marginTop: 0 }}>
            Week of {fmt.date(`${brief.weekStart}T12:00:00Z`)} · written by {aiName} on {fmt.dateTime(brief.generatedAt)}
            <br />
            Themes and pairs are suggestions by {aiName} — they may be inaccurate.
          </p>

          <section className="card card-pad reveal" style={{ marginBottom: 18 }} data-testid="pulse-waiting">
            <h3 style={{ fontFamily: "var(--font-display)", fontSize: 17, marginBottom: 10 }}>Waited longest</h3>
            {brief.waiting.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>
                Nothing has waited on a reviewer.
              </p>
            ) : (
              brief.waiting.map((w) => {
                const labels = w.type === "challenge" ? CHALLENGE_STATUS_LABEL : SOLUTION_STATUS_LABEL;
                return (
                  <div className="row" key={w.number}>
                    <div className="grow">
                      <div className="ttl">
                        <Link href={w.type === "challenge" ? challengeHref(w.number) : `${challengeHref(w.challengeNumber)}#${w.number}`}>
                          {w.type === "challenge" ? w.number : `${w.number} (${w.challengeNumber})`}
                        </Link>{" "}
                        {w.type === "challenge" ? w.title : `A solution to: ${w.title}`}
                      </div>
                      <div className="sub">
                        <span className={statusPillClass(w.status)}>{labels[w.status] ?? w.status}</span> waiting {w.daysWaiting} {w.daysWaiting === 1 ? "day" : "days"}
                        {w.nowStatus && <span className="muted"> · Now {(labels[w.nowStatus] ?? w.nowStatus).toLowerCase()}</span>}
                      </div>
                    </div>
                    <div className="sub">{w.assignee ? w.assignee.displayName : "Unassigned"}</div>
                  </div>
                );
              })
            )}
          </section>

          <section className="card card-pad reveal" style={{ marginBottom: 18 }} data-testid="pulse-themes">
            <h3 style={{ fontFamily: "var(--font-display)", fontSize: 17, marginBottom: 10 }}>Emerging themes</h3>
            {brief.themesStatus === "pending" && brief.themes.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>{pendingLine}</p>
            ) : brief.themesStatus === "failed" && brief.themes.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>{failedLine}</p>
            ) : brief.themes.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>
                No themes this week.
              </p>
            ) : (
              brief.themes.map((t, i) => (
                <div className="row" key={i}>
                  <div className="grow">
                    <div className="ttl">
                      {t.name} {t.newThisWeek && <span className="pill pill-accent">New this week</span>}
                    </div>
                    {t.summary && <div className="sub">{t.summary}</div>}
                    <div className="sub">
                      {t.challenges.map((c, j) => (
                        <span key={c.number}>
                          {j > 0 && ", "}
                          <Link href={challengeHref(c.number)}>{c.number}</Link> {c.title}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ))
            )}
          </section>

          <section className="card card-pad reveal" style={{ marginBottom: 18 }} data-testid="pulse-pairs">
            <h3 style={{ fontFamily: "var(--font-display)", fontSize: 17, marginBottom: 10 }}>Look like duplicates</h3>
            {brief.pairsStatus === "pending" && brief.pairs.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>{pendingLine}</p>
            ) : brief.pairsStatus === "failed" && brief.pairs.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>{failedLine}</p>
            ) : brief.pairs.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>
                No likely duplicates this week.
              </p>
            ) : (
              brief.pairs.map((p) => {
                const [older, newer] = Number(digits(p.challenges[0].number)) < Number(digits(p.challenges[1].number)) ? p.challenges : [p.challenges[1], p.challenges[0]];
                return (
                  <div className="row" key={p.challengeIds.join("|")} data-testid="pulse-pair" style={p.resolved ? { opacity: 0.6 } : undefined}>
                    <div className="grow" style={p.resolved ? { textDecoration: "line-through" } : undefined}>
                      {p.challenges.map((c) => (
                        <div className="ttl" key={c.number}>
                          <Link href={challengeHref(c.number)}>{c.number}</Link> {c.title}{" "}
                          <span className={statusPillClass(c.status)}>{CHALLENGE_STATUS_LABEL[c.status] ?? c.status}</span>
                          {c.namespaceId !== brief.namespaceId && <span className="muted"> · in {c.namespaceName}</span>}
                        </div>
                      ))}
                      {p.reason && <div className="sub">{p.reason}</div>}
                    </div>
                    {p.resolved ? (
                      <span className="muted">Resolved</span>
                    ) : (
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        {p.canMarkDuplicate && <PairMark newer={newer.number} older={older.number} busy={busy} onMarked={async (t) => { notify(t); await load(); }} />}
                        {p.canDismiss && (
                          <button type="button" className="btn btn-sm btn-ghost" disabled={busy} data-testid="pulse-dismiss" onClick={() => void dismiss(p.challengeIds)}>
                            Not a duplicate
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </section>
        </>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  );
}

/** "Mark CH-30 as a duplicate of CH-12": the §42.3 dialog on the newer challenge, the older picked. */
function PairMark({ newer, older, busy, onMarked }: { newer: string; older: string; busy: boolean; onMarked: (toast: string) => Promise<void> }) {
  return <MarkDuplicateButton challengeNumber={newer} busy={busy} label={`Mark ${newer} as a duplicate of ${older}`} original={older} testId="pulse-mark" onMarked={onMarked} />;
}
