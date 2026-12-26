import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { DATEN, PAKET } from "../src/orte.mjs";
import { ausrichtungMessen, hilfslinienZeichnen } from "../src/ausrichtung-messen.mjs";
import { ausrichtungPruefen, linienWaehlen } from "../src/ausrichtung-regeln.mjs";
import { korrekturenProben } from "../src/ausrichtung.mjs";
import { chromium, skip } from "./helfer/browser.mjs";

const beispiel = (n) => readFile(path.join(DATEN, "beispiele", `ausrichtung-${n}.html`), "utf8");
async function mitSeite(html, f, viewport = { width: 390, height: 844 }) {
  const browser = await chromium.launch();
  try { const page = await browser.newPage({ viewport }); await page.setContent(html); return await f(page); } finally { await browser.close(); }
}

test("Ausrichtung im Browser: alle eingebauten Fehler gefunden, jede Korrektur wirkt, Seite bleibt unverändert", { skip, timeout: 60000 }, async () => {
  await mitSeite(await beispiel("fehler"), async (page) => {
    const vorher = await page.content();
    const e = ausrichtungPruefen(await page.evaluate(ausrichtungMessen));
    assert.equal(e.befunde.length, 9, e.befunde.map((b) => `${b.art} ${b.selektor}`).join("\n"));
    await korrekturenProben(page, e);
    assert.deepEqual(e.befunde.filter((b) => !b.geprueft).map((b) => b.selektor), []);
    assert.ok(await page.evaluate(hilfslinienZeichnen, { linien: linienWaehlen(e) }) > 0);
    await page.evaluate(hilfslinienZeichnen, {});
    assert.equal(await page.content(), vorher);
  });
});

test("Ausrichtung im Browser: saubere Seite bleibt ohne Befund (handy, desktop)", { skip, timeout: 60000 }, async () => {
  for (const v of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) await mitSeite(await beispiel("sauber"), async (page) => {
    const e = ausrichtungPruefen(await page.evaluate(ausrichtungMessen));
    assert.deepEqual(e.befunde.map((b) => `${b.art} ${b.selektor}`), []);
    assert.ok(e.inOrdnung.length > 20);
  }, v);
});

test("Studio im Browser: Hilfslinien, Ausrichten und Mitlernen", { skip, timeout: 90000 }, async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "leifui-linien-")), vorher = process.env.LEIFUI_PROJEKT;
  const html = await beispiel("fehler");
  const app = http.createServer((q, r) => { r.writeHead(200, { "content-type": "text/html; charset=utf-8" }); r.end(html); });
  let srv, browser;
  try {
    process.env.LEIFUI_PROJEKT = tmp;
    const { server, TOKEN } = await import("../src/ui.mjs");
    srv = server();
    for (const s of [app, srv]) await new Promise((ok) => s.listen(0, "127.0.0.1", ok));
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }), fehler = [];
    page.on("pageerror", (e) => fehler.push(e.message));
    await page.goto(`http://127.0.0.1:${srv.address().port}/?t=${TOKEN}`);
    await page.click('[data-view="studio"]');
    await page.fill("#studioUrl", `http://localhost:${app.address().port}/termine`);
    await page.click("#studioUrlLaden");
    await page.frameLocator("iframe.st-frame").locator("#pw").waitFor();
    await page.click("#studioLinien");
    await page.getByRole("button", { name: "Alle ausrichten" }).click({ timeout: 15000 });
    await page.getByText("Alles ausgerichtet").waitFor({ timeout: 45000 });
    assert.match(await page.inputValue("#stCssText"), /#pfeil > svg \{/);
    assert.equal(await page.frameLocator("iframe.st-frame").locator("#__leifui_linien__").count(), 1);
    await page.click("#studioLinien");
    await page.frameLocator("iframe.st-frame").locator("#__leifui_linien__").waitFor({ state: "detached" });
    const stand = JSON.parse(await readFile(path.join(tmp, ".leifui", "lernen", "ausrichtung.json"), "utf8"));
    assert.ok(Object.values(stand.stellen).every((s) => s.behoben));
    assert.ok(stand.regeln["symbol-mitte@eingabe"].dafuer >= 1);
    assert.deepEqual(fehler, []);
  } finally {
    await browser?.close();
    for (const s of [app, srv]) { s?.closeAllConnections?.(); s?.close(); }
    if (vorher === undefined) delete process.env.LEIFUI_PROJEKT; else process.env.LEIFUI_PROJEKT = vorher;
    await rm(tmp, { recursive: true, force: true });
  }
});

