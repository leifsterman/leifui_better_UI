import { test } from "node:test";
import assert from "node:assert/strict";
import { aufmerksamkeitsKarte, blickverlauf, blickZiele, subbandEntropie, layoutMetriken, korrekturen, sicherheitVonArt, stellenFuer, SKALA_SCHRIFT } from "../src/testpersonen-design.mjs";
import { bewerten, personasLaden, personaVollstaendig, bereichVonArt, berichtMd, POLITUR } from "../src/testpersonen-regeln.mjs";

const bild = (w, h, f) => { const px = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = f(x, y); px.set([r, g, b, 255], (y * w + x) * 4); } return px; };

test("Aufmerksamkeit: ein roter Knopf auf weißer Fläche zieht den ersten Blick", () => {
  const w = 100, h = 160;
  const px = bild(w, h, (x, y) => (x >= 60 && x < 80 && y >= 100 && y < 112 ? [220, 30, 30] : [250, 250, 250]));
  const k = aufmerksamkeitsKarte(px, w, h);
  const [erster] = blickverlauf(k, 3);
  assert.ok(Math.abs(erster.x * w - 70) < 14 && Math.abs(erster.y * h - 106) < 14, JSON.stringify(erster));
  assert.equal(blickverlauf(aufmerksamkeitsKarte(bild(w, h, () => [240, 240, 240]), w, h), 3).length, 0, "leere Fläche hat keinen Blickpunkt");
  const ziele = blickZiele([erster], [{ x: 0, y: 0, w: 390, h: 844, text: "Seite" }, { x: 234, y: 527, w: 78, h: 60, text: "Los", interaktiv: true }], 390, 844);
  assert.equal(ziele[0].text, "Los"); assert.ok(ziele[0].interaktiv);
  // Zwei Blickpunkte auf demselben Knopf zählen als ein Blick.
  const doppelt = blickZiele([{ x: 0.62, y: 0.63 }, { x: 0.78, y: 0.66 }, { x: 0.1, y: 0.1 }], [{ x: 234, y: 527, w: 78, h: 60, text: "Los", interaktiv: true }, { x: 20, y: 70, w: 60, h: 30, text: "Logo" }], 390, 844);
  assert.deepEqual(doppelt.map((z) => `${z.nr}:${z.text}`), ["1:Los", "2:Logo"]);
});

test("Unordnung: flache Fläche ≈ 0, Rauschen und Muster deutlich höher", () => {
  const flach = subbandEntropie(bild(64, 64, () => [200, 200, 200]), 64, 64);
  let s = 7; const zufall = () => { s = (s * 16807) % 2147483647; return s % 256; };
  const laut = subbandEntropie(bild(64, 64, () => { const v = zufall(); return [v, v, v]; }), 64, 64);
  const streifen = subbandEntropie(bild(64, 64, (x) => (x % 2 ? [0, 0, 0] : [255, 255, 255])), 64, 64);
  assert.equal(flach, 0);
  assert.ok(laut > 3 && laut > streifen && streifen >= 0, `${laut} ${streifen}`);
});

test("Layout: Balance, Symmetrie und Fluchtlinien (nur Zeilenanfänge)", () => {
  const sym = [{ x: 20, y: 100, w: 100, h: 50 }, { x: 270, y: 100, w: 100, h: 50 }, { x: 145, y: 400, w: 100, h: 40 }, { x: 20, y: 700, w: 100, h: 50 }, { x: 270, y: 700, w: 100, h: 50 }];
  const m = layoutMetriken(sym, 390, 844);
  assert.ok(m.balance > 0.6, String(m.balance)); assert.equal(m.symmetrie, 1);
  assert.ok(layoutMetriken([{ x: 0, y: 0, w: 120, h: 300 }, { x: 0, y: 320, w: 120, h: 300 }], 390, 844).balance < 0.6);
  // Menüpunkte nebeneinander: nur der erste ist ein Zeilenanfang.
  const menue = [0, 80, 160, 240].map((x) => ({ x: x + 16, y: 20, w: 60, h: 30 }));
  assert.equal(layoutMetriken([...menue, { x: 16, y: 80, w: 300, h: 20 }, { x: 17, y: 120, w: 300, h: 20 }, { x: 40, y: 160, w: 300, h: 20 }], 390, 844).fluchtlinien, 2);
});

