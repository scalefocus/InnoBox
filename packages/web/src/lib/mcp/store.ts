// Data layer of the agent-access OAuth server (INNOBOX_SPEC.md §25.3, §25.9, §25.10, §25.13, §47):
// the four settings, the clients platform admins approve, the waiting list of identity URLs and
// "first opened by" (§47.16), the registration tokens of v1.33.0 registrations (RFC 7592, §47.16),
// single-use pending consents, grants, codes, rotating refresh tokens with reuse detection, bearer
// authentication for /mcp, and the person's and the platform admin's views. Tokens are stored only
// as SHA-256 hashes and never logged. Every grant creation/revocation, client approval/change/
// deletion, block/unblock and settings change is audited; reads, waiting-list entries and token
// issue/rotation are not (they are metrics).
// Relative imports only (no `@/`) so the gated .dbtest.ts suites run under the plain node runner.
import { randomBytes, timingSafeEqual } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import {
  DEFAULT_MCP_SETTINGS,
  MCP_ACCESS_TTL_KEY,
  MCP_ENABLED_KEY,
  MCP_REFRESH_TTL_KEY,
  MCP_RESTRICTED_CONTENT_KEY,
  MCP_SCOPE,
  mcpSettingsFromValues,
  revokeGrant,
  type McpSettings,
} from "@innobox/shared";
import { appendAudit } from "../audit";
import { inTransaction } from "../db";
import { awardAgentConnected } from "../gamification";
import { IDENTITY_URL_MAX, TOOL_TAGS, cleanClientName, leadsTo, redirectView, type ClientSource, type RedirectView, type ToolTag } from "./clients";
import {
  AUTHORIZATION_CODE_TTL_SECONDS,
  PENDING_AUTHORIZATION_TTL_MINUTES,
  hashToken,
  mintToken,
  verifyPkceS256,
  type ValidatedAuthorization,
} from "./oauth";

type Db = Pool | PoolClient;

// ── Settings (§25.10) ────────────────────────────────────────────────────────────────────

const SETTING_KEYS = [MCP_ENABLED_KEY, MCP_RESTRICTED_CONTENT_KEY, MCP_ACCESS_TTL_KEY, MCP_REFRESH_TTL_KEY];

export async function getMcpSettings(db: Db): Promise<McpSettings> {
  const { rows } = await db.query<{ key: string; value: unknown }>(`select key, value from platform_settings where key = any($1::text[])`, [SETTING_KEYS]);
  return mcpSettingsFromValues(Object.fromEntries(rows.map((r) => [r.key, r.value])));
}

/** Writes the changed settings and one `settings.mcp_changed` row whose `after` carries all five. */
export async function setMcpSettings(pool: Pool, patch: Partial<McpSettings>, actorUserId: string): Promise<McpSettings> {
  return inTransaction(pool, async (client) => {
    const next = { ...(await getMcpSettings(client)), ...patch };
    const values: [string, unknown][] = [
      [MCP_ENABLED_KEY, next.enabled],
      [MCP_RESTRICTED_CONTENT_KEY, next.restrictedContentEnabled],
      [MCP_ACCESS_TTL_KEY, next.accessTokenTtlMinutes],
      [MCP_REFRESH_TTL_KEY, next.refreshTokenTtlDays],
    ];
    for (const [key, value] of values) {
      await client.query(
        `insert into platform_settings (key, value, updated_by, updated_at) values ($1, $2::jsonb, $3, now())
         on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now()`,
        [key, JSON.stringify(value), actorUserId],
      );
    }
    await appendAudit(client, { actorUserId, action: "settings.mcp_changed", targetType: "platform_settings", targetId: MCP_ENABLED_KEY, after: next });
    return next;
  });
}

export { DEFAULT_MCP_SETTINGS };

// ── Clients (§47.3) ──────────────────────────────────────────────────────────────────────

export interface OauthClient {
  /** The row id (uuid). */
  id: string;
  /** The public `client_id` the client presents: an identity URL, or an opaque ID. */
  clientId: string;
  clientName: string;
  redirectUris: string[];
  blocked: boolean;
  source: ClientSource;
  /** `approved_at` is set: usable for a new sign-in unless blocked (§47.3). */
  approved: boolean;
  /** §47.16: the first signed-in person refused for this client while it was not approved (null
   *  until someone is, and again once that person is erased). */
  firstRequestedBy: string | null;
  /** §47.16: whether anyone has been refused for it — what makes an unreviewed client "waiting". */
  firstRequested: boolean;
  /** §47.16: event 29 has been written for this client — once per client, ever. */
  holdNotified: boolean;
}

interface ClientRow {
  id: string;
  client_id: string;
  client_name: string;
  redirect_uris: string[];
  blocked_at: Date | null;
  source: ClientSource;
  approved_at: Date | null;
  first_requested_by: string | null;
  first_requested_at: Date | null;
  hold_notified_at: Date | null;
}

const CLIENT_COLUMNS = `id, client_id, client_name, redirect_uris, blocked_at, source, approved_at, first_requested_by, first_requested_at, hold_notified_at`;

const toClient = (r: ClientRow): OauthClient => ({
  id: r.id,
  clientId: r.client_id,
  clientName: r.client_name,
  redirectUris: r.redirect_uris,
  blocked: r.blocked_at !== null,
  source: r.source,
  approved: r.approved_at !== null,
  firstRequestedBy: r.first_requested_by,
  firstRequested: r.first_requested_at !== null,
  holdNotified: r.hold_notified_at !== null,
});

/** What the §47.16 read of a v1.33.0 registration is built from. */
export interface RegisteredClient extends OauthClient {
  createdAt: Date;
  clientUri: string | null;
  softwareId: string | null;
  softwareVersion: string | null;
}

interface RegisteredRow extends ClientRow {
  created_at: Date;
  client_uri: string | null;
  software_id: string | null;
  software_version: string | null;
}

const REGISTERED_COLUMNS = `${CLIENT_COLUMNS}, created_at, client_uri, software_id, software_version`;

const toRegistered = (r: RegisteredRow): RegisteredClient => ({
  ...toClient(r),
  createdAt: r.created_at,
  clientUri: r.client_uri,
  softwareId: r.software_id,
  softwareVersion: r.software_version,
});

/** The client a request presents, by its public `client_id` (an identity URL is up to 512). */
export async function findClient(db: Db, clientId: string | null): Promise<OauthClient | null> {
  if (!clientId || clientId.length > IDENTITY_URL_MAX) return null;
  const { rows } = await db.query<ClientRow>(`select ${CLIENT_COLUMNS} from oauth_clients where client_id = $1`, [clientId]);
  return rows[0] ? toClient(rows[0]) : null;
}

