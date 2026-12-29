import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { argumente, naechster, SCHRITTE } from "../src/ablauf-regeln.mjs";
import { ablaufLaufen } from "../src/ablauf.mjs";
import { flackernFinden } from "../src/flackern-regeln.mjs";

const bild = (w) => new Uint8Array(100).fill(w);

test("Flackern: Zurückspringen und Aufblitzen zählen, ein normaler Wechsel nicht", () => {
  assert.deepEqual(flackernFinden([bild(30), bild(30), bild(90), bild(90), bild(30), bild(30)]).map((f) => [f.art, f.dauerMs]), [["aufblitzen", 67]]);
  assert.equal(flackernFinden([bild(100), bild(130), bild(100), bild(100)])[0].art, "flackern");
  assert.equal(flackernFinden([bild(20), bild(20), bild(250), bild(40), bild(40)])[0].art, "aufblitzen", "weißer Blitz zwischen zwei dunklen Ansichten");
  assert.deepEqual(flackernFinden([bild(30), bild(30), ...Array(30).fill(bild(200))]), []);
});

test("Ablauf: KI-Schritte nie von selbst, Fehlendes wird übersprungen", () => {
  const lage = { url: null, paket: null, sitzung: true };
  assert.equal(naechster({ schritte: {} }, lage).id, "einrichten");
  const alleFrei = Object.fromEntries(SCHRITTE.filter((s) => !s.ki).map((s) => [s.id, { status: "ok" }]));
  assert.equal(naechster({ schritte: alleFrei }, lage), null);
  assert.deepEqual(argumente(SCHRITTE.find((s) => s.id === "sehen"), lage), ["--sitzung"]);
  assert.deepEqual(argumente(SCHRITTE.find((s) => s.id === "flackern-dunkel"), { paket: "a.b" }), ["--paket", "a.b", "--dunkel"]);
});

test("Ablauf: --alle läuft bis zum Ende, merkt den Stand und überschreibt kein Profil", async () => {
  const wurzel = await mkdtemp(path.join(os.tmpdir(), "leifui-ablauf-"));
  try {
    await writeFile(path.join(wurzel, "leifui.json"), JSON.stringify({ sitzung: {} }));
    const gestartet = [];
    const starten = async (_, args) => { gestartet.push(args.join(" ")); return { code: args.join(" ").includes("sehen.mjs") ? 1 : 0, aus: "viel\nText", fehler: "" }; };
    const r = await ablaufLaufen(wurzel, { alle: true, starten });
    assert.ok(!gestartet.some((a) => /init\.mjs|atelier|entdecken|erkunder|flackern/.test(a)));
    assert.equal(r.zustand.schritte.sehen.status, "befunde");
    assert.match(r.vorschlag, /sehen/);
    assert.match(await readFile(path.join(wurzel, ".leifui", "ablauf", "sehen.txt"), "utf8"), /viel/);
    const mal = gestartet.length;
    await ablaufLaufen(wurzel, { alle: true, starten });
    assert.equal(gestartet.length, mal);
  } finally { await rm(wurzel, { recursive: true, force: true }); }
});
