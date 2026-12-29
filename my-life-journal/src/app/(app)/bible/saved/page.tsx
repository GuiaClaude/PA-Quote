"use client";
import { ArrowLeft, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useApp, useRows } from "@/components/app";
import { COLORS, NoteModal } from "@/components/bible/verse-bar";
import { PassageQuote } from "@/components/passage";
import { Card, Chip, cx, Empty, IconButton, PageHeader, Progress, Segmented, useUi } from "@/components/ui";
import { BOOKS, TOTAL_CHAPTERS } from "@/lib/bible/books";
import { formatReference, passageHref } from "@/lib/bible/reference";
import { mediumDate, dayOf } from "@/lib/dates";
import { remove } from "@/lib/db/local";
import type { HighlightColor, Local } from "@/lib/db/types";

type Tab = "notes" | "highlights" | "bookmarks" | "history" | "progress";
const place = new Map(BOOKS.map((b, i) => [b.id, i]));
export default function Saved() {
  const { db } = useApp();
  const { toast } = useUi();
  const [tab, setTab] = useState<Tab>("highlights");
  const [color, setColor] = useState<HighlightColor | "">("");
  const [note, setNote] = useState<Local<"scripture_notes"> | null>(null);
  // Shown in the translation last used for reading.
  const [t, setT] = useState<string | null>(null);
  useEffect(() => setT(localStorage.getItem("mlj:reading-translation")), []);
  const hl = useRows("scripture_highlights"), bm = useRows("scripture_bookmarks"), notes = useRows("scripture_notes"), read = useRows("reading_progress");
  const order = (a: { book_id: string; chapter: number; verse?: number; verse_start?: number }, b: typeof a) => place.get(a.book_id)! - place.get(b.book_id)! || a.chapter - b.chapter || (a.verse ?? a.verse_start ?? 0) - (b.verse ?? b.verse_start ?? 0);
  const done = read?.filter((r) => r.completed_at) ?? [];
  const finished = BOOKS.filter((b) => done.filter((d) => d.book_id === b.id).length === b.chapters);
  const item = (key: string, body: ReactNode, onRemove: () => Promise<void>, what: string) => <li key={key} className="flex items-start gap-2 py-4"><div className="min-w-0 flex-1">{body}</div><IconButton label={`Remove ${what}`} onClick={async () => { await onRemove(); toast("Removed"); }}><Trash2 /></IconButton></li>;
  const shown = hl?.filter((h) => !color || h.color === color).sort(order) ?? [];
  const history = read?.filter((r) => r.last_read_at).sort((a, b) => b.last_read_at.localeCompare(a.last_read_at)).slice(0, 100) ?? [];
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Saved and history" back={<Link href="/bible" className="mb-2 inline-flex min-h-11 items-center gap-1.5 font-semibold text-blue"><ArrowLeft className="size-4" />Bible</Link>} />
      <Segmented<Tab> label="Show" value={tab} onChange={setTab} options={[{ value: "highlights", label: "Highlights" }, { value: "bookmarks", label: "Bookmarks" }, { value: "notes", label: "Notes" }, { value: "history", label: "History" }, { value: "progress", label: "Progress" }]} />
      <div className="mt-5">
        {tab === "highlights" && <>
          <div className="mb-2 flex flex-wrap gap-2"><Chip active={!color} onClick={() => setColor("")}>All</Chip>{COLORS.map((c) => <Chip key={c.value} active={color === c.value} onClick={() => setColor(c.value)}><span className={cx("mr-2 inline-block size-3 rounded-full border border-black/15", `hl-${c.value}`)} />{c.name}</Chip>)}</div>
          {shown.length ? <ul className="divide-y divide-line">{shown.map((h) => item(h.id, <div className={cx("rounded-2xl p-4", `hl-${h.color}`)}><PassageQuote translationId={t} passage={{ ...h, verse_start: h.verse, verse_end: h.verse }} /></div>, () => remove(db, "scripture_highlights", h.id), `highlight on ${formatReference({ ...h, verse_start: h.verse })}`))}</ul>
            : <Empty title="No highlights here">Tap a verse while reading and choose a color.</Empty>}</>}
        {tab === "bookmarks" && (bm?.length ? <ul className="divide-y divide-line">{[...bm].sort(order).map((b) => item(b.id, <PassageQuote translationId={t} passage={{ ...b, verse_start: b.verse, verse_end: b.verse }} />, () => remove(db, "scripture_bookmarks", b.id), `bookmark on ${formatReference({ ...b, verse_start: b.verse })}`))}</ul> : <Empty title="No bookmarks yet">Tap a verse while reading, then Bookmark, to find it again quickly.</Empty>)}
        {tab === "notes" && (notes?.length ? <ul className="space-y-4">{[...notes].sort(order).map((n) => <li key={n.id}><Card><PassageQuote translationId={t} passage={n} clamp /><button type="button" onClick={() => setNote(n)} aria-label={`Edit note on ${formatReference(n)}`} className="mt-4 block w-full whitespace-pre-wrap border-t border-line pt-3 text-left text-ink">{n.body}</button></Card></li>)}</ul> : <Empty title="No verse notes yet">Tap a verse while reading, then Note, to write beside it.</Empty>)}
        {tab === "history" && (history.length ? <ul className="divide-y divide-line">{history.map((r) => <li key={r.id}><Link href={passageHref({ ...r, verse_start: r.last_verse > 1 ? r.last_verse : null })} className="flex min-h-12 items-center justify-between py-2"><span className="font-semibold text-navy">{formatReference(r)}</span><span className="text-sm text-quiet">{mediumDate(dayOf(new Date(r.last_read_at)))}</span></Link></li>)}</ul> : <Empty title="Nothing read yet">Chapters you open will be listed here.</Empty>)}
        {tab === "progress" && <>
          <Card><p className="text-lg font-bold text-navy">{done.length} of {TOTAL_CHAPTERS.toLocaleString()} chapters</p><p className="mb-3 text-quiet">{finished.length} of 66 books completed</p><Progress value={done.length} max={TOTAL_CHAPTERS} label="Whole Bible" /></Card>
          <ul className="mt-5 grid gap-x-8 gap-y-3 sm:grid-cols-2">{BOOKS.map((b) => { const n = done.filter((d) => d.book_id === b.id).length; return <li key={b.id}><Link href={passageHref({ book_id: b.id, chapter: 1 })} className="flex justify-between py-1 text-sm"><span className="font-semibold text-navy">{b.name}</span><span className="text-quiet">{n} of {b.chapters}</span></Link><Progress value={n} max={b.chapters} label={b.name} /></li>; })}</ul></>}
      </div>
      <NoteModal note={note} passage={null} onClose={() => setNote(null)} />
    </div>
  );
}