export async function findClientById(db: Db, id: string): Promise<OauthClient | null> {
  if (!UUID_RE.test(id)) return null;
  const { rows } = await db.query<ClientRow>(`select ${CLIENT_COLUMNS} from oauth_clients where id = $1`, [id]);
  return rows[0] ? toClient(rows[0]) : null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A client ID InnoBox issues for a `manual` client: `mcp_` and 24 random characters. An
 *  identifier, not a credential (§47.3). */
export function mintManualClientId(): string {
  return `mcp_${randomBytes(12).toString("hex")}`;
}

// ── First opened by, and event 29's one notice per client (§47.16) ───────────────────────

/**
 * Stamps the first signed-in person refused for an unreviewed client — once: later people change
 * nothing, and a blocked client is never stamped. It is who OPENED the link, which a crafted link
 * can cause, not who installed the tool; platform admins see it as "first opened by", someone to
 * ask before approving. Returns whether this call wrote the stamp.
 */
export async function stampFirstRequested(db: Db, clientRowId: string, userId: string): Promise<boolean> {
  const { rowCount } = await db.query(
    `update oauth_clients set first_requested_by = $2, first_requested_at = now()
      where id = $1 and first_requested_at is null and blocked_at is null`,
    [clientRowId, userId],
  );
  return (rowCount ?? 0) > 0;
}

/**
 * Claims the one event 29 an unreviewed client ever causes: true for exactly one caller, however
 * many requests arrive at once. Run it in the transaction that writes the notices, so a failed write
 * releases the claim with the rollback. A client notified under v1.33.0 keeps its stamp.
 */
export async function claimHoldNotice(db: Db, clientRowId: string): Promise<boolean> {
  const { rowCount } = await db.query(`update oauth_clients set hold_notified_at = now() where id = $1 and hold_notified_at is null`, [clientRowId]);
  return (rowCount ?? 0) > 0;
}

/** Whether the person holds a live grant on the client — they are connected through it. */
export async function hasLiveGrantOn(db: Db, userId: string, clientRowId: string): Promise<boolean> {
  const { rows } = await db.query(`select 1 from oauth_grants where user_id = $1 and client_id = $2 and revoked_at is null limit 1`, [userId, clientRowId]);
  return rows.length > 0;
}

// ── The waiting list (§47.16) ────────────────────────────────────────────────────────────

/** §47.16: the most identity URLs the waiting list holds. Past it nothing is recorded. */
export const WAITING_LIST_MAX = 100;

/** One waiting-list entry as the refusal path needs it. */
export interface ClientRequest {
  id: string;
  /** The first person refused for this URL (null once that person is erased). */
  firstRequestedBy: string | null;
  /** Event 29 has been written for this entry — once per entry, ever. */
  notified: boolean;
}

type ClientRequestRow = { id: string; first_requested_by: string | null; notified_at: Date | null };
const REQUEST_COLUMNS = "id, first_requested_by, notified_at";
const toRequest = (r: ClientRequestRow): ClientRequest => ({ id: r.id, firstRequestedBy: r.first_requested_by, notified: r.notified_at !== null });

/** A repeat request for an identity URL already waiting: `last_requested_at` moves and nothing
 *  else. Null when the URL has no entry. */
export async function touchClientRequest(db: Db, clientId: string): Promise<ClientRequest | null> {
  const { rows } = await db.query<ClientRequestRow>(
    `update oauth_client_requests set last_requested_at = now() where client_id = $1 returning ${REQUEST_COLUMNS}`,
    [clientId],
  );
  return rows[0] ? toRequest(rows[0]) : null;
}

/**
 * Adds an identity URL to the waiting list, first opened by this person — or, when another request
 * added it a moment earlier, touches that entry instead. Null when the list is full: nothing is
 * recorded. Adds take turns (a transaction-scoped advisory lock), so two at once cannot both take
 * the hundredth place. The caller has checked the URL against the identity-URL rules; it is stored
 * as sent and never fetched.
 */
export async function addClientRequest(pool: Pool, clientId: string, userId: string): Promise<ClientRequest | null> {
  return inTransaction(pool, async (client) => {
    await client.query(`select pg_advisory_xact_lock(hashtextextended('innobox:mcp_client_requests', 0))`);
    const { rows } = await client.query<ClientRequestRow>(
      `insert into oauth_client_requests (client_id, first_requested_by)
       select $1, $2 where (select count(*) from oauth_client_requests) < $3
       on conflict (client_id) do update set last_requested_at = now()
       returning ${REQUEST_COLUMNS}`,
      [clientId, userId, WAITING_LIST_MAX],
    );
    if (rows[0]) return toRequest(rows[0]);
    // Full — unless the URL was added meanwhile, which the insert's select cannot see as a conflict.
    return touchClientRequest(client, clientId);
  });
}

/** Claims the one event 29 an entry ever causes, as `claimHoldNotice` does for a client. */
export async function claimRequestNotice(db: Db, requestId: string): Promise<boolean> {
  const { rowCount } = await db.query(`update oauth_client_requests set notified_at = now() where id = $1 and notified_at is null`, [requestId]);
  return (rowCount ?? 0) > 0;
}

/** One entry as the card shows it (§47.16): the URL is text, never a link. */
export interface WaitingRequest {
  id: string;
  clientId: string;
  firstOpenedBy: { id: string; name: string } | null;
  firstOpenedAt: string;
  lastRequestedAt: string;
}

/** The waiting list, oldest first. */
export async function listWaitingRequests(db: Db): Promise<WaitingRequest[]> {
  const { rows } = await db.query<{ id: string; client_id: string; first_requested_by: string | null; opener_name: string | null; first_requested_at: Date; last_requested_at: Date }>(
    `select r.id, r.client_id, r.first_requested_by, coalesce(u.display_name, u.user_name) as opener_name, r.first_requested_at, r.last_requested_at
       from oauth_client_requests r
       left join users u on u.id = r.first_requested_by
      order by r.first_requested_at, r.id`,
  );
  return rows.map((r) => ({
    id: r.id,
    clientId: r.client_id,
    firstOpenedBy: r.first_requested_by ? { id: r.first_requested_by, name: r.opener_name ?? "Unknown user" } : null,
    firstOpenedAt: r.first_requested_at.toISOString(),
    lastRequestedAt: r.last_requested_at.toISOString(),
  }));
}

/** §47.16 Dismiss: the entry goes, and nothing else is written — an entry is not a client and
 *  grants nothing, so it is not audited. False for an unknown id. */
export async function dismissClientRequest(db: Db, id: string): Promise<boolean> {
  if (!UUID_RE.test(id)) return false;
  const { rowCount } = await db.query(`delete from oauth_client_requests where id = $1`, [id]);
  return (rowCount ?? 0) > 0;
}

// ── A registration's own endpoint (RFC 7592, §47.16) ────────────────────────────────────

/** A hash no token has, compared against when there is no stored one — so a missing client and a
 *  client without a token take the same path as a wrong token. */
const NO_TOKEN_HASH = "0".repeat(64);

/**
 * The client a registration access token belongs to, or null. Only clients that registered under
 * v1.33.0 hold one; no other client gets a token (§47.16). The stored value is a SHA-256 hash and so
 * is what it is compared with, in constant time. An unknown `client_id`, a client without a token, a
 * missing token and a wrong one are ONE answer — the caller turns all four into the same 401, so the
 * endpoint never says whether a `client_id` exists.
 */
export async function authenticateRegistration(db: Db, clientId: string, token: string | null): Promise<RegisteredClient | null> {
  const known = clientId.length > 0 && clientId.length <= 200;
  const { rows } = known
    ? await db.query<RegisteredRow & { registration_token_hash: string | null }>(`select ${REGISTERED_COLUMNS}, registration_token_hash from oauth_clients where client_id = $1`, [clientId])
    : { rows: [] };
  const row = rows[0];
  const stored = Buffer.from(row?.registration_token_hash ?? NO_TOKEN_HASH, "utf8");
  const presented = Buffer.from(hashToken(token ?? ""), "utf8");
  const match = stored.length === presented.length && timingSafeEqual(stored, presented);
  if (!row || !row.registration_token_hash || !token || !match) return null;
  return toRegistered(row);
}

export type DeleteRegistrationResult =
  | { status: "deleted"; connectionsEnded: number; audited: boolean }
  /** An admin blocked it meanwhile: a blocked registration stays, as the admin's record of it. */
  | { status: "blocked" }
  | { status: "gone" };

/**
 * A registrant deleting its own registration. In one transaction: every live grant on the client is
 * revoked (`mcp.grant_revoked`, reason `client_deleted`, no actor — the audit log keeps who was
 * connected), every token under it is deleted, and the client row is deleted, its grants and
 * pending authorizations with it. `mcp.client_deleted` is audited only when the client had a grant
 * row or was approved: an unused registration no admin approved leaves without a trace.
 */
export async function deleteRegistration(pool: Pool, clientRowId: string): Promise<DeleteRegistrationResult> {
  return inTransaction(pool, async (client) => {
    const { rows } = await client.query<{ client_name: string; redirect_uris: string[]; blocked_at: Date | null; approved_at: Date | null }>(
      `select client_name, redirect_uris, blocked_at, approved_at from oauth_clients where id = $1 for update`,
      [clientRowId],
    );
    const row = rows[0];
    if (!row) return { status: "gone" };
    if (row.blocked_at) return { status: "blocked" };
    const { rows: grants } = await client.query<{ id: string; live: boolean }>(
      `select id, revoked_at is null as live from oauth_grants where client_id = $1 order by created_at for update`,
      [clientRowId],
    );
    let connectionsEnded = 0;
    for (const g of grants) if (g.live && (await revokeGrant(client, g.id, "client_deleted", null))) connectionsEnded++;
    await client.query(`delete from oauth_clients where id = $1`, [clientRowId]);
    const audited = grants.length > 0 || row.approved_at !== null;
    if (audited) {
      await appendAudit(client, {
        actorUserId: null,
        action: "mcp.client_deleted",
        targetType: "mcp_client",
        targetId: clientRowId,
        after: { client: row.client_name, leadsTo: [...new Set(row.redirect_uris.map(leadsTo))], connectionsEnded, approved: row.approved_at !== null },
      });
    }
    return { status: "deleted", connectionsEnded, audited };
  });
}

// ── Pending authorizations (§25.3: the consent handle) ──────────────────────────────────

/** Stores the validated request for the consent form; the form carries only the returned id. */
export async function createPendingAuthorization(pool: Pool, userId: string, clientRowId: string, request: ValidatedAuthorization): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    `insert into oauth_pending_authorizations (user_id, client_id, request) values ($1, $2, $3::jsonb) returning id`,
    [userId, clientRowId, JSON.stringify(request)],
  );
  return rows[0]!.id;
}

