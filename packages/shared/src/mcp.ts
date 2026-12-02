// Agent access through an MCP server (INNOBOX_SPEC.md §25) — the pure, CLIENT-SAFE half (also
// exposed at `@innobox/shared/mcp`): the five platform settings with their defaults and bounds,
// the settings-patch validation, the fixed vocabulary the web tier, the worker and the admin
// card share, and the copy of the two §25.14 notices (events 29 and 30). The DB writers live in the
// server-only `mcp-grants.ts` and in the web tier.

// ── Platform settings (§25.10) ───────────────────────────────────────────────────────────

export const MCP_ENABLED_KEY = "mcp_enabled";
export const MCP_RESTRICTED_CONTENT_KEY = "mcp_restricted_content_enabled";
export const MCP_ACCESS_TTL_KEY = "mcp_access_token_ttl_minutes";
export const MCP_REFRESH_TTL_KEY = "mcp_refresh_token_ttl_days";
export const MCP_UNVERIFIED_CLIENTS_KEY = "mcp_unverified_clients";

export const MCP_ACCESS_TTL_MINUTES = { min: 5, max: 1440, default: 60 } as const;
export const MCP_REFRESH_TTL_DAYS = { min: 1, max: 365, default: 90 } as const;

/** §25.14: which applications no platform admin has verified may ask a person for a connection —
 *  any of them, only those whose every redirect URI is a loopback address, or none. */
export const MCP_UNVERIFIED_CLIENTS = ["any", "loopback", "none"] as const;
export type McpUnverifiedClients = (typeof MCP_UNVERIFIED_CLIENTS)[number];

/** §25.14: the three choices as the card words them, in the order it shows them. */
export const MCP_UNVERIFIED_CLIENTS_LABEL: Record<McpUnverifiedClients, string> = {
  any: "Any application",
  loopback: "Only on the person's own computer",
  none: "None — verify first",
};

/** §25.14: the helper text under the control. */
export const MCP_UNVERIFIED_CLIENTS_HINT =
  "Tools that run on a person's own computer, such as Claude Code, connect without waiting. Applications hosted elsewhere wait for you to verify them.";

function isUnverifiedClients(value: unknown): value is McpUnverifiedClients {
  return typeof value === "string" && (MCP_UNVERIFIED_CLIENTS as readonly string[]).includes(value);
}

export interface McpSettings {
  /** Allow AI agents to connect — off by default. Off means dormant, not revoked. */
  enabled: boolean;
  /** Allow namespace-restricted content over MCP — off by default (§25.5). */
  restrictedContentEnabled: boolean;
  accessTokenTtlMinutes: number;
  refreshTokenTtlDays: number;
  /** Which unverified applications may ask for a connection — own computer only by default (§25.14). */
  unverifiedClients: McpUnverifiedClients;
}

export const DEFAULT_MCP_SETTINGS: McpSettings = {
  enabled: false,
  restrictedContentEnabled: false,
  accessTokenTtlMinutes: MCP_ACCESS_TTL_MINUTES.default,
  refreshTokenTtlDays: MCP_REFRESH_TTL_DAYS.default,
  unverifiedClients: "loopback",
};

function inRange(value: unknown, bounds: { min: number; max: number }): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= bounds.min && value <= bounds.max;
}

/** Reads the five settings from their platform_settings values (jsonb, already parsed). A value
 *  that is missing or out of bounds falls back to its default — never to something wider. */
export function mcpSettingsFromValues(values: Partial<Record<string, unknown>>): McpSettings {
  return {
    enabled: values[MCP_ENABLED_KEY] === true,
    restrictedContentEnabled: values[MCP_RESTRICTED_CONTENT_KEY] === true,
    accessTokenTtlMinutes: inRange(values[MCP_ACCESS_TTL_KEY], MCP_ACCESS_TTL_MINUTES) ? (values[MCP_ACCESS_TTL_KEY] as number) : MCP_ACCESS_TTL_MINUTES.default,
    refreshTokenTtlDays: inRange(values[MCP_REFRESH_TTL_KEY], MCP_REFRESH_TTL_DAYS) ? (values[MCP_REFRESH_TTL_KEY] as number) : MCP_REFRESH_TTL_DAYS.default,
    unverifiedClients: isUnverifiedClients(values[MCP_UNVERIFIED_CLIENTS_KEY]) ? values[MCP_UNVERIFIED_CLIENTS_KEY] : DEFAULT_MCP_SETTINGS.unverifiedClients,
  };
}

/** `PATCH admin/mcp`: any subset of the five settings, each validated server-side. Unknown keys
 *  are ignored; an empty patch is refused (nothing to change). A refusal's `status` is its HTTP
 *  status when it is not the usual 400: 422 for an `unverifiedClients` that is not one of the three
 *  values (§25.14). */
