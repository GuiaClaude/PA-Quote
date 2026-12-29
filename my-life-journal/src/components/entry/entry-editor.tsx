"use client";
import { ArrowLeft, Check, CloudOff, Download, HandHeart, Heart, Loader2, Plus, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { create, newId, remove, update } from "@/lib/db/local";
import type { Local, Section, Sections, TableName, Tables } from "@/lib/db/types";
import { dayOf, monthName, monthStart, weekStart, mediumDate, addDays } from "@/lib/dates";
import { docText, entryHref, hasContent, sectionsText, TEMPLATES, type EntryType } from "@/lib/content/templates";
import { formatReference, type Passage } from "@/lib/bible/reference";
import { setStep } from "@/lib/plan-actions";
import { useApp, useProfile, useRow, useSync } from "../app";
import { NotebookProvider, NotebookToolbar, WritingArea } from "../editor/notebook";
import { NO_PASSAGE, PassageField, toPassage } from "../passage";
import { Button, Card, cx, IconButton, useUi } from "../ui";
import { Attachments } from "./attachments";
import { AddMemoryVerse } from "../memory-form";

type AnyRow = Local<"soap_reflections"> & Local<"journal_entries"> & Local<"gratitude_entries"> & Local<"weekly_reflections"> & Local<"monthly_reflections">;
export interface NewEntry { passage: Passage | null; enrollmentId: string | null; day: number | null; planDays: number; title: string; date?: string }

export function EntryEditor({ type, id, isNew: startsNew, initial }: { type: EntryType; id: string; isNew: boolean; initial: NewEntry }) {
  const tpl = TEMPLATES[type];
  const [isNew] = useState(startsNew);
  const row = useRow(tpl.table, id) as AnyRow | null | undefined;
  const [profile] = useProfile();
  const [draft] = useState(() => blank(type, initial, profile.preferred_translation));
  // Remembers that the row existed, so deleting it elsewhere shows a message instead of a blank page.
  const seen = useRef(false);
  if (row) seen.current = true;
  if (row === undefined) return <p className="py-16 text-center text-quiet">Opening your page…</p>;
  if (row === null && (!isNew || seen.current))
    return <Card className="text-center"><h1 className="text-xl">This page is not here</h1><p className="mt-2 text-quiet">It may have been deleted, or it has not reached this device yet.</p><Link className="mt-4 inline-block font-semibold text-blue underline" href="/journal">Open my journal</Link></Card>;
  // A newer version from another device reloads the page; local typing never does.
  return <NotebookProvider key={row?._ext ?? 0}><Page type={type} id={id} start={row ?? (draft as unknown as AnyRow)} exists={Boolean(row)} planDays={initial.planDays} /></NotebookProvider>;
}

function blank(type: EntryType, i: NewEntry, translation: string) {
  const entry_date = i.date ?? dayOf();
  const base = { title: i.title, entry_date, sections: {} as Sections, search_text: "" };
  const passage = { ...NO_PASSAGE, ...(i.passage ? { ...i.passage, translation_id: translation } : {}) };
  switch (type) {
    case "soap": return { ...base, ...passage, finished: false, enrollment_id: i.enrollmentId, plan_day: i.day, prayer_id: null };
    case "gratitude": return { ...base, items: ["", "", ""] };
    case "weekly": return { ...base, week_start: weekStart(entry_date), title: base.title || `Week of ${mediumDate(weekStart(entry_date))}` };
    case "monthly": return { ...base, month_start: monthStart(entry_date), title: base.title || monthName(entry_date) };
    default: return { ...base, ...passage, kind: type, title: base.title || (["note", "testimony"].includes(type) ? "" : TEMPLATES[type].label) };
  }
}

function Page({ type, id, start, exists, planDays }: { type: EntryType; id: string; start: AnyRow; exists: boolean; planDays: number }) {
  const tpl = TEMPLATES[type];
  const { db } = useApp();
  const { toast, ask } = useUi();
  const router = useRouter();
  const [row, setRow] = useState(start);
  const cur = useRef(start);
  const patch = useRef<Record<string, unknown>>({});
  const touched = useRef<Set<string>>(new Set());
  const created = useRef(exists);
  const removed = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [memory, setMemory] = useState(false);

  const flush = useCallback((leaving = false): Promise<void> => {
    clearTimeout(timer.current);
    const run = async () => {
      if (removed.current || !Object.keys(patch.current).length) { setSaving(false); return; }
      const { _area: _, ...p } = patch.current;
      const areas = [...touched.current];
      patch.current = {}; touched.current = new Set();
      try {
        const full = cur.current;
        const search_text = [full.title, formatReference(full), ...(full.items ?? []), sectionsText(full.sections)].filter(Boolean).join("\n");
        if (!created.current) {
          const { id: _i, rev: _r, created_at: _c, client_updated_at: _u, ...data } = full;
          const clean = Object.fromEntries(Object.entries(data).filter(([k]) => !k.startsWith("_")));
          await create(db, tpl.table, id, { ...clean, search_text } as never);
          created.current = true;
          window.history.replaceState(null, "", entryHref(type, id));
        } else {
          // Only the writing areas that changed are written, on top of what is stored now.
          const ok = await update(db, tpl.table, id, ((r: AnyRow) => ({
            ...p, search_text,
            // Tells a page that is reloading with a newer version about these last words.
            ...(leaving ? { _ext: r._ext + 1 } : {}),
            ...(areas.length ? { sections: { ...r.sections, ...Object.fromEntries(areas.map((a) => [a, full.sections[a]])) } } : {}),
          })) as never);
          if (!ok) throw new Error("This page was deleted");
        }
        setFailed(false);
      } catch (e) {
        console.error("Could not save", e);
        patch.current = { ...p, ...patch.current }; areas.forEach((a) => { touched.current.add(a); patch.current._area = 1; });
        setFailed(true);
        if (!leaving) timer.current = setTimeout(() => void flushRef.current(), 3000);
      } finally { setSaving(false); }
    };
    chain.current = chain.current.then(run);
    return chain.current as Promise<void>;
  }, [db, id, tpl.table, type]);
  const flushRef = useRef(flush);
  useEffect(() => { flushRef.current = flush; }, [flush]);

  const change = useCallback((p: Partial<AnyRow>, area?: string) => {
    cur.current = { ...cur.current, ...p };
    setRow(cur.current);
    patch.current = { ...patch.current, ...p };
    if (area) { touched.current.add(area); delete patch.current.sections; patch.current._area = 1; }
    setSaving(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 500);
  }, [flush]);
  const setSection = (key: string, s: Section) => change({ sections: { ...cur.current.sections, [key]: s } }, key);

  useEffect(() => {
    const hide = () => { if (document.visibilityState === "hidden") void flush(); };
    const leave = () => void flush();
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", leave);
    return () => { document.removeEventListener("visibilitychange", hide); window.removeEventListener("pagehide", leave); void flush(true); };
  }, [flush]);

  const ensure = async () => { if (!created.current) { patch.current.title = cur.current.title; await flush(); } };
  const del = async () => {
    if (!(await ask({ title: "Delete this page?", body: "Your writing, drawings and attachments on this page will be deleted on all your devices. This cannot be undone.", confirm: "Delete", danger: true }))) return;
    clearTimeout(timer.current);
    removed.current = true;
    await chain.current;
    if (created.current) await remove(db, tpl.table, id);
    router.push("/journal");
    toast("Page deleted");
  };
  const [exporting, setExporting] = useState(false);
  const pdf = async () => {
    setExporting(true);
    try {
      await flush();
      const { exportEntries } = await import("@/lib/export/pdf");
      await exportEntries(db, [{ type, row: { ...cur.current, id } }]);
    } catch (e) { console.error(e); toast("The PDF could not be made. Please try again."); } finally { setExporting(false); }
  };
  const finish = async () => {
    // The plan is updated first, so the page never says "finished" before the plan knows.
    if (!cur.current.finished && cur.current.enrollment_id && cur.current.plan_day)
      await setStep(db, cur.current.enrollment_id, cur.current.plan_day, "soap_at", true, planDays);
    change({ finished: !cur.current.finished });
    await flush();
    toast(cur.current.finished ? "Finished. Well done for making time today." : "Marked as still in progress");
  };
  const toPrayerList = async () => {
    const text = docText(cur.current.sections.prayer?.doc as never).trim();
    if (!text) { toast("Write your prayer first, then add it to your prayer list."); return; }
    const c = cur.current;
    const pid = newId();
    const data: Omit<Tables["prayer_requests"], "id" | "rev" | "created_at" | "client_updated_at"> = {
      title: text.split("\n")[0].slice(0, 80), description: text, person: "", category: "personal_growth", status: "ongoing", requested_on: c.entry_date, learning: "",
      book_id: c.book_id, chapter: c.chapter, verse_start: c.verse_start, verse_end: c.verse_end, translation_id: c.translation_id,
    };
    await create(db, "prayer_requests", pid, data);
    change({ prayer_id: pid });
    toast("Added to My Prayer List");
  };
  const linked = useRow("prayer_requests", row.prayer_id);

  return (
    <div className="mx-auto max-w-[44rem]">
      <NotebookToolbar status={<SaveStatus saving={saving} failed={failed} table={tpl.table} id={id} />} />
      <div className="mb-3 flex items-center justify-between">
        <Link href="/journal" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-blue"><ArrowLeft className="size-4" />My journal</Link>
        <div className="flex">
          <IconButton label="Export this page as PDF" disabled={exporting} onClick={() => void pdf()}>{exporting ? <Loader2 className="animate-spin" /> : <Download />}</IconButton>
          <IconButton label="Delete this page" onClick={() => void del()}><Trash2 /></IconButton>
        </div>
      </div>

      <article className="overflow-hidden rounded-3xl border border-line bg-white shadow-card">
        <div className="h-3 bg-gradient-to-r from-powder to-sky/60" />
        <div className="p-4 sm:p-8">
          <p className="text-sm font-semibold text-blue">{tpl.label}{row.plan_day ? `, day ${row.plan_day}` : ""}</p>
          <h1 className="sr-only">{row.title || tpl.label}</h1>
          <input aria-label="Title" value={row.title} maxLength={300} onChange={(e) => change({ title: e.target.value })} placeholder={type === "soap" ? "Give this day a title" : "Title"}
            className="mt-1 w-full bg-transparent text-[1.6rem] font-bold leading-tight text-navy sm:text-3xl" />
          <label className="mt-2 inline-flex items-center gap-2 text-sm text-quiet"><span className="sr-only">Date</span>
            <input type="date" value={row.entry_date} required onChange={(e) => { if (!e.target.value) return; const d = e.target.value;
              change({ entry_date: d, ...(type === "weekly" ? { week_start: weekStart(d) } : type === "monthly" ? { month_start: monthStart(d) } : {}) }); }} className="min-h-9 rounded-lg bg-transparent" />
            {type === "weekly" && <span>{mediumDate(row.week_start)} to {mediumDate(addDays(row.week_start, 6))}</span>}
          </label>
          <p className="mt-3 max-w-prose text-quiet">{tpl.intro}</p>

          {tpl.passage && <div className="mt-6"><PassageField label={type === "soap" ? "Today’s passage" : "Bible passage (optional)"} value={toPassage(row)} translationId={row.translation_id}
            onChange={(p) => change({ ...NO_PASSAGE, ...p, translation_id: p ? row.translation_id : null } as Partial<AnyRow>)} /></div>}
          {type === "gratitude" && <Items items={row.items} onChange={(items) => change({ items })} />}

          {tpl.sections.map((s, i) => (
            <section key={s.key} className="mt-9">
              <h2 className="mb-2 text-xl">{s.label}</h2>
              <WritingArea label={s.label} prompts={s.prompts} lines={s.lines} value={row.sections[s.key] ?? {}} onChange={(v) => setSection(s.key, v)} autoFocus={type === "note" && !exists && i === 0} />
              {type === "soap" && s.key === "prayer" && (
                linked ? <Link href={`/prayer/request?id=${linked.id}`} className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-blue"><Check className="size-4" />On My Prayer List</Link>
                  : <Button variant="soft" small className="mt-2" onClick={() => void toPrayerList()}><HandHeart className="size-4" />Add to My Prayer List</Button>
              )}
              {type === "soap" && s.key === "remember" && <Button variant="soft" small className="mt-2" onClick={() => setMemory(true)}><Heart className="size-4" />Choose a verse to memorize</Button>}
            </section>
          ))}
          <Attachments table={tpl.table} parentId={id} ensure={ensure} />
          {type === "soap" && <div className="mt-9 border-t border-line pt-6"><Button variant={row.finished ? "outline" : "primary"} disabled={!hasContent(row.sections)} onClick={() => void finish()}><Check className="size-4" />{row.finished ? "Finished. Reopen" : "Mark as finished"}</Button></div>}
        </div>
      </article>
      <AddMemoryVerse open={memory} onClose={() => setMemory(false)} initial={toPassage(row)?.verse_start ? toPassage(row) : row.book_id && row.chapter ? { book_id: row.book_id, chapter: row.chapter, verse_start: 1, verse_end: 1 } : null} />
    </div>
  );
}

function Items({ items, onChange }: { items: string[]; onChange: (v: string[]) => void }) {
  const list = items.length ? items : [""];
  const last = useRef<HTMLInputElement>(null);
  return (
    <section className="mt-7" aria-label="Today I am thankful for">
      <h2 className="mb-2 text-xl">Today I am thankful for</h2>
      <ol className="space-y-1">
        {list.map((t, i) => (
          <li key={i} className="flex items-center gap-2 border-b border-line">
            <span className="w-6 text-right font-semibold text-blue">{i + 1}</span>
            <input ref={i === list.length - 1 ? last : undefined} aria-label={`Thankful for, number ${i + 1}`} value={t} maxLength={2000} onChange={(e) => onChange(list.map((x, j) => (j === i ? e.target.value : x)))}
              onKeyDown={(e) => { if (e.key === "Enter" && i === list.length - 1 && t.trim()) { onChange([...list, ""]); setTimeout(() => last.current?.focus()); } }}
              className="min-h-11 min-w-0 flex-1 bg-transparent font-serif text-[17px]" />
            {list.length > 1 && <IconButton label={`Remove number ${i + 1}`} onClick={() => onChange(list.filter((_, j) => j !== i))}><X /></IconButton>}
          </li>
        ))}
      </ol>
      <Button variant="ghost" small className="mt-2" onClick={() => { onChange([...list, ""]); setTimeout(() => last.current?.focus()); }}><Plus className="size-4" />Add another</Button>
    </section>
  );
}

function SaveStatus({ saving, failed, table, id }: { saving: boolean; failed: boolean; table: TableName; id: string }) {
  const { sync } = useApp();
  const s = useSync();
  const row = useRow(table, id);
  const [text, icon] = failed ? ["Not saved. Retrying", <CloudOff key="f" />]
    : saving ? ["Saving…", <Loader2 key="l" className="animate-spin" />]
    : !row ? ["", null]
    : !sync ? ["Saved on this device", <Check key="c" />]
    : row._dirty ? [s.state === "offline" ? "Saved offline" : "Saved on this device", s.state === "offline" ? <CloudOff key="o" /> : <Check key="d" />]
    : ["Saved", <Check key="s" />];
  return <span role="status" data-testid="save-status" className={cx("inline-flex items-center gap-1.5 [&_svg]:size-4", failed && "font-semibold text-danger")}>{icon}{text}</span>;
}
