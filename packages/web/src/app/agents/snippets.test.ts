// Pins the Connect blocks of the AI agents page (INNOBOX_SPEC.md §47.8): each tool with and without
// a client ID, blocked and missing tools, and that no block ever offers a Claude Desktop
// configuration file (that file only starts local servers — Claude takes a custom connector).
import { test } from "node:test";
import assert from "node:assert/strict";
import { BLOCKED_HINT, CLAUDE_REACH_NOTE, MISSING_HINT, toolBlocks, type ToolClients } from "./snippets";

const URL_ = "https://innobox.example.com/mcp";
const builtIns: ToolClients = {
  claude_code: { source: "metadata", blocked: false },
  claude: { source: "manual", blocked: false, clientId: "mcp_0123456789abcdef01234567" },
  vscode: { source: "metadata", blocked: false },
  others: [],
};
const byKey = (clients: ToolClients) => Object.fromEntries(toolBlocks(URL_, clients).map((b) => [b.key, b]));

test("the upgrade's built-ins: Claude Code and VS Code by URL alone, Claude with its client ID", () => {
  const blocks = toolBlocks(URL_, builtIns);
  assert.deepEqual(blocks.map((b) => b.key), ["claude-code", "claude", "vscode"]);
  const b = byKey(builtIns);
  assert.equal(b["claude-code"]!.snippet, `claude mcp add --transport http innobox ${URL_}`);
  assert.equal(b["claude-code"]!.clientId, null);
  assert.deepEqual(JSON.parse(b["vscode"]!.snippet!), { servers: { innobox: { type: "http", url: URL_ } } });
  assert.equal(b["vscode"]!.clientId, null);

  const claude = b["claude"]!;
  assert.equal(claude.snippet, null, "Claude takes steps, not a configuration file");
  assert.equal(claude.clientId, "mcp_0123456789abcdef01234567");
  assert.ok(claude.steps![0]!.includes("Customize → Connectors") && claude.steps![0]!.includes("Add custom connector"));
  assert.equal(claude.steps![1], `Name it InnoBox and paste the server URL: ${URL_}`);
  assert.ok(claude.steps![2]!.includes("Use your own OAuth client") && claude.steps![2]!.includes("leave the client secret empty"));
  assert.equal(claude.note, CLAUDE_REACH_NOTE);
  for (const block of blocks) {
    assert.ok(!JSON.stringify(block).includes("claude_desktop_config"), "never a Claude Desktop config snippet");
    assert.ok(!JSON.stringify(block).includes("§"));
  }
});

test("with a client ID: Claude Code carries --client-id; VS Code shows it beside its JSON", () => {
  const b = byKey({
    ...builtIns,
    claude_code: { source: "manual", blocked: false, clientId: "mcp_cc" },
    vscode: { source: "self_registered", blocked: false, clientId: "legacy-vs" },
  });
  assert.equal(b["claude-code"]!.snippet, `claude mcp add --transport http --client-id mcp_cc innobox ${URL_}`);
  assert.equal(b["vscode"]!.clientId, "legacy-vs");
  assert.equal(b["vscode"]!.clientIdHint, "If VS Code asks for a client ID, paste this one.");
  assert.deepEqual(JSON.parse(b["vscode"]!.snippet!), { servers: { innobox: { type: "http", url: URL_ } } });
});

test("Claude on an identity URL keeps its published identity and shows no client ID", () => {
  const claude = byKey({ ...builtIns, claude: { source: "metadata", blocked: false } })["claude"]!;
  assert.equal(claude.clientId, null);
  assert.ok(claude.steps![2]!.includes("Use Claude's published identity"));
});

test("blocked and missing tools say so and show nothing to copy", () => {
  const b = byKey({ ...builtIns, claude_code: { source: "metadata", blocked: true }, vscode: null });
  assert.deepEqual([b["claude-code"]!.state, b["claude-code"]!.hint, b["claude-code"]!.snippet], ["blocked", BLOCKED_HINT, null]);
  assert.deepEqual([b["vscode"]!.state, b["vscode"]!.hint, b["vscode"]!.snippet, b["vscode"]!.clientId], ["missing", MISSING_HINT, null, null]);
  const claudeBlocked = byKey({ ...builtIns, claude: { source: "manual", blocked: true, clientId: "x" } })["claude"]!;
  assert.equal(claudeBlocked.clientId, null, "a blocked tool's client ID is not offered");
  assert.equal(claudeBlocked.steps, null);
});
