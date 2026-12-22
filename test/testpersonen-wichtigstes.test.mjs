import test from "node:test";
import assert from "node:assert/strict";
import { bewerten, berichtMd, lesbarkeit, personasLaden, personaVollstaendig } from "../src/testpersonen-regeln.mjs";
import { wichtigstes, wichtigstesMd, wichtigstesZeilen } from "../src/testpersonen-wichtigstes.mjs";

const personas = (await personasLaden()).personas.map(personaVollstaendig);
const jonas = personas.find((p) => p.id === "jonas-18"), handy = jonas.geraete[0];
const b = (art, schwere, extra = {}) => ({ art, schwere, text: `Text ${art}`, vorschlag: `Tipp ${art}`, ...extra });
const lauf = (befunde, extra = {}) => ({ url: "u", persona: "jonas-18", geraet: "handy", ergebnis: { befunde, zeiten: { orientierung: 1 }, lesbarkeit: { genug: false } }, ...extra });
const ziel = (kante, i = 0) => ({ selektor: `#z${i}`, text: `Ziel ${i}`, name: "", x: 16, y: 500 + i * 60, w: 300, h: kante });
const messung = (extra) => ({ vw: 390, vh: 844, ziele: [], schriften: [], kontraste: [], woerterOben: 10, bloecke: 4, muster: {}, text: "", ueberlauf: 0, ladezeitMs: 500, titel: "T", ...extra });
const arten = (m) => bewerten(messung(m), jonas, handy, { vorbilder: null }).befunde.map((x) => x.art);

test("Wichtigstes: Schwere vor Sicherheit, höchstens drei, Geschmack und Modell nie dabei", () => {
  const w = wichtigstes([lauf([b("unruhe", "hoch"), b("geduld", "hoch"), b("auswahl", "mittel"), b("kontrast", "mittel"), b("ueberlauf", "hoch"), b("schrift", "mittel"), b("daumenzone", "niedrig")])]);
  assert.deepEqual(w.top.map((g) => g.art), ["ueberlauf", "kontrast", "schrift"]);
  assert.equal(w.klar, 4);
  assert.deepEqual(w.weitere.map((g) => g.art), ["auswahl", "daumenzone"]);
  assert.deepEqual(w.geschmack.map((g) => g.art).sort(), ["geduld", "unruhe"]);
});

test("Wichtigstes: gleiche Art einmal, der schwerste Lauf steht stellvertretend; Baseline blendet Bekanntes aus", () => {
  const laeufe = [lauf([b("kontrast", "mittel")]), lauf([b("kontrast", "hoch", { text: "schlimmer", baseline: "bekannt" })], { persona: "sara-30" })];
  const [g, ...rest] = wichtigstes(laeufe).top;
  assert.equal(rest.length, 0); assert.equal(g.befund.text, "schlimmer"); assert.equal(g.laeufe.length, 2);
  assert.equal(wichtigstes([laeufe[1]], { nurNeu: true }).top.length, 0);
});

test("Wichtigstes: gemessene Korrektur vor allgemeinem Tipp, Bild nur im eigenen Bericht", () => {
  const l = lauf([b("kontrast", "hoch")], { korrekturen: [{ art: "kontrast", titel: "K", aenderungen: [{ wo: "h1", von: "#aaa", nach: "#595959" }] }], bilder: { ausschnitte: { kontrast: "k.png" } } });
  const md = wichtigstesMd([l], { personas }).join("\n");
  assert.match(md, /### 1\. Text kontrast/); assert.match(md, /h1: #aaa → \*\*#595959\*\*/); assert.ok(!md.includes("Tipp kontrast")); assert.ok(md.includes("(k.png)"));
  assert.ok(!wichtigstesMd([l], { bilder: false }).join("\n").includes("k.png"));
  assert.match(wichtigstesZeilen([l])[1], /1\. Text kontrast\n +Ändern: h1 → #595959/);
  assert.deepEqual(wichtigstesZeilen([lauf([])]), ["Keine klaren Probleme gefunden."]);
});

test("Bericht: das Wichtigste steht vor den eingeklappten Einzelheiten", () => {
  const md = berichtMd([lauf([b("kontrast", "hoch"), b("farblos", "niedrig")])], { personas });
  const orte = ["## Das Wichtigste", "Geschmack und Modellwerte (1)", "Messwerte, Design-Regeln", "Einzelheiten je Testperson", "Parametrisierte Heuristik"].map((s) => md.indexOf(s));
  assert.ok(orte.every((x, i) => x > 0 && (i === 0 || x > orte[i - 1])), orte.join(","));
  assert.equal(md.split("<details>").length, md.split("</details>").length);
});

test("Zielgröße: unter 44 px klar zu klein, 44 px nur ein leichter Hinweis, 56 px ohne Befund", () => {
  const e = (kante) => bewerten(messung({ ziele: [ziel(kante), ziel(kante, 1)] }), jonas, handy, { vorbilder: null }).befunde.find((x) => x.art === "zielgroesse");
  assert.equal(e(30).schwere, "hoch"); assert.match(e(30).text, /kleiner als 44 px \(7,3 mm\)/);
  assert.equal(e(43.8).schwere, "niedrig"); assert.match(e(44).text, /geschätzt bis \d+ % Fehltaps/);
  assert.equal(e(56), undefined);
});

test("Beschriftungen sind keine Sätze: Lesbarkeit wird dort nicht bewertet", () => {
  assert.equal(lesbarkeit("Benachrichtigungseinstellungen\nKalenderansicht\n".repeat(20)).genug, false);
  assert.equal(lesbarkeit("Das ist ein ganz normaler Satz. ".repeat(6)).genug, true);
});

test("Formular: keine Leiste unten, keine Hauptaktion und kein „zu leer“; dieselbe Messung als App meldet es", () => {
  const m = { ziele: Array.from({ length: 8 }, (_, i) => ziel(60, i)), hervorhebung: { laut: [], bewegt: 0 }, aesthetik: { farbigkeit: 6, komplexitaet: 1 },
    design: { blick: [1, 2, 3].map((nr) => ({ nr, text: `Feld ${nr}`, interaktiv: false })) } };
  const nur = ["gewohnheit-navigation", "keine-hauptaktion", "leer", "hauptaktion-untergeht"];
  const app = arten({ ...m, typ: "app" }), formular = arten({ ...m, typ: "formular" });
  for (const a of nur) { assert.ok(app.includes(a), `App: ${a}`); assert.ok(!formular.includes(a), `Formular: ${a}`); }
});

test("Feld ohne Beschriftung wird nicht doppelt gemeldet, andere Felder schon", () => {
  const axe = (selektor) => [{ id: "label", wirkung: "critical", hilfe: "H", beschreibung: "B", link: "L", anzahl: 1, stellen: [{ text: "", selektor }] }];
  const m = (selektor) => ({ ziele: [{ ...ziel(60), text: "", selektor: "#agb" }], axe: axe(selektor) });
  assert.ok(!arten(m("#agb")).includes("barriere-label")); assert.ok(arten(m("#agb")).includes("ohne-namen"));
  assert.ok(arten(m("#anderes")).includes("barriere-label"));
});
