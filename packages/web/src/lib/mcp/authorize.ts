// GET /oauth/authorize without its session layer (INNOBOX_SPEC.md §25.3, §25.14): what the handler
// does once agent access is on and it knows who is asking. The route keeps the on/off gate and the
// sign-in redirect; everything after that lives here so the live-DB suite can run it.
//
// The order is the contract. A parameter supplied twice is refused BEFORE client_id or redirect_uri
// is read; then an unknown client and a blocked one; then — §25.14 — the HOLD, before anything else
// about the request is validated: a client the `mcp_unverified_clients` setting holds back gets the
// 403 waiting page whatever the rest of its request looks like, no pending row is written, and the
// browser is never sent to its redirect URI, with a code or with an error. Only then is the request
// validated and the consent page shown.
//
// Relative imports only (no `@/`) so the gated .dbtest.ts suite runs under the plain node runner.
import type { Pool } from "pg";
import type { McpSettings } from "@innobox/shared";
import { htmlResponse, renderConsentPage, renderErrorPage, renderWaitingPage, type WaitingOutcome } from "./consent-page";
import { noteHeld } from "./hold";
import { checkAuthorizeRequest, duplicateParameter, mcpResource, redirectWith } from "./oauth";
import { clientApprovalHistory, createPendingAuthorization, findClient, stampFirstRequested } from "./store";
import { isClientHeld } from "./verification";

export interface AuthorizeAnswer {
  response: Response;
  /** Set when a blocked or a held client was refused: the route writes the §25.11 system-log row
   *  (and, for a hold, counts it). */
  refused: { kind: "blocked" | "held"; clientName: string } | null;
}

/** `base` is the canonical base URL: the resource every token is minted for, and the `iss` of an
 *  error sent back to the client. */
export async function answerAuthorize(
  pool: Pool,
  user: { id: string; displayName: string },
  params: URLSearchParams,
  settings: McpSettings,
  base: string,
): Promise<AuthorizeAnswer> {
  const page = (html: string, status = 200): AuthorizeAnswer => ({ response: htmlResponse(html, status), refused: null });

  const duplicate = duplicateParameter(params);
  if (duplicate) return page(renderErrorPage(`The request names "${duplicate}" more than once.`), 400);

  const client = await findClient(pool, params.get("client_id"));
  if (client?.blocked) {
    return {
      response: htmlResponse(renderErrorPage("An administrator has blocked this application."), 403),
      refused: { kind: "blocked", clientName: client.clientName },
    };
  }

  if (client && isClientHeld(settings.unverifiedClients, client)) {
    // First opened by: this person, if nobody was shown one of the two pages before.
    const first = (await stampFirstRequested(pool, client.id, user.id)) || client.firstRequestedBy === user.id;
    const told = await noteHeld(pool, client, user).catch((err: unknown) => {
      console.error(JSON.stringify({ level: "error", msg: "held-client notice failed", error: String(err) }));
      return false;
    });
    const outcome: WaitingOutcome = !told ? "ask" : first ? "notice" : "told";
    return {
      response: htmlResponse(renderWaitingPage({ clientName: client.clientName, redirectUris: client.redirectUris, outcome }), 403),
      refused: { kind: "held", clientName: client.clientName },
    };
  }

  const check = checkAuthorizeRequest(params, client, mcpResource(base));
  if (!check.ok) {
    if (!check.redirect) return page(renderErrorPage(check.message), 400);
    return {
      response: new Response(null, {
        status: 303,
        headers: {
          Location: redirectWith(check.redirectUri, { error: check.error, error_description: check.description, state: check.state, iss: base }),
          "cache-control": "no-store",
        },
      }),
      refused: null,
    };
  }

  const requestId = await createPendingAuthorization(pool, user.id, client!.id, check.value);
  await stampFirstRequested(pool, client!.id, user.id);
  // The anti-phishing notice: every client no platform admin has verified, with a line more while
  // nobody has approved it and another while it is under 24 hours old.
  const history = await clientApprovalHistory(pool, client!.id);
  return page(
    renderConsentPage({
      clientName: client!.clientName,
      redirectUri: check.value.redirectUri,
      personName: user.displayName,
      requestId,
      restrictedShared: settings.restrictedContentEnabled,
      verified: client!.verified,
      everApproved: history.everApproved,
      registeredMinutesAgo: (Date.now() - history.createdAt.getTime()) / 60_000,
    }),
  );
}
