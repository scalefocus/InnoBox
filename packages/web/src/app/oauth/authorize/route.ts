// GET /oauth/authorize (INNOBOX_SPEC.md §25.3, §47.5, §47.16): validates the authorization request,
// then shows the consent page — outside AppShell, no script. Needs a session: the middleware sends a
// signed-out visitor through the Entra sign-in and back here, BEFORE anything about the client is
// read, so the page stays a session surface. Then, in order: a parameter supplied twice is refused;
// the client is checked (unknown, blocked, or registered itself and not approved — §47.5), before
// the rest of the request is read; then an unapproved redirect URI. Each of these answers with the
// non-redirecting error page — the two an admin can resolve with the §47.16 closing line; every
// other problem goes back to the client's redirect URI. The validated request is stored in
// oauth_pending_authorizations and the form carries only that row's id. The page carries the base
// CSP like every other: its form posts to 'self' and is answered with a forwarding page, not a
// redirect. (The 303 in answerAuthorize answers a plain navigation, not a form submission —
// sign-in is started by script — so form-action does not apply to it.) Everything after the
// session lives in lib/mcp/authorize.ts.
import { publicBaseUrl } from "@innobox/shared/public-url";
import { getSessionUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { answerAuthorize } from "@/lib/mcp/authorize";
import { recordClientEvent, recordMcpEvent, settingsOr503 } from "@/lib/mcp/http";

export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<Response> {
  const gate = await settingsOr503();
  if (!gate.ok) return gate.response;
  const url = new URL(req.url);

  const user = await getSessionUser();
  if (!user) {
    const home = new URL("/", publicBaseUrl() || url.origin);
    home.searchParams.set("callbackUrl", url.pathname + url.search);
    return Response.redirect(home.toString(), 302);
  }

  const answer = await answerAuthorize(pool, user, url.searchParams, gate.settings, publicBaseUrl());
  const refused = answer.refused;
  // §25.11 / §47.11 carve-outs: each names the client and carries the person.
  if (refused?.kind === "blocked") {
    recordMcpEvent({
      status: 403,
      method: "GET",
      route: "/oauth/authorize",
      errorCode: "mcp_client_blocked",
      message: `blocked client "${refused.clientName}" asked for a new grant`,
      userId: user.id,
    });
  } else if (refused?.kind === "not_approved") {
    recordClientEvent({
      errorCode: "mcp_client_not_approved",
      clientId: refused.clientId,
      reason: refused.reason,
      message:
        refused.reason === "unknown_url"
          ? `client "${refused.clientId}" is not approved (unknown_url)`
          : `client "${refused.clientName ?? ""}" (${refused.clientId}) registered itself and is not approved (unreviewed)`,
      userId: user.id,
    });
  } else if (refused?.kind === "redirect_mismatch") {
    recordClientEvent({
      errorCode: "mcp_client_redirect_mismatch",
      clientId: refused.clientId,
      reason: "redirect_mismatch",
      message: `client "${refused.clientName}" asked to return to ${refused.redirectUri}, which is not one of its approved addresses`,
      userId: user.id,
    });
  }
  return answer.response;
}
