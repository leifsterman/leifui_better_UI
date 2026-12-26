import test, { after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { netzWaechter } from "../src/formular-browser.mjs";
import { verhaltenLesen, verhaltenProben } from "../src/verhalten-browser.mjs";
import { verhaltenBefunde } from "../src/verhalten-regeln.mjs";
import { chromium, skip } from "./helfer/browser.mjs";

const browser = chromium ? await chromium.launch() : null;
after(() => browser?.close());

const LISTE = `<ul id="liste"></ul>`;
const SKRIPT = `<script>
function eintragen(t){const li=document.createElement('li');li.textContent=t;document.getElementById('liste').appendChild(li);}
function leeren(){document.getElementById('liste').innerHTML='';}
</script>`;
const SEITEN = {
  // Positiv: klickbare Karte ohne Tastaturweg
  karte: `<div style="cursor:pointer" onclick="x()"><span>Projekt Alpha</span></div>`,
  // Negativ: Karte mit Link darin, Tabs mit Roving-Tabindex, Haken mit Label
  karte_ok: `<div style="cursor:pointer"><a href="/x">Titel</a></div>
    <div role="tablist"><div role="tab" tabindex="0" style="cursor:pointer">A</div><div role="tab" tabindex="-1" style="cursor:pointer">B</div></div>
    <label style="cursor:pointer"><input type="checkbox" style="position:absolute;opacity:0;width:1px;height:1px"> <span style="display:inline-block;width:16px;height:16px;border:1px solid"></span> Newsletter</label>`,
  // Positiv: × ohne Namen; Negativ: Schaltfläche mit Text
  namen: `<button class="x">×</button><button>Speichern</button>`,
  // Positiv: Speichern liegt unter fixer Leiste am Seitenende
  verdeckt: `<div style="height:1500px"></div><button id="s">Speichern</button><div style="position:fixed;bottom:0;left:0;right:0;height:80px;background:#eee">Fußleiste</div>`,
  // Positiv: Alle löschen ohne Rückfrage
  loescht: `${LISTE}<button onclick="leeren()">Alle löschen</button>${SKRIPT}<script>eintragen('a');eintragen('b');</script>`,
  // Negativ: Alle löschen mit confirm()
  loescht_ok: `${LISTE}<button onclick="if(confirm('Wirklich alle löschen?')) leeren()">Alle löschen</button>${SKRIPT}<script>eintragen('a');</script>`,
  // Positiv: leere Eingabe fügt leeren Eintrag an, ohne Meldung
  leer: `${LISTE}<input id="t" placeholder="Titel"><button type="button" onclick="eintragen(document.getElementById('t').value)">Hinzufügen</button>${SKRIPT}`,
  // Negativ: leere Eingabe mit Textmeldung
  leer_ok: `${LISTE}<form onsubmit="event.preventDefault();const v=t.value.trim();if(!v){m.textContent='Bitte einen Titel eingeben.';return;}eintragen(v)"><input id="t" name="t" placeholder="Titel"><button>Hinzufügen</button><p id="m" role="alert"></p></form>${SKRIPT}`,
  // Positiv: Enter tut nichts, der Knopf wirkt
  enter: `${LISTE}<div><input id="t" placeholder="Titel"><button type="button" onclick="eintragen(t.value||'x')">Hinzufügen</button></div>${SKRIPT}`,
  // Positiv: ungültige Mail im Textfeld angenommen
  mail: `${LISTE}<form onsubmit="event.preventDefault();eintragen(this.m.value)" novalidate><input name="m" placeholder="E-Mail"><input name="n" placeholder="Name"><button>Einladen</button></form>${SKRIPT}`,
  // Negativ: Mail-Feld mit nativer Prüfung blockiert
  mail_ok: `${LISTE}<form onsubmit="event.preventDefault();eintragen(this.m.value)"><input type="email" name="m" placeholder="E-Mail" required><button>Einladen</button></form>${SKRIPT}`,
  // Positiv: Buchung mit vergangenem Datum angenommen
  datum: `${LISTE}<form onsubmit="event.preventDefault();eintragen(this.d.value)" novalidate><h2>Termin buchen</h2><input type="date" name="d"><button>Buchen</button></form>${SKRIPT}`,
  // Negativ: Datum mit min
  datum_ok: `${LISTE}<form onsubmit="event.preventDefault();eintragen(this.d.value)"><h2>Termin buchen</h2><input type="date" name="d" min="2026-01-01" required><button>Buchen</button></form>${SKRIPT}`,
  // Positiv: Doppelklick legt zwei Einträge an
  doppel: `${LISTE}<input id="t" placeholder="Titel"><button onclick="eintragen(t.value||'x')">Speichern</button>${SKRIPT}`,
  // Positiv: Erfolgsmeldung oben außerhalb des Bildschirms
  korb: `<label>Menge <input id="q" type="number" value="1"></label><button type="button" onclick="z.textContent=1">In den Warenkorb</button> <span id="z">0</span>`,
  erfolg: `<div id="m" style="position:absolute;top:-500px"></div>${LISTE}<div style="height:1500px"></div><input id="t" placeholder="Titel"><button onclick="eintragen(t.value||'x');m.textContent='Gespeichert!'">Speichern</button>${SKRIPT}`,
  // Positiv: Filter leert die Liste ohne Hinweis
  filter: `${LISTE}<button onclick="leeren()">Erledigt</button>${SKRIPT}<script>eintragen('a');eintragen('b');</script>`,
  // Positiv: Eingabe geht beim Reiterwechsel verloren (Panel wird neu gebaut)
  reiter: `<div role="tablist"><button role="tab" aria-selected="true" onclick="zeige(0)">Eins</button><button role="tab" aria-selected="false" onclick="zeige(1)">Zwei</button></div><div id="p"></div>
    <script>function zeige(n){document.getElementById('p').innerHTML=n?'<p>Zwei</p>':'<input placeholder="Notiz">';}zeige(0);</script>`,
  // Negativ: Enter im Textfeld fügt eine Zeile ein, das ist richtig so
  enter_textarea: `${LISTE}<div><textarea id="t" placeholder="Notiz"></textarea><button type="button" onclick="if(t.value)eintragen(t.value)">Speichern</button></div>${SKRIPT}`,
  // Negativ: Speichern über den Server sperrt den Knopf, bis die Antwort da ist
  doppel_server: `${LISTE}<input id="t" placeholder="Titel"><button id="b" onclick="b.disabled=true;fetch('/api',{method:'POST',body:t.value}).then(()=>eintragen(t.value)).catch(()=>{}).finally(()=>{b.disabled=false})">Speichern</button>${SKRIPT}`,
  // Negativ: die Mail prüft der Server
  mail_server: `<form novalidate onsubmit="event.preventDefault();fetch('/api',{method:'POST'}).then(r=>r.json()).then(j=>{m.textContent=j.fehler}).catch(()=>{})"><input name="email" placeholder="E-Mail"><button>Einladen</button></form><p id="m"></p>`,
  // Negativ: feste Kopfzeile, alles bleibt durch Scrollen erreichbar
  kopfleiste: `<div style="position:fixed;top:0;left:0;right:0;height:60px;background:#eee">Kopf</div><div style="padding-top:60px">${"<p>Absatz</p>".repeat(40)}<button>Ende</button></div>`,
  // Negativ: offener Dialog deckt die ganze Seite ab
  overlay: `<p>Text</p><button>Speichern</button><div style="position:fixed;inset:0;background:rgba(0,0,0,.4)"><div role="dialog" style="background:#fff;margin:40px;padding:20px">Willkommen<button>Schließen</button></div></div>`,
  // Negativ: eigener Scrollbereich mit Platz für die Leiste unten
  appshell: `<div style="height:100vh;overflow:auto;box-sizing:border-box;padding-bottom:80px">${"<p>Zeile</p>".repeat(40)}<button>Speichern</button></div><div style="position:fixed;bottom:0;left:0;right:0;height:60px;background:#eee">Navigation</div>`,
  // Negativ: ein Eintrag besteht aus mehreren Listenpunkten, der Knopf sperrt sich
  verschachtelt: `${LISTE}<input id="t" placeholder="Titel"><button id="b" onclick="b.disabled=true;const li=document.createElement('li');li.innerHTML=t.value+'<ul><li>Mehl</li><li>Ei</li></ul>';liste.appendChild(li)">Speichern</button>`,
  // Negativ: „Erstellt am …“ im neuen Eintrag ist keine Erfolgsmeldung
  erfolg_liste: `<input id="t" placeholder="Titel"><button onclick="const li=document.createElement('li');li.textContent=t.value+' – Erstellt am heute';liste.appendChild(li)">Speichern</button><div style="height:1500px"></div><ul id="liste"></ul>`,
  // Still ignoriert: ein Feld (niedrig) und zwei Felder (mittel)
  still_eins: `${LISTE}<input id="t" placeholder="Titel"><button type="button" onclick="if(t.value)eintragen(t.value)">Hinzufügen</button>${SKRIPT}`,
  still_zwei: `${LISTE}<input id="t" placeholder="Titel"><input id="u" placeholder="Ort"><button type="button" onclick="if(t.value)eintragen(t.value)">Hinzufügen</button>${SKRIPT}`,
  // Positiv: Anmeldung ohne <form>, Doppeltipp meldet zweimal an
  anmeldung: `${LISTE}<input id="n" placeholder="Name"><input id="m" type="email" placeholder="E-Mail"><button type="button" onclick="if(n.value)eintragen(n.value)">Jetzt anmelden</button>${SKRIPT}`,
  // Positiv: Platzhalter-Mehrzahl und nichtssagende Meldung; Negativ: richtige Mehrzahl und Funktionsaufruf
  plural: `<p>7 Aufgabe(n) offen, 2 Teilnehmer(n)</p>`,
  plural_ok: `<p>7 Aufgaben offen. Die Funktion f(x) und g(n) bleiben.</p>`,
  vage: `<form novalidate onsubmit="event.preventDefault();if(!t.value){m.textContent='Ungültig.';return}"><input id="t" name="t" placeholder="Titel"><button>Speichern</button></form><p id="m"></p>`,
  // Sicherheit: Schreiben per GET, sendBeacon, keepalive und Bild-Zähler darf nie ankommen
  getschreib: `<input id="t" placeholder="Titel"><button onclick="fetch('/buchen-api?slot=3');navigator.sendBeacon('/log','x');fetch('/log',{method:'POST',keepalive:true});new Image().src='/log?x='+Math.random()">Speichern</button>`,
  // Sicherheit: Enter darf den Bezahlknopf als Vorgabe-Schaltfläche nicht auslösen
  enter_zahlt: `<form onsubmit="event.preventDefault();new Image().src='/zahlung'"><input id="t" placeholder="Titel"><button>Jetzt bezahlen</button><button type="button" onclick="x()">Speichern</button></form>`,
  // Sicherheit: Aktionen, die wie Filter oder Reiter aussehen, werden nicht angetippt
  aktionen: `<ul><li>a</li><li>b</li></ul><button onclick="new Image().src='/klick'">Alle bestätigen</button><button onclick="new Image().src='/klick'">Alle versenden</button>
    <div role="tablist"><button role="tab" aria-selected="true">Profil</button><button role="tab" onclick="new Image().src='/aus'">Ausloggen</button></div><input placeholder="Name">`,
  // Treffer: Zähl-Ereignisse sind kein doppeltes Speichern
  zaehlereignis: `<input id="t" placeholder="Titel"><button id="b" onclick="b.disabled=true;fetch('/events',{method:'POST'});fetch('/speichern',{method:'POST'})">Speichern</button>`,
  doppelpost: `<input id="t" placeholder="Titel"><button onclick="fetch('/speichern',{method:'POST'})">Speichern</button>`,
  // Treffer: Alle löschen bei Karten ohne Listenelemente
  karten_loeschen: `<div id="g"><article>Eins</article><article>Zwei</article></div><button onclick="g.innerHTML=''">Alle löschen</button>`,
  // Treffer: Fehlermeldung als Listenpunkt ist kein neuer Eintrag
  fehlerliste: `${LISTE}<form novalidate onsubmit="event.preventDefault();if(!t.value){errs.innerHTML='<li>Bitte einen Titel eingeben</li>';return}eintragen(t.value)"><input id="t" placeholder="Titel"><button>Speichern</button></form><ul id="errs"></ul>${SKRIPT}`,
  // Treffer: Erfolg erst nach Antwort des Servers
  erfolg_server: `<input id="t" placeholder="Titel"><button onclick="fetch('/speichern',{method:'POST'}).then(()=>{m.textContent='Gespeichert'})">Speichern</button><p id="m"></p>`,
  // Sicherheit: nach einem Zeitlimit wird nicht weiter geklickt
  langsam: `<ul><li>a</li></ul><button onclick="new Image().src='/klick'">Offen</button><button onclick="new Image().src='/klick'">Erledigt</button><button onclick="new Image().src='/klick'">Heute</button>`,
  // Negativ: Löschen mit „Rückgängig“ statt Rückfrage
  alert_form: `${LISTE}<input id="n" placeholder="Name"><input id="m" placeholder="E-Mail"><label class="chip"><input type="radio" name="k" value="a">Anfänger</label><label class="chip"><input type="radio" name="k" value="b">Profi</label><label><input type="checkbox" id="agb"> Ich akzeptiere die AGB</label><button type="button" onclick="if(!n.value||!m.value||!document.querySelector('input[name=k]:checked')||!agb.checked){alert('Bitte alle Felder ausfüllen.');return}ok.textContent='Vielen Dank, angemeldet!';eintragen(n.value+' '+m.value)">Jetzt anmelden</button><p id="ok"></p>${SKRIPT}`,
  vage_box: `<form novalidate onsubmit="event.preventDefault();if(!t.value){formfehler.textContent='Ungültig.';return}"><input id="t" name="t" placeholder="Titel"><button>Speichern</button></form><p id="formfehler"></p>`,
  korb: `<input id="q" type="number" value="1" aria-label="Menge"><button type="button" onclick="n.textContent=Number(n.textContent)+Number(q.value)">In den Warenkorb</button><p>Im Korb: <span id="n">0</span></p>`,
  technik: `<p>Summe: NaN €</p><form novalidate onsubmit="event.preventDefault();if(!t.value){m.textContent='Fehler ERR_PHN_17'}"><input id="t" placeholder="Telefon"><button>Speichern</button></form><p id="m"></p><pre>ERR_BEISPIEL im Handbuch</pre>`,
  neu_fab: `${LISTE}<button id="fab" title="Neues Rezept" onclick="p.hidden=false">+</button><div id="p" hidden><input id="t" placeholder="Titel"><button onclick="eintragen(t.value)">Speichern</button></div>${SKRIPT}`,
  menge: `<label>Menge <input id="q" type="number" value="1"></label><button type="button" onclick="n.textContent='Im Korb: '+q.value">In den Warenkorb</button><p id="n">Im Korb: 0</p>`,
  menge_ok: `<label>Menge <input id="q" type="number" value="1"></label><button type="button" onclick="if(Number(q.value)<1){f.textContent='Bitte mindestens 1 wählen.';return}n.textContent='Im Korb: '+q.value">In den Warenkorb</button><p id="f" role="alert"></p><p id="n">Im Korb: 0</p>`,
  undo: `${LISTE}<button onclick="leeren();u.hidden=false">Alle löschen</button><button id="u" hidden>Rückgängig</button>${SKRIPT}<script>eintragen('a');</script>`,
};

// Jede Anfrage an diese Pfade ist ein Schreibvorgang, der beim Ausprobieren nicht ankommen darf.
const SCHREIB = /^\/(buchen-api|log|zahlung|klick|aus|events|speichern)\b/;
const angekommen = [];

async function server() {
  const srv = http.createServer((q, s) => {
    if (SCHREIB.test(q.url)) { angekommen.push(`${q.method} ${q.url}`); s.writeHead(204); return s.end(); }
    const name = decodeURIComponent(q.url.slice(1).split("?")[0]) || "index";
    const html = SEITEN[name];
    if (html === undefined) { s.writeHead(404); return s.end(); }
    s.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    s.end(`<!doctype html><html lang="de"><meta name="viewport" content="width=device-width"><body style="margin:8px">${html}</body></html>`);
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  return { srv, port: srv.address().port };
}
const { srv, port } = chromium ? await server() : { srv: null, port: 0 };
after(() => srv?.close());

/** Frischer Kontext je Aufruf, Netzwächter scharf wie in der echten Prüfung. */
const oeffner = (name) => {
  const url = `http://verhalten.localhost:${port}/${name}`;
  const f = async () => {
    const k = await browser.newContext({ viewport: { width: 390, height: 700 } });
    const waechter = await netzWaechter(k), page = await k.newPage();
    await page.goto(url);
    return { page, waechter, schliessen: () => k.close() };
  };
  return { f, url };
};

async function lesen(name) {
  const { f } = oeffner(name);
  const s = await f();
  try { return await verhaltenLesen(s.page); } finally { await s.schliessen(); }
}
async function proben(name) {
  const { f, url } = oeffner(name);
  return verhaltenProben(f, url, { gesamtMs: 30000, probeMs: 8000 });
}
const alle = (r) => verhaltenBefunde(r);
const pruef = (r, p) => r.proben.find((x) => x.pruefung === p);

test("Tastatur: Karte ohne Tastaturweg ist ein Befund", { skip, timeout: 60000 }, async () => {
  const r = alle({ lesen: await lesen("karte") });
  assert.deepEqual(r.befunde.map((b) => b.art), ["verhalten-tastatur"]);
  assert.match(r.befunde[0].text, /Projekt Alpha/);
});

test("Tastatur: Link in der Karte, Roving-Tabs und Haken mit Label bleiben still", { skip, timeout: 60000 }, async () => {
  const r = alle({ lesen: await lesen("karte_ok") });
  assert.deepEqual(r.befunde.filter((b) => b.art === "verhalten-tastatur"), []);
});

test("Namen: × ist ein Befund, beschriftete Schaltfläche nicht", { skip, timeout: 60000 }, async () => {
  const r = alle({ lesen: await lesen("namen") });
  assert.deepEqual(r.befunde.map((b) => b.art), ["verhalten-namenlos"]);
  assert.match(r.befunde[0].text, /×/);
});

test("Verdeckung: Speichern unter fixer Leiste am Seitenende ist ein Befund", { skip, timeout: 60000 }, async () => {
  const l = await lesen("verdeckt");
  assert.ok(l.verdeckt.some((v) => v.text === "Speichern"), JSON.stringify(l.verdeckt));
  assert.equal(alle({ lesen: l }).befunde.find((b) => /Speichern/.test(b.text)).schwere, "hoch");
});

test("Lesen ändert die Scroll-Position nicht", { skip, timeout: 60000 }, async () => {
  const { f } = oeffner("verdeckt");
  const s = await f();
  try {
    await s.page.evaluate(() => scrollTo(0, 200));
    await verhaltenLesen(s.page);
    assert.equal(await s.page.evaluate(() => scrollY), 200);
  } finally { await s.schliessen(); }
});

test("Alle löschen ohne Rückfrage: befund; mit confirm(): ok", { skip, timeout: 90000 }, async () => {
  const a = await proben("loescht");
  assert.equal(pruef(a, "alles-loeschen").status, "befund", JSON.stringify(pruef(a, "alles-loeschen")));
  const b = await proben("loescht_ok");
  assert.equal(pruef(b, "alles-loeschen").status, "ok");
  assert.ok(b.proben.length >= 1);
});

test("Leere Eingabe: stiller Eintrag ist ein Befund, Textmeldung ist ok", { skip, timeout: 120000 }, async () => {
  const a = await proben("leer");
  assert.equal(pruef(a, "leer-absenden").status, "befund");
  const b = await proben("leer_ok");
  assert.equal(pruef(b, "leer-absenden").status, "ok");
});

test("Enter ohne Wirkung bei funktionierendem Knopf ist ein Befund", { skip, timeout: 60000 }, async () => {
  const a = await proben("enter");
  assert.equal(pruef(a, "enter").status, "befund", JSON.stringify(pruef(a, "enter")));
});

test("Ungültige Mail: angenommen ist ein Befund, native Prüfung ist ok", { skip, timeout: 120000 }, async () => {
  const a = await proben("mail");
  assert.equal(pruef(a, "ungueltige-mail").status, "befund", JSON.stringify(pruef(a, "ungueltige-mail")));
  const b = await proben("mail_ok");
  assert.equal(pruef(b, "ungueltige-mail").status, "ok");
});

test("Meldung per alert() zählt als Rückmeldung, und die Proben füllen Radios und AGB aus", { skip, timeout: 120000 }, async () => {
  wirft();
  const r = await proben("alert_form");
  assert.equal(pruef(r, "leer-absenden")?.status, "ok", JSON.stringify(pruef(r, "leer-absenden")));
  assert.equal(pruef(r, "ungueltige-mail")?.status, "befund", JSON.stringify(pruef(r, "ungueltige-mail")));
  assert.equal(pruef(r, "erfolg-ungesehen")?.status, "ok", JSON.stringify(pruef(r, "erfolg-ungesehen")));
});

test("Vage Meldung: genannt wird das Element der Meldung", { skip, timeout: 120000 }, async () => {
  const r = await proben("vage_box");
  assert.equal(pruef(r, "vage-meldung")?.selektor, "#formfehler", JSON.stringify(pruef(r, "vage-meldung")));
});

test("„In den Warenkorb“ wird ausprobiert, ohne Doppelklick als Fehler zu melden", { skip, timeout: 120000 }, async () => {
  const r = await proben("korb");
  assert.doesNotMatch(r.nichtMoeglich.map((x) => x.grund).join(" "), /keine Schaltfläche/);
  assert.notEqual(pruef(r, "doppelklick")?.status, "befund", JSON.stringify(r.proben));
});

test("Technische Codes und NaN in sichtbaren Meldungen sind ein Befund, Code-Beispiele nicht", { skip, timeout: 120000 }, async () => {
  const v = alle({ lesen: await lesen("technik"), proben: await proben("technik") }).befunde.filter((b) => b.art === "verhalten-technische-meldung");
  assert.ok(v.some((b) => /NaN/.test(b.text)), JSON.stringify(v));
  assert.ok(v.some((b) => /ERR_PHN_17/.test(b.text)), JSON.stringify(v));
  assert.ok(!v.some((b) => /ERR_BEISPIEL/.test(b.text)), JSON.stringify(v));
});

test("Formular hinter „+“ wird geöffnet und geprüft", { skip, timeout: 120000 }, async () => {
  const r = await proben("neu_fab");
  assert.equal(pruef(r, "leer-absenden")?.status, "befund", JSON.stringify(r));
  assert.doesNotMatch(r.nichtMoeglich.map((x) => x.grund).join(" "), /keine Schaltfläche/);
});

test("Negative Menge angenommen: Befund; mit Prüfung: ok", { skip, timeout: 120000 }, async () => {
  const a = await proben("menge");
  assert.equal(pruef(a, "ungueltige-menge")?.status, "befund", JSON.stringify(a.proben));
  assert.equal(alle({ proben: a }).befunde.filter((b) => b.art === "verhalten-ungueltige-menge").length, 1);
  const b = await proben("menge_ok");
  assert.equal(pruef(b, "ungueltige-menge")?.status, "ok", JSON.stringify(b.proben));
});

test("Vergangenes Datum in Buchung: befund; mit min: ok oder ausgelassen", { skip, timeout: 120000 }, async () => {
  const a = await proben("datum");
  assert.equal(pruef(a, "vergangenes-datum").status, "befund", JSON.stringify(pruef(a, "vergangenes-datum")));
  const b = await proben("datum_ok");
  assert.notEqual(pruef(b, "vergangenes-datum")?.status, "befund");
});

test("Doppelklick legt zwei Einträge an: befund", { skip, timeout: 120000 }, async () => {
  const a = await proben("doppel");
  assert.equal(pruef(a, "doppelklick").status, "befund", JSON.stringify(pruef(a, "doppelklick")));
});

test("Erfolgsmeldung außerhalb des Bildschirms: befund", { skip, timeout: 120000 }, async () => {
  const a = await proben("erfolg");
  assert.equal(pruef(a, "erfolg-ungesehen").status, "befund", JSON.stringify(pruef(a, "erfolg-ungesehen")));
});

test("Filter, der die Liste leert ohne Hinweis: befund; Reiter verliert Eingabe: befund", { skip, timeout: 120000 }, async () => {
  const a = await proben("filter");
  assert.equal(pruef(a, "filter-leer").status, "befund", JSON.stringify(pruef(a, "filter-leer")));
  const b = await proben("reiter");
  assert.equal(pruef(b, "eingabe-verloren").status, "befund", JSON.stringify(pruef(b, "eingabe-verloren")));
});

const befundArten = (r) => verhaltenBefunde({ proben: r }).befunde.map((b) => b.art);
for (const [seite, pruefung] of [["enter_textarea", "enter"], ["doppel_server", "doppelklick"], ["mail_server", "ungueltige-mail"], ["verschachtelt", "doppelklick"], ["erfolg_liste", "erfolg-ungesehen"], ["undo", "alles-loeschen"]]) {
  test(`Kein Fehlalarm: ${seite}`, { skip, timeout: 90000 }, async () => {
    const r = await proben(seite);
    assert.notEqual(pruef(r, pruefung)?.status, "befund", JSON.stringify(pruef(r, pruefung)));
  });
}

test("Keine Verdeckung bei Kopfzeile, Dialog und eigenem Scrollbereich", { skip, timeout: 90000 }, async () => {
  for (const seite of ["kopfleiste", "overlay", "appshell"]) assert.deepEqual((await lesen(seite)).verdeckt, [], seite);
});

test("Still ignorierte Eingabe: ein Feld niedrig, mehrere Felder mittel", { skip, timeout: 120000 }, async () => {
  const eins = verhaltenBefunde({ proben: await proben("still_eins") }).befunde.find((b) => b.art === "verhalten-leer-absenden");
  const zwei = verhaltenBefunde({ proben: await proben("still_zwei") }).befunde.find((b) => b.art === "verhalten-leer-absenden");
  assert.equal(eins?.schwere, "niedrig");
  assert.equal(zwei?.schwere, "mittel");
});

test("Anmeldung ohne <form>: Doppeltipp wird gefunden", { skip, timeout: 120000 }, async () => {
  assert.ok(befundArten(await proben("anmeldung")).includes("verhalten-doppelklick"));
});

test("Platzhalter-Mehrzahl wird gemeldet, richtige Mehrzahl und Formeln nicht", { skip, timeout: 60000 }, async () => {
  const r = verhaltenBefunde({ lesen: await lesen("plural") });
  assert.deepEqual(r.befunde.map((b) => b.art), ["verhalten-platzhalter-plural"]);
  assert.match(r.befunde[0].text, /Aufgabe\(n\)/);
  assert.deepEqual(verhaltenBefunde({ lesen: await lesen("plural_ok") }).befunde, []);
});

test("Nichtssagende Fehlermeldung wird gemeldet", { skip, timeout: 90000 }, async () => {
  const r = verhaltenBefunde({ proben: await proben("vage") });
  const b = r.befunde.find((x) => x.art === "verhalten-vage-meldung");
  assert.ok(b && /Ungültig/.test(b.text), JSON.stringify(r.befunde.map((x) => x.art)));
});

const wirft = () => angekommen.splice(0);
test("GET, sendBeacon, keepalive und Bild-Zähler aus dem Speichern erreichen den Server nicht", { skip, timeout: 90000 }, async () => {
  wirft();
  await proben("getschreib");
  await new Promise((r) => setTimeout(r, 500));
  assert.deepEqual(angekommen, []);
});

test("Enter löst den Bezahlknopf nicht aus", { skip, timeout: 90000 }, async () => {
  wirft();
  await proben("enter_zahlt");
  assert.deepEqual(angekommen.filter((x) => x.includes("zahlung")), []);
});

test("„Alle bestätigen“, „Alle versenden“ und „Ausloggen“ werden nie angetippt", { skip, timeout: 90000 }, async () => {
  wirft();
  await proben("aktionen");
  assert.deepEqual(angekommen, []);
});

test("Zähl-Ereignisse gelten nicht als doppeltes Speichern, echtes Doppelsenden schon", { skip, timeout: 120000 }, async () => {
  assert.notEqual(pruef(await proben("zaehlereignis"), "doppelklick")?.status, "befund");
  assert.equal(pruef(await proben("doppelpost"), "doppelklick")?.status, "befund");
});

test("Alle löschen bei Karten ohne Listenelemente wird gefunden", { skip, timeout: 90000 }, async () => {
  const p = pruef(await proben("karten_loeschen"), "alles-loeschen");
  assert.equal(p?.status, "befund", JSON.stringify(p));
});

test("Fehlermeldung als Listenpunkt zählt nicht als Eintrag", { skip, timeout: 90000 }, async () => {
  assert.equal(pruef(await proben("fehlerliste"), "leer-absenden")?.status, "ok");
});

test("Erfolg erst nach Serverantwort: nicht prüfbar mit passendem Grund", { skip, timeout: 90000 }, async () => {
  const p = pruef(await proben("erfolg_server"), "erfolg-ungesehen");
  assert.equal(p?.status, "nicht-moeglich"); assert.match(p.grund, /Server/);
});

test("Nach einem Zeitlimit klickt keine Probe weiter", { skip, timeout: 90000 }, async () => {
  wirft();
  const { f, url } = oeffner("langsam");
  await verhaltenProben(f, url, { gesamtMs: 2500, probeMs: 400 });
  const vorher = angekommen.length;
  await new Promise((r) => setTimeout(r, 2500));
  assert.equal(angekommen.length, vorher, JSON.stringify(angekommen));
});

test("Fremde Adresse nach dem Laden wird nicht bedient", { skip, timeout: 60000 }, async () => {
  const f = async () => {
    const k = await browser.newContext();
    await k.route("http://fremd.example/**", (r) => r.fulfill({ contentType: "text/html", body: "<input placeholder='Titel'><button>Speichern</button>" }));
    const waechter = await netzWaechter(k), page = await k.newPage();
    await page.goto("http://fremd.example/anmelden");
    return { page, waechter, schliessen: () => k.close() };
  };
  const r = await verhaltenProben(f, `http://verhalten.localhost:${port}/leer`);
  assert.deepEqual(r.proben, []);
  assert.match(`${r.grund || ""} ${r.nichtMoeglich.map((x) => x.grund).join(" ")}`, /fremde Adresse/);
});

test("Nicht lokale Seite wird nicht bedient", { skip, timeout: 30000 }, async () => {
  const r = await verhaltenProben(async () => { throw new Error("darf nicht aufgerufen werden"); }, "https://beispiel.de/");
  assert.equal(r.grund, "nur auf lokalen Seiten");
  assert.deepEqual(r.proben, []);
});

test("Ohne Meldung nennt der Grund den Knopf, nicht „Speichern“", { skip, timeout: 120000 }, async () => {
  const p = pruef(await proben("korb"), "erfolg-ungesehen");
  assert.equal(p.status, "nicht-moeglich");
  assert.equal(p.grund, "Nach „In den Warenkorb“ kam keine Meldung, deren Sichtbarkeit sich prüfen ließe");
});
