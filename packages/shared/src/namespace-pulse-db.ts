// The namespace pulse (INNOBOX_SPEC.md §49) — the database half, shared by the worker (the Monday
// run, the hourly back-fill, event 34, the prune), the web tier (reads, Regenerate, Not a duplicate)
// and the §10.3 cascade. The pure rules live in ./namespace-pulse.ts.
//
// Nothing here checks who is asking: callers gate. Every reader-facing answer goes through
// filterPulseBrief, which applies the §4.3 predicate entry by entry (invariant 2).
import type { AiClient } from "./ai.js";
import { AI_SETTING_KEYS, isAiError } from "./ai-rules.js";
import type { ChallengeStatus, ChallengeVisibility, SolutionStatus } from "./challenges.js";
import type { DbClient } from "./email-graph.js";
import {
  PULSE_BACKFILL_INTERVAL_MINUTES,
  PULSE_BACKFILL_MAX_ATTEMPTS,
  PULSE_BRIEFS_KEPT,
  PULSE_EXCERPT_MAX,
  PULSE_FEATURE,
  PULSE_LAST_RUN_KEY,
  PULSE_NOTIFICATION_TYPE,
  PULSE_PAIR_CANDIDATES_MAX,
  PULSE_PAIR_EXCLUDED_STATUSES,
  PULSE_PAIR_MATCHES_PER_SUBJECT,
  PULSE_PAIR_SUBJECT_STATUSES,
  PULSE_READY_SUBJECT,
  PULSE_SWITCH_KEY,
  PULSE_THEME_EXCLUDED_STATUSES,
  PULSE_THEME_INPUT_DAYS,
  PULSE_THEME_INPUT_MAX,
  PULSE_THEME_MIN_CHALLENGES,
  PULSE_WAITING_CHALLENGE_STATUSES,
  PULSE_WAITING_SOLUTION_STATUSES,
  PULSE_WAITING_STORED,
  buildPulsePairsPrompt,
  buildPulseThemesPrompt,
  filterPulseBrief,
  processPulsePairs,
  processPulseThemes,
  pulseCitedIds,
  pulseDismissKey,
  pulseHasEntries,
  pulseLink,
  pulseReadyEmailText,
  pulseReadyMessage,
  pulseRunFor,
  pulseWeekBounds,
  scrubPulseBrief,
  type PulseChallengeFacts,
  type PulsePair,
  type PulsePairCandidate,
  type PulsePromptChallenge,
  type PulseSectionStatus,
  type PulseSolutionFacts,
  type PulseStoredBrief,
  type PulseTheme,
  type PulseWaitingRow,
} from "./namespace-pulse.js";
import { resolveRoleSets } from "./role-resolution-db.js";

const DAY_MS = 86_400_000;

async function readFlag(db: DbClient, key: string): Promise<boolean> {
  const { rows } = await db.query<{ value: unknown }>(`select value from platform_settings where key = $1`, [key]);
  return rows[0]?.value === true;
}

/** §49.2: the pulse is effective while its switch is on and the AI is available for it. */
export async function pulseEffective(db: DbClient, ai: Pick<AiClient, "available">): Promise<boolean> {
  return (await readFlag(db, PULSE_SWITCH_KEY)) && (await ai.available(PULSE_FEATURE));
}

// ── Inputs (§49.3) ───────────────────────────────────────────────────────────────────────

/** Section 1: the namespace's items waiting on a reviewer, longest first, ties by number. */
export async function gatherPulseWaiting(db: DbClient, namespaceId: string): Promise<PulseWaitingRow[]> {
  const { rows } = await db.query<{ type: "challenge" | "solution"; id: string; status: string; since: Date; number: string }>(
    `select * from (
       select 'challenge' as type, c.id::text, c.status, c.status_changed_at as since, c.number::text as number
         from challenges c
        where c.namespace_id = $1 and c.status = any($2::text[]) and c.trashed_at is null
       union all
       select 'solution' as type, s.id::text, s.status, s.status_changed_at as since, s.number::text as number
         from solutions s
         join challenges c on c.id = s.challenge_id
        where c.namespace_id = $1 and s.status = any($3::text[]) and s.trashed_at is null and c.trashed_at is null
     ) w
     order by since asc, number::bigint asc, type asc
     limit ${PULSE_WAITING_STORED}`,
    [namespaceId, PULSE_WAITING_CHALLENGE_STATUSES, PULSE_WAITING_SOLUTION_STATUSES],
  );
  return rows.map((r) => ({ type: r.type, id: r.id, statusAtGeneration: r.status, statusChangedAt: new Date(r.since).toISOString() }));
}

export interface PulseThemeInput extends PulsePromptChallenge {
  id: string;
  createdAt: Date;
}

