"use client";
// The year in review (INNOBOX_SPEC.md §49.4): the caller's own private recap of one calendar year —
// one scrolling page of stat-tile sections, highlights and top-10 places. Nothing at zero: a 0 tile
// is not rendered and an empty section is left out; with nothing left the empty state shows.
// Opening it records the year as seen (§49.7), which removes the Home card. Plain on purpose: no
// count-up or reveal animation, and each tile's number and label form one accessible name.
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { badgeLabel, levelName } from "@innobox/shared/gamification";
import {
  emptyLine,
  privacyLine,
  rankHeading,
  rankLine,
  recognitionShows,
  yearTitle,
  YIR_COPY,
  type HighlightKind,
  type RecapAlong,
  type RecapRaised,
  type RecapRecognition,
  type RecapSolved,
} from "@innobox/shared/year-in-review";
import { useDateFmt } from "@/components/DateFormat";
import { invalidateApi } from "@/lib/ui";

interface Highlight {
  kind: HighlightKind;
  type: "challenge" | "solution";
  number: string;
  title: string;
  parentTitle: string | null;
  figure: number | null;
  date: string | null;
  anonymous: boolean;
  href: string;
}

interface Recap {
  year: number;
  years: number[];
  final: boolean;
  empty: boolean;
  anonymousItems: number;
  raised: RecapRaised;
  solved: RecapSolved;
  along: RecapAlong;
  highlights: Highlight[];
  recognition: RecapRecognition | null;
  ranks: { metric: string; place: number }[];
}

const HIGHLIGHT_LABEL: Record<HighlightKind, string> = {
  most_liked: "Most liked",
  first_implemented: "First implemented",
  widest_reach: "Widest reach",
  most_hyped: "Most hyped",
};

type Tile = { label: string; value: number | null | undefined };

