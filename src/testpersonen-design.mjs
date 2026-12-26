// LeifUI Live-Tester – Designprüfung nach Forschungsstand (reine Logik, ohne Browser).
//
// Was gute Design-Prüfwerkzeuge können, nachgebaut mit offenen Verfahren:
// - Aufmerksamkeit und Blickverlauf wie Heatmap-Werkzeuge: Zentrum-Umfeld-Kontrast über drei Größen
//   und drei Farbkanäle, Blickpunkte mit Rückkehr-Hemmung (Itti, Koch & Niebur 1998).
// - Unordnung (Subband-Entropie, Rosenholtz, Li & Nakano 2007; vereinfacht mit Haar-Wavelets).
// - Layout wie Aalto Interface Metrics: Balance (Ngo, Teo & Byrne 2003), Symmetrie und Zahl der
//   Fluchtlinien (Miniukovich & De Angeli 2015: weniger Fluchtlinien = ordentlicher).
// - Konkrete Korrekturen wie ein Design-Linter: welcher Wert, welches Element, welcher Zielwert.
// - Sicherheit je Befundart wie Baymard UX-Ray: Messbares ist sicher, Geschmack unsicher.
// Grenzwerte ohne Quelle sind Annahmen und in KONZEPT.md als solche aufgeführt.

const runden = (x, n = 2) => Math.round(x * 10 ** n) / 10 ** n;

// ── Farbe ────────────────────────────────────────────────────────────────
/** sRGB-Hex → CIE-Lab (D65). */
export function hexZuLab(hex) {
  const n = parseInt(hex.slice(1), 16), lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const [r, g, b] = [lin((n >> 16) & 255), lin((n >> 8) & 255), lin(n & 255)];
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, y = 0.2126 * r + 0.7152 * g + 0.0722 * b, z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
  return { L: 116 * f(y) - 16, a: 500 * (f(x) - f(y)), b: 200 * (f(y) - f(z)) };
}
const deltaE = (p, q) => Math.hypot(p.L - q.L, p.a - q.a, p.b - q.b);

/**
 * Bunte Farben einer Seite: nach Fläche gewichtet, ähnliche (ΔE < 15) zusammengefasst, Grautöne
 * (Chroma < 20) und Kleinstflächen (unter 0,3 % der Gesamtfläche) ausgelassen.
 * Jede Gruppe kennt ihre zusammengefassten Einzelfarben (für Korrekturvorschläge).
 */
export function bunteFarben(farben, gesamt) {
  const summe = gesamt || farben.reduce((s, f) => s + f.flaeche, 0) || 1;
  const gruppen = [];
  for (const f of farben.toSorted((x, y) => y.flaeche - x.flaeche)) {
    const l = hexZuLab(f.farbe);
    if (Math.hypot(l.a, l.b) < 20) continue;
    const g = gruppen.find((x) => deltaE(x.lab, l) < 15);
    if (g) { g.flaeche += f.flaeche; g.mitglieder.push(f.farbe); } else gruppen.push({ farbe: f.farbe, lab: l, flaeche: f.flaeche, mitglieder: [f.farbe] });
  }
  return gruppen.filter((g) => g.flaeche / summe >= 0.003).map(({ farbe, flaeche, mitglieder }) => ({ farbe, anteil: runden((100 * flaeche) / summe, 1), mitglieder }));
}

// ── Aufmerksamkeit ───────────────────────────────────────────────────────
/** RGBA → Helligkeit und Gegenfarbkanäle (rot-grün, blau-gelb), wie in Saliency-Modellen üblich. */
function kanaele(px) {
  const n = px.length / 4, L = new Float32Array(n), rg = new Float32Array(n), by = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];
    L[i] = 0.299 * r + 0.587 * g + 0.114 * b; rg[i] = r - g; by[i] = (r + g) / 2 - b;
  }
  return { L, rg, by };
}
/** Mittelwertfilter mit Radius r über ein Integralbild. */
function weichzeichnen(src, w, h, r) {
  const W = w + 1, I = new Float64Array(W * (h + 1)), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) I[(y + 1) * W + x + 1] = src[y * w + x] + I[y * W + x + 1] + I[(y + 1) * W + x] - I[y * W + x];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    out[y * w + x] = (I[y1 * W + x1] - I[y0 * W + x1] - I[y1 * W + x0] + I[y0 * W + x0]) / ((x1 - x0) * (y1 - y0));
  }
  return out;
}

/**
 * Aufmerksamkeitskarte eines Bildschirmfotos (verkleinert, z. B. 200 px breit): Zentrum-Umfeld-Unterschiede
 * in Helligkeit und Farbe über drei Größen (Itti u. a. 1998), dazu eine leichte Bevorzugung des oberen
 * Bereichs (Annahme: Blicke beginnen oben, Nielsen-F-Muster und Blickdaten auf Webseiten).
 * Ergebnis: Werte 0–1 je Pixel.
 */
export function aufmerksamkeitsKarte(px, breite, hoehe) {
  const k = kanaele(px), n = breite * hoehe, karte = new Float32Array(n);
  for (const [klein, gross] of [[0.005, 0.04], [0.01, 0.08], [0.02, 0.16]]) {
    const rk = Math.max(1, Math.round(breite * klein)), rg = Math.max(rk + 1, Math.round(breite * gross));
    for (const [kanal, gewicht] of [[k.L, 1], [k.rg, 0.5], [k.by, 0.5]]) {
      const a = weichzeichnen(kanal, breite, hoehe, rk), b = weichzeichnen(kanal, breite, hoehe, rg);
      for (let i = 0; i < n; i++) karte[i] += gewicht * Math.abs(a[i] - b[i]);
    }
  }
  let max = 0;
  // Ränder dämpfen: dort entstehen beim Weichzeichnen Scheinkontraste.
  const rand = Math.max(2, Math.round(breite * 0.025));
  for (let i = 0; i < n; i++) {
    const x = i % breite, y = Math.floor(i / breite);
    const d = Math.min(x, breite - 1 - x, y, hoehe - 1 - y);
    karte[i] *= (0.75 + 0.25 * (1 - y / hoehe)) * Math.min(1, d / rand);
    if (karte[i] > max) max = karte[i];
  }
  if (max > 0) for (let i = 0; i < n; i++) karte[i] /= max;
  return { karte, breite, hoehe };
}

