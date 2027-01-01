// LeifUI Raum & Knöpfe – reine Logik (kein Netz, keine Dateien): Geräteprofile, wo Leerraum sein darf,
// was zusammenrückt und was Abstand braucht, wie groß Knöpfe sein sollen.
// Marken wie überall in LeifUI: ● in Studien gemessen, ◐ Modell oder Übertragung, ○ Annahme bzw. Richtlinie.
// Belege und Grenzen: EVIDENZ.md, Abschnitt „Raum und Knöpfe“.
import { einzeilig, mdText } from "./seitentext.mjs";

/** Sehabstand: Handy gemessen (Bababekova 2011), PC gemessen (Charness 2008), Tablet und Laptop Annahmen. */
export const PROFILE = Object.freeze({
  handy: { name: "Handy", vw: 390, vh: 844, pxProMm: 6.04, sehabstandMm: 340, touch: true, finger: "daumen", randMin: 12, randMax: 32 },
  tablet: { name: "Tablet", vw: 820, vh: 1180, pxProMm: 5.2, sehabstandMm: 400, touch: true, finger: "finger", randMin: 20, randMax: null },
  laptop: { name: "Laptop", vw: 1440, vh: 900, pxProMm: 4.5, sehabstandMm: 550, touch: false, finger: null, randMin: 24, randMax: null },
  pc: { name: "PC", vw: 1920, vh: 1080, pxProMm: 3.6, sehabstandMm: 650, touch: false, finger: null, randMin: 32, randMax: null },
});

export const geraetFuerBreite = (vw) => (vw < 600 ? "handy" : vw < 1024 ? "tablet" : vw < 1680 ? "laptop" : "pc");

export function profil(geraet = "handy") {
  const p = PROFILE[geraet];
  if (!p) throw new Error(`Unbekanntes Gerät „${geraet}“ (${Object.keys(PROFILE).join(", ")}).`);
  return p;
}

/** Steigung des Gesetzes der Nähe an Punktgittern (Kubovy & Gepshtein, Abb. 14: s = −7,63). */
export const STEILHEIT = 7.63;
/** Zwischen Gruppen mindestens so viel mehr Abstand wie innen. Bei 1,5 zieht der fremde Nachbar noch 2 % (s = 7,63) bis 8 % (s = 5). */
export const GRUPPEN_VERHAELTNIS = 1.5;
/** Anziehung des fremden Nachbarn im Verhältnis zum eigenen (1 = gleich stark). */
export const anziehung = (innen, aussen) => (innen > 0 ? Math.exp(-STEILHEIT * (aussen / innen - 1)) : 0);

/** Streuung des Tipppunkts (mm): σ² = α·Maß² + σa². Bi & Zhai, UIST 2016, Tabelle 1. */
export const STREUUNG = Object.freeze({
  daumen: { ax: 0.0073, sx: 1.349, ay: 0.0113, sy: 1.179 },
  finger: { ax: 0.0075, sx: 1.296, ay: 0.0108, sy: 1.153 },
});
/** Die Studie prüfte Ziele bis 10 mm; darüber wird nicht weiter hochgerechnet. */
const MASS_MAX_MM = 10;

export const GRENZEN = Object.freeze({
  zielMinMm: 9.2, // Parhi 2006
  zielUeblichPx: 44, // Apple HIG, WCAG 2.5.5
  zielRechtPx: 24, // WCAG 2.2 SC 2.5.8
  zielMaxMm: 22, // ANSI/HFES 100-2007, Colle & Hiszem 2004, Chen 2013
  mausMaxBreite: 480, // Annahme
  mausMaxHoehe: 64, // Annahme
  gefahrMm: 4, // Annahme
  gefahrMausPx: 16, // Annahme
  sehwinkelGrad: 5, // Tullis: Gruppen bis 5° werden am schnellsten durchsucht
  fehlgriff: 0.01, // Annahme: mehr als 1 von 100 Tipps trifft den Nachbarn
  fehlgriffGefahr: 0.001, // Annahme: bei Löschen & Co. schon 1 von 1000
});