/** Consumes the row in the same statement that reads it: single use, 10 minutes, bound to its
 *  person — a double submit cannot mint two codes. Null for anything else (fail closed). */
export async function consumePendingAuthorization(
  db: Db,
  id: string,
  userId: string,
): Promise<{ clientRowId: string; request: ValidatedAuthorization } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { rows } = await db.query<{ client_id: string; request: ValidatedAuthorization }>(
    `update oauth_pending_authorizations set consumed_at = now()
      where id = $1 and user_id = $2 and consumed_at is null
        and created_at > now() - make_interval(mins => $3)
      returning client_id, request`,
    [id, userId, PENDING_AUTHORIZATION_TTL_MINUTES],
  );
  return rows[0] ? { clientRowId: rows[0].client_id, request: rows[0].request } : null;
}

// ── Consent → grant → code ───────────────────────────────────────────────────────────────

export type ApproveResult = { status: "ok"; code: string; grantCreated: boolean } | { status: "blocked" } | { status: "not_approved" };

/**
 * Approve: writes or refreshes the person's live grant for the client and mints a single-use,
 * 60-second authorization code bound to the PKCE challenge, redirect URI and resource. A new grant
 * is audited `mcp.grant_created` and earns the person's one `agent_connected` (§25.12). A deleted
 * or blocked client is `blocked`; a client that is not approved (§47.5) gets no code either.
 */
export async function approveAuthorization(pool: Pool, userId: string, clientRowId: string, request: ValidatedAuthorization): Promise<ApproveResult> {
  return inTransaction(pool, async (client) => {
    const { rows: clients } = await client.query<{ client_name: string; blocked_at: Date | null; approved_at: Date | null }>(
      `select client_name, blocked_at, approved_at from oauth_clients where id = $1 for share`,
      [clientRowId],
    );
    const oauthClient = clients[0];
    if (!oauthClient || oauthClient.blocked_at) return { status: "blocked" };
    if (!oauthClient.approved_at) return { status: "not_approved" };
    const { rows: existing } = await client.query<{ id: string }>(
      `select id from oauth_grants where user_id = $1 and client_id = $2 and revoked_at is null for update`,
      [userId, clientRowId],
    );
    let grantId = existing[0]?.id;
    const grantCreated = !grantId;
    if (!grantId) {
      const { rows } = await client.query<{ id: string }>(
        `insert into oauth_grants (user_id, client_id, scope) values ($1, $2, $3) returning id`,
        [userId, clientRowId, MCP_SCOPE],
      );
      grantId = rows[0]!.id;
    }
    const code = mintToken();
    await client.query(
      `insert into oauth_tokens (grant_id, kind, token_hash, expires_at, code_challenge, redirect_uri, resource)
       values ($1, 'code', $2, now() + make_interval(secs => $3), $4, $5, $6)`,
      [grantId, hashToken(code), AUTHORIZATION_CODE_TTL_SECONDS, request.codeChallenge, request.redirectUri, request.resource],
    );
    if (grantCreated) {
      await appendAudit(client, {
        actorUserId: userId,
        action: "mcp.grant_created",
        targetType: "mcp_grant",
        targetId: grantId,
        after: { userId, client: oauthClient.client_name },
      });
      await awardAgentConnected(client, userId); // §25.12, once per person (award key)
    }
    return { status: "ok", code, grantCreated };
  });
}

