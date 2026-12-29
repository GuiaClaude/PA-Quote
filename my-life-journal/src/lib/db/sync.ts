import type { SupabaseClient } from "@supabase/supabase-js";
import { newId, onLocalChange, pendingCount, type JournalDB } from "./local";
import { dataFields, merge3, same } from "./merge";
import { KEEP_COPY, TABLES, type TableName } from "./types";

export type SyncState = "idle" | "syncing" | "offline" | "error";
export interface SyncStatus {
  state: SyncState;
  pending: number;
  lastSyncedAt: number | null;
  message: string;
}

type Row = Record<string, unknown> & {
  id: string; rev: number; client_updated_at: string; _dirty?: 0 | 1; _v?: number; _ext?: number; _base?: Record<string, unknown>;
};
type Cursor = { t: string; id: string };

const ZERO = "00000000-0000-0000-0000-000000000000";
/** Re-reads a little history each time, so a write that committed late is not missed. */
const OVERLAP_MS = 30_000;

class Offline extends Error {}
interface DbError { code?: string; message: string; status?: number }

function check(error: DbError | null, status?: number): void {
  if (!error) return;
  // supabase-js reports a failed fetch as status 0 with no Postgres code.
  if (status === 0 || (!error.code && /fetch|network|load failed/i.test(error.message))) throw new Offline(error.message);
  throw Object.assign(new Error(error.message), { code: error.code });
}

const toServer = (r: Row, userId: string) => ({
  ...Object.fromEntries(Object.entries(r).filter(([k]) => !k.startsWith("_") && !["rev", "server_updated_at"].includes(k))),
  user_id: userId,
});
const base = (server: Row) => Object.fromEntries(dataFields(server).map((k) => [k, server[k]]));

export class SyncEngine {
  status: SyncStatus = { state: "idle", pending: 0, lastSyncedAt: null, message: "" };
  private subs = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<void> | null = null;
  private again = false;
  private stopped = false;
  private cleanup: (() => void)[] = [];

  constructor(private db: JournalDB, private sb: SupabaseClient) {}

  subscribe = (fn: () => void) => { this.subs.add(fn); return () => { this.subs.delete(fn); }; };
  snapshot = () => this.status;
  private set(p: Partial<SyncStatus>) { this.status = { ...this.status, ...p }; this.subs.forEach((f) => f()); }

