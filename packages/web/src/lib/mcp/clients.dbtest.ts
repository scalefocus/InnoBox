// Live-DB integration test (gated) for admin-approved MCP clients (INNOBOX_SPEC.md §47): client
// management through lib/mcp/client-admin.ts against a STUBBED identity fetch (a local HTTP server
// behind the pinned transport — no test fetches over the network), the store's lists, the AI
// agents page's tool clients, and migration 0066 re-run on seeded rows inside a rolled-back
// transaction.
//   • by hand: a `mcp_` + 24 hex client ID, audited `mcp.client_approved`;
//   • by identity URL: the document is fetched again on approval; a ticked address it doesn't list
//     is refused; a private host is refused before any request; a redirect and an oversized body
//     are refused; nothing is written on any refusal; a second approval of one URL is 409 with no
//     fetch; a refresh re-ticks from a fresh fetch;
//   • a tag moves between clients in one transaction, naming the client it left;
//   • delete removes grants, tokens and pending consents and audits the live count;
//   • approving a self-registered client keeps its client ID; its addresses can't be edited;
//   • the migration deletes never-granted clients, keeps the rest unapproved, seeds the three
//     built-ins once, and a second run changes nothing.
// Self-skips when DATABASE_URL is unset; the migration part also needs TEST_OWNER_DATABASE_URL.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";

const url = process.env.DATABASE_URL;
const ownerUrl = process.env.TEST_OWNER_DATABASE_URL;