/** Section 2's input: the 28 days before `windowEnd`, at most the 100 newest; restricted ones only
 *  while `restrictedOk`. */
export async function gatherPulseThemeInputs(db: DbClient, namespaceId: string, windowEnd: Date, restrictedOk: boolean): Promise<PulseThemeInput[]> {
  const windowStart = new Date(windowEnd.getTime() - PULSE_THEME_INPUT_DAYS * DAY_MS);
  const { rows } = await db.query<{ id: string; number: string; title: string; excerpt: string; created_at: Date; restricted: boolean }>(
    `select c.id::text, c.number::text, c.title, left(c.description, ${PULSE_EXCERPT_MAX}) as excerpt, c.created_at,
            c.visibility <> 'org' as restricted
       from challenges c
      where c.namespace_id = $1 and c.created_at >= $2 and c.created_at < $3
        and c.status <> all($4::text[]) and c.trashed_at is null
        ${restrictedOk ? "" : "and c.visibility = 'org'"}
      order by c.created_at desc, c.number desc
      limit ${PULSE_THEME_INPUT_MAX}`,
    [namespaceId, windowStart, windowEnd, PULSE_THEME_EXCLUDED_STATUSES],
  );
  return rows.map((r) => ({ id: r.id, number: Number(r.number), title: r.title, excerpt: r.excerpt ?? "", createdAt: new Date(r.created_at), restricted: r.restricted }));
}

/** §6.1's query terms: distinct stems, title first, capped — and the minimum shared-term rule. */
const PAIR_MAX_TERMS = 48;
const PAIR_MIN_SHARED_TERMS = 2;

/**
 * Section 3's candidates: each open subject of the namespace against its top 3 §6.1 matches among
 * the same namespace's challenges and the org-visible ones elsewhere past triage — never rejected,
 * withdrawn, duplicate or trashed, never an already linked or dismissed pair. The 40 highest-ranked
 * distinct pairs. Restricted challenges only while `restrictedOk`.
 */
export async function gatherPulsePairCandidates(db: DbClient, namespaceId: string, restrictedOk: boolean): Promise<PulsePairCandidate[]> {
  const restricted = restrictedOk ? "" : "and %s.visibility = 'org'";
  const { rows } = await db.query<{
    a_id: string;
    a_number: string;
    a_title: string;
    a_excerpt: string;
    b_id: string;
    b_number: string;
    b_title: string;
    b_excerpt: string;
    a_restricted: boolean;
    b_restricted: boolean;
    rank: number;
  }>(
    `with subjects as (
       select c.id, c.number, c.title, c.visibility, left(c.description, ${PULSE_EXCERPT_MAX}) as excerpt, t.terms,
              to_tsquery('simple', (select string_agg(quote_literal(x), ' | ') from unnest(t.terms) x)) as tsq
         from challenges c
         cross join lateral (
           select coalesce(array_agg(term order by ord, term), '{}') as terms from (
             select term, min(ord) as ord from (
               select l as term, 0 as ord from unnest(tsvector_to_array(to_tsvector('english', c.title))) l
               union all
               select l as term, 1 as ord from unnest(tsvector_to_array(to_tsvector('english', left(c.description, 2000)))) l
             ) u group by term order by min(ord), term limit ${PAIR_MAX_TERMS}
           ) d
         ) t
        where c.namespace_id = $1 and c.status = any($2::text[]) and c.trashed_at is null ${restricted.replace("%s", "c")}
     )
     select s.id::text as a_id, s.number::text as a_number, s.title as a_title, s.excerpt as a_excerpt, s.visibility <> 'org' as a_restricted,
            m.id::text as b_id, m.number::text as b_number, m.title as b_title, m.excerpt as b_excerpt, m.visibility <> 'org' as b_restricted, m.rank
       from subjects s
       cross join lateral (
         select o.id, o.number, o.title, o.visibility, left(o.description, ${PULSE_EXCERPT_MAX}) as excerpt, ts_rank(o.search_vector, s.tsq) as rank
           from challenges o
          where o.id <> s.id and o.search_vector @@ s.tsq and o.trashed_at is null
            and o.status <> all($3::text[])
            and (o.namespace_id = $1 or (o.visibility = 'org' and o.status <> 'awaiting_triage'))
            ${restricted.replace("%s", "o")}
            and o.duplicate_of_id is distinct from s.id
            and not exists (
              select 1 from pulse_dismissed_pairs d
               where d.challenge_low_id = least(s.id, o.id) and d.challenge_high_id = greatest(s.id, o.id))
            and (select count(*) from unnest(tsvector_to_array(o.search_vector)) l where l = any(s.terms))
                >= least(${PAIR_MIN_SHARED_TERMS}, cardinality(s.terms))
          order by rank desc, o.number asc
          limit ${PULSE_PAIR_MATCHES_PER_SUBJECT}
       ) m
      order by m.rank desc, s.number asc, m.number asc`,
    [namespaceId, PULSE_PAIR_SUBJECT_STATUSES, PULSE_PAIR_EXCLUDED_STATUSES],
  );
  const seen = new Set<string>();
  const out: PulsePairCandidate[] = [];
  for (const r of rows) {
    const key = pulseDismissKey(r.a_id, r.b_id);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      a: { id: r.a_id, number: Number(r.a_number), title: r.a_title, excerpt: r.a_excerpt ?? "", restricted: r.a_restricted },
      b: { id: r.b_id, number: Number(r.b_number), title: r.b_title, excerpt: r.b_excerpt ?? "", restricted: r.b_restricted },
    });
    if (out.length >= PULSE_PAIR_CANDIDATES_MAX) break;
  }
  return out;
}

