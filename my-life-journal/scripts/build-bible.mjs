// Builds the bundled public-domain Bible texts in public/bible/<id>/<BOOK>.json
//
//   npm run bible:build            downloads the sources and rebuilds
//
// Output per book: an array of chapters, each an array of verse strings
// (index 0 = verse 1). An empty string is a verse number that the translation
// itself omits; the reader explains it instead of hiding it.
//
// The build fails unless every translation has 66 books, 1,189 chapters and
// 31,102 verse slots, and no blank verse outside the short list of verses that
// modern critical texts are known to omit.
import { mkdir, writeFile, rm } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "bible");
const RAW = "https://raw.githubusercontent.com";

const IDS = "GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV".split(" ");
const KJV_FILES = "Genesis Exodus Leviticus Numbers Deuteronomy Joshua Judges Ruth 1Samuel 2Samuel 1Kings 2Kings 1Chronicles 2Chronicles Ezra Nehemiah Esther Job Psalms Proverbs Ecclesiastes SongofSolomon Isaiah Jeremiah Lamentations Ezekiel Daniel Hosea Joel Amos Obadiah Jonah Micah Nahum Habakkuk Zephaniah Haggai Zechariah Malachi Matthew Mark Luke John Acts Romans 1Corinthians 2Corinthians Galatians Ephesians Philippians Colossians 1Thessalonians 2Thessalonians 1Timothy 2Timothy Titus Philemon Hebrews James 1Peter 2Peter 1John 2John 3John Jude Revelation".split(" ");

// Verses absent from the critical Greek text, so blank in some translations.
const KNOWN_OMISSIONS = new Set("MAT 17:21|MAT 18:11|MAT 23:14|MRK 7:16|MRK 9:44|MRK 9:46|MRK 11:26|MRK 15:28|LUK 17:36|LUK 23:17|JHN 5:4|ACT 8:37|ACT 15:34|ACT 24:7|ACT 28:29|ROM 16:24|ROM 16:25|ROM 16:26|ROM 16:27".split("|"));

async function get(url) {
  for (let i = 0; ; i++) {
    const r = await fetch(url).catch((e) => ({ ok: false, status: e.message }));
    if (r.ok) return r.text();
    if (i >= 3) throw new Error(`${url}: ${r.status}`);
    await new Promise((s) => setTimeout(s, 500 * 2 ** i));
  }
}

async function kjv() {
  const books = await Promise.all(
    KJV_FILES.map(async (f) => JSON.parse(await get(`${RAW}/aruljohn/Bible-kjv/master/${f}.json`))),
  );
  return Object.fromEntries(IDS.map((id, i) => [id, books[i].chapters.map((c) => c.verses.map((v) => v.text.trim()))]));
}

async function scrollmapper(code) {
  const d = JSON.parse(await get(`${RAW}/scrollmapper/bible_databases/master/formats/json/${code}.json`));
  return Object.fromEntries(IDS.map((id, i) => [id, d.books[i].chapters.map((c) => c.verses.map((v) => v.text.trim()))]));
}

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

