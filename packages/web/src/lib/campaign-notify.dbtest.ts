// Live-DB integration test (gated) for the web half of §49.9 and the §49.11 erasure:
//   • event 36 on an opening, an admin's add while `valid` and a widening — once per person, never
//     the author, the actor, a deactivated follower or one who cannot see the campaign; a person who
//     follows both the campaign and a topic of the challenge gets event 36 and no event 18 (the
//     campaign route runs first and writes the shared marker); a topic-only follower still gets
//     event 18; opening the detail page reads the row;
//   • the read-time gate: a namespace campaign's rows are hidden from the bell, the count and the
//     agent view once the recipient leaves the namespace, and come back with the membership;
//   • erasure deletes the person's follows and hides, nulls them on the campaigns and notes, and
//     resets the preference.
// Self-skips when DATABASE_URL is unset.
import { test } from "node:test";
import assert from "node:assert/strict";

const url = process.env.DATABASE_URL;

test(
  "campaigns: event 36 and its precedence over event 18, the read-time gate, erasure",
  { skip: url ? false : "DATABASE_URL not set — live-DB suite self-skips" },
  async () => {
    const { Pool } = await import("pg");
    const { randomUUID } = await import("node:crypto");
    const { buildRoleSet, campaignChallengeMessage } = await import("@innobox/shared");
    const { notifyTopicFollowers, notifyCampaignFollowers } = await import("./notify-events");
    const { markCommentNotificationsReadForChallenge } = await import("./notify");
    const { getInbox, countUnread, listInboxPage } = await import("../app/api/notifications/store");
    const { scrubUser } = await import("../app/api/users/store");
    type RoleSet = ReturnType<typeof buildRoleSet>;

    const pool = new Pool({ connectionString: url });
    try {
      const stamp = randomUUID().slice(0, 8);
      const { rows: g } = await pool.query<{ id: string }>(`select id from namespaces where slug = 'global'`);
      const globalId = g[0]!.id;
      const { rows: ns } = await pool.query<{ id: string }>(`insert into namespaces (slug, display_name) values ($1, 'Dbtest campaign notify') returning id`, [
        `dbtest-kn-${stamp}`,
      ]);
      const nsId = ns[0]!.id;
      const { rows: ia } = await pool.query<{ id: string }>(`select id from impact_areas where active and name <> 'Client' limit 1`);
      const rolesById = new Map<string, RoleSet>();
      const person = async (label: string, grants: Parameters<typeof buildRoleSet>[0]) => {
        const { rows } = await pool.query<{ id: string }>(`insert into users (external_id, user_name, display_name) values ($1, $2, $3) returning id`, [
          `dbtest-kn-${label}-${stamp}`,
          `dbtest-kn-${label}-${stamp}@example.test`,
          `Dbtest kn ${label}`,
        ]);
        const roles = buildRoleSet(grants, { globalNamespaceId: globalId });
        rolesById.set(rows[0]!.id, roles);
        return { userId: rows[0]!.id, roles };
      };
      const member = (label: string) => person(label, [{ role: "member", namespaceId: nsId }]);
      const author = await member("author");
      const both = await member("both"); // follows the campaign and the topic
      const campaignFan = await member("cfan");
      const topicFan = await member("tfan");
      const leaver = await member("leaver");
      const outsider = await person("outsider", []); // follows the org campaign; outside the namespace
      const nsAdmin = await person("admin", [{ role: "namespace_admin", namespaceId: nsId }]);
      const platform = await person("platform", [{ role: "platform_admin", namespaceId: null }]);
      const resolveRoles = async (userId: string) => rolesById.get(userId) ?? buildRoleSet([], { globalNamespaceId: globalId });
      const ctx = { pool, actorId: nsAdmin.userId, resolveRoles };
      await pool.query(`update users set active = false where id = $1`, [leaver.userId]);

      const mkCampaign = async (scope: "org" | "namespace", label: string) =>
        (
          await pool.query<{ id: string; title: string }>(
            `insert into campaigns (scope, namespace_id, title, summary, starts_at, ends_at, created_by)
             values ($1, $2, $3, 'S', now() - interval '1 hour', now() + interval '20 days', $4) returning id, title`,
            [scope, scope === "org" ? null : nsId, `Dbtest ${label} ${stamp}`, platform.userId],
          )
        ).rows[0]!;
      const orgCampaign = await mkCampaign("org", "Org");
      const nsCampaign = await mkCampaign("namespace", "Ns");
      const follow = (userId: string, campaignId: string) => pool.query(`insert into campaign_follows (user_id, campaign_id) values ($1, $2)`, [userId, campaignId]);
      for (const who of [both, campaignFan, leaver, outsider, author, nsAdmin]) await follow(who.userId, orgCampaign.id);
      for (const who of [campaignFan, outsider]) await follow(who.userId, nsCampaign.id);
      const { rows: topic } = await pool.query<{ id: string }>(`insert into topics (name, created_by) values ($1, $2) returning id`, [`Dbtest kn ${stamp}`, platform.userId]);
      for (const who of [both, topicFan]) await pool.query(`insert into topic_follows (user_id, topic_id) values ($1, $2)`, [who.userId, topic[0]!.id]);

      const mkChallenge = async (title: string, visibility: "org" | "namespace", campaignId: string | null) => {
        const { rows } = await pool.query<{ id: string; number: string }>(
          `insert into challenges (namespace_id, visibility, title, description, impact_area_id, author_id, status, campaign_id)
           values ($1, $2, $3, 'd', $4, $5, 'valid', $6) returning id, number::text`,
          [nsId, visibility, `${title} ${stamp}`, ia[0]!.id, author.userId, campaignId],
        );
        await pool.query(`insert into challenge_topics (challenge_id, topic_id) values ($1, $2)`, [rows[0]!.id, topic[0]!.id]);
        return rows[0]!;
      };
      const rowsOf = async (challengeId: string, type: string) =>
        (await pool.query<{ user_id: string; read_at: Date | null; campaign_id: string | null; payload: { message: string } }>(
          `select user_id, read_at, campaign_id, payload from notifications where type = $1 and challenge_id = $2`,
          [type, challengeId],
        )).rows;
      const usersOf = async (challengeId: string, type: string) => (await rowsOf(challengeId, type)).map((r) => r.user_id).sort();
      const markers = async (challengeId: string) =>
        new Map((await pool.query<{ user_id: string; via: string }>(`select user_id, via from topic_notices where challenge_id = $1`, [challengeId])).rows.map((r) => [r.user_id, r.via]));

      // ── Opening: the campaign route first, then the topic route ───────────────────────────
      const ch1 = await mkChallenge("Opening", "org", orgCampaign.id);
      await notifyTopicFollowers(ctx, ch1.id, { via: "opening" });
      assert.deepEqual(await usersOf(ch1.id, "campaign_challenge"), [both.userId, campaignFan.userId, outsider.userId].sort(), "followers who can see both; not the author, the actor or the deactivated");
      assert.deepEqual(await usersOf(ch1.id, "topic_challenge"), [topicFan.userId], "a person following both hears once — by event 36");
      const m1 = await markers(ch1.id);
      assert.equal(m1.get(both.userId), "opening");
      const row = (await rowsOf(ch1.id, "campaign_challenge")).find((r) => r.user_id === both.userId)!;
      assert.equal(row.payload.message, campaignChallengeMessage({ campaignTitle: orgCampaign.title, number: ch1.number, title: `Opening ${stamp}` }));
      assert.equal(row.campaign_id, orgCampaign.id, "both item columns are set");
      await notifyTopicFollowers(ctx, ch1.id, { via: "opening" });
      await notifyCampaignFollowers(ctx, ch1.id, { via: "campaign_added" });
      assert.equal((await rowsOf(ch1.id, "campaign_challenge")).length, 3, "once per person");
      await markCommentNotificationsReadForChallenge(pool, both.userId, ch1.id);
      assert.ok((await rowsOf(ch1.id, "campaign_challenge")).find((r) => r.user_id === both.userId)?.read_at, "opening the detail page reads the row");

      // ── Added while valid ─────────────────────────────────────────────────────────────────
      const ch2 = await mkChallenge("Added", "org", null);
      await notifyCampaignFollowers(ctx, ch2.id, { via: "campaign_added" });
      assert.equal((await rowsOf(ch2.id, "campaign_challenge")).length, 0, "no campaign, nothing");
      await pool.query(`update challenges set campaign_id = $1 where id = $2`, [nsCampaign.id, ch2.id]);
      await notifyCampaignFollowers(ctx, ch2.id, { via: "campaign_added" });
      assert.deepEqual(await usersOf(ch2.id, "campaign_challenge"), [campaignFan.userId], "a follower outside the namespace cannot see its campaign");
      assert.equal((await markers(ch2.id)).get(campaignFan.userId), "campaign_added");

      // ── Widened ───────────────────────────────────────────────────────────────────────────
      const ch3 = await mkChallenge("Widened", "namespace", orgCampaign.id);
      await notifyTopicFollowers(ctx, ch3.id, { via: "opening" });
      assert.ok(!(await usersOf(ch3.id, "campaign_challenge")).includes(outsider.userId), "a namespace-only challenge: members only");
      await pool.query(`update challenges set visibility = 'org' where id = $1`, [ch3.id]);
      await notifyTopicFollowers(ctx, ch3.id, { via: "widened", previousVisibility: "namespace" });
      const ch3Rows = await rowsOf(ch3.id, "campaign_challenge");
      assert.equal(ch3Rows.filter((r) => r.user_id === outsider.userId).length, 1, "the widening reaches who can now see it");
      assert.equal(ch3Rows.filter((r) => r.user_id === campaignFan.userId).length, 1, "and nobody twice");
      assert.equal((await markers(ch3.id)).get(outsider.userId), "widened");
      assert.equal((await usersOf(ch3.id, "topic_challenge")).length, 1, "the topic-only follower, once");

      // ── The read-time gate ────────────────────────────────────────────────────────────────
      // A campaign_launched row for a member who is in the namespace through a SCIM group.
      const groupExternal = `dbtest-kn-group-${stamp}`;
      const { rows: grp } = await pool.query<{ id: string }>(`insert into groups (external_id, display_name, scim_synced) values ($1, 'Dbtest kn', true) returning id`, [groupExternal]);
      await pool.query(`insert into role_mappings (group_external_id, role, namespace_id) values ($1, 'member', $2)`, [groupExternal, nsId]);
      await pool.query(`insert into group_members (group_id, user_id) values ($1, $2)`, [grp[0]!.id, campaignFan.userId]);
      const { rows: launched } = await pool.query<{ id: string; campaign_id: string | null }>(
        `insert into notifications (user_id, type, payload) values ($1, 'campaign_launched', $2) returning id, campaign_id`,
        [campaignFan.userId, JSON.stringify({ message: "New campaign", link: `/campaigns/${nsCampaign.id}`, campaignId: nsCampaign.id, title: nsCampaign.title })],
      );
      assert.equal(launched[0]!.campaign_id, nsCampaign.id, "the trigger derives the campaign from the payload");
      const inMember = { userId: campaignFan.userId, roles: campaignFan.roles };
      const left = { userId: campaignFan.userId, roles: buildRoleSet([], { globalNamespaceId: globalId }) };
      const has = (inbox: { notifications: { id: string }[] }) => inbox.notifications.some((n) => n.id === launched[0]!.id);
      assert.ok(has(await getInbox(pool, inMember)), "visible while a member");
      const before = await countUnread(pool, inMember);
      assert.ok(!has(await getInbox(pool, left)), "hidden once they left the namespace");
      assert.ok(!(await getInbox(pool, left)).notifications.some((n) => n.type === "campaign_challenge" && n.link === `/challenges/${ch2.number}`), "event 36 about it too");
      assert.ok((await countUnread(pool, left)) < before, "and from the count");
      const agentHas = async () => (await listInboxPage(pool, campaignFan.userId, { limit: 50, offset: 0 })).notifications.some((n) => n.link === `/campaigns/${nsCampaign.id}`);
      assert.ok(await agentHas(), "the agent view shows it to a member");
      assert.ok(!(await listInboxPage(pool, campaignFan.userId, { limit: 50, offset: 0, orgVisibleOnly: true })).notifications.some((n) => n.link === `/campaigns/${nsCampaign.id}`), "not without restricted content");
      await pool.query(`delete from group_members where group_id = $1 and user_id = $2`, [grp[0]!.id, campaignFan.userId]);
      assert.ok(!(await agentHas()), "the agent view hides it once they left");
      await pool.query(`insert into group_members (group_id, user_id) values ($1, $2)`, [grp[0]!.id, campaignFan.userId]);
      assert.ok(await agentHas(), "and brings it back with the membership");
      assert.ok(has(await getInbox(pool, inMember)), "the bell too");

      // ── Erasure (§3, §49.11) ──────────────────────────────────────────────────────────────
      await pool.query(`insert into campaign_dismissals (user_id, campaign_id) values ($1, $2)`, [outsider.userId, orgCampaign.id]);
      await pool.query(`update users set notify_campaigns = false where id = $1`, [outsider.userId]);
      await pool.query(`update campaigns set ended_by = $1, closing_note_by = $1, created_by = $1 where id = $2`, [outsider.userId, orgCampaign.id]);
      assert.equal((await scrubUser(pool, platform.userId, outsider.userId)).status, "ok");
      const count = async (table: string) => (await pool.query(`select 1 from ${table} where user_id = $1`, [outsider.userId])).rowCount;
      assert.equal(await count("campaign_follows"), 0);
      assert.equal(await count("campaign_dismissals"), 0);
      const { rows: k } = await pool.query(`select created_by, ended_by, closing_note_by, title from campaigns where id = $1`, [orgCampaign.id]);
      assert.deepEqual(k[0], { created_by: null, ended_by: null, closing_note_by: null, title: orgCampaign.title }, "the campaign stays, without the person");
      const { rows: u } = await pool.query(`select notify_campaigns from users where id = $1`, [outsider.userId]);
      assert.equal(u[0]!.notify_campaigns, true, "the preference is reset");
    } finally {
      await pool.end();
    }
  },
);
