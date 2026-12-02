// Pins the §25.10 agent-access settings (INNOBOX_SPEC.md): defaults off, the token-lifetime bounds
// (5–1440 minutes, 1–365 days) enforced server-side, out-of-range stored values falling back to the
// defaults, v1.33.0's Unverified applications setting retired (a 422, §47.16), the §25.8 "via agent"
// projection masking the client name on an anonymous item, and the copy of the two §47.16 notices —
// which carries nothing the caller chose.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AGENTS_LINK,
  CLIENT_APPROVED_MESSAGE,
  CLIENT_APPROVED_SUBJECT,
  CLIENT_WAITING_SUBJECT,
  DEFAULT_MCP_SETTINGS,
  MCP_CARD_ANCHOR,
  MCP_CARD_LINK,
  clientWaitingEmailText,
  clientWaitingMessage,
  emailMoment,
  mcpSettingsFromValues,
  parseMcpSettingsPatch,
  viaAgentOf,
} from "./mcp.js";
import { NOTIFICATION_TYPES } from "./social.js";

test("defaults: off, restricted content off, 60 minutes, 90 days — four settings", () => {
  assert.deepEqual(DEFAULT_MCP_SETTINGS, {
    enabled: false,
    restrictedContentEnabled: false,
    accessTokenTtlMinutes: 60,
    refreshTokenTtlDays: 90,
  });
  assert.deepEqual(mcpSettingsFromValues({}), DEFAULT_MCP_SETTINGS);
  assert.deepEqual(
    mcpSettingsFromValues({
      mcp_enabled: true,
      mcp_restricted_content_enabled: true,
      mcp_access_token_ttl_minutes: 5,
      mcp_refresh_token_ttl_days: 365,
      // v1.33.0's setting, should a row survive: read by nothing.
      mcp_unverified_clients: "any",
    }),
    { enabled: true, restrictedContentEnabled: true, accessTokenTtlMinutes: 5, refreshTokenTtlDays: 365 },
  );
  // A stored value out of bounds never widens anything — it reads as the default.
  assert.equal(mcpSettingsFromValues({ mcp_access_token_ttl_minutes: 99999 }).accessTokenTtlMinutes, 60);
  assert.equal(mcpSettingsFromValues({ mcp_refresh_token_ttl_days: 0 }).refreshTokenTtlDays, 90);
  assert.equal(mcpSettingsFromValues({ mcp_enabled: "true" }).enabled, false);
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

test("§47.16 the PATCH refuses v1.33.0's unverifiedClients with a 422, whatever its value and whatever comes with it", () => {
  for (const value of ["any", "loopback", "none", "", null, true, ["none"]]) {
    const result = parseMcpSettingsPatch({ unverifiedClients: value });
    assert.ok(result.ok === false && result.status === 422, JSON.stringify(value));
    assert.ok(result.ok === false && !result.error.includes("§"));
  }
  // Not half-applied: a valid setting beside it changes nothing either.
  const mixed = parseMcpSettingsPatch({ enabled: true, unverifiedClients: "loopback" });
  assert.ok(mixed.ok === false && mixed.status === 422);
});

test("via agent: null for the browser, the client name, or plain on an anonymous item", () => {
  assert.equal(viaAgentOf(null, false), null);
  assert.deepEqual(viaAgentOf("Claude Code", false), { client: "Claude Code" });
  assert.deepEqual(viaAgentOf("Claude Code", true), { client: null });
});

test("§47.16 events 29 and 30: the fixed copy, the two links and the two notification types", () => {
  assert.ok(NOTIFICATION_TYPES.includes("mcp_client_waiting"));
  assert.ok(NOTIFICATION_TYPES.includes("mcp_client_verified"), "the v1.33.0 key carries event 30");
  assert.equal(clientWaitingMessage("Ana Petrova"), "Ana Petrova tried to connect an AI tool that isn't approved yet.");
  assert.equal(CLIENT_WAITING_SUBJECT, "An AI tool is waiting for approval");
  assert.equal(emailMoment(new Date("2026-12-01T14:05:09Z")), "1 Dec 2026, 14:05 UTC");
  assert.equal(emailMoment(new Date("2027-01-09T03:00:00+02:00")), "9 Jan 2027, 01:00 UTC", "always UTC, whatever offset the moment was written in");
  assert.equal(
    clientWaitingEmailText("Ana Petrova", new Date("2026-12-01T14:05:00Z")),
    [
      "Ana Petrova tried to connect an AI tool on 1 Dec 2026, 14:05 UTC.",
      "Nobody can connect it until an administrator approves it.",
      "Check where it sends people before you approve it:",
    ].join("\n\n"),
  );
  assert.equal(CLIENT_APPROVED_MESSAGE, "The AI tool you tried to connect has been approved. Start the connection again from your AI tool.");
  assert.equal(CLIENT_APPROVED_SUBJECT, "Your AI tool can now connect");
  assert.equal(MCP_CARD_LINK, `/admin/settings#${MCP_CARD_ANCHOR}`);
  assert.equal(MCP_CARD_ANCHOR, "ai-agents");
  assert.equal(AGENTS_LINK, "/agents");
});

test("§47.16 events 29 and 30 render no client name, identity URL, host or return address", () => {
  // What the caller chose — none of it may reach an inbox through a notice InnoBox sends. The copy
  // functions take nothing about the client, so nothing of it can be in the text; this pins that
  // for every line of both notices, with a person named after a look-alike.
  const caller = {
    client_name: "Claude Desktop",
    identity_url: "https://claude-ai.example.net/oauth/client.json",
    host: "claude-ai.example.net",
    redirect_uri: "https://claude-ai.example.net/callback",
  };
  const at = new Date("2026-12-01T14:05:00Z");
  const lines = [
    clientWaitingMessage("Ana Petrova"),
    CLIENT_WAITING_SUBJECT,
    clientWaitingEmailText("Ana Petrova", at),
    CLIENT_APPROVED_MESSAGE,
    CLIENT_APPROVED_SUBJECT,
    MCP_CARD_LINK,
    AGENTS_LINK,
  ];
  for (const line of lines) {
    for (const [field, value] of Object.entries(caller)) assert.ok(!line.includes(value), `${field} in "${line}"`);
    assert.ok(!line.includes("§"), "no spec reference reaches a notice");
    assert.ok(!/https?:\/\//.test(line), "no address of any kind — the worker appends the app's own link");
  }
  assert.equal(clientWaitingMessage.length, 1, "the inbox line is built from the person's name alone");
  assert.equal(clientWaitingEmailText.length, 2, "the e-mail from the person's name and the moment");
});
