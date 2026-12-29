"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowRight, BookHeart, BookOpen, Feather, HandHeart, PenLine, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useApp, useProfile, useRows } from "@/components/app";
import { PassageQuote } from "@/components/passage";
import { PlanPath, useFollowing } from "@/components/plan";
import { SyncBadge } from "@/components/shell/shell";
import { Button, Card, cx, LinkButton } from "@/components/ui";
import { formatReference, passageHref } from "@/lib/bible/reference";
import { reflectionOfDay, verseOfDay } from "@/lib/content/daily";
import { DEFAULT_PLAN } from "@/lib/content/plan";
import { entryHref, hasContent } from "@/lib/content/templates";
import { addDays, dayOf, daysBetween, longDate, mediumDate, relativeDay, weekStart } from "@/lib/dates";
import { allPages } from "@/lib/library";
import { startPlan } from "@/lib/plan-actions";

/** Today, kept right when the app stays open past midnight. */
function useToday() {
  const [d, set] = useState(() => dayOf());
  useEffect(() => { const t = setInterval(() => set(dayOf()), 30_000); return () => clearInterval(t); }, []);
  return d;
}

export default function Home() {
  const { db } = useApp();
  const router = useRouter();
  const [profile] = useProfile();
  const today = useToday();
  const f = useFollowing();
  const reading = useRows("reading_progress");
  const pages = useLiveQuery(() => allPages(db), [db]);
  const h = new Date().getHours();
  const last = reading?.filter((r) => r.last_read_at).sort((a, b) => b.last_read_at.localeCompare(a.last_read_at))[0];
  const soap = pages?.filter((p) => p.type === "soap" && p.row.entry_date === today)[0];
  const name = profile.display_name.trim().split(/\s+/)[0];
  const planLink = f?.next ? `/bible?b=${f.next.book_id}&c=${f.next.chapter}&plan=${f.enrollment.id}&day=${f.next.day}` : "";

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-quiet">{longDate(today)}</p>
          <h1 className="mt-0.5 text-3xl sm:text-4xl">{h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"}{name ? `, ${name}` : ""}</h1>
        </div>
        <div className="lg:hidden"><SyncBadge /></div>
      </header>

      <section aria-label="Today’s reading" className="overflow-hidden rounded-3xl bg-powder">
        <div className="grid gap-7 p-5 sm:p-8 md:grid-cols-[1fr_1.05fr] md:items-center">
          <div>
            {f === undefined ? <div className="h-40" /> : f?.next ? <>
              <p className="font-semibold text-blue">Today’s reading, day {f.next.day} of {f.plan.days.length}</p>
              <h2 className="mt-1.5 text-[2rem] leading-tight">{formatReference({ ...f.next, verse_start: null })}</h2>
              <p className="mt-1 text-lg text-ink">{f.next.theme}</p>
              <div className="mt-6 flex flex-wrap gap-2.5"><LinkButton href={planLink}><BookOpen className="size-4" />Read now</LinkButton>
                {last && !(last.book_id === f.next.book_id && last.chapter === f.next.chapter) && <LinkButton variant="outline" href={passageHref({ book_id: last.book_id, chapter: last.chapter, verse_start: last.last_verse > 1 ? last.last_verse : null })}>Continue {formatReference(last)}</LinkButton>}</div>
            </> : f ? <>
              <p className="font-semibold text-blue">{f.plan.title}</p>
              <h2 className="mt-1.5 text-[2rem] leading-tight">You finished the path</h2>
              <p className="mt-2 text-ink">Take time to look back without rushing, then choose where to go next.</p>
              <div className="mt-6 flex flex-wrap gap-2.5"><LinkButton href="/journal/entry?type=faith_reflection&new=1">Write my 30-day reflection</LinkButton><LinkButton variant="outline" href="/plan">Repeat or choose a plan</LinkButton></div>
            </> : <>
              <p className="font-semibold text-blue">A gentle place to begin</p>
              <h2 className="mt-1.5 text-[2rem] leading-tight">{DEFAULT_PLAN.title}</h2>
              <p className="mt-2 text-ink">One chapter a day, starting with the Gospel of John. Miss a day and simply pick up where you left off.</p>
              <div className="mt-6 flex flex-wrap gap-2.5"><Button onClick={async () => { await startPlan(db, DEFAULT_PLAN.id); }}>Start the plan</Button>
                {last ? <LinkButton variant="outline" href={passageHref({ book_id: last.book_id, chapter: last.chapter, verse_start: last.last_verse > 1 ? last.last_verse : null })}>Continue {formatReference(last)}</LinkButton> : <LinkButton variant="outline" href="/bible">Open the Bible</LinkButton>}</div>
            </>}
          </div>
          {f ? <div>
            <PlanPath f={f} onDay={(d) => router.push(`/plan?day=${d.day}`)} />
            <p className="mt-4 flex justify-between text-sm text-[#3d5a70]"><span>{f.read} of {f.plan.days.length} days read</span><Link href="/plan" className="font-semibold text-navy underline">See the whole plan</Link></p>
          </div> : f === null && <figure className="rounded-2xl bg-white p-6"><PassageQuote passage={verseOfDay(today)} /></figure>}
        </div>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <h2 className="flex items-center gap-2 text-xl"><PenLine className="size-5 text-blue" />Today’s devotional</h2>
          {soap ? <>
            <p className="mt-2 text-ink">{soap.row.title || formatReference({ book_id: soap.row.book_id ?? null, chapter: soap.row.chapter ?? null, verse_start: soap.row.verse_start, verse_end: soap.row.verse_end }) || "Untitled page"}. {soap.row.finished ? "Finished." : hasContent(soap.row.sections) ? "You have started writing." : "Open and waiting for you."}</p>
            <LinkButton className="mt-5" variant={soap.row.finished ? "outline" : "primary"} href={entryHref("soap", soap.row.id)}>{soap.row.finished ? "Read it again" : "Keep writing"}</LinkButton>
          </> : <>
            <p className="mt-2 text-ink">Scripture, Observation, Application, Prayer. A few honest lines are enough.</p>
            <LinkButton className="mt-5" href={f?.next ? `/journal/entry?type=soap&new=1&plan=${f.enrollment.id}&day=${f.next.day}&b=${f.next.book_id}&c=${f.next.chapter}` : "/journal/entry?type=soap&new=1"}>Begin today’s page</LinkButton>
          </>}
        </Card>
        <Card>
          <h2 className="flex items-center gap-2 text-xl"><Feather className="size-5 text-blue" />A thought for today</h2>
          <p className="mt-2 font-serif text-lg leading-8 text-navy">{reflectionOfDay(today)}</p>
          <div className="mt-5 flex flex-wrap gap-2"><LinkButton variant="soft" href="/journal/entry?type=gratitude&new=1">Write a gratitude</LinkButton>{weekStart(today) === today || new Date().getDay() === 6 ? <LinkButton variant="soft" href="/journal/entry?type=weekly&new=1">Reflect on my week</LinkButton> : null}</div>
        </Card>
      </div>

      {f && <Card className="sm:p-8"><h2 className="mb-3 text-xl">Scripture of the Day</h2><PassageQuote passage={verseOfDay(today)} /></Card>}

      <div className="grid gap-6 md:grid-cols-2"><Prayers today={today} /><Activity today={today} days={useMemo(() => new Map(pages?.reduce<[string, number][]>((a, p) => { a.push([p.row.entry_date, 1]); return a; }, []) ?? []), [pages])} recent={pages?.slice(0, 3)} /></div>

      <nav aria-label="More" className="grid gap-3 sm:grid-cols-2 lg:hidden">
        <More href="/memory" title="Verses I Keep in My Heart" text="Practice the Scriptures you are learning" icon={<BookHeart />} />
        <More href="/companion" title="My Faith Companion" text="Ask a question about a passage" icon={<Sparkles />} />
      </nav>
    </div>
  );
}

