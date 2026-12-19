import test from "node:test";
import assert from "node:assert/strict";
import { nummerVon, wegAus, wegDatei, wegEntscheider, wegeMd, zielFinden } from "../src/wege-regeln.mjs";
import { speicherSchluessel } from "../src/ki-speicher.mjs";
import { grenzenNormalisieren, grenzenPruefen, seiteNormalisieren, seitenWaehlen } from "../src/grenzen-regeln.mjs";

const el = (nr, rolle, name) => ({ nr, rolle, name });
const kopf = { app: "demo", aufgabe: "notiz" };

test("wegAus: nur wirksame Schritte; Scheitern und fremd getroffene Ziele ergeben keinen Weg", () => {
  const lauf = { erreicht: true, verlauf: [
    { aktion: "tippe", name: "Hilfe", rolle: "Link", wirkung: "keine" },
    { aktion: "tippe", name: "Neu", rolle: "Knopf", nummer: 2, fehltap: true, wirkung: "keine" },
    { aktion: "tippe", name: "Neu", rolle: "Knopf", nummer: 2, wirkung: "ansicht" },
    { aktion: "eingeben", name: "Titel", rolle: "Textfeld", text: "Milch", wirkung: "keine" },
    { aktion: "taste", taste: "Enter", wirkung: "ansicht" }, { aktion: "fertig" }] };
  const w = wegAus(lauf, kopf);
  assert.deepEqual(w.schritte.map((s) => s.aktion), ["tippe", "eingeben", "taste"]);
  assert.equal(w.schritte[0].nummer, 2);
  assert.equal(wegAus({ ...lauf, erreicht: false }, kopf), null);
  assert.equal(wegAus({ erreicht: true, verlauf: [{ aktion: "tippe", name: "A", fehltap: true, wirkung: "ansicht" }] }, kopf), null);
  assert.equal(wegDatei(w), "demo_notiz_handy_rechts.json");
});

test("zielFinden: Rolle und Name, Zähler dürfen sich ändern, Mehrdeutiges nicht raten", () => {
  const liste = [el(1, "Knopf", "Neu"), el(2, "Knopf", "Neu"), el(3, "Reiter", "Offen 4")];
  assert.equal(nummerVon(liste[1], liste), 2);
  assert.equal(zielFinden({ rolle: "Knopf", name: "Neu", nummer: 2 }, liste).nr, 2);
  assert.equal(zielFinden({ rolle: "Reiter", name: "Offen 3" }, liste).nr, 3);
  assert.equal(zielFinden({ rolle: "Link", name: "Neu" }, liste), null);
  assert.equal(zielFinden({ rolle: "Reiter", name: "Offen 3" }, [...liste, el(4, "Reiter", "Offen 9")]), null);
});

test("wegEntscheider: bricht ohne KI ab, mit KI übernimmt sie ab der Bruchstelle", async () => {
  const weg = { schritte: [{ aktion: "tippe", rolle: "Knopf", name: "Neu" }, { aktion: "tippe", rolle: "Knopf", name: "Sichern" }] };
  const ohne = wegEntscheider(weg);
  assert.equal((await ohne({ elemente: [el(7, "Knopf", "Neu")] })).antwort.element, 7);
  assert.equal((await ohne({ elemente: [el(1, "Knopf", "Speichern")] })).antwort.aktion, "aufgeben");
  assert.deepEqual([ohne.stand.bruch.schritt, ohne.stand.geheilt], [2, false]);
  let gefragt = 0;
  const mit = wegEntscheider(weg, { ersatz: async () => { gefragt++; return { antwort: { aktion: "tippe", element: 1 } }; } });
  await mit({ elemente: [el(7, "Knopf", "Neu")] }); await mit({ elemente: [el(1, "Knopf", "Speichern")] }); await mit({ elemente: [] });
  assert.equal(gefragt, 2);
  assert.equal(mit.stand.geheilt, true);
  assert.match(wegeMd([{ ...kopf, stand: "gebrochen", bruch: ohne.stand.bruch }]), /0 von 1.*gebrochen \| Schritt 2/s);
});

test("KI-Speicher: anderes Bild, anderer Lauf = neue Frage; nur das Datum zählt nicht", () => {
  const a = { system: "s", prompt: "Heute ist Montag. Tu es.", bild: Buffer.from("x"), name: "l-1", heute: "Montag" };
  assert.equal(speicherSchluessel(a), speicherSchluessel({ ...a, prompt: "Heute ist Dienstag. Tu es.", heute: "Dienstag" }));
  for (const o of [{ bild: Buffer.from("y") }, { name: "l-2" }, { system: "t" }, { prompt: "Anders" }]) assert.notEqual(speicherSchluessel(a), speicherSchluessel({ ...a, ...o }));
});

test("Seiten: nur eigene Adressen, nichts Auslösendes, je Vorlage eine", () => {
  const b = "http://localhost:3000/a";
  assert.equal(seiteNormalisieren("/b?utm_source=x#oben", b), "http://localhost:3000/b");
  for (const h of ["https://fremd.de/", "/logout", "/termin/l%C3%B6schen/3", "/datei.pdf", "mailto:a@b.de", "javascript:void 0"]) assert.equal(seiteNormalisieren(h, b), null, h);
  const u = (p) => `http://localhost:3000${p}`;
  const { gewaehlt, ausgelassen } = seitenWaehlen(["/", "/termin/1", "/termin/2", "/blog/a", "/blog/b", "/blog/c", "/blog/d", "/"].map(u));
  assert.deepEqual(gewaehlt, ["/", "/termin/1", "/blog/a", "/blog/b", "/blog/c"].map(u));
  assert.deepEqual(ausgelassen.map((x) => x.grund), ["gleiche Vorlage", "gleicher Ordner"]);
  assert.equal(seitenWaehlen([1, 2, 3].map((i) => u(`/s${"x".repeat(i)}`)), { hoechstens: 2 }).gewaehlt.length, 2);
});

test("Grenzen: Verstöße je Seite, Tippfehler fallen auf", () => {
  const lauf = { url: "/", geraet: "handy", persona: "sara-30", ladezeitMs: 4000, ergebnis: { punkte: 60, befunde: [{ art: "kontrast", schwere: "hoch" }, { art: "kontrast", schwere: "mittel" }] } };
  assert.deepEqual(grenzenPruefen([lauf], { hoch: 0, mittel: 1, punkte: 70, ladezeitMs: 3000, arten: { kontrast: 1 } }).map((v) => v.grenze), ["Befunde „hoch“", "Punkte", "Ladezeit", "Befund „kontrast“"]);
  assert.deepEqual(grenzenPruefen([lauf], { hoch: 1 }), []);
  assert.throws(() => grenzenNormalisieren({ hohe: 0 }), /Unbekannte Grenze/);
  assert.throws(() => grenzenNormalisieren({ hoch: "0" }), /Zahl/);
});
