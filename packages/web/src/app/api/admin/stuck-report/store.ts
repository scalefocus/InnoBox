// Data layer for POST /api/admin/stuck-report/preview (INNOBOX_SPEC.md §50.6): a platform admin
// queues their own stuck-items report, marked as a preview, whatever the platform switch and their
// own preference say. The dispatcher builds the list again when it sends, exactly as for the weekly
// e-mail. Not audited: it mails only the caller. Imports stay relative for the gated dbtest.
import type { Pool } from "pg";
import { STUCK_REPORT_OUTBOX_TYPE, getStatusTargets, reviewerOverTargetList, type ViewerContext } from "@innobox/shared";

export type PreviewResult = { status: "queued"; count: number } | { status: "empty" } | { status: "no_email_transport" } | { status: "email_off" };

export async function queueStuckReportPreview(pool: Pool, viewer: ViewerContext, opts: { transportAvailable: boolean; now?: Date }): Promise<PreviewResult> {
  if (!opts.transportAvailable) return { status: "no_email_transport" };
  const { rows } = await pool.query<{ on: boolean }>(`select email_notifications_enabled as on from users where id = $1`, [viewer.userId]);
  if (rows[0]?.on !== true) return { status: "email_off" };
  const items = await reviewerOverTargetList(pool, viewer, await getStatusTargets(pool), opts.now ?? new Date());
  if (items.length === 0) return { status: "empty" };
  await pool.query(`insert into notification_outbox (user_id, type, payload) values ($1, $2, '{"preview": true}'::jsonb)`, [viewer.userId, STUCK_REPORT_OUTBOX_TYPE]);
  return { status: "queued", count: items.length };
}
