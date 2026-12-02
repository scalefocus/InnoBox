// Agent access e2e (INNOBOX_SPEC.md §25.13): with agent access on, a person connects an MCP client
// from /agents through the browser consent page; the agent submits a challenge that appears in the
// triage queue with "via agent · <client>"; the person earns Plugged In and Co-Pilot; and revoking
// the connection on /agents stops the agent's next call. The client redirect is read off the
// browser's request (no listener is needed on the loopback port). Agent access and gamification are global
// switches, so the spec turns both back off whatever happens.
//
// §25.14: under the default Unverified applications setting that loopback client connects by URL
// alone and its consent page carries the notice (the first test). An application hosted elsewhere
// is held: the person gets the waiting page, a platform admin gets the notice, verifies it on the
// AI agents card, and the person then connects with no notice; the registrant can then delete its
// own registration, which ends that connection (the second test).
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
  try {
    // §25.14: the default — a tool on the person's own computer connects without waiting.
    expect((await patch("/api/admin/mcp", { enabled: true, restrictedContentEnabled: false, unverifiedClients: "loopback" })).status()).toBe(200);
    expect((await patch("/api/admin/settings", { gamificationEnabled: true })).status()).toBe(200);

    // The /agents page offers the server URL and the account menu links to it.
    const page = await personCtx.newPage();
    await page.goto("/agents");
    await expect(page.getByTestId("agents-server-url")).toContainText("/mcp");
    await expect(page.getByTestId("agents-snippet-claude-code")).toContainText("claude mcp add --transport http innobox");

    // The client discovers the server and registers itself.
    const resource = (await (await agent.get(`${base()}/.well-known/oauth-protected-resource`)).json()).resource as string;
    const registered = await agent.post(`${base()}/oauth/register`, { data: { client_name: clientName, redirect_uris: [REDIRECT], token_endpoint_auth_method: "none" } });
    expect(registered.status()).toBe(201);
    const clientId = (await registered.json()).client_id as string;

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
    // a client nobody has approved before carries the unverified notice; Approve needs the tick.
    // The heading is matched on its text, not its accessible name: the destination is an
    // inline-block span, and Playwright pads non-inline children with spaces when it computes a
    // name — "… on this computer ?" — so a `name:` match never finds it.
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Connect ${clientName} on this computer?`);
    await expect(page.getByText("Approving sends an access code to an application on this computer.")).toBeVisible();
    await expect(page.getByText("Unverified application")).toBeVisible();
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
    await patch("/api/admin/mcp", { enabled: false });
    await patch("/api/admin/settings", { gamificationEnabled: false });
    await agent.dispose();
    await adminCtx.close();
    await personCtx.close();
  }
});

test("an application hosted elsewhere waits for an admin, who verifies it on the card; it then connects with no notice", async ({ browser, playwright }) => {
  const stamp = uniqueStamp();
  const clientName = `E2E Hosted ${stamp}`;
  const personName = `E2E Hosted Person ${stamp}`;
  const HOST = "hosted-agent.example.test";
  const HOSTED = `https://${HOST}/oauth/callback`;
  const adminCtx = await browser.newContext();
  // Pages only, with exactly the headers a real browser sends (see the first test).
  const personCtx = await browser.newContext({ extraHTTPHeaders: {} });
  const agent = await playwright.request.newContext();
  await signIn(adminCtx, { name: `E2E Hosted Admin ${stamp}`, admin: true });
  await signIn(personCtx, { name: personName });

  const patch = (path: string, data: Record<string, unknown>) => adminCtx.request.patch(`${base()}${path}`, { data, headers: { "content-type": "application/json" } });
  const inbox = async (ctx: typeof adminCtx, type: string) => {
    const res = await ctx.request.get(`${base()}/api/notifications`, { headers: { accept: "application/json" } });
    return ((await res.json()) as { notifications: { type: string; message: string; link: string }[] }).notifications.filter((n) => n.type === type);
  };
  try {
    expect((await patch("/api/admin/mcp", { enabled: true, unverifiedClients: "loopback" })).status()).toBe(200);
    // Anything but the three values is refused.
    expect((await patch("/api/admin/mcp", { unverifiedClients: "everyone" })).status()).toBe(422);

    // The application registers itself — no credential — and is handed its registration token.
    const resource = (await (await agent.get(`${base()}/.well-known/oauth-protected-resource`)).json()).resource as string;
    const registered = await agent.post(`${base()}/oauth/register`, { data: { client_name: clientName, redirect_uris: [HOSTED], token_endpoint_auth_method: "none" } });
    expect(registered.status()).toBe(201);
    const registration = (await registered.json()) as { client_id: string; registration_access_token: string; registration_client_uri: string };
    expect(registration.registration_access_token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(registration.registration_client_uri.endsWith(`/oauth/register/${registration.client_id}`)).toBe(true);
    const ownUrl = `${base()}/oauth/register/${registration.client_id}`;
    const ownAuth = { authorization: `Bearer ${registration.registration_access_token}` };
    // It can read its own registration, never change it, and nobody reads it without the token.
    const own = await agent.get(ownUrl, { headers: ownAuth });
    expect(own.status()).toBe(200);
    expect((await own.json()).redirect_uris).toEqual([HOSTED]);
    expect((await agent.get(ownUrl)).status()).toBe(401);
    expect((await agent.get(`${base()}/oauth/register/no-such-client`, { headers: ownAuth })).status()).toBe(401);
    const update = await agent.put(ownUrl, { headers: ownAuth, data: { client_name: "Renamed", redirect_uris: ["https://elsewhere.example.test/cb"] } });
    expect(update.status()).toBe(405);
    expect(update.headers()["allow"]).toBe("GET, DELETE");

    const verifier = randomBytes(40).toString("base64url");
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    const authorize = new URL(`${base()}/oauth/authorize`);
    for (const [k, v] of Object.entries({ response_type: "code", client_id: registration.client_id, redirect_uri: HOSTED, code_challenge: challenge, code_challenge_method: "S256", state: stamp, resource })) {
      authorize.searchParams.set(k, v);
    }

    // The person is told it is waiting — nothing to approve, and the browser goes nowhere.
    const page = await personCtx.newPage();
    let callback: URL | null = null;
    page.on("request", (r) => {
      if (r.url().startsWith(HOSTED)) callback = new URL(r.url());
    });
    const waiting = await page.goto(authorize.toString());
    expect(waiting!.status()).toBe(403);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${clientName} at ${HOST} is waiting for an administrator`);
    await expect(page.getByText("An administrator has to verify this application before anyone can connect it.")).toBeVisible();
    await expect(page.getByText("The administrators have been told. You'll get a notice when it is verified")).toBeVisible();
    await expect(page.getByRole("button", { name: "Approve" })).toHaveCount(0);
    expect(callback).toBeNull();

    // The platform admin is told who tried — and nothing the application said about itself.
    const waitingNotices = (await inbox(adminCtx, "mcp_client_waiting")).filter((n) => n.message.startsWith(personName));
    expect(waitingNotices).toHaveLength(1);
    expect(waitingNotices[0]!.message).toBe(`${personName} tried to connect an AI application that is waiting for verification.`);
    expect(waitingNotices[0]!.link).toBe("/admin/settings#ai-agents");
    expect(JSON.stringify(waitingNotices)).not.toContain(clientName);
    expect(JSON.stringify(waitingNotices)).not.toContain(HOST);

    // The notice opens the card, where the admin reads the destination and verifies it.
    const adminPage = await adminCtx.newPage();
    await adminPage.goto(waitingNotices[0]!.link);
    const row = adminPage.getByTestId("mcp-client").filter({ hasText: clientName });
    await expect(row.getByTestId("mcp-client-state")).toHaveText("Waiting for verification");
    await expect(row.getByTestId("mcp-client-destinations")).toHaveText(`Sends people to: ${HOST}`);
    await expect(row).toContainText(`first opened by ${personName}`);
    await expect(adminPage.getByTestId("mcp-waiting-count")).not.toHaveText("0 waiting for verification");
    let question = "";
    adminPage.once("dialog", (d) => {
      question = d.message();
      void d.accept();
    });
    await row.getByRole("button", { name: "Verify" }).click();
    await expect(row.getByTestId("mcp-client-state")).toHaveText("Verified");
    expect(question).toBe(`Verify ${clientName}? People will be able to connect it at ${HOST} without a warning.`);
    await expect(row.getByRole("button", { name: "Remove verification" })).toBeVisible();

    // The first person who tried is told, and connects — with no warning on the approval page.
    await expect.poll(async () => (await inbox(personCtx, "mcp_client_verified")).length).toBe(1);
    const verifiedNotice = (await inbox(personCtx, "mcp_client_verified"))[0]!;
    expect(verifiedNotice.message).toBe("The AI application you tried to connect has been verified. Start the connection again from your AI tool.");
    expect(verifiedNotice.link).toBe("/agents");
    await page.goto(authorize.toString());
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Connect ${clientName} at ${HOST}?`);
    await expect(page.getByText("Unverified application")).toHaveCount(0);
    await page.getByRole("checkbox", { name: "I started this connection from my own AI tool" }).check();
    await page.getByRole("button", { name: "Approve" }).click();
    await expect.poll(() => callback?.searchParams.get("code") ?? null).not.toBeNull();

    const tokenRes = await agent.post(`${base()}/oauth/token`, {
      form: { grant_type: "authorization_code", code: callback!.searchParams.get("code")!, code_verifier: verifier, client_id: registration.client_id, redirect_uri: HOSTED, resource },
    });
    expect(tokenRes.status()).toBe(200);
    const token = (await tokenRes.json()).access_token as string;
    expect((await mcpCall(agent, token, "ping")).status()).toBe(200);

    // The registrant deletes its own registration: the connection made through it ends with it.
    expect((await agent.delete(ownUrl, { headers: ownAuth })).status()).toBe(204);
    expect((await mcpCall(agent, token, "ping")).status()).toBe(401);
    expect((await agent.get(ownUrl, { headers: ownAuth })).status()).toBe(401);
    await adminPage.reload();
    await expect(adminPage.getByTestId("mcp-card")).toBeVisible();
    await expect(adminPage.getByTestId("mcp-client").filter({ hasText: clientName })).toHaveCount(0);
  } finally {
    await patch("/api/admin/mcp", { enabled: false, unverifiedClients: "loopback" });
    await agent.dispose();
    await adminCtx.close();
    await personCtx.close();
  }
});
