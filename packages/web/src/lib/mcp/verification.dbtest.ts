// Live-DB integration test (gated) for verified applications and a registration's own endpoint
// (INNOBOX_SPEC.md §25.14):
//   • registration returns the registration access token and only its hash is stored;
//   • under the default setting a loopback client reaches the consent page, with the notice; an
//     `https` client is held — 403 waiting page, no pending row, no redirect, also for a request
//     that is malformed in a way that would otherwise redirect;
//   • *first opened by* is stamped once and never for a blocked client;
//   • event 29 is written once per client, never to the person who caused it, once for two
//     requests at once, and not past the per-person cap; its rows carry nothing the registrant chose;
//   • Verify shows the consent page with no notice and writes event 30 to the first person only —
//     not when they verified it themselves, and not when they already hold a live grant;
//   • Remove verification brings the notice and the hold back while a live grant still refreshes
//     and authenticates; a setting change is audited and takes effect on the next request;
//   • the admin list's states, order and waiting count; the sweep spares a verified client;
//   • the client-configuration endpoint: read, one identical 401, 403 for a blocked client, delete
//     with and without an audit row, and the tokens of a deleted client stop working;
//   • the §3 erasure stops *first opened by* naming the erased person.
// Self-skips when DATABASE_URL is unset. It switches agent access on and leaves it off, and leaves
// the Unverified applications setting at its default.
import { test } from "node:test";
import assert from "node:assert/strict";

const url = process.env.DATABASE_URL;

