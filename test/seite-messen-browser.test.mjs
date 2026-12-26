import test, { after } from "node:test";
import assert from "node:assert/strict";
import { seiteMessen, bannerSchliessen, gestaltungMessen, aufgabeSimulieren } from "../src/testpersonen-browser.mjs";
import { momenteMessen } from "../src/testpersonen-momente.mjs";
import { fokusSpruenge, personasLaden } from "../src/testpersonen-regeln.mjs";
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

test("Blickziele: Beschriftungen mit Feld und klickbare Flächen sind etwas zum Tippen", { skip, timeout: 60000 }, async () => {
  const s = await seite(`<label style="display:block"><input type="checkbox"> Newsletter abonnieren</label><div style="cursor:pointer;padding:12px">Projekt öffnen</div><p>Nur Text</p>`);
  const boxen = (await s.p.evaluate(gestaltungMessen)).boxen;
  await s.schliessen();
  const von = (t) => boxen.filter((b) => b.text.startsWith(t)).map((b) => b.interaktiv);
  assert.ok(von("Newsletter").length && von("Newsletter").every(Boolean), JSON.stringify(boxen));
  assert.deepEqual(von("Projekt"), [true]);
  assert.deepEqual(von("Nur Text"), [false]);
});

test("Drücken prüft die Hauptaktion, nicht eine Listenzeile; eine reine Statusleiste stört die Tastatur nicht", { skip, timeout: 90000 }, async () => {
  const zeilen = ["Apfel", "Birne", "Kirsche", "Mango"].map((t) => `<li><button style="display:block;width:100%;height:60px;border:1px solid">${t}</button></li>`).join("");
  const koerper = html(`<ul style="padding:0;list-style:none">${zeilen}</ul><input aria-label="Titel"><button style="background:#06c;color:#fff;border:0;padding:12px 24px">Speichern</button><div style="position:fixed;bottom:0;left:0;right:0;height:48px;background:#eee">Verbunden</div>`);
  const k = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const seiteOeffnen = async () => { const p = await k.newPage(); await p.setContent(koerper); return p; };
  const { momente } = await momenteMessen(await seiteOeffnen(), { seiteOeffnen, handy: true });
  await k.close();
  assert.equal(momente.druck.knopf, "Speichern");
  assert.equal(momente.tastatur?.leisteUeberTastatur, 0, JSON.stringify(momente.tastatur ?? momente.tastaturFehler));
});

test("Tab-Prüfung: Datumsfeld mit Teilfeldern beendet sie nicht, und gezählt werden alle ohne Fokus", { skip, timeout: 90000 }, async () => {
  const koerper = html(`<style>a{outline:none;display:inline-block;padding:14px}</style><p><label>Termin <input type="date"></label></p>${"<p><a href='#x'>Weiter</a></p>".repeat(8)}`);
  const k = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const seiteOeffnen = async () => { const p = await k.newPage(); await p.setContent(koerper); return p; };
  const { momente } = await momenteMessen(await seiteOeffnen(), { seiteOeffnen });
  await k.close();
  assert.equal(momente.fokus.geprueft, 9);
  assert.equal(momente.fokus.ohneAnzahl, 8);
  assert.equal(momente.fokus.gesamt, 9);
});

test("Druck: auch wenn die Seite auf dem Handy seitlich überläuft, wird gemessen", { skip, timeout: 60000 }, async () => {
  const koerper = html(`<meta name="viewport" content="width=device-width, initial-scale=1"><div style="width:560px;height:20px;background:#eee"></div><div style="height:900px"></div><button style="background:#111;color:#fff;border:0;padding:16px 40px">Speichern</button>`);
  const k = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const seiteOeffnen = async () => { const p = await k.newPage(); await p.setContent(koerper); return p; };
  const { momente } = await momenteMessen(await seiteOeffnen(), { seiteOeffnen, handy: true, maus: false });
  await k.close();
  assert.equal(momente.druckFehler, undefined);
  assert.ok(momente.druck.gedrueckt, JSON.stringify(momente.druck));
});

test("Druck: ein namenloser Farbtupfer gilt nicht als Hauptaktion", { skip, timeout: 60000 }, async () => {
  const koerper = html(`<button style="background:#d8b98f;width:56px;height:56px;border:0"></button><div style="height:2000px"></div><button>In den Warenkorb</button>`);
  const k = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const seiteOeffnen = async () => { const p = await k.newPage(); await p.setContent(koerper); return p; };
  const { momente } = await momenteMessen(await seiteOeffnen(), { seiteOeffnen });
  await k.close();
  assert.notEqual(momente.druck?.knopf, "ohne Namen", JSON.stringify(momente.druck));
});

