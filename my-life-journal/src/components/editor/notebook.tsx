"use client";
import Highlight from "@tiptap/extension-highlight";
import Placeholder from "@tiptap/extension-placeholder";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  Bold, Eraser, Heading2, Heading3, Highlighter, Italic, Keyboard, List, ListOrdered, Hand, Pen, PenLine, Quote, Redo2, Trash2, Underline, Undo2,
} from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Section, Stroke } from "@/lib/db/types";
import { Button, cx, IconButton, useUi } from "../ui";
import { INK_COLORS, InkLayer, inkBottom, type Tool } from "./ink";

const LINE = 32;
/** Below this the page scrolls sideways instead of becoming too small to read. */
const MIN_ZOOM = 0.7;

interface InkHandle { undo: () => void; redo: () => void; clear: () => void; canUndo: boolean; canRedo: boolean; hasInk: boolean }
interface Notebook {
  mode: "type" | "draw"; setMode: (m: "type" | "draw") => void;
  tool: Tool; setTool: (t: Tool) => void; color: string; setColor: (c: string) => void; size: number; setSize: (n: number) => void;
  fingerDraws: boolean; setFingerDraws: (v: boolean) => void;
  editor: Editor | null; setEditor: (e: Editor | null) => void;
  ink: InkHandle | null; setInk: (h: InkHandle | null) => void;
}
const Ctx = createContext<Notebook | null>(null);
const useNotebook = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("NotebookProvider is missing");
  return c;
};

/** Shares one toolbar between all the writing areas of a page. */
export function NotebookProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<"type" | "draw">("type");
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState(INK_COLORS[0].value);
  const [size, setSize] = useState(4);
  const [fingerDraws, setFingerDraws] = useState(true);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [ink, setInk] = useState<InkHandle | null>(null);
  const v = useMemo(() => ({ mode, setMode, tool, setTool, color, setColor, size, setSize, fingerDraws, setFingerDraws, editor, setEditor, ink, setInk }), [mode, tool, color, size, fingerDraws, editor, ink]);
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}

export function NotebookToolbar({ status }: { status?: ReactNode }) {
  const n = useNotebook();
  const { ask } = useUi();
  return (
    <div className="no-print sticky top-0 z-30 -mx-4 mb-5 border-b border-line bg-mist/95 px-2 pt-[env(safe-area-inset-top)] backdrop-blur sm:mx-0 sm:rounded-b-2xl sm:border-x">
      <div className="flex items-center justify-between gap-2 px-1 pt-1.5">
        <div role="group" aria-label="Writing mode" className="flex gap-1 rounded-full bg-powder p-1">
          {([["type", "Type", <Keyboard key="k" />], ["draw", "Pen", <PenLine key="p" />]] as const).map(([m, label, icon]) => (
            <button key={m} type="button" aria-pressed={n.mode === m} onClick={() => n.setMode(m)}
              className={cx("inline-flex min-h-9 items-center gap-1.5 rounded-full px-4 text-sm font-semibold [&_svg]:size-4", n.mode === m ? "bg-white text-navy shadow-sm" : "text-[#3d5a70]")}>{icon}{label}</button>
          ))}
        </div>
        <div className="min-w-0 pr-1 text-right text-sm text-quiet">{status}</div>
      </div>
      <div className="flex items-center overflow-x-auto py-0.5" role="toolbar" aria-label={n.mode === "type" ? "Text formatting" : "Pen tools"}>
        {n.mode === "type" ? <Formatting editor={n.editor} /> : (
          <>
            <IconButton label="Pen" active={n.tool === "pen"} onClick={() => n.setTool("pen")}><Pen /></IconButton>
            <IconButton label="Highlighter" active={n.tool === "marker"} onClick={() => { n.setTool("marker"); if (n.color === INK_COLORS[0].value) n.setColor("#f2c94c"); }}><Highlighter /></IconButton>
            <IconButton label="Eraser" active={n.tool === "eraser"} onClick={() => n.setTool("eraser")}><Eraser /></IconButton>
            <span className="mx-1 h-6 w-px shrink-0 bg-silver" />
            {INK_COLORS.map((c) => (
              <button key={c.value} type="button" aria-label={`${c.name} ink`} title={c.name} aria-pressed={n.color === c.value} onClick={() => { n.setColor(c.value); if (n.tool === "eraser") n.setTool("pen"); }} className="grid size-9 shrink-0 place-items-center">
                <span className={cx("size-6 rounded-full", n.color === c.value && "ring-2 ring-navy ring-offset-2")} style={{ background: c.value }} />
              </button>
            ))}
            <label className="mx-2 flex shrink-0 items-center gap-2 text-sm text-quiet">Size
              <input type="range" min={2} max={10} value={n.size} onChange={(e) => n.setSize(Number(e.target.value))} className="w-20 accent-[#1f6b96]" /></label>
            <IconButton label="Undo stroke" disabled={!n.ink?.canUndo} onClick={() => n.ink?.undo()}><Undo2 /></IconButton>
            <IconButton label="Redo stroke" disabled={!n.ink?.canRedo} onClick={() => n.ink?.redo()}><Redo2 /></IconButton>
            <IconButton label="Clear handwriting in this section" disabled={!n.ink?.hasInk} onClick={async () => {
              if (await ask({ title: "Clear this handwriting?", body: "This removes all pen strokes in the section you last wrote in. Typed text stays.", confirm: "Clear", danger: true })) n.ink?.clear();
            }}><Trash2 /></IconButton>
            <IconButton label={n.fingerDraws ? "Finger draws. Tap so only a stylus draws and fingers scroll" : "Stylus only. Tap to draw with a finger"} active={n.fingerDraws} onClick={() => n.setFingerDraws(!n.fingerDraws)}><Hand /></IconButton>
          </>
        )}
      </div>
    </div>
  );
}