export default function YearInReviewPage() {
  const params = useParams<{ year: string }>();
  const router = useRouter();
  const [recap, setRecap] = useState<Recap | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "not_found" | "error">("loading");

  useEffect(() => {
    let alive = true;
    setState("loading");
    fetch(`/api/me/year-in-review/${encodeURIComponent(params.year)}`, { headers: { accept: "application/json" }, cache: "no-store" })
      .then(async (res) => {
        if (!alive) return;
        if (res.status === 404) return setState("not_found");
        if (!res.ok) return setState("error");
        setRecap((await res.json()) as Recap);
        setState("ok");
        // §49.7: opening the page records the year as seen — the Home card goes.
        void fetch(`/api/me/year-in-review/${encodeURIComponent(params.year)}/seen`, { method: "POST" })
          .then(() => invalidateApi("/api/dashboard"))
          .catch(() => {});
      })
      .catch(() => alive && setState("error"));
    return () => {
      alive = false;
    };
  }, [params.year]);

  if (state === "not_found") {
    return (
      <div className="card card-pad empty reveal">
        <div className="ico">🔍</div>
        <p className="muted" style={{ margin: 0 }}>
          That page doesn&apos;t exist.
        </p>
      </div>
    );
  }
  if (state === "error") {
    return (
      <div className="card card-pad empty reveal">
        <div className="ico">⚠️</div>
        <p className="muted" style={{ margin: 0 }}>
          Your year in review could not be loaded. Try again in a moment.
        </p>
      </div>
    );
  }
  if (!recap) return null;

  return (
    <>
      <div className="page-head reveal">
        <div className="eyebrow">{YIR_COPY.menuItem}</div>
        <h1 className="page-title">{yearTitle(recap.year)}</h1>
        {!recap.final && <p className="page-sub muted">{YIR_COPY.soFar}</p>}
        <div className="yir-head-row">
          <p className="muted" style={{ margin: 0, fontSize: 13.5 }} data-testid="yir-privacy">
            {privacyLine(recap.anonymousItems)}
          </p>
          {recap.years.length > 1 && (
            <label className="yir-picker">
              <select className="field" value={recap.year} onChange={(e) => router.push(`/year-in-review/${e.target.value}`)} aria-label="Year">
                {recap.years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>

      {recap.empty ? <EmptyYear year={recap.year} final={recap.final} /> : <Sections recap={recap} />}
    </>
  );
}

function EmptyYear({ year, final }: { year: number; final: boolean }) {
  return (
    <div className="card card-pad empty reveal" data-testid="yir-empty">
      <div className="ico">🗓️</div>
      <p className="muted" style={{ margin: final ? 0 : "0 0 14px" }}>
        {emptyLine(year, final)}
      </p>
      {!final && (
        <Link href="/challenges/new" className="btn btn-primary">
          {YIR_COPY.raiseLink}
        </Link>
      )}
    </div>
  );
}

function Sections({ recap }: { recap: Recap }) {
  const { raised, solved, along } = recap;
  return (
    <>
      <TileSection
        title="What you raised"
        tiles={[
          { label: "Challenges raised", value: raised.challenges },
          { label: "Validated", value: raised.validated },
          { label: "Solved", value: raised.solved },
        ]}
      />
      <TileSection
        title="What you solved"
        tiles={[
          { label: "Solutions proposed", value: solved.proposed },
          { label: "Validated", value: solved.validated },
          { label: "Implemented", value: solved.implemented },
          { label: "Solved as assignee", value: solved.asAssignee },
        ]}
      />
      <Highlights items={recap.highlights} />
      <TileSection
        title="Along the way"
        tiles={[
          { label: "Likes received", value: along.likes },
          { label: "Hypes received", value: along.hypes },
          { label: "Comments posted", value: along.comments },
          { label: "Challenges that affect you", value: along.affected },
          { label: "Invitations that paid off", value: along.invitations },
        ]}
      />
      {recap.recognition && recognitionShows(recap.recognition) && <Recognition r={recap.recognition} />}
      <Ranks ranks={recap.ranks} final={recap.final} />
    </>
  );
}

function TileSection({ title, tiles }: { title: string; tiles: Tile[] }) {
  const shown = tiles.filter((t): t is { label: string; value: number } => typeof t.value === "number" && t.value > 0);
  if (shown.length === 0) return null;
  return (
    <section className="card card-pad reveal" style={{ marginBottom: 18 }} aria-label={title}>
      <h2 className="yir-h">{title}</h2>
      <div className="stat-row yir-tiles">
        {shown.map((t) => (
          <div className="stat" key={t.label} role="group" aria-label={`${t.value} ${t.label}`}>
            <div className="stat-num" aria-hidden="true">
              {t.value}
            </div>
            <div className="stat-label" aria-hidden="true">
              {t.label}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function Highlights({ items }: { items: Highlight[] }) {
  const fmt = useDateFmt();
  if (items.length === 0) return null;
  const figure = (h: Highlight): string => {
    if (h.kind === "first_implemented") return fmt.date(h.date);
    if (h.kind === "widest_reach") return `About ${h.figure} people affected`;
    if (h.kind === "most_liked") return `${h.figure} ${h.figure === 1 ? "like" : "likes"}`;
    return `${h.figure} hype`;
  };
  return (
    <section className="card card-pad reveal" style={{ marginBottom: 18 }} aria-label="Highlights">
      <h2 className="yir-h">Highlights</h2>
      <div className="rows">
        {items.map((h) => (
          <Link key={h.kind} href={h.href} className="row yir-highlight" data-testid={`yir-highlight-${h.kind}`}>
            <div className="grow">
              <div className="sub mono">{HIGHLIGHT_LABEL[h.kind].toUpperCase()}</div>
              <div className="ttl">
                <span className="mono">{h.number}</span> · {h.title}
                {h.anonymous && (
                  <span className="chip yir-anon" title={YIR_COPY.anonymousTooltip}>
                    {YIR_COPY.anonymousTag}
                  </span>
                )}
              </div>
              {h.parentTitle && <div className="sub muted">{h.parentTitle}</div>}
            </div>
            <div className="yir-figure">{figure(h)}</div>
          </Link>
        ))}
      </div>
    </section>
  );
}

function Recognition({ r }: { r: RecapRecognition }) {
  const fmt = useDateFmt();
  const level = r.levelFrom === r.levelTo ? levelName(r.levelTo) : `${levelName(r.levelFrom)} → ${levelName(r.levelTo)}`;
  return (
    <section className="card card-pad reveal" style={{ marginBottom: 18 }} aria-label="Recognition">
      <h2 className="yir-h">Recognition</h2>
      <div className="stat-row yir-tiles" style={{ marginBottom: r.badges.length > 0 ? 14 : 0 }}>
        {r.points > 0 && (
          <div className="stat" role="group" aria-label={`${r.points} Points earned`}>
            <div className="stat-num" aria-hidden="true">
              {r.points}
            </div>
            <div className="stat-label" aria-hidden="true">
              Points earned
            </div>
          </div>
        )}
        <div className="stat" role="group" aria-label={`Level ${level}`}>
          <div className="stat-num yir-level" aria-hidden="true">
            {level}
          </div>
          <div className="stat-label" aria-hidden="true">
            Level
          </div>
        </div>
      </div>
      {r.badges.length > 0 && (
        <div className="rows">
          {r.badges.map((b) => (
            <div className="row" key={`${b.key}:${b.tier ?? 0}`}>
              <div className="grow ttl">{badgeLabel(b.key, b.tier)}</div>
              <div className="sub mono">{fmt.date(b.earnedAt)}</div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function Ranks({ ranks, final }: { ranks: { metric: string; place: number }[]; final: boolean }) {
  const lines = ranks.map((r) => rankLine(r.metric, r.place)).filter((l): l is string => l !== null);
  if (lines.length === 0) return null;
  return (
    <section className="card card-pad reveal" style={{ marginBottom: 18 }} aria-label={rankHeading(final)}>
      <h2 className="yir-h">{rankHeading(final)}</h2>
      <ul className="yir-ranks">
        {lines.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
      <p className="muted" style={{ margin: "10px 0 0", fontSize: 13 }}>
        {YIR_COPY.rankNote}
      </p>
    </section>
  );
}
