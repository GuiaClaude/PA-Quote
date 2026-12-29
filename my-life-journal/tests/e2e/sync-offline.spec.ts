import { expect, test, type Page } from "@playwright/test";
import { area, offlineReady, saved, signIn, signUp, synced } from "./helpers";

const write = async (p: Page, a: string, t: string) => { await area(p, a).click(); await p.keyboard.press("Control+End"); await p.keyboard.type(t); };

test("two devices edit the same page", async ({ page, browser }) => {
  const email = await signUp(page);
  await page.goto("/journal/entry?type=soap&new=1");
  await page.getByLabel("Title").fill("Shared day");
  await write(page, "Observation", "From the phone.");
  await saved(page);
  const url = page.url();
  const other = await (await browser.newContext({ viewport: { width: 1200, height: 800 } })).newPage();
  await signIn(other, email);
  await expect(other.getByRole("link", { name: /Shared day/ })).toBeVisible({ timeout: 15_000 });
  await other.goto(url);
  await expect(area(other, "Observation")).toHaveText("From the phone.");
  await write(other, "Application", "From the laptop.");
  await saved(other);
  // The phone picks it up when it is looked at again, without a reload.
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(area(page, "Application")).toHaveText("From the laptop.", { timeout: 15_000 });

  // Both change the same sentence while the phone is offline: nothing is lost.
  await page.context().setOffline(true);
  await write(page, "Prayer", "Phone prayer");
  await expect(page.getByTestId("save-status")).toHaveText("Saved offline");
  await write(other, "Prayer", "Laptop prayer");
  await saved(other);
  await page.context().setOffline(false);
  await synced(page);
  await page.goto("/journal");
  await expect(page.getByRole("link", { name: /Shared day/ })).toHaveCount(2);
});

test("the whole app opens and saves without internet", async ({ page, context }) => {
  await signUp(page);
  await page.getByRole("button", { name: "Start the plan" }).click();
  await expect(page.getByText("Today’s reading, day 1 of 30")).toBeVisible();
  await page.goto("/bible?b=JHN&c=1");
  await expect(page.locator('[data-v="1"]')).toBeVisible();
  await offlineReady(page);
  await page.reload();
  await expect(page.locator('[data-v="1"]')).toBeVisible();
  await context.setOffline(true);
  await page.goto("/");
  await expect(page.getByText("Today’s reading, day 1 of 30")).toBeVisible();
  await page.getByRole("link", { name: "Read now" }).click();
  await expect(page.getByText("In the beginning was the Word", { exact: false })).toBeVisible();
  await page.goto("/bible?b=GEN&c=1");
  await expect(page.getByText(/not saved on this device|could not be loaded/i)).toBeVisible();
  await page.goto("/journal/entry?type=soap&new=1");
  await page.getByLabel("Title").fill("Written on the bus");
  await write(page, "Prayer", "Thank You.");
  await expect(page.getByTestId("save-status")).toHaveText("Saved offline");
  await page.reload();
  await expect(area(page, "Prayer")).toHaveText("Thank You.");
  await page.getByRole("link", { name: "Journal", exact: true }).click();
  await expect(page.getByRole("link", { name: /Written on the bus/ })).toBeVisible();
  for (const [p, h] of [["/prayer", "My Prayer List"], ["/memory", "Verses I Keep in My Heart"], ["/plan", "30-Day Bible Reading Plan"], ["/profile", "Profile"]]) { await page.goto(p); await expect(page.getByRole("heading", { level: 1, name: h })).toBeVisible(); }
  await expect(page.getByTestId("sync-status").filter({ visible: true }).first()).toContainText("Offline");
  await context.setOffline(false);
  await synced(page);
});

test("a whole translation can be saved for offline search", async ({ page, context }) => {
  await signUp(page);
  await page.goto("/profile");
  await offlineReady(page);
  await page.getByRole("listitem").filter({ hasText: "Berean Standard Bible" }).getByRole("button").click();
  await expect(page.getByRole("listitem").filter({ hasText: "Berean Standard Bible" })).toContainText("Saved", { timeout: 40_000 });
  await context.setOffline(true);
  await page.goto("/bible/search?q=melchizedek");
  await expect(page.getByRole("heading", { name: /verses in the BSB/ })).toBeVisible();
});

test("words typed just before closing are kept", async ({ page }) => {
  await signUp(page);
  await page.goto("/journal/entry?type=note&new=1");
  await area(page, "Notes").click();
  await page.keyboard.type("Last words");
  await page.getByRole("link", { name: "Journal", exact: true }).click();
  await expect(page.getByText("Last words")).toBeVisible();
});

test("meets the browser's rules for installing", async ({ page, request }) => {
  await signUp(page);
  await offlineReady(page);
  const cdp = await page.context().newCDPSession(page);
  const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
  expect(installabilityErrors.map((e) => e.errorId).filter((x) => x !== "in-incognito")).toEqual([]);
  const m = await (await request.get("/manifest.webmanifest")).json();
  for (const i of m.icons) expect((await request.get(i.src)).status()).toBe(200);
});