function Formatting({ editor }: { editor: Editor | null }) {
  const st = useEditorState({
    editor,
    selector: ({ editor: e }) => (!e || e.isDestroyed ? null : {
      bold: e.isActive("bold"), italic: e.isActive("italic"), underline: e.isActive("underline"), mark: e.isActive("highlight"),
      h2: e.isActive("heading", { level: 2 }), h3: e.isActive("heading", { level: 3 }), ul: e.isActive("bulletList"), ol: e.isActive("orderedList"), quote: e.isActive("blockquote"),
      undo: e.can().undo(), redo: e.can().redo(),
    }),
  });
  const off = !st;
  const B = (label: string, icon: ReactNode, active: boolean | undefined, run: (c: ReturnType<Editor["chain"]>) => ReturnType<Editor["chain"]>, disabled = off) => (
    <IconButton key={label} label={label} active={active} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => editor && run(editor.chain().focus()).run()}>{icon}</IconButton>
  );
  return <>
    {B("Bold", <Bold />, st?.bold, (c) => c.toggleBold())}
    {B("Italic", <Italic />, st?.italic, (c) => c.toggleItalic())}
    {B("Underline", <Underline />, st?.underline, (c) => c.toggleUnderline())}
    {B("Highlight", <Highlighter />, st?.mark, (c) => c.toggleHighlight())}
    <span className="mx-1 h-6 w-px shrink-0 bg-silver" />
    {B("Heading", <Heading2 />, st?.h2, (c) => c.toggleHeading({ level: 2 }))}
    {B("Subheading", <Heading3 />, st?.h3, (c) => c.toggleHeading({ level: 3 }))}
    {B("Bulleted list", <List />, st?.ul, (c) => c.toggleBulletList())}
    {B("Numbered list", <ListOrdered />, st?.ol, (c) => c.toggleOrderedList())}
    {B("Quote", <Quote />, st?.quote, (c) => c.toggleBlockquote())}
    <span className="mx-1 h-6 w-px shrink-0 bg-silver" />
    {B("Undo", <Undo2 />, undefined, (c) => c.undo(), !st?.undo)}
    {B("Redo", <Redo2 />, undefined, (c) => c.redo(), !st?.redo)}
  </>;
}

/** Shared with the PDF export, which lays text out with the same schema. */
export const extensions = (placeholder = "") => [
  StarterKit.configure({ heading: { levels: [2, 3] }, codeBlock: false, code: false, link: { openOnClick: false, protocols: ["https", "http", "mailto"] } }),
  Highlight, Placeholder.configure({ placeholder }),
];

