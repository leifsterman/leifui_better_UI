// LeifUI Bedienbarkeit – reine Logik (kein Netz, keine Dateien): Gerätemaße in mm, Daumenzonen,
// Kennzahlen aus einem Tap-Protokoll, Wirkungsgrad gegen den Idealweg, Sperre gegen Verschlechterung,
// Bericht und Daumenkarte (SVG). Konzept: BEDIENBARKEIT-KONZEPT.md.
//
// Ebenen wie überall in LeifUI: ● gemessen (Taps, Wege, Zeichen), ◐ Modell (Daumenzonen, Fehlerquote,
// KLM-Zeit), ○ Hinweis. Alle Modellwerte stehen mit Quelle in ANNAHMEN; die Belege dazu in EVIDENZ.md.
import { zeigezeit } from "./testpersonen-regeln.mjs";

const r1 = (x) => Math.round(x * 10) / 10;
const r2 = (x) => Math.round(x * 100) / 100;
const zahl = (x) => (x == null ? "–" : String(x).replace(".", ","));

/**
 * Handys mit Viewport (CSS-px), sichtbarer Bildfläche und Gehäuse (mm). Werte aus Datenblättern
 * (Auflösung ÷ ppi, Gehäusemaße), bis sie am eigenen Gerät nachgemessen sind. Die Bildfläche liegt
 * mittig im Gehäuse; der Rand ist die halbe Differenz.
 */
export const GERAETE_MM = {
  handy: { name: "Referenzhandy 6,1 Zoll (z. B. iPhone 14/15)", breitePx: 390, hoehePx: 844, breiteMm: 64.6, hoeheMm: 139.8, gehaeuseBreiteMm: 71.5, gehaeuseHoeheMm: 146.7, quelle: "datenblatt" },
  "handy-klein": { name: "Kleines Handy 5,4 Zoll (z. B. iPhone 13 mini)", breitePx: 375, hoehePx: 812, breiteMm: 57.6, hoeheMm: 124.7, gehaeuseBreiteMm: 64.2, gehaeuseHoeheMm: 131.5, quelle: "datenblatt" },
  "handy-gross": { name: "Großes Handy 6,7 Zoll (z. B. iPhone 15 Pro Max)", breitePx: 430, hoehePx: 932, breiteMm: 71.2, hoeheMm: 154.4, gehaeuseBreiteMm: 76.7, gehaeuseHoeheMm: 159.9, quelle: "datenblatt" },
  "pixel-8": { name: "Android 6,2 Zoll (Pixel 8)", breitePx: 412, hoehePx: 915, breiteMm: 64.1, hoeheMm: 142.4, gehaeuseBreiteMm: 70.8, gehaeuseHoeheMm: 150.5, quelle: "datenblatt" },
};

/**
 * Modellwerte mit Quelle (Schlüssel in daten/personas.json unter „quellen“, Belege in EVIDENZ.md).
 * Nur Studien der Stufen A und B liefern Messwerte; alles andere heißt „annahme“ und braucht eine Begründung.
 * Gehäusekoordinaten: u = mm vom Rand der haltenden Hand nach innen, v = mm über der Unterkante.
 */
