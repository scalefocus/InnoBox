// GET / DELETE /oauth/register/:client_id (INNOBOX_SPEC.md §47.16): RFC 7592 — a client that registered
// under v1.33.0 reads or deletes its own registration with the registration access token
// `POST /oauth/register` returned then. No other client has a token: registration is retired (§47.2).
// Deleting ends every connection made through it. Any other method — PUT included — is 405: a
// registration cannot be changed. Like the other protocol routes it reads no session (a cookie is
// ignored), is exempt from the Origin check (called by programs), answers 503 while agent access is
// off and is never cached; it shares the 60-per-minute per-IP bucket of the token endpoint. A
// missing token, a wrong one, an unknown client_id and a client without a token are one 401.
import { publicBaseUrl } from "@innobox/shared/public-url";
import { pool } from "@/lib/db";
import { ipLimited, settingsOr503 } from "@/lib/mcp/http";
import { countRegistrationDeleted } from "@/lib/mcp/metrics";
import { answerRegistrationDelete, answerRegistrationRead, registrationMethodNotAllowed } from "@/lib/mcp/registration";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ client_id: string }> };

export async function GET(req: Request, context: Context): Promise<Response> {
  const gate = await settingsOr503();
  if (!gate.ok) return gate.response;
  const limited = ipLimited(req, "mcp-ip");
  if (limited) return limited;
  const { client_id: clientId } = await context.params;
  return answerRegistrationRead(pool, clientId, req.headers.get("authorization"), publicBaseUrl() || new URL(req.url).origin);
}

export async function DELETE(req: Request, context: Context): Promise<Response> {
  const gate = await settingsOr503();
  if (!gate.ok) return gate.response;
  const limited = ipLimited(req, "mcp-ip");
  if (limited) return limited;
  const { client_id: clientId } = await context.params;
  const answer = await answerRegistrationDelete(pool, clientId, req.headers.get("authorization"));
  if (answer.deleted) countRegistrationDeleted();
  return answer.response;
}

/** A registration can be read or deleted, never updated (§47.16). */
async function notAllowed(): Promise<Response> {
  const gate = await settingsOr503();
  if (!gate.ok) return gate.response;
  return registrationMethodNotAllowed();
}

// Named one by one: left to the framework, HEAD would run GET and OPTIONS would advertise whatever
// is exported here.
export const PUT = notAllowed;
export const POST = notAllowed;
export const PATCH = notAllowed;
export const HEAD = notAllowed;
export const OPTIONS = notAllowed;