/** Minimal USFX reader: keeps verse text only, drops notes, headings and titles. */
function parseUsfx(xml) {
  const out = {};
  let book, chapter, verse = null;
  const skip = [];
  const DROP = new Set(["f", "x", "id", "h", "toc", "cl", "cp", "d", "ide", "ref", "vp", "s", "languageCode"]);
  for (const m of xml.matchAll(/<(\/?)([A-Za-z]+)([^>]*?)(\/?)>|([^<]+)/g)) {
    const [, close, tag, attrs, self, text] = m;
    if (text !== undefined) {
      if (!skip.length && verse && book && out[book]) {
        const ch = (out[book][chapter - 1] ??= []);
        for (const v of verse) ch[v - 1] = (ch[v - 1] ?? "") + (v === verse[0] ? text : "");
      }
      continue;
    }
    const attr = (n) => attrs.match(new RegExp(`${n}="([^"]*)"`))?.[1];
    if (skip.length) {
      if (tag === skip.at(-1)) close ? skip.pop() : self || skip.push(tag);
      continue;
    }
    // A title that carries its own verse number (Zechariah 12:1) is scripture.
    if (tag === "d" && !close && /^[^]*?<v\b/.test(xml.slice(m.index, xml.indexOf("</d>", m.index)))) continue;
    if (!close && !self && (DROP.has(tag) || (tag === "p" && /sfm="(ms|mt|mr|s|r|sp|qa|is|ip|cl|rem)/.test(attrs)))) {
      skip.push(tag);
      continue;
    }
    if (tag === "book" && !close) { book = attr("id"); if (IDS.includes(book)) out[book] = []; verse = null; }
    else if (tag === "c") { chapter = Number(attr("id")); verse = null; if (out[book]) out[book][chapter - 1] ??= []; }
    else if (tag === "v") {
      const [a, b] = attr("id").split("-").map((s) => parseInt(s, 10));
      if (b && b !== a && IDS.includes(book)) throw new Error(`verse range ${book} ${chapter}:${a}-${b} not supported`);
      verse = [a];
      if (out[book]) out[book][chapter - 1][a - 1] ??= "";
    } else if (tag === "ve") verse = null;
    else if (["p", "q", "b"].includes(tag) && verse && out[book]) {
      const ch = out[book][chapter - 1]; ch[verse[0] - 1] += " ";
    }
  }
  for (const id of Object.keys(out))
    out[id] = out[id].map((c) =>
      Array.from(c, (t) =>
        (t ?? "").replace(/&(#x?[0-9a-f]+|\w+);/gi, (_, e) => e[0] === "#" ? String.fromCodePoint(e[1] === "x" ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? "")
          .replace(/\s+/g, " ").replace(/\s+([,.;:!?’”])/g, "$1").trim()));
  return out;
}

const usfx = async (f) => parseUsfx(await get(`${RAW}/seven1m/open-bibles/master/${f}`));

const reference = await kjv();
const sources = {
  kjv: async () => reference,
  bsb: () => usfx("eng-bsb.usfx.xml"),
  web: () => usfx("eng-web.usfx.xml"),
  asv: () => scrollmapper("ASV"),
};

const only = process.argv.slice(2);
const summary = {};
let failed = false;
for (const [id, load] of Object.entries(sources)) {
  if (only.length && !only.includes(id)) continue;
  const text = await load();
  const problems = [];
  let slots = 0, chapters = 0;
  const omitted = [];
  for (const b of IDS) {
    if (!text[b]) { problems.push(`missing book ${b}`); continue; }
    if (text[b].length !== reference[b].length) problems.push(`${b}: ${text[b].length} chapters, expected ${reference[b].length}`);
    reference[b].forEach((rc, ci) => {
      chapters++;
      const c = text[b][ci] ?? [];
      // A verse number missing at the end of a chapter is made explicit.
      while (c.length < rc.length) c.push("");
      // The WEB prints the Romans doxology (16:25-27) as 14:24-26.
      if (c.length > rc.length && !(id === "web" && b === "ROM" && ci === 13 && c.length === 26)) {
        problems.push(`${b} ${ci + 1}: ${c.length} verses, expected ${rc.length}`);
      }
      c.forEach((t, vi) => {
        slots++;
        const ref = `${b} ${ci + 1}:${vi + 1}`;
        if (/[<>{}¶|]/.test(t)) problems.push(`${ref}: markup in text`);
        if (!t) (KNOWN_OMISSIONS.has(ref) ? omitted : problems).push(KNOWN_OMISSIONS.has(ref) ? ref : `${ref}: blank`);
      });
    });
  }
  summary[id] = { books: IDS.length, chapters, verses: slots, omitted };
  console.log(id, chapters, "chapters", slots, "verse slots; omitted:", omitted.join(", ") || "none");
  if (problems.length) { failed = true; console.error(`  ${problems.length} PROBLEMS\n  ` + problems.slice(0, 30).join("\n  ")); continue; }
  await rm(join(OUT, id), { recursive: true, force: true });
  await mkdir(join(OUT, id), { recursive: true });
  for (const b of IDS) await writeFile(join(OUT, id, `${b}.json`), JSON.stringify(text[b]));
}
if (!only.length && !failed) await writeFile(join(OUT, "manifest.json"), JSON.stringify(summary, null, 1) + "\n");
process.exit(failed ? 1 : 0);
