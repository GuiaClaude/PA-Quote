import { getTranslations, toView } from "@/lib/server/translations";
import { providerStatus } from "@/lib/server/providers";
export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({ translations: (await getTranslations()).map(toView), providers: providerStatus() }, { headers: { "Cache-Control": "no-store" } });
}
