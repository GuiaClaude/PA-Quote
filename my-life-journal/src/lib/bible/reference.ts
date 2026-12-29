import { BOOKS, BOOK_BY_ID } from "./books";
import counts from "./verse-counts.json";

export interface Passage {
  book_id: string;
  chapter: number;
  verse_start: number | null;
  verse_end: number | null;
}

const COUNTS = counts as Record<string, number[]>;
export const verseCount = (book: string, chapter: number) => COUNTS[book]?.[chapter - 1] ?? 0;

const EXTRA: Record<string, string> = {
  gen: "GEN", ex: "EXO", exod: "EXO", lev: "LEV", num: "NUM", deut: "DEU", dt: "DEU", josh: "JOS", judg: "JDG",
  "1sam": "1SA", "2sam": "2SA", "1kgs": "1KI", "2kgs": "2KI", "1chron": "1CH", "2chron": "2CH", "1chr": "1CH", "2chr": "2CH",
  neh: "NEH", esth: "EST", ps: "PSA", psalm: "PSA", pss: "PSA", prov: "PRO", pr: "PRO", eccl: "ECC", eccles: "ECC",
  songofsongs: "SNG", song: "SNG", sos: "SNG", canticles: "SNG", isa: "ISA", jer: "JER", lam: "LAM", ezek: "EZK", dan: "DAN", hos: "HOS",
  obad: "OBA", jon: "JON", mic: "MIC", nah: "NAM", hab: "HAB", zeph: "ZEP", hag: "HAG", zech: "ZEC", mal: "MAL",
  mt: "MAT", matt: "MAT", mk: "MRK", lk: "LUK", jn: "JHN", joh: "JHN", rom: "ROM", "1cor": "1CO", "2cor": "2CO",
  gal: "GAL", eph: "EPH", phil: "PHP", col: "COL", "1thess": "1TH", "2thess": "2TH", "1tim": "1TI", "2tim": "2TI", philem: "PHM", phlm: "PHM",
  heb: "HEB", jas: "JAS", "1pet": "1PE", "2pet": "2PE", "1jn": "1JN", "2jn": "2JN", "3jn": "3JN", rev: "REV", revelations: "REV",
};
const key = (s: string) =>
  s.toLowerCase().replace(/^(iii|third|3rd)\s+/, "3").replace(/^(ii|second|2nd)\s+/, "2").replace(/^(i|first|1st)\s+/, "1").replace(/[^a-z0-9]/g, "");

export function findBook(name: string): string | null {
  const k = key(name);
  if (!k) return null;
  if (EXTRA[k]) return EXTRA[k];
  const exact = BOOKS.find((b) => key(b.name) === k || b.id.toLowerCase() === k);
  if (exact) return exact.id;
  // A prefix counts only when it is long enough and means exactly one book.
  const starts = k.replace(/^\d/, "").length >= 3 ? BOOKS.filter((b) => key(b.name).startsWith(k)) : [];
  return starts.length === 1 ? starts[0].id : null;
}

/** Reads "John 3:16", "1 Cor 13", "Ps 23:1-3", "Jude 5". Returns null unless the passage exists. */
export function parseReference(input: string): Passage | null {
  const m = input.trim().replace(/[–—]/g, "-").match(/^((?:[1-3]|i{1,3}|first|second|third)?\s*[a-z][a-z .]*?)\.?\s*(\d+)?(?:\s*[:.v]\s*(\d+)(?:\s*-\s*(\d+))?)?$/i);
  if (!m) return null;
  const book_id = findBook(m[1]);
  if (!book_id) return null;
  let chapter = m[2] ? Number(m[2]) : 1;
  let start = m[3] ? Number(m[3]) : null;
  if (m[2] && !m[3] && BOOK_BY_ID[book_id].chapters === 1 && chapter > 1) { start = chapter; chapter = 1; }
  const max = verseCount(book_id, chapter);
  if (!max || (start !== null && (start < 1 || start > max))) return null;
  const end = m[4] ? Math.min(Number(m[4]), max) : start;
  if (start !== null && end !== null && end < start) return null;
  return { book_id, chapter, verse_start: start, verse_end: end };
}

export function formatReference(p: { book_id: string | null; chapter: number | null; verse_start?: number | null; verse_end?: number | null }): string {
  if (!p.book_id || !p.chapter) return "";
  const book = BOOK_BY_ID[p.book_id];
  const name = book?.id === "PSA" ? "Psalm" : book?.name ?? p.book_id;
  const v = p.verse_start ? `:${p.verse_start}${p.verse_end && p.verse_end > p.verse_start ? `–${p.verse_end}` : ""}` : "";
  return `${name} ${p.chapter}${v}`;
}
export function passageHref(p: { book_id: string | null; chapter: number | null; verse_start?: number | null }) {
  return p.book_id && p.chapter ? `/bible?b=${p.book_id}&c=${p.chapter}${p.verse_start ? `&v=${p.verse_start}` : ""}` : "/bible";
}
/** Reads ?b=JHN&c=3&v=16&e=18; null unless the passage exists. */
export function passageFrom(q: { get(k: string): string | null }): Passage | null {
  const b = q.get("b") ?? "", c = Number(q.get("c")), max = verseCount(b, c), v = Number(q.get("v")) || null;
  if (!max) return null;
  const start = v && Math.min(v, max);
  return { book_id: b, chapter: c, verse_start: start, verse_end: start && Math.max(start, Math.min(Number(q.get("e")) || start, max)) };
}
