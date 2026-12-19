// LeifUI KI-Speicher: gleiche Frage, gleiche Antwort, ohne erneute Kosten. Nur lokal unter .leifui/.
// Der Schlüssel enthält Bild, Prompt, Modell und Laufname. Ändert sich ein Pixel, fragt LeifUI neu, denn gemessen wird
// ja gerade die Oberfläche. Wiederholungen haben eigene Namen und bleiben deshalb unabhängige Läufe.
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { projektWurzel } from "./orte.mjs";
import { cacheBereich } from "./testpersonen-cache.mjs";
import { wegDatei } from "./wege-regeln.mjs";

const sha = (x) => createHash("sha1").update(x).digest("hex");
/** Das Datum steht im Prompt; zeigt die App es an, steht es ohnehin im Bild. */
export const speicherSchluessel = ({ system, prompt, bild, name = "", heute = null }) => [sha(system), sha(heute ? prompt.replaceAll(heute, "") : prompt), bild ? sha(bild) : "", name].join("|");

/** Legt einen Speicher vor einen Entscheider; statistik zählt Treffer und gesparte Kosten. */
export function speicherEntscheider(entscheider, { modell = "", ordner = path.join(projektWurzel(), ".leifui", "cache-ki"), hoechstens = 800 } = {}) {
  const speicher = cacheBereich(ordner, "ki", `1|${modell}`, { hoechstens });
  const statistik = { treffer: 0, gefragt: 0, gespartUsd: 0 };
  const mit = async (auftrag) => {
    const k = speicherSchluessel(auftrag), alt = await speicher.lesen(k).catch(() => null);
    if (alt?.antwort) { statistik.treffer++; statistik.gespartUsd += alt.kostenUsd || 0; return { antwort: alt.antwort, kostenUsd: 0, ausSpeicher: true }; }
    const neu = await entscheider(auftrag);
    statistik.gefragt++;
    if (neu?.antwort) await speicher.schreiben(k, { antwort: neu.antwort, kostenUsd: neu.kostenUsd || 0 }).catch(() => {});
    return neu;
  };
  return Object.assign(mit, { statistik });
}

export const wegeOrdner = (wurzel = projektWurzel()) => path.join(wurzel, ".leifui", "wege");
export async function wegSpeichern(weg, ordner = wegeOrdner()) {
  await mkdir(ordner, { recursive: true });
  const datei = path.join(ordner, wegDatei(weg));
  await writeFile(datei, `${JSON.stringify(weg, null, 2)}\n`);
  return datei;
}
export async function wegeLaden(ordner = wegeOrdner()) {
  const namen = (await readdir(ordner).catch(() => [])).filter((n) => n.endsWith(".json")).sort();
  const alle = await Promise.all(namen.map((n) => readFile(path.join(ordner, n), "utf8").then(JSON.parse).catch(() => null)));
  return alle.filter((w) => w?.version === 1 && Array.isArray(w.schritte) && w.app && w.aufgabe);
}
