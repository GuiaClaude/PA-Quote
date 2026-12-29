"use client";
import { Bookmark, Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useRows } from "@/components/app";
import { BookBrowser } from "@/components/bible/pickers";
import { Reader } from "@/components/bible/reader";
import { Button, Card, LinkButton, PageHeader, Progress } from "@/components/ui";
import { BOOK_BY_ID, TOTAL_CHAPTERS } from "@/lib/bible/books";
import { formatReference, passageHref, verseCount } from "@/lib/bible/reference";

function Bible() {
  const q = useSearchParams();
  const b = q.get("b") ?? "", c = Number(q.get("c") ?? 1), v = Number(q.get("v")) || null;
  if (b in BOOK_BY_ID && Number.isInteger(c) && verseCount(b, c)) return <Reader key={`${b}.${c}`} book={b} chapter={c} verse={v} planId={q.get("plan")} planDay={Number(q.get("day")) || null} />;
  return <Library />;
}
function Library() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const rows = useRows("reading_progress");
  const last = rows?.filter((r) => r.last_read_at).sort((a, x) => x.last_read_at.localeCompare(a.last_read_at))[0];
  const done = rows?.filter((r) => r.completed_at).length ?? 0;
  return (
    <>
      <PageHeader title="Bible"><LinkButton variant="outline" href="/bible/saved"><Bookmark className="size-4" />Saved and history</LinkButton></PageHeader>
      <form role="search" className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (q.trim()) router.push(`/bible/search?q=${encodeURIComponent(q.trim())}`); }}>
        <input aria-label="Search the Bible" type="search" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="A word, a topic, or John 3:16" className="min-h-12 min-w-0 flex-1 rounded-full border border-silver bg-white px-5" />
        <Button type="submit" className="min-h-12"><Search className="size-4" /><span className="max-sm:sr-only">Search</span></Button>
      </form>
      {last && <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-powder p-5 sm:px-7">
        <div className="min-w-0"><p className="text-sm font-semibold text-blue">You were reading</p><p className="text-2xl font-bold text-navy">{formatReference(last)}</p></div>
        <LinkButton href={passageHref({ book_id: last.book_id, chapter: last.chapter, verse_start: last.last_verse > 1 ? last.last_verse : null })}>Continue reading</LinkButton>
        <div className="w-full"><Progress value={done} max={TOTAL_CHAPTERS} label="Bible chapters read" /><p className="mt-1.5 text-sm text-[#3d5a70]">{done} of {TOTAL_CHAPTERS.toLocaleString()} chapters read</p></div>
      </div>}
      <Card className="mt-6"><BookBrowser onPick={(b, c) => router.push(`/bible?b=${b}&c=${c}`)} /></Card>
    </>
  );
}
export default function Page() { return <Suspense><Bible /></Suspense>; }