test("Druck: beim Drücken geht nichts an den Server, und gefährliche Knöpfe bleiben unberührt", { skip, timeout: 60000 }, async () => {
  const koerper = html(`<button style="background:#b00;color:#fff;border:0;padding:24px 90px">Abo kündigen</button><p>Text</p>
    <button style="background:#111;color:#fff;border:0;padding:12px 24px" onmousedown="fetch('http://beispiel.invalid/speichern',{method:'POST'})">Merken</button>`);
  const k = await browser.newContext({ viewport: { width: 390, height: 844 } }), posts = [];
  await k.route("http://beispiel.invalid/**", (r) => { posts.push(r.request().method()); return r.fulfill({ status: 200 }); });
  const seiteOeffnen = async () => { const p = await k.newPage(); await p.setContent(koerper); return p; };
  const { momente } = await momenteMessen(await seiteOeffnen(), { seiteOeffnen });
  await k.close();
  assert.equal(momente.druck.knopf, "Merken", JSON.stringify(momente.druck));
  assert.deepEqual(posts, []);
});

test("Druck: auch GET und Socket-Nachrichten bleiben drin, Löschsymbole unberührt", { skip, timeout: 60000 }, async () => {
  const koerper = html(`<script>window.WebSocket=class{send(){console.log('SOCKET-GESENDET')}}</script>
    <button title="Alles löschen" style="background:#b00;border:0;width:300px;height:80px"><svg width="20" height="20"><circle cx="10" cy="10" r="8" fill="#fff"/></svg></button><p>Text</p>
    <button style="background:#111;color:#fff;border:0;padding:12px 24px" onpointerdown="fetch('http://beispiel.invalid/zaehl?aktion=buzz');new WebSocket('ws://beispiel.invalid').send('buzz')">Buzzer</button>`);
  const k = await browser.newContext({ viewport: { width: 390, height: 844 } }), gets = [], sockel = [];
  await k.route("http://beispiel.invalid/**", (r) => { gets.push(r.request().url()); return r.fulfill({ status: 200 }); });
  k.on("console", (m) => { if (m.text() === "SOCKET-GESENDET") sockel.push(1); });
  const seiteOeffnen = async () => { const p = await k.newPage(); await p.setContent(koerper); return p; };
  const { momente } = await momenteMessen(await seiteOeffnen(), { seiteOeffnen });
  await k.close();
  assert.equal(momente.druck.knopf, "Buzzer", JSON.stringify(momente.druck));
  assert.deepEqual(gets, []);
  assert.deepEqual(sockel, []);
});

test("Druck: ein bildschirmbreiter Knopf wird gedrückt, aber nie geklickt", { skip, timeout: 60000 }, async () => {
  const koerper = html(`<p>Text</p><button style="position:fixed;left:0;right:0;bottom:0;height:56px;background:#111;color:#fff;border:0" onclick="console.log('GEKLICKT')">Weiter</button>`);
  const k = await browser.newContext({ viewport: { width: 390, height: 844 } }), klicks = [];
  k.on("console", (m) => { if (m.text() === "GEKLICKT") klicks.push(1); });
  const seiteOeffnen = async () => { const p = await k.newPage(); await p.setContent(koerper); return p; };
  const { momente } = await momenteMessen(await seiteOeffnen(), { seiteOeffnen });
  await k.close();
  assert.equal(momente.druck.knopf, "Weiter", JSON.stringify(momente.druck));
  assert.ok(momente.druck.gedrueckt, JSON.stringify(momente.druck));
  assert.deepEqual(klicks, []);
});

test("Aufgabe: ein Löschknopf wird nicht geklickt, auch wenn nur seine Klasse passt", { skip, timeout: 60000 }, async () => {
  const k = await browser.newContext({ viewport: { width: 390, height: 844 } }), p = await k.newPage();
  const geklickt = [];
  p.on("console", (m) => { if (m.text().startsWith("KLICK")) geklickt.push(m.text()); });
  await k.route("http://aufgabe.localhost/**", (r) => r.fulfill({ contentType: "text/html; charset=utf-8", body: html(`<ul><li>Zahnarzt <button type="button" class="btn termin-delete" onclick="console.log('KLICK-WEG')">×</button></li></ul><a href="#neu">Kalender</a>`) }));
  const { personas } = await personasLaden();
  const r = await aufgabeSimulieren(p, "http://aufgabe.localhost/", "termin eintragen", personas[0], { eingabe: "daumen" });
  await k.close();
  assert.deepEqual(geklickt, [], JSON.stringify(r.schritte));
});