function More({ href, title, text, icon }: { href: string; title: string; text: string; icon: React.ReactNode }) {
  return <Link href={href} className="flex items-center gap-4 rounded-2xl border border-line bg-white p-4"><span className="text-blue [&_svg]:size-6">{icon}</span><span className="flex-1"><span className="block font-semibold text-navy">{title}</span><span className="text-sm text-quiet">{text}</span></span><ArrowRight className="size-5 text-quiet" /></Link>;
}

function Prayers({ today }: { today: string }) {
  const prayers = useRows("prayer_requests");
  const updates = useRows("prayer_updates");
  const answered = useRows("answered_prayers");
  const waiting = useMemo(() => {
    const latest = new Map<string, string>();
    for (const u of updates ?? []) if (u.noted_on > (latest.get(u.prayer_id) ?? "")) latest.set(u.prayer_id, u.noted_on);
    return (prayers ?? []).filter((p) => p.status === "ongoing" || p.status === "waiting").map((p) => ({ p, since: latest.get(p.id) ?? p.requested_on })).sort((a, b) => a.since.localeCompare(b.since)).slice(0, 3);
  }, [prayers, updates]);
  const praise = (answered ?? []).filter((a) => daysBetween(a.answered_on, today) <= 60 && ["answered", "archived"].includes(prayers?.find((p) => p.id === a.prayer_id)?.status ?? "")).sort((a, b) => b.answered_on.localeCompare(a.answered_on)).slice(0, 2);
  return (
    <Card>
      <div className="flex items-center justify-between"><h2 className="flex items-center gap-2 text-xl"><HandHeart className="size-5 text-blue" />Prayers</h2><Link href="/prayer" className="font-semibold text-blue underline">Open list</Link></div>
      {waiting.length ? <ul className="mt-3 divide-y divide-line">{waiting.map(({ p, since }) => <li key={p.id}><Link href={`/prayer/request?id=${p.id}`} className="flex min-h-12 items-center justify-between gap-3 py-2"><span className="min-w-0 truncate font-medium text-navy">{p.title || "Untitled prayer"}</span><span className="shrink-0 text-sm text-quiet">{relativeDay(since)}</span></Link></li>)}</ul>
        : <><p className="mt-2 text-quiet">No open prayer requests. Write down what is on your heart and follow it here.</p><LinkButton variant="soft" className="mt-4" href="/prayer/request?new=1">Add a prayer</LinkButton></>}
      {praise.length > 0 && <div className="mt-4 rounded-2xl bg-powder/60 p-4"><h3 className="text-base">Recently answered</h3><ul className="mt-1">{praise.map((a) => { const p = prayers?.find((x) => x.id === a.prayer_id); return p && <li key={a.id}><Link className="block py-1 text-ink hover:underline" href={`/prayer/request?id=${p.id}`}>{p.title || "Untitled prayer"}, {mediumDate(a.answered_on)}</Link></li>; })}</ul></div>}
    </Card>
  );
}

