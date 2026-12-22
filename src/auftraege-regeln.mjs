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

/** Auftrag für die KI: Wunsch und Notiz bleiben, Angaben der Seite nur im Datenblock (auch bei Aufträgen aus älteren Fassungen). */
export function auftragFuerKi({ selektor, quelle, markdown, ...rest }) {
  const angaben = [selektor && `Selektor: ${selektor}`, quelle && `Quelle: ${quelle}`].filter(Boolean).join("\n");
  const alt = markdown && !markdown.includes(BLOCK_ANFANG.trimEnd());
  return { ...rest, ...(angaben ? { stelle: datenblock(angaben) } : {}),
    ...(markdown ? { markdown: alt ? markdown.replace(/^(?:- [^\r\n]*(?:\r?\n|$))+/m, (z) => `${datenblock(z.trimEnd())}\n`) : markdown } : {}) };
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
