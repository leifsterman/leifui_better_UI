// LeifUI Tools – wo was liegt. Das Paket bringt Code (src/) und Daten (daten/) mit; Berichte landen im
// geprüften Projekt: Ordner aus leifui.json („berichte“, relativ zum Projekt), sonst .leifui/berichte.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const SRC = path.dirname(fileURLToPath(import.meta.url));
export const PAKET = path.dirname(SRC);
export const DATEN = path.join(PAKET, "daten");
/** Node-Argumente für einen LeifUI-Befehl als eigenen Prozess; ungefangene Fehler kommen kurz statt als Stapel. */
export const skriptArgumente = (skript, argumente = []) => ["--import", pathToFileURL(path.join(SRC, "fehler-kurz.mjs")).href, path.join(SRC, skript), ...argumente];

/** Projektwurzel: LEIFUI_PROJEKT oder aktuelles Verzeichnis. */
export const projektWurzel = () => path.resolve(process.env.LEIFUI_PROJEKT || process.cwd());

/** Basis aller Berichte des Projekts. */
export function berichtBasis(wurzel = projektWurzel()) {
  let basis = null;
  try { basis = JSON.parse(readFileSync(path.join(wurzel, "leifui.json"), "utf8")).berichte; } catch { /* kein Profil */ }
  return path.resolve(wurzel, typeof basis === "string" && basis ? basis : path.join(".leifui", "berichte"));
}

/** Ordner des Live-Tester-Berichts; LEIFUI_AUSGABE (früher LEIFPLANNER_UI_AUSGABE) ersetzt ihn ganz. */
export function berichtOrdner() {
  const env = process.env.LEIFUI_AUSGABE || process.env.LEIFPLANNER_UI_AUSGABE;
  return env ? path.resolve(env) : path.join(berichtBasis(), "testpersonen");
}

/** Eigener Browser (z. B. installiertes Chrome): LEIFUI_BROWSER, früher LEIFPLANNER_BROWSER. */
export const browserPfad = () => process.env.LEIFUI_BROWSER || process.env.LEIFPLANNER_BROWSER || null;
/** Playwright-Ersatz für Tests: LEIFUI_PLAYWRIGHT_MODULE, früher LEIFPLANNER_PLAYWRIGHT_MODULE. */
export const playwrightModul = () => process.env.LEIFUI_PLAYWRIGHT_MODULE || process.env.LEIFPLANNER_PLAYWRIGHT_MODULE || null;
