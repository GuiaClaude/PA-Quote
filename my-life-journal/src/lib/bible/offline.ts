"use client";
import { BOOKS } from "./books";
/** Shared with the service worker. Raise the number when the bundled texts change. */
export const BIBLE_CACHE = "mlj-bible-1";
const url = (t: string, b: string) => `/bible/${t}/${b}.json`;
export async function offlineCount(t: string) {
  const c = await caches.open(BIBLE_CACHE);
  return (await c.keys()).filter((r) => new URL(r.url).pathname.startsWith(`/bible/${t}/`)).length;
}
export async function saveOffline(t: string, progress: (n: number) => void) {
  const c = await caches.open(BIBLE_CACHE);
  for (let i = 0; i < BOOKS.length; i += 6) {
    await Promise.all(BOOKS.slice(i, i + 6).map(async (b) => { if (!(await c.match(url(t, b.id)))) await c.add(url(t, b.id)); }));
    progress(Math.min(i + 6, BOOKS.length));
  }
}
