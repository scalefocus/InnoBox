// The year in review announcement (INNOBOX_SPEC.md §49.8, §12.1 event 33): a daily, leader-only,
// pure-DB job. On every day of a year's announcement window (1 December to 31 January), at the first
// pass at or after 06:00 UTC, it tells every active, not-erased person who has not been told about
// that year and whose recap has something to show — judged by the same shared rule the page uses,
// under the same switches. Nothing is written while the feature is off or outside the window.
//
// Once per person per year: the marker is moved to the year by a guarded UPDATE in the transaction
// that writes the person's inbox and outbox rows, so a retried or overlapping run (another leader,
// a restart) tells nobody twice. One `year_in_review.announced` audit row per run that told anyone,
// actor the system, carrying a count only — never who (§49.10).
import type { Pool } from "pg";
import {
  announcementRunDay,
  announcingYear,
  appendAudit,
  getGamificationSettings,
  getYearInReviewEnabled,
  hasRecap,
  writeYearInReviewReady,
  type RecapSwitches,
} from "@innobox/shared";

/** The scheduler checks this often; the job itself runs at most once per UTC day. */
export const YEAR_IN_REVIEW_CHECK_MS = 15 * 60 * 1000;

const HYPE_ENABLED_KEY = "hype_enabled";

export interface AnnounceSummary {
  /** The year announced, or null when the window was closed or the feature off. */
  year: number | null;
  /** People told on this run. */
  people: number;
}

export interface AnnounceDeps {
  /** Test seam: the clock. */
  now?: () => Date;
}

/** One run: tells every eligible person now. The daily gate is the caller's (`createDailyAnnouncer`). */
export async function runYearInReviewAnnouncement(pool: Pool, deps: AnnounceDeps = {}): Promise<AnnounceSummary> {
  const now = (deps.now ?? (() => new Date()))();
  const year = announcingYear(now);
  if (year === null) return { year: null, people: 0 };
  if (!(await getYearInReviewEnabled(pool))) return { year: null, people: 0 };

  const [gamification, hype] = await Promise.all([
    getGamificationSettings(pool),
    pool.query<{ value: unknown }>(`select value from platform_settings where key = $1`, [HYPE_ENABLED_KEY]),
  ]);
  const switches: RecapSwitches = { gamification: gamification.enabled, hype: hype.rows[0]?.value === true };

  // Accounts created after the year are left out — the year is not one of theirs (§49.2).
  const { rows: candidates } = await pool.query<{ id: string }>(
    `select id from users
      where active and scrubbed_at is null
        and (year_in_review_announced is null or year_in_review_announced <> $1)
        and created_at < $2
      order by id`,
    [year, new Date(Date.UTC(year + 1, 0, 1))],
  );

  let people = 0;
  for (const { id } of candidates) {
    if (!(await hasRecap(pool, id, year, switches))) continue;
    const client = await pool.connect();
    try {
      await client.query("begin");
      const claimed = await client.query(
        `update users set year_in_review_announced = $2
          where id = $1 and active and scrubbed_at is null
            and (year_in_review_announced is null or year_in_review_announced <> $2)`,
        [id, year],
      );
      if (claimed.rowCount === 1) {
        await writeYearInReviewReady(client, id, year);
        people++;
      }
      await client.query("commit");
    } catch (err) {
      await client.query("rollback").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  if (people > 0) {
    await appendAudit(pool, {
      actorUserId: null,
      action: "year_in_review.announced",
      targetType: "platform_settings",
      targetId: "year_in_review_enabled",
      after: { year, people },
    });
  }
  return { year, people };
}

/**
 * The daily gate: the returned tick runs the announcement at the first call on each UTC day at or
 * after 06:00, and does nothing on every other call. A tick that fails is retried on the next call.
 */
export function createDailyAnnouncer(pool: Pool, deps: AnnounceDeps = {}): () => Promise<AnnounceSummary | null> {
  let lastDay: string | null = null;
  let running = false;
  return async () => {
    const day = announcementRunDay((deps.now ?? (() => new Date()))());
    if (day === null || day === lastDay || running) return null;
    running = true;
    try {
      const summary = await runYearInReviewAnnouncement(pool, deps);
      lastDay = day;
      return summary;
    } finally {
      running = false;
    }
  };
}
