import { execFileSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { offlineReady, signUp, synced } from "./helpers";

/** Owners are granted by SQL, as the README describes. */
const makeAdmin = (email: string) => execFileSync("docker", ["exec", "supabase_db_my-life-journal", "psql", "-U", "postgres", "-c", `insert into admin_users (user_id) select id from auth.users where email = '${email}'`]);
const openText = async (p: Page, ab: string) => { await p.getByRole("button", { name: new RegExp(`^${ab} `) }).click(); };

test("ordinary people cannot open the admin area", async ({ page }) => {
  await signUp(page);
  await expect(page.getByRole("link", { name: "Admin" })).toHaveCount(0);
  await page.goto("/admin");
  await expect(page.getByText("Only for the owner")).toBeVisible();
});

test("the owner publishes a reading plan and people follow it", async ({ page }) => {
  makeAdmin(await signUp(page));
  await page.reload();
  await page.getByRole("link", { name: "Admin" }).click();
  await openText(page, "NIV");
  await expect(page.getByText("Set API_BIBLE_KEY on the server first.")).toBeVisible();
  await expect(page.getByRole("switch", { name: "Show in the app" })).toBeDisabled();
  await page.getByRole("button", { name: "Reading plans" }).click();
  await page.getByRole("button", { name: "New reading plan" }).click();
  const title = `Ruth in four days ${Date.now()}`;
  await page.getByLabel("Title").fill(title);
  await page.getByLabel(/One reading per line/).fill("Ruth 1 | Staying\nRuth 9 | Not real");
  await page.getByRole("switch", { name: "Published" }).click();
  await page.getByRole("button", { name: "Save plan" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Day 2" })).toBeVisible();
  await page.getByLabel(/One reading per line/).fill("Ruth 1 | Staying\nRuth 2 | Gleaning\nRuth 3 | Asking\nRuth 4 | Redeemed");
  await page.getByRole("button", { name: "Save plan" }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await page.goto("/plan");
  await page.locator("section").filter({ has: page.getByRole("heading", { name: title }) }).getByRole("button", { name: "Start this plan" }).last().click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  for (const c of [1, 2, 3, 4]) { await page.getByRole("button", { name: new RegExp(`^Day ${c}, `) }).click(); await page.getByLabel("Passage read").check(); }
  await expect(page.getByText("4 of 4 read.", { exact: false })).toBeVisible();
  await page.goto("/");
  await expect(page.getByText("You finished the path")).toBeVisible();
  await page.goto("/admin");
  await page.getByRole("button", { name: "Reading plans" }).click();
  await page.locator("section").filter({ has: page.getByRole("heading", { name: title }) }).getByRole("button", { name: "Edit" }).last().click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("heading", { name: title })).toHaveCount(0);
});

test("the companion says plainly when it is not connected", async ({ page }) => {
  await signUp(page);
  await page.goto("/companion?b=JHN&c=3&v=16&e=16");
  await expect(page.getByText("The owner has not connected the companion yet.", { exact: false })).toBeVisible();
});

test("the companion streams, checks quotations and never touches existing writing", async ({ page }) => {
  await signUp(page);
  await page.route("**/api/companion", (r) => r.request().method() === "GET" ? r.fulfill({ json: { available: true } })
    : r.fulfill({ contentType: "application/x-ndjson", body: [{ type: "lookup", reference: "John 11:35" }, { type: "text", text: "**Biblical text**\n\n> Jesus wept. — John 11:35\n\n" }, { type: "text", text: "<img src=x onerror=alert(1)> He shared their grief." }, { type: "done", quotes: [{ quote: "Jesus wept.", reference: "John 11:35", ok: true }, { quote: "x", reference: "John 3:16", ok: false }] }].map((x) => JSON.stringify(x)).join("\n") + "\n" }));
  await page.goto("/companion");
  await expect(page.getByText("Your journal, prayers and notes are never sent.")).toBeVisible();
  await page.getByRole("button", { name: "I understand, turn it on" }).click();
  await page.getByLabel("Your question").fill("Why did Jesus weep?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("AI-assisted answer")).toBeVisible();
  await expect(page.getByText("John 11:35 matches the Bible text")).toBeVisible();
  await expect(page.getByText("John 3:16 could not be matched", { exact: false })).toBeVisible();
  await expect(page.locator("article img")).toHaveCount(0);
  await page.getByRole("button", { name: "Save as a new note" }).click();
  await expect(page.getByLabel("Title")).toHaveValue("AI study notes: Why did Jesus weep?");
  await expect(page.getByRole("textbox", { name: "Notes", exact: true })).toContainText("AI-assisted study notes");
  await synced(page);
});

test("a reminder shows and opens the right page", async ({ page, context }) => {
  await context.grantPermissions(["notifications"]);
  await signUp(page);
  await offlineReady(page);
  const cdp = await context.newCDPSession(page);
  const found = new Promise<string>((ok) => cdp.on("ServiceWorker.workerRegistrationUpdated", (e) => { if (e.registrations[0]) ok(e.registrations[0].registrationId); }));
  await cdp.send("ServiceWorker.enable");
  const id = await found;
  await cdp.send("ServiceWorker.deliverPushMessage", { origin: "http://localhost:3000", registrationId: id, data: JSON.stringify({ title: "Your quiet time", body: "A few unhurried minutes for prayer.", url: "/prayer" }) });
  await expect.poll(() => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => `${n.title}|${n.data.url}`))).toEqual(["Your quiet time|/prayer"]);
});