/** Wahrscheinliche erste Blickpunkte: jeweils das Maximum, danach wird die Umgebung gehemmt (Rückkehr-Hemmung). */
export function blickverlauf({ karte, breite, hoehe }, anzahl = 5) {
  const k = Float32Array.from(karte), r = Math.max(2, Math.round(breite * 0.09)), punkte = [];
  for (let n = 0; n < anzahl; n++) {
    let max = 0, idx = -1;
    for (let i = 0; i < k.length; i++) if (k[i] > max) { max = k[i]; idx = i; }
    if (idx < 0 || max < 0.08) break;
    const px = idx % breite, py = Math.floor(idx / breite);
    punkte.push({ x: runden(px / breite, 3), y: runden(py / hoehe, 3), staerke: runden(max) });
    for (let y = Math.max(0, py - r); y < Math.min(hoehe, py + r + 1); y++) for (let x = Math.max(0, px - r); x < Math.min(breite, px + r + 1); x++) if ((x - px) ** 2 + (y - py) ** 2 <= r * r) k[y * breite + x] = 0;
  }
  return punkte;
}

/**
 * Ordnet Blickpunkte den Elementen zu: das kleinste Element, das den Punkt enthält (sonst das nächste
 * im Umkreis von 6 % der Breite). Koordinaten der Boxen in CSS-Pixeln des Bildschirms.
 */
export function blickZiele(punkte, boxen, vw, vh, anzahl = 5) {
  // Mehrere Blickpunkte auf demselben Element (oder ohne Element dicht beieinander) zählen als ein Blick.
  const gesehen = [], aus = [];
  for (const z of roheZiele(punkte, boxen, vw, vh)) {
    const doppelt = gesehen.some((g) => (z.box && g.box === z.box) || (!z.box && !g.box && Math.hypot(g.x - z.x, g.y - z.y) < vw * 0.2));
    gesehen.push(z);
    if (!doppelt) aus.push({ nr: aus.length + 1, x: z.x, y: z.y, text: z.text, interaktiv: z.interaktiv });
    if (aus.length >= anzahl) break;
  }
  return aus;
}
function roheZiele(punkte, boxen, vw, vh) {
  return punkte.map((p, i) => {
    const x = p.x * vw, y = p.y * vh;
    const drin = boxen.filter((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h).sort((a, b) => a.w * a.h - b.w * b.h);
    const naechstes = drin[0] || boxen.map((b) => ({ b, d: Math.hypot(Math.max(b.x - x, 0, x - b.x - b.w), Math.max(b.y - y, 0, y - b.y - b.h)) })).filter((z) => z.d < vw * 0.06).sort((a, b) => a.d - b.d)[0]?.b;
    return { nr: i + 1, x: Math.round(x), y: Math.round(y), box: naechstes || null, text: naechstes?.text || (naechstes?.bild ? "Bild" : naechstes?.interaktiv ? "Bedienelement ohne Text" : naechstes ? "Element ohne Text" : "Fläche ohne Element (Hintergrund)"), interaktiv: Boolean(naechstes?.interaktiv) };
  });
}

// ── Unordnung ────────────────────────────────────────────────────────────
/**
 * Subband-Entropie (Rosenholtz u. a. 2007), vereinfacht: drei Stufen Haar-Wavelet auf der Helligkeit,
 * Entropie (Bit) der Detailbänder gemittelt. Leere Flächen ≈ 0, unruhige Seiten deutlich höher.
 */
export function subbandEntropie(px, breite, hoehe) {
  let w = breite - (breite % 8), h = hoehe - (hoehe % 8);
  if (w < 16 || h < 16) return 0;
  let L = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * breite + x) * 4; L[y * w + x] = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]; }
  const entropie = (werte) => {
    const bins = new Float64Array(64);
    for (const v of werte) bins[Math.min(63, Math.max(0, Math.floor((v + 128) / 4)))]++;
    let e = 0; for (const c of bins) if (c) { const p = c / werte.length; e -= p * Math.log2(p); }
    return e;
  };
  const baender = [];
  for (let stufe = 0; stufe < 3; stufe++) {
    const w2 = w / 2, h2 = h / 2, LL = new Float32Array(w2 * h2), LH = new Float32Array(w2 * h2), HL = new Float32Array(w2 * h2), HH = new Float32Array(w2 * h2);
    for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) {
      const a = L[2 * y * w + 2 * x], b = L[2 * y * w + 2 * x + 1], c = L[(2 * y + 1) * w + 2 * x], d = L[(2 * y + 1) * w + 2 * x + 1], i = y * w2 + x;
      LL[i] = (a + b + c + d) / 4; LH[i] = (a - b + c - d) / 2; HL[i] = (a + b - c - d) / 2; HH[i] = (a - b - c + d) / 2;
    }
    baender.push(entropie(LH), entropie(HL), entropie(HH));
    L = LL; w = w2; h = h2;
  }
  return runden(baender.reduce((s, x) => s + x, 0) / baender.length);
}

/**
 * Subband-Entropie nur für den Hintergrund: Vordergrund-Boxen werden mit der häufigsten Hintergrundfarbe
 * übermalt, damit Inhaltstexte und Karten nicht als Hintergrund-Unruhe gezählt werden.
 */