test("Korrekturen wie ein Design-Linter: Stelle, Ist- und Zielwert", () => {
  const knopf = (stil, text) => ({ stil, text, selektor: "button", box: { x: 0, y: 0, w: 80, h: 40 } });
  const g = {
    knoepfe: [knopf("r8 h44 f16 w600 bg#2255ff b0", "Los"), knopf("r8 h44 f16 w600 bg#2255ff b0", "Weiter"), knopf("r4 h40 f16 w600 bg#2255ff b0", "Speichern"), knopf("r8 h44 f14 w400 bg#ff0000 b0", ""), knopf("r0 h36 f16 w400 bg- b1", "Abbrechen"), knopf("r0 h36 f16 w400 bg- b1", "Zurück"), knopf("r20 h36 f16 w400 bg- b2", "Mehr")],
    schriftgroessen: [11, 13, 14, 15, 16, 17, 21, 28],
    abstaende: [...Array(20).fill(15), ...Array(10).fill(16), ...Array(5).fill(7)],
    farben: ["#ff0000", "#00aa00", "#0000ff", "#ff9900", "#aa00ff", "#00cccc", "#ee1111"].map((farbe, i) => ({ farbe, flaeche: 1000 - i * 50 })),
    schatten: [{ x: 0, y: 4, unschaerfe: 8, selektor: "a" }, { x: 0, y: 4, unschaerfe: 8, selektor: "b" }, { x: 0, y: -4, unschaerfe: 8, selektor: "c", box: { x: 1, y: 1, w: 9, h: 9 } }],
    kantenElemente: [{ x: 16, text: "A" }, { x: 16, text: "B" }, { x: 18, text: "C" }, { x: 40, text: "D" }, { x: 40, text: "E" }, { x: 43, text: "F" }],
    engPaare: [1, 2, 3].map((i) => ({ a: `K${i}`, b: `L${i}`, luecke: 2 })),
  };
  const k = Object.fromEntries(korrekturen(g).map((x) => [x.art, x]));
  const kn = k["knoepfe-uneinheitlich"].aenderungen;
  assert.ok(kn.some((a) => a.wo.startsWith("„Speichern“") && a.von === "Ecken 4, Höhe 40" && a.nach === "Ecken 8, Höhe 44"));
  assert.ok(kn.some((a) => a.wo.startsWith("„Mehr“") && a.von.includes("Ecken 20")));
  assert.ok(!kn.some((a) => a.wo.includes("ohne Text") && a.von.includes("Schrift")), "Symbolknöpfe ohne Text: Schrift egal");
  assert.ok(k.schriftgroessen.aenderungen.some((a) => a.von === "15 px" && SKALA_SCHRIFT.includes(parseInt(a.nach))));
  assert.deepEqual(k.abstaende.aenderungen[0], { wo: "20× verwendet", von: "15 px", nach: "16 px" });
  assert.equal(k["zu-viele-farben"].aenderungen.length >= 3, true);
  assert.equal(k["schatten-richtung"].aenderungen[0].wo, "c");
  assert.deepEqual(k.ausrichtung.aenderungen.map((a) => `${a.wo} ${a.nach}`), ["„C“ 16 px", "„F“ 40 px"]);
  assert.equal(k["zu-eng"].aenderungen.length, 3);
  assert.deepEqual(korrekturen({ knoepfe: [knopf("r8 h44 f16 w600 bg#2255ff b0", "Los")] }), []);
});

test("Sicherheit je Befund und Stellen für das markierte Bild", () => {
  assert.equal(sicherheitVonArt("kontrast"), "sicher");
  assert.equal(sicherheitVonArt("unruhe"), "hinweis");
  assert.equal(sicherheitVonArt("abstaende"), "wahrscheinlich");
  const ziele = [{ text: "Web-App öffnen", name: "", x: 10, y: 20, w: 100, h: 44 }];
  assert.deepEqual(stellenFuer({ art: "zu-viele-hervorhebungen", beispiele: ["Web-App öffnen"] }, { ziele }), [{ x: 10, y: 20, w: 100, h: 44 }]);
  assert.deepEqual(stellenFuer({ art: "zu-eng" }, { korr: [{ art: "zu-eng", aenderungen: [{ box: { x: 1, y: 2, w: 3, h: 4 } }] }] }), [{ x: 1, y: 2, w: 3, h: 4 }]);
});

test("Bewerten mit Designmessung: Hauptaktion geht unter, Layout, Bericht mit Messwerten und Änderungen", async () => {
  const personas = (await personasLaden()).personas.map(personaVollstaendig);
  const jonas = personas.find((p) => p.id === "jonas-18"), handy = jonas.geraete[0];
  const messung = { vw: 390, vh: 844, ziele: [], schriften: [], kontraste: [], woerterOben: 40, bloecke: 4, muster: {}, text: "Ein ruhiger Text für alle. ".repeat(20), ueberlauf: 0, ladezeitMs: 800, titel: "T",
    design: { unordnung: 4.2, layout: { elemente: 12, fluchtlinien: 14, balance: 0.3, symmetrie: 0.2 }, blick: [{ nr: 1, text: "Großes Bild", interaktiv: false }, { nr: 2, text: "Logo", interaktiv: false }, { nr: 3, text: "Überschrift", interaktiv: false }] } };
  const e = bewerten(messung, jonas, handy);
  const arten = e.befunde.map((b) => b.art);
  for (const a of ["hauptaktion-untergeht", "unausgewogen", "viele-fluchtlinien", "unordnung"]) assert.ok(arten.includes(a), a);
  assert.equal(bereichVonArt("hauptaktion-untergeht"), "verstehen");
  assert.ok(POLITUR.includes("unausgewogen"));
  assert.ok(e.befunde.every((b) => b.sicherheit));
  const md = berichtMd([{ url: "u", persona: "jonas-18", geraet: "handy", ergebnis: e, design: messung.design, weissraum: 0.5, bilder: { markiert: "m.png", blick: "b.png" }, korrekturen: [{ titel: "Abstände ins 4-px-Raster legen", aenderungen: [{ wo: "3× verwendet", von: "15 px", nach: "16 px" }] }] }], { personas: [jonas] });
  for (const s of ["**Messwerte:** Unordnung 4,2", "**Blickverlauf (Modell):** 1. „Großes Bild“", "![Befunde markiert](m.png)", "**Konkrete Änderungen:**", "15 px → **16 px**", "○ **mittel**", "Sicherheit je Befund"]) assert.ok(md.includes(s), s);
});

