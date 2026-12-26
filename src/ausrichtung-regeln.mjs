// LeifUI Ausrichtung – reine Regeln (kein DOM, keine Dateien): Welche Hilfslinie ergibt in diesem Bereich Sinn,
// welche nicht und warum, was sitzt daneben, und welche Korrektur passt. Eingabe: ausrichtungMessen().
//
// Grundsätze:
//  1. Knapp daneben ist ein Fehler, weit daneben meist Absicht. Deshalb hat jede Prüfung eine Ober- und Untergrenze.
//  2. Symbole zählen mit ihrer sichtbaren Tinte. Liegt die Mitte zwischen Kastenmitte und Schwerpunkt, ist beides
//     richtig (Pfeile und Dreiecke werden gern optisch versetzt).
//  3. Nicht jede Hilfslinie passt überall: Fließtext, Listen und Tabellen haben keine Mittelachse.
import { gewichten, zielwert } from "./ausrichtung-lernen-regeln.mjs";

/** Hilfen je Zusammenhang: was genutzt wird und was bewusst nicht (mit Grund). */
export const HILFEN = {
  eingabe: { nutzt: ["Mittelachse des Blocks", "gemeinsame Feldkanten", "gleiche Innenabstände"], nicht: { Spaltenraster: "Eingaben werden von oben nach unten ausgefüllt; eine Spalte ist schneller als ein Raster." } },
  karte: { nutzt: ["gleiche Innenabstände", "Mittelachse nur bei mittigem Inhalt"], nicht: { Spaltenraster: "Eine einzelne Karte hat nur einen Inhaltsblock." } },
  raster: { nutzt: ["Spalten und Lücken", "gleiche Größen"], nicht: { Mittelachse: "Im Raster führen die Spaltenkanten, nicht die Seitenmitte." } },
  leiste: { nutzt: ["waagerechte Mittellinie", "gleiche Lücken"], nicht: { Mittelachse: "Leisten verteilen Inhalte an die Ränder; nur die Höhe muss stimmen." } },
  liste: { nutzt: ["linke Kante", "gleicher Zeilenabstand"], nicht: { Mittelachse: "Listen werden an der linken Kante überflogen; mittige Zeilen hätten wechselnde Anfänge." } },
  artikel: { nutzt: ["linke Satzkante"], nicht: { Mittelachse: "Fließtext braucht einen festen Zeilenanfang.", Spaltenraster: "Ein Text ist eine Spalte." } },
  tabelle: { nutzt: ["Spaltenkanten"], nicht: { Mittelachse: "Werte werden in Spalten verglichen, nicht um die Seitenmitte." } },
};

/** Befundarten mit Titel; Grenzen in px. ab = kleinste sichtbare Abweichung, bis = darüber gilt Absicht. */
export const AUSRICHTUNG_ARTEN = {
  "symbol-mitte": { titel: "Symbol sitzt nicht in der Mitte", hilfe: "Mittelkreuz" },
  "text-mitte": { titel: "Beschriftung sitzt nicht in der Mitte", hilfe: "Mittelkreuz" },
  "reihe-mitte": { titel: "Teile einer Reihe stehen auf verschiedener Höhe", hilfe: "waagerechte Mittellinie" },
  "abstand-ungleich": { titel: "Lücken fast, aber nicht gleich", hilfe: "Abstandslinien" },
  "groesse-fast-gleich": { titel: "Größen fast, aber nicht gleich", hilfe: "Größenlinien" },
  "polster-ungleich": { titel: "Innenabstand links und rechts verschieden", hilfe: "Innenkanten" },
  "achse-verfehlt": { titel: "Knapp neben der Mittelachse", hilfe: "Mittelachse" },
  "feldkante-versetzt": { titel: "Feld knapp neben der gemeinsamen Kante", hilfe: "Feldkanten" },
  "block-mitte": { titel: "Block steht knapp neben der Mitte", hilfe: "Mittelachse" },
  "text-zentriert-lang": { titel: "Langer Text ist mittig gesetzt", hilfe: "linke Satzkante" },
};

const r1 = (v) => Math.round(v * 10) / 10;
const de = (v) => String(r1(Math.abs(v))).replace(".", ",");
const median = (l) => { const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0; };
const mitteX = (k) => k.x + k.w / 2, mitteY = (k) => k.y + k.h / 2;

/** Kurzer, gleichbleibender Schlüssel (FNV-1a): dieselbe Stelle heißt in jedem Lauf gleich. */
export function kennung(...teile) {
  let h = 0x811c9dc5;
  for (const c of teile.join("|")) { h ^= c.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36).padStart(7, "0");
}