  start() {
    const now = () => void this.sync();
    const visible = () => { if (document.visibilityState === "visible") now(); };
    const offline = () => this.set({ state: "offline" });
    window.addEventListener("online", now);
    window.addEventListener("offline", offline);
    document.addEventListener("visibilitychange", visible);
    const poll = setInterval(visible, 60_000);
    this.cleanup.push(
      () => window.removeEventListener("online", now), () => window.removeEventListener("offline", offline),
      () => document.removeEventListener("visibilitychange", visible), () => clearInterval(poll),
      onLocalChange(() => {
        void pendingCount(this.db).then((pending) => this.set({ pending })).catch(() => {});
        clearTimeout(this.timer);
        this.timer = setTimeout(now, 1200);
      }),
    );
    now();
  }
  async stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    this.cleanup.forEach((f) => f());
    await this.running?.catch(() => {});
  }

  /** Runs a full cycle. A call made while one is running queues exactly one more. */
  sync(): Promise<void> {
    if (this.stopped) return Promise.resolve();
    if (this.running) { this.again = true; return this.running; }
    this.running = (async () => {
      try {
        do {
          this.again = false;
          await this.cycle();
        } while (this.again && !this.stopped);
      } finally { this.running = null; }
    })();
    return this.running;
  }

  private async cycle() {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      this.set({ state: "offline", pending: await pendingCount(this.db) });
      return;
    }
    this.set({ state: "syncing" });
    try {
      const run = async () => { await this.pull(); await this.push(); };
      // Two tabs of the same account must not upload the same rows at once.
      if (typeof navigator !== "undefined" && navigator.locks) await navigator.locks.request(`sync-${this.db.name}`, run);
      else await run();
      const refused = await this.refused();
      this.set({
        state: refused ? "error" : "idle", pending: await pendingCount(this.db), lastSyncedAt: Date.now(),
        message: refused ? `${refused} item${refused > 1 ? "s" : ""} could not be backed up. Your writing is safe on this device.` : "",
      });
    } catch (e) {
      if (this.stopped) return;
      const pending = await pendingCount(this.db).catch(() => this.status.pending);
      if (e instanceof Offline) this.set({ state: "offline", pending });
      else {
        console.error("Sync failed", e);
        this.set({ state: "error", pending, message: "Backup is delayed. Your writing is safe on this device and will be retried." });
      }
    }
  }

  private async refused() {
    let n = 0;
    for (const t of TABLES) n += await this.db.table(t).where("_dirty").equals(1).filter((r) => r._error).count();
    return n;
  }

  // ------------------------------------------------------------------- download

  private async pull() {
    const saved = ((await this.db.meta.get("cursors"))?.value ?? {}) as Record<string, Cursor>;
    const cursors: Record<string, Cursor> = {};
    for (const [t, c] of Object.entries(saved)) cursors[t] = { t: new Date(Date.parse(c.t) - OVERLAP_MS).toISOString(), id: ZERO };
    for (let more = true; more;) {
      const { data, error, status } = await this.sb.rpc("pull_changes", { p_cursors: cursors });
      check(error, status);
      const res = data as { tables: Record<string, Row[]>; deletions: { table_name: TableName; row_id: string; deleted_at: string }[]; limit: number };
      more = false;
      for (const d of res.deletions) await this.applyDeletion(d.table_name, d.row_id);
      const next = { ...saved };
      const lastDel = res.deletions.at(-1);
      if (lastDel) { cursors.deletions = { t: lastDel.deleted_at, id: lastDel.row_id }; if (res.deletions.length >= res.limit) more = true; }
      for (const [t, rows] of Object.entries(res.tables)) {
        for (const r of rows) await this.applyRemote(t as TableName, r);
        const last = rows.at(-1)!;
        cursors[t] = { t: last.server_updated_at as string, id: last.id };
        if (rows.length >= res.limit) more = true;
      }
      for (const [t, c] of Object.entries(cursors)) if (!saved[t] || Date.parse(c.t) > Date.parse(saved[t].t)) { next[t] = c; saved[t] = c; }
      await this.db.meta.put({ key: "cursors", value: next });
    }
  }

  private async applyRemote(t: TableName, server: Row) {
    await this.db.transaction("rw", this.db.table(t), this.db.pending, async () => {
      if (await this.db.pending.get(`${t}:${server.id}`)) return; // deleted here, upload pending
      const local = (await this.db.table(t).get(server.id)) as Row | undefined;
      if (local && (local._dirty || local.rev >= server.rev)) return; // the upload step merges edited rows
      await this.db.table(t).put(this.clean(server, local));
    });
  }
  private clean(server: Row, local?: Row): Row {
    const { user_id: _u, server_updated_at: _s, ...rest } = server;
    return { ...rest, _dirty: 0, _v: local?._v ?? 0, _ext: (local?._ext ?? 0) + (local ? 1 : 0), _base: base(server) } as Row;
  }

  private async applyDeletion(t: TableName, id: string) {
    if (!TABLES.includes(t)) return;
    await this.db.transaction("rw", this.db.table(t), this.db.blobs, async () => {
      const local = (await this.db.table(t).get(id)) as Row | undefined;
      if (!local) return;
      // Edited here after being deleted elsewhere: keep the writing and upload it again.
      if (local._dirty) { await this.db.table(t).update(id, { rev: 0, _base: undefined }); return; }
      await this.db.table(t).delete(id);
      if (t === "user_attachments") await this.db.blobs.delete(id);
    });
  }

  // --------------------------------------------------------------------- upload

  private async push() {
    for (const p of await this.db.pending.toArray()) {
      if (p.path) {
        const { error } = await this.sb.storage.from("attachments").remove([p.path]);
        if (error) check({ message: error.message, code: "storage" });
      }
      const { error, status } = await this.sb.from(p.table).delete().eq("id", p.id);
      check(error, status);
      await this.db.pending.delete(p.key);
    }
    for (const t of TABLES) {
      const done = new Set<string>();
      // Reconciling can add rows (a kept copy), so look again until there are none.
      for (;;) {
      const dirty = ((await this.db.table(t).where("_dirty").equals(1).toArray()) as Row[]).filter((r) => !done.has(r.id));
      if (!dirty.length) break;
      dirty.forEach((r) => done.add(r.id));
      for (let i = 0; i < dirty.length; i += 4)
        await Promise.all(dirty.slice(i, i + 4).map((r) => this.pushSafely(t, r.id)));
      }
    }
  }

  /** One row the server refuses must not hold back the rest. */
  private async pushSafely(t: TableName, id: string) {
    try { await this.pushRow(t, id); } catch (e) {
      const code = (e as DbError).code ?? "";
      // 22/23: the data itself was refused. Anything else is temporary.
      if (!/^(22|23|storage_refused)/.test(code)) throw e;
      console.error(`Could not back up ${t}`, code, (e as Error).message);
      await this.db.table(t).update(id, { _error: code });
    }
  }

  private async pushRow(t: TableName, id: string, attempt = 0): Promise<void> {
    if (attempt > 4) throw new Error(`${t}: still changing after ${attempt} attempts`);
    const local = (await this.db.table(t).get(id)) as Row | undefined;
    if (!local?._dirty) return;
    if (t === "user_attachments") await this.uploadFile(local);
    const body = toServer(local, this.db.userId);

    if (local.rev === 0) {
      const { data, error, status } = await this.sb.from(t).insert(body).select().single();
      if (!error) return this.accept(t, local, data as Row);
      if (error.code !== "23505") check(error, status);
    } else {
      const { data, error, status } = await this.sb.from(t).update(body).eq("id", id).eq("rev", local.rev).select().maybeSingle();
      check(error, status);
      if (data) return this.accept(t, local, data as Row);
    }

    // The server has a different version than the one this edit started from.
    const { data: server, error, status } = await this.sb.from(t).select().eq("id", id).maybeSingle();
    check(error, status);
    if (!server) {
      if (local.rev === 0) throw Object.assign(new Error("duplicate"), { code: "23505" });
      await this.db.table(t).update(id, { rev: 0, _base: undefined });
      return this.pushRow(t, id, attempt + 1);
    }
    await this.reconcile(t, local, server as Row);
    return this.pushRow(t, id, attempt + 1);
  }

  private async accept(t: TableName, sent: Row, server: Row) {
    const { user_id: _u, server_updated_at: _s, ...rest } = server;
    await this.db.transaction("rw", this.db.table(t), async () => {
      const now = (await this.db.table(t).get(sent.id)) as Row | undefined;
      if (!now) return; // deleted meanwhile; the deletion is queued
      if (now._v === sent._v) await this.db.table(t).put({ ...rest, _dirty: 0, _v: now._v, _ext: now._ext ?? 0, _base: base(server) });
      else await this.db.table(t).update(sent.id, { rev: server.rev, _base: base(server) }); // edited during the upload
    });
  }

  private async reconcile(t: TableName, sent: Row, server: Row) {
    // Same edit: an earlier upload succeeded but its answer was lost.
    if (Date.parse(sent.client_updated_at) === Date.parse(server.client_updated_at) &&
        dataFields(server).every((k) => same(sent[k], server[k]))) return this.accept(t, sent, server);
    const copyId = newId();
    await this.db.transaction("rw", this.db.table(t), async () => {
      const local = (await this.db.table(t).get(sent.id)) as Row | undefined;
      if (!local) return;
      const { merged, conflicts } = merge3(local._base, local, server);
      const localNewer = Date.parse(local.client_updated_at) > Date.parse(server.client_updated_at);
      const clash = conflicts.some((c) => c.startsWith("sections.") || ["title", "description", "learning", "body", "items"].includes(c));
      if (clash && KEEP_COPY.has(t)) {
        const older = localNewer ? server : local;
        const { user_id: _u, server_updated_at: _s, ...rest } = older;
        const label = `${String(older.title ?? "") || "Untitled"} (other version)`.slice(0, 300);
        await this.db.table(t).put({
          ...rest, id: copyId, ...("title" in older ? { title: label } : {}), rev: 0, _dirty: 1, _v: 1, _ext: 0, _base: undefined, _error: undefined,
        });
      }
      const { user_id: _u, server_updated_at: _s, ...rest } = merged as Row;
      await this.db.table(t).put({
        ...rest, id: local.id, created_at: server.created_at, rev: server.rev,
        client_updated_at: localNewer ? local.client_updated_at : new Date().toISOString(),
        _dirty: 1, _v: (local._v ?? 0) + 1, _ext: (local._ext ?? 0) + 1, _base: base(server),
      });
    });
  }

  private async uploadFile(row: Row) {
    const stored = await this.db.blobs.get(row.id);
    if (!stored || stored.uploaded) return;
    const { error } = await this.sb.storage.from("attachments").upload(row.path as string, stored.blob, {
      contentType: row.mime as string, upsert: true,
    });
    if (error) {
      const status = Number((error as { statusCode?: string }).statusCode ?? 0);
      if (status >= 400 && status < 500 && status !== 401 && status !== 429) throw Object.assign(new Error(error.message), { code: "storage_refused" });
      throw /fetch|network|load failed/i.test(error.message) ? new Offline(error.message) : error;
    }
    await this.db.blobs.update(row.id, { uploaded: 1 });
  }
}
