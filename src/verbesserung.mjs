#!/usr/bin/env node
// LeifUI Verbesserungsprüfung – Kreislauf „KI ändert, LeifUI prüft, Rückschritte werden gesperrt“.
//
//   vorher:   leifui verbesserung --app meine-app.mjs --vorher-messen
//   ändern:   (Mensch oder KI ändert die Oberfläche)
//   nachher:  leifui verbesserung --app meine-app.mjs            → Exit 1 bei belastbarer Verschlechterung
//   oder:     leifui verbesserung --vorher alt/vergleich.json --nachher neu/vergleich.json
//
// Gemessen wird nur die eigene App, mit derselben Statistik wie im Vergleich (Standard 5 Wiederholungen).
// Die Vorher-Messung liegt lokal (<berichte>/verbesserung/vorher.json): Wartezeiten hängen vom Rechner ab
// und gehören nicht ins Repository; dafür gibt es die feste Sperre der Modell-Kennzahlen im Projekt.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { fehlerText } from "./fehler-kurz.mjs";
import { berichtBasis, playwrightModul } from "./orte.mjs";
import { browserStarten } from "./browser-start.mjs";
import { VERGLEICH_AUFGABEN } from "./vergleich-apps.mjs";
import { eigeneAppLaden, vergleiche } from "./vergleich.mjs";
import { aenderungBewerten, verbesserungMd } from "./verbesserung-regeln.mjs";

const liste = (s) => (s ? s.split(",").map((x) => x.trim()).filter(Boolean) : null);
const lesen = (d) => JSON.parse(readFileSync(d, "utf8"));

async function messen(appDatei, { aufgaben, wiederholungen, geraete, haende }) {
  const app = await eigeneAppLaden(appDatei);
  const { chromium } = await import(playwrightModul() || "@playwright/test");
  const browser = await browserStarten(chromium);
  const stopp = app.starten ? await app.starten() : null;
  try {
    return await vergleiche({ apps: [app], aufgaben: aufgaben.filter((a) => app.aufgaben[a]), geraete, haende, wiederholungen, browser, log: (t) => console.log(t) });
  } finally {
    await browser.close();
    await stopp?.();
  }
}

async function main() {
  const { values: o } = parseArgs({ options: {
    app: { type: "string" }, "vorher-messen": { type: "boolean" }, vorher: { type: "string" }, nachher: { type: "string" }, aufgaben: { type: "string" },
    wiederholungen: { type: "string", default: "5" }, geraete: { type: "string", default: "handy" }, haende: { type: "string", default: "rechts" }, ausgabe: { type: "string" }, hilfe: { type: "boolean", short: "h" },
  } });
  if (o.hilfe) { console.log("leifui verbesserung – vorher/nachher messen und Rückschritte sperren\n\n  --app datei.mjs      eigene App (wie bei leifui vergleich)\n  --vorher-messen      Vorher-Messung speichern\n  --vorher/--nachher   zwei vergleich.json-Dateien statt Messung\n  --wiederholungen n   Standard 5\n  --aufgaben a,b       Standard alle der App\n  --ausgabe ordner     Standard <berichte>/verbesserung\n\nExit 1: belastbare Verschlechterung."); return; }
  const ordner = path.resolve(o.ausgabe || path.join(berichtBasis(), "verbesserung"));
  mkdirSync(ordner, { recursive: true });
  const vorherDatei = path.resolve(o.vorher || path.join(ordner, "vorher.json"));
  const optionen = { aufgaben: liste(o.aufgaben) || Object.keys(VERGLEICH_AUFGABEN), wiederholungen: Number(o.wiederholungen), geraete: liste(o.geraete), haende: liste(o.haende) };
  if (o["vorher-messen"]) {
    if (!o.app) throw new Error("--vorher-messen braucht --app.");
    const laeufe = await messen(o.app, optionen);
    writeFileSync(vorherDatei, `${JSON.stringify({ erstellt: new Date().toISOString(), laeufe }, null, 2)}\n`);
    console.log(`\nVorher-Messung: ${vorherDatei} (${laeufe.filter((l) => l.kennzahlen).length} Läufe). Jetzt ändern, dann ohne --vorher-messen prüfen.`);
    return;
  }
  if (!existsSync(vorherDatei)) throw new Error(`Keine Vorher-Messung (${vorherDatei}). Zuerst: leifui verbesserung --app … --vorher-messen`);
  const vorher = lesen(vorherDatei).laeufe;
  let nachher;
  if (o.nachher) nachher = lesen(path.resolve(o.nachher)).laeufe;
  else if (o.app) {
    nachher = await messen(o.app, optionen);
    writeFileSync(path.join(ordner, "nachher.json"), `${JSON.stringify({ erstellt: new Date().toISOString(), laeufe: nachher }, null, 2)}\n`);
  } else throw new Error("--app oder --nachher angeben.");
  const e = aenderungBewerten(vorher, nachher);
  writeFileSync(path.join(ordner, "bericht.md"), verbesserungMd(e));
  console.log(`\n${e.freigabe ? "Freigabe" : "GESPERRT"}: ${e.besser.length} besser, ${e.schlechter.length} schlechter, ${e.unklar.length} unklar.`);
  for (const x of e.schlechter) console.log(`  schlechter: ${x.aufgabe} · ${x.titel} ${x.vorher} → ${x.nachher}`);
  console.log(`Bericht: ${path.join(ordner, "bericht.md")}`);
  if (!e.freigabe) process.exitCode = 1;
}

if (process.argv[1]?.endsWith("verbesserung.mjs")) {
  main().catch((e) => { console.error(fehlerText(e)); process.exit(2); });
}
