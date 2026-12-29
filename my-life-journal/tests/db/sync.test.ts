import { beforeEach, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { newUser, stack } from "./helpers";
import { create, importFrom, JournalDB, newId, pendingCount, remove, update, verseKey } from "@/lib/db/local";
import { SyncEngine } from "@/lib/db/sync";
import type { Sections, Tables } from "@/lib/db/types";

type U = Awaited<ReturnType<typeof newUser>>;
const text = (t: string) => ({ doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: t }] }] } });
const soap = (sections: Sections, title = "Day 1") => ({
  title, entry_date: "2026-01-05", sections, search_text: "", finished: false, enrollment_id: null, plan_day: null, prayer_id: null,
  book_id: "JHN", chapter: 3, verse_start: null, verse_end: null, translation_id: "bsb",
});

let n = 0;
function makeDevice(u: U) {
  const db = new JournalDB(u.id, `${u.id}#${++n}`);
  return { db, sync: new SyncEngine(db, u.sb) };
}

let u: U;
beforeEach(async () => { u = await newUser("Sync"); });

it("carries an entry from one device to another, and deletions too", async () => {
  const a = makeDevice(u), b = makeDevice(u);
  const id = await create(a.db, "soap_reflections", newId(), soap({ prayer: text("Lord, teach me") }));
  expect(await pendingCount(a.db)).toBe(1);
  await a.sync.sync();
  expect(a.sync.status).toMatchObject({ state: "idle", pending: 0 });
  await b.sync.sync();
  expect((await b.db.rows("soap_reflections").get(id))?.sections.prayer).toEqual(text("Lord, teach me"));
  await remove(b.db, "soap_reflections", id);
  await b.sync.sync();
  await a.sync.sync();
  expect(await a.db.rows("soap_reflections").count()).toBe(0);
});

it("merges different sections edited offline on two devices", async () => {
  const a = makeDevice(u), b = makeDevice(u);
  const id = await create(a.db, "soap_reflections", newId(), soap({ observation: text("start"), prayer: text("start") }));
  await a.sync.sync(); await b.sync.sync();
  await update(a.db, "soap_reflections", id, (r) => ({ sections: { ...r.sections, observation: text("from A") } }));
  await update(b.db, "soap_reflections", id, (r) => ({ sections: { ...r.sections, prayer: text("from B") } }));
  await a.sync.sync(); await b.sync.sync(); await a.sync.sync();
  for (const d of [a, b]) {
    const rows = await d.db.rows("soap_reflections").toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0].sections).toEqual({ observation: text("from A"), prayer: text("from B") });
  }
});

it("never lets an older edit replace a newer one, and keeps both versions", async () => {
  const a = makeDevice(u), b = makeDevice(u);
  const id = await create(a.db, "soap_reflections", newId(), soap({ prayer: text("start") }));
  await a.sync.sync(); await b.sync.sync();
  await update(b.db, "soap_reflections", id, { sections: { prayer: text("older, written offline on B") } });
  await new Promise((r) => setTimeout(r, 15));
  await update(a.db, "soap_reflections", id, { sections: { prayer: text("newer on A") } });
  await a.sync.sync(); // A reaches the server first
  await b.sync.sync(); // B comes online later with its older edit
  await a.sync.sync();
  for (const d of [a, b]) {
    const rows = await d.db.rows("soap_reflections").toArray();
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.id === id)?.sections.prayer).toEqual(text("newer on A"));
    expect(rows.find((r) => r.id !== id)).toMatchObject({ title: "Day 1 (other version)", sections: { prayer: text("older, written offline on B") } });
  }
});