export const ANNAHMEN = {
  bequemKontur: {
    wert: [[0, 58], [0, 126], [20, 127], [30, 125], [41, 115], [50, 110], [59, 100], [65, 90], [69, 80], [72, 70], [72, 60], [71, 50], [69, 40], [63, 30], [50, 20], [35, 18], [20, 22], [12, 30], [5, 45]],
    quelle: "le2018",
    begruendung: "Bereich, den mindestens ein Viertel der 16 Personen ohne Griffwechsel bequem erreicht (Abb. 6, Mittel der vier Geräte, abgelesen ±5 mm). Die Ecke unten am Halterand liegt außerhalb (Daumenballen).",
  },
  fingerspanneMm: { wert: 189.7, quelle: "bergstrom2014", begruendung: "Mittlere Spanne Daumen–Zeigefinger der 20 Personen; einziges Handmaß, das die Reichweite vorhersagt." },
  griffHoeheMm: { wert: 50, quelle: "bergstrom2014", begruendung: "Beispiel der Autoren für einhändigen Griff am Handy: Zeigefingerlinie trifft den Halterand 50 mm über der Unterkante." },
  griffWinkelGrad: { wert: 110, quelle: "bergstrom2014", begruendung: "Beispiel der Autoren (α = 110°). Dass die Zeigefingerlinie zur Oberkante kippt, ist eine Annahme (Hand kommt von unten)." },
  zeigefingerAbstandMm: { wert: 80, quelle: "bergstrom2014", begruendung: "Beispiel der Autoren für den gestreckten Zeigefinger hinter dem Handy (d = 80 mm)." },
  zielMinMm: { wert: 9.2, quelle: "parhi2006", begruendung: "Kleinste Zielgröße ohne deutlichen Fehleranstieg bei einzelnen Daumen-Taps (9,6 mm bei Folgen)." },
  zonenGewicht: { wert: { bequem: 1, dehnen: 1.5, umgreifen: 3 }, quelle: "annahme", begruendung: "Nur für die Rangfolge im Daumenaufwand; kein Messwert (Eardley 2017 misst keine Kosten für Griffwechsel). Nicht in der Sperre." },
  // KLM (Card, Moran, Newell 1983), für Touch angepasst.
  denkenS: { wert: 1.35, quelle: "card1983", begruendung: "Operator M: sich orientieren und entscheiden; am Handy bestätigt (holleis2007)." },
  zeigenA: { wert: 0.1098, quelle: "bi2013", begruendung: "FFitts-Achsenabschnitt in s (Zeigefinger, 2D-Ziele); für den Daumen nicht eigens gemessen." },
  zeigenB: { wert: 0.1154, quelle: "bi2013", begruendung: "FFitts-Steigung in s je bit (Zeigefinger, 2D-Ziele)." },
  fingerSigmaMm: { wert: 1.5, quelle: "bi2013", begruendung: "Absolute Fingerungenauigkeit σa bei 2D-Zielen." },
  tasteS: { wert: 0.4, quelle: "palin2019", begruendung: "Rechter Daumen allein 30,2 Wörter/min, etwa 0,40 s je Zeichen (37.370 Personen)." },
  warteGrenzeS: { wert: 1, quelle: "nielsen1993", begruendung: "Bis etwa 1 s bleibt der Gedankenfluss erhalten; darüber merkt man das Warten." },
  verschiebungGrenze: { wert: 0.1, quelle: "webvitals", begruendung: "Cumulative Layout Shift bis 0,1 gilt als gut, über 0,25 als schlecht (Leitlinie, Stufe D)." },
  scrollS: { wert: 1, quelle: "annahme", begruendung: "Wischen und neu orientieren je Bildschirmhöhe; kein belegter Wert." },
  zurueckS: { wert: 0.5, quelle: "annahme", begruendung: "Zurück-Geste oder Systemtaste; kein belegter Wert." },
};
const A = (name) => ANNAHMEN[name].wert;

/** Bergstrom-Lehtovirta & Oulasvirta 2014, Gleichung 5: y = a·(x + h)² + s − d·(1 + a_k) − b_k (mm). */
export const BL2014 = { a: -0.013, h: -15.996, ak: -0.257, bk: 64.655 };

/**
 * Fehlerquote einzelner Daumen-Taps nach Zielgröße (Parhi u. a. 2006, Tabelle der diskreten Aufgabe,
 * einhändig, Labor). Im Feld liegen die Quoten höher (Henze u. a. 2011).
 */
export const FEHLER_PARHI2006 = [[3.8, 0.299], [5.8, 0.129], [7.7, 0.05], [9.6, 0.028], [11.5, 0.016]];

/** Erwartete Fehlerquote (0–1) für ein Ziel mit kleinster Kante in mm; außerhalb der Messpunkte der Randwert. */
export function fehlerquote(kanteMm) {
  const t = FEHLER_PARHI2006;
  if (!(kanteMm > 0)) return null;
  if (kanteMm <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) {
    if (kanteMm <= t[i][0]) {
      const [x0, y0] = t[i - 1], [x1, y1] = t[i];
      return Math.round((y0 + ((y1 - y0) * (kanteMm - x0)) / (x1 - x0)) * 1000) / 1000;
    }
  }
  return t[t.length - 1][1];
}

/** Gerät mit mm-je-px und Gehäuserand; akzeptiert Namen aus GERAETE_MM oder ein eigenes Objekt mit breitePx/breiteMm. */
export function geraetMm(geraet = "handy") {
  const g = typeof geraet === "string" ? GERAETE_MM[geraet] : geraet;
  if (!g) throw new Error(`Unbekanntes Gerät „${geraet}“. Möglich: ${Object.keys(GERAETE_MM).join(", ")}`);
  if (!(g.breitePx > 0 && g.breiteMm > 0 && g.hoehePx > 0)) throw new Error("Gerät braucht breitePx, hoehePx und breiteMm.");
  const mmProPx = g.breiteMm / g.breitePx;
  const hoeheMm = g.hoeheMm ?? g.hoehePx * mmProPx;
  const randXMm = g.gehaeuseBreiteMm ? (g.gehaeuseBreiteMm - g.breiteMm) / 2 : 3.5;
  const randYMm = g.gehaeuseHoeheMm ? (g.gehaeuseHoeheMm - hoeheMm) / 2 : 3.5;
  return { ...g, id: typeof geraet === "string" ? geraet : g.id || "eigenes", mmProPx, hoeheMm, randXMm, randYMm };
}

