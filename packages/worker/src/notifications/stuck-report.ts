// The weekly stuck-items e-mail (INNOBOX_SPEC.md §49.6, §12.1 event 34). Two halves, both run by the
// leader in the notification loop after the digest job:
//
//  - the JOB: while the platform switch is on and the watermark is earlier than the latest Monday
//    06:00 UTC slot, it writes one outbox row per candidate — the slot and nothing about any item —
//    and advances the watermark, in one transaction, so a restart can never send a second e-mail for
//    the same Monday. With no e-mail transport it writes nothing and still advances.
//  - the SEND: a report row (weekly or a platform admin's preview) is never rendered from stored
//    facts. Its list is built when it is sent, from the recipient's roles and the items' state at
//    that moment (invariant 2) — an empty list closes the row without an e-mail and is not a failure.
//
// The per-event sweep never picks a report row up (dispatch.ts excludes the type); this one does,
// through the same transport, wrapper and retry policy.
import type { Pool, PoolClient } from "pg";
import {
  STUCK_REPORT_ENABLED_KEY,
  STUCK_REPORT_LAST_SLOT_KEY,
  STUCK_REPORT_OUTBOX_TYPE,
  UPSERT_SETTING_SQL,
  getEmailAccount,
  getEmailWrapperHtml,
  getStatusTargets,
  getStuckReportLastSlot,
  insertStuckReportRows,
  renderStuckReport,
  reviewerOverTargetList,
  stuckReportSlotDue,
} from "@innobox/shared";
import { deliverEmail, emailRetryDelaySeconds, MARK_FAILED_SQL, MAX_EMAIL_ATTEMPTS, OUTBOX_DUE_SQL, renderEmailParts, type EmailTransportOptions } from "./dispatch.js";
import { resolveRoles } from "./digest.js";

function log(level: "info" | "warn" | "error", msg: string, extra?: Record<string, unknown>): void {
  console.log(JSON.stringify({ level, msg, ...extra }));
}

/** §12.1: some transport can deliver — the SMTP fallback, or Graph with a connected mailbox whose
 *  refresh is healthy and a saved wrapper (the worker twin of the settings card's status pill). */
export async function emailTransportReady(pool: Pool, opts: Pick<EmailTransportOptions, "graphEnv" | "smtpEnv">): Promise<boolean> {
  if (opts.smtpEnv) return true;
  if (!opts.graphEnv) return false;
  const [account, wrapper] = await Promise.all([getEmailAccount(pool), getEmailWrapperHtml(pool)]);
  return Boolean(account && !account.lastRefreshError && wrapper);
}

export interface StuckReportJobResult {
  /** The slot handled on this pass, or null when nothing was owed. */
  slot: string | null;
  rows: number;
  transport: boolean;
}

/** The weekly job (§49.6). Idempotent per slot: the watermark is read and advanced under a lock, in
 *  the same transaction as the rows. */
