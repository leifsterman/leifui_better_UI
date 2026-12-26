#!/usr/bin/env node
// LeifUI Synthetische Verschlechterung & Sensibilitätstest (TRAINING-KONZEPT.md, Baustein B).
//   leifui synthese                  (schneller Offline-Selbsttest aller 17 Eingriffe gegen die Regelschicht)
//   leifui synthese --url https://…  (injiziert alle 17 Eingriffe im echten Browser und misst Recall)
//   leifui synthese --sitzung        (nutzt leifui.json → sitzung für lokale Apps ohne Anmeldung)
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { berichtBasis } from "./orte.mjs";
import { browserStarten } from "./browser-start.mjs";
import { EINGRIFFE, sensibilitaetAuswerten, syntheseBericht } from "./synthese-regeln.mjs";
import { bewerten, personasLaden } from "./testpersonen-regeln.mjs";
import { seiteMessen, gestaltungMessen } from "./testpersonen-browser.mjs";
import { farbmarkenMessen } from "./sehen-messen.mjs";
import { formulareMessen, formularVerhalten, netzWaechter } from "./formular-browser.mjs";
import { browserSitzung, sitzungsProfil } from "./browser-sitzung.mjs";

const PROBE_URL = "http://probe.localhost/";
const SAUBERE_BASIS = {
  url: "https://beispiel.local/",
  vw: 390,
  vh: 844,
  ladezeitMs: 600,
  ueberlaufX: false,
  text: "Hallo Welt. Starte deine Aufgabe einfach und schnell. Alles ist klar aufgebaut.",
  schriften: [{ px: 16, zeichen: 300 }],
  kontraste: [{ text: "Hallo", verhaeltnis: 12, gross: false, textFarbe: "#111111", grundFarbe: "#ffffff", schriftPx: 16, gewicht: 400 }],
  hervorhebung: { laut: ["Starten"], bewegt: 0 },
  ziele: [
    { selektor: "button.start", text: "Starten", name: "Starten", x: 20, y: 500, w: 180, h: 48, sichtbar: true },
    { selektor: "a.hilfe", text: "Hilfe", name: "Hilfe", x: 220, y: 500, w: 90, h: 48, sichtbar: true },
  ],
  weissraum: 0.55,
  gestaltung: { knoepfe: [{ stil: "8|48|16|#111|#fff", text: "Starten" }], schatten: [{ x: 4, y: 4, unschaerfe: 0 }], kanten: [20, 20, 20, 20], farben: [{ farbe: "#111111", flaeche: 4000 }, { farbe: "#2563eb", flaeche: 2000 }], schriften: [16, 22], abstaende: [8, 16, 24], eng: 0, dekoAnimationen: 0 },
};

/** Offline-Selbsttest: prüft alle synthetischen Eingriffe direkt gegen bewerten(). */
export async function selbsttest() {
  const { personas } = await personasLaden();
  const persona = personas.find((p) => p.id === "jonas-18") || personas[0];
  const geraet = { id: "handy", breite: 390, hoehe: 844, eingabe: "daumen", einhaendig: true };
  const vorher = bewerten(SAUBERE_BASIS, persona, geraet, { vorbilder: null }).befunde.map((b) => b.art);
  const laeufe = EINGRIFFE.map((e) => {
    const mutiert = e.messungEingriff(SAUBERE_BASIS);
    const gefunden = bewerten(mutiert, persona, geraet, { vorbilder: null }).befunde.map((b) => b.art);
    return { id: e.id, titel: e.titel, erwartet: e.erwarteteBefunde, gefunden, vorher };
  });
  return sensibilitaetAuswerten(laeufe);
}

