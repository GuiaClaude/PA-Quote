"use client";
import { BookHeart, Plus } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useRows } from "@/components/app";
import { AddMemoryVerse } from "@/components/memory-form";
import { PracticeDays } from "@/components/memory-practice";
import { Button, Chip, Empty, LinkButton, PageHeader } from "@/components/ui";
import { formatReference } from "@/lib/bible/reference";
import { dayOf } from "@/lib/dates";
import { VERSE_CATEGORIES } from "@/lib/prayer";

export default function Memory() {
  const verses = useRows("memory_verses"), rows = useRows("memory_practices") ?? [];
  const [adding, setAdding] = useState(false);
  const [cat, setCat] = useState("");
  const cats = useMemo(() => { const own = new Set(verses?.map((v) => v.category)); return [...VERSE_CATEGORIES.filter((c) => own.has(c)), ...[...own].filter((c) => !VERSE_CATEGORIES.includes(c)).sort()]; }, [verses]);
  const list = (verses ?? []).filter((v) => !cat || v.category === cat).sort((a, b) => Number(Boolean(a.memorized_at)) - Number(Boolean(b.memorized_at)) || b.created_at.localeCompare(a.created_at));
  const today = dayOf();
  const due = list.find((v) => !v.memorized_at && !rows.some((r) => r.verse_id === v.id && r.practiced_on === today));
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Verses I Keep in My Heart" intro="Choose a short passage and return to it through the week. Focus on understanding the words, not only repeating them."><Button onClick={() => setAdding(true)}><Plus className="size-4" />Add a verse</Button></PageHeader>
      {due && <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-powder p-5"><p className="text-lg font-semibold text-navy">Practice {formatReference(due)} today</p><LinkButton href={`/memory/verse?id=${due.id}&review=1`}>Practice now</LinkButton></div>}
      {cats.length > 1 && <div className="mb-4 flex flex-wrap gap-2"><Chip active={!cat} onClick={() => setCat("")}>All</Chip>{cats.map((c) => <Chip key={c} active={cat === c} onClick={() => setCat(cat === c ? "" : c)}>{c}</Chip>)}</div>}
      {verses && !verses.length ? <Empty icon={<BookHeart />} title="Begin with one verse" action={<Button onClick={() => setAdding(true)}>Choose a verse</Button>}>Write it out, say what it means to you, and practice it a little each day.</Empty>
        : <ul className="divide-y divide-line">{list.map((v) => <li key={v.id} className="grid gap-4 py-5 sm:grid-cols-[1fr_19rem] sm:items-center">
          <Link href={`/memory/verse?id=${v.id}`} className="block min-w-0"><span className="text-lg font-bold text-navy hover:underline">{formatReference(v)}</span><span className="ml-2 text-sm text-quiet">{v.category}{v.memorized_at && ", memorized"}</span><span className="mt-1 line-clamp-2 font-serif text-ink">{v.verse_text || "Write out this verse"}</span></Link>
          <PracticeDays verse={v.id} rows={rows} /></li>)}</ul>}
      <AddMemoryVerse open={adding} onClose={() => setAdding(false)} initial={null} />
    </div>
  );
}
