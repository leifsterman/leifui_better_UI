import test from "node:test";
import assert from "node:assert/strict";
import { verhaltenBefunde, probenFuerGeraet, VERHALTEN_ARTEN } from "../src/verhalten-regeln.mjs";
import { MESS_DATEIEN } from "../src/testpersonen-cache.mjs";

const arten = (r) => r.befunde.map((b) => b.art);

test("Tastatur: anklickbares Element ohne Tastaturweg wird gemeldet", () => {
  const r = verhaltenBefunde({ lesen: { tastatur: [{ text: "Projekt A", selektor: "div:nth-child(2)", box: { x: 1, y: 2, w: 3, h: 4 } }], geprueft: ["tastatur"] } });
  assert.deepEqual(arten(r), ["verhalten-tastatur"]);
  assert.match(r.befunde[0].text, /„Projekt A“/);
  assert.deepEqual(r.befunde[0].selektoren, ["div:nth-child(2)"]);
  assert.deepEqual(r.befunde[0].boxen, [{ x: 1, y: 2, w: 3, h: 4 }]);
});

test("Namen: × ist ein Befund, Mengen-Zeichen nur niedrig", () => {
  const r = verhaltenBefunde({ lesen: { namenlos: [{ text: "×", selektor: "#x" }, { text: "+", selektor: "#p" }] } });
  const x = r.befunde.find((b) => b.selektoren[0] === "#x"), p = r.befunde.find((b) => b.selektoren[0] === "#p");
  assert.equal(x.art, "verhalten-namenlos");
  assert.equal(x.schwere, "mittel");
  assert.equal(p.schwere, "niedrig");
});

test("Verdeckung: Knopf unter fixer Leiste ist hoch, Text mittel", () => {
  const r = verhaltenBefunde({ lesen: { verdeckt: [{ text: "Speichern", tag: "button", selektor: "#s", vonText: "Fuß", box: {} }, { text: "Absatz", tag: "p", selektor: "#p", vonText: "Fuß", box: {} }] } });
  assert.equal(r.befunde.find((b) => b.selektoren[0] === "#s").schwere, "hoch");
  assert.equal(r.befunde.find((b) => b.selektoren[0] === "#p").schwere, "mittel");
});

test("Proben: jede Probe-Art bildet einen Befund mit deutschem Text", () => {
  const pruefungen = ["alles-loeschen", "leer-absenden", "enter", "ungueltige-mail", "vergangenes-datum", "doppelklick", "erfolg-ungesehen", "filter-leer", "eingabe-verloren"];
  const proben = pruefungen.map((pruefung) => ({ pruefung, status: "befund", text: "Test", selektor: "#t", box: null, beleg: {} }));
  const r = verhaltenBefunde({ proben: { proben } });
  assert.equal(r.befunde.length, pruefungen.length);
  for (const b of r.befunde) {
    assert.ok(VERHALTEN_ARTEN[b.art], b.art);
    assert.ok(b.text && b.vorschlag && b.sicht);
  }
  assert.deepEqual(r.geprueft.sort(), [...pruefungen].sort());
});

test("Ehrlich: nicht mögliche und ausgelassene Prüfungen stehen im Bericht, nicht als sauber", () => {
  const r = verhaltenBefunde({
    lesen: { geprueft: ["tastatur"], nichtMoeglich: [{ pruefung: "verdeckt", grund: "Seite zu kurz" }] },
    proben: { proben: [{ pruefung: "enter", status: "nicht-moeglich", grund: "kein Feld" }, { pruefung: "filter-leer", status: "entfaellt" }], nichtMoeglich: [{ pruefung: "eingabe-bereiche", grund: "keiner gefunden" }], grund: "nur auf lokalen Seiten" },
  });
  assert.deepEqual(r.befunde, []);
  assert.deepEqual(r.geprueft, ["tastatur"]);
  assert.deepEqual(r.nichtGeprueft.map((x) => x.pruefung), ["verdeckt", "enter", "eingabe-bereiche", "Bedienung"]);
  assert.ok(!r.geprueft.includes("filter-leer"));
});

test("Ohne Eingabe bleibt alles still", () => {
  assert.deepEqual(verhaltenBefunde(), { befunde: [], geprueft: [], nichtGeprueft: [] });
  const r = verhaltenBefunde({ proben: { proben: [{ pruefung: "leer-absenden", status: "ok" }] } });
  assert.deepEqual(r.befunde, []);
  assert.deepEqual(r.geprueft, ["leer-absenden"]);
});

test("Sortierung: hoch vor mittel vor niedrig", () => {
  const r = verhaltenBefunde({ lesen: { namenlos: [{ text: "+", selektor: "#a" }, { text: "×", selektor: "#b" }] }, proben: { proben: [{ pruefung: "alles-loeschen", status: "befund", text: "Alle löschen", selektor: "#c" }] } });
  assert.deepEqual(r.befunde.map((b) => b.schwere), ["hoch", "mittel", "niedrig"]);
});

test("E-Mail-Vorschlag passt zum Feld: type=email wird nicht noch einmal verlangt", () => {
  const v = (beleg) => verhaltenBefunde({ proben: { proben: [{ pruefung: "ungueltige-mail", status: "befund", text: "E-Mail", selektor: "#m", beleg }] } }).befunde[0].vorschlag;
  assert.match(v({ typ: "text" }), /type="email"/);
  assert.doesNotMatch(v({ typ: "email", formular: false }), /type="email" verwenden/);
  assert.match(v({ typ: "email", formular: false }), /Skript/);
});

