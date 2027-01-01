// Erst Bild, dann Code: der Ablauf mit nachgestellter KI und nachgestellter Messung.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { ablauf } from "../src/atelier-ablauf.mjs";
import { speicher } from "../src/atelier-speicher.mjs";

const PNG = "data:image/png;base64,iVBORw0KGgo=", PROMPT = "A single finished app screen, front view, full bleed. ".repeat(4);
const HTML = `<header data-bereich="kopf"><h1>Drei Pflanzen brauchen heute Wasser</h1><p>Monstera, Calathea und Efeutute stehen auf der Liste.</p></header><section data-bereich="bild"><img src="bild:held" alt="x" data-auftrag="Leaf"></section>`;
async function aufbau({ treue = [60, 95], geraet = "handy", hoehe = 800, geschnitten = [] } = {}) {
  const wurzel = await mkdtemp(path.join(os.tmpdir(), "leifui-bildweg-")), auftraege = [], farben = [[1, 0, 0]], raster = [1, -1, 0, 0];
  let gebaut = 0;
  const ki = async ({ schema, text, bilder }) => {
    const f = Object.keys(schema.properties); auftraege.push({ f, text, bilder });
    if (f.includes("entwuerfe")) return { entwuerfe: [{ titel: "Blatt", idee: "Idee A", prompt: PROMPT }, { titel: "Leer", idee: "", prompt: "zu kurz" }, { titel: "Kanne", idee: "Idee B", prompt: PROMPT }] };
    if (f.includes("regionen")) return { titel: "Plan", idee: "Aus dem Bild", farben: { grund: "#fefefe", akzent: "#ff0000" }, regionen: [{ kennung: "held", art: "bild", x: 0, y: 0, breite: 100, hoehe: 50, was: "Blatt", frei: true }, { kennung: "ohne-platz", art: "bild", x: 0, y: 50, breite: 100, hoehe: 50, was: "Rest", frei: true }] };
    if (f.includes("seiten")) return { titel: "Pflanzen", seiten: [{ titel: "Start", zweck: "" }] };
    if (f.includes("navigation")) return { titel: "", idee: "", css: "", navigation: "", html: HTML };
    return { satz: "Näher dran", css: "h1{margin:0}", bereiche: [] };
  };
  const a = ablauf({
    speicher: speicher(wurzel), ki, bridge: "", tafel: async (l) => Buffer.from(String(l.length)), appLesen: null, juror: null,
    aufnehmen: async ({ seiten }) => ({ bilder: seiten.map((s) => ({ seite: s.id, media_type: "image/jpeg", data: "AAAA" })), fehler: [] }),
    bildmesser: {
      messen: async () => ({ breite: 400, hoehe, pixel: Array.from({ length: 50 }, () => [255, 255, 255]), farben, raster }),
      schneiden: async (_, k) => { geschnitten.push(...k); return k.map(() => ({ media_type: "image/jpeg", data: "AAAA" })); },
      // Gleiche Farben; das Raster ist so gewählt, dass genau die verlangte Nähe herauskommt.
      bau: async () => { const t = treue[Math.min(gebaut++, treue.length - 1)]; const r = t / 50 - 1, q = Math.sqrt(1 - r * r); return { farben, raster: [r, -r, q, -q], bild: { media_type: "image/jpeg", data: "BBBB" } }; },
    },
  });
  const id = await a.anlegen({ auftrag: "Pflanzen gießen", geraet });
  return { a, id, auftraege, geschnitten, ende: () => rm(wurzel, { recursive: true, force: true }) };
}
const fertig = async (a, j) => { await a.fertig(j); assert.equal(a.job(j.id).status, "fertig", a.job(j.id).fehler.join()); };