/** Playwright-Kontext für ein Handy aus GERAETE_MM (Touch, Handy-Ansicht). */
export function kontextFuer(geraet = "handy") {
  const g = geraetMm(geraet);
  return { viewport: { width: g.breitePx, height: g.hoehePx }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 };
}

/** Punkt im Bildausschnitt (CSS-px) in Gehäusekoordinaten: u vom Halterand nach innen, v über der Unterkante (mm). */
export function gehaeusePunkt(xPx, yPx, g, hand = "rechts") {
  const xmm = xPx * g.mmProPx;
  return { u: (hand === "links" ? xmm : g.breiteMm - xmm) + g.randXMm, v: g.hoeheMm - yPx * g.mmProPx + g.randYMm };
}

/** Gehäusekoordinaten (mm) zurück in CSS-px. */
function pxAusGehaeuse(u, v, g, hand = "rechts") {
  const xmm = u - g.randXMm;
  return { x: (hand === "links" ? xmm : g.breiteMm - xmm) / g.mmProPx, y: (g.hoeheMm - (v - g.randYMm)) / g.mmProPx };
}

function imVieleck([x, y], punkte) {
  let innen = false;
  for (let i = 0, j = punkte.length - 1; i < punkte.length; j = i++) {
    const [xi, yi] = punkte[i], [xj, yj] = punkte[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) innen = !innen;
  }
  return innen;
}

/**
 * Maximale Daumenreichweite (bergstrom2014) für einen Punkt in Gehäusekoordinaten.
 * Gibt zurück, wie weit der Punkt jenseits der Reichweite liegt (mm, 0 = erreichbar).
 */
export function ueberReichweiteMm(u, v) {
  const t = ((A("griffWinkelGrad") - 90) * Math.PI) / 180;
  const dv = v - A("griffHoeheMm");
  const yh = u * Math.cos(t) + dv * Math.sin(t); // entlang der Zeigefingerlinie ins Gerät
  const xh = -u * Math.sin(t) + dv * Math.cos(t); // entlang des Rands
  const grenze = BL2014.a * (xh + BL2014.h) ** 2 + A("fingerspanneMm") - A("zeigefingerAbstandMm") * (1 + BL2014.ak) - BL2014.bk;
  return Math.max(0, yh - grenze);
}

/** Ruhestellung des Daumens vor dem ersten Tap: Schwerpunkt des bequemen Bereichs (le2018, etwa 25 mm vom Rand, 77 mm hoch). */
export function ruhepunktPx(geraet = "handy", hand = "rechts") {
  const g = geraetMm(geraet);
  const p = pxAusGehaeuse(25, 77, g, hand);
  return { x: Math.min(g.breitePx, Math.max(0, p.x)), y: Math.min(g.hoehePx, Math.max(0, p.y)) };
}

/**
 * Zone eines Punkts (CSS-px im Bildausschnitt):
 * bequem (le2018), dehnen (erreichbar nach bergstrom2014, aber nicht bequem) oder umgreifen (Griff muss sich ändern).
 */
export function daumenZone(xPx, yPx, geraet = "handy", { hand = "rechts" } = {}) {
  const g = geraetMm(geraet);
  const { u, v } = gehaeusePunkt(xPx, yPx, g, hand);
  if (imVieleck([u, v], A("bequemKontur"))) return { zone: "bequem", ueberReichweiteMm: 0 };
  const ueber = ueberReichweiteMm(u, v);
  return { zone: ueber > 0 ? "umgreifen" : "dehnen", ueberReichweiteMm: r1(ueber) };
}

/**
 * Wo ein Daumen ein Ziel trifft: der Punkt im Ziel, der dem Schwerpunkt des bequemen Bereichs am nächsten liegt.
 * Bei großen Zielen (breite Knöpfe, Listenzeilen) tippt man nicht die Mitte, sondern den bequemsten Teil.
 * Zum Rand bleibt eine halbe Mindestgröße Abstand (zielMinMm / 2), damit der Tap sicher trifft. Annahme zum Vorgehen.
 */
export function tapPunkt(box, geraet = "handy", hand = "rechts") {
  const g = geraetMm(geraet);
  const r = ruhepunktPx(g, hand);
  const rand = A("zielMinMm") / 2 / g.mmProPx;
  const achse = (start, laenge, ziel) => {
    const innen = Math.min(laenge / 2, rand);
    return Math.min(start + laenge - innen, Math.max(start + innen, ziel));
  };
  return { x: achse(box.x, box.width, r.x), y: achse(box.y, box.height, r.y) };
}