// ── The AI sections ──────────────────────────────────────────────────────────────────────

type SectionOutcome<T> = { status: "ready" | "empty"; value: T[]; model: string | null } | { status: "pending"; disabled: boolean };

async function runThemes(ai: AiClient, inputs: readonly PulseThemeInput[], weekStart: Date, weekEnd: Date, userId: string | null): Promise<SectionOutcome<PulseTheme>> {
  if (inputs.length < PULSE_THEME_MIN_CHALLENGES) return { status: "empty", value: [], model: null };
  try {
    const prompt = buildPulseThemesPrompt(inputs);
    // Restricted inputs are present only while restricted content is allowed (the gather step).
    const result = await ai.complete({ feature: PULSE_FEATURE, userId, ...prompt, json: true, restrictedContent: inputs.some((c) => c.restricted) });
    const map = new Map(inputs.map((c) => [c.number, { id: c.id, newThisWeek: c.createdAt >= weekStart && c.createdAt < weekEnd }]));
    const themes = processPulseThemes(result.json, map);
    if (themes === null) return { status: "pending", disabled: false }; // an invalid answer is a failure (§49.6)
    return { status: themes.length > 0 ? "ready" : "empty", value: themes, model: result.model };
  } catch (err) {
    return { status: "pending", disabled: isAiError(err) && err.code === "ai_disabled" };
  }
}

async function runPairs(ai: AiClient, candidates: readonly PulsePairCandidate[], userId: string | null): Promise<SectionOutcome<PulsePair>> {
  if (candidates.length === 0) return { status: "empty", value: [], model: null };
  try {
    const prompt = buildPulsePairsPrompt(candidates);
    const restrictedContent = candidates.some((c) => c.a.restricted || c.b.restricted);
    const result = await ai.complete({ feature: PULSE_FEATURE, userId, ...prompt, json: true, restrictedContent });
    const pairs = processPulsePairs(result.json, candidates);
    if (pairs === null) return { status: "pending", disabled: false };
    return { status: pairs.length > 0 ? "ready" : "empty", value: pairs, model: result.model };
  } catch (err) {
    return { status: "pending", disabled: isAiError(err) && err.code === "ai_disabled" };
  }
}

// ── Building a brief (§49.6) ─────────────────────────────────────────────────────────────

export interface BuildPulseOptions {
  namespaceId: string;
  weekStart: string;
  now: Date;
  /** The admin who asked (Regenerate); null for the Monday run. */
  userId: string | null;
  /** Regenerate: rebuild the existing row in place. */
  replace: boolean;
}

export type BuildPulseResult = { status: "written"; briefId: string; published: boolean } | { status: "nothing" } | { status: "exists" };

/**
 * Builds one namespace's brief for a week. The Monday run skips a namespace already holding that
 * week's brief (`exists`) and writes nothing for one with nothing to say (`nothing`). A section whose
 * call fails stays `pending` and is retried by the back-fill. Published once it has an entry.
 */
export async function buildPulseBrief(db: DbClient, ai: AiClient, opts: BuildPulseOptions): Promise<BuildPulseResult> {
  const existing = await db.query<{ id: string }>(`select id from pulse_briefs where namespace_id = $1 and week_start = $2`, [opts.namespaceId, opts.weekStart]);
  if (existing.rows[0] && !opts.replace) return { status: "exists" };

  const restrictedOk = await readFlag(db, AI_SETTING_KEYS.restrictedContent);
  const { start, end } = pulseWeekBounds(opts.weekStart);
  // The Monday run reads the week just ended; a Regenerate reads "now" under the same rules.
  const windowEnd = opts.replace ? opts.now : end;
  const waiting = await gatherPulseWaiting(db, opts.namespaceId);
  const themeInputs = await gatherPulseThemeInputs(db, opts.namespaceId, windowEnd, restrictedOk);
  const candidates = await gatherPulsePairCandidates(db, opts.namespaceId, restrictedOk);
  if (!opts.replace && waiting.length === 0 && themeInputs.length < PULSE_THEME_MIN_CHALLENGES && candidates.length === 0) return { status: "nothing" };

  const themes = await runThemes(ai, themeInputs, start, end, opts.userId);
  const pairs = await runPairs(ai, candidates, opts.userId);
  return writeBrief(db, opts, existing.rows[0]?.id ?? null, waiting, themes, pairs);
}

