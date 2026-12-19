// LeifUI Figur-Regeln – deterministische Prüfungen für animierte Maskottchen
// und Strichfiguren in einer Oberfläche (keine Bildgenerierung, kein Modell).
//
// Herkunft: Ausbau der Strichfigur im Leifplanner (16.12.2026). Recherche mit
// Firecrawl in Agent-Skills und Zeichenlehren; Quellen in QUELLEN.md
// („Figuren und Maskottchen“). Die Regeln:
//   1. Gesichtslinien (Lider, Brauen, Mund) nie zu dick: höchstens 60 % des
//      Körperstrichs und höchstens 1,8 CSS-px. Zu dicke Züge wirken bei
//      kleinen Figuren wie Kleckse, das Gesicht verliert den Ausdruck.
//   2. Nie spiegelgleich: Arme (und Beine) einer Ruhepose sind nicht
//      symmetrisch zur Körpermitte („twinning“, Disney-Prinzip Appeal).
//   3. Bewegungslinie: Hüfte, Brust und Kopf liegen nicht auf einer Geraden
//      (Kontrapost / C- oder S-Kurve).
//   4. Kein Standbild: Die Pose wechselt mindestens alle maxStillMs
//      (Atmen allein zählt nicht).
//   5. Mehr als die Vorderansicht: Über die Zeit zeigt die Figur mehrere
//      Blickrichtungen (|Winkel| ≥ 25° mindestens einmal).
//   6. Reduzierte Bewegung: Bei prefers-reduced-motion keine Drehungen und
//      keine automatischen Wechsel.
// Jede Prüfung liefert { bestanden, wert, grenze, hinweis } und ist ohne DOM
// nutzbar; figurPruefen fasst sie zu Befunden zusammen.

const klemme = (x, a, b) => Math.max(a, Math.min(b, x));
const runde = (x, n = 2) => Math.round(x * 10 ** n) / 10 ** n;

export const FIGUR_GRENZEN = {
  gesichtAnteil: 0.6, // Gesichtslinie höchstens 60 % des Körperstrichs
  gesichtMaxPx: 1.8, // und nie dicker als 1,8 CSS-px
  gesichtMinPx: 0.5, // dünner verschwindet sie auf Displays mit dpr 1
  symmetrieToleranz: 1.5, // Einheiten der Zeichnung
  linieMinKruemmung: 0.04, // Abstand Brust zur Geraden Hüfte–Kopf / Körperlänge
  maxStillMs: 2500,
  ansichtMinGrad: 25,
};

/** 1. Strichstärke des Gesichts gegen den Körperstrich (beides in CSS-px). */
export function gesichtsStrichPruefen({ gesichtPx, koerperPx }, g = FIGUR_GRENZEN) {
  const grenze = runde(klemme(koerperPx * g.gesichtAnteil, g.gesichtMinPx, g.gesichtMaxPx));
  const bestanden = gesichtPx <= grenze + 0.01;
  return {
    bestanden,
    wert: runde(gesichtPx),
    grenze,
    hinweis: bestanden ? "" : `Gesichtslinie ${runde(gesichtPx)} px ist dicker als ${grenze} px (höchstens ${g.gesichtAnteil * 100} % des Körperstrichs von ${runde(koerperPx)} px, nie über ${g.gesichtMaxPx} px).`,
  };
}

/**
 * 2. Spiegelgleichheit. punkte: { mitteX, links: [[x,y],…], rechts: [[x,y],…] }
 * mit gleich vielen, einander entsprechenden Punkten (Schulter, Ellbogen, Hand).
 */
export function symmetriePruefen({ mitteX, links, rechts }, g = FIGUR_GRENZEN) {
  const n = Math.min(links.length, rechts.length);
  let abweichung = 0;
  for (let i = 0; i < n; i++) {
    const gespiegelt = [2 * mitteX - rechts[i][0], rechts[i][1]];
    abweichung = Math.max(abweichung, Math.hypot(links[i][0] - gespiegelt[0], links[i][1] - gespiegelt[1]));
  }
  const bestanden = abweichung > g.symmetrieToleranz;
  return {
    bestanden,
    wert: runde(abweichung),
    grenze: g.symmetrieToleranz,
    hinweis: bestanden ? "" : "Pose ist spiegelgleich (twinning): eine Seite anders halten, z. B. Hand in die Hüfte oder Spielbein.",
  };
}

