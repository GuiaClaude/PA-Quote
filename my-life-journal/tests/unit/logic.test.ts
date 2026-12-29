import { describe, expect, it } from "vitest";
import { addDays, dayOf, daysBetween, weekStart } from "@/lib/dates";
import { merge3 } from "@/lib/db/merge";
import { TEMPLATES } from "@/lib/content/templates";
import { buildReminder, isDue, localParts } from "@/lib/reminders";
import { checkQuotes } from "@/lib/server/bible-text";
import { parseApiBible, parseEsv, parseNlt } from "@/lib/server/providers";

const prefs = { enabled: true, devotional_time: "07:00", bible_reading: true, prayer: true, memorization: true, weekly_reflection: false, weekly_day: 0, unfinished_entries: false };
const state = { readToday: false, practicedToday: false, hasVerses: true, unfinished: true, reflectedThisWeek: false };
describe("dates", () => {
  it("crosses months, years and clock changes", () => { expect(addDays("2025-12-31", 1)).toBe("2026-01-01"); expect(addDays("2026-03-08", 1)).toBe("2026-03-09"); expect(daysBetween("2026-03-01", "2026-04-01")).toBe(31); });
  it("starts weeks on Sunday", () => expect(weekStart("2026-01-07")).toBe("2026-01-04"));
  it("uses the person's own day", () => expect(dayOf(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05"));
});
describe("reminders", () => {
  const at = (s: string) => new Date(s);
  it("uses each person's time zone", () => { expect(isDue(prefs, at("2026-01-05T23:10:00Z"), "Asia/Manila")).toBe(true); expect(isDue(prefs, at("2026-01-05T07:10:00Z"), "Asia/Manila")).toBe(false); expect(localParts(at("2026-01-05T23:10:00Z"), "Asia/Manila").date).toBe("2026-01-06"); });
  it("respects off, and too late", () => { expect(isDue({ ...prefs, enabled: false }, at("2026-01-05T07:10:00Z"), "UTC")).toBe(false); expect(isDue(prefs, at("2026-01-05T08:01:00Z"), "UTC")).toBe(false); });
  it("says nothing when all is done", () => expect(buildReminder({ ...prefs, prayer: false }, { ...state, readToday: true, practicedToday: true }, 1)).toBeNull());
  it("never blames", () => { for (const p of [prefs, { ...prefs, weekly_reflection: true }, { ...prefs, bible_reading: false, prayer: false, memorization: false, unfinished_entries: true }]) expect(buildReminder(p, state, 0)!.body).not.toMatch(/miss|forgot|behind|streak|lost/i); });
  it("survives an unknown time zone", () => expect(() => localParts(new Date(), "Nowhere/Land")).not.toThrow());
});
describe("companion quotations", () => {
  it("accepts real words", async () => expect(await checkQuotes("Look:\n\n> For God so loved the world that He gave His one and only Son — John 3:16\n\nDone")).toMatchObject([{ reference: "John 3:16", ok: true }]));
  it("accepts an ellipsis and the KJV", async () => expect((await checkQuotes("> “The LORD is my shepherd; … he leadeth me beside the still waters.” — Psalm 23:1-2 (KJV)"))[0].ok).toBe(true));
  it("flags invented words", async () => expect((await checkQuotes("> God helps those who help themselves — Proverbs 3:5"))[0].ok).toBe(false));
  it("flags the wrong reference", async () => expect((await checkQuotes("> Jesus wept. — John 3:16"))[0].ok).toBe(false));
  it("flags quotations without a reference", async () => expect((await checkQuotes("> God is love"))[0].ok).toBe(false));
});
describe("licensed text parsers", () => {
  it("ESV", () => { const v = parseEsv("[1] In the beginning was the Word. [2] He was in the beginning with God."); expect(v.get(1)?.trim()).toMatch(/^In the beginning/); expect(v.get(2)?.trim()).toMatch(/^He was/); });
  it("NLT", () => { const v = parseNlt('<verse_export orig="john_11_35" bk="john" ch="11" vn="35"><p class="body"><span class="vn">35</span>Then Jesus wept.<a class="a-tn">*</a><span class="tn">note</span></p></verse_export>'); expect(v.get(35)?.trim()).toBe("Then Jesus wept."); });
  it("API.Bible", () => { const v = parseApiBible([{ name: "para", type: "tag", attrs: { style: "p" }, items: [{ name: "verse", type: "tag", attrs: { number: "1", style: "v" }, items: [{ type: "text", text: "1" }] }, { type: "text", text: "First words.", attrs: { verseId: "JHN.1.1" } }] }] as never); expect(v.get(1)?.trim()).toBe("First words."); });
});
describe("merging two devices", () => {
  const base = { title: "a", sections: { x: 1, y: 1 } }, early = "2026-01-01T00:00:00Z", late = "2026-01-02T00:00:00Z";
  it("keeps changes to different fields and different writing areas", () => { const m = merge3(base, { title: "b", sections: { x: 2, y: 1 }, client_updated_at: early }, { title: "a", sections: { x: 1, y: 3 }, client_updated_at: late }); expect(m.merged).toMatchObject({ title: "b", sections: { x: 2, y: 3 } }); expect(m.conflicts).toEqual([]); });
  it("prefers the newer version of the same field and reports it", () => { const m = merge3(base, { ...base, title: "old", client_updated_at: early }, { ...base, title: "new", client_updated_at: late }); expect(m.merged.title).toBe("new"); expect(m.conflicts).toContain("title"); });
});
it("each template has unique sections", () => { for (const t of Object.values(TEMPLATES)) expect(new Set(t.sections.map((s) => s.key)).size).toBe(t.sections.length); });
