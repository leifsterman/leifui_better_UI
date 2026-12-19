import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { feldArt, formularKorrekturen, formularMd, formularPruefen, FORMULAR_ARTEN } from "../src/formular-regeln.mjs";
import { probierbar } from "../src/formular-browser.mjs";
import { BEREICHE } from "../src/testpersonen-regeln.mjs";

const feld = (o) => ({ selektor: "#f", tag: "input", type: "text", name: "", id: "f", inputmode: "", autocomplete: "", placeholder: "", label: "", ariaLabel: "", textNebenan: "", gruppe: 0, box: { x: 0, y: 0, w: 10, h: 10 }, ...o });
const pruefe = (felder, gruppe = {}, o = {}) => formularPruefen({ gruppen: [{ titel: "", abschicken: "", ...gruppe }], felder: felder.map(feld) }, o);
const arten = (e) => e.befunde.map((b) => b.art);

test("feldArt: klare Beschriftung zählt, Unklares bleibt unklar", () => {
  assert.equal(feldArt(feld({ label: "Deine E-Mail-Adresse *" })).art, "email");
  assert.equal(feldArt(feld({ label: "Handynummer" })).art, "telefon");
  assert.equal(feldArt(feld({ label: "Titel der E-Mail" })), null);
  assert.equal(feldArt(feld({ label: "Fach", name: "tel" })), null, "die Beschriftung schlägt den technischen Namen");
  assert.equal(feldArt(feld({ label: "Code" })), null, "Klassencode kann Buchstaben haben");
});

test("Tastatur: nur am Handy, type oder inputmode genügt", () => {
  const tel = { label: "Telefon", autocomplete: "tel" };
  assert.deepEqual(arten(pruefe([tel])), ["feld-tastatur"]);
  assert.deepEqual(arten(pruefe([tel], {}, { touch: false })), []);
  assert.deepEqual(arten(pruefe([{ ...tel, type: "tel" }])), []);
  assert.deepEqual(arten(pruefe([{ ...tel, inputmode: "tel" }])), []);
});

test("Autofill: eigene Daten ja, fremde Daten und unklare Namen nein", () => {
  const mail = { label: "E-Mail", type: "email" };
  assert.deepEqual(arten(pruefe([mail])), ["feld-autofill"]);
  assert.deepEqual(arten(pruefe([mail], { abschicken: "Einladen" })), []);
  assert.deepEqual(arten(pruefe([{ label: "Name" }, { label: "Ort" }])), []);
  const e = pruefe([mail, { label: "Name" }]);
  assert.deepEqual(e.befunde[0].stellen.map((s) => s.nach), ['autocomplete="email"', 'autocomplete="name"']);
  const pw = (titel) => pruefe([{ label: "Passwort", type: "password" }], { titel }).befunde[0].stellen[0].nach;
  assert.equal(pw("Anmelden"), 'autocomplete="current-password"');
  assert.equal(pw("Registrieren"), 'autocomplete="new-password"');
});

test("API-Schlüssel im verdeckten Feld ist kein Passwort", () => {
  assert.deepEqual(arten(pruefe([{ label: "API-Schlüssel", type: "password", autocomplete: "off" }])), []);
});

test("Platzhalter: ein einzelnes Feld mit Knopf ist in Ordnung, mehrere nicht", () => {
  assert.deepEqual(arten(pruefe([{ placeholder: "Neue Aufgabe" }])), []);
  assert.deepEqual(arten(pruefe([{ placeholder: "Thema" }, { placeholder: "Notiz" }])), ["nur-platzhalter"]);
  assert.deepEqual(arten(pruefe([{ placeholder: "Thema", textNebenan: "Thema" }, { placeholder: "Notiz", label: "Notiz" }])), []);
});

test("Platzhalter: weit entfernte Felder zählen nicht zusammen, Beispiele werden nicht zur Beschriftung", () => {
  const box = (y) => ({ x: 0, y, w: 300, h: 44 });
  assert.deepEqual(arten(pruefe([{ placeholder: "Gedanke", box: box(0) }, { placeholder: "Suche im Heft", box: box(900) }])), []);
  const nach = (o) => pruefe([{ id: "a", ...o }, { label: "Notiz" }]).befunde[0].stellen[0].nach;
  assert.equal(nach({ placeholder: "#rrggbb", ariaLabel: "Farbe" }), '<label for="a">Farbe</label>');
  assert.equal(nach({ placeholder: "z. B. Physik" }), '<label for="a">…</label>');
  assert.equal(nach({ placeholder: "Thema" }), '<label for="a">Thema</label>');
});

test("Häkchen: Text ohne Verbindung wird gemeldet, Listen und klickbarer Text nicht", () => {
  const h = { type: "checkbox", textNebenan: "Newsletter" };
  assert.deepEqual(arten(pruefe([h])), ["haekchen-ohne-label"]);
  for (const x of [{ inListe: true }, { textKlickbar: true }, { label: "Newsletter" }]) assert.deepEqual(arten(pruefe([{ ...h, ...x }])), []);
});

test("Verhalten: Schwere, Korrektur und Bericht", () => {
  const verhalten = { blockiert: 2, formulare: [{ selektor: "#a", name: "Weiter", box: null, zuFrueh: { feld: "E-Mail", selektor: "#m", meldung: "Falsch", box: null }, verloren: ["Name"] }] };
  const e = pruefe([], {}, { verhalten });
  assert.deepEqual(e.befunde.map((b) => [b.art, b.schwere]), [["fehler-zu-frueh", "mittel"], ["eingabe-verloren", "hoch"]]);
  assert.equal(formularKorrekturen(e)[0].aenderungen[0].wo, "#m");
  assert.match(formularMd(e, { verhalten }), /2 Anfrage\(n\) zurückgehalten/);
  assert.deepEqual(formularPruefen(null).befunde, []);
});

test("Ausprobiert wird nur am eigenen Rechner", () => {
  for (const u of ["http://localhost:3000/", "http://127.0.0.1/", "file:///C:/x.html", "http://app.localhost/"]) assert.ok(probierbar(u), u);
  for (const u of ["https://beispiel.de/", "http://drucker.local/", "http://localhost.beispiel.de/", "quatsch"]) assert.ok(!probierbar(u), u);
});

test("Jede Formularart hat Quelle, Sicht, Vorschlag und Bereich", async () => {
  const regeln = (await readFile(new URL("../src/testpersonen-regeln.mjs", import.meta.url), "utf8")).replace(/\r\n/g, "\n");
  const { quellen } = JSON.parse(await readFile(new URL("../daten/personas.json", import.meta.url), "utf8"));
  for (const [art, { quelle }] of Object.entries(FORMULAR_ARTEN)) {
    assert.ok(quellen[quelle], `${art}: Quelle ${quelle}`);
    for (const name of ["SICHT", "VORSCHLAG"]) assert.match(regeln.split(`const ${name} = {`)[1].split("\n};")[0], new RegExp(`"${art}":`), `${name} ${art}`);
    assert.equal(Object.values(BEREICHE).flat().filter((a) => a === art).length, 1, art);
  }
});