export const sehwinkelMm = (grad, abstandMm) => 2 * abstandMm * Math.tan((grad * Math.PI) / 360);
export const nahMaxPx = (p) => Math.round(sehwinkelMm(GRENZEN.sehwinkelGrad, p.sehabstandMm) * p.pxProMm);
export const zielMinPx = (p) => (p.touch ? Math.round(GRENZEN.zielMinMm * p.pxProMm) : GRENZEN.zielRechtPx);
export const gefahrMinPx = (p) => (p.touch ? Math.round(GRENZEN.gefahrMm * p.pxProMm) : GRENZEN.gefahrMausPx);

// ── Rechtecke ──
const x2 = (b) => b.x + b.w, y2 = (b) => b.y + b.h;
const dx = (a, b) => Math.max(0, b.x - x2(a), a.x - x2(b));
const dy = (a, b) => Math.max(0, b.y - y2(a), a.y - y2(b));
export const abstand = (a, b) => Math.hypot(dx(a, b), dy(a, b));
const ueberlappt = (a, b) => Math.min(x2(a), x2(b)) - Math.max(a.x, b.x) > 1 && Math.min(y2(a), y2(b)) - Math.max(a.y, b.y) > 1;
const median = (z) => { const s = [...z].sort((a, b) => a - b); return s.length ? (s[Math.floor((s.length - 1) / 2)] + s[Math.ceil((s.length - 1) / 2)]) / 2 : 0; };
const auf4 = (v) => Math.ceil(v / 4) * 4;
const r1 = (v) => Math.round(v * 10) / 10;
const de = (v) => String(r1(v)).replace(".", ",");

function erf(x) {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return x < 0 ? -y : y;
}
const phi = (z) => (1 + erf(z / Math.SQRT2)) / 2;

/** Wahrscheinlichkeit, dass ein auf die Mitte von `ziel` gemünzter Tipp im Rechteck `nachbar` landet. */
export function fehlgriff(ziel, nachbar, { pxProMm = PROFILE.handy.pxProMm, finger = "daumen" } = {}) {
  const k = STREUUNG[finger] || STREUUNG.daumen;
  const w = Math.min(ziel.w / pxProMm, MASS_MAX_MM), h = Math.min(ziel.h / pxProMm, MASS_MAX_MM);
  const sx = Math.sqrt(k.ax * w * w + k.sx * k.sx), sy = Math.sqrt(k.ay * h * h + k.sy * k.sy);
  const cx = ziel.x + ziel.w / 2, cy = ziel.y + ziel.h / 2;
  const zx = (v) => (v - cx) / pxProMm / sx, zy = (v) => (v - cy) / pxProMm / sy;
  return (phi(zx(x2(nachbar))) - phi(zx(nachbar.x))) * (phi(zy(y2(nachbar))) - phi(zy(nachbar.y)));
}

/** Die Sollwerte eines Geräts als Tabelle: die Antwort auf „wie groß, wie weit, wie viel“. */
export function regelbuch(geraet = "handy") {
  const p = profil(geraet), mm = (px) => `${px} px (${de(px / p.pxProMm)} mm)`;
  const z = [
    ["Knopf, Mindestmaß je Seite", p.touch ? `${mm(zielMinPx(p))}; nie unter ${GRENZEN.zielRechtPx} px` : mm(GRENZEN.zielRechtPx), p.touch ? "● Parhi 2006 · ○ WCAG 2.5.8" : "○ WCAG 2.5.8"],
    ["Knopf, sinnvolles Höchstmaß", p.touch ? `nicht beide Seiten über ${mm(Math.round(GRENZEN.zielMaxMm * p.pxProMm))}; volle Breite ist erlaubt` : `Breite ${GRENZEN.mausMaxBreite} px, Höhe ${GRENZEN.mausMaxHoehe} px`, p.touch ? "◐ Colle & Hiszem 2004, ANSI/HFES 100 (übertragen)" : "○ Annahme"],
    ["Löschen neben anderem Knopf", `mindestens ${mm(gefahrMinPx(p))}`, "○ Annahme (Schutz vor Versehen)"],
    ["Zusammengehöriges (Feld und Abschicken)", `höchstens ${mm(nahMaxPx(p))} auseinander (${GRENZEN.sehwinkelGrad}° bei ${p.sehabstandMm / 10} cm)`, "◐ Tullis 1983, übertragen"],
    ["Zwischen zwei Gruppen", `mindestens ${de(GRUPPEN_VERHAELTNIS)}-mal der Abstand innerhalb`, "◐ Kubovy u. a. 1998"],
    ["Seitenrand", p.randMax ? `${p.randMin} bis ${p.randMax} px` : `mindestens ${p.randMin} px; mehr ist erlaubt, wenn links und rechts gleich`, "○ Annahme (nah an Material 3)"],
    ["Leerraum auf einer Seite", p.randMax ? "erlaubt: linksbündiger Text darf rechts frei lassen" : "nicht über 30 % der Breite, wenn die andere Seite viel schmaler ist", "○ Annahme"],
    ["Leere Fläche im Inhalt", `Loch ab ${mm(nahMaxPx(p))} in beiden Richtungen, außer am Zeilen- oder Spaltenende und spiegelbildlich (Zentrierung)`, "○ Annahme"],
  ];
  return z.map(([regel, wert, beleg]) => ({ regel, wert, beleg }));
}

