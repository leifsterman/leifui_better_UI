import test, { after } from "node:test";
import assert from "node:assert/strict";
import { seiteMessen, bannerSchliessen } from "../src/testpersonen-browser.mjs";
import { momenteMessen } from "../src/testpersonen-momente.mjs";
import { fokusSpruenge } from "../src/testpersonen-regeln.mjs";
import { botMarke } from "../src/seite-regeln.mjs";
import { chromium, skip } from "./helfer/browser.mjs";

const browser = chromium ? await chromium.launch() : null;
after(() => browser?.close());

const html = (koerper) => `<!doctype html><meta charset="utf-8"><style>body{font:16px sans-serif;color:#111;background:#fff;margin:16px}</style>${koerper}`;
async function seite(koerper) {
  const k = await browser.newContext({ viewport: { width: 390, height: 844 } }), p = await k.newPage();
  await p.setContent(html(koerper));
  return { p, schliessen: () => k.close() };
}

test("Messung: Zugeklapptes und weggeschobener Text zählen nicht, Links im Satz sind markiert", { skip, timeout: 60000 }, async () => {
  const s = await seite(`
    <details><summary>Mehr</summary><a href="#x" style="display:block;width:40px;height:40px"></a></details>
    <button style="text-indent:-5000px;overflow:hidden;width:56px;height:56px;color:#fff;background:#fff">Suchen</button>
    <p>Lies unsere <a href="#a">Bedingungen</a> vorher.</p>
    <div><h2>Neu</h2><a href="#b">mehr</a></div>
    <nav><a href="#c">Start</a> | <a href="#d">Kontakt</a></nav>`);
  const m = await s.p.evaluate(seiteMessen);
  await s.schliessen();
  assert.deepEqual(m.ziele.map((z) => [z.text, z.imSatz]), [["Mehr", false], ["Suchen", false], ["Bedingungen", true], ["mehr", false], ["Start", false], ["Kontakt", false]]);
  assert.ok(!m.kontraste.some((k) => k.text === "Suchen"), "unsichtbarer Knopftext darf keinen Kontrast liefern");
});

test("Cookie-Hinweis: nur im Hinweis ablehnen, nie „Ablehnen“ in der App", { skip, timeout: 60000 }, async () => {
  const app = await seite(`<ul><li>Antrag 1 <button onclick="this.textContent='abgelehnt'">Ablehnen</button></li></ul><footer><a href="#">Datenschutz</a></footer>`);
  assert.equal(await bannerSchliessen(app.p), false);
  assert.equal(await app.p.locator("button").innerText(), "Ablehnen");
  await app.schliessen();
  // Eine bildschirmfüllende App-Hülle ist kein Cookie-Hinweis, auch wenn sie Cookies erwähnt.
  const huelle = await seite(`<div style="position:fixed;inset:0"><div><p>Einstellungen: Cookie-Richtlinie, Tracking-Nummer anzeigen</p><button>Ablehnen</button></div></div>`);
  assert.equal(await bannerSchliessen(huelle.p), false);
  await huelle.schliessen();
  for (const hinweis of [
    `<div style="position:fixed;bottom:0;left:0;right:0"><p>Wir verwenden Cookies.</p><button onclick="this.parentElement.remove()">Ablehnen</button></div>`,
    `<div class="cookie-banner"><p>Wir nutzen Cookies.</p><button onclick="this.parentElement.remove()">Alle Cookies ablehnen</button></div>`,
    `<div role="dialog"><p>We use tracking.</p><button onclick="this.parentElement.remove()">Reject additional cookies</button></div>`,
  ]) {
    const s = await seite(hinweis);
    assert.equal(await bannerSchliessen(s.p), true, hinweis);
    assert.equal(await s.p.locator("button").count(), 0);
    await s.schliessen();
  }
});

