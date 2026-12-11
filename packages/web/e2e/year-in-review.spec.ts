// Year in review e2e (INNOBOX_SPEC.md §49.12): a person who has raised a challenge and had a
// solution implemented opens Year in review from the account menu and finds What you raised, What
// you solved and a highlight; a person with nothing to show finds the empty state (or, before
// 1 December, the line saying when it opens); a platform admin turns the switch off and the menu
// item disappears. The current year opens on 1 December, so the recap's own content is asserted only
// from then on. The Home card needs the worker's daily announcement, which the e2e stack does not
// run — the store and worker integration tests cover it. The switch is platform-wide, so the spec
// runs in the platform-state project and puts it back whatever happens.
import { test, expect } from "@playwright/test";
import { signIn } from "./helpers/auth";
import { createChallengeViaApi, proposeSolutionViaApi, setChallengeStatusViaApi, setSolutionStatusViaApi } from "./helpers/api";
import { uniqueStamp } from "./helpers/stamp";

const base = () => process.env.E2E_BASE_URL || "http://localhost:3000";
const yearIsOpen = () => new Date().getUTCMonth() === 11;

test("year in review: the recap shows what you raised, what you solved and a highlight", async ({ browser }) => {
  test.skip(!yearIsOpen(), "the current year opens on 1 December");
  const stamp = uniqueStamp();
  const adminCtx = await browser.newContext();
  const authorCtx = await browser.newContext();
  await signIn(adminCtx, { name: `E2E Yir Admin ${stamp}`, admin: true });
  await signIn(authorCtx, { name: `E2E Yir Author ${stamp}` });
  try {
    const challenge = await createChallengeViaApi(authorCtx.request, { title: `Yir ${stamp}`, description: "Raised by the year in review spec." });
    await setChallengeStatusViaApi(adminCtx.request, challenge.digits, "valid");
    const solution = await proposeSolutionViaApi(authorCtx.request, challenge.digits, { description: `Yir solution ${stamp}` });
    await setSolutionStatusViaApi(adminCtx.request, solution.digits, "implemented");

    const page = await authorCtx.newPage();
    await page.goto("/");
    await page.locator(".user-trigger").click();
    await page.getByTestId("menu-year-in-review").click();
    const year = new Date().getUTCFullYear();
    await expect(page).toHaveURL(new RegExp(`/year-in-review/${year}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Your ${year} in InnoBox`);
    await expect(page.getByTestId("yir-privacy")).toHaveText("Only you can see this page.");
    await expect(page.getByRole("region", { name: "What you raised" })).toContainText("Challenges raised");
    await expect(page.getByRole("region", { name: "What you solved" })).toContainText("Implemented");
    await expect(page.getByTestId("yir-highlight-first_implemented")).toContainText(solution.number);
  } finally {
    await adminCtx.close();
    await authorCtx.close();
  }
});

test("year in review: nothing to show, and the switch hides the menu item", async ({ browser }) => {
  const stamp = uniqueStamp();
  const adminCtx = await browser.newContext();
  const quietCtx = await browser.newContext();
  await signIn(adminCtx, { name: `E2E Yir Switch ${stamp}`, admin: true });
  await signIn(quietCtx, { name: `E2E Yir Quiet ${stamp}` });
  const setSwitch = (enabled: boolean) =>
    adminCtx.request.patch(`${base()}/api/admin/settings`, { data: { yearInReviewEnabled: enabled }, headers: { "content-type": "application/json" } });
  try {
    expect((await setSwitch(true)).status()).toBe(200);
    const page = await quietCtx.newPage();
    await page.goto("/");
    await page.locator(".user-trigger").click();
    await page.getByTestId("menu-year-in-review").click();
    if (yearIsOpen()) {
      await expect(page.getByTestId("yir-empty")).toContainText(`Nothing to look back on for ${new Date().getUTCFullYear()} yet.`);
      await expect(page.getByRole("link", { name: "Raise a challenge" })).toBeVisible();
    } else {
      await expect(page.getByTestId("yir-index")).toHaveText("Your year in review opens on 1 December.");
    }

    // The platform admin turns it off: the menu item is gone.
    expect((await setSwitch(false)).status()).toBe(200);
    await page.goto("/");
    await page.locator(".user-trigger").click();
    await expect(page.getByRole("menu")).toBeVisible();
    await expect(page.getByTestId("menu-year-in-review")).toHaveCount(0);
  } finally {
    await setSwitch(true);
    await adminCtx.close();
    await quietCtx.close();
  }
});
