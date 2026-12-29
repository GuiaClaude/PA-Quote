import "fake-indexeddb/auto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { execSync } from "node:child_process";

let cached: Record<string, string> | undefined;
/** Reads keys from the running local stack, unless given in the environment. */
export function stack() {
  if (cached) return cached;
  if (process.env.TEST_SUPABASE_URL)
    return (cached = { API_URL: process.env.TEST_SUPABASE_URL, PUBLISHABLE_KEY: process.env.TEST_SUPABASE_KEY!, SECRET_KEY: process.env.TEST_SUPABASE_SECRET! });
  const out = execSync("npx supabase status -o env", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  return (cached = Object.fromEntries([...out.matchAll(/^(\w+)="?([^"\n]*)"?$/gm)].map((m) => [m[1], m[2]])));
}
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
export const anon = () => createClient(stack().API_URL, stack().PUBLISHABLE_KEY, opts);
export const service = () => createClient(stack().API_URL, stack().SECRET_KEY, opts);

export async function newUser(name = "Test"): Promise<{ sb: SupabaseClient; id: string; email: string; password: string }> {
  const email = `t${crypto.randomUUID()}@example.test`, password = "correct-horse-9";
  const { data, error } = await service().auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: name } });
  if (error) throw error;
  const sb = anon();
  const r = await sb.auth.signInWithPassword({ email, password });
  if (r.error) throw r.error;
  return { sb, id: data.user.id, email, password };
}
