import test from "node:test";
import assert from "node:assert/strict";
import { AKTIONEN, ENTDECKEN_SCHEMA, antwortPruefen, elementZeilen, entdeckenMd, laufAuswerten, lageWort, schrittAuftrag, streuPunkt, verlaufZeilen, zufall } from "../src/entdecken-regeln.mjs";
import { geraetMm } from "../src/bedienung-regeln.mjs";
import { chromium, skip } from "./helfer/browser.mjs";

const g = geraetMm("handy");
const el = [
  { nr: 1, rolle: "Knopf", name: "Neue Aufgabe", x: 310, y: 760, w: 56, h: 56, eingabe: false },
  { nr: 2, rolle: "Textfeld", name: "Titel", x: 16, y: 100, w: 358, h: 44, eingabe: true, wert: "Mil" },
];

test("Auftrag: Ziel ohne Weg, Persona, nummerierte Elemente mit Lage und mm", () => {
  const { system, prompt } = schrittAuftrag({ persona: { denkweise: "Du bist Jonas, 18." }, ziel: "Eine Aufgabe anlegen", elemente: el, geraet: g, schritt: 2, maxSchritte: 10,
    verlauf: [{ aktion: "tippe", element: 1, name: "Neue Aufgabe", wirkung: "ansicht" }], heute: "Donnerstag, 29. Oktober 2026" });
  assert.match(system, /Du bist Jonas, 18\./);
  assert.match(system, /kennst diese App nicht/);
  assert.match(prompt, /Dein Ziel: Eine Aufgabe anlegen/);
  assert.match(prompt, /Schritt 2 von höchstens 10/);
  assert.match(prompt, /Heute ist Donnerstag, 29\. Oktober 2026\./);
  assert.match(prompt, /1\. tippe auf \[1\] „Neue Aufgabe“ → neue Ansicht/);
  assert.match(prompt, /\[1\] Knopf · „Neue Aufgabe“ · unten rechts \(x 87 %, y 93 %\) · 9 × 9 mm/);
  assert.match(prompt, /\[2\] Textfeld · „Titel“ · Inhalt „Mil“ · oben mittig/);
  assert.equal(lageWort({ x: 180, y: 400, w: 30, h: 30 }, 390, 844), "Mitte");
  assert.equal(elementZeilen([], { breite: 390, hoehe: 844, mmProPx: g.mmProPx }).length, 0);
});

test("Antwort prüfen: nur Elemente aus der Liste, Text nur in Felder", () => {
  assert.deepEqual(AKTIONEN, ENTDECKEN_SCHEMA.properties.aktion.enum);
  assert.equal(antwortPruefen({ aktion: "tippe", element: 1, gedanke: "Plus" }, el).ziel.name, "Neue Aufgabe");
  assert.match(antwortPruefen({ aktion: "tippe", element: 9 }, el).fehler, /gibt es nicht/);
  assert.match(antwortPruefen({ aktion: "eingeben", element: 1, text: "x" }, el).fehler, /kein Eingabefeld/);
  assert.match(antwortPruefen({ aktion: "eingeben", element: 2, text: "" }, el).fehler, /ohne Text/);
  assert.equal(antwortPruefen({ aktion: "eingeben", element: 2, text: "Milch" }, el).text, "Milch");
  assert.match(antwortPruefen({ aktion: "taste", taste: "F5" }, el).fehler, /gibt es nicht/);
  assert.equal(antwortPruefen({ aktion: "wische", richtung: "seitwärts" }, el).richtung, "runter");
  assert.match(antwortPruefen({ aktion: "fliegen" }, el).fehler, /unbekannte/);
  assert.match(antwortPruefen(null, el).fehler, /keine lesbare/);
});

