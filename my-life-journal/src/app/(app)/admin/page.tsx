"use client";
import { ChevronDown, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useAdmin } from "@/components/shell/shell";
import { Button, Card, Empty, Input, LinkButton, PageHeader, Segmented, Select, Toggle, useUi } from "@/components/ui";
import { BOOK_BY_ID } from "@/lib/bible/books";
import { loadTranslations } from "@/lib/bible/client";
import { parseReference } from "@/lib/bible/reference";
import type { Provider, Translation } from "@/lib/bible/translations";
import { forgetPlans } from "@/lib/plans";
import { cloudEnabled, supabase } from "@/lib/supabase";

type Status = Record<string, { env: string; configured: boolean }>;
export default function Admin() {
  const admin = useAdmin();
  const [tab, setTab] = useState<"translations" | "plans" | "settings">("translations");
  if (!cloudEnabled || !admin) return <Empty title="Only for the owner" action={<LinkButton href="/">Home</LinkButton>}>This area is for people who manage MY LIFE JOURNAL.</Empty>;
  return <div className="mx-auto max-w-3xl"><PageHeader title="Admin" intro="Settings for everyone who uses the app. Nobody’s private writing can be seen here." />
    <Segmented label="Section" value={tab} onChange={setTab} options={[{ value: "translations", label: "Translations" }, { value: "plans", label: "Reading plans" }, { value: "settings", label: "App settings" }]} />
    <div className="mt-6">{tab === "translations" ? <Translations /> : tab === "plans" ? <Plans /> : <Settings />}</div></div>;
}

function Translations() {
  const { toast } = useUi();
  const [rows, setRows] = useState<Translation[] | null>(null);
  const [status, setStatus] = useState<Status>({});
  const load = useCallback(async () => {
    const [{ data, error }, r] = await Promise.all([supabase().from("bible_translations").select().order("sort_order"), fetch("/api/bible/translations")]);
    if (error) { toast("Translations could not be loaded."); return; }
    setRows(data as Translation[]); setStatus(((await r.json()) as { providers: Status }).providers);
  }, [toast]);
  useEffect(() => { void load(); }, [load]);
  return <><p className="mb-4 text-quiet">A copyrighted translation opens only when three things are true: you have recorded a licence, its API key is set on the server, and it is turned on. Changes reach readers within a minute.</p>
    <ul className="space-y-3">{rows?.map((t) => <li key={t.id}><TranslationForm t={t} status={status} onSaved={() => { void load(); void loadTranslations(true); }} /></li>)}</ul></>;
}
function TranslationForm({ t, status, onSaved }: { t: Translation; status: Status; onSaved: () => void }) {
  const { ask, toast } = useUi();
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(t);
  useEffect(() => setV(t), [t]);
  const set = (p: Partial<Translation>) => setV({ ...v, ...p });
  const own = t.licence_status === "public_domain", s = status[v.provider];
  const state = t.enabled ? (own || (status[t.provider]?.configured && (t.provider !== "api_bible" || t.provider_ref)) ? "On" : "Waiting for its connection") : t.licence_status === "licence_required" ? "Requires a licence" : "Off";
  const save = async () => {
    if (v.licence_status === "licensed" && t.licence_status !== "licensed" && !(await ask({ title: `Confirm your ${t.abbreviation} licence`, confirm: "I have permission", body: `Only continue if the publisher or its authorized provider has given you written permission to show the ${t.name} in this app, and you have checked its rules on copying, comparing and offline storage.` }))) return;
    const { error } = await supabase().from("bible_translations").update({ provider: v.provider, provider_ref: v.provider_ref.trim(), licence_status: v.licence_status, enabled: v.enabled && v.licence_status !== "licence_required", copyright_notice: v.copyright_notice.trim(), allow_compare: v.allow_compare, max_copy_verses: v.max_copy_verses, sort_order: v.sort_order }).eq("id", t.id);
    if (error) { toast(`Not saved: ${error.message}`); return; }
    toast(`${t.abbreviation} saved`); onSaved();
  };
  return <Card className="p-0 sm:p-0"><button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-16 w-full items-center gap-4 px-5 text-left"><span className="w-12 font-bold text-navy">{t.abbreviation}</span><span className="min-w-0 flex-1"><span className="block font-medium">{t.name}</span><span className="text-sm text-quiet">{state}</span></span><ChevronDown className={`size-5 transition-transform ${open ? "rotate-180" : ""}`} /></button>
    {open && <div className="space-y-5 border-t border-line p-5">
      {t.territory_note && <p className="rounded-xl bg-powder/60 p-3 text-ink">{t.territory_note}</p>}
      {!own && <><Toggle label="I hold a licence for this translation" checked={v.licence_status === "licensed"} onChange={(x) => set({ licence_status: x ? "licensed" : "licence_required", enabled: x && v.enabled })} />
        <div className="grid gap-4 sm:grid-cols-2"><Select label="Connection" value={v.provider} onChange={(e) => set({ provider: e.target.value as Provider })} hint={s ? (s.configured ? "Its key is set on the server." : `Set ${s.env} on the server first.`) : undefined}><option value="api_bible">API.Bible</option><option value="esv">Crossway ESV API</option><option value="nlt">Tyndale NLT API</option></Select>
          {v.provider === "api_bible" && <Input label="API.Bible Bible ID" value={v.provider_ref} onChange={(e) => set({ provider_ref: e.target.value })} hint="Shown in your API.Bible account once access is approved." />}</div></>}
      <Toggle label="Show in the app" checked={v.enabled} disabled={v.licence_status === "licence_required"} onChange={(x) => set({ enabled: x })} />
      <Toggle label="Allow side-by-side comparison" checked={v.allow_compare} onChange={(x) => set({ allow_compare: x })} hint={own ? undefined : "Only if the licence permits it."} />
      <div className="sm:w-1/2"><Input label="Most verses copied at once" type="number" min={0} max={2000} value={v.max_copy_verses} onChange={(e) => set({ max_copy_verses: Math.max(0, Number(e.target.value) || 0) })} hint="0 turns copying off." /></div>
      <Input label="Copyright notice" value={v.copyright_notice} onChange={(e) => set({ copyright_notice: e.target.value })} hint="Shown under every chapter and added to copied text." />
      <Button onClick={() => void save()}>Save {t.abbreviation}</Button></div>}</Card>;
}

