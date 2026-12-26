import test, { after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { browserSitzung } from "../src/browser-sitzung.mjs";
import { DATEN } from "../src/orte.mjs";
import { formulareMessen, formularVerhalten, netzWaechter } from "../src/formular-browser.mjs";
import { formularPruefen, FORMULAR_ARTEN } from "../src/formular-regeln.mjs";
import { chromium, skip } from "./helfer/browser.mjs";

const browser = chromium ? await chromium.launch() : null;
after(() => browser?.close());

const URL_LOKAL = "http://formular.localhost/";
/** Seite über eine erfundene lokale Adresse laden; `anfragen` zählt, was am Server ankäme. */
function oeffner(html, anfragen = []) {
  return async () => {
    const k = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await k.route("**/*", (r) => { anfragen.push(`${r.request().method()} ${new URL(r.request().url()).pathname}`); return r.fulfill({ contentType: "text/html; charset=utf-8", body: html }); });
    const waechter = await netzWaechter(k), page = await k.newPage();
    await page.goto(URL_LOKAL);
    return { page, waechter, schliessen: () => k.close() };
  };
}
async function pruefe(html) {
  const auf = oeffner(html), s = await auf(), messung = await s.page.evaluate(formulareMessen);
  await s.schliessen();
  return formularPruefen(messung, { verhalten: await formularVerhalten(auf, URL_LOKAL) });
}
const beispiel = (n) => readFile(path.join(DATEN, "beispiele", `formular-${n}.html`), "utf8");

test("Formulare im Browser: alle eingebauten Fehler gefunden, saubere Seite ohne Befund", { skip, timeout: 60000 }, async () => {
  const [fehler, sauber] = await Promise.all([beispiel("fehler").then(pruefe), beispiel("sauber").then(pruefe)]);
  assert.deepEqual(fehler.befunde.map((b) => b.art).sort(), Object.keys(FORMULAR_ARTEN).sort());
  assert.deepEqual(sauber.befunde, []);
  assert.equal(sauber.verworfen.length, 5);
});

test("Ein Hinweis unter dem vorigen Feld beschriftet das nächste Feld nicht", { skip, timeout: 60000 }, async () => {
  const e = await pruefe(`<form><label>E-Mail <input type="email" autocomplete="email"></label><span style="display:block;margin-top:2px">Bestätigungen werden an diese Adresse geschickt.</span><div style="margin-top:16px"><input type="tel" autocomplete="tel" placeholder="Telefon, z. B. +49 170 1234567"></div><button>Speichern</button></form>`);
  assert.deepEqual(e.befunde.map((b) => b.art), ["nur-platzhalter"]);
});

test("Beschriftung: gemeinsames <label> und display:contents zählen als sichtbar", { skip, timeout: 60000 }, async () => {
  const e = await pruefe(`<div><label>Farbe <input type="color"><input placeholder="#rrggbb"></label></div>
    <div><label style="display:contents"><span>Stichwörter</span><input placeholder="physik"></label></div>`);
  assert.deepEqual(e.befunde, []);
  assert.equal(e.felder, 2);
});

test("Netzwächter: weder fetch, sendBeacon noch Formularversand verlassen den Browser", { skip, timeout: 60000 }, async () => {
  const anfragen = [];
  const html = `<form id="f" action="/ziel" method="get"><label>E-Mail <input type="email" name="m"></label><button>Weiter</button></form>
    <script>const f=document.getElementById("f");f.noValidate=true;f.m.oninput=()=>{fetch("/tippen",{method:"POST",body:"x"}).catch(()=>{});navigator.sendBeacon("/beacon","x")}</script>`;
  const r = await formularVerhalten(oeffner(html, anfragen), URL_LOKAL);
  assert.equal(r.formulare.length, 1);
  assert.ok(r.blockiert >= 3, `nur ${r.blockiert} zurückgehalten`);
  assert.deepEqual([...new Set(anfragen)], ["GET /"]);
});

test("Netzwächter gilt auch mit netzSperre aus dem Projektprofil", { skip, timeout: 60000 }, async () => {
  const angekommen = [];
  const server = http.createServer((q, a) => { angekommen.push(`${q.method} ${q.url}`); a.setHeader("content-type", "text/html"); a.end("<p>da</p>"); });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  try {
    let waechter;
    const s = await browserSitzung({ url: `http://127.0.0.1:${server.address().port}/`, netzSperre: true, browser, vorbereiten: async (k) => { waechter = await netzWaechter(k); } });
    waechter.scharf();
    await s.page.evaluate(() => fetch("/speichern", { method: "POST", body: "x" }).catch(() => {}));
    await s.schliessen();
    assert.equal(waechter.blockiert, 1);
    assert.ok(!angekommen.some((x) => x.startsWith("POST")), angekommen.join());
    assert.ok(browser.isConnected(), "der geteilte Browser bleibt offen");
  } finally { server.close(); }
});

test("Gefährliche Formulare und fremde Seiten werden nicht angefasst", { skip, timeout: 60000 }, async () => {
  const html = `<form><label>E-Mail <input type="email"></label><button>Konto löschen</button></form>`;
  assert.deepEqual((await formularVerhalten(oeffner(html), URL_LOKAL)).formulare, []);
  let geoeffnet = 0;
  const r = await formularVerhalten(async () => { geoeffnet++; }, "https://beispiel.de/");
  assert.equal(geoeffnet, 0);
  assert.match(r.grund, /lokal/);
});
