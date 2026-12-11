"use client";
// Minimal admin surface (ENTRA_AUTH_SPEC.md §5 layer 3): namespaces CRUD-lite + role
// mappings list/add/remove. Platform-admin-gated IN-PAGE against /api/me (middleware
// already forces sign-in; this page just decides what a signed-in non-admin sees).
// The full §14.3 settings page (search, pagination, richer editing) is Phase 4 — this
// stays functional, not fancy: reuses the .admin-card-*/.create-ns-form/.mapping-row/
// .rows/.row/.chip/.pill/.btn class contract from globals.css, no new CSS.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { cachedGet, invalidateApi } from "@/lib/ui";
import { deleteReq, patchJson, postJson } from "@/lib/api-client";
import { CurrentlyOnline } from "./CurrentlyOnline";
import { SystemBannerCard } from "./SystemBannerCard";
import { GdprCard } from "./GdprCard";
import { IdentitySyncCard } from "./IdentitySyncCard";
import { ChannelWebhooksCard } from "./ChannelWebhooksCard";
import { AdminCard } from "./AdminCard";
import { SurveyResultsCard } from "./SurveyResultsCard";
import { OVER_TARGET_TAB_PATH, overTargetCountLine } from "@innobox/shared/status-targets";

const NAMESPACES_URL = "/api/admin/namespaces";
const ROLE_MAPPINGS_URL = "/api/admin/role-mappings";

// The admin console's collapsible cards remember their open/closed state per browser
// (localStorage) so a chosen layout survives reloads. Default: everything expanded.
const ADMIN_CARDS_STORAGE_KEY = "innobox:admin-cards-open";
const DEFAULT_ADMIN_CARDS: Record<string, boolean> = { banner: true, webhooks: true, presence: true, survey: true, namespaces: true, mappings: true, identity: true };
const ADMIN_CARD_IDS = Object.keys(DEFAULT_ADMIN_CARDS);

function loadAdminCardState(): Record<string, boolean> {
  if (typeof window === "undefined") return { ...DEFAULT_ADMIN_CARDS };
  try {
    const parsed = JSON.parse(window.localStorage.getItem(ADMIN_CARDS_STORAGE_KEY) ?? "{}") as Record<string, unknown>;
    return Object.fromEntries(
      ADMIN_CARD_IDS.map((id) => [id, typeof parsed[id] === "boolean" ? (parsed[id] as boolean) : true]),
    );
  } catch {
    return { ...DEFAULT_ADMIN_CARDS };
  }
}

interface MeResponse {
  roles: { platformAdmin: boolean; namespaceAdmin: string[] };
  /** §51.5: a namespace pulse brief the caller can read exists. */
  pulse?: { canRead: boolean };
}

interface NamespaceRecord {
  id: string;
  slug: string;
  displayName: string;
  archivedAt: string | null;
  createdAt: string;
}

type Role = "platform_admin" | "namespace_admin" | "committee" | "member";

interface RoleMappingRecord {
  id: string;
  groupExternalId: string;
  groupDisplayName: string | null;
  dead: boolean;
  role: Role;
  namespaceId: string | null;
  namespaceSlug: string | null;
  createdAt: string;
}

const ROLE_LABEL: Record<Role, string> = {
  platform_admin: "Platform admin",
  namespace_admin: "Namespace admin",
  committee: "Committee",
  member: "Member",
};


/** §52.5: the console's Triage queue card. Its "12 over target" line is the Over target tab's
 *  unfiltered count for the viewer, read when the console loads (never on the pulse), and is absent
 *  at zero. Two links, never one inside the other. */
