#!/usr/bin/env node
// LeifUI Stelle wählen: aus einem Punkt im Bild (Prozent von Breite/Höhe) das Element machen, damit Claude genau dort ändern kann.
//   leifui stelle --url <adresse> --x 50 --y 80 [--geraet handy] | --android <paket> [--seriell …]
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { projektWurzel } from "./orte.mjs";
import { browserStarten } from "./browser-start.mjs";
import { browserSitzung, sitzungsProfil } from "./browser-sitzung.mjs";

/** Im Seitenkontext: Element am Punkt, Selektor, Text, Maße, Stil, Eltern. */
const AM_PUNKT = ({ px, py }) => {
  const e = document.elementFromPoint(px * innerWidth / 100, py * innerHeight / 100);
  if (!e) return null;
  const sel = (el) => { if (el.id) return `#${CSS.escape(el.id)}`; const teile = []; let k = el; while (k && k.nodeType === 1 && teile.length < 4 && k !== document.body) { let s = k.tagName.toLowerCase(); const c = [...k.classList].filter((x) => !/^(is-|has-|js-)/.test(x)).slice(0, 2); if (c.length) s += "." + c.map((x) => CSS.escape(x)).join("."); const sib = k.parentElement ? [...k.parentElement.children].filter((x) => x.tagName === k.tagName) : []; if (sib.length > 1) s += `:nth-of-type(${sib.indexOf(k) + 1})`; teile.unshift(s); if (k.id) break; k = k.parentElement; } return teile.join(" > "); };
  const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
  return {
    selektor: sel(e), tag: e.tagName.toLowerCase(), rolle: e.getAttribute("role") || "", text: (e.innerText || e.value || e.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim().slice(0, 120),
    klassen: [...e.classList], html: e.outerHTML.slice(0, 400),
    flaeche: { x: Math.round(r.left), y: Math.round(r.top), b: Math.round(r.width), h: Math.round(r.height) },
    stil: { schrift: cs.fontSize, gewicht: cs.fontWeight, farbe: cs.color, grund: cs.backgroundColor, radius: cs.borderTopLeftRadius, polster: cs.padding, rand: cs.border, schatten: cs.boxShadow },
    eltern: (() => { const l = []; let k = e.parentElement; while (k && l.length < 3 && k !== document.body) { l.push(sel(k)); k = k.parentElement; } return l; })(),
    datei: e.closest("[data-source],[data-file],[data-component]")?.getAttribute("data-source") || e.closest("[data-file]")?.getAttribute("data-file") || e.closest("[data-component]")?.getAttribute("data-component") || null,
  };
};
export const stelleFinden = (page, { x, y }) => page.evaluate(AM_PUNKT, { px: x, py: y });

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, std) => { const i = process.argv.indexOf(`--${n}`); return i > 0 && process.argv[i + 1] !== undefined && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : std; };
  const x = Number(arg("x", NaN)), y = Number(arg("y", NaN));
  if (!(x >= 0 && x <= 100 && y >= 0 && y <= 100)) { console.error("Aufruf: leifui stelle --url … --x 0..100 --y 0..100 (Prozent im Bild)"); process.exit(2); }
  let page, schliessen;
  if (arg("android", null)) { const { androidSeite } = await import("./testpersonen-api.mjs"); const v = await androidSeite({ paket: arg("android"), seriell: arg("seriell", undefined), starten: false }); page = v.page; schliessen = v.schliessen; }
  else if (process.argv.includes("--sitzung")) { const prof = await sitzungsProfil(); if (!prof) { console.error("Kein „sitzung“ in leifui.json."); process.exit(2); } const v = await browserSitzung(prof); page = v.page; schliessen = v.schliessen; }
  else {
    const { chromium } = await import("@playwright/test");
    const browser = await browserStarten(chromium);
    const gross = arg("geraet", "handy") === "desktop";
    const auth = arg("auth", null);
    const authPfad = auth ? path.resolve(projektWurzel(), auth) : null;
    const ctxBase = gross ? { viewport: { width: 1280, height: 800 } } : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
    page = await (await browser.newContext({ ...ctxBase, ...(authPfad && existsSync(authPfad) ? { storageState: authPfad } : {}) })).newPage();
    schliessen = () => browser.close(); await page.goto(arg("url", ""), { waitUntil: "load", timeout: 30000 }); await page.waitForTimeout(500);
  }
  try { console.log(JSON.stringify(await stelleFinden(page, { x, y }), null, 2)); } finally { await Promise.race([schliessen(), new Promise((r) => setTimeout(r, 4000))]); process.exit(0); }
}
