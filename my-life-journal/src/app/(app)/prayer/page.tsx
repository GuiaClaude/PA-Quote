"use client";
import { Download, HandHeart, Plus } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { useApp, useRows, useProfile } from "@/components/app";
import { Button, Chip, cx, Empty, LinkButton, PageHeader, Segmented, useUi } from "@/components/ui";
import { formatReference } from "@/lib/bible/reference";
import { normalize } from "@/lib/bible/search";
import { mediumDate, monthName } from "@/lib/dates";
import type { Local, PrayerStatus } from "@/lib/db/types";
import { PRAYER_CATEGORIES, PRAYER_STATUS } from "@/lib/prayer";

type View = "list" | "answered" | "timeline";
type P = Local<"prayer_requests">;
function Prayers() {
  const q = useSearchParams();
  const { db } = useApp();
  const { toast } = useUi();
  const [profile] = useProfile();
  const [view, setView] = useState<View>(q.get("view") === "answered" ? "answered" : q.get("view") === "timeline" ? "timeline" : "list");
  const [category, setCategory] = useState("");
  const [text, setText] = useState("");
  const prayers = useRows("prayer_requests"), updates = useRows("prayer_updates"), answers = useRows("answered_prayers");
  const shown = useMemo(() => { const n = normalize(text); return (prayers ?? []).filter((p) => (!category || p.category === category) && (!n || normalize(`${p.title} ${p.description} ${p.person} ${p.learning} ${updates?.filter((u) => u.prayer_id === p.id).map((u) => u.body).join(" ")} ${answers?.filter((a) => a.prayer_id === p.id).map((a) => `${a.outcome} ${a.testimony}`).join(" ")}`).includes(n))).sort((a, b) => b.requested_on.localeCompare(a.requested_on) || b.created_at.localeCompare(a.created_at)); }, [prayers, updates, answers, category, text]);
  const by = (s: PrayerStatus) => shown.filter((p) => p.status === s);
  const pdf = async () => {
    try { const { exportEntries, prayerPrintables } = await import("@/lib/export/pdf"); await exportEntries(db, [], await prayerPrintables(db, new Set(shown.map((p) => p.id))), profile.display_name); }
    catch (e) { console.error(e); toast("The PDF could not be made. Please try again."); }
  };
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="My Prayer List" intro="Bring your requests, notice how God works over time, and remember His faithfulness."><LinkButton href="/prayer/request?new=1"><Plus className="size-4" />Add a prayer</LinkButton></PageHeader>
      <div className="flex flex-wrap items-center gap-3">
        <Segmented<View> label="View" value={view} onChange={setView} options={[{ value: "list", label: "Requests" }, { value: "answered", label: "Answered" }, { value: "timeline", label: "Timeline" }]} />
        <input type="search" aria-label="Search my prayers" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search prayers" className="min-h-11 min-w-40 flex-1 rounded-full border border-silver bg-white px-4" />
      </div>
      <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0"><Chip active={!category} onClick={() => setCategory("")}>All</Chip>{Object.entries(PRAYER_CATEGORIES).map(([k, l]) => <Chip key={k} active={category === k} onClick={() => setCategory(category === k ? "" : k)}>{l}</Chip>)}</div>
      <div className="mt-6">
        {!prayers ? null : !prayers.length ? <Empty icon={<HandHeart />} title="What is on your heart?" action={<LinkButton href="/prayer/request?new=1">Add my first prayer</LinkButton>}>Write down a request, add notes as time passes, and record how it was answered.</Empty>
          : view === "timeline" ? <Timeline prayers={shown} updates={updates ?? []} answers={answers ?? []} />
          : view === "answered" ? (by("answered").length ? <ul className="space-y-4">{by("answered").map((p) => { const a = answers?.find((x) => x.prayer_id === p.id); return <li key={p.id}><Link href={`/prayer/request?id=${p.id}`} className="block rounded-3xl bg-powder p-5 hover:bg-[#cfe9f7] sm:p-6"><h2 className="text-xl">{p.title || "Untitled prayer"}</h2><p className="text-sm font-semibold text-blue">{a ? `Answered ${mediumDate(a.answered_on)}` : "Answered"}</p>{a?.outcome && <p className="mt-2 text-ink">{a.outcome}</p>}{a?.testimony && <p className="mt-2 line-clamp-3 font-serif text-navy">{a.testimony}</p>}</Link></li>; })}</ul>
            : <Empty title="No answered prayers recorded">When God answers, open the request and choose Answered to write down what happened.</Empty>)
          : <div className="space-y-7">{(["ongoing", "waiting", "archived"] as const).filter((s) => by(s).length).map((s) => <Group key={s} title={PRAYER_STATUS[s]} items={by(s)} quiet={s === "archived"} />)}
              {!["ongoing", "waiting", "archived"].some((s) => by(s as PrayerStatus).length) && <Empty title="No open requests here">Answered prayers are kept under Answered.</Empty>}</div>}
        {shown.length > 0 && <Button variant="ghost" className="mt-5" onClick={() => void pdf()}><Download className="size-4" />Export as PDF</Button>}
      </div>
    </div>
  );
}
function Group({ title, items, quiet }: { title: string; items: P[]; quiet?: boolean }) {
  return <section><h2 className="mb-2 text-lg">{title} <span className="font-normal text-quiet">{items.length}</span></h2>
    <ol className={cx("overflow-hidden rounded-3xl border border-line bg-white shadow-card", quiet && "opacity-90")}>
      {items.map((p, i) => <li key={p.id} className="border-b border-[#d3e2ec] last:border-0"><Link href={`/prayer/request?id=${p.id}`} className="flex min-h-16 items-center gap-4 px-4 py-2.5 hover:bg-mist sm:px-6">
        <span className="w-6 text-right font-semibold tabular-nums text-blue">{i + 1}</span>
        <span className="min-w-0 flex-1"><span className="block truncate font-serif text-[1.08rem] text-navy">{p.title || "Untitled prayer"}</span><span className="block truncate text-sm text-quiet">{[p.person && `For ${p.person}`, PRAYER_CATEGORIES[p.category], p.book_id && formatReference(p)].filter(Boolean).join(", ")}</span></span>
        <span className="shrink-0 text-sm text-quiet">{mediumDate(p.requested_on)}</span></Link></li>)}
    </ol></section>;
}
function Timeline({ prayers, updates, answers }: { prayers: P[]; updates: Local<"prayer_updates">[]; answers: Local<"answered_prayers">[] }) {
  const events = prayers.flatMap((p) => [
    { id: p.id, p, on: p.requested_on, what: "Requested", text: p.description, kind: 0 },
    ...updates.filter((u) => u.prayer_id === p.id).map((u) => ({ id: u.id, p, on: u.noted_on, what: "Update", text: u.body, kind: 1 })),
    ...answers.filter((a) => a.prayer_id === p.id && ["answered", "archived"].includes(p.status)).map((a) => ({ id: a.id, p, on: a.answered_on, what: "Answered", text: a.outcome || a.testimony, kind: 2 })),
  ]).sort((a, b) => b.on.localeCompare(a.on) || b.kind - a.kind);
  if (!events.length) return <Empty title="Nothing matches">Try another category or search.</Empty>;
  return <ol className="ml-2 border-l-2 border-sky">{events.map((e, i) => <li key={e.id} className="relative pb-6 pl-7">
    {events[i - 1]?.on.slice(0, 7) !== e.on.slice(0, 7) && <h2 className="mb-3 text-lg">{monthName(e.on)}</h2>}
    <Link href={`/prayer/request?id=${e.p.id}`} className="relative block hover:[&_strong]:underline"><span className={cx("absolute -left-[2.3rem] top-1 size-4 rounded-full border-[3px]", e.kind === 2 ? "border-navy bg-navy" : e.kind ? "border-sky bg-white" : "border-blue bg-white")} />
      <span className="text-sm text-quiet"><span className={e.kind === 2 ? "font-bold text-navy" : "font-semibold text-blue"}>{e.what}</span>, {mediumDate(e.on)}</span><strong className="block text-navy">{e.p.title || "Untitled prayer"}</strong>{e.text && <span className="line-clamp-2 font-serif text-ink">{e.text}</span>}</Link></li>)}</ol>;
}
export default function Page() { return <Suspense><Prayers /></Suspense>; }
