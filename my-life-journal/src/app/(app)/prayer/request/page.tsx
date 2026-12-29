"use client";
import { ArrowLeft, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";
import { useApp, useProfile, useRow, useRows } from "@/components/app";
import { useAutosave } from "@/components/autosave";
import { NO_PASSAGE, PassageField, toPassage } from "@/components/passage";
import { Button, Card, cx, Empty, IconButton, Input, LinedText, LinkButton, PageHeader, Segmented, Select, useUi } from "@/components/ui";
import { formatReference, passageFrom, type Passage } from "@/lib/bible/reference";
import { dayOf, mediumDate } from "@/lib/dates";
import { create, newId, remove, stableId, update, upsert } from "@/lib/db/local";
import type { Local, PrayerStatus } from "@/lib/db/types";
import { PRAYER_CATEGORIES, PRAYER_STATUS } from "@/lib/prayer";

const back = <Link href="/prayer" className="mb-2 inline-flex min-h-11 items-center gap-1.5 font-semibold text-blue"><ArrowLeft className="size-4" />My Prayer List</Link>;
const Categories = () => <>{Object.entries(PRAYER_CATEGORIES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</>;

function New() {
  const q = useSearchParams();
  const router = useRouter();
  const { db } = useApp();
  const { toast } = useUi();
  const [profile] = useProfile();
  const [passage, setPassage] = useState<Passage | null>(() => passageFrom(q));
  const [v, setV] = useState({ title: "", description: "", person: "", category: "personal_growth", requested_on: dayOf() });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value });
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const id = await create(db, "prayer_requests", newId(), { ...v, title: v.title.trim(), requested_on: v.requested_on || dayOf(), status: "ongoing", learning: "", ...NO_PASSAGE, ...(passage ? { ...passage, translation_id: profile.preferred_translation } : {}) });
    toast("Added to My Prayer List");
    router.replace(`/prayer/request?id=${id}`);
  };
  return <div className="mx-auto max-w-2xl"><PageHeader back={back} title="A new prayer" />
    <Card><form onSubmit={save} className="space-y-5">
      <Input label="Title" required maxLength={300} value={v.title} onChange={set("title")} placeholder="In a few words" />
      <LinedText label="My request" lines={5} maxLength={50000} value={v.description} onChange={set("description")} />
      <div className="grid gap-5 sm:grid-cols-2"><Input label="Person (optional)" maxLength={200} value={v.person} onChange={set("person")} placeholder="Who is this prayer for?" /><Select label="Category" value={v.category} onChange={set("category")}><Categories /></Select></div>
      <div className="sm:w-1/2"><Input label="Date" type="date" value={v.requested_on} onChange={set("requested_on")} /></div>
      <PassageField label="A Scripture to pray with (optional)" value={passage} onChange={setPassage} />
      <Button type="submit" disabled={busy}>Add to my list</Button></form></Card></div>;
}

