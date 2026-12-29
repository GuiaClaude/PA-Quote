import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { normalize } from "@/lib/bible/search";
import { formatReference, parseReference, type Passage } from "@/lib/bible/reference";

const cache = new Map<string, string[][]>();
export type OpenText = "bsb" | "kjv";

/** Public-domain text read from the app's own files. Licensed text is never sent to the AI. */
export async function bookText(t: OpenText, book: string): Promise<string[][]> {
  const k = `${t}/${book}`;
  let b = cache.get(k);
  if (!b) {
    b = JSON.parse(await readFile(path.join(process.cwd(), "public", "bible", t, `${book}.json`), "utf8")) as string[][];
    cache.set(k, b);
  }
  return b;
}
export async function passageText(p: Passage, t: OpenText = "bsb"): Promise<string> {
  const ch = (await bookText(t, p.book_id))[p.chapter - 1] ?? [];
  const from = p.verse_start ?? 1, to = p.verse_end ?? (p.verse_start ?? ch.length);
  return ch.slice(from - 1, to).map((v, i) => `[${from + i}] ${v}`).join("\n");
}

export interface QuoteCheck { quote: string; reference: string; ok: boolean }

/**
 * Checks each Scripture quotation (a "> words" block ending in "— reference")
 * against the real text, so an invented or misattributed verse is flagged.
 */
export async function checkQuotes(answer: string): Promise<QuoteCheck[]> {
  const out: QuoteCheck[] = [];
  for (const block of answer.match(/(?:^|\n)((?:>[^\n]*(?:\n|$))+)/g) ?? []) {
    const raw = block.replace(/^\s*>\s?/gm, " ").replace(/\s+/g, " ").trim();
    const m = raw.match(/^(.*?)[\s*_]*[—–-]{1,2}\s*[*_]*([1-3]?\s?[A-Z][A-Za-z ]+\d+(?::\d+(?:\s*[-–]\s*\d+)?)?)[*_]*\s*(?:\(?([A-Z]{3})\)?)?[*_.\s]*$/);
    if (!m) { out.push({ quote: raw, reference: "", ok: false }); continue; }
    const p = parseReference(m[2]);
    const quote = m[1].replace(/^[\s“"*_]+|[\s”"*_]+$/g, "");
    let ok = false;
    if (p) for (const t of ["bsb", "kjv"] as const) {
      const text = normalize((await passageText(p, t)).replace(/\[\d+\]/g, " "));
      const parts = quote.replace(/\[\d+\]/g, " ").split(/\s*(?:\.\.\.|…)\s*/).map(normalize).filter(Boolean);
      if (parts.length && parts.every((x) => text.includes(x))) { ok = true; break; }
    }
    out.push({ quote, reference: p ? formatReference(p) : m[2], ok });
  }
  return out;
}
