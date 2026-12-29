import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { adjacentChapter, BOOKS, TOTAL_CHAPTERS } from "@/lib/bible/books";
import { formatReference, parseReference, passageFrom, verseCount } from "@/lib/bible/reference";
import { findTopic, parseQuery, searchBook } from "@/lib/bible/search";
import topics from "@/lib/bible/topics";
import { CATALOG } from "@/lib/bible/translations";
import { VERSE_REFS } from "@/lib/content/daily";
import { DEFAULT_PLAN } from "@/lib/content/plan";

const text = (t: string, b: string) => JSON.parse(readFileSync(`public/bible/${t}/${b}.json`, "utf8")) as string[][];
describe("references", () => {
  it.each([["John 3:16", "John 3:16"], ["jn 3.16", "John 3:16"], ["1 Cor 13", "1 Corinthians 13"], ["I John 4:7-8", "1 John 4:7–8"], ["Ps 23", "Psalm 23"], ["Jude 5", "Jude 1:5"], ["song of songs 2:1", "Song of Solomon 2:1"], ["Philippians 4:6–7", "Philippians 4:6–7"], ["Genesis", "Genesis 1"]])("%s", (a, b) => expect(formatReference(parseReference(a)!)).toBe(b));
  it.each(["John 22", "John 3:99", "Hezekiah 1:1", "love", "", "3:16", "John 3:16-2"])("rejects %s", (x) => expect(parseReference(x)).toBeNull());
  it("reads links and stays in range", () => { expect(passageFrom(new URLSearchParams("b=JHN&c=3&v=16&e=99"))).toEqual({ book_id: "JHN", chapter: 3, verse_start: 16, verse_end: 36 }); expect(passageFrom(new URLSearchParams("b=JHN&c=40"))).toBeNull(); });
  it("walks through the whole Bible", () => { let at: { bookId: string; chapter: number } | null = { bookId: "GEN", chapter: 1 }, n = 0; while (at) { n++; at = adjacentChapter(at.bookId, at.chapter, 1); } expect(n).toBe(TOTAL_CHAPTERS); });
});
describe("bundled texts", () => {
  it.each(["bsb", "kjv", "web", "asv"])("%s has every book and chapter", (t) => {
    for (const b of BOOKS) { const book = text(t, b.id); expect(book.length, b.id).toBe(b.chapters); book.forEach((c, i) => { expect(c.length, `${b.id} ${i + 1}`).toBeGreaterThanOrEqual(verseCount(b.id, i + 1) - 3); expect(c.some(Boolean)).toBe(true); }); }
  });
  it("knows John 3:16", () => { expect(text("kjv", "JHN")[2][15]).toMatch(/^For God so loved the world, that he gave his only begotten Son/); expect(text("bsb", "JHN")[2][15]).toMatch(/^For God so loved the world that He gave His one and only Son/); });
  it("never bundles a copyrighted translation", () => { for (const t of CATALOG) if (t.provider === "bundled") expect(t.licence_status).toBe("public_domain"); else { expect(t.enabled).toBe(false); expect(t.licence_status).toBe("licence_required"); } });
});
describe("curated references", () => {
  it("topics exist", () => { for (const t of topics) for (const r of t.refs) expect(parseReference(r), r).not.toBeNull(); });
  it("daily verses exist in the default text", () => { for (const r of VERSE_REFS) { const p = parseReference(r)!; expect(p, r).not.toBeNull(); expect(text("bsb", p.book_id)[p.chapter - 1][p.verse_start! - 1], r).toBeTruthy(); } });
  it("plan has 30 real chapters", () => { expect(DEFAULT_PLAN.days).toHaveLength(30); for (const d of DEFAULT_PLAN.days) expect(verseCount(d.book_id, d.chapter)).toBeGreaterThan(0); expect(DEFAULT_PLAN.days[29]).toMatchObject({ book_id: "MAT", chapter: 28 }); });
});
describe("search", () => {
  const jhn = text("bsb", "JHN");
  it("finds words in any order", () => expect(searchBook("JHN", jhn, parseQuery("world loved God")).map((h) => `${h.chapter}:${h.verse}`)).toContain("3:16"));
  it("finds only the exact phrase when quoted", () => { const h = searchBook("JHN", jhn, parseQuery("“loved the world”")); expect(h.length).toBeGreaterThan(0); for (const x of h) expect(x.text.toLowerCase()).toContain("loved the world"); });
  it("ignores empty searches", () => expect(searchBook("JHN", jhn, parseQuery("  ?! "))).toEqual([]));
  it("finds topics by related words", () => { expect(findTopic("worry")?.name).toBe("Anxiety"); expect(findTopic("zz")).toBeUndefined(); });
});
