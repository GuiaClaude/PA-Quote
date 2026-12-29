"use client";
import { strToU8, zip, type AsyncZippable } from "fflate";
import { attachmentBlob } from "@/components/entry/attachments";
import type { JournalDB } from "@/lib/db/local";
import { TABLES } from "@/lib/db/types";
import { cloudEnabled, supabase } from "@/lib/supabase";
import { dayOf } from "@/lib/dates";
import { download } from "./download";

/** Everything the person has written, as readable JSON, with their files. */
export async function exportEverything(db: JournalDB): Promise<{ missing: number }> {
  const data: Record<string, unknown> = {};
  for (const t of TABLES) data[t] = (await db.table(t).toArray()).map((r: Record<string, unknown>) => Object.fromEntries(Object.entries(r).filter(([k]) => !k.startsWith("_"))));
  if (cloudEnabled) for (const t of ["ai_conversations", "ai_messages"]) {
    const rows: unknown[] = [];
    for (let from = 0; ; from += 1000) {
      const { data: page, error } = await supabase().from(t).select().order("id").range(from, from + 999);
      if (error) throw new Error("Your saved companion conversations could not be read. Please connect to the internet and try again.");
      rows.push(...page);
      if (page.length < 1000) break;
    }
    data[t] = rows;
  }
  const files: AsyncZippable = {
    "journal.json": strToU8(JSON.stringify({ app: "MY LIFE JOURNAL", exported_at: new Date().toISOString(), data }, null, 2)),
    "README.txt": strToU8("This is your copy of MY LIFE JOURNAL.\n\njournal.json holds everything you wrote, grouped by kind.\nThe attachments folder holds the photos and files you added.\nTo print your journal, use Export as PDF in the app.\n"),
  };
  let missing = 0;
  for (const a of await db.rows("user_attachments").toArray()) {
    const b = await attachmentBlob(db, a).catch(() => null);
    if (b) files[`attachments/${a.id.slice(0, 8)}-${a.name.replace(/[^\p{L}\p{N}._ -]/gu, "_")}`] = [new Uint8Array(await b.arrayBuffer()), { level: 0 }];
    else missing++;
  }
  const out = await new Promise<Uint8Array>((ok, no) => zip(files, (e, d) => (e ? no(e) : ok(d))));
  download(new Blob([out as BlobPart], { type: "application/zip" }), `my-life-journal-${dayOf()}.zip`);
  return { missing };
}
