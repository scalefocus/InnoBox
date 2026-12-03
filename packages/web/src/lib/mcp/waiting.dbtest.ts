// Live-DB integration test (gated) for what v1.33.0 left behind once registration was retired
// (INNOBOX_SPEC.md §47.16):
//   • an unknown identity URL records one waiting-list entry, stamps *first opened by* once and
//     writes event 29 once — never to the person who caused it, once for two requests at once, not
//     past the person's cap, not when that leaves nobody to tell — and no entry past the list's cap;
//     a malformed URL records nothing; the refusal page ends with the closing line for each case;
//   • an unreviewed client is stamped and notified the same way, once ever, a blocked one never;
//   • creating a `metadata` client for a waiting URL deletes the entry and writes event 30 to its
//     first opener — not when they approved it themselves, not when they are inactive; approving an
//     unreviewed client does the same, not when the first opener holds a live grant on it;
//   • Dismiss deletes an entry and writes nothing else; the card's lists and counts; the sweep
//     deletes an entry nobody asked for in 30 days and keeps a newer one; erasure clears both kinds
//     of *first opened by* and keeps the date;
//   • the client-configuration endpoint for v1.33.0 registrations: read, one identical 401, 403 when
//     blocked, 405, DELETE ending the connections and audited only for a used or approved client.
// Self-skips when DATABASE_URL is unset. It switches agent access on and leaves it off.
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";

const url = process.env.DATABASE_URL;

