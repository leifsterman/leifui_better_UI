// Vorab geladen (node --import) für die LeifUI-Befehle: ungefangene Fehler kurz und verständlich melden.
// Den Stapel gibt es nur bei Programmierfehlern oder mit LEIFUI_DEBUG=1.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ohneToken } from "./projekt-regeln.mjs";

export const fehlerText = (e) => ohneToken(kurz(e));

function kurz(e) {
  const roh = String(e?.message ?? e);
  const netz = roh.match(/net::(ERR_[A-Z_]+) at (\S+)/);
  if (netz) return `Seite nicht erreichbar: ${netz[2]} (${netz[1]}). Läuft der Server und stimmt die Adresse?`;
  if (e?.code === "ENOENT" && String(e.syscall || "").startsWith("spawn")) return `Programm nicht gefunden: ${e.path}. Ist es installiert und im PATH?`;
  if (e?.code === "ENOENT" && e.path) return `Datei oder Ordner nicht gefunden: ${e.path}`;
  if (roh === "fetch failed" && e.cause?.code) {
    const c = e.cause, erster = c.errors?.[0] || c, ort = erster.address ? `${erster.address}:${erster.port}` : c.hostname;
    return `Seite nicht erreichbar${ort ? `: ${ort}` : ""} (${c.code}). Läuft der Server und stimmt die Adresse?`;
  }
  const option = String(e?.code || "").startsWith("ERR_PARSE_ARGS") && roh.match(/'(?:-[^\s,'], )?(--?[^\s'<=,]+)/)?.[1];
  if (option) return e.code === "ERR_PARSE_ARGS_UNKNOWN_OPTION" ? `Unbekannte Option ${option}. Alle Optionen: --hilfe` : `Option ${option}: Wert fehlt oder ist hier nicht erlaubt. Alle Optionen: --hilfe`;
  return roh.split("\n")[0].trim() || "Unbekannter Fehler";
}

// Nur in LeifUI-Skripten selbst, nicht wenn ein Test oder ein anderes Programm das Modul einbindet.
if (process.argv[1] && path.relative(path.dirname(fileURLToPath(import.meta.url)), path.dirname(path.resolve(process.argv[1]))) === "") {
  process.on("uncaughtException", (e) => {
    console.error(`Fehler: ${fehlerText(e)}`);
    const erwartet = e?.message === "fetch failed" || String(e?.code || "").startsWith("ERR_PARSE_ARGS"); // TypeError, aber kein Programmierfehler
    if (process.env.LEIFUI_DEBUG || (!erwartet && (e instanceof TypeError || e instanceof ReferenceError || e instanceof RangeError))) console.error(ohneToken(e.stack));
    process.exit(1);
  });
}
