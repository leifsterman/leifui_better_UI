import { existsSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { ablauf } from "../src/atelier-ablauf.mjs";
import { speicher } from "../src/atelier-speicher.mjs";
import { baukastenOrt, bibliothekenBereinigen, importErlaubt, reactBauen } from "../src/atelier-react.mjs";

// Der echte Bau braucht den Baukasten (npm). Ohne ihn läuft nur der Ablauf mit Attrappe.
const baukasten = existsSync(path.join(baukastenOrt(), "node_modules", "esbuild")) && existsSync(path.join(baukastenOrt(), "node_modules", "react-dom"));

test("React: nur gewählte Bibliotheken, keine Pfade", () => {
  assert.deepEqual(bibliothekenBereinigen(["Sonner", "sonner", "boese", "__proto__"]), ["sonner"]);
  assert.ok(importErlaubt("react", []) && importErlaubt("@base-ui/react/dialog", ["base-ui"]));
  for (const x of ["sonner", "../x", "react/../../package.json", "C:/x", "/etc/passwd", "react\\..\\x"]) assert.equal(importErlaubt(x, []), false, x);
});

test("React: der Bau bindet keine Dateien vom Rechner ein", { skip: !baukasten }, async () => {
  assert.match(await reactBauen("export default function App(){return <p>Hallo</p>}", []), /Hallo/);
  for (const code of [
    `import x from "../package.json"; export default () => x;`,
    `export default async () => { const n = "package"; return await import("./" + n + ".json"); };`,
    `export default () => { const n = "package"; return require("../" + n + ".json"); };`,
  ]) await assert.rejects(reactBauen(code, []), /nicht erlaubt|keine Dateien/);
});

async function aufbau() {
  const wurzel = await mkdtemp(path.join(os.tmpdir(), "leifui-react-test-")), auftraege = [], eingerichtet = [];
  let kaputt = 1;
  const ki = async ({ schema, text }) => {
    const f = Object.keys(schema.properties); auftraege.push({ f, text });
    if (f.includes("seiten")) return { titel: "Einkauf", seiten: [{ titel: "Start", zweck: "" }, { titel: "Listen", zweck: "" }] };
    if (f.includes("richtungen")) return { richtungen: [{ titel: "Stil", idee: "Idee", farben: {} }] };
    if (f.includes("code")) return { titel: "Entwurf", idee: "I", satz: "S", css: "h1{font-size:40px}", code: kaputt-- > 0 ? "KAPUTT" : "export default () => 1" };
    return { html: `<main data-bereich="inhalt">${"Text ".repeat(10)}</main>`, css: "", navigation: "", titel: "H", idee: "i" };
  };
  const a = ablauf({
    speicher: speicher(wurzel), ki, bridge: "BRUECKE", tafel: async () => Buffer.from("x"), appLesen: null, bildErzeugen: null, juror: null,
    aufnehmen: async ({ seiten }) => ({ bilder: seiten.map((s) => ({ seite: s.id, media_type: "image/jpeg", data: "AAAA" })), fehler: [] }),
    reactBauer: { einrichten: async (ids) => eingerichtet.push(ids), bauen: async (code) => { if (code === "KAPUTT") throw new Error("Zeile 1 kaputt"); return `GEBAUT:${code}`; } },
  });
  return { a, auftraege, eingerichtet, ende: () => rm(wurzel, { recursive: true, force: true }) };
}

test("React: nur auf ausdrückliche Wahl, ein Baufehler geht einmal zurück an die KI", async () => {
  const { a, auftraege, eingerichtet, ende } = await aufbau();
  try {
    const id = await a.anlegen({ auftrag: "Einkaufsliste für die WG" });
    await a.fertig(a.richtungen(id, { anzahl: 1, seed: 1, bibliotheken: ["sonner"] }));
    assert.equal(eingerichtet.length, 0, "Bibliotheken allein schalten React nicht ein");
    assert.equal((await a.holen(id)).knoten[0].react, undefined);

    const j = a.richtungen(id, { anzahl: 1, seed: 2, react: true, bibliotheken: ["sonner", "unbekannt"] }); await a.fertig(j);
    assert.equal(a.job(j.id).status, "fertig", a.job(j.id).fehler.join());
    assert.deepEqual(eingerichtet[0], ["sonner"]);
    assert.match(auftraege.at(-1).text, /Zeile 1 kaputt/);
    const k = (await a.holen(id)).knoten[1];
    assert.deepEqual([k.status, k.seiten, k.react], ["fertig", ["start", "listen"], { bibliotheken: ["sonner"] }]);
    const html = await a.dokument(id, k.id);
    assert.match(html, /<div id="app" data-react><\/div>\n<script nonce="[0-9a-f]+">GEBAUT:/);
    await assert.rejects(a.bereich(id, k.id, { seite: "start", bereich: "kopf" }), /React/);

    await a.fertig(await a.varianten(id, k.nr, { anzahl: 1 }));
    assert.deepEqual((await a.holen(id)).knoten[2].react, k.react);
    const { text } = await a.ausgeben(id, k.id);
    assert.match(text, /sonner@/); assert.match(text, /export default/);
  } finally { await ende(); }
});
