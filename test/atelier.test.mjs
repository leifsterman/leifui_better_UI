import { createServer } from "node:http";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import * as r from "../src/atelier-regeln.mjs";
import { dokumentBauen, mitVorschlag, richtlinie } from "../src/atelier-dokument.mjs";
import { ablauf } from "../src/atelier-ablauf.mjs";
import { speicher } from "../src/atelier-speicher.mjs";
import { argumenteLesen, befehlUebersetzen } from "../src/atelier.mjs";

test("Karten: Aufbau, Schrift und Farbe wiederholen sich in einer Runde nicht", () => {
  for (const seed of [1, 77, 1734500000000]) {
    const k = r.kartenAusteilen(8, seed);
    for (const f of ["aufbau", "schrift", "farbe"]) assert.equal(new Set(k.map((x) => x[f])).size, 8, f);
  }
  assert.ok(!r.achsenAusteilen(3, 5, ["aufbau", "form"]).some((a) => ["aufbau", "form"].includes(a.id)));
});

test("Farben: unlesbare Paare werden korrigiert, lesbare bleiben", () => {
  const { farben: f } = r.dnaBereinigen({ farben: { grund: "#ffffff", flaeche: "#eeeeee", tinte: "#cccccc", gedimmt: "#dddddd", akzent: "#ffd93d", akzentTinte: "#ffffff" } });
  assert.ok(r.kontrast(f.tinte, f.flaeche) >= 7 && r.kontrast(f.gedimmt, f.flaeche) >= 4.5 && r.kontrast(f.akzentTinte, f.akzent) >= 4.5);
  assert.equal(r.kontrastSichern("#111111", ["#ffffff"]), "#111111");
});

test("HTML der KI: nichts Ausführbares und nichts Nachladendes bleibt", () => {
  const h = r.htmlBereinigen(`<scr<script>x</script>ipt>alert(1)</script><img src=x onerror=alert(1)><img src="bild:held" alt="a"><a href="javascript:alert(1)">z</a><button data-x="a>b" onclick='go()' data-geh="liste">Los</button><svg/onload=alert(1)><iframe src="//x"></iframe><form action="//x"><input></form><div style="background:url(https://x/y)">`);
  assert.doesNotMatch(h, /script|onerror|onclick|onload|javascript|iframe|<form|action=/i);
  assert.match(h, /src="bild:held"/); assert.match(h, /data-x="a>b"\s+data-geh="liste"/);
  assert.doesNotMatch(r.cssSauber(`@import url(https://x);a{background:url("https://x/a.png");color:red`), /https|@import/);
  assert.equal(r.cssAusgleichen("a{b:c}}d{e:f"), "a{b:c}d{e:f}");
});

test("Bereiche: verschachtelte gleiche Tags, Ersetzen nur an der richtigen Stelle", () => {
  const h = `<section data-bereich="kopf"><section>a</section>b</section><section data-bereich="liste">c</section>`;
  assert.equal(r.bereichLesen(h, "kopf"), `<section data-bereich="kopf"><section>a</section>b</section>`);
  assert.equal(r.bereichErsetzen(h, "liste", `<ul data-bereich="liste"><li>n</li></ul>`), `<section data-bereich="kopf"><section>a</section>b</section><ul data-bereich="liste"><li>n</li></ul>`);
  assert.equal(r.bereichErsetzen(h, "fehlt", "<p>x</p>"), null);
  assert.deepEqual(r.bereicheListe(h), ["kopf", "liste"]);
});

test("Sperrklinke: neue Messfehler sperren, Behobenes genügt bei Gleichstand", () => {
  assert.equal(r.rundeAnnehmen({ urteil: "zweite", fehlerAlt: 1, fehlerNeu: 2 }).angenommen, false);
  assert.equal(r.rundeAnnehmen({ urteil: "erste", fehlerAlt: 5, fehlerNeu: 0 }).angenommen, false);
  assert.equal(r.rundeAnnehmen({ urteil: "gleich", fehlerAlt: 3, fehlerNeu: 0 }).angenommen, true);
  assert.equal(r.rundeAnnehmen({ urteil: "gleich", fehlerAlt: 0, fehlerNeu: 0 }).angenommen, false);
});

