// LeifUI Ausrichtung – Mitlernen (reine Logik). Lernt aus dem, was nach einem Befund passiert:
//  • Stelle beim nächsten Lauf in Ordnung         → der Hinweis war nützlich (+1)
//  • anderes auf der Seite behoben, dies zweimal nicht → wohl übergangen (−0,5, einmal je Stelle)
//  • Mensch sagt „passt so“ / „stimmt“            → −1,5 / +1,5; „passt so“ schweigt genau diese Stelle
//  • häufige Innenabstände und Lücken             → Hausmaße als Ziel für Korrekturen
// Gespeichert werden nur Kennungen, Zahlen und Zählungen: keine Texte, keine Bilder, keine Adressen.

/** Startvertrauen je Regel als [dafür, dagegen]; entspricht gedachten Beobachtungen (Beta-Verteilung). */
export const STARTWERT = {
  "symbol-mitte": [9, 1], "text-mitte": [6, 2], "reihe-mitte": [6, 2], "feldkante-versetzt": [7, 1.5], "block-mitte": [5, 2],
  "achse-verfehlt": [5, 2], "polster-ungleich": [4, 2], "abstand-ungleich": [4, 2], "groesse-fast-gleich": [3, 2], "text-zentriert-lang": [4, 2],
};
export const GRENZEN = { still: 0.35, hinweis: 0.55, sicher: 0.72, hoechstens: 3000, deckel: 20 };

export const leererStand = () => ({ version: 1, laeufe: 0, regeln: {}, stellen: {}, masse: { polster: {}, luecke: {} }, masseVon: {} });

/** Beschädigte oder fremde Dateien führen nie zum Abbruch, sondern zu einem leeren Stand. */
export function standNormalisieren(roh) {
  const l = leererStand(), objekt = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : {});
  if (!roh || roh.version !== 1) return l;
  return { version: 1, laeufe: Number(roh.laeufe) || 0, regeln: objekt(roh.regeln), stellen: objekt(roh.stellen), masse: { polster: objekt(roh.masse?.polster), luecke: objekt(roh.masse?.luecke) }, masseVon: objekt(roh.masseVon) };
}

/** Vertrauen in eine Regel im Zusammenhang (0–1). Erfahrungen aus anderen Zusammenhängen zählen zu 30 %. */
export function vertrauen(stand, art, kontext) {
  let [a, b] = STARTWERT[art] || [3, 2];
  for (const [k, v] of Object.entries(stand?.regeln || {})) {
    const [regel, wo] = k.split("@"); if (regel !== art) continue;
    const g = wo === kontext ? 1 : 0.3; a += g * (Number(v.dafuer) || 0); b += g * (Number(v.dagegen) || 0);
  }
  return Math.round((a / (a + b)) * 100) / 100;
}

/** Ergänzt einen Befund um vertrauen und stufe: sicher, wahrscheinlich, hinweis oder still (als Absicht gelernt). */
export function gewichten(stand, b) {
  const v = vertrauen(stand, b.art, b.kontext), s = stand?.stellen?.[b.id];
  // „Passt so“ gilt für diesen Versatz. Verrutscht die Stelle später weiter, meldet sie sich wieder.
  if (s?.urteil === "passt" && Math.abs(b.versatz - s.versatz) <= 1) return { ...b, vertrauen: v, stufe: "still" };
  // Grobe Fehler (über das Dreifache der Grenze) kann Gelerntes nur abschwächen, nicht verstecken.
  const stufe = v < GRENZEN.still ? (b.staerke >= 3 ? "hinweis" : "still") : v < GRENZEN.hinweis ? "hinweis" : v >= GRENZEN.sicher && b.staerke >= 1.5 ? "sicher" : "wahrscheinlich";
  return { ...b, vertrauen: v, stufe };
}

function zaehle(stand, art, kontext, feld, menge) {
  const k = `${art}@${kontext}`, r = (stand.regeln[k] ||= { dafuer: 0, dagegen: 0 });
  r[feld] = Math.max(0, Math.min(GRENZEN.deckel, Math.round((r[feld] + menge) * 100) / 100));
}

