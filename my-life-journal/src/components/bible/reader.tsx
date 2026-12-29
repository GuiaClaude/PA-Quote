"use client";
import { AArrowDown, AArrowUp, Bookmark, Check, ChevronDown, ChevronLeft, ChevronRight, Columns2, NotebookPen, PenLine, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { adjacentChapter, BOOK_BY_ID } from "@/lib/bible/books";
import { loadChapter, pickTranslation, useTranslations, type Chapter } from "@/lib/bible/client";
import { formatReference, verseCount, type Passage } from "@/lib/bible/reference";
import type { TranslationView } from "@/lib/bible/translations";
import { chapterKey, upsert } from "@/lib/db/local";
import type { HighlightColor, Local } from "@/lib/db/types";
import { setStep } from "@/lib/plan-actions";
import { useApp, useProfile, useRow, useRows } from "../app";
import { useFollowing } from "../plan";
import { Button, cx, IconButton, LinkButton, Modal, useUi } from "../ui";
import { BookBrowser, TranslationPicker } from "./pickers";
import { NoteModal, VerseBar } from "./verse-bar";

const T = "mlj:reading-translation", SIZE = "mlj:reading-size", BESIDE = "mlj:reading-beside";
const SIZES = [17, 19, 21, 24, 28];

function useChapter(t: TranslationView | null, book: string, chapter: number) {
  const [st, set] = useState<{ key: string; place: string; id: string; data?: Chapter; error?: string }>({ key: "", place: "", id: "" });
  const [tries, retry] = useState(0);
  const place = `${book}.${chapter}`, key = t ? `${t.id}.${place}.${tries}` : "";
  useEffect(() => {
    if (!t) return;
    let live = true;
    loadChapter(t, book, chapter).then((data) => live && set({ key, place, id: t.id, data }), (e: Error) => live && set({ key, place, id: t.id, error: navigator.onLine ? e.message : "This chapter is not saved on this device. Connect to the internet to read it." }));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  // While another translation of the same chapter loads, the current one stays on screen.
  return { data: t && st.place === place ? st.data : undefined, shown: st.id, error: st.key === key ? st.error : undefined, retry: () => retry((n) => n + 1) };
}

export function Reader({ book, chapter, verse, planId, planDay }: { book: string; chapter: number; verse: number | null; planId: string | null; planDay: number | null }) {
  const { db, person } = useApp();
  const { toast } = useUi();
  const router = useRouter();
  const [profile] = useProfile();
  const list = useTranslations();
  const [picked, setPicked] = useState<string | null>(null);
  const [beside, setBeside] = useState("");
  const [size, setSize] = useState(1);
  useEffect(() => { setPicked(localStorage.getItem(T)); setBeside(localStorage.getItem(BESIDE) ?? ""); setSize(Number(localStorage.getItem(SIZE) ?? 1)); }, []);
  const t = pickTranslation(list, picked ?? profile.preferred_translation);
  const other = beside && t.allow_compare ? list.find((x) => x.id === beside && x.available && x.allow_compare && x.id !== t.id) ?? null : null;
  const main = useChapter(t, book, chapter);
  const second = useChapter(other, book, chapter);
  const [modal, setModal] = useState<"" | "book" | "translation" | "beside">("");
  const [range, setRange] = useState<[number, number] | null>(null);
  const [note, setNote] = useState<{ note: Local<"scripture_notes"> | null; passage: Passage | null }>({ note: null, passage: null });

  const here = (r: { book_id: string; chapter: number }) => r.book_id === book && r.chapter === chapter;
  const hl = useRows("scripture_highlights", here, [book, chapter]);
  const bm = useRows("scripture_bookmarks", here, [book, chapter]);
  const notes = useRows("scripture_notes", here, [book, chapter]);
  const colors = useMemo(() => new Map<number, HighlightColor>(hl?.map((h) => [h.verse, h.color])), [hl]);
  const marks = useMemo(() => new Set(bm?.map((b) => b.verse)), [bm]);

  // ---- place in the chapter
  const wrap = useRef<HTMLDivElement>(null);
  const anchor = useRef<{ place: string; v: number; top: number } | null>(null);
  const place = `${book}.${chapter}`;
  const topVerse = useCallback(() => {
    for (const el of wrap.current?.querySelectorAll<HTMLElement>("[data-v]") ?? []) { const r = el.getBoundingClientRect(); if (r.bottom > 90) return { v: Number(el.dataset.v), top: r.top }; }
    return null;
  }, []);
  const pick = (id: string) => { const a = topVerse(); anchor.current = a && { place, ...a }; localStorage.setItem(T, id); setPicked(id); };
  const pickBeside = (id: string) => { const a = topVerse(); anchor.current = a && { place, ...a }; localStorage.setItem(BESIDE, id); setBeside(id); };
  const arrived = useRef("");
  useLayoutEffect(() => {
    if (!main.data) return;
    const find = (v: number) => wrap.current?.querySelector<HTMLElement>(`[data-v="${v}"]`);
    if (anchor.current?.place === place) {
      const el = find(anchor.current.v);
      if (el) window.scrollBy(0, el.getBoundingClientRect().top - anchor.current.top);
      if (main.shown === t.id && (!other || second.data)) anchor.current = null;
    } else if (arrived.current !== `${place}.${verse}`) {
      arrived.current = `${place}.${verse}`;
      if (verse && verse > 1) find(verse)?.scrollIntoView({ block: "center" }); else window.scrollTo(0, 0);
    }
  }, [main.data, main.shown, second.data, other, place, verse, t.id]);
  useEffect(() => setRange(null), [place]);

  // ---- reading history: noted once a chapter has been open a moment
  const [rowId, setRowId] = useState<string | null>(null);
  useEffect(() => { setRowId(null); void chapterKey(person!.id, book, chapter).then(setRowId); }, [person, book, chapter]);
  const record = useRow("reading_progress", rowId);
  const loaded = Boolean(main.data);
  useEffect(() => {
    if (!loaded) return;
    let last = 0;
    const save = async () => {
      const v = topVerse()?.v ?? 1;
      if (v === last) return;
      last = v;
      const now = new Date().toISOString();
      const id = await chapterKey(person!.id, book, chapter);
      await upsert(db, "reading_progress", id, { book_id: book, chapter, last_verse: v, translation_id: t.id, last_read_at: now, completed_at: null }, { last_verse: v, translation_id: t.id, last_read_at: now });
    };
    const first = setTimeout(() => void save(), 2500);
    let idle: ReturnType<typeof setTimeout>;
    const scroll = () => { clearTimeout(idle); if (last) idle = setTimeout(() => void save(), 1500); };
    window.addEventListener("scroll", scroll, { passive: true });
    return () => { clearTimeout(first); clearTimeout(idle); window.removeEventListener("scroll", scroll); };
  }, [loaded, db, person, book, chapter, t.id, topVerse]);

  // ---- finishing a chapter, and the plan day it belongs to
  const f = useFollowing();
  const day = useMemo(() => {
    if (!f) return null;
    if (planId === f.enrollment.id && planDay) { const d = f.plan.days.find((x) => x.day === planDay); if (d && d.book_id === book && d.chapter === chapter) return d; }
    return f.next?.book_id === book && f.next.chapter === chapter ? f.next : null;
  }, [f, planId, planDay, book, chapter]);
  const [justRead, setJustRead] = useState<{ place: string; day: number | null }>({ place: "", day: null });
  const done = Boolean(record?.completed_at) && (!day || Boolean(f?.progress.get(day.day)?.read_at));
  const complete = async () => {
    const now = new Date().toISOString();
    const id = await chapterKey(person!.id, book, chapter);
    await upsert(db, "reading_progress", id, { book_id: book, chapter, last_verse: 1, translation_id: t.id, last_read_at: now, completed_at: null }, { completed_at: now, last_read_at: now });
    if (day && f) await setStep(db, f.enrollment.id, day.day, "read_at", true, f.plan.days.length);
    setJustRead({ place, day: day?.day ?? null });
    toast(day ? `Day ${day.day} is complete` : "Chapter marked as read");
  };
  const undo = async () => {
    await upsert(db, "reading_progress", rowId!, { book_id: book, chapter, last_verse: 1, translation_id: t.id, last_read_at: new Date().toISOString(), completed_at: null }, { completed_at: null });
    const d = justRead.place === place ? justRead.day : day?.day;
    if (d && f) await setStep(db, f.enrollment.id, d, "read_at", false, f.plan.days.length);
    setJustRead({ place: "", day: null });
  };

  const tap = (v: number) => setRange((r) => (!r ? [v, v] : r[0] === r[1] && r[0] === v ? null : v >= r[0] && v <= r[1] ? [v, v] : [Math.min(r[0], v), Math.max(r[1], v)]));
  const passage: Passage | null = range && { book_id: book, chapter, verse_start: range[0], verse_end: range[1] };
  const name = formatReference({ book_id: book, chapter });
  const prev = adjacentChapter(book, chapter, -1), next = adjacentChapter(book, chapter, 1);
  const go = (b: string, c: number) => { setModal(""); router.push(`/bible?b=${b}&c=${c}`); };
  const shown = list.find((x) => x.id === main.shown) ?? t;
  const soapDay = day?.day ?? (justRead.place === place ? justRead.day : null);
  const resize = (n: number) => { setSize(n); localStorage.setItem(SIZE, String(n)); };

  return (
    <div className={cx("mx-auto", other ? "max-w-5xl" : "max-w-[42rem]")}>
      <div className="no-print sticky top-0 z-20 -mx-4 mb-6 flex items-center gap-1 border-b border-line bg-mist/95 px-2 pb-1.5 pt-[calc(0.375rem+env(safe-area-inset-top))] backdrop-blur sm:mx-0 sm:rounded-b-2xl">
        <button type="button" onClick={() => setModal("book")} className="flex min-h-11 min-w-0 items-center gap-1 rounded-full px-3 font-bold text-navy hover:bg-powder/70"><span className="truncate">{name}</span><ChevronDown className="size-4 shrink-0" /><span className="sr-only">, choose another chapter</span></button>
        <button type="button" onClick={() => setModal("translation")} className="flex min-h-11 items-center gap-1 rounded-full bg-powder px-3.5 font-bold text-navy" aria-label={`Translation, ${t.name}`}>{t.abbreviation}<ChevronDown className="size-4" /></button>
        <span className="flex-1" />
        <span className="max-sm:hidden"><IconButton label="Smaller text" disabled={size <= 0} onClick={() => resize(size - 1)}><AArrowDown /></IconButton></span>
        <IconButton label="Larger text" className="max-sm:hidden" disabled={size >= SIZES.length - 1} onClick={() => resize(size + 1)}><AArrowUp /></IconButton>
        <IconButton label="Larger text, then back to small" className="sm:hidden" onClick={() => resize((size + 1) % SIZES.length)}><AArrowUp /></IconButton>
        <IconButton label={other ? "Stop comparing" : "Compare translations"} active={Boolean(other)} onClick={() => { if (other) pickBeside(""); else if (!t.allow_compare) toast(`The ${t.abbreviation} licence does not permit comparing side by side.`); else setModal("beside"); }}><Columns2 /></IconButton>
        <Link href="/bible/search" aria-label="Search the Bible" title="Search the Bible" className="inline-flex size-11 items-center justify-center rounded-full text-navy hover:bg-powder/70"><Search className="size-5" /></Link>
      </div>

      <h1 className="mb-1 text-3xl">{name}</h1>
      {day && <p className="mb-5 font-medium text-blue">Day {day.day} of the plan. {day.theme}</p>}
      {other && <p className="mb-4 text-quiet">{t.name} beside {other.name}. <button type="button" className="font-semibold text-blue underline" onClick={() => setModal("beside")}>Change</button></p>}

      {main.error ? <div className="rounded-3xl bg-white p-6"><p>{main.error}</p><Button variant="outline" className="mt-4" onClick={main.retry}>Try again</Button></div>
        : !main.data ? <div role="status" className="space-y-3 py-4"><span className="sr-only">Loading {name}</span>{[90, 75, 96, 60, 85].map((w, i) => <div key={i} className="h-5 rounded bg-powder/70" style={{ width: `${w}%` }} />)}</div>
        : <div ref={wrap} className="font-serif text-navy" style={{ fontSize: SIZES[size], lineHeight: 1.72, overflowAnchor: "none" }}>
            {main.data.verses.map((text, i) => {
              const v = i + 1, sel = Boolean(range && v >= range[0] && v <= range[1]);
              const mine = notes?.filter((n) => n.verse_end === v);
              return (
                <div key={v} data-v={v} className={cx("flex items-start gap-1", other && "border-b border-line py-1.5")}>
                  <div role="button" tabIndex={0} aria-pressed={sel} onClick={() => { if (!getSelection()?.toString()) tap(v); }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tap(v); } }}
                    className={cx("min-w-0 flex-1 cursor-pointer rounded-lg px-1.5 py-1 -mx-1.5", verse === v && !range && "shadow-[inset_3px_0_0_var(--color-sky)]")}>
                    <div className={cx(other && "grid gap-x-8 gap-y-2 md:grid-cols-2")}>
                      <p><sup className="mr-1.5 select-none font-sans text-[0.62em] font-bold text-blue">{v}</sup><VerseText text={text} {...{ book, chapter, v }} t={shown} color={colors.get(v)} selected={sel} /></p>
                      {other && <p className="max-md:text-[0.94em] max-md:text-ink"><span className="mr-1.5 font-sans text-[0.62em] font-bold text-quiet md:hidden">{other.abbreviation}</span>{second.error ? <span className="font-sans text-base text-quiet">{v === 1 ? second.error : ""}</span> : second.data && <VerseText text={second.data.verses[i] ?? ""} {...{ book, chapter, v }} t={other} />}</p>}
                    </div>
                  </div>
                  {(marks.has(v) || Boolean(mine?.length)) && <div className="flex flex-col font-sans">
                    {marks.has(v) && <Bookmark className="mx-2 mt-2.5 size-4 fill-blue text-blue" aria-label="Bookmarked" />}
                    {mine?.map((n) => <IconButton key={n.id} label={`Open note on ${formatReference(n)}`} onClick={() => setNote({ note: n, passage: null })}><NotebookPen /></IconButton>)}
                  </div>}
                </div>
              );
            })}
          </div>}

      {main.data && <>
        <div className="mt-9 rounded-3xl bg-powder/70 p-5 sm:p-6">
          {done ? <>
            <p className="flex items-center gap-2 text-lg font-bold text-navy"><Check className="size-5" />You have read {name}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <LinkButton href={`/journal/entry?type=soap&new=1&b=${book}&c=${chapter}${soapDay && f ? `&plan=${f.enrollment.id}&day=${soapDay}` : ""}`}><PenLine className="size-4" />Write a devotional</LinkButton>
              <LinkButton variant="outline" href={`/prayer/request?new=1&b=${book}&c=${chapter}`}>Pray about this</LinkButton>
              <Button variant="ghost" onClick={() => void undo()}>Mark as unread</Button>
            </div>
          </> : <>
            <p className="text-ink">{day ? `When you are ready, mark day ${day.day} as complete.` : "Finished reading?"}</p>
            <Button className="mt-3" onClick={() => void complete()}><Check className="size-4" />Mark as complete</Button>
          </>}
        </div>
        <nav aria-label="Chapters" className="mt-5 flex justify-between gap-3">
          {prev ? <LinkButton variant="outline" href={`/bible?b=${prev.bookId}&c=${prev.chapter}`}><ChevronLeft className="size-4" />{BOOK_BY_ID[prev.bookId].name} {prev.chapter}</LinkButton> : <span />}
          {next && <LinkButton variant="outline" href={`/bible?b=${next.bookId}&c=${next.chapter}`}>{BOOK_BY_ID[next.bookId].name} {next.chapter}<ChevronRight className="size-4" /></LinkButton>}
        </nav>
        <footer className="mt-8 border-t border-line pt-4 text-sm text-quiet">
          <p>{main.data.copyright}</p>{other && second.data && <p className="mt-1">{second.data.copyright}</p>}
          <p className="mt-1"><Link href="/licences" className="underline">About these translations</Link></p>
        </footer>
        {range && <div className="h-40" />}
      </>}

      {passage && main.data && <VerseBar passage={passage} translation={shown} highlights={colors} bookmarks={marks} onClose={() => setRange(null)} onNote={() => setNote({ note: null, passage })}
        verses={Array.from({ length: range![1] - range![0] + 1 }, (_, i) => ({ n: range![0] + i, text: main.data!.verses[range![0] + i - 1] ?? "" }))} />}
      <NoteModal {...note} onClose={() => setNote({ note: null, passage: null })} />
      <Modal open={modal === "book"} onClose={() => setModal("")} title="Choose a chapter" wide><BookBrowser current={{ book_id: book, chapter }} onPick={go} /></Modal>
      <TranslationPicker open={modal === "translation"} onClose={() => setModal("")} list={list} value={t.id} onPick={pick} />
      <TranslationPicker compare open={modal === "beside"} onClose={() => setModal("")} list={list.filter((x) => x.id !== t.id)} value={beside} onPick={pickBeside} />
    </div>
  );
}

function VerseText({ text, color, selected, book, chapter, v, t }: { text: string; color?: HighlightColor; selected?: boolean; book: string; chapter: number; v: number; t: TranslationView }) {
  if (!text) return <span className="font-sans text-[0.8em] italic text-quiet">
    {book === "ROM" && chapter === 16 && t.id === "web" ? "In this translation these words are at Romans 14:24–26." : v > verseCount(book, chapter) ? "" : `Not part of the main text of the ${t.abbreviation}.`}</span>;
  return <span className={cx("box-decoration-clone rounded px-0.5 py-0.5", color && `hl-${color}`, selected && "underline decoration-blue decoration-2 underline-offset-[5px]")}>{text}</span>;
}
