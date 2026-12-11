// Live-DB integration test (gated) for the §49.9 campaign sweep:
//   • event 34 once, to the namespace campaign's audience (SCIM-synced membership + role_mappings),
//     less its creator, anyone with Campaign announcements off, and the deactivated; a namespace
//     outsider gets nothing; the digest hold for a daily recipient;
//   • event 35 once at 72 hours for a run of 7 days or more, the creator included — and never after
//     End now;
//   • event 37 once to the authors of the untrashed challenges and the followers who can see the
//     campaign, less the manager who ended it early, regardless of the preference;
//   • a campaign deleted before the sweep sends nothing;
//   • a campaign first seen closed stamps event 34 silently.
// Self-skips when DATABASE_URL is unset. Only this suite's campaigns are swept (`only`).
import { test } from "node:test";
import assert from "node:assert/strict";

const url = process.env.DATABASE_URL;

test("campaign sweep: events 34, 35 and 37 once each, to the right people", { skip: url ? false : "DATABASE_URL not set — live-DB suite self-skips" }, async () => {
  const { Pool } = await import("pg");
  const { randomUUID } = await import("node:crypto");
  const { runCampaignSweep } = await import("./sweep.js");

  const pool = new Pool({ connectionString: url });
  try {
    const stamp = randomUUID().slice(0, 8);
    const { rows: ns } = await pool.query<{ id: string }>(`insert into namespaces (slug, display_name) values ($1, 'Dbtest campaigns') returning id`, [
      `dbtest-campaigns-${stamp}`,
    ]);
    const nsId = ns[0]!.id;
    const groupExternal = `dbtest-campaigns-group-${stamp}`;
    const { rows: grp } = await pool.query<{ id: string }>(`insert into groups (external_id, display_name, scim_synced) values ($1, 'Dbtest campaigns', true) returning id`, [
      groupExternal,
    ]);
    await pool.query(`insert into role_mappings (group_external_id, role, namespace_id) values ($1, 'member', $2)`, [groupExternal, nsId]);
    const mkUser = async (label: string, member: boolean) => {
      const { rows } = await pool.query<{ id: string }>(`insert into users (external_id, user_name, display_name) values ($1, $2, $3) returning id`, [
        `dbtest-campaigns-${label}-${stamp}`,
        `dbtest-campaigns-${label}-${stamp}@example.test`,
        `Dbtest campaigns ${label}`,
      ]);
      if (member) await pool.query(`insert into group_members (group_id, user_id) values ($1, $2)`, [grp[0]!.id, rows[0]!.id]);
      return rows[0]!.id;
    };
    const creator = await mkUser("creator", true);
    const memberA = await mkUser("a", true);
    const muted = await mkUser("muted", true);
    const daily = await mkUser("daily", true);
    const gone = await mkUser("gone", true);
    const outsider = await mkUser("outsider", false);
    const outsideFollower = await mkUser("outside-follower", false);
    const ender = await mkUser("ender", true);
    await pool.query(`update users set notify_campaigns = false where id = $1`, [muted]);
    await pool.query(`update users set email_delivery = 'daily' where id = $1`, [daily]);
    await pool.query(`update users set active = false where id = $1`, [gone]);
    const audience = [creator, memberA, muted, daily, gone, outsider, outsideFollower, ender];

    const mkCampaign = async (label: string, startOffset: string, endOffset: string, endedBy: string | null = null) =>
      (
        await pool.query<{ id: string }>(
          `insert into campaigns (scope, namespace_id, title, summary, starts_at, ends_at, created_by, ended_by)
           values ('namespace', $1, $2, 'A summary', now() + $3::interval, now() + $4::interval, $5, $6) returning id`,
          [nsId, `Dbtest ${label} ${stamp}`, startOffset, endOffset, creator, endedBy],
        )
      ).rows[0]!.id;
    const rowsOf = async (campaignId: string, type: string) =>
      (await pool.query<{ user_id: string; campaign_id: string | null; challenge_id: string | null }>(
        `select user_id, campaign_id, challenge_id from notifications where type = $1 and payload->>'campaignId' = $2 and user_id = any($3::uuid[])`,
        [type, campaignId, audience],
      )).rows;
    const sweep = (ids: string[]) => runCampaignSweep(pool, { only: ids });

    // ── Event 34 ────────────────────────────────────────────────────────────────────────────
    const running = await mkCampaign("Running", "-1 hour", "20 days");
    await sweep([running]);
    const launched = await rowsOf(running, "campaign_launched");
    const told = new Set(launched.map((r) => r.user_id));
    assert.deepEqual([...told].sort(), [memberA, daily, ender].sort(), "the audience less the creator, the muted, the deactivated and outsiders");
    assert.ok(launched.every((r) => r.campaign_id === running && r.challenge_id === null), "the row carries the campaign for the read-time gate");
    const { rows: outbox } = await pool.query<{ user_id: string; digest_due_at: Date | null; payload: { subject: string; footnote: { link: string }; digest?: { kind: string; campaignEvent: string } } }>(
      `select user_id, digest_due_at, payload from notification_outbox where type = 'campaign_launched' and payload->>'campaignId' = $1`,
      [running],
    );
    assert.equal(outbox.find((o) => o.user_id === memberA)?.payload.subject, `New campaign: Dbtest Running ${stamp}`);
    assert.equal(outbox.find((o) => o.user_id === memberA)?.payload.footnote.link, "/profile");
    const held = outbox.find((o) => o.user_id === daily);
    assert.ok(held?.digest_due_at, "held for a daily digest");
    assert.deepEqual([held?.payload.digest?.kind, held?.payload.digest?.campaignEvent], ["campaign", "launched"]);
    await sweep([running]);
    assert.equal((await rowsOf(running, "campaign_launched")).length, launched.length, "once");

    // ── Event 35 ────────────────────────────────────────────────────────────────────────────
    const closing = await mkCampaign("Closing", "-8 days", "2 days");
    await sweep([closing]);
    assert.deepEqual(
      (await rowsOf(closing, "campaign_closing")).map((r) => r.user_id).sort(),
      [creator, memberA, daily, ender].sort(),
      "the creator included; the muted and deactivated not",
    );
    await sweep([closing]);
    assert.equal((await rowsOf(closing, "campaign_closing")).length, 4, "once");
    const short = await mkCampaign("Short", "-4 days", "1 day");
    await sweep([short]);
    assert.equal((await rowsOf(short, "campaign_closing")).length, 0, "a run under 7 days gets no reminder");

    // ── End now: no event 35, event 37 less the manager who ended it ────────────────────────
    const ended = await mkCampaign("Ended", "-8 days", "-1 minute", ender);
    const { rows: ia } = await pool.query<{ id: string }>(`select id from impact_areas where active limit 1`);
    const mkChallenge = async (authorId: string, trashed: boolean) =>
      (
        await pool.query<{ id: string }>(
          `insert into challenges (namespace_id, visibility, title, description, impact_area_id, author_id, status, campaign_id,
                                   trashed_at, trashed_by, trash_reason)
           values ($1, 'namespace', 'Dbtest campaign challenge', 'd', $2, $3, 'valid', $4,
                   case when $5 then now() end, case when $5 then $3::uuid end, case when $5 then 'r' end) returning id`,
          [nsId, ia[0]!.id, authorId, ended, trashed],
        )
      ).rows[0]!.id;
    await mkChallenge(muted, false); // the preference does not touch event 37
    await mkChallenge(outsider, true); // a trashed challenge's author is not told
    await mkChallenge(ender, false); // the manager who ended it is not told
    await pool.query(`insert into campaign_follows (user_id, campaign_id) values ($1, $3), ($2, $3)`, [memberA, outsideFollower, ended]);
    await sweep([ended]);
    assert.equal((await rowsOf(ended, "campaign_closing")).length, 0, "never event 35 after End now");
    assert.equal((await rowsOf(ended, "campaign_launched")).length, 0, "first seen closed: event 34 stamped, not sent");
    assert.deepEqual(
      (await rowsOf(ended, "campaign_results")).map((r) => r.user_id).sort(),
      [muted, memberA].sort(),
      "authors and followers who can see the campaign; not the trashed challenge's author, an outside follower or the manager who ended it",
    );
    const { rows: stamps } = await pool.query<{ l: boolean; c: boolean; r: boolean }>(
      `select launch_notified_at is not null as l, closing_notified_at is not null as c, results_notified_at is not null as r from campaigns where id = $1`,
      [ended],
    );
    assert.deepEqual(stamps[0], { l: true, c: true, r: true });
    await sweep([ended]);
    assert.equal((await rowsOf(ended, "campaign_results")).length, 2, "once");

    // ── Deleted first: nothing ──────────────────────────────────────────────────────────────
    const doomed = await mkCampaign("Doomed", "-1 hour", "20 days");
    await pool.query(`delete from campaigns where id = $1`, [doomed]);
    await sweep([doomed]);
    assert.equal((await rowsOf(doomed, "campaign_launched")).length, 0);
  } finally {
    await pool.end();
  }
});