test("Live-Check: links gesetzte Zeilen-Knöpfe sind nicht „nicht mittig“, wirklich schiefe schon", { skip, timeout: 60000 }, async () => {
  const bruecke = await readFile(path.join(PAKET, "oberflaeche", "studio-bridge.js"), "utf8");
  const html = `<!doctype html><meta charset="utf-8"><body style="font:14px sans-serif">
    <button id="aufklappen" style="display:block;width:600px;height:40px;padding:0 8px;text-align:left">Testschritte</button>
    <button id="menue" style="display:flex;width:600px;height:40px;justify-content:flex-start;align-items:center">Menüpunkt</button>
    <button id="schief" style="width:140px;height:40px;padding:0 34px 0 6px">Senden</button>
    <button id="zeile" style="display:flex;width:600px;height:48px;align-items:center;gap:8px;padding:0 16px"><svg width="20" height="20"><rect width="20" height="20"/></svg> Teilen</button>
    <button id="verteilt" dir="rtl" style="display:flex;width:400px;height:48px;align-items:center;justify-content:space-between;padding:0 16px"><span>Profil</span></button>
    <button id="vergessen" style="display:flex;width:400px;height:48px;align-items:center;padding:0 16px">Jetzt kaufen</button>
    <style>.pfeil::after{content:"";display:inline-block;margin-left:.3em;border-top:.3em solid;border-left:.3em solid transparent;border-right:.3em solid transparent}
      .chevron::before{content:"";display:inline-block;width:20px;height:16px}</style>
    <button id="aufklapp" class="pfeil" style="padding:8px 12px">Thema</button>
    <button id="chevron" class="chevron" style="display:inline-flex;align-items:center;padding:4px 8px">Start</button>
    <style>#rand::after{box-sizing:border-box}</style>
    <button id="rand" class="pfeil" style="display:flex;justify-content:center;align-items:center;box-sizing:border-box;width:72px;height:56px;padding:16px;border:0"><span style="width:24px;height:24px;background:#000"></span></button>
    <button id="bild" style="width:40px;height:40px;overflow:hidden;text-indent:-5000px;background:#000">Suchen</button>
    <a id="kopf" href="#x" style="display:flex;width:300px;align-items:center;padding-bottom:16px;border-bottom:1px solid #999">Titel</a>
    <script src="/b.js"></script>`;
  const srv = http.createServer((q, r) => r.writeHead(200, { "content-type": q.url === "/b.js" ? "text/javascript" : "text/html; charset=utf-8" }).end(q.url === "/b.js" ? bruecke : html));
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${srv.address().port}/`);
    const befunde = await page.evaluate(() => new Promise((ok) => {
      window.addEventListener("message", (e) => { if (e.data?.typ === "leifui:audit-ergebnis") ok(e.data.audit.befunde); });
      window.postMessage({ typ: "leifui:audit" }, location.origin);
    }));
    const mittig = befunde.filter((b) => b.art === "zentrierung").map((b) => b.text);
    assert.ok(mittig.some((t) => t.includes("#schief")), mittig.join("\n"));
    assert.deepEqual(mittig.filter((t) => /#aufklappen|#menue|#zeile|#verteilt|#aufklapp\b|#rand|#chevron|#bild|#kopf/.test(t)), []);
    assert.ok(mittig.some((t) => t.includes("#vergessen")), "ein breiter Knopf mit einzelnem Text ist wohl nicht zentriert worden");
  } finally {
    await browser.close();
    srv.close();
  }
});

test("Ausrichtung im Browser: Messung auch ohne checkVisibility (ältere Browser)", { skip, timeout: 60000 }, async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(`<button>Start</button> <button>Weiter</button> <button style="display:none">weg</button> <button style="visibility:hidden">weg</button>`);
    await page.evaluate(() => { delete Element.prototype.checkVisibility; });
    const m = await page.evaluate(ausrichtungMessen);
    assert.ok(m.bedien.length >= 2 && !JSON.stringify(m).includes("weg"), JSON.stringify(m).slice(0, 300));
  } finally {
    await browser.close();
  }
});

test("Studio-Vorschau: eine App, die auf den Service Worker wartet, bleibt nicht leer", { skip, timeout: 60000 }, async () => {
  const bruecke = await readFile(path.join(PAKET, "oberflaeche", "studio-bridge.js"), "utf8");
  const app = `<!doctype html><meta charset="utf-8"><script src="/b.js"></script><body><script>
    (async () => { await navigator.serviceWorker.register("/sw.js"); const reg = await navigator.serviceWorker.ready;
      const abo = await reg.pushManager.getSubscription(); document.body.textContent = abo === null ? "fertig" : "falsch"; })();
  </script>`;
  const seiten = { "/": `<iframe src="/app"></iframe>`, "/app": app, "/b.js": bruecke, "/sw.js": "" };
  const srv = http.createServer((q, r) => r.writeHead(200, { "content-type": q.url.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8" }).end(seiten[q.url] ?? ""));
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${srv.address().port}/`);
    await page.frameLocator("iframe").getByText("fertig").waitFor({ timeout: 8000 });
  } finally {
    await browser.close();
    srv.close();
  }
});

