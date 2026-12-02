// Pins the pure rules of verified applications (INNOBOX_SPEC.md §25.14): which unverified clients
// the three values of the Unverified applications setting hold back — a property of the client and
// the setting, never of one request; the one state chip per client, with blocked winning; the
// destinations wording the registered clients list, the Verify question and the waiting page share;
// the registration document and the bearer parse of the client-configuration endpoint; and, at
// source level (the handlers need the runtime the unit runner cannot load), that the endpoint
// answers 405 to every method but GET and DELETE and that its path is admitted by its exact shape.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { requiresOriginCheck } from "../csrf";
import { RATE_LIMITS } from "../rate-limit";
import { isPublicPath } from "../routeAccess";
import { bearerToken, registrationClientUri, registrationDocument } from "./oauth";
import { REGISTRATION_ALLOW, registrationMethodNotAllowed, registrationUnauthorized } from "./registration";
import {
  CLIENT_STATE_LABEL,
  clientDestinations,
  clientState,
  destinationLabels,
  destinationsPhrase,
  destinationsPhraseFromLabels,
  isClientHeld,
  verifyConfirmText,
} from "./verification";

const LOOPBACK = ["http://127.0.0.1:33418/callback", "http://localhost:6274/oauth/callback"];
const HTTPS = ["https://claude.ai/api/mcp/auth_callback"];
const CUSTOM = ["cursor://anysphere.cursor-retrieval/oauth/callback"];
const MIXED = [...LOOPBACK, ...HTTPS];

test("held: any holds nobody, none holds every unverified client, loopback holds any client with a non-loopback URI", () => {
  for (const uris of [LOOPBACK, HTTPS, CUSTOM, MIXED]) {
    assert.equal(isClientHeld("any", { verified: false, redirectUris: uris }), false, `any / ${uris[0]}`);
    assert.equal(isClientHeld("none", { verified: false, redirectUris: uris }), true, `none / ${uris[0]}`);
  }
  assert.equal(isClientHeld("loopback", { verified: false, redirectUris: LOOPBACK }), false, "every URI is loopback");
  assert.equal(isClientHeld("loopback", { verified: false, redirectUris: ["http://[::1]:8080/cb"] }), false);
  assert.equal(isClientHeld("loopback", { verified: false, redirectUris: HTTPS }), true);
  assert.equal(isClientHeld("loopback", { verified: false, redirectUris: CUSTOM }), true, "a custom scheme is not the person's own computer");
  // A property of the client, never of one request: one https URI beside the loopback ones holds it,
  // whichever it asks with — or a look-alike would register a loopback URI and ask with that.
  assert.equal(isClientHeld("loopback", { verified: false, redirectUris: MIXED }), true);
  assert.equal(isClientHeld("loopback", { verified: false, redirectUris: [...HTTPS, ...LOOPBACK] }), true);
});

test("held: a verified client is never held, under any setting", () => {
  for (const setting of ["any", "loopback", "none"] as const) {
    for (const uris of [LOOPBACK, HTTPS, CUSTOM, MIXED]) {
      assert.equal(isClientHeld(setting, { verified: true, redirectUris: uris }), false, `${setting} / ${uris[0]}`);
    }
  }
});

test("state: blocked wins; waiting needs a hold AND a person who tried; everything else is unverified", () => {
  const client = { blocked: false, verified: false, redirectUris: HTTPS, firstRequested: true };
  assert.equal(clientState("loopback", client), "waiting");
  assert.equal(clientState("none", client), "waiting");
  assert.equal(clientState("any", client), "unverified", "nothing is held under any");
  assert.equal(clientState("loopback", { ...client, firstRequested: false }), "unverified", "held, but nobody has tried yet");
  assert.equal(clientState("loopback", { ...client, redirectUris: LOOPBACK }), "unverified", "not held");
  assert.equal(clientState("loopback", { ...client, verified: true }), "verified");
  // Blocked wins over held, waiting and verified alike.
  assert.equal(clientState("loopback", { ...client, blocked: true }), "blocked");
  assert.equal(clientState("none", { ...client, blocked: true, verified: true }), "blocked");
  assert.deepEqual(CLIENT_STATE_LABEL, { blocked: "Blocked", verified: "Verified", waiting: "Waiting for verification", unverified: "Unverified" });
});

