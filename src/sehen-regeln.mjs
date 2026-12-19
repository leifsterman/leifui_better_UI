// LeifUI Sehen – reine Logik: Sichtweisen simulieren, Ersatzfarben berechnen, verwechselbare Farben finden.
// Farbfehlsicht: Matrizen aus der Veröffentlichung von Machado, Oliveira und Fernandes (2009), Beiblatt der Autoren:
// https://www.inf.ufrgs.br/~oliveira/pubs_files/CVD_Simulation/CVD_Simulation.html (Schwere 1,0 und 0,6, lineares RGB).
// Unschärfe, Star und Sonne sind Veranschaulichungen mit angenommenen Werten. Aus ihnen entsteht nie ein Befund.
import { farbeParsen } from "./apca-regeln.mjs";
import { hexZuLab } from "./testpersonen-design.mjs";

const PROTAN = [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998];
const DEUTAN = [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881];
const TRITAN = [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039];
const GRAU = [0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722];

/** Alle Sichtweisen: matrix = Farbfehlsicht, css = Filter, ueber = Fläche über dem Bild. */
export const SICHTEN = [
  { id: "normal", name: "Normal", gruppe: "farbe" },
  { id: "deuteranopie", name: "Grünblind", gruppe: "farbe", matrix: DEUTAN },
  { id: "deuteranomalie", name: "Grünschwach", gruppe: "farbe", matrix: [0.498864, 0.674741, -0.173604, 0.205199, 0.754872, 0.039929, -0.011131, 0.030969, 0.980162] },
  { id: "protanopie", name: "Rotblind", gruppe: "farbe", matrix: PROTAN },
  { id: "protanomalie", name: "Rotschwach", gruppe: "farbe", matrix: [0.38545, 0.769005, -0.154455, 0.100526, 0.829802, 0.069673, -0.007442, -0.02219, 1.029632] },
  { id: "tritanopie", name: "Blaublind", gruppe: "farbe", matrix: TRITAN },
  { id: "tritanomalie", name: "Blauschwach", gruppe: "farbe", matrix: [1.104996, -0.046633, -0.058363, -0.032137, 0.971635, 0.060503, 0.001336, 0.317922, 0.680742] },
  { id: "achromatopsie", name: "Ohne Farben", gruppe: "farbe", matrix: GRAU },
  { id: "unscharf", name: "Ohne Lesebrille", gruppe: "auge", css: "blur(1.6px)" },
  { id: "grauer-star", name: "Grauer Star", gruppe: "auge", css: "blur(1.8px) contrast(.72) sepia(.28)" },
  { id: "gruener-star", name: "Grüner Star", gruppe: "auge", ueber: "radial-gradient(circle at 50% 45%,transparent 0 22%,rgba(20,20,20,.82) 52%,rgba(10,10,10,.95) 100%)" },
  { id: "sonne", name: "Grelle Sonne", gruppe: "umgebung", css: "contrast(.45) brightness(1.4)" },
];

/** SVG mit den Farbfiltern; feColorMatrix rechnet von sich aus in linearem RGB, passend zu den Matrizen. */
export const filterSvg = () => `<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${SICHTEN.filter((s) => s.matrix).map((s) => {
  const m = s.matrix;
  return `<filter id="sicht-${s.id}" color-interpolation-filters="linearRGB"><feColorMatrix values="${m[0]} ${m[1]} ${m[2]} 0 0 ${m[3]} ${m[4]} ${m[5]} 0 0 ${m[6]} ${m[7]} ${m[8]} 0 0 0 0 0 1 0"/></filter>`;
}).join("")}</defs></svg>`;
export const filterCss = (s) => (s.matrix ? `url(#sicht-${s.id})` : s.css || "none");

const linear = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const gamma = (v) => { v = Math.min(1, Math.max(0, v)); return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); };
export const hex = (rgb) => `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`;

/** Farbe, wie sie jemand mit dieser Sicht ungefähr sieht. */
export function farbeSehen(farbe, sichtId) {
  const m = SICHTEN.find((s) => s.id === sichtId)?.matrix, rgb = farbeParsen(farbe);
  if (!m || !rgb) return rgb && hex(rgb);
  const [r, g, b] = rgb.map(linear);
  return hex([0, 3, 6].map((i) => gamma(m[i] * r + m[i + 1] * g + m[i + 2] * b)));
}
const abstand = (a, b) => { const p = hexZuLab(a), q = hexZuLab(b); return Math.hypot(p.L - q.L, p.a - q.a, p.b - q.b); };