test("UIClip: Beschreibung auf Englisch, Ergebnisse je Bild eintragen, Bericht zeigt Note und Hinweise", async () => {
  const { uiclipBeschreibung, uiclipAnwenden } = await import("../src/testpersonen-regeln.mjs");
  const personas = (await personasLaden()).personas.map(personaVollstaendig);
  const jonas = personas.find((p) => p.id === "jonas-18"), handy = jonas.geraete[0];
  const ergebnis = bewerten({ vw: 390, vh: 844, ziele: [], schriften: [], kontraste: [], woerterOben: 40, bloecke: 4, muster: {}, text: "Text. ".repeat(40), ueberlauf: 0, ladezeitMs: 800, titel: "T" }, jonas, handy);
  const l = { url: "u", persona: "jonas-18", geraet: "handy", titel: "Leifplanner – Dein Planer ✓", bild: "a.png", ergebnis };
  assert.match(uiclipBeschreibung(l), /^mobile .+, Leifplanner  Dein Planer $/);
  const b = { ...l, bild: "b.png" };
  assert.equal(uiclipAnwenden([l, b], [{ bild: "a.png", qualitaet: 0.62, tipps: [{ fehler: "zu kleine Schrift", wert: 1.2 }] }, { bild: "b.png", fehler: "kaputt" }]), 1);
  assert.deepEqual(b.uiclip, { fehler: "kaputt" });
  const md = berichtMd([l], { personas: [jonas] });
  assert.ok(md.includes("**Gelernte Designqualität (UIClip, ○ Hinweis):** 0,62 von 1 · am ehesten: zu kleine Schrift"));
});

test("Stil erkennen und Schattenlogik: Neo-Brutalismus mit Stilbruch, Versatz-Stufen, Randstärken, Höhenlogik", async () => {
  const { stilErkennen, schattenLogik } = await import("../src/testpersonen-design.mjs");
  const h = (x, y, extra = {}) => ({ x, y, unschaerfe: 0, farbe: "#111111", alpha: 1, z: 0, fest: false, selektor: `k${x}${y}`, box: { x: 0, y: 0, w: 10, h: 10 }, ...extra });
  const g = { schatten: [h(4, 4), h(6, 6), h(3, 5), h(8, 2), h(4, 4), { x: 0, y: 8, unschaerfe: 24, farbe: "#000000", alpha: 0.25, selektor: "weich1" }, { x: 0, y: 4, unschaerfe: 16, farbe: "#000000", alpha: 0.2, selektor: "weich2" }, h(1, 1, { fest: true, z: 50, selektor: "#menue" })],
    raender: [2, 3, 3, 4, 3, 3].map((breite) => ({ breite, dunkel: true })), glas: 0 };
  const stil = stilErkennen(g);
  assert.equal(stil.stil, "neo-brutalismus");
  const arten = schattenLogik(g, stil).map((b) => b.art);
  for (const a of ["schatten-stilbruch", "hoehen-logik", "schatten-laenge", "rand-staerke"]) assert.ok(arten.includes(a), a);
  assert.ok(schattenLogik(g, stil).find((b) => b.art === "hoehen-logik").beispiele.includes("#menue"));
  // Sauberer Neo-Brutalismus: eine Stufe, eine Farbe, eine Randstärke → keine Befunde.
  const sauber = { schatten: [h(4, 4), h(4, 4), h(4, 4), h(8, 8, { fest: true, z: 10 })], raender: [3, 3, 3].map((breite) => ({ breite, dunkel: true })) };
  assert.deepEqual(schattenLogik(sauber, stilErkennen(sauber)), []);
  assert.equal(stilErkennen({ schatten: [{ x: 0, y: 4, unschaerfe: 12 }, { x: 0, y: 2, unschaerfe: 8 }, { x: 0, y: 8, unschaerfe: 24 }] }).stil, "weich");
  assert.equal(stilErkennen({ schatten: [], glas: 3 }).stil, "glas");
  assert.equal(stilErkennen({ schatten: [] }).stil, "flach");
});

test("Momente: Menü, Tastatur, Fokus und Druck werden zu Befunden; Neo-Druck muss in den Schatten sinken", async () => {
  const personas = (await personasLaden()).personas.map(personaVollstaendig);
  const jonas = personas.find((p) => p.id === "jonas-18"), handy = jonas.geraete[0];
  const basis = { vw: 390, vh: 844, ziele: [], schriften: [], kontraste: [], woerterOben: 40, bloecke: 4, muster: {}, text: "Ruhiger Text. ".repeat(30), ueberlauf: 0, ladezeitMs: 800, titel: "T" };
  const ruhe = { tx: 0, ty: 0, sx: 4, sy: 4, blur: 0, bg: "a", rand: "r", schatten: "4px 4px 0", deck: "1", filter: "none" };
  const momente = {
    menue: { vorhanden: true, knopf: "Menü", ariaVorher: null, ariaNachher: null, geoeffnet: true, schliessenKnopf: false, escapeSchliesst: false, hintergrundScrollt: true, animationen: [{ dauer: 900, verzoegerung: 0, props: ["left"], ziel: "#menue" }], animationenReduziert: [{ dauer: 900, props: ["left"], ziel: "#menue" }] },
    tastatur: { vorhanden: true, feld: "Nachricht", sichtbar: true, verdecktVon: "div.leiste", leisteUeberTastatur: 64, abschickenSichtbar: false, danach: { bewegt: 10, gesamt: 20, max: 30, scrollX: 0 } },
    fokus: { geprueft: 6, ohneSichtbarenFokus: [1, 2, 3].map((i) => ({ name: `L${i}`, box: { x: 0, y: 0, w: 9, h: 9 } })) },
    druck: { vorhanden: true, knopf: "Los", box: { x: 0, y: 0, w: 9, h: 9 }, ruhe, gedrueckt: { ...ruhe, tx: 4, ty: 4 }, drueber: { ...ruhe, tx: -2, ty: -2 } },
  };
  const e = bewerten({ ...basis, momente, design: { stil: { stil: "neo-brutalismus" } } }, jonas, handy);
  const arten = e.befunde.map((b) => b.art);
  for (const a of ["menue-ohne-zustand", "menue-escape", "menue-ohne-schliessen", "hintergrund-scrollt", "animation-langsam", "animation-layout", "bewegung-trotz-reduziert", "eingabe-verdeckt", "leiste-ueber-tastatur", "abschicken-versteckt", "springt-nach-tastatur", "fokus-unsichtbar", "druck-schattenlogik", "hover-schattenlogik"]) assert.ok(arten.includes(a), a);
  assert.equal(e.befunde.find((b) => b.art === "fokus-unsichtbar").schwere, "hoch");
  assert.equal(bereichVonArt("eingabe-verdeckt"), "momente");
  assert.equal(e.bereiche.momente.ampel, "rot");
  // Ein Aufklapper im Seitenfluss ist kein Menü, das Esc schließen müsste.
  const aufklapper = bewerten({ ...basis, momente: { menue: { ...momente.menue, ueberlagert: false } } }, jonas, handy).befunde.map((b) => b.art);
  assert.ok(!aufklapper.includes("menue-escape"), aufklapper.join());
  // Richtig gemacht: Knopf sinkt um genau den Versatz ein, Schatten verschwindet; Anheben vergrößert den Schatten passend.
  const richtig = { ...momente.druck, gedrueckt: { ...ruhe, tx: 4, ty: 4, sx: 0, sy: 0, schatten: "0 0 0" }, drueber: { ...ruhe, tx: -2, ty: -2, sx: 6, sy: 6, schatten: "6px 6px 0" } };
  const ok = bewerten({ ...basis, momente: { druck: richtig }, design: { stil: { stil: "neo-brutalismus" } } }, jonas, handy).befunde.map((b) => b.art);
  assert.ok(!ok.some((a) => /schattenlogik|druckfeedback/.test(a)), ok.join());
  const nichts = bewerten({ ...basis, momente: { druck: { ...momente.druck, gedrueckt: { ...ruhe } } } }, jonas, handy).befunde.map((b) => b.art);
  assert.ok(nichts.includes("kein-druckfeedback"));
});

