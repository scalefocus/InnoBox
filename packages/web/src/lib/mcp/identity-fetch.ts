// Fetching an MCP client's identity document (INNOBOX_SPEC.md §47.4) — SERVER-ONLY (node:https).
// Runs only for a platform admin's Preview, Approve or Refresh; never during a sign-in, so a
// sign-in can never make InnoBox call a URL the caller picked.
//
// It goes through the §2.4 outbound guard the channel webhooks use (§12.4), via `vetWebhookUrl`:
//   - https on 443 only; the host is resolved and refused if ANY address is not public;
//   - the connection is pinned to the vetted address (no second resolution, no rebinding window);
//     the host name stays the SNI / Host / certificate name and TLS verification is on;
//   - a dedicated agent, so proxy environment variables are never honoured;
//   - one GET with `Accept: application/json`, no cookie, no credential; no redirect is followed;
//     5 seconds for the whole exchange; the body is read up to 64 KiB.
// Each fetch writes one structured log line with the URL, the outcome and the duration — never
// the document's body. Results carry FIXED reason codes only, never a library message.
import https from "node:https";
import type { ClientRequest, IncomingMessage } from "node:http";
import type { LookupFunction } from "node:net";
import { defaultWebhookResolver, vetWebhookUrl, type WebhookResolver } from "@innobox/shared/webhook-send";
import {
  IDENTITY_DOC_MAX_BYTES,
  IDENTITY_FETCH_TIMEOUT_MS,
  checkIdentityUrl,
  validateIdentityDocument,
  type IdentityDocument,
  type IdentityFailure,
} from "./clients";

export type IdentityRequestFn = (options: https.RequestOptions, onResponse: (res: IncomingMessage) => void) => ClientRequest;

export interface IdentityFetchDeps {
  resolve?: WebhookResolver;
  request?: IdentityRequestFn;
  timeoutMs?: number;
  now?: () => number;
  /** The structured log line; tests capture it. */
  log?: (line: Record<string, unknown>) => void;
}

export type IdentityFetchResult = { ok: true; body: unknown; durationMs: number } | { ok: false; reason: IdentityFailure; durationMs: number };

const defaultLog = (line: Record<string, unknown>) => console.log(JSON.stringify(line));

/** One GET of the document under the outbound guard. Never throws. */
export async function fetchIdentityDocument(raw: string, deps: IdentityFetchDeps = {}): Promise<IdentityFetchResult> {
  const now = deps.now ?? Date.now;
  const started = now();
  const log = deps.log ?? defaultLog;
  const done = (result: IdentityFetchResult, url: string): IdentityFetchResult => {
    log({ level: "info", msg: "mcp identity document fetch", url: url.slice(0, 512), outcome: result.ok ? "ok" : result.reason, durationMs: result.durationMs });
    return result;
  };
  const fail = (reason: IdentityFailure, url: string) => done({ ok: false, reason, durationMs: Math.max(0, now() - started) }, url);

  const form = checkIdentityUrl(raw);
  if (!form.ok) return fail("not_https", String(raw));
  const timeoutMs = deps.timeoutMs ?? IDENTITY_FETCH_TIMEOUT_MS;
  // The 5 seconds cover the whole exchange, the DNS lookup included: a resolver that hangs must
  // not hold an admin's request past the limit.
  let lookupTimer: ReturnType<typeof setTimeout> | undefined;
  const vet = await Promise.race([
    vetWebhookUrl(form.url, deps.resolve ?? defaultWebhookResolver),
    new Promise<"timeout">((resolve) => {
      lookupTimer = setTimeout(() => resolve("timeout"), timeoutMs);
    }),
  ]);
  clearTimeout(lookupTimer);
  if (vet === "timeout") return fail("unreachable", form.url);
  if (!vet.ok) return fail(vet.reason === "blocked_address" ? "blocked_host" : vet.reason === "dns" ? "unreachable" : "not_https", form.url);

  const { url, hostname, address } = vet;
  const pinned: LookupFunction = (_host, options, callback) => {
    const cb = callback as (err: NodeJS.ErrnoException | null, address: string | { address: string; family: number }[], family?: number) => void;
    if ((options as { all?: boolean } | undefined)?.all) cb(null, [{ address: address.address, family: address.family }]);
    else cb(null, address.address, address.family);
  };
  const isLiteral = address.address === hostname;
  const request = deps.request ?? (https.request as unknown as IdentityRequestFn);
  const remainingMs = Math.max(1, timeoutMs - (now() - started));

  const outcome = await new Promise<{ ok: true; body: unknown } | { ok: false; reason: IdentityFailure }>((resolve) => {
    let settled = false;
    let req: ClientRequest | undefined;
    const finish = (r: { ok: true; body: unknown } | { ok: false; reason: IdentityFailure }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(r);
      req?.destroy();
    };
    const timer = setTimeout(() => finish({ ok: false, reason: "unreachable" }), remainingMs);
    try {
      req = request(
        {
          protocol: "https:",
          hostname,
          port: 443,
          path: `${url.pathname}${url.search}`,
          method: "GET",
          headers: { host: url.host, accept: "application/json", "user-agent": "InnoBox" },
          lookup: pinned,
          servername: isLiteral ? undefined : hostname,
          rejectUnauthorized: true,
          agent: new https.Agent({ keepAlive: false }),
        },
        (res) => {
          const status = res.statusCode ?? 0;
          if (status >= 300 && status < 400) {
            finish({ ok: false, reason: "redirected" });
            res.destroy();
            return;
          }
          if (status !== 200) {
            finish({ ok: false, reason: "unreachable" });
            res.destroy();
            return;
          }
          const declared = Number(res.headers["content-length"]);
          if (Number.isFinite(declared) && declared > IDENTITY_DOC_MAX_BYTES) {
            finish({ ok: false, reason: "too_large" });
            res.destroy();
            return;
          }
          const chunks: Buffer[] = [];
          let read = 0;
          res.on("data", (chunk: Buffer) => {
            read += chunk.length;
            if (read > IDENTITY_DOC_MAX_BYTES) {
              finish({ ok: false, reason: "too_large" });
              res.destroy();
              return;
            }
            chunks.push(chunk);
          });
          res.on("end", () => {
            let body: unknown;
            try {
              body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
            } catch {
              finish({ ok: false, reason: "not_json" });
              return;
            }
            finish(body && typeof body === "object" && !Array.isArray(body) ? { ok: true, body } : { ok: false, reason: "not_json" });
          });
          res.on("error", () => finish({ ok: false, reason: "unreachable" }));
        },
      );
    } catch {
      finish({ ok: false, reason: "unreachable" });
      return;
    }
    req.on("error", () => finish({ ok: false, reason: "unreachable" }));
    req.end();
  });

  const durationMs = Math.max(0, now() - started);
  return done(outcome.ok ? { ok: true, body: outcome.body, durationMs } : { ok: false, reason: outcome.reason, durationMs }, form.url);
}

/** Fetches and validates: the document a preview shows and an approval or refresh snapshots. */
export async function loadIdentityDocument(raw: string, deps: IdentityFetchDeps = {}): Promise<{ ok: true; value: IdentityDocument } | { ok: false; reason: IdentityFailure }> {
  const fetched = await fetchIdentityDocument(raw, deps);
  if (!fetched.ok) return { ok: false, reason: fetched.reason };
  const form = checkIdentityUrl(raw);
  if (!form.ok) return { ok: false, reason: "not_https" };
  return validateIdentityDocument(form.url, fetched.body);
}