test("Ausrichtung im Browser: sichtbare Zähler-Badges zählen mit ihrer Fläche", { skip, timeout: 60000 }, async () => {
  const reiter = (name, zahl, polster = "5px 8px") => `<a href="#" style="display:block;padding:${polster};border:1px solid #ccc"><span style="margin-right:8px">${name}</span><span style="display:inline-block;min-width:20px;padding:0 6px;border-radius:24px;background:rgba(175,184,193,.2);text-align:center">${zahl}</span></a>`;
  await mitSeite(`<body style="font:14px sans-serif"><nav style="display:flex;gap:4px">${reiter("All", 2)}${reiter("Passed", 2)}${reiter("Failed", 0)}${reiter("Schief", 9, "5px 11px 5px 5px")}</nav>`, async (page) => {
    const e = ausrichtungPruefen(await page.evaluate(ausrichtungMessen));
    const mitte = e.befunde.filter((b) => b.art === "text-mitte").map((b) => b.selektor);
    assert.equal(mitte.length, 1, mitte.join("\n"));
    assert.match(mitte[0], /nth-of-type\(4\)/);
  }, { width: 1280, height: 800 });
});

test("Ausrichtung im Browser: Tab-Leiste mit Symbol über Text und Material-Felder werden verglichen", { skip, timeout: 60000 }, async () => {
  const tab = (name, extra = "") => `<a style="display:flex;flex-direction:column;align-items:center;width:80px;padding:8px 0;${extra}"><svg width="24" height="24"><circle cx="12" cy="12" r="10"/></svg><span>${name}</span></a>`;
  const feld = (name, extra = "") => `<div style="background:#eee;border-radius:4px;padding:14px 16px;height:28px;margin-top:12px;${extra}"><input aria-label="${name}" style="width:100%;border:0;background:none;height:28px"></div>`;
  await mitSeite(`<nav style="display:flex;align-items:center;justify-content:space-around">${tab("Start")}${tab("Suche")}${tab("Profil", "position:relative;top:4px")}</nav>
    <main><form>${feld("Name")}${feld("E-Mail")}${feld("Ort", "margin-right:6px")}<button type="submit" style="width:100%">Senden</button></form></main>`, async (page) => {
    const e = ausrichtungPruefen(await page.evaluate(ausrichtungMessen));
    assert.ok(e.befunde.some((b) => b.art === "reihe-mitte"), "verschobener Reiter nicht gefunden");
    assert.ok(e.befunde.some((b) => b.art === "feldkante-versetzt"), "schmaleres Material-Feld nicht gefunden");
    structuredClone(e); // nur Daten, keine Knoten: das Studio schickt die Messung per postMessage
    structuredClone(await page.evaluate(ausrichtungMessen));
  });
});

