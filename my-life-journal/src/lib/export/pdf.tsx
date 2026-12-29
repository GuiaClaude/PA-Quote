"use client";
import { Document, Font, Image, Page, Path, pdf, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import type { JSONContent } from "@tiptap/react";
import type { ReactNode } from "react";
import { inkBottom, strokePath } from "@/components/editor/ink";
import { attachmentBlob } from "@/components/entry/attachments";
import { formatReference } from "@/lib/bible/reference";
import { docText, TEMPLATES, type EntryType } from "@/lib/content/templates";
import { mediumDate, longDate } from "@/lib/dates";
import type { JournalDB } from "@/lib/db/local";
import type { Ink, Section, Sections } from "@/lib/db/types";
import { download } from "./download";
import { measure, type Run } from "./layout";

const NAVY = "#123b5d", BLUE = "#1f6b96", INK = "#2b4256", QUIET = "#566d7f", LINE = "#d3e2ec";
const PAGE_W = 595.28, MARGIN = 54, BODY_W = PAGE_W - MARGIN * 2;

let ready = false;
function fonts() {
  if (ready) return;
  ready = true;
  const src = (n: string) => `${location.origin}/fonts/Literata-${n}.ttf`;
  Font.register({ family: "Literata", fonts: [{ src: src("Regular") }, { src: src("Bold"), fontWeight: 700 }, { src: src("Italic"), fontStyle: "italic" }, { src: src("Bold"), fontWeight: 700, fontStyle: "italic" }] });
  Font.registerHyphenationCallback((w) => [w]);
  // Emoji are drawn with the device's own emoji font.
  Font.registerEmojiSource({ builder: (code: string) => emoji(String.fromCodePoint(...code.split("-").map((c) => parseInt(c, 16)))), withVariationSelectors: true } as never);
}
const emojis = new Map<string, string>();
function emoji(ch: string) {
  let url = emojis.get(ch);
  if (!url) {
    const c = document.createElement("canvas");
    c.width = c.height = 72;
    const g = c.getContext("2d")!;
    g.font = "56px 'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif";
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(ch, 36, 40);
    emojis.set(ch, (url = c.toDataURL("image/png")));
  }
  return url;
}

const s = StyleSheet.create({
  page: { paddingTop: 58, paddingBottom: 56, paddingHorizontal: MARGIN, fontFamily: "Literata", fontSize: 11.5, lineHeight: 1.6, color: INK },
  band: { position: "absolute", top: 0, left: 0, right: 0, height: 16, backgroundColor: "#f4fafe" },
  foot: { position: "absolute", bottom: 26, left: MARGIN, right: MARGIN, borderTopWidth: 0.7, borderTopColor: "#b8c9d4", paddingTop: 6, flexDirection: "row", justifyContent: "space-between", fontSize: 8, color: QUIET },
  kind: { fontSize: 9.5, color: BLUE, fontWeight: 700 },
  title: { fontSize: 22, lineHeight: 1.25, fontWeight: 700, color: NAVY, marginTop: 2 },
  meta: { fontSize: 10, color: QUIET, marginTop: 5 },
  label: { fontSize: 14, fontWeight: 700, color: BLUE, marginTop: 16, marginBottom: 4 },
});

type Node = JSONContent;
function inline(n: Node, i: number): ReactNode {
  if (n.type === "hardBreak") return "\n";
  if (n.type !== "text") return (n.content ?? []).map(inline);
  const m = new Set((n.marks ?? []).map((x) => x.type));
  return (
    <Text key={i} style={{
      ...(m.has("bold") ? { fontWeight: 700 as const } : {}), ...(m.has("italic") ? { fontStyle: "italic" as const } : {}),
      ...(m.has("underline") || m.has("link") ? { textDecoration: "underline" as const } : m.has("strike") ? { textDecoration: "line-through" as const } : {}),
      ...(m.has("highlight") ? { backgroundColor: "#fdeeb5" } : {}),
    }}>{n.text}</Text>
  );
}
function block(n: Node, i: number): ReactNode {
  const kids = n.content ?? [];
  switch (n.type) {
    case "heading": return <Text key={i} minPresenceAhead={30} style={{ fontWeight: 700, color: NAVY, fontSize: n.attrs?.level === 2 ? 14 : 12.5, marginTop: 6 }}>{kids.map(inline)}</Text>;
    case "bulletList": case "orderedList":
      return <View key={i}>{kids.map((li, j) => (
        <View key={j} style={{ flexDirection: "row" }}><Text style={{ width: 20, paddingLeft: 5 }}>{n.type === "bulletList" ? "•" : `${(n.attrs?.start ?? 1) + j}.`}</Text><View style={{ flex: 1 }}>{(li.content ?? []).map(block)}</View></View>
      ))}</View>;
    case "blockquote": return <View key={i} style={{ borderLeftWidth: 2, borderLeftColor: "#87ceeb", paddingLeft: 9, marginVertical: 3 }}>{kids.map(block)}</View>;
    case "horizontalRule": return <View key={i} style={{ borderTopWidth: 0.7, borderTopColor: "#b8c9d4", marginVertical: 9, marginHorizontal: 120 }} />;
    case "paragraph": return <Text key={i}>{kids.length ? kids.map(inline) : " "}</Text>;
    default: return kids.map(block);
  }
}

/** Typed text with handwriting over it, in strips so it can cross pages. */
function InkedArea({ ink, runs, height }: { ink: Ink; runs: Run[]; height: number }) {
  const k = BODY_W / ink.w, STRIP = 160;
  return <>
    {Array.from({ length: Math.ceil(height / STRIP) }, (_, i) => {
      const top = i * STRIP;
      const here = ink.strokes.filter((x) => { const ys = x.p.map((p) => p[1]); return Math.max(...ys) + x.s >= top && Math.min(...ys) - x.s <= top + STRIP; });
      return (
        <View key={i} wrap={false} style={{ height: STRIP * k, position: "relative", overflow: "hidden" }}>
          {[1, 2, 3, 4, 5].map((l) => <View key={l} style={{ position: "absolute", left: 0, right: 0, top: l * 32 * k - 0.5, borderTopWidth: 0.5, borderTopColor: LINE }} />)}
          {runs.filter((r) => r.y >= top - 4 && r.y < top + STRIP - 4).map((r, j) => (
            <Text key={j} style={{ position: "absolute", left: r.x * k, top: (r.y - top) * k - 1, width: BODY_W * 1.4, fontSize: r.size * k, lineHeight: 1.3, fontWeight: r.bold ? 700 : 400, fontStyle: r.italic ? "italic" : "normal", color: INK }}>
              {r.mark ? <Text style={{ backgroundColor: "#fdeeb5" }}>{r.text}</Text> : r.text}
            </Text>
          ))}
          <Svg style={{ position: "absolute", left: 0, top: 0 }} width={BODY_W} height={STRIP * k} viewBox={`0 ${top} ${ink.w} ${STRIP}`}>
            {here.map((x, j) => x.t === "marker"
              ? <Path key={j} d={strokePath(x)} stroke={x.c} strokeWidth={x.s} strokeOpacity={0.38} fill="none" strokeLinecap="round" strokeLinejoin="round" />
              : <Path key={j} d={strokePath(x)} fill={x.c} />)}
          </Svg>
        </View>
      );
    })}
  </>;
}
function Area({ sec }: { sec: Section }) {
  if (sec.ink?.strokes.length) {
    const runs = measure(sec.doc, sec.ink.w);
    const bottom = Math.max(inkBottom(sec.ink) + 10, ...runs.map((r) => r.y + 30));
    return <InkedArea ink={sec.ink} runs={runs} height={bottom} />;
  }
  return <View>{(sec.doc?.content ?? []).map(block)}</View>;
}

export interface Printable { kind: string; title: string; date: string; reference?: string; body: ReactNode; images?: string[] }
type EntryRow = { id: string; title: string; entry_date: string; sections: Sections; items?: string[]; book_id?: string | null; chapter?: number | null; verse_start?: number | null; verse_end?: number | null; translation_id?: string | null };

async function toPrintable(db: JournalDB, type: EntryType, row: EntryRow): Promise<Printable> {
  const tpl = TEMPLATES[type];
  const items = (row.items ?? []).filter((x) => x.trim());
  const images: string[] = [];
  for (const a of await db.rows("user_attachments").where("parent_id").equals(row.id).toArray()) {
    if (!/^image\/(jpeg|png|webp)$/.test(a.mime)) continue;
    const b = await attachmentBlob(db, a).catch(() => null);
    if (b) images.push(await jpeg(b));
  }
  return {
    kind: tpl.label, title: row.title || tpl.label, date: row.entry_date, images,
    reference: row.book_id ? formatReference({ book_id: row.book_id, chapter: row.chapter ?? null, verse_start: row.verse_start, verse_end: row.verse_end }) : undefined,
    body: <>
      {items.length > 0 && <View><Text style={s.label}>Today I am thankful for</Text>{items.map((t, i) => <Text key={i}>{i + 1}. {t}</Text>)}</View>}
      {tpl.sections.filter((x) => { const v = row.sections[x.key]; return v && (docText(v.doc as never).trim() || v.ink?.strokes.length); })
        .map((x) => <View key={x.key}><Text style={s.label} minPresenceAhead={40}>{x.label}</Text><Area sec={row.sections[x.key]} /></View>)}
    </>,
  };
}
async function jpeg(b: Blob): Promise<string> {
  const bmp = await createImageBitmap(b);
  const k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = bmp.width * k; c.height = bmp.height * k;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.85);
}

