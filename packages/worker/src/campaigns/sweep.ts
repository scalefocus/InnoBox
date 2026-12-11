// The campaign sweep (INNOBOX_SPEC.md §50.9): a leader-only, pure-database pass every 60 s that
// writes the three campaign notices nobody's action causes — event 35 (a campaign started), event
// 36 (it closes soon) and event 38 (it closed: see the results). No sweep ever changes a campaign's
// state; the state follows the dates (§50.2), and this job only tells people.
//
// Each notice goes out ONCE per campaign. The campaign's row is locked, the due notices are decided
// from its current dates, and their stamps (`launch_notified_at`, `closing_notified_at`,
// `results_notified_at`) are claimed by a conditional update — all in the transaction that writes
// the inbox and outbox rows — so two workers can never both send, and a campaign deleted or ended
// between the listing and its turn is judged as it is then.
//
// Recipients are resolved the only way roles ever are (invariant 1): SCIM-synced group membership
// and role_mappings, plus the bootstrap admin group while it is configured. The audience of an
// organization-wide campaign is every active user; of a namespace campaign, the namespace's members
// in any role, and the platform admins (who see every campaign). Nobody deactivated or erased gets
// anything (§12.1).
import type { Pool, PoolClient } from "pg";
import {
  CAMPAIGN_ANNOUNCEMENT_FOOTNOTE,
  CAMPAIGNS_PATH,
  campaignClosingMessage,
  campaignLaunchedMessage,
  campaignResultsMessage,
  campaignResultsSubject,
  campaignState,
  formatCampaignEndUtc,
  isClosingSoonDue,
  nextDigestSlot,
  type CampaignScope,
  type DigestCadence,
  type DigestFacts,
} from "@innobox/shared";

/** Every 60 s (§50.9). */
export const CAMPAIGN_SWEEP_INTERVAL_MS = 60_000;

export interface CampaignSweepSummary {
  /** Notices written (one per campaign and event), and the inbox rows they made. */
  launched: number;
  closing: number;
  results: number;
  rows: number;
  /** Stamps claimed without sending — a campaign first seen after it closed. */
  stampedOnly: number;
}

export interface CampaignSweepDeps {
  bootstrapAdminGroup?: string;
  /** Test seam: the clock the states are computed from. */
  now?: () => Date;
  /** Test seam: look at these campaigns only, so a live-DB suite never touches another's. */
  only?: readonly string[];
}

/** One campaign row as the sweep reads it. */
export interface SweepCampaign {
  id: string;
  scope: CampaignScope;
  namespace_id: string | null;
  namespace_slug: string | null;
  title: string;
  summary: string;
  starts_at: Date;
  ends_at: Date;
  created_by: string | null;
  ended_by: string | null;
  launch_notified_at: Date | null;
  closing_notified_at: Date | null;
  results_notified_at: Date | null;
}

export type CampaignEvent = "launched" | "closing" | "results";

/** What the sweep does with a campaign's three stamps at `now`: send the notice and stamp it,
 *  stamp it without sending, or leave it alone for a later pass. Pure. */
export interface CampaignNoticePlan {
  launched: "send" | "stamp" | null;
  closing: "send" | "stamp" | null;
  results: "send" | null;
}

export function planCampaignNotices(c: SweepCampaign, now: Date): CampaignNoticePlan {
  const run = { startsAt: c.starts_at, endsAt: c.ends_at };
  const state = campaignState(run, now);
  const plan: CampaignNoticePlan = { launched: null, closing: null, results: null };
  if (c.launch_notified_at === null) {
    // Event 35 at the first pass that finds it running; one that closed before the sweep saw it
    // running sends none — its stamp is claimed so it is never looked at again.
    if (state === "running") plan.launched = "send";
    else if (state === "closed") plan.launched = "stamp";
  }
  if (c.closing_notified_at === null) {
    // Event 36 once, at 72 h or less, for a run of 7 days or more; never after End now. A campaign
    // that closes unsent is stamped, so a later change can never send it.
    if (isClosingSoonDue({ ...run, endedEarly: c.ended_by !== null }, now)) plan.closing = "send";
    else if (state === "closed") plan.closing = "stamp";
  }
  // Event 38 at the first pass after the end, by date or by End now.
  if (c.results_notified_at === null && state === "closed") plan.results = "send";
  return plan;
}

/** The e-mail's lines under the message (§50.9): the summary, the namespace of a namespace
 *  campaign, and the end in UTC in the platform's date order. Never the description. */