/** Prüfpunkte für ein teils verdecktes Ziel: zuerst der Wunschpunkt, dann ein Raster von der Mitte nach außen. */
export function ausweichPunkte(box, wunsch, { spalten = 9, zeilen = 5 } = {}) {
  const raster = [];
  for (let i = 0; i < spalten; i++) {
    for (let j = 0; j < zeilen; j++) raster.push({ x: box.x + (box.width * (i + 0.5)) / spalten, y: box.y + (box.height * (j + 0.5)) / zeilen });
  }
  const mitte = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const fern = (p) => Math.hypot(p.x - mitte.x, p.y - mitte.y);
  return [wunsch, ...raster.sort((a, b) => fern(a) - fern(b))];
}

/** Abstand zweier Punkte (CSS-px) in mm auf dem Gerät. */
export const abstandMm = (a, b, geraet = "handy") => Math.hypot(a.x - b.x, a.y - b.y) * geraetMm(geraet).mmProPx;

// ── Protokoll ───────────────────────────────────────────────────────────
// Eine Aktion: { typ: "tap"|"eingabe"|"taste"|"scroll"|"zurueck", x, y, ziel: { name, rolle, w, h },
//                wirkung: "keine"|"aenderung"|"ansicht", zeichen, dy, zeit }
export const TYPEN = ["tap", "eingabe", "taste", "scroll", "zurueck"];

/** Prüft ein Protokoll und gibt verständliche Fehler (statt falscher Zahlen). */
export function protokollPruefen(protokoll) {
  if (!Array.isArray(protokoll)) throw new Error("Protokoll muss eine Liste von Aktionen sein.");
  protokoll.forEach((a, i) => {
    if (!TYPEN.includes(a?.typ)) throw new Error(`Aktion ${i + 1}: unbekannter Typ „${a?.typ}“.`);
    if (a.typ === "tap" && !(Number.isFinite(a.x) && Number.isFinite(a.y))) throw new Error(`Aktion ${i + 1}: Tap ohne Koordinaten.`);
  });
  return protokoll;
}

/**
 * Kennzahlen eines Laufs.
 * @param {object[]} protokoll  Aktionen (siehe oben)
 * @param {object} o
 * @param {string|object} [o.geraet]  Gerät aus GERAETE_MM
 * @param {"rechts"|"links"} [o.hand]
 * @param {number} [o.sigmaMm]  Fingerungenauigkeit für FFitts (bi2013)
 */