/**
 * Versatz der sichtbaren Mitte zur Flächenmitte auf einer Achse. Kastenmitte und Schwerpunkt der Form spannen
 * den Bereich auf, der als mittig durchgeht. Ragt er über die Grenze hinaus, zählt der Abstand der Kastenmitte:
 * dorthin führt auch die Korrektur.
 */
export function optischerVersatz(flaechenMitte, tinteMitte, schwerpunkt, grenze = 0) {
  const a = tinteMitte - flaechenMitte, b = schwerpunkt - flaechenMitte;
  if (Math.sign(a) !== Math.sign(b) || Math.min(Math.abs(a), Math.abs(b)) <= grenze) return 0;
  return a;
}

const RICHTUNG = { x: ["links", "rechts"], y: ["oben", "unten"] };
const wohin = (achse, v) => `${de(v)} px zu weit ${RICHTUNG[achse][v > 0 ? 1 : 0]}`;

/** Korrekturen für ein Bedienelement, beste Ursache zuerst; der letzte Vorschlag verschiebt nur. */
function mitteKorrigieren(b, achse, v) {
  const [oben, rechts, unten, links] = b.stil.polster, aus = [];
  // Ursache Außenabstand des Symbols (z. B. margin-left: 6px am Pfeil).
  if (b.teilRand) { const [a, z, ea, ez] = achse === "x" ? [b.teilRand[3], b.teilRand[1], "margin-left", "margin-right"] : [b.teilRand[0], b.teilRand[2], "margin-top", "margin-bottom"]; if (a !== z && Math.abs((a - z) / 2 - v) <= 0.75) aus.push([{ selektor: b.teilSelektor, eigenschaft: ea, wert: "0px" }, { selektor: b.teilSelektor, eigenschaft: ez, wert: "0px" }]); }
  const [vor, nach, pv, pn] = achse === "x" ? [links, rechts, "padding-left", "padding-right"] : [oben, unten, "padding-top", "padding-bottom"];
  if (Math.abs((vor - nach) / 2 - v) <= 0.75 && vor !== nach) { const p = r1((vor + nach) / 2); aus.push([{ selektor: b.selektor, eigenschaft: pv, wert: `${p}px` }, { selektor: b.selektor, eigenschaft: pn, wert: `${p}px` }]); }
  if (!/flex|grid/.test(b.stil.display)) aus.push([{ selektor: b.selektor, eigenschaft: "display", wert: /^inline/.test(b.stil.display) ? "inline-flex" : "flex" }, { selektor: b.selektor, eigenschaft: "align-items", wert: "center" }, { selektor: b.selektor, eigenschaft: "justify-content", wert: "center" }]);
  else if (!/center/.test(achse === "y" && !/column/.test(b.stil.richtung) || achse === "x" && /column/.test(b.stil.richtung) ? b.stil.align : b.stil.justify)) aus.push([{ selektor: b.selektor, eigenschaft: "align-items", wert: "center" }, { selektor: b.selektor, eigenschaft: "justify-content", wert: "center" }]);
  if (b.teilSelektor) aus.push([{ selektor: b.teilSelektor, eigenschaft: "translate", wert: achse === "x" ? `${r1(-v)}px 0` : `0 ${r1(-v)}px` }]);
  // Nur Text im Knopf: Innenabstand auf der engeren Seite um den doppelten Versatz ergänzen.
  else aus.push([v > 0 ? { selektor: b.selektor, eigenschaft: pn, wert: `${r1(nach + 2 * v)}px` } : { selektor: b.selektor, eigenschaft: pv, wert: `${r1(vor - 2 * v)}px` }]);
  return aus;
}

/** Untereinander und an derselben linken Kante: linksbündig gesetzt. */
const linksGestapelt = (teile) => teile.some((a) => teile.some((b) => b.y0 >= a.y1 - 1)) && teile.every((t) => Math.abs(t.x0 - teile[0].x0) <= 1);
/** Größte Lücke zwischen nebeneinander stehenden Teilen. */
const groessteLuecke = (teile) => { let ende = -Infinity, max = 0; for (const t of [...teile].sort((a, b) => a.x0 - b.x0)) { if (ende > -Infinity) max = Math.max(max, t.x0 - ende); ende = Math.max(ende, t.x1); } return max; };