test("Ausrichtung: neben Haken und Fließtext zählt der Innenabstand nicht", { skip, timeout: 60000 }, async () => {
  await mitSeite(`<!doctype html><style>*{box-sizing:border-box}.feld input{width:100%;padding:12px;border:1px solid #bbb}.daten{display:flex;gap:12px}.chip{display:flex;align-items:center;gap:8px;min-width:150px;padding:14px;border:1px solid #bbb;border-radius:12px;background:#fff}</style><body style="margin:16px;font:15px Arial"><div class="feld"><div class="daten"><label class="chip"><input type="radio" name="d"> Samstag, 12.09.</label><label class="chip"><input type="radio" name="d"> Sonntag, 13.09.</label><label class="chip"><input type="radio" name="d"> Beide Tage</label></div></div>`, async (page) => {
    const m = await page.evaluate(ausrichtungMessen);
    const chips = m.flaechen.filter((f) => /chip/.test(f.selektor));
    assert.ok(chips.length && chips.every((f) => f.gemischt), JSON.stringify(chips.map((f) => f.gemischt)));
    // Auch wenn ein gestreckter Haken die Breite ausfüllt, ist das kein Innenabstand.
    const gestreckt = { ...m, flaechen: chips.map((f) => ({ ...f, fuellend: true, abstand: { ...f.abstand, links: 19, rechts: 9 } })) };
    assert.deepEqual(ausrichtungPruefen(gestreckt).befunde.filter((b) => b.art === "polster-ungleich"), []);
  }, { width: 360, height: 780 });
});

// ── Restfläche: Belegt etwas einen Teil des Bereichs, entsteht daneben eine neue Mitte. ──
const DESKTOP = { width: 1280, height: 800 };
const seite = (koerper, css = "") => `<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;font:16px/1.5 Arial,sans-serif}
  .karte{width:400px;padding:16px;border:1px solid #999;border-radius:8px;background:#fff}
  .seite{position:fixed;left:0;top:0;bottom:0;width:240px;padding:16px;background:#222;color:#fff}${css}</style>${koerper}`;
const karte = (id = "karte", stil = "margin:40px auto") => `<section class="karte" id="${id}" style="${stil}"><h2>Titel</h2><p>Ein kurzer Satz.</p></section>`;
const leisteLinks = `<nav class="seite"><a href="#">Start</a></nav>`;
const messen = async (page) => ausrichtungPruefen(await page.evaluate(ausrichtungMessen));
const blockBefunde = (e) => e.befunde.filter((b) => b.art === "block-mitte");
const gegen = (html, f, viewport = DESKTOP) => mitSeite(html, async (page) => f(await messen(page), page), viewport);
const still = (html) => gegen(html, (e) => assert.deepEqual(blockBefunde(e).map((b) => `${b.selektor}: ${b.text}`), [], html));

