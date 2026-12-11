// Campaigns e2e (INNOBOX_SPEC.md §50.13 *E2e*): a platform admin creates an organization-wide
// campaign that starts now on `/campaigns`; a member sees its banner on Home, opens the submit form
// from it with the campaign chosen, and submits; once the admin has triaged it, the challenge's
// gallery card carries the campaign chip; the admin ends the campaign, and its page shows the
// results with the challenge counted. An organization-wide campaign shows on everyone's Home and
// counts toward the running cap, so the spec runs in the platform-state project and takes its
// campaign out again whatever happens.
import { test, expect } from "@playwright/test";
import { signIn } from "./helpers/auth";
import { numberDigits, setChallengeStatusViaApi } from "./helpers/api";
import { openNewChallengeForm, submitNewChallenge } from "./helpers/forms";
import { uniqueStamp } from "./helpers/stamp";

const base = () => process.env.E2E_BASE_URL || "http://localhost:3000";
const JSON_HEADERS = { "content-type": "application/json" };

function localDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

test("campaigns: create, banner on Home, submit into it, chip on the card, end and read the results", async ({ browser }) => {
  const stamp = uniqueStamp();
  const adminCtx = await browser.newContext();
  const memberCtx = await browser.newContext();
  await signIn(adminCtx, { name: `E2E Campaigns Admin ${stamp}`, admin: true });
  await signIn(memberCtx, { name: `E2E Campaigns Member ${stamp}` });

  const title = `E2E Campaign ${stamp}`;
  const challengeTitle = `Campaign challenge ${stamp}`;
  let campaignId: string | null = null;
  let challengeDigits: string | null = null;
  try {
    // ── The admin creates an organization-wide campaign that starts now. ──
    const admin = await adminCtx.newPage();
    await admin.goto("/campaigns");
    await expect(admin.getByRole("heading", { name: "Campaigns", exact: true })).toBeVisible();
    await admin.getByRole("button", { name: "New campaign" }).click();
    const form = admin.getByTestId("campaign-form");
    const scope = form.locator("#campaign-scope");
    if ((await scope.evaluate((el) => el.tagName)) === "SELECT") await scope.selectOption({ label: "Organization-wide" });
    await form.locator("#campaign-title").fill(title);
    await form.locator("#campaign-summary").fill("Ideas for the e2e campaign.");
    const end = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    await form.getByLabel("End date").fill(localDate(end));
    await form.getByLabel("End time").fill("12:00");
    await form.getByRole("button", { name: "Create campaign" }).click();
    await admin.waitForURL(/\/campaigns\/[0-9a-f-]{36}$/);
    campaignId = admin.url().split("/").pop()!;
    await expect(admin.getByTestId("campaign-state")).toHaveText("Running");

    // ── The member sees the banner on Home and submits from it. ──
    const member = await memberCtx.newPage();
    await member.goto("/");
    const banner = member.getByTestId("campaign-banner").filter({ hasText: title });
    await expect(banner).toBeVisible();
    await expect(banner).toContainText(/days? left|Less than a day left/);
    await banner.getByRole("link", { name: "Submit a challenge" }).click();
    await expect(member).toHaveURL(new RegExp(`/challenges/new\\?campaign=${campaignId}`));
    await expect(member.locator("#namespace")).not.toHaveValue("");
    await expect(member.locator("#campaign")).toHaveValue(campaignId);
    await member.locator("#title").fill(challengeTitle);
    await member.locator("#description").fill("A challenge raised in answer to the e2e campaign.");
    await member.locator("#impactArea").selectOption({ label: "Internal" });
    await submitNewChallenge(member);
    challengeDigits = numberDigits(member.url().split("/").pop()!);
    // The detail page's Campaign row carries the chip.
    await expect(member.getByTestId("campaign-chip")).toHaveText(title);

    // ── The admin triages it — the gallery's Open tab never lists an `awaiting_triage` challenge
    //    (§13.1) — and its card then carries the campaign chip, which opens the campaign. Triage
    //    leaves the results' counts alone: they count the campaign's challenges in any status. ──
    await setChallengeStatusViaApi(adminCtx.request, challengeDigits, "in_review");
    await admin.goto("/challenges");
    const card = admin.locator(".skill-card").filter({ hasText: challengeTitle });
    await expect(card).toBeVisible();
    await card.getByTestId("campaign-chip").click();
    await expect(admin).toHaveURL(new RegExp(`/campaigns/${campaignId}$`));

    // ── The admin ends it; the page becomes the results, counting the challenge. ──
    admin.once("dialog", (d) => void d.accept());
    await admin.getByRole("button", { name: "End now" }).click();
    await expect(admin.getByTestId("campaign-state")).toHaveText("Closed");
    const results = admin.getByTestId("campaign-results");
    await expect(results).toBeVisible();
    await expect(results.locator(".stat").filter({ hasText: "Challenges raised" }).locator(".stat-num")).toHaveText("1");
    await expect(results).toContainText("1 person raised a challenge");
    await expect(admin.getByRole("link", { name: challengeTitle })).toBeVisible();

    // ── Ended, the banner has gone from Home. ──
    await member.goto("/");
    await expect(member.getByTestId("campaign-banner").filter({ hasText: title })).toHaveCount(0);
  } finally {
    // A campaign that holds a challenge cannot be deleted: take the challenge out first (curation).
    if (challengeDigits) {
      await adminCtx.request.put(`${base()}/api/challenges/${challengeDigits}/campaign`, { data: { campaignId: null }, headers: JSON_HEADERS }).catch(() => {});
    }
    if (campaignId) await adminCtx.request.delete(`${base()}/api/campaigns/${campaignId}`).catch(() => {});
    await adminCtx.close();
    await memberCtx.close();
  }
});
