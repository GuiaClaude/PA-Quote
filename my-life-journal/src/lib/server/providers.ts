import "server-only";
import type { Hit } from "@/lib/bible/search";
import type { Provider, Translation } from "@/lib/bible/translations";
import { parseReference, verseCount } from "@/lib/bible/reference";
import { BOOK_BY_ID } from "@/lib/bible/books";

/**
 * Adapters for licensed Bible text. Each turns one provider's answer into the
 * app's own shape; nothing else in the app knows which provider is used.
 * To add a provider: write an adapter, add it to ADAPTERS and to the
 * `provider` check constraint in the database.
 */
export interface ChapterResult {
  verses: string[];
  copyright?: string;
  /** API.Bible's fair-use token, reported back when the text is shown. */
  fums?: string;
}
interface Adapter {
  env: string;
  chapter(t: Translation, book: string, chapter: number, key: string): Promise<ChapterResult>;
  search(t: Translation, q: string, key: string): Promise<{ hits: Hit[]; fums?: string }>;
}
export class ProviderError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

async function get(url: URL, headers: Record<string, string> = {}): Promise<Response> {
  const r = await fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(10_000) }).catch((e) => {
    throw new ProviderError(502, `Bible provider unreachable: ${(e as Error).name}`);
  });
  if (!r.ok) throw new ProviderError(r.status === 429 ? 429 : 502, `Bible provider answered ${r.status}`);
  return r;
}
const tidy = (s: string) => s.replace(/\s+/g, " ").replace(/\s+([,.;:!?])/g, "$1").trim();
const decode = (s: string) =>
  s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&(nbsp|quot|apos|lt|gt|amp|ldquo|rdquo|lsquo|rsquo|mdash|ndash);/g, (_, e) =>
      ({ nbsp: " ", quot: '"', apos: "'", lt: "<", gt: ">", amp: "&", ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’", mdash: "—", ndash: "–" })[e as string]!);

/** Refuses partial answers: a chapter is shown whole or not at all. */
function complete(book: string, chapter: number, found: Map<number, string>): string[] {
  const n = verseCount(book, chapter);
  const verses = Array.from({ length: Math.max(n, ...found.keys()) }, (_, i) => tidy(found.get(i + 1) ?? ""));
  if (verses.filter(Boolean).length < n * 0.8) throw new ProviderError(502, "The provider returned an incomplete chapter");
  return verses;
}

type Node = { type?: string; name?: string; text?: string; attrs?: { verseId?: string; style?: string }; items?: Node[] };
export function parseApiBible(content: Node[]): Map<number, string> {
  const out = new Map<number, string>();
  const walk = (n: Node) => {
    if (n.name === "note" || n.name === "verse") return; // footnotes, verse numbers
    if (n.type === "text" && n.attrs?.verseId && n.text) {
      const v = Number(n.attrs.verseId.split(".")[2]);
      if (v) out.set(v, (out.get(v) ?? "") + n.text);
    }
    n.items?.forEach(walk);
    if (n.name === "para") for (const [k, t] of out) if (!t.endsWith(" ")) out.set(k, t + " ");
  };
  content.forEach(walk);
  return out;
}
export function parseEsv(passage: string): Map<number, string> {
  const out = new Map<number, string>();
  const parts = passage.split(/\[(\d+)\]/);
  for (let i = 1; i < parts.length; i += 2) out.set(Number(parts[i]), parts[i + 1]);
  return out;
}
export function parseNlt(html: string): Map<number, string> {
  const out = new Map<number, string>();
  for (const m of html.matchAll(/<verse_export\b[^>]*\bvn="(\d+)"[^>]*>([\s\S]*?)<\/verse_export>/g)) {
    const text = m[2]
      .replace(/<span class="tn">[\s\S]*?<\/span>(?=[^<]*(<|$))/g, "")
      .replace(/<a class="a-tn">[\s\S]*?<\/a>/g, "")
      .replace(/<span class="vn">[\s\S]*?<\/span>/g, "")
      .replace(/<(h\d|p class="(?:subhead|chapter-number|psa-title)[^"]*")[^>]*>[\s\S]*?<\/(?:h\d|p)>/g, "")
      .replace(/<\/p>|<br\s*\/?>/g, " ").replace(/<[^>]+>/g, "");
    out.set(Number(m[1]), decode(text));
  }
  return out;
}

const ADAPTERS: Record<Exclude<Provider, "bundled">, Adapter> = {
  api_bible: {
    env: "API_BIBLE_KEY",
    async chapter(t, book, chapter, key) {
      const u = new URL(`${process.env.API_BIBLE_BASE_URL ?? "https://rest.api.bible/v1"}/bibles/${encodeURIComponent(t.provider_ref)}/chapters/${book}.${chapter}`);
      u.search = new URLSearchParams({
        "content-type": "json", "include-notes": "false", "include-titles": "false", "include-chapter-numbers": "false",
        "include-verse-numbers": "false", "include-verse-spans": "false", "fums-version": "3",
      }).toString();
      const j = (await (await get(u, { "api-key": key })).json()) as { data: { content: Node[]; copyright?: string }; meta?: { fumsToken?: string } };
      return { verses: complete(book, chapter, parseApiBible(j.data.content)), copyright: j.data.copyright?.trim(), fums: j.meta?.fumsToken };
    },
    async search(t, q, key) {
      const u = new URL(`${process.env.API_BIBLE_BASE_URL ?? "https://rest.api.bible/v1"}/bibles/${encodeURIComponent(t.provider_ref)}/search`);
      u.search = new URLSearchParams({ query: q, limit: "50", sort: "canonical", "fums-version": "3" }).toString();
      const j = (await (await get(u, { "api-key": key })).json()) as { data: { verses?: { id: string; text: string }[] }; meta?: { fumsToken?: string } };
      const hits = (j.data.verses ?? []).flatMap((v) => {
        const [book_id, c, n] = v.id.split(".");
        return BOOK_BY_ID[book_id] ? [{ book_id, chapter: Number(c), verse: Number(n), text: tidy(decode(v.text.replace(/<[^>]+>/g, ""))) }] : [];
      });
      return { hits, fums: j.meta?.fumsToken };
    },
  },
  esv: {
    env: "ESV_API_KEY",
    async chapter(_t, book, chapter, key) {
      const u = new URL("https://api.esv.org/v3/passage/text/");
      u.search = new URLSearchParams({
        q: `${BOOK_BY_ID[book].name} ${chapter}`, "include-passage-references": "false", "include-headings": "false", "include-footnotes": "false",
        "include-verse-numbers": "true", "include-short-copyright": "false", "include-copyright": "false", "include-selahs": "true",
        "indent-poetry": "false", "indent-paragraphs": "0",
      }).toString();
      const j = (await (await get(u, { Authorization: `Token ${key}` })).json()) as { passages: string[] };
      return { verses: complete(book, chapter, parseEsv(j.passages[0] ?? "")) };
    },
    async search(_t, q, key) {
      const u = new URL("https://api.esv.org/v3/passage/search/");
      u.search = new URLSearchParams({ q, "page-size": "50" }).toString();
      const j = (await (await get(u, { Authorization: `Token ${key}` })).json()) as { results: { reference: string; content: string }[] };
      return { hits: j.results.flatMap((r) => {
        const p = parseReference(r.reference);
        return p?.verse_start ? [{ book_id: p.book_id, chapter: p.chapter, verse: p.verse_start, text: tidy(r.content) }] : [];
      }) };
    },
  },
  nlt: {
    env: "NLT_API_KEY",
    async chapter(_t, book, chapter, key) {
      const u = new URL("https://api.nlt.to/api/passages");
      u.search = new URLSearchParams({ ref: `${BOOK_BY_ID[book].name}.${chapter}`, version: "NLT", key }).toString();
      return { verses: complete(book, chapter, parseNlt(await (await get(u)).text())) };
    },
    async search() {
      throw new ProviderError(501, "Search is not connected for this translation yet. Search another translation; results open in this one.");
    },
  },
};

export const providerKey = (p: Provider) => (p === "bundled" ? undefined : process.env[ADAPTERS[p].env]);
export const adapterFor = (t: Translation) => (t.provider === "bundled" ? null : ADAPTERS[t.provider]);
/** Which integrations have a key. Names only, never values. */
export const providerStatus = () => Object.fromEntries(Object.entries(ADAPTERS).map(([k, a]) => [k, { env: a.env, configured: Boolean(process.env[a.env]) }]));