export const regelbuchMd = (geraet) => {
  const p = profil(geraet);
  return `### ${p.name} (${p.vw} × ${p.vh} px, ${p.touch ? "Finger" : "Maus"})\n\n| Regel | Sollwert | Beleg |\n|---|---|---|\n${regelbuch(geraet).map((r) => `| ${r.regel} | ${r.wert} | ${r.beleg} |`).join("\n")}`;
};

// ── Leere Flächen ──
const ZELLE = 8;
const HOEHE_MAX = 12000;
const INHALT = new Set(["text", "knopf", "link", "feld", "bild", "beschriftung"]);

/** Größtes leeres Rechteck (in Zellen) mit mindestens minB × minH, über Histogramm je Zeile. */
function groesstesLeeres(belegt, breit, hoch, minB, minH) {
  const h = new Array(breit).fill(0);
  let beste = null;
  for (let y = 0; y < hoch; y++) {
    for (let x = 0; x < breit; x++) h[x] = belegt[y * breit + x] ? 0 : h[x] + 1;
    const stapel = [];
    for (let x = 0; x <= breit; x++) {
      const jetzt = x < breit ? h[x] : 0;
      let start = x;
      while (stapel.length && stapel.at(-1)[1] >= jetzt) {
        const [s, hh] = stapel.pop();
        if (x - s >= minB && hh >= minH && (!beste || (x - s) * hh > beste.b * beste.h)) beste = { x: s, y: y - hh + 1, b: x - s, h: hh };
        start = s;
      }
      stapel.push([start, jetzt]);
    }
  }
  return beste;
}

/**
 * Sucht große Löcher im Inhaltsbereich. Erlaubt sind sie am Ende einer Zeile oder Spalte (auf genau einer Seite
 * folgt nichts mehr: Flattersatz) und spiegelbildlich zur Mittelachse (Zentrierung). Steht links und rechts nichts,
 * ist es eine zu große Abschnittslücke.
 */
export function loecher(blaetter, rahmen, minPx, hoechstens = 6) {
  const breit = Math.ceil(rahmen.w / ZELLE), hoch = Math.ceil(Math.min(rahmen.h, HOEHE_MAX) / ZELLE);
  if (breit < 1 || hoch < 1) return [];
  const belegt = new Uint8Array(breit * hoch);
  for (const { box } of blaetter) {
    const a = Math.max(0, Math.floor((box.x - rahmen.x) / ZELLE)), b = Math.min(breit, Math.ceil((x2(box) - rahmen.x) / ZELLE));
    const c = Math.max(0, Math.floor((box.y - rahmen.y) / ZELLE)), d = Math.min(hoch, Math.ceil((y2(box) - rahmen.y) / ZELLE));
    for (let y = c; y < d; y++) belegt.fill(1, y * breit + a, y * breit + b);
  }
  const original = belegt.slice(), min = Math.max(1, Math.floor(minPx / ZELLE)), funde = [];
  for (let n = 0; n < hoechstens; n++) {
    const f = groesstesLeeres(belegt, breit, hoch, min, min);
    if (!f) break;
    for (let y = f.y; y < f.y + f.h; y++) belegt.fill(1, y * breit + f.x, y * breit + f.x + f.b);
    const box = { x: rahmen.x + f.x * ZELLE, y: rahmen.y + f.y * ZELLE, w: f.b * ZELLE, h: f.h * ZELLE };
    /** Folgt neben dem Rechteck (fast) nichts mehr? */
    const offen = (von, bis) => {
      let zeilen = 0;
      for (let y = f.y; y < f.y + f.h; y++) for (let x = von; x < bis; x++) if (original[y * breit + x]) { zeilen++; break; }
      return zeilen <= 0.1 * f.h;
    };
    const links = offen(0, f.x), rechts = offen(f.x + f.b, breit);
    let grund = null;
    if (f.y + f.h >= hoch) grund = "Spaltenende";
    else if (links !== rechts) grund = "Zeilen- oder Spaltenende";
    else if (f.x + f.b <= breit / 2 + 1 || f.x >= breit / 2 - 1) {
      let leer = 0;
      for (let y = f.y; y < f.y + f.h; y++) for (let x = breit - f.x - f.b; x < breit - f.x; x++) if (x >= 0 && x < breit && !original[y * breit + x]) leer++;
      if (leer >= 0.8 * f.b * f.h) grund = "spiegelbildlich (Zentrierung)";
    }
    funde.push({ box, erlaubt: grund, band: links && rechts });
  }
  return funde;
}

