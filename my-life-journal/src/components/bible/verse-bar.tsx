"use client";
import { Bookmark, BookmarkCheck, Copy, HandHeart, Heart, NotebookPen, PenLine, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { citation } from "@/lib/bible/client";
import { formatReference, type Passage } from "@/lib/bible/reference";
import type { TranslationView } from "@/lib/bible/translations";
import { create, newId, remove, update, upsert, verseKey } from "@/lib/db/local";
import type { HighlightColor, Local } from "@/lib/db/types";
import { useApp } from "../app";
import { AddMemoryVerse } from "../memory-form";
import { Button, cx, IconButton, LinedText, Modal, useUi } from "../ui";

export const COLORS: { value: HighlightColor; name: string }[] = [
  { value: "sky", name: "Sky" }, { value: "gold", name: "Gold" }, { value: "mint", name: "Mint" }, { value: "rose", name: "Rose" }, { value: "lilac", name: "Lilac" },
];
type Verse = { n: number; text: string };

export function VerseBar({ passage, verses, translation, highlights, bookmarks, onClose, onNote }: {
  passage: Passage; verses: Verse[]; translation: TranslationView; highlights: Map<number, HighlightColor>; bookmarks: Set<number>; onClose: () => void; onNote: () => void;
}) {
  const { db, person } = useApp();
  const { toast } = useUi();
  const [memory, setMemory] = useState(false);
  const uid = person!.id, ns = verses.map((v) => v.n);
  const colors = new Set(ns.map((n) => highlights.get(n)));
  const color = colors.size === 1 ? [...colors][0] : undefined;
  const marked = ns.every((n) => bookmarks.has(n));
  const paint = async (c: HighlightColor | null) => {
    for (const n of ns) {
      const id = await verseKey(uid, "highlight", passage.book_id, passage.chapter, n);
      if (c) await upsert(db, "scripture_highlights", id, { book_id: passage.book_id, chapter: passage.chapter, verse: n, color: c }, { color: c });
      else if (highlights.has(n)) await remove(db, "scripture_highlights", id);
    }
  };
  const mark = async () => {
    for (const n of marked ? ns : [ns[0]]) {
      const id = await verseKey(uid, "bookmark", passage.book_id, passage.chapter, n);
      if (marked) await remove(db, "scripture_bookmarks", id);
      else await upsert(db, "scripture_bookmarks", id, { book_id: passage.book_id, chapter: passage.chapter, verse: n, translation_id: translation.id }, {});
    }
    toast(marked ? "Bookmark removed" : "Bookmarked");
  };
  const copy = async () => {
    if (ns.length > translation.max_copy_verses) {
      toast(translation.max_copy_verses ? `The ${translation.abbreviation} licence allows copying up to ${translation.max_copy_verses} verses at a time.` : `Copying is not permitted by the ${translation.abbreviation} licence.`);
      return;
    }
    try { await navigator.clipboard.writeText(citation(translation, passage, verses.map((v) => v.text).filter(Boolean).join(" "))); toast("Copied with its reference"); }
    catch { toast("Your browser did not allow copying."); }
  };
  const q = `b=${passage.book_id}&c=${passage.chapter}&v=${passage.verse_start}&e=${passage.verse_end}`;
  const act = "flex min-h-14 min-w-[4.4rem] flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 text-xs font-semibold text-navy hover:bg-powder/70 [&_svg]:size-5 [&_svg]:text-blue";
  const A = ({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) => <button type="button" className={act} onClick={onClick}>{icon}{label}</button>;
  const L = ({ icon, label, href }: { icon: ReactNode; label: string; href: string }) => <Link className={act} href={href}>{icon}{label}</Link>;
  return (
    <>
      <div role="region" aria-label={`Actions for ${formatReference(passage)}`} className="rise no-print fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-line bg-white shadow-pop lg:inset-x-auto lg:bottom-6 lg:left-[calc(50%+8rem)] lg:w-[44rem] lg:-translate-x-1/2 lg:rounded-3xl lg:border">
        <div className="flex items-center gap-1 pl-4 pr-1 pt-1">
          <strong className="mr-auto text-navy">{formatReference(passage)}</strong>
          {COLORS.map((c) => (
            <button key={c.value} type="button" aria-label={`${c.name} highlight`} title={c.name} aria-pressed={color === c.value} onClick={() => void paint(color === c.value ? null : c.value)} className="grid size-9 place-items-center">
              <span className={cx("size-6 rounded-full border border-black/10", `hl-${c.value}`, color === c.value && "ring-2 ring-navy ring-offset-2")} /></button>
          ))}
          <IconButton label="Close" onClick={onClose}><X /></IconButton>
        </div>
        <div className="flex overflow-x-auto px-2 pb-2">
          <A icon={marked ? <BookmarkCheck /> : <Bookmark />} label={marked ? "Saved" : "Bookmark"} onClick={() => void mark()} />
          <A icon={<NotebookPen />} label="Note" onClick={onNote} />
          <A icon={<Copy />} label="Copy" onClick={() => void copy()} />
          <A icon={<Heart />} label="Memorize" onClick={() => setMemory(true)} />
          <L icon={<PenLine />} label="Devotional" href={`/journal/entry?type=soap&new=1&${q}`} />
          <L icon={<HandHeart />} label="Pray" href={`/prayer/request?new=1&${q}`} />
          <L icon={<Sparkles />} label="Ask" href={`/companion?${q}`} />
        </div>
      </div>
      <AddMemoryVerse open={memory} onClose={() => setMemory(false)} initial={passage} />
    </>
  );
}

/** Write or change a note on a verse or passage. Saves as you type. */
export function NoteModal({ note, passage, onClose }: { note: Local<"scripture_notes"> | null; passage: Passage | null; onClose: () => void }) {
  return <Modal open={Boolean(note || passage)} onClose={onClose} title={`Note on ${formatReference(note ?? passage ?? { book_id: null, chapter: null })}`}><NoteForm {...{ note, passage, onClose }} /></Modal>;
}
function NoteForm({ note, passage, onClose }: { note: Local<"scripture_notes"> | null; passage: Passage | null; onClose: () => void }) {
  const { db } = useApp();
  const { ask, toast } = useUi();
  const [body, setBody] = useState(note?.body ?? "");
  const id = useRef(note?.id ?? newId());
  const made = useRef(Boolean(note)), latest = useRef(body), stored = useRef(body), gone = useRef(false);
  const chain = useRef(Promise.resolve());
  const save = () => (chain.current = chain.current.then(async () => {
    const text = latest.current;
    if (gone.current || text === stored.current || (!made.current && !text.trim())) return;
    stored.current = text;
    if (made.current) await update(db, "scripture_notes", id.current, { body: text });
    else { made.current = true; await create(db, "scripture_notes", id.current, { book_id: passage!.book_id, chapter: passage!.chapter, verse_start: passage!.verse_start!, verse_end: passage!.verse_end ?? passage!.verse_start!, body: text }); }
  }));
  const saveRef = useRef(save);
  useEffect(() => { saveRef.current = save; });
  useEffect(() => { latest.current = body; const t = setTimeout(() => void saveRef.current(), 500); return () => clearTimeout(t); }, [body]);
  useEffect(() => () => { void saveRef.current(); }, []);
  return (
    <>
      <LinedText label="Study note" lines={7} autoFocus maxLength={50000} value={body} onChange={(e) => setBody(e.target.value)} />
      <div className="mt-4 flex justify-between">
        {note ? <Button variant="ghost" className="text-danger" onClick={async () => {
          if (!(await ask({ title: "Delete this note?", body: "This cannot be undone.", confirm: "Delete", danger: true }))) return;
          gone.current = true; await chain.current; await remove(db, "scripture_notes", id.current); toast("Note deleted"); onClose();
        }}>Delete note</Button> : <span />}
        <Button onClick={() => { void save(); onClose(); }}>Done</Button>
      </div>
    </>
  );
}