/** Soll der Inhalt waagerecht mittig stehen? Breite Zeilen mit Text am Anfang sind Absicht. */
function querMittig(b) {
  const frei = b.kasten.w - (b.tinte.x1 - b.tinte.x0), links = b.tinte.x0 - b.kasten.x, rechts = b.kasten.x + b.kasten.w - b.tinte.x1;
  if (/center/.test(b.stil.textAlign) && !/flex|grid/.test(b.stil.display) || /center/.test(b.stil.justify) || /column/.test(b.stil.richtung) && /center/.test(b.stil.align)) return true;
  if (b.inhalt === "symbol" || b.inhalt === "zeichen" || b.inhalt === "bild") return b.kasten.w <= b.kasten.h * 1.8;
  // Ohne ausdrückliche Zentrierung: Mehrzeiliges, linksbündig Gestapeltes und auf beide Enden Verteiltes bleibt so.
  const teile = b.teile || [];
  if (b.zeilen > 1 || teile.length > 1 && (linksGestapelt(teile) || groessteLuecke(teile) > Math.max(24, frei))) return false;
  return frei < 72 && Math.abs(links - rechts) <= Math.max(8, frei * 0.4);
}

function bedienPruefen(m, melde, ok, verwerfe) {
  for (const b of m.bedien || []) {
    const symbol = ["symbol", "zeichen", "bild"].includes(b.inhalt), art = symbol ? "symbol-mitte" : "text-mitte";
    const basis = { art, kontext: b.kontext, selektor: b.selektor, klasse: b.klasse, box: b.box };
    const grenzeX = Math.max(1, b.kasten.w * 0.02), grenzeY = symbol ? Math.max(1, b.kasten.h * 0.025) : Math.max(1.5, b.schriftPx * 0.11, b.kasten.h * 0.035);
    const vx = optischerVersatz(mitteX(b.kasten), (b.tinte.x0 + b.tinte.x1) / 2, b.tinte.sx, grenzeX), vy = optischerVersatz(mitteY(b.kasten), (b.tinte.y0 + b.tinte.y1) / 2, b.tinte.sy, grenzeY);
    if (b.geteilt) verwerfe(b.selektor, "senkrechte Mittellinie", "Auf dem Knopf steht noch etwas (z. B. eine Dauer); der Inhalt macht dafür Platz.", b.kontext);
    else if (querMittig(b)) (Math.abs(vx) > grenzeX ? melde : ok)({ ...basis, achse: "x", versatz: vx, grenze: grenzeX, text: wohin("x", vx), korrektur: mitteKorrigieren(b, "x", vx), linie: mitteX(b.kasten) });
    else verwerfe(b.selektor, "senkrechte Mittellinie", "Inhalt beginnt bewusst am Rand (breite oder linksbündige Zeile, auf beide Enden verteilt).", b.kontext);
    if (b.grundlinie) { verwerfe(b.selektor, "waagerechte Mittellinie", "Wie hoch ein Satzzeichen sitzt, bestimmt die Schrift.", b.kontext); continue; }
    if (b.zeilen > 1 || b.inhalt === "gemischt" && /column/.test(b.stil.richtung)) { verwerfe(b.selektor, "waagerechte Mittellinie", "Mehrzeiliger Inhalt hat keine einzelne Höhe.", b.kontext); continue; }
    (Math.abs(vy) > grenzeY ? melde : ok)({ ...basis, achse: "y", versatz: vy, grenze: grenzeY, text: wohin("y", vy), korrektur: mitteKorrigieren(b, "y", vy), linie: mitteY(b.kasten) });
  }
}

function reihenPruefen(m, melde, ok, verwerfe) {
  for (const r of m.reihen || []) {
    if (/start|end|baseline/.test(r.align)) { verwerfe(r.selektor, "waagerechte Mittellinie", `Die Reihe richtet bewusst anders aus (align-items: ${r.align}).`, r.kontext); continue; }
    const gleichGebaut = r.glieder.every((g) => g.stapel && g.stapel === r.glieder[0].stapel);
    if (r.glieder.some((g) => g.zeilen > 1) && !gleichGebaut) { verwerfe(r.selektor, "waagerechte Mittellinie", "Ein Teil ist mehrzeilig; oben bündig ist dann besser lesbar.", r.kontext); continue; }
    const texte = r.glieder.filter((g) => g.art === "wort" || g.art === "gemischt");
    if (texte.length === r.glieder.length && new Set(texte.map((g) => g.schriftPx)).size > 1) { verwerfe(r.selektor, "waagerechte Mittellinie", "Verschieden große Wörter gehören auf eine Grundlinie.", r.kontext); continue; }
    // Maß ist das höchste Glied mit Fläche, sonst der Median: daran orientiert sich das Auge.
    const flaechen = r.glieder.filter((g) => g.art === "flaeche").sort((a, b) => b.hoehe - a.hoehe);
    const soll = flaechen.length ? flaechen[0].mitte : median(r.glieder.map((g) => g.mitte));
    for (const g of r.glieder) {
      if (/start|end|baseline/.test(g.selbst)) continue;
      const v = r1(g.mitte - soll), grenze = ["wort", "gemischt"].includes(g.art) ? Math.max(2, g.schriftPx * 0.13) : 1.5;
      const e = { art: "reihe-mitte", achse: "y", kontext: r.kontext, selektor: g.selektor, klasse: `${r.klasse}>${g.art}`, box: g.box, versatz: v, grenze, linie: soll, text: wohin("y", v), bereich: r.selektor };
      if (Math.abs(v) <= grenze) ok(e);
      else if (Math.abs(v) <= Math.max(10, r.box.h * 0.35)) melde({ ...e, korrektur: [...(/center/.test(r.align) ? [] : [[{ selektor: r.selektor, eigenschaft: "align-items", wert: "center" }]]), [{ selektor: g.selektor, eigenschaft: "translate", wert: `0 ${r1(-v)}px` }]] });
    }
  }
}

