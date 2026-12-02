"use client";
// The client list of the "AI agents (MCP)" card (INNOBOX_SPEC.md §47.9): platform admins approve
// every MCP client — nothing registers itself (§47.2). Three parts:
// - Approved clients — one row each: name, source / built-in / blocked pills, the tool tag, the
//   client ID, where each return address leads, live connections and last use, and who approved
//   it. Actions: Edit (a by-hand or approved self-registered client), Refresh (an identity-URL
//   client: fetch the document again and re-tick its addresses), Block / Unblock, Delete.
// - Add a client — a documented tool (fills in the built-in values and its tag), by identity URL
//   (Preview fetches the document; loopback addresses arrive ticked, every other address
//   unticked; Approve fetches it again server-side), or by hand (InnoBox issues a client ID, shown
//   after saving).
// - Waiting for approval (§47.16) — shown only while entries exist: the identity URLs someone was
//   refused for, as mono text and never a link, with who first opened one and when it was last
//   asked for. Approve… opens Add a client by identity URL with the URL filled in; Dismiss deletes
//   the entry.
// - Registered before approval was required — shown only while such clients exist: the
//   self-declared name in quotation marks, with Approve, Block / Unblock and Delete; those someone
//   was refused for first, marked waiting, with who first opened them.
// Every change is audited server-side (a dismissal excepted: an entry grants nothing); every error
// shows the server's `detail`. Who first opened an entry is shown here and nowhere else.
import { useCallback, useEffect, useRef, useState } from "react";
import { useDateFmt } from "@/components/DateFormat";
import { copyText } from "@/lib/clipboard";
import { BUILT_IN_CLIENTS, TOOL_LABEL, TOOL_TAGS, type ToolTag } from "@/lib/mcp/clients";

const BASE = "/api/admin/mcp/clients";

type Source = "metadata" | "manual" | "self_registered";

interface RedirectView {
  uri: string;
  leadsTo: string;
  loopback: boolean;
}

export interface AdminClient {
  id: string;
  clientId: string;
  clientName: string;
  source: Source;
  app: ToolTag | null;
  redirectUris: RedirectView[];
  blocked: boolean;
  blockedAt: string | null;
  liveConnections: number;
  createdAt: string;
  lastUsedAt: string | null;
  approvedAt: string | null;
  approvedBy: { id: string; name: string } | null;
  builtIn: boolean;
  metadataFetchedAt: string | null;
  /** §47.16, unreviewed clients: the first person refused for it, and when. */
  firstOpenedBy: { id: string; name: string } | null;
  firstOpenedAt: string | null;
  waiting: boolean;
}

/** §47.16: an identity URL someone was refused for. */
interface WaitingEntry {
  id: string;
  clientId: string;
  firstOpenedBy: { id: string; name: string } | null;
  firstOpenedAt: string;
  lastRequestedAt: string;
}

interface ClientList {
  approved: AdminClient[];
  unreviewed: AdminClient[];
  unreviewedTotal: number;
  waiting: WaitingEntry[];
}

interface RedirectOption extends RedirectView {
  allowed: boolean;
  reason?: string;
  ticked: boolean;
}

interface Preview {
  clientId: string;
  clientName: string;
  clientUri: string | null;
  redirectUris: RedirectOption[];
  current?: string[];
}

