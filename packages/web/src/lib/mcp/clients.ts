// The pure rules of admin-approved MCP clients (INNOBOX_SPEC.md §47): the tool tags and the
// built-in entries, client-name cleaning, the identity-URL and identity-document checks, where a
// return address leads, which boxes arrive ticked, the admin request bodies, and the verdict
// /oauth/authorize gives a client before anything else is read. No DB, no Node APIs — the routes,
// the store and the admin card compose these, and the unit tests drive them directly. Every
// user-facing string here is plain copy: no spec reference ever reaches a page or an API error.
import { classifyRedirectUri } from "./redirect-uris";

// ── Tool tags and sources (§47.3) ─────────────────────────────────────────────────────────

export const TOOL_TAGS = ["claude_code", "claude", "vscode"] as const;
export type ToolTag = (typeof TOOL_TAGS)[number];

export const TOOL_LABEL: Record<ToolTag, string> = { claude_code: "Claude Code", claude: "Claude", vscode: "VS Code" };

export function isToolTag(v: unknown): v is ToolTag {
  return typeof v === "string" && (TOOL_TAGS as readonly string[]).includes(v);
}

export const CLIENT_SOURCES = ["metadata", "manual", "self_registered"] as const;
export type ClientSource = (typeof CLIENT_SOURCES)[number];

/** §47.7: the values the upgrade approves, and what the "documented tool" choice of the Add form
 *  fills in. They are the vendors' own (read 2026-12-02) — copy, not contract. */
export const BUILT_IN_CLIENTS: Record<ToolTag, { clientName: string; source: "metadata" | "manual"; identityUrl: string | null; redirectUris: string[] }> = {
  claude_code: {
    clientName: "Claude Code",
    source: "metadata",
    identityUrl: "https://claude.ai/oauth/claude-code-client-metadata",
    redirectUris: ["http://localhost/callback", "http://127.0.0.1/callback"],
  },
  vscode: {
    clientName: "Visual Studio Code",
    source: "metadata",
    identityUrl: "https://vscode.dev/oauth/client-metadata.json",
    redirectUris: ["http://127.0.0.1:33418/", "https://vscode.dev/redirect"],
  },
  claude: {
    clientName: "Claude",
    source: "manual",
    identityUrl: null,
    redirectUris: ["https://claude.ai/api/mcp/auth_callback"],
  },
};

// ── Limits (§47.3, §47.4) ─────────────────────────────────────────────────────────────────

export const CLIENT_NAME_MAX = 80;
export const CLIENT_REDIRECTS_MAX = 10;
export const IDENTITY_URL_MAX = 512;
export const IDENTITY_DOC_REDIRECTS_MAX = 32;
export const IDENTITY_DOC_MAX_BYTES = 64 * 1024;
export const IDENTITY_FETCH_TIMEOUT_MS = 5_000;
/** How much of a presented client ID a refusal page or a system-log row repeats. */
export const CLIENT_ID_ECHO_MAX = 200;

// ── Names ─────────────────────────────────────────────────────────────────────────────────

// C0 and C1 controls, and the bidirectional marks and overrides that can make a name read as
// something else (LRM/RLM, ALM, LRE…RLO, LRI…PDI).
// eslint-disable-next-line no-control-regex
const NAME_STRIP_RE = /[\u0000-\u001f\u007f-\u009f؜‎‏‪-‮⁦-⁩]/g;

/** A client name with control and bidirectional-override characters removed and the ends
 *  trimmed; cut to 80 characters when `cut` (a name from an identity document), otherwise null
 *  when longer. Null when nothing is left. */
export function cleanClientName(raw: unknown, opts: { cut?: boolean } = {}): string | null {
  if (typeof raw !== "string") return null;
  let name = raw.replace(NAME_STRIP_RE, "").trim();
  if (name.length > CLIENT_NAME_MAX) {
    if (!opts.cut) return null;
    name = name.slice(0, CLIENT_NAME_MAX).trim();
  }
  return name.length > 0 ? name : null;
}

// ── Return addresses (§47.6) ──────────────────────────────────────────────────────────────

/** Where a return address sends the browser: this computer, the https host, or the app scheme. */
export function leadsTo(uri: string): string {
  const kind = classifyRedirectUri(uri);
  if (kind === "loopback") return "this computer";
  try {
    const url = new URL(uri);
    if (kind === "https") return url.host;
    return `${url.protocol}//`;
  } catch {
    return uri;
  }
}

export interface RedirectView {
  uri: string;
  leadsTo: string;
  loopback: boolean;
}

export function redirectView(uri: string): RedirectView {
  return { uri, leadsTo: leadsTo(uri), loopback: classifyRedirectUri(uri) === "loopback" };
}

