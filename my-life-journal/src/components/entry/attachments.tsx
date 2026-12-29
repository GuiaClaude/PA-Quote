"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { FileText, Paperclip, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { create, newId, remove, type JournalDB } from "@/lib/db/local";
import type { EntryTable, Local } from "@/lib/db/types";
import { cloudEnabled, supabase } from "@/lib/supabase";
import { useApp, useRows } from "../app";
import { Button, IconButton, useUi } from "../ui";

const MAX = 20 * 1024 * 1024;
const TYPES = "image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,application/pdf,text/plain,text/markdown,.md,.doc,.docx,.ppt,.pptx,.xls,.xlsx";
const BY_EXT: Record<string, string> = {
  md: "text/markdown", txt: "text/plain", pdf: "application/pdf", heic: "image/heic", heif: "image/heif", doc: "application/msword", ppt: "application/vnd.ms-powerpoint", xls: "application/vnd.ms-excel",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", ...Object.values(BY_EXT)]);

/** Large photos are made smaller before saving, so they sync quickly on mobile data. */
async function shrink(file: File): Promise<{ blob: Blob; mime: string }> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 1_500_000) return { blob: file, mime: file.type };
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const k = Math.min(1, 2200 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.86));
    return blob && blob.size < file.size ? { blob, mime: "image/jpeg" } : { blob: file, mime: file.type };
  } catch { return { blob: file, mime: file.type }; }
}

/** The file from this device, or downloaded once and kept for offline use. */
export async function attachmentBlob(db: JournalDB, a: Local<"user_attachments">): Promise<Blob | null> {
  const here = await db.blobs.get(a.id);
  if (here) return here.blob;
  if (!cloudEnabled) return null;
  const { data } = await supabase().storage.from("attachments").download(a.path);
  if (data) await db.blobs.put({ id: a.id, blob: data, uploaded: 1 });
  return data;
}

export function Attachments({ table, parentId, ensure }: { table: EntryTable; parentId: string; ensure: () => Promise<void> }) {
  const { db, person } = useApp();
  const { toast, ask } = useUi();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const rows = useRows("user_attachments", (r) => r.parent_id === parentId, [parentId]);
  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      await ensure();
      for (const f of files) {
        const type = f.type || BY_EXT[f.name.split(".").pop()!.toLowerCase()] || "";
        if (!ALLOWED.has(type)) { toast(`${f.name}: this kind of file cannot be attached.`); continue; }
        const { blob, mime } = await shrink(f);
        if (blob.size > MAX) { toast(`${f.name} is larger than 20 MB.`); continue; }
        const id = newId();
        await db.blobs.put({ id, blob, uploaded: 0 });
        await create(db, "user_attachments", id, { parent_table: table, parent_id: parentId, name: f.name.slice(0, 300), mime: mime || type, size: blob.size, path: `${person!.id}/${id}` });
      }
    } finally { setBusy(false); if (input.current) input.current.value = ""; }
  };
  return (
    <section aria-label="Attachments" className="mt-8">
      <div className="flex items-center justify-between"><h2 className="text-lg">Attachments</h2>
        <Button variant="outline" small disabled={busy} onClick={() => input.current?.click()}><Paperclip className="size-4" />{busy ? "Adding…" : "Add photo or file"}</Button></div>
      <input ref={input} type="file" multiple accept={TYPES} className="hidden" aria-label="Choose files to attach" onChange={(e) => void add(e.target.files)} />
      {Boolean(rows?.length) && (
        <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {rows!.map((a) => (
            <li key={a.id} className="relative overflow-hidden rounded-2xl border border-line bg-white">
              <Preview a={a} />
              <div className="flex items-center gap-1 pl-3"><span className="min-w-0 flex-1 truncate text-sm" title={a.name}>{a.name}</span>
                <IconButton label={`Remove ${a.name}`} onClick={async () => { if (await ask({ title: "Remove this attachment?", body: a.name, confirm: "Remove", danger: true })) await remove(db, "user_attachments", a.id); }}><Trash2 /></IconButton></div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
function Preview({ a }: { a: Local<"user_attachments"> }) {
  const { db } = useApp();
  const { toast } = useUi();
  const image = /^image\/(jpeg|png|webp|gif)$/.test(a.mime);
  const [url, setUrl] = useState("");
  const blob = useLiveQuery(async () => (image ? attachmentBlob(db, a).catch(() => null) : null), [db, a.id, image]);
  useEffect(() => { if (!blob) return; const u = URL.createObjectURL(blob); setUrl(u); return () => URL.revokeObjectURL(u); }, [blob]);
  const open = async () => {
    const b = await attachmentBlob(db, a).catch(() => null);
    if (!b) { toast("This file is not on this device yet. Connect to the internet to open it."); return; }
    const u = URL.createObjectURL(b);
    const link = Object.assign(document.createElement("a"), { href: u, download: a.name });
    link.click();
    setTimeout(() => URL.revokeObjectURL(u), 10_000);
  };
  return (
    <button type="button" onClick={open} aria-label={`Download ${a.name}`} className="flex h-32 w-full items-center justify-center bg-powder/50">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {image && url ? <img src={url} alt="" className="size-full object-cover" /> : <FileText className="size-9 text-blue" />}
    </button>
  );
}
