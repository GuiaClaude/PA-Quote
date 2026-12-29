"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { importFrom, JournalDB, upsert } from "@/lib/db/local";
import { SyncEngine, type SyncStatus } from "@/lib/db/sync";
import { TABLES, type Local, type TableName, type Tables } from "@/lib/db/types";
import { cloudEnabled, supabase } from "@/lib/supabase";
import { DEFAULT_TRANSLATION } from "@/lib/bible/translations";

export interface Person { id: string; email: string; name: string }
interface AppState {
  phase: "loading" | "signed-out" | "ready";
  person: Person | null;
  db: JournalDB;
  sync: SyncEngine | null;
  /** True once someone opened a password-recovery link. */
  recovering: boolean;
  signOut: () => Promise<void>;
}
const Ctx = createContext<AppState | null>(null);
const LAST = "mlj:last-person";
export const DEVICE_ID = "local";

const remembered = (): Person | null => {
  try { return JSON.parse(localStorage.getItem(LAST) ?? "null"); } catch { return null; }
};

export function AppProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<AppState["phase"]>("loading");
  const [session, setSession] = useState<{ person: Person; db: JournalDB; sync: SyncEngine | null } | null>(null);
  const [recovering, setRecovering] = useState(false);

  useEffect(() => {
    let current: { person: Person; db: JournalDB; sync: SyncEngine | null } | null = null;
    const open = (person: Person) => {
      if (current?.person.id === person.id) return;
      void current?.sync?.stop();
      const db = new JournalDB(person.id);
      const sync = cloudEnabled ? new SyncEngine(db, supabase()) : null;
      sync?.start();
      current = { person, db, sync };
      setSession(current);
      setPhase("ready");
      // Asks the browser not to clear the journal when space runs low.
      void navigator.storage?.persist?.().catch(() => {});
    };
    if (!cloudEnabled) { open({ id: DEVICE_ID, email: "", name: "" }); return; }

    // A hash from an e-mail link is read before Supabase clears it.
    if (/type=recovery/.test(location.hash)) setRecovering(true);
    const { data } = supabase().auth.onAuthStateChange((event, s) => {
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      if (s) {
        const m = s.user.user_metadata as { display_name?: string; full_name?: string };
        const person = { id: s.user.id, email: s.user.email ?? "", name: m.display_name ?? m.full_name ?? "" };
        localStorage.setItem(LAST, JSON.stringify(person));
        open(person);
        return;
      }
      if (event === "SIGNED_OUT") {
        localStorage.removeItem(LAST);
        void current?.sync?.stop();
        current = null; setSession(null); setPhase("signed-out");
        return;
      }
      // No usable session. Without internet an expired one cannot be renewed, so
      // the person who was signed in keeps access to the copy on this device.
      const last = remembered();
      if (last && !navigator.onLine) open(last);
      else { setSession(null); setPhase("signed-out"); }
    });
    return () => { data.subscription.unsubscribe(); void current?.sync?.stop(); };
  }, []);

  const signOut = useCallback(async () => {
    if (!session) return;
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      const sub = await reg?.pushManager?.getSubscription();
      if (sub) { await supabase().from("push_subscriptions").delete().eq("endpoint", sub.endpoint); await sub.unsubscribe(); }
    } catch { /* reminders are best effort; signing out is not */ }
    await session.sync?.stop();
    await session.db.delete(); // nothing private stays behind on a shared device
    await supabase().auth.signOut({ scope: "local" });
  }, [session]);

  return <Ctx.Provider value={{ phase, person: session?.person ?? null, db: session?.db as JournalDB, sync: session?.sync ?? null, recovering, signOut }}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const c = useContext(Ctx);
  if (!c) throw new Error("AppProvider is missing");
  return c;
}
const IDLE: SyncStatus = { state: "idle", pending: 0, lastSyncedAt: null, message: "" };
const none = () => () => {};
export function useSync(): SyncStatus {
  const { sync } = useApp();
  return useSyncExternalStore(sync?.subscribe ?? none, sync?.snapshot ?? (() => IDLE), () => IDLE);
}

/** Live rows of one table; undefined while loading. Re-renders on any change, including from sync. */
export function useRows<T extends TableName>(t: T, filter?: (r: Local<T>) => boolean, deps: unknown[] = []): Local<T>[] | undefined {
  const { db } = useApp();
  return useLiveQuery(() => { const c = db.rows(t).toCollection(); return (filter ? c.filter(filter) : c).toArray(); }, [db, t, ...deps]);
}
/** One live row; undefined while loading, null when it does not exist. */
export function useRow<T extends TableName>(t: T, id: string | null | undefined): Local<T> | null | undefined {
  const { db } = useApp();
  return useLiveQuery(async () => (id ? ((await db.rows(t).get(id)) ?? null) : null), [db, t, id]);
}

type Profile = Omit<Tables["profiles"], "id" | "rev" | "created_at" | "client_updated_at">;
type Prefs = Omit<Tables["notification_preferences"], "id" | "rev" | "created_at" | "client_updated_at">;
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
export function useProfile(): [Profile, (p: Partial<Profile>) => Promise<void>] {
  const { db, person } = useApp();
  const row = useRow("profiles", person?.id);
  const defaults: Profile = { display_name: person?.name ?? "", avatar: "", preferred_translation: DEFAULT_TRANSLATION, timezone: zone(), ai_consent: false, ai_history: false };
  return [row ?? defaults, (p) => upsert(db, "profiles", person!.id, defaults, p)];
}
const PREFS: Prefs = { enabled: false, devotional_time: "07:00", bible_reading: true, prayer: true, memorization: false, weekly_reflection: true, weekly_day: 0, unfinished_entries: false };
export function usePrefs(): [Prefs, (p: Partial<Prefs>) => Promise<void>] {
  const { db, person } = useApp();
  return [useRow("notification_preferences", person?.id) ?? PREFS, (p) => upsert(db, "notification_preferences", person!.id, PREFS, p)];
}

/** Writing made in device-only mode, before accounts were available. */
export async function deviceJournal(): Promise<{ count: number; move: (to: JournalDB) => Promise<number> } | null> {
  const { default: Dexie } = await import("dexie");
  if (!(await Dexie.exists(`mlj-${DEVICE_ID}`))) return null;
  const db = new JournalDB(DEVICE_ID);
  const counts = await Promise.all(TABLES.filter((t) => t !== "profiles" && t !== "notification_preferences").map((t) => db.rows(t).count()));
  const count = counts.reduce((a, b) => a + b, 0);
  return count ? { count, move: (to) => importFrom(db, to) } : null;
}