/** A request whose failure carries the server's `detail` (§47.11 `{ error, detail }`). */
async function send(method: "GET" | "POST" | "PATCH" | "DELETE", url: string, body?: unknown): Promise<Record<string, unknown>> {
  const res = await fetch(url, {
    method,
    cache: "no-store",
    headers: body === undefined ? { accept: "application/json" } : { "content-type": "application/json", accept: "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) return {};
  let json: Record<string, unknown> = {};
  try {
    json = (await res.json()) as Record<string, unknown>;
  } catch {
    /* empty body */
  }
  if (!res.ok) throw new Error(typeof json.detail === "string" ? json.detail : typeof json.error === "string" ? json.error : `Request failed (${res.status})`);
  return json;
}

const n = (v: number) => v.toLocaleString("en");
const plural = (count: number, one: string, many: string) => `${n(count)} ${count === 1 ? one : many}`;

function leadsToLine(uris: RedirectView[]): string {
  return [...new Set(uris.map((u) => u.leadsTo))].join(" · ");
}

export function McpClients({ onNotice, onChanged }: { onNotice: (m: string) => void; onChanged: () => void }) {
  const fmt = useDateFmt();
  const [list, setList] = useState<ClientList | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  // §47.16 Approve… on a waiting entry: the identity URL the add form starts from.
  const [addUrl, setAddUrl] = useState<string | null>(null);
  const addRef = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setList((await send("GET", BASE)) as unknown as ClientList);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load the clients");
    }
  }, []);

  useEffect(() => {
    let live = true;
    send("GET", BASE).then(
      (json) => {
        if (live) setList(json as unknown as ClientList);
      },
      (err: unknown) => {
        if (live) setLoadError(err instanceof Error ? err.message : "Could not load the clients");
      },
    );
    return () => {
      live = false;
    };
  }, []);

  const afterChange = async (message: string) => {
    onNotice(message);
    await reload();
    onChanged();
  };

  const act = async (key: string, run: () => Promise<unknown>, message: string) => {
    setBusy(key);
    try {
      await run();
      await afterChange(message);
    } catch (err) {
      onNotice(err instanceof Error ? err.message : "Could not change the client");
      await reload();
    } finally {
      setBusy(null);
    }
  };

  useEffect(() => {
    if (addUrl !== null) addRef.current?.scrollIntoView({ block: "nearest" });
  }, [addUrl]);

  const openAdd = (url: string | null) => {
    setAddUrl(url);
    setAdding(true);
  };
  const closeAdd = () => {
    setAdding(false);
    setAddUrl(null);
  };

  const dismiss = (w: WaitingEntry) =>
    act(w.id, () => send("DELETE", `${BASE}/waiting/${encodeURIComponent(w.id)}`), "Removed from the waiting list. Nobody is told.");

  /** "first opened by Ana Petrova on 1 Dec 2026", or the date alone after an erasure. */
  const firstOpened = (by: { name: string } | null, at: string): string => (by ? `first opened by ${by.name} on ${fmt.date(at)}` : `first opened on ${fmt.date(at)}`);

  const setBlocked = (c: AdminClient, block: boolean) =>
    act(
      c.id,
      () => send("POST", `${BASE}/${encodeURIComponent(c.id)}/${block ? "block" : "unblock"}`, {}),
      block ? `${c.clientName} blocked. Its connections are kept for when it is unblocked.` : `${c.clientName} unblocked.`,
    );

  const remove = (c: AdminClient) => {
    if (
      !window.confirm(
        `Delete ${c.clientName}? Its ${plural(c.liveConnections, "live connection", "live connections")} end now, and those people will have to connect again. This can't be undone.`,
      )
    )
      return;
    void act(c.id, () => send("DELETE", `${BASE}/${encodeURIComponent(c.id)}`), `${c.clientName} deleted.`);
  };

  const approve = (c: AdminClient) => {
    const addresses = c.redirectUris.map((r) => `${r.loopback ? "this computer" : r.leadsTo} (${r.uri})`).join("\n");
    if (
      !window.confirm(
        `Approve "${c.clientName}"? This name is then shown to people on the consent page, and the client can start new connections that return to:\n${addresses}\n\nYou can rename the client afterwards. Its return addresses can't be changed: to change them, delete it and add the tool again.`,
      )
    )
      return;
    void act(c.id, () => send("PATCH", `${BASE}/${encodeURIComponent(c.id)}`, { approved: true }), `"${c.clientName}" approved.`);
  };

  if (loadError && !list) {
    return (
      <p className="muted" style={{ fontSize: 13, margin: 0 }}>
        {loadError}
      </p>
    );
  }
  if (!list) {
    return (
      <p className="muted" style={{ fontSize: 13, margin: 0 }}>
        Loading clients…
      </p>
    );
  }

  const tagHolder = (tag: ToolTag) => list.approved.find((c) => c.app === tag) ?? null;
  const byClientId = (clientId: string) => [...list.approved, ...list.unreviewed].find((c) => c.clientId === clientId.trim()) ?? null;

  return (
    <div className="mcp-clients" data-testid="mcp-clients">
      <div className="mcp-clients-head">
        <h4>Approved clients</h4>
        {!adding && (
          <button type="button" className="btn btn-sm btn-primary" onClick={() => openAdd(null)} data-testid="mcp-add-client">
            Add a client
          </button>
        )}
      </div>
      <p className="muted" style={{ fontSize: 12.5, margin: "0 0 10px" }}>
        Only the clients listed here can start a new connection. A client ID identifies a tool; it is not a secret.
      </p>

      {adding && (
        <div ref={addRef}>
          <AddClientForm
            key={addUrl ?? ""}
            initialUrl={addUrl}
            tagHolder={tagHolder}
            byClientId={byClientId}
            onCancel={closeAdd}
            onSaved={async (message) => {
              await afterChange(message);
            }}
            onNotice={onNotice}
          />
        </div>
      )}

      {list.approved.length === 0 ? (
        <p className="muted" style={{ fontSize: 13, margin: 0 }}>
          No clients are approved. Nobody can connect an agent until you add one.
        </p>
      ) : (
        <div className="rows">
          {list.approved.map((c) => (
            <div key={c.id} className="mcp-client" data-testid="mcp-client">
              <div className="row mcp-client-row">
                <div className="grow">
                  <div className="ttl mcp-client-name">
                    <span style={{ overflowWrap: "anywhere" }}>{c.clientName}</span>
                    <span className="pill pill-muted">{c.source === "metadata" ? "identity URL" : "client ID"}</span>
                    {c.builtIn && <span className="pill pill-accent">built-in</span>}
                    {c.app && <span className="pill pill-ok">{TOOL_LABEL[c.app]} block</span>}
                    {c.blocked && (
                      <span className="pill pill-danger" title={c.blockedAt ? `Blocked ${fmt.dateTime(c.blockedAt)}` : undefined}>
                        blocked
                      </span>
                    )}
                  </div>
                  <div className="sub mono mcp-client-id" data-testid="mcp-client-id">
                    {c.clientId}
                  </div>
                  <div className="sub">Returns to {leadsToLine(c.redirectUris)}</div>
                  <div className="sub">
                    {plural(c.liveConnections, "live connection", "live connections")} · {c.lastUsedAt ? `last used ${fmt.dateTime(c.lastUsedAt)}` : "never used"} ·{" "}
                    {c.approvedBy && c.approvedAt ? `Approved by ${c.approvedBy.name} on ${fmt.date(c.approvedAt)}` : c.builtIn ? "Added at upgrade" : "Approved"}
                  </div>
                </div>
                <div className="mcp-client-actions">
                  {c.source === "metadata" ? (
                    <button type="button" className="btn btn-sm" disabled={busy !== null} onClick={() => setRefreshing(refreshing === c.id ? null : c.id)}>
                      Refresh
                    </button>
                  ) : (
                    <button type="button" className="btn btn-sm" disabled={busy !== null} onClick={() => setEditing(editing === c.id ? null : c.id)}>
                      Edit
                    </button>
                  )}
                  {c.blocked ? (
                    <button type="button" className="btn btn-sm" disabled={busy !== null} onClick={() => setBlocked(c, false)}>
                      {busy === c.id ? "Working…" : "Unblock"}
                    </button>
                  ) : (
                    <button type="button" className="btn btn-sm" disabled={busy !== null} onClick={() => setBlocked(c, true)}>
                      {busy === c.id ? "Working…" : "Block"}
                    </button>
                  )}
                  <button type="button" className="btn btn-sm btn-danger" disabled={busy !== null} onClick={() => remove(c)}>
                    Delete
                  </button>
                </div>
              </div>
              {editing === c.id && (
                <EditClientForm
                  client={c}
                  tagHolder={tagHolder}
                  onCancel={() => setEditing(null)}
                  onSaved={async (message) => {
                    setEditing(null);
                    await afterChange(message);
                  }}
                  onNotice={onNotice}
                />
              )}
              {refreshing === c.id && (
                <RefreshClientForm
                  client={c}
                  tagHolder={tagHolder}
                  onCancel={() => setRefreshing(null)}
                  onSaved={async (message) => {
                    setRefreshing(null);
                    await afterChange(message);
                  }}
                  onNotice={onNotice}
                />
              )}
            </div>
          ))}
        </div>
      )}
      <p className="muted" style={{ fontSize: 12, margin: "8px 0 0" }}>
        A blocked client can&apos;t connect, refresh or make calls. Its connections are kept, so unblocking restores them. Deleting a client ends its
        connections.
      </p>

      {list.waiting.length > 0 && (
        <section className="mcp-waiting" data-testid="mcp-waiting">
          <h4>Waiting for approval</h4>
          <p className="muted" style={{ fontSize: 12.5, margin: "0 0 10px" }}>
            Someone tried to connect these AI tools. Nothing about them has been fetched. Approve one to fetch its identity document and choose
            its return addresses; the person who first opened it is told.
          </p>
          <div className="rows">
            {list.waiting.map((w) => (
              <div key={w.id} className="row mcp-client-row" data-testid="mcp-waiting-entry">
                <div className="grow">
                  <div className="ttl mono mcp-waiting-url" data-testid="mcp-waiting-url">
                    {w.clientId}
                  </div>
                  <div className="sub">
                    {firstOpened(w.firstOpenedBy, w.firstOpenedAt)} · last asked for {fmt.dateTime(w.lastRequestedAt)}
                  </div>
                </div>
                <div className="mcp-client-actions">
                  <button type="button" className="btn btn-sm btn-primary" disabled={busy !== null} onClick={() => openAdd(w.clientId)}>
                    Approve…
                  </button>
                  <button type="button" className="btn btn-sm" disabled={busy !== null} onClick={() => void dismiss(w)}>
                    {busy === w.id ? "Working…" : "Dismiss"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {list.unreviewedTotal > 0 && (
        <section className="mcp-unreviewed" data-testid="mcp-unreviewed">
          <h4>Registered before approval was required</h4>
          <p className="muted" style={{ fontSize: 12.5, margin: "0 0 10px" }}>
            These clients registered themselves before InnoBox required approval. The connections they have keep working. None can be used for a new
            sign-in until you approve it.
          </p>
          <div className="rows">
            {list.unreviewed.map((c) => (
              <div key={c.id} className="row mcp-client-row" data-testid="mcp-unreviewed-client" data-waiting={c.waiting || undefined}>
                <div className="grow">
                  <div className="ttl" style={{ overflowWrap: "anywhere" }}>
                    &ldquo;{c.clientName}&rdquo; <span className="muted mcp-self-declared">self-declared</span>
                    {c.waiting && <span className="pill pill-warn">waiting</span>}
                    {c.blocked && <span className="pill pill-danger">blocked</span>}
                  </div>
                  <div className="sub">Returns to {leadsToLine(c.redirectUris)}</div>
                  <div className="sub">
                    {plural(c.liveConnections, "live connection", "live connections")} · registered {fmt.date(c.createdAt)} ·{" "}
                    {c.lastUsedAt ? `last used ${fmt.dateTime(c.lastUsedAt)}` : "never used"}
                    {c.firstOpenedAt ? ` · ${firstOpened(c.firstOpenedBy, c.firstOpenedAt)}` : ""}
                  </div>
                </div>
                <div className="mcp-client-actions">
                  <button type="button" className="btn btn-sm btn-primary" disabled={busy !== null} onClick={() => approve(c)}>
                    Approve
                  </button>
                  <button type="button" className="btn btn-sm" disabled={busy !== null} onClick={() => setBlocked(c, !c.blocked)}>
                    {c.blocked ? "Unblock" : "Block"}
                  </button>
                  <button type="button" className="btn btn-sm btn-danger" disabled={busy !== null} onClick={() => remove(c)}>
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
          {list.unreviewedTotal > list.unreviewed.length && (
            <p className="muted" style={{ fontSize: 12, margin: "8px 0 0" }}>
              Showing {n(list.unreviewed.length)} of {n(list.unreviewedTotal)}: the waiting ones, then the most recently used.
            </p>
          )}
        </section>
      )}
    </div>
  );
}

// ── Tool tag select ──────────────────────────────────────────────────────────────────────

function TagSelect({
  value,
  onChange,
  tagHolder,
  selfId,
}: {
  value: ToolTag | null;
  onChange: (v: ToolTag | null) => void;
  tagHolder: (t: ToolTag) => AdminClient | null;
  selfId?: string;
}) {
  const holder = value ? tagHolder(value) : null;
  return (
    <label className="settings-field">
      Show on the AI agents page as
      <select className="field" value={value ?? ""} onChange={(e) => onChange((e.target.value || null) as ToolTag | null)} aria-label="Tool on the AI agents page">
        <option value="">No tool block (listed under other clients)</option>
        {TOOL_TAGS.map((t) => (
          <option key={t} value={t}>
            The {TOOL_LABEL[t]} block
          </option>
        ))}
      </select>
      {holder && holder.id !== selfId && (
        <span className="muted" style={{ fontSize: 12 }}>
          {holder.clientName} has this block now. Saving moves it here.
        </span>
      )}
    </label>
  );
}

// ── Return-address checkboxes (identity URL) ─────────────────────────────────────────────

function RedirectChecklist({ options, ticked, onToggle, current }: { options: RedirectOption[]; ticked: Set<string>; onToggle: (uri: string) => void; current?: string[] }) {
  const removed = current ? current.filter((u) => !options.some((o) => o.uri === u)) : [];
  return (
    <fieldset className="mcp-redirects">
      <legend>Return addresses to approve</legend>
      {options.map((o) => {
        const added = current ? !current.includes(o.uri) : false;
        return (
          <label key={o.uri} className={`mcp-redirect${o.allowed ? "" : " is-disabled"}`}>
            <input type="checkbox" checked={ticked.has(o.uri)} disabled={!o.allowed} onChange={() => onToggle(o.uri)} />
            <span className="grow">
              <span className="mcp-redirect-to">{o.allowed ? (o.loopback ? "This computer" : o.leadsTo) : "Not usable"}</span>
              {added && <span className="pill pill-warn">new</span>}
              <span className="mono mcp-redirect-uri">{o.uri}</span>
              {o.reason && <span className="muted mcp-redirect-reason">{o.reason}</span>}
            </span>
          </label>
        );
      })}
      {removed.map((u) => (
        <div key={u} className="mcp-redirect is-disabled">
          <span className="grow">
            <span className="pill pill-muted">no longer listed</span>
            <span className="mono mcp-redirect-uri">{u}</span>
          </span>
        </div>
      ))}
    </fieldset>
  );
}

function initialTicks(options: RedirectOption[]): Set<string> {
  return new Set(options.filter((o) => o.allowed && o.ticked).map((o) => o.uri));
}

// ── Add a client ─────────────────────────────────────────────────────────────────────────

type Mode = "tool" | "url" | "manual";

function AddClientForm({
  initialUrl,
  tagHolder,
  byClientId,
  onCancel,
  onSaved,
  onNotice,
}: {
  /** §47.16 Approve… on a waiting entry: start by identity URL, with this URL filled in. */
  initialUrl: string | null;
  tagHolder: (t: ToolTag) => AdminClient | null;
  byClientId: (clientId: string) => AdminClient | null;
  onCancel: () => void;
  onSaved: (message: string) => Promise<void>;
  onNotice: (m: string) => void;
}) {
  const [mode, setMode] = useState<Mode>(initialUrl ? "url" : "tool");
  const [tool, setTool] = useState<ToolTag>("claude_code");
  const [url, setUrl] = useState(initialUrl ?? "");
  const [name, setName] = useState("");
  const [redirects, setRedirects] = useState("");
  const [app, setApp] = useState<ToolTag | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<AdminClient | null>(null);

  // Picking a documented tool fills the form with its built-in values and its tag (§47.9).
  const builtIn = BUILT_IN_CLIENTS[tool];
  const effective: { kind: "url" | "manual"; url: string; name: string; redirects: string; app: ToolTag | null } =
    mode === "tool"
      ? builtIn.source === "metadata"
        ? { kind: "url", url: builtIn.identityUrl ?? "", name: "", redirects: "", app: tool }
        : { kind: "manual", url: "", name: builtIn.clientName, redirects: builtIn.redirectUris.join("\n"), app: tool }
      : mode === "url"
        ? { kind: "url", url, name, redirects: "", app }
        : { kind: "manual", url: "", name, redirects, app };

  const reset = () => {
    setPreview(null);
    setTicked(new Set());
    setError(null);
  };

  const runPreview = async () => {
    setBusy(true);
    setError(null);
    try {
      const p = (await send("POST", `${BASE}/preview`, { url: effective.url })) as unknown as Preview;
      setPreview(p);
      setTicked(initialTicks(p.redirectUris));
      if (mode === "url" && !name) setName(p.clientName);
    } catch (err) {
      setPreview(null);
      setError(err instanceof Error ? err.message : "Could not fetch the identity document");
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      if (effective.kind === "url") {
        const nameToSend = mode === "url" ? name.trim() : "";
        const json = await send("POST", BASE, {
          source: "metadata",
          url: effective.url,
          redirectUris: [...ticked],
          ...(nameToSend ? { clientName: nameToSend } : {}),
          app: effective.app,
        });
        const client = json.client as AdminClient;
        await onSaved(`${client.clientName} approved.`);
        onCancel();
      } else {
        const json = await send("POST", BASE, {
          source: "manual",
          clientName: effective.name.trim(),
          redirectUris: effective.redirects.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
          app: effective.app,
        });
        const client = json.client as AdminClient;
        setCreated(client);
        await onSaved(`${client.clientName} approved. Its client ID is shown below.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not approve the client");
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    return (
      <div className="mcp-form" data-testid="mcp-add-done">
        <div className="ttl">{created.clientName} is approved.</div>
        <p className="muted" style={{ fontSize: 13, margin: "4px 0 10px" }}>
          People paste this client ID into their tool. It identifies the tool; it is not a secret.
        </p>
        <div className="agent-url">
          <span className="agent-url-label">Client ID</span>
          <code className="mono agent-url-value" data-testid="mcp-new-client-id">
            {created.clientId}
          </code>
          <CopyField text={created.clientId} label={`client ID for ${created.clientName}`} onNotice={onNotice} />
        </div>
        <button type="button" className="btn btn-sm" style={{ justifySelf: "start" }} onClick={onCancel}>
          Done
        </button>
      </div>
    );
  }

  const holder = effective.app ? tagHolder(effective.app) : null;
  // An identity URL that already has a client: approving it again can only be refused, so say so
  // up front and point at the row's Refresh.
  const already = effective.kind === "url" && effective.url.trim() !== "" ? byClientId(effective.url) : null;
  const canSave =
    !busy &&
    !already &&
    (effective.kind === "url" ? preview !== null && ticked.size > 0 : effective.name.trim() !== "" && effective.redirects.trim() !== "");

  return (
    <div className="mcp-form" data-testid="mcp-add-form">
      <div className="mcp-mode" role="radiogroup" aria-label="How to add the client">
        {(
          [
            ["tool", "A documented tool"],
            ["url", "By identity URL"],
            ["manual", "By hand"],
          ] as const
        ).map(([m, label]) => (
          <label key={m} className="mcp-mode-option">
            <input
              type="radio"
              name="mcp-add-mode"
              aria-label={label}
              checked={mode === m}
              onChange={() => {
                setMode(m);
                reset();
              }}
            />
            {label}
          </label>
        ))}
      </div>

      {mode === "tool" && (
        <label className="settings-field">
          Tool
          <select
            className="field"
            value={tool}
            onChange={(e) => {
              setTool(e.target.value as ToolTag);
              reset();
            }}
            aria-label="Documented tool"
          >
            {TOOL_TAGS.map((t) => (
              <option key={t} value={t}>
                {TOOL_LABEL[t]}
              </option>
            ))}
          </select>
          {!already && (
            <span className="muted" style={{ fontSize: 12 }}>
              {builtIn.source === "metadata"
                ? `${TOOL_LABEL[tool]} publishes its own identity at ${builtIn.identityUrl}. Preview it to choose the return addresses.`
                : `${TOOL_LABEL[tool]} gets a client ID from InnoBox, for the return address ${builtIn.redirectUris.join(", ")}.`}
            </span>
          )}
          {holder && !already && (
            <span className="muted" style={{ fontSize: 12 }}>
              {holder.clientName} has the {TOOL_LABEL[tool]} block now. Saving moves it to the new client.
            </span>
          )}
        </label>
      )}

      {already && (
        <p className="muted" style={{ fontSize: 13, margin: 0 }} data-testid="mcp-add-already">
          {already.clientName} is already approved by this identity URL. To change its return addresses, use Refresh on its row.
        </p>
      )}

      {mode === "url" && (
        <>
          <label className="settings-field">
            Identity URL
            <input
              className="field mono"
              type="url"
              value={url}
              placeholder="https://"
              onChange={(e) => {
                setUrl(e.target.value);
                reset();
              }}
              aria-label="Identity URL"
            />
          </label>
          <TagSelect value={app} onChange={setApp} tagHolder={tagHolder} />
        </>
      )}

      {mode === "manual" && (
        <>
          <label className="settings-field">
            Name
            <input className="field" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} aria-label="Client name" />
          </label>
          <label className="settings-field">
            Return addresses, one per line
            <textarea className="field mono" rows={3} value={redirects} onChange={(e) => setRedirects(e.target.value)} aria-label="Return addresses" />
            <span className="muted" style={{ fontSize: 12 }}>
              http on this computer (127.0.0.1, [::1] or localhost, any port), https, or an app&apos;s own scheme. Up to 10.
            </span>
          </label>
          <TagSelect value={app} onChange={setApp} tagHolder={tagHolder} />
        </>
      )}

      {effective.kind === "url" && !already && (
        <div>
          <button type="button" className="btn btn-sm" disabled={busy || effective.url.trim() === ""} onClick={runPreview}>
            {busy && !preview ? "Fetching…" : "Preview"}
          </button>
        </div>
      )}

      {effective.kind === "url" && preview && (
        <>
          {mode === "url" && (
            <label className="settings-field">
              Name shown to people
              <input className="field" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} aria-label="Client name" />
            </label>
          )}
          {mode === "tool" && <div className="ttl">{preview.clientName}</div>}
          <RedirectChecklist
            options={preview.redirectUris}
            ticked={ticked}
            onToggle={(uri) =>
              setTicked((cur) => {
                const next = new Set(cur);
                if (next.has(uri)) next.delete(uri);
                else next.add(uri);
                return next;
              })
            }
          />
        </>
      )}

      {error && (
        <p className="mcp-form-error" role="alert">
          {error}
        </p>
      )}

      <div className="mcp-form-actions">
        <button type="button" className="btn btn-sm btn-primary" disabled={!canSave} onClick={save}>
          {busy && (effective.kind === "manual" || preview) ? "Saving…" : "Approve"}
        </button>
        <button type="button" className="btn btn-sm" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

// ── Edit (by hand / approved self-registered) ───────────────────────────────────────────

function EditClientForm({
  client,
  tagHolder,
  onCancel,
  onSaved,
}: {
  client: AdminClient;
  tagHolder: (t: ToolTag) => AdminClient | null;
  onCancel: () => void;
  onSaved: (message: string) => Promise<void>;
  onNotice: (m: string) => void;
}) {
  const [name, setName] = useState(client.clientName);
  const [app, setApp] = useState<ToolTag | null>(client.app);
  const [redirects, setRedirects] = useState(client.redirectUris.map((r) => r.uri).join("\n"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const body: Record<string, unknown> = { clientName: name.trim(), app };
      if (client.source === "manual") body.redirectUris = redirects.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      await send("PATCH", `${BASE}/${encodeURIComponent(client.id)}`, body);
      await onSaved(`${name.trim()} saved.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the client");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mcp-form mcp-form-inline">
      <label className="settings-field">
        Name
        <input className="field" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} aria-label="Client name" />
      </label>
      <TagSelect value={app} onChange={setApp} tagHolder={tagHolder} selfId={client.id} />
      {client.source === "manual" && (
        <label className="settings-field">
          Return addresses, one per line
          <textarea className="field mono" rows={3} value={redirects} onChange={(e) => setRedirects(e.target.value)} aria-label="Return addresses" />
        </label>
      )}
      {error && (
        <p className="mcp-form-error" role="alert">
          {error}
        </p>
      )}
      <div className="mcp-form-actions">
        <button type="button" className="btn btn-sm btn-primary" disabled={busy || name.trim() === ""} onClick={save}>
          {busy ? "Saving…" : "Save"}
        </button>
        <button type="button" className="btn btn-sm" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

// ── Refresh (identity URL) ───────────────────────────────────────────────────────────────

function RefreshClientForm({
  client,
  tagHolder,
  onCancel,
  onSaved,
}: {
  client: AdminClient;
  tagHolder: (t: ToolTag) => AdminClient | null;
  onCancel: () => void;
  onSaved: (message: string) => Promise<void>;
  onNotice: (m: string) => void;
}) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [name, setName] = useState(client.clientName);
  const [app, setApp] = useState<ToolTag | null>(client.app);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    send("POST", `${BASE}/preview`, { id: client.id }).then(
      (json) => {
        if (!live) return;
        const p = json as unknown as Preview;
        setPreview(p);
        setTicked(initialTicks(p.redirectUris));
        setBusy(false);
      },
      (err: unknown) => {
        if (!live) return;
        setError(`${err instanceof Error ? err.message : "Could not fetch the identity document"} The approved snapshot is unchanged.`);
        setBusy(false);
      },
    );
    return () => {
      live = false;
    };
  }, [client.id]);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await send("PATCH", `${BASE}/${encodeURIComponent(client.id)}`, { clientName: name.trim(), app, redirectUris: [...ticked] });
      await onSaved(`${name.trim()} refreshed.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the client");
      setBusy(false);
    }
  };

  return (
    <div className="mcp-form mcp-form-inline" data-testid="mcp-refresh-form">
      {!preview && !error && <p className="muted" style={{ fontSize: 13, margin: 0 }}>Fetching the identity document…</p>}
      {preview && (
        <>
          <label className="settings-field">
            Name shown to people
            <input className="field" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} aria-label="Client name" />
          </label>
          <TagSelect value={app} onChange={setApp} tagHolder={tagHolder} selfId={client.id} />
          <RedirectChecklist
            options={preview.redirectUris}
            ticked={ticked}
            current={preview.current}
            onToggle={(uri) =>
              setTicked((cur) => {
                const next = new Set(cur);
                if (next.has(uri)) next.delete(uri);
                else next.add(uri);
                return next;
              })
            }
          />
        </>
      )}
      {error && (
        <p className="mcp-form-error" role="alert">
          {error}
        </p>
      )}
      <div className="mcp-form-actions">
        <button type="button" className="btn btn-sm btn-primary" disabled={busy || !preview || ticked.size === 0 || name.trim() === ""} onClick={save}>
          {busy && preview ? "Saving…" : "Save"}
        </button>
        <button type="button" className="btn btn-sm" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function CopyField({ text, label, onNotice }: { text: string; label: string; onNotice: (m: string) => void }) {
  return (
    <button
      type="button"
      className="btn btn-sm agent-copy"
      aria-label={`Copy the ${label}`}
      onClick={async () => onNotice((await copyText(text)) ? "Copied." : "Copy failed.")}
    >
      Copy
    </button>
  );
}
