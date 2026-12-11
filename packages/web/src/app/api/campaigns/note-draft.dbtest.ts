// Live-DB integration test (gated) for the closing note's "Draft with AI" (INNOBOX_SPEC.md §50.7):
// availability, managers of a closed campaign only, the candidates (not trashed, past triage, not
// withdrawn, visible to the whole audience), namespace-only challenges dropped while restricted
// content is off, nothing to summarize, the egress (no name, no namespace, no client name), the
// per-user limits, and nothing stored or audited. The provider is a local stub. Self-skips when
// DATABASE_URL is unset.
import { test } from "node:test";
import assert from "node:assert/strict";

const url = process.env.DATABASE_URL;

test(
  "campaign note draft: RBAC, closed only, candidates, restricted content, egress, limits",
  { skip: url ? false : "DATABASE_URL not set — live-DB suite self-skips" },
  async () => {
    const { Pool } = await import("pg");
    const { randomUUID, randomBytes } = await import("node:crypto");
    const { buildRoleSet } = await import("@innobox/shared");
    const support = await import("../ai/dbtest-support");
    const { runCampaignNoteDraft } = await import("./[id]/note/draft/store");

    const pool = new Pool({ connectionString: url });
    const stub = await support.startProviderStub();
    try {
      const key = randomBytes(32);
      const ai = support.testAiClient(pool, key);
      const stamp = randomUUID().slice(0, 8);
      const { rows: g } = await pool.query<{ id: string }>(`select id from namespaces where slug = 'global'`);
      const globalId = g[0]!.id;
      const { rows: ns } = await pool.query<{ id: string }>(`insert into namespaces (slug, display_name) values ($1, $2) returning id`, [
        `dbtest-cnote-${stamp}`,
        `Dbtest CNote NS ${stamp}`,
      ]);
      const nsId = ns[0]!.id;
      const mkUser = async (name: string) =>
        (
          await pool.query<{ id: string }>(`insert into users (external_id, user_name, display_name) values ($1, $2, $3) returning id`, [
            `dbtest-cnote-${name}-${stamp}`,
            `dbtest-cnote-${name}-${stamp}@example.test`,
            `Dbtest CNote ${name} ${stamp}`,
          ])
        ).rows[0]!.id;
      const managerId = await mkUser("manager");
      const memberId = await mkUser("member");
      const authorId = await mkUser("author");
      const manager = { userId: managerId, roles: buildRoleSet([{ role: "namespace_admin", namespaceId: nsId }], { globalNamespaceId: globalId }) };
      const member = { userId: memberId, roles: buildRoleSet([{ role: "member", namespaceId: nsId }], { globalNamespaceId: globalId }) };
      const { rows: ia } = await pool.query<{ id: string }>(`select id from impact_areas where name = 'Internal'`);

      const mkCampaign = async (startsAt: string, endsAt: string) =>
        (
          await pool.query<{ id: string }>(
            `insert into campaigns (scope, namespace_id, title, summary, starts_at, ends_at) values ('namespace', $1, $2, 'Cut what the cloud costs', now() + $3::interval, now() + $4::interval) returning id`,
            [nsId, `Cloud ${stamp}`, startsAt, endsAt],
          )
        ).rows[0]!.id;
      const closed = await mkCampaign("-20 days", "-1 day");
      const running = await mkCampaign("-1 day", "10 days");
      const empty = await mkCampaign("-40 days", "-30 days");
      const mkChallenge = async (campaignId: string, title: string, visibility: "org" | "namespace" | "people", status: string, extra = "") =>
        pool.query(
          `insert into challenges (namespace_id, visibility, title, description, impact_area_id, author_id, status, is_anonymous, client_name, campaign_id${extra ? ", trashed_at, trashed_by, trash_reason" : ""})
           values ($1, $2, $3, 'Storage bills grow every month.', $4, $5, $6, true, 'Acme Secret Client', $7${extra ? ", now(), $5, 'dbtest'" : ""})`,
          [nsId, visibility, title, ia[0]!.id, authorId, status, campaignId],
        );
      await mkChallenge(closed, `Org visible ${stamp}`, "org", "solved");
      await mkChallenge(closed, `Namespace only ${stamp}`, "namespace", "valid");
      await mkChallenge(closed, `People only ${stamp}`, "people", "valid");
      await mkChallenge(closed, `Untriaged ${stamp}`, "org", "awaiting_triage");
      await mkChallenge(closed, `Withdrawn ${stamp}`, "org", "withdrawn");
      await mkChallenge(closed, `Trashed ${stamp}`, "org", "valid", "trashed");

      // Not configured → unavailable, nothing sent.
      await pool.query(`delete from ai_integration`);
      assert.equal((await runCampaignNoteDraft(pool, ai, manager, closed)).status, "unavailable");

      await support.configureAi(pool, key, stub.baseUrl);
      await support.setSwitch(pool, "ai_restricted_content_enabled", false);
      stub.reply(() => ({ text: "  Storage costs recurred; one challenge was solved.  " }));

      // RBAC and state: a member of the audience may not draft; an unknown id is not found; a running
      // campaign is refused; a closed one with no candidate has nothing to summarize.
      assert.equal((await runCampaignNoteDraft(pool, ai, member, closed)).status, "forbidden");
      assert.equal((await runCampaignNoteDraft(pool, ai, manager, randomUUID())).status, "not_found");
      assert.equal((await runCampaignNoteDraft(pool, ai, manager, running)).status, "not_closed");
      assert.equal((await runCampaignNoteDraft(pool, ai, manager, empty)).status, "nothing");
      assert.equal(stub.calls.length, 0, "refusals send nothing");

      // Restricted content off: only the org-visible candidate goes, and the reply says one was left out.
      const off = await runCampaignNoteDraft(pool, ai, manager, closed);
      assert.deepEqual(off, { status: "ok", text: "Storage costs recurred; one challenge was solved.", omittedRestricted: true });
      assert.equal(stub.calls.length, 1);
      const sent = stub.calls[0]!.user;
      assert.ok(sent.includes(`Org visible ${stamp}`));
      assert.ok(sent.includes("Cut what the cloud costs"), "the campaign's summary goes");
      for (const never of [`Namespace only ${stamp}`, `People only ${stamp}`, `Untriaged ${stamp}`, `Withdrawn ${stamp}`, `Trashed ${stamp}`, "Acme Secret Client", "Dbtest CNote", `dbtest-cnote-${stamp}`]) {
        assert.ok(!sent.includes(never), `never sent: ${never}`);
      }

      // Restricted content on: the namespace-only candidate goes too.
      await support.setSwitch(pool, "ai_restricted_content_enabled", true);
      const on = await runCampaignNoteDraft(pool, ai, manager, closed);
      assert.equal(on.status, "ok");
      assert.equal(on.status === "ok" && on.omittedRestricted, false);
      assert.ok(stub.calls[1]!.user.includes(`Namespace only ${stamp}`));
      assert.ok(!stub.calls[1]!.user.includes(`People only ${stamp}`));

      // Nothing stored or audited; the usage is recorded under the task's own key.
      const { rows: note } = await pool.query<{ closing_note: string | null }>(`select closing_note from campaigns where id = $1`, [closed]);
      assert.equal(note[0]!.closing_note, null);
      assert.equal((await pool.query(`select 1 from audit_log where actor_user_id = $1`, [managerId])).rows.length, 0);
      const { rows: usage } = await pool.query(`select feature from ai_usage where user_id = $1`, [managerId]);
      assert.deepEqual(usage, [{ feature: "campaign_note" }, { feature: "campaign_note" }]);

      // A provider failure is not retried.
      stub.reply(() => ({ status: 500 }));
      assert.equal((await runCampaignNoteDraft(pool, ai, manager, closed)).status, "failed");
      assert.equal(stub.calls.length, 3, "retry: false — one attempt");

      // Limits: 10 a minute, 50 in 24 hours, per person.
      await pool.query(
        `insert into ai_usage (created_at, feature, user_id, provider, model, latency_ms, ok)
         select now() - interval '5 seconds', 'campaign_note', $1, 'openwebui', 'stub-model', 1, true from generate_series(1, 7)`,
        [managerId],
      );
      assert.equal((await runCampaignNoteDraft(pool, ai, manager, closed)).status, "minute");
      await pool.query(`update ai_usage set created_at = now() - interval '2 hours' where user_id = $1`, [managerId]);
      await pool.query(
        `insert into ai_usage (created_at, feature, user_id, provider, model, latency_ms, ok)
         select now() - interval '3 hours', 'campaign_note', $1, 'openwebui', 'stub-model', 1, true from generate_series(1, 40)`,
        [managerId],
      );
      assert.equal((await runCampaignNoteDraft(pool, ai, manager, closed)).status, "day");
      assert.equal(stub.calls.length, 3, "limits refuse before any call");
    } finally {
      await support.setSwitch(pool, "ai_restricted_content_enabled", false).catch(() => {});
      await pool.query(`delete from ai_integration`).catch(() => {});
      await stub.close();
      await pool.end();
    }
  },
);
