import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** Without these the app runs in device-only mode: everything works, nothing leaves the device. */
export const cloudEnabled = Boolean(url && key);
export const googleEnabled = process.env.NEXT_PUBLIC_GOOGLE_SIGN_IN === "true";

let client: SupabaseClient | undefined;
export function supabase(): SupabaseClient {
  if (!cloudEnabled) throw new Error("Supabase is not configured");
  return (client ??= createClient(url!, key!));
}

/** Calls this app's own API as the signed-in person. */
export async function api(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (cloudEnabled) {
    const { data } = await supabase().auth.getSession();
    if (data.session) headers.set("Authorization", `Bearer ${data.session.access_token}`);
  }
  return fetch(path, { ...init, headers });
}
export async function apiError(r: Response): Promise<string> {
  return ((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? "Something went wrong. Please try again.";
}
