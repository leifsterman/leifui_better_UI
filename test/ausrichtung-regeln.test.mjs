import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { AUSRICHTUNG_ARTEN, ausrichtungPruefen, ausrichtungsBefunde, ausrichtungsKorrekturen, geraetKlasse, kennung, optischerVersatz, probeFolge } from "../src/ausrichtung-regeln.mjs";
import { ausLaufLernen, gewichten, hausmasse, leererStand, rasterHinweise, standNormalisieren, urteilen, vertrauen, zielwert } from "../src/ausrichtung-lernen-regeln.mjs";
import { lernbar, lernDatei, lernen, seitenName, standLaden, urteilSpeichern } from "../src/ausrichtung-lernen.mjs";
import { bereichVonArt, bewerten, personasLaden } from "../src/testpersonen-regeln.mjs";
import { auftragBauen } from "../src/ui-regeln.mjs";
import { WERKZEUGE, werkzeugAufrufen } from "../src/leifui-mcp.mjs";

const leer = { vw: 390, vh: 800, hoehe: 800, bedien: [], reihen: [], serien: [], flaechen: [], texte: [] };
const text = (o = {}) => ({ selektor: "#t", klasse: "p", kontext: "artikel", box: { x: 10, y: 10, w: 300, h: 90 }, mittig: true, zeilen: 6, ...o });
const lauf = (offen, inOrdnung = []) => ({ seite: "/", geraet: "handy", offen, inOrdnung });
const b = (id, o = {}) => ({ id, art: "symbol-mitte", kontext: "eingabe", versatz: 3, staerke: 2, ...o });

test("Ausrichtung: leere Messung ergibt keine Befunde und bricht nicht ab", () => {
  for (const m of [null, leer]) assert.deepEqual(ausrichtungPruefen(m).befunde, []);
});

test("Ausrichtung: optische Mitte liegt zwischen Kastenmitte und Schwerpunkt", () => {
  assert.equal(optischerVersatz(20, 20, 20, 1), 0);
  assert.equal(optischerVersatz(20, 21, 19, 1), 0, "Abspiel-Dreieck: Schwerpunkt links, Kasten rechts");
  assert.notEqual(optischerVersatz(20, 24, 24, 1), 0);
});

test("Ausrichtung: Breitenklasse und Kennung gleichen sich über alle Wege", () => {
  assert.deepEqual([360, 768, 1280].map(geraetKlasse), ["handy", "tablet", "desktop"]);
  assert.equal(kennung("/", "handy", "x"), kennung("/", "handy", "x"));
  assert.notEqual(kennung("/", "handy", "x"), kennung("/", "desktop", "x"));
});

test("Ausrichtung: langer mittiger Text wird gemeldet, linksbündiger zählt als richtig", () => {
  const e = ausrichtungPruefen({ ...leer, texte: [text(), text({ selektor: "#u", mittig: false })] });
  assert.equal(e.befunde.length, 1);
  assert.equal(e.befunde[0].korrektur[0][0].wert, "start");
  assert.equal(e.inOrdnung.length, 1);
  const bericht = ausrichtungsBefunde(e);
  assert.equal(bericht[0].art, "text-zentriert-lang");
  assert.equal(ausrichtungsKorrekturen(e)[0].aenderungen[0].nach, "text-align: start");
});

test("Ausrichtung: Proben erst ohne, dann mit !important", () => {
  const f = probeFolge([[{ selektor: "#a", eigenschaft: "margin", wert: "0" }]]);
  assert.deepEqual(f.map((k) => k[0].wert), ["0", "0 !important"]);
  assert.deepEqual(probeFolge(null), []);
});

test("Lernen: behoben stärkt, zurückgenommen hebt auf", () => {
  const s0 = leererStand(), v0 = vertrauen(s0, "symbol-mitte", "eingabe");
  const a = ausLaufLernen(s0, lauf([b("1")])); assert.equal(a.neu, 1);
  const c = ausLaufLernen(a.stand, lauf([], [b("1")])); assert.equal(c.behoben, 1);
  assert.ok(vertrauen(c.stand, "symbol-mitte", "eingabe") > v0);
  const d = ausLaufLernen(c.stand, lauf([b("1")])); assert.equal(d.zurueck, 1);
  assert.equal(vertrauen(d.stand, "symbol-mitte", "eingabe"), v0);
  assert.equal(Object.keys(s0.stellen).length, 0, "Eingabe bleibt unverändert");
});

test("Lernen: verschwundene Stellen zählen nicht als behoben", () => {
  const a = ausLaufLernen(leererStand(), lauf([b("1")]));
  assert.equal(ausLaufLernen(a.stand, lauf([])).behoben, 0);
});

test("Lernen: zweimal übergangen schwächt, im Studio (Stelle für Stelle) nicht", () => {
  const durch = (o) => {
    let s = ausLaufLernen(leererStand(), lauf([b("1"), b("2"), b("3")])).stand;
    const x = ausLaufLernen(s, lauf([b("2"), b("3")], [b("1")]), null, o); s = x.stand;
    return ausLaufLernen(s, lauf([b("3")], [b("2")]), null, o);
  };
  assert.equal(durch({}).uebergangen, 1);
  assert.equal(durch({ uebergehen: false }).uebergangen, 0);
});

test("Lernen: „passt“ schweigt genau diese Stelle, meldet aber weiteres Verrutschen", () => {
  const s = urteilen(ausLaufLernen(leererStand(), lauf([b("1")])).stand, "1", "passt");
  assert.equal(gewichten(s, b("1")).stufe, "still");
  assert.notEqual(gewichten(s, b("2")).stufe, "still");
  assert.notEqual(gewichten(s, b("1", { versatz: 9, staerke: 6 })).stufe, "still");
  const v = urteilen(s, "1", "vergessen");
  assert.equal(vertrauen(v, "symbol-mitte", "eingabe"), vertrauen(leererStand(), "symbol-mitte", "eingabe"));
  assert.throws(() => urteilen(s, "unbekannt", "passt"), /nicht bekannt/);
  assert.throws(() => urteilen(s, "1", "egal"), /Unbekanntes Urteil/);
});