test("Weg: Aufträge schreiben, Bild einfügen, bauen, angleichen", async () => {
  const { a, id, auftraege, geschnitten, ende } = await aufbau();
  try {
    await fertig(a, await a.bildentwuerfe(id, { anzahl: 3, seed: 1 }));
    let p = await a.sicht(id);
    assert.deepEqual(p.bildentwuerfe.map((e) => [e.nr, e.titel, e.bild]), [[1, "Blatt", null], [2, "Kanne", null]], "ein unbrauchbarer Auftrag fällt weg");
    assert.match(p.bildentwuerfe[0].prompt, /Portrait image, aspect ratio 9:16/);
    await assert.rejects(a.ausBild(id, 1), /fehlt noch das Bild/); await assert.rejects(a.bildtafel(id), /Noch kein Bild/);
    await a.bildEinfuegen(id, { entwurf: 2, bilder: [PNG] });
    assert.equal((await a.bildtafel(id)).toString(), "1");
    await fertig(a, await a.ausBild(id, 2, { runden: 2 }));
    p = await a.sicht(id);
    const [k] = p.knoten, e = p.bildentwuerfe[1];
    assert.equal(e.knoten, k.id); assert.equal(k.titel, "Kanne"); assert.equal(k.vorlage.bild, e.bild);
    assert.equal(k.dna.farben.grund, "#ffffff", "die genannte Farbe rastet auf die gemessene ein");
    assert.equal(geschnitten.length, 1, "nur Bildteile mit einem Platz im Design"); assert.ok(k.bilder.held && !k.bilder["ohne-platz"]);
    assert.ok(k.verlauf.some((v) => v.art === "bild" && v.angenommen && /näher am Bild/.test(v.grund))); assert.equal(k.vorlage.treue.gesamt, 95);
    assert.equal(auftraege.find((x) => x.f.includes("regionen")).bilder.length, 1); assert.equal(auftraege.at(-1).bilder.length, 2, "beim Angleichen sieht die KI Vorlage und Bau");
    assert.match((await a.designInfo(id, 1)).bildplaetze[0].auftrag, /Leaf[\s\S]*aspect ratio/);
    // Ein ausgetauschtes Bild ist eine neue Vorlage, das gebaute Design bleibt.
    await a.bildEinfuegen(id, { entwurf: 2, bilder: [PNG] });
    assert.equal((await a.sicht(id)).bildentwuerfe[1].knoten, null); assert.equal((await a.sicht(id)).knoten.length, 1);
  } finally { await ende(); }
});

test("Angleichen hört nach zwei verworfenen Runden auf und behält den besseren Stand", async () => {
  const { a, id, auftraege, ende } = await aufbau({ treue: [60, 40] });
  try {
    const [e] = await a.bildEinfuegen(id, { bilder: [PNG] });
    assert.equal(e.titel, "Eigenes Bild");
    await fertig(a, await a.ausBild(id, e.nr, { runden: 3 }));
    const [k] = (await a.sicht(id)).knoten;
    assert.equal(k.stand, 0); assert.equal(k.verlauf.filter((v) => !v.angenommen).length, 2); assert.equal(k.titel, "Plan", "ein eigenes Bild bekommt seinen Namen aus dem Bauplan");
    assert.equal(auftraege.filter((x) => x.f.includes("satz")).length, 2); assert.match(auftraege.at(-1).text, /schon verworfen/);
  } finally { await ende(); }
});

test("Klare Absagen: falsches Format, kein Bild, laufende App, unbekannter Bildplatz", async () => {
  const { a, id, auftraege, ende } = await aufbau({ hoehe: 200 });
  try {
    await a.bildEinfuegen(id, { bilder: [PNG] });
    const j = await a.ausBild(id, 1); await a.fertig(j);
    assert.match(a.job(j.id).fehler.join(), /Querformat/); assert.equal(auftraege.length, 0, "vor jeder KI-Anfrage"); assert.equal((await a.sicht(id)).knoten.length, 0);
    await assert.rejects(a.bildEinfuegen(id, { bilder: [] }), /Bild anhängen/); await assert.rejects(a.bildEinfuegen(id, { entwurf: 9, bilder: [PNG] }), /gibt es nicht/);
    const app = await a.anlegen({ auftrag: "App", art: "app", appUrl: "http://localhost:3000", seiten: "Start=/" });
    await assert.rejects(a.bildentwuerfe(app), /laufende App/);
    const q = a.einreichen ? await a.einreichen(id, { titel: "T", idee: "I", css: "", navigation: "", html: HTML }) : null;
    if (q) {
      await assert.rejects(a.bild(id, q.nr, { platz: "fehlt", bilder: [PNG] }), /Bildplatz/); await assert.rejects(a.bild(id, q.nr, {}), /Bild anhängen/);
      assert.ok((await a.bild(id, q.nr, { platz: "held", bilder: [PNG] })).bilder.held);
    }
  } finally { await ende(); }
});
