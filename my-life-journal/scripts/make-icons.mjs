// Draws the PNG icons from the same mark the app shows. Run: node scripts/make-icons.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
const src = readFileSync("src/components/shell/logo.tsx", "utf8");
const inner = src.slice(src.indexOf("<rect"), src.indexOf("</svg>")).replace(/strokeWidth/g, "stroke-width").replace(/strokeLinecap/g, "stroke-linecap");
const full = inner.replace(' rx="13"', "");
const svg = (body, box = "0 0 48 48") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${body}</svg>`;
mkdirSync("public/icons", { recursive: true });
writeFileSync("public/icons/icon.svg", svg(inner));
const b = await chromium.launch(), p = await b.newPage();
const shot = async (name, s, size) => { await p.setViewportSize({ width: size, height: size }); await p.setContent(`<style>*{margin:0}svg{display:block;width:100vw;height:100vh}</style>${s}`); await p.screenshot({ path: `public/icons/${name}.png`, omitBackground: true }); };
await shot("icon-192", svg(inner), 192);
await shot("icon-512", svg(inner), 512);
await shot("apple-touch-icon", svg(full), 180);
await shot("maskable-512", svg('<rect x="-8" y="-8" width="64" height="64" fill="#123b5d"/>' + full, "-5 -5 58 58"), 512);
await shot("badge-96", svg(inner.split("/>")[1].replace("<path", "<path") + "/>"), 96);
await b.close();
