// Data layer of the agent-access OAuth server (INNOBOX_SPEC.md §25.3, §25.9, §25.10, §25.13,
// §25.14): the five settings, registered clients and their registration tokens, single-use pending
// consents, grants, codes, rotating refresh tokens with reuse detection, bearer authentication for
// /mcp, verification and the hold, and the person's and the platform admin's views. Tokens are
// stored only as SHA-256 hashes and never logged. Every grant creation/revocation, block/unblock,
// verify/unverify and settings change is audited; reads, registrations and token issue/rotation are
// not (they are metrics).
// Relative imports only (no `@/`) so the gated .dbtest.ts suites run under the plain node runner.
import { timingSafeEqual } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import {
  DEFAULT_MCP_SETTINGS,
  MCP_ACCESS_TTL_KEY,
  MCP_ENABLED_KEY,
  MCP_REFRESH_TTL_KEY,
  MCP_RESTRICTED_CONTENT_KEY,
  MCP_SCOPE,
  MCP_UNVERIFIED_CLIENTS_KEY,
  mcpSettingsFromValues,
  revokeGrant,
  type McpSettings,
  type McpUnverifiedClients,
} from "@innobox/shared";
import { appendAudit } from "../audit";
import { inTransaction } from "../db";
import { awardAgentConnected } from "../gamification";
import {
  AUTHORIZATION_CODE_TTL_SECONDS,
  PENDING_AUTHORIZATION_TTL_MINUTES,
  hashToken,
  mintToken,
  verifyPkceS256,
  type ClientRegistration,
  type ValidatedAuthorization,
} from "./oauth";
import { clientState, destinationLabels, isClientHeld, type ClientState } from "./verification";

type Db = Pool | PoolClient;

// ── Settings (§25.10) ────────────────────────────────────────────────────────────────────

const SETTING_KEYS = [MCP_ENABLED_KEY, MCP_RESTRICTED_CONTENT_KEY, MCP_ACCESS_TTL_KEY, MCP_REFRESH_TTL_KEY, MCP_UNVERIFIED_CLIENTS_KEY];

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
      [MCP_UNVERIFIED_CLIENTS_KEY, next.unverifiedClients],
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

// ── Clients ──────────────────────────────────────────────────────────────────────────────

export interface OauthClient {
  /** The row id (uuid). */
  id: string;
  /** The opaque public `client_id` the client presents. */
  clientId: string;
  clientName: string;
  redirectUris: string[];
  blocked: boolean;
  /** §25.14: a platform admin verified this registration. */
  verified: boolean;
  /** §25.14: the first signed-in person shown this client's consent or waiting page (null until
   *  someone is, and again once that person is erased). */
  firstRequestedBy: string | null;
  /** §25.14: whether anyone has been shown one of those pages — what makes a held client "waiting". */
  firstRequested: boolean;
  /** §25.14: event 29 has been written for this client — once per client, ever. */
  holdNotified: boolean;
}

interface ClientRow {
  id: string;
  client_id: string;
  client_name: string;
  redirect_uris: string[];
  blocked_at: Date | null;
  verified_at: Date | null;
  first_requested_by: string | null;
  first_requested_at: Date | null;
  hold_notified_at: Date | null;
}

const CLIENT_COLS = `id, client_id, client_name, redirect_uris, blocked_at, verified_at, first_requested_by, first_requested_at, hold_notified_at`;

const toClient = (r: ClientRow): OauthClient => ({
  id: r.id,
  clientId: r.client_id,
  clientName: r.client_name,
  redirectUris: r.redirect_uris,
  blocked: r.blocked_at !== null,
  verified: r.verified_at !== null,
  firstRequestedBy: r.first_requested_by,
  firstRequested: r.first_requested_at !== null,
  holdNotified: r.hold_notified_at !== null,
});

/** What the registration response and the §25.14 read of it are built from. */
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

const REGISTERED_COLS = `${CLIENT_COLS}, created_at, client_uri, software_id, software_version`;

const toRegistered = (r: RegisteredRow): RegisteredClient => ({
  ...toClient(r),
  createdAt: r.created_at,
  clientUri: r.client_uri,
  softwareId: r.software_id,
  softwareVersion: r.software_version,
});

/**
 * RFC 7591: stores a client and returns it. Registration alone grants nothing. Not audited.
 * §25.14: also mints the RFC 7592 registration access token — 256 random bits, returned here this
 * once and stored only as its SHA-256 hash, like every other token. It never expires and is never
 * rotated; it ends with the registration.
 */