test("Minimal und mächtig: wenig sichtbar, eine Hauptaktion, Ruhe, viel erreichbar", async () => {
  const { minimalCheck } = await import("../src/testpersonen-regeln.mjs");
  const personas = (await personasLaden()).personas.map(personaVollstaendig);
  const jonas = personas.find((p) => p.id === "jonas-18"), handy = jonas.geraete[0];
  const ergebnis = bewerten({ vw: 390, vh: 844, ziele: [], schriften: [], kontraste: [], woerterOben: 40, bloecke: 4, muster: {}, text: "Ruhiger Text. ".repeat(30), ueberlauf: 0, ladezeitMs: 800, titel: "T" }, jonas, handy);
  const aufgabe = (ergebnisText, n) => ({ aufgabe: "x", ergebnis: ergebnisText, schritte: Array(n).fill({ text: "s" }), zeit: 2 });
  const gut = { url: "u", geraet: "handy", ergebnis: { ...ergebnis, befunde: [] }, weissraum: 0.6, kennzahlen: { aktionen: 5, laut: 1, bunte: 2 }, design: { unordnung: 2.4 }, aufgaben: [aufgabe("gefunden", 2), aufgabe("gefunden (Umweg)", 3)], momente: { menue: { vorhanden: true, knopf: "Menü", geoeffnet: true, schliessenKnopf: true, ariaNachher: "true" } } };
  assert.deepEqual(minimalCheck([gut]).map((r) => r.stand), ["gut", "gut", "gut", "gut", "gut", "gut"]);
  const voll = { ...gut, kennzahlen: { aktionen: 30, laut: 4, bunte: 6 }, weissraum: 0.2, design: { unordnung: 3.8 }, aufgaben: [aufgabe("verloren", 0), aufgabe("verloren", 0)], momente: { menue: { vorhanden: true, knopf: "≡", geoeffnet: false } } };
  assert.deepEqual(minimalCheck([voll]).map((r) => r.stand), ["problem", "problem", "problem", "problem", "problem", "gut"]);
  assert.equal(minimalCheck([{ url: "u", geraet: "handy", ergebnis }])[0].stand, "offen");
  assert.ok(berichtMd([gut], { personas: [jonas] }).includes("## Minimal und mächtig"));
});

