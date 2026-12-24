#!/usr/bin/env node
// LeifUI Konzept-Kreislauf: ein Programmkonzept (Markdown/Text) auf vier Ebenen prüfen und in Runden verbessern.
//   leifui konzept <datei.md>                  Prüfen. Gibt es schon Runden, wird die Datei als nächste Runde gewertet und mit der letzten angenommenen verglichen.
//   leifui konzept <datei.md> --autonom        Claude prüft und überarbeitet selbst bis Ziel erreicht (--runden 3, --ziel 4)
//   Optionen: --ohne-ki (nur Struktur-Regeln), --modell sonnet, --urteile 2 (mehrere unabhängige KI-Urteile, gemittelt; autonom Standard 2),
//             --ebenen design,charakter (nur diese zählen), --soll (Sollwerte aus dem Konzept als soll.json)
// Zustand: .leifui/konzept/<name>/runde-N.md|json. Die Datei des Menschen wird nie ohne --autonom verändert; bei --autonom
// bleibt die Ausgangsversion als runde-0.md erhalten und die beste Fassung steht in beste.md (Datei selbst: --schreiben).
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { projektWurzel } from "./orte.mjs";
import { claudeStruktur } from "./claude-aufruf.mjs";
import { inhaltsSchutz, urteileMitteln, sollwerte, fokusFilter, KONZEPT_SCHEMA, UEBERARBEITUNG_SCHEMA, bewerterAuftrag, ueberarbeiterAuftrag, strukturPruefen, zusammenfuehren, rundeEntscheiden, konzeptBericht, hostAuftrag } from "./konzept-regeln.mjs";

const zustandsOrdner = (name) => path.join(projektWurzel(), ".leifui", "konzept", name);
export const konzeptName = (datei) => path.basename(datei).replace(/\.[^.]+$/, "").replace(/[^\w-]+/g, "-").slice(0, 60) || "konzept";

/** Datei muss im Projekt liegen und Text sein (.md/.txt). */
export function dateiPruefen(datei, wurzel = projektWurzel()) {
  const w = path.resolve(wurzel), abs = path.resolve(w, datei);
  if (!abs.startsWith(w + path.sep) || !/\.(md|txt|markdown)$/i.test(abs) || /[\\/](\.git|node_modules)[\\/]/.test(abs)) throw new Error("Konzeptdatei muss eine .md- oder .txt-Datei im Projekt sein.");
  return abs;
}

async function bewerten(text, { ohneKi, modell, app, cwd, urteile = 1, ebenen = null }) {
  const struktur = strukturPruefen(text);
  const gesammelt = []; let kiFehler = null;
  if (!ohneKi) {
    const einzel = async () => { for (let versuch = 0; versuch < 2; versuch++) { try { const { system, prompt } = bewerterAuftrag(text, { app }); const antwort = await claudeStruktur(system, prompt, KONZEPT_SCHEMA, { modell, cwd }); const vollstaendig = ["design", "benutzer", "charakter", "konsequenz"].every((id) => antwort?.ebenen?.some((x) => x.id === id && Number.isFinite(x.note))); if (!vollstaendig) throw new Error("KI-Urteil unvollständig (nicht alle vier Ebenen benotet)"); return antwort; } catch (e) { kiFehler = e.message; } } return null; };
    const alle = await Promise.all(Array.from({ length: Math.max(1, Math.min(5, urteile)) }, einzel));
    gesammelt.push(...alle.filter(Boolean)); if (gesammelt.length) kiFehler = null;
  }
  const ki = urteileMitteln(gesammelt);
  const erg = fokusFilter({ ...zusammenfuehren(struktur, ki), kiFehler, kennzahlen: struktur.kennzahlen, urteile: gesammelt.length }, ebenen);
  if (gesammelt.length > 1) erg.streuung = Object.fromEntries(ki.ebenen.map((e) => [e.id, e.streuung]));
  return erg;
}

async function stand(name) {
  const ordner = zustandsOrdner(name); if (!existsSync(ordner)) return { runden: [] };
  const dateien = (await readdir(ordner)).filter((f) => /^runde-\d+\.json$/.test(f)).sort((a, b) => parseInt(a.slice(6)) - parseInt(b.slice(6)));
  const runden = []; for (const f of dateien) runden.push(JSON.parse(await readFile(path.join(ordner, f), "utf8")));
  return { runden };
}
async function ablegen(name, nr, text, erg, entscheidung) {
  const ordner = zustandsOrdner(name); await mkdir(ordner, { recursive: true });
  await writeFile(path.join(ordner, `runde-${nr}.md`), text); await writeFile(path.join(ordner, `runde-${nr}.json`), JSON.stringify({ nr, zeit: new Date().toISOString(), ergebnis: erg, entscheidung }, null, 2));
  await writeFile(path.join(ordner, `bericht-${nr}.md`), konzeptBericht(erg, { name: name, runde: nr, entscheidung }));
}

