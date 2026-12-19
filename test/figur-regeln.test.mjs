import test from "node:test";
import assert from "node:assert/strict";
import {
  FIGUR_GRENZEN, gesichtsStrichPruefen, symmetriePruefen, bewegungsliniePruefen,
  stillstandPruefen, ansichtenPruefen, ruhigPruefen, figurPruefen,
} from "../src/figur-regeln.mjs";

test("Gesichtslinien: höchstens 60 % des Körpers und nie über 1,8 px", () => {
  assert.equal(gesichtsStrichPruefen({ gesichtPx: 1.2, koerperPx: 2.6 }).bestanden, true);
  // Altes Leifplanner-Männchen: Lid 3,1 px bei Körper 2,6 px.
  const alt = gesichtsStrichPruefen({ gesichtPx: 3.1, koerperPx: 2.6 });
  assert.equal(alt.bestanden, false);
  assert.match(alt.hinweis, /dicker/);
  assert.equal(gesichtsStrichPruefen({ gesichtPx: 2.2, koerperPx: 10 }).grenze, FIGUR_GRENZEN.gesichtMaxPx);
  assert.equal(gesichtsStrichPruefen({ gesichtPx: 0.5, koerperPx: 0.4 }).grenze, FIGUR_GRENZEN.gesichtMinPx);
});

test("Spiegelgleiche Pose fällt auf, versetzte nicht", () => {
  const gleich = { mitteX: 100, links: [[90, 20], [85, 35], [86, 50]], rechts: [[110, 20], [115, 35], [114, 50]] };
  assert.equal(symmetriePruefen(gleich).bestanden, false);
  const versetzt = { ...gleich, rechts: [[110, 20], [118, 30], [103, 42]] };
  assert.equal(symmetriePruefen(versetzt).bestanden, true);
});

test("Bewegungslinie: senkrechte Gerade fällt auf, Kontrapost nicht", () => {
  assert.equal(bewegungsliniePruefen({ huefte: [100, 50], brust: [100, 35], kopf: [100, 0] }).bestanden, false);
  assert.equal(bewegungsliniePruefen({ huefte: [104, 50], brust: [101, 35], kopf: [99, 0] }).bestanden, true);
});

test("Standbild: längste gleiche Pose", () => {
  const still = Array.from({ length: 40 }, (_, i) => ({ t: i * 100, pose: [10, 20] }));
  assert.equal(stillstandPruefen(still).bestanden, false);
  const lebt = still.map((b, i) => ({ ...b, pose: [10 + (i % 20 < 10 ? 0 : 3), 20] }));
  assert.equal(stillstandPruefen(lebt).bestanden, true);
});

test("Ansichten und reduzierte Bewegung", () => {
  assert.equal(ansichtenPruefen([0, 3, -5]).bestanden, false);
  const r = ansichtenPruefen([0, 32, 55, -32]);
  assert.equal(r.bestanden, true);
  assert.equal(r.seiten, 2);
  assert.equal(ruhigPruefen({ winkel: [0, 0], wechsel: 0 }).bestanden, true);
  assert.equal(ruhigPruefen({ winkel: [0, 30], wechsel: 1 }).bestanden, false);
});

test("figurPruefen fasst zu Befunden zusammen", () => {
  const e = figurPruefen({
    gesicht: { gesichtPx: 3.1, koerperPx: 2.6 },
    linie: { huefte: [100, 50], brust: [100, 35], kopf: [100, 0] },
    winkel: [0],
  });
  assert.deepEqual(e.befunde.map((b) => b.art).sort(), ["figur-bewegungslinie", "figur-gesichtslinie", "figur-nur-vorn"]);
  assert.equal(figurPruefen({}).bestanden, true);
});