function Request({ row }: { row: Local<"prayer_requests"> }) {
  const { db } = useApp();
  const { ask, toast } = useUi();
  const router = useRouter();
  const { value: v, set, saving } = useAutosave("prayer_requests", row);
  const updates = useRows("prayer_updates", (u) => u.prayer_id === row.id, [row.id]);
  const answer = useRows("answered_prayers", (a) => a.prayer_id === row.id, [row.id])?.[0];
  const [note, setNote] = useState("");
  const [noteDay, setNoteDay] = useState(dayOf());
  const status = async (s: PrayerStatus) => {
    set({ status: s });
    if (s === "answered" && !answer) await upsert(db, "answered_prayers", await stableId(row.id, "answer"), { prayer_id: row.id, answered_on: dayOf(), outcome: "", testimony: "" }, {});
  };
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!note.trim()) return;
    await create(db, "prayer_updates", newId(), { prayer_id: row.id, noted_on: noteDay || dayOf(), body: note.trim() });
    setNote(""); setNoteDay(dayOf()); toast("Update added");
  };
  const answered = Boolean(answer) && ["answered", "archived"].includes(v.status);
  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex items-center justify-between">{back}<div className="flex items-center gap-2"><span role="status" className="text-sm text-quiet">{saving ? "Saving…" : "Saved"}</span><IconButton label="Delete this prayer" onClick={async () => {
        if (!(await ask({ title: "Delete this prayer?", body: "The request, its updates and its answer will be deleted on all your devices. To keep it out of the way instead, choose Archived.", confirm: "Delete", danger: true }))) return;
        await remove(db, "prayer_requests", row.id); router.push("/prayer"); toast("Prayer deleted"); }}><Trash2 /></IconButton></div></div>
      <h1 className="sr-only">{v.title || "Prayer request"}</h1>
      <input aria-label="Title" value={v.title} maxLength={300} placeholder="Title" onChange={(e) => set({ title: e.target.value })} className="mb-3 w-full bg-transparent text-3xl font-bold text-navy" />
      <Segmented<PrayerStatus> label="Status" value={v.status} onChange={(s) => void status(s)} options={(Object.keys(PRAYER_STATUS) as PrayerStatus[]).map((s) => ({ value: s, label: PRAYER_STATUS[s] }))} />

      {answered && <Answer key={`${answer!.id}:${answer!._ext}`} row={answer!} />}
      <Card className="mt-6 space-y-5">
        <LinedText label="My request" lines={4} maxLength={50000} value={v.description} onChange={(e) => set({ description: e.target.value })} />
        <div className="grid gap-5 sm:grid-cols-2"><Input label="Person" maxLength={200} value={v.person} onChange={(e) => set({ person: e.target.value })} /><Select label="Category" value={v.category} onChange={(e) => set({ category: e.target.value })}><Categories /></Select></div>
        <PassageField label="Scripture for this prayer" value={toPassage(v)} translationId={v.translation_id} onChange={(p) => set({ ...NO_PASSAGE, ...p, translation_id: p ? v.translation_id : null })} />
      </Card>

      <section className="mt-8"><h2 className="text-xl">Prayer timeline</h2>
        <form onSubmit={add} className="mt-3 rounded-3xl bg-powder/70 p-4 sm:p-5"><LinedText label="Add an update" lines={2} maxLength={20000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What has happened since?" className="rounded-xl bg-white" />
          <div className="mt-3 flex flex-wrap items-end justify-between gap-3"><div className="w-44"><Input label="Date" type="date" value={noteDay} onChange={(e) => setNoteDay(e.target.value)} /></div><Button type="submit" disabled={!note.trim()}>Add update</Button></div></form>
        <ol className="ml-2 mt-6 border-l-2 border-sky">
          {answered && <Event big on={answer!.answered_on} what="Answered">{answer!.outcome}</Event>}
          {[...(updates ?? [])].sort((a, b) => b.noted_on.localeCompare(a.noted_on) || b.created_at.localeCompare(a.created_at)).map((u) => <Update key={`${u.id}:${u._ext}`} u={u} />)}
          <li className="relative pb-5 pl-7"><span className="absolute -left-[9px] top-1 size-4 rounded-full border-[3px] border-blue bg-white" /><label className="text-sm text-quiet"><span className="font-semibold text-blue">Requested</span> <input type="date" required value={v.requested_on} aria-label="Date requested" onChange={(e) => e.target.value && set({ requested_on: e.target.value })} className="min-h-9 bg-transparent" /></label></li>
        </ol></section>
      <Card className="mt-4"><LinedText label="What I am learning as I pray" lines={4} maxLength={50000} value={v.learning} onChange={(e) => set({ learning: e.target.value })} /></Card>
      <LinkButton variant="soft" className="mt-5" href={`/journal/entry?type=testimony&new=1${v.book_id ? `&b=${v.book_id}&c=${v.chapter}` : ""}`}>Write a testimony page</LinkButton>
      {v.book_id && <span className="sr-only">Linked to {formatReference(v)}</span>}
    </div>
  );
}
function Event({ on, what, children, big }: { on: string; what: string; children?: ReactNode; big?: boolean }) {
  return <li className="relative pb-5 pl-7"><span className={cx("absolute -left-[9px] top-1 size-4 rounded-full border-[3px]", big ? "border-navy bg-navy" : "border-sky bg-white")} /><p className="text-sm text-quiet"><span className="font-semibold text-navy">{what}</span>, {mediumDate(on)}</p>{children && <div className="whitespace-pre-wrap font-serif text-ink">{children}</div>}</li>;
}
function Update({ u }: { u: Local<"prayer_updates"> }) {
  const { db } = useApp();
  const { ask } = useUi();
  const [edit, setEdit] = useState<string | null>(null);
  return <Event on={u.noted_on} what="Update">{edit === null ? <>{u.body}<span className="mt-1 flex gap-1 font-sans"><Button small variant="ghost" className="-ml-3" onClick={() => setEdit(u.body)}>Edit</Button><Button small variant="ghost" onClick={async () => { if (await ask({ title: "Delete this update?", body: "This cannot be undone.", confirm: "Delete", danger: true })) await remove(db, "prayer_updates", u.id); }}>Delete</Button></span></>
    : <><LinedText label="Update" lines={2} autoFocus maxLength={20000} value={edit} onChange={(e) => setEdit(e.target.value)} /><span className="mt-2 flex gap-2 font-sans"><Button small disabled={!edit.trim()} onClick={async () => { await update(db, "prayer_updates", u.id, { body: edit.trim() }); setEdit(null); }}>Save</Button><Button small variant="ghost" onClick={() => setEdit(null)}>Cancel</Button></span></>}</Event>;
}
function Answer({ row }: { row: Local<"answered_prayers"> }) {
  const { value: v, set } = useAutosave("answered_prayers", row);
  return <section className="mt-6 space-y-5 rounded-3xl bg-powder p-5 sm:p-6"><h2 className="text-xl">God’s answer</h2>
    <div className="sm:w-1/2"><Input label="Answered on" type="date" value={v.answered_on} onChange={(e) => e.target.value && set({ answered_on: e.target.value })} /></div>
    <LinedText label="What happened" lines={2} maxLength={20000} value={v.outcome} onChange={(e) => set({ outcome: e.target.value })} className="rounded-xl bg-white" />
    <LinedText label="My testimony" lines={4} maxLength={50000} value={v.testimony} onChange={(e) => set({ testimony: e.target.value })} className="rounded-xl bg-white" /></section>;
}
function Open() {
  const q = useSearchParams();
  const id = q.get("id");
  const row = useRow("prayer_requests", id);
  if (!id) return <New key={q.toString()} />;
  if (row === undefined) return null;
  if (!row) return <Empty title="This prayer is not here" action={<LinkButton href="/prayer">My Prayer List</LinkButton>}>It may have been deleted, or it has not reached this device yet.</Empty>;
  return <Request key={`${row.id}:${row._ext}`} row={row} />;
}
export default function Page() { return <Suspense><Open /></Suspense>; }