/**
 * Eine Runde in der Host-KI-Schleife: aktuelle Fassung bewerten, mit der letzten angenommenen vergleichen, ablegen.
 * @returns {{ nr, ergebnis, entscheidung, auftrag, beste }}
 */
export async function runde(datei, { ohneKi = false, modell = "sonnet", ziel = 4, urteile = 1, ebenen = null } = {}) {
  const abs = dateiPruefen(datei); const name = konzeptName(abs); const text = await readFile(abs, "utf8");
  const s = await stand(name); const nr = s.runden.length;
  const erg = await bewerten(text, { ohneKi, modell, app: name, cwd: path.dirname(abs), urteile, ebenen });
  let entscheidung = null, beste = s.runden.length ? s.runden.filter((r) => r.entscheidung?.angenommen !== false).at(-1) : null;
  if (beste) { const vorText = await readFile(path.join(zustandsOrdner(name), `runde-${beste.nr}.md`), "utf8").catch(() => null); entscheidung = rundeEntscheiden(beste.ergebnis, erg, { ziel, verlauf: s.runden.slice(1).map((r) => r.entscheidung?.gesamtDiff ?? 0), schutz: vorText ? inhaltsSchutz(vorText, text) : null }); }
  await ablegen(name, nr, text, erg, entscheidung);
  const massgeblich = !entscheidung || entscheidung.angenommen ? erg : beste.ergebnis;
  const auftrag = entscheidung && !entscheidung.weiter ? `Fertig: ${entscheidung.grund}` : (entscheidung && !entscheidung.angenommen ? `Runde verworfen (${entscheidung.grund}). Letzte gute Fassung: .leifui/konzept/${name}/runde-${beste.nr}.md. Neu versuchen mit anderen Mitteln.\n\n${hostAuftrag(beste.ergebnis, { datei: datei, runde: nr, ziel })}` : hostAuftrag(erg, { datei, runde: nr, ziel }));
  return { nr, name, ergebnis: erg, entscheidung, auftrag, bericht: path.join(".leifui", "konzept", name, `bericht-${nr}.md`), massgeblich };
}