test("Restfläche: über die ganze Breite zentriert trotz fester Seitenleiste wird gemeldet, eingezeichnet und behoben", { skip, timeout: 60000 }, async () => {
  await gegen(seite(`${leisteLinks}<main>${karte()}</main>`), async (e, page) => {
    const [b] = blockBefunde(e);
    assert.ok(b, "nicht gemeldet");
    assert.equal(b.versatz, -120);
    assert.equal(b.linie, 760, "Mitte der freien Fläche zwischen 240 und 1280");
    assert.match(b.text, /freien Fläche neben nav\.seite/);
    const linien = linienWaehlen(e);
    assert.ok(linien.some((l) => l.art === "beleger" && l.wert === 0 && l.breite === 240), "Beleger nicht eingezeichnet");
    assert.ok(linien.some((l) => l.art === "rest" && l.von === 240 && l.bis === 1280), "freie Fläche nicht eingezeichnet");
    assert.ok(await page.evaluate(hilfslinienZeichnen, { linien }) > 0);
    await page.evaluate(hilfslinienZeichnen, {});
    await korrekturenProben(page, e);
    assert.ok(b.geprueft, "keine Korrektur wirkt");
  });
});

test("Restfläche: knapp neben der neuen Mitte zählt auch bei Leiste als Geschwister, rechts und verschachtelt", { skip, timeout: 60000 }, async () => {
  const reihe = (stil) => seite(`<div style="display:flex;gap:24px;min-height:800px"><aside style="width:240px;background:#eee">Menü</aside><div style="flex:1;display:flex;align-items:flex-start">${karte("karte", stil)}</div></div>`);
  await gegen(reihe("margin:40px auto;position:relative;left:14px"), (e) => assert.equal(blockBefunde(e)[0]?.versatz, 14));
  const direkt = (stil) => seite(`<div style="display:flex;gap:24px;min-height:800px"><aside style="width:240px;background:#eee">Menü</aside>${karte("karte", stil)}</div>`);
  await gegen(direkt("margin:40px auto;height:200px;position:relative;left:14px"), (e) => assert.equal(blockBefunde(e)[0]?.versatz, 14));
  await still(reihe("margin:40px auto"));
  await still(direkt("margin:40px auto;height:200px"));
  await gegen(seite(`<div class="seite" style="left:auto;right:0"><a href="#">Hilfe</a></div>${karte()}`), (e) => assert.equal(blockBefunde(e)[0]?.versatz, 120));
  await gegen(seite(`<div><div>${leisteLinks}</div></div><main><div style="width:400px;margin:0 auto">${karte("karte", "margin:40px 0")}</div></main>`), (e) => assert.equal(blockBefunde(e)[0]?.versatz, -120));
});

test("Restfläche: Karte in eng anliegendem Formular wird nur einmal gemeldet", { skip, timeout: 60000 }, async () => {
  await gegen(seite(`${leisteLinks}<form style="width:400px;margin:0 auto">${karte("karte", "margin:40px 0")}<input aria-label="Name"></form>`), (e) => assert.equal(blockBefunde(e).length, 1, blockBefunde(e).map((b) => b.selektor).join()));
});

test("Restfläche: Gegenproben – richtig in der freien Fläche, deutlich daneben, Karte neben Karte, feste Leisten, Zierfläche", { skip, timeout: 90000 }, async () => {
  await still(seite(`${leisteLinks}<main style="margin-left:240px">${karte()}</main>`));
  await still(seite(`${leisteLinks}<main style="padding-left:240px">${karte()}</main>`));
  await still(seite(`${leisteLinks}<main style="padding-left:240px">${karte("karte", "margin:40px 0 40px 24px")}</main>`));
  await still(seite(`<main style="display:flex;justify-content:center;gap:24px;padding:40px">${karte("a", "")}${karte("b", "")}</main>`));
  await still(seite(`${leisteLinks}<main style="margin-left:240px;display:grid;grid-template-columns:400px 400px;gap:16px;justify-content:center">${karte("a", "")}${karte("b", "")}</main>`));
  await still(seite(`<header style="position:fixed;left:0;right:0;top:0;height:64px;background:#222;color:#fff">Kopf</header>
    <main style="padding-top:64px">${karte()}</main><nav style="position:fixed;left:0;right:0;bottom:0;height:56px;background:#eee"><a href="#">Start</a></nav>
    <button style="position:fixed;right:16px;bottom:72px;width:56px;height:56px">+</button>`));
  // Ein aufgeklapptes Hilfefenster ist keine Seitenleiste.
  await still(seite(`${karte()}<div style="position:fixed;right:16px;bottom:16px;width:340px;height:600px;background:#eee"><a href="#">Chat</a></div>`));
  await still(seite(`<div aria-hidden="true" style="position:absolute;left:0;top:0;width:240px;height:800px;background:#fde"></div>${karte()}`));
});