export const REDIRECT_REFUSED_REASON = "InnoBox can't send a browser back to this address: it must be http on this computer, https, or an app's own scheme, with no wildcard or fragment.";

export interface RedirectOption extends RedirectView {
  allowed: boolean;
  reason?: string;
  /** Whether the box arrives ticked (§47.4 decision 5). */
  ticked: boolean;
}

/**
 * The checkboxes of a preview. For a new client, a usable loopback address arrives ticked and
 * every other address unticked. For a refresh (`current` = the snapshot), an address that is
 * approved now and still listed stays ticked, and a newly listed one follows the new-client rule.
 * An address the rules refuse is never ticked.
 */
export function redirectOptions(listed: readonly string[], current?: readonly string[]): RedirectOption[] {
  return [...new Set(listed)].map((uri) => {
    const kind = classifyRedirectUri(uri);
    const view: RedirectView = { uri, leadsTo: kind ? leadsTo(uri) : uri, loopback: kind === "loopback" };
    if (!kind) return { ...view, allowed: false, reason: REDIRECT_REFUSED_REASON, ticked: false };
    const ticked = current && current.includes(uri) ? true : kind === "loopback";
    return { ...view, allowed: true, ticked };
  });
}

/** An admin-typed list of return addresses: strings, trimmed, de-duplicated, 1–10, each valid. */
export function parseRedirectList(raw: unknown): { ok: true; value: string[] } | { ok: false; detail: string } {
  if (!Array.isArray(raw)) return { ok: false, detail: "List the return addresses." };
  const uris: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== "string") return { ok: false, detail: "Each return address must be text." };
    const uri = entry.trim();
    if (uri === "") continue;
    if (classifyRedirectUri(uri) === null) return { ok: false, detail: `${uri.slice(0, 200)}: ${REDIRECT_REFUSED_REASON}` };
    if (!uris.includes(uri)) uris.push(uri);
  }
  if (uris.length === 0) return { ok: false, detail: "Give at least one return address." };
  if (uris.length > CLIENT_REDIRECTS_MAX) return { ok: false, detail: `A client can have at most ${CLIENT_REDIRECTS_MAX} return addresses.` };
  return { ok: true, value: uris };
}

// ── Identity URLs and documents (§47.4) ───────────────────────────────────────────────────

export const IDENTITY_FAILURES = [
  "not_https",
  "blocked_host",
  "unreachable",
  "redirected",
  "too_large",
  "not_json",
  "client_id_mismatch",
  "missing_field",
  "confidential_client",
  "no_usable_redirect",
] as const;
export type IdentityFailure = (typeof IDENTITY_FAILURES)[number];

/** What each failure means, in the words the admin card shows. */
export const IDENTITY_FAILURE_DETAIL: Record<IdentityFailure, string> = {
  not_https: `An identity URL must be an https address on the standard port, with a path, no fragment and no user name or password, at most ${IDENTITY_URL_MAX} characters.`,
  blocked_host: "This address is on a private or internal network, so InnoBox won't fetch it.",
  unreachable: "InnoBox couldn't fetch the document: the host didn't answer, or answered with an error.",
  redirected: "The address answered with a redirect. InnoBox doesn't follow redirects — use the final address.",
  too_large: "The document is larger than 64 KiB.",
  not_json: "The address didn't answer with a JSON object.",
  client_id_mismatch: "The document's client_id isn't exactly this URL.",
  missing_field: "The document lacks a client_name, a list of redirect_uris, or the authorization-code grant.",
  confidential_client: "The document describes a client that authenticates with a secret. InnoBox only accepts public clients.",
  no_usable_redirect: "None of the document's return addresses is one InnoBox can send a browser to.",
};

/** An identity URL's form: https on the default port, a path other than `/`, no fragment, no
 *  username or password, at most 512 characters. The value is kept exactly as given (trimmed),
 *  because a client presents it character for character. */
export function checkIdentityUrl(raw: unknown): { ok: true; url: string } | { ok: false; reason: "not_https" } {
  const fail = { ok: false, reason: "not_https" } as const;
  if (typeof raw !== "string") return fail;
  const text = raw.trim();
  if (text === "" || text.length > IDENTITY_URL_MAX || /\s/.test(text) || text.includes("#")) return fail;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return fail;
  }
  if (url.protocol !== "https:" || url.port !== "" || url.username || url.password || !url.hostname) return fail;
  if (url.pathname === "" || url.pathname === "/") return fail;
  return { ok: true, url: text };
}

