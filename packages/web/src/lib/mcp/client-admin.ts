// The platform admin's MCP client management without its HTTP layer (INNOBOX_SPEC.md §47.4,
// §47.9, §47.11): preview, create and change a client. The routes keep the session gate and the
// body read; everything after that lives here so the live-DB suite can run it with a stubbed
// identity fetch. Every 409 and 422 is `{ error, detail }`.
//
// An identity document is fetched only here — for a platform admin's Preview, an approval by
// identity URL, or a Refresh — and an approval or refresh fetches it AGAIN and accepts only the
// ticked addresses it lists, never the list the browser sent. `limit` lets the route apply the
// right rate-limit bucket at the right moment: `mcp-client-fetch` for anything that may fetch,
// `mutation` for the rest.
//
// An approval that resolves a refusal — an Approve of an unreviewed client, or a create by an
// identity URL on the waiting list — tells the first person refused for it, after the commit
// (§47.16 event 30). A failed notice never fails the approval.
//
// Relative imports only (no `@/`) so the gated .dbtest.ts suite runs under the plain node runner.
import type { Pool } from "pg";
import {
  IDENTITY_FAILURE_DETAIL,
  checkIdentityUrl,
  parseClientCreate,
  parseClientPatch,
  parseRedirectList,
  pickApprovedRedirects,
  redirectOptions,
  type IdentityFailure,
} from "./clients";
import { loadIdentityDocument, type IdentityFetchDeps } from "./identity-fetch";
import { createClient, findClient, getAdminClient, updateClient, type UpdateClientInput } from "./store";
import { notifyClientApproved } from "./waiting";

export interface ClientAdminOptions {
  /** Injected in tests: the resolver and transport of the identity fetch. */
  fetch?: IdentityFetchDeps;
  /** The route's rate limiter: a 429 Response, or null to go on. */
  limit?: (bucket: "mcp-client-fetch" | "mutation") => Response | null;
}

export const CLIENT_EXISTS_DETAIL = "This identity URL is already approved. Refresh or edit that client instead.";

function problem(status: 409 | 422, error: string, detail: string): Response {
  return Response.json({ error, detail }, { status });
}

const identityProblem = (reason: IdentityFailure) => problem(422, reason, IDENTITY_FAILURE_DETAIL[reason]);
const notFound = () => Response.json({ error: "client not found" }, { status: 404 });

/** Event 30 after an approval committed; logged, never thrown. */
async function tellFirstOpener(pool: Pool, clientRowId: string, firstOpener: string | null, approvedBy: string): Promise<void> {
  await notifyClientApproved(pool, clientRowId, firstOpener, approvedBy).catch((err: unknown) =>
    console.error(JSON.stringify({ level: "error", msg: "client-approved notice failed", error: String(err) })),
  );
}

/** POST /api/admin/mcp/clients/preview: `{ url }` for a new client, `{ id }` for a Refresh. */
export async function previewClient(pool: Pool, body: Record<string, unknown>, opts: ClientAdminOptions = {}): Promise<Response> {
  const limited = opts.limit?.("mcp-client-fetch");
  if (limited) return limited;
  let url: string;
  let current: string[] | undefined;
  if (typeof body.id === "string") {
    const client = await getAdminClient(pool, body.id);
    if (!client) return notFound();
    if (client.source !== "metadata") return problem(422, "invalid", "Only a client approved by its identity URL can be refreshed.");
    url = client.clientId;
    current = client.redirectUris.map((r) => r.uri);
  } else {
    const form = checkIdentityUrl(body.url);
    if (!form.ok) return identityProblem("not_https");
    url = form.url;
  }
  const doc = await loadIdentityDocument(url, opts.fetch);
  if (!doc.ok) return identityProblem(doc.reason);
  return Response.json({
    clientId: doc.value.clientId,
    clientName: doc.value.clientName,
    clientUri: doc.value.clientUri,
    redirectUris: redirectOptions(doc.value.redirectUris, current),
    ...(current ? { current } : {}),
  });
}

