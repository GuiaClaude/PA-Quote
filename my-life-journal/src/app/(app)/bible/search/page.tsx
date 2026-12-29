"use client";
import { Search } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useProfile } from "@/components/app";
import { PassageQuote } from "@/components/passage";
import { Button, Chip, cx, Empty, PageHeader, Select } from "@/components/ui";
import { BOOK_BY_ID } from "@/lib/bible/books";
import { pickTranslation, searchBible, useTranslations } from "@/lib/bible/client";
import { formatReference, parseReference, passageHref } from "@/lib/bible/reference";
import { findTopic, normalize, parseQuery, type Hit } from "@/lib/bible/search";
import topics from "@/lib/bible/topics";

const PAGE = 50;
function Results() {
  const params = useSearchParams();
  const router = useRouter();
  const q = params.get("q") ?? "";
  const [text, setText] = useState(q);
  useEffect(() => setText(q), [q]);
  const list = useTranslations();
  const [profile] = useProfile();
  const [saved, setSaved] = useState<string | null>(null);
  useEffect(() => setSaved(localStorage.getItem("mlj:reading-translation")), []);
  const t = pickTranslation(list, params.get("t") ?? saved ?? profile.preferred_translation);
  const [st, setSt] = useState<{ key: string; hits: Hit[]; done: boolean; error: string }>({ key: "", hits: [], done: true, error: "" });
  const [where, setWhere] = useState<"" | "OT" | "NT">("");
  const [n, setN] = useState(PAGE);
  const ref = parseReference(q), topic = findTopic(q), key = `${t.id}|${q}`;
  useEffect(() => {
    setN(PAGE); setWhere("");
    if (!q.trim()) return;
    const stop = new AbortController();
    setSt({ key, hits: [], done: false, error: "" });
    searchBible(t, q, (hits) => !stop.signal.aborted && setSt({ key, hits, done: false, error: "" }), stop.signal).then(
      (hits) => !stop.signal.aborted && setSt({ key, hits, done: true, error: "" }),
      (e: Error) => !stop.signal.aborted && setSt({ key, hits: [], done: true, error: navigator.onLine ? e.message : "Searching this translation needs an internet connection." }));
    return () => stop.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const words = useMemo(() => { const p = parseQuery(q); return p.phrase ? p.phrase.split(" ") : p.words; }, [q]);
  const hits = st.hits.filter((h) => !where || BOOK_BY_ID[h.book_id].testament === where);
  const go = (s: string, tr = params.get("t")) => router.replace(`/bible/search?q=${encodeURIComponent(s)}${tr ? `&t=${tr}` : ""}`);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Search the Bible" />
      <form role="search" className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); if (text.trim()) go(text.trim()); }}>
        <div className="flex min-w-64 flex-1 gap-2">
          <input aria-label="Search the Bible" type="search" enterKeyHint="search" autoFocus={!q} value={text} onChange={(e) => setText(e.target.value)} placeholder="A word, a topic, or John 3:16" className="min-h-12 min-w-0 flex-1 rounded-full border border-silver bg-white px-5" />
          <Button type="submit" className="min-h-12"><Search className="size-4" /><span className="max-sm:sr-only">Search</span></Button>
        </div>
        <div className="w-28"><Select label="Translation" value={t.id} onChange={(e) => go(q, e.target.value)}>{list.filter((x) => x.available).map((x) => <option key={x.id} value={x.id}>{x.abbreviation}</option>)}</Select></div>
      </form>
      <p className="mt-2 text-sm text-quiet">Put words in quotation marks to find an exact phrase.</p>

      {!q && <section className="mt-8"><h2 className="text-xl">Browse by topic</h2><div className="mt-3 flex flex-wrap gap-2">{topics.map((x) => <Chip key={x.name} onClick={() => go(x.name)}>{x.name}</Chip>)}</div></section>}
      {ref && <section className="mt-8 rounded-3xl bg-powder/70 p-5"><h2 className="mb-2 text-lg"><Link href={passageHref(ref)} className="underline">Open {formatReference(ref)}</Link></h2><PassageQuote passage={ref} translationId={t.id} clamp /></section>}
      {topic && <section className="mt-8"><h2 className="text-xl">Passages about {topic.name.toLowerCase()}</h2>
        <ul className="mt-3 space-y-5 rounded-3xl bg-powder/70 p-5">{topic.refs.map((r) => <li key={r}><PassageQuote passage={parseReference(r)!} translationId={t.id} clamp /></li>)}</ul></section>}

      {q && <section className="mt-8" aria-busy={!st.done}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl" aria-live="polite">{st.error ? "Search did not finish" : st.done ? `${st.hits.length.toLocaleString()} ${st.hits.length === 1 ? "verse" : "verses"} in the ${t.abbreviation}` : "Searching…"}</h2>
          {st.hits.length > 0 && <div className="flex gap-2">{([["", "All"], ["OT", "Old Testament"], ["NT", "New Testament"]] as const).map(([v, l]) => <Chip key={v} active={where === v} onClick={() => { setWhere(v); setN(PAGE); }}>{l}</Chip>)}</div>}
        </div>
        {st.error && <p className="mt-3 text-danger">{st.error}</p>}
        {st.done && !st.error && !st.hits.length && !ref && !topic && <div className="mt-4"><Empty title="No verses found">Try fewer words, another spelling, or a different translation.</Empty></div>}
        <ul className="mt-3 divide-y divide-line">{hits.slice(0, n).map((h) => <li key={`${h.book_id}.${h.chapter}.${h.verse}`}><Link href={passageHref({ ...h, verse_start: h.verse })} className="block rounded-xl py-3.5 hover:bg-white sm:px-3">
          <span className="font-semibold text-blue">{formatReference({ ...h, verse_start: h.verse })}</span><span className="mt-0.5 block font-serif text-[1.05rem] leading-7 text-navy"><Marked text={h.text} words={words} /></span></Link></li>)}</ul>
        {hits.length > n && <div className="mt-4 text-center"><Button variant="outline" onClick={() => setN(n + PAGE)}>Show more</Button></div>}
        {st.hits.length > 0 && <p className="mt-6 text-sm text-quiet">{t.copyright_notice}</p>}
      </section>}
    </div>
  );
}
function Marked({ text, words }: { text: string; words: string[] }) {
  return <>{text.split(/(\s+|—)/).map((w, i) => { const x = normalize(w); return x && words.some((q) => x.split(" ").some((p) => p.startsWith(q))) ? <mark key={i} className={cx("rounded bg-[#fcedb8] text-navy")}>{w}</mark> : w; })}</>;
}
export default function Page() { return <Suspense><Results /></Suspense>; }