test("Lernen: grobe Fehler kann Gelerntes nicht verstecken", () => {
  const s = leererStand(); s.regeln["symbol-mitte@eingabe"] = { dafuer: 0, dagegen: 20 };
  assert.equal(gewichten(s, b("1", { staerke: 2 })).stufe, "still");
  assert.equal(gewichten(s, b("1", { staerke: 4 })).stufe, "hinweis");
});

test("Lernen: Hausmaße bestimmen das Ziel, sonst das 4-px-Raster", () => {
  const s = leererStand(); s.masse.polster = { 18: 5, 40: 1 };
  assert.deepEqual(hausmasse(s, "polster"), [18]);
  assert.equal(zielwert(s, "polster", 17), 18);
  assert.equal(zielwert(s, "polster", 30), 32);
  assert.match(rasterHinweise(s), /Innenabstand 18 px/);
  assert.match(rasterHinweise(null), /Vielfache von 4/);
});

test("Lernen: kaputte Datei ergibt leeren Stand", () => {
  for (const x of [null, [], "x", { version: 9 }]) assert.deepEqual(standNormalisieren(x), leererStand());
});

test("Lernspeicher: nur eigene Seiten, keine Texte oder Adressen, gleichzeitig sicher, abschaltbar", async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "leifui-ausr-"));
  try {
    await writeFile(path.join(tmp, "leifui.json"), JSON.stringify({ sitzung: { url: "https://app.example.org/x" } }));
    assert.equal(await lernbar("http://localhost:5173/a", tmp), true);
    assert.equal(await lernbar("https://app.example.org/y", tmp), true);
    assert.equal(await lernbar("https://fremd.example.com/", tmp), false);
    await Promise.all([lernen(lauf([b("1", { text: "Geheim", selektor: "#geheim" })]), null, tmp), lernen(lauf([b("2")]), null, tmp)]);
    assert.deepEqual(Object.keys((await standLaden(tmp)).stellen).sort(), ["1", "2"]);
    assert.doesNotMatch(await readFile(lernDatei(tmp), "utf8"), /geheim/i);
    await urteilSpeichern("1", "passt", tmp);
    assert.equal((await standLaden(tmp)).stellen["1"].urteil, "passt");
    await writeFile(path.join(tmp, "leifui.json"), JSON.stringify({ schalter: { lernen: false } }));
    assert.equal(await lernbar("http://localhost:5173/a", tmp), false);
  } finally { await rm(tmp, { recursive: true, force: true }); }
});

test("Seitenname: ohne Host, Abfrage und Nummern", () => {
  assert.equal(seitenName("http://localhost:1/termin/4711?x=geheim#a"), "/termin/:n");
  assert.equal(seitenName("file:///C:/a/b.html"), "/b.html");
});

test("Prüflauf: Ausrichtung erscheint als Gestaltungsbefund, Gelerntes hält sie still", async () => {
  const ausrichtung = { ...leer, texte: [text()] };
  const basis = { vw: 390, vh: 844, ziele: [], schriften: [], kontraste: [], woerterOben: 40, bloecke: 4, muster: {}, text: "Ruhiger Text. ".repeat(30), ueberlauf: 0, ladezeitMs: 800, titel: "T" };
  const jonas = (await personasLaden()).personas.find((p) => p.id === "jonas-18");
  const sammeln = (stand) => bewerten({ ...basis, gestaltung: { knoepfe: [], links: [], farben: [], schatten: [], ausrichtung }, ausrichtungStand: stand, ausrichtungSeite: "/" }, jonas, jonas.geraete[0]).befunde.map((x) => x.art);
  for (const art of Object.keys(AUSRICHTUNG_ARTEN)) assert.equal(bereichVonArt(art), "gestaltung", art);
  assert.ok(sammeln(null).includes("text-zentriert-lang"));
  const e = ausrichtungPruefen(ausrichtung, { seite: "/" });
  assert.ok(!sammeln(urteilen(ausLaufLernen(leererStand(), e).stand, e.offen[0].id, "passt")).includes("text-zentriert-lang"));
});

test("Auftrag und MCP: leifui_ausrichtung", async () => {
  const a = auftragBauen("ausrichtung", { url: "http://localhost:3000/", geraet: "handy" });
  assert.equal(a.skript, "ausrichtung.mjs"); assert.ok(a.argumente.includes("--json"));
  assert.ok(WERKZEUGE.some((w) => w.name === "leifui_ausrichtung"));
  const tmp = await mkdtemp(path.join(os.tmpdir(), "leifui-ausr-mcp-")), vorher = process.env.LEIFUI_PROJEKT;
  try {
    process.env.LEIFUI_PROJEKT = tmp;
    assert.match((await werkzeugAufrufen("leifui_ausrichtung", { aktion: "gelernt" })).content[0].text, /Startwerte/);
    assert.equal((await werkzeugAufrufen("leifui_ausrichtung", { aktion: "passt", kennung: "gibtsnicht" })).isError, true);
  } finally { if (vorher === undefined) delete process.env.LEIFUI_PROJEKT; else process.env.LEIFUI_PROJEKT = vorher; await rm(tmp, { recursive: true, force: true }); }
});

test("Jede Art hat einen Titel", () => { for (const a of Object.values(AUSRICHTUNG_ARTEN)) assert.ok(a.titel); });