const helligkeit = (rgb) => { const [r, g, b] = rgb.map(linear); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** WCAG-Kontrast zweier Farben. */
export function kontrastWert(a, b) {
  const [x, y] = [helligkeit(farbeParsen(a)), helligkeit(farbeParsen(b))].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

// OKLab (Björn Ottosson, gemeinfrei): Helligkeit ändern, ohne dass der Farbton kippt.
function zuOklab(rgb) {
  const [r, g, b] = rgb.map(linear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function ausOklab([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
/** Nur die Sättigung sinkt, bis die Farbe darstellbar ist; der Farbton bleibt. */
function inSrgb(L, a, b) {
  for (let c = 1; c > 0.01; c -= 0.04) { const v = ausOklab([L, a * c, b * c]); if (v.every((x) => x >= -0.0005 && x <= 1.0005)) return hex(v.map(gamma)); }
  return hex(ausOklab([L, 0, 0]).map(gamma));
}

/**
 * Nächstliegende Textfarbe, die den Kontrast erreicht. Passt eine eigene Farbe des Projekts fast genauso gut, gewinnt sie.
 * @param {{ text, grund, ziel?: number, palette?: {name:string, wert:string}[] }} o
 * @returns {{ farbe: string, verhaeltnis: number, name: string|null, erreicht: boolean }|null}
 */
export function ersatzFarbe({ text, grund, ziel = 4.5, palette = [] }) {
  const t = farbeParsen(text), g = farbeParsen(grund);
  if (!t || !g) return null;
  const [L, a, b] = zuOklab(t), weite = (f) => { const [x, y, z] = zuOklab(farbeParsen(f)); return Math.hypot(x - L, y - a, z - b); };
  const kandidaten = [];
  for (const richtung of [-1, 1]) for (let i = 0; i <= 200; i++) {
    const l = L + richtung * i * 0.005;
    if (l < 0 || l > 1) break;
    const farbe = inSrgb(l, a, b);
    if (kontrastWert(farbe, g) >= ziel) { kandidaten.push({ farbe, weite: weite(farbe), name: null }); break; }
  }
  kandidaten.sort((x, y) => x.weite - y.weite);
  const bunt = Math.hypot(a, b) > 0.05;
  const eigene = palette.map((p) => ({ name: p.name, rgb: farbeParsen(p.wert) })).filter((p) => p.rgb && kontrastWert(p.rgb, g) >= ziel)
    .filter((p) => { const [, x, y] = zuOklab(p.rgb); const c = Math.hypot(x, y); return bunt ? c > 0.03 && (x * a + y * b) / (c * Math.hypot(a, b)) > 0.94 : c < 0.05; }) // gleicher Farbton (± 20°) oder beide grau
    .map((p) => ({ name: p.name, farbe: hex(p.rgb), weite: weite(hex(p.rgb)) })).sort((x, y) => x.weite - y.weite)[0];
  const beste = eigene && (!kandidaten[0] || eigene.weite <= kandidaten[0].weite + 0.1) ? eigene : kandidaten[0];
  if (beste) return { farbe: beste.farbe, name: beste.name, verhaeltnis: Math.floor(kontrastWert(beste.farbe, g) * 100) / 100, erreicht: true };
  const farbe = kontrastWert("#000000", g) > kontrastWert("#ffffff", g) ? "#000000" : "#ffffff";
  return { farbe, name: null, verhaeltnis: Math.floor(kontrastWert(farbe, g) * 100) / 100, erreicht: false };
}

const zahl = (v) => v.toFixed(1).replace(".", ",");
/** Kontrastfehler mit fertiger Ersatzfarbe, je Farbpaar einmal. mindest wie in der Persona (Standard WCAG AA). */
export function kontrastKorrekturen(kontraste = [], { mindest = 4.5, tokens = [] } = {}) {
  const palette = tokens.filter((t) => t.art === "farbe" && t.wert), paare = new Map();
  for (const k of kontraste) {
    const ziel = k.gross ? Math.min((3 * mindest) / 4.5, 4.5) : mindest;
    if (!farbeParsen(k.textFarbe) || !farbeParsen(k.grundFarbe) || k.verhaeltnis >= ziel) continue;
    const s = `${k.textFarbe}|${k.grundFarbe}|${ziel}`, p = paare.get(s) || { ...k, ziel, anzahl: 0 };
    p.anzahl++; paare.set(s, p);
  }
  if (!paare.size) return [];
  const aenderungen = [...paare.values()].sort((x, y) => y.anzahl - x.anzahl).slice(0, 10).map((p) => {
    const e = ersatzFarbe({ text: p.textFarbe, grund: p.grundFarbe, ziel: p.ziel, palette });
    return { wo: `„${p.text}“${p.selektor ? ` (${p.selektor})` : ""}${p.anzahl > 1 ? ` und ${p.anzahl - 1} weitere` : ""}`, von: `${hex(farbeParsen(p.textFarbe))} auf ${hex(farbeParsen(p.grundFarbe))} (${zahl(p.verhaeltnis)}:1)`,
      nach: `color: ${e.name ? `var(${e.name}) /* ${e.farbe} */` : e.farbe} (${zahl(e.verhaeltnis)}:1${e.erreicht ? "" : ", mehr geht auf diesem Grund nicht"})`, box: p.box };
  });
  return [{ art: "kontrast", titel: "Nächstliegende Farbe mit genug Kontrast", aenderungen }];
}

/**
 * Farbige Punkte und Marken ohne Text, die jemand mit Farbfehlsicht nicht auseinanderhalten kann.
 * Steht bei jeder Farbe immer derselbe eigene Text (Legende, Fachname), ist die Farbe nur Zugabe und wird nicht gemeldet.
 * @param {{ gruppe:string, farbe:string, text:string, selektor:string, box:object }[]} marken  aus farbmarkenMessen()
 */
export function farbeAllein(marken = []) {
  const paare = [], gruppen = new Map();
  for (const m of marken) gruppen.set(m.gruppe, [...(gruppen.get(m.gruppe) || []), m]);
  for (const liste of gruppen.values()) {
    const jeFarbe = new Map();
    for (const m of liste) jeFarbe.set(m.farbe, [...(jeFarbe.get(m.farbe) || []), m]);
    if (jeFarbe.size < 2 || liste.length < 3) continue;
    const texte = [...jeFarbe.values()].map((l) => new Set(l.map((m) => m.text)));
    if (texte.every((t) => t.size === 1 && ![...t].includes("")) && new Set(texte.flatMap((t) => [...t])).size === texte.length) continue;
    const farben = [...jeFarbe.keys()];
    for (let i = 0; i < farben.length; i++) for (let j = i + 1; j < farben.length; j++) {
      if (abstand(farben[i], farben[j]) < 20) continue;
      const bei = ["deuteranopie", "protanopie", "tritanopie"].filter((s) => abstand(farbeSehen(farben[i], s), farbeSehen(farben[j], s)) < 12);
      if (bei.length) paare.push({ a: farben[i], b: farben[j], bei: bei.map((s) => SICHTEN.find((x) => x.id === s).name.toLowerCase()), selektor: jeFarbe.get(farben[i])[0].selektor, boxen: [jeFarbe.get(farben[i])[0].box, jeFarbe.get(farben[j])[0].box] });
    }
  }
  return paare;
}

/** Befunde und Änderungen aus der Messung; für bewerten() und den Bericht. */
export function sehenBefunde({ farbmarken = [], ueberlaufStellen = [] } = {}) {
  const aus = [], paare = farbeAllein(farbmarken);
  if (paare.length) aus.push({ art: "farbe-allein", schwere: "niedrig", quelle: "wcag22", text: `Nur die Farbe unterscheidet Marken: ${paare[0].a} und ${paare[0].b} sehen ${paare[0].bei.join(" und ")} fast gleich aus.`,
    beispiele: paare.slice(0, 4).map((p) => `${p.a} / ${p.b} (${p.bei.join(", ")})`), boxen: paare.flatMap((p) => p.boxen).slice(0, 6),
    korrektur: { art: "farbe-allein", titel: "Zweites Merkmal neben der Farbe", aenderungen: paare.slice(0, 8).map((p) => ({ wo: p.selektor, von: `${p.a} und ${p.b}, ${p.bei.join(" und ")} kaum zu trennen`, nach: "Form, Symbol oder kurzes Wort ergänzen, oder eine der Farben deutlich heller machen", box: p.boxen[0] })) } });
  if (ueberlaufStellen.length) aus.push({ art: "ueberlauf", korrektur: { art: "ueberlauf", titel: "Diese Elemente schieben die Seite zu breit", aenderungen: ueberlaufStellen.map((s) => ({ wo: s.selektor, von: `${s.ueberPx} px zu breit (${s.grund})`, nach: s.nach ? `${s.nach}${s.geprueft ? " (ausprobiert, wirkt)" : ""}` : "Breite an den Bildschirm binden (max-width: 100%)", box: s.box })) } });
  return aus;
}
export const sehenKorrekturen = (messung, { mindest = 4.5 } = {}) => [...kontrastKorrekturen(messung.kontraste, { mindest, tokens: messung.gestaltung?.tokens || [] }), ...sehenBefunde(messung).map((b) => b.korrektur)];
