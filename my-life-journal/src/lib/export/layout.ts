"use client";
import { Editor, type JSONContent } from "@tiptap/react";
import { extensions } from "@/components/editor/notebook";

export interface Run { text: string; x: number; y: number; size: number; bold: boolean; italic: boolean; mark: boolean; color: string }

/**
 * Handwriting sits on particular words, so for areas that have ink the PDF must
 * break lines exactly where the screen did. This lays the text out off screen
 * at the width it was drawn at and records where every piece of each line fell.
 */
export function measure(doc: JSONContent | undefined, width: number): Run[] {
  if (!doc) return [];
  const host = document.createElement("div");
  host.className = "paper";
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = `position:absolute;left:-99999px;top:0;width:${width}px;visibility:hidden`;
  document.body.append(host);
  const editor = new Editor({ element: host, extensions: extensions(), content: doc, editable: false });
  try {
    const box = host.getBoundingClientRect();
    const runs: Run[] = [];
    const walk = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (walk.nextNode()) {
      const node = walk.currentNode as Text;
      const el = node.parentElement!;
      const st = getComputedStyle(el);
      const size = parseFloat(st.fontSize);
      const base = { size, bold: Number(st.fontWeight) >= 600, italic: st.fontStyle === "italic", mark: Boolean(el.closest("mark")), color: st.color };
      let line: { top: number; left: number; from: number } | null = null;
      const push = (to: number) => {
        const text = node.data.slice(line!.from, to).replace(/\s+$/, "");
        if (text) runs.push({ ...base, text, x: line!.left - box.left, y: line!.top - box.top });
      };
      for (let i = 0; i < node.data.length; i++) {
        range.setStart(node, i); range.setEnd(node, i + 1);
        const r = range.getClientRects()[0];
        if (!r || !r.width) continue;
        if (!line || Math.abs(r.top - line.top) > size / 2) { if (line) push(i); line = { top: r.top, left: r.left, from: i }; }
      }
      if (line) push(node.data.length);
    }
    for (const li of host.querySelectorAll("li")) {
      const r = li.getBoundingClientRect(), ol = li.parentElement?.tagName === "OL";
      const n = ol ? `${Array.from(li.parentElement!.children).indexOf(li) + 1}.` : "•";
      runs.push({ text: n, x: r.left - box.left - 18, y: r.top - box.top + 5, size: 17, bold: false, italic: false, mark: false, color: "#2b4256" });
    }
    return runs;
  } finally { editor.destroy(); host.remove(); }
}
