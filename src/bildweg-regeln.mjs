// LeifUI Bildweg – reine Rechnung: erst ein Bild des fertigen Bildschirms, danach der Code. LeifUI schreibt die Bildaufträge, malen
// lässt der Mensch sie in einem Programm seiner Wahl und fügt das Bild hier ein. LeifUI selbst ruft kein Bildmodell auf.
// Die Reihenfolge (Bildentwürfe, ein Freigabepunkt, ausmessen, bauen, gegen das Bild prüfen) folgt der Arbeitsweise von Impeccable
// (Paul Bakaus, Apache-2.0). Texte, Messung und Ablauf hier sind eigene Arbeit. Kein Netz, keine Dateien.
import { kennung, klemme, kurz } from "./atelier-regeln.mjs";
import { oklab } from "./kontrast-regeln.mjs";
import { energieAbstand, rasterAbstand } from "./verfahren-regeln.mjs";

/** Ab dieser gemessenen Nähe lohnt keine weitere Runde. Annahme, kein Studienwert. */
export const NAH_GENUG = 90;
export const ARTEN = Object.freeze(["text", "bedienung", "flaeche", "zeichnung", "bild"]);

// ---------------------------------------------------------------- Bildformat
const FORMATE = ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"];
/** Das angebotene Seitenverhältnis, das einer Fläche am nächsten kommt. */
export function formatFuer(breite, hoehe) {
  if (!(breite > 0 && hoehe > 0)) return null;
  const abstand = (f) => { const [b, h] = f.split(":"); return Math.abs(Math.log((breite / hoehe) / (b / h))); };
  return [...FORMATE].sort((x, y) => abstand(x) - abstand(y))[0];
}

const lage = (f) => { const [b, h] = f.split(":").map(Number); return b === h ? "Square" : b > h ? "Landscape" : "Portrait"; };
/** Das Format steht im Text, weil ihn der Mensch in ein fremdes Programm kopiert. */
export const mitFormat = (text, format) => `${String(text).trim()}${format ? `\n\n${lage(format)} image, aspect ratio ${format}.` : ""}`;
/** Auftrag für ein Bild innerhalb eines Designs: Stimmungsbild (ohne Name) oder Bildplatz. */
export function bildauftragText(k, text, name = null) {
  const f = k.dna?.farben, r = name && k.vorlage?.regionen.find((x) => x.kennung === name);
  return mitFormat([text, `${f ? `Colour palette: ${f.grund}, ${f.akzent}, ${f.tinte}. ` : ""}${k.dna?.bildsprache ? `Visual language: ${k.dna.bildsprache}. ` : ""}No text, no letters, no user interface, no watermark.`].join("\n\n"), r ? formatFuer(r.breite * k.vorlage.breite, r.hoehe * k.vorlage.hoehe) : null);
}

// ---------------------------------------------------------------- Farben
const lab = (rgb) => { const { L, a, b } = oklab(rgb); return [L, a, b]; };
const weit = (x, y) => Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
const hex = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const rgb = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || "").trim()); return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : null; };

/** Die tragenden Farben eines Bildes aus seinen Bildpunkten: große Flächen zuerst, dazu kleine kräftige (oft die Hauptaktion). */
export function paletteBilden(pixel, { flaechen = 5, hoechstens = 8, mindestens = 0.003 } = {}) {
  const faecher = new Map(), gruppen = [];
  for (const [r, g, b] of pixel) {
    const s = (r >> 4) * 256 + (g >> 4) * 16 + (b >> 4), f = faecher.get(s) || { n: 0, summe: [0, 0, 0] };
    f.n++; f.summe[0] += r; f.summe[1] += g; f.summe[2] += b; faecher.set(s, f);
  }
  for (const f of [...faecher.values()].sort((x, y) => y.n - x.n)) {
    const farbe = f.summe.map((v) => v / f.n), l = lab(farbe), nah = gruppen.find((x) => weit(x.lab, l) < 0.06);
    // Der häufigste Ton einer Gruppe gibt die Farbe an, nicht ihr Mittel: Das wäre ein Ton, den es im Bild nicht gibt.
    if (nah) nah.n += f.n; else gruppen.push({ n: f.n, farbe, lab: l });
  }
  const da = gruppen.filter((g) => g.n / pixel.length >= mindestens).sort((x, y) => y.n - x.n), kraft = (g) => Math.hypot(g.lab[1], g.lab[2]);
  const wahl = [...da.slice(0, flaechen), ...da.slice(flaechen).sort((x, y) => kraft(y) - kraft(x)).slice(0, hoechstens - flaechen)];
  return wahl.sort((x, y) => y.n - x.n).map((g) => ({ farbe: hex(g.farbe), anteil: Math.round((g.n / pixel.length) * 1000) / 10 }));
}

/** Setzt eine von der KI genannte Farbe auf die nächste gemessene, wenn beide fast gleich sind. */
export function farbeEinrasten(farbe, palette, grenze = 0.08) {
  const f = rgb(farbe);
  if (!f) return farbe;
  const naechste = palette.map((p) => ({ farbe: p.farbe, d: weit(lab(f), lab(rgb(p.farbe))) })).sort((x, y) => x.d - y.d)[0];
  return naechste && naechste.d < grenze ? naechste.farbe : hex(f);
}