export async function prayerPrintables(db: JournalDB, ids?: Set<string>): Promise<Printable[]> {
  const [prayers, updates, answers] = await Promise.all([db.rows("prayer_requests").toArray(), db.rows("prayer_updates").toArray(), db.rows("answered_prayers").toArray()]);
  return prayers.filter((p) => !ids || ids.has(p.id)).map((p) => {
    const a = ["answered", "archived"].includes(p.status) ? answers.find((x) => x.prayer_id === p.id) : undefined;
    const block = (label: string, text: string) => text.trim() ? <View key={label}><Text style={s.label}>{label}</Text><Text>{text}</Text></View> : null;
    return {
      kind: a ? "Answered Prayer" : "Prayer Request", title: p.title || "Prayer", date: p.requested_on, reference: p.book_id ? formatReference(p) : undefined,
      body: <>
        {block("Person", p.person)}{block("My request", p.description)}
        {updates.filter((u) => u.prayer_id === p.id).sort((x, y) => x.noted_on.localeCompare(y.noted_on)).map((u) => <View key={u.id}><Text style={s.label}>Update, {mediumDate(u.noted_on)}</Text><Text>{u.body}</Text></View>)}
        {block("What I am learning as I pray", p.learning)}
        {a && <>{block(`Answered ${mediumDate(a.answered_on)}`, a.outcome || " ")}{block("My testimony", a.testimony)}</>}
      </>,
    };
  });
}

