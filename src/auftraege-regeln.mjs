// LeifUI Auftrags-Postfach (reine Logik): Klick-Wünsche aus leifui ui zusammenfassen, ordnen und abhaken.

import { datenblock } from "./seitentext.mjs";

// Keine Formaterkennung am Inhalt: Seitentext kann jede Markierung nachahmen. Außerhalb des Datenblocks steht nur,
// was an fester Stelle vor allen Seitenangaben steht: Wunsch und Notiz des Menschen.
const WUNSCH = /^# Änderungswunsch[^\n]*\n\nWunsch:[\s\S]*?(?=\n\n(?:Quelle:|Gewählte Stelle:))/;
const MISSION = /^# Gewählte Bereichs-Variante[^\n]*\n\nWunsch: Variante [\w-]+ übernehmen(?:\nNotiz: [^\n]*)?(?=\n)/;
const ABSCHLUSS = "Bitte den Wunsch an der genannten Stelle umsetzen und danach mit LeifUI erneut prüfen.";
const ERSTE = /^Wunsch: [^\n]*/; // Datei beginnt mit dem Wunsch: davor kann nichts von der Seite stehen
const eigenerKopf = (md) => md.match(WUNSCH)?.[0] ?? md.match(MISSION)?.[0] ?? md.match(ERSTE)?.[0] ?? "";

/** Extrahiert Kerndaten aus einer .leifui/auftraege/*.md Datei samt Status. */
export function auftragZusammenfassen(id, markdown = "", statusEintrag = null) {
  const md = String(markdown || "").replace(/\r\n?/g, "\n");
  const zeile = (re, text = md) => text.match(re)?.[1]?.trim() || "";
  const kopf = eigenerKopf(md);
  return {
    id,
    wunsch: zeile(/^Wunsch:\s*(.+)$/m, kopf) || (md ? "(Wunsch steht in den Daten des Auftrags)" : "(kein Text)"),
    quelle: zeile(/^Quelle:\s*(.+)$/m),
    selektor: zeile(/^- Selektor:\s*`?([^`\n]+)`?$/m),
    bild: zeile(/^Bild:\s*(.+)$/m),
    status: statusEintrag?.erledigt ? "erledigt" : "offen",
    notiz: statusEintrag?.notiz || "",
    erledigtAm: statusEintrag?.zeit || null,
  };
}

/** Auftrag für die KI: Wunsch und Notiz bleiben, alles andere nur im Datenblock. */
export function auftragFuerKi({ selektor, quelle, bild, markdown, ...rest }) {
  const angaben = [selektor && `Selektor: ${selektor}`, quelle && `Quelle: ${quelle}`].filter(Boolean).join("\n");
  const md = String(markdown || "").replace(/\r\n?/g, "\n"), kopf = eigenerKopf(md), daten = md.slice(kopf.length).trim();
  return { ...rest,
    ...(/^\.leifui[\\/]auftraege[\\/][\w-]+\.png$/.test(bild || "") ? { bild } : {}), // nur der selbst vergebene Dateiname
    ...(angaben ? { stelle: datenblock(angaben) } : {}),
    ...(md ? { markdown: [kopf, daten && datenblock(daten), ABSCHLUSS].filter(Boolean).join("\n\n") } : {}) };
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
