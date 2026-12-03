// A registration's own endpoint without its HTTP gate (INNOBOX_SPEC.md §47.16, RFC 7592): a client
// that registered under v1.33.0 reads or deletes its own registration with the registration access
// token it was given once, and can never change it — what an admin approved and what people
// approved must not change underneath them. No other client holds a token. The route keeps the on/off gate and the per-IP limit; the answers live here so
// the live-DB suite can run them.
//
// It reads ONE registration — the one the token belongs to — and no challenge, solution, user,
// namespace, count or setting (invariant 2). No session is read and a cookie is ignored.
//
// Relative imports only (no `@/`) so the gated .dbtest.ts suite runs under the plain node runner.
import type { Pool } from "pg";
import { bearerToken, registrationDocument } from "./oauth";
import { authenticateRegistration, deleteRegistration } from "./store";

const NO_STORE = { "cache-control": "no-store" } as const;

/** The methods a registration answers. Every other one — `PUT` included — is 405. */
export const REGISTRATION_ALLOW = "GET, DELETE";

/** One 401 for a missing token, a wrong one, an unknown `client_id` and a client that has no token
 *  (any client but a v1.33.0 registration) — so the endpoint never says whether a `client_id` exists. */
export function registrationUnauthorized(): Response {
  return Response.json({ error: "invalid_token" }, { status: 401, headers: { ...NO_STORE, "WWW-Authenticate": "Bearer" } });
}

/** A blocked registration stays, as the admin's record of it: neither read nor deleted. */
function registrationBlocked(): Response {
  return Response.json({ error: "access_denied", error_description: "An administrator has blocked this application." }, { status: 403, headers: NO_STORE });
}

/** A registration cannot be updated (§47.16). */
export function registrationMethodNotAllowed(): Response {
  return Response.json(
    { error: "invalid_request", error_description: "A registration can be read or deleted, not changed. A platform administrator approves AI tools in InnoBox." },
    { status: 405, headers: { ...NO_STORE, Allow: REGISTRATION_ALLOW } },
  );
}

/** `GET /oauth/register/:client_id` → 200 with the registered metadata and the token as presented. */
export async function answerRegistrationRead(pool: Pool, clientId: string, authorization: string | null, baseUrl: string): Promise<Response> {
  const token = bearerToken(authorization);
  const client = await authenticateRegistration(pool, clientId, token);
  if (!client || !token) return registrationUnauthorized();
  if (client.blocked) return registrationBlocked();
  return Response.json(registrationDocument(client, baseUrl, token), { headers: NO_STORE });
}

/** `DELETE /oauth/register/:client_id` → 204. `deleted` tells the route to count it. */
export async function answerRegistrationDelete(pool: Pool, clientId: string, authorization: string | null): Promise<{ response: Response; deleted: boolean }> {
  const client = await authenticateRegistration(pool, clientId, bearerToken(authorization));
  if (!client) return { response: registrationUnauthorized(), deleted: false };
  if (client.blocked) return { response: registrationBlocked(), deleted: false };
  const result = await deleteRegistration(pool, client.id);
  if (result.status === "blocked") return { response: registrationBlocked(), deleted: false };
  // Gone between the two statements (a second DELETE racing the first): the token no longer
  // belongs to anything, which is what the 401 says.
  if (result.status === "gone") return { response: registrationUnauthorized(), deleted: false };
  return { response: new Response(null, { status: 204, headers: NO_STORE }), deleted: true };
}
