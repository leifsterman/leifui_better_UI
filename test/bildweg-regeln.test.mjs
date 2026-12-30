// Erst Bild, dann Code: Farben, Bauplan, Vergleich und Texte. Reine Rechnung.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as b from "../src/bildweg-regeln.mjs";
import { befehlUebersetzen } from "../src/atelier.mjs";

const viele = (n, farbe) => Array.from({ length: n }, () => farbe);

test("Palette: gemessene Töne, große Flächen zuerst, die kleine kräftige Aktion geht nicht verloren", () => {
  const p = b.paletteBilden([...viele(700, [244, 241, 232]), ...viele(200, [255, 255, 255]), ...viele(60, [28, 43, 30]), ...viele(10, [220, 40, 30]), [1, 200, 200]]);
  assert.equal(p[0].farbe, "#f4f1e8"); assert.ok(p.some((x) => x.farbe === "#dc281e"), JSON.stringify(p));
  assert.ok(!p.some((x) => x.farbe === "#01c8c8"), "ein einzelner Bildpunkt ist keine Farbe des Entwurfs");
  assert.equal(b.farbeEinrasten("#f2f0e6", p), "#f4f1e8"); assert.equal(b.farbeEinrasten("#0000ff", p), "#0000ff"); assert.equal(b.farbeEinrasten("blau", p), "blau");
});

test("Bauplan: Kennungen eindeutig, Maße im Bild, nur freie Bildteile werden ausgeschnitten", () => {
  const r = b.regionenLesen([{ kennung: "Held", art: "bild", x: 0, y: 0, breite: 100, hoehe: 50, was: "Foto", frei: true }, { kennung: "Held", art: "quatsch", x: 90, y: 95, breite: 80, hoehe: 80, was: "Rest" }, { was: "" }, null]);
  assert.deepEqual(r.map((x) => [x.kennung, x.art]), [["held", "bild"], ["held-2", "flaeche"]]);
  assert.ok(r[1].x + r[1].breite <= 100 && r[1].y + r[1].hoehe <= 100);
  const k = b.ausschnitt(r[0], { breite: 400, hoehe: 800 });
  assert.ok(k.x > 0 && k.y > 0 && k.x + k.b < 400 && k.y + k.h < 400);
  assert.equal(b.ausschnitt({ ...r[0], frei: false }, { breite: 400, hoehe: 800 }), null, "mit Schrift darauf nie ausschneiden");
  assert.equal(b.ausschnitt({ ...r[0], hoehe: 2 }, { breite: 400, hoehe: 800 }), null, "zu klein");
  assert.deepEqual(b.regionenLesen("kein Feld"), []);
});

test("Angleichen: Neue Messfehler sperren, Lesbarkeit darf ein wenig Nähe kosten", () => {
  const u = (fehlerAlt, fehlerNeu, alt, neu) => b.angleichAnnehmen({ fehlerAlt, fehlerNeu, treueAlt: { gesamt: alt }, treueNeu: { gesamt: neu } }).angenommen;
  assert.equal(u(0, 1, 50, 99), false); assert.equal(u(2, 0, 80, 76), true); assert.equal(u(2, 0, 80, 70), false);
  assert.equal(u(0, 0, 80, 80), false); assert.equal(u(0, 0, 80, 81), true);
});

test("Bildaufträge: Format steht im Text, Bildplatz bekommt das Format seiner Fläche", () => {
  assert.match(b.mitFormat("A screen", "9:16"), /Portrait image, aspect ratio 9:16\.$/);
  const k = { dna: { farben: { grund: "#ffffff", akzent: "#ff0000", tinte: "#000000" }, bildsprache: "ink" }, vorlage: { breite: 400, hoehe: 800, regionen: [{ kennung: "held", breite: 100, hoehe: 25 }] } };
  assert.match(b.bildauftragText(k, "Leaf", "held"), /No text, no letters[\s\S]*Landscape image, aspect ratio 21:9|aspect ratio 16:9/);
  assert.doesNotMatch(b.bildauftragText(k, "Leaf"), /aspect ratio/);
});

test("Befehle: erst Bild, eigene Vorlage, Bild einfügen, bauen", async () => {
  assert.deepEqual((await befehlUebersetzen("neu", ["App"], { "erst-bild": true, anzahl: "2" }))[1].bildweg, { anzahl: "2" });
  assert.equal((await befehlUebersetzen("neu", ["App"], {}))[1].bildweg, undefined);
  await assert.rejects(befehlUebersetzen("bildentwurf", ["1"], {}), /--bild/);
  await assert.rejects(befehlUebersetzen("bauen", [], {}), /Nummer des Bildentwurfs/);
  assert.deepEqual(await befehlUebersetzen("bauen", ["2"], {}), ["bauen", { projekt: undefined, entwurf: "2", runden: undefined }]);
});
