// LeifUI Tools – ein Browserstart für alle Befehle, den doctor und die Browsertests.
// LEIFUI_BROWSER gilt immer allein. Sonst der Reihe nach: Chrome, Chromium von Playwright, Edge, Chromium vom System (Linux).
import { existsSync } from "node:fs";
import { browserPfad } from "./orte.mjs";

const PLAYWRIGHT = { name: "Playwright-Chromium", optionen: {} };
const CHROME = { name: "Chrome", optionen: { channel: "chrome" } };
const EDGE = { name: "Edge", optionen: { channel: "msedge" } };

/** Startwege in Reihenfolge. zuerst: „chrome“ oder „playwright“ (gleiche Browserfassung wie im Playwright-Projekt). */
export function startwege({ eigen = browserPfad(), zuerst = "chrome", system = process.platform, gibtEs = existsSync } = {}) {
  if (eigen) return [{ name: `LEIFUI_BROWSER (${eigen})`, optionen: { executablePath: eigen } }];
  const linux = system === "linux" ? ["/usr/bin/chromium", "/usr/bin/chromium-browser"].filter((p) => gibtEs(p)).map((p) => ({ name: "System-Chromium", optionen: { executablePath: p } })) : [];
  return [...(zuerst === "playwright" ? [PLAYWRIGHT, CHROME] : [CHROME, PLAYWRIGHT]), EDGE, ...linux];
}

/** Startet den ersten verfügbaren Browser; ohne Erfolg ein Fehler, der jeden Versuch und die Lösung nennt. */
export async function browserStartenMitQuelle(chromium, optionen = {}, wahl = {}) {
  const versuche = [];
  for (const { name, optionen: weg } of startwege(wahl)) {
    try { return { browser: await chromium.launch({ ...optionen, ...weg }), quelle: name }; }
    catch (e) { versuche.push(`  ${name}: ${kurz(e)}`); }
  }
  throw new Error(`Kein Browser ließ sich starten.\n${versuche.join("\n")}\nLösung: Chrome installieren oder „npx playwright install chromium“ ausführen; eigener Pfad: Umgebungsvariable LEIFUI_BROWSER.`);
}

export const browserStarten = async (chromium, optionen, wahl) => (await browserStartenMitQuelle(chromium, optionen, wahl)).browser;

const kurz = (e) => {
  const text = String(e?.message || e);
  if (/Executable doesn't exist|is not found at|executable doesn't exist/i.test(text)) return "nicht gefunden";
  return text.split("\n").find((z) => z.trim())?.trim().slice(0, 200) || "unbekannter Fehler";
};
