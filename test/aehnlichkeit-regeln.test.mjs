import { test } from "node:test";
import assert from "node:assert/strict";
import { aehnlichkeitMd, besteZuordnung, farbAbstand, seitenPaar, seitenVergleichen, uebergangPlanen, versatz } from "../src/aehnlichkeit-regeln.mjs";

const stil = { grund: [255, 255, 255, 1], farbe: [20, 20, 20, 1], radius: 12, rand: 1, schatten: "", schrift: 16, staerke: 600, familie: "Inter" };
const el = (rolle, name, x, y, b, h, mehr = {}) => ({ rolle, name, schluessel: "", symbol: "", tag: rolle === "knopf" ? "button" : "div", klassen: [rolle], x, y, b, h, sichtbar: b * h, ...mehr, stil: { ...stil, ...mehr.stil } });
const seite = (name, extra = [], { kopf = 0, tiefe = 1, zeilen = 3 } = {}) => ({ name, tiefe, breite: 390, hoehe: 800, elemente: [
  el("knopf", "Zurück", 16, 20 + kopf, 44, 44), el("titel", name, 72, 28 + kopf, name.length * 12, 28), el("knopf", "Leif fragen", 310, 720, 64, 64, { stil: { radius: 32, grund: [255, 200, 0, 1] } }),
  ...Array.from({ length: zeilen }, (_, i) => el("flaeche", "", 16, 100 + i * 80, 358, 68)), ...extra] });
const namen = ["Aufgaben", "Schule", "Notizen", "Tagebuch"];

test("gleiche Seiten ergeben 100 und keinen Befund", () => {
  const e = seitenVergleichen([seite("A"), seite("A"), seite("A")]);
  assert.equal(e.gesamt, 100); assert.deepEqual(e.befunde, []);
});
test("anderer Inhalt am gleichen Platz bleibt fast voll ähnlich und wird als solcher geführt", () => {
  const p = seitenPaar(seite("Aufgaben"), seite("Tagebuch"));
  assert.ok(p.aehnlich > 0.95); assert.equal(p.eintraege.filter((e) => e.art === "inhalt").some((e) => e.a === 1), true);
});
test("anderes Element am gleichen Platz heißt getauscht, nicht verschwunden", () => {
  const p = seitenPaar(seite("A", [el("bild", "Baum", 16, 400, 358, 200, { tag: "img" })]), seite("A", [el("eingabe", "Suchen", 16, 400, 358, 200, { tag: "textarea" })]));
  assert.ok(p.eintraege.some((e) => e.art === "getauscht")); assert.ok(!p.eintraege.some((e) => ["geht", "kommt"].includes(e.art)));
});
test("längere Liste ist kein Unterschied", () => {
  const p = seitenPaar(seite("A", [], { zeilen: 2 }), seite("A", [], { zeilen: 6 }));
  assert.equal(p.eintraege.filter((e) => e.art === "reihe").length, 4); assert.ok(p.plaetze > 0.99);
});
test("Kopf um 6 px versetzt wird mit Seite und Maß gefunden", () => {
  const e = seitenVergleichen(namen.map((n, i) => seite(n, [], { kopf: i === 2 ? 6 : 0 })));
  const b = e.befunde.find((x) => x.art === "zittert"); assert.match(b.text, /Notizen 6 px tiefer/); assert.equal(b.schwere, "hoch"); assert.ok(e.gesamt < 100);
});
test("fehlender Zurück-Knopf und andersfarbiger Knopf werden gefunden", () => {
  const s = namen.map((n) => seite(n)); s[1].elemente.shift(); s[3].elemente[2].stil.grund = [0, 80, 255, 1]; s[3].elemente[2].stil.radius = 4;
  const e = seitenVergleichen(s);
  assert.ok(e.befunde.some((b) => b.art === "fehlt" && /Zurück.*Schule/.test(b.text))); assert.ok(e.befunde.some((b) => b.art === "form" && /Leif fragen.*Tagebuch/.test(b.text)));
});
test("gleich aussehende Knöpfe mit anderem Inhalt an anderem Platz sind verschiedene Elemente", () => {
  const p = seitenPaar(seite("A", [el("knopf", "Speichern", 16, 600, 100, 44)]), seite("A", [el("knopf", "Löschen", 260, 380, 100, 44)]));
  assert.ok(p.eintraege.some((e) => e.art === "geht")); assert.ok(p.eintraege.some((e) => e.art === "kommt"));
});
test("Reihenfolge der Seiten ändert den Wert nicht", () => {
  const s = namen.map((n, i) => seite(n, [], { kopf: i * 3 })), a = seitenVergleichen(s), b = seitenVergleichen([...s].reverse());
  assert.equal(a.teile.plaetze, b.teile.plaetze); assert.equal(a.teile.bausteine, b.teile.bausteine);
});
test("Zuordnung findet die beste Summe, nicht das erstbeste Paar", () => {
  assert.deepEqual(besteZuordnung([[0.9, 0.8], [0.85, 0.1]]), [1, 0]); assert.deepEqual(besteZuordnung([[0.2]]), [-1]); assert.deepEqual(besteZuordnung([]), []); assert.deepEqual(besteZuordnung([[0.6], [0.9]]), [-1, 0]);
});
test("Versatz nutzt die passende Kante", () => { assert.deepEqual(versatz({ x: 10, y: 0, b: 50, h: 20 }, { x: 10, y: 0, b: 200, h: 20 }), { dx: 0, dy: 0 }); });
test("Farben: durchsichtig gleich durchsichtig, Schwarz gegen Weiß 100", () => { assert.equal(farbAbstand([0, 0, 0, 0], null), 0); assert.ok(Math.abs(farbAbstand([0, 0, 0, 1], [255, 255, 255, 1]) - 100) < 0.5); });
test("Übergang: Karte wächst, tiefer schiebt, daneben blendet", () => {
  const a = seite("Start", [], { tiefe: 0 }), b = seite("Aufgaben"), c = seite("Schule");
  assert.equal(uebergangPlanen(a, b, seitenPaar(a, b), { ausloeser: { x: 0, y: 0, b: 300, h: 200 } }).muster, "container");
  assert.equal(uebergangPlanen(a, b, seitenPaar(a, b)).muster, "ebene"); assert.equal(uebergangPlanen(b, c, seitenPaar(b, c)).muster, "bereich");
});
test("gemeinsam wandernde Elemente zählen als eine Bewegung", () => {
  const u = (f) => { const a = seite("A", [1, 2, 3, 4].map((i) => el("knopf", `K${i}`, 20 * i, 400 + 60 * i, 44, 44))), b = structuredClone(a); b.elemente.filter((e) => /^K/.test(e.name)).forEach((e, i) => f(e, i)); return uebergangPlanen(a, b, seitenPaar(a, b)); };
  assert.equal(u((e) => { e.y -= 50; }).bewegungen, 1); assert.equal(u((e, i) => { e.x += i % 2 ? 60 : 180; e.y += [-60, 40, -110, 90][i]; }).bewegungen, 4);
});
test("zwei Seiten ohne Gerüst, leere Seite und zu wenige Seiten", () => {
  assert.equal(seitenVergleichen([seite("A"), seite("A")]).teile.geruest, null);
  const e = seitenVergleichen([seite("A"), { name: "Leer", breite: 390, hoehe: 800, elemente: [] }]); assert.ok(e.gesamt >= 0 && e.gesamt < 30, String(e.gesamt)); assert.throws(() => seitenVergleichen([seite("A")]), /mindestens zwei/);
  assert.match(aehnlichkeitMd(e), /von 100/);
});
