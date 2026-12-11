"use client";
// Home (INNOBOX_SPEC.md §13.2): the app's landing for BOTH authenticated and unauthenticated
// visitors — the only public page (§2.1 invariant 2, §2.2). Signed in → the visibility-filtered
// dashboard (KPI tiles + spotlights). Signed out → a static welcome only: no /api/dashboard fetch,
// no data, no outbound links; sign-in is the shell's "Sign in with Entra ID" control (§2.2), and
// any Auth.js error (e.g. a deactivated account) handed back on the URL is surfaced here.
import Link from "next/link";
import type { CSSProperties } from "react";
import { useEffect, useState } from "react";
import { getProviders, signIn, useSession } from "next-auth/react";
import { cachedGet } from "@/lib/ui";
import { authErrorMessage } from "@/lib/auth-pages";
import { useDateFmt } from "@/components/DateFormat";
import { TeamByline, teamOf, type TeamPerson } from "@/components/TeamByline";
import { BOARD_COPY } from "@innobox/shared/implementation-board";
import { CHALLENGE_STATUS_LABEL, SOLUTION_STATUS_LABEL } from "./challenges/status";
import { FeaturedChallenges, type FeaturedChallengeCard } from "@/components/FeaturedChallenges";
import { HypedThisWeek, type HypedBoard } from "@/components/Hype";
import { CampaignBanners, type HomeCampaign } from "@/components/CampaignBanners";
import { YIR_COPY, homeCardTitle, yearPath } from "@innobox/shared/year-in-review";
import { ImpactTotals } from "@/components/Impact";
import { IMPACT_COPY, type ImpactTotals as ImpactTotalsData } from "@innobox/shared/impact";

interface SpotlightSolution {
  number: string;
  description: string;
  author: { userId: string | null; displayName: string; anonymous: boolean; active?: boolean; scrubbed?: boolean };
  /** §39.7: every member in order, masked — the compact form. */
  authors?: TeamPerson[];
  challengeNumber: string;
  challengeTitle: string;
  updatedAt: string;
}

interface DashboardData {
  /** §50.5: the running campaigns the viewer can see and has not hidden — at most three, ordered. */
  campaigns?: HomeCampaign[];
  featured: FeaturedChallengeCard[];
  /** §26.5 "Hyped this week" — null while hype is off. */
  hyped?: HypedBoard | null;
  /** §49.7 the year in review card — set only while it is due. */
  yearInReview?: { year: number } | null;
  kpis: {
    challenges: Record<string, number>;
    solutions: Record<string, number>;
  };
  spotlights: {
    lastImplemented: SpotlightSolution | null;
    lastInImplementation: SpotlightSolution | null;
  };
  /** §48.6 "Value delivered" — absent when nothing counts for the viewer or the feature is off. */
  impact?: ImpactTotalsData;
}

const CHALLENGE_KPI_ORDER = ["in_review", "valid", "solved", "rejected"];
const SOLUTION_KPI_ORDER = ["in_review", "valid", "in_implementation", "implemented"];

export default function HomePage() {
  // Three-state session (ENTRA_AUTH_SPEC.md §5): render the dashboard only when authenticated and
  // the sign-in welcome only when definitively unauthenticated — "loading" shows just the lede, so
  // an authenticated visitor never flashes the signed-out view before the session resolves.
  const { status } = useSession();
  const authed = status === "authenticated";
  const [data, setData] = useState<DashboardData | null>(null);

  useEffect(() => {
    if (!authed) {
      setData(null);
      return;
    }
    cachedGet<DashboardData>("/api/dashboard")
      .then(setData)
      .catch(() => setData(null));
  }, [authed]);

  return (
    <>
      <div className="page-head reveal">
        <div className="eyebrow">Challenge &amp; solution management</div>
        <h1 className="page-title">Ideas worth building start here</h1>
        <p className="page-sub">
          Raise the challenges worth solving, propose solutions, and follow the winning one to
          implementation.
        </p>
      </div>

      {authed ? <Dashboard data={data} /> : status === "unauthenticated" ? <SignedOut /> : null}
    </>
  );
}

