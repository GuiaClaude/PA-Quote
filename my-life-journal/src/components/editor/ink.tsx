"use client";
import { getStroke } from "perfect-freehand";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Ink, Stroke } from "@/lib/db/types";

export type Tool = "pen" | "marker" | "eraser";
export const INK_COLORS = [
  { value: "#123b5d", name: "Navy" }, { value: "#1f6b96", name: "Blue" }, { value: "#a3323a", name: "Red" },
  { value: "#2f7a55", name: "Green" }, { value: "#6b4fa0", name: "Purple" }, { value: "#f2c94c", name: "Gold" },
];
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Outline of a pressure-sensitive stroke as an SVG path. Also used by the PDF export. */
export function strokePath(s: Stroke): string {
  if (s.t === "marker") return s.p.map(([x, y], i) => `${i ? "L" : "M"}${r1(x)} ${r1(y)}`).join("") + (s.p.length === 1 ? "l0.1 0" : "");
  const pts = getStroke(s.p, { size: s.s, thinning: 0.55, smoothing: 0.5, streamline: 0.4, simulatePressure: s.p.every((p) => p[2] === 0.5) });
  if (!pts.length) return "";
  const d = [`M${r1(pts[0][0])} ${r1(pts[0][1])}Q`];
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i], [nx, ny] = pts[(i + 1) % pts.length];
    d.push(`${r1(x)} ${r1(y)} ${r1((x + nx) / 2)} ${r1((y + ny) / 2)} `);
  }
  return `${d.join("")}Z`;
}
function StrokeShape({ s }: { s: Stroke }) {
  const d = useMemo(() => strokePath(s), [s]);
  return s.t === "marker"
    ? <path d={d} fill="none" stroke={s.c} strokeWidth={s.s} strokeLinecap="round" strokeLinejoin="round" opacity={0.38} />
    : <path d={d} fill={s.c} />;
}
export const inkBottom = (ink?: Ink) => Math.max(0, ...(ink?.strokes ?? []).flatMap((s) => s.p.map((p) => p[1])));

export function InkLayer({ ink, width, drawing, tool, color, size, fingerDraws, onPen, onChange, label }: {
  ink?: Ink; width: number; drawing: boolean; tool: Tool; color: string; size: number;
  /** When off, only a stylus draws and fingers scroll. */
  fingerDraws: boolean; onPen: () => void;
  onChange: (strokes: Stroke[]) => void; label: string;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const strokes = useMemo(() => ink?.strokes ?? [], [ink]);
  const [live, setLive] = useState<Stroke | null>(null);
  const [erased, setErased] = useState<Set<Stroke> | null>(null);
  const active = useRef<number | null>(null);
  const cur = useRef<Stroke | null>(null);
  const gone = useRef<Set<Stroke>>(new Set());
  const penDown = useRef(false);

  // A stylus must draw even where a finger scrolls, so scrolling is cancelled for it alone.
  useEffect(() => {
    const el = ref.current;
    if (!el || !drawing) return;
    const stop = (e: TouchEvent) => {
      const stylus = (e.touches[0] as Touch & { touchType?: string })?.touchType === "stylus" || penDown.current;
      if (e.touches.length === 1 && (fingerDraws || stylus) && e.cancelable) e.preventDefault();
    };
    el.addEventListener("touchstart", stop, { passive: false });
    el.addEventListener("touchmove", stop, { passive: false });
    return () => { el.removeEventListener("touchstart", stop); el.removeEventListener("touchmove", stop); };
  }, [drawing, fingerDraws]);

  const at = (e: { clientX: number; clientY: number; pressure: number; pointerType: string }): number[] => {
    const b = ref.current!.getBoundingClientRect();
    const k = width / b.width;
    return [r1((e.clientX - b.left) * k), r1((e.clientY - b.top) * k), e.pointerType === "pen" ? Math.round(e.pressure * 100) / 100 : 0.5];
  };
  const eraseAt = ([x, y]: number[]) => {
    let hit = false;
    for (const s of strokes) if (!gone.current.has(s) && s.p.some((p) => Math.hypot(p[0] - x, p[1] - y) < 9 + s.s / 2)) { gone.current.add(s); hit = true; }
    if (hit) setErased(new Set(gone.current));
  };
  const cancel = () => { active.current = null; cur.current = null; penDown.current = false; setLive(null); gone.current = new Set(); setErased(null); };

  return (
    <svg ref={ref} role={strokes.length ? "img" : undefined} aria-label={strokes.length ? `Handwriting in ${label}` : undefined} aria-hidden={strokes.length || drawing ? undefined : true}
      data-ink={drawing ? "on" : "off"}
      className={drawing ? "absolute inset-0 z-10 size-full cursor-crosshair" : "pointer-events-none absolute inset-0 z-10 size-full"}
      style={{ touchAction: drawing ? (fingerDraws ? "pinch-zoom" : "pan-y pinch-zoom") : undefined }}
      onPointerDown={(e) => {
        if (e.pointerType === "pen") { penDown.current = true; onPen(); }
        if (active.current !== null) { if (e.pointerType === "touch") cancel(); return; } // second finger: pinch, not ink
        if ((e.pointerType === "touch" && !fingerDraws) || e.button !== 0) return;
        active.current = e.pointerId;
        ref.current!.setPointerCapture(e.pointerId);
        if (tool === "eraser") return eraseAt(at(e));
        cur.current = { t: tool, c: color, s: tool === "marker" ? size * 5 : size, p: [at(e)] };
        setLive(cur.current);
      }}
      onPointerMove={(e) => {
        if (active.current !== e.pointerId) return;
        const evs = e.nativeEvent.getCoalescedEvents?.() ?? [];
        for (const ev of evs.length ? evs : [e.nativeEvent]) {
          const p = at(ev);
          if (tool === "eraser") { eraseAt(p); continue; }
          const s = cur.current;
          if (!s) return;
          const last = s.p[s.p.length - 1];
          if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= 1) cur.current = { ...s, p: [...s.p, p] };
        }
        if (cur.current) setLive(cur.current);
      }}
      onPointerUp={(e) => {
        if (active.current !== e.pointerId) return;
        const s = cur.current, g = gone.current;
        cancel();
        if (s) onChange([...strokes, s]);
        else if (g.size) onChange(strokes.filter((x) => !g.has(x)));
      }}
      onPointerCancel={(e) => { if (active.current === e.pointerId) cancel(); }}>
      {strokes.map((s, i) => (erased?.has(s) ? null : <StrokeShape key={i} s={s} />))}
      {live && <StrokeShape s={live} />}
    </svg>
  );
}
