"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { addDays, dayOf, longDate, monthName, monthStart, parseDay, weekStart } from "@/lib/dates";
import { cx, IconButton } from "./ui";

export function Calendar({ count, selected, onSelect }: { count: Map<string, number>; selected: string; onSelect: (d: string) => void }) {
  const [month, setMonth] = useState(monthStart(selected));
  const today = dayOf(), start = weekStart(month);
  const move = (n: number) => { const d = parseDay(month); d.setMonth(d.getMonth() + n); setMonth(dayOf(d)); };
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i)).filter((d, i) => i < 35 || d.slice(0, 7) <= month.slice(0, 7));
  const rows = days.length > 35 && days[35].slice(0, 7) !== month.slice(0, 7) ? days.slice(0, 35) : days;
  return (
    <div className="rounded-3xl border border-line bg-white p-3 sm:p-5">
      <div className="flex items-center justify-between"><IconButton label="Previous month" onClick={() => move(-1)}><ChevronLeft /></IconButton><h2 className="text-lg" aria-live="polite">{monthName(month)}</h2><IconButton label="Next month" onClick={() => move(1)}><ChevronRight /></IconButton></div>
      <div className="mt-2 grid grid-cols-7 text-center text-sm font-semibold text-quiet" aria-hidden="true">{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <span key={d} className="py-1">{d}</span>)}</div>
      <div className="grid grid-cols-7 gap-1">
        {rows.map((d) => {
          const n = count.get(d) ?? 0, out = d.slice(0, 7) !== month.slice(0, 7);
          return <button key={d} type="button" aria-pressed={d === selected} aria-label={`${longDate(d)}${n ? `, ${n} ${n === 1 ? "page" : "pages"}` : ""}`} onClick={() => onSelect(d)}
            className={cx("flex min-h-12 flex-col items-center justify-center rounded-xl tabular-nums sm:min-h-14", d === selected ? "bg-navy text-white" : n ? "bg-powder font-semibold text-navy" : "hover:bg-mist", out && d !== selected && "text-[#5f7789]", d === today && d !== selected && "ring-2 ring-blue")}>
            {Number(d.slice(8))}<span className={cx("mt-0.5 flex h-1.5 gap-0.5")}>{Array.from({ length: Math.min(n, 3) }, (_, i) => <span key={i} className={cx("size-1.5 rounded-full", d === selected ? "bg-sky" : "bg-blue")} />)}</span></button>;
        })}
      </div>
    </div>
  );
}
