import "server-only";
import { CATALOG, type Translation, type TranslationView } from "@/lib/bible/translations";
import { providerKey } from "./providers";
import { publicClient } from "./supabase";

let cache: { at: number; rows: Translation[] } | null = null;

/** The owner's translation settings; the shipped catalog when no database is connected. */
export async function getTranslations(): Promise<Translation[]> {
  if (cache && Date.now() - cache.at < 30_000) return cache.rows;
  const sb = publicClient();
  if (!sb) return CATALOG;
  const { data, error } = await sb.from("bible_translations").select().order("sort_order");
  if (error || !data?.length) {
    if (error) console.error("Could not load translations", error.message);
    return cache?.rows ?? CATALOG;
  }
  cache = { at: Date.now(), rows: data as Translation[] };
  return cache.rows;
}

export function toView(t: Translation): TranslationView {
  const reason =
    t.licence_status === "licence_required" ? "licence"
    : !t.enabled ? "disabled"
    : t.provider !== "bundled" && (!providerKey(t.provider) || (t.provider === "api_bible" && !t.provider_ref)) ? "key"
    : "";
  return { ...t, available: reason === "", unavailable_reason: reason };
}
