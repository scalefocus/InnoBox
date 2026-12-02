// GET /oauth/authorize (INNOBOX_SPEC.md §25.3, §25.14): validates the authorization request, then
// shows the consent page — outside AppShell, no script. Needs a session: the middleware sends a
// signed-out visitor through the Entra sign-in and back here. A parameter supplied twice is refused
// BEFORE client_id or redirect_uri is read, with the non-redirecting error page, as are an unknown
// client and an unregistered redirect URI; a client the Unverified applications setting holds back
// gets the 403 waiting page before anything else about its request is validated; every other
// problem goes back to the client's redirect URI. The validated request is stored in
// oauth_pending_authorizations and the form carries only that row's id. The page carries the base
// CSP like every other: its form posts to 'self' and is answered with a forwarding page, not a
// redirect. (The 303 in answerAuthorize answers a plain navigation, not a form submission —
// sign-in is started by script — so form-action does not apply to it.) Everything after the
// session lives in lib/mcp/authorize.ts.
import { publicBaseUrl } from "@innobox/shared/public-url";
import { getSessionUser } from "@/lib/auth";
import { pool } from "@/lib/db";
import { answerAuthorize } from "@/lib/mcp/authorize";
import { recordMcpEvent, settingsOr503 } from "@/lib/mcp/http";
import { countClientHeld } from "@/lib/mcp/metrics";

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
  if (answer.refused) {
    // §25.11 carve-outs: both name the client and carry the person.
    const held = answer.refused.kind === "held";
    if (held) countClientHeld();
    recordMcpEvent({
      status: 403,
      method: "GET",
      route: "/oauth/authorize",
      errorCode: held ? "mcp_client_held" : "mcp_client_blocked",
      message: held
        ? `unverified client "${answer.refused.clientName}" was held: it waits for an administrator to verify it`
        : `blocked client "${answer.refused.clientName}" asked for a new grant`,
      userId: user.id,
    });
  }
  return answer.response;
}
