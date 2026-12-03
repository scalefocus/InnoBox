// RBAC + §2.4 baseline guard for the MCP client-management routes (INNOBOX_SPEC.md §47.11): every
// handler's FIRST statement is the platform-admin gate (403 for anyone else — namespace admins and
// people with no role included), every state-changing handler takes a rate-limit token (the
// identity-fetching ones through the `mcp-client-fetch` bucket, chosen in lib/mcp/client-admin.ts),
// and every export is wrapped in withSystemLog. The waiting list's Dismiss (§47.16) is one of them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const ROUTES = ["route.ts", path.join("preview", "route.ts"), path.join("[id]", "route.ts"), path.join("waiting", "[id]", "route.ts")];

function handlers(source: string): { name: string; body: string }[] {
  const out: { name: string; body: string }[] = [];
  const re = /async function (handle[A-Z]+)\([^)]*\)[^{]*\{([\s\S]*?)\n\}/g;
  for (let m = re.exec(source); m; m = re.exec(source)) out.push({ name: m[1]!, body: m[2]! });
  return out;
}

test("every MCP client admin handler gates on platform admin first and is rate-limited", () => {
  let seen = 0;
  for (const file of ROUTES) {
    const source = readFileSync(path.join(here, file), "utf8");
    for (const h of handlers(source)) {
      seen++;
      const first = h.body.trim().split("\n")[0]!.trim();
      assert.equal(first, "const gate = await requirePlatformAdmin();", `${file} ${h.name}`);
      assert.match(h.body, /if \(!gate\.ok\) return gate\.response;/, `${file} ${h.name}`);
      if (h.name !== "handleGET") {
        assert.match(h.body, /rateLimit\(gate\.user\.id, (bucket|"mutation")\)/, `${file} ${h.name} is rate-limited`);
      }
    }
    for (const m of source.matchAll(/export const (GET|POST|PATCH|DELETE) = (.*);/g)) {
      assert.match(m[2]!, /^withSystemLog\("\/api\/admin\/mcp\/clients/, `${file} ${m[1]} is wrapped`);
    }
  }
  assert.equal(seen, 6, "GET + POST, POST preview, PATCH + DELETE, DELETE waiting");
});

test("§47.16 v1.33.0's verify and unverify routes are gone", () => {
  for (const gone of ["verify", "unverify", "verify-route.ts"]) assert.equal(existsSync(path.join(here, "[id]", gone)), false, gone);
});

test("the identity-fetching calls draw on the mcp-client-fetch bucket", () => {
  const lib = readFileSync(path.join(here, "..", "..", "..", "..", "..", "lib", "mcp", "client-admin.ts"), "utf8");
  assert.match(lib, /previewClient[\s\S]*?opts\.limit\?\.\("mcp-client-fetch"\)/);
  assert.match(lib, /body\.source === "metadata" \? "mcp-client-fetch" : "mutation"/);
  assert.match(lib, /refresh \? "mcp-client-fetch" : "mutation"/);
});