export function kennzahlen(protokoll, { geraet = "handy", hand = "rechts", sigmaMm = A("fingerSigmaMm") } = {}) {
  protokollPruefen(protokoll);
  const g = geraetMm(geraet);
  let vorher = ruhepunktPx(g, hand);
  let wegMm = 0, aufwand = 0, fehlerErwartet = 0, warteMs = 0, warteMaxMs = 0, verschiebung = 0, sackgassen = 0, scrollPx = 0, zeichen = 0, felder = 0, tasten = 0, fehltaps = 0, zurueck = 0, ansichten = 0;
  const zonen = { bequem: 0, dehnen: 0, umgreifen: 0 };
  const taps = [];
  let klm = A("denkenS"); // Orientierung am Anfang
  let neuOrientieren = false;
  for (const a of protokoll) {
    if (neuOrientieren && a.typ !== "taste") klm += A("denkenS");
    neuOrientieren = false;
    if (a.typ === "tap") {
      const d = abstandMm(vorher, a, g);
      const { zone, ueberReichweiteMm: ueber } = daumenZone(a.x, a.y, g, { hand });
      zonen[zone]++;
      wegMm += d;
      aufwand += d * A("zonenGewicht")[zone];
      const kantePx = Math.max(1, Math.min(a.ziel?.w || 44, a.ziel?.h || 44));
      klm += zeigezeit(d / g.mmProPx, kantePx, { eingabe: "daumen", sigmaMm, a: A("zeigenA"), b: A("zeigenB"), mmProPx: g.mmProPx });
      const kanteMm = a.ziel?.w && a.ziel?.h ? r1(Math.min(a.ziel.w, a.ziel.h) * g.mmProPx) : null;
      const quote = kanteMm == null ? null : fehlerquote(kanteMm);
      if (quote != null) fehlerErwartet += quote;
      taps.push({ nr: taps.length + 1, x: Math.round(a.x), y: Math.round(a.y), zone, ueberReichweiteMm: ueber, wegMm: r1(d), kanteMm, fehlerquote: quote, name: a.ziel?.name || "", wirkung: a.wirkung || null });
      if (a.wirkung === "keine") fehltaps++;
      vorher = { x: a.x, y: a.y };
    } else if (a.typ === "eingabe") {
      const n = String(a.text ?? "").length || Number(a.zeichen) || 0;
      zeichen += n; felder++;
      klm += n * A("tasteS");
    } else if (a.typ === "taste") {
      tasten++; zeichen += 1;
      klm += A("tasteS");
    } else if (a.typ === "scroll") {
      scrollPx += Math.abs(Number(a.dy) || 0);
      klm += (Math.abs(Number(a.dy) || 0) / g.hoehePx) * A("scrollS");
    } else if (a.typ === "zurueck") {
      zurueck++;
      klm += A("zurueckS");
    }
    if (Number.isFinite(a.wartezeitMs)) { warteMs += a.wartezeitMs; warteMaxMs = Math.max(warteMaxMs, a.wartezeitMs); }
    if (Number.isFinite(a.verschiebung)) verschiebung += a.verschiebung;
    if (a.sackgasse) sackgassen++;
    if (a.typ === "tap") Object.assign(taps[taps.length - 1], { wartezeitMs: a.wartezeitMs ?? null, verschiebung: a.verschiebung ?? null, sackgasse: Boolean(a.sackgasse) });
    if (a.wirkung === "ansicht") ansichten++;
    if (a.wirkung === "ansicht" || a.wirkung === "keine" || a.typ === "zurueck") neuOrientieren = true;
  }
  return {
    geraet: g.id, hand, mmProPx: g.mmProPx,
    taps: taps.length,
    daumenwegMm: r1(wegMm),
    daumenaufwand: r1(aufwand),
    zonen,
    umgreifen: zonen.umgreifen,
    scrollBildschirme: r2(scrollPx / g.hoehePx),
    eingabeZeichen: zeichen,
    eingabeFelder: felder,
    tasten,
    fehltaps,
    erwarteteFehltaps: r2(fehlerErwartet),
    zurueck,
    ansichten,
    klmSekunden: r1(klm),
    wartezeitS: r1(warteMs / 1000),
    wartezeitMaxS: r1(warteMaxMs / 1000),
    layoutVerschiebung: Math.round(verschiebung * 1000) / 1000,
    sackgassen,
    tapListe: taps,
  };
}

/** Kennzahlen, die die Sperre vergleicht, mit absoluter Toleranz (Rauschen der Messung). */
export const SPERR_KENNZAHLEN = {
  taps: 0, daumenwegMm: 5, umgreifen: 0, fehltaps: 0, zurueck: 0, scrollBildschirme: 0.2, eingabeZeichen: 0, klmSekunden: 0.3,
  sackgassen: 0,
};
// Wartezeit und Layout-Verschiebung hängen am Timing der Testmaschine (gemessen schwankte dieselbe Aufgabe
// zwischen 0 und 0,11); sie stehen im Bericht und erzeugen Befunde, sind aber nicht in der Sperre.

/** Wirkungsgrad: ideal ÷ tatsächlich (1 = so gut wie der Idealweg; über 1 heißt: Idealweg veraltet). */
export function wirkungsgrad(ideal, ist) {
  const q = (i, t) => (t > 0 ? r2(i / t) : i > 0 ? null : 1);
  return { taps: q(ideal.taps, ist.taps), daumenweg: q(ideal.daumenwegMm, ist.daumenwegMm), zeit: q(ideal.klmSekunden, ist.klmSekunden) };
}

/**
 * Sperre: Welche Kennzahlen sind gegenüber der Baseline schlechter geworden?
 * baseline/aktuell: { [aufgabeId]: kennzahlen }. Neue Aufgaben ohne Baseline werden nur gemeldet.
 */
export function sperrePruefen(baseline = {}, aktuell = {}, { relativ = 0.05 } = {}) {
  const schlechter = [], besser = [], neu = [];
  for (const [id, k] of Object.entries(aktuell)) {
    const b = baseline[id];
    if (!b) { neu.push(id); continue; }
    for (const [name, abs] of Object.entries(SPERR_KENNZAHLEN)) {
      if (!Number.isFinite(b[name]) || !Number.isFinite(k[name])) continue;
      const grenze = b[name] * (1 + relativ) + abs;
      if (k[name] > grenze) schlechter.push({ aufgabe: id, kennzahl: name, vorher: b[name], nachher: k[name] });
      else if (k[name] < b[name] - abs && k[name] < b[name] * (1 - relativ)) besser.push({ aufgabe: id, kennzahl: name, vorher: b[name], nachher: k[name] });
    }
  }
  return { ok: schlechter.length === 0, schlechter, besser, neu };
}