async function writeBrief(
  db: DbClient,
  opts: BuildPulseOptions,
  existingId: string | null,
  waiting: PulseWaitingRow[],
  themes: SectionOutcome<PulseTheme>,
  pairs: SectionOutcome<PulsePair>,
): Promise<BuildPulseResult> {
  const pending = themes.status === "pending" || pairs.status === "pending";
  const disabled = (themes.status === "pending" && themes.disabled) || (pairs.status === "pending" && pairs.disabled);
  const themesStatus: PulseSectionStatus = themes.status === "pending" && disabled ? "failed" : themes.status;
  const pairsStatus: PulseSectionStatus = pairs.status === "pending" && disabled ? "failed" : pairs.status;
  const themesValue = themes.status === "pending" ? null : themes.value;
  const pairsValue = pairs.status === "pending" ? null : pairs.value;
  const model = (themes.status !== "pending" && themes.model) || (pairs.status !== "pending" && pairs.model) || null;
  const hasEntries = waiting.length > 0 || (themesValue?.length ?? 0) > 0 || (pairsValue?.length ?? 0) > 0;
  const nextAttempt = pending && !disabled ? new Date(opts.now.getTime() + PULSE_BACKFILL_INTERVAL_MINUTES * 60_000) : null;

  if (!hasEntries && !(pending && !disabled) && !opts.replace) return { status: "nothing" };

  const params = [
    JSON.stringify(waiting),
    themesValue === null ? null : JSON.stringify(themesValue),
    pairsValue === null ? null : JSON.stringify(pairsValue),
    themesStatus,
    pairsStatus,
    nextAttempt,
    model,
    hasEntries,
    opts.now,
  ];
  if (existingId) {
    await db.query(
      `update pulse_briefs
          set waiting = $1::jsonb, themes = $2::jsonb, pairs = $3::jsonb, themes_status = $4, pairs_status = $5,
              ai_attempts = 1, ai_next_attempt_at = $6, model = $7, generated_at = $9,
              published_at = case when $8 then coalesce(published_at, $9) else published_at end,
              regenerated_by = $10
        where id = $11`,
      [...params, opts.userId, existingId],
    );
    return { status: "written", briefId: existingId, published: hasEntries };
  }
  const { rows } = await db.query<{ id: string }>(
    `insert into pulse_briefs (namespace_id, week_start, waiting, themes, pairs, themes_status, pairs_status, ai_attempts,
                               ai_next_attempt_at, model, published_at, generated_at)
     values ($10, $11, $1::jsonb, $2::jsonb, $3::jsonb, $4, $5, 1, $6, $7, case when $8 then $9::timestamptz end, $9)
     on conflict (namespace_id, week_start) do nothing
     returning id`,
    [...params, opts.namespaceId, opts.weekStart],
  );
  if (!rows[0]) return { status: "exists" };
  return { status: "written", briefId: rows[0].id, published: hasEntries };
}

/**
 * §49.6 back-fill: every brief with a section still `pending` whose retry is due. Each attempt reads
 * the inputs as they are now. After the 24th attempt the pending sections are marked failed; an
 * unpublished brief left with no entry is deleted. Returns the number of briefs attempted.
 */
