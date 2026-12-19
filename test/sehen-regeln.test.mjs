import test from "node:test";
import assert from "node:assert/strict";
import { ersatzFarbe, farbeAllein, farbeSehen, filterSvg, kontrastKorrekturen, kontrastWert, sehenBefunde, SICHTEN } from "../src/sehen-regeln.mjs";

test("Kontrast: Referenzwerte der WCAG", () => {
  assert.equal(kontrastWert("#000000", "#ffffff"), 21);
  assert.ok(Math.abs(kontrastWert("#767676", "#ffffff") - 4.54) < 0.01);
});

test("Ersatzfarbe erreicht den Kontrast, bleibt nah und behält den Farbton", () => {
  for (const [text, grund] of [["#7fb2f0", "#ffffff"], ["#c0392b", "#111111"], ["#999999", "#eeeeee"], ["#ffd400", "#ffffff"], ["#555555", "#121212"]]) {
    const e = ersatzFarbe({ text, grund });
    assert.ok(e.erreicht && kontrastWert(e.farbe, grund) >= 4.5, `${text} auf ${grund}: ${e.farbe}`);
    assert.ok(kontrastWert(e.farbe, grund) < 5, `${e.farbe} ändert mehr als nötig`);
  }
  const blau = ersatzFarbe({ text: "#7fb2f0", grund: "#ffffff" }).farbe, [r, , b] = [1, 3, 5].map((i) => parseInt(blau.slice(i, i + 2), 16));
  assert.ok(b > r + 60, `${blau} ist nicht mehr blau`);
});

test("Ersatzfarbe: eigenes Token gewinnt nur bei gleichem Farbton und genug Kontrast", () => {
  const palette = [{ name: "--rot", wert: "#b00020" }, { name: "--zu-hell", wert: "#9aa0a6" }, { name: "--ruhig", wert: "#5f6368" }];
  assert.equal(ersatzFarbe({ text: "#a9adb2", grund: "#ffffff", palette }).name, "--ruhig");
  assert.equal(ersatzFarbe({ text: "#7fb2f0", grund: "#ffffff", palette }).name, null);
});

test("Ersatzfarbe: unerreichbares Ziel wird offen gesagt, unlesbare Farben geben null", () => {
  const e = ersatzFarbe({ text: "#888888", grund: "#777777", ziel: 7 });
  assert.equal(e.erreicht, false);
  assert.equal(ersatzFarbe({ text: "quatsch", grund: "#fff" }), null);
});

test("Kontrastkorrekturen: je Farbpaar einmal, große Schrift mit 3:1, ohne Farben nichts", () => {
  const k = (o) => ({ text: "A", textFarbe: [169, 173, 178], grundFarbe: [255, 255, 255], verhaeltnis: 2.26, gross: false, ...o });
  const [r] = kontrastKorrekturen([k(), k({ text: "B" }), k({ textFarbe: [148, 148, 148], verhaeltnis: 3.03, gross: true }), { text: "Android", verhaeltnis: 2 }]);
  assert.equal(r.aenderungen.length, 1);
  assert.match(r.aenderungen[0].wo, /1 weitere/);
  assert.deepEqual(kontrastKorrekturen([]), []);
});

test("Farbfehlsicht: Grau bleibt grau, Rot und Grün rücken zusammen", () => {
  for (const s of SICHTEN.filter((x) => x.matrix)) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(farbeSehen("#808080", s.id).slice(i, i + 2), 16));
    assert.ok(Math.max(r, g, b) - Math.min(r, g, b) <= 2, s.id);
    assert.ok(filterSvg().includes(`id="sicht-${s.id}"`));
  }
});

test("Farbe allein: Status ohne Text ja, Legende und gut trennbare Farben nein", () => {
  const m = (farbe, text) => ({ gruppe: "I.punkt|3x3", farbe, text, selektor: ".punkt", box: { x: 0, y: 0, w: 12, h: 12 } });
  const status = [m("#c8553d", "Mathe"), m("#7f8a2e", "Vokabeln"), m("#c8553d", "Referat")];
  assert.equal(farbeAllein(status).length, 1);
  assert.equal(sehenBefunde({ farbmarken: status })[0].art, "farbe-allein");
  assert.deepEqual(farbeAllein([m("#c8553d", "Mathe"), m("#7f8a2e", "Deutsch"), m("#c8553d", "Mathe")]), []);
  assert.deepEqual(farbeAllein([m("#0b3d91", "a"), m("#ffd400", "b"), m("#0b3d91", "c")]), []);
});
