import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { area, draw, saved, signUp, synced } from "./helpers";

test("the 30-day path, from reading to devotional", async ({ page }) => {
  await signUp(page);
  await page.getByRole("button", { name: "Start the plan" }).click();
  await expect(page.getByText("Today’s reading, day 1 of 30")).toBeVisible();
  await page.getByRole("link", { name: "Read now" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "John 1" })).toBeVisible();
  await expect(page.getByText("Day 1 of the plan. Knowing Jesus")).toBeVisible();
  await expect(page.getByText("In the beginning was the Word", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Mark as complete" }).click();
  await page.getByRole("link", { name: "Write a devotional" }).click();
  await expect(page.getByText("Daily Devotional, day 1")).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveValue("Knowing Jesus");
  await area(page, "Observation").click();
  await page.keyboard.type("The Word was with God from the start.");
  await area(page, "Prayer").click();
  await page.keyboard.type("Lord, help me to know You.");
  await saved(page);
  await page.getByRole("button", { name: "Add to My Prayer List" }).click();
  await expect(page.getByRole("link", { name: "On My Prayer List" })).toBeVisible();
  await page.getByRole("button", { name: "Mark as finished" }).click();
  await expect(page.getByRole("button", { name: "Finished. Reopen" })).toBeVisible();
  await page.reload();
  await expect(area(page, "Observation")).toHaveText("The Word was with God from the start.");
  await page.goto("/plan?day=1");
  await expect(page.getByLabel("Passage read")).toBeChecked();
  await expect(page.getByLabel("SOAP entry completed")).toBeChecked();
  await expect(page.getByRole("link", { name: "Open devotional" })).toBeVisible();
  await page.goto("/");
  await expect(page.getByText("Today’s reading, day 2 of 30")).toBeVisible();
  await expect(page.getByRole("link", { name: "Read it again" })).toBeVisible();
  await page.goto("/prayer");
  await expect(page.getByText("Lord, help me to know You.")).toBeVisible();
});

test("typing and handwriting on one page, then a PDF", async ({ page }) => {
  await signUp(page);
  await page.goto("/journal/entry?type=note&new=1");
  await page.getByLabel("Title").fill("Sermon notes");
  await area(page, "Notes").click();
  await page.keyboard.type("Grace is a gift.");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Bold" }).click();
  await page.keyboard.type("Not earned");
  await page.getByRole("button", { name: "Pen", exact: true }).first().click();
  await draw(page, "Notes", 100);
  await draw(page, "Notes", 140);
  await expect(page.locator(".paper svg path")).toHaveCount(2);
  await page.getByRole("button", { name: "Undo stroke" }).click();
  await expect(page.locator(".paper svg path")).toHaveCount(1);
  await page.getByRole("button", { name: "Redo stroke" }).click();
  await saved(page);
  // Straight after writing, before the page was ever reopened.
  await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export this page as PDF" }).click()]);
  await page.reload();
  await expect(area(page, "Notes")).toContainText("Grace is a gift.");
  await expect(area(page, "Notes").locator("strong")).toHaveText("Not earned");
  await expect(page.locator(".paper svg path")).toHaveCount(2);
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export this page as PDF" }).click()]);
  expect(file.suggestedFilename()).toMatch(/sermon-notes\.pdf$/);
  const pdf = readFileSync(await file.path());
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  await page.goto("/journal");
  await page.getByLabel("Search my journal").fill("gift grace");
  await expect(page.getByRole("link", { name: /Sermon notes/ })).toBeVisible();
  await page.getByLabel("Search my journal").fill("nothing like this");
  await expect(page.getByText("Nothing matches that search")).toBeVisible();
});

test("following a prayer to its answer", async ({ page }) => {
  await signUp(page);
  await page.goto("/prayer/request?new=1&b=PHP&c=4&v=6&e=7");
  await page.getByLabel("Title").fill("Work for my brother");
  await page.getByLabel("My request").fill("A steady job close to home.");
  await page.getByLabel("Person (optional)").fill("Daniel");
  await page.getByLabel("Category").selectOption("career");
  await page.getByRole("button", { name: "Add to my list" }).click();
  await expect(page.getByLabel("Title")).toHaveValue("Work for my brother");
  await expect(page.getByRole("link", { name: "Philippians 4:6–7" })).toBeVisible();
  await page.getByLabel("Add an update").fill("He has an interview on Friday.");
  await page.getByRole("button", { name: "Add update" }).click();
  await expect(page.getByText("He has an interview on Friday.")).toBeVisible();
  await page.getByRole("button", { name: "Answered", exact: true }).click();
  await page.getByLabel("What happened").fill("He starts on Monday.");
  await page.getByLabel("My testimony").fill("God heard us.");
  await expect(page.getByRole("status").filter({ hasText: "Saved" }).first()).toBeVisible();
  await page.waitForTimeout(700);
  await page.goto("/prayer?view=answered");
  await expect(page.getByText("He starts on Monday.")).toBeVisible();
  await page.getByRole("button", { name: "Timeline" }).click();
  await expect(page.getByText("Requested")).toBeVisible();
  await expect(page.getByText("Update", { exact: true })).toBeVisible();
  await page.goto("/");
  await expect(page.getByText("Recently answered")).toBeVisible();
});

test("the Bible: moving, translations, marking and comparing", async ({ page }) => {
  await signUp(page);
  await page.goto("/bible");
  await page.getByRole("button", { name: "Old Testament" }).click();
  await page.getByRole("button", { name: /^Psalms/ }).click();
  await page.getByRole("button", { name: "Psalms 119", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Psalm 119" })).toBeVisible();
  // Changing translation keeps the place.
  await page.locator('[data-v="105"]').evaluate((e) => window.scrollBy(0, e.getBoundingClientRect().top - 200));
  await page.getByRole("button", { name: /^Translation/ }).click();
  await expect(page.getByText("New International Version")).toBeVisible();
  await expect(page.getByText("Requires an authorized connection").first()).toBeVisible();
  await page.getByRole("button", { name: /King James Version/ }).click();
  await expect(page.locator('[data-v="105"]')).toContainText("Thy word is a lamp unto my feet");
  await expect.poll(async () => (await page.locator('[data-v="105"]').boundingBox())!.y).toBeGreaterThan(80);
  expect((await page.locator('[data-v="105"]').boundingBox())!.y).toBeLessThan(320);

  const v = page.locator('[data-v="105"]').getByRole("button").first();
  await v.click();
  const bar = page.getByRole("region", { name: "Actions for Psalm 119:105" });
  await bar.getByRole("button", { name: "Gold highlight" }).click();
  await expect(page.locator('[data-v="105"] .hl-gold')).toBeVisible();
  await bar.getByRole("button", { name: "Rose highlight" }).click();
  await expect(page.locator('[data-v="105"] .hl-rose')).toBeVisible();
  await bar.getByRole("button", { name: "Bookmark" }).click();
  await bar.getByRole("button", { name: "Copy" }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/lamp unto my feet[\s\S]*Psalm 119:105 \(KJV\)/);
  await bar.getByRole("button", { name: "Note" }).click();
  await page.getByLabel("Study note").fill("Light for one step at a time.");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByRole("button", { name: "Open note on Psalm 119:105" })).toBeVisible();

  await page.getByRole("button", { name: "Compare translations" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /World English Bible/ }).click();
  await expect(page.locator('[data-v="105"]')).toContainText("Your word is a lamp to my feet");
  await expect(page.locator('[data-v="105"]')).toContainText("Thy word is a lamp unto my feet");
  await page.waitForTimeout(2600); // a chapter counts as read after a moment
  await page.goto("/bible/saved");
  await expect(page.getByText("Thy word is a lamp").first()).toBeVisible();
  await page.getByRole("button", { name: "Notes", exact: true }).click();
  await expect(page.getByText("Light for one step at a time.")).toBeVisible();
  await page.getByRole("button", { name: "History", exact: true }).click();
  await expect(page.getByRole("link", { name: /Psalm 119/ })).toBeVisible();
});

test("searching Scripture by word, phrase, topic and reference", async ({ page }) => {
  await signUp(page);
  await page.goto("/bible");
  const box = page.getByRole("searchbox", { name: "Search the Bible" });
  await box.fill("“the Lord is my shepherd”");
  await box.press("Enter");
  await expect(page.getByRole("link", { name: /Psalm 23:1/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /^1 verse in the BSB$/ })).toBeVisible();
  await page.getByRole("searchbox", { name: "Search the Bible" }).fill("worry");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByRole("heading", { name: "Passages about anxiety" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /verses in the BSB/ })).toBeVisible();
  await page.getByRole("searchbox", { name: "Search the Bible" }).fill("Rom 8:28");
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("link", { name: "Open Romans 8:28" }).click();
  await expect(page.locator('[data-v="28"]')).toBeInViewport();
});

test("memory verses, gratitude and reflections", async ({ page }) => {
  await signUp(page);
  await page.goto("/memory");
  await page.getByRole("button", { name: "Choose a verse" }).click();
  await page.getByLabel("Type a reference").fill("Joshua 1:9");
  await page.getByRole("button", { name: "Use Joshua 1:9" }).click();
  await expect(page.getByLabel("Write out the verse")).toHaveValue(/strong and courageous/);
  await page.getByLabel("Category").fill("Courage");
  await page.getByRole("button", { name: "Add verse" }).click();
  await page.getByRole("link", { name: "Practice now" }).click();
  await page.getByRole("button", { name: "All hidden" }).click();
  await page.getByRole("button", { name: "Hidden word. Show it" }).first().click();
  await page.getByRole("button", { name: "I practiced today" }).click();
  await expect(page.getByRole("checkbox", { name: "Practiced today" })).toBeChecked();
  await page.getByLabel("What this verse means").fill("God goes with me.");
  await expect(page.getByRole("status").filter({ hasText: "Saved" }).first()).toBeVisible();

  await page.goto("/journal/entry?type=gratitude&new=1");
  await page.getByLabel("Thankful for, number 1").fill("Morning light");
  await page.getByLabel("Thankful for, number 3").fill("A kind neighbor");
  await page.getByLabel("Thankful for, number 3").press("Enter");
  await page.getByLabel("Thankful for, number 4").fill("Quiet");
  await saved(page);
  await page.goto("/journal/entry?type=weekly&new=1");
  await area(page, "What did I learn about God’s character?").click();
  await page.keyboard.type("He is patient.");
  await saved(page);
  // The week has one page: starting it again opens the same one.
  await page.goto("/journal/entry?type=weekly&new=1");
  await expect(area(page, "What did I learn about God’s character?")).toHaveText("He is patient.");
  await page.goto("/journal?view=calendar&type=gratitude");
  await expect(page.getByRole("link", { name: /Gratitude/ })).toContainText("Morning light");
  await synced(page);
});
