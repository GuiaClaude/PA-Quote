"use client";
import { useEffect, useState } from "react";
import { create, newId } from "@/lib/db/local";
import { formatReference, type Passage } from "@/lib/bible/reference";
import { VERSE_CATEGORIES } from "@/lib/prayer";
import { useApp } from "./app";
import { PassagePicker, usePassageText } from "./passage";
import { Button, Input, LinedText, Modal, useUi } from "./ui";

export function AddMemoryVerse({ open, onClose, initial, onAdded }: { open: boolean; onClose: () => void; initial: Passage | null; onAdded?: (id: string) => void }) {
  return <Modal open={open} onClose={onClose} title="A verse to keep in my heart"><Form {...{ onClose, initial, onAdded }} /></Modal>;
}
function Form({ onClose, initial, onAdded }: { onClose: () => void; initial: Passage | null; onAdded?: (id: string) => void }) {
  const { db } = useApp();
  const { toast } = useUi();
  const [p, setP] = useState<Passage | null>(initial);
  const [picking, setPicking] = useState(!initial);
  const { text, translation } = usePassageText(p);
  const [verse, setVerse] = useState("");
  const [edited, setEdited] = useState(false);
  const [category, setCategory] = useState("Faith");
  // Open translations are filled in; licensed wording is left for the person to write.
  const mayFill = translation.licence_status === "public_domain";
  useEffect(() => { if (!edited && mayFill) setVerse(text); }, [text, edited, mayFill]);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!p?.verse_start) { setPicking(true); return; }
    const id = await create(db, "memory_verses", newId(), {
      book_id: p.book_id, chapter: p.chapter, verse_start: p.verse_start, verse_end: p.verse_end ?? p.verse_start, translation_id: translation.id,
      verse_text: verse.trim(), meaning: "", application: "", category: category.trim() || "Faith", memorized_at: null,
    });
    toast(`${formatReference(p)} added to Verses I Keep in My Heart`);
    onClose();
    onAdded?.(id);
  };
  return (
    <>
      <form onSubmit={save} className="space-y-4">
        <div className="flex items-center justify-between rounded-2xl bg-powder/60 py-2 pl-4 pr-2">
          <span className="font-semibold text-navy">{p ? `${formatReference(p)} (${translation.abbreviation})` : "No verse chosen"}</span>
          <Button variant="ghost" small onClick={() => setPicking(true)}>{p ? "Change" : "Choose"}</Button>
        </div>
        <LinedText label="Write out the verse" lines={4} maxLength={5000} value={verse} onChange={(e) => { setVerse(e.target.value); setEdited(true); }}
          hint={mayFill ? undefined : "Writing it yourself is a good first step to remembering it."} />
        <Input label="Category" list="verse-categories" value={category} maxLength={40} onChange={(e) => setCategory(e.target.value)} hint="Choose one or type your own." />
        <datalist id="verse-categories">{VERSE_CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist>
        <div className="flex justify-end"><Button type="submit" disabled={!p}>Add verse</Button></div>
      </form>
      <PassagePicker open={picking} onClose={() => setPicking(false)} value={p} verseRequired onPick={(x) => { setP(x); setEdited(false); }} />
    </>
  );
}
