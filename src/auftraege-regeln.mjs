// LeifUI Auftrags-Postfach (reine Logik): Klick-Wünsche aus leifui ui zusammenfassen, ordnen und abhaken.

import { BLOCK_ANFANG, datenblock } from "./seitentext.mjs";

/** Extrahiert Kerndaten aus einer .leifui/auftraege/*.md Datei samt Status. */
export function auftragZusammenfassen(id, markdown = "", statusEintrag = null) {
  const zeile = (re) => String(markdown || "").match(re)?.[1]?.trim() || "";
  return {
    id,
    wunsch: zeile(/^Wunsch:\s*(.+)$/m) || "(kein Text)",
    quelle: zeile(/^Quelle:\s*(.+)$/m),
    selektor: zeile(/^- Selektor:\s*`?([^`\r\n]+)`?$/m),
    bild: zeile(/^Bild:\s*(.+)$/m),
    status: statusEintrag?.erledigt ? "erledigt" : "offen",
    notiz: statusEintrag?.notiz || "",
    erledigtAm: statusEintrag?.zeit || null,
  };
}

// Zeilen, die Angaben der geprüften Seite tragen.
const SEITENZEILE = /^(?:Quelle:|- Selektor:|Gewählte Stelle:).*$/m;
const GANZER_BLOCK = /(Der Block <seitendaten>[^\n]*\n<seitendaten>\n[\s\S]*?\n<\/seitendaten>)/;

function markdownMarkieren(roh) {
  const md = String(roh).replace(/\r\n?/g, "\n");
  if (md.includes(BLOCK_ANFANG)) {
    // Neues Format: nur Reste außerhalb der Blöcke nachträglich markieren.
    return md.split(GANZER_BLOCK).map((teil, i) => (i % 2 ? teil : teil.replace(/^(?:Quelle:|- Selektor:).*$/gm, (z) => datenblock(z)))).join("");
  }
  // Ältere Fassungen schrieben Seitentext ungeschützt, auch mehrzeilig: ab der ersten solchen Zeile gilt alles als Seitendaten.
  const ab = md.search(SEITENZEILE);
  return ab < 0 ? md : `${md.slice(0, ab)}${datenblock(md.slice(ab).trimEnd())}\n\nBitte den Wunsch an der genannten Stelle umsetzen und danach mit LeifUI erneut prüfen.`;
}

/** Auftrag für die KI: Wunsch und Notiz bleiben, Angaben der Seite nur im Datenblock (auch bei Aufträgen aus älteren Fassungen). */
export function auftragFuerKi({ selektor, quelle, bild, markdown, ...rest }) {
  const angaben = [selektor && `Selektor: ${selektor}`, quelle && `Quelle: ${quelle}`].filter(Boolean).join("\n");
  return { ...rest,
    ...(/^\.leifui[\\/]auftraege[\\/][\w-]+\.png$/.test(bild || "") ? { bild } : {}), // nur der selbst vergebene Dateiname
    ...(angaben ? { stelle: datenblock(angaben) } : {}),
    ...(markdown ? { markdown: markdownMarkieren(markdown) } : {}) };
}

/** Sortiert Aufträge (offen vor erledigt, neueste ID zuerst) und filtert optional nur offene. */
export function auftraegeOrdnen(liste = [], { nurOffen = false } = {}) {
  const gefiltert = nurOffen ? liste.filter((a) => a.status === "offen") : [...liste];
  return gefiltert.sort((a, b) => {
    if (a.status !== b.status) return a.status === "offen" ? -1 : 1;
    return String(b.id).localeCompare(String(a.id));
  });
}

/** Aktualisiert die Status-Map unveränderlich für einen Auftrag. */
export function statusAktualisieren(statusMap = {}, id, { erledigt = true, notiz = "", zeit = new Date().toISOString() } = {}) {
  const cleanId = String(id || "").replace(/\.md$/i, "").trim();
  if (!cleanId) throw new Error("Auftrags-ID fehlt.");
  return {
    ...(statusMap || {}),
    [cleanId]: { erledigt: Boolean(erledigt), notiz: String(notiz || "").trim(), zeit },
  };
}
