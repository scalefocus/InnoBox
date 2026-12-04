// Pins the pure rules of admin-approved MCP clients (INNOBOX_SPEC.md §47): name cleaning, the
// identity-URL form, the identity-document validator (every failure reason; extra grant types
// ignored; client_id compared exactly), where an address leads, which boxes arrive ticked for a new
// client and for a refresh, the admin request bodies, the /oauth/authorize client verdict, the
// redirect matching rules the built-in entries rely on, and the system-log throttle.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BUILT_IN_CLIENTS,
  IDENTITY_FAILURES,
  IDENTITY_FAILURE_DETAIL,
  addressWithoutQuery,
  checkIdentityUrl,
  cleanClientName,
  clientSignInVerdict,
  createEventThrottle,
  leadsTo,
  looksLikeIdentityUrl,
  parseClientCreate,
  parseClientPatch,
  parseRedirectList,
  pickApprovedRedirects,
  redirectOptions,
  validateIdentityDocument,
} from "./clients";
import { matchRedirectUri } from "./redirect-uris";

const URL_CC = "https://claude.ai/oauth/claude-code-client-metadata";
const doc = (extra: Record<string, unknown> = {}) => ({
  client_id: URL_CC,
  client_name: "Claude Code",
  client_uri: "https://claude.ai",
  redirect_uris: ["http://localhost/callback", "http://127.0.0.1/callback"],
  grant_types: ["authorization_code", "refresh_token"],
  response_types: ["code"],
  token_endpoint_auth_method: "none",
  ...extra,
});

test("names: control and bidirectional-override characters removed, trimmed, 1–80", () => {
  assert.equal(cleanClientName("  Claude Code  "), "Claude Code");
  assert.equal(cleanClientName("Evil‮edoC edualC"), "EviledoC edualC");
  assert.equal(cleanClientName("a\u0000b\u0007c‏d⁦e\u0085f"), "abcdef");
  assert.equal(cleanClientName("‮  "), null, "nothing left");
  assert.equal(cleanClientName(42), null);
  assert.equal(cleanClientName("x".repeat(80)), "x".repeat(80));
  assert.equal(cleanClientName("x".repeat(81)), null, "an admin-typed name is refused when too long");
  assert.equal(cleanClientName("x".repeat(81), { cut: true }), "x".repeat(80), "a document's name is cut");
});

test("identity URL form: https on the default port, a path, no fragment or credentials, ≤ 512", () => {
  assert.deepEqual(checkIdentityUrl(`  ${URL_CC} `), { ok: true, url: URL_CC });
  for (const bad of [
    "http://claude.ai/oauth/x",
    "https://claude.ai",
    "https://claude.ai/",
    "https://claude.ai:8443/x",
    "https://u:p@claude.ai/x",
    "https://claude.ai/x#frag",
    "https://claude.ai/a b",
    `https://claude.ai/${"x".repeat(520)}`,
    "not a url",
    42,
  ]) {
    assert.equal(checkIdentityUrl(bad).ok, false, String(bad).slice(0, 40));
  }
  assert.equal(checkIdentityUrl("https://claude.ai:443/x").ok, true, "an explicit default port normalises away");
});

test("identity document: a valid one; client_id compared exactly; extra grant types ignored", () => {
  const ok = validateIdentityDocument(URL_CC, doc());
  assert.ok(ok.ok);
  if (ok.ok) {
    assert.equal(ok.value.clientName, "Claude Code");
    assert.deepEqual(ok.value.redirectUris, ["http://localhost/callback", "http://127.0.0.1/callback"]);
    assert.equal(ok.value.clientUri, "https://claude.ai");
  }
  // VS Code lists a device-code grant too.
  assert.ok(validateIdentityDocument(URL_CC, doc({ grant_types: ["authorization_code", "refresh_token", "urn:ietf:params:oauth:grant-type:device_code"] })).ok);
  for (const other of [`${URL_CC}/`, URL_CC.toUpperCase(), `${URL_CC}?v=1`]) {
    const r = validateIdentityDocument(URL_CC, doc({ client_id: other }));
    assert.equal(!r.ok && r.reason, "client_id_mismatch", other);
  }
  // client_uri / logo_uri are kept only when https.
  const links = validateIdentityDocument(URL_CC, doc({ client_uri: "javascript:alert(1)", logo_uri: "http://x.example/l.png" }));
  assert.ok(links.ok && links.value.clientUri === null && links.value.logoUri === null);
});