export async function runStuckReportJob(
  pool: Pool,
  opts: { transportAvailable: boolean; bootstrapAdminGroup: string | undefined; now?: Date },
): Promise<StuckReportJobResult> {
  const now = opts.now ?? new Date();
  const nothing: StuckReportJobResult = { slot: null, rows: 0, transport: opts.transportAvailable };
  // A cheap read first: most passes owe nothing.
  const { rows: enabled } = await pool.query<{ value: unknown }>(`select value from platform_settings where key = $1`, [STUCK_REPORT_ENABLED_KEY]);
  if (enabled[0]?.value !== true) return nothing;
  if (stuckReportSlotDue(await getStuckReportLastSlot(pool), now) === null) return nothing;

  const client: PoolClient = await pool.connect();
  try {
    await client.query("begin");
    await client.query(`select pg_advisory_xact_lock(hashtext('innobox.stuck_report'))`);
    // Re-read under the lock: the switch may have flipped, or another pass may have handled the slot.
    const { rows: still } = await client.query<{ value: unknown }>(`select value from platform_settings where key = $1`, [STUCK_REPORT_ENABLED_KEY]);
    const slot = still[0]?.value === true ? stuckReportSlotDue(await getStuckReportLastSlot(client), now) : null;
    if (!slot) {
      await client.query("rollback");
      return nothing;
    }
    const rows = opts.transportAvailable ? await insertStuckReportRows(client, slot, opts.bootstrapAdminGroup) : 0;
    await client.query(UPSERT_SETTING_SQL, [STUCK_REPORT_LAST_SLOT_KEY, JSON.stringify(slot.toISOString()), null]);
    await client.query("commit");
    // §49.10: one structured line per slot — counts only, no names.
    log("info", "stuck-items report", { slot: slot.toISOString(), rows, transport: opts.transportAvailable });
    return { slot: slot.toISOString(), rows, transport: opts.transportAvailable };
  } catch (err) {
    await client.query("rollback").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export interface StuckReportSendSummary {
  sent: number;
  /** Rows closed without an e-mail: an empty list, or a recipient who opted out or is gone. */
  closed: number;
  failed: number;
}

interface ReportRow {
  id: string;
  user_id: string;
  payload: { slot?: string; preview?: boolean };
  attempts: number;
  email: string | null;
  email_notifications_enabled: boolean | null;
  active: boolean | null;
}

const MARK_SENT_SQL = `update notification_outbox set status = 'sent', sent_at = now() where id = $1`;

/** Sends the due report rows, each from the recipient's list as it stands now. */
export async function runStuckReportSweep(pool: Pool, opts: EmailTransportOptions & { bootstrapAdminGroup: string | undefined; batchSize?: number; now?: Date }): Promise<StuckReportSendSummary> {
  const summary: StuckReportSendSummary = { sent: 0, closed: 0, failed: 0 };
  const { rows } = await pool.query<ReportRow>(
    `select o.id, o.user_id, o.payload, o.attempts, u.email, u.email_notifications_enabled,
            (u.active and u.scrubbed_at is null) as active
       from notification_outbox o
       left join users u on u.id = o.user_id
      where o.type = $3 and o.digest_due_at is null and ${OUTBOX_DUE_SQL}
      order by o.created_at limit $1`,
    [opts.batchSize ?? 50, MAX_EMAIL_ATTEMPTS, STUCK_REPORT_OUTBOX_TYPE],
  );
  if (rows.length === 0) return summary;
  const wrapper = opts.graphEnv ? await getEmailWrapperHtml(pool) : null;
  const targets = await getStatusTargets(pool);

  for (const row of rows) {
    try {
      // §12.1: deactivated, erased or e-mail off since the row was written — dropped, as for any e-mail.
      if (!row.email || !row.email_notifications_enabled || !row.active) {
        await pool.query(MARK_SENT_SQL, [row.id]);
        summary.closed += 1;
        continue;
      }
      const roles = await resolveRoles(pool, row.user_id, opts.bootstrapAdminGroup);
      const viewer = { userId: row.user_id, roles };
      const now = opts.now ?? new Date();
      const items = await reviewerOverTargetList(pool, viewer, targets, now);
      const isAdmin = roles.isPlatformAdmin || roles.grants.some((g) => g.role === "namespace_admin");
      const mail = renderStuckReport(items, { recipientId: row.user_id, isAdmin, preview: row.payload?.preview === true, baseUrl: opts.baseUrl });
      if (!mail) {
        // Nothing over target for this reviewer right now: no e-mail, and no retry.
        await pool.query(MARK_SENT_SQL, [row.id]);
        summary.closed += 1;
        continue;
      }
      const parts = renderEmailParts(mail.text, wrapper, opts.baseUrl);
      const outcome = await deliverEmail(pool, opts, wrapper, { to: row.email, subject: mail.subject.slice(0, 200), ...parts });
      if (outcome.delivered) {
        await pool.query(MARK_SENT_SQL, [row.id]);
        summary.sent += 1;
      } else {
        await pool.query(MARK_FAILED_SQL, [
          row.id,
          outcome.lastError ?? "no transport configured",
          emailRetryDelaySeconds(row.attempts, outcome.rateLimited ? outcome.retryAfterSeconds : undefined),
        ]);
        summary.failed += 1;
        if (outcome.rateLimited) break;
      }
    } catch (err) {
      log("error", "stuck-items report row failed", { outboxId: row.id, error: String(err) });
      await pool.query(MARK_FAILED_SQL, [row.id, String((err as Error).message ?? err).slice(0, 500), emailRetryDelaySeconds(row.attempts)]).catch(() => {});
      summary.failed += 1;
    }
  }
  return summary;
}
