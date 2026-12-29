// LeifUI – welche KI-Programme bereitstehen und mit welchem Schlüssel sie laufen. Nur Dateien und Umgebung, kein Aufruf.
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const BEZAHLSCHLUESSEL = ["GEMINI_API_KEY", "GOOGLE_API_KEY"];

/**
 * Umgebung für Textaufrufe der Gemini-CLI. GEMINI_API_KEY gehört dem Bildgenerator und kann kosten: Für Text gilt nur
 * GEMINI_FREE_KEY oder die eigene Anmeldung der CLI. Leer statt gelöscht, damit die CLI den Schlüssel nicht aus einer
 * .env-Datei des Projekts nachlädt. LEIFUI_GEMINI_BEZAHLT=1 erlaubt den Bezahlschlüssel ausdrücklich.
 */
export function geminiUmgebung(env = process.env) {
  if (env.LEIFUI_GEMINI_BEZAHLT === "1") return { ...env };
  return { ...env, ...Object.fromEntries(BEZAHLSCHLUESSEL.map((k) => [k, ""])), ...(env.GEMINI_FREE_KEY ? { GEMINI_API_KEY: env.GEMINI_FREE_KEY } : {}) };
}

/** Modellwahl für die Gemini-CLI: LEIFUI_GEMINI_MODELL, sonst mit kostenlosem Schlüssel „flash“ (das große Modell hat dort kein Kontingent). */
export function geminiModell(env = process.env) {
  const m = env.LEIFUI_GEMINI_MODELL || (env.GEMINI_FREE_KEY && env.LEIFUI_GEMINI_BEZAHLT !== "1" ? "flash" : "");
  return m ? ["-m", m] : [];
}

function imPfad(cmd, env) {
  const endungen = process.platform === "win32" ? [".cmd", ".exe", ".bat"] : [""];
  return String(env.PATH || env.Path || "").split(path.delimiter).filter(Boolean).some((d) => endungen.some((e) => existsSync(path.join(d, `${cmd}${e}`))));
}

/** Die drei KIs mit Stand: { id, name, da, hinweis }. „da“ heißt: installiert und ein Zugang ist zu sehen. */
export function kiZugaenge({ env = process.env, heim = os.homedir() } = {}) {
  const installiert = (id) => imPfad(id, env);
  const codex = existsSync(path.join(env.CODEX_HOME || path.join(heim, ".codex"), "auth.json"));
  const gemini = Boolean(env.GEMINI_FREE_KEY) || env.LEIFUI_GEMINI_BEZAHLT === "1" || existsSync(path.join(heim, ".gemini", "oauth_creds.json"));
  const eintrag = (id, name, zugang, fehlt, hinweis = "") => {
    const inst = installiert(id);
    return { id, name, da: inst && zugang, hinweis: !inst ? `Das Programm „${id}“ ist nicht installiert.` : !zugang ? fehlt : hinweis };
  };
  return [
    eintrag("claude", "Claude", true, ""),
    eintrag("codex", "GPT", codex, "Noch nicht angemeldet: codex login"),
    eintrag("gemini", "Gemini", gemini, "Kein kostenloser Zugang: GEMINI_FREE_KEY setzen oder gemini einmal anmelden.", env.LEIFUI_GEMINI_BEZAHLT === "1" ? "Nutzt den bezahlten Schlüssel." : "Kostenloser Zugang: Google darf Eingaben zur Verbesserung nutzen."),
  ];
}
export const KI_NAME = Object.freeze({ claude: "Claude", codex: "GPT", gemini: "Gemini" });
