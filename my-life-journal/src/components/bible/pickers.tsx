"use client";
import { Check, Lock } from "lucide-react";
import { useState } from "react";
import { BOOKS, BOOK_BY_ID } from "@/lib/bible/books";
import type { TranslationView } from "@/lib/bible/translations";
import { useRows } from "../app";
import { cx, Input, Modal, Segmented } from "../ui";

/** Old and New Testament, then the chapters of a book. */
export function BookBrowser({ onPick, current }: { onPick: (book: string, chapter: number) => void; current?: { book_id: string; chapter: number } }) {
  const [tab, setTab] = useState<"OT" | "NT">(current ? BOOK_BY_ID[current.book_id].testament : "NT");
  const [open, setOpen] = useState(current?.book_id ?? "");
  const [q, setQ] = useState("");
  const done = useRows("reading_progress", (r) => Boolean(r.completed_at));
  const count = (id: string) => done?.filter((d) => d.book_id === id).length ?? 0;
  const find = q.trim().toLowerCase();
  const list = BOOKS.filter((b) => (find ? b.name.toLowerCase().includes(find) : b.testament === tab));
  return (
    <div>
      <div className="flex flex-wrap items-end gap-3">
        <Segmented label="Testament" value={tab} onChange={(t) => { setTab(t); setQ(""); }} options={[{ value: "OT", label: "Old Testament" }, { value: "NT", label: "New Testament" }]} />
        <div className="min-w-40 flex-1"><Input label="Find a book" type="search" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" /></div>
      </div>
      <ul className="mt-4 divide-y divide-line">
        {list.map((b) => {
          const is = open === b.id, n = count(b.id);
          return (
            <li key={b.id}>
              <button type="button" aria-expanded={is} onClick={() => setOpen(is ? "" : b.id)} className="flex min-h-12 w-full items-center justify-between gap-3 text-left">
                <span className="font-semibold text-navy">{b.name}</span>
                <span className="text-sm text-quiet">{n === b.chapters ? "All read" : n ? `${n} of ${b.chapters} read` : `${b.chapters} ${b.chapters === 1 ? "chapter" : "chapters"}`}</span>
              </button>
              {is && (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1.5 pb-4">
                  {Array.from({ length: b.chapters }, (_, i) => i + 1).map((c) => {
                    const read = done?.some((d) => d.book_id === b.id && d.chapter === c), here = current?.book_id === b.id && current.chapter === c;
                    return <button key={c} type="button" onClick={() => onPick(b.id, c)} aria-label={`${b.name} ${c}${read ? ", read" : ""}`} aria-current={here ? "page" : undefined}
                      className={cx("min-h-11 rounded-xl font-semibold tabular-nums", here ? "bg-navy text-white" : read ? "bg-[#bfe3f4] text-navy" : "bg-mist text-navy hover:bg-powder")}>{c}</button>;
                  })}
                </div>
              )}
            </li>
          );
        })}
        {!list.length && <li className="py-6 text-quiet">No book by that name.</li>}
      </ul>
    </div>
  );
}

const WHY: Record<TranslationView["unavailable_reason"], string> = {
  "": "", licence: "Requires an authorized connection", key: "Licensed, waiting for its connection", disabled: "Turned off by the owner", offline: "Needs an internet connection",
};
export function TranslationPicker({ open, onClose, list, value, onPick, compare }: {
  open: boolean; onClose: () => void; list: TranslationView[]; value: string; onPick: (id: string) => void; compare?: boolean;
}) {
  const ok = list.filter((t) => t.available && (!compare || t.allow_compare)), no = list.filter((t) => !t.available && t.unavailable_reason !== "disabled");
  return (
    <Modal open={open} onClose={onClose} title={compare ? "Read beside" : "Translation"}>
      <ul className="space-y-1.5">
        {ok.map((t) => (
          <li key={t.id}><button type="button" aria-pressed={t.id === value} onClick={() => { onPick(t.id); onClose(); }} className={cx("flex min-h-12 w-full items-center gap-3 rounded-xl px-3.5 text-left", t.id === value ? "bg-powder" : "hover:bg-mist")}>
            <span className="w-12 font-bold text-navy">{t.abbreviation}</span><span className="flex-1">{t.name}</span>{t.id === value && <Check className="size-5 text-blue" />}</button></li>
        ))}
      </ul>
      {no.length > 0 && !compare && <>
        <h3 className="mt-6 text-base">Not available yet</h3>
        <p className="mt-1 text-sm text-quiet">These translations are under copyright. They open here once the publisher has authorized this app.</p>
        <ul className="mt-2 divide-y divide-line">{no.map((t) => <li key={t.id} className="flex items-center gap-3 py-2.5"><Lock className="size-4 shrink-0 text-quiet" /><span className="w-12 font-semibold text-quiet">{t.abbreviation}</span><span className="flex-1"><span className="block text-ink">{t.name}</span><span className="text-sm text-quiet">{WHY[t.unavailable_reason]}</span></span></li>)}</ul>
      </>}
    </Modal>
  );
}