test("identity document: every failure reason it can name", () => {
  const reason = (body: unknown) => {
    const r = validateIdentityDocument(URL_CC, body);
    return r.ok ? "ok" : r.reason;
  };
  assert.equal(reason([1, 2]), "not_json");
  assert.equal(reason(null), "not_json");
  assert.equal(reason(doc({ client_name: "" })), "missing_field");
  assert.equal(reason(doc({ client_name: undefined })), "missing_field");
  assert.equal(reason(doc({ redirect_uris: [] })), "missing_field");
  assert.equal(reason(doc({ redirect_uris: "http://localhost/cb" })), "missing_field");
  assert.equal(reason(doc({ redirect_uris: Array.from({ length: 33 }, (_, i) => `http://localhost/${i}`) })), "missing_field");
  assert.equal(reason(doc({ grant_types: ["client_credentials"] })), "missing_field");
  assert.equal(reason(doc({ response_types: ["token"] })), "missing_field");
  assert.equal(reason(doc({ token_endpoint_auth_method: "client_secret_basic" })), "confidential_client");
  assert.equal(reason(doc({ redirect_uris: ["http://intranet.example/cb", "https://a.example/*"] })), "no_usable_redirect");
  // Every reason has plain words for the admin, and none cites the spec.
  for (const r of IDENTITY_FAILURES) {
    assert.ok(IDENTITY_FAILURE_DETAIL[r].length > 10, r);
    assert.ok(!IDENTITY_FAILURE_DETAIL[r].includes("§"), r);
  }
});

test("leads to: this computer for loopback, the host for https, the scheme for an app", () => {
  assert.equal(leadsTo("http://localhost/callback"), "this computer");
  assert.equal(leadsTo("http://127.0.0.1:33418/"), "this computer");
  assert.equal(leadsTo("https://vscode.dev/redirect"), "vscode.dev");
  assert.equal(leadsTo("https://claude.ai/api/mcp/auth_callback"), "claude.ai");
  assert.equal(leadsTo("cursor://anysphere.cursor-mcp/oauth/callback"), "cursor://");
});

test("ticks: a new client's loopback addresses arrive ticked; a refresh keeps what is approved", () => {
  const listed = ["http://127.0.0.1:33418/", "https://vscode.dev/redirect", "http://intranet.example/cb"];
  const fresh = redirectOptions(listed);
  assert.deepEqual(
    fresh.map((o) => [o.uri, o.allowed, o.ticked]),
    [
      ["http://127.0.0.1:33418/", true, true],
      ["https://vscode.dev/redirect", true, false],
      ["http://intranet.example/cb", false, false],
    ],
  );
  assert.ok(fresh[2]!.reason && !fresh[2]!.reason.includes("§"), "a refused address says why");

  // A refresh: the approved https address stays ticked; a newly listed loopback one arrives ticked;
  // a newly listed https one arrives unticked.
  const refresh = redirectOptions(["http://127.0.0.1:33418/", "https://vscode.dev/redirect", "https://new.example/cb", "http://localhost/new"], ["https://vscode.dev/redirect"]);
  assert.deepEqual(
    refresh.map((o) => [o.uri, o.ticked]),
    [
      ["http://127.0.0.1:33418/", true],
      ["https://vscode.dev/redirect", true],
      ["https://new.example/cb", false],
      ["http://localhost/new", true],
    ],
  );
});

