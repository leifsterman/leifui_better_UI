#!/usr/bin/env node
// LeifUI Erkunder – klickt eine App systematisch durch, merkt sich jeden Bildschirm, baut den Wegegraph und meldet Inkonsistenzen.
//   leifui erkunden --url https://…            (Seite im Browser, Handy-Größe)
//   leifui erkunden --android <paket> [--seriell emulator-5554]   (hybride App im Emulator/Handy)
//   Optionen: --max 20 (Bildschirme) --tiefe 3 --klicks 12 (je Bildschirm) --ausgabe <ordner> --gefaehrlich (auch Löschen u. ä.)
// Sicher: tippt nichts ein, klickt keine „Löschen/Kaufen/Senden/Abmelden“-Elemente (ohne --gefaehrlich), bleibt auf der Seite/App.
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { berichtBasis, projektWurzel } from "./orte.mjs";
import { browserStarten } from "./browser-start.mjs";
import { browserSitzung, sitzungsProfil } from "./browser-sitzung.mjs";
import { BESCHRIFTUNGEN, bildschirmAbdruck, graphBauen, inkonsistenzen, istGefaehrlich, erkunderBericht } from "./erkunder-regeln.mjs";
import { ariaBaumFormatieren, zustaendePruefen } from "./aria-regeln.mjs";
import { replayHtml } from "./replay-regeln.mjs";

/** Alle sichtbaren Bedienelemente mit Maßen und Stil lesen und mit data-leifui-id markieren. */
const SCHNAPPSCHUSS = () => {
  const W = innerWidth, H = innerHeight;
  document.querySelectorAll("[data-leifui-id]").forEach((e) => e.removeAttribute("data-leifui-id"));
  const rolleVon = (e) => {
    const t = e.tagName.toLowerCase(), r = e.getAttribute("role") || "";
    if (t === "a") return "link";
    if (t === "button" || r === "button" || (t === "input" && /button|submit/.test(e.type))) return "knopf";
    if (t === "input" || t === "textarea" || t === "select" || r === "textbox") return "eingabe";
    if (/tab|menuitem|switch|checkbox|radio/.test(r)) return "knopf";
    return "knopf";
  };
  const kand = [...document.querySelectorAll("a[href], button, [role=button], [role=tab], [role=menuitem], input, select, textarea, summary, [onclick], [tabindex]:not([tabindex='-1'])")];
  const aus = []; let n = 0;
  for (const e of kand) {
    const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    if (r.width < 4 || r.height < 4 || cs.visibility === "hidden" || cs.display === "none" || cs.opacity === "0" || e.disabled) continue;
    if (r.bottom < 0 || r.top > H * 3) continue;
    const text = (e.getAttribute("aria-label") || e.innerText || e.value || e.title || e.placeholder || "").replace(/\s+/g, " ").trim().slice(0, 60);
    const id = String(n++); e.setAttribute("data-leifui-id", id);
    const grund = cs.backgroundColor, gefuellt = grund && !/rgba\(0, 0, 0, 0\)|transparent/.test(grund);
    aus.push({ id, rolle: rolleVon(e), text, x: Math.round(r.left), y: +((r.top + r.height / 2) / H).toFixed(3), b: Math.round(r.width), h: Math.round(r.height), radius: parseFloat(cs.borderTopLeftRadius) || 0, schrift: parseFloat(cs.fontSize) || 0, gewicht: parseInt(cs.fontWeight, 10) || 400, farbe: cs.color, grund, haupt: gefuellt && e.tagName !== "A" && r.width > W * 0.3, sichtbar: r.top < H && r.bottom > 0, zurueck: /back|zurück|close|schließ/i.test(e.getAttribute("aria-label") || "") , href: e.getAttribute("href") || "" });
  }
  return { url: location.href, titel: document.title || document.querySelector("h1")?.innerText?.slice(0, 60) || "", ueberschriften: [...document.querySelectorAll("h1,h2,h3,h4")].filter((h) => h.getBoundingClientRect().height > 0).slice(0, 8).map((h) => ({ ebene: +h.tagName[1], text: h.innerText.trim().slice(0, 60) })), steuerelemente: aus, text: (document.body?.innerText || "").replace(/\s+/g, " ").trim().slice(0, 600), breite: W, hoehe: H };
};

