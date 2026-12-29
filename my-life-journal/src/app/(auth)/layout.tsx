import Link from "next/link";
import { Mark } from "@/components/shell/logo";
import { Footer } from "@/components/shell/welcome";
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <main className="mx-auto w-full max-w-md flex-1 px-5 py-10 sm:py-16">
        <Link href="/" className="mb-8 flex items-center gap-3"><Mark /><span className="text-lg font-extrabold tracking-tight text-navy">MY LIFE JOURNAL</span></Link>
        {children}
      </main>
      <Footer />
    </div>
  );
}