function serienPruefen(m, melde, ok) {
  for (const s of m.serien || []) {
    const senk = s.achse === "spalte", bs = s.glieder.map((g) => g.box);
    const luecken = bs.slice(1).map((b, i) => r1(senk ? b.y - bs[i].y - bs[i].h : b.x - bs[i].x - bs[i].w)), soll = median(luecken);
    const basis = { kontext: s.kontext, klasse: s.klasse, bereich: s.selektor };
    if (!s.verteilt) luecken.forEach((l, i) => {
      const v = r1(l - soll), g = s.glieder[i + 1], e = { ...basis, art: "abstand-ungleich", achse: senk ? "y" : "x", selektor: g.selektor, box: g.box, versatz: v, grenze: 1 };
      if (Math.abs(v) <= 1) ok(e);
      // Deutlich größere Lücken trennen Gruppen; nur knappe Abweichungen wirken wie ein Versehen.
      else if (Math.abs(v) <= Math.max(4, soll * 0.35)) melde({ ...e, text: `Lücke ${de(l)} px statt ${de(soll)} px`, korrektur: [[{ selektor: g.selektor, eigenschaft: senk ? "margin-top" : "margin-left", wert: `${r1(g.rand - v)}px` }]] });
    });
    if (!s.flaechig) continue;
    const mass = senk ? "w" : "h", masse = bs.map((b) => b[mass]), norm = median(masse);
    s.glieder.forEach((g, i) => {
      const v = r1(masse[i] - norm), e = { ...basis, art: "groesse-fast-gleich", achse: senk ? "x" : "y", selektor: g.selektor, box: g.box, versatz: v, grenze: 1 };
      if (Math.abs(v) <= 1) ok(e);
      else if (Math.abs(v) <= Math.max(4, norm * 0.08)) melde({ ...e, text: `${senk ? "Breite" : "Höhe"} ${de(masse[i])} px statt ${de(norm)} px`, korrektur: [[{ selektor: g.selektor, eigenschaft: senk ? "width" : "height", wert: `${r1(norm)}px` }, { selektor: g.selektor, eigenschaft: "box-sizing", wert: "border-box" }]] });
    });
  }
}

/** Häufigste Kante einer Liste (auf 0,5 px), bei Gleichstand die weiter außen liegende. */
function hauptkante(werte, aussen = Math.min) {
  const z = new Map(); for (const w of werte) { const k = Math.round(w * 2) / 2; z.set(k, (z.get(k) || 0) + 1); }
  const max = Math.max(...z.values()); return aussen(...[...z].filter(([, n]) => n === max).map(([k]) => k));
}

/**
 * Steht der ganze Block (Anmeldekarte, Dialog, Formular) in der Mitte seines Platzes? Besetzen Seitenteile
 * den Rand, gilt die Mitte der freien Fläche daneben.
 */