export async function backfillPulseBriefs(db: DbClient, ai: AiClient, now: Date): Promise<number> {
  const { rows } = await db.query<{
    id: string;
    namespace_id: string;
    week_start: string;
    waiting: PulseWaitingRow[];
    themes: PulseTheme[] | null;
    pairs: PulsePair[] | null;
    themes_status: PulseSectionStatus;
    pairs_status: PulseSectionStatus;
    ai_attempts: number;
    published_at: Date | null;
  }>(
    `select id, namespace_id, to_char(week_start, 'YYYY-MM-DD') as week_start, waiting, themes, pairs, themes_status, pairs_status,
            ai_attempts, published_at
       from pulse_briefs
      where ai_next_attempt_at is not null and ai_next_attempt_at <= $1
      order by ai_next_attempt_at
      limit 50`,
    [now],
  );
  if (rows.length === 0) return 0;
  const restrictedOk = await readFlag(db, AI_SETTING_KEYS.restrictedContent);
  for (const b of rows) {
    const { start, end } = pulseWeekBounds(b.week_start);
    let themesStatus = b.themes_status;
    let pairsStatus = b.pairs_status;
    let themes = b.themes;
    let pairs = b.pairs;
    let model: string | null = null;
    let disabled = false;
    if (themesStatus === "pending") {
      const out = await runThemes(ai, await gatherPulseThemeInputs(db, b.namespace_id, end, restrictedOk), start, end, null);
      if (out.status === "pending") disabled = disabled || out.disabled;
      else {
        themesStatus = out.status;
        themes = out.value;
        model = out.model;
      }
    }
    if (pairsStatus === "pending") {
      const out = await runPairs(ai, await gatherPulsePairCandidates(db, b.namespace_id, restrictedOk), null);
      if (out.status === "pending") disabled = disabled || out.disabled;
      else {
        pairsStatus = out.status;
        pairs = out.value;
        model = model ?? out.model;
      }
    }
    const attempts = b.ai_attempts + 1;
    const stillPending = themesStatus === "pending" || pairsStatus === "pending";
    const giveUp = stillPending && (disabled || attempts >= PULSE_BACKFILL_MAX_ATTEMPTS);
    if (giveUp) {
      if (themesStatus === "pending") themesStatus = "failed";
      if (pairsStatus === "pending") pairsStatus = "failed";
    }
    const hasEntries = b.waiting.length > 0 || (themes?.length ?? 0) > 0 || (pairs?.length ?? 0) > 0;
    if (!b.published_at && !hasEntries && (giveUp || !stillPending)) {
      await db.query(`delete from pulse_briefs where id = $1`, [b.id]);
      continue;
    }
    await db.query(
      `update pulse_briefs
          set themes = $2::jsonb, pairs = $3::jsonb, themes_status = $4, pairs_status = $5, ai_attempts = $6,
              ai_next_attempt_at = $7, model = coalesce($8, model),
              published_at = case when $9 then coalesce(published_at, $10) else published_at end
        where id = $1`,
      [
        b.id,
        themes === null ? null : JSON.stringify(themes),
        pairs === null ? null : JSON.stringify(pairs),
        themesStatus,
        pairsStatus,
        attempts,
        stillPending && !giveUp ? new Date(now.getTime() + PULSE_BACKFILL_INTERVAL_MINUTES * 60_000) : null,
        model,
        hasEntries,
        now,
      ],
    );
  }
  return rows.length;
}

/** The pulse ceasing to be effective stops the back-fill (§49.6): pending sections become failed. */
export async function stopPulseBackfill(db: DbClient): Promise<void> {
  await db.query(
    `update pulse_briefs
        set themes_status = case when themes_status = 'pending' then 'failed' else themes_status end,
            pairs_status  = case when pairs_status  = 'pending' then 'failed' else pairs_status end,
            ai_next_attempt_at = null
      where ai_next_attempt_at is not null`,
  );
  await db.query(
    `delete from pulse_briefs
      where published_at is null and jsonb_array_length(waiting) = 0
        and coalesce(jsonb_array_length(themes), 0) = 0 and coalesce(jsonb_array_length(pairs), 0) = 0
        and themes_status <> 'pending' and pairs_status <> 'pending'`,
  );
}

// ── The Monday run (§49.6) ───────────────────────────────────────────────────────────────

export interface PulseRunSummary {
  weekStart: string;
  ran: boolean;
  written: number;
  notified: number;
}

/**
 * Runs the most recent Monday slot when it has not run yet: every namespace, one at a time, then
 * event 34 once. The finished week is recorded under PULSE_LAST_RUN_KEY, so a restart never runs it
 * twice; a namespace already holding the week's brief is skipped, so an interrupted run resumes.
 */