test("Soll-Abgleich: Werte neben den eigenen Tokens, Treue je Art, Korrektur auf die nächste Variable", async () => {
  const { tokenAbgleich, tokenArt, tokensAusDatei, korrekturen } = await import("../src/testpersonen-design.mjs");
  assert.equal(tokenArt("--radius-m", null), "radius");
  assert.equal(tokenArt("--fs-h3", null), "schrift");
  assert.equal(tokenArt("--space-2", null), "abstand");
  assert.equal(tokenArt("--shadow-1", null), "schatten");
  assert.equal(tokenArt("--accent", "#557a4f"), "farbe");
  assert.equal(tokenArt("--dauer", null), null);
  const box = { x: 1, y: 2, w: 3, h: 4 };
  const tokens = [
    { name: "--accent", art: "farbe", wert: "#557a4f" }, { name: "--ink", art: "farbe", wert: "#1d281f" },
    { name: "--r-s", art: "radius", wert: 4 }, { name: "--r-m", art: "radius", wert: 8 }, { name: "--r-l", art: "radius", wert: 16 },
    { name: "--gap", art: "abstand", wert: 20 }, { name: "--naht", art: "abstand", wert: 4 },
  ];
  const nutzung = {
    farbe: [{ wert: "#557a4f", anzahl: 6 }, { wert: "#587d53", anzahl: 1 }, { wert: "#5f8a57", anzahl: 2, beispiele: [{ selektor: "a.x", text: "Los", box }] }, { wert: "#e01b24", anzahl: 1 }, { wert: "#ffffff", anzahl: 9 }],
    radius: [{ wert: 8, anzahl: 4 }, { wert: 6, anzahl: 4, beispiele: [{ selektor: "button", text: "Speichern", box }] }],
    abstand: [{ wert: 13, anzahl: 9 }],
  };
  const ab = tokenAbgleich(tokens, nutzung);
  // ΔE ≤ 2,3 zählt als Treffer, knapp daneben als Verstoß, weit weg (Logo-Rot) und Weiß bleiben außen vor.
  assert.equal(ab.treue.farbe, 0.78);
  assert.equal(ab.treue.radius, 0.5);
  assert.equal(ab.treue.abstand, undefined, "zwei Abstands-Tokens sind keine Leiter");
  const farbe = ab.befunde.find((b) => b.art === "token-farbe");
  assert.match(farbe.text, /1 Farbwert liegt neben den eigenen Tokens/);
  assert.deepEqual(farbe.boxen, [box]);
  const k = ab.korrekturen.find((x) => x.art === "token-radius").aenderungen[0];
  assert.equal(k.von, "6 px");
  assert.match(k.nach, /^var\(--r-(s|m)\) = (4|8) px$/);
  assert.equal(ab.befunde.find((b) => b.art === "token-radius").schwere, "mittel");
  assert.deepEqual(tokenAbgleich([], nutzung), { treue: {}, befunde: [], korrekturen: [] });
  // Mit eigener Schriftleiter entfällt die allgemeine 12/14/16-Skala in den Korrekturen.
  const g = { schriftgroessen: [11, 13, 15, 17, 19, 21, 23, 25], tokens: [11, 13, 15].map((w, i) => ({ name: `--fs-${i}`, art: "schrift", wert: w })), nutzung: { schrift: [{ wert: 17, anzahl: 2 }] } };
  const ks = korrekturen(g);
  assert.ok(!ks.some((x) => x.art === "schriftgroessen"));
  assert.equal(ks.find((x) => x.art === "token-schrift").aenderungen[0].nach, "var(--fs-2) = 15 px");
  // Erratene, kaum genutzte Variablen zählen nicht – dann greift die allgemeine Skala wieder.
  const fremd = korrekturen({ ...g, tokensErraten: true, nutzung: { schrift: [{ wert: 17, anzahl: 20 }] } });
  assert.ok(fremd.some((x) => x.art === "schriftgroessen") && !fremd.some((x) => x.art === "token-schrift"));
  // Token-Dateien: CSS, flaches JSON, W3C-Format mit Verweisen.
  assert.deepEqual(tokensAusDatei(":root{ --a: #fff; /* x */ --r-m: .5rem }", "t.css"), { "--a": "#fff", "--r-m": ".5rem" });
  assert.deepEqual(tokensAusDatei('{"--a":"#fff"}', "t.json"), { "--a": "#fff" });
  assert.deepEqual(tokensAusDatei('{"farbe":{"akzent":{"$value":"#557a4f"},"knopf":{"$value":"{farbe.akzent}"}}}', "t.json"), { "--farbe-akzent": "#557a4f", "--farbe-knopf": "var(--farbe-akzent)" });
});

test("Baseline: bekannte Befunde einfrieren, nur neue und schlimmere melden, behobene zählen", async () => {
  const { baselineErstellen, baselineVergleichen, blockierendeBefunde, seitenSchluessel, befundMenge } = await import("../src/testpersonen-baseline.mjs");
  assert.equal(seitenSchluessel("http://localhost:8080/einstellungen?x=1"), "/einstellungen");
  assert.equal(seitenSchluessel("https://a.de/#/heute"), "/#/heute");
  assert.equal(befundMenge("12 verschiedene Knopfstile"), 12);
  const lauf = (befunde, url = "http://localhost:8080/") => ({ url, geraet: "handy", persona: "jonas-18", ergebnis: { befunde } });
  const alt = baselineErstellen([lauf([{ art: "knoepfe-uneinheitlich", schwere: "mittel", text: "6 verschiedene Knopfstile" }, { art: "kontrast", schwere: "mittel", text: "3 Texte zu blass" }, { art: "zu-eng", schwere: "niedrig", text: "4-mal zu eng" }])], { erstellt: "2026-12-12" });
  assert.equal(alt.erstellt, "2026-12-12");
  assert.deepEqual(alt.befunde["/|handy|jonas-18|kontrast"], { schwere: "mittel", menge: 3 });
  // Andere Adresse derselben Seite (Port) zählt gleich; Knöpfe 6 → 9 ist schlimmer, Kontrast gleich, zu-eng behoben, Überlauf neu.
  const jetzt = [lauf([{ art: "knoepfe-uneinheitlich", schwere: "mittel", text: "9 verschiedene Knopfstile" }, { art: "kontrast", schwere: "mittel", text: "3 Texte zu blass" }, { art: "ueberlauf", schwere: "hoch", text: "Seite 40 px breiter" }, { art: "leer", schwere: "niedrig", text: "Wenig Inhalt" }], "http://127.0.0.1:5000/")];
  const z = baselineVergleichen(jetzt, alt);
  assert.deepEqual({ neu: z.neu, schlimmer: z.schlimmer, bekannt: z.bekannt, behoben: z.behoben }, { neu: 2, schlimmer: 1, bekannt: 1, behoben: ["/|handy|jonas-18|zu-eng"] });
  assert.deepEqual(jetzt[0].ergebnis.befunde.map((b) => b.baseline), ["schlimmer", "bekannt", "neu", "neu"]);
  // Blockierend nur neu/schlimmer ab „mittel“: Überlauf und Knöpfe, nicht der leichte neue Befund.
  assert.deepEqual(blockierendeBefunde(jetzt).map((b) => b.art), ["knoepfe-uneinheitlich", "ueberlauf"]);
  // Höhere Schwere zählt als schlimmer, auch bei gleicher Menge.
  const hoeher = [lauf([{ art: "kontrast", schwere: "hoch", text: "3 Texte zu blass" }])];
  assert.equal(baselineVergleichen(hoeher, alt).schlimmer, 1);
  // Bericht: Kopfzeile und Markierung; mit nurNeu sind bekannte ausgeblendet.
  const personas = (await personasLaden()).personas.map(personaVollstaendig);
  const l = { ...jetzt[0], ergebnis: { ...jetzt[0].ergebnis, zeiten: { orientierung: 3 }, lesbarkeit: { genug: false } } };
  const md = berichtMd([l], { personas, baseline: z, nurNeu: true });
  assert.match(md, /\*\*Seit Baseline:\*\* 2 neu 🆕 · 1 schlimmer ⬆ · 1 bekannt · 1 behoben/);
  assert.match(md, /- 🆕 .*Seite 40 px breiter/);
  assert.ok(!md.includes("3 Texte zu blass"));
  assert.match(md, /1 bekannte Befunde ausgeblendet/);
});

