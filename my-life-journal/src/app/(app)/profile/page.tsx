"use client";
import { Camera, Download, FileArchive, LogOut, Trash2, UserRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useApp, usePrefs, useProfile } from "@/components/app";
import { isInstalled, isIos, useInstall } from "@/components/shell/pwa";
import { SyncBadge, useAdmin } from "@/components/shell/shell";
import { Button, Card, Input, LinkButton, Modal, PageHeader, Select, Toggle, useUi } from "@/components/ui";
import { useTranslations } from "@/lib/bible/client";
import { offlineCount, saveOffline } from "@/lib/bible/offline";
import { BOOKS } from "@/lib/bible/books";
import { pendingCount } from "@/lib/db/local";
import { allPages } from "@/lib/library";
import { pushConfigured, pushOnHere, pushSupported, subscribePush, unsubscribePush } from "@/lib/push";
import { api, apiError, cloudEnabled } from "@/lib/supabase";

async function avatar(file: File): Promise<string> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const s = Math.min(bmp.width, bmp.height), c = document.createElement("canvas");
  c.width = c.height = 192;
  c.getContext("2d")!.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, 192, 192);
  return c.toDataURL("image/jpeg", 0.82);
}

export default function Profile() {
  const { db, person, sync, signOut } = useApp();
  const { ask, toast } = useUi();
  const [profile, setProfile] = useProfile();
  const admin = useAdmin();
  const install = useInstall();
  const translations = useTranslations();
  const file = useRef<HTMLInputElement>(null);
  const [name, setName] = useState<string | null>(null);
  const [busy, setBusy] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [ios, setIos] = useState(false);
  useEffect(() => setIos(isIos() && !isInstalled()), []);
  const run = (what: string, f: () => Promise<void>) => async () => { setBusy(what); try { await f(); } catch (e) { console.error(e); toast((e as Error).message || "Something went wrong. Please try again."); } finally { setBusy(""); } };
  const leave = async () => {
    if (navigator.onLine) await sync?.sync();
    const n = await pendingCount(db);
    if (n && !(await ask({ title: "Sign out and lose unsaved changes?", danger: true, confirm: "Sign out anyway", body: `${n} ${n === 1 ? "change has" : "changes have"} not reached your account yet. Signing out removes the journal from this device, so they would be lost. Connect to the internet and wait for “Synced” to keep them.` }))) return;
    await signOut();
  };
  const zones = Intl.supportedValuesOf("timeZone");
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Profile">{admin && <LinkButton variant="outline" className="lg:hidden" href="/admin">Admin</LinkButton>}</PageHeader>
      <Card>
        <div className="flex items-center gap-4">
          <button type="button" aria-label="Change profile picture" onClick={() => file.current?.click()} className="relative size-20 shrink-0 rounded-full bg-powder">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {profile.avatar ? <img src={profile.avatar} alt="" className="size-full rounded-full object-cover" /> : <UserRound className="m-auto size-9 text-blue" />}
            <span className="absolute -bottom-0.5 -right-0.5 grid size-8 place-items-center rounded-full border-2 border-white bg-navy text-white"><Camera className="size-4" /></span></button>
          <input ref={file} type="file" accept="image/*" className="hidden" aria-label="Profile picture" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) try { await setProfile({ avatar: await avatar(f) }); } catch { toast("That picture could not be read. Please try a JPEG or PNG."); } }} />
          <div className="min-w-0"><p className="truncate text-xl font-bold text-navy">{profile.display_name || "My journal"}</p>{person?.email && <p className="truncate text-quiet">{person.email}</p>}{profile.avatar && <button type="button" className="text-sm font-semibold text-blue underline" onClick={() => void setProfile({ avatar: "" })}>Remove picture</button>}</div>
        </div>
        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <Input label="Name" autoComplete="given-name" maxLength={120} value={name ?? profile.display_name} onChange={(e) => setName(e.target.value)} onBlur={() => { if (name !== null) { void setProfile({ display_name: name.trim() }); setName(null); } }} />
          <Select label="Preferred translation" value={profile.preferred_translation} onChange={(e) => { localStorage.removeItem("mlj:reading-translation"); void setProfile({ preferred_translation: e.target.value }); }}>{translations.filter((t) => t.available || t.id === profile.preferred_translation).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select>
          <Select label="Time zone" value={profile.timezone} onChange={(e) => void setProfile({ timezone: e.target.value })}>{[...new Set([profile.timezone, ...zones])].map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}</Select>
        </div>
      </Card>
      <Reminders />
      <Card><h2 className="text-xl">Your journal, your copy</h2><p className="mt-1 text-quiet">Everything you write is private to you, and you can take it with you.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="soft" disabled={Boolean(busy)} onClick={run("pdf", async () => { const pages = await allPages(db); const { exportEntries, prayerPrintables } = await import("@/lib/export/pdf"); const prayers = await prayerPrintables(db); if (!pages.length && !prayers.length) { toast("There is nothing to print yet."); return; } await exportEntries(db, pages.map((p) => ({ type: p.type, row: p.row as never })), prayers, profile.display_name); })}><Download className="size-4" />{busy === "pdf" ? "Making your PDF…" : "Print my journal (PDF)"}</Button>
          <Button variant="soft" disabled={Boolean(busy)} onClick={run("zip", async () => { const { exportEverything } = await import("@/lib/export/data"); const { missing } = await exportEverything(db); toast(missing ? `Exported. ${missing} attachments were not on this device and could not be downloaded.` : "Your data has been exported"); })}><FileArchive className="size-4" />{busy === "zip" ? "Gathering…" : "Export all my data"}</Button></div></Card>
      <OfflineBible />
      {(install || ios) && <Card><h2 className="text-xl">Keep it on your home screen</h2>{install ? <Button className="mt-4" onClick={() => void install()}>Install MY LIFE JOURNAL</Button> : <p className="mt-2 text-ink">In Safari, tap Share, then Add to Home Screen. Reminders on iPhone and iPad work once it is installed.</p>}</Card>}
      <Card><h2 className="text-xl">{cloudEnabled ? "Account" : "This device"}</h2><div className="mt-2"><SyncBadge /></div>
        {cloudEnabled ? <div className="mt-4 flex flex-wrap gap-2"><Button variant="outline" onClick={() => void leave()}><LogOut className="size-4" />Sign out</Button><LinkButton variant="ghost" href="/forgot">Change password</LinkButton><Button variant="ghost" className="text-danger" onClick={() => setDeleting(true)}><Trash2 className="size-4" />Delete my account</Button></div>
          : <><p className="mt-2 text-ink">Accounts are not connected yet, so your journal lives only in this browser. Clearing the browser’s data would erase it. Export a copy from time to time.</p><Button variant="ghost" className="mt-2 text-danger" onClick={async () => { if (await ask({ title: "Erase everything on this device?", body: "All pages, prayers and notes will be deleted. This cannot be undone.", confirm: "Erase everything", danger: true })) { await db.delete(); location.assign("/"); } }}><Trash2 className="size-4" />Erase my journal</Button></>}</Card>
      <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-quiet"><Link href="/privacy" className="underline">Privacy</Link><Link href="/licences" className="underline">Bible translations and licences</Link><span>MY LIFE JOURNAL by GuiaDigitals</span></p>
      <Modal open={deleting} onClose={() => setDeleting(false)} title="Delete my account"><DeleteAccount /></Modal>
    </div>
  );
}
function DeleteAccount() {
  const { signOut } = useApp();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (text.trim().toUpperCase() !== "DELETE") return; setBusy(true); setError("");
    try { const r = await api("/api/account", { method: "DELETE" }); if (!r.ok) throw new Error(await apiError(r)); await signOut(); } catch (x) { setError(navigator.onLine ? (x as Error).message : "You need to be online to delete your account."); setBusy(false); } }}>
    <p>Your journal, prayers, notes, attachments and login will be permanently deleted from our database and this device. We cannot bring them back. Export your data first if you want a copy.</p>
    <Input label="Type DELETE to confirm" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" error={error || undefined} />
    <Button type="submit" variant="danger" disabled={busy || text.trim().toUpperCase() !== "DELETE"}>{busy ? "Deleting…" : "Delete everything"}</Button></form>;
}
function Reminders() {
  const { toast } = useUi();
  const [p, set] = usePrefs();
  const [profile, setProfile] = useProfile();
  const [here, setHere] = useState<boolean | null>(null);
  const [can, setCan] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setCan(pushSupported()); if (pushSupported()) void pushOnHere().then(setHere); }, []);
  const turn = async (on: boolean) => {
    setBusy(true);
    try {
      if (on) { await subscribePush(); await setProfile({ timezone: profile.timezone === "UTC" ? Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC" : profile.timezone }); await set({ enabled: true }); setHere(true); toast("Reminders are on"); }
      else { await unsubscribePush(); await set({ enabled: false }); setHere(false); toast("Reminders are off"); }
    } catch (e) { toast((e as Error).message); } finally { setBusy(false); }
  };
  const on = p.enabled && Boolean(here);
  return (
    <Card><h2 className="text-xl">Gentle reminders</h2><p className="mt-1 text-quiet">One quiet message a day at most, at the time you choose. Never about missed days.</p>
      {!pushConfigured ? <p className="mt-3 text-ink">Reminders are not connected yet. You can still choose your time.</p> : !can && <p className="mt-3 text-ink">This browser cannot show reminders. On iPhone or iPad, add the app to your home screen first.</p>}
      <div className="mt-2 divide-y divide-line">
        <Toggle label="Remind me" hint={p.enabled && here === false ? "On for your account, off on this device." : undefined} checked={on} disabled={!can || busy} onChange={(v) => void turn(v)} />
        <div className="py-3 sm:w-56"><Input label="My devotional time" type="time" value={p.devotional_time} onChange={(e) => e.target.value && void set({ devotional_time: e.target.value })} /></div>
        <Toggle label="Bible reading" checked={p.bible_reading} onChange={(v) => void set({ bible_reading: v })} /><Toggle label="Prayer" checked={p.prayer} onChange={(v) => void set({ prayer: v })} /><Toggle label="Scripture memorization" checked={p.memorization} onChange={(v) => void set({ memorization: v })} />
        <Toggle label="Weekly reflection" checked={p.weekly_reflection} onChange={(v) => void set({ weekly_reflection: v })} />
        {p.weekly_reflection && <div className="py-3 sm:w-56"><Select label="Reflection day" value={p.weekly_day} onChange={(e) => void set({ weekly_day: Number(e.target.value) })}>{["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((d, i) => <option key={d} value={i}>{d}</option>)}</Select></div>}
        <Toggle label="Unfinished pages" hint="Only when nothing else is due." checked={p.unfinished_entries} onChange={(v) => void set({ unfinished_entries: v })} />
      </div></Card>
  );
}

function OfflineBible() {
  const { toast } = useUi();
  const list = useTranslations().filter((t) => t.provider === "bundled" && t.available && t.allow_offline);
  const ids = list.map((t) => t.id).join();
  const [have, setHave] = useState<Record<string, number>>({});
  const [ok, setOk] = useState(false);
  useEffect(() => { setOk("caches" in window); if ("caches" in window) void Promise.all(ids.split(",").map(async (id) => [id, await offlineCount(id)] as const)).then((x) => setHave(Object.fromEntries(x))); }, [ids]);
  if (!ok) return null;
  return <Card><h2 className="text-xl">The Bible without internet</h2><p className="mt-1 text-quiet">Books you open are kept on this device. Save a whole translation to read and search it anywhere. About 1.5 MB each.</p>
    <ul className="mt-3 divide-y divide-line">{list.map((t) => { const n = have[t.id] ?? 0, all = n >= BOOKS.length; return <li key={t.id} className="flex min-h-14 items-center justify-between gap-3"><span className="font-medium">{t.name}</span>{all ? <span className="text-sm font-semibold text-blue">Saved</span> : <Button small variant="soft" onClick={async () => { try { await saveOffline(t.id, (x) => setHave((h) => ({ ...h, [t.id]: x }))); toast(`${t.name} is ready to use offline`); } catch { toast("It could not be saved. Please check your connection and space, then try again."); } }}>{n ? `Save all (${n} of 66)` : "Save"}</Button>}</li>; })}</ul></Card>;
}