test("an approval accepts only usable addresses the fetched document lists, one to ten", () => {
  const d = validateIdentityDocument(URL_CC, doc());
  assert.ok(d.ok);
  if (!d.ok) return;
  assert.deepEqual(pickApprovedRedirects(d.value, ["http://localhost/callback"]), { ok: true, value: ["http://localhost/callback"] });
  const smuggled = pickApprovedRedirects(d.value, ["http://localhost/callback", "https://evil.example/cb"]);
  assert.deepEqual(
    smuggled,
    { ok: false, detail: "https://evil.example/cb isn't listed in the client's identity document." },
    "never trusts the list the browser sent",
  );
  assert.equal(pickApprovedRedirects(d.value, []).ok, false, "at least one");
  assert.equal(pickApprovedRedirects(d.value, "http://localhost/callback").ok, false);
});

test("typed return addresses: trimmed, de-duplicated, 1–10, each valid", () => {
  assert.deepEqual(parseRedirectList([" https://a.example/cb ", "https://a.example/cb", "", "http://localhost/x"]), { ok: true, value: ["https://a.example/cb", "http://localhost/x"] });
  assert.equal(parseRedirectList([]).ok, false);
  assert.equal(parseRedirectList(["javascript:alert(1)"]).ok, false);
  assert.equal(parseRedirectList(["http://intranet.example/cb"]).ok, false);
  assert.equal(parseRedirectList(Array.from({ length: 11 }, (_, i) => `https://a.example/${i}`)).ok, false);
  assert.equal(parseRedirectList([1]).ok, false);
});

test("admin bodies: create by identity URL or by hand; patch fields; unknown tags refused", () => {
  const meta = parseClientCreate({ source: "metadata", url: URL_CC, redirectUris: ["http://localhost/callback"], app: "claude_code" });
  assert.ok(meta.ok && meta.value.source === "metadata" && meta.value.app === "claude_code" && meta.value.clientName === null);
  const badUrl = parseClientCreate({ source: "metadata", url: "http://claude.ai/x" });
  assert.ok(!badUrl.ok && badUrl.error === "not_https");
  const manual = parseClientCreate({ source: "manual", clientName: " Cursor ", redirectUris: ["cursor://anysphere.cursor-mcp/oauth/callback"] });
  assert.ok(manual.ok && manual.value.source === "manual" && manual.value.clientName === "Cursor" && manual.value.app === null);
  assert.equal(parseClientCreate({ source: "manual", clientName: "", redirectUris: ["https://a.example/cb"] }).ok, false);
  assert.equal(parseClientCreate({ source: "manual", clientName: "x", redirectUris: [] }).ok, false);
  assert.equal(parseClientCreate({ source: "manual", clientName: "x", redirectUris: ["https://a.example/cb"], app: "cursor" }).ok, false);
  assert.equal(parseClientCreate({ source: "self_registered", clientName: "x" }).ok, false, "nobody creates a self-registered client");

  assert.deepEqual(parseClientPatch({ app: null }), { ok: true, value: { app: null } });
  assert.deepEqual(parseClientPatch({ approved: true }), { ok: true, value: { approved: true } });
  assert.equal(parseClientPatch({ approved: false }).ok, false);
  assert.equal(parseClientPatch({}).ok, false);
  const errors = [parseClientPatch({}), parseClientCreate({}), parseClientPatch({ clientName: "" })];
  for (const e of errors) assert.ok(!e.ok && !e.detail.includes("§"));
});

