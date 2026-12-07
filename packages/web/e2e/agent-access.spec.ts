// Agent access e2e (INNOBOX_SPEC.md §25.13, §47.13): with agent access on, a platform admin approves
// an MCP client (no client registers itself any more), a person connects it from /agents through
// the browser consent page; the agent submits a challenge that appears in the triage queue with
// "via agent · <client>"; the person earns Plugged In and Co-Pilot; and revoking the connection on
// /agents stops the agent's next call. Then the retired registration endpoint, the client-management
// guard, the refusal for an unapproved identity URL — with its closing line, the platform admin's
// notice and the entry under Waiting for approval, which the admin dismisses (§47.16) — the admin
// card's Add/Delete, and the AI agents page's tool blocks. The client redirect is read off the browser's request (no listener is needed
// on the loopback port). Agent access and gamification are global switches, so each test turns them
// back off whatever happens, and the spec runs in the one-at-a-time platform-state project.
import { createHash, randomBytes } from "node:crypto";
import { test, expect, type APIRequestContext } from "@playwright/test";
import { signIn } from "./helpers/auth";
import { uniqueStamp } from "./helpers/stamp";

const base = () => process.env.E2E_BASE_URL || "http://localhost:3000";
const REDIRECT = "http://127.0.0.1:59999/callback";

async function mcpCall(request: APIRequestContext, token: string, method: string, params: Record<string, unknown> = {}) {
  return request.post(`${base()}/mcp`, {
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json", accept: "application/json, text/event-stream" },
    data: { jsonrpc: "2.0", id: 1, method, params },
  });
}

