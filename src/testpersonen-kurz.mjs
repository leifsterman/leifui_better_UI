// LeifUI Live-Tester: Kurzfassung eines Laufs für Claude (MCP). Statt des ganzen Berichts nur das,
// was zum Handeln nötig ist: Ampeln, wichtigste Befunde mit Vorschlag, Minimal-Check, Token-Treue,
// Empfehlungen und der Pfad zum vollen Bericht. Spart Kontext und damit Zeit und Kosten.

import { ampelZeile, minimalCheck } from "./testpersonen-regeln.mjs";
import { SICHERHEIT_ZEICHEN, sicherheitVonArt, TOKEN_ARTEN as TOKEN_ARTEN_NAMEN } from "./testpersonen-design.mjs";
import { wichtigstesZeilen } from "./testpersonen-wichtigstes.mjs";

const RANG = { hoch: 3, mittel: 2, niedrig: 1 };
const STAND = { gut: "🟢", "prüfen": "🟡", problem: "🔴", offen: "⚪" };

/** Wichtigste Befunde zuerst: neu/schlimmer vor bekannt, dann Schwere, dann Sicherheit. */
export function befundeOrdnen(befunde = []) {
  const sicher = { sicher: 2, wahrscheinlich: 1, hinweis: 0 };
  const neu = (b) => (b.baseline === "neu" || b.baseline === "schlimmer" ? 1 : 0);
  return [...befunde].sort((a, b) => neu(b) - neu(a) || RANG[b.schwere] - RANG[a.schwere] || sicher[b.sicherheit || sicherheitVonArt(b.art)] - sicher[a.sicherheit || sicherheitVonArt(a.art)]);
}

/**
 * Text für Claude, höchstens etwa `zeichen` lang. bericht: Inhalt von testpersonen.json.
 * je: Befunde pro Lauf; gleiche Befundarten über Läufe werden nur einmal ausführlich gezeigt.
 */
export function kurzfassung(bericht, { je = 5, zeichen = 4000, berichtPfad = "" } = {}) {
  const laeufe = bericht?.laeufe || [];
  if (!laeufe.length) return "Kein Lauf vorhanden.";
  const z = [];
  const gezeigt = new Set();
  z.push(...wichtigstesZeilen(laeufe), "");
  z.push(`Ampel: Wahrnehmen · Verstehen · Bedienen · Finden · Gewohnheit · Momente · Gestaltung`);
  for (const l of laeufe) {
    const b = l.ergebnis?.befunde || [];
    const neu = b.filter((x) => x.baseline === "neu" || x.baseline === "schlimmer").length;
    z.push("", `${ampelZeile(l.ergebnis?.bereiche)} ${l.persona} · ${l.geraet} · ${l.url} – ${b.length} Befunde${neu ? `, ${neu} neu/schlimmer` : ""}`);
    const tr = l.design?.tokens?.treue;
    const mess = [l.design?.stil?.stil ? `Stil ${l.design.stil.stil}` : "", tr && Object.keys(tr).length ? `Token-Treue ${Object.entries(tr).map(([a, v]) => `${TOKEN_ARTEN_NAMEN[a] || a} ${Math.round(v * 100)} %`).join(", ")}` : "", (l.aufgaben || []).length ? `Aufgaben ${(l.aufgaben || []).filter((a) => a.ergebnis.startsWith("gefunden")).length}/${l.aufgaben.length}` : ""].filter(Boolean);
    if (mess.length) z.push(`  ${mess.join(" · ")}`);
    for (const x of befundeOrdnen(b).slice(0, je)) {
      const zeichen1 = `${x.baseline === "neu" ? "🆕" : x.baseline === "schlimmer" ? "⬆" : ""}${SICHERHEIT_ZEICHEN[x.sicherheit || sicherheitVonArt(x.art)]}`;
      if (gezeigt.has(x.art)) { z.push(`  - ${zeichen1} ${x.schwere} ${x.art} (wie oben)`); continue; }
      gezeigt.add(x.art);
      z.push(`  - ${zeichen1} ${x.schwere} ${x.art}: ${x.text}`);
      if (x.vorschlag) z.push(`    → ${x.vorschlag}`);
      const k = (l.korrekturen || []).find((k) => k.art === x.art);
      if (k?.aenderungen?.length) z.push(`    Ändern: ${k.aenderungen.slice(0, 3).map((a) => `${a.wo}: ${a.von} → ${a.nach}`).join("; ")}`);
    }
    if (b.length > je) z.push(`  … ${b.length - je} weitere`);
  }
  const mini = minimalCheck(laeufe);
  if (mini.some((r) => r.stand !== "offen")) z.push("", `Minimal und mächtig: ${mini.map((r) => `${STAND[r.stand]} ${r.kriterium}`).join(" · ")}`);
  for (const e of bericht.empfehlungen || []) z.push("", `Empfehlung (kostenlos, optional, nur auf Wunsch): ${e.name} [${e.id}] – ${e.warum} Hilft bei ${e.hilftBei.map((h) => h.art).join(", ")}.${e.ohneBibliothek ? ` Ohne Bibliothek: ${e.ohneBibliothek}` : ""} ${e.link}`);
  if (berichtPfad) z.push("", `Voller Bericht mit Bildern: ${berichtPfad}`);
  let text = z.join("\n");
  if (text.length > zeichen) text = text.slice(0, zeichen - 40).replace(/\n[^\n]*$/, "") + "\n… (gekürzt; voller Bericht siehe Pfad)";
  return text;
}
