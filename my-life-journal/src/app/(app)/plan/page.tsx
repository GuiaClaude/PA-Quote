"use client";
import { BookOpen, Check, HandHeart, PenLine } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useApp, useRows } from "@/components/app";
import { PlanPath, useFollowing, type Following } from "@/components/plan";
import { Button, Card, cx, LinkButton, PageHeader, Progress, useUi } from "@/components/ui";
import { formatReference } from "@/lib/bible/reference";
import { entryHref } from "@/lib/content/templates";
import { mediumDate } from "@/lib/dates";
import { setStep, startPlan } from "@/lib/plan-actions";
import { usePlans } from "@/lib/plans";

function Plan() {
  const { db } = useApp();
  const { ask, toast } = useUi();
  const q = useSearchParams();
  const f = useFollowing();
  const plans = usePlans();
  const past = useRows("plan_enrollments", (e) => Boolean(e.completed_on));
  const [picked, setPicked] = useState(Number(q.get("day")) || 0);
  const begin = async (id: string, title: string) => {
    if (f && f.read > 0 && f.next && !(await ask({ title: `Start ${title}?`, body: `You are on day ${f.next.day} of ${f.plan.title}. What you have read and written stays in your journal.`, confirm: "Start" }))) return;
    await startPlan(db, id); setPicked(0); toast(`${title} started`);
  };
  if (f === undefined) return null;
  const day = f && (f.plan.days.find((d) => d.day === picked) ?? f.next ?? f.plan.days.at(-1)!);
  return (
    <>
      <PageHeader title={f?.plan.title ?? "Reading plans"} intro={f?.plan.description ?? "Choose a path through Scripture and take it one day at a time."} />
      {f && day && <>
        <section className="rounded-3xl bg-powder p-5 sm:p-8"><div className="grid gap-8 md:grid-cols-2 md:items-start">
          <div><PlanPath f={f} onDay={(d) => setPicked(d.day)} selected={day.day} />
            <div className="mt-5"><Progress value={f.read} max={f.plan.days.length} label="Plan progress" /></div>
            <p className="mt-2 text-sm text-[#3d5a70]">{f.read} of {f.plan.days.length} read. Started {mediumDate(f.enrollment.started_on)}. A dark dot marks days with a devotional.</p></div>
          <Day f={f} day={day} key={day.day} /></div></section>
        <section className="mt-8"><h2 className="text-xl">Every reading</h2>
          <ol className="mt-2 divide-y divide-line">{f.plan.days.map((d) => { const p = f.progress.get(d.day); return <li key={d.day}><button type="button" onClick={() => { setPicked(d.day); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="flex min-h-14 w-full items-center gap-4 text-left">
            <span className={cx("grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold", p?.read_at ? "bg-blue text-white" : "text-[#48647a] ring-1 ring-silver")}>{p?.read_at ? <Check className="size-4" /> : d.day}</span>
            <span className="min-w-0 flex-1"><span className="block font-semibold text-navy">{formatReference({ ...d, verse_start: null })}</span><span className="block truncate text-sm text-quiet">{d.theme}</span></span>
            <span className="text-sm text-quiet">{[p?.soap_at && "SOAP", p?.prayed_at && "Prayed"].filter(Boolean).join(", ")}</span></button></li>; })}</ol></section>
      </>}
      <section className="mt-10"><h2 className="text-xl">{f ? "Repeat or choose another" : "Available plans"}</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">{plans.filter((p) => !p.retired).map((p) => { const n = past?.filter((e) => e.plan_id === p.id).length ?? 0; return <Card key={p.id}><h3 className="text-lg">{p.title}</h3><p className="mt-1 text-quiet">{p.days.length} days{n ? `. Completed ${n === 1 ? "once" : `${n} times`}` : ""}</p><p className="mt-2 text-ink">{p.description}</p>
          <Button className="mt-4" variant={f ? "outline" : "primary"} onClick={() => void begin(p.id, p.title)}>{f?.plan.id === p.id ? "Start again from day 1" : "Start this plan"}</Button></Card>; })}</div>
        <p className="mt-4 text-ink">Beginning or ending 30 days? <Link className="font-semibold text-blue underline" href="/journal/entry?type=growth_plan&new=1">Write my growth plan</Link>, <Link className="font-semibold text-blue underline" href="/journal/entry?type=commitment&new=1">make my commitment</Link>, or <Link className="font-semibold text-blue underline" href="/journal/entry?type=faith_reflection&new=1">look back on 30 days</Link>.</p></section>
    </>
  );
}
function Step({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) {
  // Answers the tap at once; the stored value follows a moment later.
  const [v, setV] = useState(on);
  useEffect(() => setV(on), [on]);
  return <label className="flex min-h-11 cursor-pointer items-center gap-3 font-medium text-navy"><input type="checkbox" className="size-5 accent-[#1f6b96]" checked={v} onChange={(e) => { setV(e.target.checked); set(e.target.checked); }} />{label}</label>;
}
function Day({ f, day }: { f: Following; day: NonNullable<Following["next"]> }) {
  const { db } = useApp();
  const p = f.progress.get(day.day), n = f.plan.days.length, e = f.enrollment.id;
  const soap = useRows("soap_reflections", (r) => r.enrollment_id === e && r.plan_day === day.day, [e, day.day])?.[0];
  const step = (s: "read_at" | "soap_at" | "prayed_at", label: string) => <Step key={s} label={label} on={Boolean(p?.[s])} set={(v) => void setStep(db, e, day.day, s, v, n)} />;
  const at = `b=${day.book_id}&c=${day.chapter}`;
  return (
    <div className="rounded-2xl bg-white p-5"><p className="font-semibold text-blue">Day {day.day}</p><h2 className="text-2xl">{formatReference({ ...day, verse_start: null })}</h2><p className="text-ink">{day.theme}</p>
      <div className="mt-3">{step("read_at", "Passage read")}{step("soap_at", "SOAP entry completed")}{step("prayed_at", "Prayer completed")}</div>
      <div className="mt-3 flex flex-wrap gap-2"><LinkButton href={`/bible?${at}&plan=${e}&day=${day.day}`}><BookOpen className="size-4" />Read</LinkButton>
        <LinkButton variant="soft" href={soap ? entryHref("soap", soap.id) : `/journal/entry?type=soap&new=1&${at}&plan=${e}&day=${day.day}`}><PenLine className="size-4" />{soap ? "Open devotional" : "Devotional"}</LinkButton>
        <LinkButton variant="soft" href={`/prayer/request?new=1&${at}`}><HandHeart className="size-4" />Pray</LinkButton></div></div>
  );
}
export default function Page() { return <Suspense><Plan /></Suspense>; }