export function campaignAnnouncementDetail(c: Pick<SweepCampaign, "summary" | "scope" | "namespace_slug" | "ends_at">, us: boolean): string {
  return [
    c.summary,
    ...(c.scope === "namespace" && c.namespace_slug ? [`In /${c.namespace_slug}`] : []),
    `Open until ${formatCampaignEndUtc(c.ends_at, us)}`,
  ].join("\n");
}

/** The inbox and outbox payload of one notice. Events 35 and 36 close with the preference note
 *  (linked to the profile); event 38 carries the title and the link, and no figure. */
export function campaignNoticePayload(c: SweepCampaign, event: CampaignEvent, us: boolean): Record<string, unknown> {
  const link = `${CAMPAIGNS_PATH}/${c.id}`;
  const base = { link, campaignId: c.id, title: c.title };
  if (event === "results") return { ...base, message: campaignResultsMessage(c.title), subject: campaignResultsSubject(c.title) };
  const message = event === "launched" ? campaignLaunchedMessage(c.title) : campaignClosingMessage(c.title);
  return {
    ...base,
    message,
    subject: message,
    emailDetail: campaignAnnouncementDetail(c, us),
    footnote: { text: CAMPAIGN_ANNOUNCEMENT_FOOTNOTE, link: "/profile" },
  };
}

export const CAMPAIGN_NOTICE_TYPE: Record<CampaignEvent, string> = {
  launched: "campaign_launched",
  closing: "campaign_closing",
  results: "campaign_results",
};

const STAMP_COLUMN: Record<CampaignEvent, string> = {
  launched: "launch_notified_at",
  closing: "closing_notified_at",
  results: "results_notified_at",
};

/** Over a user id expression `uid`: may this person see the campaign once it has started — its
 *  audience, or a platform admin (§50.2)? `$scope`, `$ns` and `$bootstrap` are parameter markers. */
function inAudienceSql(uid: string, scope: string, ns: string, bootstrap: string): string {
  return `(${scope}::text = 'org' or exists (
      select 1 from group_members gm join groups g on g.id = gm.group_id
       where gm.user_id = ${uid}
         and (exists (select 1 from role_mappings rm
                       where rm.group_external_id = g.external_id
                         and (rm.role = 'platform_admin' or rm.namespace_id = ${ns}::uuid))
              or (${bootstrap}::text is not null and g.external_id = ${bootstrap}::text))))`;
}

/** Events 35 and 36: the audience at this moment, less anyone with Campaign announcements off,
 *  less the creator for event 35, less the deactivated and erased. */
async function announcementRecipients(db: PoolClient, c: SweepCampaign, event: "launched" | "closing", bootstrap: string | null): Promise<string[]> {
  const { rows } = await db.query<{ id: string }>(
    `select u.id from users u
      where u.active and u.scrubbed_at is null and u.notify_campaigns
        and ($4::uuid is null or u.id <> $4::uuid)
        and ${inAudienceSql("u.id", "$1", "$2", "$3")}`,
    [c.scope, c.namespace_id, bootstrap, event === "launched" ? c.created_by : null],
  );
  return rows.map((r) => r.id);
}

/** Event 38: every member of the team of every challenge in the campaign that is not in the trash,
 *  and every follower — each only if they can see the campaign now and are active and not erased —
 *  less the manager who ended it early. No preference. */
async function resultsRecipients(db: PoolClient, c: SweepCampaign, bootstrap: string | null): Promise<string[]> {
  const { rows } = await db.query<{ id: string }>(
    `with candidates as (
       select ca.user_id from challenges ch join challenge_authors ca on ca.challenge_id = ch.id
        where ch.campaign_id = $5 and ch.trashed_at is null
       union
       select f.user_id from campaign_follows f where f.campaign_id = $5)
     select u.id from candidates cd join users u on u.id = cd.user_id
      where u.active and u.scrubbed_at is null
        and ($4::uuid is null or u.id <> $4::uuid)
        and ${inAudienceSql("u.id", "$1", "$2", "$3")}`,
    [c.scope, c.namespace_id, bootstrap, c.ended_by, c.id],
  );
  return rows.map((r) => r.id);
}

/** The inbox row and the outbox row of every recipient, in two multi-row inserts. A recipient on a
 *  daily or weekly digest gets the outbox row held for their next slot, with the digest's facts —
 *  the worker twin of the web tier's writeNotifications. */