export async function registerClient(pool: Pool, reg: ClientRegistration, ip: string | null): Promise<RegisteredClient & { registrationAccessToken: string }> {
  const registrationAccessToken = mintToken();
  const { rows } = await pool.query<RegisteredRow>(
    `insert into oauth_clients (client_id, client_name, client_uri, logo_uri, redirect_uris, software_id, software_version, registered_ip, registration_token_hash)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     returning ${REGISTERED_COLS}`,
    [mintToken(), reg.clientName, reg.clientUri, reg.logoUri, reg.redirectUris, reg.softwareId, reg.softwareVersion, ip, hashToken(registrationAccessToken)],
  );
  return { ...toRegistered(rows[0]!), registrationAccessToken };
}

export async function findClient(db: Db, clientId: string | null): Promise<OauthClient | null> {
  if (!clientId || clientId.length > 200) return null;
  const { rows } = await db.query<ClientRow>(`select ${CLIENT_COLS} from oauth_clients where client_id = $1`, [clientId]);
  return rows[0] ? toClient(rows[0]) : null;
}

export async function findClientById(db: Db, id: string): Promise<OauthClient | null> {
  const { rows } = await db.query<ClientRow>(`select ${CLIENT_COLS} from oauth_clients where id = $1`, [id]);
  return rows[0] ? toClient(rows[0]) : null;
}

/** §25.3 consent-phishing notice: whether any person has ever approved the client (an
 *  `oauth_grants` row, revoked or not) and when it registered — the two extra lines of the notice
 *  an unverified client carries (§25.14). */
export async function clientApprovalHistory(db: Db, clientRowId: string): Promise<{ everApproved: boolean; createdAt: Date }> {
  const { rows } = await db.query<{ created_at: Date; ever_approved: boolean }>(
    `select c.created_at, exists (select 1 from oauth_grants g where g.client_id = c.id) as ever_approved
       from oauth_clients c where c.id = $1`,
    [clientRowId],
  );
  const row = rows[0];
  if (!row) return { everApproved: false, createdAt: new Date() };
  return { everApproved: row.ever_approved, createdAt: row.created_at };
}

// ── First opened by, and the hold's one notice (§25.14) ─────────────────────────────────

/**
 * Stamps the first signed-in person InnoBox showed the consent page or the waiting page for a
 * client — once: later people change nothing, and a blocked client is never stamped. It is who
 * OPENED the page, which a crafted link can cause, not who registered; platform admins see it as
 * "first opened by", someone to ask before verifying. Returns whether this call wrote the stamp.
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
 * Claims the one event 29 a client ever causes: true for exactly one caller, however many requests
 * arrive at once. Run it in the transaction that writes the notices, so a failed write releases the
 * claim with the rollback.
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

// ── A registration's own endpoint (RFC 7592, §25.14) ────────────────────────────────────

/** A hash no token has, compared against when there is no stored one — so a missing client and a
 *  client without a token take the same path as a wrong token. */
const NO_TOKEN_HASH = "0".repeat(64);

/**
 * The client a registration access token belongs to, or null. The stored value is a SHA-256 hash
 * and so is what it is compared with, in constant time. An unknown `client_id`, a client registered
 * before §25.14 (no token), a missing token and a wrong one are ONE answer — the caller turns all
 * four into the same 401, so the endpoint never says whether a `client_id` exists.
 */