/** POST /api/admin/mcp/clients: approve a client by identity URL or by hand. 201 with the client. */
export async function createClientFromBody(pool: Pool, body: Record<string, unknown>, actorUserId: string, opts: ClientAdminOptions = {}): Promise<Response> {
  const limited = opts.limit?.(body.source === "metadata" ? "mcp-client-fetch" : "mutation");
  if (limited) return limited;
  const parsed = parseClientCreate(body);
  if (!parsed.ok) return problem(422, parsed.error, parsed.detail);
  const input = parsed.value;

  if (input.source === "manual") {
    const created = await createClient(pool, { source: "manual", clientName: input.clientName, redirectUris: input.redirectUris, app: input.app }, actorUserId);
    if (created.status === "client_exists") return problem(409, "client_exists", CLIENT_EXISTS_DETAIL);
    return Response.json({ client: created.client }, { status: 201 });
  }

  // An identity URL that already has a row is a 409 before anything is fetched.
  if (await findClient(pool, input.url)) return problem(409, "client_exists", CLIENT_EXISTS_DETAIL);
  const doc = await loadIdentityDocument(input.url, opts.fetch);
  if (!doc.ok) return identityProblem(doc.reason);
  const picked = pickApprovedRedirects(doc.value, input.redirectUris);
  if (!picked.ok) return problem(422, "invalid", picked.detail);
  const created = await createClient(
    pool,
    {
      source: "metadata",
      clientId: doc.value.clientId,
      clientName: input.clientName ?? doc.value.clientName,
      redirectUris: picked.value,
      clientUri: doc.value.clientUri,
      logoUri: doc.value.logoUri,
      app: input.app,
    },
    actorUserId,
  );
  if (created.status === "client_exists") return problem(409, "client_exists", CLIENT_EXISTS_DETAIL);
  await tellFirstOpener(pool, created.client.id, created.approvedFor, actorUserId);
  return Response.json({ client: created.client }, { status: 201 });
}

/** PATCH /api/admin/mcp/clients/:id: name, tag, return addresses (a Refresh for an identity-URL
 *  client), and approving a client that registered itself. */
export async function patchClientFromBody(pool: Pool, id: string, body: Record<string, unknown>, actorUserId: string, opts: ClientAdminOptions = {}): Promise<Response> {
  const parsed = parseClientPatch(body);
  if (!parsed.ok) {
    const limited = opts.limit?.("mutation");
    if (limited) return limited;
    return problem(422, parsed.error, parsed.detail);
  }
  const current = await getAdminClient(pool, id);
  if (!current) {
    const limited = opts.limit?.("mutation");
    return limited ?? notFound();
  }
  const refresh = parsed.value.redirectUris !== undefined && current.source === "metadata";
  const limited = opts.limit?.(refresh ? "mcp-client-fetch" : "mutation");
  if (limited) return limited;

  const input: UpdateClientInput = { clientName: parsed.value.clientName, app: parsed.value.app, approved: parsed.value.approved };
  if (parsed.value.redirectUris !== undefined) {
    if (current.source === "self_registered") {
      return problem(422, "invalid", "A client that registered itself is approved with the return addresses it has, or deleted.");
    }
    if (refresh) {
      const doc = await loadIdentityDocument(current.clientId, opts.fetch);
      if (!doc.ok) return identityProblem(doc.reason);
      const picked = pickApprovedRedirects(doc.value, parsed.value.redirectUris);
      if (!picked.ok) return problem(422, "invalid", picked.detail);
      input.redirectUris = picked.value;
      input.refreshed = { clientUri: doc.value.clientUri, logoUri: doc.value.logoUri };
    } else {
      const list = parseRedirectList(parsed.value.redirectUris);
      if (!list.ok) return problem(422, "invalid", list.detail);
      input.redirectUris = list.value;
    }
  }

  const result = await updateClient(pool, id, input, actorUserId);
  if (result.status === "not_found") return notFound();
  if (result.status === "invalid") return problem(422, result.error, result.detail);
  await tellFirstOpener(pool, id, result.approvedFor, actorUserId);
  return Response.json({ client: result.client });
}