test("Barrierefreiheit: axe-Regeln als Befunde ohne Doppelungen; Fokus-Sprünge gegen die Lesereihenfolge", async () => {
  const { barriereBefunde, fokusSpruenge, bereichVonArt } = await import("../src/testpersonen-regeln.mjs");
  const { sicherheitVonArt } = await import("../src/testpersonen-design.mjs");
  const befunde = [{ art: "kontrast" }];
  const neu = (schwere, art, text, extra) => befunde.push({ schwere, art, text, ...extra });
  const box = { x: 1, y: 2, w: 3, h: 4 };
  barriereBefunde([
    { id: "color-contrast", wirkung: "serious", hilfe: "Kontrast", beschreibung: "d", link: "u", anzahl: 4, stellen: [] },
    { id: "image-alt", wirkung: "critical", hilfe: "Abbildungen müssen einen Alternativtext besitzen.", beschreibung: "Bilder brauchen alt.", link: "https://dequeuniversity.com/rules/axe/4.14/image-alt", anzahl: 2, stellen: [{ selektor: "img", text: "", box }] },
    { id: "html-has-lang", wirkung: "serious", hilfe: "lang fehlt", beschreibung: "d", link: "u", anzahl: 1, stellen: [{ selektor: "html", text: "", box: null }] },
  ], befunde, neu);
  const arten = befunde.map((b) => b.art);
  assert.ok(!arten.includes("barriere-color-contrast"), "Kontrast prüft das eigene Modell schon");
  const alt = befunde.find((b) => b.art === "barriere-image-alt");
  assert.equal(alt.schwere, "hoch");
  assert.match(alt.text, /2×, axe „image-alt“/);
  assert.deepEqual(alt.boxen, [box]);
  assert.match(alt.vorschlag, /dequeuniversity/);
  assert.equal(befunde.find((b) => b.art === "barriere-html-has-lang").schwere, "mittel");
  assert.equal(bereichVonArt("barriere-image-alt"), "bedienen");
  assert.equal(sicherheitVonArt("barriere-label"), "sicher");
  // Fokus: rückwärts in einer Zeile und nach oben zählt, feste Leisten nicht.
  assert.deepEqual(fokusSpruenge([{ name: "A", x: 300, y: 10 }, { name: "B", x: 200, y: 10 }, { name: "C", x: 20, y: 400 }, { name: "D", x: 20, y: 100 }, { name: "Leiste", x: 10, y: 0, fest: true }, { name: "E", x: 20, y: 500 }]), ["„A“ → „B“", "„C“ → „D“"]);
  assert.deepEqual(fokusSpruenge([{ name: "A", x: 20, y: 10 }, { name: "B", x: 120, y: 10 }, { name: "C", x: 20, y: 80 }]), []);
});

test("Projektprofil: offene Fragen, Zielgruppe → Personas, Argumente", async () => {
  const { leeresProfil, offeneFragen, profilSetzen, profilZuArgumenten, zielgruppeZuordnen, projektErkennen } = await import("../src/testpersonen-profil.mjs");
  const leer = leeresProfil();
  assert.deepEqual(offeneFragen(leer).map((f) => f.feld), ["designziel", "zielgruppe", "stil"]);
  assert.deepEqual(zielgruppeZuordnen("16–20 Jahre, viel Handy").personas, ["jonas-18"]);
  assert.deepEqual(zielgruppeZuordnen("Büro, 35 bis 50, Desktop").geraete, ["desktop"]);
  const p = profilSetzen(leer, { designziel: "ultra-minimal", zielgruppe: "Schüler am Handy", schalter: { momente: false, unbekannt: true } });
  assert.deepEqual(p.bestaetigt.sort(), ["designziel", "zielgruppe"]);
  assert.equal(p.schalter.unbekannt, undefined);
  assert.ok(!offeneFragen(p).some((f) => f.feld === "designziel"));
  assert.deepEqual(profilZuArgumenten(p), ["--persona", "jonas-18", "--geraet", "handy", "--ohne-momente"]);
  const pr = projektErkennen({ dependencies: { react: "1" }, devDependencies: { tailwindcss: "1", "@capacitor/core": "1" } }, ["a.css"]);
  assert.deepEqual([pr.rahmen, pr.css, pr.mobil], ["react", "tailwind", true]);
});