export function hintergrundEntropie(px, breite, hoehe, boxen = [], vw = 0, vh = 0) {
  const kopie = Uint8Array.from(px);
  const zaehl = new Map();
  for (let i = 0; i < kopie.length; i += 4) {
    const k = ((kopie[i] >> 3) << 10) | ((kopie[i + 1] >> 3) << 5) | (kopie[i + 2] >> 3);
    zaehl.set(k, (zaehl.get(k) || 0) + 1);
  }
  const top = [...zaehl].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  const rRef = ((top >> 10) & 31) * 8 + 4, gRef = ((top >> 5) & 31) * 8 + 4, bRef = (top & 31) * 8 + 4;
  if (vw > 0 && vh > 0 && boxen.length) {
    const sx = breite / vw, sy = hoehe / vh;
    for (const b of boxen) {
      if (!(b.w > 4 && b.h > 4 && b.w * b.h < vw * vh * 0.6)) continue;
      const x0 = Math.max(0, Math.floor(b.x * sx) - 1), x1 = Math.min(breite, Math.ceil((b.x + b.w) * sx) + 1);
      const y0 = Math.max(0, Math.floor(b.y * sy) - 1), y1 = Math.min(hoehe, Math.ceil((b.y + b.h) * sy) + 1);
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const i = (y * breite + x) * 4;
        kopie[i] = rRef; kopie[i + 1] = gRef; kopie[i + 2] = bRef;
      }
    }
  }
  return subbandEntropie(kopie, breite, hoehe);
}

/** Geräteabhängiger Weißraum-Korridor (Chaparro 2004, Reinecke 2013/2014, Miniukovich 2014/2015). */
export function weissraumKorridor(vw = 390) {
  if (vw < 600) return { min: 0.28, idealMin: 0.3, idealMax: 0.45, geraet: "Handy" };
  if (vw < 1024) return { min: 0.32, idealMin: 0.35, idealMax: 0.5, geraet: "Tablet" };
  return { min: 0.35, idealMin: 0.35, idealMax: 0.55, geraet: "Desktop" };
}

// ── Layout ───────────────────────────────────────────────────────────────
/**
 * Layoutmaße des ersten Bildschirms aus den Element-Boxen:
 * - fluchtlinien: verschiedene linke Kanten (auf 4 px gerundet); weniger heißt ordentlicher (AIM, Grid Quality).
 * - balance: 0–1, Gleichgewicht der Flächen links/rechts und oben/unten (Ngo u. a. 2003).
 * - symmetrie: 0–1, Anteil der Elemente mit gespiegeltem Gegenstück zur Mittelachse.
 */
export function layoutMetriken(boxen, vw, vh) {
  const b = boxen.filter((x) => x.w > 4 && x.h > 4 && x.y < vh && x.y + x.h > 0 && x.x < vw && x.x + x.w > 0 && x.w < vw * 0.95);
  // Nur Zeilenanfänge zählen: Elemente, links neben denen in derselben Zeile kein anderes steht (Menüpunkte nebeneinander sind keine eigenen Fluchtlinien).
  const zeilenanfang = b.filter((x) => !b.some((y) => y !== x && y.x + y.w <= x.x + 2 && Math.min(y.y + y.h, x.y + x.h) - Math.max(y.y, x.y) > Math.min(x.h, y.h) * 0.5));
  const fluchtlinien = new Set(zeilenanfang.map((x) => Math.round(x.x / 4) * 4)).size;
  let wl = 0, wr = 0, wo = 0, wu = 0;
  const cx = vw / 2, cy = vh / 2;
  for (const x of b) {
    const a = x.w * x.h, mx = x.x + x.w / 2, my = x.y + x.h / 2;
    if (mx < cx) wl += a * (cx - mx); else wr += a * (mx - cx);
    if (my < cy) wo += a * (cy - my); else wu += a * (my - cy);
  }
  const anteil = (p, q) => Math.abs(p - q) / Math.max(p, q, 1);
  const balance = runden(1 - (anteil(wl, wr) + anteil(wo, wu)) / 2);
  const gespiegelt = b.filter((x) => { const m = vw - (x.x + x.w / 2); return Math.abs(m - (x.x + x.w / 2)) < 8 || b.some((y) => y !== x && Math.abs(y.x + y.w / 2 - m) < 8 && Math.abs(y.y - x.y) < 8 && Math.abs(y.w - x.w) < x.w * 0.2 + 4); }).length;
  return { elemente: b.length, fluchtlinien, balance, symmetrie: b.length ? runden(gespiegelt / b.length) : 1 };
}

// ── Korrekturen wie ein Design-Linter ────────────────────────────────────
export const SKALA_SCHRIFT = [12, 14, 16, 18, 20, 24, 30, 36, 48, 60, 72];
const naechster = (wert, liste) => liste.reduce((a, b) => (Math.abs(b - wert) < Math.abs(a - wert) ? b : a));
const stilTeile = (stil) => Object.fromEntries(stil.split(" ").map((t) => { const m = t.match(/^(bg|[a-z])(.*)$/); return [m[1], m[2]]; }));
const STIL_NAME = { r: "Ecken", h: "Höhe", f: "Schrift", w: "Stärke", bg: "Füllung", b: "Rahmen" };

/**
 * Konkrete Änderungen aus der Gestaltungsmessung: was genau an welcher Stelle auf welchen Wert soll.
 * Liefert [{ art, titel, aenderungen: [{ wo, von, nach, box? }] }]; leer, wenn alles einheitlich ist.
 */