test("Aufgabe: „verbindlich buchen“ und Buchen-Links ohne echtes Ziel werden nicht geklickt", { skip, timeout: 60000 }, async () => {
  const { personas } = await personasLaden();
  for (const knopf of [`<button type="button" onclick="console.log('KLICK')">Termin verbindlich buchen</button>`, `<a href="#" onclick="console.log('KLICK');return false">Termin jetzt buchen</a>`]) {
    const k = await browser.newContext({ viewport: { width: 390, height: 844 } }), p = await k.newPage(), geklickt = [];
    p.on("console", (m) => { if (m.text() === "KLICK") geklickt.push(1); });
    await k.route("http://aufgabe.localhost/**", (r) => r.fulfill({ contentType: "text/html; charset=utf-8", body: html(knopf) }));
    await aufgabeSimulieren(p, "http://aufgabe.localhost/", "termin eintragen", personas[0], { eingabe: "daumen" });
    await k.close();
    assert.deepEqual(geklickt, [], knopf);
  }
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

test("gestaltungMessen erkennt Zeilenlänge, Karte-in-Karte, Bereichsgrößen, Nähe, Slop und Text auf Verlauf", { skip, timeout: 60000 }, async () => {
  const k = await browser.newContext({ viewport: { width: 1280, height: 800 } }), p = await k.newPage();
  const langerAbsatz = "Dies ist ein bewusst sehr langer Absatz mit vielen Wörtern, damit er über mehr als zwei Zeilen auf einem breiten Desktop-Bildschirm läuft und deutlich über achtzig Zeichen pro Zeile erreicht. ".repeat(2);
  await p.setContent(html(`
    <header style="position:fixed;top:0;left:0;right:0;height:160px;background:#fff;z-index:2">Kopf</header>
    <aside style="position:fixed;top:0;left:0;width:400px;height:800px;background:#f4f4f4">Leiste</aside>
    <main style="margin-left:410px;margin-top:170px">
      <p style="width:760px;font-size:16px;line-height:1.4">${langerAbsatz}</p>
      <div class="aussen" style="padding:20px;border:1px solid #999;background:#fff;border-radius:8px;margin-bottom:4px">
        <div class="innen" style="padding:14px;min-height:60px;border:1px solid #bbb;background:#fafafa;border-radius:6px">Innen</div>
      </div>
      <div class="aussen2" style="padding:20px;border:1px solid #999;background:#fff;border-radius:8px;margin-bottom:4px">Zwei</div>
      <div class="aussen3" style="padding:20px;border:1px solid #999;background:#fff;border-radius:8px">Drei</div>
      <div style="width:600px;height:260px;background:linear-gradient(135deg,#7c3aed,#2563eb)">
        <span>Roh auf Verlauf</span>
      </div>
      ${Array.from({ length: 5 }, (_, i) => `<span style="display:inline-block;padding:2px 10px;height:22px;border-radius:999px;background:#eee;transition:all 0.3s ease">Pill ${i}</span>`).join("")}
      <span style="display:inline-block;transition:all 0.3s ease">T6</span>
      <dialog open style="width:920px;height:120px;background:#fff;position:static">Dialog</dialog>
    </main>
  `));
  const g = await p.evaluate(gestaltungMessen);
  await k.close();
  assert.ok(g.zeilenlaengen.length >= 1, JSON.stringify(g.zeilenlaengen));
  assert.ok(g.kartenVerschachtelt.length >= 1, JSON.stringify(g.kartenVerschachtelt));
  assert.ok(g.abstandNaehe.length >= 2, JSON.stringify(g.abstandNaehe));
  assert.ok(g.bereiche.seitenleiste && g.bereiche.seitenleiste.anteil > 28, JSON.stringify(g.bereiche));
  assert.ok(g.bereiche.kopfFest && g.bereiche.kopfFest.anteil > 16, JSON.stringify(g.bereiche));
  assert.ok(g.bereiche.dialoge.some((d) => d.breite > 800), JSON.stringify(g.bereiche));
  assert.ok(g.slopSignale.uebergangAll >= 6 && g.slopSignale.pillen >= 5 && g.slopSignale.dekoVerlauf >= 1, JSON.stringify(g.slopSignale));
  assert.ok(g.hintergrund.textAufBild.some((t) => t.text.includes("Roh auf Verlauf")), JSON.stringify(g.hintergrund));

  const sauber = await seite(`<main style="max-width:340px"><p>Kurzer, ruhiger Text auf sauberer Fläche ohne unnötige Kästen oder Effekte.</p><button style="padding:12px 20px;background:#222;color:#fff;border:0">Starten</button></main>`);
  const gs = await sauber.p.evaluate(gestaltungMessen);
  await sauber.schliessen();
  assert.equal(gs.zeilenlaengen.length, 0);
  assert.equal(gs.kartenVerschachtelt.length, 0);
  assert.equal(gs.abstandNaehe.length, 0);
  assert.equal(gs.slopSignale.uebergangAll, 0);
  assert.equal(gs.slopSignale.dekoVerlauf, 0);
  assert.equal(gs.hintergrund.textAufBild.length, 0);
});
