"use client";
import { useEffect, useState } from "react";
import { DEFAULT_PLAN, type PlanDay, type ReadingPlan } from "./content/plan";
import { cloudEnabled, supabase } from "./supabase";

const KEY = "mlj:plans";
let loading: Promise<ReadingPlan[]> | null = null;
const saved = (): ReadingPlan[] => {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as ReadingPlan[] | null; if (v?.length) return v; } catch { /* use the shipped plan */ }
  return [DEFAULT_PLAN];
};
async function load(): Promise<ReadingPlan[]> {
  if (!cloudEnabled) return [DEFAULT_PLAN];
  const { data, error } = await supabase().from("reading_plans").select("id,slug,title,description,reading_plan_days(day,book_id,chapter,theme)").eq("published", true).order("sort_order");
  if (error) { loading = null; return saved(); }
  const plans = data.map((p) => ({ ...p, days: (p.reading_plan_days as PlanDay[]).sort((a, b) => a.day - b.day) })).filter((p) => p.days.length);
  // A plan someone is following stays readable even if the owner unpublishes it.
  const old = saved().filter((o) => !plans.some((p) => p.id === o.id)).map((o) => ({ ...o, retired: true }));
  localStorage.setItem(KEY, JSON.stringify([...plans, ...old]));
  return [...plans, ...old];
}
export type Plan = ReadingPlan & { retired?: boolean };
/** Published reading plans; the last known copy when offline. */
export function usePlans(): Plan[] {
  const [plans, set] = useState<Plan[]>([DEFAULT_PLAN]);
  useEffect(() => { set(saved()); void (loading ??= load()).then(set); }, []);
  return plans;
}
export const forgetPlans = () => { loading = null; };
