#!/usr/bin/env node
// LeifUI Sollwerte prüfen: gebaute Oberfläche gegen die Sollwerte eines Konzepts messen.
//   leifui soll <konzept.md> --url <adresse> [--sitzung] [--breite 390]
// Regeln stehen in .leifui/konzept/<name>/soll.json ("regeln" darf von Hand oder von der KI angepasst werden).
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { projektWurzel } from "./orte.mjs";
import { browserStarten } from "./browser-start.mjs";
import { sollwerte, sollRegeln, sollVergleich } from "./konzept-regeln.mjs";
import { dateiPruefen, konzeptName } from "./konzept.mjs";

/** Misst im Browser: kleinstes sichtbares Bedienziel, kleinste sichtbare Schrift, kleinster Textkontrast (WCAG), Ladezeit. */
export async function oberflaecheMessen(page) {
  return page.evaluate(() => {
    const sichtbar = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0; };
    const name = (el) => `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""} „${(el.innerText || el.getAttribute("aria-label") || "").trim().slice(0, 30)}“`;
    const rgb = (c) => { const m = c.match(/[\d.]+/g); return m ? m.map(Number) : [0, 0, 0, 1]; };
    const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const grund = (el) => { for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if ((c[3] ?? 1) > 0.5 && getComputedStyle(e).backgroundImage === "none") return c; if (getComputedStyle(e).backgroundImage !== "none") return null; } return [255, 255, 255, 1]; };
    let ziel = null, zielEl = null;
    for (const el of document.querySelectorAll("a[href], button, input:not([type=hidden]), select, textarea, [role=button], [role=link], [role=tab], [onclick]")) {
      if (!sichtbar(el)) continue; const r = el.getBoundingClientRect(); const m = Math.min(r.width, r.height);
      if (el.tagName === "A" && getComputedStyle(el).display === "inline" && el.closest("p, li")) continue; // Fließtext-Links: WCAG 2.5.8 Ausnahme
      if (ziel == null || m < ziel) { ziel = m; zielEl = el; }
    }
    let schrift = null, schriftEl = null, kontrast = null, kontrastEl = null;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const gesehen = new Set();
    while (walker.nextNode()) {
      const el = walker.currentNode.parentElement; if (!el || gesehen.has(el) || !walker.currentNode.textContent.trim() || !sichtbar(el)) continue; gesehen.add(el);
      const s = getComputedStyle(el); const px = parseFloat(s.fontSize);
      if (schrift == null || px < schrift) { schrift = px; schriftEl = el; }
      const g = grund(el); if (!g) continue; const f = rgb(s.color);
      const a = f[3] ?? 1; const vorne = [0, 1, 2].map((i) => f[i] * a + g[i] * (1 - a));
      const L1 = lum(vorne), L2 = lum(g); const k = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
      if (kontrast == null || k < kontrast) { kontrast = k; kontrastEl = el; }
    }
    const nav = performance.getEntriesByType("navigation")[0];
    return { kleinstesZiel: ziel, kleinsteSchrift: schrift, kleinsterKontrast: kontrast, ladezeit: nav ? nav.loadEventEnd / 1000 || nav.domContentLoadedEventEnd / 1000 : null,
      beispiele: { kleinstesZiel: zielEl && name(zielEl), kleinsteSchrift: schriftEl && name(schriftEl), kleinsterKontrast: kontrastEl && name(kontrastEl) } };
  });
}

export async function sollPruefen(datei, { url, sitzung = false, breite = 390 } = {}) {
  const abs = dateiPruefen(datei); const name = konzeptName(abs);
  const ordner = path.join(projektWurzel(), ".leifui", "konzept", name); await mkdir(ordner, { recursive: true });
  const sollDatei = path.join(ordner, "soll.json");
  const alt = existsSync(sollDatei) ? JSON.parse(await readFile(sollDatei, "utf8")) : {};
  const liste = alt.sollwerte || sollwerte(await readFile(abs, "utf8"));
  const regeln = sollRegeln(liste, alt.regeln || []);
  await writeFile(sollDatei, JSON.stringify({ ...alt, quelle: alt.quelle || datei, sollwerte: liste, regeln }, null, 2));
  if (!regeln.length) return { regeln, befunde: [], hinweis: "Keine prüfbaren Sollwerte im Konzept (Zielgröße, Schrift, Kontrast, Ladezeit). In soll.json unter „regeln“ ergänzen." };
  let page, schliessen;
  if (sitzung) { const { browserSitzung, sitzungsProfil } = await import("./browser-sitzung.mjs"); ({ page, schliessen } = await browserSitzung({ ...(await sitzungsProfil()), ...(url ? { url } : {}) })); }
  else {
    const { chromium } = await import("@playwright/test"); const b = await browserStarten(chromium);
    page = await b.newPage({ viewport: { width: breite, height: 844 }, deviceScaleFactor: 2 }); await page.goto(url, { waitUntil: "load", timeout: 30000 }); schliessen = () => b.close();
  }
  try { await page.waitForTimeout(800); const messung = await oberflaecheMessen(page); return { regeln, messung, befunde: sollVergleich(regeln, messung) }; }
  finally { await Promise.race([schliessen(), new Promise((r) => setTimeout(r, 4000))]); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : null; };
  const rest = process.argv.slice(2); const datei = rest.find((a, i) => !a.startsWith("--") && !["--url", "--breite"].includes(rest[i - 1]));
  const url = arg("url"); const sitzung = process.argv.includes("--sitzung");
  if (!datei || (!url && !sitzung)) { console.error("Aufruf: leifui soll <konzept.md> --url <adresse> | --sitzung [--breite 390]"); process.exit(2); }
  if (url && !/^(https?|file):\/\//i.test(url)) { console.error("Adresse muss mit http(s):// oder file:// beginnen."); process.exit(2); }
  try {
    const r = await sollPruefen(datei, { url, sitzung, breite: Number(arg("breite") || 390) });
    if (r.hinweis) console.log(r.hinweis);
    for (const b of r.befunde) console.log(`${b.ok == null ? "○" : b.ok ? "✓" : "✗"} ${b.text}${b.ok === false && b.beispiel ? ` – z. B. ${b.beispiel}` : ""}`);
    const fehl = r.befunde.filter((b) => b.ok === false).length;
    if (r.befunde.length) console.log(`\n${r.befunde.length - fehl} von ${r.befunde.length} Sollwerten eingehalten. Regeln: .leifui/konzept/${konzeptName(datei)}/soll.json`);
    process.exitCode = fehl ? 1 : 0;
  } catch (e) { console.error(e.message); process.exitCode = 1; }
  process.exit();
}
