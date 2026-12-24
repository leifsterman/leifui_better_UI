// LeifUI Live-Tester: Empfehlungen für kostenlose Bibliotheken und Werkzeuge.
// Empfiehlt nur, wenn es viel bringt (mehrere oder schwere Befunde), zum Projekt und Designziel passt
// und noch nichts Vergleichbares vorhanden ist. Alles ist abwählbar; Ablehnungen bleiben gespeichert.
// Reine Logik: Katalog, Profil und Projekt werden übergeben.

import { profilNormalisieren } from "./testpersonen-profil.mjs";

const GEWICHT = { niedrig: 1, mittel: 2, hoch: 3 };
/** Mindestnutzen (Summe der Befundgewichte) und Mindestpassung, damit überhaupt empfohlen wird. */
export const SCHWELLE = { nutzen: 3, passung: 0.6, hoechstens: 3 };

const passt = (muster, art) => (muster.endsWith("*") ? art.startsWith(muster.slice(0, -1)) : muster === art);
const minimalZiel = (profil) => /minimal|schlicht|reduziert|wenig|ruhig|clean/i.test(`${profil.designziel || ""} ${profil.stil || ""}`);

/** Stärkster Befund je Art über alle Läufe. */
export function befundGewichte(laeufe = []) {
  const g = new Map();
  for (const l of laeufe) for (const b of l.ergebnis?.befunde || []) g.set(b.art, Math.max(g.get(b.art) || 0, GEWICHT[b.schwere] || 1));
  return g;
}

/** Ist schon etwas Vergleichbares im Projekt? (Paket oder Datei, auch mit Platzhalter „@scope/*“.) */
export function vorhanden(eintrag, projekt) {
  const abh = projekt?.abhaengigkeiten || [];
  const pakete = eintrag.erkennen?.pakete || [];
  const treffer = pakete.find((p) => abh.some((a) => passt(p, a)));
  if (treffer) return treffer;
  const datei = (eintrag.erkennen?.dateien || []).find((d) => (projekt?.dateien || []).some((f) => f.toLowerCase().includes(d.toLowerCase())));
  return datei || null;
}

/**
 * Bewertet alle Katalogeinträge und gibt die besten (höchstens 3) zurück, dazu die Gründe für Ausgeschlossene.
 * kontext: { profil, laeufe, projekt, tokenArten } – tokenArten = Zahl der Token-Arten mit Leiter (aus dem Lauf).
 */
export function empfehlen(katalog, { profil = null, laeufe = [], projekt = null, tokenArten = 0 } = {}) {
  const p = profilNormalisieren(profil);
  if (!p.schalter.empfehlungen || p.empfehlungen.aus) return { empfehlungen: [], ausgeschlossen: [], aus: true };
  const gewichte = befundGewichte(laeufe);
  const aus = [], kandidaten = [];
  for (const e of katalog?.eintraege || []) {
    const raus = (grund) => aus.push({ id: e.id, grund });
    if (p.empfehlungen.abgelehnt[e.id]) { raus("abgelehnt"); continue; }
    if (p.empfehlungen.angenommen[e.id]) { raus("schon angenommen"); continue; }
    const da = vorhanden(e, projekt);
    if (da) { raus(`vorhanden (${da})`); continue; }
    if (!e.stack.includes("alle") && !e.stack.includes(projekt?.rahmen || "vanilla")) { raus(`passt nicht zum Rahmenwerk (${projekt?.rahmen || "vanilla"})`); continue; }
    const b = e.bedingung || {};
    if (b.ohneTokens && tokenArten >= 3) { raus("eigenes Token-System vorhanden"); continue; }
    if (b.mobil && !projekt?.mobil) { raus("keine App-Plattform erkannt"); continue; }
    if (b.css && projekt?.css !== b.css) { raus(`braucht ${b.css}`); continue; }
    if (b.stil && p.stil !== b.stil && laeufe.every((l) => l.design?.stil?.stil !== b.stil)) { raus(`nur für Stil ${b.stil}`); continue; }
    const hilft = [...gewichte].filter(([art]) => e.hilft_bei.some((m) => passt(m, art)));
    const nutzen = hilft.reduce((s, [, w]) => s + w, 0);
    let passung = 1;
    if (minimalZiel(p) && e.groesse_kb > 30) passung -= 0.4;
    if (e.aufwand === "hoch") passung -= minimalZiel(p) ? 0.5 : 0.2;
    if (e.aufwand === "mittel") passung -= 0.1;
    if (nutzen < SCHWELLE.nutzen) { raus(nutzen ? `bringt zu wenig (Nutzen ${nutzen})` : "kein passender Befund"); continue; }
    if (passung < SCHWELLE.passung) { raus(`passt nicht zum Designziel (Passung ${passung.toFixed(1)})`); continue; }
    kandidaten.push({
      id: e.id, name: e.name, art: e.art, lizenz: e.lizenz, link: e.link, kosten: "kostenlos", aufwand: e.aufwand,
      warum: e.warum, ohneBibliothek: minimalZiel(p) && e.ohne_bibliothek ? e.ohne_bibliothek : e.ohne_bibliothek || null,
      hilftBei: hilft.sort((x, y) => y[1] - x[1]).map(([art, w]) => ({ art, schwere: Object.keys(GEWICHT).find((k) => GEWICHT[k] === w) })),
      nutzen, passung: Math.round(passung * 10) / 10, wert: Math.round(nutzen * passung * 10) / 10,
    });
  }
  kandidaten.sort((a, b) => b.wert - a.wert);
  return { empfehlungen: kandidaten.slice(0, SCHWELLE.hoechstens), ausgeschlossen: aus, aus: false };
}

/** Entscheidung festhalten: annehmen, ablehnen (mit Grund) oder zurücksetzen. Gibt ein neues Profil zurück. */
export function entscheiden(profil, id, entscheidung, { grund = "", datum = new Date().toISOString().slice(0, 10) } = {}) {
  const p = profilNormalisieren(profil);
  delete p.empfehlungen.abgelehnt[id];
  delete p.empfehlungen.angenommen[id];
  if (entscheidung === "ablehnen") p.empfehlungen.abgelehnt[id] = { grund, datum };
  else if (entscheidung === "annehmen") p.empfehlungen.angenommen[id] = { datum };
  else if (entscheidung === "alle-aus") p.empfehlungen.aus = true;
  else if (entscheidung === "alle-an") p.empfehlungen.aus = false;
  return p;
}

/** Kurztext für Bericht und Claude. */
export function empfehlungenMd(ergebnis) {
  if (ergebnis.aus) return "";
  if (!ergebnis.empfehlungen.length) return "";
  const z = ["## Empfehlungen (kostenlos, optional)", "", "Nur, was mehrere Befunde löst, zum Projekt passt und noch nicht vorhanden ist. Ablehnen: `leifui profil ablehnen <id>` oder im Gespräch mit Claude.", ""];
  for (const e of ergebnis.empfehlungen) {
    z.push(`- **${e.name}** (${e.lizenz}, Aufwand ${e.aufwand}) – ${e.warum} [${e.link}](${e.link})`);
    z.push(`  - hilft bei: ${e.hilftBei.map((h) => `${h.art} (${h.schwere})`).join(", ")} · id \`${e.id}\``);
    if (e.ohneBibliothek) z.push(`  - ohne Bibliothek: ${e.ohneBibliothek}`);
  }
  return z.join("\n");
}
