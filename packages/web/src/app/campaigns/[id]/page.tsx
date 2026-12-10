"use client";
// A campaign's page (INNOBOX_SPEC.md §48.6, §48.7). The header: the title, the state pill, the
// scope, the start and the end with their times, the summary and the description (plain text,
// escaped, line breaks kept). Then Follow (once started) and Submit a challenge (while it runs, for
// a viewer who can submit into it); for a manager Edit (until it closes), End now (while it runs),
// Delete and a bare follower count; on a scheduled campaign the line that only its managers see
// it. Once closed, the Results — every figure the viewer's own, read live — and the closing note.
// Then the campaign's challenges the viewer can see, as the gallery's list rows with the gallery's
// masking, 20 at a time. A campaign the viewer cannot see is the generic not-found state, the same
// as an unknown id (invariant 2); the API decides all of it.
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CAMPAIGN_STATE_LABEL, CAMPAIGNS_PATH, type CampaignScope, type CampaignState } from "@innobox/shared/campaigns";
import { useDateFmt } from "@/components/DateFormat";
import { AvatarBubble } from "@/components/AvatarBubble";
import { CampaignFollowButton } from "@/components/CampaignFollowButton";
import { ChallengesList, type ChallengeRowData } from "@/app/challenges/ChallengesList";
import { postJson, readJson } from "@/lib/api-client";
import { invalidateApi } from "@/lib/ui";
import { CampaignForm } from "../CampaignForm";
import { CampaignNoteBlock, type CampaignNote } from "../CampaignNoteEditor";

interface CampaignResults {
  raised: number;
  passedTriage: number;
  solutions: number;
  solved: number;
  implemented: number;
  people: number;
  byNamespace: { slug: string; name: string; count: number }[] | null;
  byImpactArea: { name: string; count: number }[];
  topContributors: { user: { id: string; displayName: string }; count: number }[];
  note: CampaignNote | null;
}

interface CampaignDetail {
  id: string;
  title: string;
  summary: string;
  description: string | null;
  scope: CampaignScope;
  namespace: { id: string; slug: string; name: string } | null;
  startsAt: string;
  endsAt: string;
  state: CampaignState;
  challengeCount: number;
  following: boolean;
  hidden: boolean;
  canManage: boolean;
  canSubmit: boolean;
  followerCount?: number;
  challenges: ChallengeRowData[];
  nextCursor: string | number | null;
  results: CampaignResults | null;
}

const STATE_PILL: Record<CampaignState, string> = { scheduled: "pill pill-muted", running: "pill pill-ok", closed: "pill pill-accent" };

/** The payload may arrive bare or under `campaign`. */
function asDetail(json: Record<string, unknown>): CampaignDetail {
  const inner = json.campaign as Record<string, unknown> | undefined;
  if (inner && typeof inner === "object" && typeof inner.id === "string") {
    return { ...(inner as unknown as CampaignDetail), challenges: (json.challenges ?? inner.challenges ?? []) as ChallengeRowData[], nextCursor: (json.nextCursor ?? inner.nextCursor ?? null) as string | number | null, results: (json.results ?? inner.results ?? null) as CampaignResults | null };
  }
  return json as unknown as CampaignDetail;
}

export default function CampaignPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [campaign, setCampaign] = useState<CampaignDetail | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      const res = await fetch(`/api/campaigns/${encodeURIComponent(id)}`, { headers: { accept: "application/json" } });
      if (res.status === 404 || res.status === 400) {
        setNotFound(true);
        return;
      }
      const json = await readJson(res);
      if (!res.ok) throw new Error(json.error ?? "Could not load the campaign");
      setCampaign(asDetail(json));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the campaign");
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (notFound) {
    return (
      <div className="card card-pad empty reveal">
        <div className="ico">🔍</div>
        <p className="muted" style={{ margin: 0 }}>
          That campaign doesn&apos;t exist, or you don&apos;t have access to it.
        </p>
        <p style={{ margin: "8px 0 0" }}>
          <Link href={CAMPAIGNS_PATH}>All campaigns</Link>
        </p>
      </div>
    );
  }
  if (error) {
    return (
      <div className="card card-pad empty reveal">
        <div className="ico">⚠️</div>
        <p className="muted" style={{ margin: 0 }}>
          {error}
        </p>
      </div>
    );
  }
  if (!campaign) return <p className="muted">Loading…</p>;
  return <CampaignView campaign={campaign} reload={load} onChange={setCampaign} />;
}

