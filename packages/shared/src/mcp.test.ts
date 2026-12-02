// Pins the §25.10 agent-access settings (INNOBOX_SPEC.md): defaults off, the token-lifetime bounds
// (5–1440 minutes, 1–365 days) enforced server-side, out-of-range stored values falling back to the
// defaults, the §25.14 Unverified applications setting (three values, own computer only by default,
// 422 for anything else), the §25.8 "via agent" projection masking the client name on an anonymous
// item, and the copy of the two §25.14 notices — which carries nothing a registrant chose.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AGENTS_LINK,
  CLIENT_VERIFIED_MESSAGE,
  CLIENT_VERIFIED_SUBJECT,
  CLIENT_WAITING_SUBJECT,
  DEFAULT_MCP_SETTINGS,
  MCP_CARD_ANCHOR,
  MCP_CARD_LINK,
  MCP_UNVERIFIED_CLIENTS,
  MCP_UNVERIFIED_CLIENTS_HINT,
  MCP_UNVERIFIED_CLIENTS_LABEL,
  clientWaitingEmailText,
  clientWaitingMessage,
  emailMoment,
  mcpSettingsFromValues,
  parseMcpSettingsPatch,
  viaAgentOf,
} from "./mcp.js";
import { NOTIFICATION_TYPES } from "./social.js";

test("defaults: off, restricted content off, 60 minutes, 90 days, unverified applications on the person's own computer only", () => {
  assert.deepEqual(DEFAULT_MCP_SETTINGS, {
    enabled: false,
    restrictedContentEnabled: false,
    accessTokenTtlMinutes: 60,
    refreshTokenTtlDays: 90,
    unverifiedClients: "loopback",
  });
  assert.deepEqual(mcpSettingsFromValues({}), DEFAULT_MCP_SETTINGS);
  assert.deepEqual(
    mcpSettingsFromValues({
      mcp_enabled: true,
      mcp_restricted_content_enabled: true,
      mcp_access_token_ttl_minutes: 5,
      mcp_refresh_token_ttl_days: 365,
      mcp_unverified_clients: "none",
    }),
    { enabled: true, restrictedContentEnabled: true, accessTokenTtlMinutes: 5, refreshTokenTtlDays: 365, unverifiedClients: "none" },
  );
  // A stored value out of bounds never widens anything — it reads as the default.
  assert.equal(mcpSettingsFromValues({ mcp_access_token_ttl_minutes: 99999 }).accessTokenTtlMinutes, 60);
  assert.equal(mcpSettingsFromValues({ mcp_refresh_token_ttl_days: 0 }).refreshTokenTtlDays, 90);
  assert.equal(mcpSettingsFromValues({ mcp_enabled: "true" }).enabled, false);
});

test("§25.14 the Unverified applications setting: three values, and anything else reads as own computer only", () => {
  assert.deepEqual([...MCP_UNVERIFIED_CLIENTS], ["any", "loopback", "none"]);
  assert.deepEqual(MCP_UNVERIFIED_CLIENTS_LABEL, { any: "Any application", loopback: "Only on the person's own computer", none: "None — verify first" });
  assert.equal(
    MCP_UNVERIFIED_CLIENTS_HINT,
    "Tools that run on a person's own computer, such as Claude Code, connect without waiting. Applications hosted elsewhere wait for you to verify them.",
  );
  for (const value of MCP_UNVERIFIED_CLIENTS) assert.equal(mcpSettingsFromValues({ mcp_unverified_clients: value }).unverifiedClients, value);
  // Never "any" by accident: a missing, mistyped or non-string value is the default.
  for (const bad of [undefined, null, "", "ANY", "all", "open", true, 0, ["any"]]) {
    assert.equal(mcpSettingsFromValues({ mcp_unverified_clients: bad }).unverifiedClients, "loopback", JSON.stringify(bad));
  }
});

test("the PATCH: booleans, TTL bounds, nothing to change", () => {
  assert.deepEqual(parseMcpSettingsPatch({ enabled: true }), { ok: true, value: { enabled: true } });
  assert.deepEqual(parseMcpSettingsPatch({ accessTokenTtlMinutes: 5, refreshTokenTtlDays: 365 }), { ok: true, value: { accessTokenTtlMinutes: 5, refreshTokenTtlDays: 365 } });
  for (const bad of [{ accessTokenTtlMinutes: 4 }, { accessTokenTtlMinutes: 1441 }, { accessTokenTtlMinutes: 30.5 }, { refreshTokenTtlDays: 0 }, { refreshTokenTtlDays: 366 }, { enabled: "yes" }, {}]) {
    const result = parseMcpSettingsPatch(bad);
    assert.equal(result.ok, false, JSON.stringify(bad));
    assert.ok(result.ok === false && result.status === undefined, "an ordinary refusal is a 400");
  }
  const err = parseMcpSettingsPatch({ refreshTokenTtlDays: 400 });
  assert.ok(err.ok === false && !err.error.includes("§"));
});