test("Fingerstreuung: reproduzierbar, Standardabweichung wie vorgegeben, im Bildschirm", () => {
  const a = zufall(7), b = zufall(7);
  assert.equal(a(), b());
  const rnd = zufall(42);
  const opt = { sigmaMm: 1.5, mmProPx: g.mmProPx, breite: 390, hoehe: 844 };
  const n = 4000;
  let sx = 0, sxx = 0;
  for (let i = 0; i < n; i++) { const p = streuPunkt({ x: 200, y: 400 }, opt, rnd); const d = (p.x - 200) * g.mmProPx; sx += d; sxx += d * d; }
  const sd = Math.sqrt(sxx / n - (sx / n) ** 2);
  assert.ok(Math.abs(sd - 1.5) < 0.1, `σ ${sd}`);
  assert.ok(Math.abs(sx / n) < 0.1);
  const rand = streuPunkt({ x: 0, y: 843 }, { ...opt, sigmaMm: 30 }, zufall(3));
  assert.ok(rand.x >= 0 && rand.x <= 389 && rand.y >= 0 && rand.y <= 843);
  assert.deepEqual(streuPunkt({ x: 5, y: 6 }, { ...opt, sigmaMm: 0 }), { x: 5, y: 6 });
});

test("Auswertung und Bericht: Erfolg, Fehltaps, Wirkungsgrad gegen den Idealweg", () => {
  const lauf = { erreicht: true, verlauf: [
    { aktion: "tippe", element: 3, name: "Menü", wirkung: "ansicht", gedanke: "Vielleicht im Menü?" },
    { aktion: "tippe", element: 1, name: "Neu", fehltap: true, getroffen: "leere Fläche", wirkung: "keine" },
    { aktion: "tippe", element: 1, name: "Neu", wirkung: "ansicht" },
    { aktion: "eingeben", element: 2, text: "Milch", wirkung: "aenderung" },
  ], kennzahlen: { taps: 4, tasten: 0, scrollBildschirme: 0, klmSekunden: 7.1, daumenwegMm: 120, umgreifen: 1 } };
  const a = laufAuswerten(lauf, { taps: 1, tasten: 1, scrollBildschirme: 0 });
  assert.deepEqual([a.erreicht, a.schritte, a.taps, a.fehltaps, a.ohneWirkung, a.wirkungsgrad], [true, 4, 4, 1, 0, 0.5]);
  const nicht = laufAuswerten({ erreicht: false, abbruch: "aufgegeben", verlauf: [{ aktion: "aufgeben" }] });
  assert.deepEqual([nicht.erreicht, nicht.abbruch, nicht.wirkungsgrad, nicht.schritte], [false, "aufgegeben", null, 0]);
  assert.match(verlaufZeilen(lauf.verlauf)[1], /daneben getroffen \(leere Fläche\)/);
  const md = entdeckenMd([
    { app: { id: "a", name: "App A", eigene: true }, aufgabe: "aufgabe-anlegen", persona: { name: "Jonas" }, wiederholung: 1, verlauf: lauf.verlauf, auswertung: a },
    { app: { id: "b", name: "App B" }, aufgabe: "aufgabe-anlegen", persona: { name: "Jonas" }, wiederholung: 1, verlauf: [{ aktion: "aufgeben", gedanke: "Ich finde nichts." }], auswertung: nicht },
  ], { bedingungen: ["Modell: test"] });
  assert.match(md, /\| \*\*App A\*\* \(eigene\) \| 1\/1 \| 4 \| 4 \| 1 \| 0 \| 0,5 \| 7,1 \|/);
  assert.match(md, /\| App B \| 0\/1 \|/);
  assert.match(md, /App B · Jonas · Lauf 1: nicht erreicht \(aufgegeben\)/);
  assert.match(md, /„Ich finde nichts\.“ → aufgeben/);
  assert.match(md, /„Vielleicht im Menü\?“ → tippe auf \[3\] „Menü“ → neue Ansicht/);
});

// Gegenprobe im Browser mit einem vorgegebenen Entscheider statt KI: Schleife, Fehltap-Erkennung, Erfolg.
const SEITE = `<!doctype html><html lang="de"><meta name="viewport" content="width=device-width"><style>body{margin:0;font:16px sans-serif}
#neu{position:fixed;right:16px;bottom:24px;width:56px;height:56px}#winzig{position:fixed;left:8px;top:8px;width:8px;height:8px;padding:0}
form{display:none;padding:16px}form.offen{display:block}input{width:100%;height:48px}</style>
<button id="winzig" aria-label="Winzig"></button><ul id="liste"></ul><button id="neu" aria-label="Neue Aufgabe">+</button>
<form id="f"><input id="t" aria-label="Titel"></form>
<script>neu.onclick=()=>{f.classList.add("offen");t.focus()};f.onsubmit=(e)=>{e.preventDefault();const li=document.createElement("li");li.textContent=t.value;liste.append(li);f.classList.remove("offen")}</script>`;

