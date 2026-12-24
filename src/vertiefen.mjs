#!/usr/bin/env node
// LeifUI Vertiefen (Baustein H4): Gewählte Variante mit Hinweisen, Bild und Sperrklinken-Testdatei verfeinern.
//   leifui vertiefen --rennen <rennen.json> [--variante <name>] [--ziel "…"] [--zielprofil <id>] [--url …] [--bild …] [--ausgabe <ordner>] [--json]
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { berichtBasis, projektWurzel } from "./orte.mjs";
import { rasterHinweise } from "./ausrichtung-lernen-regeln.mjs";
import { standLaden } from "./ausrichtung-lernen.mjs";
import { fremd } from "./seitentext.mjs";
import { vertiefenAuftrag, sperrklinkenTest } from "./vertiefen-regeln.mjs";

export async function vertiefenErstellen({ rennen = null, variante = null, ziel = null, zielprofil = null, url = null, bild = null, stelle = null, geraet = "handy", persona = "jonas-18", aufgaben = [] } = {}) {
  let daten = null;
  if (rennen) daten = typeof rennen === "string" ? JSON.parse(await readFile(path.resolve(projektWurzel(), rennen), "utf8")) : rennen;
  const roh = variante || daten?.rang?.[0]?.name || "variante-1", gewaehlt = fremd(roh);
  const hinweise = daten?.hinweise?.[roh] || [];
  const zielText = ziel || daten?.ziel || "klar verständlich und einfach zu bedienen";
  const auftrag = vertiefenAuftrag({ variante: gewaehlt, ziel: zielText, zielprofil, hinweise, stelle, bild, url, raster: rasterHinweise(await standLaden()) });
  const testCode = sperrklinkenTest({ name: gewaehlt, url: url || "/", geraet, persona, aufgaben });
  return { variante: gewaehlt, ziel: zielText, zielprofil, hinweise, auftrag, testCode };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, std) => { const i = process.argv.indexOf(`--${n}`); return i > 0 && process.argv[i + 1] !== undefined && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : std; };
  const ausgabe = path.resolve(arg("ausgabe", path.join(berichtBasis(), "vertiefen")));
  const res = await vertiefenErstellen({
    rennen: arg("rennen", null),
    variante: arg("variante", null),
    ziel: arg("ziel", null),
    zielprofil: arg("zielprofil", null),
    url: arg("url", null),
    bild: arg("bild", null),
    geraet: arg("geraet", "handy"),
    persona: arg("persona", "jonas-18"),
    aufgaben: arg("aufgabe", "") ? arg("aufgabe", "").split(";").map((s) => s.trim()).filter(Boolean) : [],
  });
  await mkdir(ausgabe, { recursive: true });
  const auftragDatei = path.join(ausgabe, "vertiefen-auftrag.md");
  const testDatei = path.join(ausgabe, "vertiefen.spec.mjs");
  await writeFile(auftragDatei, res.auftrag);
  await writeFile(testDatei, res.testCode);
  if (process.argv.includes("--json")) console.log(JSON.stringify({ ...res, auftragDatei, testDatei }, null, 2));
  else console.log(`${res.auftrag}\n\nGespeichert:\n- ${auftragDatei}\n- ${testDatei}`);
}
