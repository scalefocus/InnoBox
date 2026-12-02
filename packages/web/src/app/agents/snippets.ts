// The Connect blocks of the AI agents page (INNOBOX_SPEC.md §25.9, §47.8) — pure, so the unit tests
// pin every variant. Each of the three tools renders from the client a platform admin approved for
// its tag: a `metadata` client presents its own identity (the server URL alone); a `manual` or an
// approved self-registered one needs its client ID; a blocked or missing one shows a sentence and
// no snippet. The only variables are the server URL and a client ID — never a credential: a client
// ID is an identifier, not a secret.

export type ToolKey = "claude-code" | "claude" | "vscode";

export type ToolClientView = { source: "metadata" | "manual" | "self_registered"; blocked: boolean; clientId?: string } | null;

export interface ToolClients {
  claude_code: ToolClientView;
  claude: ToolClientView;
  vscode: ToolClientView;
  others: { clientName: string; source: "metadata" | "manual" | "self_registered"; clientId?: string; redirectUris?: string[] }[];
}

export interface ToolBlock {
  key: ToolKey;
  label: string;
  state: "ready" | "blocked" | "missing";
  /** Under the label: where the snippet goes, or why there is none. */
  hint: string;
  /** The one copy target, when the tool takes one (Claude takes steps instead). */
  snippet: string | null;
  /** Numbered steps, for the tool set up through its own settings (Claude). */
  steps: string[] | null;
  /** The client ID the tool needs, shown in its own copy field. */
  clientId: string | null;
  /** A hint under the client ID field. */
  clientIdHint: string | null;
  /** A muted note at the foot of the block. */
  note: string | null;
}

export const BLOCKED_HINT = "A platform administrator has blocked this tool.";
export const MISSING_HINT = "This tool isn't set up for InnoBox yet. A platform administrator can approve it in Platform settings.";
export const CLAUDE_REACH_NOTE = "Claude connects from Anthropic's servers, so this works only while InnoBox is reachable from the internet.";

const vscodeJson = (url: string) => JSON.stringify({ servers: { innobox: { type: "http", url } } }, null, 2);

function stateOf(client: ToolClientView): { state: ToolBlock["state"]; clientId: string | null } {
  if (!client) return { state: "missing", clientId: null };
  if (client.blocked) return { state: "blocked", clientId: null };
  return { state: "ready", clientId: client.source === "metadata" ? null : (client.clientId ?? null) };
}

function unavailable(key: ToolKey, label: string, state: "blocked" | "missing"): ToolBlock {
  return { key, label, state, hint: state === "blocked" ? BLOCKED_HINT : MISSING_HINT, snippet: null, steps: null, clientId: null, clientIdHint: null, note: null };
}

/** The three blocks, in page order: Claude Code, Claude, VS Code. */
export function toolBlocks(url: string, clients: ToolClients): ToolBlock[] {
  const blocks: ToolBlock[] = [];

  const cc = stateOf(clients.claude_code);
  if (cc.state !== "ready") blocks.push(unavailable("claude-code", "Claude Code", cc.state));
  else
    blocks.push({
      key: "claude-code",
      label: "Claude Code",
      state: "ready",
      hint: "Run this in a terminal.",
      snippet: cc.clientId ? `claude mcp add --transport http --client-id ${cc.clientId} innobox ${url}` : `claude mcp add --transport http innobox ${url}`,
      steps: null,
      clientId: null,
      clientIdHint: null,
      note: null,
    });

  const claude = stateOf(clients.claude);
  if (claude.state !== "ready") blocks.push(unavailable("claude", "Claude", claude.state));
  else
    blocks.push({
      key: "claude",
      label: "Claude",
      state: "ready",
      hint: "On claude.ai or in Claude Desktop, add InnoBox as a custom connector.",
      snippet: null,
      steps: [
        "In Claude, open Customize → Connectors and choose + Add → Add custom connector. On a Team or Enterprise plan, an owner adds it once under Organization settings → Connectors, and members then connect.",
        `Name it InnoBox and paste the server URL: ${url}`,
        claude.clientId
          ? "Under OAuth client, choose Use your own OAuth client, paste the client ID below and leave the client secret empty."
          : "Under OAuth client, keep Use Claude's published identity.",
      ],
      clientId: claude.clientId,
      clientIdHint: null,
      note: CLAUDE_REACH_NOTE,
    });

  const vs = stateOf(clients.vscode);
  if (vs.state !== "ready") blocks.push(unavailable("vscode", "VS Code", vs.state));
  else
    blocks.push({
      key: "vscode",
      label: "VS Code",
      state: "ready",
      hint: "Add this to .vscode/mcp.json in your workspace, or to your user MCP configuration.",
      snippet: vscodeJson(url),
      steps: null,
      clientId: vs.clientId,
      clientIdHint: vs.clientId ? "If VS Code asks for a client ID, paste this one." : null,
      note: null,
    });

  return blocks;
}