test("Empfehlungen: nur mit Nutzen, passend, nicht vorhanden, ablehnbar", async () => {
  const { empfehlen, entscheiden, empfehlungenMd } = await import("../src/testpersonen-empfehlungen.mjs");
  const { leeresProfil, profilSetzen } = await import("../src/testpersonen-profil.mjs");
  const katalog = { eintraege: [
    { id: "klein", name: "Klein", art: "bibliothek", lizenz: "MIT", link: "https://x", warum: "w", hilft_bei: ["kontrast*"], stack: ["alle"], groesse_kb: 2, aufwand: "niedrig", erkennen: { pakete: ["klein-lib"] } },
    { id: "gross", name: "Groß", art: "bibliothek", lizenz: "MIT", link: "https://y", warum: "w", hilft_bei: ["kontrast*"], stack: ["alle"], groesse_kb: 200, aufwand: "hoch", erkennen: {} },
    { id: "react", name: "R", art: "bibliothek", lizenz: "MIT", link: "https://z", warum: "w", hilft_bei: ["kontrast*"], stack: ["react"], groesse_kb: 1, aufwand: "niedrig", erkennen: {} },
  ] };
  const laeufe = [{ ergebnis: { befunde: [{ art: "kontrast", schwere: "hoch" }, { art: "kontrast-text", schwere: "mittel" }] } }];
  const minimal = profilSetzen(leeresProfil(), { designziel: "ultra-minimal" });
  const r = empfehlen(katalog, { profil: minimal, laeufe, projekt: { rahmen: "vanilla", abhaengigkeiten: [] } });
  assert.deepEqual(r.empfehlungen.map((e) => e.id), ["klein"]);
  assert.match(r.ausgeschlossen.find((a) => a.id === "gross").grund, /Designziel/);
  assert.match(r.ausgeschlossen.find((a) => a.id === "react").grund, /Rahmenwerk/);
  assert.match(empfehlungenMd(r), /Klein/);
  // vorhanden → keine Empfehlung
  assert.equal(empfehlen(katalog, { profil: minimal, laeufe, projekt: { rahmen: "vanilla", abhaengigkeiten: ["klein-lib"] } }).empfehlungen.length, 0);
  // zu wenig Nutzen
  assert.equal(empfehlen(katalog, { profil: minimal, laeufe: [{ ergebnis: { befunde: [{ art: "kontrast", schwere: "niedrig" }] } }], projekt: {} }).empfehlungen.length, 0);
  // abgelehnt bleibt weg, alle aus schaltet ab, zurücksetzen holt zurück
  const abgelehnt = entscheiden(minimal, "klein", "ablehnen", { grund: "brauche ich nicht" });
  assert.equal(empfehlen(katalog, { profil: abgelehnt, laeufe, projekt: {} }).empfehlungen.length, 0);
  assert.equal(empfehlen(katalog, { profil: entscheiden(minimal, null, "alle-aus"), laeufe, projekt: {} }).aus, true);
  assert.equal(empfehlen(katalog, { profil: entscheiden(abgelehnt, "klein", "zuruecksetzen"), laeufe, projekt: {} }).empfehlungen.length, 1);
});

test("Kurzfassung für Claude: Neues zuerst, begrenzt, mit Vorschlag", async () => {
  const { kurzfassung, befundeOrdnen } = await import("../src/testpersonen-kurz.mjs");
  const geordnet = befundeOrdnen([{ art: "a", schwere: "niedrig" }, { art: "b", schwere: "hoch" }, { art: "c", schwere: "niedrig", baseline: "neu" }]);
  assert.deepEqual(geordnet.map((b) => b.art), ["c", "b", "a"]);
  const befunde = Array.from({ length: 12 }, (_, i) => ({ art: `art${i}`, schwere: "mittel", text: `Befund ${i}`, vorschlag: `Tu ${i}` }));
  const bericht = { laeufe: [{ persona: "jonas-18", geraet: "handy", url: "/", ergebnis: { befunde, bereiche: {} } }] };
  const k = kurzfassung(bericht, { je: 3, zeichen: 4000, berichtPfad: "bericht.md" });
  assert.match(k, /Befund 0/);
  assert.ok(!k.includes("Befund 5"));
  assert.match(k, /Tu 0/);
  assert.ok(kurzfassung(bericht, { je: 12, zeichen: 300 }).length <= 400);
});

test("Cache: Werte samt Bildern verlustfrei, Schlüssel hängt an Grundlage", async () => {
  const { einpacken, auspacken, cacheBereich } = await import("../src/testpersonen-cache.mjs");
  const { mkdtemp, rm } = await import("node:fs/promises");
  const os = await import("node:os"); const path = await import("node:path");
  const wert = { png: Buffer.from([1, 2, 3]), karte: new Float32Array([0.5, 1.25]), liste: [{ a: 1 }] };
  const zurueck = auspacken(JSON.parse(JSON.stringify(einpacken(wert))));
  assert.deepEqual([...zurueck.png], [1, 2, 3]);
  assert.deepEqual([...zurueck.karte], [0.5, 1.25]);
  assert.deepEqual(zurueck.liste, [{ a: 1 }]);
  const ordner = await mkdtemp(path.join(os.tmpdir(), "leifui-cache-"));
  try {
    const c = cacheBereich(ordner, "seite", "stand-1");
    assert.equal(await c.lesen("fp"), null);
    await c.schreiben("fp", wert);
    assert.deepEqual([...(await c.lesen("fp")).png], [1, 2, 3]);
    assert.equal(await cacheBereich(ordner, "seite", "stand-2").lesen("fp"), null, "neuer Werkzeugstand → neu messen");
    assert.deepEqual(c.statistik, { treffer: 1, fehlend: 1 });
  } finally { await rm(ordner, { recursive: true, force: true }); }
});

