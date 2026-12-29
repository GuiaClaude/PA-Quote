"use client";
import { create, remove, stableId } from "@/lib/db/local";
import type { Local } from "@/lib/db/types";
import { addDays, dayOf, longDate, parseDay } from "@/lib/dates";
import { useApp } from "./app";
import { cx } from "./ui";
import { Check } from "lucide-react";

export function usePractice() {
  const { db } = useApp();
  return async (verse: string, day: string, on: boolean) => {
    const id = await stableId(verse, "practice", day);
    if (!on) await remove(db, "memory_practices", id);
    else if (!(await db.rows("memory_practices").get(id))) await create(db, "memory_practices", id, { verse_id: verse, practiced_on: day });
  };
}
/** One checkbox a day. */
export function PracticeDays({ verse, rows, days = 7 }: { verse: string; rows: Local<"memory_practices">[]; days?: number }) {
  const practice = usePractice();
  const today = dayOf(), done = new Set(rows.filter((r) => r.verse_id === verse).map((r) => r.practiced_on));
  return <div role="group" aria-label="Practiced on" className="grid grid-cols-7 gap-1.5">{Array.from({ length: days }, (_, i) => addDays(today, i - days + 1)).map((d) => {
    const on = done.has(d);
    return <button key={d} type="button" role="checkbox" aria-checked={on} aria-label={`Practiced ${d === today ? "today" : longDate(d)}`} onClick={() => void practice(verse, d, !on)} className="flex flex-col items-center gap-1 py-1 text-xs text-quiet">
      <span className={cx(d === today && "font-bold text-navy")}>{d === today ? "Today" : parseDay(d).toLocaleDateString(undefined, { weekday: "short" })}</span>
      <span className={cx("grid size-9 place-items-center rounded-full", on ? "bg-blue text-white" : d === today ? "bg-white ring-2 ring-blue" : "bg-white ring-1 ring-silver")}>{on && <Check className="size-4" strokeWidth={3} />}</span></button>;
  })}</div>;
}
