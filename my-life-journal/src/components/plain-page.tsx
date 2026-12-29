import Link from "next/link";
import { Mark } from "./shell/logo";
import { Footer } from "./shell/welcome";
export function PlainPage({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="flex min-h-dvh flex-col"><main className="mx-auto w-full max-w-2xl flex-1 px-5 py-10"><Link href="/" className="mb-8 inline-flex items-center gap-3"><Mark /><span className="text-lg font-extrabold tracking-tight text-navy">MY LIFE JOURNAL</span></Link>
    <h1 className="text-3xl">{title}</h1><div className="mt-5 space-y-4 [&_a]:text-blue [&_a]:underline [&_h2]:pt-4 [&_h2]:text-xl [&_li]:mt-1.5 [&_ul]:list-disc [&_ul]:pl-5">{children}</div></main><Footer /></div>;
}