test("connect from /agents through consent; the agent's challenge shows via agent; revoke stops it", async ({ browser, playwright }) => {
  const stamp = uniqueStamp();
  const clientName = `E2E Agent ${stamp}`;
  const adminCtx = await browser.newContext();
  // §25.13: the person's browser sends exactly the headers a real browser produces. The suite's
  // config adds an `Origin` to every request (so API fixtures pass the §2.4 check), and on a
  // browser context that also overwrites the browser's OWN header — which hid a consent page whose
  // referrer policy made Chromium send `Origin: null` on the approval's form POST (403 for every
  // real person, green here). This context uses pages only, so it needs no forced header.
  const personCtx = await browser.newContext({ extraHTTPHeaders: {} });
  // The agent is a program: its own request context, no browser cookies.
  const agent = await playwright.request.newContext();
  await signIn(adminCtx, { name: `E2E Agents Admin ${stamp}`, admin: true });
  await signIn(personCtx, { name: `E2E Agents Person ${stamp}` });

  const patch = (path: string, data: Record<string, unknown>) => adminCtx.request.patch(`${base()}${path}`, { data, headers: { "content-type": "application/json" } });
  let clientRowId: string | null = null;
  try {
    expect((await patch("/api/admin/mcp", { enabled: true, restrictedContentEnabled: false })).status()).toBe(200);
    expect((await patch("/api/admin/settings", { gamificationEnabled: true })).status()).toBe(200);

    // The /agents page offers the server URL and the account menu links to it.
    const page = await personCtx.newPage();
    await page.goto("/agents");
    await expect(page.getByTestId("agents-server-url")).toContainText("/mcp");
    await expect(page.getByTestId("agents-snippet-claude-code")).toContainText("claude mcp add --transport http innobox");

    // A platform admin approves the client by hand (§47); InnoBox issues its client ID. The client
    // discovers the server and finds no registration endpoint.
    const approved = await adminCtx.request.post(`${base()}/api/admin/mcp/clients`, {
      data: { source: "manual", clientName, redirectUris: [REDIRECT] },
      headers: { "content-type": "application/json" },
    });
    expect(approved.status()).toBe(201);
    const approvedClient = (await approved.json()).client as { id: string; clientId: string };
    clientRowId = approvedClient.id;
    const clientId = approvedClient.clientId;
    expect(clientId).toMatch(/^mcp_[0-9a-f]{24}$/);
    const resource = (await (await agent.get(`${base()}/.well-known/oauth-protected-resource`)).json()).resource as string;
    const asMeta = await (await agent.get(`${base()}/.well-known/oauth-authorization-server`)).json();
    expect(asMeta.registration_endpoint).toBeUndefined();
    expect(asMeta.client_id_metadata_document_supported).toBe(true);

    // The person approves it in the browser.
    const verifier = randomBytes(40).toString("base64url");
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    const authorize = new URL(`${base()}/oauth/authorize`);
    for (const [k, v] of Object.entries({ response_type: "code", client_id: clientId, redirect_uri: REDIRECT, code_challenge: challenge, code_challenge_method: "S256", state: stamp, resource })) {
      authorize.searchParams.set(k, v);
    }
    // The approval is answered with the forwarding page, which sends the browser on to the client's
    // loopback redirect. Nothing listens there (the browser shows a connection error) — the request
    // itself carries the code and state.
    let callback: URL | null = null;
    page.on("request", (r) => {
      if (r.url().startsWith(REDIRECT)) callback = new URL(r.url());
    });
    await page.goto(authorize.toString());
    // The heading names the destination (a loopback redirect: this computer), not just the client;
    // the page says platform admins approved the client (no unverified notice); Approve needs the tick.
    // The heading is matched on its text, not its accessible name: the destination is an
    // inline-block span, and Playwright pads non-inline children with spaces when it computes a
    // name — "… on this computer ?" — so a `name:` match never finds it.
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Connect ${clientName} on this computer?`);
    await expect(page.getByText("Approving sends an access code to an application on this computer.")).toBeVisible();
    await expect(page.getByText("Approved for InnoBox by its administrators.")).toBeVisible();
    await expect(page.getByText("Unverified application")).toHaveCount(0);
    await expect(page.getByText("It cannot like, change a status, assign, triage or administer.")).toBeVisible();
    await page.getByRole("checkbox", { name: "I started this connection from my own AI tool" }).check();
    // §25.13: the answer is a page, never a redirect. This runs with the policy enforced — the base
    // form-action, which names no client origin — so a regression to a 303 would be blocked by the
    // browser right here and the callback below would never arrive.
    const [consentAnswer] = await Promise.all([
      page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/oauth/consent"),
      page.getByRole("button", { name: "Approve" }).click(),
    ]);
    expect(consentAnswer.status()).toBe(200);
    expect(consentAnswer.headers()["location"]).toBeUndefined();
    await expect.poll(() => callback?.searchParams.get("code") ?? null).not.toBeNull();
    expect(callback!.searchParams.get("state")).toBe(stamp);

    // Code → tokens → the MCP endpoint.
    const tokenRes = await agent.post(`${base()}/oauth/token`, {
      form: { grant_type: "authorization_code", code: callback!.searchParams.get("code")!, code_verifier: verifier, client_id: clientId, redirect_uri: REDIRECT, resource },
    });
    expect(tokenRes.status()).toBe(200);
    const token = (await tokenRes.json()).access_token as string;
    const ref = (await (await mcpCall(agent, token, "tools/call", { name: "innobox_get_reference_data", arguments: {} })).json()).result.structuredContent;
    const internal = ref.impactAreas.find((a: { name: string }) => a.name === "Internal");
    const global = ref.namespaces.find((n: { slug: string }) => n.slug === "global");
    const submitted = await mcpCall(agent, token, "tools/call", {
      name: "innobox_submit_challenge",
      arguments: { title: `Agent challenge ${stamp}`, description: "Submitted by an AI agent in e2e.", impactAreaId: internal.id, namespaceId: global.id },
    });
    const created = (await submitted.json()).result.structuredContent as { number: string };
    expect(created.number).toMatch(/^CH-\d+$/);

    // The triage queue shows it with the agent's name.
    const adminPage = await adminCtx.newPage();
    await adminPage.goto("/admin/triage");
    const row = adminPage.locator("tr, .row").filter({ hasText: `Agent challenge ${stamp}` }).first();
    await expect(row.getByTestId("via-agent-tag")).toHaveText(`via agent · ${clientName}`);

    // Plugged In and Co-Pilot are earned.
    await page.goto("/profile");
    const earned = page.locator(".achievements .badge-tile:not(.locked)");
    await expect(earned.filter({ hasText: "Plugged In" })).toBeVisible();
    await expect(earned.filter({ hasText: "Co-Pilot" })).toBeVisible();

    // Revoking on /agents stops the next call.
    await page.goto("/agents");
    const connection = page.getByTestId("agents-connection").filter({ hasText: clientName });
    await connection.getByRole("button", { name: "Revoke" }).click();
    await expect(connection).toHaveCount(0);
    expect((await mcpCall(agent, token, "ping")).status()).toBe(401);
  } finally {
    if (clientRowId) await adminCtx.request.delete(`${base()}/api/admin/mcp/clients/${clientRowId}`);
    await patch("/api/admin/mcp", { enabled: false });
    await patch("/api/admin/settings", { gamificationEnabled: false });
    await agent.dispose();
    await adminCtx.close();
    await personCtx.close();
  }
});

test("registration is retired; client management is platform-admin only; an unapproved identity URL is refused and waits for approval", async ({
  browser,
  playwright,
}) => {
  const stamp = uniqueStamp();
  const clientName = `E2E Would-Register ${stamp}`;
  const personName = `E2E Agents Person2 ${stamp}`;
  const adminCtx = await browser.newContext();
  // The suite's forced Origin stays on: the 403s below must come from the role gate, not the
  // Origin check.
  const personCtx = await browser.newContext();
  const agent = await playwright.request.newContext();
  await signIn(adminCtx, { name: `E2E Agents Admin2 ${stamp}`, admin: true });
  await signIn(personCtx, { name: personName });
  const json = { "content-type": "application/json" };
  try {
    // §47.2: 410 to a body the old endpoint accepted, to a GET, and with agent access off.
    expect((await adminCtx.request.patch(`${base()}/api/admin/mcp`, { data: { enabled: false }, headers: json })).status()).toBe(200);
    const off = await agent.post(`${base()}/oauth/register`, { data: { client_name: clientName, redirect_uris: [REDIRECT], token_endpoint_auth_method: "none" } });
    expect(off.status()).toBe(410);
    expect((await adminCtx.request.patch(`${base()}/api/admin/mcp`, { data: { enabled: true }, headers: json })).status()).toBe(200);
    const post = await agent.post(`${base()}/oauth/register`, { data: { client_name: clientName, redirect_uris: [REDIRECT], token_endpoint_auth_method: "none" } });
    expect(post.status()).toBe(410);
    expect((await post.json()).error).toBe("registration_not_supported");
    expect(post.headers()["cache-control"]).toBe("no-store");
    expect((await agent.get(`${base()}/oauth/register`)).status()).toBe(410);
    const all = await (await adminCtx.request.get(`${base()}/api/admin/mcp/clients`)).json();
    const names = [...all.approved, ...all.unreviewed].map((c: { clientName: string }) => c.clientName);
    expect(names).not.toContain(clientName);

    // §47.11: a person with no role gets 403 from every client-management route.
    const someId = all.approved[0].id as string;
    const asPerson = [
      await personCtx.request.get(`${base()}/api/admin/mcp/clients`),
      await personCtx.request.post(`${base()}/api/admin/mcp/clients`, { data: { source: "manual", clientName, redirectUris: [REDIRECT] }, headers: json }),
      await personCtx.request.post(`${base()}/api/admin/mcp/clients/preview`, { data: { url: "https://tool.example/x.json" }, headers: json }),
      await personCtx.request.patch(`${base()}/api/admin/mcp/clients/${someId}`, { data: { clientName: "x" }, headers: json }),
      await personCtx.request.delete(`${base()}/api/admin/mcp/clients/${someId}`),
    ];
    expect(asPerson.map((r) => r.status())).toEqual([403, 403, 403, 403, 403]);

    // §47.5: an identity URL nobody approved gets a page that names it — as text, never a link.
    const unknownUrl = `https://unknown-${stamp}.example/oauth/client.json`;
    const authorize = new URL(`${base()}/oauth/authorize`);
    for (const [k, v] of Object.entries({ response_type: "code", client_id: unknownUrl, redirect_uri: REDIRECT, code_challenge: "x".repeat(43), code_challenge_method: "S256" })) {
      authorize.searchParams.set(k, v);
    }
    const page = await personCtx.newPage();
    const res = await page.goto(authorize.toString());
    expect(res?.status()).toBe(400);
    await expect(page.getByText("This AI tool isn't approved for InnoBox:", { exact: false })).toBeVisible();
    await expect(page.getByText(unknownUrl, { exact: false })).toBeVisible();
    await expect(page.locator(`a[href="${unknownUrl}"]`)).toHaveCount(0);
    // §47.16: the closing lines — this person is the first to ask and a platform admin was told, so
    // they will get a notice; and the line for a link they did not start themselves.
    await expect(page.getByText("The administrators have been told. You'll get a notice when it is approved", { exact: false })).toBeVisible();
    await expect(page.getByText("If you did not start this from your own AI tool, close this page.", { exact: false })).toBeVisible();

    // The platform admin is told who tried — and nothing the identity URL says.
    const inboxRes = await adminCtx.request.get(`${base()}/api/notifications`, { headers: { accept: "application/json" } });
    const notices = ((await inboxRes.json()) as { notifications: { type: string; message: string; link: string }[] }).notifications.filter(
      (n) => n.type === "mcp_client_waiting" && n.message.startsWith(personName),
    );
    expect(notices).toHaveLength(1);
    expect(notices[0]!.message).toBe(`${personName} tried to connect an AI tool that isn't approved yet.`);
    expect(notices[0]!.link).toBe("/admin/settings#ai-agents");
    expect(JSON.stringify(notices)).not.toContain(`unknown-${stamp}`);

    // The notice opens the card: the URL waits for approval, as text with its first opener; Dismiss
    // takes it off the list.
    const admin = await adminCtx.newPage();
    await admin.goto(notices[0]!.link);
    const card = admin.getByTestId("mcp-card");
    const entry = card.getByTestId("mcp-waiting-entry").filter({ hasText: unknownUrl });
    await expect(entry).toHaveCount(1);
    await expect(entry).toContainText(`first opened by ${personName}`);
    await expect(entry.locator("a")).toHaveCount(0);
    await expect(card.getByTestId("mcp-waiting-count")).not.toHaveText("0 waiting for approval");
    await entry.getByRole("button", { name: "Dismiss" }).click();
    await expect(card.getByTestId("mcp-waiting-entry").filter({ hasText: unknownUrl })).toHaveCount(0);
  } finally {
    await adminCtx.request.patch(`${base()}/api/admin/mcp`, { data: { enabled: false }, headers: json });
    await agent.dispose();
    await adminCtx.close();
    await personCtx.close();
  }
});