/**
 * One writable area of a page: typed rich text with a handwriting layer on top.
 * Handwriting keeps its place over the words because once a stroke exists, the
 * area always lays out at the width it was drawn at and is scaled to fit.
 */
export function WritingArea({ label, prompts, lines, value, onChange, autoFocus }: {
  label: string; prompts: string[]; lines: number; value: Section; onChange: (s: Section) => void; autoFocus?: boolean;
}) {
  const n = useNotebook();
  const [sec, setSec] = useState<Section>(value);
  const latest = useRef(sec);
  const emit = useRef(onChange);
  useEffect(() => { emit.current = onChange; });
  const set = useCallback((p: Partial<Section>) => {
    latest.current = { ...latest.current, ...p };
    setSec(latest.current);
    emit.current(latest.current);
  }, []);

  const box = useRef<HTMLDivElement>(null);
  const [avail, setAvail] = useState(0);
  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setAvail(Math.floor(el.clientWidth));
    measure();
    const o = new ResizeObserver(measure);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  const width = sec.ink?.strokes.length ? sec.ink.w : avail;
  const zoom = width && avail ? Math.max(MIN_ZOOM, avail / width) : 1;

  const editor = useEditor({
    immediatelyRender: false,
    extensions: extensions(prompts[0] ?? "Write here…"),
    content: value.doc ?? "",
    autofocus: autoFocus ? "end" : false,
    editorProps: { attributes: { role: "textbox", "aria-multiline": "true", "aria-label": label } },
    onUpdate: ({ editor: e }) => set({ doc: e.isEmpty ? undefined : e.getJSON() }),
  });
  const { setEditor, setInk } = n;
  useEffect(() => {
    if (!editor) return;
    const f = () => setEditor(editor);
    editor.on("focus", f);
    return () => { editor.off("focus", f); setEditor(null); };
  }, [editor, setEditor]);

  // Handwriting history, newest last.
  const past = useRef<Stroke[][]>([]);
  const future = useRef<Stroke[][]>([]);
  const put = useCallback((strokes: Stroke[]) => {
    const w = latest.current.ink?.strokes.length ? latest.current.ink.w : box.current!.clientWidth;
    set({ ink: strokes.length ? { w: Math.floor(w), strokes } : undefined });
  }, [set]);
  const publish = useCallback(() => {
    const now = () => latest.current.ink?.strokes ?? [];
    const step = (from: typeof past, to: typeof past) => () => { const s = from.current.pop(); if (!s) return; to.current.push(now()); put(s); publish(); };
    setInk({
      undo: step(past, future), redo: step(future, past), canUndo: past.current.length > 0, canRedo: future.current.length > 0, hasInk: now().length > 0,
      clear: () => { past.current.push(now()); future.current = []; put([]); publish(); },
    });
  }, [put, setInk]);
  useEffect(() => () => setInk(null), [setInk]);
  const draw = (strokes: Stroke[]) => { past.current.push(latest.current.ink?.strokes ?? []); future.current = []; put(strokes); publish(); };

  const min = Math.max((lines + (sec.lines ?? 0)) * LINE, Math.ceil((inkBottom(sec.ink) + 8) / LINE) * LINE);
  return (
    <div role="group" aria-label={label}>
      {prompts.length > 1 && <ul className="mb-2 space-y-0.5 text-sm text-quiet">{prompts.map((p) => <li key={p}>{p}</li>)}</ul>}
      <div ref={box} className="overflow-x-auto overflow-y-hidden">
        <div className="paper relative" style={{ width: width || undefined, zoom: zoom === 1 ? undefined : zoom, minHeight: min }}
          onClick={(e) => { if (n.mode === "type" && !(e.target as HTMLElement).closest(".ProseMirror")) editor?.commands.focus("end"); }}>
          <EditorContent editor={editor} style={{ minHeight: min }} />
          <InkLayer ink={sec.ink} width={width} drawing={n.mode === "draw"} tool={n.tool} color={n.color} size={n.size} fingerDraws={n.fingerDraws}
            onPen={() => { if (n.fingerDraws) n.setFingerDraws(false); }} onChange={draw} label={label} />
        </div>
      </div>
      <Button variant="ghost" small className="no-print mt-1" onClick={() => set({ lines: (latest.current.lines ?? 0) + 4 })}>Add more lines</Button>
    </div>
  );
}
