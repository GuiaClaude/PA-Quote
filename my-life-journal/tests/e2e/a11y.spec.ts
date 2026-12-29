import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { area, saved, signUp } from "./helpers";

const PAGES = ["/", "/bible", "/bible?b=JHN&c=3", "/bible/search?q=peace", "/bible/saved", "/journal", "/plan", "/prayer", "/prayer/request?new=1", "/memory", "/companion", "/profile", "/licences", "/privacy"];
test("every page passes automated accessibility checks and fits the screen", async ({ page }) => {
  const check = async (name: string) => {
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect.soft(r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`), name).toEqual([]);
    expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${name} scrolls sideways`).toBeLessThanOrEqual(0);
  };
  await page.goto("/"); await expect(page.getByRole("link", { name: "Create my journal" })).toBeVisible(); await check("welcome");
  await page.goto("/signup"); await check("signup");
  await signUp(page);
  await page.getByRole("button", { name: "Start the plan" }).click();
  await page.goto("/journal/entry?type=soap&new=1&b=JHN&c=1");
  await area(page, "Observation").click(); await page.keyboard.type("Light."); await saved(page); await check("entry");
  await page.getByRole("button", { name: "Pen", exact: true }).first().click(); await check("entry, pen");
  for (const p of PAGES) { await page.goto(p); await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible(); await page.waitForTimeout(400); await check(p); }
});
