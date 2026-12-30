#!/usr/bin/env node
// Findet LeifUI auf diesem Rechner und reicht den Befehl weiter. Der Mod selbst enthält kein LeifUI.
import { spawn } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const lesen = (datei) => { try { return JSON.parse(readFileSync(datei, "utf8")); } catch { return null; } };
const istLeifui = (ordner) => Boolean(ordner) && path.isAbsolute(ordner) && lesen(path.join(ordner, "package.json"))?.name === "leifui-tools" && existsSync(path.join(ordner, "src", "cli.mjs"));

/**
 * Reihenfolge: Einstellung, neben dem Mod, zuletzt der Ort, von dem „leifui app“ lief.
 * Nie im offenen Projekt suchen: Ein fremdes Projekt könnte sich als LeifUI ausgeben, und sein Code würde hier gestartet.
 */
export function leifuiFinden({ hier = path.dirname(fileURLToPath(import.meta.url)), env = process.env } = {}) {
  const gemerkt = lesen(path.join(env.LEIFUI_HEIM || path.join(os.homedir(), ".leifui"), "ort.json"))?.ordner;
  return [env.LEIFUI_ORT, path.dirname(hier), gemerkt].find(istLeifui) || null;
}

// Verknüpfungen auflösen wie Node selbst, sonst endet der Start über einen verknüpften Ordner still ohne Wirkung.
const direktGestartet = () => { try { return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url); } catch { return false; } };
if (direktGestartet()) {
  const ordner = leifuiFinden();
  if (!ordner) { console.error("LeifUI ist auf diesem Rechner nicht zu finden. Einmal „leifui app“ starten, dann kennt der Mod den Ort. Oder den Ordner in den Einstellungen des Mods eintragen."); process.exit(3); }
  spawn(process.execPath, [path.join(ordner, "src", "cli.mjs"), ...process.argv.slice(2)], { cwd: process.env.LEIFUI_SITZUNG || process.cwd(), stdio: "inherit", windowsHide: true })
    .on("error", (e) => { console.error(e.message); process.exit(1); }).on("exit", (code) => process.exit(code ?? 1));
}