/** Baseline aus Ergebnissen: nur die gesperrten Kennzahlen, damit die Datei klein und lesbar bleibt. */
export function baselineAus(ergebnisse) {
  return Object.fromEntries(ergebnisse.map((e) => [e.aufgabe.id, Object.fromEntries(Object.keys(SPERR_KENNZAHLEN).map((k) => [k, e.ist[k]]))]));
}

// ── Aufgaben ────────────────────────────────────────────────────────────
export const HAEUFIGKEIT = { taeglich: 3, woechentlich: 2, selten: 1 };

/** Aufgabe aus dem Katalog prüfen: Nutzerziel ohne Weg, Erfolgskriterium, Wichtigkeit. */
export function aufgabeNormalisieren(a) {
  const fehlt = ["id", "ziel", "erfolg"].filter((k) => !String(a?.[k] ?? "").trim());
  if (fehlt.length) throw new Error(`Aufgabe ${a?.id || "?"}: es fehlt ${fehlt.join(", ")}.`);
  if (!/^[a-z0-9-]+$/.test(a.id)) throw new Error(`Aufgabe „${a.id}“: id nur aus a–z, 0–9 und Bindestrich.`);
  const haeufigkeit = a.haeufigkeit || "woechentlich";
  if (!HAEUFIGKEIT[haeufigkeit]) throw new Error(`Aufgabe ${a.id}: Häufigkeit „${haeufigkeit}“ unbekannt (${Object.keys(HAEUFIGKEIT).join(", ")}).`);
  return { id: a.id, ziel: String(a.ziel).trim(), erfolg: String(a.erfolg).trim(), haeufigkeit, kritisch: Boolean(a.kritisch), bereich: a.bereich || null };
}

/** Wichtigkeit einer Aufgabe (für die Rangfolge der Befunde): Häufigkeit × (kritisch ? 2 : 1). */
export const wichtigkeit = (a) => HAEUFIGKEIT[a.haeufigkeit || "woechentlich"] * (a.kritisch ? 2 : 1);

/**
 * Befunde aus den Kennzahlen eines Laufs (● gemessen oder ◐ Modell), je mit konkreter Stelle.
 */