function blockPruefen(f, basis, linien, melde, ok, verwerfe) {
  if (f.seite || !["eingabe", "karte"].includes(f.kontext) || f.aussen.neben) return;
  const a = f.aussen, cx = mitteX(f.box), beleger = a.beleger || [];
  const moeglich = beleger.length ? a.mitten : [{ von: a.x, bis: a.x + a.w }];
  const abstand = (m) => Math.abs(cx - (m.von + m.bis) / 2);
  const rest = [...moeglich].sort((x, y) => abstand(x) - abstand(y))[0], frei = rest.bis - rest.von - f.box.w;
  if (frei < 48) return;
  const linie = (rest.von + rest.bis) / 2, v = r1(cx - linie);
  const e = { ...basis, art: "block-mitte", achse: "x", selektor: f.selektor, box: f.box, versatz: v, grenze: 2, linie };
  // Auf den ganzen Platz zentriert, obwohl ein Teil belegt ist: mittig gemeint, also auch weit daneben ein Fehler.
  const ganz = beleger.length > 0 && Math.abs(cx - (a.x + a.w / 2)) <= 2;
  const zeigen = (gut) => {
    linien.push(...beleger.map((b) => ({ art: "beleger", achse: "x", wert: b.box.x, breite: b.box.w, von: b.box.y, bis: b.box.y + b.box.h, text: b.klasse, bereich: f.selektor, ok: gut })));
    if (beleger.length) linien.push({ art: "rest", achse: "y", wert: Math.max(8, f.box.y - 10), von: rest.von, bis: rest.bis, bereich: f.selektor, ok: gut });
  };
  if (Math.abs(v) <= 2) { ok(e); zeigen(true); linien.push({ art: "mitte", achse: "x", wert: linie, von: f.box.y, bis: f.box.y + f.box.h, bereich: f.selektor, ok: true }); }
  else if (Math.abs(v) <= frei * 0.2 || ganz) {
    zeigen(false);
    // Ragt ein schwebender Beleger in den Platz, ist dort fehlender Innenabstand die eigentliche Ursache.
    const polster = [["left", rest.von - a.x, "links"], ["right", a.x + a.w - rest.bis, "rechts"]]
      .filter(([, px, seite]) => px > 0 && beleger.some((b) => b.seite === seite && b.schwebt))
      .map(([name, px]) => ({ selektor: a.platz, eigenschaft: `padding-${name}`, wert: `${r1(px)}px` }));
    melde({ ...e, text: beleger.length ? `${wohin("x", v)} (Mitte der freien Fläche neben ${[...new Set(beleger.map((b) => b.klasse))].join(" und ")})` : wohin("x", v),
      korrektur: [[{ selektor: f.selektor, eigenschaft: "margin-left", wert: "auto" }, { selektor: f.selektor, eigenschaft: "margin-right", wert: "auto" }], ...(polster.length ? [polster] : []), [{ selektor: f.selektor, eigenschaft: "translate", wert: `${r1(-v)}px 0` }]] });
  } else verwerfe(f.selektor, "Seitenmitte", "Der Block steht deutlich am Rand; das ist als Absicht zu lesen.", f.kontext);
}