test(
  "MCP clients: approve by hand and by identity URL, refresh, tags, delete, self-registered, tool clients",
  { skip: url ? false : "DATABASE_URL not set — live-DB suite self-skips" },
  async () => {
    const { Pool } = await import("pg");
    const { randomUUID } = await import("node:crypto");
    const store = await import("./store");
    const admin_ = await import("./client-admin");

    const pool = new Pool({ connectionString: url });
    // The stubbed identity documents, served by path.
    const served = new Map<string, { status: number; body: string; headers?: Record<string, string> }>();
    let hits = 0;
    const server = http.createServer((req, res) => {
      hits++;
      const s = served.get(req.url ?? "") ?? { status: 404, body: "" };
      res.writeHead(s.status, { "content-type": "application/json", ...(s.headers ?? {}) });
      res.end(s.body);
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const port = (server.address() as AddressInfo).port;
    const toLocal = ((options: { path?: string | null; method?: string; headers?: http.OutgoingHttpHeaders }, onResponse: (res: http.IncomingMessage) => void) =>
      http.request({ host: "127.0.0.1", port, path: options.path, method: options.method, headers: options.headers }, onResponse)) as never;
    const PUBLIC = { address: "20.50.2.3", family: 4 as const };
    const fetchStub = { resolve: async () => [PUBLIC], request: toLocal, log: () => {} };
    const json = async (res: Response) => (await res.json()) as Record<string, unknown>;

    try {
      const stamp = randomUUID().slice(0, 8);
      const mkUser = async (label: string) => {
        const { rows } = await pool.query<{ id: string }>(`insert into users (external_id, user_name, display_name) values ($1, $2, $3) returning id`, [
          `dbtest-mcpc-${label}-${stamp}`,
          `dbtest-mcpc-${label}-${stamp}@example.test`,
          `Dbtest mcpc ${label} ${stamp}`,
        ]);
        return rows[0]!.id;
      };
      const admin = await mkUser("admin");
      const person = await mkUser("person");
      const audit = async (action: string, targetId: string) =>
        (await pool.query<{ before: Record<string, unknown> | null; after: Record<string, unknown> | null }>(
          `select before, after from audit_log where action = $1 and target_id = $2 order by id desc`,
          [action, targetId],
        )).rows;

      // ── By hand ────────────────────────────────────────────────────────────────────────
      const manualRes = await admin_.createClientFromBody(pool, { source: "manual", clientName: ` Tool ${stamp} `, redirectUris: ["https://tool.example/cb", "http://localhost/cb"] }, admin);
      assert.equal(manualRes.status, 201);
      const manual = (await json(manualRes)).client as { id: string; clientId: string; clientName: string; source: string; builtIn: boolean; approvedBy: { id: string } | null };
      assert.match(manual.clientId, /^mcp_[0-9a-f]{24}$/);
      assert.equal(manual.clientName, `Tool ${stamp}`);
      assert.equal(manual.builtIn, false);
      assert.equal(manual.approvedBy?.id, admin);
      const approvedRow = (await audit("mcp.client_approved", manual.id))[0]!;
      assert.deepEqual(approvedRow.after, { client: `Tool ${stamp}`, clientId: manual.clientId, source: "manual", app: null, redirectUris: ["https://tool.example/cb", "http://localhost/cb"] });
      const badManual = await admin_.createClientFromBody(pool, { source: "manual", clientName: "x", redirectUris: ["javascript:alert(1)"] }, admin);
      assert.equal(badManual.status, 422);
      assert.equal((await json(badManual)).error, "invalid");

      // ── By identity URL ────────────────────────────────────────────────────────────────
      const idPath = `/${stamp}/client.json`;
      const idUrl = `https://tool-${stamp}.example${idPath}`;
      const doc = (extra: Record<string, unknown> = {}) =>
        JSON.stringify({ client_id: idUrl, client_name: "Stub Tool", redirect_uris: ["http://127.0.0.1/callback", "https://tool.example/cb"], token_endpoint_auth_method: "none", ...extra });
      served.set(idPath, { status: 200, body: doc() });

      // Preview: the loopback box arrives ticked, the https one unticked.
      const preview = await json(await admin_.previewClient(pool, { url: idUrl }, { fetch: fetchStub }));
      assert.deepEqual(
        (preview.redirectUris as { uri: string; ticked: boolean }[]).map((o) => [o.uri, o.ticked]),
        [
          ["http://127.0.0.1/callback", true],
          ["https://tool.example/cb", false],
        ],
      );

      // A ticked address the fetched document doesn't list is refused; nothing is written.
      const smuggled = await admin_.createClientFromBody(pool, { source: "metadata", url: idUrl, redirectUris: ["http://127.0.0.1/callback", "https://evil.example/cb"] }, admin, { fetch: fetchStub });
      assert.equal(smuggled.status, 422);
      assert.equal(await store.findClient(pool, idUrl), null);

      // A private host: refused before any request.
      const before = hits;
      const priv = await admin_.createClientFromBody(pool, { source: "metadata", url: idUrl, redirectUris: ["http://127.0.0.1/callback"] }, admin, {
        fetch: { ...fetchStub, resolve: async () => [{ address: "10.1.2.3", family: 4 as const }] },
      });
      assert.equal((await json(priv)).error, "blocked_host");
      assert.equal(hits, before, "no request for a private host");

      // A redirect and an oversized body are refused.
      served.set(idPath, { status: 302, body: "", headers: { location: "https://elsewhere.example/x" } });
      assert.equal((await json(await admin_.createClientFromBody(pool, { source: "metadata", url: idUrl, redirectUris: ["http://127.0.0.1/callback"] }, admin, { fetch: fetchStub }))).error, "redirected");
      served.set(idPath, { status: 200, body: doc({ pad: "x".repeat(70 * 1024) }) });
      assert.equal((await json(await admin_.createClientFromBody(pool, { source: "metadata", url: idUrl, redirectUris: ["http://127.0.0.1/callback"] }, admin, { fetch: fetchStub }))).error, "too_large");
      assert.equal(await store.findClient(pool, idUrl), null, "nothing written on any refusal");

      // Approve: fetched again, only the ticked address, the document's name unless the admin typed one.
      served.set(idPath, { status: 200, body: doc() });
      const fetchesBefore = hits;
      const metaRes = await admin_.createClientFromBody(pool, { source: "metadata", url: idUrl, redirectUris: ["http://127.0.0.1/callback"] }, admin, { fetch: fetchStub });
      assert.equal(metaRes.status, 201);
      assert.equal(hits, fetchesBefore + 1, "the approval fetched the document again");
      const meta = (await json(metaRes)).client as { id: string; clientId: string; clientName: string; source: string; metadataFetchedAt: string | null };
      assert.deepEqual([meta.clientId, meta.clientName, meta.source], [idUrl, "Stub Tool", "metadata"]);
      assert.ok(meta.metadataFetchedAt);
      assert.deepEqual((await store.findClient(pool, idUrl))?.redirectUris, ["http://127.0.0.1/callback"]);

      // A second approval of one URL: 409, and nothing is fetched.
      const fetchesAt409 = hits;
      const dup = await admin_.createClientFromBody(pool, { source: "metadata", url: idUrl, redirectUris: ["http://127.0.0.1/callback"] }, admin, { fetch: fetchStub });
      assert.equal(dup.status, 409);
      assert.deepEqual(await json(dup), { error: "client_exists", detail: admin_.CLIENT_EXISTS_DETAIL });
      assert.equal(hits, fetchesAt409);

      // Refresh: the vendor added an address; the preview marks the snapshot; saving re-ticks from a
      // fresh fetch, and an address the document no longer lists cannot be kept.
      served.set(idPath, { status: 200, body: doc({ redirect_uris: ["http://127.0.0.1/callback", "https://tool.example/cb", "http://localhost/callback"] }) });
      const refreshPreview = await json(await admin_.previewClient(pool, { id: meta.id }, { fetch: fetchStub }));
      assert.deepEqual(refreshPreview.current, ["http://127.0.0.1/callback"]);
      const refreshed = await admin_.patchClientFromBody(pool, meta.id, { redirectUris: ["http://127.0.0.1/callback", "http://localhost/callback"] }, admin, { fetch: fetchStub });
      assert.equal(refreshed.status, 200);
      assert.deepEqual((await store.findClient(pool, idUrl))?.redirectUris, ["http://127.0.0.1/callback", "http://localhost/callback"]);
      const updatedRow = (await audit("mcp.client_updated", meta.id))[0]!;
      assert.deepEqual(updatedRow.after?.redirectUris, ["http://127.0.0.1/callback", "http://localhost/callback"]);
      served.set(idPath, { status: 200, body: doc({ redirect_uris: ["http://127.0.0.1/callback"] }) });
      const stale = await admin_.patchClientFromBody(pool, meta.id, { redirectUris: ["http://127.0.0.1/callback", "http://localhost/callback"] }, admin, { fetch: fetchStub });
      assert.equal(stale.status, 422, "an address the document no longer lists cannot stay ticked");
      served.set(idPath, { status: 200, body: JSON.stringify({ hello: "world" }) });
      const broken = await admin_.patchClientFromBody(pool, meta.id, { redirectUris: ["http://127.0.0.1/callback"] }, admin, { fetch: fetchStub });
      assert.equal((await json(broken)).error, "client_id_mismatch");
      assert.deepEqual((await store.findClient(pool, idUrl))?.redirectUris, ["http://127.0.0.1/callback", "http://localhost/callback"], "the snapshot stays as it is");
      // A manual client's preview is refused: only identity-URL clients refresh.
      assert.equal((await admin_.previewClient(pool, { id: manual.id }, { fetch: fetchStub })).status, 422);

      // ── Tags move in one transaction ───────────────────────────────────────────────────
      const builtInVs = (await store.listAdminClients(pool)).approved.find((c) => c.app === "vscode");
      assert.ok(builtInVs, "the migration's VS Code entry holds the vscode tag");
      const tagged = await admin_.patchClientFromBody(pool, manual.id, { app: "vscode" }, admin);
      assert.equal(tagged.status, 200);
      const list1 = await store.listAdminClients(pool);
      assert.equal(list1.approved.filter((c) => c.app === "vscode").length, 1);
      assert.equal(list1.approved.find((c) => c.id === builtInVs.id)?.app, null, "the tag left the built-in");
      assert.deepEqual((await audit("mcp.client_updated", manual.id))[0]!.after?.tagTakenFrom, { id: builtInVs.id, client: builtInVs.clientName });
      const tools = await store.toolClients(pool);
      assert.deepEqual(tools.vscode, { source: "manual", blocked: false, clientId: manual.clientId }, "the VS Code block now shows a client ID");
      // Back to the built-in, which presents its own identity: no client ID on the page.
      await admin_.patchClientFromBody(pool, builtInVs.id, { app: "vscode" }, admin);
      assert.deepEqual((await store.toolClients(pool)).vscode, { source: "metadata", blocked: false });
      const claude = (await store.toolClients(pool)).claude;
      assert.ok(claude && claude.source === "manual" && /^mcp_[0-9a-f]{24}$/.test(claude.clientId ?? ""), "the built-in Claude carries its client ID");

      // ── Self-registered clients ────────────────────────────────────────────────────────
      const legacyId = `legacy-${stamp}`;
      const { rows: legacyRows } = await pool.query<{ id: string }>(
        `insert into oauth_clients (client_id, client_name, redirect_uris, source) values ($1, $2, $3, 'self_registered') returning id`,
        [legacyId, `Legacy‮ ${stamp}`, ["http://127.0.0.1:9/cb"]],
      );
      const legacy = legacyRows[0]!.id;
      const listed = await store.listAdminClients(pool);
      assert.ok(listed.unreviewed.some((c) => c.id === legacy) && !listed.approved.some((c) => c.id === legacy));
      assert.ok(listed.unreviewedTotal >= 1);
      assert.equal((await admin_.patchClientFromBody(pool, legacy, { clientName: "Renamed" }, admin)).status, 422, "approve before changing it");
      assert.equal((await admin_.patchClientFromBody(pool, legacy, { redirectUris: ["http://127.0.0.1:9/cb"] }, admin)).status, 422, "its addresses are approved as they are");
      const approvedLegacy = await admin_.patchClientFromBody(pool, legacy, { approved: true }, admin);
      assert.equal(approvedLegacy.status, 200);
      const after = await store.findClient(pool, legacyId);
      assert.ok(after?.approved, "approved, same client ID");
      assert.equal(after?.clientName, `Legacy ${stamp}`, "approving removes the bidirectional override");
      assert.equal((await audit("mcp.client_approved", legacy))[0]!.after?.source, "self_registered");
      assert.equal((await admin_.patchClientFromBody(pool, legacy, { approved: true }, admin)).status, 422, "only once");

      // ── Delete: grants, tokens and pending consents go; the live count is audited ─────
      const { rows: g } = await pool.query<{ id: string }>(`insert into oauth_grants (user_id, client_id) values ($1, $2) returning id`, [person, manual.id]);
      await pool.query(`insert into oauth_tokens (grant_id, kind, token_hash, expires_at) values ($1, 'access', $2, now() + interval '1 hour')`, [g[0]!.id, `h-${stamp}`]);
      await store.createPendingAuthorization(pool, person, manual.id, { redirectUri: "https://tool.example/cb", codeChallenge: "c".repeat(43), state: null, resource: "x" });
      assert.equal(await store.deleteClient(pool, manual.id, admin), true);
      for (const [table, col] of [
        ["oauth_grants", "client_id"],
        ["oauth_pending_authorizations", "client_id"],
      ] as const) {
        assert.equal((await pool.query(`select 1 from ${table} where ${col} = $1`, [manual.id])).rowCount, 0, table);
      }
      assert.equal((await pool.query(`select 1 from oauth_tokens where grant_id = $1`, [g[0]!.id])).rowCount, 0, "tokens");
      assert.deepEqual((await audit("mcp.client_deleted", manual.id))[0]!.before, {
        client: `Tool ${stamp}`,
        clientId: manual.clientId,
        source: "manual",
        redirectUris: ["https://tool.example/cb", "http://localhost/cb"],
        liveConnections: 1,
      });
      assert.equal(await store.deleteClient(pool, manual.id, admin), false);
      assert.equal((await admin_.patchClientFromBody(pool, manual.id, { clientName: "x" }, admin)).status, 404);
      await store.deleteClient(pool, meta.id, admin);
      await store.deleteClient(pool, legacy, admin);
    } finally {
      server.closeAllConnections();
      await new Promise<void>((r) => server.close(() => r()));
      await pool.end();
    }
  },
);

test(
  "migration 0066 on seeded rows: never-granted deleted, the rest kept unapproved, v1.33.0's verified kept approved, built-ins seeded once",
  { skip: url && ownerUrl ? false : "DATABASE_URL / TEST_OWNER_DATABASE_URL not set — self-skips" },
  async () => {
    const { Pool } = await import("pg");
    const { randomUUID } = await import("node:crypto");
    const sql = readFileSync(fileURLToPath(new URL("../../../../../db/migrations/0066_mcp_approved_clients.sql", import.meta.url)), "utf8");
    const owner = new Pool({ connectionString: ownerUrl });
    const c = await owner.connect();
    try {
      await c.query("begin");
      const stamp = randomUUID().slice(0, 8);
      // Back to the state before the migration: no built-ins, no marker, unclassified rows allowed,
      // and v1.33.0's two verification columns and its setting (0065_verified_applications).
      await c.query(`alter table oauth_clients alter column source drop not null`);
      await c.query(`delete from oauth_clients where app is not null`);
      await c.query(`delete from platform_settings where key = 'mcp_builtin_clients_seeded'`);
      await c.query(`alter table oauth_clients add column verified_at timestamptz, add column verified_by uuid references users(id) on delete set null`);
      await c.query(`insert into platform_settings (key, value) values ('mcp_unverified_clients', '"loopback"'::jsonb) on conflict (key) do nothing`);
      const { rows: u } = await c.query<{ id: string }>(`insert into users (external_id, user_name, display_name) values ($1, $1, $1) returning id`, [`dbtest-mig-${stamp}`]);
      const seed = async (label: string) =>
        (await c.query<{ id: string }>(`insert into oauth_clients (client_id, client_name, redirect_uris) values ($1, $2, array['http://127.0.0.1:1/cb']) returning id`, [`mig-${label}-${stamp}`, label])).rows[0]!.id;
      const never = await seed("never");
      const live = await seed("live");
      const revoked = await seed("revoked");
      await c.query(`insert into oauth_grants (user_id, client_id) values ($1, $2)`, [u[0]!.id, live]);
      await c.query(`insert into oauth_grants (user_id, client_id, revoked_at) values ($1, $2, now())`, [u[0]!.id, revoked]);
      // §47.16: v1.33.0 clients — one verified and never used, one verified with a live grant, both
      // carrying the stamps and the token that stay.
      const verifiedAt = new Date("2026-11-30T10:00:00Z");
      const verifiedUnused = await seed("verified-unused");
      const verifiedLive = await seed("verified-live");
      await c.query(
        `update oauth_clients set verified_at = $2, verified_by = $3, first_requested_by = $3, first_requested_at = $2, hold_notified_at = $2,
                registration_token_hash = 'h-' || id::text
          where id = any($1::uuid[])`,
        [[verifiedUnused, verifiedLive], verifiedAt, u[0]!.id],
      );
      await c.query(`insert into oauth_grants (user_id, client_id) values ($1, $2)`, [u[0]!.id, verifiedLive]);

      await c.query(sql);

      const byId = async (id: string) => (await c.query<{ source: string; approved_at: Date | null }>(`select source, approved_at from oauth_clients where id = $1`, [id])).rows[0];
      assert.equal(await byId(never), undefined, "a registration nobody ever connected through is deleted");
      assert.deepEqual(await byId(live), { source: "self_registered", approved_at: null }, "a live grant: kept, unapproved");
      assert.deepEqual(await byId(revoked), { source: "self_registered", approved_at: null }, "only a revoked grant: kept, unapproved");

      // §47.16: a verified client is kept approved, by its verifier, whether or not it was used —
      // and keeps its token and its stamps.
      for (const id of [verifiedUnused, verifiedLive]) {
        const { rows } = await c.query(
          `select source, approved_at, approved_by_user_id, registration_token_hash, first_requested_by, first_requested_at, hold_notified_at
             from oauth_clients where id = $1`,
          [id],
        );
        assert.deepEqual(rows[0], {
          source: "self_registered",
          approved_at: verifiedAt,
          approved_by_user_id: u[0]!.id,
          registration_token_hash: `h-${id}`,
          first_requested_by: u[0]!.id,
          first_requested_at: verifiedAt,
          hold_notified_at: verifiedAt,
        });
      }
      const { rows: columns } = await c.query(
        `select column_name from information_schema.columns
          where table_schema = current_schema() and table_name = 'oauth_clients' and column_name in ('verified_at', 'verified_by')`,
      );
      assert.equal(columns.length, 0, "the two verification columns are dropped");
      const { rows: setting } = await c.query(`select 1 from platform_settings where key = 'mcp_unverified_clients'`);
      assert.equal(setting.length, 0, "the Unverified applications setting is deleted");
      // The waiting list exists, and the app role may use it.
      const { rows: grants } = await c.query<{ privilege_type: string }>(
        `select privilege_type from information_schema.role_table_grants where table_name = 'oauth_client_requests' and grantee = 'innobox_app' order by 1`,
      );
      assert.deepEqual(grants.map((g) => g.privilege_type), ["DELETE", "INSERT", "SELECT", "UPDATE"]);
      await c.query("savepoint req");
      await assert.rejects(c.query(`insert into oauth_client_requests (client_id) values ('http://tool.example/client.json')`), "an identity URL is https");
      await c.query("rollback to savepoint req");
      await assert.rejects(c.query(`insert into oauth_client_requests (client_id) values ($1)`, [`https://tool.example/${"x".repeat(512)}`]), "at most 512 characters");
      await c.query("rollback to savepoint req");
      const { rows: builtIns } = await c.query<{ app: string; client_id: string; client_name: string; source: string; redirect_uris: string[]; approved_at: Date | null; approved_by_user_id: string | null }>(
        `select app, client_id, client_name, source, redirect_uris, approved_at, approved_by_user_id from oauth_clients where app is not null order by app`,
      );
      assert.deepEqual(
        builtIns.map((b) => [b.app, b.client_name, b.source, b.redirect_uris]),
        [
          ["claude", "Claude", "manual", ["https://claude.ai/api/mcp/auth_callback"]],
          ["claude_code", "Claude Code", "metadata", ["http://localhost/callback", "http://127.0.0.1/callback"]],
          ["vscode", "Visual Studio Code", "metadata", ["http://127.0.0.1:33418/", "https://vscode.dev/redirect"]],
        ],
      );
      assert.ok(builtIns.every((b) => b.approved_at !== null && b.approved_by_user_id === null), "approved, with no approving user");
      assert.match(builtIns[0]!.client_id, /^mcp_[0-9a-f]{24}$/);
      assert.equal(builtIns[1]!.client_id, "https://claude.ai/oauth/claude-code-client-metadata");
      assert.equal(builtIns[2]!.client_id, "https://vscode.dev/oauth/client-metadata.json");

      // A second run changes nothing — and never brings back a built-in an admin deleted.
      await c.query(`delete from oauth_clients where app = 'claude_code'`);
      const snapshot = async () => (await c.query(`select id, source, app, approved_at, client_id from oauth_clients order by id`)).rows;
      const first = await snapshot();
      await c.query(sql);
      assert.deepEqual(await snapshot(), first);

      // The constraints hold: a manual row must be approved, a metadata row's ID is an https URL.
      await c.query("savepoint s1");
      await assert.rejects(c.query(`insert into oauth_clients (client_id, client_name, redirect_uris, source) values ('x-${stamp}', 'x', '{}', 'manual')`));
      await c.query("rollback to savepoint s1");
      await assert.rejects(c.query(`insert into oauth_clients (client_id, client_name, redirect_uris, source, approved_at) values ('x-${stamp}', 'x', '{}', 'metadata', now())`));
    } finally {
      await c.query("rollback").catch(() => {});
      c.release();
      await owner.end();
    }
  },
);