function TriageQueueCard() {
  const [overTarget, setOverTarget] = useState(0);
  useEffect(() => {
    let live = true;
    fetch("/api/admin/triage/over-target?count=1", { headers: { accept: "application/json" } })
      .then((res) => (res.ok ? res.json() : { unfilteredTotal: 0 }))
      .then((json) => {
        if (live) setOverTarget(Number(json.unfilteredTotal) || 0);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return (
    <div className="card card-pad">
      <h3 style={{ fontFamily: "var(--font-display)", fontSize: 17, marginBottom: 6 }}>
        <Link href="/admin/triage">Triage queue →</Link>
      </h3>
      <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>Filter, assign, bulk-update, and export challenges.</p>
      {overTarget > 0 && (
        <p style={{ margin: "10px 0 0" }}>
          <Link href={OVER_TARGET_TAB_PATH} className="over-target-count" data-testid="console-over-target">
            <span aria-hidden="true">◷</span>
            {overTargetCountLine(overTarget)}
          </Link>
        </p>
      )}
    </div>
  );
}

export default function AdminPage() {
  const [gate, setGate] = useState<"loading" | "forbidden" | "namespace_admin" | "platform_admin">("loading");
  const [pulse, setPulse] = useState(false);

  useEffect(() => {
    let live = true;
    cachedGet<MeResponse>("/api/me")
      .then((me) => {
        if (!live) return;
        setPulse(me.pulse?.canRead === true);
        if (me.roles.platformAdmin) setGate("platform_admin");
        else if (me.roles.namespaceAdmin.length > 0) setGate("namespace_admin");
        else setGate("forbidden");
      })
      .catch(() => {
        if (live) setGate("forbidden");
      });
    return () => {
      live = false;
    };
  }, []);

  return (
    <>
      <div className="page-head reveal">
        <div className="eyebrow">Administration</div>
        <h1 className="page-title">Administration</h1>
        <p className="page-sub">Namespace triage, namespaces &amp; role mappings, and platform settings. Every change here is audited.</p>
      </div>

      {gate === "loading" && <p className="muted">Loading…</p>}

      {gate === "forbidden" && (
        <div className="card card-pad empty reveal">
          <div className="ico">🔒</div>
          <h3 style={{ fontFamily: "var(--font-display)", fontSize: 19, marginBottom: 8 }}>
            Administration is restricted
          </h3>
          <p className="muted" style={{ margin: 0 }}>
            You need namespace admin or platform admin rights to view this page.
          </p>
        </div>
      )}

      {(gate === "namespace_admin" || gate === "platform_admin") && (
        <div className="card-grid" style={{ marginBottom: 18 }}>
          <TriageQueueCard />
          {pulse && (
            <Link href="/admin/pulse" className="card card-pad" data-testid="pulse-card">
              <h3 style={{ fontFamily: "var(--font-display)", fontSize: 17, marginBottom: 6 }}>Namespace pulse →</h3>
              <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
                A weekly brief of each namespace: what has waited longest for a reviewer, emerging themes and likely duplicates.
              </p>
            </Link>
          )}
          {gate === "platform_admin" && (
            <Link href="/admin/settings" className="card card-pad">
              <h3 style={{ fontFamily: "var(--font-display)", fontSize: 17, marginBottom: 6 }}>Platform settings →</h3>
              <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>Impact areas, date format, attachment limits, notification sender.</p>
            </Link>
          )}
          {gate === "platform_admin" && (
            <Link href="/admin/audit" className="card card-pad">
              <h3 style={{ fontFamily: "var(--font-display)", fontSize: 17, marginBottom: 6 }}>Audit log →</h3>
              <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>Read-only, filterable history of every audited action.</p>
            </Link>
          )}
          {gate === "platform_admin" && <SystemLogCard />}
          {gate === "platform_admin" && (
            <Link href="/admin/monitoring" className="card card-pad">
              <h3 style={{ fontFamily: "var(--font-display)", fontSize: 17, marginBottom: 6 }}>Real user monitoring →</h3>
              <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>Page load, responsiveness, request latency and script errors, as people experience them.</p>
            </Link>
          )}
          {gate === "platform_admin" && <PublicSubmissionsLinkCard />}
          {gate === "platform_admin" && <FeatureIdeasLinkCard />}
          {gate === "platform_admin" && (
            <Link href="/admin/trash" className="card card-pad">
              <h3 style={{ fontFamily: "var(--font-display)", fontSize: 17, marginBottom: 6 }}>Trash →</h3>
              <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>Challenges and solutions moved to the trash. Restore them within 30 days, or they are deleted for good.</p>
            </Link>
          )}
        </div>
      )}

      {gate === "platform_admin" && <AdminConsole />}
    </>
  );
}

/** The §14.7 console card: links to the system log and carries a 1–9+ badge of events recorded
 *  since this admin last opened it (cleared by opening the page). */
function SystemLogCard() {
  const [unseen, setUnseen] = useState(0);
  useEffect(() => {
    let live = true;
    fetch("/api/admin/system-log/seen", { headers: { accept: "application/json" } })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (live && json) setUnseen(json.count ?? 0);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return (
    <Link href="/admin/system-log" className="card card-pad">
      <h3 style={{ fontFamily: "var(--font-display)", fontSize: 17, marginBottom: 6, display: "flex", alignItems: "center", gap: 8 }}>
        System log →
        {unseen > 0 && (
          <span className="nav-badge" style={{ marginLeft: 0 }} aria-label={`${unseen} new event${unseen === 1 ? "" : "s"}`}>
            {unseen > 9 ? "9+" : unseen}
          </span>
        )}
      </h3>
      <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>The errors people hit — server failures and refused requests — kept for 90 days.</p>
    </Link>
  );
}

/** The §24.5 console card: links to the public submission review queue, with a 1–9+ bubble of
 *  confirmed submissions waiting for a decision (hidden at zero). */
function PublicSubmissionsLinkCard() {
  const [pending, setPending] = useState(0);
  useEffect(() => {
    let live = true;
    fetch("/api/admin/public-submissions/count", { headers: { accept: "application/json" } })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (live && json) setPending(json.pending ?? 0);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return (
    <Link href="/admin/public-submissions" className="card card-pad">
      <h3 style={{ fontFamily: "var(--font-display)", fontSize: 17, marginBottom: 6, display: "flex", alignItems: "center", gap: 8 }}>
        Public submissions →
        {pending > 0 && (
          <span className="nav-badge" style={{ marginLeft: 0 }} aria-label={`${pending} waiting for review`}>
            {pending > 9 ? "9+" : pending}
          </span>
        )}
      </h3>
      <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>Challenges sent from outside the organization, waiting for review.</p>
    </Link>
  );
}

/** The §38.5 console card: links to the feature-ideas review page, with a 1–9+ bubble of proposals
 *  waiting for review (hidden at zero), and holds the §38.11 "Anyone can propose" switch in its
 *  action slot — beside the link, never inside it, so it works without opening the page. The switch
 *  only decides whether people who are not platform admins can propose; the roadmap, votes and review
 *  always work. The card is not itself a link: it holds a second control. */
function FeatureIdeasLinkCard() {
  const [pending, setPending] = useState(0);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/admin/feature-ideas/count", { headers: { accept: "application/json" } })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (live && json) {
          setPending(json.pending ?? 0);
          setEnabled(json.enabled !== false);
        }
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const toggle = async () => {
    if (enabled === null || busy) return;
    const previous = enabled;
    setBusy(true);
    setError(null);
    setEnabled(!previous);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ featureIdeasEnabled: !previous }),
      });
      if (!res.ok) throw new Error();
      const json = (await res.json()) as { featureIdeasEnabled?: boolean };
      setEnabled(json.featureIdeasEnabled !== false);
    } catch {
      setEnabled(previous);
      setError("Could not change the switch");
    } finally {
      setBusy(false);
    }
  };

  const on = enabled ?? true;
  return (
    <div className="card card-pad feature-ideas-card" data-testid="feature-ideas-card">
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
        <Link href="/admin/feature-ideas" className="feature-ideas-card-link">
          <h3 style={{ fontFamily: "var(--font-display)", fontSize: 17, marginBottom: 6, display: "flex", alignItems: "center", gap: 8 }}>
            Feature ideas →
            {pending > 0 && (
              <span className="nav-badge" style={{ marginLeft: 0 }} aria-label={`${pending} waiting for review`}>
                {pending > 9 ? "9+" : pending}
              </span>
            )}
          </h3>
        </Link>
        <div className="toggle-field">
          <span className={`toggle-state${on ? " is-on" : ""}`} aria-hidden="true">
            {on ? "On" : "Off"}
          </span>
          <button
            type="button"
            className="toggle toggle-pref"
            role="switch"
            aria-checked={on}
            aria-label="Anyone can propose"
            title="Anyone can propose"
            data-testid="feature-ideas-switch"
            disabled={enabled === null || busy}
            onClick={toggle}
          >
            <span className="toggle-knob" aria-hidden="true">
              {on ? "💡" : "🔕"}
            </span>
          </button>
        </div>
      </div>
      <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>The roadmap on What&apos;s new, ordered by upvotes, and the features people propose for it.</p>
      <p className="sub" style={{ margin: "6px 0 0" }} data-testid="feature-ideas-switch-help">
        Anyone can propose: {on ? "Everyone can propose features." : "Only platform admins can propose features."}
      </p>
      {error && (
        <p className="sub" style={{ color: "var(--danger)", margin: "6px 0 0" }} role="status">
          {error}
        </p>
      )}
    </div>
  );
}

function AdminConsole() {
  const [namespaces, setNamespaces] = useState<NamespaceRecord[] | null>(null);
  const [mappings, setMappings] = useState<RoleMappingRecord[] | null>(null);
  const [openCards, setOpenCards] = useState<Record<string, boolean>>(loadAdminCardState);
  const [onlineTotal, setOnlineTotal] = useState<number | null>(null);
  const [bannerActive, setBannerActive] = useState(false);
  const [identitySummary, setIdentitySummary] = useState<string | null>(null);
  const [webhooksSummary, setWebhooksSummary] = useState("…");
  const [toast, setToast] = useState<string | null>(null);

  // Stable identity: the cards list `onNotify` in their effect deps (SurveyResultsCard's feed
  // loader among them), so a fresh function per render would refetch on every console re-render.
  const notify = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast((current) => (current === message ? null : current)), 3200);
  }, []);

  const refreshNamespaces = () => {
    invalidateApi(NAMESPACES_URL);
    cachedGet<{ namespaces: NamespaceRecord[] }>(NAMESPACES_URL)
      .then((j) => setNamespaces(j.namespaces))
      .catch(() => notify("Could not load namespaces"));
  };

  const refreshMappings = () => {
    invalidateApi(ROLE_MAPPINGS_URL);
    cachedGet<{ mappings: RoleMappingRecord[] }>(ROLE_MAPPINGS_URL)
      .then((j) => setMappings(j.mappings))
      .catch(() => notify("Could not load role mappings"));
  };

  useEffect(() => {
    refreshNamespaces();
    refreshMappings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist the collapse layout across reloads (per browser).
  useEffect(() => {
    try {
      window.localStorage.setItem(ADMIN_CARDS_STORAGE_KEY, JSON.stringify(openCards));
    } catch {
      /* localStorage unavailable (private mode / quota) — non-fatal, just don't persist */
    }
  }, [openCards]);

  const toggleCard = (id: string) => setOpenCards((cur) => ({ ...cur, [id]: !cur[id] }));
  const allOpen = Object.values(openCards).every(Boolean);
  const setAll = (open: boolean) => setOpenCards(Object.fromEntries(ADMIN_CARD_IDS.map((id) => [id, open])));

  return (
    <>
      <div className="admin-bulk">
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => setAll(!allOpen)}>
          {allOpen ? "Collapse all" : "Expand all"}
        </button>
      </div>

      <AdminCard
        id="banner"
        title="System banner"
        summary={bannerActive ? "showing" : "none"}
        open={openCards.banner ?? true}
        onToggle={() => toggleCard("banner")}
      >
        <SystemBannerCard onNotify={notify} onActiveChange={setBannerActive} />
      </AdminCard>

      <AdminCard
        id="webhooks"
        title="Channel webhooks"
        summary={webhooksSummary}
        open={openCards.webhooks ?? true}
        onToggle={() => toggleCard("webhooks")}
      >
        <ChannelWebhooksCard onNotify={notify} onCount={setWebhooksSummary} />
      </AdminCard>

      <AdminCard
        id="presence"
        title="Currently online"
        summary={onlineTotal === null ? "…" : `${onlineTotal} ${onlineTotal === 1 ? "user" : "users"}`}
        open={openCards.presence ?? true}
        onToggle={() => toggleCard("presence")}
      >
        <CurrentlyOnline onTotal={setOnlineTotal} />
      </AdminCard>

      <SurveyResultsCard open={openCards.survey ?? true} onToggle={() => toggleCard("survey")} onNotify={notify} />

      <AdminCard
        id="namespaces"
        title="Namespaces"
        summary={namespaces ? `${namespaces.length}` : "…"}
        open={openCards.namespaces ?? true}
        onToggle={() => toggleCard("namespaces")}
      >
        <NamespacesPanel
          namespaces={namespaces}
          onChanged={refreshNamespaces}
          onError={notify}
        />
      </AdminCard>

      <AdminCard
        id="mappings"
        title="Role mappings"
        summary={mappings ? `${mappings.length}` : "…"}
        open={openCards.mappings ?? true}
        onToggle={() => toggleCard("mappings")}
      >
        <RoleMappingsPanel
          mappings={mappings}
          namespaces={namespaces ?? []}
          onChanged={refreshMappings}
          onError={notify}
        />
      </AdminCard>

      <AdminCard
        id="identity"
        title="Identity sync"
        summary={identitySummary ?? "…"}
        open={openCards.identity ?? true}
        onToggle={() => toggleCard("identity")}
      >
        <IdentitySyncCard onSummary={setIdentitySummary} />
      </AdminCard>

      <GdprCard onNotify={notify} />

      {toast && <div className="toast">{toast}</div>}
    </>
  );
}