test("Gegenprobe im Browser: Testperson findet den Weg, Fehltaps werden erkannt", { skip, timeout: 90000 }, async () => {
  const { entdeckeLauf } = await import("../src/entdecken.mjs");
  const browser = await chromium.launch();
  try {
    const app = { id: "probe", name: "Probe", hosts: [], oeffnen: (page) => page.setContent(SEITE), aufgaben: { "aufgabe-anlegen": { wege: {}, erfolg: async (page) => (await page.locator("#liste li").count()) > 0 } } };
    const namen = (elemente, n) => elemente.find((e) => e.name === n)?.nr;
    // Schritt 1: winziges Ziel (8 px) mit Streuung → daneben; dann Plus, dann Text, dann Enter.
    const plan = [(e) => ({ aktion: "tippe", element: namen(e, "Winzig") }), (e) => ({ aktion: "tippe", element: namen(e, "Neue Aufgabe") }), (e) => ({ aktion: "eingeben", element: namen(e, "Titel"), text: "Milch" }), () => ({ aktion: "taste", taste: "Enter" })];
    const auftraege = [];
    const entscheider = async ({ prompt, elemente }) => { auftraege.push(prompt); const f = plan[auftraege.length - 1]; return { antwort: { gedanke: "", element: null, text: null, taste: null, richtung: null, ...f(elemente) } }; };
    const lauf = await entdeckeLauf({ browser, app, aufgabe: "aufgabe-anlegen", persona: { werte: { fingerUngenauigkeitMm: { wert: 3 } } }, entscheider, netz: "offen", seed: 5 });
    assert.equal(lauf.erreicht, true, JSON.stringify(lauf.verlauf));
    assert.equal(lauf.verlauf.length, 4);
    assert.equal(lauf.verlauf[0].fehltap, true, "8-px-Ziel mit σ 3 mm verfehlt");
    assert.equal(lauf.verlauf[1].wirkung, "ansicht");
    assert.match(auftraege[0], /Dein Ziel: Eine Aufgabe „Milch kaufen“ für heute anlegen/);
    assert.doesNotMatch(auftraege[0], /Titel/, "das Formular ist anfangs zu, das Feld fehlt in der Liste");
    assert.match(auftraege[2], /Textfeld · „Titel“/);
    assert.ok(lauf.kennzahlen.taps >= 3);
    // Aufgeben wird als Abbruch gewertet.
    const gibtAuf = await entdeckeLauf({ browser, app, aufgabe: "aufgabe-anlegen", persona: {}, netz: "offen", streuung: false, entscheider: async () => ({ antwort: { aktion: "aufgeben", gedanke: "zu schwer", element: null, text: null, taste: null, richtung: null } }) });
    assert.deepEqual([gibtAuf.erreicht, gibtAuf.abbruch], [false, "aufgegeben"]);
    // Ungültige Antworten: nach drei in Folge Abbruch.
    const kaputt = await entdeckeLauf({ browser, app, aufgabe: "aufgabe-anlegen", persona: {}, netz: "offen", entscheider: async () => ({ antwort: { aktion: "tippe", element: 99 } }) });
    assert.equal(kaputt.abbruch, "KI-Antworten ungültig");
  } finally { await browser.close(); }
});

// Ein Knopf liegt über dem rechten Teil des Eingabefelds, genau dort, wo der rechte Daumen hinzielen würde.
const VERDECKT = `<body style="margin:0"><textarea id="feld" aria-label="Eintrag" style="position:fixed;left:40px;bottom:20px;width:250px;height:50px"></textarea>
<button id="mikro" aria-label="Mikrofon" style="position:fixed;left:220px;bottom:22px;width:60px;height:46px" onclick="this.dataset.getroffen='1'">M</button>`;

