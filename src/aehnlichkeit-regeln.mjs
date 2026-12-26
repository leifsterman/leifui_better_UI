// LeifUI Ähnlichkeit – reine Logik (ohne Browser): Wie ähnlich sind die Seiten einer App gebaut?
// Jedes Element bekommt eine Spur über alle Seiten. Ein anderes Element am gleichen Platz ist erlaubt und wird eigens gezählt.
// Seite: { name, tiefe, breite, hoehe, elemente: [{ rolle, name, schluessel, symbol, tag, klassen, x, y, b, h, sichtbar, stil }] }
// Regeln und Quellen: QUELLEN.md, Abschnitt „Ähnlichkeit der Seiten“. Mit „Annahme“ markierte Zahlen sind nicht aus Studien.

export const GRENZEN = {
  stehtPx: 2,        // Annahme: bis hier gilt ein Element als unbewegt (Rundung, halbe Pixel)
  zitternPx: 24,     // Annahme: darunter wirkt ein Versatz wie ein Fehler, darüber wie Absicht
  paar: 0.5,         // Annahme: ab hier gelten zwei Elemente als dasselbe
  rahmenAnteil: 0.6, // Annahme: so oft muss ein Element vorkommen, um zum Gerüst zu zählen
  bewegungen: 3,     // Annahme: mehr eigenständige Bewegungen gleichzeitig sind schwer zu verfolgen
  gewichte: { geruest: 0.4, plaetze: 0.3, bausteine: 0.3 }, // Annahme
};

