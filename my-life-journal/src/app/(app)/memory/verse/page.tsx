"use client";
import { ArrowLeft, Check, Eye, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useApp, useRow, useRows } from "@/components/app";
import { useAutosave } from "@/components/autosave";
import { PracticeDays, usePractice } from "@/components/memory-practice";
import { Button, Card, Empty, IconButton, Input, LinedText, LinkButton, Segmented, useUi } from "@/components/ui";
import { formatReference, passageHref } from "@/lib/bible/reference";
import { dayOf } from "@/lib/dates";
import { remove } from "@/lib/db/local";
import type { Local } from "@/lib/db/types";
import { VERSE_CATEGORIES } from "@/lib/prayer";

function Verse({ row, startReview }: { row: Local<"memory_verses">; startReview: boolean }) {
  const { db } = useApp();
  const { ask, toast } = useUi();
  const router = useRouter();
  const { value: v, set, saving } = useAutosave("memory_verses", row);
  const rows = useRows("memory_practices", (r) => r.verse_id === row.id, [row.id]) ?? [];
  const [review, setReview] = useState(startReview && Boolean(row.verse_text));
  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex items-center justify-between"><Link href="/memory" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-blue"><ArrowLeft className="size-4" />My verses</Link>
        <div className="flex items-center gap-2"><span role="status" className="text-sm text-quiet">{saving ? "Saving…" : "Saved"}</span><IconButton label="Remove this verse" onClick={async () => { if (!(await ask({ title: "Remove this verse?", body: "Your notes and practice days for it will be deleted.", confirm: "Remove", danger: true }))) return; await remove(db, "memory_verses", row.id); router.push("/memory"); toast("Verse removed"); }}><Trash2 /></IconButton></div></div>
      <h1 className="text-3xl"><Link href={passageHref(v)} className="hover:underline">{formatReference(v)}</Link></h1>
      <p className="text-quiet">{v.translation_id?.toUpperCase()}</p>
      {review ? <Review text={v.verse_text} id={row.id} onDone={() => setReview(false)} /> : <>
        <Card className="mt-5"><LinedText label="Write out the verse" lines={4} maxLength={5000} value={v.verse_text} onChange={(e) => set({ verse_text: e.target.value })} />
          <div className="mt-4 flex flex-wrap gap-2"><Button disabled={!v.verse_text.trim()} onClick={() => setReview(true)}><Eye className="size-4" />Practice from memory</Button>
            <Button variant="outline" onClick={() => { set({ memorized_at: v.memorized_at ? null : new Date().toISOString() }); toast(v.memorized_at ? "Moved back to verses I am learning" : "Kept in your heart"); }}><Check className="size-4" />{v.memorized_at ? "Memorized" : "I know this by heart"}</Button></div></Card>
        <section className="mt-6 rounded-3xl bg-powder/70 p-5"><h2 className="mb-2 text-lg">I practiced this verse</h2><PracticeDays verse={row.id} rows={rows} days={14} /><p className="mt-3 text-sm text-[#3d5a70]">{rows.length} {rows.length === 1 ? "day" : "days"} of practice so far</p></section>
        <Card className="mt-6 space-y-6"><LinedText label="What this verse means" lines={4} maxLength={20000} value={v.meaning} onChange={(e) => set({ meaning: e.target.value })} /><LinedText label="How I can remember and apply it" lines={4} maxLength={20000} value={v.application} onChange={(e) => set({ application: e.target.value })} />
          <Input label="Category" list="cats" maxLength={40} value={v.category} onChange={(e) => set({ category: e.target.value })} /><datalist id="cats">{VERSE_CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist></Card></>}
    </div>
  );
}

type Level = "0" | "1" | "2" | "3" | "4";
function Review({ text, id, onDone }: { text: string; id: string; onDone: () => void }) {
  const practice = usePractice();
  const { toast } = useUi();
  const [level, setLevel] = useState<Level>("1");
  const [seen, setSeen] = useState<Set<number>>(new Set());
  useEffect(() => setSeen(new Set()), [level]);
  const words = useMemo(() => {
    const parts = text.trim().split(/\s+/);
    // A fixed shuffle, so each step hides the last step's words and a few more.
    const order = parts.map((_, i) => ({ i, k: Math.sin((i + 1) * 12.9898 + parts.length) * 43758.5453 % 1 })).sort((a, b) => a.k - b.k).map((x) => x.i);
    const rank = new Map(order.map((i, r) => [i, r / parts.length]));
    return parts.map((w, i) => ({ w, rank: rank.get(i)! }));
  }, [text]);
  const share = [0, 0.3, 0.6, 1, 1][+level];
  return (
    <section aria-label="Practice" className="mt-5">
      <Segmented<Level> label="How much to hide" value={level} onChange={setLevel} options={[{ value: "0", label: "Read" }, { value: "1", label: "Hide a few" }, { value: "2", label: "Hide more" }, { value: "3", label: "First letters" }, { value: "4", label: "All hidden" }]} />
      <div className="mt-4 rounded-3xl bg-white p-6 font-serif text-[1.35rem] leading-[2.1] text-navy shadow-card sm:p-9">
        {words.map(({ w, rank }, i) => { const hide = rank < share && !seen.has(i); const letter = w.match(/\p{L}|\p{N}/u)?.[0] ?? "";
          return <span key={i}>{hide ? <button type="button" aria-label={level === "3" ? `Starts with ${letter}. Show word` : "Hidden word. Show it"} onClick={() => setSeen(new Set(seen).add(i))} className="border-b-2 border-dashed border-blue bg-powder/60 px-0.5 leading-none"><span className={level === "3" ? "text-blue" : "sr-only"}>{level === "3" ? letter : ""}</span><span aria-hidden="true" className="invisible">{level === "3" ? w.slice(1) : w}</span></button> : w}{" "}</span>; })}
      </div>
      <p className="mt-3 text-quiet">Say the verse aloud. Tap a gap to see the word.</p>
      <div className="mt-5 flex flex-wrap gap-2"><Button onClick={async () => { await practice(id, dayOf(), true); toast("Practiced today"); onDone(); }}><Check className="size-4" />I practiced today</Button><Button variant="ghost" onClick={onDone}>Close practice</Button></div>
    </section>
  );
}
function Open() {
  const q = useSearchParams();
  const row = useRow("memory_verses", q.get("id"));
  if (row === undefined) return null;
  if (!row) return <Empty title="This verse is not here" action={<LinkButton href="/memory">My verses</LinkButton>}>It may have been removed, or it has not reached this device yet.</Empty>;
  return <Verse key={`${row.id}:${row._ext}`} row={row} startReview={q.get("review") === "1"} />;
}
export default function Page() { return <Suspense><Open /></Suspense>; }