test("Tab-Prüfung: Neubeginn oben ist kein Sprung; Unterstrich, Nachbar-Ring und Textfeld zählen als Fokus", { skip, timeout: 60000 }, async () => {
  const koerper = html(`<style>a,input{outline:none}a{text-decoration:none;display:inline-block;padding:14px}.strich:focus{text-decoration:underline}
    .box input{position:absolute;opacity:0;width:1px;height:1px}.box span{display:inline-block;width:44px;height:44px;border:2px solid}.box input:focus+span{box-shadow:0 0 0 4px #09f}</style>
    <p><a href="#a">Ohne</a></p><p><a class="strich" href="#b">Strich</a></p><p><label class="box"><input type="checkbox"><span></span>Haken</label></p><p><input type="text" aria-label="Name"></p>`);
  const k = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const seiteOeffnen = async () => { const p = await k.newPage(); await p.setContent(koerper); return p; };
  const { momente } = await momenteMessen(await seiteOeffnen(), { seiteOeffnen });
  await k.close();
  assert.equal(momente.fokusFehler, undefined);
  assert.equal(momente.fokus.geprueft, 4);
  assert.deepEqual(momente.fokus.ohneSichtbarenFokus.map((o) => o.name), ["Ohne"]);
  assert.deepEqual(fokusSpruenge(momente.fokus.reihe), []);
});

test("Bot-Schutz: Abfrage-Seite wird erkannt, normale Seite nicht", { skip, timeout: 60000 }, async () => {
  const abfrage = await seite(`<div id="challenge-running">Bitte warten</div><script src="/cdn-cgi/challenge-platform/h/g/orchestrate/chl_page/v1"></script>`);
  const normal = await seite(`<h1>App</h1><script>window.__cf = 1</script>`);
  const quiz = await seite(`<form id="challenge-form"><label>Antwort <input></label></form>`);
  assert.equal(await abfrage.p.evaluate(botMarke), true);
  assert.equal(await normal.p.evaluate(botMarke), false);
  assert.equal(await quiz.p.evaluate(botMarke), false);
  await quiz.schliessen();
  await abfrage.schliessen();
  await normal.schliessen();
});

test("Menü: Hintergrund-Scrollen ist nur bei schwebenden Menüs ein Mangel", { skip, timeout: 90000 }, async () => {
  const menue = (stil) => `<button aria-expanded="false" aria-controls="m" onclick="m.hidden=!m.hidden;this.setAttribute('aria-expanded',String(!m.hidden))">Menü</button>
    <nav id="m" hidden style="${stil}"><a href="#a">Start</a></nav><p style="height:2000px">Inhalt</p>`;
  for (const [stil, erwartet] of [["height:600px;background:#eee", undefined], ["position:fixed;inset:60px 0 0 0;background:#eee", true]]) {
    const k = await browser.newContext({ viewport: { width: 390, height: 844 } }), koerper = html(menue(stil));
    const seiteOeffnen = async () => { const p = await k.newPage(); await p.setContent(koerper); return p; };
    const { momente } = await momenteMessen(await seiteOeffnen(), { seiteOeffnen });
    assert.equal(momente.menue.geoeffnet, true, stil);
    assert.equal(momente.menue.hintergrundScrollt, erwartet, stil);
    await k.close();
  }
});

test("Namen: erzeugter Text und spätere Bild-Alternativen zählen, Symbolschriften nicht", { skip, timeout: 60000 }, async () => {
  const s = await seite(`<style>.fn::before{content:counter(a, lower-alpha)}.icon::before{content:"\\f007"}a{display:inline-block;min-width:20px;min-height:20px}</style>
    <a href="#a" class="logo"><img alt="" src="data:,"><img alt="Startseite" src="data:,"></a><a href="#b" class="fn"></a><a href="#c" class="icon"></a>`);
  const m = await s.p.evaluate(seiteMessen);
  assert.deepEqual(m.ziele.map((z) => Boolean(z.text || z.name)), [true, true, false]);
  await s.schliessen();
});