// ── Prüfung ──
function baum(knoten) {
  const kinder = knoten.map(() => []);
  knoten.forEach((k, i) => { if (k.p >= 0) kinder[k.p].push(i); });
  /** Hüllen ohne eigene Fläche mit nur einem Kind sind unsichtbar: das Kind steht für sie. */
  const wirksam = (i) => { while (knoten[i].art === "block" && !knoten[i].flaeche && !knoten[i].trenn && kinder[i].length === 1) i = kinder[i][0]; return i; };
  return { kinder, wirksam };
}

const kennung = (art, sel) => { let h = 0; for (const c of `${art}|${sel}`) h = (h * 31 + c.charCodeAt(0)) >>> 0; return `${art}-${h.toString(36)}`; };
const rang = { fehler: 3, warnung: 2, hinweis: 1 };

/** Abstand schaffen: Der zweite Knopf rückt in der Richtung weg, in der er vom ersten liegt. */
function wegRuecken(a, b, px) {
  const waagerecht = dx(a.box, b.box) >= dy(a.box, b.box);
  const zweit = (waagerecht ? a.box.x <= b.box.x : a.box.y <= b.box.y) ? b : a;
  return [{ selektor: zweit.sel, eigenschaft: waagerecht ? "margin-left" : "margin-top", wert: `${px}px` }];
}

/**
 * @param {{vw:number, vh:number, knoten:object[]}} messung aus raumMessen()
 * @param {{geraet?:string}} [o]
 */