/** Vollautomatisch: Claude bewertet und überarbeitet bis Ziel oder Rundenlimit. */
export async function autonom(datei, { runden = 3, ziel = 4, modell = "sonnet", ohneKi = false, urteile = 2, ebenen = null, protokoll = () => {} } = {}) {
  const abs = dateiPruefen(datei); const name = konzeptName(abs); let text = await readFile(abs, "utf8");
  const ordner = zustandsOrdner(name); await mkdir(ordner, { recursive: true });
  let aktuell = await bewerten(text, { ohneKi, modell, app: name, cwd: path.dirname(abs), urteile, ebenen });
  await ablegen(name, 0, text, aktuell, null); protokoll(`Runde 0: Gesamt ${aktuell.gesamt} (${Object.entries(aktuell.ebenen).map(([k, v]) => `${k} ${v.note}`).join(", ")})${aktuell.kiFehler ? ` · KI-Fehler: ${aktuell.kiFehler.slice(0, 80)}` : ""}`);
  let beste = { text, ergebnis: aktuell, nr: 0 }; const verlauf = [];
  for (let r = 1; r <= runden; r++) {
    if (EBENEN_OK(aktuell, ziel)) { protokoll(`Ziel erreicht.`); break; }
    const { system, prompt } = ueberarbeiterAuftrag(beste.text, aktuell.schwaechen.slice(0, 14), aktuell.widersprueche);
    let neu; try { neu = await claudeStruktur(system, prompt, UEBERARBEITUNG_SCHEMA, { modell, cwd: path.dirname(abs), aufwand: "medium" }); } catch (e) { protokoll(`Überarbeitung fehlgeschlagen: ${e.message.slice(0, 100)}`); break; }
    const erg = await bewerten(neu.text, { ohneKi, modell, app: name, cwd: path.dirname(abs), urteile, ebenen });
    const e = rundeEntscheiden(beste.ergebnis, erg, { ziel, verlauf, schutz: inhaltsSchutz(beste.text, neu.text) });
    await ablegen(name, r, neu.text, erg, { ...e, aenderungen: neu.aenderungen, offen: neu.offen });
    protokoll(`Runde ${r}: Gesamt ${erg.gesamt} (${e.gesamtDiff >= 0 ? "+" : ""}${e.gesamtDiff}) – ${e.angenommen ? "angenommen" : "verworfen"}: ${e.grund}${neu.offen?.length ? ` · ${neu.offen.length} offene Entscheidung(en)` : ""}`);
    verlauf.push(e.gesamtDiff);
    if (e.angenommen) { beste = { text: neu.text, ergebnis: erg, nr: r }; aktuell = erg; }
    if (!e.weiter) break;
  }
  await writeFile(path.join(ordner, "beste.md"), beste.text);
  await writeFile(path.join(ordner, "soll.json"), JSON.stringify({ quelle: `runde-${beste.nr}`, sollwerte: sollwerte(beste.text) }, null, 2));
  return { name, beste, start: await readFile(path.join(ordner, "runde-0.json"), "utf8").then((j) => JSON.parse(j).ergebnis) };
}
const EBENEN_OK = (erg, ziel) => Object.values(erg.ebenen).every((e) => e.note >= ziel);

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, std) => { const i = process.argv.indexOf(`--${n}`); return i > 0 && process.argv[i + 1] !== undefined && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : std; };
  const datei = process.argv.slice(2).find((a, i, l) => !a.startsWith("--") && !["--runden", "--ziel", "--modell", "--name", "--urteile", "--ebenen"].includes(l[i - 1]));
  if (!datei) { console.error("Aufruf: leifui konzept <datei.md> [--autonom] [--runden 3] [--ziel 4] [--ohne-ki]"); process.exit(2); }
  const ebenenArg = arg("ebenen", null); const o = { ohneKi: process.argv.includes("--ohne-ki"), modell: arg("modell", "sonnet"), ziel: Number(arg("ziel", 4)), ...(arg("urteile", null) ? { urteile: Number(arg("urteile")) } : {}), ebenen: ebenenArg ? ebenenArg.split(",").map((x) => x.trim()).filter((x) => ["design", "benutzer", "charakter", "konsequenz"].includes(x)) : null };
  try {
    if (process.argv.includes("--autonom")) {
      const e = await autonom(datei, { ...o, runden: Number(arg("runden", 3)), protokoll: (t) => console.log(t) });
      const abs = dateiPruefen(datei);
      console.log(`\nBeste Fassung: Runde ${e.beste.nr}, Gesamt ${e.beste.ergebnis.gesamt} (Start ${e.start.gesamt}). Datei: .leifui/konzept/${e.name}/beste.md`);
      if (process.argv.includes("--schreiben") && e.beste.nr > 0) { await writeFile(abs, e.beste.text); console.log(`Konzeptdatei überschrieben (Ausgangsversion: .leifui/konzept/${e.name}/runde-0.md).`); }
    } else if (process.argv.includes("--soll")) {
      const t = await readFile(dateiPruefen(datei), "utf8"); const l = sollwerte(t); const ord = zustandsOrdner(konzeptName(datei)); await mkdir(ord, { recursive: true });
      await writeFile(path.join(ord, "soll.json"), JSON.stringify({ quelle: datei, sollwerte: l }, null, 2));
      console.log(`${l.length} Sollwerte → .leifui/konzept/${konzeptName(datei)}/soll.json\n${l.slice(0, 12).map((x) => `  ${x.wert} ${x.einheit} (${x.art}): ${x.kontext.slice(0, 80)}`).join("\n")}`);
    } else {
      const r = await runde(datei, o);
      console.log(`Runde ${r.nr}: Gesamt ${r.ergebnis.gesamt}/5 (${Object.entries(r.ergebnis.ebenen).map(([k, v]) => `${k} ${v.note}`).join(", ")})${r.ergebnis.kiFehler ? `\nKI-Urteil nicht verfügbar: ${r.ergebnis.kiFehler.slice(0, 120)}` : ""}${r.entscheidung ? `\nEntscheidung: ${r.entscheidung.angenommen ? "angenommen" : "verworfen"} (${r.entscheidung.gesamtDiff >= 0 ? "+" : ""}${r.entscheidung.gesamtDiff}) – ${r.entscheidung.grund}` : ""}\n\n${r.auftrag}\n\nBericht: ${r.bericht}`);
    }
  } catch (e) { console.error(e.message); process.exit(1); }
  process.exit(0);
}