test("Anrede: vertraute Mehrzahl und durchgehendes „du“ sind kein Wechsel, Meldungen aus Proben zählen mit", () => {
  const r = (texte, proben = {}) => arten(verhaltenBefunde({ lesen: { oberflaeche: texte }, proben }));
  assert.deepEqual(r(["Schön, dass du da bist", "Ihr seid herzlich willkommen", "Sag uns deinen Namen"]), []);
  assert.deepEqual(r(["Bitte geben Sie Ihren Namen ein", "Haben Sie Fragen?"]), []);
  assert.deepEqual(r(["Melde dich an"], { texte: ["Vielen Dank! Ihre Anmeldung ist da."] }), ["verhalten-anrede-gemischt"]);
});

test("Anrede: „Sie“ am Satzanfang zählt nur, wo es die Anrede sein muss", () => {
  const r = (texte) => arten(verhaltenBefunde({ lesen: { oberflaeche: texte } }));
  assert.deepEqual(r(["Melde dich an", "Sie haben noch keine Termine."]), ["verhalten-anrede-gemischt"]);
  assert.deepEqual(r(["Melde dich an", "Sie können jetzt loslegen."]), ["verhalten-anrede-gemischt"]);
  assert.deepEqual(r(["Deine Liste ist neu.", "Die Liste ist leer. Sie wird beim Speichern gefüllt."]), []);
});

test("Ehrlich formuliert: Verdeckung behauptet kein „nicht erreichbar“, Textregeln sind als Heuristik markiert", () => {
  const r = verhaltenBefunde({ lesen: { verdeckt: [{ text: "Speichern", tag: "button", selektor: "#s", vonText: "Fuß", box: {} }], oberflaeche: ["Melde dich an", "Wir senden Ihnen eine Mail."] } });
  assert.ok(!r.befunde.some((b) => /nicht erreichbar/.test(b.text)), r.befunde.map((b) => b.text).join());
  assert.equal(r.befunde.find((b) => b.art === "verhalten-anrede-gemischt")?.heuristik, true);
  assert.ok(!r.befunde.find((b) => b.art === "verhalten-verdeckt")?.heuristik);
});

test("Hinter Reitern Gelesenes zählt mit, dasselbe Element nur einmal", () => {
  const schalter = { text: "Push", selektor: "#p" };
  const r = verhaltenBefunde({ lesen: { schalter: [schalter] }, proben: { dahinter: { schalter: [schalter, { text: "News", selektor: "#n" }] } } });
  assert.match(r.befunde[0].text, /^2 Schalter/);
});

test("Zeichen wie − und + heißen „ohne beschreibenden Namen“, nicht namenlos", () => {
  const [b] = verhaltenBefunde({ lesen: { namenlos: [{ text: "−", selektor: "#a" }, { text: "+", selektor: "#b" }] } }).befunde;
  assert.match(b.text, /ohne beschreibenden Namen|keinen beschreibenden Namen/);
});

test("Proben auf dem Handy: Layoutbefunde gelten nicht für andere Geräte", () => {
  const proben = { proben: [{ pruefung: "erfolg-ungesehen", status: "befund" }, { pruefung: "leer-absenden", status: "ok" }], dahinter: { abgeschnitten: [1], gruppen: [2] } };
  assert.equal(probenFuerGeraet(proben, true), proben);
  const anders = probenFuerGeraet(proben, false);
  assert.deepEqual(anders.proben.map((p) => p.pruefung), ["leer-absenden"]);
  assert.deepEqual(anders.dahinter, { gruppen: [2] });
});

test("Proben vom anderen Gerät: ohne Stellen; die am eigenen Gerät gelesene Stelle bleibt", () => {
  const box = { x: 1, y: 2, w: 3, h: 4 }, hier = { x: 9, y: 9, w: 9, h: 9 };
  const anders = probenFuerGeraet({ proben: [{ pruefung: "leer-absenden", status: "befund", box }], dahinter: { tastatur: [{ text: "Projekt A", selektor: "#a", box }] } }, false);
  assert.equal(anders.proben[0].box, null);
  assert.equal(anders.dahinter.tastatur[0].box, null);
  const r = verhaltenBefunde({ lesen: { tastatur: [{ text: "Projekt A", selektor: "#a", box: hier }], geprueft: ["tastatur"] }, proben: anders });
  assert.deepEqual(r.befunde.find((b) => b.art === "verhalten-tastatur").boxen, [hier]);
});

test("Zwischenspeicher: geänderte Verhaltensprüfung verwirft alte Ergebnisse", () => {
  assert.ok(MESS_DATEIEN.includes("verhalten-browser.mjs") && MESS_DATEIEN.includes("verhalten-regeln.mjs"));
});

test("Nur hinter Reitern Gelesenes hat keine Stelle auf dem Startbild", () => {
  const box = { x: 1, y: 2, w: 3, h: 4 };
  const r = verhaltenBefunde({ lesen: { geprueft: ["tastatur"] }, proben: { dahinter: { tastatur: [{ text: "Projekt A", selektor: "#a", box }] } } });
  assert.deepEqual(r.befunde.find((b) => b.art === "verhalten-tastatur").boxen, []);
});