// ── Token endpoint ───────────────────────────────────────────────────────────────────────

export interface TokenResponse {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  refresh_token: string;
  scope: string;
}

/** `invalid_grant` for anything wrong with the code or refresh token; the carve-outs carry what
 *  the route needs for its system-log row and metric (§25.11). `reuse` is the replay detection:
 *  an already-rotated refresh token or an already-exchanged code presented again — the whole
 *  grant was revoked (`refresh_reuse` / `code_reuse`). */
export type TokenResult =
  | { status: "ok"; tokens: TokenResponse; rotated: boolean }
  | { status: "invalid_grant" }
  | { status: "invalid_client" }
  | { status: "blocked"; clientName: string; userId: string }
  | { status: "reuse"; of: "code" | "refresh"; clientName: string; userId: string };

/** Mints an access + refresh pair. The refresh row carries the `resource` the pair is minted for
 *  (§25.3), so the RFC 8707 check holds on rotation too — taken from the code row on exchange and
 *  from the previous refresh row on rotation. */
async function issueTokens(client: PoolClient, grantId: string, settings: McpSettings, rotatedFromId: string | null, resource: string | null): Promise<TokenResponse> {
  const access = mintToken();
  const refresh = mintToken();
  const accessSeconds = settings.accessTokenTtlMinutes * 60;
  await client.query(
    `insert into oauth_tokens (grant_id, kind, token_hash, expires_at) values ($1, 'access', $2, now() + make_interval(secs => $3))`,
    [grantId, hashToken(access), accessSeconds],
  );
  await client.query(
    `insert into oauth_tokens (grant_id, kind, token_hash, expires_at, rotated_from_id, resource)
     values ($1, 'refresh', $2, now() + make_interval(days => $3), $4, $5)`,
    [grantId, hashToken(refresh), settings.refreshTokenTtlDays, rotatedFromId, resource],
  );
  return { access_token: access, token_type: "Bearer", expires_in: accessSeconds, refresh_token: refresh, scope: MCP_SCOPE };
}

interface TokenLookupRow {
  id: string;
  grant_id: string;
  expires_at: Date;
  used_at: Date | null;
  code_challenge: string | null;
  redirect_uri: string | null;
  resource: string | null;
  revoked_at: Date | null;
  user_id: string;
  user_active: boolean;
  client_public_id: string;
  client_name: string;
  blocked_at: Date | null;
}

const TOKEN_LOOKUP = `
  select t.id, t.grant_id, t.expires_at, t.used_at, t.code_challenge, t.redirect_uri, t.resource,
         g.revoked_at, g.user_id, u.active as user_active,
         c.client_id as client_public_id, c.client_name, c.blocked_at
    from oauth_tokens t
    join oauth_grants g on g.id = t.grant_id
    join oauth_clients c on c.id = g.client_id
    join users u on u.id = g.user_id`;

/** The replay detections' intermediate result: the grant to revoke, outside the read transaction. */
type ReuseDetected = { status: "reuse_detected"; grantId: string; clientName: string; userId: string };

/**
 * `grant_type=authorization_code`: single use (consumed atomically), unexpired, same client,
 * same redirect URI, same resource, PKCE verifier matching. Presenting a code a SECOND time
 * revokes the whole grant (`code_reuse`, OAuth 2.1 §4.1.2): the tokens the first exchange minted
 * die with it, so a code captured in transit cannot be raced for a lasting session. (A used code
 * row stays until the hourly sweep removes it after expiry, which is the detection window.)
 */
export async function exchangeCode(
  pool: Pool,
  input: { code: string; codeVerifier: unknown; clientId: string; redirectUri: string | null; resource: string | null },
  settings: McpSettings,
): Promise<TokenResult> {
  const hash = hashToken(input.code);
  const result = await inTransaction(pool, async (client): Promise<TokenResult | ReuseDetected> => {
    const { rows: consumed } = await client.query<{ id: string }>(
      `update oauth_tokens set used_at = now() where token_hash = $1 and kind = 'code' and used_at is null and expires_at > now() returning id`,
      [hash],
    );
    if (!consumed[0]) {
      const { rows: used } = await client.query<TokenLookupRow>(`${TOKEN_LOOKUP} where t.token_hash = $1 and t.kind = 'code' and t.used_at is not null`, [hash]);
      const replay = used[0];
      if (replay && !replay.revoked_at) return { status: "reuse_detected", grantId: replay.grant_id, clientName: replay.client_name, userId: replay.user_id };
      return { status: "invalid_grant" };
    }
    const { rows } = await client.query<TokenLookupRow>(`${TOKEN_LOOKUP} where t.id = $1`, [consumed[0].id]);
    const row = rows[0];
    if (!row || row.revoked_at || !row.user_active) return { status: "invalid_grant" };
    if (row.client_public_id !== input.clientId) return { status: "invalid_grant" };
    if (row.blocked_at) return { status: "blocked", clientName: row.client_name, userId: row.user_id };
    if (input.redirectUri !== row.redirect_uri) return { status: "invalid_grant" };
    if (input.resource !== null && input.resource !== row.resource) return { status: "invalid_grant" };
    if (!row.code_challenge || !verifyPkceS256(input.codeVerifier, row.code_challenge)) return { status: "invalid_grant" };
    await touchGrant(client, row.grant_id);
    return { status: "ok", tokens: await issueTokens(client, row.grant_id, settings, null, row.resource), rotated: false };
  });
  if (result.status !== "reuse_detected") return result;
  // Outside the exchange transaction, which only read: the revocation is its own atomic write.
  await inTransaction(pool, (client) => revokeGrant(client, result.grantId, "code_reuse", null));
  return { status: "reuse", of: "code", clientName: result.clientName, userId: result.userId };
}

