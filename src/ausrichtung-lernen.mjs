// LeifUI Ausrichtung – Lernspeicher des Projekts: .leifui/lernen/ausrichtung.json (nur lokal, nichts geht ins Netz).
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { projektWurzel } from "./orte.mjs";
import { ausLaufLernen, standNormalisieren, urteilen } from "./ausrichtung-lernen-regeln.mjs";

export const lernDatei = (wurzel = projektWurzel()) => path.join(wurzel, ".leifui", "lernen", "ausrichtung.json");
const LOKAL = /^(localhost|127\.0\.0\.1|\[::1\]|.+\.localhost|.+\.test|.+\.local)$/i;

/** Eigene Entwicklungsadresse: lokaler Host oder Datei. */
export const istLokal = (url) => { try { const u = new URL(url); return u.protocol === "file:" || LOKAL.test(u.hostname); } catch { return false; } };

/** Seitenname ohne Host, Abfrage und Nummern: /termin/4711?x=1 → /termin/:n. Bei Dateien nur der Dateiname. */
export function seitenName(url) {
  try {
    const u = new URL(url, "http://localhost");
    const p = u.protocol === "file:" ? `/${u.pathname.split("/").pop()}` : u.pathname;
    return p.split("/").map((t) => (/^\d+$|^[0-9a-f-]{16,}$/i.test(t) ? ":n" : t)).join("/") || "/";
  } catch { return "/"; }
}

/** Gelernt wird nur an eigenen Seiten: lokal, Datei oder Host aus leifui.json. Fremde Seiten prägen keine Hausmaße. */
export async function lernbar(url, wurzel = projektWurzel()) {
  const p = await readFile(path.join(wurzel, "leifui.json"), "utf8").then(JSON.parse).catch(() => ({}));
  if (p?.schalter?.lernen === false) return false;
  let u; try { u = new URL(url); } catch { return false; }
  if (istLokal(url)) return true;
  return [p?.sitzung?.url, ...(Array.isArray(p?.seiten) ? p.seiten : [])].some((x) => { try { return new URL(x).host === u.host; } catch { return false; } });
}

export const standLaden = async (wurzel = projektWurzel()) => standNormalisieren(await readFile(lernDatei(wurzel), "utf8").then(JSON.parse).catch(() => null));

async function speichern(stand, wurzel) {
  const ziel = lernDatei(wurzel), neben = `${ziel}.${process.pid}.${Date.now()}.tmp`;
  await mkdir(path.dirname(ziel), { recursive: true });
  await writeFile(neben, JSON.stringify(stand));
  // Windows sperrt die Datei kurz, wenn ein zweiter Prozess sie liest.
  for (let i = 0; ; i++) try { await rename(neben, ziel); return; } catch (e) { if (i >= 5) { await rm(neben, { force: true }); throw e; } await new Promise((r) => setTimeout(r, 40 * (i + 1))); }
}

// Im selben Prozess nacheinander, damit zwei Studio-Rahmen sich nicht gegenseitig überschreiben.
let kette = Promise.resolve();
const nacheinander = (f) => { const p = kette.then(f, f); kette = p.catch(() => {}); return p; };

/** Lernt aus einem Lauf und speichert. */
export const lernen = (ergebnis, messung, wurzel = projektWurzel(), optionen = {}) => nacheinander(async () => { const l = ausLaufLernen(await standLaden(wurzel), ergebnis, messung, optionen); await speichern(l.stand, wurzel); return l; });
/** Speichert das Urteil eines Menschen: passt, stimmt oder vergessen. */
export const urteilSpeichern = (id, urteil, wurzel = projektWurzel()) => nacheinander(async () => { const s = urteilen(await standLaden(wurzel), id, urteil); await speichern(s, wurzel); return s; });
