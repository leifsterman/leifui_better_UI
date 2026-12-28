// LeifUI Basis – reine Logik: Impeccable als Grundlage, LeifUI darüber, ein gemeinsamer Bericht.
// Impeccable (© Paul Bakaus, Apache-2.0) wird nicht mitgeliefert: LeifUI startet das offizielle npm-Paket über npx.
// Kein Code, kein Regeltext und kein Logo liegt in diesem Repo; Funde tragen im Bericht immer ihre Herkunft.
import { ohneToken } from "./projekt-regeln.mjs";

export const IMPECCABLE = Object.freeze({
  name: "Impeccable",
  autor: "Paul Bakaus",
  lizenz: "Apache-2.0",
  seite: "https://impeccable.style",
  quelle: "https://github.com/pbakaus/impeccable",
  paket: "impeccable@4", // Hauptversion fest, damit sich das Ausgabeformat nicht unbemerkt ändert
  installieren: "npx impeccable install",
});

export const nennung = () => `Basis: ${IMPECCABLE.name} von ${IMPECCABLE.autor} (${IMPECCABLE.lizenz}), ${IMPECCABLE.seite}`;

/** npx lädt das offizielle Paket und startet darin nur `ortSkript`, das den Pfad des Pakets nennt. */
export const ladeArgumente = (ortSkript) => ["--yes", `--package=${IMPECCABLE.paket}`, "--", "node", ortSkript];

export function ortLesen(aus) {
  for (const z of String(aus).split(/\r?\n/)) { try { const p = JSON.parse(z).impeccable; if (typeof p === "string") return p; } catch { /* andere Zeile */ } }
  return null;
}

/** Argumente für Impeccable selbst. Ziele, die wie Optionen aussehen, werden abgelehnt. */
export function impeccableArgumente(ziele) {
  const falsch = ziele.find((z) => !z || z.startsWith("-"));
  if (falsch !== undefined) throw new Error(`Ungültiges Ziel: „${falsch}“`);
  return ["detect", "--json", ...ziele];
}

/** Exit 0 = nichts gefunden, 2 = Funde, 1 = mindestens ein Ziel nicht prüfbar (Teilergebnis möglich). */
export function impeccableLesen({ code, aus = "", fehler = "" }) {
  let roh = null;
  try { roh = JSON.parse(aus); } catch { /* kein JSON */ }
  const liste = Array.isArray(roh) ? roh : Array.isArray(roh?.findings) ? roh.findings : null;
  const grund = ohneToken(String(fehler).trim().split(/\r?\n/).filter(Boolean).at(-1) || "").slice(0, 300);
  if (!liste) return { ok: false, vollstaendig: false, funde: [], grund: grund || `keine lesbare Ausgabe (Exit ${code})` };
  const vollstaendig = code === 0 || code === 2;
  return {
    ok: vollstaendig || liste.length > 0, vollstaendig,
    grund: vollstaendig ? "" : grund || "mindestens ein Ziel war nicht prüfbar",
    funde: liste.map((f) => ({
      quelle: "impeccable", art: String(f.antipattern || "unbekannt"), name: String(f.name || f.antipattern || "unbekannt"),
      hinweis: Boolean(f.advisory) || f.severity === "advisory",
      datei: ohneToken(f.file || ""), zeile: Number(f.line) || 0, stelle: ohneToken(f.snippet || "").slice(0, 200),
    })),
  };
}

// Gleiches Thema in beiden Werkzeugen: Hier zählt die Messung von LeifUI, der Impeccable-Fund bleibt sichtbar.
export const GLEICHES_THEMA = { "low-contrast": "kontrast", "nested-cards": "karte-in-karte", "line-length": "zeilenlaenge" };

/** Fasst gleiche Impeccable-Regeln zusammen und ordnet LeifUI-Befunde zum selben Thema zu. */
export function zusammenfuehren(funde, befunde = []) {
  const arten = new Set(befunde.map((b) => b.art)), gruppen = new Map();
  for (const f of funde) {
    const g = gruppen.get(f.art) || { art: f.art, name: f.name, hinweis: f.hinweis, anzahl: 0, stellen: [], leifui: arten.has(GLEICHES_THEMA[f.art]) ? GLEICHES_THEMA[f.art] : null };
    g.anzahl += 1;
    g.hinweis &&= f.hinweis;
    if (g.stellen.length < 5) g.stellen.push({ datei: f.datei, zeile: f.zeile, stelle: f.stelle });
    gruppen.set(f.art, g);
  }
  return [...gruppen.values()].sort((a, b) => a.hinweis - b.hinweis || b.anzahl - a.anzahl || a.art.localeCompare(b.art));
}

const md = (s) => String(s ?? "").replace(/\s+/g, " ").replace(/[\\`*_[\]<>|#]/g, "\\$&").trim();
const kurzerPfad = (datei, wurzel) => {
  const d = String(datei).replace(/\\/g, "/"), w = String(wurzel || "").replace(/\\/g, "/").replace(/\/$/, "");
  return w && d.toLowerCase().startsWith(`${w.toLowerCase()}/`) ? d.slice(w.length + 1) : d;
};

export function basisMd({ basis, gruppen, leifui }, { wurzel = "" } = {}) {
  const z = ["# LeifUI auf Impeccable-Basis", "", `${nennung()}`, `Selbst nutzen: \`${IMPECCABLE.installieren}\` · Quelle: ${IMPECCABLE.quelle}`, "", "## 1. Basis: Impeccable", ""];
  if (!basis.ok) z.push(`Nicht gelaufen: ${md(basis.grund)}`);
  else {
    if (!basis.vollstaendig) z.push(`Unvollständig: ${md(basis.grund)}`, "");
    if (!gruppen.length) z.push("Keine Funde.");
    for (const g of gruppen) {
      z.push(`- **${md(g.name)}** (${g.anzahl}×${g.hinweis ? ", nur Hinweis" : ""})${g.leifui ? ` – LeifUI misst dasselbe Thema (${md(g.leifui)}), die Messung unten zählt` : ""}`);
      for (const s of g.stellen) z.push(`  - ${md(kurzerPfad(s.datei, wurzel))}${s.zeile ? `:${s.zeile}` : ""}${s.stelle ? ` – ${md(s.stelle)}` : ""}`);
      if (g.anzahl > g.stellen.length) z.push(`  - und ${g.anzahl - g.stellen.length} weitere`);
    }
  }
  z.push("", "## 2. Darüber: LeifUI", "");
  if (leifui.status === "aus") z.push("Nicht angefordert (`--nur-basis`).");
  else if (leifui.status !== "ok") z.push(`Nicht gelaufen: ${md(leifui.grund)}`);
  else {
    if (leifui.grund) z.push(`Mit Fehler beendet: ${md(leifui.grund)}`, "");
    if (!leifui.befunde.length) z.push("Keine Befunde.");
    for (const b of leifui.befunde) z.push(`- **${md(b.text)}** (${md(b.schwere)}, ${md(b.sicherheit)})${b.vorschlag ? ` – ${md(b.vorschlag)}` : ""}`);
  }
  return `${z.join("\n")}\n`;
}