test("destinations: one per distinct redirect target, worded as the consent page words them", () => {
  assert.deepEqual(destinationLabels(LOOPBACK), ["This computer"], "two loopback URIs are one destination");
  assert.deepEqual(destinationLabels(HTTPS), ["claude.ai"]);
  assert.deepEqual(destinationLabels(CUSTOM), ["cursor://"]);
  assert.deepEqual(destinationLabels([...MIXED, "https://claude.ai/other", "https://app.example.com:8443/cb", ...CUSTOM]), [
    "This computer",
    "claude.ai",
    "app.example.com:8443",
    "cursor://",
  ]);
  assert.deepEqual(clientDestinations(MIXED).map((d) => d.kind), ["loopback", "https"]);
  // The host alone — never a path or a query the registrant chose.
  assert.deepEqual(destinationLabels(["https://evil.example/cb?next=https://claude.ai"]), ["evil.example"]);
});

test("the Verify question names the destinations, from the URIs and from the list's labels alike", () => {
  assert.equal(destinationsPhrase(LOOPBACK), "on this computer");
  assert.equal(destinationsPhrase(HTTPS), "at claude.ai");
  assert.equal(destinationsPhrase(MIXED), "on this computer and at claude.ai");
  assert.equal(destinationsPhrase([...MIXED, ...CUSTOM]), "on this computer, at claude.ai and at cursor://");
  for (const uris of [LOOPBACK, HTTPS, CUSTOM, MIXED, [...MIXED, ...CUSTOM]]) {
    assert.equal(destinationsPhraseFromLabels(destinationLabels(uris)), destinationsPhrase(uris));
  }
  assert.equal(
    verifyConfirmText("Claude", destinationLabels(MIXED)),
    "Verify Claude? People will be able to connect it on this computer and at claude.ai without a warning.",
  );
});

test("the registration document carries the token and the registration's own URI, and nothing an admin set", () => {
  const facts = {
    clientId: "abc_DEF-123",
    clientName: "Claude Code",
    redirectUris: LOOPBACK,
    createdAt: new Date("2026-12-01T10:00:00Z"),
    clientUri: "https://example.com",
    softwareId: "claude-code",
    softwareVersion: null,
  };
  assert.equal(registrationClientUri("https://innobox.example.com", facts.clientId), "https://innobox.example.com/oauth/register/abc_DEF-123");
  assert.deepEqual(registrationDocument(facts, "https://innobox.example.com", "tok"), {
    client_id: "abc_DEF-123",
    client_id_issued_at: 1796119200,
    client_name: "Claude Code",
    redirect_uris: LOOPBACK,
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
    scope: "mcp",
    client_uri: "https://example.com",
    software_id: "claude-code",
    registration_client_uri: "https://innobox.example.com/oauth/register/abc_DEF-123",
    registration_access_token: "tok",
  });
  const keys = Object.keys(registrationDocument(facts, "https://innobox.example.com", "tok"));
  for (const hidden of ["verified", "verified_at", "blocked", "first_requested_by", "state"]) assert.ok(!keys.includes(hidden), hidden);
});

test("the bearer parse: one token after the scheme, or nothing", () => {
  assert.equal(bearerToken("Bearer abc"), "abc");
  assert.equal(bearerToken("bearer   abc "), "abc");
  for (const bad of [null, "", "abc", "Basic abc", "Bearer", "Bearer a b"]) assert.equal(bearerToken(bad), null, String(bad));
});

test("the 401 is one answer, and the 405 names the two methods a registration answers", async () => {
  const a = registrationUnauthorized();
  const b = registrationUnauthorized();
  assert.equal(a.status, 401);
  assert.equal(a.headers.get("www-authenticate"), "Bearer");
  assert.equal(a.headers.get("cache-control"), "no-store");
  assert.equal(await a.text(), await b.text(), "nothing in it varies with the reason");
  const notAllowed = registrationMethodNotAllowed();
  assert.equal(notAllowed.status, 405);
  assert.equal(notAllowed.headers.get("allow"), "GET, DELETE");
  assert.equal(REGISTRATION_ALLOW, "GET, DELETE");
  assert.ok(!(await notAllowed.text()).includes("§"));
});

