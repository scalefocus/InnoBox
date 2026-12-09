// Live-DB integration test (gated) for the year in review (INNOBOX_SPEC.md §48):
//  - the §48.3 numbers against seeded rows in a past year (2004, so no other suite's rows land in
//    it): a challenge raised in one year and solved in the next, a late joiner counted from the join
//    and a leaver counting nothing, withdrawn and trashed items counted nowhere and a restored one
//    again, rejected and duplicate items counted under raised and winning no highlight, an anonymous
//    item counted and tagged, a like taken back no longer counted, the ledger numbers;
//  - highlights (§48.5): the winners, the tie-break, the setback exclusion;
//  - ranks (§48.6): the year's board follows the leaderboard rule (anonymous work never counts), a
//    place at 10 shown and at 11 withheld;
//  - the switches (§48.9): `recognition` null with gamification off, `hypes` null and no most-hyped
//    with hype off; 404 with the feature off, for a year not open yet, before the account, malformed;
//  - the markers (§48.7): the Home card due only after the announcement, the seen call removing it,
//    reading the inbox row and never lowering a later marker; erasure resetting both.
// Runs as the least-privilege app role. Every platform switch it touches is put back. Self-skips
// when DATABASE_URL is unset.
import { test } from "node:test";
import assert from "node:assert/strict";

const url = process.env.DATABASE_URL;
const Y = 2004;
const at = (iso: string) => new Date(iso);