test("Dokument: alle Seiten, eigenes Kennwort, Vorschlag nur im Bereich", () => {
  const dna = r.dnaBereinigen({ schriftTitel: "Fraunces", schriftText: "DM Sans" });
  const dateien = mitVorschlag({ css: "h1{color:red}", navigation: `<nav data-bereich="navigation"></nav>`, seiten: { start: `<p data-bereich="kopf">alt</p><img src="bild:held" alt="Ein Fahrrad">`, zwei: "<p>2</p>" } }, { seite: "start", bereich: "kopf", html: `<p data-bereich="kopf">neu</p>`, css: "b{color:blue}" });
  const h = dokumentBauen({ titel: "T <x>", dna, dateien, reihenfolge: ["start", "zwei"], bridge: "1", kennwort: "abc" });
  assert.match(h, /data-bildschirm="start">/); assert.match(h, /data-bildschirm="zwei" hidden/); assert.match(h, />neu</); assert.doesNotMatch(h, />alt</);
  assert.match(h, /\[data-bereich="kopf"\]\{b\{color:blue\}\}/); assert.match(h, /<script nonce="abc">/); assert.match(h, /src="data:image\/svg\+xml/); assert.match(h, /T &lt;x&gt;/);
  assert.doesNotMatch(richtlinie("abc"), /script-src[^;]*unsafe/);
});

test("Befehle: Optionen, Mehrfachwerte, Fassung zählt ab 1", async () => {
  const a = argumenteLesen(["neu", "Einkauf", "--anzahl", "3", "--kriterium", "A?", "--kriterium=B?", "--ohne-warten"]);
  assert.deepEqual([a.befehl, a.werte, a.o.kriterium, a.o["ohne-warten"]], ["neu", ["Einkauf"], ["A?", "B?"], true]);
  assert.equal((await befehlUebersetzen("uebernehmen", ["r1", "2"], {}))[1].nr, 1);
  await assert.rejects(befehlUebersetzen("varianten", [], {}), /Nummer des Designs/);
});

// ---- Ganzer Weg mit nachgestellter KI
const seite = (t) => `<header data-bereich="kopf"><h1>${t} mit genügend Text darin</h1></header><section data-bereich="liste"><button type="button" data-geh="listen">Öffnen</button></section>`;
async function aufbau(extra = {}) {
  const wurzel = await mkdtemp(path.join(os.tmpdir(), "leifui-atelier-test-")), auftraege = [];
  const ki = async ({ schema, text, bilder }) => {
    const f = Object.keys(schema.properties); auftraege.push({ f, text, bilder });
    if (f.includes("seiten")) return { titel: "Einkauf", seiten: [{ titel: "Start", zweck: "" }, { titel: "Listen", zweck: "" }] };
    if (f.includes("richtungen")) return { richtungen: [1, 2].map((i) => ({ titel: `Stil ${i}`, idee: "Idee", farben: {} })) };
    if (f.includes("navigation")) return { titel: "Entwurf", idee: "I", css: "h1{font-size:40px}", navigation: `<nav><button data-geh="start">Start</button></nav>`, html: seite("Start") };
    if (f.includes("vorschlaege")) return { vorschlaege: [1, 2].map((i) => ({ titel: `F${i}`, idee: "i", html: `<header data-bereich="kopf"><h1>Fassung ${i}</h1></header>`, css: "h1{color:red}" })) };
    if (f.includes("befunde")) return { kriterien: [{ id: "klarheit", note: 3, grund: "ok" }], staerke: "Titel", befunde: [{ seite: "start", bereich: "kopf", problem: "p", vorschlag: "v" }] };
    if (f.includes("satz")) return { satz: "Kopf klarer", css: "", bereiche: [{ seite: "start", bereich: "kopf", html: `<header data-bereich="kopf"><h1>Überarbeitet ${auftraege.length}</h1></header>` }] };
    return { html: seite("Listen"), css: "p{margin:0}" };
  };
  const a = ablauf({
    speicher: speicher(wurzel), ki, bridge: "", tafel: async () => Buffer.from("x"), bildErzeugen: async () => ({ media_type: "image/png", data: "AAAA" }), appLesen: null,
    aufnehmen: async ({ quelle, seiten }) => ({ bilder: seiten.map((s) => ({ seite: s.id, media_type: "image/jpeg", data: Buffer.from(quelle.html).toString("base64") })), fehler: [] }),
    juror: async () => ({ urteil: "zweite" }), ...extra,
  });
  return { a, auftraege, ende: () => rm(wurzel, { recursive: true, force: true }) };
}

test("Weg: Richtungen, Variante, ganze App, Bereich übernehmen, zurück, Kommentar", async () => {
  const { a, auftraege, ende } = await aufbau();
  try {
    const id = await a.anlegen({ auftrag: "Einkaufsliste für die WG" });
    let j = a.richtungen(id, { anzahl: 2, seed: 3 }); await a.fertig(j);
    let p = await a.sicht(id);
    assert.equal(a.job(j.id).status, "fertig", a.job(j.id).fehler.join());
    assert.equal(p.titel, "Einkauf"); assert.deepEqual(p.knoten.map((k) => k.status), ["fertig", "fertig"]);
    await a.fertig(await a.varianten(id, 1, { anzahl: 1 })); await a.fertig(await a.ausbauen(id, 1));
    p = await a.sicht(id);
    assert.equal(p.knoten[2].eltern, "d1"); assert.deepEqual(p.knoten[0].seiten, ["start", "listen"]);

    const c = await a.kommentar(id, { knoten: 1, seite: "start", bereich: "kopf", text: "Größer bitte", bilder: ["data:image/png;base64,AAAA"] });
    await a.fertig(await a.bereich(id, 1, { seite: "start", bereich: "kopf", anzahl: 2 }));
    assert.match(auftraege.at(-1).text, /Größer bitte/); assert.equal(auftraege.at(-1).bilder.length, 1);
    const runde = (await a.sicht(id)).bereichsrunden[0];
    assert.match(await a.dokument(id, 1, { runde: runde.id, vorschlag: 1 }), /Fassung 2/);
    await a.uebernehmen(id, runde.id, 1);
    assert.match(await a.dokument(id, 1), /Fassung 2/); assert.match(await a.dokument(id, 1, { stand: 0 }), /Start mit genügend/);
    assert.equal((await a.sicht(id)).kommentare.find((x) => x.id === c.id).erledigt, true);
    await a.zurueck(id, 1, 0);
    assert.match(await a.dokument(id, 1), /Start mit genügend/);
    assert.equal((await a.holen(id)).knoten[0].stand, 2);
  } finally { await ende(); }
});

test("Selbstkritik: Verworfenes ändert nichts, nach zwei Absagen ist Schluss, Kommentare gehen vor", async () => {
  let urteil = "erste";
  const { a, ende } = await aufbau({ juror: async () => ({ urteil }) });
  try {
    const id = await a.anlegen({ auftrag: "Einkaufsliste", seiten: "Start" });
    await a.fertig(a.richtungen(id, { anzahl: 1, seed: 1 }));
    const vorher = await a.dokument(id, 1, { kennwort: "x" });
    await a.fertig(await a.verbessern(id, 1, { runden: 5 }));
    let k = (await a.holen(id)).knoten[0];
    assert.equal(k.stand, 0); assert.deepEqual(k.verlauf.map((v) => v.angenommen), [false, false]); assert.equal(await a.dokument(id, 1, { kennwort: "x" }), vorher);
    await a.kommentar(id, { knoten: 1, text: "Kopf anders" });
    await a.fertig(await a.verbessern(id, 1, { runden: 1 }));
    k = (await a.holen(id)).knoten[0];
    assert.equal(k.stand, 1); assert.match(k.verlauf.at(-1).grund, /Kommentare/); assert.equal((await a.holen(id)).kommentare[0].erledigt, true);
  } finally { await ende(); }
});

test("Fehler einer Teilarbeit: übrige Designs bleiben, gescheitertes steht als abgebrochen", async () => {
  let n = 0;
  const { a, ende } = await aufbau();
  const { a: b, ende: ende2 } = await aufbau({ ki: async ({ schema }) => { const f = Object.keys(schema.properties); if (f.includes("richtungen")) return { richtungen: [{ titel: "A", farben: {} }, { titel: "B", farben: {} }] }; if (n++) throw new Error("Kontingent"); return { titel: "E", idee: "", css: "", navigation: "", html: seite("S") }; } });
  try {
    const id = await b.anlegen({ auftrag: "Einkaufsliste", seiten: "Start" }), j = b.richtungen(id, { anzahl: 2 });
    await b.fertig(j);
    assert.equal(b.job(j.id).status, "teilweise"); assert.deepEqual((await b.holen(id)).knoten.map((k) => k.status).sort(), ["abgebrochen", "fertig"]);
    await assert.rejects(a.holen("../x"), /Ungültig/);
  } finally { await ende(); await ende2(); }
});

test("MCP: Werkzeug angemeldet, Fassung zählt ab 1, Bild kommt als Bild", async () => {
  const { WERKZEUGE } = await import("../src/leifui-mcp.mjs"), { atelierAufrufen } = await import("../src/atelier-mcp.mjs");
  assert.ok(WERKZEUGE.some((w) => w.name === "leifui_atelier"));
  const getan = [], c = { adresse: "http://127.0.0.1:1/atelier", tun: async (...x) => { getan.push(x); return { job: "j1" }; }, holen: async (p) => (p === "tafel" ? Buffer.from("png") : { projekt: null, baum: "", jobs: [] }) };
  await atelierAufrufen({ aktion: "uebernehmen", runde: "r1", nr: 2 }, { verbinden: async () => c });
  assert.equal(getan[0][1].nr, 1);
  assert.match((await atelierAufrufen({ aktion: "neu", auftrag: "x y z" }, { verbinden: async () => c })).content[0].text, /Hintergrund/);
  assert.equal((await atelierAufrufen({ aktion: "tafel", designs: [1, 2] }, { verbinden: async () => c })).content[0].type, "image");
});

test("Server: Atelier nur mit Schlüssel, Entwurf abgeschottet", async () => {
  const wurzel = await mkdtemp(path.join(os.tmpdir(), "leifui-atelier-srv-")), alt = process.env.LEIFUI_PROJEKT;
  process.env.LEIFUI_PROJEKT = wurzel;
  const { server, TOKEN } = await import("../src/ui.mjs"), s = server();
  await new Promise((ok) => s.listen(0, "127.0.0.1", ok));
  const u = `http://127.0.0.1:${s.address().port}`, kopf = { "x-leifui-token": TOKEN, "content-type": "application/json" };
  const tun = async (a, d) => (await fetch(`${u}/api/atelier/${a}`, { method: "POST", headers: kopf, body: JSON.stringify(d) })).json();
  try {
    assert.equal((await fetch(`${u}/atelier`)).status, 403);
    assert.equal((await fetch(`${u}/api/atelier/stand`, { headers: { ...kopf, origin: "https://boese.example" } })).status, 403);
    const { projekt } = await tun("neu", { auftrag: "Einkaufsliste", seiten: "Start, Listen" });
    assert.equal((await tun("einreichen", { projekt, titel: "Aus dem Chat", idee: "i", css: "h1{color:red}", navigation: "", html: seite("Start"), seiten: { listen: seite("Listen") } })).design, 1);
    const r = await fetch(`${u}/atelier/entwurf?projekt=${projekt}&design=1`, { headers: kopf });
    assert.match(r.headers.get("content-security-policy"), /sandbox allow-scripts/); assert.match(await r.text(), /data-bildschirm="listen" hidden/);
    assert.match((await tun("varianten", { projekt, design: 9 })).fehler, /gibt es nicht/);
    // Laufende App: „/“ ist auf der Vorschau-Adresse die App, auf der Oberfläche weiterhin LeifUI
    const app = createServer((_, res) => res.setHeader("content-type", "text/html").end("<h1>Echte App</h1>")); await new Promise((ok) => app.listen(0, "127.0.0.1", ok));
    try {
      const neu = await tun("neu", { auftrag: "Garten", art: "app", appUrl: `http://127.0.0.1:${app.address().port}`, seiten: "Heute=, Beete=/beete, Ernte=ernte" });
      const { projekt: ap } = await (await fetch(`${u}/api/atelier/stand?projekt=${neu.projekt}`, { headers: kopf })).json();
      assert.deepEqual(ap.seiten.map((x) => x.pfad), ["/", "/beete", "/ernte"]);
      await tun("oeffnen", { projekt: neu.projekt });
      const { basis, cookie } = await s.vorschau.appZugang({ origin: `http://127.0.0.1:${app.address().port}` });
      assert.match(await (await fetch(basis, { headers: { cookie: `${cookie.name}=${cookie.value}` } })).text(), /Echte App/);
      assert.doesNotMatch(await (await fetch(`${u}/?t=${TOKEN}`)).text(), /Echte App/);
    } finally { app.closeAllConnections(); app.close(); }
    const e = await tun("ausgeben", { projekt, design: 1 });
    assert.match(e.text, /Aus dem Chat/); assert.ok(e.datei.endsWith(".html"));
  } finally {
    if (alt === undefined) delete process.env.LEIFUI_PROJEKT; else process.env.LEIFUI_PROJEKT = alt;
    await s.atelier.beenden(); s.closeAllConnections(); await new Promise((ok) => s.close(ok)); await rm(wurzel, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("Atelier-Prompts enthalten Bereichsgrößen, Weißraum, Hintergrund und Anti-Slop-Prüfung", async () => {
  const { auftrag } = await import("../src/atelier-auftraege.mjs");
  const p = { auftrag: "Aufgaben planen", stil: "", geraet: "handy", seiten: [{ id: "start", titel: "Heute", zweck: "" }], kriterien: r.STANDARD_KRITERIEN, knoten: [] };
  const richt = auftrag.richtungen(p, r.kartenAusteilen(1, 1));
  for (const wort of ["Fenster- und Bereichsgrößen", "45–75 Zeichen", "Weißraum", "Hintergrund-Komplexität", "transition: all"]) assert.match(richt.system, new RegExp(wort), wort);
  const krit = auftrag.kritik(p, { seiten: ["start"] });
  for (const wort of ["AI Slop", "45–75 Zeichen", "Weißraum", "Hintergrund-Unruhe"]) assert.match(krit.text, new RegExp(wort), wort);
});
