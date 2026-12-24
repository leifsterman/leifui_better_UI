import test from "node:test";
import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";
import { windowsBewertbar, windowsMessung, windowsOhneEigeneZiele } from "../src/windows-regeln.mjs";
import { pngLesen } from "../src/android-regeln.mjs";
import { bewerten, personasLaden } from "../src/testpersonen-regeln.mjs";

function png(breite, hoehe, grund, rechtecke = []) {
  const roh = Buffer.alloc((breite * 3 + 1) * hoehe);
  for (let y = 0; y < hoehe; y++) for (let x = 0; x < breite; x++) {
    const r = rechtecke.find((q) => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h);
    const f = r ? r.farbe : grund, o = y * (breite * 3 + 1) + 1 + x * 3;
    roh[o] = f[0]; roh[o + 1] = f[1]; roh[o + 2] = f[2];
  }
  const chunk = (typ, daten) => { const l = Buffer.alloc(4); l.writeUInt32BE(daten.length); return Buffer.concat([l, Buffer.from(typ, "ascii"), daten, Buffer.alloc(4)]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(breite, 0); ihdr.writeUInt32BE(hoehe, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(roh)), chunk("IEND", Buffer.alloc(0))]);
}

test("Windows: Namen für Vorleser (Farbfelder, Symbolknöpfe) sind kein sichtbarer Text mit Kontrast", () => {
  const bild = pngLesen(png(400, 200, [32, 32, 32], [{ x: 20, y: 20, w: 20, h: 20, farbe: [0, 0, 0] }, { x: 60, y: 20, w: 24, h: 24, farbe: [60, 60, 60] }, { x: 110, y: 30, w: 60, h: 4, farbe: [90, 90, 90] }]));
  const knopf = (name, x, w, h) => ({ controlType: "ControlType.Button", name, x, y: 20, w, h, enabled: true, offscreen: false });
  const m = windowsMessung({ fenster: { x: 0, y: 0, w: 400, h: 200 }, dichte: 96, bild, elemente: [knopf("Schwarz", 20, 20, 20), knopf("Speichern unter", 60, 24, 24), knopf("Abbrechen", 100, 100, 24)] });
  assert.deepEqual(m.kontraste.map((k) => k.text), ["Abbrechen"]);
});

test("Windows: UI-Automation-Dump mit 150-%-Skalierung (144 dpi) und Kontrastschätzung aus PNG", async () => {
  const bild = pngLesen(png(600, 400, [255, 255, 255], [{ x: 30, y: 30, w: 200, h: 30, farbe: [195, 195, 195] }]));
  const m = windowsMessung({
    fenster: { titel: "MeinProgramm", prozess: "meinprog", x: 100, y: 50, w: 1200, h: 900 },
    dichte: 144, // 150 % Skalierung
    bild,
    elemente: [
      { controlType: "ControlType.Text", name: "Schwacher Titel", x: 120, y: 70, w: 240, h: 45, enabled: true, offscreen: false },
      { controlType: "ControlType.Button", name: "", automationId: "btn_icon", x: 130, y: 150, w: 24, h: 24, enabled: true, offscreen: false }, // 16×16 CSS-px ohne Namen!
      { controlType: "ControlType.Edit", name: "Suche", automationId: "txt_suche", x: 130, y: 210, w: 300, h: 60, enabled: true, offscreen: false },
      { controlType: "ControlType.Button", name: "Deaktiviert", automationId: "btn_off", x: 130, y: 300, w: 150, h: 60, enabled: false, offscreen: false },
    ],
  });

  assert.equal(m.vw, 800);
  assert.equal(m.vh, 600);
  assert.deepEqual(m.ziele.map((z) => z.selektor), ["btn_icon", "txt_suche"]);
  assert.equal(m.ziele[0].w, 16);
  assert.equal(m.ziele[0].name, "");
  assert.equal(m.ziele[1].feld, true);
  assert.ok(m.kontraste.some((k) => k.geschaetzt && k.verhaeltnis < 3));

  const { personas } = await personasLaden();
  const sara = personas.find((p) => p.id === "sara-30");
  const e = bewerten(m, sara, { id: "desktop", breite: m.vw, hoehe: m.vh, eingabe: "maus", einhaendig: false }, { vorbilder: null });
  const arten = e.befunde.map((b) => b.art);
  assert.ok(arten.includes("ohne-namen"), arten.join(","));
  assert.ok(arten.includes("zielgroesse"), arten.join(","));
  assert.ok(arten.includes("kontrast"), arten.join(","));
});

test("Windows: ein Fenster, von dem nur die Menüleiste lesbar ist, ist nicht bewertbar", () => {
  const menue = (name, x) => ({ controlType: "ControlType.MenuItem", eltern: "MenuBar", name, x, y: 30, w: 60, h: 20, enabled: true });
  const nur = windowsMessung({ fenster: { x: 0, y: 0, w: 800, h: 600 }, elemente: [menue("Datei", 0), menue("Hilfe", 60)] });
  assert.equal(windowsBewertbar(nur), false);
  const mit = windowsMessung({ fenster: { x: 0, y: 0, w: 800, h: 600 }, elemente: [menue("Datei", 0), { controlType: "ControlType.Text", name: "Bereit", x: 10, y: 580, w: 60, h: 16, enabled: true }] });
  assert.equal(windowsBewertbar(mit), true);
  // Gemessen wird der Text, aber Bedienelemente gibt es außer der Menüleiste keine: das muss im Bericht stehen.
  assert.equal(windowsOhneEigeneZiele(mit), true);
  const knopf = windowsMessung({ fenster: { x: 0, y: 0, w: 800, h: 600 }, elemente: [{ controlType: "ControlType.Button", name: "OK", x: 10, y: 40, w: 80, h: 30, enabled: true }] });
  assert.equal(windowsOhneEigeneZiele(knopf), false);
});
