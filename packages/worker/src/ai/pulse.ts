// The namespace pulse's worker side (INNOBOX_SPEC.md §51.6): leader-only, a sweep every five
// minutes. While the pulse is effective it runs the most recent Monday 06:00 UTC slot once (a missed
// slot runs at the next sweep the same week — the run is recorded per week, so a restart never runs
// it twice), then event 39; and it back-fills the AI sections whose call failed, hourly, up to 24
// attempts. While the pulse is not effective nothing is generated and pending back-fill is stopped.
//
// Advisory (§22.7): this writes pulse_briefs and event 39 — never a status, an assignment or a
// visibility. Never throws out of a sweep.
import type { Pool } from "pg";
import { backfillPulseBriefs, pulseEffective, runPulseWeek, stopPulseBackfill } from "@innobox/shared";
import type { AiClient } from "@innobox/shared/ai";

export const PULSE_SWEEP_MS = 5 * 60_000;

function log(level: "info" | "error", msg: string, extra: Record<string, unknown> = {}): void {
  const line = JSON.stringify({ level, msg, ...extra });
  if (level === "error") console.error(line);
  else console.log(line);
}

export interface PulseSweepSummary {
  effective: boolean;
  ran: boolean;
  written: number;
  notified: number;
  backfilled: number;
}

export async function runPulseSweep(pool: Pool, ai: AiClient, now: Date, bootstrapAdminGroup: string | null): Promise<PulseSweepSummary> {
  if (!(await pulseEffective(pool, ai))) {
    await stopPulseBackfill(pool);
    return { effective: false, ran: false, written: 0, notified: 0, backfilled: 0 };
  }
  const run = await runPulseWeek(pool, ai, now, bootstrapAdminGroup);
  const backfilled = await backfillPulseBriefs(pool, ai, now);
  return { effective: true, ran: run.ran, written: run.written, notified: run.notified, backfilled };
}

export function startPulseSweeps(pool: Pool, ai: () => AiClient, bootstrapAdminGroup: () => string | null): () => void {
  let running = false;
  const sweep = async () => {
    if (running) return;
    running = true;
    try {
      const s = await runPulseSweep(pool, ai(), new Date(), bootstrapAdminGroup());
      if (s.ran || s.backfilled) log("info", "namespace pulse sweep", { ...s });
    } catch (err) {
      log("error", "namespace pulse sweep failed", { error: String(err) });
    } finally {
      running = false;
    }
  };
  void sweep();
  const timer = setInterval(sweep, PULSE_SWEEP_MS);
  return () => clearInterval(timer);
}