export function raumPruefen(messung, { geraet = geraetFuerBreite(messung.vw) } = {}) {
  const p = profil(geraet), vw = messung.vw;
  // Namen und Selektoren kommen von der geprüften Seite: eine Zeile, ohne Steuer- und unsichtbare Zeichen.
  const knoten = (messung.knoten || []).map((k) => ({ ...k, sel: einzeilig(k.sel, 1000), ...(k.name == null ? {} : { name: einzeilig(k.name, 60) }) }));
  const { kinder, wirksam } = baum(knoten);
  const befunde = [], erlaubt = [];
  const melde = (art, stufe, marke, sel, box, text, korrektur = null) => befunde.push({ id: kennung(art, `${sel}|${box.x}|${box.y}`), art, stufe, marke, selektor: sel, box, text, korrektur });

  const ziele = knoten.filter((k) => k.art === "knopf" || k.art === "feld");
  const knoepfe = knoten.filter((k) => k.art === "knopf");

  // ── Größe ──
  for (const k of ziele) {
    const klein = Math.min(k.box.w, k.box.h), name = k.name ? `„${k.name}“` : k.sel;
    const masse = `${de(k.box.w)} × ${de(k.box.h)} px`;
    const groesser = (px) => [...(k.box.h < px ? [{ selektor: k.sel, eigenschaft: "min-height", wert: `${px}px` }] : []), ...(k.box.w < px ? [{ selektor: k.sel, eigenschaft: "min-width", wert: `${px}px` }] : [])];
    // WCAG-Ausnahme: ein 24-px-Kreis um die Mitte berührt kein anderes Ziel.
    const mitte = { x: k.box.x + k.box.w / 2, y: k.box.y + k.box.h / 2, w: 0, h: 0 };
    const frei = ziele.every((o) => o === k || abstand(mitte, o.box) >= GRENZEN.zielRechtPx / 2);
    // Mit der Maus ist ein kleines Ziel mit genug Platz ringsum zulässig: keine Meldung.
    if (klein < GRENZEN.zielRechtPx && !(frei && !p.touch)) melde("ziel-klein", !frei && p.touch ? "fehler" : "warnung", "○", k.sel, k.box, `${name} ist ${masse}, unter 24 px (WCAG 2.5.8)${frei ? ", nur durch den freien Platz ringsum zulässig" : ""}.`, groesser(zielMinPx(p)));
    else if (p.touch && klein < GRENZEN.zielUeblichPx) melde("ziel-klein", "warnung", "●", k.sel, k.box, `${name} ist ${masse} (${de(klein / p.pxProMm)} mm): deutlich unter ${de(GRENZEN.zielMinMm)} mm.`, groesser(zielMinPx(p)));
    // Nach Wichtigkeit: Ab 44 px genügt Nebensachen; die Hauptaktion soll das gemessene Maß erreichen.
    else if (p.touch && (k.haupt || k.absenden) && klein < zielMinPx(p) - 0.5) melde("ziel-klein", "hinweis", "●", k.sel, k.box, `Hauptaktion ${name} ist ${masse}: brauchbar, aber erst ab ${de(GRENZEN.zielMinMm)} mm sinkt die Fehlerquote auf unter 3 %.`, groesser(zielMinPx(p)));
    if (k.art !== "knopf" || k.karte) continue;
    if (p.touch && klein / p.pxProMm > GRENZEN.zielMaxMm) melde("ziel-gross", "hinweis", "◐", k.sel, k.box, `${name} ist ${masse}: über ${GRENZEN.zielMaxMm} mm in beiden Richtungen wird kaum noch besser getroffen (gemessen ohne motorische Einschränkung).`);
    else if (!p.touch && (k.box.w > GRENZEN.mausMaxBreite || k.box.h > GRENZEN.mausMaxHoehe)) melde("ziel-gross", "hinweis", "○", k.sel, k.box, `${name} ist ${masse}: am ${p.name} wirkt das wie eine Fläche, nicht wie ein Knopf.`, k.box.w > GRENZEN.mausMaxBreite ? [{ selektor: k.sel, eigenschaft: "max-width", wert: `${GRENZEN.mausMaxBreite}px` }] : [{ selektor: k.sel, eigenschaft: "max-height", wert: `${GRENZEN.mausMaxHoehe}px` }]);
  }

  // ── Fehlgriffe zwischen Nachbarn (nur Finger) ──
  if (p.touch) for (let i = 0; i < ziele.length; i++) for (let j = i + 1; j < ziele.length; j++) {
    const a = ziele[i], b = ziele[j];
    if (ueberlappt(a.box, b.box) || abstand(a.box, b.box) > 10 * p.pxProMm) continue;
    const ab = fehlgriff(a.box, b.box, p), ba = fehlgriff(b.box, a.box, p);
    // Gefährlich ist nur der Weg vom Harmlosen ins Zerstörende, nicht umgekehrt.
    const gefahr = Boolean(a.gefahr) !== Boolean(b.gefahr);
    const q = !gefahr ? Math.max(ab, ba) : b.gefahr ? ab : ba;
    const grenze = gefahr ? GRENZEN.fehlgriffGefahr : GRENZEN.fehlgriff;
    if (q >= grenze) melde("fehlgriff", gefahr ? "fehler" : "warnung", "◐", b.sel, b.box, `Zwischen „${a.name || a.sel}“ und „${b.name || b.sel}“ geht etwa jeder ${Math.round(1 / q)}. Tipp an den falschen.`, wegRuecken(a, b, auf4(abstand(a.box, b.box) + 2 * p.pxProMm)));
  }

  // ── Gefährliches braucht Abstand und darf nicht wie die Hauptaktion aussehen ──
  for (const g of knoepfe.filter((k) => k.gefahr)) {
    const andere = knoepfe.filter((k) => !k.gefahr && !ueberlappt(g.box, k.box)).map((k) => [abstand(g.box, k.box), k]).sort((a, b) => a[0] - b[0])[0];
    if (!andere) continue;
    const [d, n] = andere;
    if (d < gefahrMinPx(p) - 0.5) melde("gefahr-nah", "warnung", "○", g.sel, g.box, `„${g.name}“ steht ${de(d)} px neben „${n.name}“; Soll mindestens ${gefahrMinPx(p)} px (oder Rückfrage bzw. Rückgängig).`, wegRuecken(n, g, auf4(gefahrMinPx(p))));
    if (g.haupt && n.p === g.p && !n.haupt) melde("gefahr-auffaellig", "hinweis", "○", g.sel, g.box, `„${g.name}“ ist auffälliger als „${n.name}“: Das Zerstörende wirkt wie die Hauptaktion.`);
  }

  // ── Zusammengehöriges: Abschicken beim Formular, Beschriftung beim eigenen Feld ──
  const felder = knoten.filter((k) => k.art === "feld");
  for (const k of knoepfe.filter((x) => x.absenden && x.form != null && !x.fest)) {
    const eigene = felder.filter((f) => f.form === k.form);
    if (!eigene.length) continue;
    const d = Math.min(...eigene.map((f) => abstand(f.box, k.box)));
    if (d > nahMaxPx(p)) melde("knopf-weit", "warnung", "◐", k.sel, k.box, `„${k.name}“ steht ${Math.round(d)} px vom letzten Feld entfernt; Zusammengehöriges höchstens ${nahMaxPx(p)} px.`);
  }
  for (const l of knoten.filter((k) => k.art === "beschriftung" && k.fuer != null)) {
    const eigen = knoten[l.fuer];
    if (!eigen) continue;
    const d = abstand(l.box, eigen.box);
    const fremd = felder.filter((f) => f !== eigen).map((f) => [abstand(l.box, f.box), f]).sort((a, b) => a[0] - b[0])[0];
    if (fremd && fremd[0] < d * GRUPPEN_VERHAELTNIS - 0.5) melde("beschriftung-nah", "warnung", "◐", l.sel, l.box, `„${l.name}“ ist ${de(d)} px vom eigenen Feld entfernt, aber ${de(fremd[0])} px vom fremden: Sie liest sich zum falschen Feld.`, [{ selektor: l.sel, eigenschaft: "margin-top", wert: `${auf4(d * GRUPPEN_VERHAELTNIS + 4)}px` }]);
  }

  // ── Gesetz der Nähe: zwischen Gruppen klar mehr Platz als innen ──
  const gruppenKinder = (i) => kinder[i].map(wirksam);
  const istGruppe = (i) => knoten[i].art === "block" && kinder[i].length >= 2;
  const innen = (i) => { const z = gruppenKinder(i); return median(z.map((a) => Math.min(...z.filter((b) => b !== a).map((b) => abstand(knoten[a].box, knoten[b].box))))); };
  /** Beginnt der Block (in Leserichtung) mit Überschrift oder Trennlinie? Dann trennt das zusätzlich zum Abstand. */
  const mitKopf = (i) => {
    for (;;) {
      if (knoten[i].kopf || knoten[i].trenn) return true;
      if (!kinder[i].length) return false;
      i = [...kinder[i]].sort((a, b) => knoten[a].box.y - knoten[b].box.y || knoten[a].box.x - knoten[b].box.x)[0];
    }
  };
  knoten.forEach((eltern, i) => {
    if (eltern.art !== "block") return;
    const z = gruppenKinder(i);
    const unklar = [];
    for (const a of z.filter(istGruppe)) {
      const nachbar = z.filter((b) => b !== a).map((b) => [abstand(knoten[a].box, knoten[b].box), b]).sort((x, y) => x[0] - y[0])[0];
      if (!nachbar || !istGruppe(nachbar[1])) continue;
      const [d, b] = nachbar;
      // Sichtbare Fläche oder Linie trennt stärker als Abstand (gemeinsame Region, Palmer 1992).
      if ([a, b].some((n) => knoten[n].flaeche || knoten[n].trenn)) continue;
      const hinten = [a, b].sort((m, n) => knoten[m].box.y - knoten[n].box.y || knoten[m].box.x - knoten[n].box.x)[1];
      if (mitKopf(hinten)) continue;
      const drin = Math.max(innen(a), innen(b));
      if (drin > 0 && d < drin * GRUPPEN_VERHAELTNIS - 0.5) unklar.push({ a, b, d, drin });
    }
    if (!unklar.length) return;
    const schlimm = unklar.sort((x, y) => x.d / x.drin - y.d / y.drin)[0];
    const zweit = [schlimm.a, schlimm.b].sort((m, n) => knoten[m].box.y - knoten[n].box.y || knoten[m].box.x - knoten[n].box.x)[1];
    const nebeneinander = dx(knoten[schlimm.a].box, knoten[schlimm.b].box) > dy(knoten[schlimm.a].box, knoten[schlimm.b].box);
    melde("gruppe-unklar", "warnung", "◐", knoten[zweit].sel, knoten[zweit].box, `Zwischen zwei Gruppen ${de(schlimm.d)} px, innerhalb ${de(schlimm.drin)} px: Der fremde Nachbar zieht ${Math.round(Math.min(1, anziehung(schlimm.drin, schlimm.d)) * 100)} % so stark wie der eigene. Soll mindestens ${auf4(schlimm.drin * GRUPPEN_VERHAELTNIS)} px.`, [{ selektor: knoten[zweit].sel, eigenschaft: nebeneinander ? "margin-left" : "margin-top", wert: `${auf4(schlimm.drin * GRUPPEN_VERHAELTNIS)}px` }]);
  });

  // ── Ränder und Löcher ──
  const blaetter = knoten.filter((k) => INHALT.has(k.art) && !k.fest);
  const lesbar = blaetter.filter((k) => k.art !== "bild");
  const raender = lesbar.length ? { links: r1(Math.min(...lesbar.map((k) => k.box.x))), rechts: r1(vw - Math.max(...lesbar.map((k) => x2(k.box)))) } : null;
  let leer = null, flaechen = [];
  if (raender) {
    const { links, rechts } = raender;
    // Markiert wird die Stelle selbst: das randnächste Element oder der leere Streifen.
    const amRand = links <= rechts ? lesbar.reduce((m, k) => (k.box.x < m.box.x ? k : m)) : lesbar.reduce((m, k) => (x2(k.box) > x2(m.box) ? k : m));
    const streifen = { x: 0, y: 0, w: links, h: messung.vh };
    const eng = Math.min(links, rechts);
    if (eng < p.randMin - 0.5) melde("rand-eng", eng < 8 ? "warnung" : "hinweis", "○", "body", amRand.box, `Inhalt steht ${de(Math.max(0, eng))} px vom Seitenrand; am ${p.name} mindestens ${p.randMin} px.`, [{ selektor: "body", eigenschaft: "padding-inline", wert: `${p.randMin}px` }]);
    // Zentrierte, schmale Inhalte (Anmeldung, Startbild) sind kein verschenkter Rand.
    else if (p.randMax && links > p.randMax && rechts > p.randMax && vw - links - rechts > 0.6 * vw) melde("rand-breit", "hinweis", "○", "body", streifen, `Seitenränder ${de(links)} und ${de(rechts)} px: am ${p.name} verschenkter Platz (höchstens ${p.randMax} px).`);
    // Nur ab Tablet: Auf dem Handy ist freier Platz rechts neben linksbündigem Text normal.
    if (!p.randMax) {
      // Sichtbare Karten und Flächen füllen den Platz mit, randlose Balken sagen darüber nichts.
      const sichtbar = [...lesbar, ...knoten.filter((k) => k.art === "block" && (k.flaeche || k.trenn) && !k.fest && k.box.w < 0.98 * vw)];
      const l = Math.min(...sichtbar.map((k) => k.box.x)), r = vw - Math.max(...sichtbar.map((k) => x2(k.box)));
      const leererStreifen = l >= r ? { x: 0, y: 0, w: l, h: messung.vh } : { x: vw - r, y: 0, w: r, h: messung.vh };
      if (Math.max(l, r) > 0.3 * vw && Math.abs(l - r) > 0.2 * vw) melde("leerraum-einseitig", "warnung", "○", "body", leererStreifen, `Leerraum links ${Math.round(l)} px, rechts ${Math.round(r)} px: Der Inhalt hängt auf einer Seite. Mittig setzen oder den Platz nutzen.`);
      else if (Math.min(l, r) > 2 * p.randMin) erlaubt.push(`Außenraum ${Math.round(l)} px links, ${Math.round(r)} px rechts: gleichmäßig, er begrenzt die Zeilenlänge.`);
    }
    const alleX = blaetter.map((k) => k.box);
    const oben = Math.min(...alleX.map((b) => b.y)), unten = Math.max(...alleX.map((b) => y2(b)));
    // Spiegelachse ist die Fenstermitte, wenn der Inhalt mittig steht.
    const rahmen = { x: Math.max(0, links), y: oben, w: vw - Math.max(0, links) - Math.max(0, rechts), h: unten - oben };
    flaechen = loecher(blaetter, rahmen, nahMaxPx(p));
    for (const f of flaechen) {
      if (f.erlaubt) erlaubt.push(`Leere Fläche ${Math.round(f.box.w)} × ${Math.round(f.box.h)} px: ${f.erlaubt}.`);
      else melde("leerraum-loch", "warnung", "○", "body", f.box, f.band ? `${Math.round(f.box.h)} px Leere zwischen zwei Abschnitten: Das Folgende wirkt abgehängt. Nachrücken.` : `Loch von ${Math.round(f.box.w)} × ${Math.round(f.box.h)} px mitten im Inhalt: Inhalt nachrücken oder die Fläche bewusst einem Bereich geben.`);
    }
    const voll = blaetter.reduce((s, { box }) => s + Math.max(0, Math.min(x2(box), vw) - Math.max(box.x, 0)) * Math.max(0, Math.min(y2(box), messung.vh) - Math.max(box.y, 0)), 0);
    leer = Math.max(0, Math.round((1 - voll / (vw * messung.vh)) * 100));
  }

  befunde.sort((a, b) => rang[b.stufe] - rang[a.stufe] || a.box.y - b.box.y);
  return { geraet, breite: vw, befunde, erlaubt, raender, leerProzent: leer, loecher: flaechen };
}

