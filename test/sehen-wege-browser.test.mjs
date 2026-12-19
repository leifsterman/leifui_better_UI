import test, { after } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { browserPfad, DATEN } from "../src/orte.mjs";
import { sehenErfassen } from "../src/sehen.mjs";
import { gestaltungMessen, seiteMessen } from "../src/testpersonen-browser.mjs";
import { ueberlaufMessen } from "../src/sehen-messen.mjs";
import { entdeckeLauf, wegeWiederholen } from "../src/entdecken.mjs";
import { speicherEntscheider, wegeLaden, wegSpeichern } from "../src/ki-speicher.mjs";
import { wegAus } from "../src/wege-regeln.mjs";
import { seitenFinden } from "../src/seiten-finden.mjs";
import { personasLaden, personaVollstaendig } from "../src/testpersonen-regeln.mjs";

async function chromiumOderNull() {
  try {
    const { chromium } = await import("@playwright/test");
    const eigen = browserPfad();
    if (eigen) return existsSync(eigen) ? { launch: () => chromium.launch({ executablePath: eigen }) } : null;
    return existsSync(chromium.executablePath()) ? chromium : null;
  } catch { return null; }
}
const chromium = await chromiumOderNull();
const skip = !chromium && "kein Chromium für Playwright installiert";
const browser = chromium ? await chromium.launch() : null;
after(() => browser?.close());
const persona = personaVollstaendig((await personasLaden()).personas[0]);
const beispiel = (n) => readFile(path.join(DATEN, "beispiele", `sehen-${n}.html`), "utf8");
async function mitSeite(html, f) { const p = await browser.newPage({ viewport: { width: 390, height: 844 } }); try { await p.setContent(html); return await f(p); } finally { await p.close(); } }

test("Sehen im Browser: alle eingebauten Fehler, saubere Seite still, Seite danach unverändert", { skip, timeout: 60000 }, async () => {
  const [fehler, sauber] = await Promise.all(["fehler", "sauber"].map(async (n) => mitSeite(await beispiel(n), async (page) => {
    const vorher = await page.content(), e = await sehenErfassen(page);
    assert.equal((await page.content()).replace(/ data-[a-z-]+="[^"]*"| style=""/g, ""), vorher.replace(/ data-[a-z-]+="[^"]*"| style=""/g, ""));
    assert.equal(page.viewportSize().width, 390);
    return e;
  })));
  const arten = fehler.korrekturen.map((k) => `${k.art}${k.ansicht ? `/${k.ansicht}` : ""}`);
  assert.deepEqual(arten, ["kontrast", "farbe-allein", "ueberlauf", "kontrast/dunkel"]);
  assert.match(fehler.korrekturen[0].aenderungen[0].nach, /var\(--text-ruhig\)/);
  assert.ok(fehler.korrekturen[2].aenderungen.every((a) => a.nach.includes("wirkt")));
  assert.deepEqual(sauber.korrekturen, []);
});

test("Überlauf: jede genannte Korrektur beseitigt ihn wirklich", { skip, timeout: 60000 }, async () => {
  const faelle = { bild: `<img alt="" width="900" height="50">`, tabelle: `<table><tr>${"<td>Spaltentext</td>".repeat(12)}</tr></table>`, einzeilig: `<p style="white-space:nowrap">${"Wort ".repeat(40)}</p>`, kasten: `<div><div style="width:100vw;padding:20px">x</div></div>` };
  for (const [name, html] of Object.entries(faelle)) await mitSeite(`<!doctype html><body style="margin:0">${html}`, async (page) => {
    const [s] = await page.evaluate(ueberlaufMessen);
    assert.ok(s?.geprueft, `${name}: ${JSON.stringify(s)}`);
    await page.addStyleTag({ content: s.nach.includes("{") ? s.nach : `${s.selektor}{${s.nach.split(";").map((d) => `${d} !important`).join(";")}}` });
    assert.deepEqual(await page.evaluate(ueberlaufMessen), [], `${name}: ${s.nach}`);
  });
});

test("Moderne Farben: oklch, oklab und color() werden wie ihr rgb gemessen", { skip, timeout: 60000 }, async () => {
  await mitSeite(`<!doctype html><body style="background:color(srgb 1 1 1)"><p style="color:oklch(0.458827 0.0189311 none)">Datum</p><p style="color:color-mix(in oklab,#767676 100%,#000)">Grau</p><button style="background:oklch(0.5 0.2 260);color:#fff">Los</button>`, async (page) => {
    const m = await page.evaluate(seiteMessen), [datum, grau] = m.kontraste;
    assert.ok(datum.verhaeltnis > 6 && datum.verhaeltnis < 9, String(datum.verhaeltnis));
    assert.ok(Math.abs(grau.verhaeltnis - 4.54) < 0.1, String(grau.verhaeltnis));
    const g = await page.evaluate(gestaltungMessen);
    assert.ok(!JSON.stringify(g).includes("NaN"));
  });
});

test("Überlauf am Handy wird gemessen, obwohl Chrome herauszoomt", { skip, timeout: 60000 }, async () => {
  const k = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    const p = await k.newPage();
    await p.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0"><div style="width:600px">breit</div>');
    const m = await p.evaluate(seiteMessen);
    assert.deepEqual([m.vw, m.ueberlauf], [390, 210]);
  } finally { await k.close(); }
});

