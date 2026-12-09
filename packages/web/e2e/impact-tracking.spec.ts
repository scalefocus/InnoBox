// Impact tracking e2e (INNOBOX_SPEC.md §48). The user-facing flow, end to end through the UI:
//   1. A member proposes a solution and an admin implements it. On the challenge's page the author
//      finds the prompt and Record impact; a save without a figure is refused in the form.
//   2. They record hours and costs with a note: the block shows the figures and "Updated".
//   3. A viewer with no role reads the figures and has neither Edit nor Clear.
//   4. Home shows Value delivered, and the card in Implemented on the board carries the short line.
//   5. The admin edits the figures, then clears them: the prompt is back.
// The platform switch is left alone (on by default), so this spec runs alongside the others.
import { test, expect } from "@playwright/test";
import { signIn } from "./helpers/auth";
import { createChallengeViaApi, proposeSolutionViaApi, setChallengeStatusViaApi, setSolutionStatusViaApi } from "./helpers/api";
import { uniqueStamp } from "./helpers/stamp";

test("an author records a solution's impact, everyone reads it, and an admin edits and clears it", async ({ browser }) => {
  const stamp = uniqueStamp();
  const title = `E2E impact ${stamp}`;

  const adminCtx = await browser.newContext();
  await signIn(adminCtx, { name: "E2E Impact Admin", admin: true });
  const authorCtx = await browser.newContext();
  await signIn(authorCtx, { name: `E2E Impact Author ${stamp}` });
  const viewerCtx = await browser.newContext();
  await signIn(viewerCtx, { name: `E2E Impact Viewer ${stamp}` });

  try {
    const challenge = await createChallengeViaApi(adminCtx.request, { title, description: "What did it deliver?" });
    await setChallengeStatusViaApi(adminCtx.request, challenge.digits, "valid");
    const solution = await proposeSolutionViaApi(authorCtx.request, challenge.digits, { description: "Automate it." });
    await setSolutionStatusViaApi(adminCtx.request, solution.digits, "implemented");

    // The author: the prompt, then a first recording.
    const page = await authorCtx.newPage();
    await page.goto(`/challenges/${challenge.digits}`);
    const block = page.getByTestId("impact-block");
    await expect(block).toContainText("What did this solution deliver? Record its impact.");
    await block.getByRole("button", { name: "Record impact" }).click();
    const dialog = page.getByTestId("impact-dialog");
    await expect(dialog).toBeVisible();

    await dialog.getByTestId("impact-save").click();
    await expect(dialog.getByTestId("impact-error")).toContainText("Enter at least one figure");

    await dialog.getByLabel("Hours saved per year").fill("1200");
    await dialog.getByLabel("Costs avoided per year").fill("30000");
    await dialog.getByLabel("Note").fill("Measured over the pilot.");
    await dialog.getByTestId("impact-save").click();
    await expect(dialog).toBeHidden();
    await expect(block).toContainText("1,200 hours saved per year");
    await expect(block).toContainText("30,000 EUR in costs avoided per year");
    await expect(block).toContainText("Measured over the pilot.");
    await expect(block).toContainText("Updated");
    await expect(block.getByRole("button", { name: "Edit" })).toBeVisible();
    await expect(block.getByRole("button", { name: "Clear" })).toHaveCount(0);

    // A viewer with no role reads it and can change nothing.
    const viewer = await viewerCtx.newPage();
    await viewer.goto(`/challenges/${challenge.digits}`);
    const seen = viewer.getByTestId("impact-block");
    await expect(seen).toContainText("1,200 hours saved per year");
    await expect(seen.getByRole("button")).toHaveCount(0);

    // Home and the board.
    await viewer.goto("/");
    const totals = viewer.getByTestId("impact-totals");
    await expect(totals.getByRole("heading", { name: "Value delivered" })).toBeVisible();
    await expect(totals.getByTestId("impact-total-hoursSavedPerYear")).toBeVisible();
    await expect(totals).toContainText("Estimates per year, from");
    await viewer.goto("/implementation");
    const card = viewer.locator('[data-column="implemented"] .impl-card').filter({ hasText: title });
    await expect(card.getByTestId("impl-card-impact")).toHaveText("1,200 h · 30,000 EUR avoided per year");

    // The admin edits, then clears.
    const admin = await adminCtx.newPage();
    await admin.goto(`/challenges/${challenge.digits}`);
    const adminBlock = admin.getByTestId("impact-block");
    await adminBlock.getByRole("button", { name: "Edit" }).click();
    const adminDialog = admin.getByTestId("impact-dialog");
    await expect(adminDialog.getByLabel("Hours saved per year")).toHaveValue("1200");
    await adminDialog.getByLabel("Hours saved per year").fill("1500");
    await adminDialog.getByTestId("impact-save").click();
    await expect(adminDialog).toBeHidden();
    await expect(adminBlock).toContainText("1,500 hours saved per year");

    admin.once("dialog", (d) => {
      expect(d.message()).toContain(`Remove the recorded impact of ${solution.number}?`);
      void d.accept();
    });
    await adminBlock.getByRole("button", { name: "Clear" }).click();
    await expect(adminBlock).toContainText("What did this solution deliver? Record its impact.");
    await expect(adminBlock.getByRole("button", { name: "Record impact" })).toBeVisible();
  } finally {
    await adminCtx.close();
    await authorCtx.close();
    await viewerCtx.close();
  }
});
