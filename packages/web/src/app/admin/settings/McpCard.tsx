"use client";
// The "AI agents (MCP)" card on /admin/settings (INNOBOX_SPEC.md §25.10, §14.3, §47.9): the two
// switches (§2.2 preference pills) — "Allow AI agents to connect" (`mcp_enabled`) and "Allow
// namespace-restricted content over MCP" (`mcp_restricted_content_enabled`), both off by default —
// the access/refresh token lifetimes (validated server-side: 5–1440 minutes, 1–365 days), the
// read-only server URL, the counts of live connections, approved clients and AI tools waiting for
// approval (§47.16), and the clients platform admins approve (./McpClients). Off is dormant, not
// revoked; there is deliberately no "revoke everything" control. Every change is audited
// server-side (§25.13, §47.12). Platform-admin gate lives in the page. The card carries the id the
// "waiting for approval" notice links to (§12.1 event 29).
import { useCallback, useEffect, useRef, useState } from "react";
import { MCP_CARD_ANCHOR } from "@innobox/shared/mcp";
import { patchJson, readJson } from "@/lib/api-client";
import { McpClients } from "./McpClients";

const URL_ = "/api/admin/mcp";

interface McpView {
  enabled: boolean;
  restrictedContentEnabled: boolean;
  accessTokenTtlMinutes: number;
  refreshTokenTtlDays: number;
  serverUrl: string;
  liveConnections: number;
  approvedClients: number;
  /** §47.16: waiting-list entries plus the unreviewed clients someone was refused for. */
  waitingClients: number;
}

/** The server-side bounds (§25.3), mirrored for the inputs' min/max and the Save guard. */
const ACCESS_MIN = 5;
const ACCESS_MAX = 1440;
const REFRESH_MIN = 1;
const REFRESH_MAX = 365;

const n = (v: number) => v.toLocaleString("en");
const plural = (count: number, one: string, many: string) => `${n(count)} ${count === 1 ? one : many}`;

function inRange(raw: string, min: number, max: number): boolean {
  const v = Number(raw);
  return raw.trim() !== "" && Number.isInteger(v) && v >= min && v <= max;
}

async function fetchView(): Promise<McpView> {
  const res = await fetch(URL_, { headers: { accept: "application/json" }, cache: "no-store" });
  const json = await readJson(res);
  if (!res.ok) throw new Error(json.error ?? "Could not load the AI agents settings");
  return json as unknown as McpView;
}

