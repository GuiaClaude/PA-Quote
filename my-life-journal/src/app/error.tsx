"use client";
import { Button } from "@/components/ui";
export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  return <main className="mx-auto max-w-md px-6 py-24 text-center"><h1 className="text-2xl">This page did not open</h1><p className="mt-3 text-quiet">What you have already written is saved. Please try again.</p><Button className="mt-6" onClick={reset}>Try again</Button></main>;
}
