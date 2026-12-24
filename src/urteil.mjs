#!/usr/bin/env node
// LeifUI Urteil (Baustein E): Menschliche Paarurteile lokal unter .leifui/gold/urteile.json speichern & prüfen.
//   leifui urteil --sieger A --verlierer B [--gleich] [--ziel ultra-minimal] [--geraet handy] [--grund "…"]
//   leifui urteil --liste [--json]
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { projektWurzel } from "./orte.mjs";
import { urteilEintragen, urteileStatistik, stabilePaare } from "./urteil-regeln.mjs";

const dateiPfad = (wurzel = projektWurzel()) => path.join(wurzel, ".leifui", "gold", "urteile.json");

export async function urteileLaden(wurzel = projektWurzel()) {
  return JSON.parse(await readFile(dateiPfad(wurzel), "utf8").catch(() => "[]"));
}

export async function urteilSpeichern(daten, wurzel = projektWurzel()) {
  const pfad = dateiPfad(wurzel);
  await mkdir(path.dirname(pfad), { recursive: true });
  const alt = await urteileLaden(wurzel);
  const neu = urteilEintragen(alt, daten);
  await writeFile(pfad, JSON.stringify(neu, null, 2));
  return { eintrag: neu.at(-1), statistik: urteileStatistik(neu), stabilePaare: stabilePaare(neu).length, datei: pfad };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, std) => { const i = process.argv.indexOf(`--${n}`); return i > 0 && process.argv[i + 1] !== undefined && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : std; };
  const json = process.argv.includes("--json");
  if (process.argv.includes("--liste")) {
    const liste = await urteileLaden();
    const aus = { statistik: urteileStatistik(liste), stabilePaare: stabilePaare(liste).length, urteile: liste };
    console.log(json ? JSON.stringify(aus, null, 2) : `Gesamt: ${aus.statistik.gesamt} Urteile, ${aus.statistik.eindeutigePaare} eindeutige Paare, ${aus.stabilePaare} stabil für Training.`);
  } else {
    const r = await urteilSpeichern({
      sieger: arg("sieger", ""),
      verlierer: arg("verlierer", ""),
      gleich: process.argv.includes("--gleich"),
      ziel: arg("ziel", ""),
      geraet: arg("geraet", "handy"),
      grund: arg("grund", ""),
    });
    console.log(json ? JSON.stringify(r, null, 2) : `Urteil #${r.eintrag.id} gespeichert (${r.eintrag.sieger} > ${r.eintrag.verlierer}). Gesamt: ${r.statistik.gesamt}, stabil: ${r.stabilePaare}.`);
  }
}
