import { test } from "node:test";
import assert from "node:assert/strict";
import { Script } from "node:vm";
import { appMitFehler, einbau, fehlerPruefen, messlatteAuswerten, messlatteMd, messlattePlan, messlatteVergleichen, signale, treffer } from "../src/messlatte-regeln.mjs";

const APP = { id: "probe", name: "Probe", aufgaben: { anlegen: {}, abhaken: {} } };
const fehler = (mehr = {}) => ({ id: "knopf-weg", titel: "Knopf weg", satz: "ueben", aufgabe: "anlegen", css: "button{display:none}", erwartet: { arten: ["erfolg", "fehltap"], stelle: "Neu" }, nachweis: async () => true, ...mehr });

/** Ein Lauf, wie ihn der Schwarm liefert. */
const lauf = (i, { erreicht = true, schritte = 2, fehltap = null, kostenUsd = 0.1 } = {}) => ({
  app: { id: "probe", name: "Probe" }, aufgabe: "anlegen", persona: { id: `p${i}`, name: `P${i}` }, erreicht, kostenUsd,
  verlauf: fehltap ? [{ aktion: "tippe", name: fehltap, fehltap: true }] : [{ aktion: "tippe", name: "Neu", wirkung: "ansicht" }],
  auswertung: { erreicht, schritte, wirkungsgrad: erreicht ? 1 : null }, kennzahlen: {},
});
const drei = (o) => [1, 2, 3].map((i) => lauf(i, o));

test("fehlerPruefen: gute Liste geht durch, Lücken werden benannt", () => {
  assert.equal(fehlerPruefen([fehler()], APP).length, 1);
  assert.throws(() => fehlerPruefen([], APP), /leer/);
  assert.throws(() => fehlerPruefen([fehler(), fehler()], APP), /doppelt/);
  assert.throws(() => fehlerPruefen([fehler({ aufgabe: "fliegen" })], APP), /fliegen/);
  assert.throws(() => fehlerPruefen([fehler({ satz: "x" })], APP), /satz/);
  assert.throws(() => fehlerPruefen([fehler({ erwartet: { arten: ["unsinn"] } })], APP), /arten/);
  assert.throws(() => fehlerPruefen([fehler({ css: "" })], APP), /css oder skript/);
  assert.throws(() => fehlerPruefen([fehler({ nachweis: null })], APP), /nachweis/);
});

test("einbau ist gültiges JavaScript; appMitFehler behält Kennung und eigene Kontext-Einrichtung", async () => {
  assert.doesNotThrow(() => new Script(einbau(fehler({ skript: "window.x = 1;" })))); // nur übersetzen, nicht ausführen
  const aufrufe = [];
  const app = { ...APP, kontext: async () => aufrufe.push("app") };
  const neu = appMitFehler(app, fehler());
  await neu.kontext({ addInitScript: async ({ content }) => aufrufe.push(content.includes("display:none") ? "fehler" : "?") });
  assert.deepEqual(aufrufe, ["app", "fehler"]);
  assert.equal(neu.id, "probe");
});

test("signale: gleiche Läufe melden nichts, Einbrüche und neue Befunde schon", () => {
  assert.deepEqual(signale(drei(), drei()), []);
  const kaputt = drei({ erreicht: false, schritte: 6, fehltap: "Neu" });
  const arten = signale(drei(), kaputt).map((s) => s.art).sort();
  assert.deepEqual(arten, ["abbruch", "erfolg", "fehltap", "schritte"]);
  // Ein Befund von nur einem Tester ist kein Signal.
  assert.deepEqual(signale(drei(), [lauf(1, { fehltap: "Neu" }), lauf(2), lauf(3)]), []);
  // Was schon in der Basis auffiel, ist nicht neu.
  assert.ok(!signale([lauf(1, { fehltap: "Neu" }), lauf(2), lauf(3)], drei({ fehltap: "Neu" })).some((s) => s.art === "fehltap"));
});