function CampaignView({ campaign: c, reload, onChange }: { campaign: CampaignDetail; reload: () => Promise<void>; onChange: (next: CampaignDetail) => void }) {
  const fmt = useDateFmt();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const base = `/api/campaigns/${encodeURIComponent(c.id)}`;

  const endNow = async () => {
    if (!window.confirm(`End ${c.title} now? Nobody will be able to add a challenge to it, and its results will be published.`)) return;
    setBusy(true);
    setActionError(null);
    try {
      await postJson(`${base}/end`, {});
      invalidateApi("/api/dashboard");
      await reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not end the campaign");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const n = c.followerCount ?? 0;
    const follow = n === 1 ? "1 person stops following it." : `${n} people stop following it.`;
    if (!window.confirm(`Permanently delete ${c.title}? ${follow}`)) return;
    setBusy(true);
    setActionError(null);
    try {
      const res = await fetch(base, { method: "DELETE" });
      if (!res.ok && res.status !== 204) {
        const json = await readJson(res);
        throw new Error(json.error ?? "Could not delete the campaign");
      }
      invalidateApi("/api/dashboard");
      router.push(CAMPAIGNS_PATH);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not delete the campaign");
      setBusy(false);
    }
  };

  const showAgain = async () => {
    setActionError(null);
    try {
      await postJson(`${base}/hidden`, { hidden: false });
      invalidateApi("/api/dashboard");
      onChange({ ...c, hidden: false });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not update the campaign");
    }
  };

  const showMore = async () => {
    if (c.nextCursor === null || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await fetch(`${base}?cursor=${encodeURIComponent(String(c.nextCursor))}`, { headers: { accept: "application/json" } });
      const json = await readJson(res);
      if (!res.ok) throw new Error(json.error ?? "Could not load more challenges");
      const more = asDetail(json);
      onChange({ ...c, challenges: [...c.challenges, ...more.challenges.filter((x) => !c.challenges.some((y) => y.id === x.id))], nextCursor: more.nextCursor });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not load more challenges");
    } finally {
      setLoadingMore(false);
    }
  };

  const started = c.state !== "scheduled";

  return (
    <>
      <div className="page-head reveal">
        <div className="eyebrow">
          <Link href={CAMPAIGNS_PATH}>Campaigns</Link>
        </div>
        <h1 className="page-title" style={{ fontSize: "clamp(26px, 4vw, 38px)" }}>
          {c.title}
        </h1>
        <div className="meta" style={{ marginTop: 14 }}>
          <span className={STATE_PILL[c.state]} data-testid="campaign-state">
            {CAMPAIGN_STATE_LABEL[c.state]}
          </span>
          <span className="chip">{c.scope === "org" ? "Organization-wide" : c.namespace ? `/${c.namespace.slug}` : "Namespace"}</span>
          <span className="chip mono">
            {fmt.dateTime(c.startsAt)} – {fmt.dateTime(c.endsAt)}
          </span>
        </div>
        <p className="page-sub campaign-summary">{c.summary}</p>
        {c.description && <p className="campaign-description">{c.description}</p>}

        <div className="campaign-actions">
          {started && <CampaignFollowButton campaignId={c.id} following={c.following} onChange={(following) => onChange({ ...c, following })} />}
          {c.state === "running" && c.canSubmit && (
            <Link href={`/challenges/new?campaign=${encodeURIComponent(c.id)}`} className="btn btn-primary btn-sm">
              Submit a challenge
            </Link>
          )}
          {c.canManage && c.state !== "closed" && !editing && (
            <button type="button" className="btn btn-sm" onClick={() => setEditing(true)} disabled={busy}>
              Edit
            </button>
          )}
          {c.canManage && c.state === "running" && (
            <button type="button" className="btn btn-sm" onClick={endNow} disabled={busy}>
              End now
            </button>
          )}
          {c.canManage && (
            <button type="button" className="btn btn-sm btn-danger" onClick={remove} disabled={busy}>
              Delete
            </button>
          )}
          {c.canManage && typeof c.followerCount === "number" && (
            <span className="muted campaign-followers">
              {c.followerCount === 1 ? "1 follower" : `${c.followerCount} followers`}
            </span>
          )}
        </div>
        {c.canManage && c.state === "scheduled" && <p className="muted campaign-line">Only the people who manage this campaign can see it until it starts.</p>}
        {c.hidden && c.state !== "closed" && (
          <p className="muted campaign-line" data-testid="campaign-hidden-line">
            Hidden from your Home.{" "}
            <button type="button" className="link-btn" onClick={showAgain}>
              Show again
            </button>
          </p>
        )}
        {actionError && (
          <p className="muted" role="alert" style={{ color: "var(--danger)", margin: "10px 0 0" }}>
            {actionError}
          </p>
        )}
      </div>

      {editing && (
        <div style={{ marginBottom: 22 }}>
          <CampaignForm
            campaign={c}
            onCancel={() => setEditing(false)}
            onSaved={() => {
              setEditing(false);
              invalidateApi("/api/dashboard");
              void reload();
            }}
          />
        </div>
      )}

      {c.state === "closed" && c.results && <CampaignResultsView campaignId={c.id} results={c.results} canManage={c.canManage} onNoteSaved={() => void reload()} />}

      <section aria-labelledby="campaign-challenges-heading" className="campaign-section">
        <h2 id="campaign-challenges-heading" className="campaign-section-heading">
          Challenges
        </h2>
        {c.challenges.length === 0 ? (
          <p className="muted">No challenges to show.</p>
        ) : (
          <ChallengesList challenges={c.challenges} />
        )}
        {c.nextCursor !== null && c.challenges.length > 0 && (
          <button type="button" className="btn btn-ghost btn-sm campaign-more" onClick={showMore} disabled={loadingMore}>
            {loadingMore ? "Loading…" : "Show more"}
          </button>
        )}
      </section>
    </>
  );
}

function CampaignResultsView({
  campaignId,
  results: r,
  canManage,
  onNoteSaved,
}: {
  campaignId: string;
  results: CampaignResults;
  canManage: boolean;
  onNoteSaved: () => void;
}) {
  const tiles: { label: string; value: number }[] = [
    { label: "Challenges raised", value: r.raised },
    { label: "Passed triage", value: r.passedTriage },
    { label: "Solutions proposed", value: r.solutions },
    { label: "Challenges solved", value: r.solved },
    { label: "Solutions implemented", value: r.implemented },
  ];
  return (
    <section aria-labelledby="campaign-results-heading" className="card card-pad campaign-results reveal" data-testid="campaign-results">
      <h2 id="campaign-results-heading" className="campaign-section-heading" style={{ marginTop: 0 }}>
        Results
      </h2>
      <p className="muted campaign-results-note">These figures cover the challenges you can see.</p>

      <CampaignNoteBlock campaignId={campaignId} note={r.note} canManage={canManage} onSaved={onNoteSaved} />

      <div className="stat-row campaign-funnel">
        {tiles.map((t) => (
          <div className="stat" key={t.label}>
            <div className="stat-num">{t.value}</div>
            <div className="stat-label">{t.label}</div>
          </div>
        ))}
      </div>

      <h3 className="campaign-subheading">Participation</h3>
      <p className="campaign-people">{r.people === 1 ? "1 person raised a challenge" : `${r.people} people raised a challenge`}</p>
      <div className="campaign-breakdowns">
        {r.byNamespace && r.byNamespace.length > 0 && <Breakdown heading="By namespace" rows={r.byNamespace.map((n) => ({ key: n.slug, label: `/${n.slug}`, count: n.count }))} />}
        {r.byImpactArea.length > 0 && <Breakdown heading="By impact area" rows={r.byImpactArea.map((a) => ({ key: a.name, label: a.name, count: a.count }))} />}
      </div>

      {r.topContributors.length > 0 && (
        <>
          <h3 className="campaign-subheading">Top contributors</h3>
          <ol className="campaign-contributors" data-testid="campaign-contributors">
            {r.topContributors.map((t) => (
              <li key={t.user.id} className="campaign-contributor">
                <AvatarBubble userId={t.user.id} displayName={t.user.displayName} size="sm" />
                <span className="grow">{t.user.displayName}</span>
                <span className="sub mono">{t.count === 1 ? "1 challenge" : `${t.count} challenges`}</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

function Breakdown({ heading, rows }: { heading: string; rows: { key: string; label: string; count: number }[] }) {
  return (
    <div className="campaign-breakdown">
      <div className="campaign-breakdown-head">{heading}</div>
      <ul>
        {rows.map((row) => (
          <li key={row.key}>
            <span className="grow">{row.label}</span>
            <span className="mono">{row.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