export async function render(items: Printable[], owner: string): Promise<Blob> {
  fonts();
  const many = items.length > 1;
  return pdf(
    <Document title={many ? "My Life Journal" : items[0].title} author={owner || undefined} creator="My Life Journal by GuiaDigitals">
      {many && (
        <Page size="A4" style={{ ...s.page, justifyContent: "center", textAlign: "center" }}>
          <Text style={{ fontSize: 14, fontWeight: 700, color: BLUE }}>GuiaDigitals</Text>
          <Text style={{ fontSize: 34, lineHeight: 1.2, fontWeight: 700, color: NAVY, marginTop: 12 }}>MY LIFE{"\n"}JOURNAL</Text>
          <Text style={{ fontSize: 12, color: INK, marginTop: 12 }}>A Guided Journey to Growing Deeper{"\n"}in Your Christian Faith</Text>
          <Text style={{ fontSize: 10, fontStyle: "italic", color: BLUE, marginTop: 26 }}>Listen. Inquire. Faith. Experience.</Text>
          {owner ? <Text style={{ marginTop: 60 }}>{owner}</Text> : null}
        </Page>
      )}
      {items.map((it, i) => (
        <Page key={i} size="A4" style={s.page}>
          <View fixed style={s.band} />
          <Text style={s.kind}>{it.kind}</Text>
          <Text style={s.title}>{it.title}</Text>
          <Text style={s.meta}>{longDate(it.date)}, {it.date.slice(0, 4)}{it.reference ? `   ${it.reference}` : ""}</Text>
          {it.body}
          {it.images?.map((src, j) => <Image key={j} src={src} style={{ marginTop: 14, maxHeight: 420, objectFit: "contain", alignSelf: "center" }} />)}
          <View fixed style={s.foot}><Text>MY LIFE JOURNAL | GuiaDigitals</Text><Text render={({ pageNumber }) => String(pageNumber)} /></View>
        </Page>
      ))}
    </Document>,
  ).toBlob();
}
const slug = (t: string) => t.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "page";

export async function exportEntries(db: JournalDB, list: { type: EntryType; row: EntryRow }[], prayers: Printable[] = [], owner = "") {
  const items = [...(await Promise.all(list.map((x) => toPrintable(db, x.type, x.row)))), ...prayers].sort((a, b) => a.date.localeCompare(b.date));
  if (!items.length) throw new Error("Nothing to export");
  // Loads the writing font first, so off-screen measuring matches the page.
  await document.fonts.ready;
  download(await render(items, owner), items.length > 1 ? "my-life-journal.pdf" : `${items[0].date}-${slug(items[0].title)}.pdf`);
}
