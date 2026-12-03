// Pins the retired registration endpoint (INNOBOX_SPEC.md §47.2): every method answers 410 with
// `no-store` and the same body, from handlers that take no request at all — nothing is read,
// nothing is stored, whether agent access is on or off.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as route from "./route";

test("/oauth/register answers 410 to every method, reading nothing", async () => {
  for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"] as const) {
    const handler = route[method] as () => Response;
    assert.equal(handler.length, 0, `${method} takes no request`);
    const res = handler();
    assert.equal(res.status, 410, method);
    assert.equal(res.headers.get("cache-control"), "no-store", method);
    const body = (await res.json()) as Record<string, string>;
    assert.equal(body.error, "registration_not_supported", method);
    assert.ok(body.error_description!.includes("platform administrator"), method);
    assert.ok(!body.error_description!.includes("§"), method);
  }
  const head = route.HEAD();
  assert.equal(head.status, 410);
  assert.equal(head.headers.get("cache-control"), "no-store");
});