/** The signed-in dashboard: visibility-filtered KPI tiles, spotlight cards, and links out. */
function Dashboard({ data }: { data: DashboardData | null }) {
  return (
    <>
      {data?.yearInReview && <YearInReviewCard year={data.yearInReview.year} />}
      {/* §50.5: the first section of the dashboard, above Featured; absent with no banner. */}
      <CampaignBanners items={data?.campaigns ?? []} />
      <FeaturedChallenges items={data?.featured ?? []} />
      <HypedThisWeek board={data?.hyped} />

      <div className="card card-pad reveal" style={{ marginBottom: 18 }}>
        <h3 style={{ fontFamily: "var(--font-display)", fontSize: 16, marginBottom: 12 }}>Challenges</h3>
        <div className="stat-row quad" style={{ marginBottom: 22 }}>
          {CHALLENGE_KPI_ORDER.map((status) => (
            <div className="stat" key={status}>
              <div className="stat-num">{data?.kpis.challenges[status] ?? "–"}</div>
              <div className="stat-label">{CHALLENGE_STATUS_LABEL[status] ?? status}</div>
            </div>
          ))}
        </div>
        <h3 style={{ fontFamily: "var(--font-display)", fontSize: 16, marginBottom: 12 }}>Solutions</h3>
        <div className="stat-row quad">
          {SOLUTION_KPI_ORDER.map((status) => (
            <div className="stat" key={status}>
              <div className="stat-num">{data?.kpis.solutions[status] ?? "–"}</div>
              <div className="stat-label">{SOLUTION_STATUS_LABEL[status] ?? status}</div>
            </div>
          ))}
        </div>
      </div>

      {/* §48.6: below the KPI tiles, above the spotlights — no heading and no empty state without totals. */}
      <ImpactTotals totals={data?.impact} heading={IMPACT_COPY.homeHeading} />

      <div className="card-grid" style={{ marginBottom: 18 }}>
        <SpotlightCard title="Most recently implemented" solution={data?.spotlights.lastImplemented ?? null} empty="No solutions implemented yet." />
        <SpotlightCard title="In implementation" solution={data?.spotlights.lastInImplementation ?? null} empty="Nothing in implementation right now." />
      </div>

      <div className="card card-pad reveal" style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <Link href="/challenges" className="btn btn-primary">
          Browse challenges
        </Link>
        {/* §13.2 / §46.3: between Challenges and the leaderboard — a link, no tile. */}
        <Link href="/implementation" className="btn btn-ghost">
          {BOARD_COPY.homeLink}
        </Link>
        <Link href="/leaderboard" className="btn btn-ghost">
          See the leaderboard
        </Link>
      </div>
    </>
  );
}

/** Signed-out landing: a static welcome and (dev only) the credentials panel. Carries no
 *  challenge/solution/user data or outbound links — sign-in is the shell's foot control (§2.2). */
function SignedOut() {
  const [authError, setAuthError] = useState<string | null>(null);
  const [hasDev, setHasDev] = useState(false);

  useEffect(() => {
    const err = new URLSearchParams(window.location.search).get("error");
    if (err) setAuthError(err);
    // The `dev` credentials provider is registered only when INNOBOX_DEV_AUTH=1 (never in
    // production) — its presence gates the dev sign-in panel below.
    getProviders()
      .then((providers) => setHasDev(Boolean(providers && "dev" in providers)))
      .catch(() => {
        /* no providers info → no dev panel */
      });
  }, []);

  return (
    <>
      {authError && (
        <div className="card card-pad reveal" role="alert" style={{ marginBottom: 18, borderColor: "var(--danger)" }}>
          {authErrorMessage(authError)}
        </div>
      )}
      <div className="card card-pad reveal">
        <p className="muted" style={{ margin: 0 }}>
          Sign in with your Entra ID account to raise challenges, propose solutions, and follow
          them to implementation. Use the <strong>Sign in with Entra ID</strong> button in the
          sidebar to get started.
        </p>
      </div>
      {hasDev && <DevSignInPanel />}
    </>
  );
}

const devLabelStyle: CSSProperties = {
  display: "block",
  fontFamily: "var(--font-mono)",
  fontSize: 11,
  letterSpacing: "0.1em",
  textTransform: "uppercase",
  color: "var(--muted)",
  marginBottom: 6,
};

/** Dev-only credentials sign-in, rendered on the landing when the `dev` provider is configured
 *  (INNOBOX_DEV_AUTH=1) — never in production. Replaces the removed default Auth.js page for local
 *  dev and Playwright (ENTRA_AUTH_SPEC.md §5 dev bypass); the `admin` field mirrors the provider's
 *  `"1"` = platform-admin convention (lib/authOptions.ts). */