export async function authenticateRegistration(db: Db, clientId: string, token: string | null): Promise<RegisteredClient | null> {
  const known = clientId.length > 0 && clientId.length <= 200;
  const { rows } = known
    ? await db.query<RegisteredRow & { registration_token_hash: string | null }>(`select ${REGISTERED_COLS}, registration_token_hash from oauth_clients where client_id = $1`, [clientId])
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
 * row or was verified: an unused, unverified registration leaves as the sweep would have taken it.
 */
export async function deleteRegistration(pool: Pool, clientRowId: string): Promise<DeleteRegistrationResult> {
  return inTransaction(pool, async (client) => {
    const { rows } = await client.query<{ client_name: string; redirect_uris: string[]; blocked_at: Date | null; verified_at: Date | null }>(
      `select client_name, redirect_uris, blocked_at, verified_at from oauth_clients where id = $1 for update`,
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
    const audited = grants.length > 0 || row.verified_at !== null;
    if (audited) {
      await appendAudit(client, {
        actorUserId: null,
        action: "mcp.client_deleted",
        targetType: "mcp_client",
        targetId: clientRowId,
        after: { client: row.client_name, destinations: destinationLabels(row.redirect_uris), connectionsEnded, verified: row.verified_at !== null },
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

export type ApproveResult = { status: "ok"; code: string; grantCreated: boolean } | { status: "blocked" };

/**
 * Approve: writes or refreshes the person's live grant for the client and mints a single-use,
 * 60-second authorization code bound to the PKCE challenge, redirect URI and resource. A new grant
 * is audited `mcp.grant_created` and earns the person's one `agent_connected` (§25.12).
 */
export async function approveAuthorization(pool: Pool, userId: string, clientRowId: string, request: ValidatedAuthorization): Promise<ApproveResult> {
  return inTransaction(pool, async (client) => {
    const { rows: clients } = await client.query<{ client_name: string; blocked_at: Date | null }>(
      `select client_name, blocked_at from oauth_clients where id = $1 for share`,
      [clientRowId],
    );
    const oauthClient = clients[0];
    if (!oauthClient || oauthClient.blocked_at) return { status: "blocked" };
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
}

export async function listConnections(db: Db, userId: string): Promise<AgentConnection[]> {
  const { rows } = await db.query<{ id: string; client_name: string; created_at: Date; last_used_at: Date | null }>(
    `select g.id, c.client_name, g.created_at, g.last_used_at
       from oauth_grants g join oauth_clients c on c.id = g.client_id
      where g.user_id = $1 and g.revoked_at is null
      order by g.created_at desc`,
    [userId],
  );
  return rows.map((r) => ({ id: r.id, clientName: r.client_name, authorizedAt: r.created_at.toISOString(), lastUsedAt: r.last_used_at?.toISOString() ?? null }));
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

// ── Platform admin (§25.10) ──────────────────────────────────────────────────────────────

export interface AdminClientRow {
  id: string;
  /** Shown as text, never a link; `client_uri` and `logo_uri` are never returned (§25.14). */
  clientName: string;
  /** One per distinct redirect target: "This computer", an `https` host, `<scheme>://`. */
  destinations: string[];
  /** The one chip: blocked, verified, waiting (held and a person has tried) or unverified. */
  state: ClientState;
  createdAt: string;
  verifiedAt: string | null;
  /** The first person shown the client's consent or waiting page — platform admins only. Null
   *  when nobody has been, and when that person has since been erased (the moment stays). */
  firstOpenedBy: { id: string; name: string } | null;
  firstOpenedAt: string | null;
  lastUsedAt: string | null;
  liveConnections: number;
  blocked: boolean;
  blockedAt: string | null;
}

const ADMIN_CLIENT_SELECT = `
  select c.id, c.client_name, c.redirect_uris, c.created_at, c.last_used_at, c.blocked_at, c.verified_at,
         c.first_requested_by, c.first_requested_at, u.display_name as first_requested_name,
         (select count(*)::int from oauth_grants g where g.client_id = c.id and g.revoked_at is null) as live
    from oauth_clients c
    left join users u on u.id = c.first_requested_by`;

type AdminClientQueryRow = {
  id: string;
  client_name: string;
  redirect_uris: string[];
  created_at: Date;
  last_used_at: Date | null;
  blocked_at: Date | null;
  verified_at: Date | null;
  first_requested_by: string | null;
  first_requested_at: Date | null;
  first_requested_name: string | null;
  live: number;
};

const toAdminClient = (r: AdminClientQueryRow, setting: McpUnverifiedClients): AdminClientRow => ({
  id: r.id,
  clientName: r.client_name,
  destinations: destinationLabels(r.redirect_uris),
  state: clientState(setting, {
    blocked: r.blocked_at !== null,
    verified: r.verified_at !== null,
    redirectUris: r.redirect_uris,
    firstRequested: r.first_requested_at !== null,
  }),
  createdAt: r.created_at.toISOString(),
  verifiedAt: r.verified_at?.toISOString() ?? null,
  firstOpenedBy: r.first_requested_by && r.first_requested_name !== null ? { id: r.first_requested_by, name: r.first_requested_name } : null,
  firstOpenedAt: r.first_requested_at?.toISOString() ?? null,
  lastUsedAt: r.last_used_at?.toISOString() ?? null,
  liveConnections: r.live,
  blocked: r.blocked_at !== null,
  blockedAt: r.blocked_at?.toISOString() ?? null,
});

/** §25.14 order: waiting clients first, the longest-waiting at the top; then the rest, newest
 *  first. The state depends on the setting, so the order is settled here, not in SQL. */
export async function listAdminClients(db: Db): Promise<AdminClientRow[]> {
  const { unverifiedClients } = await getMcpSettings(db);
  const { rows } = await db.query<AdminClientQueryRow>(`${ADMIN_CLIENT_SELECT} order by c.created_at desc`);
  const all = rows.map((r) => toAdminClient(r, unverifiedClients));
  // ISO timestamps of one shape: the plain string order is the time order.
  const opened = (c: AdminClientRow): string => c.firstOpenedAt ?? "";
  const waiting = all.filter((c) => c.state === "waiting").sort((a, b) => (opened(a) < opened(b) ? -1 : opened(a) > opened(b) ? 1 : 0));
  return [...waiting, ...all.filter((c) => c.state !== "waiting")];
}

async function adminClientById(db: Db, id: string): Promise<AdminClientRow | null> {
  const { unverifiedClients } = await getMcpSettings(db);
  const { rows } = await db.query<AdminClientQueryRow>(`${ADMIN_CLIENT_SELECT} where c.id = $1`, [id]);
  return rows[0] ? toAdminClient(rows[0], unverifiedClients) : null;
}

/** The card's three counts. A client is waiting for verification when it is held and a person has
 *  tried to connect it; only unverified, unblocked clients somebody opened can be, so the held rule
 *  runs over those rows alone. */
export async function mcpCounts(db: Db): Promise<{ liveConnections: number; registeredClients: number; waitingClients: number }> {
  const { unverifiedClients } = await getMcpSettings(db);
  const { rows } = await db.query<{ live: number; clients: number }>(
    `select (select count(*)::int from oauth_grants where revoked_at is null) as live, (select count(*)::int from oauth_clients) as clients`,
  );
  const { rows: opened } = await db.query<{ redirect_uris: string[] }>(
    `select redirect_uris from oauth_clients where verified_at is null and blocked_at is null and first_requested_at is not null`,
  );
  const waitingClients = opened.filter((c) => isClientHeld(unverifiedClients, { verified: false, redirectUris: c.redirect_uris })).length;
  return { liveConnections: rows[0]?.live ?? 0, registeredClients: rows[0]?.clients ?? 0, waitingClients };
}

/** Block or unblock one client. Its grants stay either way (unblocking restores them). Audited
 *  `mcp.client_blocked` / `mcp.client_unblocked` when the state actually changes. */
export async function setClientBlocked(pool: Pool, id: string, blocked: boolean, actorUserId: string): Promise<AdminClientRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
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
    return adminClientById(client, id);
  });
}

export interface VerifyResult {
  client: AdminClientRow;
  /** Set when this call verified a client that was HELD just before it and somebody had opened:
   *  the person event 30 may be owed to. The caller decides after the commit (§25.14). */
  releasedFor: string | null;
}

/**
 * Verify one registration, or remove its verification (§25.14) — one row, never a name, a host or a
 * software id. Verify sets `verified_at` and `verified_by` and is audited `mcp.client_verified`
 * with the client name and its destinations (what the admin vouched for); Remove verification
 * clears both and is audited `mcp.client_unverified`. Idempotent like Block and Unblock: a repeat
 * changes nothing and writes no audit row. A blocked client can be verified; it stays blocked, and
 * being blocked it was not held, so it releases nobody. Live connections are untouched either way.
 */
export async function setClientVerified(pool: Pool, id: string, verified: boolean, actorUserId: string): Promise<VerifyResult | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return inTransaction(pool, async (client) => {
    const { rows } = await client.query<ClientRow>(`select ${CLIENT_COLS} from oauth_clients where id = $1 for update`, [id]);
    if (!rows[0]) return null;
    const before = toClient(rows[0]);
    let releasedFor: string | null = null;
    if (verified !== before.verified) {
      if (verified) {
        const { unverifiedClients } = await getMcpSettings(client);
        if (!before.blocked && isClientHeld(unverifiedClients, before)) releasedFor = before.firstRequestedBy;
        await client.query(`update oauth_clients set verified_at = now(), verified_by = $2 where id = $1`, [id, actorUserId]);
      } else {
        await client.query(`update oauth_clients set verified_at = null, verified_by = null where id = $1`, [id]);
      }
      await appendAudit(client, {
        actorUserId,
        action: verified ? "mcp.client_verified" : "mcp.client_unverified",
        targetType: "mcp_client",
        targetId: id,
        after: verified ? { client: before.clientName, destinations: destinationLabels(before.redirectUris) } : { client: before.clientName },
      });
    }
    const row = await adminClientById(client, id);
    return row ? { client: row, releasedFor } : null;
  });
}
