import test from "node:test";
import assert from "node:assert/strict";
import { EINGRIFFE, sensibilitaetAuswerten, syntheseBericht } from "../src/synthese-regeln.mjs";
import { selbsttest } from "../src/synthese.mjs";

test("Synthese: alle 17 Eingriffe definiert und vollständig durch Regelschicht erkannt (100 % Recall)", async () => {
  assert.equal(EINGRIFFE.length, 17);
  const aus = await selbsttest();
  assert.equal(aus.laeufe, 17);
  assert.equal(aus.erkannt, 17, `Verpasst: ${aus.verpasst.join(", ")}`);
  assert.equal(aus.bestanden, true);
  assert.equal(aus.recall, 1);
  const md = syntheseBericht(aus);
  assert.match(md, /17\/17 = 100 %/);
  assert.match(md, /kontrast-senken/);
});

test("Synthese: sensibilitaetAuswerten meldet Verpasstes unter Schwelle", () => {
  const aus = sensibilitaetAuswerten([
    { id: "a", erwartet: ["kontrast"], gefunden: ["kontrast"] },
    { id: "b", erwartet: ["schrift"], gefunden: [] },
  ], { schwelle: 0.8 });
  assert.equal(aus.bestanden, false);
  assert.equal(aus.recall, 0.5);
  assert.deepEqual(aus.verpasst, ["b"]);
});