function flaechenPruefen(m, stand, melde, ok, verwerfe, alleLinien) {
  for (const f of m.flaechen || []) {
    const linien = { push: (...l) => alleLinien.push(...l.map((x) => ({ ...x, kontext: f.kontext }))) };
    const h = HILFEN[f.kontext] || HILFEN.karte, basis = { kontext: f.kontext, klasse: f.klasse, bereich: f.selektor };
    for (const [hilfe, grund] of Object.entries(h.nicht)) verwerfe(f.selektor, hilfe, grund, f.kontext);
    const innenL = f.kasten.x, innenR = f.kasten.x + f.kasten.w, mitte = mitteX(f.kasten);

    // Innenabstand links/rechts: nur vergleichbar, wenn ein Inhalt die Breite ausfüllt.
    const { links, rechts } = f.abstand;
    if (f.fuellend && !f.gemischt && !f.rollt && links >= 0 && rechts >= 0 && f.kontext !== "leiste" && !(f.seite && f.kontext === "tabelle")) {
      const v = r1((links - rechts) / 2), e = { ...basis, art: "polster-ungleich", achse: "x", selektor: f.selektor, box: f.box, versatz: v, grenze: 1 };
      const weit = Math.abs(links - rechts) > Math.max(16, Math.max(links, rechts) * 0.75);
      if (Math.abs(v) <= 1) ok(e);
      else if (!weit) {
        const ziel = zielwert(stand, "polster", Math.max(links, rechts));
        melde({ ...e, text: `Innenabstand links ${de(links)} px, rechts ${de(rechts)} px`, korrektur: [...(f.einzig && Math.abs(f.polster[3] - f.polster[1]) <= 1 ? [[{ selektor: f.einzig, eigenschaft: "translate", wert: `${r1(-v)}px 0` }]] : []), [{ selektor: f.selektor, eigenschaft: "padding-left", wert: `${r1(Math.max(0, f.polster[3] + ziel - links))}px` }, { selektor: f.selektor, eigenschaft: "padding-right", wert: `${r1(Math.max(0, f.polster[1] + ziel - rechts))}px` }]] });
      }
      linien.push({ art: "kante", achse: "x", wert: innenL + links, von: f.box.y, bis: f.box.y + f.box.h, bereich: f.selektor, ok: Math.abs(v) <= 1 || weit }, { art: "kante", achse: "x", wert: innenR - rechts, von: f.box.y, bis: f.box.y + f.box.h, bereich: f.selektor, ok: Math.abs(v) <= 1 || weit });
    }

    // Mittelachse: erst sinnvoll, wenn mittig gemeint ist (mindestens zwei mittige Inhalte oder alle).
    if (!h.nicht.Mittelachse && f.achse.length) {
      const schmal = f.achse.filter((a) => a.x1 - a.x0 < f.kasten.w - links - rechts - 8 || a.zentriert), gemeint = schmal.filter((a) => a.zentriert || Math.abs((a.x0 + a.x1) / 2 - mitte) <= 1);
      if (schmal.length && gemeint.length >= Math.max(1, Math.ceil(schmal.length / 2))) {
        linien.push({ art: "mitte", achse: "x", wert: mitte, von: f.box.y, bis: f.box.y + f.box.h, bereich: f.selektor, ok: true });
        for (const a of schmal) {
          const v = r1((a.x0 + a.x1) / 2 - mitte), e = { ...basis, art: "achse-verfehlt", achse: "x", selektor: a.selektor, box: a.box, versatz: v, grenze: 1.5, linie: mitte };
          if (Math.abs(v) <= 1.5) ok(e);
          else if (Math.abs(v) <= Math.max(12, f.kasten.w * 0.05)) melde({ ...e, text: wohin("x", v), korrektur: [[{ selektor: a.selektor, eigenschaft: "margin-left", wert: "auto" }, { selektor: a.selektor, eigenschaft: "margin-right", wert: "auto" }], [{ selektor: a.selektor, eigenschaft: "translate", wert: `${r1(-v)}px 0` }]] });
        }
      } else if (schmal.length) verwerfe(f.selektor, "Mittelachse", "Der Inhalt ist linksbündig angelegt; Mitte wäre hier ein Stilwechsel.", f.kontext);
    }

    // Eingaben: gemeinsame Kanten von Feldern und Absendeknopf.
    if (f.kontext === "eingabe" && f.felder.length) {
      const glieder = [...f.felder, ...(f.senden && f.senden.box.w > f.kasten.w * 0.6 ? [f.senden] : [])];
      // Je Karte eigene Kanten.
      const gruppen = glieder.reduce((m, g) => m.set(g.rahmen || "", [...(m.get(g.rahmen || "") || []), g]), new Map());
      for (const gruppe of gruppen.values()) {
      const lk = hauptkante(gruppe.map((g) => g.box.x)), rk = hauptkante(gruppe.map((g) => g.box.x + g.box.w), Math.max);
      const oben = Math.min(...gruppe.map((g) => g.box.y)), unten = Math.max(...gruppe.map((g) => g.box.y + g.box.h));
      if (gruppe.length >= 2) linien.push({ art: "kante", achse: "x", wert: lk, von: oben, bis: unten, bereich: f.selektor, ok: true }, { art: "kante", achse: "x", wert: rk, von: oben, bis: unten, bereich: f.selektor, ok: true });
      for (const g of gruppe) for (const [seite, ist, soll] of [["linke", g.box.x, lk], ["rechte", g.box.x + g.box.w, rk]]) {
        const v = r1(ist - soll), e = { ...basis, art: "feldkante-versetzt", klasse: g.selektor, achse: seite === "linke" ? "x" : "x2", selektor: g.selektor, box: g.box, versatz: v, grenze: 1, linie: soll };
        if (Math.abs(v) <= 1) ok(e);
        else if (Math.abs(v) <= 10) melde({ ...e, text: `${seite} Kante ${de(v)} px daneben`, korrektur: [seite === "linke" ? [{ selektor: g.selektor, eigenschaft: "margin-left", wert: `${r1(g.rand - v)}px` }, { selektor: g.selektor, eigenschaft: "width", wert: `${r1(rk - lk)}px` }, { selektor: g.selektor, eigenschaft: "box-sizing", wert: "border-box" }] : [{ selektor: g.selektor, eigenschaft: "width", wert: `${r1(g.box.w - v)}px` }, { selektor: g.selektor, eigenschaft: "box-sizing", wert: "border-box" }]] });
      }
      }
    }

    blockPruefen(f, basis, linien, melde, ok, verwerfe);

    if (f.spuren) {
      let x = f.spuren.start;
      for (const b of f.spuren.breiten) { linien.push({ art: "spalte", achse: "x", wert: r1(x), breite: b, von: f.box.y, bis: f.box.y + f.box.h, bereich: f.selektor, ok: true }); x += b + f.spuren.luecke; }
    }
  }
}

function textePruefen(m, melde, ok) {
  for (const t of m.texte || []) {
    const e = { art: "text-zentriert-lang", achse: "x", kontext: t.kontext, selektor: t.selektor, klasse: t.klasse, box: t.box, versatz: t.mittig ? t.zeilen : 0, grenze: 3 };
    if (!t.mittig) ok(e);
    else melde({ ...e, text: `${t.zeilen} mittige Zeilen; jede beginnt woanders`, korrektur: [[{ selektor: t.selektor, eigenschaft: "text-align", wert: "start" }]] });
  }
}