export function befundeAus(ist, { ideal = null } = {}) {
  const b = [];
  for (const t of ist.tapListe || []) {
    if (t.zone === "umgreifen") b.push({ art: "umgreifen", ebene: "◐", stelle: t.name || `Tap ${t.nr}`, text: `Tap ${t.nr}${t.name ? ` („${t.name}“)` : ""} liegt ${zahl(t.ueberReichweiteMm)} mm jenseits der Daumenreichweite (bergstrom2014): einhändig muss man den Griff ändern.`, vorschlag: "Aktion in den bequemen Bereich (Mitte, etwa zwischen 20 und 125 mm über der Unterkante) legen oder per Geste erreichbar machen." });
    if (t.kanteMm != null && t.kanteMm < A("zielMinMm")) {
      const quote = t.fehlerquote != null ? `, erwartete Fehlerquote etwa ${zahl(Math.round(t.fehlerquote * 1000) / 10)} % (parhi2006, Labor; im Alltag höher)` : "";
      b.push({ art: "ziel-klein", ebene: "●", stelle: t.name || `Tap ${t.nr}`, text: `Tap ${t.nr}${t.name ? ` („${t.name}“)` : ""} trifft ein Ziel mit ${zahl(t.kanteMm)} mm wirksamer Trefffläche (Untergrenze ${zahl(A("zielMinMm"))} mm${quote}).`, vorschlag: `Trefffläche auf mindestens ${Math.ceil(A("zielMinMm") / (ist.mmProPx || geraetMm("handy").mmProPx))} CSS-px vergrößern (Abstand oder unsichtbare Fläche reichen).` });
    }
    if (t.wartezeitMs > A("warteGrenzeS") * 1000) b.push({ art: "warten", ebene: "●", stelle: t.name || `Tap ${t.nr}`, text: `Nach Tap ${t.nr}${t.name ? ` („${t.name}“)` : ""} dauert es ${zahl(r1(t.wartezeitMs / 1000))} s, bis die Ansicht ruht (über ${zahl(A("warteGrenzeS"))} s merkt man das Warten, nielsen1993; gemessen auf der Testmaschine).`, vorschlag: "Sofort sichtbar reagieren (optimistisch anzeigen) und Laden oder lange Animationen kürzen." });
    if (t.sackgasse) b.push({ art: "sackgasse", ebene: "○", stelle: t.name || `Tap ${t.nr}`, text: `Nach Tap ${t.nr}${t.name ? ` („${t.name}“)` : ""} zeigt die neue Ansicht keinen sichtbaren Ausweg (kein Zurück, Schließen oder Abbrechen, keine Navigation), und die Zurück-Geste ändert den Verlauf nicht.`, vorschlag: "Schließen oder Abbrechen sichtbar anbieten und die Ansicht in den Verlauf eintragen, damit die Zurück-Geste sie schließt." });
    if (t.wirkung === "keine") b.push({ art: "fehltap", ebene: "●", stelle: t.name || `Tap ${t.nr}`, text: `Tap ${t.nr}${t.name ? ` auf „${t.name}“` : ""} hatte keine sichtbare Wirkung.`, vorschlag: "Sofortige Rückmeldung zeigen oder das Element nicht wie ein Bedienelement aussehen lassen." });
  }
  if (ist.layoutVerschiebung > A("verschiebungGrenze")) b.push({ art: "springt", ebene: "●", stelle: "Ansicht", text: `Das Layout springt während der Aufgabe ohne eigenes Zutun (Summe ${zahl(ist.layoutVerschiebung)}; gut bis ${zahl(A("verschiebungGrenze"))}, webvitals). Man tippt dann leicht daneben.`, vorschlag: "Platz für spät geladene Inhalte vorab reservieren (feste Höhen, Platzhalter) und nichts über bestehenden Inhalten einschieben." });
  if (ist.scrollBildschirme >= 1) b.push({ art: "scrollen", ebene: "●", stelle: "Ansicht", text: `Für die Aufgabe muss man ${String(ist.scrollBildschirme).replace(".", ",")} Bildschirmhöhen wischen.`, vorschlag: "Das Ziel weiter nach oben holen oder eine Abkürzung anbieten." });
  if (ist.zurueck > 0) b.push({ art: "rueckschritt", ebene: "●", stelle: "Ablauf", text: `${ist.zurueck}× zurück nötig.`, vorschlag: "Den Weg so bauen, dass man nicht zurückmuss (Abschluss führt zum Ausgangspunkt)." });
  if (ideal) {
    const w = wirkungsgrad(ideal, ist);
    if (w.taps != null && w.taps < 0.75) b.push({ art: "umweg", ebene: "●", stelle: "Ablauf", text: `${ist.taps} Taps statt ${ideal.taps} auf dem Idealweg.`, vorschlag: "Die Schritte prüfen, die über den Idealweg hinausgehen." });
    if (w.taps != null && w.taps > 1) b.push({ art: "idealweg-veraltet", ebene: "●", stelle: "Katalog", text: `Lauf braucht weniger Taps (${ist.taps}) als der Idealweg (${ideal.taps}).`, vorschlag: "Idealweg im Aufgabenkatalog aktualisieren." });
  }
  return b;
}

// ── Bericht ─────────────────────────────────────────────────────────────

/** Markdown-Bericht: eine Zeile je Aufgabe, danach Befunde und Annahmen. ergebnisse: [{ aufgabe, ist, ideal?, sperre? }] */
export function berichtMd(ergebnisse, { titel = "Bedienbarkeit", geraet = "handy", sperre = null } = {}) {
  const g = geraetMm(geraet);
  const z = [`# ${titel}`, "", `Gerät: ${g.name} (${g.breitePx} × ${g.hoehePx} px, ${zahl(g.breiteMm)} × ${zahl(r1(g.hoeheMm))} mm), einhändig.`,
    "Ebenen: ● gemessen · ◐ Modell (Daumenzonen, KLM-Zeit) · ○ Hinweis. Keine Gesamtnote.", "",
    "| Aufgabe | Taps | Daumenweg | Umgreifen | Scrollen | Zeichen | Fehltaps | Zurück | Zeit (KLM) ◐ | Warten ● | Springt ● | Sackgassen ○ | Wirkungsgrad Taps |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|"];
  for (const e of ergebnisse) {
    const k = e.ist; const w = e.ideal ? wirkungsgrad(e.ideal, k) : null;
    z.push(`| ${e.aufgabe.id} | ${k.taps} | ${zahl(k.daumenwegMm)} mm | ${k.umgreifen} | ${zahl(k.scrollBildschirme)} | ${k.eingabeZeichen} | ${k.fehltaps} | ${k.zurueck} | ${zahl(k.klmSekunden)} s | ${k.wartezeitS == null ? "–" : `${zahl(k.wartezeitS)} s`} | ${k.layoutVerschiebung == null ? "–" : zahl(k.layoutVerschiebung)} | ${k.sackgassen ?? "–"} | ${w?.taps == null ? "–" : zahl(w.taps)} |`);
  }
  const befunde = ergebnisse.flatMap((e) => befundeAus(e.ist, { ideal: e.ideal }).map((b) => ({ ...b, aufgabe: e.aufgabe.id, gewicht: wichtigkeit(e.aufgabe) })))
    .sort((a, b) => b.gewicht - a.gewicht);
  z.push("", "## Befunde", "");
  if (!befunde.length) z.push("Keine.");
  for (const b of befunde) z.push(`- ${b.ebene} **${b.aufgabe}** · ${b.art} · ${b.stelle}: ${b.text} → ${b.vorschlag}`);
  if (sperre) {
    z.push("", "## Sperre", "", sperre.ok ? "Keine Kennzahl schlechter als die Baseline." : "Schlechter als die Baseline:");
    for (const s of sperre.schlechter) z.push(`- ${s.aufgabe}: ${s.kennzahl} ${zahl(s.vorher)} → ${zahl(s.nachher)}`);
    for (const s of sperre.besser) z.push(`- besser: ${s.aufgabe}: ${s.kennzahl} ${zahl(s.vorher)} → ${zahl(s.nachher)}`);
    if (sperre.neu.length) z.push(`- ohne Baseline: ${sperre.neu.join(", ")}`);
  }
  z.push("", "## Modellwerte (◐) und Quellen", "", "Belege und Evidenzstufen: EVIDENZ.md. „annahme“ heißt: kein belegter Wert.", "");
  for (const [k, v] of Object.entries(ANNAHMEN)) {
    const wert = Array.isArray(v.wert) ? `Kontur mit ${v.wert.length} Punkten` : typeof v.wert === "object" ? JSON.stringify(v.wert) : zahl(v.wert);
    z.push(`- ${k}: ${wert} (${v.quelle}) – ${v.begruendung}`);
  }
  return z.join("\n");
}

