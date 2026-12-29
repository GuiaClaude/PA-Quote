"use client";
import { useEffect, useState } from "react";
import { api, apiError } from "@/lib/supabase";
import { BOOKS, BOOK_BY_ID } from "./books";
import { formatReference, type Passage } from "./reference";
import { parseQuery, searchBook, sortHits, type BookText, type Hit } from "./search";
import { CATALOG, DEFAULT_TRANSLATION, type TranslationView } from "./translations";

const OFFLINE_CATALOG: TranslationView[] = CATALOG.map((t) => ({
  ...t, available: t.provider === "bundled", unavailable_reason: t.provider === "bundled" ? "" : "licence",
}));

let catalog: Promise<TranslationView[]> | null = null;
/** The owner's translation list; the last known copy when offline. */
export function loadTranslations(fresh = false): Promise<TranslationView[]> {
  if (fresh) catalog = null;
  return (catalog ??= fetch("/api/bible/translations").then(async (r) => {
    if (!r.ok) throw new Error();
    const { translations } = (await r.json()) as { translations: TranslationView[] };
    localStorage.setItem("mlj:translations", JSON.stringify(translations));
    return translations;
  }).catch(() => {
    catalog = null; // try again next time
    try {
      const saved = JSON.parse(localStorage.getItem("mlj:translations") ?? "null") as TranslationView[] | null;
      if (saved?.length) return saved.map((t) => (t.provider === "bundled" ? t : { ...t, available: false, unavailable_reason: "offline" as const }));
    } catch { /* use the shipped list */ }
    return OFFLINE_CATALOG;
  }));
}
export function useTranslations(): TranslationView[] {
  const [list, setList] = useState(OFFLINE_CATALOG);
  useEffect(() => { void loadTranslations().then(setList); }, []);
  return list;
}
export const pickTranslation = (list: TranslationView[], id: string | null | undefined) =>
  list.find((t) => t.id === id && t.available) ?? list.find((t) => t.id === DEFAULT_TRANSLATION && t.available) ?? list.find((t) => t.available) ?? list[0];

const books = new Map<string, Promise<BookText>>();
function bundledBook(t: string, book: string): Promise<BookText> {
  const k = `/bible/${t}/${book}.json`;
  let p = books.get(k);
  if (!p) {
    p = fetch(k).then((r) => { if (!r.ok) throw new Error("This passage could not be loaded. Check your connection and try again."); return r.json() as Promise<BookText>; });
    p.catch(() => books.delete(k));
    books.set(k, p);
  }
  return p;
}
export interface Chapter { verses: string[]; copyright: string }

export async function loadChapter(t: TranslationView, book: string, chapter: number): Promise<Chapter> {
  if (t.provider === "bundled") {
    const verses = (await bundledBook(t.id, book))[chapter - 1];
    if (!verses) throw new Error("That chapter does not exist.");
    return { verses, copyright: t.copyright_notice };
  }
  const r = await api(`/api/bible/chapter?t=${t.id}&b=${book}&c=${chapter}`);
  if (!r.ok) throw new Error(await apiError(r));
  const j = (await r.json()) as { verses: string[]; copyright?: string; fums?: string };
  if (j.fums) reportDisplay(j.fums);
  return { verses: j.verses, copyright: j.copyright || t.copyright_notice };
}
export async function loadPassage(t: TranslationView, p: Passage): Promise<string> {
  const { verses } = await loadChapter(t, p.book_id, p.chapter);
  if (!p.verse_start) return verses.join(" ");
  return verses.slice(p.verse_start - 1, p.verse_end ?? p.verse_start).filter(Boolean).join(" ");
}

export async function searchBible(t: TranslationView, query: string, onPart: (hits: Hit[]) => void, signal: AbortSignal): Promise<Hit[]> {
  if (t.provider !== "bundled") {
    const r = await api(`/api/bible/search?t=${t.id}&q=${encodeURIComponent(query)}`, { signal });
    if (!r.ok) throw new Error(await apiError(r));
    const j = (await r.json()) as { hits: Hit[]; fums?: string };
    if (j.fums) reportDisplay(j.fums);
    return j.hits;
  }
  const q = parseQuery(query);
  const hits: Hit[] = [];
  for (let i = 0; i < BOOKS.length; i += 11) {
    const part = await Promise.all(BOOKS.slice(i, i + 11).map(async (b) => searchBook(b.id, await bundledBook(t.id, b.id), q)));
    if (signal.aborted) return hits;
    hits.push(...part.flat());
    onPart(sortHits([...hits]));
  }
  return sortHits(hits);
}

/** API.Bible asks apps to report when its text is displayed (fair use). Random ids, no personal data. */
function reportDisplay(token: string) {
  const id = (store: Storage, k: string) => { let v = store.getItem(k); if (!v) store.setItem(k, (v = crypto.randomUUID())); return v; };
  new Image().src = `https://fums.api.bible/f3?${new URLSearchParams({ t: token, dId: id(localStorage, "mlj:d"), sId: id(sessionStorage, "mlj:s") })}`;
}

/** Text for copying, always with its reference and, for licensed text, the notice. */
export function citation(t: TranslationView, p: Passage, text: string) {
  const own = t.licence_status === "public_domain" ? "" : `\n${t.copyright_notice}`;
  return `“${text.trim().replace(/^[“"]|[”"]$/g, "")}”\n${formatReference(p)} (${t.abbreviation})${own}`;
}
export const bookName = (id: string) => BOOK_BY_ID[id]?.name ?? id;