// ---------------------------------------------------------------- Bauplan
/** Teile des Bildes in Prozent, höchstens 16, mit eindeutiger Kennung. */
export function regionenLesen(roh) {
  const ids = new Set();
  return (Array.isArray(roh) ? roh : []).slice(0, 16).flatMap((r) => {
    const was = kurz(r?.was, 400);
    if (!was) return [];
    const x = klemme(r.x, 0, 99, 0), y = klemme(r.y, 0, 99, 0), basis = kennung(r.kennung, 24) || "teil";
    let id = basis;
    for (let i = 2; ids.has(id); i++) id = `${basis}-${i}`;
    ids.add(id);
    return [{ kennung: id, art: ARTEN.includes(r.art) ? r.art : "flaeche", x, y, breite: klemme(r.breite, 1, 100 - x, 100 - x), hoehe: klemme(r.hoehe, 1, 100 - y, 10), was, frei: r.frei === true }];
  });
}
/** Bildteile, auf denen weder Schrift noch Bedienung liegt, lassen sich aus der Vorlage schneiden. Ein schmaler Rand fällt weg. */
export function ausschnitt(region, { breite, hoehe }) {
  if (region.art !== "bild" || !region.frei) return null;
  const b = (region.breite / 100) * breite, h = (region.hoehe / 100) * hoehe, rand = Math.min(b, h) * 0.015;
  if (Math.min(b, h) < 64) return null;
  return { x: Math.round((region.x / 100) * breite + rand), y: Math.round((region.y / 100) * hoehe + rand), b: Math.round(b - 2 * rand), h: Math.round(h - 2 * rand) };
}

// ---------------------------------------------------------------- Vergleich mit dem Bild
/** Nähe des gebauten Bildschirms zur Vorlage, 0–100: Farbverteilung und Verteilung der Inhalte. Beides im Browser gemessen. */
export function treueMessen(vorlage, bau) {
  const farbe = Math.round((1 - energieAbstand(vorlage.farben, bau.farben)) * 100), aufbau = Math.round((1 - rasterAbstand(vorlage.raster, bau.raster)) * 100);
  return { farbe, aufbau, gesamt: Math.round((farbe + aufbau) / 2) };
}
/** Sperrklinke: Eine Runde gilt nur, wenn sie nichts kaputt macht und messbar etwas bringt. */
export function angleichAnnehmen({ fehlerAlt, fehlerNeu, treueAlt, treueNeu }) {
  const naeher = treueNeu.gesamt - treueAlt.gesamt, behoben = fehlerAlt - fehlerNeu, punkte = (n) => `${n} ${n === 1 ? "Punkt" : "Punkte"}`;
  if (behoben < 0) return { angenommen: false, grund: `${-behoben} neue Messfehler` };
  // Behobene Messfehler dürfen ein wenig Nähe kosten: Lesbar und bedienbar geht vor.
  if (naeher < (behoben ? -5 : 0)) return { angenommen: false, grund: `${punkte(-naeher)} weiter weg vom Bild` };
  if (naeher > 0 || behoben) return { angenommen: true, grund: [naeher > 0 && `${punkte(naeher)} näher am Bild`, behoben && `${behoben} Messfehler weniger`].filter(Boolean).join(", ") };
  return { angenommen: false, grund: "kein messbarer Gewinn" };
}

// ---------------------------------------------------------------- Projekt
/** Ein Bildentwurf ohne Bild wartet darauf, dass der Mensch eines einfügt. */
export function bildentwurfAnlegen(projekt, { titel, idee = "", prompt = null, bild = null }) {
  const liste = (projekt.bildentwuerfe ||= []), nr = (liste.at(-1)?.nr || 0) + 1;
  liste.push({ id: `b${nr}`, nr, titel: kurz(titel, 60) || `Bild ${nr}`, idee: kurz(idee, 300), prompt, bild, knoten: null, zeit: new Date().toISOString() });
  return liste.at(-1);
}
export function bildentwurfFinden(projekt, wer) {
  const w = String(wer ?? "").trim().toLowerCase(), e = (projekt.bildentwuerfe || []).find((x) => x.id === w || String(x.nr) === w);
  if (!e) throw new Error(`Bildentwurf „${kurz(wer, 20)}“ gibt es nicht. Vorhanden: ${(projekt.bildentwuerfe || []).map((x) => x.nr).join(", ") || "noch keiner"}.`);
  return e;
}
/** Zeilen für Kommandozeile und Chat, mit dem nächsten Schritt. */
export function bildwegZeilen(p) {
  const l = p.bildentwuerfe || [], ohne = l.find((e) => !e.bild), offen = l.find((e) => e.bild && !e.knoten);
  if (!l.length) return [];
  return ["", "Bildentwürfe:", ...l.map((e) => `  ${e.nr}  ${e.titel}  [${e.knoten ? `gebaut als Design ${p.knoten.find((x) => x.id === e.knoten)?.nr}` : e.bild ? "Bild da" : "wartet auf dein Bild"}]`),
    ...(ohne ? [`Bildauftrag kopieren: leifui atelier bildauftrag ${ohne.nr}`, `Fertiges Bild einfügen: leifui atelier bildentwurf ${ohne.nr} --bild datei.png`] : []), ...(offen ? [`Dieses Bild bauen: leifui atelier bauen ${offen.nr}`] : [])];
}