/** True when a presented `client_id` is a well-formed identity URL (the refusal it gets when no
 *  row matches names it as an unapproved tool, and repeats it). Anything else — an https string
 *  with spaces, say — gets the generic refusal, so a crafted link can't put free text on the page. */
export function looksLikeIdentityUrl(clientId: string | null): boolean {
  return checkIdentityUrl(clientId).ok;
}

export interface IdentityDocument {
  clientId: string;
  clientName: string;
  /** Every listed address, as listed (de-duplicated); which of them are usable is §47.6's call. */
  redirectUris: string[];
  clientUri: string | null;
  logoUri: string | null;
}

function httpsOrNull(v: unknown): string | null {
  if (typeof v !== "string" || v.length > 2048 || /\s/.test(v)) return null;
  try {
    const url = new URL(v);
    return url.protocol === "https:" && !url.username && !url.password && url.hostname ? v : null;
  } catch {
    return null;
  }
}

/** Validates a fetched identity document against the URL it was fetched from. */
export function validateIdentityDocument(url: string, doc: unknown): { ok: true; value: IdentityDocument } | { ok: false; reason: IdentityFailure } {
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) return { ok: false, reason: "not_json" };
  const d = doc as Record<string, unknown>;
  if (d.client_id !== url) return { ok: false, reason: "client_id_mismatch" };
  const clientName = cleanClientName(d.client_name, { cut: true });
  if (!clientName) return { ok: false, reason: "missing_field" };
  const uris = d.redirect_uris;
  if (!Array.isArray(uris) || uris.length === 0 || uris.length > IDENTITY_DOC_REDIRECTS_MAX || uris.some((u) => typeof u !== "string")) {
    return { ok: false, reason: "missing_field" };
  }
  if (d.token_endpoint_auth_method !== undefined && d.token_endpoint_auth_method !== "none") return { ok: false, reason: "confidential_client" };
  if (d.grant_types !== undefined && (!Array.isArray(d.grant_types) || !d.grant_types.includes("authorization_code"))) return { ok: false, reason: "missing_field" };
  if (d.response_types !== undefined && (!Array.isArray(d.response_types) || !d.response_types.includes("code"))) return { ok: false, reason: "missing_field" };
  const redirectUris = [...new Set(uris as string[])];
  if (!redirectUris.some((u) => classifyRedirectUri(u) !== null)) return { ok: false, reason: "no_usable_redirect" };
  return { ok: true, value: { clientId: url, clientName, redirectUris, clientUri: httpsOrNull(d.client_uri), logoUri: httpsOrNull(d.logo_uri) } };
}

/** §47.4 step 3: the ticked addresses must all be usable addresses of the document just fetched —
 *  never trusted from the browser — and there must be one to ten of them. */
export function pickApprovedRedirects(doc: IdentityDocument, ticked: unknown): { ok: true; value: string[] } | { ok: false; detail: string } {
  const list = parseRedirectList(ticked);
  if (!list.ok) return list;
  const missing = list.value.find((u) => !doc.redirectUris.includes(u));
  if (missing) return { ok: false, detail: `${missing.slice(0, 200)} isn't listed in the client's identity document.` };
  return list;
}

// ── Admin request bodies (§47.11) ─────────────────────────────────────────────────────────

export type ClientCreate =
  | { source: "metadata"; url: string; redirectUris: unknown; clientName: string | null; app: ToolTag | null }
  | { source: "manual"; clientName: string; redirectUris: string[]; app: ToolTag | null };

export interface ClientPatch {
  clientName?: string;
  /** `null` clears the tag. */
  app?: ToolTag | null;
  /** Raw for a `metadata` client (checked against a fresh fetch), parsed for the others. */
  redirectUris?: unknown;
  approved?: true;
}

export type BodyError = { ok: false; error: string; detail: string };

const invalid = (detail: string): BodyError => ({ ok: false, error: "invalid", detail });

function parseApp(raw: unknown): { ok: true; value: ToolTag | null } | BodyError {
  if (raw === undefined || raw === null) return { ok: true, value: null };
  return isToolTag(raw) ? { ok: true, value: raw } : invalid("The tool must be Claude Code, Claude or VS Code.");
}

function parseName(raw: unknown): { ok: true; value: string } | BodyError {
  const name = cleanClientName(raw);
  return name ? { ok: true, value: name } : invalid(`Give the client a name of 1 to ${CLIENT_NAME_MAX} characters.`);
}

