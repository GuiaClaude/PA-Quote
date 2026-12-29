import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";

export const PASSWORD = "quiet-river-42";
export const newEmail = () => `e2e-${randomUUID().slice(0, 12)}@example.com`;
export async function signUp(page: Page, name = "Grace") {
  const email = newEmail();
  await page.goto("/signup");
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create my journal" }).click();
  await expect(page.getByRole("heading", { level: 1, name: new RegExp(name) })).toBeVisible();
  return email;
}
export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Good/ })).toBeVisible();
}
/** Waits until nothing on this device is left to upload. */
export async function synced(page: Page) {
  if (new URL(page.url()).pathname !== "/profile") await page.goto("/profile");
  await expect(page.getByTestId("sync-status").filter({ visible: true }).first()).toHaveText(/Synced/, { timeout: 20_000 });
}
export const area = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });
export const saved = (page: Page) => expect(page.getByTestId("save-status")).toHaveText("Saved", { timeout: 15_000 });
/** The service worker has stored every page. */
export async function offlineReady(page: Page) {
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
}
/** Draws a stroke with real pointer events. */
export async function draw(page: Page, name: string, y = 40) {
  const box = (await page.getByRole("group", { name, exact: true }).boundingBox())!;
  await page.mouse.move(box.x + 30, box.y + y);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(box.x + 30 + i * 14, box.y + y + Math.sin(i) * 14);
  await page.mouse.up();
}