test("the client-configuration route: GET and DELETE only, 503 while off first, the shared per-IP bucket, no session", () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const source = readFileSync(path.join(here, "..", "..", "app", "oauth", "register", "[client_id]", "route.ts"), "utf8");
  const code = source
    .split("\n")
    .filter((line) => !line.trim().startsWith("//"))
    .join("\n");
  for (const method of ["GET", "DELETE"]) {
    const m = new RegExp(`export async function ${method}\\([^)]*\\)[^{]*\\{([\\s\\S]*?)\\n\\}`).exec(code);
    assert.ok(m, method);
    const lines = m[1]!.trim().split("\n").map((l) => l.trim());
    assert.equal(lines[0], "const gate = await settingsOr503();", `${method} answers 503 while agent access is off, before anything else`);
    assert.ok(m[1]!.includes(`ipLimited(req, "mcp-ip")`), `${method} draws on the shared 60-per-minute per-IP bucket`);
  }
  for (const method of ["PUT", "POST", "PATCH", "HEAD", "OPTIONS"]) {
    assert.ok(code.includes(`export const ${method} = notAllowed;`), `${method} is 405`);
  }
  assert.ok(code.includes("return registrationMethodNotAllowed();"));
  // No session is read and a cookie is ignored: the route never touches the session layer.
  assert.ok(!code.includes("getSessionUser") && !code.includes("requireUser") && !code.includes("cookies("), "no session");
  assert.deepEqual(RATE_LIMITS["mcp-ip"], { limit: 60, windowMs: 60_000 });
});

test("the middleware admits a registration's own path by its exact shape, exempt from the Origin check", () => {
  for (const p of ["/oauth/register/abc_DEF-123", `/oauth/register/${"a".repeat(43)}`]) {
    assert.equal(isPublicPath(p), true, p);
    assert.equal(requiresOriginCheck("DELETE", p), false, `${p} is called by programs`);
  }
  for (const p of [
    "/oauth/register/",
    "/oauth/register/abc/extra",
    "/oauth/register/abc/",
    "/oauth/register/a.b",
    "/oauth/register/a%2Fb",
    `/oauth/register/${"a".repeat(201)}`,
    "/oauth/registerx/abc",
    "/oauth/authorize/abc",
  ]) {
    assert.equal(isPublicPath(p), false, p);
  }
});

test("Verify and Remove verification: platform admin only, Origin-checked, rate-limited, 404 for an unknown client", () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const dir = path.join(here, "..", "..", "app", "api", "admin", "mcp", "clients", "[id]");
  const shared = readFileSync(path.join(dir, "verify-route.ts"), "utf8");
  const body = shared.slice(shared.indexOf("withSystemLog("));
  const statements = body
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== "" && !l.startsWith("//"));
  // The gate is the handler's first statement: a namespace admin gets its 403 before anything runs.
  assert.equal(statements[1], "const gate = await requirePlatformAdmin();");
  assert.equal(statements[2], "if (!gate.ok) return gate.response;");
  assert.match(body, /rateLimit\(gate\.user\.id, "mutation"\)/);
  assert.match(body, /status: 404/);
  assert.ok(body.includes("return Response.json({ client: result.client });"), "the updated row is in the response");
  // The notice follows the committed verification, and its failure never fails the request.
  assert.ok(body.indexOf("setClientVerified(") < body.indexOf("notifyClientVerified("));
  assert.ok(body.includes(".catch("));
  for (const [action, verified] of [
    ["verify", "true"],
    ["unverify", "false"],
  ] as const) {
    const route = readFileSync(path.join(dir, action, "route.ts"), "utf8");
    assert.ok(route.includes(`export const POST = verifyRoute(${verified});`), action);
    assert.equal(requiresOriginCheck("POST", `/api/admin/mcp/clients/4f1c0e4a-2b7e-4c2a-9d7e-8f1a2b3c4d5e/${action}`), true, `${action} is Origin-checked`);
    assert.equal(isPublicPath(`/api/admin/mcp/clients/4f1c0e4a-2b7e-4c2a-9d7e-8f1a2b3c4d5e/${action}`), false, `${action} needs a session`);
  }
});

test("the event-29 cap: three notices per person in 24 hours", () => {
  assert.deepEqual(RATE_LIMITS["mcp-hold-notice"], { limit: 3, windowMs: 24 * 60 * 60 * 1000 });
});
