import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { DATEN } from "../src/orte.mjs";
import { raumErfassen, raumKontext } from "../src/raum.mjs";
import { PROFILE } from "../src/raum-regeln.mjs";
import { chromium, skip } from "./helfer/browser.mjs";

const beispiel = (n) => readFile(path.join(DATEN, "beispiele", `raum-${n}.html`), "utf8");
// Ein Browser für die ganze Datei: Der Start dauert unter Last länger als die Messung.
let browser = null;
test.after(async () => { await browser?.close(); });
async function mitSeite(html, geraet, f) {
  browser ||= await chromium.launch();
  const kontext = await browser.newContext(raumKontext(geraet));
  try { const page = await kontext.newPage(); await page.setContent(html); return await f(page); } finally { await kontext.close(); }
}
const liste = (e) => e.befunde.map((b) => `${b.art} ${b.selektor}: ${b.text}`).join("\n");

test("Raum im Browser: die saubere Seite hat auf allen vier Geräten keinen Befund", { skip, timeout: 90000 }, async () => {
  const html = await beispiel("sauber");
  for (const geraet of Object.keys(PROFILE)) await mitSeite(html, geraet, async (page) => {
    const { ergebnis } = await raumErfassen(page, { geraet, bild: false });
    assert.equal(ergebnis.befunde.length, 0, `${geraet}\n${liste(ergebnis)}`);
  });
});

test("Raum im Browser: eingebaute Fehler gefunden, Korrekturen geprüft, Seite bleibt unverändert", { skip, timeout: 90000 }, async () => {
  await mitSeite(await beispiel("fehler"), "handy", async (page) => {
    const vorher = await page.content();
    const { ergebnis, png } = await raumErfassen(page, { geraet: "handy" });
    assert.deepEqual([...new Set(ergebnis.befunde.map((b) => b.art))].sort(), ["beschriftung-nah", "gefahr-nah", "gruppe-unklar", "knopf-weit", "leerraum-loch", "rand-eng", "ziel-klein"], liste(ergebnis));
    const geprueft = ergebnis.befunde.filter((b) => b.geprueft).map((b) => b.art);
    for (const art of ["rand-eng", "gefahr-nah", "ziel-klein"]) assert.ok(geprueft.includes(art), `${art} ohne geprüfte Korrektur\n${liste(ergebnis)}`);
    assert.ok(png.length > 1000);
    assert.equal(await page.content(), vorher);
  });
});

test("Raum im Browser: einseitiger Leerraum zählt erst ab Tablet, Flächen füllen mit", { skip, timeout: 90000 }, async () => {
  const seite = (stil) => `<meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0;padding:32px"><div style="${stil}">Kurze Zeile</div></body>`;
  const arten = (html, geraet) => mitSeite(html, geraet, async (page) => (await raumErfassen(page, { geraet, bild: false, proben: false })).ergebnis.befunde.map((b) => b.art));
  assert.deepEqual(await arten(seite(""), "pc"), ["leerraum-einseitig"]);
  assert.deepEqual(await arten(seite("background:#eee;height:300px"), "pc"), []);
  assert.ok(!(await arten(seite(""), "handy")).includes("leerraum-einseitig"));
});

test("Raum im Browser: Riesenknopf ja, Kachel nein; Passwort-Zurücksetzen ist kein Löschen", { skip, timeout: 90000 }, async () => {
  const html = `<meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0;padding:16px;font:16px system-ui">
    <button id="riese" style="display:block;width:200px;height:200px">OK</button>
    <button id="kachel" style="display:block;width:200px;height:200px;margin-top:48px">Mathe<br>Seite 12<br>bis Montag</button>
    <button id="pw" style="height:56px;margin-top:48px">Passwort zurücksetzen</button><button style="height:56px">Zurück</button></body>`;
  await mitSeite(html, "handy", async (page) => {
    const { ergebnis } = await raumErfassen(page, { geraet: "handy", bild: false, proben: false });
    assert.deepEqual(ergebnis.befunde.filter((b) => b.art === "ziel-gross").map((b) => b.selektor), ["#riese"], liste(ergebnis));
    assert.ok(!ergebnis.befunde.some((b) => b.art === "gefahr-nah"), liste(ergebnis));
  });
});

test("Raum im Browser: Links im Satz sind keine Knöpfe, Menüzeilen schon", { skip, timeout: 90000 }, async () => {
  const html = `<meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0;padding:16px;font:16px system-ui">
    <p><a href="#a">↑</a> <span>Wertheimer 1923, <i><a href="#b">Untersuchungen</a></i>, Band 4.</span></p>
    <nav><a href="#c">Start</a> <a href="#d">Hilfe</a></nav></body>`;
  await mitSeite(html, "handy", async (page) => {
    const { ergebnis } = await raumErfassen(page, { geraet: "handy", bild: false, proben: false });
    assert.deepEqual(ergebnis.befunde.filter((b) => b.art === "ziel-klein").map((b) => b.text.match(/„(.*?)“/)[1]), ["Start", "Hilfe"], liste(ergebnis));
  });
});

test("Raum im Browser: Abgeschnittenes zählt nicht, Fingergrößen nur auf Touchgeräten", { skip, timeout: 90000 }, async () => {
  const html = `<meta name="viewport" content="width=device-width, initial-scale=1">
    <body style="margin:0;padding:16px"><div style="overflow-x:auto"><div style="width:900px;background:#eee">Wochenplan</div></div>
    <button style="height:32px;margin-top:40px">Weiter</button></body>`;
  await mitSeite(html, "handy", async (page) => {
    const { ergebnis } = await raumErfassen(page, { geraet: "handy", bild: false, proben: false });
    assert.deepEqual(ergebnis.befunde.map((b) => b.art), ["ziel-klein"], liste(ergebnis));
  });
  await mitSeite(html, "pc", async (page) => {
    const { ergebnis } = await raumErfassen(page, { geraet: "pc", bild: false, proben: false });
    assert.ok(!ergebnis.befunde.some((b) => b.art === "ziel-klein"), liste(ergebnis));
  });
});
