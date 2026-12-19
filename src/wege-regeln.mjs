// LeifUI Wege – reine Logik: einen von der KI gefundenen Weg merken und ohne KI wiederholen.
// Idee nach Stagehand (observe einmal, danach ohne Sprachmodell) und Midscene.js (Plan- und Ortsspeicher), beide MIT;
// eigener Code. Gemerkt werden Rolle und Name statt XPath oder Pixel: Ein umgebautes Layout bricht den Weg nicht,
// ein umbenannter oder verschwundener Knopf schon. Genau das soll der Test melden.

const WARTBAR = new Set(["tippe", "eingeben", "taste", "wische", "zurueck"]);
export const normal = (t) => String(t || "").toLowerCase().replace(/\d+/g, "#").replace(/\s+/g, " ").trim();

/**
 * Wiederholbarer Weg aus einem erfolgreichen Lauf. Schritte ohne Wirkung fallen weg.
 * null, wenn der Lauf scheiterte oder ein Fehltap etwas anderes ausgelöst hat (dann stimmt der Weg nicht).
 */
export function wegAus(lauf, { app, aufgabe, geraet = "handy", hand = "rechts" } = {}) {
  if (!lauf?.erreicht) return null;
  const schritte = [];
  for (const v of lauf.verlauf || []) {
    if (!WARTBAR.has(v.aktion) || v.fehler) continue;
    if (v.fehltap) { if (v.wirkung && v.wirkung !== "keine") return null; continue; }
    if (v.wirkung === "keine" && v.aktion !== "eingeben") continue;
    schritte.push({ aktion: v.aktion, ...(v.name != null || v.rolle ? { rolle: v.rolle || "", name: v.name || "", nummer: v.nummer || 1 } : {}), ...(v.text != null ? { text: v.text } : {}), ...(v.taste ? { taste: v.taste } : {}), ...(v.richtung ? { richtung: v.richtung } : {}) });
  }
  return schritte.length ? { version: 1, app, aufgabe, geraet, hand, schritte } : null;
}

/** Wievieltes Element mit gleicher Rolle und gleichem Namen ist es (ab 1)? */
export const nummerVon = (ziel, elemente) => elemente.filter((e) => e.rolle === ziel.rolle && e.name === ziel.name).findIndex((e) => e.nr === ziel.nr) + 1 || 1;

/** Element eines gemerkten Schritts in der aktuellen Ansicht; null, wenn es nicht eindeutig wiederzufinden ist. */
export function zielFinden(schritt, elemente) {
  const genau = elemente.filter((e) => e.rolle === schritt.rolle && e.name === schritt.name);
  if (genau.length) return genau[Math.min(genau.length, schritt.nummer || 1) - 1];
  // Zähler und Datum im Namen dürfen sich ändern („3 offene“ → „4 offene“), solange nur ein Element passt.
  const aehnlich = elemente.filter((e) => e.rolle === schritt.rolle && normal(e.name) === normal(schritt.name));
  return normal(schritt.name) && aehnlich.length === 1 ? aehnlich[0] : null;
}

/**
 * Entscheider für entdeckeLauf(), der einen gemerkten Weg geht. bruch beschreibt, wo der Weg nicht mehr passt.
 * Mit ersatz (z. B. claudeEntscheider) übernimmt ab dort die KI und sucht einen neuen Weg.
 */
export function wegEntscheider(weg, { ersatz = null } = {}) {
  let i = 0;
  const stand = { bruch: null, geheilt: false };
  const weiter = async (auftrag, grund) => {
    stand.bruch ||= { schritt: Math.min(i + 1, weg.schritte.length), grund };
    if (ersatz) { stand.geheilt = true; return ersatz(auftrag); }
    return { antwort: { gedanke: grund, aktion: "aufgeben" }, kostenUsd: 0 };
  };
  const entscheider = async (auftrag) => {
    if (stand.bruch) return weiter(auftrag, stand.bruch.grund);
    const s = weg.schritte[i];
    if (!s) return weiter(auftrag, "Alle Schritte gegangen, das Ziel ist trotzdem nicht erreicht");
    const antwort = { gedanke: "gemerkter Weg", aktion: s.aktion, ...(s.text != null ? { text: s.text } : {}), ...(s.taste ? { taste: s.taste } : {}), ...(s.richtung ? { richtung: s.richtung } : {}) };
    if (s.aktion === "tippe" || s.aktion === "eingeben") {
      const ziel = zielFinden(s, auftrag.elemente);
      if (!ziel) return weiter(auftrag, `„${s.name}“ (${s.rolle || "Element"}) ist nicht mehr zu finden`);
      antwort.element = ziel.nr;
    }
    i++;
    return { antwort, kostenUsd: 0 };
  };
  return Object.assign(entscheider, { stand });
}

export const wegDatei = (w) => `${[w.app, w.aufgabe, w.geraet, w.hand].map((t) => String(t).replace(/[^a-z0-9-]+/gi, "-")).join("_")}.json`;

const zelle = (t) => String(t).replace(/\|/g, "\\|").replace(/\s+/g, " ");
export function wegeMd(ergebnisse) {
  const z = ["# Gemerkte Wege", "", `${ergebnisse.filter((e) => e.stand === "ok").length} von ${ergebnisse.length} Wegen funktionieren noch.`, "", "| App | Aufgabe | Stand | Grund | KI-Kosten |", "|---|---|---|---|---:|"];
  for (const e of ergebnisse) z.push(`| ${zelle(e.app)} | ${zelle(e.aufgabe)} | ${{ ok: "funktioniert", geheilt: "neuer Weg gefunden", gebrochen: "gebrochen" }[e.stand]} | ${e.bruch ? zelle(`Schritt ${e.bruch.schritt}: ${e.bruch.grund}`) : ""} | ${(e.kostenUsd || 0).toFixed(4)} USD |`);
  return z.join("\n");
}