test("MCP-Server: Handshake, Werkzeugliste, unbekannte Methode", async () => {
  const { nachrichtBeantworten, WERKZEUGE } = await import("../src/leifui-mcp.mjs");
  const init = await nachrichtBeantworten({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } });
  assert.equal(init.result.serverInfo.name, "leifui-live");
  assert.ok(init.result.capabilities.tools);
  const liste = await nachrichtBeantworten({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  assert.deepEqual(liste.result.tools.map((t) => t.name), WERKZEUGE.map((t) => t.name));
  assert.ok(WERKZEUGE.every((t) => t.inputSchema?.type === "object" && t.description));
  assert.equal(await nachrichtBeantworten({ jsonrpc: "2.0", method: "notifications/initialized" }), null);
  assert.equal((await nachrichtBeantworten({ jsonrpc: "2.0", id: 3, method: "gibtsnicht" })).error.code, -32601);
  const falsch = await nachrichtBeantworten({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "gibtsnicht", arguments: {} } });
  assert.equal(falsch.result.isError, true);
});

test("axe „select-name“ wiederholt „ohne-namen“ nicht", async () => {
  const { barriereBefunde } = await import("../src/testpersonen-regeln.mjs");
  const befunde = [{ art: "ohne-namen", alleStellen: ["#uhrzeit"] }];
  barriereBefunde([{ id: "select-name", wirkung: "critical", hilfe: "h", beschreibung: "d", link: "u", anzahl: 1, stellen: [{ selektor: "#uhrzeit", text: "", box: null }] }], befunde, (s, art) => befunde.push({ art }));
  assert.deepEqual(befunde.map((b) => b.art), ["ohne-namen"]);
});

test("Gedrückt-Zustand: ohne Messung keine Behauptung, der Befund verspricht nichts Ungemessenes", async () => {
  const { bewerten } = await import("../src/testpersonen-regeln.mjs");
  const { personas } = await personasLaden();
  const jonas = personaVollstaendig(personas.find((p) => p.id === "jonas-18")), handy = jonas.geraete[0];
  const ruhe = { tx: 0, ty: 0, sx: 0, sy: 0, blur: 0, bg: "x", rand: "x", schatten: "none", deck: "1", filter: "none", farbe: "x", linie: "none" };
  const messung = { vw: 390, vh: 844, ziele: [{ selektor: "#a", text: "A", x: 0, y: 500, w: 50, h: 50 }], schriften: [], kontraste: [], woerterOben: 10, bloecke: 1, muster: {}, text: "Ruhig.", ueberlauf: 0, ladezeitMs: 500, titel: "T" };
  const druck = { vorhanden: true, knopf: "Los", box: { x: 0, y: 0, w: 9, h: 9 }, ruhe };
  const md = berichtMd([{ url: "u", persona: "jonas-18", geraet: "handy", ergebnis: bewerten({ ...messung, momente: { druck } }, jonas, handy), momente: { druck } }], { personas: [jonas] });
  assert.ok(!md.includes("Gedrückt-Zustand sichtbar"), "ohne Messung keine Aussage");
  const e = bewerten({ ...messung, momente: { druck: { ...druck, gedrueckt: { ...ruhe } } } }, jonas, handy);
  const b = e.befunde.find((x) => x.art === "kein-druckfeedback");
  assert.ok(b && !/man weiß nicht/.test(b.text), b?.text);
  assert.ok(!e.befunde.some((x) => /groß genug, aber/.test(x.text)), e.befunde.map((x) => x.text).join(" | "));
});

test("hintergrundEntropie, weissraumKorridor und neue Design-Korrekturen", async () => {
  const { hintergrundEntropie, weissraumKorridor } = await import("../src/testpersonen-design.mjs");
  // Ruhiger weißer Grund mit einer bunten Vordergrund-Box → maskiert ≈ 0.
  const ruhigMitBox = bild(100, 100, (x, y) => (x >= 20 && x < 60 && y >= 20 && y < 60 ? [220, 40, 40] : [245, 245, 245]));
  assert.ok(hintergrundEntropie(ruhigMitBox, 100, 100, [{ x: 20, y: 20, w: 40, h: 40 }], 100, 100) < 0.2);
  // Verrauschter Hintergrund trotz Vordergrund-Box → deutlich > 1,8.
  let s = 17;
  const rand = () => { s = (s * 16807) % 2147483647; return s % 256; };
  const lautBg = bild(100, 100, () => { const v = rand(); return [v, v, v]; });
  assert.ok(hintergrundEntropie(lautBg, 100, 100, [{ x: 20, y: 20, w: 20, h: 20 }], 100, 100) > 1.8);

  assert.equal(weissraumKorridor(390).min, 0.28);
  assert.equal(weissraumKorridor(768).min, 0.32);
  assert.equal(weissraumKorridor(1280).min, 0.35);

  const korr = Object.fromEntries(korrekturen({
    knoepfe: [],
    zeilenlaengen: [{ selektor: "p.lang", text: "Langer Text", zeichen: 95, breite: 790 }],
    kartenVerschachtelt: [{ kind: ".innen", eltern: ".aussen" }],
    abstandNaehe: [{ selektor: ".k1", innen: 24, aussen: 8 }, { selektor: ".k2", innen: 24, aussen: 8 }],
    bereiche: { seitenleiste: { selektor: "aside", breite: 400, anteil: 31 }, dialoge: [{ selektor: "dialog", breite: 960, anteil: 75 }] },
    hintergrund: { textAufBild: [{ selektor: "h1", text: "Titel", art: "bild" }] },
    slopSignale: { uebergangAll: 8, uebergangAllBeispiele: [".a", ".b"] },
  }).map((k) => [k.art, k]));
  for (const a of ["zeilenlaenge", "karte-in-karte", "abstand-naehe", "seitenleiste-breit", "dialog-zu-breit", "text-auf-hintergrundbild", "uebergang-all"]) assert.ok(korr[a], a);
});