/** 3. Bewegungslinie: Brust weicht von der Geraden Hüfte → Kopf ab. */
export function bewegungsliniePruefen({ huefte, brust, kopf }, g = FIGUR_GRENZEN) {
  const dx = kopf[0] - huefte[0], dy = kopf[1] - huefte[1];
  const laenge = Math.hypot(dx, dy) || 1;
  const abstand = Math.abs(dx * (huefte[1] - brust[1]) - dy * (huefte[0] - brust[0])) / laenge;
  const kippung = Math.abs(dx) / laenge; // ganzer Körper schräg zählt auch
  const wert = runde(Math.max(abstand / laenge, kippung * 0.5), 3);
  const bestanden = wert >= g.linieMinKruemmung;
  return {
    bestanden,
    wert,
    grenze: g.linieMinKruemmung,
    hinweis: bestanden ? "" : "Hüfte, Brust und Kopf stehen auf einer senkrechten Geraden: Kontrapost oder leichte C-Kurve geben der Pose Leben.",
  };
}

/**
 * 4. Längster Stillstand. bilder: [{ t (ms), pose: Zahlenliste }] – pose ohne
 * Atem (z. B. Handziele, Hüfte). Eine Pose gilt als gleich, solange sich kein
 * Wert um mehr als schwelle ändert.
 */
export function stillstandPruefen(bilder, { schwelle = 1.5 } = {}, g = FIGUR_GRENZEN) {
  let laengste = 0;
  let start = bilder[0]?.t ?? 0;
  let ref = bilder[0]?.pose || [];
  for (const b of bilder) {
    const anders = b.pose.some((v, i) => Math.abs(v - (ref[i] ?? v)) > schwelle);
    if (anders) {
      start = b.t;
      ref = b.pose;
    }
    laengste = Math.max(laengste, b.t - start);
  }
  const bestanden = laengste <= g.maxStillMs;
  return {
    bestanden,
    wert: Math.round(laengste),
    grenze: g.maxStillMs,
    hinweis: bestanden ? "" : `Die Figur hält ${Math.round(laengste)} ms dieselbe Pose (mehr als ${g.maxStillMs} ms): eine kleine Handlung einplanen.`,
  };
}

/** 5. Ansichten über die Zeit (Körperwinkel in Grad, 0 = von vorn). */
export function ansichtenPruefen(winkel, g = FIGUR_GRENZEN) {
  const groesster = winkel.reduce((m, w) => Math.max(m, Math.abs(w)), 0);
  const seiten = new Set(winkel.filter((w) => Math.abs(w) >= g.ansichtMinGrad).map((w) => Math.sign(w)));
  const bestanden = groesster >= g.ansichtMinGrad;
  return {
    bestanden,
    wert: runde(groesster, 1),
    seiten: seiten.size,
    grenze: g.ansichtMinGrad,
    hinweis: bestanden ? "" : "Die Figur zeigt sich nur von vorn: Dreiviertel- und Seitenansichten einplanen (Kopf führt, Körper folgt).",
  };
}

/** 6. Reduzierte Bewegung: keine Drehung, keine Wechsel. */
export function ruhigPruefen({ winkel = [], wechsel = 0 }) {
  const groesster = winkel.reduce((m, w) => Math.max(m, Math.abs(w)), 0);
  const bestanden = groesster < 1 && wechsel === 0;
  return {
    bestanden,
    wert: runde(groesster, 1),
    grenze: 1,
    hinweis: bestanden ? "" : "Bei reduzierter Bewegung dreht oder wechselt die Figur trotzdem.",
  };
}

/**
 * Alle Prüfungen auf einmal. messung: { gesicht, symmetrie, linie, bilder,
 * winkel, ruhig } – fehlende Teile werden übersprungen. Liefert Befunde im
 * LeifUI-Format { art, schwere, hinweis, wert, grenze }.
 */
export function figurPruefen(messung, g = FIGUR_GRENZEN) {
  const pruefungen = [
    ["figur-gesichtslinie", "hoch", messung.gesicht && gesichtsStrichPruefen(messung.gesicht, g)],
    ["figur-spiegelgleich", "mittel", messung.symmetrie && symmetriePruefen(messung.symmetrie, g)],
    ["figur-bewegungslinie", "niedrig", messung.linie && bewegungsliniePruefen(messung.linie, g)],
    ["figur-standbild", "mittel", messung.bilder?.length && stillstandPruefen(messung.bilder, {}, g)],
    ["figur-nur-vorn", "niedrig", messung.winkel?.length && ansichtenPruefen(messung.winkel, g)],
    ["figur-ruhig", "hoch", messung.ruhig && ruhigPruefen(messung.ruhig)],
  ];
  const befunde = [];
  for (const [art, schwere, e] of pruefungen) {
    if (e && !e.bestanden) befunde.push({ art, schwere, hinweis: e.hinweis, wert: e.wert, grenze: e.grenze });
  }
  return { befunde, bestanden: befunde.length === 0 };
}