/** Daumenkarte als SVG: Zonen des Geräts, Tap-Punkte nummeriert, Weg als Linie. Maßstab 3 px je mm. */
export function daumenkarteSvg(ist, { geraet = "handy", hand = "rechts", titel = "" } = {}) {
  const g = geraetMm(geraet);
  const s = 3, b = Math.round(g.breiteMm * s), h = Math.round(g.hoeheMm * s), zelle = 3; // mm
  const farbe = { bequem: "#cfe8cf", dehnen: "#f4e3b5", umgreifen: "#f2c4c0" };
  const teile = [];
  for (let ymm = 0; ymm < g.hoeheMm; ymm += zelle) {
    for (let xmm = 0; xmm < g.breiteMm; xmm += zelle) {
      const { zone } = daumenZone((xmm + zelle / 2) / g.mmProPx, (ymm + zelle / 2) / g.mmProPx, g, { hand });
      teile.push(`<rect x="${xmm * s}" y="${ymm * s}" width="${zelle * s}" height="${zelle * s}" fill="${farbe[zone]}"/>`);
    }
  }
  const pkt = (t) => ({ x: r1(t.x * g.mmProPx * s), y: r1(t.y * g.mmProPx * s) });
  const ruhe = pkt(ruhepunktPx(g, hand));
  const taps = (ist.tapListe || []).map((t) => ({ ...t, ...pkt(t) }));
  const linie = [ruhe, ...taps].map((p) => `${p.x},${p.y}`).join(" ");
  const esc = (t) => String(t).replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]);
  return [`<svg xmlns="http://www.w3.org/2000/svg" width="${b}" height="${h + 38}" viewBox="0 0 ${b} ${h + 38}" font-family="sans-serif" font-size="11">`,
    `<title>${esc(titel || "Daumenkarte")}</title>`, `<g>${teile.join("")}</g>`,
    `<rect x="0.5" y="0.5" width="${b - 1}" height="${h - 1}" fill="none" stroke="#555"/>`,
    `<polyline points="${linie}" fill="none" stroke="#333" stroke-width="1.5" stroke-dasharray="4 3"/>`,
    `<circle cx="${ruhe.x}" cy="${ruhe.y}" r="4" fill="#fff" stroke="#333"/>`,
    ...taps.map((t) => `<g><circle cx="${t.x}" cy="${t.y}" r="9" fill="${t.wirkung === "keine" ? "#b3261e" : "#1d3557"}"/><text x="${t.x}" y="${t.y + 4}" fill="#fff" text-anchor="middle">${t.nr}</text><title>${esc(`${t.nr}: ${t.name} (${t.zone}, ${t.wegMm} mm)`)}</title></g>`),
    ...(titel ? [`<text x="4" y="${h + 15}" fill="#333">${esc(titel)}</text>`] : []),
    `<text x="4" y="${h + (titel ? 31 : 15)}" fill="#333">${esc(`${ist.taps} Taps · ${zahl(ist.daumenwegMm)} mm · ${ist.umgreifen}× umgreifen`)}</text>`,
    "</svg>"].join("");
}
