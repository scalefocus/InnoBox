"use client";
// Namespace triage queue (INNOBOX_SPEC.md §14.1): filterable list of the namespace's
// challenges, row-level assign, bulk assign/status-set, and CSV export. Namespace admins see
// their own namespace(s); platform admins see everywhere. Gated in-page against /api/me,
// same pattern as /admin's namespaces/mappings console. Rows created through an AI agent carry
// the §25.8 "via agent" tag beside the author. Each row shows its §34 topics; the queue filters by
// topic (or "No topic") and re-tags a selection in bulk (Add topic / Remove topic). Likewise each row
// shows its §50 campaign, the queue filters by campaign (or "No campaign"), and a selection is put
// into or taken out of a campaign in bulk.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { cachedGet } from "@/lib/ui";
import { CHALLENGE_STATUS_LABEL, SETTABLE_CHALLENGE_STATUSES, statusPillClass } from "@/app/challenges/status";
import { AvatarBubble } from "@/components/AvatarBubble";
import { TeamByline, type TeamPerson } from "@/components/TeamByline";
import { FloatingResults } from "@/components/FloatingResults";
import { UserResultButton } from "@/components/UserResultButton";
import { Breadcrumb, adminCrumbs } from "@/components/Breadcrumb";
import { useDateFmt } from "@/components/DateFormat";
import { reportFeatureUse } from "@/lib/survey-client";
import { ViaAgentTag, type ViaAgent } from "@/components/ViaAgentTag";
import { HypeCount } from "@/components/Hype";
import { PeopleCount, ReachCount } from "@/components/Affected";
import { PEOPLE_EXPLANATION, REACH_EXPLANATION } from "@innobox/shared/affected";
import { OverTargetChip, WaitingCell } from "@/components/WaitingTime";
import {
  STATUS_TARGETS_COPY,
  overByText,
  overTargetItemLabel,
  overTargetItemPath,
  overTargetTabLabel,
  waitingShortText,
  type Waiting,
} from "@innobox/shared/status-targets";
import { SOLUTION_STATUS_LABEL } from "@/app/challenges/status";

/** §41.5, §52.5: the queue's sorts. Each of the Reach, People and Waiting headers switches its own on
 *  and, pressed again, returns to newest first. */
type TriageSort = "newest" | "widest_reach" | "most_people" | "longest_wait";
const TRIAGE_SORT_HEADERS = [
  { sort: "widest_reach", label: "Reach", testId: "triage-sort-reach", explanation: REACH_EXPLANATION },
  { sort: "most_people", label: "People", testId: "triage-sort-people", explanation: PEOPLE_EXPLANATION },
] as const;

interface MeResponse {
  user: { id: string };
  roles: { platformAdmin: boolean; namespaceAdmin: string[] };
}

// §7.3: assignment is unavailable once a challenge is terminal (mirrors canAssignAtStatus).
const TERMINAL_STATUSES = new Set(["solved", "rejected", "withdrawn"]);

interface TriageRow {
  number: string;
  title: string;
  authorDisplayName: string;
  authorAnonymous: boolean;
  authorId: string | null;
  authorActive?: boolean;
  authorScrubbed?: boolean;
  authorExternal?: boolean;
  /** §39.7: every member in order, masked. */
  authors?: TeamPerson[];
  status: string;
  impactAreaName: string;
  /** §34.6: the challenge's topics, alphabetical — retired ones included (`active: false`). */
  topics: { id: string; name: string; active: boolean }[];
  /** §50.10: the challenge's campaign — null when there is none the admin can see. */
  campaign?: { id: string; title: string; state: string } | null;
  namespaceSlug: string;
  assigneeDisplayName: string | null;
  assigneeId: string | null;
  assigneeActive: boolean | null;
  assigneeScrubbed: boolean | null;
  createdAt: string;
  /** §22.11 triage notes: ready / on the way / failed, or null when there are none. */
  aiNotes?: "ready" | "pending" | "failed" | null;
  /** §25.8: set when submitted through an AI agent (client name masked on anonymous items). */
  viaAgent?: ViaAgent;
  /** §26.5: all-time hype points — present only while hype is on. */
  hype?: number;
  /** §41.4: about how many people it affects, and how many colleagues said so. */
  reach: number;
  affectedPeople: number;
  /** §52.10: the waiting time — absent when the challenge has none. */
  waiting?: Waiting;
  statusChangedAt?: string;
}

type Tab = "challenges" | "solutions" | "over-target";

/** §52.5: the `tab` address parameter — `solutions` and `over-target` open those tabs; anything else
 *  opens Challenges. */
function tabFromAddress(): Tab {
  if (typeof window === "undefined") return "challenges";
  const value = new URLSearchParams(window.location.search).get("tab");
  return value === "solutions" || value === "over-target" ? value : "challenges";
}

/** A topic as the filter and the bulk pickers offer it (§34.6). */
interface TopicOption {
  id: string;
  name: string;
  active: boolean;
}

/** A campaign as the filter and the bulk pickers offer it (§50.10): every started campaign the admin
 *  can see, closed ones marked. Sent with the queue's own response. */
interface CampaignOption {
  id: string;
  title: string;
  state: string;
}

// §50.10: what each bulk-campaign outcome means, for the result toast.
const BULK_CAMPAIGN_OUTCOME_LABEL: Record<string, string> = {
  unchanged: "unchanged",
  not_eligible: "not eligible",
  not_found: "not found",
  forbidden: "not yours to change",
};

const campaignOptionLabel = (c: CampaignOption) => (c.state === "closed" ? `${c.title} (closed)` : c.title);

// §34.6: what each bulk-topic outcome means, for the result toast.
const BULK_TOPIC_OUTCOME_LABEL: Record<string, string> = {
  unchanged: "unchanged",
  topic_limit: "already has 3 topics",
  not_found: "not found",
  forbidden: "not yours to change",
};

