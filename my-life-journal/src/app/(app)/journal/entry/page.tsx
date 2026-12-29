"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { useApp } from "@/components/app";
import { EntryEditor, type NewEntry } from "@/components/entry/entry-editor";
import { Empty, LinkButton } from "@/components/ui";
import { passageFrom } from "@/lib/bible/reference";
import { TEMPLATES, type EntryType } from "@/lib/content/templates";
import { dayOf, monthStart, weekStart } from "@/lib/dates";
import { newId } from "@/lib/db/local";
import { usePlans } from "@/lib/plans";

function Entry() {
  const q = useSearchParams();
  const { db } = useApp();
  const plans = usePlans();
  const type = q.get("type") as EntryType;
  const known = type in TEMPLATES;
  const enrollmentId = q.get("plan"), day = Number(q.get("day")) || null, date = /^\d{4}-\d\d-\d\d$/.test(q.get("date") ?? "") ? q.get("date")! : dayOf();
  const [fresh] = useState(() => new Set<string>());
  const id = useMemo(() => { const x = q.get("id"); if (x) return x; const n = newId(); fresh.add(n); return n; }, [q, fresh]);
  const isNew = fresh.has(id);
  // One page per plan day, week and month: coming back opens the page already started.
  const found = useLiveQuery(async () => {
    if (!known || q.get("id")) return { for: id, id: "" };
    let row: { id: string } | undefined;
    if (type === "soap" && enrollmentId && day) row = (await db.rows("soap_reflections").toArray()).find((r) => r.enrollment_id === enrollmentId && r.plan_day === day);
    if (type === "weekly") row = (await db.rows("weekly_reflections").toArray()).find((r) => r.week_start === weekStart(date));
    if (type === "monthly") row = (await db.rows("monthly_reflections").toArray()).find((r) => r.month_start === monthStart(date));
    return { for: id, id: row?.id ?? "" };
  }, [db, id, known]);
  const enrollment = useLiveQuery(async () => (enrollmentId ? (await db.rows("plan_enrollments").get(enrollmentId)) ?? null : null), [db, enrollmentId]);
  if (!known) return <Empty title="Page not found" action={<LinkButton href="/journal">Open my journal</LinkButton>} />;
  if (!found || found.for !== id || enrollment === undefined) return null;
  const plan = plans.find((p) => p.id === enrollment?.plan_id);
  const theme = plan?.days.find((d) => d.day === day)?.theme;
  const initial: NewEntry = { passage: passageFrom(q), enrollmentId: enrollment ? enrollmentId : null, day: enrollment ? day : null, planDays: plan?.days.length ?? 30, title: theme ?? "", date };
  const open = found.id || id;
  return <EntryEditor key={open} type={type} id={open} isNew={isNew && !found.id} initial={initial} />;
}
export default function Page() { return <Suspense><Entry /></Suspense>; }