test(
  "§48 year in review: numbers, highlights, ranks, switches, markers",
  { skip: url ? false : "DATABASE_URL not set — live-DB suite self-skips" },
  async () => {
    const { Pool } = await import("pg");
    const { randomUUID } = await import("node:crypto");
    const { writeYearInReviewReady, YEAR_IN_REVIEW_ENABLED_KEY } = await import("@innobox/shared");
    const { getRecap, dashboardYearInReview, meYearInReview, markRecapSeen, isRecapYear } = await import("./store");
    const { getYearLeaderboard, clearLeaderboardCache } = await import("../../leaderboards/store");
    const { resolveRoleSets } = await import("../../../../lib/role-resolution");

    const pool = new Pool({ connectionString: url });
    const settings = await pool.query<{ key: string; value: unknown }>(
      `select key, value from platform_settings where key = any($1::text[])`,
      [[YEAR_IN_REVIEW_ENABLED_KEY, "hype_enabled", "gamification_enabled"]],
    );
    const setSetting = (key: string, value: boolean) =>
      pool.query(
        `insert into platform_settings (key, value) values ($1, $2::jsonb) on conflict (key) do update set value = excluded.value`,
        [key, JSON.stringify(value)],
      );
    try {
      const stamp = randomUUID().replace(/-/g, "").slice(0, 10);
      const { rows: ns } = await pool.query<{ id: string }>(`select id from namespaces where slug = 'global'`);
      const { rows: area } = await pool.query<{ id: string }>(`select id from impact_areas limit 1`);
      const nsId = ns[0]!.id;
      const areaId = area[0]!.id;

      const mkUser = async (label: string, createdAt = "2003-06-01T00:00:00Z") => {
        const { rows } = await pool.query<{ id: string }>(
          `insert into users (external_id, user_name, display_name, email, created_at) values ($1, $2, $3, $4, $5) returning id`,
          [`dbtest-yir-${label}-${stamp}`, `dbtest-yir-${label}-${stamp}@example.test`, `Dbtest Yir ${label} ${stamp}`, `yir-${label}-${stamp}@example.test`, createdAt],
        );
        return rows[0]!.id;
      };
      const mkChallenge = async (
        author: string,
        o: { created: string; status?: string; anonymous?: boolean; firstValid?: string | null; resolved?: string | null; title?: string; estimate?: number },
      ) => {
        const { rows } = await pool.query<{ id: string; number: string }>(
          `insert into challenges (namespace_id, visibility, title, description, impact_area_id, is_anonymous, author_id, status,
                                   created_at, status_changed_at, first_valid_at, resolved_at, affected_estimate)
             values ($1, 'org', $2, 'd', $3, $4, $5, $6, $7, $7, $8, $9, $10) returning id, number::text`,
          [nsId, o.title ?? `yir ${stamp}`, areaId, o.anonymous ?? false, author, o.status ?? "valid", o.created, o.firstValid ?? null, o.resolved ?? null, o.estimate ?? null],
        );
        return rows[0]!;
      };
      const mkSolution = async (author: string, challengeId: string, o: { created: string; status?: string; changed?: string; anonymous?: boolean }) => {
        const { rows } = await pool.query<{ id: string; number: string }>(
          `insert into solutions (challenge_id, author_id, description, status, is_anonymous, created_at, status_changed_at)
             values ($1, $2, $3, $4, $5, $6, $7) returning id, number::text`,
          [challengeId, author, `yir solution ${stamp}`, o.status ?? "proposed", o.anonymous ?? false, o.created, o.changed ?? o.created],
        );
        return rows[0]!;
      };
      const like = (userId: string, type: "challenge" | "solution", id: string, when: string) =>
        pool.query(`insert into likes (user_id, parent_type, parent_id, created_at) values ($1, $2, $3, $4)`, [userId, type, id, when]);

      const me = await mkUser("me");
      const co = await mkUser("co");
      const fan = await mkUser("fan");
      const fan2 = await mkUser("fan2");
      const viewer = async (userId: string) => ({ userId, roles: (await resolveRoleSets(pool, [userId], null)).get(userId)! });

      // ── Seed: my 2004 ─────────────────────────────────────────────────────────────────
      // Raised in 2004, validated in 2004, solved in 2005: raised + validated in 2004, solved in 2005.
      const a = await mkChallenge(me, { created: "2004-02-01T00:00:00Z", status: "solved", firstValid: "2004-03-01T00:00:00Z", resolved: "2005-01-10T00:00:00Z", title: `yir A ${stamp}` });
      // Raised in 2003, solved at 2004's last millisecond.
      await mkChallenge(me, { created: "2003-05-01T00:00:00Z", status: "solved", firstValid: "2003-06-01T00:00:00Z", resolved: "2004-12-31T23:59:59.999Z" });
      // A rejected one and a duplicate: count under raised, never highlighted — even with the most likes.
      const rej = await mkChallenge(me, { created: "2004-04-01T00:00:00Z", status: "rejected" });
      await mkChallenge(me, { created: "2004-04-02T00:00:00Z", status: "duplicate" });
      // Withdrawn and trashed: counted nowhere.
      await mkChallenge(me, { created: "2004-05-01T00:00:00Z", status: "withdrawn" });
      const trashed = await mkChallenge(me, { created: "2004-05-02T00:00:00Z" });
      await pool.query(`update challenges set trashed_at = now(), trashed_by = $2, trash_reason = 'dbtest' where id = $1`, [trashed.id, me]);
      // Anonymous: counted, tagged in a highlight.
      const anon = await mkChallenge(me, { created: "2004-06-01T00:00:00Z", anonymous: true, estimate: 40, title: `yir anon ${stamp}` });
      // Someone else's challenge that I join late (2005): it counts for me in 2005, not 2004.
      const theirs = await mkChallenge(fan, { created: "2004-01-15T00:00:00Z" });
      await pool.query(`insert into challenge_authors (challenge_id, user_id, added_at) values ($1, $2, '2005-02-01T00:00:00Z')`, [theirs.id, me]);
      // My challenge that `co` joined and left — `co` counts nothing.
      // A solution: proposed 2004, implemented 2004.
      const sol = await mkSolution(me, theirs.id, { created: "2004-07-01T00:00:00Z", status: "implemented", changed: "2004-09-01T00:00:00Z" });

      // Likes: 3 on A (one by my co-author — doesn't count, one taken back), 5 on the rejected one.
      await pool.query(`insert into challenge_authors (challenge_id, user_id, added_at) values ($1, $2, '2004-02-01T00:00:00Z')`, [a.id, co]);
      await like(fan, "challenge", a.id, "2004-08-01T00:00:00Z");
      await like(fan2, "challenge", a.id, "2004-08-02T00:00:00Z");
      await like(co, "challenge", a.id, "2004-08-03T00:00:00Z");
      await pool.query(`delete from challenge_authors where challenge_id = $1 and user_id = $2`, [a.id, co]); // co leaves
      await like(fan, "challenge", anon.id, "2004-08-04T00:00:00Z");
      for (const u of [fan, fan2, co]) await like(u, "challenge", rej.id, "2004-08-05T00:00:00Z");
      // A comment in 2004 and the two ledger numbers.
      await pool.query(`insert into comments (parent_type, parent_id, author_id, body, created_at) values ('challenge', $1, $2, 'hi', '2004-10-01T00:00:00Z')`, [theirs.id, me]);
      await pool.query(
        `insert into gamification_ledger (user_id, reason, points, award_key, item_type, item_id, occurred_at)
           values ($1, 'assignment_solved', 10, $2, 'challenge', $3, '2004-11-01T00:00:00Z'),
                  ($1, 'invite_fulfilled', 0, $4, 'solution', $5, '2004-11-02T00:00:00Z')`,
        [me, `dbtest-yir-as-${stamp}`, randomUUID(), `dbtest-yir-inv-${stamp}`, randomUUID()],
      );

      await setSetting(YEAR_IN_REVIEW_ENABLED_KEY, true);
      await setSetting("hype_enabled", false);
      await setSetting("gamification_enabled", false);
      const now = at("2026-12-09T10:00:00Z");
      const v = await viewer(me);

      // ── The numbers (§48.3) ───────────────────────────────────────────────────────────
      const r = (await getRecap(pool, v, Y, now))!;
      assert.ok(r, "2004 is one of my years");
      assert.equal(r.final, true);
      assert.equal(r.empty, false);
      // A, rejected, duplicate, anonymous — not withdrawn, not trashed, not the late-joined one.
      assert.deepEqual(r.raised, { challenges: 4, validated: 1, solved: 1 });
      assert.deepEqual(r.solved, { proposed: 1, validated: 0, implemented: 1, asAssignee: 1 });
      // Likes from outside the team: A (fan, fan2 — co was on the team when liking? co left, so co is
      // now outside: the team is read live) — the rule reads current membership.
      assert.equal(r.along.likes, 3 + 1 + 3, "A: fan, fan2, co (no longer a member); anon: fan; rejected: three");
      assert.equal(r.along.comments, 1);
      assert.equal(r.along.invitations, 1);
      assert.equal(r.along.hypes, null, "hype off → null");
      assert.equal(r.recognition, null, "gamification off → null");
      assert.equal(r.anonymousItems, 1);

      // A like taken back is no longer counted.
      await pool.query(`delete from likes where user_id = $1 and parent_id = $2`, [fan2, a.id]);
      assert.equal((await getRecap(pool, v, Y, now))!.along.likes, 6);

      // Next year: the solve of A and the late join.
      const r2005 = (await getRecap(pool, v, 2005, now))!;
      assert.equal(r2005.raised.solved, 1, "A solved in 2005");
      assert.equal(r2005.raised.challenges, 1, "the late join counts from the join, in 2005");

      // `co` left A: counts nothing of it.
      const rCo = (await getRecap(pool, await viewer(co), Y, now))!;
      assert.equal(rCo.raised.challenges, 0);

      // Restoring the trashed one brings it back.
      await pool.query(`update challenges set trashed_at = null, trashed_by = null, trash_reason = null where id = $1`, [trashed.id]);
      assert.equal((await getRecap(pool, v, Y, now))!.raised.challenges, 5);

      // ── Highlights (§48.5) ────────────────────────────────────────────────────────────
      const h = (await getRecap(pool, v, Y, now))!.highlights;
      const kinds = Object.fromEntries(h.map((x) => [x.kind, x]));
      assert.equal(kinds.most_liked?.number, `CH-${a.number}`, "the rejected one has more likes but never wins");
      assert.equal(kinds.most_liked?.figure, 2);
      assert.equal(kinds.first_implemented?.number, `SOL-${sol.number}`);
      assert.equal(kinds.first_implemented?.figure, null);
      assert.equal(kinds.first_implemented?.date, "2004-09-01T00:00:00.000Z");
      assert.equal(kinds.widest_reach?.number, `CH-${anon.number}`);
      assert.equal(kinds.widest_reach?.anonymous, true, "an anonymous winner is tagged");
      assert.equal(kinds.most_hyped, undefined, "hype off → no most hyped");
      assert.ok(!h.some((x) => x.number === `CH-${rej.number}`));

      // Hype on: the tile and the highlight appear.
      await setSetting("hype_enabled", true);
      await pool.query(`insert into hypes (user_id, parent_type, parent_id, weight, created_at) values ($1, 'challenge', $2, 2, '2004-08-10T00:00:00Z')`, [fan, a.id]);
      const rh = (await getRecap(pool, v, Y, now))!;
      assert.equal(rh.along.hypes, 1);
      assert.equal(rh.highlights.find((x) => x.kind === "most_hyped")?.figure, 2);
      await setSetting("hype_enabled", false);

      // ── Ranks (§48.6) ─────────────────────────────────────────────────────────────────
      // Ten colleagues with 5 org challenges each in 2004: my 5 named ones (A, rejected/duplicate
      // don't count, the anonymous one never counts, the restored one does) leave me at 11 → no line.
      for (let i = 0; i < 10; i++) {
        const u = await mkUser(`r${i}`);
        for (let k = 0; k < 5; k++) await mkChallenge(u, { created: `2004-0${1 + (k % 9)}-1${i % 10}T00:00:00Z` });
      }
      const board = await getYearLeaderboard(pool, "challenges_submitted", Y, 50);
      const mine = board.find((e) => e.userId === me);
      assert.equal(mine?.count, 2, "A and the restored one — not the anonymous, rejected or duplicate ones");
      clearLeaderboardCache(); // the year's boards are cached as the leaderboard's are
      const rr = (await getRecap(pool, v, Y, now))!;
      assert.equal(rr.ranks.find((x) => x.metric === "challenges_submitted"), undefined, "place 11 → nothing");
      assert.equal(rr.ranks.find((x) => x.metric === "solutions_implemented")?.place, 1);
      assert.ok(rr.ranks.every((x) => x.place >= 1 && x.place <= 10));
      assert.ok(!rr.ranks.some((x) => x.metric === "points"), "gamification off → no points place");

      // ── 404s (§48.12) ─────────────────────────────────────────────────────────────────
      assert.equal(await getRecap(pool, v, 2002, now), null, "before the account");
      assert.equal(await getRecap(pool, v, 2027, now), null, "not open yet");
      const fresh = await mkUser("fresh", "2026-03-01T00:00:00Z");
      assert.equal(await getRecap(pool, await viewer(fresh), 2026, at("2026-11-30T23:00:00Z")), null, "2026 opens on 1 December");
      assert.deepEqual(await meYearInReview(pool, fresh, at("2026-11-30T23:00:00Z")), { year: null });
      const emptyRecap = (await getRecap(pool, await viewer(fresh), 2026, now))!;
      assert.equal(emptyRecap.empty, true);
      assert.equal(emptyRecap.final, false);
      await setSetting(YEAR_IN_REVIEW_ENABLED_KEY, false);
      assert.equal(await getRecap(pool, v, Y, now), null, "feature off");
      assert.equal(await meYearInReview(pool, me, now), null);
      assert.equal(await isRecapYear(pool, me, Y, now), false);
      await setSetting(YEAR_IN_REVIEW_ENABLED_KEY, true);
      assert.deepEqual(await meYearInReview(pool, me, now), { year: 2026 });

      // ── Markers (§48.7) ───────────────────────────────────────────────────────────────
      assert.equal(await dashboardYearInReview(pool, me, now), null, "not told yet → no card");
      await pool.query(`update users set year_in_review_announced = 2026 where id = $1`, [me]);
      await writeYearInReviewReady(pool, me, 2026);
      assert.deepEqual(await dashboardYearInReview(pool, me, now), { year: 2026 });
      assert.equal(await dashboardYearInReview(pool, me, at("2027-02-01T00:00:00Z")), null, "the window closed");
      await markRecapSeen(pool, me, 2026);
      assert.equal(await dashboardYearInReview(pool, me, now), null, "opened → card gone");
      const { rows: inbox } = await pool.query<{ read_at: Date | null; payload: Record<string, unknown> }>(
        `select read_at, payload from notifications where user_id = $1 and type = 'year_in_review'`,
        [me],
      );
      assert.equal(inbox.length, 1);
      assert.ok(inbox[0]!.read_at, "the seen call reads the inbox row");
      assert.equal(inbox[0]!.payload.link, "/year-in-review/2026");
      await markRecapSeen(pool, me, Y);
      const { rows: marker } = await pool.query<{ s: number }>(`select year_in_review_seen as s from users where id = $1`, [me]);
      assert.equal(marker[0]!.s, 2026, "never lowered");

      // Erasure resets both markers.
      const { scrubUser } = await import("../../users/store");
      await scrubUser(pool, fan, me);
      const { rows: after } = await pool.query<{ a: number | null; s: number | null; scrubbed: boolean }>(
        `select year_in_review_announced as a, year_in_review_seen as s, scrubbed_at is not null as scrubbed from users where id = $1`,
        [me],
      );
      assert.equal(after[0]!.scrubbed, true);
      assert.deepEqual([after[0]!.a, after[0]!.s], [null, null]);
    } finally {
      for (const row of settings.rows) await setSetting(row.key, row.value === true);
      await pool.end();
    }
  },
);