/** The topic list for the filter and the bulk pickers: every topic, retired ones included (§34.6 —
 *  admins need to find what still carries a retired topic). `include=retired` is honoured for
 *  namespace and platform admins, who are the only people on this page. */
async function loadTopicOptions(): Promise<TopicOption[]> {
  const res = await fetch("/api/topics?include=retired", { headers: { accept: "application/json" } });
  if (!res.ok) return [];
  return (((await res.json()).topics ?? []) as TopicOption[]).map((t) => ({ id: t.id, name: t.name, active: t.active }));
}

export default function AdminTriagePage() {
  const [gate, setGate] = useState<"loading" | "forbidden" | "ok">("loading");
  const [myUserId, setMyUserId] = useState<string | null>(null);
  const [tab, setTabState] = useState<Tab>("challenges");
  // §52.5: the Over target tab's label carries the unfiltered count while it is not zero.
  const [overTargetCount, setOverTargetCount] = useState(0);

  // The address decides the first tab; choosing a tab replaces the history entry.
  useEffect(() => {
    setTabState(tabFromAddress());
  }, []);
  const setTab = (next: Tab) => {
    setTabState(next);
    const url = new URL(window.location.href);
    if (next === "challenges") url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    window.history.replaceState(window.history.state, "", url.toString());
  };
  const refreshOverTargetCount = () => {
    fetch("/api/admin/triage/over-target?count=1", { headers: { accept: "application/json" } })
      .then((res) => (res.ok ? res.json() : { unfilteredTotal: 0 }))
      .then((json) => setOverTargetCount(Number(json.unfilteredTotal) || 0))
      .catch(() => {});
  };

  useEffect(() => {
    let live = true;
    cachedGet<MeResponse>("/api/me")
      .then((me) => {
        if (!live) return;
        setMyUserId(me.user?.id ?? null);
        const ok = me.roles.platformAdmin || me.roles.namespaceAdmin.length > 0;
        setGate(ok ? "ok" : "forbidden");
        if (ok) {
          reportFeatureUse("triage"); // §13.10 first use: opening the triage queue
          refreshOverTargetCount();
          // §14.4: opening the queue marks the actionable items seen — stamp triage_seen_at,
          // then tell the app shell to refetch so the nav attention bubbles clear immediately.
          fetch("/api/admin/triage/seen", { method: "POST" })
            .then(() => window.dispatchEvent(new Event("innobox:triage-seen")))
            .catch(() => {});
        }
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
        {gate === "ok" && <Breadcrumb items={adminCrumbs("Triage queue")} />}
        <h1 className="page-title">Triage queue</h1>
        <p className="page-sub">Work through the challenges and solutions awaiting attention in the namespaces you administer.</p>
      </div>

      {gate === "loading" && <p className="muted">Loading…</p>}
      {gate === "forbidden" && (
        <div className="card card-pad empty reveal">
          <div className="ico">🔒</div>
          <p className="muted" style={{ margin: 0 }}>
            You need namespace admin or platform admin rights to view this page.
          </p>
        </div>
      )}
      {gate === "ok" && (
        <>
          <div className="srctabs" style={{ marginBottom: 18 }}>
            <button type="button" className={tab === "challenges" ? "srctab active" : "srctab"} onClick={() => setTab("challenges")}>
              Challenges
            </button>
            <button type="button" className={tab === "solutions" ? "srctab active" : "srctab"} onClick={() => setTab("solutions")}>
              Solutions
            </button>
            <button
              type="button"
              className={tab === "over-target" ? "srctab active" : "srctab"}
              onClick={() => setTab("over-target")}
              data-testid="triage-tab-over-target"
            >
              {overTargetTabLabel(overTargetCount)}
            </button>
          </div>
          {tab === "challenges" && <TriageQueue myUserId={myUserId} onChanged={refreshOverTargetCount} />}
          {tab === "solutions" && <SolutionsQueue />}
          {tab === "over-target" && <OverTargetQueue myUserId={myUserId} />}
        </>
      )}
    </>
  );
}

const PAGE_SIZE = 50;

function TriageQueue({ myUserId, onChanged }: { myUserId: string | null; onChanged: () => void }) {
  const navigateRow = useRowNavigate();
  const fmt = useDateFmt();
  const filterInputRef = useRef<HTMLInputElement>(null);
  const bulkInputRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<TriageRow[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  // The text filters debounce (300ms, same pattern as TopbarSearch) before joining `query` —
  // otherwise every keystroke re-fetches the full 4-table-joined queue.
  const [authorNameDraft, setAuthorNameDraft] = useState("");
  const [authorName, setAuthorName] = useState("");
  const [numberDraft, setNumberDraft] = useState("");
  const [number, setNumber] = useState("");
  const [assignee, setAssignee] = useState("");
  // §34.6: "" (any), "none" (no topic) or a topic id.
  const [topic, setTopic] = useState("");
  // §41.5, §52.5: the queue's sort — newest first, by reach, by the people count or by longest wait.
  const [sort, setSort] = useState<TriageSort>("newest");
  const sortByWait = sort === "longest_wait";
  // §52.5: the Waiting filter — Any, or only the challenges that are over target.
  const [overTargetOnly, setOverTargetOnly] = useState(false);
  const [topicOptions, setTopicOptions] = useState<TopicOption[]>([]);
  // §50.10: "" (any), "none" (no campaign) or a campaign id; the options ride on the queue's reply.
  const [campaign, setCampaign] = useState("");
  const [campaignOptions, setCampaignOptions] = useState<CampaignOption[]>([]);
  // A picked specific person for the assignee filter (overrides the preset select above).
  const [specificAssignee, setSpecificAssignee] = useState<{ id: string; displayName: string } | null>(null);
  const [filterAssignQuery, setFilterAssignQuery] = useState("");
  const [filterAssignResults, setFilterAssignResults] = useState<{ id: string; displayName: string; email: string | null }[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [assignQuery, setAssignQuery] = useState("");
  const [assignResults, setAssignResults] = useState<{ id: string; displayName: string; email: string | null }[]>([]);

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast((cur) => (cur === message ? null : cur)), 3200);
  };

  useEffect(() => {
    let live = true;
    loadTopicOptions()
      .then((list) => {
        if (live) setTopicOptions(list);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => setAuthorName(authorNameDraft), 300);
    return () => window.clearTimeout(t);
  }, [authorNameDraft]);

  useEffect(() => {
    const t = window.setTimeout(() => setNumber(numberDraft), 300);
    return () => window.clearTimeout(t);
  }, [numberDraft]);

  // Any filter change starts back at page 1 — a stale page number from a narrower filter
  // could otherwise land past the end of a broader one's result set.
  useEffect(() => {
    setPage(1);
  }, [status, authorName, number, assignee, specificAssignee, topic, campaign, sort, overTargetOnly]);

  // The effective assignee filter: a picked specific person wins; otherwise the preset select
  // ("unassigned", or "me" → my own id). "" means Any assignee.
  const effectiveAssigneeId = specificAssignee
    ? specificAssignee.id
    : assignee === "unassigned"
      ? "unassigned"
      : assignee === "me" && myUserId
        ? myUserId
        : "";

  const query = useMemo(() => {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (authorName.trim()) params.set("authorName", authorName.trim());
    if (number.trim()) params.set("number", number.trim());
    if (effectiveAssigneeId) params.set("assigneeId", effectiveAssigneeId);
    if (topic) params.set("topic", topic);
    if (campaign) params.set("campaign", campaign);
    // §41.5: the server sorts (the queue is paginated), and the export follows the same order.
    if (sort !== "newest") params.set("sort", sort);
    if (overTargetOnly) params.set("overTarget", "1");
    params.set("page", String(page));
    params.set("pageSize", String(PAGE_SIZE));
    return params.toString();
  }, [status, authorName, number, effectiveAssigneeId, topic, campaign, sort, overTargetOnly, page]);

  // Only the latest load may fill the queue. Loads overlap: one on mount (two under dev
  // StrictMode), one 300 ms after each filter edit, one after every bulk or row action. A reply
  // that lands after a newer load started is dropped; otherwise a slow unfiltered reply could put
  // the whole queue back under an author filter (§14.1).
  const requestSeq = useRef(0);
  // silent refresh (used after an inline row assign) keeps the current rows visible instead of
  // flashing the whole table to "Loading…", while still re-applying the active filters.
  const refresh = (silent = false) => {
    const seq = ++requestSeq.current;
    if (!silent) setRows(null);
    fetch(`/api/admin/triage?${query}`, { headers: { accept: "application/json" } })
      .then((res) => res.json())
      .then((json) => {
        if (seq !== requestSeq.current) return;
        setRows(json.rows ?? []);
        setTotal(json.total ?? 0);
        if (Array.isArray(json.campaignOptions)) setCampaignOptions(json.campaignOptions);
      })
      .catch(() => {
        if (seq !== requestSeq.current) return;
        setRows([]);
        setTotal(0);
      });
  };

  useEffect(() => {
    refresh();
    setSelected(new Set());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const toggleSelect = (number_: string) => {
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(number_)) next.delete(number_);
      else next.add(number_);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (!rows) return;
    setSelected((cur) => (cur.size === rows.length ? new Set() : new Set(rows.map((r) => r.number))));
  };

  const bulkSetStatus = async (newStatus: string) => {
    if (selected.size === 0 || !newStatus) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/triage/bulk-status", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ numbers: [...selected], status: newStatus }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Bulk status update failed");
      notify(`Updated ${json.outcomes.filter((o: { status: string }) => o.status === "ok").length} of ${selected.size} item(s).`);
      refresh();
      onChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Bulk status update failed");
    } finally {
      setBusy(false);
    }
  };

  // §34.6 bulk Add topic / Remove topic: one topic over the selection; each challenge is re-tagged
  // (and audited) on its own, and the toast sums up the per-item outcomes.
  const bulkTopic = async (action: "add" | "remove", topicId: string) => {
    if (selected.size === 0 || !topicId) return;
    const topicName = topicOptions.find((t) => t.id === topicId)?.name ?? "the topic";
    setBusy(true);
    try {
      const res = await fetch("/api/admin/triage/bulk-topic", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ numbers: [...selected], action, topicId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Bulk topic change failed");
      const outcomes = (json.outcomes ?? []) as { number: string; status: string }[];
      const changed = outcomes.filter((o) => o.status === "ok").length;
      const counts = new Map<string, number>();
      for (const o of outcomes) if (o.status !== "ok") counts.set(o.status, (counts.get(o.status) ?? 0) + 1);
      const others = [...counts].map(([outcome, n]) => `${n} ${BULK_TOPIC_OUTCOME_LABEL[outcome] ?? outcome}`);
      const verb = action === "add" ? `Added ${topicName} to` : `Removed ${topicName} from`;
      notify(`${verb} ${changed} of ${selected.size} item(s)${others.length ? ` — ${others.join(", ")}` : ""}.`);
      refresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Bulk topic change failed");
    } finally {
      setBusy(false);
    }
  };

  // §50.10 bulk Add to campaign / Remove from campaign: each challenge is curated (and audited) on
  // its own, and the toast sums up the per-item outcomes. Removing takes each out of its campaign.
  const bulkCampaign = async (action: "add" | "remove", campaignId: string | null) => {
    if (selected.size === 0 || (action === "add" && !campaignId)) return;
    const campaignTitle = campaignOptions.find((c) => c.id === campaignId)?.title ?? "the campaign";
    setBusy(true);
    try {
      const res = await fetch("/api/admin/triage/bulk-campaign", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ numbers: [...selected], action, ...(campaignId ? { campaignId } : {}) }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Bulk campaign change failed");
      const outcomes = (json.outcomes ?? []) as { number: string; status: string }[];
      const changed = outcomes.filter((o) => o.status === "ok").length;
      const counts = new Map<string, number>();
      for (const o of outcomes) if (o.status !== "ok") counts.set(o.status, (counts.get(o.status) ?? 0) + 1);
      const others = [...counts].map(([outcome, n]) => `${n} ${BULK_CAMPAIGN_OUTCOME_LABEL[outcome] ?? outcome}`);
      const verb =
        action === "add" ? `Added ${changed} of ${selected.size} item(s) to ${campaignTitle}` : `Took ${changed} of ${selected.size} item(s) out of their campaign`;
      notify(`${verb}${others.length ? ` — ${others.join(", ")}` : ""}.`);
      refresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Bulk campaign change failed");
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = () => {
    window.open(`/api/admin/triage/export?${query}`, "_blank");
  };

  const searchAssignees = async (q: string) => {
    setAssignQuery(q);
    if (q.trim().length < 2) {
      setAssignResults([]);
      return;
    }
    const res = await fetch(`/api/users?q=${encodeURIComponent(q)}`);
    const json = await res.json();
    setAssignResults(json.users ?? []);
  };

  const searchFilterAssignees = async (q: string) => {
    setFilterAssignQuery(q);
    if (q.trim().length < 2) {
      setFilterAssignResults([]);
      return;
    }
    const res = await fetch(`/api/users?q=${encodeURIComponent(q)}`);
    const json = await res.json();
    setFilterAssignResults(json.users ?? []);
  };

  const bulkAssign = async (assigneeUserId: string | null) => {
    if (selected.size === 0) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/triage/bulk-assign", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ numbers: [...selected], assigneeUserId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Bulk assign failed");
      notify(`Assigned ${json.outcomes.filter((o: { status: string }) => o.status === "ok").length} of ${selected.size} item(s).`);
      setAssignQuery("");
      setAssignResults([]);
      refresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Bulk assign failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="card card-pad reveal" style={{ marginBottom: 18 }}>
        <div className="triage-filters" style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
          <select className="field" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {Object.keys(CHALLENGE_STATUS_LABEL).map((s) => (
              <option key={s} value={s}>
                {CHALLENGE_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
          {specificAssignee ? (
            <span className="chip" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              Assignee: {specificAssignee.displayName}
              <button
                type="button"
                aria-label="Clear assignee filter"
                onClick={() => {
                  setSpecificAssignee(null);
                  setFilterAssignQuery("");
                  setFilterAssignResults([]);
                }}
                style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: "inherit", fontSize: 12, lineHeight: 1 }}
              >
                ✕
              </button>
            </span>
          ) : (
            <>
              <select className="field" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
                <option value="">Any assignee</option>
                <option value="unassigned">Unassigned</option>
                {myUserId && <option value="me">Assigned to me</option>}
              </select>
              <div>
                <input
                  ref={filterInputRef}
                  className="field"
                  placeholder="Assignee: specific person…"
                  value={filterAssignQuery}
                  onChange={(e) => searchFilterAssignees(e.target.value)}
                />
                {filterAssignResults.length > 0 && (
                  <FloatingResults anchorRef={filterInputRef} onClose={() => setFilterAssignResults([])}>
                    {filterAssignResults.map((u) => (
                      <UserResultButton
                        key={u.id}
                        user={u}
                        onClick={() => {
                          setSpecificAssignee({ id: u.id, displayName: u.displayName });
                          setFilterAssignQuery("");
                          setFilterAssignResults([]);
                        }}
                      />
                    ))}
                  </FloatingResults>
                )}
              </div>
            </>
          )}
          {/* §34.6: any topic, the challenges with none, or one topic — retired ones marked. */}
          <select className="field" value={topic} onChange={(e) => setTopic(e.target.value)} aria-label="Filter by topic">
            <option value="">Any topic</option>
            <option value="none">No topic</option>
            {topicOptions.map((t) => (
              <option key={t.id} value={t.id}>
                {t.active ? t.name : `${t.name} (retired)`}
              </option>
            ))}
          </select>
          {/* §50.10: any campaign, the challenges in none, or one started campaign — closed ones marked. */}
          <select className="field" value={campaign} onChange={(e) => setCampaign(e.target.value)} aria-label="Filter by campaign">
            <option value="">Any campaign</option>
            <option value="none">No campaign</option>
            {campaignOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {campaignOptionLabel(c)}
              </option>
            ))}
          </select>
          {/* §52.5: Waiting — Any or "Over target", so the bulk actions can be applied to them. */}
          <select
            className="field"
            value={overTargetOnly ? "over" : ""}
            onChange={(e) => setOverTargetOnly(e.target.value === "over")}
            aria-label="Filter by waiting time"
            data-testid="triage-filter-waiting"
          >
            <option value="">{`${STATUS_TARGETS_COPY.waitingFilter}: ${STATUS_TARGETS_COPY.waitingFilterAny}`}</option>
            <option value="over">{STATUS_TARGETS_COPY.waitingFilterOver}</option>
          </select>
          <input className="field" placeholder="Filter by author name" value={authorNameDraft} onChange={(e) => setAuthorNameDraft(e.target.value)} />
          <input className="field" placeholder="CH-123" value={numberDraft} onChange={(e) => setNumberDraft(e.target.value)} />
          <button type="button" className="btn btn-sm btn-ghost" onClick={exportCsv}>
            Export CSV
          </button>
        </div>

        {selected.size > 0 && (
          <div className="admin-bulk" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <span className="chip">{selected.size} selected</span>
            <select
              className="field"
              disabled={busy}
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) bulkSetStatus(e.target.value);
                e.target.value = "";
              }}
            >
              <option value="" disabled>
                Bulk set status…
              </option>
              {/* §42.2: never `duplicate` — it needs an original, picked one challenge at a time. */}
              {SETTABLE_CHALLENGE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {CHALLENGE_STATUS_LABEL[s]}
                </option>
              ))}
            </select>
            {/* §34.6: Add offers active topics only; Remove offers every topic, retired ones too. */}
            <select
              className="field"
              disabled={busy || topicOptions.length === 0}
              defaultValue=""
              aria-label="Bulk add a topic"
              onChange={(e) => {
                if (e.target.value) bulkTopic("add", e.target.value);
                e.target.value = "";
              }}
            >
              <option value="" disabled>
                Add topic…
              </option>
              {topicOptions
                .filter((t) => t.active)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
            </select>
            <select
              className="field"
              disabled={busy || topicOptions.length === 0}
              defaultValue=""
              aria-label="Bulk remove a topic"
              onChange={(e) => {
                if (e.target.value) bulkTopic("remove", e.target.value);
                e.target.value = "";
              }}
            >
              <option value="" disabled>
                Remove topic…
              </option>
              {topicOptions.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.active ? t.name : `${t.name} (retired)`}
                </option>
              ))}
            </select>
            {/* §50.10: Add offers every started campaign (a closed one takes only what was submitted
                while it ran); Remove takes each selected challenge out of its campaign. */}
            <select
              className="field"
              disabled={busy || campaignOptions.length === 0}
              defaultValue=""
              aria-label="Bulk add to a campaign"
              onChange={(e) => {
                if (e.target.value) bulkCampaign("add", e.target.value);
                e.target.value = "";
              }}
            >
              <option value="" disabled>
                Add to campaign…
              </option>
              {campaignOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {campaignOptionLabel(c)}
                </option>
              ))}
            </select>
            <button type="button" className="btn btn-sm" disabled={busy} onClick={() => bulkCampaign("remove", null)}>
              Remove from campaign
            </button>
            <button type="button" className="btn btn-sm" disabled={busy} onClick={() => bulkAssign(null)}>
              Unassign
            </button>
            <div>
              <input
                ref={bulkInputRef}
                className="field"
                placeholder="Bulk assign to…"
                value={assignQuery}
                onChange={(e) => searchAssignees(e.target.value)}
              />
              {assignResults.length > 0 && (
                <FloatingResults anchorRef={bulkInputRef} onClose={() => setAssignResults([])}>
                  {assignResults.map((u) => (
                    <UserResultButton key={u.id} user={u} onClick={() => bulkAssign(u.id)} />
                  ))}
                </FloatingResults>
              )}
            </div>
          </div>
        )}
      </div>

      {rows === null && <p className="muted">Loading…</p>}
      {rows !== null && rows.length === 0 && (
        <div className="card card-pad empty reveal">
          <div className="ico">🗂️</div>
          <p className="muted" style={{ margin: 0 }}>
            No challenges match this filter.
          </p>
        </div>
      )}
      {rows !== null && rows.length > 0 && (
        <div className="rows triage-rows">
          <div className="row row-head" style={{ fontFamily: "var(--font-mono)", fontSize: 11, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--faint)" }}>
            <input type="checkbox" checked={selected.size === rows.length} onChange={toggleSelectAll} aria-label="Select all" />
            <span style={{ flex: 1 }}>Title</span>
            <span className="triage-topics">Topics</span>
            <span className="triage-campaign">Campaign</span>
            <span>Author</span>
            <span>Status</span>
            <span>Assignee</span>
            {rows.some((r) => r.hype !== undefined) && <span>Hype</span>}
            {/* §41.5: Reach and People, each a sort — pressing the active one returns to newest first. */}
            {TRIAGE_SORT_HEADERS.map((h) => {
              const active = sort === h.sort;
              return (
                <span key={h.sort} aria-sort={active ? "descending" : "none"}>
                  <button
                    type="button"
                    className="triage-sort"
                    aria-pressed={active}
                    title={h.explanation}
                    onClick={() => setSort(active ? "newest" : h.sort)}
                    data-testid={h.testId}
                  >
                    {h.label}
                    {active && <span aria-hidden="true">↓</span>}
                  </button>
                </span>
              );
            })}
            <span>Created</span>
            <span aria-sort={sortByWait ? "descending" : "none"}>
              <button
                type="button"
                className="triage-sort"
                aria-pressed={sortByWait}
                title={sortByWait ? "Sorted by waiting time — click for newest first" : "Sort by waiting time, longest first"}
                onClick={() => setSort(sortByWait ? "newest" : "longest_wait")}
                data-testid="triage-sort-waiting"
              >
                {STATUS_TARGETS_COPY.waitingColumn}
                {sortByWait && <span aria-hidden="true">↓</span>}
              </button>
            </span>
          </div>
          {rows.map((r) => {
            const href = `/challenges/${r.number.replace("CH-", "")}`;
            return (
            <div className="row row-link" key={r.number} onClick={() => navigateRow(href)}>
              <input
                type="checkbox"
                checked={selected.has(r.number)}
                onChange={() => toggleSelect(r.number)}
                onClick={(e) => e.stopPropagation()}
                aria-label={`Select ${r.number}`}
              />
              <div className="grow" style={{ minWidth: 0 }}>
                <Link href={href} className="ttl" onClick={(e) => e.stopPropagation()}>
                  {r.title}
                </Link>
                <div className="sub mono">
                  {r.number} · {r.impactAreaName} · /{r.namespaceSlug}
                  {r.aiNotes === "ready" && (
                    <span className="chip" style={{ marginLeft: 8 }} title="Triage notes are ready on the challenge page">
                      ✨ Notes
                    </span>
                  )}
                  {r.aiNotes === "pending" && (
                    <span className="chip" style={{ marginLeft: 8, opacity: 0.7 }} title="Triage notes are being prepared">
                      ✨ Notes pending
                    </span>
                  )}
                </div>
              </div>
              {/* §34.6: the topics after the impact area — ellipsized, the full list as the tooltip. */}
              <span className="sub triage-topics" title={(r.topics ?? []).map((t) => (t.active ? t.name : `${t.name} (retired)`)).join(", ") || undefined}>
                {(r.topics ?? []).map((t, i) => (
                  <span key={t.id} className={t.active ? undefined : "topic-retired"}>
                    {i > 0 && ", "}
                    {t.name}
                  </span>
                ))}
              </span>
              {/* §50.10: the campaign after the topics — ellipsized, the full title as the tooltip. */}
              <span className="sub triage-campaign" title={r.campaign?.title}>
                {r.campaign?.title ?? ""}
              </span>
              <span className="sub" style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                {/* §39.7: the compact form — stacked bubbles, the first member's name and "+N". */}
                <TeamByline authors={triageTeam(r)} />
                <ViaAgentTag via={r.viaAgent} flush />
              </span>
              <span className={statusPillClass(r.status)}>{CHALLENGE_STATUS_LABEL[r.status] ?? r.status}</span>
              <InlineAssign
                row={r}
                onAssigned={(message) => {
                  notify(message);
                  refresh(true);
                }}
              />
              {r.hype !== undefined && <HypeCount value={r.hype} className="sub mono" />}
              {/* §41.5: two cells, the reach and the people count; a stacked row keeps them on one
                  line ("120 · 8"). */}
              <span className="triage-reach">
                <ReachCount value={r.reach} className="sub mono" />
                <PeopleCount value={r.affectedPeople} className="sub mono triage-people" />
              </span>
              <span className="sub mono">{fmt.date(r.createdAt)}</span>
              <WaitingCell waiting={r.waiting} statusChangedAt={r.statusChangedAt} kind="challenge" status={r.status} />
            </div>
            );
          })}
        </div>
      )}

      {rows !== null && total > 0 && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 14 }}>
          <span className="sub mono">
            Page {page} of {totalPages} · {total} total
          </span>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="btn btn-sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              Previous
            </button>
            <button type="button" className="btn btn-sm" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
              Next
            </button>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </>
  );
}