test(
  "§47.16 waiting for approval: the waiting list, first opened by, events 29 and 30, Dismiss, the sweep, erasure, a v1.33.0 registration's own endpoint",
  { skip: url ? false : "DATABASE_URL not set — live-DB suite self-skips" },
  async () => {
    const { Pool } = await import("pg");
    const { createHash, randomUUID, randomBytes } = await import("node:crypto");
    const { AGENTS_LINK, CLIENT_APPROVED_MESSAGE, CLIENT_APPROVED_SUBJECT, CLIENT_WAITING_SUBJECT, MCP_CARD_LINK, clientWaitingMessage, eraseUserGrants, sweepOauth } = await import(
      "@innobox/shared"
    );
    const store = await import("./store");
    const { answerAuthorize } = await import("./authorize");
    const { NOT_STARTED_LINE, WAITING_LINE } = await import("./consent-page");
    const admin_ = await import("./client-admin");
    const { REGISTRATION_ALLOW, answerRegistrationDelete, answerRegistrationRead, registrationMethodNotAllowed } = await import("./registration");
    const { hashToken } = await import("./oauth");
    const { effectiveLimit, resetRateLimits } = await import("../rate-limit");
    const { getPlatformAdminUserIds } = await import("../notify");

    const pool = new Pool({ connectionString: url });
    // The stubbed identity documents, served by path, for an approval by identity URL.
    const served = new Map<string, string>();
    const server = http.createServer((req, res) => {
      const body = served.get(req.url ?? "");
      res.writeHead(body ? 200 : 404, { "content-type": "application/json" });
      res.end(body ?? "");
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const port = (server.address() as AddressInfo).port;
    const toLocal = ((options: { path?: string | null; method?: string; headers?: http.OutgoingHttpHeaders }, onResponse: (res: http.IncomingMessage) => void) =>
      http.request({ host: "127.0.0.1", port, path: options.path, method: options.method, headers: options.headers }, onResponse)) as never;
    const fetchStub = { resolve: async () => [{ address: "20.50.2.3", family: 4 as const }], request: toLocal, log: () => {} };

    try {
      const stamp = randomUUID().slice(0, 8);
      const mkUser = async (label: string) => {
        const displayName = `Dbtest wait ${label} ${stamp}`;
        const { rows } = await pool.query<{ id: string }>(`insert into users (external_id, user_name, display_name) values ($1, $2, $3) returning id`, [
          `dbtest-wait-${label}-${stamp}`,
          `dbtest-wait-${label}-${stamp}@example.test`,
          displayName,
        ]);
        return { id: rows[0]!.id, displayName };
      };
      const ana = await mkUser("ana");
      const ben = await mkUser("ben");
      const cy = await mkUser("cy");
      const dora = await mkUser("dora");
      const eve = await mkUser("eve");
      // Two platform admins, through a SCIM group + role mapping, so the notices resolve them.
      const admin1 = await mkUser("admin1");
      const admin2 = await mkUser("admin2");
      const groupExternal = `dbtest-wait-admins-${stamp}`;
      const { rows: g } = await pool.query<{ id: string }>(`insert into groups (external_id, display_name) values ($1, 'Dbtest wait admins') returning id`, [groupExternal]);
      for (const admin of [admin1, admin2]) await pool.query(`insert into group_members (group_id, user_id) values ($1, $2)`, [g[0]!.id, admin.id]);
      await pool.query(`insert into role_mappings (group_external_id, role, namespace_id) values ($1, 'platform_admin', null)`, [groupExternal]);
      const suite = [ana, ben, cy, dora, eve, admin1, admin2].map((u) => u.id);
      const bothAdmins = [admin1.id, admin2.id].sort();

      await store.setMcpSettings(pool, { enabled: true }, admin1.id);
      resetRateLimits();

      const BASE = "https://innobox.example.test";
      const RESOURCE = `${BASE}/mcp`;
      const LOOP = "http://127.0.0.1:1/cb";
      const HTTPS = "https://ai.example.test/oauth/callback";
      const challenge = createHash("sha256").update(randomBytes(40).toString("base64url")).digest("base64url");
      const idUrl = (label: string) => `https://${label}-${stamp}.example.test/${stamp}/${label}.json`;

      const query = (clientId: string, redirectUri: string) =>
        new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: redirectUri, code_challenge: challenge, code_challenge_method: "S256", state: "s", resource: RESOURCE });
      const authorize = async (user: { id: string; displayName: string }, clientId: string, redirectUri = LOOP) => {
        const answer = await answerAuthorize(pool, user, query(clientId, redirectUri), await store.getMcpSettings(pool), BASE);
        return { ...answer, status: answer.response.status, html: await answer.response.clone().text() };
      };
      /** The closing line a refusal page shows: which of the three, or null. */
      const lineOf = (html: string) => (Object.keys(WAITING_LINE) as (keyof typeof WAITING_LINE)[]).find((k) => html.includes(WAITING_LINE[k])) ?? null;
      const entry = async (clientId: string) =>
        (
          await pool.query<{ id: string; first_requested_by: string | null; first_requested_at: Date; last_requested_at: Date; notified_at: Date | null }>(
            `select id, first_requested_by, first_requested_at, last_requested_at, notified_at from oauth_client_requests where client_id = $1`,
            [clientId],
          )
        ).rows[0];
      const clientRow = async (id: string) =>
        (
          await pool.query<{ first_requested_by: string | null; first_requested_at: Date | null; hold_notified_at: Date | null; approved_at: Date | null }>(
            `select first_requested_by, first_requested_at, hold_notified_at, approved_at from oauth_clients where id = $1`,
            [id],
          )
        ).rows[0];
      /** The inbox rows of one event about one entry or client, for this suite's people. */
      const notices = async (type: "mcp_client_waiting" | "mcp_client_verified", key: "requestId" | "clientRowId", id: string) =>
        (
          await pool.query<{ user_id: string; payload: Record<string, unknown> }>(
            `select user_id, payload from notifications where type = $1 and payload->>$2 = $3 and user_id = any($4::uuid[]) order by user_id`,
            [type, key, id, suite],
          )
        ).rows;
      const toldAbout = async (key: "requestId" | "clientRowId", id: string) => (await notices("mcp_client_waiting", key, id)).map((r) => r.user_id).sort();
      const approvedNotices = async (clientRowId: string) => notices("mcp_client_verified", "clientRowId", clientRowId);
      const audit = async (action: string, targetId: string) =>
        (await pool.query<{ actor_user_id: string | null; after: Record<string, unknown> }>(`select actor_user_id, after from audit_log where action = $1 and target_id = $2 order by id desc`, [action, targetId]))
          .rows;
      /** A client that registered itself under v1.33.0: unapproved unless said, with a token. */
      const seedRegistered = async (label: string, redirectUris: string[], opts: { approvedBy?: string; blocked?: boolean; token?: boolean; extra?: boolean } = {}) => {
        const token = randomBytes(32).toString("base64url");
        const clientId = `dbtest-wait-${label}-${stamp}`;
        const clientName = `Wait ${label} ${stamp}`;
        const { rows } = await pool.query<{ id: string; created_at: Date }>(
          `insert into oauth_clients (client_id, client_name, redirect_uris, source, approved_at, approved_by_user_id, blocked_at, registration_token_hash, client_uri, software_id)
           values ($1, $2, $3, 'self_registered', $4, $5, $6, $7, $8, $9) returning id, created_at`,
          [
            clientId,
            clientName,
            redirectUris,
            opts.approvedBy ? new Date() : null,
            opts.approvedBy ?? null,
            opts.blocked ? new Date() : null,
            opts.token === false ? null : hashToken(token),
            opts.extra ? "https://look-alike.example.test/about" : null,
            opts.extra ? `sw-${stamp}` : null,
          ],
        );
        return { id: rows[0]!.id, createdAt: rows[0]!.created_at, clientId, clientName, token };
      };
      const approveByUrl = async (clientId: string, actor: string) => {
        const path = new URL(clientId).pathname;
        served.set(path, JSON.stringify({ client_id: clientId, client_name: "Stub Tool", redirect_uris: ["http://127.0.0.1/callback"], token_endpoint_auth_method: "none" }));
        const res = await admin_.createClientFromBody(pool, { source: "metadata", url: clientId, redirectUris: ["http://127.0.0.1/callback"] }, actor, { fetch: fetchStub });
        assert.equal(res.status, 201, await res.clone().text());
        return ((await res.json()) as { client: { id: string } }).client.id;
      };

      // ── An unknown identity URL: one entry, first opened by, event 29 once ─────────────────
      const urlOne = idUrl("one");
      const first = await authorize(ana, urlOne);
      assert.equal(first.status, 400);
      assert.equal(first.response.headers.get("location"), null, "the browser goes nowhere");
      assert.deepEqual(first.refused, { kind: "not_approved", reason: "unknown_url", clientId: urlOne, clientName: null });
      assert.ok(first.html.includes(urlOne), "the page names the URL it refused");
      assert.equal(lineOf(first.html), "notice", "the first opener is promised a notice");
      assert.ok(first.html.includes(NOT_STARTED_LINE));
      const one = await entry(urlOne);
      assert.ok(one, "the URL joins the waiting list");
      assert.equal(one.first_requested_by, ana.id);
      assert.ok(one.notified_at, "event 29 is claimed");
      assert.deepEqual(await toldAbout("requestId", one.id), bothAdmins);
      const [n29] = await notices("mcp_client_waiting", "requestId", one.id);
      assert.deepEqual(
        { ...n29!.payload, emailText: undefined },
        { message: clientWaitingMessage(ana.displayName), subject: CLIENT_WAITING_SUBJECT, link: MCP_CARD_LINK, openedById: ana.id, requestId: one.id, emailText: undefined },
      );
      assert.ok(!JSON.stringify(n29!.payload).includes(`one-${stamp}`), "nothing of the URL reaches the notice");
      assert.ok(!("clientRowId" in n29!.payload));

      // A repeat moves last_requested_at and nothing else; the next person is promised nothing.
      await pool.query(`update oauth_client_requests set last_requested_at = now() - interval '1 day' where id = $1`, [one.id]);
      const before = (await entry(urlOne))!.last_requested_at;
      const repeat = await authorize(ben, urlOne);
      assert.equal(lineOf(repeat.html), "told");
      const after = (await entry(urlOne))!;
      assert.ok(after.last_requested_at > before);
      assert.equal(after.first_requested_by, ana.id);
      assert.equal(after.first_requested_at.getTime(), one.first_requested_at.getTime());
      assert.deepEqual(await toldAbout("requestId", one.id), bothAdmins, "still one row per admin");
      assert.equal(lineOf((await authorize(ana, urlOne)).html), "notice", "the first opener keeps hers");

      // A malformed client_id records nothing.
      for (const bad of [`https://tool-${stamp}.example.test`, `http://tool-${stamp}.example.test/client.json`, `https://tool-${stamp}.example.test:8443/client.json`]) {
        const page = await authorize(ana, bad);
        assert.equal(page.status, 400);
        assert.equal(lineOf(page.html), null, "the generic refusal");
        assert.equal(await entry(bad), undefined, bad);
      }
      const padded = ` ${idUrl("padded")}`;
      const paddedPage = await authorize(ana, padded);
      assert.equal(lineOf(paddedPage.html), "ask", "not stored as sent: nothing recorded, nobody told");
      assert.equal(await entry(padded), undefined);
      assert.equal(await entry(padded.trim()), undefined);

      // ── Two requests at once tell the admins once ───────────────────────────────────────────
      resetRateLimits();
      const urlRaced = idUrl("raced");
      const raced = await Promise.all([authorize(ben, urlRaced), authorize(cy, urlRaced)]);
      assert.deepEqual(raced.map((r) => lineOf(r.html)).sort(), ["notice", "told"], "one of them is the first opener");
      const racedEntry = (await entry(urlRaced))!;
      assert.ok([ben.id, cy.id].includes(racedEntry.first_requested_by!));
      assert.deepEqual(await toldAbout("requestId", racedEntry.id), bothAdmins, "one row per admin, not two");

      // ── The person's cap: three in 24 hours ─────────────────────────────────────────────────
      resetRateLimits();
      const cap = effectiveLimit("mcp-waiting-notice");
      const capUrls: string[] = [];
      for (let i = 0; i < cap; i++) {
        const u = idUrl(`cap${i}`);
        capUrls.push(u);
        assert.equal(lineOf((await authorize(dora, u)).html), "notice", `notice ${i + 1} of ${cap}`);
        assert.deepEqual(await toldAbout("requestId", (await entry(u))!.id), bothAdmins);
      }
      const urlOver = idUrl("over");
      assert.equal(lineOf((await authorize(dora, urlOver)).html), "ask", "past the cap");
      assert.equal(await entry(urlOver), undefined, "nothing is recorded past the cap");
      // An unreviewed client past the cap: stamped, but nobody told, and the claim stays open.
      const capped = await seedRegistered("capped", [HTTPS]);
      const cappedPage = await authorize(dora, capped.clientId, HTTPS);
      assert.equal(lineOf(cappedPage.html), "ask");
      assert.equal((await clientRow(capped.id))!.first_requested_by, dora.id);
      assert.equal((await clientRow(capped.id))!.hold_notified_at, null);
      assert.deepEqual(await toldAbout("clientRowId", capped.id), []);
      resetRateLimits();
      // The next person does cause it — and, not being the first, is promised nothing.
      assert.equal(lineOf((await authorize(ben, capped.clientId, HTTPS)).html), "told");
      assert.deepEqual(await toldAbout("clientRowId", capped.id), bothAdmins);
      assert.equal(lineOf((await authorize(ben, urlOver)).html), "notice", "someone with tokens left adds it");
      assert.equal((await entry(urlOver))!.first_requested_by, ben.id);

      // ── An admin who is refused is not told about it themselves ────────────────────────────
      const urlByAdmin = idUrl("byadmin");
      assert.equal(lineOf((await authorize(admin1, urlByAdmin)).html), "notice");
      assert.deepEqual(await toldAbout("requestId", (await entry(urlByAdmin))!.id), [admin2.id]);

      // ── Nobody left to tell: recorded, but not notified, so the next person can cause it ───
      // Every other platform admin in this database is made inactive for the moment, so admin1 is
      // the only one; they are restored however the step ends.
      const otherAdmins = (await getPlatformAdminUserIds(pool)).filter((id) => id !== admin1.id);
      const urlAlone = idUrl("alone");
      await pool.query(`update users set active = false where id = any($1::uuid[])`, [otherAdmins]);
      try {
        assert.deepEqual(await getPlatformAdminUserIds(pool), [admin1.id]);
        assert.equal(lineOf((await authorize(admin1, urlAlone)).html), "ask");
      } finally {
        await pool.query(`update users set active = true where id = any($1::uuid[])`, [otherAdmins]);
      }
      const alone = (await entry(urlAlone))!;
      assert.equal(alone.first_requested_by, admin1.id, "the entry is recorded");
      assert.equal(alone.notified_at, null, "but its claim stays open");
      assert.deepEqual(await toldAbout("requestId", alone.id), []);
      assert.equal(lineOf((await authorize(eve, urlAlone)).html), "told");
      assert.deepEqual(await toldAbout("requestId", alone.id), bothAdmins, "the next person causes it — the first opener, an admin, is told too");

      // ── The list's cap: no entry past 100 ───────────────────────────────────────────────────
      const { rows: count } = await pool.query<{ n: number }>(`select count(*)::int as n from oauth_client_requests`);
      const filler: string[] = [];
      for (let i = count[0]!.n; i < store.WAITING_LIST_MAX; i++) filler.push(idUrl(`fill${i}`));
      if (filler.length > 0) await pool.query(`insert into oauth_client_requests (client_id) select unnest($1::text[])`, [filler]);
      resetRateLimits();
      const urlFull = idUrl("full");
      assert.equal(lineOf((await authorize(eve, urlFull)).html), "ask", "the list is full");
      assert.equal(await entry(urlFull), undefined);
      assert.equal(lineOf((await authorize(eve, urlOne)).html), "told", "a URL already waiting is still answered");
      await pool.query(`delete from oauth_client_requests where client_id = any($1::text[])`, [filler]);

      // ── An unreviewed client: stamped and notified once, ever; a blocked one never ─────────
      resetRateLimits();
      const web = await seedRegistered("web", [HTTPS]);
      const refusedWeb = await authorize(cy, web.clientId, HTTPS);
      assert.equal(refusedWeb.status, 400);
      assert.equal(refusedWeb.response.headers.get("location"), null);
      assert.deepEqual(refusedWeb.refused, { kind: "not_approved", reason: "unreviewed", clientId: web.clientId, clientName: web.clientName });
      assert.ok(refusedWeb.html.includes("registered itself before InnoBox required administrator approval"));
      assert.equal(lineOf(refusedWeb.html), "notice");
      assert.ok(refusedWeb.html.includes(NOT_STARTED_LINE));
      assert.equal((await pool.query(`select 1 from oauth_pending_authorizations where client_id = $1`, [web.id])).rowCount, 0, "no pending row");
      assert.equal((await clientRow(web.id))!.first_requested_by, cy.id);
      assert.deepEqual(await toldAbout("clientRowId", web.id), bothAdmins);
      const [webNotice] = await notices("mcp_client_waiting", "clientRowId", web.id);
      assert.deepEqual(Object.keys(webNotice!.payload).sort(), ["clientRowId", "emailText", "link", "message", "openedById", "subject"]);
      assert.ok(!JSON.stringify(webNotice!.payload).includes(web.clientName) && !JSON.stringify(webNotice!.payload).includes("ai.example.test"));
      assert.equal(lineOf((await authorize(ben, web.clientId, HTTPS)).html), "told");
      assert.equal((await clientRow(web.id))!.first_requested_by, cy.id, "later people change nothing");
      assert.deepEqual(await toldAbout("clientRowId", web.id), bothAdmins);
      // Two at once on a fresh one: once.
      const webRaced = await seedRegistered("webraced", [HTTPS]);
      await Promise.all([authorize(ana, webRaced.clientId, HTTPS), authorize(eve, webRaced.clientId, HTTPS)]);
      assert.deepEqual(await toldAbout("clientRowId", webRaced.id), bothAdmins);
      // Notified under v1.33.0: not notified again, and its first opener now is promised the notice.
      const notifiedBefore = await seedRegistered("notified", [HTTPS]);
      await pool.query(`update oauth_clients set hold_notified_at = now() - interval '2 days' where id = $1`, [notifiedBefore.id]);
      assert.equal(lineOf((await authorize(eve, notifiedBefore.clientId, HTTPS)).html), "notice");
      assert.equal((await clientRow(notifiedBefore.id))!.first_requested_by, eve.id);
      assert.deepEqual(await toldAbout("clientRowId", notifiedBefore.id), []);
      // Blocked wins: refused as before, never stamped, nobody told.
      const blocked = await seedRegistered("blocked", [HTTPS], { blocked: true });
      const refusedBlocked = await authorize(cy, blocked.clientId, HTTPS);
      assert.equal(refusedBlocked.status, 403);
      assert.deepEqual(refusedBlocked.refused, { kind: "blocked", clientName: blocked.clientName });
      assert.equal(lineOf(refusedBlocked.html), null);
      assert.equal((await clientRow(blocked.id))!.first_requested_at, null);
      assert.deepEqual(await toldAbout("clientRowId", blocked.id), []);

      // ── The card: the waiting list, the unreviewed order, the count ─────────────────────────
      const list = await store.listAdminClients(pool);
      const listedOne = list.waiting.find((w) => w.clientId === urlOne)!;
      assert.deepEqual(listedOne.firstOpenedBy, { id: ana.id, name: ana.displayName });
      assert.equal(listedOne.firstOpenedAt, one.first_requested_at.toISOString());
      const firstOpenedTimes = list.waiting.map((w) => w.firstOpenedAt);
      assert.deepEqual(firstOpenedTimes, [...firstOpenedTimes].sort(), "oldest first");
      const unreviewed = (id: string) => list.unreviewed.find((c) => c.id === id)!;
      assert.equal(unreviewed(web.id).waiting, true);
      assert.deepEqual(unreviewed(web.id).firstOpenedBy, { id: cy.id, name: cy.displayName });
      assert.equal(unreviewed(blocked.id).waiting, false, "a blocked client is never waiting");
      assert.deepEqual([unreviewed(blocked.id).firstOpenedBy, unreviewed(blocked.id).firstOpenedAt], [null, null]);
      const flags = list.unreviewed.map((c) => c.waiting);
      const firstNotWaiting = flags.indexOf(false);
      assert.ok(firstNotWaiting === -1 || !flags.slice(firstNotWaiting).includes(true), "every waiting client is above every other");
      const waitingSince = list.unreviewed.filter((c) => c.waiting).map((c) => c.firstOpenedAt!);
      assert.deepEqual(waitingSince, [...waitingSince].sort(), "the longest-waiting at the top");
      const counts = await store.mcpCounts(pool);
      if (list.unreviewedTotal <= list.unreviewed.length) assert.equal(counts.waitingClients, list.waiting.length + waitingSince.length);
      assert.ok(list.approved.every((c) => c.firstOpenedBy === null && !c.waiting), "an approved client shows none of it");

      // ── Event 30: approving a waiting URL tells its first opener, once ─────────────────────
      const approvedOne = await approveByUrl(urlOne, admin1.id);
      assert.equal(await entry(urlOne), undefined, "the entry leaves the list with the approval");
      const n30 = await approvedNotices(approvedOne);
      assert.deepEqual(
        n30.map((r) => [r.user_id, r.payload.message, r.payload.subject, r.payload.link]),
        [[ana.id, CLIENT_APPROVED_MESSAGE, CLIENT_APPROVED_SUBJECT, AGENTS_LINK]],
        "the first opener only — nobody else who was refused",
      );
      assert.deepEqual(Object.keys(n30[0]!.payload).sort(), ["clientRowId", "link", "message", "subject"]);
      // Not when the admin approves what they opened themselves.
      const approvedOwn = await approveByUrl(urlByAdmin, admin1.id);
      assert.deepEqual(await approvedNotices(approvedOwn), []);
      // Not to a first opener who is no longer active.
      await pool.query(`update users set active = false where id = $1`, [dora.id]);
      const approvedInactive = await approveByUrl(capUrls[0]!, admin2.id);
      assert.deepEqual(await approvedNotices(approvedInactive), []);
      await pool.query(`update users set active = true where id = $1`, [dora.id]);
      // A URL nobody was refused for: nobody to tell.
      const urlFresh = idUrl("fresh");
      const approvedFresh = await approveByUrl(urlFresh, admin1.id);
      assert.deepEqual(await approvedNotices(approvedFresh), []);

      // Approving an unreviewed client tells its first opener — unless they are connected through it.
      const approve = async (id: string) => {
        const res = await admin_.patchClientFromBody(pool, id, { approved: true }, admin2.id);
        assert.equal(res.status, 200, await res.clone().text());
      };
      await approve(capped.id);
      assert.deepEqual((await approvedNotices(capped.id)).map((r) => r.user_id), [dora.id]);
      await pool.query(`insert into oauth_grants (user_id, client_id) values ($1, $2)`, [cy.id, web.id]);
      await approve(web.id);
      assert.deepEqual(await approvedNotices(web.id), [], "cy holds a live grant on it");
      const unopened = await seedRegistered("unopened", [HTTPS]);
      await approve(unopened.id);
      assert.deepEqual(await approvedNotices(unopened.id), []);
      // Nothing on a block, an edit or a delete.
      await store.setClientBlocked(pool, webRaced.id, true, admin1.id);
      await store.deleteClient(pool, notifiedBefore.id, admin1.id);
      assert.deepEqual(await approvedNotices(webRaced.id), []);

      // ── Dismiss: the entry goes, and nothing else is written ───────────────────────────────
      const racedId = racedEntry.id;
      const auditBefore = (await pool.query<{ n: number }>(`select count(*)::int as n from audit_log`)).rows[0]!.n;
      const inboxBefore = (await pool.query<{ n: number }>(`select count(*)::int as n from notifications where user_id = any($1::uuid[])`, [suite])).rows[0]!.n;
      assert.equal(await store.dismissClientRequest(pool, racedId), true);
      assert.equal(await entry(urlRaced), undefined);
      assert.equal(await store.dismissClientRequest(pool, racedId), false, "gone: unknown");
      assert.equal(await store.dismissClientRequest(pool, "not-a-uuid"), false);
      assert.equal((await pool.query<{ n: number }>(`select count(*)::int as n from audit_log`)).rows[0]!.n, auditBefore, "not audited");
      assert.equal((await pool.query<{ n: number }>(`select count(*)::int as n from notifications where user_id = any($1::uuid[])`, [suite])).rows[0]!.n, inboxBefore, "nobody told");

      // ── The sweep: an entry nobody asked for in 30 days goes; a newer one stays ─────────────
      const [stale, recent] = [capUrls[1]!, capUrls[2]!];
      await pool.query(`update oauth_client_requests set last_requested_at = now() - interval '31 days' where client_id = $1`, [stale]);
      await pool.query(`update oauth_client_requests set last_requested_at = now() - interval '29 days' where client_id = $1`, [recent]);
      assert.ok((await sweepOauth(pool)).requests >= 1);
      assert.equal(await entry(stale), undefined);
      assert.ok(await entry(recent));

      // ── Erasure: both kinds of *first opened by* stop naming the person; the date stays ────
      const urlErase = idUrl("erase");
      await authorize(ana, urlErase);
      const eraseClient = await seedRegistered("erase", [HTTPS]);
      await authorize(ana, eraseClient.clientId, HTTPS);
      await eraseUserGrants(pool, ana.id, admin1.id);
      const erasedEntry = (await entry(urlErase))!;
      assert.equal(erasedEntry.first_requested_by, null);
      assert.ok(erasedEntry.first_requested_at);
      const erasedClient = (await clientRow(eraseClient.id))!;
      assert.equal(erasedClient.first_requested_by, null);
      assert.ok(erasedClient.first_requested_at);
      const afterErase = await store.listAdminClients(pool);
      const erasedListed = afterErase.waiting.find((w) => w.clientId === urlErase)!;
      assert.deepEqual([erasedListed.firstOpenedBy, typeof erasedListed.firstOpenedAt], [null, "string"], "the card shows the date alone");
      assert.equal(afterErase.unreviewed.find((c) => c.id === eraseClient.id)!.waiting, true, "still waiting");
      // Nobody else is recorded in their place.
      assert.equal(lineOf((await authorize(ben, urlErase)).html), "told");
      await authorize(ben, eraseClient.clientId, HTTPS);
      assert.equal((await entry(urlErase))!.first_requested_by, null);
      assert.equal((await clientRow(eraseClient.id))!.first_requested_by, null);

      // ── A v1.33.0 registration's own endpoint ───────────────────────────────────────────────
      const bearer = (token: string) => `Bearer ${token}`;
      const reg = await seedRegistered("reg", [LOOP, HTTPS], { extra: true });
      const read = await answerRegistrationRead(pool, reg.clientId, bearer(reg.token), BASE);
      assert.equal(read.status, 200);
      assert.equal(read.headers.get("cache-control"), "no-store");
      assert.deepEqual(await read.json(), {
        client_id: reg.clientId,
        client_id_issued_at: Math.floor(reg.createdAt.getTime() / 1000),
        client_name: reg.clientName,
        redirect_uris: [LOOP, HTTPS],
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
        scope: "mcp",
        client_uri: "https://look-alike.example.test/about",
        software_id: `sw-${stamp}`,
        registration_client_uri: `${BASE}/oauth/register/${reg.clientId}`,
        registration_access_token: reg.token,
      });
      // It reads its own registration and nothing an admin set or a person did.
      await authorize(cy, reg.clientId, HTTPS);
      const ownText = await (await answerRegistrationRead(pool, reg.clientId, bearer(reg.token), BASE)).text();
      for (const hidden of ["approved", "first", "blocked", "waiting", cy.id, cy.displayName]) assert.ok(!ownText.includes(hidden), hidden);

      // A missing token, a wrong one, an unknown client_id and a client without a token: one 401.
      const legacy = await seedRegistered("legacy", [LOOP], { token: false });
      const other = await seedRegistered("other", [LOOP]);
      const refusals = [
        await answerRegistrationRead(pool, reg.clientId, null, BASE),
        await answerRegistrationRead(pool, reg.clientId, bearer("x".repeat(43)), BASE),
        await answerRegistrationRead(pool, reg.clientId, reg.token, BASE), // no scheme
        await answerRegistrationRead(pool, reg.clientId, bearer(other.token), BASE), // another client's token
        await answerRegistrationRead(pool, "no-such-client", bearer(reg.token), BASE),
        await answerRegistrationRead(pool, legacy.clientId, bearer(legacy.token), BASE),
        await answerRegistrationRead(pool, urlFresh, bearer(reg.token), BASE), // a client an admin approved: never a token
        (await answerRegistrationDelete(pool, reg.clientId, bearer("x".repeat(43)))).response,
        (await answerRegistrationDelete(pool, "no-such-client", bearer(reg.token))).response,
        (await answerRegistrationDelete(pool, legacy.clientId, bearer(legacy.token))).response,
      ];
      const bodies = new Set<string>();
      for (const refusal of refusals) {
        assert.equal(refusal.status, 401);
        assert.equal(refusal.headers.get("www-authenticate"), "Bearer");
        assert.equal(refusal.headers.get("cache-control"), "no-store");
        bodies.add(await refusal.text());
      }
      assert.equal(bodies.size, 1, "one identical answer — it never says whether a client_id exists");
      assert.notEqual(await store.findClient(pool, legacy.clientId), null, "a refused delete deletes nothing");

      // 405 for anything else, naming the two it answers.
      const notAllowed = registrationMethodNotAllowed();
      assert.deepEqual([notAllowed.status, notAllowed.headers.get("allow"), REGISTRATION_ALLOW], [405, "GET, DELETE", "GET, DELETE"]);
      assert.ok(!(await notAllowed.text()).includes("§"));

      // A blocked one with a valid token: 403 on both, and the registration stays.
      const regBlocked = await seedRegistered("regblocked", [LOOP], { blocked: true });
      assert.equal((await answerRegistrationRead(pool, regBlocked.clientId, bearer(regBlocked.token), BASE)).status, 403);
      const blockedDelete = await answerRegistrationDelete(pool, regBlocked.clientId, bearer(regBlocked.token));
      assert.deepEqual([blockedDelete.response.status, blockedDelete.deleted], [403, false]);
      assert.notEqual(await store.findClient(pool, regBlocked.clientId), null);

      // An unused registration no admin approved: 204, gone, no audit row; the token ends with it.
      const unused = await answerRegistrationDelete(pool, other.clientId, bearer(other.token));
      assert.deepEqual([unused.response.status, unused.deleted], [204, true]);
      assert.equal(await store.findClient(pool, other.clientId), null);
      assert.deepEqual(await audit("mcp.client_deleted", other.id), []);
      assert.equal((await answerRegistrationDelete(pool, other.clientId, bearer(other.token))).response.status, 401);
      // An approved one (carried over from a v1.33.0 verification) with no grant IS audited.
      const regApproved = await seedRegistered("regapproved", [HTTPS], { approvedBy: admin1.id });
      assert.equal((await answerRegistrationDelete(pool, regApproved.clientId, bearer(regApproved.token))).response.status, 204);
      assert.deepEqual((await audit("mcp.client_deleted", regApproved.id))[0], {
        actor_user_id: null,
        after: { client: regApproved.clientName, leadsTo: ["ai.example.test"], connectionsEnded: 0, approved: true },
      });
      // One people are connected through: every connection ends first, and it is audited.
      const regUsed = await seedRegistered("regused", [LOOP]);
      const { rows: grant } = await pool.query<{ id: string }>(`insert into oauth_grants (user_id, client_id) values ($1, $2) returning id`, [eve.id, regUsed.id]);
      const used = await answerRegistrationDelete(pool, regUsed.clientId, bearer(regUsed.token));
      assert.deepEqual([used.response.status, used.deleted], [204, true]);
      const revokedRows = await audit("mcp.grant_revoked", grant[0]!.id);
      assert.equal(revokedRows.length, 1);
      assert.deepEqual([revokedRows[0]!.actor_user_id, revokedRows[0]!.after.reason], [null, "client_deleted"]);
      assert.deepEqual((await audit("mcp.client_deleted", regUsed.id))[0]!.after, { client: regUsed.clientName, leadsTo: ["this computer"], connectionsEnded: 1, approved: false });
      assert.equal((await pool.query(`select 1 from oauth_grants where client_id = $1`, [regUsed.id])).rowCount, 0);
    } finally {
      await pool.query(`insert into platform_settings (key, value) values ('mcp_enabled', 'false'::jsonb) on conflict (key) do update set value = 'false'::jsonb`).catch(() => {});
      await new Promise<void>((r) => server.close(() => r()));
      await pool.end();
    }
  },
);