test("§25.14 the PATCH: unverifiedClients is one of the three values, and anything else is a 422", () => {
  for (const value of MCP_UNVERIFIED_CLIENTS) {
    assert.deepEqual(parseMcpSettingsPatch({ unverifiedClients: value }), { ok: true, value: { unverifiedClients: value } });
  }
  assert.deepEqual(parseMcpSettingsPatch({ enabled: true, unverifiedClients: "any" }), { ok: true, value: { enabled: true, unverifiedClients: "any" } });
  for (const bad of ["", "ANY", "all", null, true, 1, ["none"], {}]) {
    const result = parseMcpSettingsPatch({ unverifiedClients: bad });
    assert.ok(result.ok === false && result.status === 422, JSON.stringify(bad));
    assert.ok(result.ok === false && !result.error.includes("§"));
  }
});

test("via agent: null for the browser, the client name, or plain on an anonymous item", () => {
  assert.equal(viaAgentOf(null, false), null);
  assert.deepEqual(viaAgentOf("Claude Code", false), { client: "Claude Code" });
  assert.deepEqual(viaAgentOf("Claude Code", true), { client: null });
});

test("§25.14 events 29 and 30: the fixed copy, the two links and the two notification types", () => {
  assert.ok(NOTIFICATION_TYPES.includes("mcp_client_waiting"));
  assert.ok(NOTIFICATION_TYPES.includes("mcp_client_verified"));
  assert.equal(clientWaitingMessage("Ana Petrova"), "Ana Petrova tried to connect an AI application that is waiting for verification.");
  assert.equal(CLIENT_WAITING_SUBJECT, "An AI application is waiting for verification");
  assert.equal(emailMoment(new Date("2026-12-01T14:05:09Z")), "1 Dec 2026, 14:05 UTC");
  assert.equal(emailMoment(new Date("2027-01-09T03:00:00+02:00")), "9 Jan 2027, 01:00 UTC", "always UTC, whatever offset the moment was written in");
  assert.equal(
    clientWaitingEmailText("Ana Petrova", new Date("2026-12-01T14:05:00Z")),
    [
      "Ana Petrova tried to connect an AI application on 1 Dec 2026, 14:05 UTC.",
      "Nobody can connect it until an administrator verifies it.",
      "Read where it sends people before you verify it:",
    ].join("\n\n"),
  );
  assert.equal(CLIENT_VERIFIED_MESSAGE, "The AI application you tried to connect has been verified. Start the connection again from your AI tool.");
  assert.equal(CLIENT_VERIFIED_SUBJECT, "Your AI application can now connect");
  assert.equal(MCP_CARD_LINK, `/admin/settings#${MCP_CARD_ANCHOR}`);
  assert.equal(AGENTS_LINK, "/agents");
});

test("§25.14 events 29 and 30 render no client name, host, client_uri or software_id", () => {
  // What an anonymous registrant chose — none of it may reach an inbox through a notice InnoBox
  // sends. The copy functions take nothing about the client, so nothing of it can be in the text;
  // this pins that for every line of both notices, with a person named after a look-alike.
  const registrant = { client_name: "Claude Desktop", host: "claude-ai.example.net", client_uri: "https://claude-ai.example.net/about", software_id: "sw-7f3a" };
  const at = new Date("2026-12-01T14:05:00Z");
  const lines = [
    clientWaitingMessage("Ana Petrova"),
    CLIENT_WAITING_SUBJECT,
    clientWaitingEmailText("Ana Petrova", at),
    CLIENT_VERIFIED_MESSAGE,
    CLIENT_VERIFIED_SUBJECT,
    MCP_CARD_LINK,
    AGENTS_LINK,
  ];
  for (const line of lines) {
    for (const [field, value] of Object.entries(registrant)) assert.ok(!line.includes(value), `${field} in "${line}"`);
    assert.ok(!line.includes("§"), "no spec reference reaches a notice");
    assert.ok(!/https?:\/\//.test(line), "no address of any kind — the worker appends the app's own link");
  }
  assert.equal(clientWaitingMessage.length, 1, "the inbox line is built from the person's name alone");
  assert.equal(clientWaitingEmailText.length, 2, "the e-mail from the person's name and the moment");
});