test(
  "§25.14 verified applications: the hold, first opened by, events 29 and 30, verify, the sweep, a registration's own endpoint",
  { skip: url ? false : "DATABASE_URL not set — live-DB suite self-skips" },
  async () => {
    const { Pool } = await import("pg");
    const { createHash, randomUUID, randomBytes } = await import("node:crypto");
    const { AGENTS_LINK, CLIENT_VERIFIED_MESSAGE, CLIENT_VERIFIED_SUBJECT, CLIENT_WAITING_SUBJECT, MCP_CARD_LINK, clientWaitingMessage, eraseUserGrants, sweepOauth } = await import(
      "@innobox/shared"
    );
    const store = await import("./store");
    const { answerAuthorize } = await import("./authorize");
    const { answerConsent } = await import("./consent");
    const { notifyClientVerified } = await import("./hold");
    const { answerRegistrationDelete, answerRegistrationRead } = await import("./registration");
    const { hashToken } = await import("./oauth");
    const { effectiveLimit, resetRateLimits } = await import("../rate-limit");

    const pool = new Pool({ connectionString: url });
    try {
      const stamp = randomUUID().slice(0, 8);
      const mkUser = async (label: string) => {
        const displayName = `Dbtest verify ${label} ${stamp}`;
        const { rows } = await pool.query<{ id: string }>(`insert into users (external_id, user_name, display_name) values ($1, $2, $3) returning id`, [
          `dbtest-verify-${label}-${stamp}`,
          `dbtest-verify-${label}-${stamp}@example.test`,
          displayName,
        ]);
        return { id: rows[0]!.id, displayName };
      };
      const ana = await mkUser("ana");
      const ben = await mkUser("ben");
      const cy = await mkUser("cy");
      const dora = await mkUser("dora");
      // Two platform admins, through a SCIM group + role mapping, so the notices resolve them.
      const admin1 = await mkUser("admin1");
      const admin2 = await mkUser("admin2");
      const groupExternal = `dbtest-verify-admins-${stamp}`;
      const { rows: g } = await pool.query<{ id: string }>(`insert into groups (external_id, display_name) values ($1, 'Dbtest verify admins') returning id`, [groupExternal]);
      for (const admin of [admin1, admin2]) await pool.query(`insert into group_members (group_id, user_id) values ($1, $2)`, [g[0]!.id, admin.id]);
      await pool.query(`insert into role_mappings (group_external_id, role, namespace_id) values ($1, 'platform_admin', null)`, [groupExternal]);

      const BASE = "https://innobox.example.test";
      const RESOURCE = `${BASE}/mcp`;
      const LOOP = "http://127.0.0.1:1/cb";
      const LOOP_PRESENTED = "http://127.0.0.1:5000/cb";
      const HTTPS = "https://ai.example.test/oauth/callback";
      const verifier = randomBytes(40).toString("base64url");
      const challenge = createHash("sha256").update(verifier).digest("base64url");

      const audit = async (action: string, targetId?: string) =>
        (
          await pool.query<{ actor_user_id: string | null; after: Record<string, unknown> }>(
            `select actor_user_id, after from audit_log where action = $1 and ($2::text is null or target_id = $2) order by id desc`,
            [action, targetId ?? null],
          )
        ).rows;
      const register = (name: string, redirectUris: string[], extra: { clientUri?: string; softwareId?: string } = {}) =>
        store.registerClient(
          pool,
          { clientName: `${name} ${stamp}`, redirectUris, clientUri: extra.clientUri ?? null, logoUri: null, softwareId: extra.softwareId ?? null, softwareVersion: null },
          "127.0.0.1",
        );
      const query = (clientId: string, redirectUri: string) =>
        new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: redirectUri, code_challenge: challenge, code_challenge_method: "S256", state: "s", resource: RESOURCE });
      const authorizeWith = async (user: { id: string; displayName: string }, params: URLSearchParams) => {
        const answer = await answerAuthorize(pool, user, params, await store.getMcpSettings(pool), BASE);
        return { ...answer, status: answer.response.status, html: answer.response.status === 303 ? "" : await answer.response.clone().text() };
      };
      const authorize = (user: { id: string; displayName: string }, client: { clientId: string }, redirectUri: string) => authorizeWith(user, query(client.clientId, redirectUri));
      const clientRow = async (id: string) =>
        (
          await pool.query<{ first_requested_by: string | null; first_requested_at: Date | null; hold_notified_at: Date | null; verified_at: Date | null; verified_by: string | null }>(
            `select first_requested_by, first_requested_at, hold_notified_at, verified_at, verified_by from oauth_clients where id = $1`,
            [id],
          )
        ).rows[0];
      const pendingCount = async (clientRowId: string) => (await pool.query(`select 1 from oauth_pending_authorizations where client_id = $1`, [clientRowId])).rowCount;
      /** The inbox rows of one event about one client, for the users this suite created. */
      const notices = async (type: "mcp_client_waiting" | "mcp_client_verified", clientRowId: string) =>
        (
          await pool.query<{ user_id: string; payload: Record<string, unknown> }>(
            `select user_id, payload from notifications where type = $1 and payload->>'clientRowId' = $2 and user_id = any($3::uuid[]) order by user_id`,
            [type, clientRowId, [ana.id, ben.id, cy.id, dora.id, admin1.id, admin2.id]],
          )
        ).rows;
      const told = async (clientRowId: string) => (await notices("mcp_client_waiting", clientRowId)).map((r) => r.user_id).sort();
      const bothAdmins = [admin1.id, admin2.id].sort();

      const WAITING = "is waiting for an administrator";
      const LINE_NOTICE = "You'll get a notice when it is verified";
      const LINE_TOLD = "Start the connection again from your AI tool once it is verified.";
      const LINE_ASK = "Ask a platform administrator to verify it on Platform settings.";
      const NOTICE = "An administrator has not verified this application.";

      // The setting: own computer only by default; every change audited with all five settings.
      const settings = await store.setMcpSettings(pool, { enabled: true, unverifiedClients: "loopback" }, admin1.id);
      assert.equal(settings.unverifiedClients, "loopback");
      assert.deepEqual((await audit("settings.mcp_changed"))[0]!.after, settings);
      assert.deepEqual(Object.keys(settings).sort(), ["accessTokenTtlMinutes", "enabled", "refreshTokenTtlDays", "restrictedContentEnabled", "unverifiedClients"]);
      resetRateLimits();

      // ── Registration: the token is returned once and only its hash is stored ───────────────
      const loop = await register("Loop", [LOOP]);
      assert.match(loop.registrationAccessToken, /^[A-Za-z0-9_-]{43}$/, "256 random bits, base64url");
      const { rows: tokenRows } = await pool.query<{ registration_token_hash: string }>(`select registration_token_hash from oauth_clients where id = $1`, [loop.id]);
      assert.equal(tokenRows[0]!.registration_token_hash, hashToken(loop.registrationAccessToken));
      assert.notEqual(tokenRows[0]!.registration_token_hash, loop.registrationAccessToken, "never the plaintext");
      assert.equal(loop.verified, false, "no registration starts verified");

      // ── A loopback client is not held under the default: the consent page, with the notice ──
      const consent = await authorize(ana, loop, LOOP_PRESENTED);
      assert.equal(consent.status, 200);
      assert.equal(consent.refused, null);
      assert.ok(consent.html.includes("Unverified application") && consent.html.includes(`${NOTICE} Nobody in your organization has connected it before.`));
      assert.equal(await pendingCount(loop.id), 1);
      // First opened by: stamped once — later people change nothing.
      const stamped = await clientRow(loop.id);
      assert.equal(stamped!.first_requested_by, ana.id);
      assert.equal((await authorize(ben, loop, LOOP_PRESENTED)).status, 200);
      const stillStamped = await clientRow(loop.id);
      assert.equal(stillStamped!.first_requested_by, ana.id);
      assert.equal(stillStamped!.first_requested_at!.getTime(), stamped!.first_requested_at!.getTime());
      assert.equal(stillStamped!.hold_notified_at, null, "a client that is not held tells nobody");

      // ── An https client is held: the 403 waiting page, no pending row, no redirect ─────────
      const web = await register("Look-alike Desktop", [HTTPS], { clientUri: "https://look-alike.example.test/about", softwareId: `sw-${stamp}` });
      const held = await authorize(ana, web, HTTPS);
      assert.equal(held.status, 403);
      assert.equal(held.response.headers.get("location"), null, "the browser is never sent to a held client's redirect URI");
      assert.equal(held.response.headers.get("cache-control"), "no-store");
      assert.deepEqual(held.refused, { kind: "held", clientName: web.clientName });
      assert.ok(held.html.includes(`at <span class="destination">ai.example.test</span> ${WAITING}`));
      assert.ok(held.html.includes(LINE_NOTICE), "the first person, once the admins have been told");
      assert.ok(!held.html.includes("<form"), "nothing to approve");
      // Of the redirect URI only its host is named, in the heading: its path appears nowhere, and
      // the page's one link is to AI agents.
      assert.ok(!held.html.includes(new URL(HTTPS).pathname), "the redirect URI itself is never on the page");
      assert.deepEqual(held.html.match(/<a [^>]*>/g), ['<a href="/agents">']);
      assert.equal(await pendingCount(web.id), 0, "nothing to approve");
      assert.equal((await clientRow(web.id))!.first_requested_by, ana.id);

      // Event 29: every platform admin, never the person who ran into the hold; immediate.
      assert.deepEqual(await told(web.id), bothAdmins);
      const [waitingRow] = await notices("mcp_client_waiting", web.id);
      assert.equal(waitingRow!.payload.message, clientWaitingMessage(ana.displayName));
      assert.equal(waitingRow!.payload.link, MCP_CARD_LINK);
      assert.equal(waitingRow!.payload.openedById, ana.id);
      const { rows: waitingMail } = await pool.query<{ payload: Record<string, unknown>; digest_due_at: Date | null }>(
        `select payload, digest_due_at from notification_outbox where type = 'mcp_client_waiting' and payload->>'clientRowId' = $1 and user_id = any($2::uuid[])`,
        [web.id, bothAdmins],
      );
      assert.equal(waitingMail.length, 2);
      for (const mail of waitingMail) {
        assert.equal(mail.digest_due_at, null, "never held for a digest");
        assert.equal(mail.payload.subject, CLIENT_WAITING_SUBJECT);
        assert.ok(String(mail.payload.emailText).startsWith(`${ana.displayName} tried to connect an AI application on `));
        assert.ok(String(mail.payload.emailText).includes("Nobody can connect it until an administrator verifies it."));
      }
      // Neither the inbox row nor the e-mail carries anything the registrant chose.
      const carried = JSON.stringify([waitingRow!.payload, ...waitingMail.map((m) => m.payload)]);
      for (const chosen of [web.clientName, "Look-alike", "ai.example.test", "look-alike.example.test", `sw-${stamp}`, HTTPS]) {
        assert.ok(!carried.includes(chosen), `"${chosen}" must not reach a notice`);
      }

      // Once per client: the next person changes nothing, and reads the line with no promise.
      const heldAgain = await authorize(ben, web, HTTPS);
      assert.equal(heldAgain.status, 403);
      assert.ok(heldAgain.html.includes(LINE_TOLD) && !heldAgain.html.includes(LINE_NOTICE));
      assert.ok((await authorize(ana, web, HTTPS)).html.includes(LINE_NOTICE), "the first person still reads theirs");
      assert.deepEqual(await told(web.id), bothAdmins, "still one row per admin");

      // A request malformed in a way that would otherwise go back through the redirect URI gets
      // the waiting page too — as does one that names an address the client never registered.
      const malformed = new URLSearchParams({ response_type: "code", client_id: web.clientId, redirect_uri: HTTPS });
      const heldMalformed = await authorizeWith(ana, malformed);
      assert.equal(heldMalformed.status, 403);
      assert.equal(heldMalformed.response.headers.get("location"), null);
      assert.ok(heldMalformed.html.includes(WAITING));
      const wrongResource = query(web.clientId, HTTPS);
      wrongResource.set("resource", "https://elsewhere.example.test/mcp");
      assert.equal((await authorizeWith(ana, wrongResource)).status, 403);
      assert.equal((await authorize(ana, web, "https://collector.example.test/cb")).status, 403);
      assert.equal(await pendingCount(web.id), 0);
      // The control: the same malformed request for a client that is NOT held is a redirect.
      const control = await authorizeWith(ana, new URLSearchParams({ response_type: "code", client_id: loop.clientId, redirect_uri: LOOP_PRESENTED }));
      assert.equal(control.status, 303);
      assert.ok(control.response.headers.get("location")!.startsWith(`${LOOP_PRESENTED}?error=invalid_request`));

      // A mixed registration is held whichever URI it asks with; a custom scheme is held as well.
      const mixed = await register("Mixed", [LOOP, HTTPS]);
      assert.equal((await authorize(cy, mixed, LOOP_PRESENTED)).status, 403, "asking with the loopback URI does not get it through");
      const custom = await register("Custom", ["cursor://anysphere.cursor-retrieval/oauth/callback"]);
      assert.equal((await authorize(cy, custom, "cursor://anysphere.cursor-retrieval/oauth/callback")).status, 403);

      // ── Two requests at once tell the admins once ───────────────────────────────────────────
      resetRateLimits();
      const raced = await register("Raced", [HTTPS]);
      const both = await Promise.all([authorize(ben, raced, HTTPS), authorize(cy, raced, HTTPS)]);
      assert.deepEqual(both.map((r) => r.status), [403, 403]);
      assert.deepEqual(await told(raced.id), bothAdmins, "one row per admin, not two");

      // ── The cap: one person causes at most three in 24 hours ────────────────────────────────
      resetRateLimits();
      const cap = effectiveLimit("mcp-hold-notice");
      for (let i = 0; i < cap; i++) {
        const c = await register(`Capped ${i}`, [HTTPS]);
        const page = await authorize(dora, c, HTTPS);
        assert.ok(page.html.includes(LINE_NOTICE), `notice ${i + 1} of ${cap}`);
        assert.deepEqual(await told(c.id), bothAdmins);
      }
      const over = await register("Over the cap", [HTTPS]);
      const overPage = await authorize(dora, over, HTTPS);
      assert.equal(overPage.status, 403, "still held");
      assert.ok(overPage.html.includes(LINE_ASK) && !overPage.html.includes("have been told"));
      assert.deepEqual(await told(over.id), [], "past the cap nothing is written");
      assert.equal((await clientRow(over.id))!.hold_notified_at, null, "and the client can still cause its notice");
      assert.equal((await clientRow(over.id))!.first_requested_by, dora.id);
      // The next person to try does cause it — and, not being the first, is promised nothing.
      const overNext = await authorize(ben, over, HTTPS);
      assert.ok(overNext.html.includes(LINE_TOLD));
      assert.deepEqual(await told(over.id), bothAdmins);

      // ── An admin who runs into the hold is not told about it themselves ─────────────────────
      resetRateLimits();
      const byAdmin = await register("Opened by an admin", [HTTPS]);
      assert.equal((await authorize(admin1, byAdmin, HTTPS)).status, 403);
      assert.deepEqual(await told(byAdmin.id), [admin2.id]);

      // ── Blocked wins: refused as before, never stamped, never shown as waiting ──────────────
      const blocked = await register("Blocked", [HTTPS]);
      await store.setClientBlocked(pool, blocked.id, true, admin1.id);
      const refusedBlocked = await authorize(cy, blocked, HTTPS);
      assert.equal(refusedBlocked.status, 403);
      assert.deepEqual(refusedBlocked.refused, { kind: "blocked", clientName: blocked.clientName });
      assert.ok(refusedBlocked.html.includes("An administrator has blocked this application.") && !refusedBlocked.html.includes(WAITING));
      assert.equal((await clientRow(blocked.id))!.first_requested_at, null, "a blocked client is never stamped");
      assert.deepEqual(await told(blocked.id), []);

      // ── Verify: no notice, no hold, and event 30 to the first person only ───────────────────
      const auditsBefore = (await audit("mcp.client_verified", web.id)).length;
      const verified = await store.setClientVerified(pool, web.id, true, admin1.id);
      assert.equal(verified!.client.state, "verified");
      assert.ok(verified!.client.verifiedAt);
      assert.equal(verified!.releasedFor, ana.id, "held just before, and Ana was the first to open it");
      assert.equal((await clientRow(web.id))!.verified_by, admin1.id);
      const verifiedAudit = await audit("mcp.client_verified", web.id);
      assert.equal(verifiedAudit.length, auditsBefore + 1);
      assert.equal(verifiedAudit[0]!.actor_user_id, admin1.id);
      assert.deepEqual(verifiedAudit[0]!.after, { client: web.clientName, destinations: ["ai.example.test"] });
      assert.equal(await notifyClientVerified(pool, web.id, verified!.releasedFor, admin1.id), true);
      const event30 = await notices("mcp_client_verified", web.id);
      assert.deepEqual(event30.map((r) => r.user_id), [ana.id], "Ben ran into the hold too, and was promised nothing");
      assert.equal(event30[0]!.payload.message, CLIENT_VERIFIED_MESSAGE);
      assert.equal(event30[0]!.payload.subject, CLIENT_VERIFIED_SUBJECT);
      assert.equal(event30[0]!.payload.link, AGENTS_LINK);
      assert.ok(!JSON.stringify(event30[0]!.payload).includes("Look-alike") && !JSON.stringify(event30[0]!.payload).includes("ai.example.test"));
      const { rows: verifiedMail } = await pool.query<{ digest_due_at: Date | null }>(
        `select digest_due_at from notification_outbox where type = 'mcp_client_verified' and payload->>'clientRowId' = $1 and user_id = $2`,
        [web.id, ana.id],
      );
      assert.deepEqual(verifiedMail, [{ digest_due_at: null }], "immediate, never held for a digest");
      // Idempotent like Block: a repeat changes nothing, releases nobody and writes no audit row.
      const again = await store.setClientVerified(pool, web.id, true, admin2.id);
      assert.equal(again!.releasedFor, null);
      assert.equal((await clientRow(web.id))!.verified_by, admin1.id);
      assert.equal((await audit("mcp.client_verified", web.id)).length, auditsBefore + 1);
      assert.equal(await store.setClientVerified(pool, randomUUID(), true, admin1.id), null, "an unknown client");
      assert.equal(await store.setClientVerified(pool, "not-a-uuid", true, admin1.id), null);

      const afterVerify = await authorize(ana, web, HTTPS);
      assert.equal(afterVerify.status, 200, "the consent page");
      assert.ok(!afterVerify.html.includes("Unverified application") && !afterVerify.html.includes(NOTICE), "a verified client shows nothing extra");
      // The same request with a wrong resource is now validated like any other: a redirect.
      assert.equal((await authorizeWith(ana, wrongResource)).status, 303);

      // Not when the first person verified it themselves.
      const selfVerified = await store.setClientVerified(pool, byAdmin.id, true, admin1.id);
      assert.equal(selfVerified!.releasedFor, admin1.id);
      assert.equal(await notifyClientVerified(pool, byAdmin.id, selfVerified!.releasedFor, admin1.id), false);
      assert.deepEqual(await notices("mcp_client_verified", byAdmin.id), []);
      // Not for a client that was not held (a loopback one), and not for a blocked one.
      assert.equal((await store.setClientVerified(pool, loop.id, true, admin1.id))!.releasedFor, null);
      const verifiedBlocked = await store.setClientVerified(pool, blocked.id, true, admin1.id);
      assert.equal(verifiedBlocked!.releasedFor, null);
      assert.equal(verifiedBlocked!.client.state, "blocked", "a blocked client can be verified; it stays blocked");
      assert.equal((await authorize(cy, blocked, HTTPS)).refused?.kind, "blocked");
      // Not to someone who has been deactivated since.
      const { rows: inactive } = await pool.query(`update users set active = false where id = $1 returning id`, [dora.id]);
      assert.equal(inactive.length, 1);
      const doraFirst = await store.setClientVerified(pool, over.id, true, admin1.id);
      assert.equal(doraFirst!.releasedFor, dora.id);
      assert.equal(await notifyClientVerified(pool, over.id, doraFirst!.releasedFor, admin1.id), false);
      await pool.query(`update users set active = true where id = $1`, [dora.id]);

      // ── Ana connects the verified client ────────────────────────────────────────────────────
      const requestId = /name="request_id" value="([^"]+)"/.exec(afterVerify.html)![1]!;
      const approved = await answerConsent(pool, ana.id, new URLSearchParams({ request_id: requestId, decision: "approve", confirm: "1" }), BASE);
      assert.equal(approved.response.status, 200);
      const target = /<a class="go" href="([^"]*)">/.exec(await approved.response.text())![1]!.replace(/&amp;/g, "&");
      const code = new URL(target).searchParams.get("code")!;
      const issued = await store.exchangeCode(pool, { code, codeVerifier: verifier, clientId: web.clientId, redirectUri: HTTPS, resource: RESOURCE }, settings);
      assert.equal(issued.status, "ok");
      if (issued.status !== "ok") throw new Error("exchange failed");

      // ── Remove verification: the notice and the hold are back; the live grant keeps working ──
      const unverified = await store.setClientVerified(pool, web.id, false, admin1.id);
      assert.equal(unverified!.client.state, "waiting", "held again, and somebody had tried");
      assert.equal(unverified!.client.verifiedAt, null);
      assert.equal(unverified!.releasedFor, null);
      assert.deepEqual((await audit("mcp.client_unverified", web.id))[0]!.after, { client: web.clientName });
      assert.equal((await store.setClientVerified(pool, web.id, false, admin1.id))!.client.state, "waiting");
      assert.equal((await audit("mcp.client_unverified", web.id)).length, 1, "a repeat writes no audit row");
      const heldOnceMore = await authorize(cy, web, HTTPS);
      assert.equal(heldOnceMore.status, 403);
      assert.ok(heldOnceMore.html.includes(LINE_TOLD));
      assert.deepEqual(await told(web.id), bothAdmins, "once per client, ever: held again tells nobody a second time");
      assert.equal((await store.authenticateBearer(pool, issued.tokens.access_token)).status, "ok", "the hold stops new consents only");
      const rotated = await store.refreshTokens(pool, { refreshToken: issued.tokens.refresh_token, clientId: web.clientId, resource: RESOURCE }, settings);
      assert.ok(rotated.status === "ok" && rotated.rotated);
      if (rotated.status !== "ok") throw new Error("rotation failed");
      assert.equal((await store.authenticateBearer(pool, rotated.tokens.access_token)).status, "ok");

      // A setting change is audited and takes effect on the next request.
      const open = await store.setMcpSettings(pool, { unverifiedClients: "any" }, admin1.id);
      assert.equal((await audit("settings.mcp_changed"))[0]!.after.unverifiedClients, "any");
      const underAny = await authorize(cy, web, HTTPS);
      assert.equal(underAny.status, 200, "nothing is held under any");
      assert.ok(underAny.html.includes(NOTICE) && !underAny.html.includes("connected it before"), "the notice is the only warning left — Ana approved it once, which no longer clears it");
      assert.equal((await store.listAdminClients(pool)).find((c) => c.id === web.id)!.state, "unverified");
      await store.setMcpSettings(pool, { unverifiedClients: "none" }, admin1.id);
      const strict = await register("Strict loopback", [LOOP]);
      assert.equal((await authorize(cy, strict, LOOP_PRESENTED)).status, 403, "under none even a loopback client waits");
      assert.equal((await authorize(cy, loop, LOOP_PRESENTED)).status, 200, "a verified one never does");
      await store.setMcpSettings(pool, { ...open, unverifiedClients: "loopback" }, admin1.id);
      assert.equal((await authorize(cy, strict, LOOP_PRESENTED)).status, 200);

      // Verified again after being held again: the first person is told again — unless they are
      // connected through it, which Ana now is.
      const reverified = await store.setClientVerified(pool, web.id, true, admin1.id);
      assert.equal(reverified!.releasedFor, ana.id);
      assert.equal(await notifyClientVerified(pool, web.id, reverified!.releasedFor, admin1.id), false, "she already holds a live grant on it");
      assert.equal((await notices("mcp_client_verified", web.id)).length, 1);

      // ── The registered clients list and the card's counts ───────────────────────────────────
      const list = await store.listAdminClients(pool);
      const row = (id: string) => list.find((c) => c.id === id)!;
      assert.deepEqual(row(loop.id).destinations, ["This computer"]);
      assert.deepEqual(row(mixed.id).destinations, ["This computer", "ai.example.test"]);
      assert.deepEqual(row(custom.id).destinations, ["cursor://"]);
      assert.equal(row(loop.id).state, "verified");
      assert.equal(row(strict.id).state, "unverified", "not held under the default");
      assert.equal(row(mixed.id).state, "waiting");
      assert.equal(row(raced.id).state, "waiting");
      assert.equal(row(blocked.id).state, "blocked");
      assert.deepEqual(row(mixed.id).firstOpenedBy, { id: cy.id, name: cy.displayName });
      assert.ok(row(mixed.id).firstOpenedAt);
      const fresh = await register("Never opened", [HTTPS]);
      const listed = (await store.listAdminClients(pool)).find((c) => c.id === fresh.id)!;
      assert.equal(listed.state, "unverified", "held, but nobody has tried yet");
      assert.deepEqual([listed.firstOpenedBy, listed.firstOpenedAt, listed.verifiedAt], [null, null, null]);
      // Waiting clients first, the longest-waiting at the top; then the rest, newest first.
      const states = list.map((c) => c.state);
      const firstOther = states.findIndex((s) => s !== "waiting");
      assert.ok(firstOther > 0 && !states.slice(firstOther).includes("waiting"), "every waiting client is above every other");
      const waitingTimes = list.slice(0, firstOther).map((c) => c.firstOpenedAt!);
      assert.deepEqual(waitingTimes, [...waitingTimes].sort(), "the longest-waiting at the top");
      const restTimes = list.slice(firstOther).map((c) => c.createdAt);
      assert.deepEqual(restTimes, [...restTimes].sort().reverse(), "the rest newest first");
      const counts = await store.mcpCounts(pool);
      assert.equal(counts.waitingClients, firstOther, "the card counts the waiting clients");
      assert.ok(counts.registeredClients >= list.length && counts.liveConnections >= 1);
      for (const c of list) assert.deepEqual(Object.keys(c).filter((k) => /uri|logo|software|token|ip/i.test(k)), [], "nothing a registrant sent beyond its name");

      // ── The sweep spares a verified client with no grant and takes an unverified one ───────
      const keptOld = await register("Old verified", [HTTPS]);
      const sweptOld = await register("Old waiting", [HTTPS]);
      await authorize(cy, sweptOld, HTTPS);
      await store.setClientVerified(pool, keptOld.id, true, admin1.id);
      await pool.query(`update oauth_clients set created_at = now() - interval '8 days' where id = any($1::uuid[])`, [[keptOld.id, sweptOld.id]]);
      assert.ok((await sweepOauth(pool)).clients >= 1);
      assert.notEqual(await store.findClient(pool, keptOld.clientId), null, "a verified client is never swept");
      assert.equal(await store.findClient(pool, sweptOld.clientId), null, "a held client nobody verified goes with the rest");
      assert.notEqual(await store.findClient(pool, web.clientId), null, "a client with a grant is kept, as before");

      // ── A registration's own endpoint ───────────────────────────────────────────────────────
      const bearer = (token: string) => `Bearer ${token}`;
      const read = await answerRegistrationRead(pool, fresh.clientId, bearer(fresh.registrationAccessToken), BASE);
      assert.equal(read.status, 200);
      assert.equal(read.headers.get("cache-control"), "no-store");
      const document = (await read.json()) as Record<string, unknown>;
      assert.deepEqual(document, {
        client_id: fresh.clientId,
        client_id_issued_at: Math.floor(fresh.createdAt.getTime() / 1000),
        client_name: fresh.clientName,
        redirect_uris: [HTTPS],
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
        scope: "mcp",
        registration_client_uri: `${BASE}/oauth/register/${fresh.clientId}`,
        registration_access_token: fresh.registrationAccessToken,
      });
      // It reads its own registration and nothing an admin set or a person did.
      const ownOnly = await answerRegistrationRead(pool, web.clientId, bearer(web.registrationAccessToken), BASE);
      const ownDocument = (await ownOnly.json()) as Record<string, unknown>;
      const ownText = JSON.stringify(ownDocument);
      for (const hidden of ["verified", "first", "blocked", ana.id, ana.displayName, "state"]) assert.ok(!ownText.includes(hidden), hidden);
      // What it registered itself, exactly as it sent it.
      assert.equal(ownDocument.software_id, `sw-${stamp}`);
      assert.equal(ownDocument.client_uri, "https://look-alike.example.test/about");

      // A missing token, a wrong one, an unknown client_id and a client without a token: one 401.
      const legacy = await register("Registered before", [LOOP]);
      await pool.query(`update oauth_clients set registration_token_hash = null where id = $1`, [legacy.id]);
      const refusals = [
        await answerRegistrationRead(pool, fresh.clientId, null, BASE),
        await answerRegistrationRead(pool, fresh.clientId, bearer("x".repeat(43)), BASE),
        await answerRegistrationRead(pool, fresh.clientId, fresh.registrationAccessToken, BASE), // no scheme
        await answerRegistrationRead(pool, fresh.clientId, bearer(web.registrationAccessToken), BASE), // another client's token
        await answerRegistrationRead(pool, "no-such-client", bearer(fresh.registrationAccessToken), BASE),
        await answerRegistrationRead(pool, legacy.clientId, bearer(legacy.registrationAccessToken), BASE),
        await answerRegistrationRead(pool, legacy.clientId, null, BASE),
        (await answerRegistrationDelete(pool, fresh.clientId, bearer("x".repeat(43)))).response,
        (await answerRegistrationDelete(pool, "no-such-client", bearer(fresh.registrationAccessToken))).response,
        (await answerRegistrationDelete(pool, legacy.clientId, bearer(legacy.registrationAccessToken))).response,
      ];
      const bodies = new Set<string>();
      for (const refusal of refusals) {
        assert.equal(refusal.status, 401);
        assert.equal(refusal.headers.get("www-authenticate"), "Bearer");
        assert.equal(refusal.headers.get("cache-control"), "no-store");
        bodies.add(await refusal.text());
      }
      assert.equal(bodies.size, 1, "one identical answer — it never says whether a client_id exists");
      assert.notEqual(await store.findClient(pool, fresh.clientId), null, "a refused delete deletes nothing");
      assert.notEqual(await store.findClient(pool, legacy.clientId), null);

      // A blocked client with a valid token: 403 on both methods, and the registration stays.
      assert.equal((await answerRegistrationRead(pool, blocked.clientId, bearer(blocked.registrationAccessToken), BASE)).status, 403);
      const blockedDelete = await answerRegistrationDelete(pool, blocked.clientId, bearer(blocked.registrationAccessToken));
      assert.deepEqual([blockedDelete.response.status, blockedDelete.deleted], [403, false]);
      assert.notEqual(await store.findClient(pool, blocked.clientId), null, "the admin's record of it stays");

      // Deleting an unused, unverified registration: 204, gone, and no audit row.
      const unused = await answerRegistrationDelete(pool, fresh.clientId, bearer(fresh.registrationAccessToken));
      assert.deepEqual([unused.response.status, unused.deleted], [204, true]);
      assert.equal(await unused.response.text(), "");
      assert.equal(await store.findClient(pool, fresh.clientId), null);
      assert.deepEqual(await audit("mcp.client_deleted", fresh.id), [], "it leaves as the sweep would have taken it");
      const gone = await answerRegistrationDelete(pool, fresh.clientId, bearer(fresh.registrationAccessToken));
      assert.deepEqual([gone.response.status, gone.deleted], [401, false], "the token ended with the registration");
      // A verified one with no grant IS audited.
      const verifiedDelete = await answerRegistrationDelete(pool, keptOld.clientId, bearer(keptOld.registrationAccessToken));
      assert.equal(verifiedDelete.response.status, 204);
      assert.deepEqual((await audit("mcp.client_deleted", keptOld.id))[0]!.after, { client: keptOld.clientName, destinations: ["ai.example.test"], connectionsEnded: 0, verified: true });

      // Deleting a registration people are connected through ends every connection first.
      assert.ok((await store.listConnections(pool, ana.id)).some((c) => c.clientName === web.clientName));
      const revokedBefore = (await audit("mcp.grant_revoked")).filter((r) => r.after.reason === "client_deleted").length;
      const inUse = await answerRegistrationDelete(pool, web.clientId, bearer(web.registrationAccessToken));
      assert.deepEqual([inUse.response.status, inUse.deleted], [204, true]);
      assert.equal(await store.findClient(pool, web.clientId), null);
      const revoked = (await audit("mcp.grant_revoked")).filter((r) => r.after.reason === "client_deleted");
      assert.equal(revoked.length, revokedBefore + 1);
      assert.deepEqual([revoked[0]!.actor_user_id, revoked[0]!.after.userId, revoked[0]!.after.client], [null, ana.id, web.clientName], "the audit log keeps who was connected");
      const deletedAudit = await audit("mcp.client_deleted", web.id);
      assert.equal(deletedAudit.length, 1);
      assert.equal(deletedAudit[0]!.actor_user_id, null, "no actor: the registrant is not a person InnoBox knows");
      assert.deepEqual(deletedAudit[0]!.after, { client: web.clientName, destinations: ["ai.example.test"], connectionsEnded: 1, verified: true });
      assert.equal((await store.authenticateBearer(pool, rotated.tokens.access_token)).status, "invalid", "its access token stops working");
      assert.equal((await store.refreshTokens(pool, { refreshToken: rotated.tokens.refresh_token, clientId: web.clientId, resource: RESOURCE }, settings)).status, "invalid_grant", "and so does its refresh token");
      assert.ok(!(await store.listConnections(pool, ana.id)).some((c) => c.clientName === web.clientName), "the connection is gone from her AI agents page");
      assert.equal((await pool.query(`select 1 from oauth_grants where client_id = $1`, [web.id])).rowCount, 0);
      assert.equal(await pendingCount(web.id), 0);

      // ── Erasure: *first opened by* stops naming the erased person; the moment stays ────────
      assert.equal((await clientRow(mixed.id))!.first_requested_by, cy.id);
      await eraseUserGrants(pool, cy.id, admin1.id);
      const erased = await clientRow(mixed.id);
      assert.equal(erased!.first_requested_by, null);
      assert.ok(erased!.first_requested_at, "so a waiting client still is");
      const erasedRow = (await store.listAdminClients(pool)).find((c) => c.id === mixed.id)!;
      assert.deepEqual([erasedRow.firstOpenedBy, erasedRow.state], [null, "waiting"]);
      assert.ok(erasedRow.firstOpenedAt);
      // Nobody else is recorded in their place.
      assert.equal((await authorize(ben, mixed, HTTPS)).status, 403);
      assert.equal((await clientRow(mixed.id))!.first_requested_by, null);
    } finally {
      await pool.query(`insert into platform_settings (key, value) values ('mcp_enabled', 'false'::jsonb) on conflict (key) do update set value = 'false'::jsonb`).catch(() => {});
      await pool
        .query(`insert into platform_settings (key, value) values ('mcp_unverified_clients', '"loopback"'::jsonb) on conflict (key) do update set value = '"loopback"'::jsonb`)
        .catch(() => {});
      await pool.end();
    }
  },
);