/**
 * uebergehen: false im Studio, wo Stelle für Stelle behoben wird; offen Gebliebenes ist dort nicht übergangen.
 * Lernt aus einem Lauf (Rückgabe von ausrichtungPruefen) und der Messung dazu. Verändert stand nicht.
 * @returns {{ stand, behoben: number, zurueck: number, neu: number, uebergangen: number }}
 */
export function ausLaufLernen(alt, ergebnis, messung = null, { uebergehen = true, tag = new Date().toISOString().slice(0, 10) } = {}) {
  const stand = structuredClone(standNormalisieren(alt)), hier = `${ergebnis.seite}|${ergebnis.geraet}`;
  const aus = { behoben: 0, zurueck: 0, neu: 0, uebergangen: 0 };
  stand.laeufe++;
  // Behoben zählt nur, wenn die Stelle noch da ist und jetzt stimmt. Fehlt sie, war nur ein anderer Zustand offen.
  for (const g of ergebnis.inOrdnung) {
    const s = stand.stellen[g.id];
    if (s && !s.behoben && !s.urteil) { s.behoben = true; s.tag = tag; zaehle(stand, g.art, g.kontext, "dafuer", 1); if (s.uebergangen >= 2) zaehle(stand, g.art, g.kontext, "dagegen", -0.5); s.uebergangen = 0; aus.behoben++; }
  }
  for (const b of ergebnis.offen) {
    const s = stand.stellen[b.id];
    if (!s) { stand.stellen[b.id] = { art: b.art, kontext: b.kontext, hier, versatz: b.versatz, tag, uebergangen: 0 }; aus.neu++; continue; }
    s.tag = tag;
    if (s.urteil) continue;
    if (s.behoben) { s.behoben = false; s.versatz = b.versatz; zaehle(stand, b.art, b.kontext, "dafuer", -1); aus.zurueck++; continue; } // Korrektur zurückgenommen
    const gleich = Math.abs(s.versatz - b.versatz) <= 0.5; s.versatz = b.versatz;
    if (uebergehen && aus.behoben && gleich) { s.uebergangen = (s.uebergangen || 0) + 1; if (s.uebergangen === 2) { zaehle(stand, b.art, b.kontext, "dagegen", 0.5); aus.uebergangen++; } }
  }
  masseLernen(stand, messung, hier);
  const alle = Object.entries(stand.stellen);
  if (alle.length > GRENZEN.hoechstens) stand.stellen = Object.fromEntries(alle.sort((a, b) => (b[1].urteil ? 1 : 0) - (a[1].urteil ? 1 : 0) || String(b[1].tag).localeCompare(String(a[1].tag))).slice(0, GRENZEN.hoechstens));
  return { stand, ...aus };
}

/** Hausmaße: je Seite und Gerät nur der letzte Stand, damit häufiges Prüfen einer Seite nicht überwiegt. */
function masseLernen(stand, messung, hier) {
  if (!messung) return;
  const zaehl = { polster: {}, luecke: {} }, plus = (art, w) => { const v = Math.round(w); if (v >= 2 && v <= 96) zaehl[art][v] = Math.min(8, (zaehl[art][v] || 0) + 1); };
  for (const f of messung.flaechen || []) if (f.sichtbareFlaeche && Math.abs(f.abstand.links - f.abstand.rechts) <= 1) plus("polster", f.abstand.links);
  for (const s of messung.serien || []) { const b = s.glieder.map((g) => g.box), l = b.slice(1).map((x, i) => (s.achse === "spalte" ? x.y - b[i].y - b[i].h : x.x - b[i].x - b[i].w)); if (l.length && Math.max(...l) - Math.min(...l) <= 1) plus("luecke", l[0]); }
  stand.masseVon[hier] = zaehl;
  const seiten = Object.keys(stand.masseVon); if (seiten.length > 60) delete stand.masseVon[seiten[0]];
  stand.masse = { polster: {}, luecke: {} };
  for (const z of Object.values(stand.masseVon)) for (const art of ["polster", "luecke"]) for (const [w, n] of Object.entries(z?.[art] || {})) stand.masse[art][w] = (stand.masse[art][w] || 0) + n;
}

/** Häufigste gelernte Maße einer Art, z. B. [16, 24]; erst ab drei Beobachtungen. */
export const hausmasse = (stand, art, n = 3) => Object.entries(stand?.masse?.[art] || {}).filter(([, z]) => z >= 3).sort((a, b) => b[1] - a[1]).slice(0, n).map(([w]) => Number(w));

