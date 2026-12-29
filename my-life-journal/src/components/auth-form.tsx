"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { cloudEnabled, googleEnabled, supabase } from "@/lib/supabase";
import { useApp } from "./app";
import { Button, Input, LinkButton } from "./ui";

type Mode = "login" | "signup" | "forgot" | "reset";
const COPY: Record<Mode, { title: string; intro: string; action: string }> = {
  login: { title: "Welcome back", intro: "Your journal is where you left it.", action: "Sign in" },
  signup: { title: "Create your journal", intro: "An account keeps your writing private and in step on every device.", action: "Create my journal" },
  forgot: { title: "Reset your password", intro: "Enter your e-mail address and we will send you a link to choose a new password.", action: "Send the link" },
  reset: { title: "Choose a new password", intro: "Use at least 8 characters.", action: "Save new password" },
};
function explain(e: { code?: string; message: string; status?: number }) {
  if (e.status === 0 || /fetch/i.test(e.message)) return "You appear to be offline. Please connect to the internet and try again.";
  switch (e.code) {
    case "invalid_credentials": return "That e-mail and password do not match. Please try again.";
    case "email_not_confirmed": return "Please confirm your e-mail address first. The link is in your inbox.";
    case "weak_password": return "Please choose a longer or less common password.";
    case "same_password": return "Please choose a password you have not used here before.";
    case "user_already_exists": case "email_exists": return "There is already an account with this e-mail. Try signing in.";
    case "over_email_send_rate_limit": case "over_request_rate_limit": return "Too many tries just now. Please wait a few minutes.";
    default: return e.message || "Something went wrong. Please try again.";
  }
}

export function AuthForm({ mode }: { mode: Mode }) {
  const { phase } = useApp();
  const router = useRouter();
  const [v, setV] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState("");
  const [linkError, setLinkError] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value });
  useEffect(() => { if (phase === "ready" && (mode === "login" || mode === "signup")) router.replace("/"); }, [phase, mode, router]);
  useEffect(() => { if (/error_code=/.test(location.hash)) setLinkError(true); }, []);

  if (!cloudEnabled) return <div><h1 className="text-3xl">Accounts are not set up yet</h1><p className="mt-3 text-quiet">You can still use the whole journal. Everything stays on this device until the owner connects accounts.</p><LinkButton href="/" className="mt-6">Open my journal</LinkButton></div>;
  if (sent) return <div role="status"><h1 className="text-3xl">Check your e-mail</h1><p className="mt-3 text-ink">{sent}</p><p className="mt-3 text-quiet">If it does not arrive in a few minutes, look in your spam folder.</p><LinkButton href="/login" variant="outline" className="mt-6">Back to sign in</LinkButton></div>;
  if (mode === "reset" && phase !== "loading" && (phase === "signed-out" || linkError))
    return <div><h1 className="text-3xl">This link has expired</h1><p className="mt-3 text-quiet">Reset links work once and only for a short time.</p><LinkButton href="/forgot" className="mt-6">Send a new link</LinkButton></div>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError("");
    const auth = supabase().auth;
    const email = v.email.trim();
    try {
      if (mode === "login") {
        const { error: x } = await auth.signInWithPassword({ email, password: v.password });
        if (x) setError(explain(x)); else router.replace("/");
      } else if (mode === "signup") {
        const { data, error: x } = await auth.signUp({ email, password: v.password, options: { data: { display_name: v.name.trim(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }, emailRedirectTo: `${location.origin}/` } });
        if (x) setError(explain(x)); else if (data.session) router.replace("/"); else setSent(`We sent a link to ${email}. Open it to confirm your address and start your journal.`);
      } else if (mode === "forgot") {
        const { error: x } = await auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/reset` });
        if (x) setError(explain(x)); else setSent(`If ${email} has an account, a link to choose a new password is on its way.`);
      } else {
        const { error: x } = await auth.updateUser({ password: v.password });
        // A full load clears the recovery state.
        if (x) setError(explain(x)); else location.replace("/");
      }
    } catch (x) { setError(explain(x as Error)); } finally { setBusy(false); }
  };
  const c = COPY[mode];
  return (
    <>
      <h1 className="text-3xl">{c.title}</h1>
      <p className="mt-2 text-quiet">{c.intro}</p>
      <form onSubmit={submit} className="mt-7 space-y-4">
        {mode === "signup" && <Input label="Your name" autoComplete="given-name" value={v.name} onChange={set("name")} maxLength={120} hint="How the journal should greet you." />}
        {mode !== "reset" && <Input label="E-mail" type="email" autoComplete="email" required value={v.email} onChange={set("email")} />}
        {mode !== "forgot" && <Input label={mode === "reset" ? "New password" : "Password"} type="password" required minLength={mode === "login" ? undefined : 8} autoComplete={mode === "login" ? "current-password" : "new-password"} value={v.password} onChange={set("password")} hint={mode === "signup" ? "At least 8 characters." : undefined} />}
        {error && <p role="alert" className="rounded-xl bg-[#fbeced] px-4 py-3 text-danger">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "One moment…" : c.action}</Button>
      </form>
      {googleEnabled && (mode === "login" || mode === "signup") && <Button variant="outline" className="mt-3 w-full" onClick={() => void supabase().auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${location.origin}/` } })}>Continue with Google</Button>}
      <div className="mt-6 space-y-2 text-blue [&_a]:font-semibold [&_a]:underline">
        {mode === "login" && <><p><Link href="/forgot">Forgot your password?</Link></p><p className="text-ink">New here? <Link href="/signup">Create your journal</Link></p></>}
        {mode === "signup" && <><p className="text-ink">Already have one? <Link href="/login">Sign in</Link></p><p className="text-sm text-quiet">Your writing is private. Read the <Link href="/privacy">privacy page</Link>.</p></>}
        {mode === "forgot" && <p><Link href="/login">Back to sign in</Link></p>}
      </div>
    </>
  );
}