function Activity({ today, days, recent }: { today: string; days: Map<string, number>; recent?: Awaited<ReturnType<typeof allPages>> }) {
  const start = addDays(weekStart(today), -28);
  const cells = Array.from({ length: 35 }, (_, i) => addDays(start, i));
  const n = cells.filter((d) => days.has(d)).length;
  return (
    <Card>
      <div className="flex items-center justify-between"><h2 className="text-xl">My writing</h2><Link href="/journal" className="font-semibold text-blue underline">Open journal</Link></div>
      <div className="mt-4 flex gap-6">
        <div role="img" aria-label={`You wrote on ${n} ${n === 1 ? "day" : "days"} in the last five weeks`} className="grid shrink-0 grid-cols-7 gap-1.5 self-start">
          {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <span key={i} className="text-center text-xs text-quiet">{d}</span>)}
          {cells.map((d) => <span key={d} title={mediumDate(d)} className={cx("size-5 rounded-md", days.has(d) ? "bg-blue" : d > today ? "bg-transparent" : "bg-powder", d === today && "ring-2 ring-navy ring-offset-1")} />)}
        </div>
        <ul className="min-w-0 flex-1 space-y-1">{recent?.length ? recent.map((x) => <li key={x.row.id}><Link href={entryHref(x.type, x.row.id)} className="block py-1"><span className="block truncate font-medium text-navy">{x.row.title || "Untitled page"}</span><span className="text-sm text-quiet">{relativeDay(x.row.entry_date)}</span></Link></li>) : <li className="text-quiet">Days you write will fill in here.</li>}</ul>
      </div>
    </Card>
  );
}
