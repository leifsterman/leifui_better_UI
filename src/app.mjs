#!/usr/bin/env node
// LeifUI App – das Atelier als eigenes Programmfenster mit eigenem Arbeitsordner; auf Wunsch mit Startsymbol unter Windows.
import { execFile } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { argumenteLesen } from "./atelier.mjs";
import { atelierVerbinden, fensterOeffnen } from "./atelier-client.mjs";
import { PAKET, SRC } from "./orte.mjs";

export const HILFE = `leifui app – LeifUI als eigenes Fenster

  leifui app [ordner]                öffnen; Projekte liegen im Ordner, ohne Angabe in ~/LeifUI
  leifui app --installieren          Startsymbol auf Desktop und im Startmenü anlegen (Windows)
  leifui app --entfernen             Startsymbole wieder löschen; Projekte bleiben

Es ist dieselbe Oberfläche wie „leifui atelier“, nur unabhängig von einem Projekt. Das Fenster stellt Edge oder Chrome bereit,
gerechnet wird auf diesem Rechner. Für Entwürfe braucht es mindestens eine angemeldete KI: leifui doctor`;

export const arbeitsordner = (wunsch) => path.resolve(wunsch || process.env.LEIFUI_PROJEKT || path.join(os.homedir(), "LeifUI"));

/** Warum sich von hier kein dauerhaftes Startsymbol anlegen lässt; null, wenn alles gut ist. */
export function ortPruefen(paket = PAKET) {
  if (/[\\/]_npx[\\/]/.test(paket)) return "LeifUI läuft gerade aus dem Zwischenspeicher von npx, der geleert wird. Erst fest installieren: npm install -g github:leifsterman/leifui_better_UI";
  // In einem Git-Worktree ist .git eine Datei: Der Ordner verschwindet mit der Aufgabe.
  if (existsSync(path.join(paket, ".git")) && statSync(path.join(paket, ".git")).isFile()) return `${paket} ist ein vorübergehender Arbeitsordner von Git. Den Befehl im Hauptordner von LeifUI ausführen.`;
  return null;
}

/** Merkt sich den dauerhaften Ort von LeifUI, damit der Claude-Mod ihn findet, wenn er getrennt installiert ist. */
export async function ortMerken(paket = PAKET) {
  if (ortPruefen(paket)) return false;
  const heim = process.env.LEIFUI_HEIM || path.join(os.homedir(), ".leifui");
  await mkdir(heim, { recursive: true });
  await writeFile(path.join(heim, "ort.json"), `${JSON.stringify({ ordner: paket })}\n`);
  return true;
}

// Pfade gehen als Umgebungsvariablen hinein, nie in den Befehlstext.
const SYMBOL = `$ErrorActionPreference='Stop'
$s=New-Object -ComObject WScript.Shell
foreach($d in $env:LEIFUI_ZIELE -split '\\|'){
$l=$s.CreateShortcut((Join-Path $d 'LeifUI.lnk'));$l.TargetPath=$env:LEIFUI_NODE;$l.Arguments='"'+$env:LEIFUI_CLI+'" app';$l.WorkingDirectory=$env:LEIFUI_ORDNER;$l.IconLocation=$env:LEIFUI_ICON;$l.WindowStyle=7;$l.Description='LeifUI: Designs entwerfen, messen und vergleichen';$l.Save()}`;
const powershell = (befehl, env = {}) => new Promise((ok, fehler) => execFile("powershell", ["-NoProfile", "-NonInteractive", "-Command", befehl], { env: { ...process.env, ...env }, windowsHide: true, timeout: 30000 }, (e, aus, err) => (e ? fehler(new Error(String(err || e.message).trim().split("\n")[0])) : ok(aus.trim()))));
/** Desktop und Startmenü; LEIFUI_SYMBOLORDNER ersetzt beide (für Tests). */
export async function symbolOrdner() {
  if (process.env.LEIFUI_SYMBOLORDNER) return [process.env.LEIFUI_SYMBOLORDNER];
  return (await powershell("[Environment]::GetFolderPath('Desktop');[Environment]::GetFolderPath('Programs')")).split(/\r?\n/).filter(Boolean);
}

export async function installieren() {
  if (process.platform !== "win32") throw new Error("Startsymbole legt LeifUI nur unter Windows an. Sonst genügt der Befehl: leifui app");
  const grund = ortPruefen();
  if (grund) throw new Error(grund);
  await ortMerken();
  const ziele = await symbolOrdner(), ordner = arbeitsordner();
  await mkdir(ordner, { recursive: true });
  await powershell(SYMBOL, { LEIFUI_ZIELE: ziele.join("|"), LEIFUI_NODE: process.execPath, LEIFUI_CLI: path.join(SRC, "cli.mjs"), LEIFUI_ORDNER: ordner, LEIFUI_ICON: path.join(PAKET, "oberflaeche", "leifui.ico") });
  return ziele.map((z) => path.join(z, "LeifUI.lnk"));
}
export async function entfernen() {
  const dateien = (await symbolOrdner()).map((z) => path.join(z, "LeifUI.lnk")).filter((d) => existsSync(d));
  for (const d of dateien) await rm(d);
  return dateien;
}

async function haupt() {
  const { befehl, o } = argumenteLesen(process.argv.slice(2));
  if (o.hilfe || befehl === "hilfe") return console.log(HILFE);
  if (o.installieren) return console.log(`Angelegt:\n${(await installieren()).map((d) => `  ${d}`).join("\n")}\nStarten: Doppelklick auf „LeifUI“.`);
  if (o.entfernen) { const weg = await entfernen(); return console.log(weg.length ? `Gelöscht:\n${weg.map((d) => `  ${d}`).join("\n")}` : "Es gibt keine Startsymbole."); }
  await ortMerken().catch(() => {}); // nur eine Hilfe für den Mod, kein Grund abzubrechen
  const ordner = arbeitsordner(befehl);
  await mkdir(ordner, { recursive: true });
  process.env.LEIFUI_PROJEKT = ordner; // gilt auch für den Server, den die Verbindung startet
  const c = await atelierVerbinden();
  if (!o["ohne-fenster"]) fensterOeffnen(c.adresse);
  console.log(`LeifUI ist offen. Projekte liegen in ${ordner}\nFalls kein Fenster erscheint: ${c.adresse}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) haupt().catch((e) => { console.error(e.message); process.exitCode = 1; });