/** Breitenklasse statt Gerätename: Studio, CLI und Testpersonen meinen so dieselbe Stelle. */
export const geraetKlasse = (vw = 1280) => (vw < 600 ? "handy" : vw < 1000 ? "tablet" : "desktop");

/**
 * Wertet eine Messung aus.
 * @param {object} messung  Rückgabe von ausrichtungMessen()
 * @param {{ stand?: object|null, seite?: string }} o  stand = Gelerntes (ausrichtung-lernen)
 * @returns {{ befunde, still, offen, inOrdnung, linien, verworfen, kontexte }}
 *   befunde: sichtbar, stärkste zuerst; still: gemessen, aber gelernt als Absicht; offen/inOrdnung: für das Lernen.
 */
export function ausrichtungPruefen(messung, { stand = null, seite = "/" } = {}) {
  const geraet = geraetKlasse(messung?.vw);
  const roh = new Map(), gut = new Map(), verworfen = new Map(), linien = [];
  const id = (e) => kennung(seite, geraet, e.art, e.achse, e.selektor);
  // Dieselbe Stelle kann über mehrere Behälter auffallen (Formular in Karte): einmal zählen.
  const melde = (e) => { const k = id(e); gut.delete(k); if (!roh.has(k)) roh.set(k, { id: k, seite, geraet, ...e, versatz: r1(e.versatz), staerke: r1(Math.abs(e.versatz) / e.grenze) }); };
  const ok = (e) => { const k = id(e); if (!roh.has(k)) gut.set(k, { id: k, art: e.art, kontext: e.kontext }); };
  const verwerfe = (selektor, hilfe, grund, kontext) => { const k = `${hilfe}|${grund}`; const v = verworfen.get(k) || { hilfe, grund, kontext, anzahl: 0, beispiel: selektor }; v.anzahl++; verworfen.set(k, v); };
  if (messung) {
    bedienPruefen(messung, melde, ok, verwerfe);
    reihenPruefen(messung, melde, ok, verwerfe);
    serienPruefen(messung, melde, ok);
    flaechenPruefen(messung, stand, melde, ok, verwerfe, linien);
    textePruefen(messung, melde, ok);
  }
  const offen = [...roh.values()], bewertet = offen.map((b) => gewichten(stand, b));
  const befunde = bewertet.filter((b) => b.stufe !== "still").sort((a, b) => RANG[b.stufe] - RANG[a.stufe] || b.staerke - a.staerke);
  for (const b of befunde) if (b.linie !== undefined && b.box) {
    const senk = b.achse !== "y";
    linien.push({ art: "mitte", achse: senk ? "x" : "y", wert: r1(b.linie), von: senk ? b.box.y - 6 : b.box.x - 6, bis: senk ? b.box.y + b.box.h + 6 : b.box.x + b.box.w + 6, bereich: b.bereich || b.selektor, ok: false });
  }
  const kontexte = {}; for (const f of messung?.flaechen || []) kontexte[f.kontext] = (kontexte[f.kontext] || 0) + 1;
  return { seite, geraet, befunde, still: bewertet.filter((b) => b.stufe === "still"), offen, inOrdnung: [...gut.values()], linien, verworfen: [...verworfen.values()].sort((a, b) => b.anzahl - a.anzahl), kontexte };
}
/**
 * Linien, die gerade helfen: alle an Fehlstellen, dazu Bereiche mit Befund und Eingabebereiche. Deckungsgleiche
 * Linien einmal. Ein Netz aus allen Linien wäre selbst Unordnung.
 */
export function linienWaehlen(ergebnis, hoechstens = 24) {
  const wichtig = new Set(ergebnis.befunde.flatMap((b) => [b.bereich, b.selektor])), gesehen = new Set();
  return ergebnis.linien.filter((l) => l.ok === false || wichtig.has(l.bereich) || l.kontext === "eingabe")
    .sort((a, b) => (a.ok === false ? 0 : 1) - (b.ok === false ? 0 : 1) || (b.bis - b.von) - (a.bis - a.von))
    .filter((l) => { const k = `${l.art}|${l.achse}|${Math.round(l.wert)}|${l.ok === false ? Math.round(l.von) : ""}`; if (gesehen.has(k)) return false; gesehen.add(k); return true; }).slice(0, hoechstens);
}
const RANG = { sicher: 3, wahrscheinlich: 2, hinweis: 1 };

/** Gleiche Fehler am selben Baustein zusammenfassen („12-mal .icon-btn“ statt zwölf Zeilen). */
export function buendeln(befunde) {
  const g = new Map();
  for (const b of befunde) {
    const k = `${b.art}|${b.achse}|${b.klasse}|${Math.sign(b.versatz)}`, e = g.get(k);
    if (e) { e.anzahl++; e.ids.push(b.id); e.boxen.push(b.box); } else g.set(k, { ...b, anzahl: 1, ids: [b.id], boxen: [b.box] });
  }
  return [...g.values()];
}

