#!/usr/bin/env node
// KI-Stufe der Testpersonen-Prüfung: Der Messlauf (testpersonen-browser-pruefung.mjs)
// findet die Stellen, hier spielt Claude an genau diesen Stellen die Persona und sagt
// in Ich-Form, was sie versteht, was nicht und ob sie aufgeben würde.
//
//   node leifui/src/testpersonen-ki.mjs [--persona jonas-18] [--max 4] [--modell sonnet]
//
// Nutzt die lokale Claude-Code-Anmeldung wie das Design-Studio (claude -p), keinen API-Schlüssel.
// Ohne Werkzeuge: Claude bekommt nur Text, Bildschirmfoto und Messbefunde, liest und schreibt nichts.
// Mit Bild liefert Claude zusätzlich Designkritik mit Stellen (UICrit-Verfahren); sie wird als
// `ki-…png` eingezeichnet.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { personasLaden, personaVollstaendig, personaFuerAlter, kiAuftrag, kiAntwortLesen, kiPruefen, KI_SCHEMA, berichtMd } from "./testpersonen-regeln.mjs";
import { cliStarten } from "./cli-start.mjs";
import { claudeUmgebung, kiNachricht } from "./claude.mjs";
import { berichtOrdner } from "./orte.mjs";
import { browserStarten } from "./browser-start.mjs";
import { bildZeichnen } from "./testpersonen-browser.mjs";

const arg = (n, std) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : std; };
const ausgabe = path.resolve(arg("ausgabe", berichtOrdner()));
const MODELL = arg("modell", "sonnet");
const MAX = Number(arg("max", 6));

const berichtDatei = path.join(ausgabe, "testpersonen.json");
const bericht = JSON.parse(await readFile(berichtDatei, "utf8").catch(() => "null"));
if (!bericht) throw new Error(`Kein Messlauf in ${ausgabe}. Zuerst: node leifui/src/testpersonen-browser-pruefung.mjs`);
const benannt = (await personasLaden()).personas.map(personaVollstaendig);
const personaVon = (id) => benannt.find((p) => p.id === id) || personaFuerAlter(String(id).replace(/\D/g, "") || 30);

/** Ein Aufruf von Claude Code ohne Werkzeuge mit strukturierter Antwort. */
async function claudeFragen(system, text, bilder) {
  const args = ["-p", "--output-format", "stream-json", "--verbose", "--input-format", "stream-json", "--model", MODELL, "--effort", "low",
    "--tools", "", "--strict-mcp-config", "--disable-slash-commands", "--no-session-persistence",
    "--system-prompt", system, "--json-schema", JSON.stringify(KI_SCHEMA)];
  const r = await cliStarten("claude", args, { stdinText: kiNachricht(text, bilder), cwd: ausgabe, env: claudeUmgebung(process.env) });
  const ende = r.aus.split("\n").map((z) => { try { return JSON.parse(z); } catch { return null; } }).filter((e) => e?.type === "result").at(-1);
  if (!ende) throw new Error(`claude endete mit ${r.code}: ${r.fehler.slice(0, 300)}`);
  if (ende.is_error) throw new Error(`claude Fehler: ${String(ende.result || "").slice(0, 300)}`);
  return ende;
}

const kiBilder = [];
const wahl = arg("persona", null);
const auswahl = bericht.laeufe.filter((l) => !wahl || l.persona === wahl).slice(0, MAX);
console.log(`KI-Stufe: ${auswahl.length} Lauf/Läufe mit Modell ${MODELL}.`);
for (const lauf of auswahl) {
  const persona = personaVon(lauf.persona);
  const { system, prompt } = kiAuftrag(lauf, persona);
  const bilder = [];
  if (lauf.bild) {
    const daten = await readFile(path.join(ausgabe, lauf.bild)).catch(() => null);
    if (daten) bilder.push({ media_type: "image/png", data: daten.toString("base64") });
  }
  try {
    const ende = await claudeFragen(system, bilder.length ? prompt : prompt.replace("Das angehängte Bild zeigt deinen ersten Bildschirm.", "Ein Bild gibt es nicht; dir steht nur der Text zur Verfügung."), bilder);
    const antwort = kiPruefen(kiAntwortLesen(ende), lauf.textAuszug);
    if (!antwort) throw new Error(`keine lesbare Antwort: ${String(ende.result || "").slice(0, 200)}`);
    lauf.ki = { modell: MODELL, mitBild: bilder.length > 0, ...antwort };
    console.log(`✓ ${persona.name} (${persona.alter}) · ${lauf.geraet} · ${lauf.url}: ${antwort.eindruck}`);
    if (antwort.unklar.length) console.log(`  versteht nicht: ${antwort.unklar.join(", ")}`);
    if (antwort.unbelegt?.length) console.log(`  nicht im Seitentext belegt: ${antwort.unbelegt.join(", ")}`);
    if (antwort.kritik?.length && bilder.length) {
      console.log(`  Designkritik: ${antwort.kritik.length} Punkte`);
      lauf.bilder = { ...(lauf.bilder || {}), ki: `ki-${lauf.bild}` };
      kiBilder.push({ lauf, daten: Buffer.from(bilder[0].data, "base64") });
    }
  } catch (e) {
    console.error(`FEHLER ${lauf.persona} ${lauf.url}: ${e.message.split("\n")[0]}`);
    process.exitCode = 1;
  }
}

// KI-Kritik einzeichnen (Prozentangaben → Pixel des Bildschirmfotos, Größe aus dem PNG-Kopf).
if (kiBilder.length) {
  const { chromium } = await import("@playwright/test");
  const browser = await browserStarten(chromium, {}, { zuerst: "playwright" });
  const page = await browser.newPage();
  for (const { lauf, daten } of kiBilder) {
    const breite = daten.readUInt32BE(16), hoehe = daten.readUInt32BE(20);
    const marken = lauf.ki.kritik.map((k, i) => ({ nr: `K${i + 1}`, schwere: k.schwere, x: (k.x / 100) * breite, y: (k.y / 100) * hoehe, w: (k.b / 100) * breite, h: (k.h / 100) * hoehe }));
    await writeFile(path.join(ausgabe, lauf.bilder.ki), await bildZeichnen(page, daten, { cssBreite: breite, marken }));
  }
  await browser.close();
}
await writeFile(berichtDatei, JSON.stringify(bericht, null, 2));
const personas = bericht.personas.map((p) => ({ ...personaVon(p.id), ...p }));
await writeFile(path.join(ausgabe, "testpersonen.md"), berichtMd(bericht.laeufe, { personas }));
console.log(`\nBericht mit KI-Stimmen: ${path.join(ausgabe, "testpersonen.md")}`);
