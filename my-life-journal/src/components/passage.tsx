"use client";
import { BookOpen } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { BOOKS } from "@/lib/bible/books";
import { loadPassage, pickTranslation, useTranslations } from "@/lib/bible/client";
import { formatReference, parseReference, passageHref, verseCount, type Passage } from "@/lib/bible/reference";
import type { PassageFields } from "@/lib/db/types";
import { useProfile } from "./app";
import { Button, Input, Modal, Select } from "./ui";

export const toPassage = (f: Partial<PassageFields> | null | undefined): Passage | null =>
  f?.book_id && f.chapter ? { book_id: f.book_id, chapter: f.chapter, verse_start: f.verse_start ?? null, verse_end: f.verse_end ?? null } : null;
export const NO_PASSAGE: PassageFields = { book_id: null, chapter: null, verse_start: null, verse_end: null, translation_id: null };

/** Loads a passage in the chosen (or preferred) translation. */
export function usePassageText(p: Passage | null, translationId?: string | null) {
  const list = useTranslations();
  const [profile] = useProfile();
  const t = pickTranslation(list, translationId ?? profile.preferred_translation);
  const [st, setSt] = useState<{ key: string; text: string; error: string }>({ key: "", text: "", error: "" });
  const key = p ? `${t.id}:${p.book_id}.${p.chapter}.${p.verse_start}.${p.verse_end}` : "";
  useEffect(() => {
    if (!p) return;
    let live = true;
    loadPassage(t, p).then((text) => live && setSt({ key, text, error: "" }), (e: Error) => live && setSt({ key, text: "", error: e.message }));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { ...(st.key === key ? st : { text: "", error: "" }), translation: t };
}

export function PassageQuote({ passage, translationId, clamp }: { passage: Passage; translationId?: string | null; clamp?: boolean }) {
  const { text, error, translation } = usePassageText(passage, translationId);
  return (
    <figure>
      <blockquote className={`font-serif text-[1.08rem] leading-8 text-navy ${clamp ? "line-clamp-4" : ""}`}>{error ? <span className="font-sans text-base text-quiet">{error}</span> : text || " "}</blockquote>
      <figcaption className="mt-2 text-sm font-semibold text-blue">
        <Link href={passageHref(passage)} className="hover:underline">{formatReference(passage)}</Link> <span className="font-normal text-quiet">{translation.abbreviation}</span>
      </figcaption>
    </figure>
  );
}

/** Choose a passage by typing a reference or from lists. */
export function PassagePicker({ open, onClose, value, onPick, title = "Choose a passage", verseRequired }: {
  open: boolean; onClose: () => void; value: Passage | null; onPick: (p: Passage | null) => void; title?: string; verseRequired?: boolean;
}) {
  return <Modal open={open} onClose={onClose} title={title}><PickerForm {...{ value, onPick, onClose, verseRequired }} /></Modal>;
}
function PickerForm({ value, onPick, onClose, verseRequired }: { value: Passage | null; onPick: (p: Passage | null) => void; onClose: () => void; verseRequired?: boolean }) {
  const [text, setText] = useState(value ? formatReference(value).replace("–", "-") : "");
  const [p, setP] = useState<Passage>(value ?? { book_id: "JHN", chapter: 3, verse_start: verseRequired ? 16 : null, verse_end: verseRequired ? 16 : null });
  const typed = text.trim() ? parseReference(text) : null;
  const bad = Boolean(text.trim()) && !typed;
  const set = (n: Partial<Passage>) => { const next = { ...p, ...n }; setP(next); setText(formatReference(next).replace("–", "-")); };
  const chosen = typed ?? p;
  const missing = verseRequired && !chosen.verse_start;
  const book = BOOKS.find((b) => b.id === p.book_id)!;
  const n = verseCount(p.book_id, p.chapter);
  return (
    <form onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); if (bad || missing) return; onPick(chosen); onClose(); }} className="space-y-4">
      <Input label="Type a reference" value={text} placeholder="John 3:16-18" autoFocus autoComplete="off"
        onChange={(e) => { setText(e.target.value); const q = parseReference(e.target.value); if (q) setP(q); }}
        error={bad ? "That reference was not found. Try “Psalm 23” or “John 3:16-18”." : undefined}
        hint={missing ? "Please include a verse, for example John 3:16." : "Or choose from the lists below."} />
      <Select label="Book" value={p.book_id} onChange={(e) => set({ book_id: e.target.value, chapter: 1, verse_start: verseRequired ? 1 : null, verse_end: verseRequired ? 1 : null })}>
        {(["OT", "NT"] as const).map((t) => <optgroup key={t} label={t === "OT" ? "Old Testament" : "New Testament"}>{BOOKS.filter((b) => b.testament === t).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</optgroup>)}
      </Select>
      <div className="grid grid-cols-3 gap-3">
        <Select label="Chapter" value={p.chapter} onChange={(e) => set({ chapter: +e.target.value, verse_start: verseRequired ? 1 : null, verse_end: verseRequired ? 1 : null })}>
          {Array.from({ length: book.chapters }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
        </Select>
        <Select label="From verse" value={p.verse_start ?? ""} onChange={(e) => { const v = e.target.value ? +e.target.value : null; set({ verse_start: v, verse_end: v }); }}>
          {!verseRequired && <option value="">All</option>}{Array.from({ length: n }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
        </Select>
        <Select label="To verse" value={p.verse_end ?? ""} disabled={!p.verse_start} onChange={(e) => set({ verse_end: +e.target.value })}>
          {!p.verse_start && <option value="">All</option>}
          {p.verse_start && Array.from({ length: n - p.verse_start + 1 }, (_, i) => <option key={i} value={p.verse_start! + i}>{p.verse_start! + i}</option>)}
        </Select>
      </div>
      <div className="flex justify-between gap-2 pt-2">
        {value && !verseRequired ? <Button variant="ghost" onClick={() => { onPick(null); onClose(); }}>Remove passage</Button> : <span />}
        <Button type="submit" disabled={bad || missing}>Use {formatReference(chosen)}</Button>
      </div>
    </form>
  );
}

export function PassageField({ value, onChange, label = "Bible passage", translationId }: { value: Passage | null; onChange: (p: Passage | null) => void; label?: string; translationId?: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <p className="mb-1.5 text-sm font-semibold text-navy">{label}</p>
      {value ? (
        <div className="rounded-2xl bg-powder/50 p-4">
          <PassageQuote passage={value} translationId={translationId} clamp />
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href={passageHref(value)} className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white px-3.5 text-sm font-semibold text-navy"><BookOpen className="size-4" />Read in the Bible</Link>
            <Button variant="ghost" small onClick={() => setOpen(true)}>Change</Button>
          </div>
        </div>
      ) : <Button variant="outline" onClick={() => setOpen(true)}><BookOpen className="size-4" />Choose a passage</Button>}
      <PassagePicker open={open} onClose={() => setOpen(false)} value={value} onPick={onChange} />
    </div>
  );
}