export function korrekturen(g, { grenzen = { knopfStile: 4, bunteFarben: 5, schriftgroessen: 7 } } = {}) {
  if (!g) return [];
  const aus = [];
  // Knöpfe: Abweichler auf den häufigsten Stil ihrer Art (gefüllt bzw. ohne Füllung) bringen.
  const knoepfe = g.knoepfe || [];
  if (new Set(knoepfe.map((k) => k.stil)).size > grenzen.knopfStile) {
    const aenderungen = [];
    for (const gefuellt of [true, false]) {
      const gruppe = knoepfe.filter((k) => /bg#/.test(k.stil) === gefuellt);
      const zaehl = new Map(); for (const k of gruppe) zaehl.set(k.stil, (zaehl.get(k.stil) || 0) + 1);
      const haupt = [...zaehl].sort((a, b) => b[1] - a[1])[0]?.[0];
      if (!haupt) continue;
      const soll = stilTeile(haupt);
      for (const k of gruppe) if (k.stil !== haupt) {
        const ist = stilTeile(k.stil);
        const diff = Object.keys(STIL_NAME).filter((t) => t !== "bg" && ist[t] !== soll[t] && !((t === "f" || t === "w") && (!k.text || ist.f === "0" || soll.f === "0")));
        if (diff.length) aenderungen.push({ wo: `„${k.text || "(ohne Text)"}“${k.selektor ? ` (${k.selektor})` : ""}`, von: diff.map((t) => `${STIL_NAME[t]} ${ist[t]}`).join(", "), nach: diff.map((t) => `${STIL_NAME[t]} ${soll[t]}`).join(", "), box: k.box });
      }
    }
    if (aenderungen.length) aus.push({ art: "knoepfe-uneinheitlich", titel: "Knöpfe an den häufigsten Stil angleichen", aenderungen });
  }
  // Schrift: Größen auf die nächste Stufe der Skala legen.
  const tok = tokenAbgleich(g.tokens, g.nutzung, { erraten: g.tokensErraten });
  const mitTokens = (art) => art in tok.treue;
  aus.push(...tok.korrekturen);
  const groessen = g.schriftgroessen || [];
  if (groessen.length > grenzen.schriftgroessen && !mitTokens("schrift")) {
    const aenderungen = groessen.filter((s) => !SKALA_SCHRIFT.includes(s)).map((s) => ({ wo: "Schriftgröße", von: `${s} px`, nach: `${naechster(s, SKALA_SCHRIFT)} px` }));
    if (aenderungen.length) aus.push({ art: "schriftgroessen", titel: `Schriftgrößen auf eine Skala legen (${SKALA_SCHRIFT.slice(0, 7).join(", ")} …)`, aenderungen });
  }
  // Abstände: häufigste Werte außerhalb des 4-px-Rasters auf das nächste Vielfache von 4.
  const zaehl = new Map(); for (const v of g.abstaende || []) if (v % 4) zaehl.set(v, (zaehl.get(v) || 0) + 1);
  const ab = [...zaehl].sort((a, b) => b[1] - a[1]).slice(0, 6);
  if (ab.length && !mitTokens("abstand") && (g.abstaende || []).length >= 20 && [...zaehl.values()].reduce((s, x) => s + x, 0) / g.abstaende.length > 0.35)
    aus.push({ art: "abstaende", titel: "Abstände ins 4-px-Raster legen", aenderungen: ab.map(([v, n]) => ({ wo: `${n}× verwendet`, von: `${v} px`, nach: `${Math.max(4, Math.round(v / 4) * 4)} px` })) });
  // Farben: die drei größten bunten Farben behalten, die übrigen auf die ähnlichste davon legen.
  const bunt = bunteFarben(g.farben || [], null);
  if (bunt.length > grenzen.bunteFarben) {
    const behalten = bunt.slice(0, 3).map((f) => ({ ...f, lab: hexZuLab(f.farbe) }));
    aus.push({ art: "zu-viele-farben", titel: `Auf ${behalten.map((f) => f.farbe).join(", ")} beschränken`, aenderungen: bunt.slice(3).map((f) => { const l = hexZuLab(f.farbe); const z = behalten.toSorted((a, b) => deltaE(a.lab, l) - deltaE(b.lab, l))[0]; return { wo: `${f.anteil} % der Fläche`, von: f.farbe, nach: z.farbe }; }) });
  }
  // Schatten: alle in die häufigste Richtung fallen lassen.
  const sch = (g.schatten || []).filter((s) => Math.abs(s.x) >= 1 || Math.abs(s.y) >= 1);
  if (sch.length) {
    const richtung = (s) => `${Math.sign(Math.round(s.x))},${Math.sign(Math.round(s.y))}`;
    const z = new Map(); for (const s of sch) z.set(richtung(s), (z.get(richtung(s)) || 0) + 1);
    const haupt = [...z].sort((a, b) => b[1] - a[1])[0][0];
    const [hx, hy] = haupt.split(",").map(Number);
    const ab2 = sch.filter((s) => (hy && Math.sign(Math.round(s.y)) === -hy) || (hx && Math.sign(Math.round(s.x)) === -hx));
    if (ab2.length) aus.push({ art: "schatten-richtung", titel: `Alle Schatten in eine Richtung (${hy > 0 ? "nach unten" : hy < 0 ? "nach oben" : ""}${hx ? (hx > 0 ? " rechts" : " links") : ""})`, aenderungen: ab2.slice(0, 8).map((s) => ({ wo: s.selektor || "Element", von: `Versatz ${Math.round(s.x)}/${Math.round(s.y)} px`, nach: `Versatz ${hx ? Math.abs(Math.round(s.x)) * hx : 0}/${hy ? Math.abs(Math.round(s.y)) * hy : 0} px`, box: s.box })) });
  }
  // Ausrichtung: knapp versetzte Kanten auf die häufigere Kante legen.
  const kanten = g.kantenElemente || [];
  if (kanten.length) {
    const zk = new Map(); for (const k of kanten) zk.set(k.x, (zk.get(k.x) || 0) + 1);
    const aenderungen = [];
    for (const k of kanten) {
      const ziel = [...zk].filter(([x, n]) => x !== k.x && Math.abs(x - k.x) >= 2 && Math.abs(x - k.x) <= 4 && n > zk.get(k.x)).sort((a, b) => b[1] - a[1])[0];
      if (ziel) aenderungen.push({ wo: k.text ? `„${k.text}“` : k.selektor || "Element", von: `linke Kante ${k.x} px`, nach: `${ziel[0]} px`, box: k.box });
    }
    if (aenderungen.length >= 2) aus.push({ art: "ausrichtung", titel: "Knapp versetzte Kanten bündig machen", aenderungen: aenderungen.slice(0, 10) });
  }
  // Zu eng: Paare mit weniger als 8 px Lücke.
  if ((g.engPaare || []).length >= 3) aus.push({ art: "zu-eng", titel: "Mindestens 8 px zwischen Bedienelementen", aenderungen: g.engPaare.slice(0, 8).map((p) => ({ wo: `„${p.a}“ / „${p.b}“`, von: `${p.luecke} px Lücke`, nach: "≥ 8 px", box: p.box })) });
  // Zeilenlänge, Karte-in-Karte, Nähe (Proximity), Bereichsgrößen, Hintergrund und transition: all.
  const lang = (g.zeilenlaengen || []).filter((z) => z.zeichen > 80);
  if (lang.length) aus.push({ art: "zeilenlaenge", titel: "Fließtext auf 45–75 Zeichen Breite begrenzen", aenderungen: lang.slice(0, 6).map((z) => ({ wo: z.selektor || z.text, von: `${z.zeichen} Zeichen (${z.breite} px)`, nach: "max-width: 65ch", box: z.box })) });
  if ((g.kartenVerschachtelt || []).length) aus.push({ art: "karte-in-karte", titel: "Innere Karte über Weißraum oder Tonstufe statt Rahmen trennen", aenderungen: g.kartenVerschachtelt.slice(0, 6).map((k) => ({ wo: `${k.kind} in ${k.eltern}`, von: "Karte in Karte", nach: "Rahmen/Schatten innen entfernen", box: k.box })) });
  if ((g.abstandNaehe || []).length >= 2) aus.push({ art: "abstand-naehe", titel: "Außenabstand zwischen Gruppen größer als Innenabstand setzen", aenderungen: g.abstandNaehe.slice(0, 6).map((a) => ({ wo: a.selektor, von: `außen ${a.aussen} px < innen ${a.innen} px`, nach: `gap ≥ ${Math.ceil(a.innen)} px`, box: a.box })) });
  const sl = g.bereiche?.seitenleiste;
  if (sl && (sl.anteil > 28 || sl.breite > 360)) aus.push({ art: "seitenleiste-breit", titel: "Seitenleiste auf 240–280 px (≤ 28 %) begrenzen", aenderungen: [{ wo: sl.selektor, von: `${sl.breite} px (${sl.anteil} %)`, nach: "240–280 px", box: sl.box }] });
  const breiteDialoge = (g.bereiche?.dialoge || []).filter((d) => d.breite > 800);
  if (breiteDialoge.length) aus.push({ art: "dialog-zu-breit", titel: "Dialogbreite am Desktop auf 400–640 px (max. 800 px) begrenzen", aenderungen: breiteDialoge.slice(0, 4).map((d) => ({ wo: d.selektor, von: `${d.breite} px (${d.anteil} %)`, nach: "max-width: 640px", box: d.box })) });
  const tab = g.hintergrund?.textAufBild || [];
  if (tab.length) aus.push({ art: "text-auf-hintergrundbild", titel: "Text über Bildern/Verläufen mit deckender Fläche oder Abdunklung (≥ 4,5:1) schützen", aenderungen: tab.slice(0, 6).map((t) => ({ wo: `${t.selektor} („${t.text}“)`, von: `direkt auf ${t.art}`, nach: "deckende Fläche oder Scrim", box: t.box })) });
  if ((g.slopSignale?.uebergangAll || 0) > 5) aus.push({ art: "uebergang-all", titel: "transition: all durch gezielte Eigenschaften (transform, opacity) ersetzen", aenderungen: (g.slopSignale.uebergangAllBeispiele?.length ? g.slopSignale.uebergangAllBeispiele : ["mehrere Elemente"]).slice(0, 5).map((s) => ({ wo: s, von: "transition: all", nach: "transition-property: transform, opacity" })) });
  return aus;
}

// ── Soll-Abgleich mit den eigenen Design-Tokens ───────────────────────────
/** Art eines Tokens nach seinem Namen; Farben erkennt der Wert. Uneindeutige Längen bleiben außen vor. */
export function tokenArt(name, wert) {
  const n = String(name).toLowerCase();
  if (/shadow|schatten|elev/.test(n)) return "schatten";
  if (/radius|rund|ecke|corner|rounded/.test(n)) return "radius";
  if (/font-size|schriftgr|text-size|(^|-)fs-|(^|-)text-(2?xs|s|m|l|2?xl|\d)/.test(n)) return "schrift";
  if (/space|spacing|abstand|gap|luecke|gutter|(^|-)sp-|(^|-)pad/.test(n)) return "abstand";
  if (/^#[0-9a-f]{6}$/i.test(String(wert))) return "farbe";
  return null;
}

/**
 * Liest eine Token-Datei in Rohwerte { "--name": "wert" }: CSS mit Variablen, flaches JSON,
 * verschachteltes JSON oder W3C-Design-Tokens ({ "$value": … }); Namen werden zu --a-b-c.
 */
export function tokensAusDatei(text, dateiname = "") {
  const roh = {};
  if (/\.css$/i.test(dateiname) || !/^\s*[{[]/.test(text)) {
    for (const m of String(text).replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)) roh[m[1]] ??= m[2].trim();
    return roh;
  }
  const flach = (o, pfad) => {
    for (const [k, v] of Object.entries(o)) {
      if (k.startsWith("$")) continue;
      const name = k.startsWith("--") ? k : `--${[...pfad, k].join("-")}`;
      if (v && typeof v === "object" && "$value" in v) roh[name] = String(v.$value);
      else if (v && typeof v === "object") flach(v, k.startsWith("--") ? pfad : [...pfad, k]);
      else roh[name] = String(v);
    }
  };
  flach(JSON.parse(text), []);
  // Verweise im W3C-Format ({farbe.akzent}) auf var(--farbe-akzent) umschreiben.
  for (const [k, v] of Object.entries(roh)) roh[k] = v.replace(/\{([\w.-]+)\}/g, (_, n) => `var(--${n.replace(/\./g, "-")})`);
  return roh;
}

export const TOKEN_ARTEN = { farbe: "Farben", radius: "Ecken", schrift: "Schriftgrößen", abstand: "Abstände", schatten: "Schatten" };
const TOKEN_EINHEIT = { radius: "px", schrift: "px", abstand: "px" };
const TOKEN_WERT = { farbe: ["Farbwert", "Farbwerte"], radius: ["Eckenradius", "Eckenradien"], schrift: ["Schriftgröße", "Schriftgrößen"], abstand: ["Abstand", "Abstände"], schatten: ["Schatten", "Schatten"] };
/** Mindestzahl Tokens je Art, damit ein System erkennbar ist: Längen brauchen eine Leiter (≥ 3), Farben und Schatten ≥ 2. */
export const TOKEN_MINDEST = { farbe: 2, radius: 3, schrift: 3, abstand: 3, schatten: 2 };
const NEUTRAL = new Set(["#ffffff", "#000000"]);

/**
 * Vergleicht, was die Seite verwendet, mit ihren eigenen Tokens.
 * tokens: [{ name, art, wert }] (Farben als #hex, Längen in px, Schatten als Text „x y unschärfe streuung #hex“);
 * nutzung: { farbe|radius|schrift|abstand|schatten: [{ wert, anzahl, beispiele: [{ selektor, text, box }] }] }.
 * Eine Art wird nur geprüft, wenn es mindestens zwei Tokens dieser Art gibt (sonst kein System erkennbar).
 * Farben gelten bis ΔE 2,3 als gleich (gerade wahrnehmbarer Unterschied); bis ΔE 10 als „knapp daneben“.
 */
export function tokenAbgleich(tokens = [], nutzung = {}, { erraten = false } = {}) {
  const treue = {}, befunde = [], korrekturen = [];
  if (!tokens?.length || !nutzung) return { treue, befunde, korrekturen };
  for (const art of Object.keys(TOKEN_ARTEN)) {
    const soll = tokens.filter((x) => x.art === art);
    const ist = nutzung[art] || [];
    if (soll.length < TOKEN_MINDEST[art] || !ist.length) continue;
    const naechst = (wert) => {
      if (art === "farbe") { const l = hexZuLab(wert); return soll.map((s) => ({ s, d: deltaE(l, hexZuLab(s.wert)) })).sort((a, b) => a.d - b.d)[0]; }
      if (art === "schatten") { const z = schattenZahlen(wert); return soll.map((s) => { const q = schattenZahlen(s.wert); return { s, d: z && q ? Math.hypot(z[0] - q[0], z[1] - q[1], (z[2] - q[2]) / 2, z[3] - q[3]) + (z[4] === q[4] ? 0 : 1) : Infinity }; }).sort((a, b) => a.d - b.d)[0]; }
      return soll.map((s) => ({ s, d: Math.abs(s.wert - wert) })).sort((a, b) => a.d - b.d)[0];
    };
    const grenze = art === "farbe" ? 2.3 : art === "schatten" ? 0.5 : 0.5;
    let gesamt = 0, treffer = 0;
    const daneben = [];
    for (const u of ist) {
      if (art === "farbe" && NEUTRAL.has(u.wert)) continue;
      const n = naechst(u.wert);
      gesamt += u.anzahl;
      if (n && n.d <= grenze) { treffer += u.anzahl; continue; }
      // Farben weit weg von jedem Token sind oft Inhalte (Logos, Bilder); nur knapp daneben ist sicher ein Versehen.
      if (art === "farbe" && n.d > 10) { gesamt -= u.anzahl; continue; }
      daneben.push({ ...u, token: n.s, abstand: n.d });
    }
    // Erratene Tokens (alle Variablen der Seite) zählen nur, wenn die Seite sie erkennbar nutzt; sonst stammen sie etwa aus einem fremden Baustein.
    if (!gesamt || (erraten && treffer < gesamt / 2)) continue;
    treue[art] = runden(treffer / gesamt, 2);
    if (!daneben.length) continue;
    daneben.sort((a, b) => b.anzahl - a.anzahl);
    const anteil = 1 - treffer / gesamt, werte = daneben.length;
    const zeige = (w) => art === "farbe" ? w : art === "schatten" ? schattenCss(w) : `${runden(w, 1)} ${TOKEN_EINHEIT[art]}`;
    const schwere = anteil > 0.3 || werte >= 6 ? "mittel" : "niedrig";
    const beispiele = daneben.slice(0, 4).map((d) => `${zeige(d.wert)} statt ${d.token.name}`);
    befunde.push({
      art: `token-${art}`, schwere,
      text: `${werte} ${TOKEN_WERT[art][werte === 1 ? 0 : 1]} ${werte === 1 ? "liegt" : "liegen"} neben den eigenen Tokens (${Math.round(anteil * 100)} % der Verwendungen), z. B. ${beispiele.join(", ")}.`,
      beispiele, boxen: daneben.flatMap((d) => (d.beispiele || []).map((b) => b.box).filter(Boolean)).slice(0, 6),
    });
    korrekturen.push({
      art: `token-${art}`, titel: `${TOKEN_ARTEN[art]} auf die eigenen Tokens legen`,
      aenderungen: daneben.slice(0, 8).map((d) => { const b = d.beispiele?.[0]; return { wo: b ? `„${b.text || "(ohne Text)"}“ (${b.selektor}), ${d.anzahl}×` : `${d.anzahl}× verwendet`, von: zeige(d.wert), nach: `var(${d.token.name}) = ${zeige(d.token.wert)}`, box: b?.box }; }),
    });
  }
  return { treue, befunde, korrekturen };
}
/** "4 4 0 0 #111111" → "4px 4px 0 #111111" (CSS-Schreibweise für den Bericht). */
const schattenCss = (w) => { const z = schattenZahlen(w); return z ? `${z[0]}px ${z[1]}px ${z[2] ? `${z[2]}px` : "0"}${z[3] ? ` ${z[3]}px` : ""}${z[4] ? ` ${z[4]}` : ""}` : w; };
function schattenZahlen(text) {
  const z = String(text).match(/-?[\d.]+/g)?.map(Number);
  const farbe = String(text).match(/#[0-9a-f]{6}/i)?.[0] || "";
  return z && z.length >= 2 ? [z[0], z[1], z[2] || 0, z[3] || 0, farbe.toLowerCase()] : null;
}

// ── Sicherheit je Befundart ──────────────────────────────────────────────
/**
 * Wie verlässlich ein Befund ist (vgl. Baymard UX-Ray: nur Prüfungen mit hoher Treffsicherheit automatisch):
 * - sicher: direkt gemessen und nach Norm oder eindeutig (Kontrast, Zielgröße, Überlauf, fehlende Namen …),
 * - wahrscheinlich: gemessen, aber die Grenze ist eine Annahme oder hängt vom Zusammenhang ab,
 * - Hinweis: Modell oder Geschmack, nur als Anlass zum Hinsehen.
 */
export const SICHERHEIT_ARTEN = {
  sicher: ["token-farbe", "token-radius", "token-schrift", "token-schatten", "kontrast", "ueberlauf", "ohne-namen", "zielgroesse", "schrift", "ladezeit", "keine-handyansicht", "ueberdeckung", "zu-eng", "schatten-richtung", "schriftarten", "knoepfe-uneinheitlich", "seiten-uneinheitlich", "nur-symbol", "feld-tastatur", "feld-autofill", "eingabe-verloren", "fehler-ungesehen", "zeilenlaenge", "text-auf-hintergrundbild", "uebergang-all", "kopf-zu-hoch"],
  hinweis: ["apca-kontrast", "farblos", "zu-bunt", "leer", "unruhe", "unausgewogen", "unordnung", "deko-animation", "geduld", "aufgabe-langsam", "hauptaktion-untergeht", "hintergrund-komplex", "ai-slop-muster"],
};
export const SICHERHEIT_ZEICHEN = { sicher: "●", wahrscheinlich: "◐", hinweis: "○" };
export const sicherheitVonArt = (art) => (SICHERHEIT_ARTEN.sicher.includes(art) || String(art).startsWith("barriere-") ? "sicher" : SICHERHEIT_ARTEN.hinweis.includes(art) ? "hinweis" : "wahrscheinlich");

// ── Stellen für das markierte Bildschirmfoto ─────────────────────────────
/**
 * Boxen (CSS-Pixel der Seite) zu einem Befund: aus den Korrekturen, sonst über die Beispieltexte
 * aus den Bedienelementen und Knöpfen. Höchstens sechs je Befund.
 */
export function stellenFuer(befund, { ziele = [], gestaltung = null, korr = [] } = {}) {
  if (befund.boxen?.length) return befund.boxen.slice(0, 6);
  const ausKorr = korr.find((k) => k.art === befund.art)?.aenderungen.map((a) => a.box).filter(Boolean) || [];
  if (ausKorr.length) return ausKorr.slice(0, 6);
  const texte = (befund.beispiele || []).map((t) => String(t).toLowerCase().slice(0, 30)).filter((t) => t.length >= 2);
  if (!texte.length) return [];
  const kandidaten = [...ziele.map((z) => ({ text: `${z.text} ${z.name || ""}`.toLowerCase(), box: { x: z.x, y: z.y, w: z.w, h: z.h } })), ...((gestaltung?.knoepfe) || []).filter((k) => k.box).map((k) => ({ text: (k.text || "").toLowerCase(), box: k.box }))];
  const boxen = [];
  for (const t of texte) { const k = kandidaten.find((c) => c.text.includes(t) && c.box?.w > 0); if (k && !boxen.includes(k.box)) boxen.push(k.box); }
  return boxen.slice(0, 6);
}

// ── Stil erkennen und Schattenlogik ──────────────────────────────────────
// Ein harter Schatten ist unscharf ≤ 1 px mit sichtbarem Versatz (Neo-Brutalismus); ein weicher hat ≥ 4 px Unschärfe.
const hart = (s) => s.unschaerfe <= 1 && Math.abs(s.x) + Math.abs(s.y) >= 2;
const weich = (s) => s.unschaerfe >= 4;
/** Wie hoch ein Element optisch schwebt: harter Schatten = Versatz, weicher ≈ Versatz + halbe Unschärfe. */
export const schattenHoehe = (s) => Math.hypot(s.x, s.y) + (hart(s) ? 0 : s.unschaerfe / 2);

/**
 * Erkennt den Gestaltungsstil aus Schatten, Rändern und Glas-Effekten:
 * - neo-brutalismus: harte, versetzte, dunkle Schatten und/oder dicke dunkle Ränder,
 * - glas: mehrere Flächen mit Hintergrund-Unschärfe (backdrop-filter),
 * - weich: überwiegend weiche Schatten (Material, „Soft UI“),
 * - flach: kaum Schatten.
 */
export function stilErkennen(g) {
  const sch = (g?.schatten || []).filter((s) => Math.abs(s.x) >= 1 || Math.abs(s.y) >= 1 || s.unschaerfe >= 2);
  const h = sch.filter(hart).length, w = sch.filter(weich).length;
  const dicke = (g?.raender || []).filter((r) => r.breite >= 2 && r.dunkel).length;
  const merkmale = { harteSchatten: h, weicheSchatten: w, dickeDunkleRaender: dicke, glas: g?.glas || 0 };
  if ((h >= 3 && h / Math.max(1, sch.length) >= 0.5) || (h >= 2 && dicke >= 5)) return { stil: "neo-brutalismus", sicherheit: h >= 5 && dicke >= 3 ? "sicher" : "wahrscheinlich", merkmale };
  if (merkmale.glas >= 2) return { stil: "glas", sicherheit: merkmale.glas >= 4 ? "sicher" : "wahrscheinlich", merkmale };
  if (w >= 3 && w / Math.max(1, sch.length) >= 0.6) return { stil: "weich", sicherheit: "wahrscheinlich", merkmale };
  return { stil: sch.length < 3 ? "flach" : "gemischt", sicherheit: "wahrscheinlich", merkmale };
}

/**
 * Schattenlogik: Stilbruch (harte und weiche Schatten gemischt), Höhenlogik (was höher im Stapel liegt,
 * wirft mindestens so viel Schatten wie Karten darunter) und für Neo-Brutalismus Versatz-Stufen,
 * Schattenfarbe, Deckkraft und Randstärken. Liefert Befunde { schwere, art, text, beispiele, boxen }.
 */
export function schattenLogik(g, stil = stilErkennen(g)) {
  const aus = [];
  const sch = (g?.schatten || []).filter((s) => Math.abs(s.x) >= 1 || Math.abs(s.y) >= 1 || s.unschaerfe >= 2);
  if (sch.length < 2) return aus;
  const harte = sch.filter(hart), weiche = sch.filter(weich);
  const neo = stil.stil === "neo-brutalismus";
  const minder = neo ? weiche : harte.length < weiche.length ? harte : weiche;
  if (harte.length >= 2 && weiche.length >= 2 && minder.length / sch.length >= 0.2 || (neo && weiche.length >= 2))
    aus.push({ schwere: neo ? "mittel" : "niedrig", art: "schatten-stilbruch", text: neo ? `${weiche.length} weiche, verschwommene Schatten in einem Neo-Brutalismus-Design mit harten Schatten.` : `Harte (${harte.length}) und weiche (${weiche.length}) Schatten gemischt.`, beispiele: minder.slice(0, 4).map((s) => s.selektor), boxen: minder.map((s) => s.box).filter(Boolean).slice(0, 6) });
  // Höhenlogik: schwebende Ebenen (Menü, Dialog, feste Leisten, höherer z-index) dürfen nicht flacher wirken als Karten.
  const basis = sch.filter((s) => !s.fest && !(s.z > 0)), oben = sch.filter((s) => s.fest || s.z > 0);
  if (basis.length >= 2 && oben.length) {
    const median = basis.map(schattenHoehe).sort((a, b) => a - b)[Math.floor(basis.length / 2)];
    const flach = oben.filter((s) => schattenHoehe(s) + 0.5 < median);
    if (flach.length) aus.push({ schwere: "mittel", art: "hoehen-logik", text: `${flach.length} Element(e) liegen über dem Inhalt (Menü, Dialog, feste Leiste), werfen aber weniger Schatten als die Karten darunter (${Math.round(median)} px); die Tiefe wirkt vertauscht.`, beispiele: flach.slice(0, 4).map((s) => s.selektor), boxen: flach.map((s) => s.box).filter(Boolean).slice(0, 6) });
  }
  if (neo && harte.length >= 3) {
    const versatz = new Map(); for (const s of harte) { const k = `${Math.round(s.x)}/${Math.round(s.y)}`; versatz.set(k, (versatz.get(k) || 0) + 1); }
    if (versatz.size > 3) aus.push({ schwere: versatz.size > 5 ? "mittel" : "niedrig", art: "schatten-laenge", text: `${versatz.size} verschiedene Schattenversätze (${[...versatz.keys()].slice(0, 6).join(", ")} px); Neo-Brutalismus wirkt mit ein bis drei festen Stufen (z. B. 2, 4 und 8 px) am klarsten.`, beispiele: [...versatz.keys()].slice(0, 6) });
    const farben = [...new Set(harte.map((s) => s.farbe).filter(Boolean))];
    const gruppen = []; for (const f of farben) { const l = hexZuLab(f); if (!gruppen.some((x) => deltaE(x, l) < 12)) gruppen.push(l); }
    if (gruppen.length > 2) aus.push({ schwere: "niedrig", art: "schatten-farbe", text: `Harte Schatten in ${gruppen.length} verschiedenen Farben (${farben.slice(0, 4).join(", ")}); eine Schattenfarbe (meist Schwarz oder die Randfarbe) hält den Stil zusammen.`, beispiele: farben.slice(0, 4) });
    const blass = harte.filter((s) => s.alpha < 0.7);
    if (blass.length >= 2) aus.push({ schwere: "niedrig", art: "schatten-farbe", text: `${blass.length} harte Schatten sind halbdurchsichtig; im Neo-Brutalismus wirken volle, deckende Schatten.`, beispiele: blass.slice(0, 4).map((s) => s.selektor), boxen: blass.map((s) => s.box).filter(Boolean).slice(0, 6) });
  }
  if (neo) {
    const breiten = new Set((g.raender || []).filter((r) => r.dunkel && r.breite >= 1).map((r) => r.breite));
    if (breiten.size > 2) aus.push({ schwere: "niedrig", art: "rand-staerke", text: `Dunkle Ränder in ${breiten.size} Stärken (${[...breiten].sort((a, b) => a - b).join(", ")} px); eine bis zwei Stärken wirken bewusster.`, beispiele: [...breiten].map((b) => `${b} px`) });
  }
  return aus;
}