// Kleine App: „Neu“ öffnet ein Feld, „Sichern“ legt die Notiz an.
const appMit = (sichern = "Sichern") => ({
  id: "demo", name: "Demo", hosts: [],
  oeffnen: (page) => page.setContent(`<!doctype html><body style="font:16px sans-serif;padding:20px"><button id="neu" style="height:48px">Neu</button><div id="b"></div><ul></ul>
    <script>neu.onclick=()=>{b.innerHTML='<p><input aria-label="Titel" style="height:44px"></p><p><button id="s" style="height:48px">${sichern}</button></p>';s.onclick=()=>{document.querySelector("ul").innerHTML="<li>"+document.querySelector("input").value+"</li>"}}</script>`),
  aufgaben: { notiz: { ziel: "Lege die Notiz Milch an", erfolg: async (p) => (await p.locator("li").allInnerTexts()).includes("Milch") } },
});
/** Steht für die KI: findet den Weg über die Namen. */
const gespielt = (namen) => { const f = async ({ elemente }) => { f.gefragt++; const [n, text] = namen[Math.min(f.schritt++, namen.length - 1)]; return { antwort: { gedanke: "", aktion: text ? "eingeben" : "tippe", element: elemente.find((e) => e.name === n)?.nr, ...(text ? { text } : {}) }, kostenUsd: 0.01 }; }; return Object.assign(f, { gefragt: 0, schritt: 0 }); };
const gehen = (entscheider, app = appMit()) => entdeckeLauf({ browser, app, aufgabe: "notiz", persona, entscheider, streuung: false, name: "l1" });
const PLAN = [["Neu"], ["Titel", "Milch"], ["Sichern"]];

test("Wege: merken, ohne KI wiederholen, Bruch melden, heilen; Speicher spart die zweite Frage", { skip, timeout: 90000 }, async () => {
  const ordner = await mkdtemp(path.join(os.tmpdir(), "leifui-wege-"));
  try {
    const ki = gespielt(PLAN), mit = speicherEntscheider(ki, { ordner: path.join(ordner, "ki") });
    const lauf = await gehen(mit);
    assert.ok(lauf.erreicht, lauf.abbruch);
    assert.equal(ki.gefragt, 3);
    const nochmal = await gehen(mit);
    assert.deepEqual([nochmal.erreicht, ki.gefragt, nochmal.ausSpeicher, nochmal.kostenUsd], [true, 3, 3, 0]);
    assert.ok(Math.abs(mit.statistik.gespartUsd - 0.03) < 1e-9);

    const weg = wegAus(lauf, { app: "demo", aufgabe: "notiz" });
    await wegSpeichern(weg, ordner);
    const wege = await wegeLaden(ordner);
    assert.deepEqual(wege, [weg]);
    const o = { browser, wege, persona };
    assert.equal((await wegeWiederholen({ ...o, apps: [appMit()] }))[0].stand, "ok");
    const [gebrochen] = await wegeWiederholen({ ...o, apps: [appMit("Speichern")] });
    assert.deepEqual([gebrochen.stand, gebrochen.bruch.schritt, gebrochen.kostenUsd], ["gebrochen", 3, 0]);
    assert.match(gebrochen.bruch.grund, /Sichern/);
    const [geheilt] = await wegeWiederholen({ ...o, apps: [appMit("Speichern")], entscheider: gespielt([["Speichern"]]) });
    assert.equal(geheilt.stand, "geheilt");
    assert.deepEqual(geheilt.neuerWeg.schritte.map((s) => s.name), ["Neu", "Titel", "Speichern"]);
  } finally { await rm(ordner, { recursive: true, force: true }); }
});

test("Website finden: Links und Sitemap, keine Abmeldung; fremde Seiten werden nicht durchsucht", { skip, timeout: 60000 }, async () => {
  const seiten = { "/": `<a href="/termin/1">a</a><a href="/termin/2">b</a><a href="/logout">c</a><a href="https://fremd.example/">d</a>`, "/termin/1": `<a href="/hilfe#x">e</a>`, "/hilfe": "x", "/nur-sitemap": "y" };
  const besucht = [];
  const server = http.createServer((q, a) => { besucht.push(q.url); if (q.url === "/sitemap.xml") { a.setHeader("content-type", "application/xml"); return a.end("<urlset><url><loc>https://live.example/nur-sitemap</loc></url></urlset>"); } a.setHeader("content-type", "text/html"); a.statusCode = seiten[q.url] ? 200 : 404; a.end(seiten[q.url] || ""); });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const basis = `http://127.0.0.1:${server.address().port}`, kontext = await browser.newContext();
  try {
    const f = await seitenFinden(kontext, [`${basis}/`], { eigen: async () => true });
    assert.deepEqual(f.gewaehlt.map((u) => u.slice(basis.length)).sort(), ["/", "/hilfe", "/nur-sitemap", "/termin/1"]);
    assert.ok(!besucht.includes("/logout"));
    const fremd = await seitenFinden(kontext, [`${basis}/`], { eigen: async () => false });
    assert.deepEqual(fremd.gewaehlt, [`${basis}/`]);
    assert.match(fremd.grund, /gehört nicht zum Projekt/);
  } finally { await kontext.close(); server.close(); }
});