/** Zielwert einer Korrektur: nächstes Hausmaß (höchstens 4 px entfernt), sonst das 4-px-Raster. */
export function zielwert(stand, art, wert) {
  const nah = hausmasse(stand, art, 6).filter((w) => Math.abs(w - wert) <= 4).sort((a, b) => Math.abs(a - wert) - Math.abs(b - wert))[0];
  return nah ?? Math.round(wert / 4) * 4;
}

/** Urteil des Menschen zu einer Stelle: passt (Absicht), stimmt (echter Fehler) oder vergessen. */
export function urteilen(alt, id, urteil) {
  if (!["passt", "stimmt", "vergessen"].includes(urteil)) throw new Error(`Unbekanntes Urteil „${urteil}“ (passt, stimmt, vergessen).`);
  const stand = structuredClone(standNormalisieren(alt)), s = stand.stellen[id];
  if (!s) throw new Error(`Kennung „${id}“ ist nicht bekannt. Erst prüfen, dann urteilen.`);
  const feld = { passt: "dagegen", stimmt: "dafuer" };
  if (s.urteil) zaehle(stand, s.art, s.kontext, feld[s.urteil], -1.5); // früheres Urteil zurücknehmen, nie doppelt zählen
  delete s.urteil;
  if (urteil !== "vergessen") { s.urteil = urteil; zaehle(stand, s.art, s.kontext, feld[urteil], 1.5); }
  return stand;
}

export const lernZeile = (l) => `${l.behoben} behoben, ${l.neu} neu gemerkt, ${l.uebergangen} übergangen, ${l.zurueck} zurückgenommen`;

/** Lesbare Übersicht über das Gelernte. */
export function gelerntMd(roh) {
  const stand = standNormalisieren(roh), z = ["# Gelerntes zur Ausrichtung", "", `${stand.laeufe} Läufe, ${Object.keys(stand.stellen).length} Stellen, ${Object.values(stand.stellen).filter((s) => s.urteil === "passt").length} davon als Absicht bestätigt`, ""];
  const regeln = Object.entries(stand.regeln).filter(([, v]) => v.dafuer || v.dagegen);
  if (regeln.length) z.push("| Regel | Bereich | dafür | dagegen | Vertrauen |", "|---|---|---:|---:|---:|", ...regeln.map(([k, v]) => { const [art, wo] = k.split("@"); return `| ${art} | ${wo} | ${v.dafuer} | ${v.dagegen} | ${Math.round(vertrauen(stand, art, wo) * 100)} % |`; }));
  else z.push("Noch keine Rückmeldungen. Es gelten die Startwerte.");
  const p = hausmasse(stand, "polster"), l = hausmasse(stand, "luecke");
  if (p.length || l.length) z.push("", `Hausmaße: Innenabstand ${p.join(", ") || "–"} px, Lücken ${l.join(", ") || "–"} px`);
  return z.join("\n");
}

/** Kurze Gestaltungsregeln für KI-Aufträge (Studio, Vertiefen), ergänzt um gelernte Hausmaße. */
export function rasterHinweise(stand = null) {
  const p = hausmasse(stand, "polster"), l = hausmasse(stand, "luecke");
  const z = [
    "Ausrichtung: Symbole und Beschriftung in Knöpfen an der sichtbaren Form mittig setzen (display:inline-flex, align-items/justify-content:center, gleiche Innenabstände), auch Pfeile, × und +.",
    "Eingabeseiten: eine Spalte, Felder und Hauptknopf mit gleichen Kanten, Block auf der Mittelachse. Karten: Innenabstand links = rechts. Reihen: alles auf einer Mittellinie, gleiche Lücken.",
    "Keine Mittelachse bei Fließtext über drei Zeilen, Listen, Tabellen und Leisten; dort führt die linke Kante.",
  ];
  z.push(p.length || l.length ? `Übliche Maße in dieser App: ${[p.length && `Innenabstand ${p.join("/")} px`, l.length && `Lücken ${l.join("/")} px`].filter(Boolean).join(", ")}.` : "Abstände als Vielfache von 4 px.");
  return z.join("\n");
}