/**
 * `grant_type=refresh_token`: rotates on every use. Presenting a refresh token that was already
 * rotated revokes the WHOLE grant (`refresh_reuse`) — whoever holds the newer one loses it too.
 * The idle lifetime slides: the new refresh token lives `refreshTokenTtlDays` from now. A rotation
 * ends the grant's earlier access tokens (§25.3): the new pair replaces the old one entirely, so a
 * stolen access token lives only until the legitimate client's next refresh. The refresh row
 * carries its `resource`, and a refresh that names a different one is `invalid_grant` (RFC 8707).
 */
export async function refreshTokens(
  pool: Pool,
  input: { refreshToken: string; clientId: string; resource: string | null },
  settings: McpSettings,
): Promise<TokenResult> {
  const result = await inTransaction(pool, async (client): Promise<TokenResult | ReuseDetected> => {
    const { rows } = await client.query<TokenLookupRow>(`${TOKEN_LOOKUP} where t.token_hash = $1 and t.kind = 'refresh' for update of t`, [hashToken(input.refreshToken)]);
    const row = rows[0];
    if (!row || row.revoked_at) return { status: "invalid_grant" };
    if (row.client_public_id !== input.clientId) return { status: "invalid_grant" };
    if (row.used_at) return { status: "reuse_detected", grantId: row.grant_id, clientName: row.client_name, userId: row.user_id };
    if (row.expires_at.getTime() <= Date.now() || !row.user_active) return { status: "invalid_grant" };
    if (row.blocked_at) return { status: "blocked", clientName: row.client_name, userId: row.user_id };
    if (input.resource !== null && input.resource !== row.resource) return { status: "invalid_grant" };
    await client.query(`update oauth_tokens set used_at = now() where id = $1`, [row.id]);
    await client.query(`delete from oauth_tokens where grant_id = $1 and kind = 'access'`, [row.grant_id]);
    await touchGrant(client, row.grant_id);
    return { status: "ok", tokens: await issueTokens(client, row.grant_id, settings, row.id, row.resource), rotated: true };
  });
  if (result.status !== "reuse_detected") return result;
  // Outside the rotation transaction, which only read: the revocation is its own atomic write.
  await inTransaction(pool, (client) => revokeGrant(client, result.grantId, "refresh_reuse", null));
  return { status: "reuse", of: "refresh", clientName: result.clientName, userId: result.userId };
}

/** RFC 7009: an access token ends alone; a refresh token ends its whole grant (the person, through
 *  their client, disconnected it). Unknown tokens are not an error. */
export async function revokeToken(pool: Pool, token: string, clientId: string | null): Promise<"access" | "refresh" | "none"> {
  const { rows } = await pool.query<{ id: string; kind: string; grant_id: string; client_public_id: string; user_id: string }>(
    `select t.id, t.kind, t.grant_id, c.client_id as client_public_id, g.user_id
       from oauth_tokens t join oauth_grants g on g.id = t.grant_id join oauth_clients c on c.id = g.client_id
      where t.token_hash = $1`,
    [hashToken(token)],
  );
  const row = rows[0];
  if (!row || (clientId !== null && row.client_public_id !== clientId)) return "none";
  if (row.kind === "refresh") {
    await inTransaction(pool, (client) => revokeGrant(client, row.grant_id, "user", row.user_id));
    return "refresh";
  }
  await pool.query(`delete from oauth_tokens where id = $1`, [row.id]);
  return row.kind === "access" ? "access" : "none";
}

/** last_used_at on the grant and its client, at most once a minute. */
async function touchGrant(db: Db, grantId: string): Promise<void> {
  await db.query(
    `update oauth_grants set last_used_at = now() where id = $1 and (last_used_at is null or last_used_at < now() - interval '1 minute')`,
    [grantId],
  );
  await db.query(
    `update oauth_clients set last_used_at = now()
      where id = (select client_id from oauth_grants where id = $1) and (last_used_at is null or last_used_at < now() - interval '1 minute')`,
    [grantId],
  );
}

// ── Bearer authentication for /mcp ───────────────────────────────────────────────────────

export interface McpPrincipal {
  userId: string;
  grantId: string;
  clientRowId: string;
  clientName: string;
}

export type BearerResult = { status: "ok"; principal: McpPrincipal } | { status: "invalid" } | { status: "blocked"; clientName: string; userId: string };

/** An access token for the MCP resource: unexpired, its grant live, its person active, its client
 *  not blocked. A token carries only user, client and grant — the role is resolved per call. */
export async function authenticateBearer(pool: Pool, token: string): Promise<BearerResult> {
  if (token.length < 20 || token.length > 200) return { status: "invalid" };
  const { rows } = await pool.query<TokenLookupRow & { client_row_id: string }>(
    `${TOKEN_LOOKUP.replace("c.client_id as client_public_id,", "c.client_id as client_public_id, c.id as client_row_id,")}
      where t.token_hash = $1 and t.kind = 'access'`,
    [hashToken(token)],
  );
  const row = rows[0];
  if (!row || row.revoked_at || !row.user_active || row.expires_at.getTime() <= Date.now()) return { status: "invalid" };
  if (row.blocked_at) return { status: "blocked", clientName: row.client_name, userId: row.user_id };
  await touchGrant(pool, row.grant_id).catch(() => {});
  return { status: "ok", principal: { userId: row.user_id, grantId: row.grant_id, clientRowId: row.client_row_id, clientName: row.client_name } };
}

// ── The person's connections (§25.9) ─────────────────────────────────────────────────────

export interface AgentConnection {
  id: string;
  clientName: string;
  authorizedAt: string;
  lastUsedAt: string | null;
  /** The client registered itself before approval was required and no admin has approved it
   *  (§47.8): the connection keeps working, but the client can't start a new sign-in. */
  unreviewed: boolean;
}

export async function listConnections(db: Db, userId: string): Promise<AgentConnection[]> {
  const { rows } = await db.query<{ id: string; client_name: string; created_at: Date; last_used_at: Date | null; unreviewed: boolean }>(
    `select g.id, c.client_name, g.created_at, g.last_used_at, (c.approved_at is null) as unreviewed
       from oauth_grants g join oauth_clients c on c.id = g.client_id
      where g.user_id = $1 and g.revoked_at is null
      order by g.created_at desc`,
    [userId],
  );
  return rows.map((r) => ({
    id: r.id,
    clientName: r.client_name,
    authorizedAt: r.created_at.toISOString(),
    lastUsedAt: r.last_used_at?.toISOString() ?? null,
    unreviewed: r.unreviewed,
  }));
}

/** One tool block of the AI agents page (§47.8): null when no approved client holds the tag. */
export type ToolClientView = { source: ClientSource; blocked: boolean; clientId?: string } | null;

export interface OtherClientView {
  clientName: string;
  source: ClientSource;
  clientId?: string;
  redirectUris?: string[];
}