test("Zielgröße: die anklickbare Beschriftung neben Kästchen zählt, eine entfernte nicht", { skip, timeout: 60000 }, async () => {
  const s = await seite(`<style>input{width:14px;height:14px;margin:0 6px}label{display:inline-block;line-height:28px}</style>
    <p><input id="a" type="checkbox"><label for="a">Gleiche Adresse</label></p><p><label for="b">Oben</label></p><div style="height:80px"></div><p><input id="b" type="radio"></p>`);
  const m = await s.p.evaluate(seiteMessen);
  assert.ok(m.ziele[0].h >= 24 && m.ziele[0].w > 80, JSON.stringify(m.ziele[0]));
  assert.ok(m.ziele[1].h < 24, JSON.stringify(m.ziele[1]));
  await s.schliessen();
});

test("Namen: ein input-Knopf ohne value hat keinen Text, Absenden schon", { skip, timeout: 60000 }, async () => {
  const s = await seite(`<input type="button"><input type="button" value="Los"><input type="submit">`);
  const m = await s.p.evaluate(seiteMessen);
  assert.deepEqual(m.ziele.map((z) => z.text), ["", "Los", "Submit"]);
  await s.schliessen();
});

test("Messung: Seitenzahlen sind keine Satz-Links, versteckte Tooltips kein Name", { skip, timeout: 60000 }, async () => {
  const s = await seite(`<style>.t::after{content:"Hilfe";visibility:hidden}.t{display:inline-block;width:20px;height:20px}</style>
    <div>Seite: <a href="#1">1</a> <a href="#2">2</a></div><p>Noch kein Konto? <a href="#r">Registrieren</a></p><a class="t" href="#h"></a>`);
  const m = await s.p.evaluate(seiteMessen);
  await s.schliessen();
  assert.deepEqual(m.ziele.map((z) => [z.text, z.imSatz]), [["1", false], ["2", false], ["Registrieren", true], ["", false]]);
  assert.equal(m.ziele[3].name, "");
});

test("Cookie-Wand: Schleier über der ganzen Seite wird abgelehnt", { skip, timeout: 60000 }, async () => {
  const kasten = `<p>Wir verwenden Cookies.</p><button onclick="document.getElementById('w').remove()">Ablehnen</button>`;
  for (const wand of [
    `<div id="w" style="position:fixed;inset:0;background:rgba(0,0,0,.5)"><div style="background:#fff;margin:40px">${kasten}</div></div>`,
    `<div id="w" style="position:fixed;inset:0"><div style="position:absolute;inset:0;background:rgb(0 0 0 / 60%)"></div><div style="position:relative;background:#fff;margin:40px">${kasten}</div></div>`,
  ]) {
    const s = await seite(wand);
    assert.equal(await bannerSchliessen(s.p), true, wand);
    assert.equal(await s.p.locator("#w").count(), 0);
    await s.schliessen();
  }
});

test("Fokus: durchsichtige Umrandung, eigene Elemente und weiches Scrollen; Verlauf zählt als Hauptknopf", { skip, timeout: 90000 }, async () => {
  const koerper = html(`<style>html{scroll-behavior:smooth}a,x-knopf{outline:none}a.klar:focus{outline:2px solid transparent}x-knopf{display:inline-block;padding:10px}a.ring{position:relative;display:inline-block}a.ring:focus-visible::after{content:"";position:absolute;inset:-4px;border:3px solid red}</style>
    <a href="#v" style="display:inline-block;padding:20px 60px;background:linear-gradient(#09f,#05a);color:#fff">Jetzt starten</a>
    <p><a href="#m" style="display:inline-block;border:1px solid;padding:8px 24px">Mehr</a></p>
    <p><a class="klar" href="#k">Klar</a></p><p><x-knopf tabindex="0">Eigen</x-knopf></p><p><a class="ring" href="#r">Ring</a></p><div style="height:2000px"></div><a href="#u">Unten</a>`);
  const k = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const seiteOeffnen = async () => { const p = await k.newPage(); await p.setContent(koerper); return p; };
  const { momente } = await momenteMessen(await seiteOeffnen(), { seiteOeffnen });
  await k.close();
  assert.equal(momente.fokusFehler, undefined);
  assert.deepEqual(momente.fokus.ohneSichtbarenFokus.map((o) => o.name), ["Jetzt starten", "Mehr", "Klar", "Eigen", "Unten"]);
  assert.equal(momente.druck.knopf, "Jetzt starten");
});
