import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const opts = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };

export const supabaseConfigured = Boolean(url && key);
export const publicClient = () => (supabaseConfigured ? createClient(url!, key!, opts) : null);

/** Bypasses row level security. Only the reminder job uses it. */
export function serviceClient() {
  const secret = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && secret ? createClient(url, secret, opts) : null;
}

/** The caller, verified with Supabase, and a client that acts under their row level security. */
export async function requireUser(req: Request): Promise<{ id: string; sb: SupabaseClient } | null> {
  const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!token || !supabaseConfigured) return null;
  const sb = createClient(url!, key!, { ...opts, global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data, error } = await sb.auth.getUser(token);
  return error || !data.user ? null : { id: data.user.id, sb };
}

export async function withinQuota(sb: SupabaseClient, bucket: string, limit: number, seconds: number) {
  const { data, error } = await sb.rpc("consume_quota", { p_bucket: bucket, p_limit: limit, p_window_seconds: seconds });
  if (error) throw error;
  return data === true;
}

export const fail = (status: number, message: string) =>
  Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