interface TriageSolutionRow {
  number: string;
  challengeNumber: string;
  challengeTitle: string;
  authorDisplayName: string;
  authorAnonymous: boolean;
  authorId: string | null;
  authorActive?: boolean;
  authorScrubbed?: boolean;
  /** §39.7: every member in order, masked. */
  authors?: TeamPerson[];
  impactAreaName: string;
  namespaceSlug: string;
  createdAt: string;
  /** §25.8: set when proposed through an AI agent (client name masked on anonymous items). */
  viaAgent?: ViaAgent;
  /** §26.5: all-time hype points — present only while hype is on. */
  hype?: number;
  /** §52.10: the waiting time — absent when the solution has none. */
  waiting?: Waiting;
  statusChangedAt?: string;
}

// Solutions tab (§14.1): `proposed` solutions awaiting review across the namespaces the admin
// administers. Navigational only — opening a row lands on the solution's detail page, where the
// committee/assignee status controls live (§8.2). No filters/bulk/CSV in v1.
function SolutionsQueue() {
  const navigateRow = useRowNavigate();
  const fmt = useDateFmt();
  const [rows, setRows] = useState<TriageSolutionRow[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);

  useEffect(() => {
    // A page's reply that lands after the next page was asked for is dropped.
    let live = true;
    setRows(null);
    fetch(`/api/admin/triage/solutions?page=${page}&pageSize=${PAGE_SIZE}`, { headers: { accept: "application/json" } })
      .then((res) => res.json())
      .then((json) => {
        if (!live) return;
        setRows(json.rows ?? []);
        setTotal(json.total ?? 0);
      })
      .catch(() => {
        if (!live) return;
        setRows([]);
        setTotal(0);
      });
    return () => {
      live = false;
    };
  }, [page]);

  return (
    <>
      {rows === null && <p className="muted">Loading…</p>}
      {rows !== null && rows.length === 0 && (
        <div className="card card-pad empty reveal">
          <div className="ico">💡</div>
          <p className="muted" style={{ margin: 0 }}>
            No solutions are awaiting review.
          </p>
        </div>
      )}
      {rows !== null && rows.length > 0 && (
        <div className="rows triage-rows">
          <div className="row row-head" style={{ fontFamily: "var(--font-mono)", fontSize: 11, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--faint)" }}>
            <span style={{ flex: 1 }}>Solution</span>
            <span>Author</span>
            <span>Impact</span>
            {rows.some((r) => r.hype !== undefined) && <span>Hype</span>}
            <span>Proposed</span>
            <span>{STATUS_TARGETS_COPY.waitingColumn}</span>
          </div>
          {rows.map((r) => {
            const href = `/challenges/${r.challengeNumber.replace("CH-", "")}`;
            return (
            <div className="row row-link" key={r.number} onClick={() => navigateRow(href)}>
              <div className="grow" style={{ minWidth: 0 }}>
                <Link href={href} className="ttl" onClick={(e) => e.stopPropagation()}>
                  {r.challengeTitle}
                </Link>
                <div className="sub mono">
                  {r.number} · on {r.challengeNumber} · /{r.namespaceSlug}
                </div>
              </div>
              <span className="sub" style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                <TeamByline authors={triageTeam(r)} />
                <ViaAgentTag via={r.viaAgent} flush />
              </span>
              <span className="sub">{r.impactAreaName}</span>
              {r.hype !== undefined && <HypeCount value={r.hype} className="sub mono" />}
              <span className="sub mono">{fmt.date(r.createdAt)}</span>
              <WaitingCell waiting={r.waiting} statusChangedAt={r.statusChangedAt} kind="solution" status="proposed" />
            </div>
            );
          })}
        </div>
      )}

      <Pager page={page} total={total} onPage={setPage} />
    </>
  );
}

/** Previous / Next under a paginated tab. */
function Pager({ page, total, onPage }: { page: number; total: number; onPage: (page: number) => void }) {
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (total <= 0) return null;
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 14 }}>
      <span className="sub mono">
        Page {page} of {totalPages} · {total} total
      </span>
      <div style={{ display: "flex", gap: 8 }}>
        <button type="button" className="btn btn-sm" disabled={page <= 1} onClick={() => onPage(Math.max(1, page - 1))}>
          Previous
        </button>
        <button type="button" className="btn btn-sm" disabled={page >= totalPages} onClick={() => onPage(Math.min(totalPages, page + 1))}>
          Next
        </button>
      </div>
    </div>
  );
}

