// Das Wichtigste zuerst: aus allen Läufen die klaren Probleme, weitere Verbesserungen und Geschmacksfragen trennen.
// Klar ist ein Befund ab „mittel“, der gemessen oder wahrscheinlich ist und keine Politur (reine Logik, ohne Browser).
import { POLITUR, wirkung } from "./testpersonen-regeln.mjs";
import { sicherheitVonArt } from "./testpersonen-design.mjs";
import { einzeilig } from "./seitentext.mjs";

const SCHWERE = { hoch: 0, mittel: 1, niedrig: 2 }, SICHER = { sicher: 0, wahrscheinlich: 1, hinweis: 2 };
const sicherheit = (b) => b.sicherheit || sicherheitVonArt(b.art);
export const istGeschmack = (b) => POLITUR.includes(b.art) || sicherheit(b) === "hinweis";
export const istKlar = (b) => b.schwere !== "niedrig" && !istGeschmack(b);
// Beim Bedienen beobachtete Fehler (Doppelbuchung, Datenverlust) vor geschätzten Schwellenwerten.
const beobachtet = (b) => (String(b.art).startsWith("verhalten-") ? 1 : 0);
/** Zwei Proben gleicher Art (zwei Formulare) bleiben zwei Probleme. */
const gruppe = (b) => (beobachtet(b) ? `${b.art}|${b.text}` : b.art);
/** Stellen eines Befunds, wenn bekannt mit Selektor. */
export const stellen = (b) => (beobachtet(b) ? b.beispiele || [] : (b.beispiele || []).map((x, i) => {
  const s = b.selektoren?.[i], t = String(x).slice(0, 40);
  return !s ? `„${t}“` : s === x ? s : `„${t}“ (${s})`;
}));

/** Befunde gleicher Art über alle Läufe zusammenfassen; der schwerste steht stellvertretend. nurNeu: ohne bekannte (Baseline). */
export function wichtigstes(laeufe, { anzahl = 3, nurNeu = false } = {}) {
  const gruppen = new Map();
  for (const lauf of laeufe) for (const befund of lauf.ergebnis?.befunde || []) {
    if (nurNeu && befund.baseline === "bekannt") continue;
    const g = gruppen.get(gruppe(befund)) || { art: befund.art, befund, lauf, laeufe: [], wirkung: 0 };
    if (SCHWERE[befund.schwere] < SCHWERE[g.befund.schwere]) Object.assign(g, { befund, lauf });
    if (!g.laeufe.includes(lauf)) g.laeufe.push(lauf);
    g.wirkung += wirkung(befund);
    gruppen.set(gruppe(befund), g);
  }
  const alle = [...gruppen.values()].sort((a, b) => SCHWERE[a.befund.schwere] - SCHWERE[b.befund.schwere] || beobachtet(b.befund) - beobachtet(a.befund) || SICHER[sicherheit(a.befund)] - SICHER[sicherheit(b.befund)] || b.wirkung - a.wirkung);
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
  const { top } = wichtigstes(laeufe, { anzahl: 5, ...o });
  return top.length ? ["Zuerst beheben:", ...top.map((g, i) => {
    const s = stellen(g.befund)[0];
    return `  ${i + 1}. ${einzeilig(g.befund.text)}${s && !g.befund.text.includes(s.slice(1, 20)) ? `\n     Wo: ${einzeilig(s)}` : ""}\n     Ändern: ${einzeilig(kurz(g))}`;
  })] : ["Keine klaren Probleme gefunden."];
}

/** Alle Befunde maschinenlesbar für Coding-Agenten: je Problem einmal, mit Stellen und konkreten Werten. */
export function befundListe(laeufe, o = {}) {
  const w = wichtigstes(laeufe, { ...o, anzahl: Infinity });
  return [...w.top, ...w.weitere, ...w.geschmack].map((g) => {
    const alle = g.laeufe.flatMap((l) => (l.ergebnis.befunde || []).filter((x) => gruppe(x) === gruppe(g.befund)));
    const korr = g.laeufe.flatMap((l) => (l.korrekturen || []).filter((k) => k.art === g.art).flatMap((k) => k.aenderungen || []));
    const eindeutig = (xs) => [...new Set(xs)];
    return {
      art: g.art, schwere: g.befund.schwere, sicherheit: sicherheit(g.befund), geschmack: istGeschmack(g.befund),
      text: g.befund.text, vorschlag: g.befund.vorschlag || "",
      selektoren: eindeutig(alle.flatMap((x) => x.selektoren || [])).slice(0, 12),
      stellen: eindeutig(alle.flatMap((x) => stellen(x))).slice(0, 12),
      aenderungen: eindeutig(korr.map((a) => JSON.stringify({ wo: a.wo, von: a.von, nach: a.nach }))).slice(0, 12).map((s) => JSON.parse(s)),
      betrifft: eindeutig(g.laeufe.map((l) => `${l.persona} · ${l.geraet} · ${l.url}`)),
    };
  });
}

const EBENE = { sicher: "● gemessen", wahrscheinlich: "◐ wahrscheinlich" }, FARBE = { hoch: "🔴 schwer", mittel: "🟠 mittel", niedrig: "🟡 leicht" };
/** Abschnitt „Das Wichtigste“ am Anfang des Berichts. Erwartet entschärfte Texte (berichtMd wandelt sie mit mdText). */
export function wichtigstesMd(laeufe, { personas = [], url = (u) => u, bilder = true, nurNeu = false } = {}) {
  const w = wichtigstes(laeufe, { nurNeu, anzahl: 5 });
  const wer = (l) => `${personas.find((p) => p.id === l.persona)?.name || l.persona} (${l.geraet})`;
  const seiten = new Set(laeufe.map((l) => l.url)), z = ["## Das Wichtigste", ""];
  if (!w.top.length) z.push(nurNeu ? "Keine neuen klaren Probleme." : "Keine klaren Probleme gefunden.", "");
  else if (w.klar > w.top.length) z.push(`${w.klar} klare Probleme, die ${w.top.length} wichtigsten zuerst.`, "");
  w.top.forEach((g, i) => {
    const b = g.befund, orte = [...new Set(g.laeufe.map((l) => url(l.url)))];
    z.push(`### ${i + 1}. ${b.text}`, "", `${FARBE[b.schwere]} · ${EBENE[sicherheit(b)]} · betrifft ${[...new Set(g.laeufe.map(wer))].join(", ")}`, "");
    if (seiten.size > 1) z.push(`- **Seite:** ${orte.slice(0, 3).join(", ")}${orte.length > 3 ? ` und ${orte.length - 3} weitere` : ""}`);
    const orteImBild = stellen(b);
    if (orteImBild.length) z.push(`- **Wo:** ${orteImBild.slice(0, 4).join(", ")}`);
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
