import { beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { anon, newUser, service } from "./helpers";

type U = Awaited<ReturnType<typeof newUser>>;
let a: U, b: U;
const id = () => crypto.randomUUID();
const d = "2026-01-05";
const ids: Record<string, string> = {};

/** One row per private table, owned by user A. */
const seed = (u: string) => {
  const prayer = id(), enrol = id(), verse = id();
  const rows: [string, Record<string, unknown>][] = [
    ["prayer_requests", { id: prayer, title: "Private", requested_on: d }],
    ["prayer_updates", { id: id(), prayer_id: prayer, noted_on: d, body: "x" }],
    ["answered_prayers", { id: id(), prayer_id: prayer, answered_on: d }],
    ["plan_enrollments", { id: enrol, plan_id: "a30d0000-0000-4000-8000-000000000001", started_on: d }],
    ["plan_progress", { id: id(), enrollment_id: enrol, day: 1 }],
    ["journal_entries", { id: id(), kind: "note", title: "Private", entry_date: d }],
    ["soap_reflections", { id: id(), entry_date: d, enrollment_id: enrol, prayer_id: prayer }],
    ["gratitude_entries", { id: id(), entry_date: d }],
    ["weekly_reflections", { id: id(), entry_date: d, week_start: d }],
    ["monthly_reflections", { id: id(), entry_date: d, month_start: d }],
    ["scripture_bookmarks", { id: id(), book_id: "JHN", chapter: 3, verse: 16 }],
    ["scripture_highlights", { id: id(), book_id: "JHN", chapter: 3, verse: 16, color: "sky" }],
    ["scripture_notes", { id: id(), book_id: "JHN", chapter: 3, verse_start: 16, verse_end: 16, body: "n" }],
    ["reading_progress", { id: id(), book_id: "JHN", chapter: 3, last_read_at: new Date().toISOString() }],
    ["memory_verses", { id: verse, book_id: "JHN", chapter: 3, verse_start: 16, verse_end: 16 }],
    ["memory_practices", { id: id(), verse_id: verse, practiced_on: d }],
    ["ai_conversations", { id: id(), title: "c" }],
    ["push_subscriptions", { id: id(), endpoint: `https://push.example/${id()}`, p256dh: "k", auth: "a" }],
  ];
  const att = id();
  rows.push(["user_attachments", { id: att, parent_table: "journal_entries", parent_id: id(), name: "a.png", mime: "image/png", size: 3, path: `${u}/${att}` }]);
  return rows;
};

beforeAll(async () => {
  [a, b] = await Promise.all([newUser("A"), newUser("B")]);
  for (const [t, row] of seed(a.id)) {
    const { error } = await a.sb.from(t).insert({ ...row, user_id: a.id });
    expect(error, `${t}: ${error?.message}`).toBeNull();
    ids[t] = row.id as string;
  }
  ids.profiles = a.id;
  ids.notification_preferences = a.id;
});

describe("row level security", () => {
  it("covers every table that has a user_id", async () => {
    const covered = new Set([...Object.keys(ids), "deletions", "subscriptions", "admin_users", "reminder_log", "usage_counters", "ai_messages"]);
    const { execSync } = await import("node:child_process");
    const sql = "select table_name from information_schema.columns where table_schema='public' and column_name='user_id'";
    const out = execSync(`docker exec supabase_db_my-life-journal psql -U postgres -Atc "${sql}"`, { encoding: "utf8" }).trim().split("\n");
    expect(out.filter((t) => !covered.has(t))).toEqual([]);
  });

  it("hides every private row from other users and from visitors", async () => {
    for (const t of Object.keys(ids)) {
      expect((await a.sb.from(t).select("id").eq("id", ids[t])).data, `${t} owner`).toHaveLength(1);
      expect((await b.sb.from(t).select("id").eq("id", ids[t])).data, `${t} other user`).toEqual([]);
      const v = await anon().from(t).select("id").eq("id", ids[t]);
      expect(v.data ?? [], `${t} visitor`).toEqual([]);
    }
  });

  it("stops other users changing or deleting rows", async () => {
    for (const t of Object.keys(ids)) {
      const col = t === "push_subscriptions" ? { auth: "stolen" } : t === "ai_conversations" ? { title: "stolen" } : { client_updated_at: "2020-01-01T00:00:00Z" };
      expect((await b.sb.from(t).update(col).eq("id", ids[t]).select("id")).data ?? [], t).toEqual([]);
      expect((await b.sb.from(t).delete().eq("id", ids[t]).select("id")).data ?? [], t).toEqual([]);
      expect((await a.sb.from(t).select("id").eq("id", ids[t])).data, `${t} survives`).toHaveLength(1);
    }
  });

  it("stops rows being written in someone else's name or attached to their data", async () => {
    const forged = await b.sb.from("journal_entries").insert({ id: id(), user_id: a.id, kind: "note", entry_date: d });
    expect(forged.error).not.toBeNull();
    const child = await b.sb.from("prayer_updates").insert({ id: id(), user_id: b.id, prayer_id: ids.prayer_requests, noted_on: d });
    expect(child.error?.code).toBe("23503");
    const moved = await a.sb.from("journal_entries").update({ user_id: b.id }).eq("id", ids.journal_entries).select("user_id");
    expect(moved.data?.[0]?.user_id ?? a.id).toBe(a.id);
  });

  it("pull_changes only returns the caller's rows", async () => {
    const mine = (await a.sb.rpc("pull_changes")).data as { tables: Record<string, { user_id: string }[]> };
    const theirs = (await b.sb.rpc("pull_changes")).data as { tables: Record<string, { user_id: string }[]> };
    expect(Object.keys(mine.tables).length).toBe(19);
    expect(Object.values(theirs.tables).flat().every((r) => r.user_id === b.id)).toBe(true);
    expect((await anon().rpc("pull_changes")).error).not.toBeNull();
  });
});

describe("shared content and administration", () => {
  const writes = async (sb: SupabaseClient) => [
    await sb.from("bible_translations").update({ territory_note: "x" }).eq("id", "asv").select("id"),
    await sb.from("reading_plans").insert({ slug: `p-${id()}`, title: "P" }).select("id"),
    await sb.from("app_settings").update({ description: "x" }).eq("key", "ai_enabled").select("key"),
  ];
  it("lets visitors read translations but not write", async () => {
    expect((await anon().from("bible_translations").select("id")).data).toHaveLength(8);
    for (const r of await writes(anon())) expect(r.data ?? []).toEqual([]);
    for (const r of await writes(b.sb)) expect(r.data ?? []).toEqual([]);
  });
  it("cannot be self-granted, and works once granted", async () => {
    expect((await b.sb.from("admin_users").insert({ user_id: b.id })).error).not.toBeNull();
    expect((await b.sb.from("subscriptions").insert({ user_id: b.id, tier: "premium" })).error).not.toBeNull();
    const adm = await newUser("Admin");
    await service().from("admin_users").insert({ user_id: adm.id });
    for (const r of await writes(adm.sb)) expect(r.data).toHaveLength(1);
  });
  it("refuses to enable a translation without a recorded licence", async () => {
    const adm = await newUser("Admin2");
    await service().from("admin_users").insert({ user_id: adm.id });
    const r = await adm.sb.from("bible_translations").update({ enabled: true }).eq("id", "niv");
    expect(r.error?.code).toBe("23514");
  });
});

describe("files, quotas and account deletion", () => {
  it("keeps attachments in the owner's folder", async () => {
    const file = new Blob(["png"], { type: "image/png" });
    const path = `${a.id}/${id()}`;
    expect((await a.sb.storage.from("attachments").upload(path, file, { contentType: "image/png" })).error).toBeNull();
    expect((await b.sb.storage.from("attachments").download(path)).error).not.toBeNull();
    expect((await b.sb.storage.from("attachments").upload(`${a.id}/${id()}`, file, { contentType: "image/png" })).error).not.toBeNull();
    expect((await b.sb.storage.from("attachments").remove([path])).data ?? []).toEqual([]);
    expect((await a.sb.storage.from("attachments").download(path)).error).toBeNull();
    const html = await a.sb.storage.from("attachments").upload(`${a.id}/${id()}`, new Blob(["<script>"]), { contentType: "text/html" });
    expect(html.error).not.toBeNull();
  });
  it("limits usage per person", async () => {
    const q = async (u: U) => (await u.sb.rpc("consume_quota", { p_bucket: "test", p_limit: 2, p_window_seconds: 86400 })).data;
    expect([await q(a), await q(a), await q(a), await q(b)]).toEqual([true, true, false, true]);
  });
  it("delete_account removes the user and every row", async () => {
    const u = await newUser("Leaving");
    for (const [t, row] of seed(u.id)) expect((await u.sb.from(t).insert({ ...row, user_id: u.id })).error).toBeNull();
    expect((await u.sb.rpc("delete_account")).error).toBeNull();
    for (const t of [...Object.keys(ids), "deletions"]) {
      const { count, error } = await service().from(t).select("*", { count: "exact", head: true }).eq("user_id", u.id);
      expect(error, t).toBeNull();
      expect(count, t).toBe(0);
    }
    expect((await anon().auth.signInWithPassword({ email: u.email, password: u.password })).error).not.toBeNull();
    expect((await a.sb.from("profiles").select("id")).data).toHaveLength(1);
  });
});
