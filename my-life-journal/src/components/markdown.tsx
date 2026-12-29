import type { ReactNode } from "react";
/** The small part of Markdown the companion uses, built as elements so no HTML is ever injected. */
const inline = (s: string): ReactNode[] => s.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|_[^_\s][^_]*_)/).map((x, i) =>
  /^\*\*.+\*\*$/.test(x) ? <strong key={i} className="text-navy">{x.slice(2, -2)}</strong> : /^([*_]).+\1$/.test(x) ? <em key={i}>{x.slice(1, -1)}</em> : x);
export function Markdown({ text }: { text: string }) {
  const out: ReactNode[] = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length;) {
    const l = lines[i];
    const take = (re: RegExp) => { const got: string[] = []; while (i < lines.length && re.test(lines[i])) got.push(lines[i++].replace(re, "")); return got; };
    if (!l.trim()) { i++; continue; }
    if (/^#{1,6}\s/.test(l)) { out.push(<h3 key={i} className="pt-2 text-lg">{inline(l.replace(/^#+\s/, ""))}</h3>); i++; }
    else if (/^>\s?/.test(l)) out.push(<blockquote key={i} className="border-l-[3px] border-sky pl-4 font-serif text-navy">{take(/^>\s?/).map((x, j) => <p key={j}>{inline(x)}</p>)}</blockquote>);
    else if (/^\s*[-*•]\s+/.test(l)) out.push(<ul key={i} className="list-disc space-y-1 pl-5">{take(/^\s*[-*•]\s+/).map((x, j) => <li key={j}>{inline(x)}</li>)}</ul>);
    else if (/^\s*\d+[.)]\s+/.test(l)) out.push(<ol key={i} className="list-decimal space-y-1 pl-5">{take(/^\s*\d+[.)]\s+/).map((x, j) => <li key={j}>{inline(x)}</li>)}</ol>);
    else if (/^\s*(-{3,}|\*{3,})\s*$/.test(l)) { out.push(<hr key={i} className="border-line" />); i++; }
    else { const at = i, p: string[] = []; do p.push(lines[i++]); while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|>|\s*[-*•]\s|\s*\d+[.)]\s)/.test(lines[i])); out.push(<p key={at}>{inline(p.join(" "))}</p>); }
  }
  return <div className="space-y-3">{out}</div>;
}
