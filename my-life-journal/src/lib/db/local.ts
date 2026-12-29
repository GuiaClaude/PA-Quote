import Dexie, { type Table } from "dexie";
import { TABLES, type Local, type TableName, type Tables } from "./types";

export interface PendingDelete { key: string; table: TableName; id: string; path?: string }
export interface StoredBlob { id: string; blob: Blob; uploaded: 0 | 1 }

/** One IndexedDB database per account: people sharing a device never share data. */
export class JournalDB extends Dexie {
  pending!: Table<PendingDelete, string>;
  blobs!: Table<StoredBlob, string>;
  meta!: Table<{ key: string; value: unknown }, string>;

  constructor(readonly userId: string, name = userId) {
    super(`mlj-${name}`);
    this.version(1).stores({
      ...Object.fromEntries(TABLES.map((t) => [t, "id, _dirty"])),
      prayer_updates: "id, _dirty, prayer_id",
      plan_progress: "id, _dirty, enrollment_id",
      scripture_highlights: "id, _dirty, [book_id+chapter]",
      scripture_bookmarks: "id, _dirty, [book_id+chapter]",
      scripture_notes: "id, _dirty, [book_id+chapter]",
      memory_practices: "id, _dirty, verse_id",
      user_attachments: "id, _dirty, parent_id",
      pending: "key",
      blobs: "id",
      meta: "key",
    });
  }
  rows<T extends TableName>(t: T): Table<Local<T>, string> {
    return this.table(t) as Table<Local<T>, string>;
  }
}

type Data<T extends TableName> = Omit<Tables[T], "id" | "created_at" | "client_updated_at" | "rev">;
type Listener = () => void;
const listeners = new Set<Listener>();
/** Called after every local change, so the sync engine can schedule an upload. */
export function onLocalChange(fn: Listener) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
const changed = () => listeners.forEach((l) => l());

export const newId = () => crypto.randomUUID();

/** Same inputs give the same id on every device, so "highlight John 3:16" made twice is one row. */
export async function stableId(...parts: (string | number)[]): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(parts.join("|")))).slice(0, 16);
  h[6] = (h[6] & 0x0f) | 0x80;
  h[8] = (h[8] & 0x3f) | 0x80;
  const x = Array.from(h, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

export async function create<T extends TableName>(db: JournalDB, t: T, id: string, data: Data<T>): Promise<string> {
  const now = new Date().toISOString();
  await db.transaction("rw", db.table(t), db.pending, async () => {
    await db.rows(t).add({ ...data, id, created_at: now, client_updated_at: now, rev: 0, _dirty: 1, _v: 1, _ext: 0 } as unknown as Local<T>);
    // Re-creating something whose deletion has not been uploaded yet.
    await db.pending.delete(`${t}:${id}`);
  });
  changed();
  return id;
}

/** Applies a change to an existing row. Returns false if the row is gone. */
export async function update<T extends TableName>(
  db: JournalDB, t: T, id: string, patch: Partial<Data<T>> | ((row: Local<T>) => Partial<Data<T>>),
): Promise<boolean> {
  const ok = await db.transaction("rw", db.table(t), async () => {
    const row = await db.rows(t).get(id);
    if (!row) return false;
    const p = typeof patch === "function" ? patch(row) : patch;
    await db.rows(t).put({ ...row, ...p, client_updated_at: new Date().toISOString(), _dirty: 1, _v: row._v + 1, _error: undefined });
    return true;
  });
  if (ok) changed();
  return ok;
}

export async function upsert<T extends TableName>(db: JournalDB, t: T, id: string, defaults: Data<T>, patch: Partial<Data<T>>) {
  if (await update(db, t, id, patch)) return;
  try {
    await create(db, t, id, { ...defaults, ...patch });
  } catch (e) {
    if ((e as Error).name !== "ConstraintError") throw e;
    await update(db, t, id, patch); // created by a parallel call
  }
}

const CHILDREN: Partial<Record<TableName, { table: TableName; key: string }[]>> = {
  prayer_requests: [{ table: "prayer_updates", key: "prayer_id" }, { table: "answered_prayers", key: "prayer_id" }],
  plan_enrollments: [{ table: "plan_progress", key: "enrollment_id" }],
  memory_verses: [{ table: "memory_practices", key: "verse_id" }],
  ...Object.fromEntries((["journal_entries", "soap_reflections", "gratitude_entries", "weekly_reflections", "monthly_reflections"] as const)
    .map((t) => [t, [{ table: "user_attachments", key: "parent_id" }]])),
};

export async function remove(db: JournalDB, t: TableName, id: string) {
  const kids = CHILDREN[t] ?? [];
  await db.transaction("rw", [db.table(t), db.pending, db.blobs, ...kids.map((k) => db.table(k.table))], async () => {
    for (const k of kids) {
      const rows = (await db.table(k.table).toArray()).filter((r) => r[k.key] === id);
      for (const r of rows) await drop(db, k.table, r);
    }
    const row = await db.table(t).get(id);
    if (row) await drop(db, t, row);
  });
  changed();
}

async function drop(db: JournalDB, t: TableName, row: { id: string; path?: string }) {
  await db.table(t).delete(row.id);
  if (t === "user_attachments") await db.blobs.delete(row.id);
  // Queued even if never uploaded: an upload may be in flight right now.
  await db.pending.put({ key: `${t}:${row.id}`, table: t, id: row.id, path: row.path });
}

export async function pendingCount(db: JournalDB): Promise<number> {
  const counts = await Promise.all(TABLES.map((t) => db.table(t).where("_dirty").equals(1).count()));
  return counts.reduce((a, b) => a + b, 0) + (await db.pending.count());
}

export const verseKey = (uid: string, kind: "highlight" | "bookmark", book: string, ch: number, v: number) => stableId(uid, kind, book, ch, v);
export const chapterKey = (uid: string, book: string, ch: number) => stableId(uid, "chapter", book, ch);

/** Copies everything written before an account existed into the signed-in account. */
export async function importFrom(from: JournalDB, to: JournalDB) {
  let n = 0;
  for (const t of TABLES) {
    if (t === "profiles" || t === "notification_preferences") continue;
    for (const row of await from.table(t).toArray()) {
      if (t === "scripture_highlights") row.id = await verseKey(to.userId, "highlight", row.book_id, row.chapter, row.verse);
      if (t === "scripture_bookmarks") row.id = await verseKey(to.userId, "bookmark", row.book_id, row.chapter, row.verse);
      if (t === "reading_progress") row.id = await chapterKey(to.userId, row.book_id, row.chapter);
      if (await to.table(t).get(row.id)) continue;
      const path = t === "user_attachments" ? { path: row.path.replace(/^[^/]+/, to.userId) } : {};
      await to.table(t).put({ ...row, ...path, rev: 0, _dirty: 1, _base: undefined });
      n++;
    }
  }
  for (const b of await from.blobs.toArray()) await to.blobs.put({ ...b, uploaded: 0 });
  await from.delete();
  changed();
  return n;
}