const klemme = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mittel = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const kleinster = (...w) => w.reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a));
const flaeche = (e) => Math.max(0, e.b) * Math.max(0, e.h);
const schnitt = (a, b) => Math.max(0, Math.min(a.x + a.b, b.x + b.b) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const gewicht = (e, s) => Math.sqrt(klemme((e.sichtbar ?? flaeche(e)) / (s.breite * s.hoehe), 0.0005, 1));
const normName = (t) => String(t || "").toLowerCase().replace(/\s+/g, " ").trim();

/** Farbabstand (CIE76) zweier [r,g,b,a]; fast durchsichtige Farben gelten als „keine“. */
export function farbAbstand(a, b) {
  const leerA = !a || a[3] < 0.05, leerB = !b || b[3] < 0.05;
  if (leerA && leerB) return 0;
  if (leerA || leerB) return 50;
  const lab = (c) => {
    const [r, g, bl] = c.slice(0, 3).map((v) => { v = (v * c[3] + 255 * (1 - c[3])) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    const x = f((0.4124 * r + 0.3576 * g + 0.1805 * bl) / 0.95047), y = f(0.2126 * r + 0.7152 * g + 0.0722 * bl), z = f((0.0193 * r + 0.1192 * g + 0.9505 * bl) / 1.08883);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  };
  const p = lab(a), q = lab(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

/** Versatz an der Kante, die am besten passt: Eine längere Überschrift mit gleicher linker Kante steht still. */
export function versatz(a, b) {
  return {
    dx: kleinster(b.x - a.x, b.x + b.b - a.x - a.b, b.x + b.b / 2 - a.x - a.b / 2),
    dy: kleinster(b.y - a.y, b.y + b.h - a.y - a.h, b.y + b.h / 2 - a.y - a.h / 2),
  };
}
const weg = (a, b) => { const v = versatz(a, b); return Math.max(Math.abs(v.dx), Math.abs(v.dy)); };

/** 0–1: Wie gut hält b den Platz von a? */
export function platzTreue(a, b) {
  const d = weg(a, b), nah = d <= GRENZEN.stehtPx ? 1 : 0.9 * klemme(1 - (d - GRENZEN.stehtPx) / 78);
  const textlich = ["text", "titel"].includes(a.rolle) && ["text", "titel"].includes(b.rolle);
  const mass = textlich ? Math.min(a.h, b.h) / Math.max(a.h, b.h, 1) : Math.sqrt(Math.min(flaeche(a), flaeche(b)) / Math.max(flaeche(a), flaeche(b), 1));
  return nah * (0.6 + 0.4 * mass);
}

/** 0–1: Sehen a und b wie derselbe Baustein aus (Farbe, Ecken, Schrift, Rand, Schatten, bei Knöpfen auch die Höhe)? */
export function formTreue(a, b) {
  const s = a.stil || {}, t = b.stil || {}, w = [];
  const nah = (x, y, spanne) => klemme(1 - Math.abs((x || 0) - (y || 0)) / spanne);
  w.push(1 - klemme(farbAbstand(s.grund, t.grund) / 40));
  w.push(nah(Math.min(s.radius || 0, a.h / 2), Math.min(t.radius || 0, b.h / 2), 14));
  w.push(nah(s.rand, t.rand, 2), (s.schatten || "") === (t.schatten || "") ? 1 : (s.schatten && t.schatten ? 0.5 : 0.2));
  if (a.rolle !== "flaeche" || b.rolle !== "flaeche") w.push(1 - klemme(farbAbstand(s.farbe, t.farbe) / 60), nah(s.schrift, t.schrift, 8), nah(s.staerke, t.staerke, 400), (s.familie || "") === (t.familie || "") ? 1 : 0);
  if (["knopf", "eingabe"].includes(a.rolle)) w.push(nah(a.h, b.h, 24));
  // Ein einzelner grober Unterschied soll nicht im Durchschnitt untergehen.
  return 0.6 * mittel(w) + 0.4 * Math.min(...w);
}

/** 0–1: Ist es dem Inhalt nach dasselbe Ding? */
export function inhaltGleich(a, b) {
  if (a.schluessel && b.schluessel) return a.schluessel === b.schluessel ? 1 : 0.1;
  const n = normName(a.name), m = normName(b.name);
  if (n && n === m) return 1;
  // Gleiches Symbol, aber zwei verschiedene Namen: etwa der Haken je Listenzeile. Verwandt, nicht dasselbe.
  if (a.symbol && a.symbol === b.symbol) return n && m ? 0.5 : 0.9;
  if (n && m) return 0.15;
  return n || m || a.symbol || b.symbol ? 0.3 : 0.5;
}
function bauGleich(a, b) {
  const tag = a.tag === b.tag ? 1 : 0, k = a.klassen || [], l = b.klassen || [];
  if (!k.length && !l.length) return 0.6 * tag;
  const g = k.filter((x) => l.includes(x)).length;
  return 0.3 * tag + 0.7 * (g / new Set([...k, ...l]).size);
}
const ROLLEN_NAEHE = { "text|titel": 0.8, "eingabe|knopf": 0.6, "flaeche|knopf": 0.7, "eingabe|flaeche": 0.7 };
/** 0–1: Wie wahrscheinlich ist b dasselbe Element wie a? */
export function paarGuete(a, b) {
  const r = a.rolle === b.rolle ? 1 : ROLLEN_NAEHE[[a.rolle, b.rolle].sort().join("|")] ?? 0.4;
  const inhalt = inhaltGleich(a, b), platz = platzTreue(a, b);
  // Dasselbe Aussehen allein genügt nicht: Anderer Inhalt an anderem Platz ist ein anderes Element.
  const halt = inhalt < 0.9 && platz < 0.45 ? 0.5 : 1;
  return halt * r * (0.35 * inhalt + 0.2 * bauGleich(a, b) + 0.2 * formTreue(a, b) + 0.25 * platz);
}

/** Beste Gesamtzuordnung (ungarische Methode, O(n³)). guete[i][j]; → für jede Zeile die Spalte oder −1 (unter der Schwelle). */
export function besteZuordnung(guete, schwelle = GRENZEN.paar) {
  const z = guete.length, s = z ? guete[0].length : 0, n = Math.max(z, s), aus = Array(z).fill(-1);
  if (!z || !s) return aus;
  // Paare unter der Schwelle sind so gut wie keins: Sonst verdrängt ein halbes Paar ein richtiges.
  const kosten = (i, j) => (i < z && j < s && guete[i][j] >= schwelle ? 1 - guete[i][j] : 1);
  const u = Array(n + 1).fill(0), v = Array(n + 1).fill(0), p = Array(n + 1).fill(0), w = Array(n + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    p[0] = i; let j0 = 0; const min = Array(n + 1).fill(Infinity), da = Array(n + 1).fill(false);
    do {
      da[j0] = true; const i0 = p[j0]; let d = Infinity, j1 = 0;
      for (let j = 1; j <= n; j++) if (!da[j]) { const c = kosten(i0 - 1, j - 1) - u[i0] - v[j]; if (c < min[j]) { min[j] = c; w[j] = j0; } if (min[j] < d) { d = min[j]; j1 = j; } }
      for (let j = 0; j <= n; j++) if (da[j]) { u[p[j]] += d; v[j] -= d; } else min[j] -= d;
      j0 = j1;
    } while (p[j0]);
    do { const j1 = w[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  for (let j = 1; j <= n; j++) { const i = p[j] - 1; if (i < z && j - 1 < s && guete[i][j - 1] >= schwelle) aus[i] = j - 1; }
  return aus;
}

const reihenArt = (e) => `${e.rolle}|${e.tag}|${[...(e.klassen || [])].sort().join(".")}|${Math.round(e.b / 4)}`;
/** Steht e mit einem gepaarten Element in einer Reihe oder Spalte (weitere Listenzeile, weiterer Reiter)? */
const inReihe = (e, partner) => partner.some((q) => q !== e && reihenArt(q) === reihenArt(e) && (Math.abs(q.x - e.x) <= GRENZEN.stehtPx || Math.abs(q.y - e.y) <= GRENZEN.stehtPx));

/**
 * Vergleicht zwei Seiten. Arten je Eintrag:
 *   steht      gleicher Platz, gleiches Element          inhalt   gleicher Platz, neuer Inhalt
 *   form       gleicher Platz, anderes Aussehen          zittert  um 3–24 px versetzt      wandert  weiter versetzt
 *   getauscht  anderes Element am gleichen Platz         reihe    zusätzliche oder fehlende Listenzeile
 *   geht / kommt   ohne Entsprechung
 */
export function seitenPaar(A, B) {
  const zu = besteZuordnung(A.elemente.map((a) => B.elemente.map((b) => paarGuete(a, b))));
  const eintraege = [], offenB = new Set(B.elemente.map((_, i) => i)), offenA = [];
  zu.forEach((j, i) => {
    if (j < 0) return void offenA.push(i);
    offenB.delete(j);
    const a = A.elemente[i], b = B.elemente[j], v = versatz(a, b), d = Math.max(Math.abs(v.dx), Math.abs(v.dy)), form = formTreue(a, b), inhalt = inhaltGleich(a, b);
    const art = d > GRENZEN.zitternPx ? "wandert" : d > GRENZEN.stehtPx ? "zittert" : form < 0.8 ? "form" : inhalt < 0.9 ? "inhalt" : "steht";
    eintraege.push({ art, a: i, b: j, dx: Math.round(v.dx * 10) / 10, dy: Math.round(v.dy * 10) / 10, platz: platzTreue(a, b), form, gleich: inhalt >= 0.9 });
  });
  const paareA = eintraege.map((e) => A.elemente[e.a]), paareB = eintraege.map((e) => B.elemente[e.b]);
  const kandidaten = [];
  for (const i of offenA) for (const j of offenB) {
    const a = A.elemente[i], b = B.elemente[j], s = schnitt(a, b), iou = s / (flaeche(a) + flaeche(b) - s || 1), drin = s / Math.min(flaeche(a), flaeche(b) || 1);
    if (iou >= 0.5 || (drin >= 0.7 && weg(a, b) <= GRENZEN.stehtPx * 2)) kandidaten.push({ i, j, iou });
  }
  const restA = new Set(offenA);
  for (const { i, j } of kandidaten.sort((x, y) => y.iou - x.iou)) if (restA.has(i) && offenB.has(j)) { restA.delete(i); offenB.delete(j); eintraege.push({ art: "getauscht", a: i, b: j, dx: 0, dy: 0, platz: platzTreue(A.elemente[i], B.elemente[j]), form: 0, gleich: false }); }
  for (const i of restA) eintraege.push({ art: inReihe(A.elemente[i], paareA) ? "reihe" : "geht", a: i, b: null });
  for (const j of offenB) eintraege.push({ art: inReihe(B.elemente[j], paareB) ? "reihe" : "kommt", a: null, b: j });
  // Plätze: nach sichtbarer Größe gewichtet. Listenzeilen zählen nicht: Eine Liste darf länger sein.
  let soll = 0, ist = 0;
  for (const e of eintraege) {
    if (e.art === "reihe") continue;
    const w = (e.a === null ? 0 : gewicht(A.elemente[e.a], A)) + (e.b === null ? 0 : gewicht(B.elemente[e.b], B));
    soll += w; ist += w * (e.platz ?? 0);
  }
  const beste = (von, nach, s) => { let g = 0, t = 0; for (const e of von) { const w = gewicht(e, s); g += w; t += w * Math.max(0, ...nach.filter((x) => x.rolle === e.rolle).map((x) => formTreue(e, x))); } return g ? t / g : 1; };
  const plaetze = soll ? ist / soll : 1, bausteine = (beste(A.elemente, B.elemente, A) + beste(B.elemente, A.elemente, B)) / 2;
  return { eintraege, plaetze, bausteine, aehnlich: (plaetze + bausteine) / 2 };
}

/** Spuren über alle Seiten: beginnt bei der typischsten Seite, damit die Reihenfolge der Seiten nichts ändert. */
export function spurenBauen(seiten, naehe) {
  const n = seiten.length, summe = naehe.map((z) => z.reduce((a, b) => a + b, 0)), kern = summe.indexOf(Math.max(...summe));
  const folge = [...Array(n).keys()].sort((a, b) => (a === kern ? -1 : b === kern ? 1 : naehe[kern][b] - naehe[kern][a]));
  const spuren = [];
  for (const s of folge) {
    const el = seiten[s].elemente;
    const zu = besteZuordnung(spuren.map((sp) => el.map((e) => Math.max(...sp.glieder.map((g) => paarGuete(seiten[g.seite].elemente[g.el], e))))));
    const neu = new Set(el.keys());
    zu.forEach((j, i) => { if (j >= 0) { neu.delete(j); spuren[i].glieder.push({ seite: s, el: j }); } });
    for (const j of neu) spuren.push({ glieder: [{ seite: s, el: j }] });
  }
  return spuren.map((sp) => {
    const g = sp.glieder.sort((a, b) => a.seite - b.seite), e = (x) => seiten[x.seite].elemente[x.el];
    const ref = g.reduce((b, x) => { const w = g.filter((y) => weg(e(x), e(y)) <= GRENZEN.stehtPx).length; return w > b.w ? { x, w } : b; }, { x: g[0], w: -1 }).x, r = e(ref);
    for (const x of g) { const v = versatz(r, e(x)); Object.assign(x, { dx: Math.round(v.dx * 10) / 10, dy: Math.round(v.dy * 10) / 10, form: formTreue(r, e(x)), gleich: inhaltGleich(r, e(x)) >= 0.9 }); x.steht = Math.max(Math.abs(x.dx), Math.abs(x.dy)) <= GRENZEN.stehtPx; }
    const namen = [...new Set(g.map((x) => e(x).name).filter(Boolean))];
    return { rolle: r.rolle, name: namen.length === 1 ? namen[0] : "", namen, bezug: ref.seite, gewicht: mittel(g.map((x) => gewicht(e(x), seiten[x.seite]))), glieder: g, geruest: n >= 3 && g.length >= Math.ceil(n * GRENZEN.rahmenAnteil) };
  }).sort((a, b) => b.glieder.length - a.glieder.length || b.gewicht - a.gewicht);
}

// Dauer: Material-Stufen short4, medium2, medium4, long2. Zuordnung zur bewegten Fläche: Annahme.
export const KURVE = "cubic-bezier(.2, 0, 0, 1)";
/** Empfohlener Übergang von A nach B: Muster, Dauer, eigenständige Bewegungen, Überdeckungen. */
export function uebergangPlanen(A, B, paar, { ausloeser = null } = {}) {
  const bew = paar.eintraege.filter((e) => ["wandert", "zittert"].includes(e.art) && e.gleich);
  const mitte = (e) => ({ x: e.x + e.b / 2, y: e.y + e.h / 2 });
  // Gemeinsames Schicksal: gleiche Richtung und Strecke gilt als eine Bewegung.
  const gruppen = [];
  for (const e of bew) {
    const p = mitte(A.elemente[e.a]), q = mitte(B.elemente[e.b]), vx = q.x - p.x, vy = q.y - p.y, g = gruppen.find((x) => Math.hypot(x.vx - vx, x.vy - vy) <= 8);
    if (g) g.glieder.push(e); else gruppen.push({ vx, vy, glieder: [e] });
  }
  const bei = (e, t) => { const a = A.elemente[e.a], b = B.elemente[e.b], z = (k) => a[k] + (b[k] - a[k]) * t; return { x: z("x"), y: z("y"), b: z("b"), h: z("h") }; };
  const anteil = (a, b) => schnitt(a, b) / Math.max(1, Math.min(flaeche(a), flaeche(b)));
  const da = paar.eintraege.filter((e) => e.gleich && e.a !== null && e.b !== null && !["getauscht"].includes(e.art)), ueberdeckt = [];
  for (const e of bew) for (const f of da) {
    if (f === e || (bew.includes(f) && bew.indexOf(f) < bew.indexOf(e))) continue;
    if (anteil(bei(e, 0), bei(f, 0)) < 0.1 && anteil(bei(e, 1), bei(f, 1)) < 0.1 && [0.25, 0.5, 0.75].some((t) => anteil(bei(e, t), bei(f, t)) > 0.3)) ueberdeckt.push([e, f]);
  }
  const bild = A.breite * A.hoehe, neu = paar.eintraege.filter((e) => !["steht", "reihe"].includes(e.art));
  const anteilNeu = klemme(neu.reduce((s, e) => s + Math.max(e.a === null ? 0 : A.elemente[e.a].sichtbar ?? flaeche(A.elemente[e.a]), e.b === null ? 0 : B.elemente[e.b].sichtbar ?? flaeche(B.elemente[e.b])), 0) / bild);
  const ebene = (B.tiefe ?? 0) - (A.tiefe ?? 0), karte = ebene > 0 && ausloeser && flaeche(ausloeser) >= 0.06 * bild;
  const muster = karte ? "container" : ebene ? "ebene" : "bereich";
  const dauer = muster === "container" ? 500 : anteilNeu < 0.1 ? 200 : anteilNeu < 0.5 ? 300 : 400;
  return { muster, dauer, kurve: KURVE, richtung: Math.sign(ebene), bewegungen: gruppen.length, ueberdeckt: ueberdeckt.length, anteilNeu, ruhig: gruppen.length <= GRENZEN.bewegungen && !ueberdeckt.length };
}

const ROLLE_NAME = { knopf: "Knopf", eingabe: "Eingabefeld", titel: "Überschrift", text: "Text", bild: "Bild", flaeche: "Fläche" };
export const spurName = (s) => (s.name ? `„${s.name}“` : `${ROLLE_NAME[s.rolle] || s.rolle}${s.namen.length ? ` (${s.namen.slice(0, 2).map((x) => `„${x}“`).join(", ")}${s.namen.length > 2 ? " …" : ""})` : ""}`);
const liste = (a, max = 4, rest = "weiteren") => (a.length > max + 1 ? `${a.slice(0, max).join(", ")} und ${a.length - max} ${rest}` : a.join(", ").replace(/, ([^,]*)$/, " und $1"));
const px = (x) => `${String(Math.abs(x)).replace(".", ",")} px`;
const richtung = (dx, dy) => [Math.abs(dy) > GRENZEN.stehtPx && `${px(dy)} ${dy > 0 ? "tiefer" : "höher"}`, Math.abs(dx) > GRENZEN.stehtPx && `${px(dx)} weiter ${dx > 0 ? "rechts" : "links"}`].filter(Boolean).join(" und ");

/** Verschiedene Aussehen je Rolle über alle Seiten (jedes neue Aussehen eröffnet eine Gruppe). */
export function aussehenZaehlen(seiten, rolle, schwelle = 0.85) {
  const gruppen = [];
  seiten.forEach((s, i) => s.elemente.forEach((e, j) => { if (e.rolle !== rolle) return; const g = gruppen.find((x) => formTreue(x.muster, e) >= schwelle); if (g) { g.anzahl++; g.seiten.add(i); g.stellen.push({ seite: i, el: j }); } else gruppen.push({ muster: e, anzahl: 1, seiten: new Set([i]), stellen: [{ seite: i, el: j }] }); }));
  return gruppen.map((g) => ({ ...g, seiten: [...g.seiten] })).sort((a, b) => b.anzahl - a.anzahl);
}

/** Alle Seiten auswerten. → Werte 0–100, Spuren, Paare, Befunde. */
export function seitenVergleichen(seiten, { ausloeser = [] } = {}) {
  const n = seiten.length;
  if (n < 2) throw new Error("Zum Vergleichen braucht es mindestens zwei Seiten.");
  const paare = new Map(), naehe = seiten.map((_, i) => seiten.map((__, j) => (i === j ? 1 : 0)));
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const p = seitenPaar(seiten[i], seiten[j]); paare.set(`${i}-${j}`, p); naehe[i][j] = naehe[j][i] = p.aehnlich; }
  const spuren = spurenBauen(seiten, naehe), geruest = spuren.filter((s) => s.geruest), alle = [...paare.values()];
  const gGewicht = geruest.reduce((a, s) => a + s.gewicht, 0);
  const teile = {
    geruest: n < 3 ? null : gGewicht ? geruest.reduce((a, s) => a + s.gewicht * (s.glieder.filter((g) => g.steht).length / n), 0) / gGewicht : 0,
    plaetze: mittel(alle.map((p) => p.plaetze)), bausteine: mittel(alle.map((p) => p.bausteine)),
  };
  const gw = GRENZEN.gewichte, da = Object.keys(gw).filter((k) => teile[k] !== null), gesamt = da.reduce((a, k) => a + gw[k] * teile[k], 0) / da.reduce((a, k) => a + gw[k], 0);
  const uebergaenge = seiten.slice(1).map((s, i) => ({ von: i, nach: i + 1, ...uebergangPlanen(seiten[i], s, paare.get(`${i}-${i + 1}`), { ausloeser: ausloeser[i + 1] }) }));

  const befunde = [], nenn = (g) => seiten[g.seite].name;
  for (const s of geruest) {
    // Ein anderes Bild (etwa eine Figur in neuer Haltung) darf anders liegen.
    const versetzt = s.glieder.filter((g) => !g.steht && (s.rolle !== "bild" || g.gleich)), klein = versetzt.filter((g) => Math.max(Math.abs(g.dx), Math.abs(g.dy)) <= GRENZEN.zitternPx), gross = versetzt.filter((g) => !klein.includes(g));
    const ohne = seiten.map((_, i) => i).filter((i) => !s.glieder.some((g) => g.seite === i)), stellen = (l) => l.map((g) => ({ seite: g.seite, el: g.el })), haupt = s.glieder.length - versetzt.length;
    // Ohne Mehrheit gibt es keinen festen Platz, von dem etwas abweicht.
    if (klein.length && haupt > klein.length) befunde.push({ art: "zittert", schwere: "hoch", rang: s.gewicht, text: `${spurName(s)} springt beim Wechseln: auf ${liste(klein.map(nenn))} ${richtung(klein[0].dx, klein[0].dy)} als auf ${liste(s.glieder.filter((g) => g.steht).map(nenn))}.`, vorschlag: "Überall auf denselben Platz setzen. Kleine Sprünge wirken wie ein Fehler.", stellen: stellen(klein), bezug: s.bezug });
    if (gross.length && haupt > gross.length) befunde.push({ art: "wandert", schwere: "mittel", rang: s.gewicht, text: `${spurName(s)} liegt auf ${liste(gross.map(nenn))} woanders (${richtung(gross[0].dx, gross[0].dy)}).`, vorschlag: "Gleichen Platz wie auf den anderen Seiten geben, oder den Wechsel sichtbar bewegen.", stellen: stellen(gross), bezug: s.bezug });
    if (ohne.length && n >= 4 && ohne.length <= n * 0.25 && ["knopf", "eingabe", "titel"].includes(s.rolle)) befunde.push({ art: "fehlt", schwere: "niedrig", rang: s.gewicht, was: spurName(s), vorschlag: "Prüfen, ob das Absicht ist.", stellen: ohne.map((i) => ({ seite: i, el: null })), bezug: s.bezug });
    const anders = s.glieder.filter((g) => g.steht && g.form < 0.7);
    if (anders.length && anders.length < s.glieder.length / 2) befunde.push({ art: "form", schwere: "mittel", rang: s.gewicht, text: `${spurName(s)} sieht auf ${liste(anders.map(nenn))} anders aus als sonst.`, vorschlag: "Denselben Baustein verwenden (Farbe, Ecken, Schrift, Höhe).", stellen: stellen(anders), bezug: s.bezug });
  }
  for (const [rolle, wort, grenze] of [["knopf", "Knöpfe", 5], ["eingabe", "Eingabefelder", 2], ["titel", "Überschriften", 3]]) {
    const g = aussehenZaehlen(seiten, rolle), einzeln = g.filter((x) => x.seiten.length === 1);
    if (g.length > grenze && einzeln.length) befunde.push({ art: "aussehen", schwere: g.length > grenze * 2 ? "hoch" : "mittel", rang: 1, text: `${wort} haben ${g.length} verschiedene Aussehen, ${einzeln.length} davon ${einzeln.length === 1 ? "kommt" : "kommen"} nur auf einer Seite vor (${liste([...new Set(einzeln.map((x) => seiten[x.seiten[0]].name))])}).`, vorschlag: `Auf höchstens ${grenze} festlegen und die Einzelstücke angleichen.`, stellen: einzeln.slice(0, 8).map((x) => x.stellen[0]), bezug: null });
  }
  const jeSeite = seiten.map((_, i) => mittel(naehe[i].filter((__, j) => j !== i))), sortiert = [...jeSeite].sort((a, b) => a - b), median = sortiert[Math.floor(n / 2)];
  const fremd = n >= 4 ? jeSeite.map((v, i) => [v, i]).filter(([v]) => median - v > 0.1).map(([, i]) => i) : [];
  // Eine ganz anders gebaute Seite ist ein Befund, nicht einer je fehlendem Element. Sonst je Seitengruppe zusammenfassen.
  const fehlt = new Map();
  for (const b of befunde.filter((x) => x.art === "fehlt")) { befunde.splice(befunde.indexOf(b), 1); const k = b.stellen.map((s) => s.seite).join(); if (b.stellen.every((s) => fremd.includes(s.seite))) continue; if (fehlt.has(k)) fehlt.get(k).was.push(b.was); else fehlt.set(k, { ...b, was: [b.was] }); }
  for (const { was, ...b } of fehlt.values()) befunde.push({ ...b, text: `${liste(was, 3, "weitere")} ${was.length > 1 ? "fehlen" : "fehlt"} auf ${liste(b.stellen.map((s) => seiten[s.seite].name))}, sonst überall da.` });
  for (const i of fremd) befunde.push({ art: "fremd", schwere: (seiten[i].tiefe ?? 1) === 0 ? "niedrig" : "mittel", rang: 1, text: `${seiten[i].name} ist deutlich anders gebaut als die übrigen Seiten (${Math.round(jeSeite[i] * 100)} statt etwa ${Math.round(median * 100)} von 100).`, vorschlag: (seiten[i].tiefe ?? 1) === 0 ? "Bei einer Startseite kann das gewollt sein." : "Aufbau an die übrigen Seiten angleichen.", stellen: [{ seite: i, el: null }], bezug: null });
  for (const u of uebergaenge) {
    const wo = `${seiten[u.von].name} → ${seiten[u.nach].name}`;
    if (u.bewegungen > GRENZEN.bewegungen) befunde.push({ art: "bewegungen", schwere: "niedrig", rang: 0, text: `Beim Wechsel ${wo} müssten ${u.bewegungen} Dinge in verschiedene Richtungen wandern.`, vorschlag: "Plätze angleichen oder den Inhalt nur überblenden, statt alles einzeln zu bewegen.", stellen: [], paar: [u.von, u.nach] });
    if (u.ueberdeckt) befunde.push({ art: "ueberdeckt", schwere: "niedrig", rang: 0, text: `Beim Wechsel ${wo} würden sich bleibende Elemente auf dem Weg überdecken.`, vorschlag: "Hier überblenden statt bewegen.", stellen: [], paar: [u.von, u.nach] });
  }
  const stufe = { hoch: 0, mittel: 1, niedrig: 2 };
  befunde.sort((a, b) => stufe[a.schwere] - stufe[b.schwere] || b.rang - a.rang);
  const p100 = (x) => (x === null ? null : Math.round(x * 100));
  // Weicht nur die Startseite ab, sagt der Wert der übrigen Seiten mehr.
  const ohneStart = fremd.length === 1 && (seiten[fremd[0]].tiefe ?? 1) === 0 ? { name: seiten[fremd[0]].name, gesamt: seitenVergleichen(seiten.filter((_, i) => i !== fremd[0])).gesamt } : null;
  return {
    ohneStart,
    seiten: seiten.map((s, i) => ({ name: s.name, tiefe: s.tiefe ?? 0, elemente: s.elemente.length, aehnlich: p100(jeSeite[i]) })),
    gesamt: p100(gesamt), teile: { geruest: p100(teile.geruest), plaetze: p100(teile.plaetze), bausteine: p100(teile.bausteine) },
    knopfAussehen: aussehenZaehlen(seiten, "knopf").length, fremd, matrix: naehe.map((z) => z.map(p100)), spuren, uebergaenge, befunde,
    folge: seiten.slice(1).map((_, i) => paare.get(`${i}-${i + 1}`)),
  };
}

const MUSTER = { container: "Karte wächst zur Seite", ebene: "Seite schiebt sich kurz und blendet um", bereich: "Inhalt blendet um, das Gerüst bleibt stehen" };
export const musterName = (m) => MUSTER[m] || m;

/** Kurzbericht als Markdown. */
export function aehnlichkeitMd(e, titel = "Ähnlichkeit der Seiten") {
  const z = [`# ${titel}`, "", `**${e.gesamt} von 100** über ${e.seiten.length} Seiten.`, "", `- Gerüst bleibt stehen: ${e.teile.geruest ?? "–"}`, `- Plätze werden gehalten: ${e.teile.plaetze}`, `- Gleiche Bausteine: ${e.teile.bausteine}`, `- Verschiedene Knopf-Aussehen: ${e.knopfAussehen}`, "", "## Was stört", ""];
  if (!e.befunde.length) z.push("Nichts Auffälliges.");
  for (const b of e.befunde) z.push(`- **${b.schwere}** (${b.art}): ${b.text} ${b.vorschlag}`);
  z.push("", "## Empfohlene Übergänge", "");
  for (const u of e.uebergaenge) z.push(`- ${e.seiten[u.von].name} → ${e.seiten[u.nach].name}: ${musterName(u.muster)}, ${u.dauer} ms`);
  return z.join("\n");
}