function DevSignInPanel() {
  const [name, setName] = useState("Dev");
  const [email, setEmail] = useState("dev@innobox.innovate");
  const [admin, setAdmin] = useState("1");
  const [freshOnboarding, setFreshOnboarding] = useState("0");
  // §13.9 update-notice seam: blank stamps the running release; an x.y.z seeds a lower marker,
  // "none" leaves it unset (with an optional rollout date).
  const [whatsNewSeen, setWhatsNewSeen] = useState("");
  const [whatsNewSinceDate, setWhatsNewSinceDate] = useState("");
  const [survey, setSurvey] = useState("0");
  return (
    <form
      className="card card-pad reveal"
      style={{ marginTop: 18, display: "flex", flexDirection: "column", gap: 14, maxWidth: 440 }}
      onSubmit={(e) => {
        e.preventDefault();
        const callbackUrl = new URLSearchParams(window.location.search).get("callbackUrl") || "/";
        void signIn("dev", { name, email, admin, freshOnboarding, whatsNewSeen, whatsNewSinceDate, survey, callbackUrl });
      }}
    >
      <div className="sub mono">DEVELOPER SIGN-IN</div>
      <div>
        <label style={devLabelStyle} htmlFor="dev-name">
          Display name
        </label>
        <input id="dev-name" className="field" style={{ width: "100%" }} value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <label style={devLabelStyle} htmlFor="dev-email">
          Email (optional)
        </label>
        <input id="dev-email" className="field" style={{ width: "100%" }} value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div>
        <label style={devLabelStyle} htmlFor="dev-admin">
          Platform admin (&quot;1&quot; = yes)
        </label>
        <input id="dev-admin" className="field" style={{ width: "100%" }} value={admin} onChange={(e) => setAdmin(e.target.value)} />
      </div>
      <div>
        <label style={devLabelStyle} htmlFor="dev-fresh-onboarding">
          Fresh onboarding (&quot;1&quot; = yes, skips /quick-start &quot;already seen&quot;)
        </label>
        <input
          id="dev-fresh-onboarding"
          className="field"
          style={{ width: "100%" }}
          value={freshOnboarding}
          onChange={(e) => setFreshOnboarding(e.target.value)}
        />
      </div>
      <div>
        <label style={devLabelStyle} htmlFor="dev-whats-new-seen">
          What&apos;s new marker (blank = current release, x.y.z, or &quot;none&quot;)
        </label>
        <input
          id="dev-whats-new-seen"
          className="field"
          style={{ width: "100%" }}
          value={whatsNewSeen}
          onChange={(e) => setWhatsNewSeen(e.target.value)}
        />
      </div>
      <div>
        <label style={devLabelStyle} htmlFor="dev-whats-new-since">
          What&apos;s new rollout date (YYYY-MM-DD, with &quot;none&quot;)
        </label>
        <input
          id="dev-whats-new-since"
          className="field"
          style={{ width: "100%" }}
          value={whatsNewSinceDate}
          onChange={(e) => setWhatsNewSinceDate(e.target.value)}
        />
      </div>
      <div>
        <label style={devLabelStyle} htmlFor="dev-survey">
          Feedback survey (&quot;1&quot; = eligible, every roll wins)
        </label>
        <input id="dev-survey" className="field" style={{ width: "100%" }} value={survey} onChange={(e) => setSurvey(e.target.value)} />
      </div>
      <button type="submit" className="btn btn-primary" style={{ justifyContent: "center" }}>
        Dev sign-in
      </button>
    </form>
  );
}

/** §49.7: above Featured while the year in review is due; opening the page removes it. */
function YearInReviewCard({ year }: { year: number }) {
  return (
    <div className="card card-pad reveal yir-home" data-testid="yir-home-card">
      <div>
        <h3 style={{ fontFamily: "var(--font-display)", fontSize: 17, margin: "0 0 4px" }}>{homeCardTitle(year)}</h3>
        <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
          {YIR_COPY.homeLine}
        </p>
      </div>
      <Link href={yearPath(year)} className="btn btn-primary">
        {YIR_COPY.homeButton}
      </Link>
    </div>
  );
}

function SpotlightCard({ title, solution, empty }: { title: string; solution: SpotlightSolution | null; empty: string }) {
  const fmt = useDateFmt();
  return (
    <div className="card card-pad">
      <div className="sub mono" style={{ marginBottom: 8 }}>
        {title.toUpperCase()}
      </div>
      {!solution && <p className="muted" style={{ margin: 0 }}>{empty}</p>}
      {solution && (
        <Link href={`/challenges/${solution.challengeNumber.replace("CH-", "")}`} style={{ textDecoration: "none", color: "inherit" }}>
          <div className="ttl" style={{ marginBottom: 4 }}>
            {solution.challengeTitle}
          </div>
          <p className="muted" style={{ fontSize: 13.5, margin: "0 0 8px" }}>
            {solution.description}
          </p>
          <div className="sub mono" style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {solution.number} ·{" "}
            <TeamByline authors={teamOf(solution)} /> · {fmt.date(solution.updatedAt)}
          </div>
        </Link>
      )}
    </div>
  );
}
