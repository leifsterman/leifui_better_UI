// LeifUI – Flackern in einer Aufnahme finden. Reine Logik über kleine Graustufenbilder, keine KI.
export const BILD = Object.freeze({ breite: 36, hoehe: 78, proSekunde: 30 });

const helligkeit = (b) => { let s = 0; for (const x of b) s += x; return s / b.length; };
const abstand = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };

/**
 * Flackern: Das Bild ändert sich deutlich und ist kurz darauf wieder wie vorher.
 * Aufblitzen: Es wird kurz viel heller (oder dunkler) und geht zurück, auch wenn danach etwas anderes erscheint.
 * @param {Uint8Array[]} bilder gleich große Graustufenbilder in Zeitfolge
 */
export function flackernFinden(bilder, { proSekunde = BILD.proSekunde, aenderung = 14, gleich = 4, sprung = 60, dauer = 0.34 } = {}) {
  const fenster = Math.max(2, Math.round(dauer * proSekunde)), hell = bilder.map(helligkeit), funde = [];
  for (let i = 1; i < bilder.length; i++) {
    const vorher = i - 1, ende = Math.min(bilder.length - 1, i + fenster);
    let art = null, bis = 0;
    const hub = hell[i] - hell[vorher];
    if (Math.abs(hub) >= sprung) for (let j = i + 1; j <= ende; j++) if (Math.abs(hell[j] - hell[vorher]) < sprung / 2) { art = "aufblitzen"; bis = j; break; }
    if (!art && abstand(bilder[vorher], bilder[i]) >= aenderung) for (let j = i + 1; j <= ende; j++) if (abstand(bilder[vorher], bilder[j]) < gleich) { art = "flackern"; bis = j; break; }
    if (!art) continue;
    funde.push({ art, ab: Math.round((i / proSekunde) * 1000), dauerMs: Math.round(((bis - i) / proSekunde) * 1000), helligkeit: [Math.round(hell[vorher]), Math.round(hell[i]), Math.round(hell[bis])] });
    i = bis;
  }
  return funde;
}

/** Rohdaten von ffmpeg (gray) in Einzelbilder schneiden. */
export function bilderSchneiden(puffer, groesse = BILD.breite * BILD.hoehe) {
  const aus = [];
  for (let i = 0; i + groesse <= puffer.length; i += groesse) aus.push(puffer.subarray(i, i + groesse));
  return aus;
}

export function flackerText(funde, bilder) {
  const kopf = `${bilder} Bilder geprüft (${(bilder / BILD.proSekunde).toFixed(1)} s).`;
  if (!funde.length) return `${kopf} Kein Flackern gefunden.`;
  return [kopf, ...funde.map((f) => `- ${f.art === "aufblitzen" ? "Aufblitzen" : "Flackern"} bei ${(f.ab / 1000).toFixed(2)} s, ${f.dauerMs} ms (Helligkeit ${f.helligkeit.join(" → ")})`)].join("\n");
}