// Fehlalarme, die auf gut gestalteten Seiten auffielen. Jede Gegenprobe ist der echte Fehler daneben.
const ohne = (html, art) => gegen(html, (e) => assert.deepEqual(e.befunde.filter((b) => b.art === art).map((b) => `${b.selektor}: ${b.text}`), [], html));
const mit = (html, art) => gegen(html, (e) => assert.ok(e.befunde.some((b) => b.art === art), `${art} nicht gemeldet: ${html}`));

test("Fehlalarm: linksbündige Karten-Links mit mehreren Zeilen sollen nicht mittig sein", { skip, timeout: 60000 }, async () => {
  // Rechts etwas mehr Luft als links: die Karte sieht fast mittig aus, ist aber linksbündig gesetzt.
  const link = (inhalt) => seite(`<a href="#" style="display:flex;flex-direction:column;margin:40px;padding:24px 45px 24px 24px;width:max-content;border:1px solid #ccc;color:#000">${inhalt}</a>`);
  await ohne(link(`<b>Funktionen</b><p style="margin:8px 0 0">Ein Satz, der in der Karte über zwei<br>Zeilen läuft.</p>`), "text-mitte");
  await ohne(link(`<b>Schrittweise Freigabe</b><span style="white-space:nowrap">Neue Fassung nach und nach ausrollen</span>`), "text-mitte");
  await mit(seite(`<button style="display:flex;flex-direction:column;align-items:center;width:200px;padding:8px 8px 8px 28px;border:1px solid #ccc"><span>Speichern</span><span>und schließen</span></button>`), "text-mitte");
});

test("Fehlalarm: Knopf mit Inhalt an beiden Enden oder frei stehenden Teilen neben der Schrift", { skip, timeout: 60000 }, async () => {
  await ohne(seite(`<button style="display:grid;grid-template-columns:1fr auto;align-items:center;width:200px;height:36px;padding:1px 4px 1px 12px;border:1px solid #888"><span style="text-align:left">Suche</span><span style="width:26px;height:26px;background:#999"></span></button>`), "text-mitte");
  const teil = `<span style="position:relative;display:inline-block;flex:none;width:56px;height:24px;margin-right:3px"><span style="position:absolute;left:0;top:0;width:24px;height:24px;background:#999"></span></span>`;
  await ohne(seite(`<button style="display:flex;justify-content:center;align-items:center;width:262px;height:40px;padding:0 12px 0 8px;border:1px solid #888">${teil}<span style="width:150px;white-space:nowrap">Fragen oder suchen</span><span style="width:16px;flex:none"></span></button>`), "text-mitte");
  // Ein Punkt in der Ecke nimmt keinen Platz: die schiefe Beschriftung bleibt ein Fehler.
  await mit(seite(`<button style="position:relative;display:flex;justify-content:center;align-items:center;width:160px;height:40px;padding:0 8px 0 28px;border:1px solid #888">Senden<span style="position:absolute;right:2px;top:2px;width:8px;height:8px;background:#e00"></span></button>`), "text-mitte");
});