export function parseClientCreate(body: Record<string, unknown>): { ok: true; value: ClientCreate } | BodyError {
  const app = parseApp(body.app);
  if (!app.ok) return app;
  if (body.source === "metadata") {
    const url = checkIdentityUrl(body.url);
    if (!url.ok) return { ok: false, error: "not_https", detail: IDENTITY_FAILURE_DETAIL.not_https };
    let clientName: string | null = null;
    if (body.clientName !== undefined && body.clientName !== null && body.clientName !== "") {
      const name = parseName(body.clientName);
      if (!name.ok) return name;
      clientName = name.value;
    }
    return { ok: true, value: { source: "metadata", url: url.url, redirectUris: body.redirectUris, clientName, app: app.value } };
  }
  if (body.source === "manual") {
    const name = parseName(body.clientName);
    if (!name.ok) return name;
    const uris = parseRedirectList(body.redirectUris);
    if (!uris.ok) return invalid(uris.detail);
    return { ok: true, value: { source: "manual", clientName: name.value, redirectUris: uris.value, app: app.value } };
  }
  return invalid('Choose how the client is approved: "metadata" (an identity URL) or "manual".');
}

export function parseClientPatch(body: Record<string, unknown>): { ok: true; value: ClientPatch } | BodyError {
  const out: ClientPatch = {};
  if (body.clientName !== undefined) {
    const name = parseName(body.clientName);
    if (!name.ok) return name;
    out.clientName = name.value;
  }
  if (body.app !== undefined) {
    const app = parseApp(body.app);
    if (!app.ok) return app;
    out.app = app.value;
  }
  if (body.redirectUris !== undefined) out.redirectUris = body.redirectUris;
  if (body.approved !== undefined) {
    if (body.approved !== true) return invalid("Only approving is possible: send approved: true.");
    out.approved = true;
  }
  if (Object.keys(out).length === 0) return invalid("Nothing to change.");
  return { ok: true, value: out };
}

// ── The /oauth/authorize client check (§47.5) ─────────────────────────────────────────────

export interface ClientForSignIn {
  source: ClientSource;
  approved: boolean;
  blocked: boolean;
}

export type SignInVerdict =
  | { ok: true }
  | { ok: false; case: "unknown_url" | "unknown" | "unreviewed" | "blocked"; status: 400 | 403; message: string };

/** The verdict on the presented client, before the rest of the request is read. `unknown_url` and
 *  `unreviewed` are the two refusals a platform admin can resolve: the page then ends with a §47.16
 *  closing line, and the request may join the waiting list and tell the admins (event 29). */
export function clientSignInVerdict(clientId: string | null, client: ClientForSignIn | null): SignInVerdict {
  if (!client) {
    if (looksLikeIdentityUrl(clientId)) {
      return {
        ok: false,
        case: "unknown_url",
        status: 400,
        message: `This AI tool isn't approved for InnoBox: ${clientId!.slice(0, CLIENT_ID_ECHO_MAX)}`,
      };
    }
    return {
      ok: false,
      case: "unknown",
      status: 400,
      message: "This application isn't registered with InnoBox. Remove InnoBox from your AI tool and add it again from AI agents.",
    };
  }
  if (client.blocked) return { ok: false, case: "blocked", status: 403, message: "An administrator has blocked this application." };
  if (!client.approved) {
    return {
      ok: false,
      case: "unreviewed",
      status: 400,
      message:
        "This application registered itself before InnoBox required administrator approval, so it can't be used to sign in until an administrator approves it. To connect now, remove InnoBox from your AI tool and add it again from AI agents.",
    };
  }
  return { ok: true };
}

/** A return address as the redirect-mismatch event carries it: without its query string. */
export function addressWithoutQuery(uri: string): string {
  const cut = uri.search(/[?#]/);
  return (cut === -1 ? uri : uri.slice(0, cut)).slice(0, CLIENT_ID_ECHO_MAX);
}

// ── The system-log throttle (§47.5) ───────────────────────────────────────────────────────

/**
 * At most one event per key (client ID + reason) an hour, and at most `totalPerHour` events an
 * hour in all — anyone signed in can cause these with a crafted link. In-process, like the rate
 * limits (one web instance in v1; a restart resets it, which can only add events).
 */
export function createEventThrottle(opts: { windowMs?: number; totalPerWindow?: number; now?: () => number } = {}) {
  const windowMs = opts.windowMs ?? 60 * 60 * 1000;
  const total = opts.totalPerWindow ?? 60;
  const now = opts.now ?? Date.now;
  const lastByKey = new Map<string, number>();
  let recent: number[] = [];
  return {
    allow(key: string): boolean {
      const t = now();
      recent = recent.filter((at) => t - at < windowMs);
      for (const [k, at] of lastByKey) if (t - at >= windowMs) lastByKey.delete(k);
      if (lastByKey.has(key) || recent.length >= total) return false;
      lastByKey.set(key, t);
      recent.push(t);
      return true;
    },
  };
}
