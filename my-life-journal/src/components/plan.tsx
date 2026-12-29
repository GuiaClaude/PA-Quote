"use client";
import { Check } from "lucide-react";
import { useMemo } from "react";
import type { PlanDay } from "@/lib/content/plan";
import type { Local } from "@/lib/db/types";
import { usePlans, type Plan } from "@/lib/plans";
import { useRows } from "./app";
import { cx } from "./ui";

export interface Following { enrollment: Local<"plan_enrollments">; plan: Plan; progress: Map<number, Local<"plan_progress">>; read: number; next: PlanDay | null }
/** The plan being followed now. undefined while loading, null when none is. */
export function useFollowing(): Following | null | undefined {
  const plans = usePlans();
  const enrollments = useRows("plan_enrollments");
  const steps = useRows("plan_progress");
  return useMemo(() => {
    if (!enrollments || !steps) return undefined;
    const enrollment = enrollments.filter((e) => e.active).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    const plan = enrollment && plans.find((p) => p.id === enrollment.plan_id);
    if (!plan) return null;
    const progress = new Map(steps.filter((s) => s.enrollment_id === enrollment.id).map((s) => [s.day, s]));
    return { enrollment, plan, progress, read: plan.days.filter((d) => progress.get(d.day)?.read_at).length, next: plan.days.find((d) => !progress.get(d.day)?.read_at) ?? null };
  }, [plans, enrollments, steps]);
}

/** The path through a plan: one stone per day. */
export function PlanPath({ f, onDay, selected }: { f: Following; onDay?: (d: PlanDay) => void; selected?: number }) {
  return (
    <ol className="grid grid-cols-[repeat(10,minmax(0,1fr))] gap-1.5 sm:gap-2" aria-label={`${f.read} of ${f.plan.days.length} days read`}>
      {f.plan.days.map((d) => {
        const p = f.progress.get(d.day), read = Boolean(p?.read_at), now = f.next?.day === d.day;
        const cls = cx("relative grid aspect-square w-full place-items-center rounded-full text-sm font-semibold tabular-nums transition-colors max-w-11 mx-auto",
          read ? "bg-blue text-white" : now ? "bg-white text-navy ring-2 ring-blue" : "bg-white text-[#48647a] ring-1 ring-silver", selected === d.day && "outline-3 outline-offset-2 outline-navy");
        const body = <>{read ? <Check className="size-4" strokeWidth={3} /> : d.day}{p?.soap_at && <span className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-white bg-navy" />}</>;
        const label = `Day ${d.day}, ${d.theme}${read ? ", read" : now ? ", next" : ""}`;
        return <li key={d.day}>{onDay ? <button type="button" aria-label={label} aria-pressed={selected === d.day} onClick={() => onDay(d)} className={cls}>{body}</button> : <span aria-label={label} role="img" className={cls}>{body}</span>}</li>;
      })}
    </ol>
  );
}