/**
 * Erkundet eine Seite. `page` ist eine Playwright-Seite (Browser oder Android-WebView).
 * @returns {{ bildschirme, schritte, graph, befunde, abgebrochen }}
 */
export async function erkunden(page, { max = 20, tiefe = 3, klicks = 12, gefaehrlich = false, bilderOrdner = null, wartenMs = 600, protokoll = () => {}, beiBildschirm = null } = {}) {
  const startUrl = page.url();
  const bildschirme = new Map(); const schritte = []; const warteschlange = [];
  const aufnehmen = async (t, weg) => {
    const s = await page.evaluate(SCHNAPPSCHUSS);
    s.abdruck = bildschirmAbdruck(s); s.tiefe = t; s.weg = weg;
    s.aria = ariaBaumFormatieren(s.steuerelemente);
    if (bildschirme.has(s.abdruck)) return { s: bildschirme.get(s.abdruck), neu: false };
    if (bilderOrdner) { s.bild = `bild-${bildschirme.size + 1}.png`; await page.screenshot({ path: path.join(bilderOrdner, s.bild) }).catch(() => { s.bild = null; }); }
    bildschirme.set(s.abdruck, s); if (beiBildschirm) await beiBildschirm(page, s); return { s, neu: true };
  };
  // Unmittelbar vor jedem Klick: alle Beschriftungen prüfen (auch title, alt, Label), nicht nur den angezeigten Text.
  const klicken = async (id) => {
    const ziel = page.locator(`[data-leifui-id="${id}"]`).first();
    if (!gefaehrlich) {
      const texte = await ziel.evaluate(BESCHRIFTUNGEN, null, { timeout: 3000 }).catch(() => []);
      if (!texte.length || texte.some(istGefaehrlich)) return false;
    }
    await ziel.click({ timeout: 3000 }).catch(() => {});
    return true;
  };
  const zurueck = async (ziel, von) => {
    // 1. Escape (Dialoge, Sheets), 2. Browser-Zurück, 3. Seite neu laden. Prüft jeweils, ob wir wieder am Ausgangsbildschirm sind.
    for (const versuch of ["escape", "history", "reload"]) {
      if (versuch === "escape") await page.keyboard.press("Escape").catch(() => {});
      else if (versuch === "history") await page.goBack({ timeout: 4000 }).catch(() => {});
      else { await page.goto(startUrl, { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(wartenMs + 1200); }
      await page.waitForTimeout(wartenMs);
      if (bildschirmAbdruck(await page.evaluate(SCHNAPPSCHUSS)) === ziel) { if (versuch === "escape" && von) bildschirme.get(von).escape = true; return versuch; }
    }
    return null;
  };
  await page.waitForTimeout(wartenMs);
  const erster = await aufnehmen(0, []);
  warteschlange.push(erster.s);
  let abgebrochen = null;
  while (warteschlange.length) {
    const b = warteschlange.shift();
    if (b.tiefe >= tiefe) continue;
    // Zum Bildschirm b gelangen: Weg ab Start abspielen (Klicks nach Text/Index).
    const bereit = async () => {
      await page.goto(startUrl, { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(wartenMs + 1500);
      for (const schritt of b.weg) { const el = await page.evaluate(SCHNAPPSCHUSS); const z = el.steuerelemente.find((s) => s.text === schritt.text && s.rolle === schritt.rolle) || null; if (!z || !(await klicken(z.id))) return false; await page.waitForTimeout(wartenMs); }
      return bildschirmAbdruck(await page.evaluate(SCHNAPPSCHUSS)) === b.abdruck;
    };
    if (b.weg.length && !(await bereit())) { protokoll(`Weg zu „${b.titel || b.url}“ nicht wiederholbar, übersprungen`); continue; }
    const aktuell = await page.evaluate(SCHNAPPSCHUSS);
    const ziele = aktuell.steuerelemente.filter((s) => s.rolle !== "eingabe" && s.text && (gefaehrlich || !istGefaehrlich(s.text)) && !/^(https?:|mailto:|tel:)/.test(s.href) ).slice(0, klicks);
    for (const z of ziele) {
      if (bildschirme.size >= max) { abgebrochen = `Höchstzahl ${max} Bildschirme erreicht`; break; }
      const vorher = bildschirmAbdruck(await page.evaluate(SCHNAPPSCHUSS));
      const el = await page.evaluate(SCHNAPPSCHUSS); const treffer = el.steuerelemente.find((s) => s.text === z.text && s.rolle === z.rolle);
      if (!treffer) continue;
      if (!(await klicken(treffer.id))) continue;
      await page.waitForTimeout(wartenMs);
      const nach = await aufnehmen(b.tiefe + 1, [...b.weg, { text: z.text, rolle: z.rolle }]);
      schritte.push({ von: b.abdruck, aktion: z.text, nach: nach.s.abdruck });
      if (nach.neu) { protokoll(`${"  ".repeat(b.tiefe)}→ ${nach.s.titel || nach.s.url} (nach „${z.text}“)`); warteschlange.push(nach.s); }
      if (nach.s.abdruck !== vorher) await zurueck(b.abdruck, nach.s.abdruck);
    }
    if (abgebrochen) break;
  }
  const liste = [...bildschirme.values()];
  const graph = graphBauen(liste, schritte);
  const zustandBefunde = [];
  const gesehenZ = new Set();
  for (const s of liste) {
    for (const b of zustaendePruefen(s)) {
      const k = `${b.art}|${b.text}`;
      if (!gesehenZ.has(k)) { gesehenZ.add(k); zustandBefunde.push(b); }
    }
  }
  const befunde = [...inkonsistenzen(liste), ...zustandBefunde];
  return { start: startUrl, bildschirme: liste, schritte, graph, befunde, abgebrochen };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, std) => { const i = process.argv.indexOf(`--${n}`); return i > 0 && process.argv[i + 1] !== undefined && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : std; };
  const ausgabe = path.resolve(arg("ausgabe", path.join(berichtBasis(), "erkunder")));
  await mkdir(ausgabe, { recursive: true });
  const optionen = { max: Number(arg("max", 20)), tiefe: Number(arg("tiefe", 3)), klicks: Number(arg("klicks", 12)), gefaehrlich: process.argv.includes("--gefaehrlich"), bilderOrdner: ausgabe, protokoll: (t) => console.log(t) };
  let page, schliessen;
  if (arg("android", null)) {
    const { androidSeite } = await import("./testpersonen-api.mjs");
    const v = await androidSeite({ paket: arg("android"), seriell: arg("seriell", undefined) }).catch((e) => { console.error(`Android: ${e.message}`); process.exit(1); });
    page = v.page; schliessen = v.schliessen; await page.waitForTimeout(2500);
  } else if (process.argv.includes("--sitzung")) {
    const prof = await sitzungsProfil(); if (!prof) { console.error("Kein „sitzung“ in leifui.json."); process.exit(2); }
    const v = await browserSitzung(prof); page = v.page; schliessen = v.schliessen;
  } else {
    const url = arg("url", null); if (!url) { console.error("Aufruf: leifui erkunden --url https://… | --android <paket>"); process.exit(2); }
    const { chromium } = await import("@playwright/test");
    const browser = await browserStarten(chromium);
    const auth = arg("auth", null);
    const authPfad = auth ? path.resolve(projektWurzel(), auth) : null;
    page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, ...(authPfad && existsSync(authPfad) ? { storageState: authPfad } : {}) })).newPage();
    schliessen = () => browser.close(); await page.goto(url, { waitUntil: "load", timeout: 30000 });
  }
  try {
    const e = await erkunden(page, optionen);
    await writeFile(path.join(ausgabe, "erkunder.json"), JSON.stringify(e, null, 2));
    await writeFile(path.join(ausgabe, "erkunder.md"), erkunderBericht(e));
    await writeFile(path.join(ausgabe, "replay.html"), replayHtml(e));
    console.log(`\n${e.bildschirme.length} Bildschirme, ${e.schritte.length} Schritte, ${e.befunde.length} Befunde${e.abgebrochen ? ` (${e.abgebrochen})` : ""}.`);
    for (const b of e.befunde.slice(0, 8)) console.log(`  [${b.schwere}] ${b.text}`);
    console.log(`Bericht: ${path.join(ausgabe, "erkunder.md")}\nReplay:  ${path.join(ausgabe, "replay.html")}`);
  } finally { await Promise.race([schliessen(), new Promise((r) => setTimeout(r, 4000))]); process.exit(0); }
}
