import { fail, requireUser, withinQuota } from "@/lib/server/supabase";
import { adapterFor, ProviderError, providerKey } from "@/lib/server/providers";
import { getTranslations, toView } from "@/lib/server/translations";

export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const q = (p.get("q") ?? "").trim();
  if (q.length < 2 || q.length > 200) return fail(400, "Type at least two letters");
  const t = (await getTranslations()).find((x) => x.id === p.get("t"));
  const adapter = t && adapterFor(t);
  if (!t || !adapter || !toView(t).available) return fail(403, "This translation needs an authorized connection");
  const user = await requireUser(req);
  if (!user) return fail(401, "Please sign in");
  if (!(await withinQuota(user.sb, "bible", 400, 3600))) return fail(429, "Please try again in a little while");
  try {
    return Response.json(await adapter.search(t, q, providerKey(t.provider)!), { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    if (e instanceof ProviderError) return fail(e.status, e.status === 501 ? e.message : "Search is not available right now");
    throw e;
  }
}
