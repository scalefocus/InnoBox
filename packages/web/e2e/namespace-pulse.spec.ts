// Namespace pulse e2e (INNOBOX_SPEC.md §50), against a local provider stub. The e2e environment runs
// no worker, so no brief is ever written here: the Monday run, the brief's sections, Mark as
// duplicate from a pair, Not a duplicate and Regenerate are covered by the live-DB suite
// (src/lib/namespace-pulse.dbtest.ts). Here: with the switch on, a platform admin gets the
// Namespace pulse profile toggle and a plain member does not; with no brief the console card and
// the page stay closed and the API answers 404 to both; with the switch off the toggle goes.
// Self-skips without AI_TOKEN_ENC_KEY.
import { test, expect } from "@playwright/test";
import { signIn } from "./helpers/auth";
import { aiKeyPresent, disableAiStub, enableAiStub, startAiStub } from "./helpers/ai-stub";
import { uniqueStamp } from "./helpers/stamp";

test("namespace pulse: the profile toggle follows the switch and the role; no brief keeps the page and card closed", async ({ browser }) => {
  const stamp = uniqueStamp();
  const base = process.env.E2E_BASE_URL || "http://localhost:3000";

  const adminCtx = await browser.newContext();
  await signIn(adminCtx, { name: `E2E Pulse Admin ${stamp}`, admin: true });
  test.skip(!(await aiKeyPresent(adminCtx.request, base)), "the server has no AI_TOKEN_ENC_KEY");

  const stub = await startAiStub(() => '{"themes": [], "pairs": []}');
  try {
    await enableAiStub(adminCtx.request, base, stub, { features: { namespace_pulse: true } });

    const memberCtx = await browser.newContext();
    await signIn(memberCtx, { name: `E2E Pulse Member ${stamp}` });

    // The toggle: an admin while the pulse is on; never a plain member.
    const admin = await adminCtx.newPage();
    await admin.goto("/profile");
    await expect(admin.getByRole("switch", { name: "Mentions" })).toBeVisible();
    await expect(admin.getByRole("switch", { name: "Namespace pulse" })).toBeVisible();
    const member = await memberCtx.newPage();
    await member.goto("/profile");
    await expect(member.getByRole("switch", { name: "Mentions" })).toBeVisible();
    await expect(member.getByRole("switch", { name: "Namespace pulse" })).toHaveCount(0);

    // A plain member reads nothing — the API 404s and the page says so.
    expect((await memberCtx.request.get(`${base}/api/pulse`)).status()).toBe(404);
    await member.goto("/admin/pulse");
    await expect(member.getByText("The namespace pulse is for namespace admins and committee members.")).toBeVisible();

    // No brief exists without a worker run: no console card, and nothing to read even for an admin.
    const me = (await (await adminCtx.request.get(`${base}/api/me`)).json()) as { pulse?: { canRead: boolean; preference: boolean } };
    expect(me.pulse).toEqual({ canRead: false, preference: true });
    await admin.goto("/admin");
    await expect(admin.getByRole("link", { name: /Triage queue/ })).toBeVisible();
    await expect(admin.getByTestId("pulse-card")).toHaveCount(0);

    // The preference saves like the other toggles.
    const patch = await adminCtx.request.patch(`${base}/api/profile`, { data: { pulse: false }, headers: { "content-type": "application/json" } });
    expect(patch.ok()).toBe(true);

    // Switch off → the toggle goes.
    await adminCtx.request.put(`${base}/api/admin/ai/switches`, { data: { features: { namespace_pulse: false } }, headers: { "content-type": "application/json" } });
    await admin.goto("/profile");
    await expect(admin.getByRole("switch", { name: "Mentions" })).toBeVisible();
    await expect(admin.getByRole("switch", { name: "Namespace pulse" })).toHaveCount(0);

    await memberCtx.close();
  } finally {
    await disableAiStub(adminCtx.request, base, ["namespace_pulse"]);
    await stub.close();
    await adminCtx.close();
  }
});
