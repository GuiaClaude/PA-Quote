"use client";
import { useTranslations } from "@/lib/bible/client";
export function LicenceList() {
  return <dl className="divide-y divide-line">{useTranslations().map((t) => <div key={t.id} className="py-4"><dt className="font-semibold text-navy">{t.name} ({t.abbreviation}){!t.available && <span className="ml-2 font-normal text-quiet">{t.unavailable_reason === "licence" ? "Requires an authorized connection" : "Not available right now"}</span>}</dt><dd className="mt-1 text-ink">{t.copyright_notice}{t.attribution_url && <> <a href={t.attribution_url} rel="noopener noreferrer" target="_blank">{new URL(t.attribution_url).hostname}</a></>}</dd></div>)}</dl>;
}
