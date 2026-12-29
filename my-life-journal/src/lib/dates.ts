/** Calendar days as YYYY-MM-DD in the person's own time, never UTC. */
export function dayOf(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export const parseDay = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export function addDays(s: string, n: number) { const d = parseDay(s); d.setDate(d.getDate() + n); return dayOf(d); }
export function weekStart(s: string) { return addDays(s, -parseDay(s).getDay()); }
export const monthStart = (s: string) => `${s.slice(0, 7)}-01`;
export const daysBetween = (a: string, b: string) => Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 86_400_000);

const fmt = (o: Intl.DateTimeFormatOptions) => (s: string) => parseDay(s).toLocaleDateString(undefined, o);
export const longDate = fmt({ weekday: "long", month: "long", day: "numeric" });
export const mediumDate = fmt({ month: "short", day: "numeric", year: "numeric" });
export const monthName = fmt({ month: "long", year: "numeric" });
export function relativeDay(s: string) {
  const n = daysBetween(s, dayOf());
  return n === 0 ? "Today" : n === 1 ? "Yesterday" : mediumDate(s);
}
