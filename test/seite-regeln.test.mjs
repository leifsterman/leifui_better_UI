import test from "node:test";
import assert from "node:assert/strict";
import { nichtPruefbarGrund } from "../src/seite-regeln.mjs";
import { tokenAbgleich } from "../src/testpersonen-design.mjs";
import { BANNER_ABLEHNEN, aufgabePasst, bewerten, fokusSpruenge, personasLaden, personaVollstaendig } from "../src/testpersonen-regeln.mjs";

test("Fehlerseiten und Bot-Abfragen werden nicht geprüft", () => {
  assert.equal(nichtPruefbarGrund({ status: 200 }), null);
  assert.equal(nichtPruefbarGrund({ status: 304 }), null);
  assert.match(nichtPruefbarGrund({ status: 404 }), /HTTP 404/);
  assert.equal(nichtPruefbarGrund({ status: 404, fehlerseiten: true }), null);
  assert.match(nichtPruefbarGrund({ status: 403, kopf: { "cf-mitigated": "challenge" }, fehlerseiten: true }), /Bot-Schutz/);
  assert.match(nichtPruefbarGrund({ status: 200, bot: true }), /Bot-Schutz/);
});

test("Erratene Tokens zählen nur, wenn die Seite sie nutzt", () => {
  const tokens = [{ name: "--a", art: "schatten", wert: "0 -2 20 0 #000000" }, { name: "--b", art: "schatten", wert: "0 0 12 0 #000000" }];
  const nutzung = { schatten: [{ wert: "0 2 0 0 #083d29", anzahl: 3, beispiele: [] }] };
  assert.equal(tokenAbgleich(tokens, nutzung, { erraten: true }).befunde.length, 0);
  assert.equal(tokenAbgleich(tokens, nutzung).befunde.length, 1);
});

test("Neubeginn der Tab-Reihenfolge zählt nicht als Sprung", () => {
  const reihe = [{ name: "Fuß", x: 10, y: 900 }, { name: "Kopf", x: 10, y: 10, neu: true }];
  assert.deepEqual(fokusSpruenge(reihe), []);
  assert.equal(fokusSpruenge(reihe.map(({ neu: _neu, ...r }) => r)).length, 1);
});

test("Cookie-Ablehnen: auch „additional“ und „alle Cookies“, nie Zustimmen", () => {
  for (const ja of ["Reject additional cookies", "Alle Cookies ablehnen", "Nicht notwendige ablehnen", "Use necessary cookies only", "Essential cookies only"]) assert.ok(BANNER_ABLEHNEN.test(ja), ja);
  for (const nein of ["Accept additional cookies", "Necessary", "Required", "Ablehnen und löschen"]) assert.ok(!BANNER_ABLEHNEN.test(nein), nein);
});

test("Standardaufgaben nur, wenn die App ihr Thema nennt", () => {
  assert.ok(aufgabePasst("termin eintragen", "Notizen Kalender Neu"));
  assert.ok(aufgabePasst("export", "Als PDF herunterladen"));
  assert.ok(aufgabePasst("anmelden", "Sign in · Konto"));
  assert.ok(!aufgabePasst("termin eintragen", "Notizen · Neue Notiz · Hinzufügen"));
  assert.ok(!aufgabePasst("export", "Notizen · Löschen"));
});

test("Windows: 23-px-Standardknopf und Menüleiste sind nicht zu klein, ein 14-px-Knopf schon", async () => {
  const { personas } = await personasLaden(), sara = personaVollstaendig(personas.find((p) => p.id === "sara-30"));
  const { windowsMessung } = await import("../src/windows-regeln.mjs");
  const el = (controlType, name, h, w = 75, eltern = "Window") => ({ controlType: `ControlType.${controlType}`, name, eltern, x: 10, y: 40, w, h, enabled: true, offscreen: false });
  const m = windowsMessung({ fenster: { titel: "A", x: 0, y: 0, w: 400, h: 300 }, elemente: [el("Button", "OK", 23), el("MenuItem", "Datei", 19, 40, "MenuBar"), el("Button", "x", 14, 14)] });
  assert.equal(m.ziele[1].system, true);
  const e = bewerten(m, sara, { id: "desktop", breite: 400, hoehe: 300, eingabe: "maus", einhaendig: false, toleranzPx: 1 }, { vorbilder: null });
  assert.match(e.befunde.find((b) => b.art === "zielgroesse").text, /^1 von 2 /);
});