async function writeCampaignNotice(db: PoolClient, userIds: string[], type: string, payload: Record<string, unknown>, facts: DigestFacts, now: Date): Promise<void> {
  if (userIds.length === 0) return;
  const { rows: cadences } = await db.query<{ id: string; email_delivery: DigestCadence }>(
    `select id, email_delivery from users where id = any($1::uuid[]) and email_delivery <> 'immediate'`,
    [userIds],
  );
  const slots = new Map(cadences.map((r) => [r.id, nextDigestSlot(r.email_delivery, now)]));
  const { rows } = await db.query<{ id: string; user_id: string }>(
    `insert into notifications (user_id, type, payload)
     select u, $2, $3 from unnest($1::uuid[]) as u
     returning id, user_id`,
    [userIds, type, JSON.stringify(payload)],
  );
  const inboxIds = new Map(rows.map((r) => [r.user_id, r.id]));
  await db.query(
    `insert into notification_outbox (user_id, type, payload, digest_due_at)
     select u, $2, p::jsonb, d from unnest($1::uuid[], $3::text[], $4::timestamptz[]) as t(u, p, d)`,
    [
      userIds,
      type,
      userIds.map((id) => JSON.stringify({ ...payload, notificationId: inboxIds.get(id), ...(slots.has(id) ? { digest: facts } : {}) })),
      userIds.map((id) => slots.get(id)?.toISOString() ?? null),
    ],
  );
}

/** The platform's date order (§14.3) for the e-mail's "Open until" line. */
async function usDateOrder(db: Pool | PoolClient): Promise<boolean> {
  const { rows } = await db.query<{ value: unknown }>(`select value from platform_settings where key = 'date_format'`);
  return rows[0]?.value === "us";
}

const CAMPAIGN_SELECT = `select k.id, k.scope, k.namespace_id, ns.slug as namespace_slug, k.title, k.summary, k.starts_at, k.ends_at,
            k.created_by, k.ended_by, k.launch_notified_at, k.closing_notified_at, k.results_notified_at
       from campaigns k left join namespaces ns on ns.id = k.namespace_id`;

/** One campaign, in its own transaction: lock it, decide, claim the stamps, write the rows. */
async function sweepOne(pool: Pool, id: string, now: Date, us: boolean, bootstrap: string | null, summary: CampaignSweepSummary): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const { rows } = await client.query<SweepCampaign>(`${CAMPAIGN_SELECT} where k.id = $1 for update of k`, [id]);
    const c = rows[0];
    // Deleted meanwhile: nothing to say about it.
    if (!c) {
      await client.query("rollback");
      return;
    }
    const plan = planCampaignNotices(c, now);
    for (const event of ["launched", "closing", "results"] as const) {
      const action = plan[event];
      if (action === null) continue;
      const column = STAMP_COLUMN[event];
      const claimed = await client.query(`update campaigns set ${column} = now() where id = $1 and ${column} is null returning id`, [id]);
      if (claimed.rowCount === 0) continue;
      if (action === "stamp") {
        summary.stampedOnly += 1;
        continue;
      }
      const recipients = event === "results" ? await resultsRecipients(client, c, bootstrap) : await announcementRecipients(client, c, event, bootstrap);
      await writeCampaignNotice(client, recipients, CAMPAIGN_NOTICE_TYPE[event], campaignNoticePayload(c, event, us), {
        kind: "campaign",
        challengeNumber: "",
        challengeTitle: "",
        campaignId: c.id,
        campaignTitle: c.title,
        campaignEvent: event,
      }, now);
      summary[event] += 1;
      summary.rows += recipients.length;
    }
    await client.query("commit");
  } catch (err) {
    await client.query("rollback").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** One pass over every campaign with a notice still unsent. A failure on one campaign is logged and
 *  leaves its stamps unclaimed for the next pass; the others go on. */
export async function runCampaignSweep(pool: Pool, deps: CampaignSweepDeps = {}): Promise<CampaignSweepSummary> {
  const summary: CampaignSweepSummary = { launched: 0, closing: 0, results: 0, rows: 0, stampedOnly: 0 };
  const now = (deps.now ?? (() => new Date()))();
  const { rows } = await pool.query<SweepCampaign>(
    `${CAMPAIGN_SELECT}
      where k.starts_at <= $1 and (k.launch_notified_at is null or k.closing_notified_at is null or k.results_notified_at is null)
        and ($2::uuid[] is null or k.id = any($2::uuid[]))
      order by k.starts_at`,
    [now, deps.only ? [...deps.only] : null],
  );
  const due = rows.filter((c) => {
    const plan = planCampaignNotices(c, now);
    return plan.launched !== null || plan.closing !== null || plan.results !== null;
  });
  if (due.length === 0) return summary;
  const us = await usDateOrder(pool);
  const bootstrap = deps.bootstrapAdminGroup || null;
  for (const c of due) {
    try {
      await sweepOne(pool, c.id, now, us, bootstrap, summary);
    } catch (err) {
      console.error(JSON.stringify({ level: "error", msg: "campaign sweep failed for one campaign", campaignId: c.id, error: String(err) }));
    }
  }
  return summary;
}