test("Fehlalarm: Auslassungspunkte sitzen auf der Grundlinie", { skip, timeout: 60000 }, async () => {
  const knopf = (z, stil = "") => seite(`<a href="#" style="display:flex;justify-content:center;align-items:center;width:36px;height:32px;padding:0 12px;border:1px solid #888;${stil}">${z}</a>`);
  await ohne(knopf("…"), "text-mitte");
  await ohne(knopf("…"), "symbol-mitte");
  await mit(knopf("×", "padding-top:10px"), "symbol-mitte");
});

test("Fehlalarm: Symbolschrift wird mit ihrer Glyphe gemessen, nicht wie ein Wort", { skip, timeout: 60000 }, async () => {
  // Ersatzschrift, deren Glyphe (hier Unterstriche) anders sitzt als ein „H“ – wie bei einer Symbolschrift.
  const schrift = `@font-face{font-family:"Beispiel Icons";src:local("Arial"),local("Liberation Sans"),local("DejaVu Sans");size-adjust:35%;ascent-override:20%;descent-override:54%;line-gap-override:0%}
    a{display:flex;justify-content:center;align-items:center;width:56px;height:56px;border:1px solid #888;font:24px "Beispiel Icons"}`;
  await ohne(seite(`<a href="#"><span>___</span></a>`, schrift), "symbol-mitte");
  await ohne(seite(`<a href="#"><span>___</span></a>`, schrift), "text-mitte");
  await mit(seite(`<a href="#" style="padding-top:14px"><span>___</span></a>`, schrift), "symbol-mitte");
});

test("Fehlalarm: Verbindungslinien und Wortmarken in einer Reihe zählen mit ihrem Kasten", { skip, timeout: 60000 }, async () => {
  const svg = (b, h, inhalt) => `<svg width="${b}" height="${h}" viewBox="0 0 ${b} ${h}" style="flex:none">${inhalt}</svg>`;
  const punkt = svg(16, 16, `<circle cx="8" cy="8" r="6"/>`);
  const reihe = (erstes) => seite(`<div style="display:flex;align-items:center;gap:8px;height:40px;margin:40px">${erstes}${punkt}${punkt}<span>Aufgabe</span></div>`);
  const strich = (d) => svg(16, 16, `<path d="${d}" fill="none" stroke="#000"/>`);
  await ohne(reihe(strich("M8 0V6Q8 9 11 9H14")), "reihe-mitte");
  await mit(reihe(strich("M4 2H12M8 2V8")), "reihe-mitte");
  await mit(reihe(svg(16, 16, `<path d="M3 0h10v9H3z"/>`)), "reihe-mitte");
  await ohne(reihe(svg(80, 17, `<path d="M0 6h60v11H0z"/>`)), "reihe-mitte");
  await mit(reihe(svg(20, 17, `<path d="M2 6h16v11H2z"/>`)), "reihe-mitte");
});

test("Fehlalarm: farbige Flächen zählen zur Mitte, nicht nur die Schrift darin", { skip, timeout: 60000 }, async () => {
  const kachel = (text, stil = "") => `<div style="width:160px;height:56px;background:#739;color:#fff;text-align:left;${stil}">${text}</div>`;
  const reihe = (a, b) => seite(`<main style="padding:24px;text-align:center"><h1>Ausrichten</h1><p style="width:200px;margin:0 auto">Zwei Kacheln</p><div style="display:flex;justify-content:center;gap:16px">${a}${b}</div></main>`);
  await ohne(reihe(kachel("ab"), kachel("eine längere Zeile")), "achse-verfehlt");
  await mit(reihe(kachel("ab"), kachel("eine längere Zeile", "margin-right:24px")), "achse-verfehlt");
  const spalten = seite(`<main style="padding:24px 0;text-align:center"><h1>Angebote</h1><p style="width:200px;margin:0 auto">Zwei Spalten</p><section style="display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:0 12px"><div style="background:#eee;height:200px;padding-top:24px"><b>Kurz</b></div><div style="background:#ddd;height:200px;padding-top:24px"><b>Eine deutlich längere Überschrift</b></div></section></main>`);
  await ohne(spalten, "achse-verfehlt");
});
