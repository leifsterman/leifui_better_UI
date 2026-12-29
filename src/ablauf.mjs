// leifui ablauf – führt durch alle Prüfungen in fester Reihenfolge. Von selbst läuft nur, was nichts kostet.
//   leifui ablauf [--url <adresse>] [--paket <android-paket>]     Stand und Vorschlag
//   leifui ablauf --weiter | --alle | --schritt <id> | --neu
// Ausgaben je Schritt: .leifui/ablauf/<id>.txt (angezeigt werden nur die letzten Zeilen, das spart KI-Kontext).
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { SCHRITTE, argumente, fehlt, naechster, stand, standText, statusAus, vorschlag } from "./ablauf-regeln.mjs";
import { cliStarten } from "./cli-start.mjs";
import { projektWurzel, skriptArgumente } from "./orte.mjs";
import { BEFEHLE } from "./cli.mjs";

const json = async (datei) => readFile(datei, "utf8").then(JSON.parse).catch(() => null);
const orte = (wurzel) => ({ datei: path.join(wurzel, ".leifui", "ablauf.json"), ordner: path.join(wurzel, ".leifui", "ablauf") });

/** Was bekannt ist: Angaben des Aufrufs, sonst vom letzten Mal, dazu die Anmeldesitzung aus leifui.json. */
export async function lageLesen(wurzel, { url = null, paket = null } = {}) {
  const zustand = (await json(orte(wurzel).datei)) || { schritte: {} }, profil = await json(path.join(wurzel, "leifui.json"));
  const lage = { url: url || zustand.url || null, paket: paket || zustand.paket || null, sitzung: Boolean(profil?.sitzung), profil: Boolean(profil) };
  zustand.url = lage.url; zustand.paket = lage.paket;
  // Ein vorhandenes Profil wird nie überschrieben.
  if (profil) zustand.schritte.einrichten ||= { status: "ok" };
  return { zustand, lage };
}

export async function schrittAusfuehren(wurzel, s, lage, zustand, { starten = cliStarten } = {}) {
  const { datei, ordner } = orte(wurzel);
  await mkdir(ordner, { recursive: true });
  const r = await starten(process.execPath, skriptArgumente(BEFEHLE[s.befehl][0], argumente(s, lage)), { cwd: wurzel, zeitMs: 1200000 }).catch((e) => ({ code: 2, aus: "", fehler: e.message }));
  const text = `${r.aus}\n${r.fehler}`.trim();
  await writeFile(path.join(ordner, `${s.id}.txt`), `${text}\n`);
  zustand.schritte[s.id] = { status: statusAus(r.code), zeit: new Date().toISOString() };
  await writeFile(datei, JSON.stringify(zustand, null, 2));
  return { status: zustand.schritte[s.id].status, kurz: text.split(/\r?\n/).filter(Boolean).slice(-8).join("\n") };
}

export async function ablaufLaufen(wurzel, { url, paket, weiter = false, alle = false, schritt = null, neu = false, starten, melden = () => {} } = {}) {
  if (neu) await rm(orte(wurzel).datei, { force: true });
  const { zustand, lage } = await lageLesen(wurzel, { url, paket });
  const einer = async (s) => {
    melden(`▶ ${s.titel}`);
    const r = await schrittAusfuehren(wurzel, s, lage, zustand, { starten });
    melden(`  ${r.status}\n${r.kurz.replace(/^/gm, "  ")}`);
    if (s.id === "einrichten" && r.status === "ok") lage.sitzung = Boolean((await json(path.join(wurzel, "leifui.json")))?.sitzung);
  };
  if (schritt) {
    const s = SCHRITTE.find((x) => x.id === schritt);
    if (!s) throw new Error(`Schritt „${schritt}“ gibt es nicht: ${SCHRITTE.map((x) => x.id).join(", ")}.`);
    if (s.ki || s.vonHand) throw new Error(`„${s.titel}“ startest du selbst: ${s.hinweis}.`);
    if (fehlt(s, lage)) throw new Error(`„${s.titel}“ braucht: ${fehlt(s, lage)}.`);
    await einer(s);
  } else if (weiter || alle) {
    for (let s; (s = naechster(zustand, lage)); ) { await einer(s); if (!alle) break; }
  }
  return { zustand, lage, schritte: stand(zustand, lage), vorschlag: vorschlag(zustand, lage), text: standText(zustand, lage) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { values: o } = parseArgs({ options: { url: { type: "string" }, paket: { type: "string" }, weiter: { type: "boolean" }, alle: { type: "boolean" }, schritt: { type: "string" }, neu: { type: "boolean" } } });
    const r = await ablaufLaufen(projektWurzel(), { ...o, melden: (t) => console.log(t) });
    console.log(`\n${r.text}`);
  } catch (e) {
    console.error(e.message);
    process.exitCode = 2;
  }
}
