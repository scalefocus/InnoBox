// POST /oauth/register (INNOBOX_SPEC.md §25.3, §25.14): RFC 7591 open dynamic client registration.
// Any MCP client may register and receives a client_id; registration alone grants nothing — a
// person still signs in and consents, and a client no platform admin has verified may be held
// before it can even ask. Public clients only, exact redirect URIs of the accepted shapes, 10
// registrations per IP per hour; a client never granted within 7 days, and not verified, is swept
// by the worker. The answer also carries a registration access token and the registration's own
// URI (RFC 7592), with which the registrant can read or delete it — never change it.
// No credential, no session, no Origin check (called by programs). Not audited — a metric.
import { publicBaseUrl } from "@innobox/shared/public-url";
import { pool } from "@/lib/db";
import { readJsonObject } from "@/lib/http";
import { clientIp, ipLimited, NO_STORE, oauthError, settingsOr503 } from "@/lib/mcp/http";
import { countRegistration } from "@/lib/mcp/metrics";
import { parseRegistration, registrationDocument } from "@/lib/mcp/oauth";
import { registerClient } from "@/lib/mcp/store";

export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  const gate = await settingsOr503();
  if (!gate.ok) return gate.response;
  const limited = ipLimited(req, "mcp-register");
  if (limited) return limited;
  const read = await readJsonObject(req);
  if (!read.ok) return read.response;
  const parsed = parseRegistration(read.value);
  if (!parsed.ok) return oauthError(400, parsed.error, parsed.description);

  const client = await registerClient(pool, parsed.value, clientIp(req));
  countRegistration();
  // The token is shown this once: only its hash was stored.
  return Response.json(registrationDocument(client, publicBaseUrl() || new URL(req.url).origin, client.registrationAccessToken), { status: 201, headers: NO_STORE });
}
