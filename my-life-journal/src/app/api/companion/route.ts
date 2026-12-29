import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { BOOK_BY_ID } from "@/lib/bible/books";
import { answer, companionConfigured, type CompanionEvent } from "@/lib/server/companion";
import { fail, publicClient, requireUser, withinQuota } from "@/lib/server/supabase";

export const maxDuration = 120;

const Body = z.object({
  turns: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(12_000) })).min(1).max(30)
    .refine((t) => t.at(-1)!.role === "user" && t[0].role === "user", "must start and end with the person"),
  passage: z.object({
    book_id: z.string().refine((b) => b in BOOK_BY_ID), chapter: z.number().int().min(1).max(150),
    verse_start: z.number().int().min(1).max(200).nullable(), verse_end: z.number().int().min(1).max(200).nullable(),
  }).nullable(),
  conversation_id: z.uuid().nullable(),
});

async function settings() {
  const { data } = (await publicClient()?.from("app_settings").select("key,value").in("key", ["ai_enabled", "ai_daily_limit"])) ?? {};
  const v = Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
  return { enabled: v.ai_enabled !== false, limit: Number(v.ai_daily_limit) || 30 };
}

/** Lets the app say whether the companion is set up, before anyone types a question. */
export async function GET() {
  return Response.json({ available: companionConfigured() && (await settings()).enabled }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  if (!companionConfigured()) return fail(503, "My Faith Companion is not connected yet");
  const user = await requireUser(req);
  if (!user) return fail(401, "Please sign in");
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return fail(400, "That question could not be read");
  const cfg = await settings();
  if (!cfg.enabled) return fail(503, "My Faith Companion is turned off");
  const { data: profile } = await user.sb.from("profiles").select("ai_consent,ai_history").eq("id", user.id).maybeSingle();
  if (!profile?.ai_consent) return fail(403, "Please turn on My Faith Companion first");
  if (!(await withinQuota(user.sb, "companion", cfg.limit, 86_400))) return fail(429, "You have reached today’s limit. Please come back tomorrow.");

  const { turns, passage } = body.data;
  const enc = new TextEncoder();
  const abort = new AbortController();
  req.signal.addEventListener("abort", () => abort.abort());
  const stream = new ReadableStream({
    async start(c) {
      const send = (e: CompanionEvent | { type: "conversation"; id: string }) => c.enqueue(enc.encode(`${JSON.stringify(e)}\n`));
      let text = "";
      try {
        for await (const e of answer(turns, passage, abort.signal)) {
          if (e.type === "text") text += e.text;
          if (e.type === "done" && profile.ai_history && text) {
            const id = await remember(user, body.data.conversation_id, turns.at(-1)!.content, text);
            if (id) send({ type: "conversation", id });
          }
          send(e);
        }
      } catch (e) {
        if (!abort.signal.aborted) {
          console.error("Companion failed", e instanceof Anthropic.APIError ? `${e.status} ${e.type}` : (e as Error).name);
          send({ type: "error", message: e instanceof Anthropic.RateLimitError ? "The companion is busy. Please try again in a minute." : "The companion could not answer just now. Please try again." });
        }
      } finally {
        try { c.close(); } catch { /* the reader has gone */ }
      }
    },
    cancel() { abort.abort(); },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
}

type User = NonNullable<Awaited<ReturnType<typeof requireUser>>>;
async function remember(user: User, id: string | null, question: string, reply: string): Promise<string | null> {
  let conv = id;
  if (conv) await user.sb.from("ai_conversations").update({ updated_at: new Date().toISOString() }).eq("id", conv);
  else {
    const { data } = await user.sb.from("ai_conversations").insert({ user_id: user.id, title: question.slice(0, 120) }).select("id").single();
    conv = data?.id ?? null;
  }
  if (!conv) return null;
  for (const m of [{ role: "user", content: question }, { role: "assistant", content: reply }]) {
    const { error } = await user.sb.from("ai_messages").insert({ ...m, conversation_id: conv, user_id: user.id });
    if (error) { console.error("Could not save conversation", error.code); return null; }
  }
  return conv;
}