it("keeps writing that was edited here after being deleted elsewhere", async () => {
  const a = makeDevice(u), b = makeDevice(u);
  const id = await create(a.db, "soap_reflections", newId(), soap({ prayer: text("start") }));
  await a.sync.sync(); await b.sync.sync();
  await remove(a.db, "soap_reflections", id);
  await a.sync.sync();
  await update(b.db, "soap_reflections", id, { sections: { prayer: text("still writing") } });
  await b.sync.sync(); await a.sync.sync(); await b.sync.sync();
  for (const d of [a, b]) expect((await d.db.rows("soap_reflections").get(id))?.sections.prayer).toEqual(text("still writing"));
});

it("does not duplicate when the server saved an upload but the answer was lost", async () => {
  let drop = true;
  const real = globalThis.fetch;
  const { data: { session } } = await u.sb.auth.getSession();
  const flaky = createClient(stack().API_URL, stack().PUBLISHABLE_KEY, {
    accessToken: async () => session!.access_token,
    global: { fetch: async (i, init) => {
      const r = await real(i as string, init);
      if (drop && init?.method === "POST" && String(i).includes("/soap_reflections")) { drop = false; throw new TypeError("fetch failed"); }
      return r;
    } },
  });
  const a = makeDevice(u);
  const eng = new SyncEngine(a.db, flaky);
  await create(a.db, "soap_reflections", newId(), soap({ prayer: text("once") }));
  await eng.sync();
  expect(eng.status).toMatchObject({ state: "offline", pending: 1 });
  await eng.sync();
  expect(eng.status).toMatchObject({ state: "idle", pending: 0 });
  expect((await u.sb.from("soap_reflections").select("id")).data).toHaveLength(1);
  expect(await a.db.rows("soap_reflections").count()).toBe(1);
});

it("keeps edits made while an upload is running", async () => {
  const a = makeDevice(u);
  const id = await create(a.db, "soap_reflections", newId(), soap({ prayer: text("one") }));
  const p = a.sync.sync();
  await update(a.db, "soap_reflections", id, { sections: { prayer: text("two") } });
  await p; await a.sync.sync();
  const { data } = await u.sb.from("soap_reflections").select("sections").eq("id", id).single();
  expect((data as Tables["soap_reflections"]).sections.prayer).toEqual(text("two"));
});

it("one refused row does not block the others", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const a = makeDevice(u);
  await create(a.db, "soap_reflections", newId(), { ...soap({}), book_id: "NOPE" });
  const good = await create(a.db, "soap_reflections", newId(), soap({ prayer: text("ok") }));
  await a.sync.sync();
  expect(a.sync.status).toMatchObject({ state: "error", pending: 1 });
  expect((await u.sb.from("soap_reflections").select("id")).data).toEqual([{ id: good }]);
  vi.restoreAllMocks();
});

it("pages through a large history", async () => {
  const a = makeDevice(u), b = makeDevice(u);
  const rows = Array.from({ length: 650 }, (_, i) => ({ id: newId(), user_id: u.id, book_id: "PSA", chapter: 1, verse_start: 1, verse_end: 1, body: `note ${i}` }));
  expect((await u.sb.from("scripture_notes").insert(rows)).error).toBeNull();
  await b.sync.sync();
  expect(await b.db.rows("scripture_notes").count()).toBe(650);
  void a;
});

it("moves writing made before signing up into the new account", async () => {
  const guest = new JournalDB(`local-${newId()}`);
  await create(guest, "soap_reflections", newId(), soap({ prayer: text("before") }));
  await create(guest, "scripture_highlights", await verseKey("local", "highlight", "JHN", 3, 16), { book_id: "JHN", chapter: 3, verse: 16, color: "gold" });
  await guest.blobs.put({ id: "x", blob: new Blob(["a"]), uploaded: 0 });
  const a = makeDevice(u);
  expect(await importFrom(guest, a.db)).toBe(2);
  await a.sync.sync();
  expect(a.sync.status).toMatchObject({ state: "idle", pending: 0 });
  expect((await u.sb.from("scripture_highlights").select("id,color")).data).toEqual([{ id: await verseKey(u.id, "highlight", "JHN", 3, 16), color: "gold" }]);
});