export function McpCard({ onNotice }: { onNotice: (m: string) => void }) {
  const [view, setView] = useState<McpView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | "enabled" | "restricted" | "ttl">(null);
  // The lifetime inputs, as typed. Re-seeded only on load and after a lifetime save, so flipping
  // a switch never wipes what the admin is typing.
  const [accessTtl, setAccessTtl] = useState("");
  const [refreshTtl, setRefreshTtl] = useState("");
  const cardRef = useRef<HTMLDivElement>(null);

  const applyView = useCallback((v: McpView, reseedTtl: boolean) => {
    setView(v);
    if (!reseedTtl) return;
    setAccessTtl(String(v.accessTokenTtlMinutes));
    setRefreshTtl(String(v.refreshTokenTtlDays));
  }, []);

  // The counts follow a client change (approve, delete…) without touching what is being typed.
  const refreshCounts = useCallback(() => {
    fetchView().then(
      (v) => applyView(v, false),
      () => {},
    );
  }, [applyView]);

  useEffect(() => {
    let live = true;
    fetchView().then(
      (v) => {
        if (!live) return;
        applyView(v, true);
      },
      (err: unknown) => {
        if (live) setLoadError(err instanceof Error ? err.message : "Could not load the AI agents settings");
      },
    );
    return () => {
      live = false;
    };
  }, [applyView]);

  // The card renders only once its settings have loaded — after the browser has given up on the
  // fragment — so a notice that links here (§12.1 event 29) is brought to it by hand.
  const loaded = view !== null;
  useEffect(() => {
    if (!loaded || window.location.hash !== `#${MCP_CARD_ANCHOR}`) return;
    cardRef.current?.scrollIntoView({ block: "start" });
  }, [loaded]);

  if (loadError && !view) {
    return (
      <div className="card card-pad reveal" style={{ marginBottom: 18 }}>
        <p className="muted" style={{ margin: 0 }}>
          {loadError}
        </p>
      </div>
    );
  }
  if (!view) return <p className="muted">Loading AI agents settings…</p>;

  const patch = async (what: "enabled" | "restricted" | "ttl", body: Partial<McpView>, done: string) => {
    setBusy(what);
    try {
      const json = await patchJson(URL_, body);
      applyView(json as unknown as McpView, what === "ttl");
      onNotice(done);
    } catch (err) {
      onNotice(err instanceof Error ? err.message : "Could not save the AI agents settings");
    } finally {
      setBusy(null);
    }
  };

  const toggleEnabled = () =>
    patch(
      "enabled",
      { enabled: !view.enabled },
      view.enabled ? "Agent access switched off. Connections are kept and resume when it is switched back on." : "Agent access switched on.",
    );

  const toggleRestricted = () =>
    patch(
      "restricted",
      { restrictedContentEnabled: !view.restrictedContentEnabled },
      view.restrictedContentEnabled ? "Namespace-restricted content is no longer shared with agents." : "Namespace-restricted content is now shared with agents.",
    );

  const ttlValid = inRange(accessTtl, ACCESS_MIN, ACCESS_MAX) && inRange(refreshTtl, REFRESH_MIN, REFRESH_MAX);
  const ttlDirty = accessTtl.trim() !== String(view.accessTokenTtlMinutes) || refreshTtl.trim() !== String(view.refreshTokenTtlDays);
  const saveTtl = () =>
    patch("ttl", { accessTokenTtlMinutes: Number(accessTtl), refreshTokenTtlDays: Number(refreshTtl) }, "Token lifetimes saved.");

  return (
    <div className="card card-pad reveal" style={{ marginBottom: 18 }} data-testid="mcp-card" id={MCP_CARD_ANCHOR} ref={cardRef}>
      <div className="settings-head">
        <h3>AI agents (MCP)</h3>
        <div className="settings-head-meta">
          <span className={view.enabled ? "pill pill-ok" : "pill pill-muted"} data-testid="mcp-status-pill">
            {view.enabled ? "On" : "Off"}
          </span>
        </div>
      </div>
      <p className="muted" style={{ fontSize: 13, margin: "0 0 14px" }}>
        Lets people connect AI agents such as Claude Code, Claude or VS Code to InnoBox. An agent acts as the person who approved it: it can read
        what they can see and submit, propose and comment for them, marked &quot;via agent&quot;. It can never like, change a status, assign,
        triage or administer. Only the clients you approve below can connect.
      </p>

      <div className="row" style={{ padding: "8px 0", border: 0 }}>
        <div className="grow">
          <div className="ttl">Allow AI agents to connect</div>
          <div className="sub">
            Off by default. Off means dormant, not revoked: connections are kept and resume when this is switched back on, without anyone
            approving their agent again.
          </div>
        </div>
        <div className="toggle-field">
          <span className={`toggle-state${view.enabled ? " is-on" : ""}`} aria-hidden="true">
            {view.enabled ? "On" : "Off"}
          </span>
          <button
            type="button"
            className="toggle toggle-pref"
            role="switch"
            aria-checked={view.enabled}
            aria-label="Allow AI agents to connect"
            disabled={busy !== null}
            onClick={toggleEnabled}
          >
            <span className="toggle-knob" aria-hidden="true">
              {view.enabled ? "🤖" : "·"}
            </span>
          </button>
        </div>
      </div>

      <div className="row" style={{ padding: "8px 0", border: 0 }}>
        <div className="grow">
          <div className="ttl">Allow namespace-restricted content over MCP</div>
          <div className="sub">
            Off by default. While off, agents behave as if namespace-restricted challenges, their solutions and their comments do not exist.
            Agents send what they read to the AI model their user runs. InnoBox does not control that model.
          </div>
        </div>
        <div className="toggle-field">
          <span className={`toggle-state${view.restrictedContentEnabled ? " is-on" : ""}`} aria-hidden="true">
            {view.restrictedContentEnabled ? "On" : "Off"}
          </span>
          <button
            type="button"
            className="toggle toggle-pref"
            role="switch"
            aria-checked={view.restrictedContentEnabled}
            aria-label="Allow namespace-restricted content over MCP"
            disabled={busy !== null}
            onClick={toggleRestricted}
          >
            <span className="toggle-knob" aria-hidden="true">
              {view.restrictedContentEnabled ? "🔓" : "🔒"}
            </span>
          </button>
        </div>
      </div>

      <div style={{ padding: "8px 0" }}>
        <div className="ttl">Token lifetimes</div>
        <div className="settings-grid" style={{ marginTop: 6 }}>
          <label>
            Access token lifetime (minutes, {ACCESS_MIN}–{ACCESS_MAX})
            <input
              className="field"
              type="number"
              min={ACCESS_MIN}
              max={ACCESS_MAX}
              step={1}
              value={accessTtl}
              onChange={(e) => setAccessTtl(e.target.value)}
              aria-label="Access token lifetime in minutes"
            />
          </label>
          <label>
            Refresh token lifetime (days, {REFRESH_MIN}–{REFRESH_MAX})
            <input
              className="field"
              type="number"
              min={REFRESH_MIN}
              max={REFRESH_MAX}
              step={1}
              value={refreshTtl}
              onChange={(e) => setRefreshTtl(e.target.value)}
              aria-label="Refresh token lifetime in days"
            />
          </label>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            style={{ justifySelf: "start" }}
            disabled={busy !== null || !ttlDirty || !ttlValid}
            title={ttlValid ? undefined : `Minutes must be a whole number from ${ACCESS_MIN} to ${ACCESS_MAX}; days from ${REFRESH_MIN} to ${REFRESH_MAX}.`}
            onClick={saveTtl}
          >
            {busy === "ttl" ? "Saving…" : "Save"}
          </button>
        </div>
        <p className="muted" style={{ fontSize: 12, margin: "8px 0 0" }}>
          An agent gets a fresh access token automatically. The refresh lifetime is how long a connection may sit unused before its person has to
          approve it again.
        </p>
      </div>

      <section style={{ marginTop: 10, borderTop: "1px solid var(--line)", paddingTop: 14 }}>
        <div className="settings-field" style={{ marginBottom: 10 }}>
          <span className="ttl">Server URL</span>
          <code className="mono mcp-server-url" data-testid="mcp-server-url">
            {view.serverUrl || "—"}
          </code>
        </div>
        <p className="muted" style={{ fontSize: 13, margin: "0 0 12px" }} data-testid="mcp-counts">
          {plural(view.liveConnections, "live connection", "live connections")} · {plural(view.approvedClients, "approved client", "approved clients")} ·{" "}
          <span data-testid="mcp-waiting-count">{n(view.waitingClients)} waiting for approval</span>
        </p>

        <McpClients onNotice={onNotice} onChanged={refreshCounts} />
      </section>
    </div>
  );
}