export const ART_TITEL = Object.freeze({
  "ziel-klein": "Knopf zu klein", "ziel-gross": "Knopf größer als nützlich", fehlgriff: "Nachbarn zu dicht zum Treffen",
  "gefahr-nah": "Löschen zu nah", "gefahr-auffaellig": "Löschen zu auffällig", "knopf-weit": "Knopf zu weit weg",
  "beschriftung-nah": "Beschriftung beim falschen Feld", "gruppe-unklar": "Gruppen verschwimmen", "rand-eng": "Rand zu eng",
  "rand-breit": "Rand verschenkt Platz", "leerraum-einseitig": "Leerraum einseitig", "leerraum-loch": "Loch im Inhalt",
});

/** Für eine Code-Spanne: Ein Backtick aus der Seite darf sie nicht beenden. */
const css = (k) => einzeilig(k.map((d) => `${d.selektor} { ${d.eigenschaft}: ${d.wert}; }`).join(" "), 1200).replace(/`/g, "");

export function raumMd(e, { url = "" } = {}) {
  const p = profil(e.geraet);
  const z = [`# LeifUI Raum und Knöpfe – ${p.name} (${e.breite} px)`, "", url ? `Seite: ${mdText(url)}` : "", `${e.befunde.length} Befunde. ● in Studien gemessen · ◐ Modell oder Übertragung · ○ Annahme oder Richtlinie.`];
  const arten = [...new Set(e.befunde.map((b) => b.art))];
  for (const art of arten) {
    const liste = e.befunde.filter((b) => b.art === art);
    z.push("", `## ${ART_TITEL[art] || art} (${liste.length})`, "");
    for (const b of liste.slice(0, 8)) {
      z.push(`- ${b.marke} ${b.stufe}: ${mdText(b.text)}`);
      if (b.korrektur?.length) z.push(`  - ${b.geprueft ? "im Browser geprüft" : "Vorschlag"}: \`${css(b.geprueft || b.korrektur)}\``);
    }
    if (liste.length > 8) z.push(`- … ${liste.length - 8} weitere (siehe JSON)`);
  }
  if (e.erlaubt.length) z.push("", "## Leerraum, der bleiben darf", "", ...e.erlaubt.slice(0, 8).map((t) => `- ${t}`));
  if (e.leerProzent != null) z.push("", `Erster Bildschirm: ${e.leerProzent} % ohne Inhalt (nur Kenngröße, keine Grenze: dafür ist die Beleglage zu dünn).`);
  z.push("", `## Sollwerte ${p.name}`, "", ...regelbuchMd(e.geraet).split("\n").slice(2));
  return z.filter((x, i, a) => x !== "" || a[i - 1] !== "").join("\n");
}
