"use client";
import { ArrowUp, BadgeCheck, CircleStop, NotebookPen, Sparkles, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useApp, useProfile } from "@/components/app";
import { Markdown } from "@/components/markdown";
import { PassagePicker } from "@/components/passage";
import { Button, Card, IconButton, LinkButton, Modal, PageHeader, Toggle, useUi } from "@/components/ui";
import { formatReference, passageFrom, type Passage } from "@/lib/bible/reference";
import { entryHref } from "@/lib/content/templates";
import { dayOf, mediumDate } from "@/lib/dates";
import { create, newId } from "@/lib/db/local";
import { api, apiError, cloudEnabled, supabase } from "@/lib/supabase";

interface Turn { role: "user" | "assistant"; content: string; quotes?: { quote: string; reference: string; ok: boolean }[]; note?: string; about?: string }
const IDEAS = ["What is happening in this passage?", "What was life like for the first readers?", "How have Christians understood this differently?", "Give me three questions for reflection."];
const GENERAL = ["I am new to the Bible. Where should I start?", "What does “grace” mean?", "How can I learn to pray?", "Help me review what I learned this week."];

function Companion() {
  const q = useSearchParams();
  const router = useRouter();
  const { db, sync } = useApp();
  const { toast, ask } = useUi();
  const [profile, setProfile] = useProfile();
  const [ready, setReady] = useState<boolean | null>(null);
  const [passage, setPassage] = useState<Passage | null>(() => passageFrom(q));
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [looking, setLooking] = useState("");
  const [error, setError] = useState("");
  const [picking, setPicking] = useState(false);
  const [history, setHistory] = useState<{ id: string; title: string; updated_at: string }[] | null>(null);
  const conv = useRef<string | null>(null);
  const stop = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const check = useCallback(() => { setReady(null); fetch("/api/companion").then((r) => r.json()).then((j: { available: boolean }) => setReady(j.available), () => setReady(false)); }, []);
  useEffect(check, [check]);
  useEffect(() => () => stop.current?.abort(), []);
  useEffect(() => { if (turns.length) end.current?.scrollIntoView({ block: "end" }); }, [turns.length]);

  const send = async (question: string) => {
    if (!question.trim() || busy) return;
    const asked: Turn = { role: "user", content: question.trim().slice(0, 4000), about: passage ? formatReference(passage) : undefined };
    const before = turns.filter((t) => t.content);
    setTurns([...before, asked, { role: "assistant", content: "" }]);
    setText(""); setBusy(true); setError(""); setLooking("");
    const c = (stop.current = new AbortController());
    let answer = "", ended = false;
    const put = (t: Partial<Turn>) => setTurns((l) => [...l.slice(0, -1), { ...l.at(-1)!, ...t }]);
    // An unanswered question is given back, so nothing typed is lost.
    const giveBack = () => { if (!answer) { setTurns(before); setText((t) => t || asked.content); } };
    try {
      // The model keeps the recent part of the conversation, always starting with a question.
      const recent = [...before, asked].slice(-21);
      while (recent[0].role !== "user") recent.shift();
      const r = await api("/api/companion", { method: "POST", signal: c.signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ turns: recent.map(({ role, content }) => ({ role, content: content.slice(0, 12000) })), passage, conversation_id: conv.current }) });
      if (!r.ok) throw new Error(await apiError(r));
      const reader = r.body!.pipeThrough(new TextDecoderStream()).getReader();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += value;
        const lines = buf.split("\n");
        buf = lines.pop()!;
        for (const l of lines.filter(Boolean)) {
          const e = JSON.parse(l) as { type: string; text?: string; reference?: string; id?: string; quotes?: Turn["quotes"]; note?: string; message?: string };
          if (e.type === "text") { answer += e.text; setLooking(""); put({ content: answer }); }
          if (e.type === "lookup") setLooking(e.reference!);
          if (e.type === "conversation") conv.current = e.id!;
          if (e.type === "done") { ended = true; put({ quotes: e.quotes, note: e.note }); }
          if (e.type === "error") throw new Error(e.message);
        }
      }
      if (!ended) throw new Error("The answer was interrupted. Please try again.");
    } catch (e) {
      if (!c.signal.aborted) setError(navigator.onLine ? (e as Error).message : "The companion needs an internet connection.");
      giveBack();
    } finally { setBusy(false); setLooking(""); }
  };
  const keep = async (t: Turn, i: number) => {
    const paragraphs = [`AI-assisted study notes from My Faith Companion, saved ${mediumDate(dayOf())}. Please check them against Scripture.`, `My question: ${turns[i - 1]?.content ?? ""}`, ...t.content.replace(/\*\*|^#+\s/gm, "").split(/\n+/)].filter((x) => x.trim());
    const id = newId(), title = `AI study notes: ${(turns[i - 1]?.content ?? "Question").slice(0, 80)}`;
    await create(db, "journal_entries", id, { kind: "note", title, entry_date: dayOf(), book_id: passage?.book_id ?? null, chapter: passage?.chapter ?? null, verse_start: passage?.verse_start ?? null, verse_end: passage?.verse_end ?? null, translation_id: passage ? "bsb" : null,
      sections: { body: { doc: { type: "doc", content: paragraphs.map((p) => ({ type: "paragraph", content: [{ type: "text", text: p }] })) } } }, search_text: [title, ...paragraphs].join("\n") });
    toast("Saved as a new study note"); router.push(entryHref("note", id));
  };
  const openHistory = async () => {
    const { data, error: e } = await supabase().from("ai_conversations").select("id,title,updated_at").order("updated_at", { ascending: false }).limit(100);
    if (e) toast("Your conversations could not be loaded."); else setHistory(data);
  };
  const resume = async (id: string) => {
    const { data, error: e } = await supabase().from("ai_messages").select("role,content").eq("conversation_id", id).order("created_at");
    if (e) { toast("That conversation could not be loaded."); return; }
    conv.current = id; setTurns(data as Turn[]); setHistory(null);
  };

  const head = <PageHeader title="My Faith Companion" intro="An AI study helper for questions about Scripture. It can be wrong, and it does not speak for God or replace your church, your pastor, or prayer." />;
  if (!cloudEnabled || ready === false) return <div className="mx-auto max-w-2xl">{head}<Card><h2 className="text-xl">Not available right now</h2><p className="mt-2 text-ink">{!cloudEnabled ? "The companion needs an account, and accounts are not connected yet." : navigator.onLine ? "The owner has not connected the companion yet." : "The companion needs an internet connection."} Everything else in your journal works without it.</p>
    <div className="mt-5 flex flex-wrap gap-2">{cloudEnabled && <Button variant="outline" onClick={check}>Check again</Button>}<LinkButton variant="soft" href="/bible/search">Search the Bible instead</LinkButton></div></Card></div>;
  if (ready === null) return <div className="mx-auto max-w-2xl">{head}</div>;
  if (!profile.ai_consent) return <div className="mx-auto max-w-2xl">{head}<Card><h2 className="text-xl">Before you begin</h2>
    <ul className="mt-3 list-disc space-y-2 pl-5 text-ink"><li>Your questions, and the Bible passage you choose, are sent to Anthropic, the company that provides the AI. They may keep them for up to 30 days.</li><li>Your journal, prayers and notes are never sent. Only what you type here is.</li><li>Answers are written by AI. Verses it quotes are checked against the Berean Standard Bible and the King James Version, and anything that does not match is marked.</li><li>In a crisis, please contact emergency services or someone you trust. This is not counselling.</li></ul>
    <Button className="mt-6" onClick={async () => { await setProfile({ ai_consent: true }); await sync?.sync(); }}>I understand, turn it on</Button></Card></div>;

  return (
    <div className="mx-auto max-w-2xl">
      {head}
      <div className="flex flex-wrap items-center gap-2"><Button variant="soft" small onClick={() => setPicking(true)}>{passage ? `About ${formatReference(passage)}` : "Choose a passage"}</Button>{passage && <Button variant="ghost" small onClick={() => setPassage(null)}>Remove</Button>}
        {turns.length > 0 && <Button variant="ghost" small disabled={busy} onClick={() => { setTurns([]); conv.current = null; }}>New conversation</Button>}{profile.ai_history && <Button variant="ghost" small onClick={() => void openHistory()}>Past conversations</Button>}</div>
      <div className="mt-6 space-y-6" aria-live="polite" aria-busy={busy}>
        {!turns.length && <ul className="grid gap-2 sm:grid-cols-2">{(passage ? IDEAS : GENERAL).map((x) => <li key={x}><button type="button" onClick={() => void send(x)} className="min-h-14 w-full rounded-2xl border border-line bg-white px-4 py-3 text-left font-medium text-navy hover:bg-powder/50">{x}</button></li>)}</ul>}
        {turns.map((t, i) => t.role === "user" ? <div key={i} className="ml-auto w-fit max-w-[88%] rounded-3xl rounded-br-md bg-navy px-5 py-3 text-white">{t.about && <p className="text-sm text-sky">About {t.about}</p>}<p className="whitespace-pre-wrap">{t.content}</p></div>
          : <article key={i} className="rounded-3xl border border-line bg-white p-5 shadow-card"><p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-blue"><Sparkles className="size-4" />AI-assisted answer</p>
            {t.content ? <Markdown text={t.content} /> : !t.note && <p className="text-quiet">{looking ? `Reading ${looking}…` : "Thinking…"}</p>}
            {t.note && <p className="mt-3 text-danger">{t.note}</p>}
            {t.quotes?.length ? <ul className="mt-4 space-y-1.5 border-t border-line pt-3 text-sm">{t.quotes.map((x, j) => <li key={j} className="flex items-start gap-2">{x.ok ? <BadgeCheck className="mt-0.5 size-4 shrink-0 text-blue" /> : <TriangleAlert className="mt-0.5 size-4 shrink-0 text-danger" />}<span>{x.ok ? `${x.reference} matches the Bible text` : `${x.reference || "A quotation"} could not be matched to the BSB or KJV. Please check it yourself.`}</span></li>)}</ul> : null}
            {t.content && !(busy && i === turns.length - 1) && <Button variant="ghost" small className="-ml-3 mt-3" onClick={() => void keep(t, i)}><NotebookPen className="size-4" />Save as a new note</Button>}</article>)}
        {error && <p role="alert" className="rounded-2xl bg-[#fbeced] px-4 py-3 text-danger">{error}</p>}
        <div ref={end} className="scroll-mb-48" />
      </div>
      <form onSubmit={(e) => { e.preventDefault(); void send(text); }} className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] mt-6 flex items-end gap-2 rounded-3xl border border-silver bg-white p-2 shadow-pop lg:bottom-6">
        <textarea aria-label="Your question" rows={1} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && matchMedia("(pointer:fine)").matches) { e.preventDefault(); void send(text); } }} placeholder="Ask a question" className="field-sizing-content max-h-40 min-h-11 flex-1 resize-none bg-transparent px-3 py-2.5" />
        {busy ? <IconButton label="Stop" active onClick={() => stop.current?.abort()}><CircleStop /></IconButton> : <IconButton type="submit" label="Send" active disabled={!text.trim()}><ArrowUp /></IconButton>}
      </form>
      <div className="mt-6"><Toggle label="Keep my conversations" hint="Off unless you turn it on. Saved conversations are private to you." checked={profile.ai_history} onChange={async (v) => { await setProfile({ ai_history: v }); await sync?.sync(); }} />
        <button type="button" className="text-sm font-semibold text-blue underline" onClick={async () => { await setProfile({ ai_consent: false }); toast("My Faith Companion is off"); }}>Turn off My Faith Companion</button></div>
      <PassagePicker open={picking} onClose={() => setPicking(false)} value={passage} onPick={setPassage} />
      <Modal open={Boolean(history)} onClose={() => setHistory(null)} title="Past conversations">{history?.length ? <ul className="divide-y divide-line">{history.map((h) => <li key={h.id} className="flex items-center gap-2"><button type="button" className="min-h-14 min-w-0 flex-1 text-left" onClick={() => void resume(h.id)}><span className="block truncate font-medium text-navy">{h.title}</span><span className="text-sm text-quiet">{mediumDate(dayOf(new Date(h.updated_at)))}</span></button>
        <Button small variant="ghost" onClick={async () => { if (!(await ask({ title: "Delete this conversation?", body: h.title, confirm: "Delete", danger: true }))) return; const { error: e } = await supabase().from("ai_conversations").delete().eq("id", h.id); if (e) { toast("It could not be deleted. Please try again."); return; } if (conv.current === h.id) conv.current = null; setHistory((l) => l?.filter((x) => x.id !== h.id) ?? null); }}>Delete</Button></li>)}</ul> : <p className="text-quiet">Nothing saved yet.</p>}</Modal>
      <p className="mt-4 text-sm text-quiet"><Link className="underline" href="/privacy">How your information is used</Link></p>
    </div>
  );
}
export default function Page() { return <Suspense><Companion /></Suspense>; }