export interface ToolClients {
  claude_code: ToolClientView;
  claude: ToolClientView;
  vscode: ToolClientView;
  others: OtherClientView[];
}

/** What the AI agents page renders its blocks from (§47.8, §47.11). A `metadata` client presents
 *  its own identity, so its URL is never handed out as something to paste. */
export async function toolClients(db: Db): Promise<ToolClients> {
  const { rows } = await db.query<{ client_id: string; client_name: string; redirect_uris: string[]; source: ClientSource; app: ToolTag | null; blocked_at: Date | null }>(
    `select client_id, client_name, redirect_uris, source, app, blocked_at
       from oauth_clients
      where approved_at is not null and (app is not null or blocked_at is null)
      order by lower(client_name), client_id`,
  );
  const out: ToolClients = { claude_code: null, claude: null, vscode: null, others: [] };
  for (const r of rows) {
    if (r.app && (TOOL_TAGS as readonly string[]).includes(r.app)) {
      out[r.app] = { source: r.source, blocked: r.blocked_at !== null, ...(r.source === "metadata" || r.blocked_at ? {} : { clientId: r.client_id }) };
    } else if (!r.app) {
      out.others.push(
        r.source === "metadata"
          ? { clientName: r.client_name, source: r.source }
          : { clientName: r.client_name, source: r.source, clientId: r.client_id, redirectUris: r.redirect_uris },
      );
    }
  }
  return out;
}

export async function hasLiveConnection(db: Db, userId: string): Promise<boolean> {
  const { rows } = await db.query(`select 1 from oauth_grants where user_id = $1 and revoked_at is null limit 1`, [userId]);
  return rows.length > 0;
}

/** The person's own Revoke: immediate, ends the grant and every token under it. False when the
 *  grant is not theirs or not live (indistinguishable — 404). */
export async function revokeOwnGrant(pool: Pool, userId: string, grantId: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(grantId)) return false;
  return inTransaction(pool, async (client) => {
    const { rows } = await client.query(`select 1 from oauth_grants where id = $1 and user_id = $2 and revoked_at is null for update`, [grantId, userId]);
    if (rows.length === 0) return false;
    return revokeGrant(client, grantId, "user", userId);
  });
}

// ── Platform admin (§25.10, §47.9–§47.12) ────────────────────────────────────────────────

export interface AdminClient {
  id: string;
  clientId: string;
  clientName: string;
  source: ClientSource;
  app: ToolTag | null;
  redirectUris: RedirectView[];
  blocked: boolean;
  blockedAt: string | null;
  liveConnections: number;
  createdAt: string;
  lastUsedAt: string | null;
  approvedAt: string | null;
  approvedBy: { id: string; name: string } | null;
  /** Approved at upgrade: a `metadata` or `manual` row no admin approved (§47.7). */
  builtIn: boolean;
  metadataFetchedAt: string | null;
  /** §47.16, unreviewed clients: the first person refused for it (null after an erasure, and while
   *  nobody has been), and when. Shown to platform admins on the card and nowhere else. */
  firstOpenedBy: { id: string; name: string } | null;
  firstOpenedAt: string | null;
  /** §47.16: someone has been refused for this unreviewed client — it is waiting for approval. */
  waiting: boolean;
}

const ADMIN_CLIENT_SELECT = `
  select c.id, c.client_id, c.client_name, c.source, c.app, c.redirect_uris, c.blocked_at, c.created_at,
         c.last_used_at, c.approved_at, c.approved_by_user_id, c.metadata_fetched_at,
         c.first_requested_by, c.first_requested_at,
         coalesce(u.display_name, u.user_name) as approver_name,
         coalesce(o.display_name, o.user_name) as opener_name,
         (select count(*)::int from oauth_grants g where g.client_id = c.id and g.revoked_at is null) as live
    from oauth_clients c
    left join users u on u.id = c.approved_by_user_id
    left join users o on o.id = c.first_requested_by`;

type AdminClientQueryRow = {
  id: string;
  client_id: string;
  client_name: string;
  source: ClientSource;
  app: ToolTag | null;
  redirect_uris: string[];
  blocked_at: Date | null;
  created_at: Date;
  last_used_at: Date | null;
  approved_at: Date | null;
  approved_by_user_id: string | null;
  metadata_fetched_at: Date | null;
  first_requested_by: string | null;
  first_requested_at: Date | null;
  approver_name: string | null;
  opener_name: string | null;
  live: number;
};

const toAdminClient = (r: AdminClientQueryRow): AdminClient => ({
  id: r.id,
  clientId: r.client_id,
  clientName: r.client_name,
  source: r.source,
  app: r.app,
  redirectUris: r.redirect_uris.map(redirectView),
  blocked: r.blocked_at !== null,
  blockedAt: r.blocked_at?.toISOString() ?? null,
  liveConnections: r.live,
  createdAt: r.created_at.toISOString(),
  lastUsedAt: r.last_used_at?.toISOString() ?? null,
  approvedAt: r.approved_at?.toISOString() ?? null,
  approvedBy: r.approved_by_user_id ? { id: r.approved_by_user_id, name: r.approver_name ?? "Unknown user" } : null,
  builtIn: r.source !== "self_registered" && r.approved_at !== null && r.approved_by_user_id === null,
  metadataFetchedAt: r.metadata_fetched_at?.toISOString() ?? null,
  firstOpenedBy: r.approved_at === null && r.first_requested_by ? { id: r.first_requested_by, name: r.opener_name ?? "Unknown user" } : null,
  firstOpenedAt: r.approved_at === null ? (r.first_requested_at?.toISOString() ?? null) : null,
  waiting: r.approved_at === null && r.blocked_at === null && r.first_requested_at !== null,
});

/** §47.9: how many of the clients that registered themselves the card lists. */
export const UNREVIEWED_LIST_MAX = 200;

export interface AdminClientList {
  approved: AdminClient[];
  /** Up to 200 clients that registered themselves and are not approved: those someone was refused
   *  for first, the longest-waiting at the top, then the most recently used (§47.16). */
  unreviewed: AdminClient[];
  unreviewedTotal: number;
  /** §47.16: identity URLs someone was refused for, oldest first. */
  waiting: WaitingRequest[];
}

export async function listAdminClients(db: Db): Promise<AdminClientList> {
  const { rows: approved } = await db.query<AdminClientQueryRow>(
    `${ADMIN_CLIENT_SELECT} where c.approved_at is not null
      order by array_position(array['claude_code','claude','vscode']::text[], c.app) nulls last, lower(c.client_name), c.id`,
  );
  const { rows: unreviewed } = await db.query<AdminClientQueryRow>(
    `${ADMIN_CLIENT_SELECT} where c.approved_at is null
      order by (c.first_requested_at is not null and c.blocked_at is null) desc, c.first_requested_at nulls last,
               coalesce(c.last_used_at, c.created_at) desc, c.id
      limit $1`,
    [UNREVIEWED_LIST_MAX],
  );
  const { rows: total } = await db.query<{ n: number }>(`select count(*)::int as n from oauth_clients where approved_at is null`);
  return {
    approved: approved.map(toAdminClient),
    unreviewed: unreviewed.map(toAdminClient),
    unreviewedTotal: total[0]?.n ?? 0,
    waiting: await listWaitingRequests(db),
  };
}

