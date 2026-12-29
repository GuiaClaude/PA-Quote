import { expect, test } from "@playwright/test";
import { area, newEmail, PASSWORD, saved, signIn, signUp, synced } from "./helpers";

test("wrong password, sign out, and a journal that stays private", async ({ page }) => {
  const email = await signUp(page, "Ana");
  await page.goto("/journal/entry?type=testimony&new=1");
  await page.getByLabel("Title").fill("Only mine");
  await saved(page);
  await synced(page);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Create my journal" })).toBeVisible();
  expect(await page.evaluate(async () => (await indexedDB.databases()).filter((d) => d.name?.startsWith("mlj-")).length)).toBe(0);
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Password").fill("not-my-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "do not match" })).toBeVisible();
  await signUp(page, "Ben");
  await page.goto("/journal");
  await expect(page.getByText("Your first page is waiting")).toBeVisible();
  await synced(page);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Create my journal" })).toBeVisible();
  await signIn(page, email);
  await page.goto("/journal");
  await expect(page.getByRole("link", { name: /Only mine/ })).toBeVisible();
});

test("password recovery by e-mail", async ({ page, request }) => {
  const email = await signUp(page, "Ruth");
  await synced(page);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Create my journal" })).toBeVisible();
  await page.goto("/forgot");
  await page.getByLabel("E-mail").fill(email);
  await page.getByRole("button", { name: "Send the link" }).click();
  await expect(page.getByRole("heading", { name: "Check your e-mail" })).toBeVisible();
  let link = "";
  await expect.poll(async () => {
    const list = await (await request.get(`http://127.0.0.1:54324/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
    if (!list.messages?.length) return "";
    const m = await (await request.get(`http://127.0.0.1:54324/api/v1/message/${list.messages[0].ID}`)).json();
    return (link = (m.HTML as string).match(/href="([^"]+verify[^"]+)"/)?.[1]?.replace(/&amp;/g, "&") ?? "");
  }, { timeout: 15_000 }).not.toBe("");
  await page.goto(link);
  await expect(page.getByRole("heading", { name: "Choose a new password" })).toBeVisible();
  expect(new URL(page.url()).host).toBe("localhost:3000");
  await page.getByLabel("New password").fill("a-newer-river-43");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Ruth/ })).toBeVisible();
  await synced(page);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Create my journal" })).toBeVisible();
  await signIn(page, email, "a-newer-river-43");
  // The link cannot be used twice.
  await page.goto(link);
  await expect(page.getByRole("heading", { name: "Choose a new password" })).toBeHidden();
});

test("settings, data export and deleting the account", async ({ page }) => {
  const email = await signUp(page, "Lia");
  await page.goto("/profile");
  await page.getByLabel("Name", { exact: true }).fill("Lia Cruz");
  await page.getByLabel("Name", { exact: true }).blur();
  await page.getByLabel("Preferred translation").selectOption("web");
  await expect(page.getByLabel("Preferred translation")).toHaveValue("web");
  await expect(page.getByLabel("Time zone")).toHaveValue("Asia/Manila");
  await page.goto("/bible?b=PSA&c=23");
  await expect(page.locator('[data-v="1"]')).toContainText("Yahweh is my shepherd");
  await page.goto("/journal/entry?type=note&new=1");
  await area(page, "Notes").click();
  await page.keyboard.type("Keep this.");
  await page.getByLabel("Choose files to attach").setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") });
  await expect(page.getByRole("button", { name: "Download photo.png" })).toBeVisible();
  await synced(page);
  const [zip] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export all my data" }).click()]);
  expect(zip.suggestedFilename()).toMatch(/\.zip$/);
  const { unzipSync, strFromU8 } = await import("fflate");
  const { readFileSync } = await import("node:fs");
  const files = unzipSync(new Uint8Array(readFileSync(await zip.path())));
  expect(JSON.parse(strFromU8(files["journal.json"])).data.journal_entries[0].search_text).toContain("Keep this.");
  expect(Object.keys(files).some((f) => f.startsWith("attachments/"))).toBe(true);
  await page.getByRole("button", { name: "Delete my account" }).click();
  const button = page.getByRole("button", { name: "Delete everything" });
  await expect(button).toBeDisabled();
  await page.getByLabel("Type DELETE to confirm").fill("delete");
  await button.click();
  await expect(page.getByRole("link", { name: "Create my journal" })).toBeVisible();
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "do not match" })).toBeVisible();
});

test("a second sign-up with the same address does not reveal or change the first", async ({ page }) => {
  const email = newEmail();
  for (const [i, pw] of [PASSWORD, "someone-else-99"].entries()) {
    await page.goto("/signup");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Password").fill(pw);
    await page.getByRole("button", { name: "Create my journal" }).click();
    if (!i) { await expect(page.getByRole("heading", { name: /Good/ })).toBeVisible(); await synced(page); await page.getByRole("button", { name: "Sign out" }).click(); await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible(); }
    else await expect(page.getByText(/already an account|Check your e-mail/)).toBeVisible();
  }
});
