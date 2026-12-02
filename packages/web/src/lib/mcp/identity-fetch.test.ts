// Pins the identity-document fetch (INNOBOX_SPEC.md §47.4) against a stubbed resolver and a LOCAL
// plain-HTTP server through the injectable request primitive — this suite never touches the
// internet. Every failure reason; nothing requested for a host with a private address; one request
// (never followed) for a redirect; the read stopped at 64 KiB; one structured log line per fetch,
// never the body.
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { fetchIdentityDocument, loadIdentityDocument, type IdentityRequestFn } from "./identity-fetch";

const URL_ = "https://tool.example/oauth/client.json";
const PUBLIC = { address: "20.50.2.3", family: 4 as const };
const resolveTo = (...addrs: { address: string; family: 4 | 6 }[]) => async () => addrs;
const silent = () => {};

async function withServer(handler: http.RequestListener, fn: (port: number, hits: http.IncomingMessage[]) => Promise<void>) {
  const hits: http.IncomingMessage[] = [];
  const server = http.createServer((req, res) => {
    hits.push(req);
    handler(req, res);
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  try {
    await fn((server.address() as AddressInfo).port, hits);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((r) => server.close(() => r()));
  }
}

/** Sends the pinned HTTPS request to the local HTTP server — after checking the options the
 *  guard set: port 443, https, GET, the pinned lookup, a dedicated agent, no credentials. */
function localRequest(port: number, seen: { pinned: string[]; headers: Record<string, unknown>[] }): IdentityRequestFn {
  return (options, onResponse) => {
    options.lookup!("ignored.example", {}, (_err, address) => seen.pinned.push(String(address)));
    assert.equal(options.port, 443);
    assert.equal(options.protocol, "https:");
    assert.equal(options.method, "GET");
    assert.ok(options.agent instanceof Object, "a dedicated agent — never the (proxy-aware) global one");
    seen.headers.push(options.headers as Record<string, unknown>);
    return http.request({ host: "127.0.0.1", port, path: options.path, method: options.method, headers: options.headers }, onResponse);
  };
}

const goodDoc = {
  client_id: URL_,
  client_name: "Tool",
  redirect_uris: ["http://127.0.0.1/callback", "https://tool.example/cb"],
  token_endpoint_auth_method: "none",
};

test("a valid document: fetched once over the pinned address, GET with Accept JSON and no cookie", async () => {
  const lines: Record<string, unknown>[] = [];
  await withServer(
    (_req, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(goodDoc));
    },
    async (port, hits) => {
      const seen = { pinned: [] as string[], headers: [] as Record<string, unknown>[] };
      const r = await loadIdentityDocument(URL_, { resolve: resolveTo(PUBLIC), request: localRequest(port, seen), log: (l) => lines.push(l) });
      assert.ok(r.ok, JSON.stringify(r));
      if (r.ok) assert.equal(r.value.clientName, "Tool");
      assert.equal(hits.length, 1);
      assert.equal(hits[0]!.url, "/oauth/client.json");
      assert.deepEqual(seen.pinned, [PUBLIC.address], "connects to the vetted address");
      assert.equal(seen.headers[0]!.accept, "application/json");
      assert.equal(seen.headers[0]!.host, "tool.example");
      assert.equal("cookie" in seen.headers[0]!, false);
      assert.equal("authorization" in seen.headers[0]!, false);
    },
  );
  assert.equal(lines.length, 1, "one structured line per fetch");
  assert.equal(lines[0]!.outcome, "ok");
  assert.equal(lines[0]!.url, URL_);
  assert.equal(JSON.stringify(lines[0]).includes("redirect_uris"), false, "the body is never logged");
});

test("a host with a private address: refused before any request", async () => {
  let requested = 0;
  const r = await fetchIdentityDocument(URL_, {
    resolve: resolveTo(PUBLIC, { address: "10.0.0.5", family: 4 }),
    request: (() => {
      requested++;
      throw new Error("must not be called");
    }) as unknown as IdentityRequestFn,
    log: silent,
  });
  assert.deepEqual([r.ok, !r.ok && r.reason], [false, "blocked_host"]);
  assert.equal(requested, 0);
  const literal = await fetchIdentityDocument("https://127.0.0.1/x.json", { resolve: resolveTo(PUBLIC), log: silent });
  assert.equal(!literal.ok && literal.reason, "blocked_host");
});

test("the URL form, DNS failure and an unreachable host", async () => {
  assert.equal((await fetchIdentityDocument("http://tool.example/x", { resolve: resolveTo(PUBLIC), log: silent })).ok, false);
  const form = await fetchIdentityDocument("https://tool.example/", { resolve: resolveTo(PUBLIC), log: silent });
  assert.equal(!form.ok && form.reason, "not_https");
  const dns = await fetchIdentityDocument(URL_, {
    resolve: async () => {
      throw new Error("ENOTFOUND");
    },
    log: silent,
  });
  assert.equal(!dns.ok && dns.reason, "unreachable");
  await withServer(
    (_req, res) => {
      res.writeHead(500);
      res.end("{}");
    },
    async (port) => {
      const seen = { pinned: [] as string[], headers: [] as Record<string, unknown>[] };
      const r = await fetchIdentityDocument(URL_, { resolve: resolveTo(PUBLIC), request: localRequest(port, seen), log: silent });
      assert.equal(!r.ok && r.reason, "unreachable");
    },
  );
});

test("a redirect: one request, never followed", async () => {
  await withServer(
    (_req, res) => {
      res.writeHead(302, { location: "http://169.254.169.254/latest/meta-data/" });
      res.end();
    },
    async (port, hits) => {
      const seen = { pinned: [] as string[], headers: [] as Record<string, unknown>[] };
      const r = await fetchIdentityDocument(URL_, { resolve: resolveTo(PUBLIC), request: localRequest(port, seen), log: silent });
      assert.equal(!r.ok && r.reason, "redirected");
      assert.equal(hits.length, 1);
    },
  );
});

test("the read stops at 64 KiB, declared or streamed", async () => {
  const big = JSON.stringify({ ...goodDoc, pad: "x".repeat(70 * 1024) });
  // Declared: refused on the header alone.
  await withServer(
    (_req, res) => {
      res.writeHead(200, { "content-type": "application/json", "content-length": String(Buffer.byteLength(big)) });
      res.end(big);
    },
    async (port) => {
      const seen = { pinned: [] as string[], headers: [] as Record<string, unknown>[] };
      const r = await fetchIdentityDocument(URL_, { resolve: resolveTo(PUBLIC), request: localRequest(port, seen), log: silent });
      assert.equal(!r.ok && r.reason, "too_large");
    },
  );
  // Streamed without a length: cut once the running total passes the cap.
  await withServer(
    (_req, res) => {
      res.writeHead(200, { "content-type": "application/json", "transfer-encoding": "chunked" });
      for (let i = 0; i < 70; i++) res.write("x".repeat(1024));
      res.end();
    },
    async (port) => {
      const seen = { pinned: [] as string[], headers: [] as Record<string, unknown>[] };
      const r = await fetchIdentityDocument(URL_, { resolve: resolveTo(PUBLIC), request: localRequest(port, seen), log: silent });
      assert.equal(!r.ok && r.reason, "too_large");
    },
  );
});

test("not JSON, a JSON array, and a document that fails validation", async () => {
  const answer = async (body: string): Promise<string> => {
    let outcome = "";
    await withServer(
      (_req, res) => {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(body);
      },
      async (port) => {
        const seen = { pinned: [] as string[], headers: [] as Record<string, unknown>[] };
        const r = await loadIdentityDocument(URL_, { resolve: resolveTo(PUBLIC), request: localRequest(port, seen), log: silent });
        outcome = r.ok ? "ok" : r.reason;
      },
    );
    return outcome;
  };
  assert.equal(await answer("<html>"), "not_json");
  assert.equal(await answer("[1,2]"), "not_json");
  assert.equal(await answer(JSON.stringify({ ...goodDoc, client_id: `${URL_}/` })), "client_id_mismatch");
  assert.equal(await answer(JSON.stringify({ ...goodDoc, token_endpoint_auth_method: "private_key_jwt" })), "confidential_client");
});

test("a resolver that hangs is cut off by the same limit, before any request", async () => {
  let requested = 0;
  const started = Date.now();
  const r = await fetchIdentityDocument(URL_, {
    resolve: () => new Promise(() => {}),
    request: (() => {
      requested++;
      throw new Error("must not be called");
    }) as unknown as IdentityRequestFn,
    timeoutMs: 150,
    log: silent,
  });
  assert.equal(!r.ok && r.reason, "unreachable");
  assert.equal(requested, 0);
  assert.ok(Date.now() - started < 2000);
});

test("a host that never answers times out as unreachable", async () => {
  await withServer(
    () => {
      /* never answers */
    },
    async (port) => {
      const seen = { pinned: [] as string[], headers: [] as Record<string, unknown>[] };
      const r = await fetchIdentityDocument(URL_, { resolve: resolveTo(PUBLIC), request: localRequest(port, seen), timeoutMs: 150, log: silent });
      assert.equal(!r.ok && r.reason, "unreachable");
    },
  );
});