test("the admin card adds a client by hand and deletes it; /agents shows each tool's block", async ({ browser }) => {
  const stamp = uniqueStamp();
  const clientName = `E2E Hand Client ${stamp}`;
  const adminCtx = await browser.newContext();
  const personCtx = await browser.newContext();
  await signIn(adminCtx, { name: `E2E Agents Admin3 ${stamp}`, admin: true });
  await signIn(personCtx, { name: `E2E Agents Person3 ${stamp}` });
  const json = { "content-type": "application/json" };
  try {
    expect((await adminCtx.request.patch(`${base()}/api/admin/mcp`, { data: { enabled: true }, headers: json })).status()).toBe(200);

    // Add by hand → the new client ID is shown → delete it from its row.
    const admin = await adminCtx.newPage();
    await admin.goto("/admin/settings");
    const card = admin.getByTestId("mcp-card");
    await card.getByTestId("mcp-add-client").click();
    const form = card.getByTestId("mcp-add-form");
    await form.getByRole("radio", { name: "By hand" }).check();
    await form.getByLabel("Client name").fill(clientName);
    await form.getByLabel("Return addresses").fill("https://tool.example/oauth/callback");
    await form.getByRole("button", { name: "Approve" }).click();
    await expect(card.getByTestId("mcp-new-client-id")).toHaveText(/^mcp_[0-9a-f]{24}$/);
    const row = card.getByTestId("mcp-client").filter({ hasText: clientName });
    await expect(row).toHaveCount(1);
    await expect(row.getByTestId("mcp-client-id")).toHaveText(/^mcp_[0-9a-f]{24}$/);
    admin.once("dialog", (d) => void d.accept());
    await row.getByRole("button", { name: "Delete" }).click();
    await expect(card.getByTestId("mcp-client").filter({ hasText: clientName })).toHaveCount(0);

    // The built-in entries: Claude takes a client ID through its connector settings; Claude Code
    // presents its own identity and needs the server URL alone.
    const person = await personCtx.newPage();
    await person.goto("/agents");
    const claude = person.getByTestId("agents-snippet-claude");
    await expect(claude).toContainText("Use your own OAuth client");
    await expect(person.getByTestId("agents-client-id-claude")).toContainText(/mcp_[0-9a-f]{24}/);
    await expect(person.getByRole("button", { name: "Copy the Claude client ID" })).toBeVisible();
    const claudeCode = person.getByTestId("agents-snippet-claude-code");
    await expect(claudeCode).toContainText("claude mcp add --transport http innobox");
    await expect(claudeCode).not.toContainText("--client-id");
    await expect(person.getByTestId("agents-snippet-vscode")).toBeVisible();
    await expect(person.getByText("claude_desktop_config.json")).toHaveCount(0);
  } finally {
    await adminCtx.request.patch(`${base()}/api/admin/mcp`, { data: { enabled: false }, headers: json });
    await adminCtx.close();
    await personCtx.close();
  }
});