test("treffer: Stelle zählt mehr als Aufgabe, falsche Stelle zählt nicht", () => {
  assert.equal(treffer(fehler(), [{ art: "fehltap", stelle: "Neu anlegen" }]), "stelle");
  assert.equal(treffer(fehler(), [{ art: "erfolg", stelle: null }]), "aufgabe");
  assert.equal(treffer(fehler(), [{ art: "fehltap", stelle: "Menü" }]), null);
  assert.equal(treffer(fehler(), [{ art: "umweg", stelle: "Neu" }]), null);
});

test("messlatteAuswerten: Quote je Satz, A/A, unsichtbare Fehler und Kosten", () => {
  const liste = [
    fehler(),
    fehler({ id: "still", titel: "Still", satz: "pruef" }),
    fehler({ id: "neuladen", titel: "Neuladen", satz: "pruef", nichtSichtbar: "lädt nie neu" }),
  ];
  const fassungen = { "a1|anlegen": drei(), "a2|anlegen": drei(), "f|knopf-weg": drei({ erreicht: false }), "f|still": drei() };
  const e = messlatteAuswerten({ fehler: liste, fassungen });
  assert.deepEqual(e.zeilen.map((z) => z.stand), ["gefunden (nur Aufgabe)", "nicht gefunden", "unsichtbar"]);
  assert.deepEqual(e.quote, { alle: { gefunden: 1, von: 3 }, ueben: { gefunden: 1, von: 1 }, pruef: { gefunden: 0, von: 2 } });
  assert.deepEqual([e.fehlalarm.vergleiche, e.fehlalarm.mitAlarm], [2, 0]);
  assert.deepEqual([e.aufwand.laeufe, e.aufwand.kostenUsd, e.aufwand.kostenJeTrefferUsd], [12, 1.2, 1.2]);
  const md = messlatteMd(e, { bedingungen: ["Probe"] });
  assert.match(md, /Trefferquote:\*\* 1 von 3/);
  assert.match(md, /unsichtbar: lädt nie neu/);
});

test("messlatteAuswerten: nur ein Teil gemessen zählt nicht in die Quote; A/A-Rauschen wird sichtbar", () => {
  const liste = [fehler(), fehler({ id: "offen", titel: "Offen" })];
  const e = messlatteAuswerten({ fehler: liste, fassungen: { "a1|anlegen": drei(), "a2|anlegen": drei({ erreicht: false }), "f|knopf-weg": drei({ erreicht: false }) } });
  assert.equal(e.zeilen[1].stand, "nicht gemessen");
  assert.deepEqual(e.quote.alle, { gefunden: 1, von: 1 });
  assert.equal(e.fehlalarm.mitAlarm, 1);
  assert.equal(e.zeilen[0].zufall, 1);
});

test("messlatteVergleichen: nur mehr Treffer im Prüfsatz (oder billiger) ohne mehr Fehlalarme zählt", () => {
  const e = (gefunden, mitAlarm = 0, kostenUsd = 5) => ({ quote: { pruef: { gefunden, von: 4 } }, fehlalarm: { vergleiche: 8, mitAlarm }, aufwand: { kostenUsd } });
  assert.equal(messlatteVergleichen(e(1), e(2)).zaehlt, true);
  assert.equal(messlatteVergleichen(e(1), e(1, 0, 3)).zaehlt, true);
  assert.equal(messlatteVergleichen(e(1), e(1)).zaehlt, false);
  assert.equal(messlatteVergleichen(e(1), e(3, 2)).zaehlt, false);
});

test("messlattePlan: A/A je Aufgabe, je sichtbarem Fehler eine Fassung", () => {
  const liste = [fehler(), fehler({ id: "b" }), fehler({ id: "c", aufgabe: "abhaken" }), fehler({ id: "d", nichtSichtbar: "x" })];
  const personas = [{ werte: {} }, { werte: {} }, { werte: {} }];
  const p = messlattePlan({ fehler: liste, personas });
  assert.equal(p.fassungen.length, 2 * 2 + 3);
  assert.equal(p.laeufe, 21);
  assert.equal(p.unsichtbar, 1);
  assert.ok(p.schaetzungTypUsd > 0 && p.schaetzungMaxUsd > p.schaetzungTypUsd);
});