function NamespacesPanel({
  namespaces,
  onChanged,
  onError,
}: {
  namespaces: NamespaceRecord[] | null;
  onChanged: () => void;
  onError: (message: string) => void;
}) {
  const [slug, setSlug] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [creating, setCreating] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  // Seed per-row rename drafts from freshly-loaded namespaces without clobbering an
  // in-progress, unsaved edit on refetch.
  useEffect(() => {
    if (!namespaces) return;
    setDrafts((cur) => {
      const next = { ...cur };
      for (const ns of namespaces) {
        if (!(ns.id in next)) next[ns.id] = ns.displayName;
      }
      return next;
    });
  }, [namespaces]);

  const onCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await postJson(NAMESPACES_URL, { slug: slug.trim(), displayName: displayName.trim() });
      setSlug("");
      setDisplayName("");
      onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not create namespace");
    } finally {
      setCreating(false);
    }
  };

  const rename = async (ns: NamespaceRecord) => {
    const next = drafts[ns.id]?.trim();
    if (!next || next === ns.displayName) return;
    setBusyId(ns.id);
    try {
      await patchJson(`${NAMESPACES_URL}/${ns.id}`, { displayName: next });
      onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not rename namespace");
    } finally {
      setBusyId(null);
    }
  };

  const setArchived = async (ns: NamespaceRecord, archived: boolean) => {
    setBusyId(ns.id);
    try {
      await patchJson(`${NAMESPACES_URL}/${ns.id}`, { archived });
      onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not update namespace");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <form className="create-ns-form" onSubmit={onCreate} style={{ marginBottom: 16 }}>
        <input
          className="field"
          placeholder="slug (e.g. sales)"
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          required
        />
        <input
          className="field"
          placeholder="Display name"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          required
        />
        <button type="submit" className="btn btn-primary btn-sm" disabled={creating}>
          Create namespace
        </button>
      </form>

      {!namespaces && <p className="muted">Loading namespaces…</p>}
      {namespaces && namespaces.length === 0 && <p className="muted">No namespaces yet.</p>}
      {namespaces && namespaces.length > 0 && (
        <div className="rows">
          {namespaces.map((ns) => {
            const draft = drafts[ns.id] ?? ns.displayName;
            const dirty = draft.trim() !== "" && draft.trim() !== ns.displayName;
            const busy = busyId === ns.id;
            return (
              <div className="row" key={ns.id} style={{ flexWrap: "wrap" }}>
                <div className="grow">
                  <input
                    className="field"
                    style={{ width: "100%", maxWidth: 320 }}
                    value={draft}
                    onChange={(e) => setDrafts((cur) => ({ ...cur, [ns.id]: e.target.value }))}
                    aria-label={`Display name for ${ns.slug}`}
                  />
                  <div className="sub mono">/{ns.slug}</div>
                </div>
                {ns.archivedAt ? (
                  <span className="pill pill-muted">Archived</span>
                ) : (
                  <span className="pill pill-ok">Active</span>
                )}
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={!dirty || busy}
                  onClick={() => rename(ns)}
                >
                  Save
                </button>
                {ns.slug === "global" ? (
                  <span className="chip">Built-in</span>
                ) : ns.archivedAt ? (
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={busy}
                    onClick={() => setArchived(ns, false)}
                  >
                    Unarchive
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    disabled={busy}
                    onClick={() => setArchived(ns, true)}
                  >
                    Archive
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

function RoleMappingsPanel({
  mappings,
  namespaces,
  onChanged,
  onError,
}: {
  mappings: RoleMappingRecord[] | null;
  namespaces: NamespaceRecord[];
  onChanged: () => void;
  onError: (message: string) => void;
}) {
  const [groupExternalId, setGroupExternalId] = useState("");
  const [role, setRole] = useState<Role>("member");
  const [namespaceId, setNamespaceId] = useState("");
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const namespaceOptions = useMemo(() => namespaces.filter((ns) => !ns.archivedAt), [namespaces]);

  const onCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await postJson(ROLE_MAPPINGS_URL, {
        groupExternalId: groupExternalId.trim(),
        role,
        namespaceId: role === "platform_admin" ? null : namespaceId || null,
      });
      setGroupExternalId("");
      setNamespaceId("");
      onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not add role mapping");
    } finally {
      setCreating(false);
    }
  };

  const remove = async (mapping: RoleMappingRecord) => {
    setBusyId(mapping.id);
    try {
      await deleteReq(`${ROLE_MAPPINGS_URL}/${mapping.id}`);
      onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not remove role mapping");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <form className="add-mapping create-ns-form" onSubmit={onCreate} style={{ marginBottom: 16 }}>
        <input
          className="field"
          style={{ flex: 1, minWidth: 220 }}
          placeholder="Entra group object id"
          value={groupExternalId}
          onChange={(e) => setGroupExternalId(e.target.value)}
          required
        />
        <select className="field" value={role} onChange={(e) => setRole(e.target.value as Role)}>
          {(Object.keys(ROLE_LABEL) as Role[]).map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]}
            </option>
          ))}
        </select>
        {role !== "platform_admin" && (
          <select
            className="field"
            value={namespaceId}
            onChange={(e) => setNamespaceId(e.target.value)}
            required
          >
            <option value="">Select namespace…</option>
            {namespaceOptions.map((ns) => (
              <option key={ns.id} value={ns.id}>
                {ns.slug}
              </option>
            ))}
          </select>
        )}
        <button type="submit" className="btn btn-primary btn-sm" disabled={creating}>
          Add mapping
        </button>
      </form>

      {!mappings && <p className="muted">Loading role mappings…</p>}
      {mappings && mappings.length === 0 && <p className="muted">No role mappings yet.</p>}
      {mappings && mappings.length > 0 && (
        <div className="rows">
          {mappings.map((m) => (
            <div className="row mapping-row" key={m.id}>
              <div className="grow">
                <div className="ttl">
                  {m.dead ? <span className="pill pill-danger">Dead</span> : m.groupDisplayName}
                </div>
                <div className="sub mono">{m.groupExternalId}</div>
              </div>
              <span className="chip chip-accent">{ROLE_LABEL[m.role]}</span>
              <span className="pill pill-muted">{m.namespaceSlug ?? "platform"}</span>
              <button
                type="button"
                className="btn btn-sm btn-danger"
                disabled={busyId === m.id}
                onClick={() => remove(m)}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