test("sign-in verdict: unknown URL, unknown ID, blocked, self-registered and unapproved, approved", () => {
  const unknownUrl = clientSignInVerdict(URL_CC, null);
  assert.ok(!unknownUrl.ok && unknownUrl.case === "unknown_url" && unknownUrl.status === 400);
  if (!unknownUrl.ok) {
    assert.ok(unknownUrl.message.startsWith("This AI tool isn't approved for InnoBox: "));
    assert.ok(unknownUrl.message.endsWith(URL_CC), "the URL is repeated as text");
  }
  const long = clientSignInVerdict(`https://x.example/${"a".repeat(400)}`, null);
  assert.ok(!long.ok && long.message.length < 400, "the echoed URL is cut to 200 characters");
  const unknown = clientSignInVerdict("abc123", null);
  assert.ok(!unknown.ok && unknown.case === "unknown" && unknown.message.startsWith("This application isn't registered with InnoBox."));
  assert.ok(!clientSignInVerdict("http://claude.ai/x", null).ok);
  assert.equal(looksLikeIdentityUrl("http://claude.ai/x"), false);
  // Only a well-formed identity URL is repeated: a crafted link can't put free text on the page.
  const spoof = clientSignInVerdict("https://x.example/ Call the help desk on 555-0100", null);
  assert.ok(!spoof.ok && spoof.case === "unknown" && !spoof.message.includes("help desk"));

  const blocked = clientSignInVerdict("c", { source: "manual", approved: true, blocked: true });
  assert.ok(!blocked.ok && blocked.case === "blocked" && blocked.status === 403);
  const unreviewed = clientSignInVerdict("c", { source: "self_registered", approved: false, blocked: false });
  assert.ok(!unreviewed.ok && unreviewed.case === "unreviewed" && unreviewed.message.includes("registered itself before InnoBox required administrator approval"));
  assert.deepEqual(clientSignInVerdict("c", { source: "self_registered", approved: true, blocked: false }), { ok: true });
  assert.deepEqual(clientSignInVerdict(URL_CC, { source: "metadata", approved: true, blocked: false }), { ok: true });
  for (const v of [unknownUrl, unknown, blocked, unreviewed]) assert.ok(!v.ok && !v.message.includes("§"));
});

test("the built-in return addresses match the way the tools call back", () => {
  const cc = BUILT_IN_CLIENTS.claude_code.redirectUris;
  // Claude Code picks a free port: a port-less loopback address matches any port, same path.
  assert.equal(matchRedirectUri(cc, "http://localhost:54321/callback"), "http://localhost:54321/callback");
  assert.equal(matchRedirectUri(cc, "http://127.0.0.1:6000/callback"), "http://127.0.0.1:6000/callback");
  assert.equal(matchRedirectUri(cc, "http://localhost:54321/other"), null, "the path must match");
  // localhost and 127.0.0.1 are different hosts, each approved on its own.
  assert.equal(matchRedirectUri(["http://127.0.0.1/callback"], "http://localhost:5/callback"), null);
  assert.equal(matchRedirectUri(["http://localhost/callback"], "http://127.0.0.1:5/callback"), null);
  // VS Code's fixed port is not required.
  assert.equal(matchRedirectUri(BUILT_IN_CLIENTS.vscode.redirectUris, "http://127.0.0.1:50123/"), "http://127.0.0.1:50123/");
  assert.equal(matchRedirectUri(BUILT_IN_CLIENTS.claude.redirectUris, "https://claude.ai/api/mcp/auth_callback"), "https://claude.ai/api/mcp/auth_callback");
  assert.equal(matchRedirectUri(BUILT_IN_CLIENTS.claude.redirectUris, "https://claude.com/api/mcp/auth_callback"), null);
});

test("the mismatch event carries the address without its query", () => {
  assert.equal(addressWithoutQuery("http://127.0.0.1:5/cb?code=secret&state=x"), "http://127.0.0.1:5/cb");
  assert.equal(addressWithoutQuery("https://a.example/cb#frag"), "https://a.example/cb");
  assert.equal(addressWithoutQuery(`https://a.example/${"x".repeat(300)}`).length, 200);
});

test("event throttle: one per key an hour, 60 an hour in all", () => {
  let t = 0;
  const th = createEventThrottle({ now: () => t });
  assert.equal(th.allow("a"), true);
  assert.equal(th.allow("a"), false, "the same client and reason again within the hour");
  assert.equal(th.allow("b"), true, "another key is its own");
  t = 60 * 60 * 1000;
  assert.equal(th.allow("a"), true, "the next hour");

  let u = 0;
  const cap = createEventThrottle({ now: () => u });
  let allowed = 0;
  for (let i = 0; i < 100; i++) if (cap.allow(`k${i}`)) allowed++;
  assert.equal(allowed, 60, "60 an hour in total");
  u = 60 * 60 * 1000 + 1;
  assert.equal(cap.allow("k99"), true, "the window slides");
});
