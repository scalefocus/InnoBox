// /oauth/register (INNOBOX_SPEC.md §47.2): retired. Open dynamic client registration (RFC 7591)
// let any caller create a client whose name and return addresses it chose; platform admins now
// approve every client. Every method answers 410 with `no-store`. The handlers read no request
// and touch no database, so they need no rate limit, and they answer the same whether agent access
// is on or off — the one /oauth/* path that does not answer 503 while off. The path stays on the
// auth-free allowlist and keeps its Origin-check exemption, so a program that still calls it gets
// this answer, not a sign-in redirect or a 403. Not recorded in the system log.

export const dynamic = "force-dynamic";

const REGISTRATION_RETIRED_BODY = {
  error: "registration_not_supported",
  error_description: "InnoBox does not accept client registrations. A platform administrator approves AI agent clients.",
} as const;

function gone(): Response {
  return Response.json(REGISTRATION_RETIRED_BODY, { status: 410, headers: { "cache-control": "no-store" } });
}

export const GET = gone;
export const HEAD = (): Response => new Response(null, { status: 410, headers: { "cache-control": "no-store" } });
export const POST = gone;
export const PUT = gone;
export const PATCH = gone;
export const DELETE = gone;
export const OPTIONS = gone;
