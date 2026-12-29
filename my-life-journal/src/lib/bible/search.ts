import { BOOKS } from "./books";
import topics from "./topics";

export interface Hit { book_id: string; chapter: number; verse: number; text: string }
export type BookText = string[][];

export const normalize = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f’'‘]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

export function parseQuery(q: string) {
  const phrase = q.trim().match(/^["“](.+)["”]$/)?.[1];
  return phrase ? { phrase: normalize(phrase), words: [] } : { phrase: "", words: normalize(q).split(" ").filter(Boolean) };
}

/** Finds verses containing every word (as a word beginning), or the exact phrase if quoted. */
export function searchBook(book_id: string, text: BookText, q: ReturnType<typeof parseQuery>): Hit[] {
  if (!q.phrase && !q.words.length) return [];
  const hits: Hit[] = [];
  text.forEach((ch, c) => ch.forEach((t, v) => {
    const n = ` ${normalize(t)} `;
    if (q.phrase ? n.includes(` ${q.phrase} `) : q.words.every((w) => n.includes(` ${w}`)))
      hits.push({ book_id, chapter: c + 1, verse: v + 1, text: t });
  }));
  return hits;
}
export const sortHits = (hits: Hit[]) => {
  const pos = new Map(BOOKS.map((b, i) => [b.id, i]));
  return hits.sort((a, b) => pos.get(a.book_id)! - pos.get(b.book_id)! || a.chapter - b.chapter || a.verse - b.verse);
};

export function findTopic(q: string) {
  const n = normalize(q);
  return n.length < 3 ? undefined : topics.find((t) => normalize(t.name) === n || t.also.includes(n));
}
