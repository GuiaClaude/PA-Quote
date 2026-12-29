"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { CalendarDays, Download, List, Milestone, PenLine, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useDeferredValue, useEffect, useMemo, useState } from "react";
import { useApp, useProfile, useRows } from "@/components/app";
import { Calendar } from "@/components/journal-calendar";
import { Button, Chip, cx, Empty, LinkButton, Modal, PageHeader, Segmented, Select, useUi } from "@/components/ui";
import { formatReference } from "@/lib/bible/reference";
import { normalize } from "@/lib/bible/search";
import { entryHref, TEMPLATES, type EntryType } from "@/lib/content/templates";
import { dayOf, longDate, mediumDate, monthName, parseDay } from "@/lib/dates";
import { allPages, snippet, type LibraryItem } from "@/lib/library";

type View = "list" | "calendar" | "timeline";
const ORDER: EntryType[] = ["soap", "note", "gratitude", "weekly", "monthly", "testimony", "growth_plan", "commitment", "faith_reflection"];

function Journal() {
  const q = useSearchParams();
  const { db } = useApp();
  const { toast } = useUi();
  const [profile] = useProfile();
  const pages = useLiveQuery(() => allPages(db), [db]);
  const prayers = useRows("prayer_requests"), verses = useRows("memory_verses");
  const [type, setType] = useState<EntryType | "">((q.get("type") as EntryType) in TEMPLATES ? (q.get("type") as EntryType) : "");
  const [view, setView] = useState<View>((["list", "calendar", "timeline"] as const).find((v) => v === q.get("view")) ?? "list");
  const [text, setText] = useState("");
  const [sort, setSort] = useState("new");
  const [adding, setAdding] = useState(false);
  const [day, setDay] = useState(dayOf());
  const [limit, setLimit] = useState(60);
  const [busy, setBusy] = useState(false);
  const find = useDeferredValue(text);
  useEffect(() => { const p = new URLSearchParams(); if (type) p.set("type", type); if (view !== "list") p.set("view", view); window.history.replaceState(null, "", `/journal${p.size ? `?${p}` : ""}`); setLimit(60); }, [type, view, find]);

  const shown = useMemo(() => {
    const words = normalize(find).split(" ").filter(Boolean);
    const l = (pages ?? []).filter((p) => (!type || p.type === type) && (!words.length || (() => { const n = normalize(`${p.row.title} ${p.row.search_text} ${TEMPLATES[p.type].label}`); return words.every((w) => n.includes(w)); })()));
    if (sort === "old") return [...l].reverse();
    if (sort === "edited") return [...l].sort((a, b) => b.row.client_updated_at.localeCompare(a.row.client_updated_at));
    if (sort === "title") return [...l].sort((a, b) => (a.row.title || "~").localeCompare(b.row.title || "~"));
    return l;
  }, [pages, type, find, sort]);
  const count = (t: EntryType) => pages?.filter((p) => p.type === t).length ?? 0;
  const perDay = useMemo(() => shown.reduce((m, p) => m.set(p.row.entry_date, (m.get(p.row.entry_date) ?? 0) + 1), new Map<string, number>()), [shown]);
  const answered = prayers?.filter((p) => p.status === "answered").length ?? 0;
  const pdf = async () => {
    setBusy(true);
    try { const { exportEntries } = await import("@/lib/export/pdf"); await exportEntries(db, shown.map((x) => ({ type: x.type, row: x.row as never })), [], profile.display_name); }
    catch (e) { console.error(e); toast("The PDF could not be made. Please try again."); } finally { setBusy(false); }
  };

  return (
    <>
      <PageHeader title="My journal"><Button onClick={() => setAdding(true)}><Plus className="size-4" />New page</Button></PageHeader>
      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-60 flex-1"><Search className="absolute left-4 top-3.5 size-5 text-quiet" /><input type="search" aria-label="Search my journal" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search everything you have written" className="min-h-12 w-full rounded-full border border-silver bg-white pl-12 pr-4" /></div>
        <Segmented<View> label="View" value={view} onChange={setView} options={[{ value: "list", label: <><List className="size-4" />List</> }, { value: "calendar", label: <><CalendarDays className="size-4" />Calendar</> }, { value: "timeline", label: <><Milestone className="size-4" />Timeline</> }]} />
      </div>
      <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        <Chip active={!type} onClick={() => setType("")}>All pages</Chip>
        {ORDER.filter((t) => count(t) || ORDER.indexOf(t) < 6).map((t) => <Chip key={t} active={type === t} onClick={() => setType(type === t ? "" : t)}>{TEMPLATES[t].plural}{count(t) ? ` ${count(t)}` : ""}</Chip>)}
      </div>
      {!type && !find && <ul className="mt-5 grid gap-3 sm:grid-cols-3">
        {[["/prayer", "Prayer Requests", prayers?.length ?? 0], ["/prayer?view=answered", "Answered Prayers", answered], ["/memory", "Scripture Collections", verses?.length ?? 0]].map(([h, l, n]) => <li key={h}><Link href={String(h)} className="flex min-h-12 items-center justify-between rounded-2xl bg-powder/70 px-4 font-semibold text-navy hover:bg-powder"><span>{l}</span><span className="font-normal text-[#3d5a70]">{n}</span></Link></li>)}
      </ul>}

      <div className="mt-6">
        {pages && !pages.length ? <Empty icon={<PenLine />} title="Your first page is waiting" action={<Button onClick={() => setAdding(true)}>Start a page</Button>}>Type, write by hand, or draw. Everything is saved as you go, and only you can read it.</Empty>
          : view === "calendar" ? <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
            <Calendar count={perDay} selected={day} onSelect={setDay} />
            <section><h2 className="mb-1 text-lg">{longDate(day)}</h2>{perDay.has(day) ? <Pages items={shown.filter((p) => p.row.entry_date === day)} /> : <p className="py-2 text-quiet">No pages on this day.</p>}
              {type && day <= dayOf() && <LinkButton variant="soft" className="mt-3" href={`/journal/entry?type=${type}&new=1&date=${day}`}>Add {TEMPLATES[type].label.toLowerCase()} for this day</LinkButton>}</section></div>
          : !shown.length && pages ? <Empty title={find ? "Nothing matches that search" : "No pages of this kind yet"} action={type && !find ? <LinkButton href={`/journal/entry?type=${type}&new=1`}>Start one</LinkButton> : undefined}>{find ? "Handwriting cannot be searched, only typed words." : TEMPLATES[type || "note"].intro}</Empty>
          : view === "timeline" ? <Timeline items={shown.slice(0, limit)} />
          : <><div className="mb-1 flex flex-wrap items-end justify-between gap-3"><p className="text-quiet" role="status">{pages ? `${shown.length} ${shown.length === 1 ? "page" : "pages"}` : ""}</p>
            <div className="flex items-end gap-2">{shown.length > 0 && <Button variant="ghost" disabled={busy} onClick={() => void pdf()}><Download className="size-4" />{busy ? "Making PDF…" : "PDF"}</Button>}
              <div className="w-44"><Select label="Sort by" value={sort} onChange={(e) => setSort(e.target.value)}><option value="new">Newest first</option><option value="old">Oldest first</option><option value="edited">Recently edited</option><option value="title">Title</option></Select></div></div></div><Pages items={shown.slice(0, limit)} /></>}
        {view !== "calendar" && shown.length > limit && <div className="mt-5 text-center"><Button variant="outline" onClick={() => setLimit(limit + 60)}>Show more</Button></div>}
      </div>

      <Modal open={adding} onClose={() => setAdding(false)} title="Start a new page">
        <ul className="space-y-1">{ORDER.map((t) => <li key={t}><Link href={`/journal/entry?type=${t}&new=1`} className="block rounded-xl px-3 py-2.5 hover:bg-powder/60"><span className="block font-semibold text-navy">{TEMPLATES[t].label}</span><span className="block text-sm text-quiet">{TEMPLATES[t].intro.split(". ")[0].replace(/\.$/, "")}.</span></Link></li>)}
          <li className="border-t border-line pt-1"><Link href="/prayer/request?new=1" className="block rounded-xl px-3 py-2.5 hover:bg-powder/60"><span className="block font-semibold text-navy">Prayer request</span><span className="block text-sm text-quiet">Add to My Prayer List and follow what God does.</span></Link></li></ul>
      </Modal>
    </>
  );
}
function Pages({ items }: { items: LibraryItem[] }) {
  return <ul className="divide-y divide-line">{items.map(({ type, row }) => {
    const ref = formatReference({ book_id: row.book_id ?? null, chapter: row.chapter ?? null, verse_start: row.verse_start, verse_end: row.verse_end });
    return <li key={row.id}><Link href={entryHref(type, row.id)} className="block rounded-2xl py-4 hover:bg-white sm:px-4">
      <span className="flex items-baseline justify-between gap-3"><span className="min-w-0 truncate text-lg font-bold text-navy">{row.title || "Untitled page"}</span><time dateTime={row.entry_date} className="shrink-0 text-sm text-quiet">{mediumDate(row.entry_date)}</time></span>
      <span className="block text-sm font-semibold text-blue">{TEMPLATES[type].label}{ref && `, ${ref}`}{type === "soap" && !row.finished && <span className="font-normal text-quiet"> (in progress)</span>}</span>
      <span className="mt-1 line-clamp-2 font-serif text-ink">{snippet(row) || (Object.values(row.sections).some((s) => s.ink?.strokes.length) ? "Handwritten page" : "")}</span></Link></li>;
  })}</ul>;
}
function Timeline({ items }: { items: LibraryItem[] }) {
  const months = new Map<string, LibraryItem[]>();
  for (const i of [...items].sort((a, b) => b.row.entry_date.localeCompare(a.row.entry_date))) { const k = `${i.row.entry_date.slice(0, 7)}-01`; months.set(k, [...(months.get(k) ?? []), i]); }
  return <div className="space-y-8">{[...months].map(([m, l]) => <section key={m}><h2 className="mb-3 text-xl">{monthName(m)}</h2>
    <ol className="ml-5 border-l-2 border-sky">{l.map(({ type, row }, i) => { const same = l[i - 1]?.row.entry_date === row.entry_date; return <li key={row.id} className="relative pb-5 pl-8 last:pb-1">
      {!same && <span className={cx("absolute -left-5 top-0 grid size-10 place-items-center rounded-full bg-navy font-bold text-white")}>{parseDay(row.entry_date).getDate()}</span>}
      <Link href={entryHref(type, row.id)} className="block pt-1.5 hover:underline"><span className="block font-bold text-navy">{row.title || "Untitled page"}</span><span className="text-sm text-quiet">{TEMPLATES[type].label}</span></Link></li>; })}</ol></section>)}</div>;
}
export default function Page() { return <Suspense><Journal /></Suspense>; }