interface PlanRow { id: string; slug: string; title: string; description: string; published: boolean; sort_order: number; reading_plan_days: { day: number; book_id: string; chapter: number; theme: string }[] }
function Plans() {
  const { toast } = useUi();
  const [rows, setRows] = useState<PlanRow[] | null>(null);
  const [edit, setEdit] = useState<PlanRow | "new" | null>(null);
  const load = useCallback(async () => { const { data, error } = await supabase().from("reading_plans").select("id,slug,title,description,published,sort_order,reading_plan_days(day,book_id,chapter,theme)").order("sort_order"); if (error) toast("Plans could not be loaded."); else setRows(data as PlanRow[]); forgetPlans(); }, [toast]);
  useEffect(() => { void load(); }, [load]);
  if (edit) return <PlanForm plan={edit === "new" ? null : edit} onDone={() => { setEdit(null); void load(); }} />;
  return <><ul className="space-y-3">{rows?.map((p) => <li key={p.id}><Card className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg">{p.title}</h2><p className="text-quiet">{p.reading_plan_days.length} days, {p.published ? "published" : "draft"}</p></div><Button variant="outline" onClick={() => setEdit(p)}>Edit</Button></Card></li>)}</ul><Button className="mt-5" onClick={() => setEdit("new")}>New reading plan</Button></>;
}
function PlanForm({ plan, onDone }: { plan: PlanRow | null; onDone: () => void }) {
  const { ask, toast } = useUi();
  const [v, setV] = useState({ title: plan?.title ?? "", description: plan?.description ?? "", published: plan?.published ?? false });
  const [text, setText] = useState(plan ? [...plan.reading_plan_days].sort((a, b) => a.day - b.day).map((d) => `${BOOK_BY_ID[d.book_id].name} ${d.chapter} | ${d.theme}`).join("\n") : "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setError("");
    const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
    const days = lines.map((l, i) => { const [ref, ...theme] = l.split("|"); const p = parseReference(ref); return { ok: Boolean(p && !p.verse_start), day: i + 1, book_id: p?.book_id, chapter: p?.chapter, theme: theme.join("|").trim(), l }; });
    const bad = days.find((d) => !d.ok);
    if (bad) { setError(`Day ${bad.day}: “${bad.l}” is not a book and chapter, for example “John 1 | Knowing Jesus”.`); return; }
    if (!days.length || days.length > 400) { setError("A plan needs between 1 and 400 days."); return; }
    setBusy(true);
    try {
      const sb = supabase(); let id = plan?.id;
      const head = { title: v.title.trim(), description: v.description.trim() };
      if (id) { const r = await sb.from("reading_plans").update(head).eq("id", id); if (r.error) throw r.error; }
      else { const slug = `${v.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "plan"}-${crypto.randomUUID().slice(0, 6)}`; const r = await sb.from("reading_plans").insert({ ...head, slug, published: false }).select("id").single(); if (r.error) throw r.error; id = r.data.id as string; }
      const up = await sb.from("reading_plan_days").upsert(days.map((d) => ({ plan_id: id, day: d.day, book_id: d.book_id, chapter: d.chapter, theme: d.theme }))); if (up.error) throw up.error;
      const cut = await sb.from("reading_plan_days").delete().eq("plan_id", id).gt("day", days.length); if (cut.error) throw cut.error;
      const pub = await sb.from("reading_plans").update({ published: v.published }).eq("id", id); if (pub.error) throw pub.error;
      toast("Plan saved"); onDone();
    } catch (x) { setError((x as Error).message); setBusy(false); }
  };
  return <Card><form onSubmit={save} className="space-y-5"><h2 className="text-xl">{plan ? "Edit plan" : "New reading plan"}</h2>
    <Input label="Title" required maxLength={200} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} /><Input label="Description" maxLength={1000} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />
    <label className="block"><span className="mb-1.5 block text-sm font-semibold text-navy">One reading per line: book and chapter, then | and a theme</span><textarea rows={14} value={text} onChange={(e) => setText(e.target.value)} placeholder={"John 1 | Knowing Jesus\nPsalm 23 | Trusting God’s guidance"} className="w-full rounded-xl border border-silver p-3" /></label>
    <Toggle label="Published" hint="Drafts are visible only here." checked={v.published} onChange={(x) => setV({ ...v, published: x })} />
    {error && <p role="alert" className="text-danger">{error}</p>}
    <div className="flex flex-wrap justify-between gap-2"><div className="flex gap-2"><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save plan"}</Button><Button variant="ghost" onClick={onDone}>Cancel</Button></div>
      {plan && <Button variant="ghost" className="text-danger" onClick={async () => { if (!(await ask({ title: `Delete ${plan.title}?`, body: "People already following it keep the copy on their device, but new devices will not find it. Unpublishing is usually kinder.", confirm: "Delete", danger: true }))) return; const { error: x } = await supabase().from("reading_plans").delete().eq("id", plan.id); if (x) toast(x.message); else onDone(); }}><Trash2 className="size-4" />Delete</Button>}</div></form></Card>;
}
function Settings() {
  const { toast } = useUi();
  const [v, setV] = useState<Record<string, unknown> | null>(null);
  const [ready, setReady] = useState<boolean | null>(null);
  const load = useCallback(async () => { const { data } = await supabase().from("app_settings").select("key,value"); setV(Object.fromEntries((data ?? []).map((r) => [r.key, r.value]))); setReady(((await (await fetch("/api/companion")).json()) as { available: boolean }).available); }, []);
  useEffect(() => { void load(); }, [load]);
  const put = async (key: string, value: unknown) => { const { error } = await supabase().from("app_settings").update({ value }).eq("key", key); toast(error ? `Not saved: ${error.message}` : "Saved"); void load(); };
  if (!v) return null;
  return <div className="space-y-5"><Card><h2 className="text-xl">My Faith Companion</h2><p className="mt-1 text-quiet">{ready ? "Connected and available to people who turn it on." : v.ai_enabled === false ? "Turned off." : "Not connected. Set ANTHROPIC_API_KEY on the server."} You pay for its use.</p>
    <Toggle label="Offer the companion" checked={v.ai_enabled !== false} onChange={(x) => void put("ai_enabled", x)} />
    <div className="sm:w-1/2"><Input key={String(v.ai_daily_limit)} label="Questions per person per day" type="number" min={1} max={500} defaultValue={Number(v.ai_daily_limit) || 30} onBlur={(e) => { const n = Math.round(Number(e.target.value)); if (n >= 1 && n <= 500 && n !== Number(v.ai_daily_limit)) void put("ai_daily_limit", n); }} /></div></Card>
    <Card><h2 className="text-xl">Premium features</h2><p className="mt-1 text-ink">Everything is free in this release. The database is ready for subscriptions when you decide to offer them.</p></Card></div>;
}
