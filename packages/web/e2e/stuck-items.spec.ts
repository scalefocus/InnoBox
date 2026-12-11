// Stuck-item alerts e2e (INNOBOX_SPEC.md §49). The e2e stack has no database handle, and the
// smallest target is one day, so nothing here can be made over target: the over-target paths (the
// chip, the Over target rows, the e-mail) are covered by the store and worker dbtests. This drives
// what a browser can reach — the waiting time a reviewer sees and a member does not, the triage
// queue's Waiting column and Over target tab, and the Status targets card on Platform settings.
import { test, expect } from "@playwright/test";
import { signIn } from "./helpers/auth";
import { createChallengeViaApi } from "./helpers/api";
import { uniqueStamp } from "./helpers/stamp";

test("waiting time: a reviewer sees it on the detail page and in the queue, a member does not", async ({ browser }) => {
  const stamp = uniqueStamp();
  const title = `E2E waiting challenge ${stamp}`;

  const memberCtx = await browser.newContext();
  await signIn(memberCtx, { name: `E2E Waiting Member ${stamp}` });
  const challenge = await createChallengeViaApi(memberCtx.request, { title, description: "Waiting for triage." });

  // A second member can see the org-wide challenge but reviews nothing: no waiting line.
  const otherCtx = await browser.newContext();
  await signIn(otherCtx, { name: `E2E Waiting Other ${stamp}` });
  const other = await otherCtx.newPage();
  await other.goto(`/challenges/${challenge.digits}`);
  await expect(other.getByRole("heading", { name: title })).toBeVisible();
  await expect(other.getByTestId("waiting-line")).toHaveCount(0);

  // An admin reviews it: the long form under the status, no chip on a fresh item.
  const adminCtx = await browser.newContext();
  await signIn(adminCtx, { name: `E2E Waiting Admin ${stamp}`, admin: true });
  const admin = await adminCtx.newPage();
  await admin.goto(`/challenges/${challenge.digits}`);
  await expect(admin.getByTestId("waiting-line")).toContainText("Less than a day in this status");
  await expect(admin.getByTestId("over-target-chip")).toHaveCount(0);

  // The triage queue: the short form in the Waiting column, the Over target tab beside the others.
  await admin.goto("/admin/triage");
  await admin.getByPlaceholder("Filter by author name").fill(`E2E Waiting Member ${stamp}`);
  const row = admin.locator(".triage-rows .row-link").filter({ hasText: title });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("< 1 day");
  await admin.getByTestId("triage-tab-over-target").click();
  await expect(admin).toHaveURL(/tab=over-target/);

  await memberCtx.close();
  await otherCtx.close();
  await adminCtx.close();
});

test("status targets card: an invalid field blocks the save, a save persists, defaults restore", async ({ browser }) => {
  const stamp = uniqueStamp();
  const adminCtx = await browser.newContext();
  await signIn(adminCtx, { name: `E2E Targets Admin ${stamp}`, admin: true });
  const admin = await adminCtx.newPage();
  await admin.goto("/admin/settings");

  const card = admin.getByTestId("status-targets-card");
  await expect(card.getByRole("heading", { name: "Status targets" })).toBeVisible();
  const inReview = card.locator("#target-challenge-in_review");
  const save = card.getByRole("button", { name: "Save targets" });
  await expect(save).toBeDisabled(); // nothing changed yet

  // Out of range: the field says so and Save stays disabled.
  await inReview.fill("0");
  await expect(card.getByText("Enter a whole number from 1 to 365, or leave it empty.")).toBeVisible();
  await expect(save).toBeDisabled();

  // A valid value saves, and survives a reload.
  await inReview.fill("21");
  await expect(save).toBeEnabled();
  await save.click();
  await expect(card.getByText("Targets saved.")).toBeVisible();
  await admin.reload();
  await expect(admin.getByTestId("status-targets-card").locator("#target-challenge-in_review")).toHaveValue("21");

  // Restore defaults only fills the fields; Save targets stores them.
  const reloaded = admin.getByTestId("status-targets-card");
  await reloaded.getByRole("button", { name: "Restore defaults" }).click();
  await expect(reloaded.locator("#target-challenge-in_review")).toHaveValue("14");
  await reloaded.getByRole("button", { name: "Save targets" }).click();
  await expect(reloaded.getByText("Targets saved.")).toBeVisible();

  // The weekly e-mail switch is present and off by default.
  await expect(reloaded.getByRole("switch", { name: "Weekly stuck-items e-mail" })).toHaveAttribute("aria-checked", "false");

  await adminCtx.close();
});