interface OverTargetItem {
  type: "challenge" | "solution";
  number: string;
  challengeNumber: string;
  title: string;
  status: string;
  namespaceSlug: string;
  statusChangedAt: string;
  waiting: Waiting;
  assigneeId: string | null;
  assigneeDisplayName: string | null;
  assigneeActive: boolean | null;
  assigneeScrubbed: boolean | null;
}

// Over target tab (§52.5): every challenge and solution over target in the namespaces the admin
// administers, most days over first. Navigational only — no checkbox, bulk action, export, inline
// assignee or author.
function OverTargetQueue({ myUserId }: { myUserId: string | null }) {
  const navigateRow = useRowNavigate();
  const fmt = useDateFmt();
  const [rows, setRows] = useState<OverTargetItem[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [type, setType] = useState<"" | "challenge" | "solution">("");
  const [assignee, setAssignee] = useState<"" | "unassigned" | "me">("");
  const filtered = type !== "" || assignee !== "";

  useEffect(() => {
    setPage(1);
  }, [type, assignee]);

  useEffect(() => {
    let live = true;
    setRows(null);
    const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
    if (type) params.set("type", type);
    if (assignee) params.set("assignee", assignee);
    fetch(`/api/admin/triage/over-target?${params}`, { headers: { accept: "application/json" } })
      .then((res) => res.json())
      .then((json) => {
        if (!live) return;
        setRows(json.items ?? []);
        setTotal(json.total ?? 0);
      })
      .catch(() => {
        if (!live) return;
        setRows([]);
        setTotal(0);
      });
    return () => {
      live = false;
    };
  }, [page, type, assignee]);

  return (
    <>
      <div className="card card-pad reveal" style={{ marginBottom: 18 }}>
        <div className="triage-filters" style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <select className="field" value={type} onChange={(e) => setType(e.target.value as typeof type)} aria-label={STATUS_TARGETS_COPY.typeFilter} data-testid="over-target-type">
            <option value="">{`${STATUS_TARGETS_COPY.typeFilter}: ${STATUS_TARGETS_COPY.typeAll}`}</option>
            <option value="challenge">{STATUS_TARGETS_COPY.typeChallenges}</option>
            <option value="solution">{STATUS_TARGETS_COPY.typeSolutions}</option>
          </select>
          <select
            className="field"
            value={assignee}
            onChange={(e) => setAssignee(e.target.value as typeof assignee)}
            aria-label={STATUS_TARGETS_COPY.assigneeFilter}
            data-testid="over-target-assignee"
          >
            <option value="">{`${STATUS_TARGETS_COPY.assigneeFilter}: ${STATUS_TARGETS_COPY.assigneeAny}`}</option>
            <option value="unassigned">{STATUS_TARGETS_COPY.assigneeUnassigned}</option>
            {myUserId && <option value="me">{STATUS_TARGETS_COPY.assigneeMe}</option>}
          </select>
          {filtered && (
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => {
                setType("");
                setAssignee("");
              }}
            >
              {STATUS_TARGETS_COPY.clearFilters}
            </button>
          )}
        </div>
      </div>

      {rows === null && <p className="muted">Loading…</p>}
      {rows !== null && rows.length === 0 && (
        <div className="card card-pad empty reveal" data-testid="over-target-empty">
          <div className="ico">⏱️</div>
          <p className="muted" style={{ margin: 0 }}>
            {filtered ? STATUS_TARGETS_COPY.emptyOverTargetFiltered : STATUS_TARGETS_COPY.emptyOverTarget}
          </p>
        </div>
      )}
      {rows !== null && rows.length > 0 && (
        <div className="rows triage-rows" data-testid="over-target-rows">
          <div className="row row-head" style={{ fontFamily: "var(--font-mono)", fontSize: 11, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--faint)" }}>
            <span>{STATUS_TARGETS_COPY.itemColumn}</span>
            <span style={{ flex: 1 }}>Title</span>
            <span>Status</span>
            <span>Namespace</span>
            <span>Assignee</span>
            <span>{STATUS_TARGETS_COPY.waitingColumn}</span>
            <span>{STATUS_TARGETS_COPY.overByColumn}</span>
          </div>
          {rows.map((r) => {
            const href = overTargetItemPath({ type: r.type, number: r.number, challengeNumber: r.challengeNumber });
            const labels = r.type === "solution" ? SOLUTION_STATUS_LABEL : CHALLENGE_STATUS_LABEL;
            return (
              <div className="row row-link" key={`${r.type}-${r.number}`} onClick={() => navigateRow(href)} data-testid="over-target-row">
                <span className="sub mono">{overTargetItemLabel({ type: r.type, number: r.number, challengeNumber: r.challengeNumber })}</span>
                <div className="grow" style={{ minWidth: 0 }}>
                  <Link href={href} className="ttl" onClick={(e) => e.stopPropagation()}>
                    {r.title}
                  </Link>
                </div>
                <span className={statusPillClass(r.status)}>{labels[r.status] ?? r.status}</span>
                <span className="sub mono">/{r.namespaceSlug}</span>
                <span className="sub" style={{ display: "inline-flex", alignItems: "center", gap: 6 }} onClick={(e) => e.stopPropagation()}>
                  {r.assigneeDisplayName ? (
                    <>
                      <AvatarBubble
                        size="sm"
                        userId={r.assigneeId}
                        displayName={r.assigneeDisplayName}
                        deactivated={r.assigneeActive === false}
                        scrubbed={r.assigneeScrubbed === true}
                      />
                      {r.assigneeDisplayName}
                    </>
                  ) : (
                    <span className="muted">{STATUS_TARGETS_COPY.unassigned}</span>
                  )}
                </span>
                <span className="sub mono" title={fmt.dateTime(r.statusChangedAt)}>
                  {waitingShortText(r.waiting.days)}
                </span>
                <OverTargetChip
                  daysOver={r.waiting.daysOver}
                  targetDays={r.waiting.targetDays}
                  kind={r.type}
                  status={r.status}
                  text={overByText(r.waiting.daysOver)}
                />
              </div>
            );
          })}
        </div>
      )}

      <Pager page={page} total={total} onPage={setPage} />
    </>
  );
}

// Whole-row navigation (§14.1): clicking anywhere on a data row opens the item, exactly as its
// title link does — but never when the click is the tail of a text selection (so admins can
// still select/copy a title). Interactive cells stopPropagation so they never reach here.
function useRowNavigate() {
  const router = useRouter();
  return (href: string) => {
    const sel = typeof window !== "undefined" ? window.getSelection() : null;
    if (sel && sel.type === "Range" && sel.toString().trim().length > 0) return;
    router.push(href);
  };
}

// Per-row inline assign (§14.1 / §7.3): the Assignee column is an inline editable text field —
// it reads as plain text (the assignee's name + avatar, or a grey "Unassigned" placeholder) and
// reveals a border on hover/focus. Focusing selects the name so typing searches for a
// replacement; a pick assigns/reassigns; the ✕ unassigns. Blur/Escape without a pick reverts
// and never unassigns implicitly. Calls the same single-assign route as the detail page, so
// RBAC, notifications, auto-follow, and audit are identical. Read-only text on terminal statuses
// (assignment is not allowed there, §7.3).
function InlineAssign({ row, onAssigned }: { row: TriageRow; onAssigned: (message: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<{ id: string; displayName: string; email: string | null }[]>([]);
  const [busy, setBusy] = useState(false);

  if (TERMINAL_STATUSES.has(row.status)) {
    // Read-only, in no popover, so its bubble opens the directory card (§13.8); stopPropagation
    // like the editable cell, so opening the card never also opens the row (§14.1).
    return (
      <span className="sub" style={{ display: "inline-flex", alignItems: "center", gap: 6 }} onClick={(e) => e.stopPropagation()}>
        {row.assigneeDisplayName && (
          <AvatarBubble
            size="sm"
            userId={row.assigneeId}
            displayName={row.assigneeDisplayName}
            deactivated={row.assigneeActive === false}
            scrubbed={row.assigneeScrubbed === true}
          />
        )}
        {row.assigneeDisplayName ?? "Unassigned"}
      </span>
    );
  }

  const search = async (value: string) => {
    setQ(value);
    if (value.trim().length < 2) {
      setResults([]);
      return;
    }
    // §7.3: the per-row picker offers only users who can see this row's challenge.
    const res = await fetch(`/api/users?q=${encodeURIComponent(value)}&challenge=${row.number.replace("CH-", "")}`);
    const json = await res.json();
    setResults(json.users ?? []);
  };

  // Leave edit mode: drop the search text/results so the field falls back to showing the
  // current assignee. Never changes the assignment on its own.
  const close = () => {
    setEditing(false);
    setQ("");
    setResults([]);
  };

  const assign = async (userId: string | null, label: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/challenges/${row.number.replace("CH-", "")}/assign`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Assignment failed");
      close();
      inputRef.current?.blur();
      onAssigned(userId ? `Assigned ${row.number} to ${label}.` : `Unassigned ${row.number}.`);
    } catch (err) {
      onAssigned(err instanceof Error ? err.message : "Assignment failed");
    } finally {
      setBusy(false);
    }
  };

  const assigned = Boolean(row.assigneeDisplayName);

  return (
    // stopPropagation: clicks inside the assignee cell must never bubble to the row's open-on-click.
    <span className="sub assignee-cell" onClick={(e) => e.stopPropagation()}>
      {/* noCard (§13.8): the inline editor is a popover host — a card here would nest one. */}
      {assigned && !editing && (
        <AvatarBubble
          size="sm"
          userId={row.assigneeId}
          displayName={row.assigneeDisplayName!}
          deactivated={row.assigneeActive === false}
          scrubbed={row.assigneeScrubbed === true}
          noCard
        />
      )}
      <input
        ref={inputRef}
        className="assignee-input"
        placeholder="Unassigned"
        disabled={busy}
        title="Assign, reassign, or unassign"
        value={editing ? q : (row.assigneeDisplayName ?? "")}
        onFocus={(e) => {
          setEditing(true);
          setQ(row.assigneeDisplayName ?? "");
          e.currentTarget.select();
        }}
        onChange={(e) => search(e.target.value)}
        onBlur={close}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            inputRef.current?.blur();
          }
        }}
      />
      {assigned && !busy && (
        <button
          type="button"
          className="assignee-clear"
          aria-label={`Unassign ${row.number}`}
          title="Unassign"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => assign(null, "")}
        >
          ✕
        </button>
      )}
      {editing && results.length > 0 && (
        <FloatingResults anchorRef={inputRef} onClose={close}>
          {results.map((u) => (
            <UserResultButton key={u.id} user={u} disabled={busy} onClick={() => assign(u.id, u.displayName)} />
          ))}
        </FloatingResults>
      )}
    </span>
  );
}

/** §39.7: a triage row's team — `authors`, or the row's own author fields as a team of one. */
function triageTeam(r: {
  authors?: TeamPerson[];
  authorId: string | null;
  authorDisplayName: string;
  authorAnonymous: boolean;
  authorActive?: boolean;
  authorScrubbed?: boolean;
  authorExternal?: boolean;
}): TeamPerson[] {
  if (r.authors && r.authors.length > 0) return r.authors;
  return [
    {
      userId: r.authorId,
      displayName: r.authorAnonymous ? "Anonymous" : r.authorDisplayName,
      anonymous: r.authorAnonymous,
      active: r.authorActive,
      scrubbed: r.authorScrubbed,
      external: r.authorExternal,
    },
  ];
}
