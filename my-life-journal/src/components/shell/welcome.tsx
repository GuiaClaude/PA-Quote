import Link from "next/link";
import { LinkButton } from "../ui";

export function Welcome() {
  return (
    <main className="flex min-h-dvh flex-col bg-white">
      <div className="h-3 bg-mist" />
      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-6 py-12 text-center">
        <p className="text-lg font-bold text-[#1f7cad]">GuiaDigitals</p>
        <h1 className="mt-4 text-[clamp(3rem,14vw,5rem)] font-extrabold leading-[0.98] tracking-tight">MY LIFE<br />JOURNAL</h1>
        <p className="mt-5 text-xl leading-snug text-ink">A Guided Journey to Growing Deeper<br className="max-sm:hidden" /> in Your Christian Faith</p>
        <p className="mt-8 font-serif italic text-blue">Listen. Inquire. Faith. Experience.</p>
        <div className="mt-9 w-full border border-[#1f7cad] bg-powder px-5 py-6">
          <p className="font-bold text-navy">30-Day Christian Spiritual Growth Journal</p>
          <p className="mt-1.5 text-ink">Bible reading, SOAP reflections, prayer, Scripture memory, and gratitude</p>
        </div>
        <div className="mt-9 flex w-full max-w-xs flex-col gap-3">
          <LinkButton href="/signup">Create my journal</LinkButton>
          <LinkButton href="/login" variant="outline">Sign in</LinkButton>
        </div>
        <p className="mt-6 text-sm text-quiet">What you write is private to you.</p>
      </div>
      <Footer />
    </main>
  );
}
export function Footer() {
  return (
    <footer className="mx-auto flex w-full max-w-xl flex-wrap justify-between gap-x-5 gap-y-1 border-t border-silver px-6 py-4 text-sm text-quiet">
      <span>MY LIFE JOURNAL | GuiaDigitals</span>
      <span className="flex gap-4"><Link href="/privacy" className="underline">Privacy</Link><Link href="/licences" className="underline">Bible licences</Link></span>
    </footer>
  );
}
