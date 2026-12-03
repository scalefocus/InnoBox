// GET /oauth/authorize without its session layer (INNOBOX_SPEC.md §25.3, §47.5, §47.16): what the
// handler does once agent access is on and it knows who is asking. The route keeps the on/off gate,
// the sign-in redirect and the system-log rows; everything after that lives here so the live-DB
// suite can run it.
//
// The order is the contract. A parameter supplied twice is refused BEFORE client_id or redirect_uri
// is read; then the client (§47.5) — unknown, blocked, or registered itself and not approved — before
// anything else about the request is validated, so a refused client never sends the browser to its
// redirect URI, with a code or with an error, and no pending row is written. The two refusals a
// platform admin can resolve (`unknown_url`, `unreviewed`) are recorded on the waiting list and may
// tell the admins (§47.16); their page ends with the closing line that says what happens next. Only
// then is the request validated and the consent page shown.
//
// Relative imports only (no `@/`) so the gated .dbtest.ts suite runs under the plain node runner.
import type { Pool } from "pg";
import type { McpSettings } from "@innobox/shared";
import { CLIENT_ID_ECHO_MAX, addressWithoutQuery, clientSignInVerdict } from "./clients";
import { htmlResponse, renderConsentPage, renderErrorPage, renderNotApprovedPage, type WaitingOutcome } from "./consent-page";
import { checkAuthorizeRequest, duplicateParameter, mcpResource, redirectWith } from "./oauth";
import { createPendingAuthorization, findClient } from "./store";
import { noteRefusal } from "./waiting";

/** A refusal the route writes a §25.11 / §47.11 system-log row for. Each names the client. */
export type AuthorizeRefusal =
  | { kind: "blocked"; clientName: string }
  | { kind: "not_approved"; reason: "unknown_url" | "unreviewed"; clientId: string; clientName: string | null }
  | { kind: "redirect_mismatch"; clientId: string; clientName: string; redirectUri: string };

export interface AuthorizeAnswer {
  response: Response;
  refused: AuthorizeRefusal | null;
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
  const page = (html: string, status = 200, refused: AuthorizeRefusal | null = null): AuthorizeAnswer => ({ response: htmlResponse(html, status), refused });

  const duplicate = duplicateParameter(params);
  if (duplicate) return page(renderErrorPage(`The request names "${duplicate}" more than once.`), 400);

  // §47.5: the client first — unknown, blocked, or self-registered and never approved.
  const clientId = params.get("client_id");
  const client = await findClient(pool, clientId);
  const verdict = clientSignInVerdict(clientId, client);
  if (!verdict.ok) {
    if (verdict.case === "blocked") return page(renderErrorPage(verdict.message), verdict.status, { kind: "blocked", clientName: client!.clientName });
    if (verdict.case === "unknown_url" || verdict.case === "unreviewed") {
      const outcome = await noteRefusal(pool, client ? { kind: "client", client } : { kind: "url", clientId: clientId! }, user).catch((err: unknown): WaitingOutcome => {
        console.error(JSON.stringify({ level: "error", msg: "waiting-list notice failed", error: String(err) }));
        return "ask";
      });
      return page(renderNotApprovedPage(verdict.message, outcome), verdict.status, {
        kind: "not_approved",
        reason: verdict.case,
        clientId: (clientId ?? "").slice(0, CLIENT_ID_ECHO_MAX),
        clientName: client?.clientName ?? null,
      });
    }
    return page(renderErrorPage(verdict.message), verdict.status);
  }

  const check = checkAuthorizeRequest(params, client, mcpResource(base));
  if (!check.ok) {
    if (!check.redirect) {
      const refused: AuthorizeRefusal | null =
        check.reason === "redirect_mismatch"
          ? { kind: "redirect_mismatch", clientId: client!.clientId, clientName: client!.clientName, redirectUri: addressWithoutQuery(params.get("redirect_uri") ?? "") }
          : null;
      return page(renderErrorPage(check.message), 400, refused);
    }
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
  return page(
    renderConsentPage({
      clientName: client!.clientName,
      redirectUri: check.value.redirectUri,
      personName: user.displayName,
      requestId,
      restrictedShared: settings.restrictedContentEnabled,
    }),
  );
}
