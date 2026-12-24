#!/usr/bin/env node
// LeifUI Abgleich – einmalig echte Menschen beobachten und prüfen, wie gut die automatischen Zahlen passen.
//
//   leifui abgleich [--beobachtungen ordner] [--vergleich vergleich.json] [--entdecken entdecken.json] [--ausgabe ordner]
//
// Beobachtungen: JSON-Dateien wie daten/beobachtung-vorlage.json, eine je Person (ohne Namen), im eigenen
// Projekt (Standard .leifui/beobachtungen). Sie gehören nicht in ein öffentliches Repository.
import { mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { fehlerText } from "./fehler-kurz.mjs";
import { abgleichMd, abgleichen, beobachtungPruefen, modellJeZelle } from "./abgleich-regeln.mjs";
import { berichtBasis, projektWurzel } from "./orte.mjs";

const lesen = (datei) => (datei && existsSync(datei) ? JSON.parse(readFileSync(datei, "utf8")) : null);

function main() {
  const { values: o } = parseArgs({ options: { beobachtungen: { type: "string" }, vergleich: { type: "string" }, entdecken: { type: "string" }, ausgabe: { type: "string" }, hilfe: { type: "boolean", short: "h" } } });
  if (o.hilfe) { console.log("leifui abgleich – echte Beobachtungen gegen Messkern und KI-Testpersonen\n\n  --beobachtungen ordner  JSON je Person (Vorlage: daten/beobachtung-vorlage.json)\n  --vergleich datei       vergleich.json aus leifui vergleich\n  --entdecken datei       entdecken.json aus leifui entdecken\n  --ausgabe ordner        Standard <berichte>/abgleich"); return; }
  const basis = berichtBasis();
  const ordner = path.resolve(o.beobachtungen || path.join(projektWurzel(), ".leifui", "beobachtungen"));
  const dateien = existsSync(ordner) ? readdirSync(ordner).filter((n) => n.endsWith(".json") && !n.includes("vorlage")) : [];
  const beobachtungen = [];
  for (const d of dateien) {
    const inhalt = lesen(path.join(ordner, d));
    for (const [i, b] of (Array.isArray(inhalt) ? inhalt : inhalt?.beobachtungen || []).entries()) {
      const f = beobachtungPruefen(b);
      if (f.length) { console.error(`${d} #${i + 1}: ${f.join("; ")}`); process.exitCode = 1; continue; }
      beobachtungen.push(b);
    }
  }
  if (!beobachtungen.length) { console.log(`Keine Beobachtungen in ${ordner}. Vorlage: daten/beobachtung-vorlage.json kopieren und ausfüllen (Ablauf: TESTPROTOKOLL.md, Abschnitt Bedienbarkeit).`); return; }
  const vergleich = lesen(path.resolve(o.vergleich || path.join(basis, "vergleich", "vergleich.json")));
  const entdecken = lesen(path.resolve(o.entdecken || path.join(basis, "entdecken", "entdecken.json")));
  if (!vergleich && !entdecken) console.warn("Weder vergleich.json noch entdecken.json gefunden: nur die Beobachtungen selbst werden zusammengefasst.");
  const a = abgleichen(beobachtungen, modellJeZelle(vergleich, entdecken));
  const aus = path.resolve(o.ausgabe || path.join(basis, "abgleich"));
  mkdirSync(aus, { recursive: true });
  writeFileSync(path.join(aus, "abgleich.md"), abgleichMd(a));
  writeFileSync(path.join(aus, "abgleich.json"), `${JSON.stringify({ erstellt: new Date().toISOString(), ...a }, null, 2)}\n`);
  for (const u of a.urteile) console.log(`- ${u}`);
  console.log(`\nBericht: ${path.join(aus, "abgleich.md")}`);
}

if (process.argv[1]?.endsWith("abgleich.mjs")) {
  try { main(); } catch (e) { console.error(fehlerText(e)); process.exit(2); }
}