export async function getAdminClient(db: Db, id: string): Promise<AdminClient | null> {
  if (!UUID_RE.test(id)) return null;
  const { rows } = await db.query<AdminClientQueryRow>(`${ADMIN_CLIENT_SELECT} where c.id = $1`, [id]);
  return rows[0] ? toAdminClient(rows[0]) : null;
}

/** The card's counts. `waitingClients` (§47.16): the waiting-list entries plus the unreviewed,
 *  unblocked clients someone has been refused for. */
export async function mcpCounts(db: Db): Promise<{ liveConnections: number; approvedClients: number; waitingClients: number }> {
  const { rows } = await db.query<{ live: number; clients: number; waiting: number }>(
    `select (select count(*)::int from oauth_grants where revoked_at is null) as live,
            (select count(*)::int from oauth_clients where approved_at is not null) as clients,
            (select count(*)::int from oauth_client_requests)
              + (select count(*)::int from oauth_clients where approved_at is null and blocked_at is null and first_requested_at is not null) as waiting`,
  );
  return { liveConnections: rows[0]?.live ?? 0, approvedClients: rows[0]?.clients ?? 0, waitingClients: rows[0]?.waiting ?? 0 };
}

/** Takes a tool tag from whichever client holds it (§47.3), in the caller's transaction. Returns
 *  the client it left, for the audit row. Two tag moves at once take turns (a transaction-scoped
 *  advisory lock): the second sees the first's new holder, so neither trips the unique index. */
async function takeTag(client: PoolClient, app: ToolTag, exceptId: string | null): Promise<{ id: string; client: string } | null> {
  await client.query(`select pg_advisory_xact_lock(hashtextextended('innobox:mcp_client_tag', 0))`);
  const { rows } = await client.query<{ id: string; client_name: string }>(
    `update oauth_clients set app = null where app = $1 and ($2::uuid is null or id <> $2) returning id, client_name`,
    [app, exceptId],
  );
  return rows[0] ? { id: rows[0].id, client: rows[0].client_name } : null;
}

export type CreateClientInput =
  | {
      source: "metadata";
      clientId: string;
      clientName: string;
      redirectUris: string[];
      clientUri: string | null;
      logoUri: string | null;
      app: ToolTag | null;
    }
  | { source: "manual"; clientName: string; redirectUris: string[]; app: ToolTag | null };

/** `approvedFor` (§47.16): the first person refused for the identity URL this approval took off
 *  the waiting list — whom event 30 may be owed to; the caller decides after the commit. */
export type CreateClientResult = { status: "ok"; client: AdminClient; approvedFor: string | null } | { status: "client_exists" };

/** §47.4 / §47.9: a platform admin approves a client by identity URL or by hand. Audited
 *  `mcp.client_approved`; a tag it takes names the client it left. An identity URL on the waiting
 *  list leaves it in the same transaction (§47.16). */
export async function createClient(pool: Pool, input: CreateClientInput, actorUserId: string): Promise<CreateClientResult> {
  try {
    return await insertClient(pool, input, actorUserId);
  } catch (err) {
    // Two approvals of one identity URL at once: the loser's transaction (and its tag move) is
    // rolled back, and it answers as a second approval does.
    if ((err as { code?: string }).code === "23505" && String((err as { constraint?: string }).constraint ?? "").includes("client_id")) return { status: "client_exists" };
    throw err;
  }
}

async function insertClient(pool: Pool, input: CreateClientInput, actorUserId: string): Promise<CreateClientResult> {
  return inTransaction(pool, async (client) => {
    const clientId = input.source === "metadata" ? input.clientId : mintManualClientId();
    const { rows: existing } = await client.query(`select 1 from oauth_clients where client_id = $1`, [clientId]);
    if (existing.length > 0) return { status: "client_exists" };
    const tagTakenFrom = input.app ? await takeTag(client, input.app, null) : null;
    const { rows } = await client.query<{ id: string }>(
      `insert into oauth_clients (client_id, client_name, redirect_uris, client_uri, logo_uri, source, app, approved_at, approved_by_user_id, metadata_fetched_at)
       values ($1, $2, $3, $4, $5, $6, $7, now(), $8, $9)
       returning id`,
      [
        clientId,
        input.clientName,
        input.redirectUris,
        input.source === "metadata" ? input.clientUri : null,
        input.source === "metadata" ? input.logoUri : null,
        input.source,
        input.app,
        actorUserId,
        input.source === "metadata" ? new Date() : null,
      ],
    );
    const id = rows[0]!.id;
    await appendAudit(client, {
      actorUserId,
      action: "mcp.client_approved",
      targetType: "mcp_client",
      targetId: id,
      after: { client: input.clientName, clientId, source: input.source, app: input.app, redirectUris: input.redirectUris, ...(tagTakenFrom ? { tagTakenFrom } : {}) },
    });
    const { rows: request } =
      input.source === "metadata"
        ? await client.query<{ first_requested_by: string | null }>(`delete from oauth_client_requests where client_id = $1 returning first_requested_by`, [clientId])
        : { rows: [] };
    const { rows: full } = await client.query<AdminClientQueryRow>(`${ADMIN_CLIENT_SELECT} where c.id = $1`, [id]);
    return { status: "ok", client: toAdminClient(full[0]!), approvedFor: request[0]?.first_requested_by ?? null };
  });
}

export interface UpdateClientInput {
  clientName?: string;
  app?: ToolTag | null;
  /** Already checked by the route: against a fresh fetch for a `metadata` client (§47.4). */
  redirectUris?: string[];
  /** With `redirectUris` on a `metadata` client: the refreshed document's https links. */
  refreshed?: { clientUri: string | null; logoUri: string | null };
  approved?: true;
}

/** `approvedFor` (§47.16): on an Approve, the client's first opener — whom event 30 may be owed to. */
export type UpdateClientResult =
  | { status: "ok"; client: AdminClient; approvedFor: string | null }
  | { status: "not_found" }
  | { status: "invalid"; error: string; detail: string };

