export interface ReminderPrefs {
  enabled: boolean; devotional_time: string; bible_reading: boolean; prayer: boolean; memorization: boolean;
  weekly_reflection: boolean; weekly_day: number; unfinished_entries: boolean;
}
export interface ReminderState { readToday: boolean; practicedToday: boolean; hasVerses: boolean; unfinished: boolean; reflectedThisWeek: boolean }
/** How long after the chosen time a late job may still send. */
const WINDOW_MIN = 60;

export function localParts(now: Date, timeZone: string) {
  let f: Intl.DateTimeFormat;
  const o = { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" } as const;
  try { f = new Intl.DateTimeFormat("en-US", { ...o, timeZone }); } catch { f = new Intl.DateTimeFormat("en-US", { ...o, timeZone: "UTC" }); }
  const p = Object.fromEntries(f.formatToParts(now).map((x) => [x.type, x.value]));
  return {
    date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute),
    weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday),
  };
}
export function isDue(prefs: ReminderPrefs, now: Date, timeZone: string) {
  const [h, m] = prefs.devotional_time.split(":").map(Number);
  // Modulo a day, so 23:30 is still caught just after midnight.
  const late = (localParts(now, timeZone).minutes - (h * 60 + m) + 1440) % 1440;
  return prefs.enabled && late < WINDOW_MIN;
}

/**
 * One gentle message a day at most, built from whatever is switched on. It
 * never mentions missed days, and never includes anything the person wrote,
 * because it can appear on a lock screen.
 */
export function buildReminder(p: ReminderPrefs, s: ReminderState, weekday: number): { title: string; body: string; url: string } | null {
  if (p.weekly_reflection && weekday === p.weekly_day && !s.reflectedThisWeek)
    return { title: "A moment to look back", body: "Your weekly reflection page is ready whenever you are.", url: "/journal/entry?type=weekly&new=1" };
  const parts: string[] = [];
  if (p.bible_reading && !s.readToday) parts.push("Bible reading");
  if (p.prayer) parts.push("prayer");
  if (p.memorization && s.hasVerses && !s.practicedToday) parts.push("a verse to remember");
  if (parts.length) {
    const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0];
    return { title: "Your quiet time", body: `A few unhurried minutes for ${list}.`, url: parts[0] === "prayer" ? "/prayer" : parts[0] === "Bible reading" ? "/" : "/memory" };
  }
  if (p.unfinished_entries && s.unfinished) return { title: "Your journal is open", body: "A page you started is waiting, if you would like to return to it.", url: "/journal" };
  return null;
}
