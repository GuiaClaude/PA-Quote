"use client";
import { BookHeart, BookOpen, CalendarCheck, CloudOff, CloudUpload, Cloud, HandHeart, Home, NotebookPen, RefreshCw, Settings2, Sparkles, UserRound, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { cloudEnabled, supabase } from "@/lib/supabase";
import { deviceJournal, useApp, useSync } from "../app";
import { Button, cx, useUi } from "../ui";
import { Mark } from "./logo";
import { Welcome } from "./welcome";

const MAIN = [
  { href: "/", label: "Home", icon: Home }, { href: "/bible", label: "Bible", icon: BookOpen }, { href: "/journal", label: "Journal", icon: NotebookPen },
  { href: "/prayer", label: "Prayer", icon: HandHeart }, { href: "/profile", label: "Profile", icon: UserRound },
];
const MORE = [
  { href: "/plan", label: "Reading plan", icon: CalendarCheck }, { href: "/memory", label: "Verses to remember", icon: BookHeart }, { href: "/companion", label: "My Faith Companion", icon: Sparkles },
];
const on = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));

export function useAdmin() {
  const { person } = useApp();
  const [admin, set] = useState(false);
  useEffect(() => {
    set(false);
    if (cloudEnabled && person) void supabase().rpc("is_admin").then(({ data }) => set(data === true));
  }, [person]);
  return admin;
}

export function Shell({ children }: { children: ReactNode }) {
  const { phase, recovering } = useApp();
  const path = usePathname();
  const router = useRouter();
  useEffect(() => { if (recovering) router.replace("/reset"); }, [recovering, router]);
  if (phase === "loading" || recovering) return <div className="grid min-h-dvh place-items-center" role="status"><div className="text-center"><Mark className="mx-auto size-14" /><p className="mt-4 text-quiet">Opening your journal…</p></div></div>;
  if (phase === "signed-out") return <Welcome />;
  return (
    <div className="lg:pl-64">
      <a href="#main" className="fixed left-3 top-3 z-50 -translate-y-20 rounded-full bg-navy px-4 py-2 font-semibold text-white focus:translate-y-0">Skip to content</a>
      <Sidebar path={path} />
      <main id="main" key="main" className="mx-auto max-w-5xl px-4 pb-28 pt-[calc(1.25rem+env(safe-area-inset-top))] sm:px-6 lg:px-10 lg:pb-12 lg:pt-10">
        <MoveDeviceJournal />
        {children}
      </main>
      <nav aria-label="Main" className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {MAIN.map(({ href, label, icon: I }) => {
            const a = on(path, href) || (href === "/" && on(path, "/plan"));
            return <li key={href}><Link href={href} aria-current={a ? "page" : undefined} className={cx("flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-semibold", a ? "text-navy" : "text-quiet")}>
              <span className={cx("grid h-7 w-14 place-items-center rounded-full transition-colors", a && "bg-powder")}><I className="size-[1.35rem]" /></span>{label}</Link></li>;
          })}
        </ul>
      </nav>
    </div>
  );
}

function Sidebar({ path }: { path: string }) {
  const admin = useAdmin();
  const item = ({ href, label, icon: I }: (typeof MAIN)[number]) => {
    const a = on(path, href);
    return <li key={href}><Link href={href} aria-current={a ? "page" : undefined} className={cx("flex min-h-11 items-center gap-3 rounded-xl px-3 font-medium transition-colors", a ? "bg-powder text-navy" : "text-[#3d5a70] hover:bg-mist hover:text-navy")}><I className="size-5" />{label}</Link></li>;
  };
  return (
    <aside className="no-print fixed inset-y-0 left-0 z-40 hidden w-64 flex-col overflow-y-auto border-r border-line bg-white px-4 py-6 lg:flex">
      <Link href="/" className="mb-7 flex items-center gap-3 px-2"><Mark /><span className="leading-tight"><span className="block text-[1.05rem] font-extrabold tracking-tight text-navy">MY LIFE JOURNAL</span><span className="text-sm text-quiet">GuiaDigitals</span></span></Link>
      <nav aria-label="Main menu" className="flex-1">
        <ul className="space-y-1">{MAIN.slice(0, 4).map(item)}</ul>
        <ul className="mt-5 space-y-1 border-t border-line pt-5">{MORE.map(item)}</ul>
        <ul className="mt-5 space-y-1 border-t border-line pt-5">{item(MAIN[4])}{admin && item({ href: "/admin", label: "Admin", icon: Settings2 })}</ul>
      </nav>
      <div className="mt-6 px-2"><SyncBadge /></div>
    </aside>
  );
}

const ago = (t: number) => { const m = Math.round((Date.now() - t) / 60_000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : new Date(t).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }); };
export function SyncBadge() {
  const { sync } = useApp();
  const s = useSync();
  const { toast } = useUi();
  if (!sync) return <p className="flex items-start gap-2 text-sm text-quiet"><Cloud className="mt-0.5 size-4 shrink-0" />Saved on this device only</p>;
  const waiting = s.pending ? `${s.pending} ${s.pending === 1 ? "change" : "changes"} waiting` : "";
  const [icon, text] = s.state === "syncing" ? [<RefreshCw key="r" className="animate-spin" />, "Syncing…"]
    : s.state === "offline" ? [<CloudOff key="o" />, waiting ? `Offline. ${waiting}` : "Offline. Everything is saved here"]
    : s.state === "error" ? [<TriangleAlert key="e" />, s.message || "Could not sync"]
    : s.pending ? [<CloudUpload key="u" />, waiting] : [<Cloud key="c" />, s.lastSyncedAt ? `Synced ${ago(s.lastSyncedAt)}` : "Connecting…"];
  return (
    <button type="button" data-testid="sync-status" data-state={s.state} data-pending={s.pending} onClick={() => { void sync.sync(); toast("Checking for changes"); }} title="Sync now"
      className={cx("flex min-h-9 items-start gap-2 text-left text-sm [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0", s.state === "error" ? "text-danger" : "text-quiet hover:text-navy")}>{icon}<span>{text}</span></button>
  );
}

/** After signing up, offers to bring in pages written before there was an account. */
function MoveDeviceJournal() {
  const { db } = useApp();
  const { toast } = useUi();
  const [found, setFound] = useState<Awaited<ReturnType<typeof deviceJournal>>>(null);
  useEffect(() => { if (cloudEnabled) void deviceJournal().then(setFound); }, []);
  if (!found) return null;
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-powder p-4">
      <p className="font-medium text-navy">This device has {found.count} saved {found.count === 1 ? "item" : "items"} from before you signed in.</p>
      <Button small onClick={async () => { const n = await found.move(db); setFound(null); toast(`${n} ${n === 1 ? "item" : "items"} added to your account`); }}>Add to my account</Button>
    </div>
  );
}