/**
 * §47.9 Edit, Refresh and Approve. Approving a `self_registered` client keeps its client ID and
 * writes `mcp.client_approved`; a change of name, tag or return addresses writes
 * `mcp.client_updated` with the changed fields before and after (a tag that moved names the
 * client it left). A `self_registered` client's addresses are approved as they are, or it is
 * deleted; one that is not approved cannot be edited.
 */
export async function updateClient(pool: Pool, id: string, input: UpdateClientInput, actorUserId: string): Promise<UpdateClientResult> {
  if (!UUID_RE.test(id)) return { status: "not_found" };
  return inTransaction(pool, async (client) => {
    const { rows } = await client.query<{
      client_id: string;
      client_name: string;
      source: ClientSource;
      app: ToolTag | null;
      redirect_uris: string[];
      approved_at: Date | null;
      first_requested_by: string | null;
      first_requested_at: Date | null;
    }>(
      `select client_id, client_name, source, app, redirect_uris, approved_at, first_requested_by, first_requested_at
         from oauth_clients where id = $1 for update`,
      [id],
    );
    const row = rows[0];
    if (!row) return { status: "not_found" };
    const invalid = (error: string, detail: string): UpdateClientResult => ({ status: "invalid", error, detail });
    if (input.approved && (row.source !== "self_registered" || row.approved_at)) return invalid("invalid", "Only a client that registered itself and isn't approved yet can be approved.");
    const willBeApproved = row.approved_at !== null || input.approved === true;
    const edits = input.clientName !== undefined || input.app !== undefined || input.redirectUris !== undefined;
    if (edits && !willBeApproved) return invalid("invalid", "Approve this client before you change it.");
    if (input.redirectUris !== undefined && row.source === "self_registered") {
      return invalid("invalid", "A client that registered itself is approved with the return addresses it has, or deleted.");
    }

    if (input.approved) {
      // Approving cleans the self-declared name: it is what the consent page will show (§47.9).
      const cleaned = cleanClientNameForApproval(row.client_name);
      await client.query(`update oauth_clients set approved_at = now(), approved_by_user_id = $2, client_name = $3 where id = $1`, [id, actorUserId, cleaned]);
      await appendAudit(client, {
        actorUserId,
        action: "mcp.client_approved",
        targetType: "mcp_client",
        targetId: id,
        after: { client: cleaned, clientId: row.client_id, source: row.source, app: row.app, redirectUris: row.redirect_uris },
      });
      row.client_name = cleaned;
    }

    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    if (input.clientName !== undefined && input.clientName !== row.client_name) {
      before.client = row.client_name;
      after.client = input.clientName;
      await client.query(`update oauth_clients set client_name = $2 where id = $1`, [id, input.clientName]);
    }
    if (input.app !== undefined && input.app !== row.app) {
      before.app = row.app;
      after.app = input.app;
      if (input.app) {
        const taken = await takeTag(client, input.app, id);
        if (taken) after.tagTakenFrom = taken;
      }
      await client.query(`update oauth_clients set app = $2 where id = $1`, [id, input.app]);
    }
    if (input.redirectUris !== undefined) {
      const changed = input.redirectUris.length !== row.redirect_uris.length || input.redirectUris.some((u, i) => u !== row.redirect_uris[i]);
      if (changed) {
        before.redirectUris = row.redirect_uris;
        after.redirectUris = input.redirectUris;
      }
      await client.query(`update oauth_clients set redirect_uris = $2 where id = $1`, [id, input.redirectUris]);
      if (row.source === "metadata") {
        await client.query(
          `update oauth_clients set metadata_fetched_at = now(), client_uri = $2, logo_uri = $3 where id = $1`,
          [id, input.refreshed?.clientUri ?? null, input.refreshed?.logoUri ?? null],
        );
        if (!changed) after.refreshed = true;
      }
    }
    if (Object.keys(after).length > 0) {
      await appendAudit(client, {
        actorUserId,
        action: "mcp.client_updated",
        targetType: "mcp_client",
        targetId: id,
        before: { clientId: row.client_id, ...before },
        after: { clientId: row.client_id, ...after },
      });
    }
    const { rows: full } = await client.query<AdminClientQueryRow>(`${ADMIN_CLIENT_SELECT} where c.id = $1`, [id]);
    const approvedFor = input.approved && row.first_requested_at ? row.first_requested_by : null;
    return { status: "ok", client: toAdminClient(full[0]!), approvedFor };
  });
}

/** The approved name of a self-declared one: control and bidirectional-override characters
 *  removed and cut to the limit; a name with nothing left keeps a neutral placeholder. */
function cleanClientNameForApproval(name: string): string {
  return cleanClientName(name, { cut: true }) ?? "Unnamed client";
}

/** §47.9 Delete: the row goes, and its grants, tokens and pending consents with it (ON DELETE
 *  CASCADE). Audited `mcp.client_deleted` with the live connections it ended. */
export async function deleteClient(pool: Pool, id: string, actorUserId: string): Promise<boolean> {
  if (!UUID_RE.test(id)) return false;
  return inTransaction(pool, async (client) => {
    const { rows } = await client.query<{ client_id: string; client_name: string; source: ClientSource; redirect_uris: string[]; live: number }>(
      `select c.client_id, c.client_name, c.source, c.redirect_uris,
              (select count(*)::int from oauth_grants g where g.client_id = c.id and g.revoked_at is null) as live
         from oauth_clients c where c.id = $1 for update`,
      [id],
    );
    const row = rows[0];
    if (!row) return false;
    await client.query(`delete from oauth_clients where id = $1`, [id]);
    await appendAudit(client, {
      actorUserId,
      action: "mcp.client_deleted",
      targetType: "mcp_client",
      targetId: id,
      before: { client: row.client_name, clientId: row.client_id, source: row.source, redirectUris: row.redirect_uris, liveConnections: row.live },
    });
    return true;
  });
}

/** Block or unblock one client. Its grants stay either way (unblocking restores them). Audited
 *  `mcp.client_blocked` / `mcp.client_unblocked` when the state actually changes. */
export async function setClientBlocked(pool: Pool, id: string, blocked: boolean, actorUserId: string): Promise<AdminClient | null> {
  if (!UUID_RE.test(id)) return null;
  return inTransaction(pool, async (client) => {
    const { rows: changed } = await client.query<{ client_name: string }>(
      blocked
        ? `update oauth_clients set blocked_at = now() where id = $1 and blocked_at is null returning client_name`
        : `update oauth_clients set blocked_at = null where id = $1 and blocked_at is not null returning client_name`,
      [id],
    );
    if (changed[0]) {
      await appendAudit(client, {
        actorUserId,
        action: blocked ? "mcp.client_blocked" : "mcp.client_unblocked",
        targetType: "mcp_client",
        targetId: id,
        after: { client: changed[0].client_name },
      });
    }
    return getAdminClient(client, id);
  });
}