/** Befunde für den Testpersonen-Bericht: ein Eintrag je Art, mit Stellen, Beispielen und Schwere. */
export function ausrichtungsBefunde(ergebnis) {
  const jeArt = new Map();
  for (const b of ergebnis.befunde) { if (b.stufe === "hinweis") continue; const l = jeArt.get(b.art) || []; l.push(b); jeArt.set(b.art, l); }
  return [...jeArt].map(([art, l]) => {
    const gruppen = buendeln(l), deutlich = l.filter((b) => b.stufe === "sicher" && b.staerke >= 2).length;
    return { art, schwere: deutlich >= 3 ? "mittel" : "niedrig", text: `${AUSRICHTUNG_ARTEN[art].titel}: ${l.length} ${l.length === 1 ? "Stelle" : "Stellen"}, z. B. ${gruppen[0].klasse} (${gruppen[0].text}).`, beispiele: gruppen.slice(0, 4).map((b) => `${b.klasse}: ${b.text}`), boxen: l.slice(0, 6).map((b) => b.box), anzahl: l.length };
  });
}

/** Konkrete Änderungen im Format von korrekturen() (testpersonen-design.mjs). */
export function ausrichtungsKorrekturen(ergebnis) {
  return Object.keys(AUSRICHTUNG_ARTEN).flatMap((art) => {
    const l = ergebnis.befunde.filter((b) => b.art === art && b.stufe !== "hinweis");
    return l.length ? [{ art, titel: AUSRICHTUNG_ARTEN[art].titel, aenderungen: l.slice(0, 10).map((b) => ({ wo: b.selektor, von: b.text, nach: cssZeile(b.korrektur?.[0]), box: b.box })) }] : [];
  });
}
export const cssZeile = (k) => (k || []).map((d) => `${d.eigenschaft}: ${d.wert}`).join("; ");
/** Reihenfolge zum Ausprobieren: erst normal, dann mit !important (falls eine stärkere Regel der App gewinnt). */
export const probeFolge = (korrektur) => { const k = (korrektur || []).slice(0, 3); return [...k, ...k.map((l) => l.map((d) => ({ ...d, wert: `${d.wert} !important` })))]; };
/** Regeln je Selektor als CSS-Text. */
export function cssText(korrekturen) {
  const z = new Map();
  for (const d of korrekturen.flat()) { const m = z.get(d.selektor) || new Map(); m.set(d.eigenschaft, d.wert); z.set(d.selektor, m); }
  return [...z].map(([s, m]) => `${s} {\n${[...m].map(([e, w]) => `  ${e}: ${w};`).join("\n")}\n}`).join("\n\n");
}

const ZEICHEN = { sicher: "●", wahrscheinlich: "◐", hinweis: "○" };
/** Bericht als Markdown. */
export function ausrichtungMd(e, { url = "", gelernt = null } = {}) {
  const g = buendeln(e.befunde), z = ["# Ausrichtung und Raster", "", `${url || e.seite} · ${e.geraet} · ${e.befunde.length} Abweichungen, ${e.inOrdnung.length} Stellen genau richtig`, ""];
  if (g.length) {
    z.push("| Nr | Stelle | Befund | Korrektur | Geprüft | Kennung |", "|---:|---|---|---|---|---|");
    g.forEach((b, i) => z.push(`| ${i + 1} | \`${b.anzahl > 1 ? b.klasse : b.selektor}\`${b.anzahl > 1 ? ` ×${b.anzahl}` : ""} | ${ZEICHEN[b.stufe]} ${AUSRICHTUNG_ARTEN[b.art].titel}: ${b.text} | \`${cssZeile(b.geprueft || b.korrektur?.[0])}\` | ${b.geprueft ? "wirkt" : b.geprueft === null ? "nein" : "–"} | ${b.id} |`));
  } else z.push("Keine Abweichung über der Sichtbarkeitsgrenze.");
  if (e.verworfen.length) z.push("", "## Hilfslinien, die hier nicht passen", "", ...e.verworfen.slice(0, 8).map((v) => `- ${v.hilfe} (${v.anzahl}×, z. B. \`${v.beispiel}\`): ${v.grund}`));
  if (e.still.length) z.push("", `${e.still.length} Abweichungen gelten als Absicht (gelernt) und bleiben still.`);
  if (gelernt) z.push("", `Gelernt in diesem Lauf: ${gelernt}`);
  z.push("", "● gemessen und bewährt · ◐ gemessen, Absicht möglich · ○ nur Hinweis");
  return z.join("\n");
}
