// Das Wichtigste zuerst: aus allen Läufen die klaren Probleme, weitere Verbesserungen und Geschmacksfragen trennen.
// Klar ist ein Befund ab „mittel“, der gemessen oder wahrscheinlich ist und keine Politur (reine Logik, ohne Browser).
import { POLITUR, wirkung } from "./testpersonen-regeln.mjs";
import { sicherheitVonArt } from "./testpersonen-design.mjs";
import { einzeilig } from "./seitentext.mjs";

const SCHWERE = { hoch: 0, mittel: 1, niedrig: 2 }, SICHER = { sicher: 0, wahrscheinlich: 1, hinweis: 2 };
const sicherheit = (b) => b.sicherheit || sicherheitVonArt(b.art);
export const istGeschmack = (b) => POLITUR.includes(b.art) || sicherheit(b) === "hinweis";
export const istKlar = (b) => b.schwere !== "niedrig" && !istGeschmack(b);

/** Befunde gleicher Art über alle Läufe zusammenfassen; der schwerste steht stellvertretend. nurNeu: ohne bekannte (Baseline). */
export function wichtigstes(laeufe, { anzahl = 3, nurNeu = false } = {}) {
  const gruppen = new Map();
  for (const lauf of laeufe) for (const befund of lauf.ergebnis?.befunde || []) {
    if (nurNeu && befund.baseline === "bekannt") continue;
    const g = gruppen.get(befund.art) || { art: befund.art, befund, lauf, laeufe: [], wirkung: 0 };
    if (SCHWERE[befund.schwere] < SCHWERE[g.befund.schwere]) Object.assign(g, { befund, lauf });
    if (!g.laeufe.includes(lauf)) g.laeufe.push(lauf);
    g.wirkung += wirkung(befund);
    gruppen.set(befund.art, g);
  }
  const alle = [...gruppen.values()].sort((a, b) => SCHWERE[a.befund.schwere] - SCHWERE[b.befund.schwere] || SICHER[sicherheit(a.befund)] - SICHER[sicherheit(b.befund)] || b.wirkung - a.wirkung);
  const klar = alle.filter((g) => istKlar(g.befund)), top = klar.slice(0, anzahl);
  return { top, klar: klar.length, weitere: alle.filter((g) => !top.includes(g) && !istGeschmack(g.befund)), geschmack: alle.filter((g) => istGeschmack(g.befund)) };
}

/** Konkrete Änderungen zu einem Befund (gemessene Werte), sonst der allgemeine Vorschlag. */
export function aenderungen({ art, befund, lauf }, hoechstens = 3) {
  const k = (lauf.korrekturen || []).find((x) => x.art === art);
  return k?.aenderungen?.length ? k.aenderungen.slice(0, hoechstens).map((a) => `${a.wo}: ${a.von} → **${a.nach}**`) : befund.vorschlag ? [befund.vorschlag] : [];
}

/** Eine Zeile „Stelle → neuer Wert“; der alte Wert steht schon im Befundtext. */
function kurz({ art, befund, lauf }) {
  const a = (lauf.korrekturen || []).find((x) => x.art === art)?.aenderungen?.[0];
  return a ? `${a.wo} → ${a.nach}` : befund.vorschlag || "";
}

/** Kurze Zeilen für Konsole und KI-Kurzfassung. */
export function wichtigstesZeilen(laeufe, o) {
  const { top } = wichtigstes(laeufe, o);
  return top.length ? ["Zuerst beheben:", ...top.map((g, i) => `  ${i + 1}. ${einzeilig(g.befund.text)}\n     Ändern: ${einzeilig(kurz(g))}`)] : ["Keine klaren Probleme gefunden."];
}

const EBENE = { sicher: "● gemessen", wahrscheinlich: "◐ wahrscheinlich" }, FARBE = { hoch: "🔴 schwer", mittel: "🟠 mittel", niedrig: "🟡 leicht" };
/** Abschnitt „Das Wichtigste“ am Anfang des Berichts. Erwartet entschärfte Texte (berichtMd wandelt sie mit mdText). */
export function wichtigstesMd(laeufe, { personas = [], url = (u) => u, bilder = true, nurNeu = false } = {}) {
  const w = wichtigstes(laeufe, { nurNeu });
  const wer = (l) => `${personas.find((p) => p.id === l.persona)?.name || l.persona} (${l.geraet})`;
  const seiten = new Set(laeufe.map((l) => l.url)), z = ["## Das Wichtigste", ""];
  if (!w.top.length) z.push(nurNeu ? "Keine neuen klaren Probleme." : "Keine klaren Probleme gefunden.", "");
  else if (w.klar > w.top.length) z.push(`${w.klar} klare Probleme, die drei wichtigsten zuerst.`, "");
  w.top.forEach((g, i) => {
    const b = g.befund, orte = [...new Set(g.laeufe.map((l) => url(l.url)))];
    z.push(`### ${i + 1}. ${b.text}`, "", `${FARBE[b.schwere]} · ${EBENE[sicherheit(b)]} · betrifft ${[...new Set(g.laeufe.map(wer))].join(", ")}`, "");
    if (seiten.size > 1) z.push(`- **Seite:** ${orte.slice(0, 3).join(", ")}${orte.length > 3 ? ` und ${orte.length - 3} weitere` : ""}`);
    if (b.beispiele?.length) z.push(`- **Wo:** ${b.beispiele.slice(0, 4).map((x) => `„${String(x).slice(0, 40)}“`).join(", ")}`);
    if (b.sicht) z.push(`- **Warum:** „${b.sicht}“`);
    const a = aenderungen(g);
    if (a.length === 1) z.push(`- **Ändern:** ${a[0]}`); else if (a.length) z.push("- **Ändern:**", ...a.map((x) => `  - ${x}`));
    const bild = bilder && g.lauf.bilder?.ausschnitte?.[g.art];
    if (bild) z.push("", `![Stelle zu Problem ${i + 1}](${bild})`);
    z.push("");
  });
  if (w.weitere.length) z.push("## Danach", "", ...w.weitere.slice(0, 6).map((g) => `- ${g.befund.text} **${kurz(g)}**`), ...(w.weitere.length > 6 ? [`- … und ${w.weitere.length - 6} weitere in den Einzelheiten`] : []), "");
  if (w.geschmack.length) z.push(...klappe(`Geschmack und Modellwerte (${w.geschmack.length}) – nur ein Anlass zum Hinsehen`, w.geschmack.map((g) => `- ${g.befund.text} ${g.befund.vorschlag || ""}`.trim())));
  return z;
}
/** Eingeklappter Abschnitt; Leerzeilen sind nötig, damit Markdown darin dargestellt wird. */
export const klappe = (titel, zeilen) => ["<details>", `<summary>${titel}</summary>`, "", ...zeilen, "", "</details>", ""];
