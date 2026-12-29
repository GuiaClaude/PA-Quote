import { BOOK_BY_ID } from "@/lib/bible/books";
import { fail, requireUser, withinQuota } from "@/lib/server/supabase";
import { adapterFor, ProviderError, providerKey } from "@/lib/server/providers";
import { getTranslations, toView } from "@/lib/server/translations";

/** Licensed text only; bundled translations are static files. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const book = q.get("b") ?? "", chapter = Number(q.get("c"));
  if (!BOOK_BY_ID[book] || !Number.isInteger(chapter) || chapter < 1 || chapter > BOOK_BY_ID[book].chapters) return fail(400, "Unknown chapter");
  const t = (await getTranslations()).find((x) => x.id === q.get("t"));
  const adapter = t && adapterFor(t);
  if (!t || !adapter) return fail(404, "Unknown translation");
  if (!toView(t).available) return fail(403, "This translation needs an authorized connection");
  const user = await requireUser(req);
  if (!user) return fail(401, "Please sign in");
  if (!(await withinQuota(user.sb, "bible", 400, 3600))) return fail(429, "Please try again in a little while");
  try {
    const r = await adapter.chapter(t, book, chapter, providerKey(t.provider)!);
    return Response.json(r, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    if (!(e instanceof ProviderError)) throw e;
    console.error(t.id, e.message);
    return fail(e.status, "This translation could not be loaded right now");
  }
}