test("Gegenprobe im Browser: verdecktes Ziel wird an der freien Stelle getippt", { skip, timeout: 90000 }, async () => {
  const { bedienRekorder, kontextFuer } = await import("../src/bedienung-browser.mjs");
  const browser = await chromium.launch();
  try {
    const kontext = await browser.newContext(kontextFuer("handy"));
    const page = await kontext.newPage();
    await page.setContent(VERDECKT);
    const r = await bedienRekorder(page, { warteMs: 50 });
    await r.eingeben(page.locator("#feld"), "Milch");
    assert.equal(await page.locator("#feld").inputValue(), "Milch");
    assert.equal(await page.locator("#mikro").getAttribute("data-getroffen"), null);
  } finally { await browser.close(); }
});

test("Gegenprobe im Browser: mit bisFertig endet der Lauf erst, wenn die Testperson es merkt", { skip, timeout: 90000 }, async () => {
  const { entdeckeLauf } = await import("../src/entdecken.mjs");
  const browser = await chromium.launch();
  try {
    const app = { id: "probe", name: "Probe", hosts: [], oeffnen: (page) => page.setContent('<button aria-label="Speichern" onclick="this.dataset.ok=1" style="width:200px;height:60px">Speichern</button>'),
      aufgaben: { speichern: { wege: {}, erfolg: async (page) => (await page.locator("[data-ok]").count()) === 1 } } };
    const tippen = { aktion: "tippe", element: 1, gedanke: "", text: null, taste: null, richtung: null };
    const lauf = (antworten, optionen = {}) => entdeckeLauf({ browser, app, aufgabe: "speichern", persona: {}, netz: "offen", streuung: false,
      entscheider: async () => ({ antwort: antworten.shift() || tippen }), ...optionen });
    const ohne = await lauf([]);
    assert.deepEqual([ohne.erreicht, ohne.verlauf.length, "zielAbSchritt" in ohne], [true, 1, false]);
    const merkt = await lauf([tippen, tippen, { ...tippen, aktion: "fertig", element: null }], { bisFertig: true });
    assert.deepEqual([merkt.erreicht, merkt.verlauf.length, merkt.zielAbSchritt], [true, 3, 1]);
    const merktNie = await lauf([], { bisFertig: true, maxSchritte: 4 });
    assert.deepEqual([merktNie.erreicht, merktNie.abbruch, merktNie.verlauf.length], [true, null, 4]);
  } finally { await browser.close(); }
});

test("Gegenprobe im Browser: wer die App per Zurück verlässt, scheitert, statt den Lauf abstürzen zu lassen", { skip, timeout: 90000 }, async () => {
  const { entdeckeLauf } = await import("../src/entdecken.mjs");
  const browser = await chromium.launch();
  try {
    const app = { id: "probe", name: "Probe", hosts: ["leifui.test"],
      oeffnen: async (page) => {
        await page.route("https://leifui.test/**", (r) => r.fulfill(r.request().url().endsWith(".js")
          ? { contentType: "text/javascript", body: "export const stand = false;" }
          : { contentType: "text/html", body: "<button aria-label='Los'>Los</button>" }));
        await page.goto("https://leifui.test/app");
      },
      // Wie bei echten Apps: Die Prüfung lädt ein Modul der App und kann das nur auf deren Seite.
      aufgaben: { x: { wege: {}, erfolg: (page) => page.evaluate(async () => (await import("/js/store.js")).stand) } } };
    const zurueck = { aktion: "zurueck", element: null, gedanke: "", text: null, taste: null, richtung: null };
    const lauf = await entdeckeLauf({ browser, app, aufgabe: "x", persona: {}, netz: "offen", streuung: false, bisFertig: true, entscheider: async () => ({ antwort: zurueck }) });
    assert.deepEqual([lauf.erreicht, lauf.abbruch, lauf.verlauf.length, lauf.verlauf[0].verlassen], [false, "App verlassen", 1, true]);
  } finally { await browser.close(); }
});
