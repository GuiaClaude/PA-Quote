import { timingSafeEqual } from "node:crypto";
import * as webpush from "web-push";
import { buildReminder, isDue, localParts, type ReminderPrefs } from "@/lib/reminders";
import { fail, serviceClient } from "@/lib/server/supabase";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

/** Only real browser push services, so a stored address cannot point this server elsewhere. */
const PUSH_HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com|[a-z0-9.-]+\.push\.apple\.com)$/;

function authorized(req: Request) {
  const want = process.env.CRON_SECRET, got = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!want || want.length < 16) return false;
  const a = Buffer.from(want), b = Buffer.from(got);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Call every 10 to 30 minutes. See README, "Reminders". */
export async function GET(req: Request) {
  if (!authorized(req)) return fail(401, "Not allowed");
  const sb = serviceClient();
  const { NEXT_PUBLIC_VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv, VAPID_SUBJECT: subject } = process.env;
  if (!sb || !pub || !priv || !subject) return fail(503, "Reminders are not configured");
  webpush.setVapidDetails(subject, pub, priv);
  const now = new Date();
  let considered = 0, sent = 0, expired = 0;

  for (let from = 0; ; from += 500) {
    const { data: prefs, error } = await sb.from("notification_preferences").select().eq("enabled", true).order("id").range(from, from + 499);
    if (error) throw error;
    if (!prefs.length) break;
    const { data: zones } = await sb.from("profiles").select("id,timezone").in("id", prefs.map((p) => p.id));
    const tz = new Map((zones ?? []).map((z) => [z.id as string, z.timezone as string]));
    const due = prefs.filter((p) => isDue(p as ReminderPrefs, now, tz.get(p.id) ?? "UTC"));
    for (let i = 0; i < due.length; i += 10) await Promise.all(due.slice(i, i + 10).map(async (p) => {
      considered++;
      const uid = p.id as string;
      const { date, weekday } = localParts(now, tz.get(uid) ?? "UTC");
      const { data: subs } = await sb.from("push_subscriptions").select().eq("user_id", uid);
      if (!subs?.length) return;
      const weekAgo = new Date(now.getTime() - 6 * 86400_000).toISOString().slice(0, 10);
      const count = async (q: PromiseLike<{ count: number | null }>) => ((await q).count ?? 0) > 0;
      const head = { count: "exact" as const, head: true };
      const { data: last } = await sb.from("reading_progress").select("last_read_at").eq("user_id", uid).order("last_read_at", { ascending: false }).limit(1);
      const state = {
        readToday: Boolean(last?.[0]) && localParts(new Date(last![0].last_read_at), tz.get(uid) ?? "UTC").date === date,
        practicedToday: await count(sb.from("memory_practices").select("id", head).eq("user_id", uid).eq("practiced_on", date)),
        hasVerses: await count(sb.from("memory_verses").select("id", head).eq("user_id", uid)),
        unfinished: await count(sb.from("soap_reflections").select("id", head).eq("user_id", uid).eq("finished", false).gte("entry_date", weekAgo)),
        reflectedThisWeek: await count(sb.from("weekly_reflections").select("id", head).eq("user_id", uid).gte("entry_date", weekAgo)),
      };
      const msg = buildReminder(p as ReminderPrefs, state, weekday);
      if (!msg) return;
      // Claim the day before sending: overlapping runs cannot send twice.
      const claim = await sb.from("reminder_log").insert({ user_id: uid, local_date: date });
      if (claim.error) return;
      for (const s of subs) {
        if (!PUSH_HOSTS.test(new URL(s.endpoint).hostname)) continue;
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg), { TTL: 3 * 3600, timeout: 8000 });
          sent++;
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) { expired++; await sb.from("push_subscriptions").delete().eq("id", s.id); }
          else console.error("Push failed", code ?? (e as Error).message);
        }
      }
    }));
    if (prefs.length < 500) break;
  }
  await sb.from("reminder_log").delete().lt("local_date", new Date(now.getTime() - 14 * 86400_000).toISOString().slice(0, 10));
  return Response.json({ considered, sent, expired });
}