/** Live-Browser-Sensibilitätstest: injiziert jeden Eingriff auf einer echten Playwright-Seite. */
export async function browserSynthese(page, { schwelle = 0.8 } = {}) {
  const { personas } = await personasLaden();
  const persona = personas.find((p) => p.id === "jonas-18") || personas[0];
  const geraet = { id: "handy", breite: 390, hoehe: 844, eingabe: "daumen", einhaendig: true };
  const messen = async () => {
    const basis = await page.evaluate(seiteMessen);
    const gestaltung = await page.evaluate(gestaltungMessen);
    const formulare = await page.evaluate(formulareMessen), farbmarken = await page.evaluate(farbmarkenMessen);
    return bewerten({ ...basis, gestaltung, formulare, farbmarken }, persona, geraet, { vorbilder: null }).befunde.map((b) => b.art);
  };
  const vorher = await messen();
  const laeufe = [];
  for (const e of EINGRIFFE) {
    if (e.seite) {
      // Verhalten wird auf einer eigenen Probeseite ausgelöst, nie im Formular der geprüften App.
      const oeffnen = async () => {
        const k = await page.context().browser().newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" }), waechter = await netzWaechter(k);
        await k.route(PROBE_URL, (r) => (waechter.an ? r.fallback() : r.fulfill({ contentType: "text/html; charset=utf-8", body: e.seite })));
        const p = await k.newPage(); await p.goto(PROBE_URL);
        return { page: p, waechter, schliessen: () => k.close() };
      };
      const formularVerhaltenErgebnis = await formularVerhalten(oeffnen, PROBE_URL, { hoechstens: 1 });
      const gefunden = bewerten({ ...SAUBERE_BASIS, formulare: { felder: [], gruppen: [] }, formularVerhalten: formularVerhaltenErgebnis }, persona, geraet, { vorbilder: null }).befunde.map((b) => b.art);
      laeufe.push({ id: e.id, titel: e.titel, erwartet: e.erwarteteBefunde, gefunden, vorher: [] });
      continue;
    }
    await page.evaluate(({ css, html }) => {
      const s = document.createElement(css ? "style" : "div");
      s.setAttribute("data-leifui-synthese", "1");
      if (css) s.textContent = css; else { s.innerHTML = html; s.style.cssText = "position:relative;z-index:2147483647;background:#fff;color:#111;padding:24px"; }
      (css ? document.head : document.querySelector("dialog[open]") || document.body).append(s);
    }, { css: e.css || "", html: e.html || "" });
    await page.waitForTimeout(80);
    const gefunden = await messen();
    await page.evaluate(() => document.querySelectorAll("[data-leifui-synthese]").forEach((s) => s.remove()));
    laeufe.push({ id: e.id, titel: e.titel, erwartet: e.erwarteteBefunde, gefunden, vorher });
  }
  return sensibilitaetAuswerten(laeufe, { schwelle });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, std) => { const i = process.argv.indexOf(`--${n}`); return i > 0 && process.argv[i + 1] !== undefined && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : std; };
  const json = process.argv.includes("--json");
  const url = arg("url", null);
  const sitzung = process.argv.includes("--sitzung");
  let aus, quelle = `Offline-Regelprüfung (${EINGRIFFE.length} Eingriffe)`;
  if (url || sitzung) {
    let page, schliessen = async () => {};
    if (sitzung) {
      const prof = await sitzungsProfil();
      if (!prof) { console.error("Kein „sitzung“ in leifui.json."); process.exit(2); }
      const v = await browserSitzung(prof); page = v.page; schliessen = v.schliessen;
      quelle = `Live-Browser Sitzung (${prof.url})`;
    } else {
      const { chromium } = await import("@playwright/test");
      const browser = await browserStarten(chromium);
      page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
      schliessen = () => browser.close();
      await page.goto(url, { waitUntil: "load", timeout: 30000 });
      await page.waitForTimeout(500);
      quelle = `Live-Browser (${url})`;
    }
    try { aus = await browserSynthese(page); }
    finally { await Promise.race([schliessen(), new Promise((r) => setTimeout(r, 4000))]); }
  } else {
    aus = await selbsttest();
  }
  const ausgabe = path.resolve(arg("ausgabe", path.join(berichtBasis(), "synthese")));
  await mkdir(ausgabe, { recursive: true });
  await writeFile(path.join(ausgabe, "sensibilitaet.json"), JSON.stringify(aus, null, 2));
  await writeFile(path.join(ausgabe, "sensibilitaet.md"), syntheseBericht(aus, { quelle }));
  console.log(json ? JSON.stringify(aus, null, 2) : syntheseBericht(aus, { quelle }));
  process.exit(aus.bestanden ? 0 : 1);
}