export async function runPulseWeek(db: DbClient, ai: AiClient, now: Date, bootstrapAdminGroup: string | null): Promise<PulseRunSummary> {
  const { weekStart } = pulseRunFor(now);
  const { rows: done } = await db.query<{ value: unknown }>(`select value from platform_settings where key = $1`, [PULSE_LAST_RUN_KEY]);
  if (done[0]?.value === weekStart) return { weekStart, ran: false, written: 0, notified: 0 };
  if (!(await pulseEffective(db, ai))) return { weekStart, ran: false, written: 0, notified: 0 };

  const { rows: namespaces } = await db.query<{ id: string }>(`select id::text from namespaces order by display_name, id`);
  let written = 0;
  for (const ns of namespaces) {
    const r = await buildPulseBrief(db, ai, { namespaceId: ns.id, weekStart, now, userId: null, replace: false });
    if (r.status === "written") written++;
  }
  const notified = await notifyPulseReady(db, weekStart, bootstrapAdminGroup);
  await db.query(
    `insert into platform_settings (key, value, updated_at) values ($1, $2::jsonb, now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [PULSE_LAST_RUN_KEY, JSON.stringify(weekStart)],
  );
  return { weekStart, ran: true, written, notified };
}

// ── Reading (§49.5, §49.8) ───────────────────────────────────────────────────────────────

interface BriefRow {
  id: string;
  namespace_id: string;
  week_start: string;
  generated_at: Date;
  waiting: PulseWaitingRow[];
  themes: PulseTheme[] | null;
  pairs: PulsePair[] | null;
  themes_status: PulseSectionStatus;
  pairs_status: PulseSectionStatus;
  regenerations_on: string | null;
  regenerations: number;
  model: string | null;
}

export interface StoredPulseBrief extends PulseStoredBrief {
  id: string;
  regenerationsOn: string | null;
  regenerations: number;
  model: string | null;
}

function briefColumns(t: string): string {
  return `${t}.id::text, ${t}.namespace_id::text, to_char(${t}.week_start, 'YYYY-MM-DD') as week_start, ${t}.generated_at, ${t}.waiting,
  ${t}.themes, ${t}.pairs, ${t}.themes_status, ${t}.pairs_status, to_char(${t}.regenerations_on, 'YYYY-MM-DD') as regenerations_on,
  ${t}.regenerations, ${t}.model`;
}

function toStored(r: BriefRow): StoredPulseBrief {
  return {
    id: r.id,
    namespaceId: r.namespace_id,
    weekStart: r.week_start,
    generatedAt: new Date(r.generated_at).toISOString(),
    waiting: r.waiting ?? [],
    themes: r.themes,
    pairs: r.pairs,
    themesStatus: r.themes_status,
    pairsStatus: r.pairs_status,
    regenerationsOn: r.regenerations_on,
    regenerations: r.regenerations,
    model: r.model,
  };
}

/** The published briefs' weeks per namespace, newest first — for the pickers. */
export async function listPulseWeeks(db: DbClient, namespaceIds: readonly string[] | null): Promise<{ id: string; name: string; weeks: string[] }[]> {
  const { rows } = await db.query<{ id: string; name: string; weeks: string[] }>(
    `select n.id::text, n.display_name as name,
            array_agg(to_char(b.week_start, 'YYYY-MM-DD') order by b.week_start desc) as weeks
       from pulse_briefs b
       join namespaces n on n.id = b.namespace_id
      where b.published_at is not null ${namespaceIds === null ? "" : "and b.namespace_id = any($1::uuid[])"}
      group by n.id, n.display_name
      order by n.display_name, n.id`,
    namespaceIds === null ? [] : [namespaceIds],
  );
  return rows;
}

/** One published brief; the newest when `weekStart` is null. */
export async function readPulseBrief(db: DbClient, namespaceId: string, weekStart: string | null): Promise<StoredPulseBrief | null> {
  const { rows } = await db.query<BriefRow>(
    `select ${briefColumns("b")} from pulse_briefs b
      where namespace_id = $1 and published_at is not null ${weekStart ? "and week_start = $2" : ""}
      order by week_start desc limit 1`,
    weekStart ? [namespaceId, weekStart] : [namespaceId],
  );
  return rows[0] ? toStored(rows[0]) : null;
}

/** The facts the per-reader filter needs about every challenge and solution the briefs cite. */
export async function loadPulseFacts(
  db: DbClient,
  challengeIds: readonly string[],
  solutionIds: readonly string[],
): Promise<{ challenges: Map<string, PulseChallengeFacts>; solutions: Map<string, PulseSolutionFacts> }> {
  const solutions = new Map<string, PulseSolutionFacts>();
  const parentIds = new Set(challengeIds);
  if (solutionIds.length > 0) {
    const { rows } = await db.query<{ id: string; number: string; challenge_id: string; status: SolutionStatus; author_ids: string[]; trashed: boolean }>(
      `select s.id::text, s.number::text, s.challenge_id::text, s.status, s.trashed_at is not null as trashed,
              coalesce((select array_agg(sa.user_id::text) from solution_authors sa where sa.solution_id = s.id), '{}') as author_ids
         from solutions s where s.id = any($1::uuid[])`,
      [[...solutionIds]],
    );
    for (const r of rows) {
      solutions.set(r.id, { id: r.id, number: r.number, challengeId: r.challenge_id, status: r.status, authorIds: r.author_ids, trashed: r.trashed });
      parentIds.add(r.challenge_id);
    }
  }
  const challenges = new Map<string, PulseChallengeFacts>();
  if (parentIds.size > 0) {
    const { rows } = await db.query<{
      id: string;
      number: string;
      title: string;
      status: ChallengeStatus;
      visibility: ChallengeVisibility;
      namespace_id: string;
      namespace_name: string;
      assignee_id: string | null;
      assignee_name: string | null;
      author_ids: string[];
      trashed: boolean;
      duplicate_of_id: string | null;
    }>(
      `select c.id::text, c.number::text, c.title, c.status, c.visibility, c.namespace_id::text, n.display_name as namespace_name,
              c.assignee_id::text, a.display_name as assignee_name, c.trashed_at is not null as trashed, c.duplicate_of_id::text,
              coalesce((select array_agg(ca.user_id::text) from challenge_authors ca where ca.challenge_id = c.id), '{}') as author_ids
         from challenges c
         join namespaces n on n.id = c.namespace_id
         left join users a on a.id = c.assignee_id
        where c.id = any($1::uuid[])`,
      [[...parentIds]],
    );
    for (const r of rows) {
      challenges.set(r.id, {
        id: r.id,
        number: r.number,
        title: r.title,
        status: r.status,
        visibility: r.visibility,
        namespaceId: r.namespace_id,
        namespaceName: r.namespace_name,
        assigneeId: r.assignee_id,
        assignee: r.assignee_id && r.assignee_name ? { id: r.assignee_id, displayName: r.assignee_name } : null,
        authorIds: r.author_ids,
        trashed: r.trashed,
        duplicateOfId: r.duplicate_of_id,
      });
    }
  }
  return { challenges, solutions };
}

/** The dismissed pairs among the given challenges, as `low|high` keys. */
export async function loadPulseDismissals(db: DbClient, challengeIds: readonly string[]): Promise<Set<string>> {
  if (challengeIds.length === 0) return new Set();
  const { rows } = await db.query<{ low: string; high: string }>(
    `select challenge_low_id::text as low, challenge_high_id::text as high from pulse_dismissed_pairs
      where challenge_low_id = any($1::uuid[]) and challenge_high_id = any($1::uuid[])`,
    [[...challengeIds]],
  );
  return new Set(rows.map((r) => `${r.low}|${r.high}`));
}

// ── Event 34 (§49.7) ─────────────────────────────────────────────────────────────────────

/**
 * Writes event 34 for a week: every active, not-erased namespace admin or committee member of a
 * namespace with a published brief who would see at least one entry of it and has the preference
 * on — one combined row per person. Platform admins only through such a namespace role. Returns the
 * number of rows written.
 */
export async function notifyPulseReady(db: DbClient, weekStart: string, bootstrapAdminGroup: string | null): Promise<number> {
  const { rows: briefRows } = await db.query<BriefRow & { namespace_name: string }>(
    `select ${briefColumns("b")}, n.display_name as namespace_name
       from pulse_briefs b join namespaces n on n.id = b.namespace_id
      where b.week_start = $1 and b.published_at is not null
      order by n.display_name, n.id`,
    [weekStart],
  );
  if (briefRows.length === 0) return 0;
  const briefs = briefRows.map((r) => ({ stored: toStored(r), name: r.namespace_name }));

  const { rows: holders } = await db.query<{ user_id: string; namespace_id: string }>(
    `select distinct gm.user_id::text, rm.namespace_id::text
       from group_members gm
       join groups g on g.id = gm.group_id
       join role_mappings rm on rm.group_external_id = g.external_id
       join users u on u.id = gm.user_id and u.active and u.scrubbed_at is null and u.notify_pulse
      where rm.role in ('namespace_admin', 'committee') and rm.namespace_id = any($1::uuid[])`,
    [briefs.map((b) => b.stored.namespaceId)],
  );
  if (holders.length === 0) return 0;
  const byUser = new Map<string, Set<string>>();
  for (const h of holders) {
    let set = byUser.get(h.user_id);
    if (!set) byUser.set(h.user_id, (set = new Set()));
    set.add(h.namespace_id);
  }

  const cited = { challengeIds: new Set<string>(), solutionIds: new Set<string>() };
  for (const b of briefs) {
    const ids = pulseCitedIds(b.stored);
    ids.challengeIds.forEach((id) => cited.challengeIds.add(id));
    ids.solutionIds.forEach((id) => cited.solutionIds.add(id));
  }
  const facts = await loadPulseFacts(db, [...cited.challengeIds], [...cited.solutionIds]);
  const dismissed = await loadPulseDismissals(db, [...facts.challenges.keys()]);
  const roles = await resolveRoleSets(db, [...byUser.keys()], bootstrapAdminGroup);

  let written = 0;
  for (const [userId, nsIds] of byUser) {
    const r = roles.get(userId);
    if (!r) continue;
    const names: string[] = [];
    let firstId: string | null = null;
    for (const b of briefs) {
      if (!nsIds.has(b.stored.namespaceId)) continue;
      const view = filterPulseBrief({ brief: b.stored, ...facts, dismissed, viewer: { userId, roles: r } });
      if (!pulseHasEntries(view)) continue;
      names.push(b.name);
      firstId = firstId ?? b.stored.namespaceId;
    }
    if (names.length === 0 || !firstId) continue;
    const payload = {
      message: pulseReadyMessage(names),
      link: pulseLink(firstId),
      subject: PULSE_READY_SUBJECT,
      emailText: pulseReadyEmailText(names),
      weekStart,
      namespaces: names,
    };
    const { rows } = await db.query<{ id: string }>(`insert into notifications (user_id, type, payload) values ($1, $2, $3::jsonb) returning id`, [
      userId,
      PULSE_NOTIFICATION_TYPE,
      JSON.stringify(payload),
    ]);
    await db.query(`insert into notification_outbox (user_id, type, payload) values ($1, $2, $3::jsonb)`, [
      userId,
      PULSE_NOTIFICATION_TYPE,
      JSON.stringify({ ...payload, notificationId: rows[0]!.id }),
    ]);
    written++;
  }
  return written;
}

// ── Lifecycle (§49.8) ────────────────────────────────────────────────────────────────────

/** §10.3: removes deleted challenges and solutions from every stored brief, and their dismissals. */
export async function scrubPulseForDeletion(db: DbClient, challengeIds: readonly string[], solutionIds: readonly string[]): Promise<number> {
  if (challengeIds.length === 0 && solutionIds.length === 0) return 0;
  await db.query(`delete from pulse_dismissed_pairs where challenge_low_id = any($1::uuid[]) or challenge_high_id = any($1::uuid[])`, [[...challengeIds]]);
  const patterns = [...challengeIds, ...solutionIds].map((id) => `%${id}%`);
  const { rows } = await db.query<{ id: string; waiting: PulseWaitingRow[]; themes: PulseTheme[] | null; pairs: PulsePair[] | null }>(
    `select id::text, waiting, themes, pairs from pulse_briefs
      where (waiting::text || coalesce(themes::text, '') || coalesce(pairs::text, '')) like any($1::text[])
      for update`,
    [patterns],
  );
  const cSet = new Set(challengeIds);
  const sSet = new Set(solutionIds);
  let changed = 0;
  for (const r of rows) {
    const next = scrubPulseBrief({ waiting: r.waiting ?? [], themes: r.themes, pairs: r.pairs }, cSet, sSet);
    if (!next) continue;
    await db.query(`update pulse_briefs set waiting = $2::jsonb, themes = $3::jsonb, pairs = $4::jsonb where id = $1`, [
      r.id,
      JSON.stringify(next.waiting),
      next.themes === null ? null : JSON.stringify(next.themes),
      next.pairs === null ? null : JSON.stringify(next.pairs),
    ]);
    changed++;
  }
  return changed;
}

/** Retention: each namespace keeps its 12 newest briefs. */
export async function prunePulseBriefs(db: DbClient, keep: number = PULSE_BRIEFS_KEPT): Promise<number> {
  const { rowCount } = await db.query(
    `delete from pulse_briefs b using (
       select id, row_number() over (partition by namespace_id order by week_start desc) as rn from pulse_briefs
     ) r
     where b.id = r.id and r.rn > $1`,
    [keep],
  );
  return rowCount ?? 0;
}

// ── Not a duplicate, Regenerate's counter (§49.5) ────────────────────────────────────────

/** Whether the pair appears in any published brief of the namespace (the 422 check). */
export async function pulsePairInBrief(db: DbClient, namespaceIds: readonly string[], a: string, b: string): Promise<boolean> {
  const { rows } = await db.query<{ pairs: PulsePair[] | null }>(
    `select pairs from pulse_briefs where namespace_id = any($1::uuid[]) and published_at is not null and pairs is not null`,
    [[...namespaceIds]],
  );
  const key = pulseDismissKey(a, b);
  return rows.some((r) => (r.pairs ?? []).some((p) => pulseDismissKey(p.challengeIds[0], p.challengeIds[1]) === key));
}

/** Records a dismissal; false when it already existed (the call stays idempotent). */
export async function dismissPulsePair(db: DbClient, a: string, b: string, userId: string): Promise<boolean> {
  const [low, high] = a < b ? [a, b] : [b, a];
  const { rowCount } = await db.query(
    `insert into pulse_dismissed_pairs (challenge_low_id, challenge_high_id, dismissed_by) values ($1, $2, $3) on conflict do nothing`,
    [low, high, userId],
  );
  return (rowCount ?? 0) > 0;
}

/** Takes one of the day's regenerations for a brief; false at the cap. Atomic. */
export async function claimPulseRegeneration(db: DbClient, briefId: string, now: Date, perDay: number): Promise<boolean> {
  const today = now.toISOString().slice(0, 10);
  const { rowCount } = await db.query(
    `update pulse_briefs
        set regenerations = case when regenerations_on = $2::date then regenerations + 1 else 1 end,
            regenerations_on = $2::date
      where id = $1 and (regenerations_on is distinct from $2::date or regenerations < $3)`,
    [briefId, today, perDay],
  );
  return (rowCount ?? 0) > 0;
}