export function parseMcpSettingsPatch(body: Record<string, unknown>): { ok: true; value: Partial<McpSettings> } | { ok: false; error: string; status?: 422 } {
  const value: Partial<McpSettings> = {};
  for (const key of ["enabled", "restrictedContentEnabled"] as const) {
    if (body[key] === undefined) continue;
    if (typeof body[key] !== "boolean") return { ok: false, error: `${key} must be a boolean` };
    value[key] = body[key] as boolean;
  }
  if (body.accessTokenTtlMinutes !== undefined) {
    if (!inRange(body.accessTokenTtlMinutes, MCP_ACCESS_TTL_MINUTES)) {
      return { ok: false, error: `the access token lifetime must be a whole number of minutes from ${MCP_ACCESS_TTL_MINUTES.min} to ${MCP_ACCESS_TTL_MINUTES.max}` };
    }
    value.accessTokenTtlMinutes = body.accessTokenTtlMinutes;
  }
  if (body.refreshTokenTtlDays !== undefined) {
    if (!inRange(body.refreshTokenTtlDays, MCP_REFRESH_TTL_DAYS)) {
      return { ok: false, error: `the refresh token lifetime must be a whole number of days from ${MCP_REFRESH_TTL_DAYS.min} to ${MCP_REFRESH_TTL_DAYS.max}` };
    }
    value.refreshTokenTtlDays = body.refreshTokenTtlDays;
  }
  if (body.unverifiedClients !== undefined) {
    if (!isUnverifiedClients(body.unverifiedClients)) {
      return { ok: false, status: 422, error: `unverifiedClients must be one of ${MCP_UNVERIFIED_CLIENTS.join(", ")}` };
    }
    value.unverifiedClients = body.unverifiedClients;
  }
  if (Object.keys(value).length === 0) return { ok: false, error: "nothing to change" };
  return { ok: true, value };
}

// ── Vocabulary ───────────────────────────────────────────────────────────────────────────

/** The one OAuth scope (§25.3): the boundary is the person's role, re-resolved on every call. */
export const MCP_SCOPE = "mcp";

/** The path of the MCP endpoint under PUBLIC_BASE_URL — also the RFC 8707 resource. */
export const MCP_PATH = "/mcp";

/** Why a grant was revoked — the `reason` of the `mcp.grant_revoked` audit row (§25.13):
 *  `refresh_reuse` and `code_reuse` are the §25.3 replay detections (an already-rotated refresh
 *  token, or an already-exchanged authorization code, presented again); `client_deleted` is a
 *  registrant deleting its own registration, which ends every connection made through it (§25.14). */
export type GrantRevokeReason = "user" | "deactivated" | "erased" | "refresh_reuse" | "code_reuse" | "client_deleted";

/** The "via agent" attribution a detail payload carries (§25.8): null for browser-created items;
 *  the client name, or null for an anonymous item — a client name could point to one person. */
export type ViaAgent = { client: string | null } | null;

export function viaAgentOf(mcpClientName: string | null | undefined, isAnonymous: boolean): ViaAgent {
  if (!mcpClientName) return null;
  return { client: isAnonymous ? null : mcpClientName };
}

// ── §25.14 notices (§12.1 events 29 and 30) ──────────────────────────────────────────────
//
// Neither notice carries the application's name, its destination, its `client_uri` or its
// `software_id` (§25.14 decision 6): all four are text an anonymous registrant chose, and a message
// InnoBox sends must not carry it into an inbox. So none of these functions takes anything about the
// client — the admin reads it on the card, beside the destination.

/** The id of the AI agents (MCP) card on Platform settings, and the link event 29 opens it by. */
export const MCP_CARD_ANCHOR = "ai-agents";
export const MCP_CARD_LINK = `/admin/settings#${MCP_CARD_ANCHOR}`;

/** Where event 30 points: the person's own connections (§25.9). */
export const AGENTS_LINK = "/agents";

/** Event 29, the inbox line: who ran into the hold. */
export function clientWaitingMessage(personName: string): string {
  return `${personName} tried to connect an AI application that is waiting for verification.`;
}

/** Event 29, the e-mail's subject. */
export const CLIENT_WAITING_SUBJECT = "An AI application is waiting for verification";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** A moment as an e-mail states it — "1 Dec 2026, 14:05 UTC". There is no browser to convert it for
 *  the reader, and a month name reads the same in either date style. */
export function emailMoment(at: Date): string {
  const two = (n: number): string => String(n).padStart(2, "0");
  return `${at.getUTCDate()} ${MONTHS[at.getUTCMonth()]} ${at.getUTCFullYear()}, ${two(at.getUTCHours())}:${two(at.getUTCMinutes())} UTC`;
}

/** Event 29, the e-mail's body — the worker appends the link to the card. */
export function clientWaitingEmailText(personName: string, at: Date): string {
  return [
    `${personName} tried to connect an AI application on ${emailMoment(at)}.`,
    "Nobody can connect it until an administrator verifies it.",
    "Read where it sends people before you verify it:",
  ].join("\n\n");
}

/** Event 30, the inbox line and the e-mail's body — the worker appends the link to AI agents. */
export const CLIENT_VERIFIED_MESSAGE = "The AI application you tried to connect has been verified. Start the connection again from your AI tool.";

/** Event 30, the e-mail's subject. */
export const CLIENT_VERIFIED_SUBJECT = "Your AI application can now connect";
