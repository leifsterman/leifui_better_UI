// LeifUI Tools – native Android-Oberflächen (reine Logik, ohne Gerät).
// Quelle ist der Bedienbaum von `uiautomator dump` (XML) und ein Bildschirmfoto (`screencap -p`).
// Daraus entsteht eine Messung im selben Format wie im Browser (Einheit dp; auf Android ist 1 CSS-px = 1 dp),
// damit dieselben Regeln (bewerten) gelten: Zielgröße, fehlende Namen, Kontrast, Lesbarkeit, Daumenzone.
// Was uiautomator nicht liefert (Schriftgröße, Ladezeit, Animationen), bleibt leer statt geraten.
import { inflateSync } from "node:zlib";

const ENTITAETEN = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const entschluesseln = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITAETEN[e] ?? m);

/** Liest einen uiautomator-Dump als Baum: { attr, kinder, eltern } je <node>. */
export function uiautomatorLesen(xml) {
  const wurzel = { attr: {}, kinder: [], eltern: null };
  let aktuell = wurzel;
  const muster = /<node\b([^>]*?)(\/?)>|<\/node>/g;
  for (let m; (m = muster.exec(String(xml))); ) {
    if (m[0] === "</node>") { aktuell = aktuell.eltern || wurzel; continue; }
    const attr = {};
    for (const a of m[1].matchAll(/([\w:-]+)="([^"]*)"/g)) attr[a[1]] = entschluesseln(a[2]);
    const knoten = { attr, kinder: [], eltern: aktuell };
    aktuell.kinder.push(knoten);
    if (!m[2]) aktuell = knoten;
  }
  if (!wurzel.kinder.length) throw new Error("Kein Android-Bedienbaum (uiautomator-Dump ohne <node>).");
  return wurzel;
}

/** "[x1,y1][x2,y2]" → { x, y, w, h } in Gerätepixeln. */
export function grenzen(bounds) {
  const z = String(bounds || "").match(/-?\d+/g)?.map(Number);
  if (!z || z.length < 4) return null;
  return { x: z[0], y: z[1], w: Math.max(0, z[2] - z[0]), h: Math.max(0, z[3] - z[1]) };
}

const alle = (k, aus = []) => { for (const c of k.kinder) { aus.push(c); alle(c, aus); } return aus; };
const wahr = (v) => v === "true";
const FELD = /EditText|AutoCompleteTextView|SearchView/;
// „touch_outside“ ist die Abdunklung hinter einem Material-Dialog (Tippen schließt ihn), kein Bedienelement.
const BEDIENBAR = (a) => (wahr(a.clickable) || wahr(a["long-clickable"]) || wahr(a.checkable) || FELD.test(a.class || "")) && !/:id\/touch_outside$/.test(a["resource-id"] || "");

/**
 * Name, den ein Screenreader (TalkBack) vorliest: content-desc, sonst Text, sonst die Texte der Kinder,
 * die selbst nicht bedienbar sind (TalkBack fasst diese zusammen). Bei Feldern zählt auch der Hinweistext.
 */
export function vorleseName(k) {
  const a = k.attr;
  if (a["content-desc"]?.trim()) return a["content-desc"].trim();
  if (a.text?.trim()) return a.text.trim();
  if (a.hint?.trim()) return a.hint.trim();
  const teile = [];
  const sammeln = (n) => { for (const c of n.kinder) { if (BEDIENBAR(c.attr)) continue; const t = c.attr["content-desc"]?.trim() || c.attr.text?.trim(); if (t) teile.push(t); else sammeln(c); } };
  sammeln(k);
  return teile.join(" ").replace(/\s+/g, " ").slice(0, 80);
}

/** Sichtbarer Text eines Bedienelements; bei Zeilen steht er in den Unterelementen. */
function zeilenText(k) {
  if (k.attr.text?.trim()) return k.attr.text.trim();
  const teile = [];
  const sammeln = (n) => { for (const c of n.kinder) { if (BEDIENBAR(c.attr)) continue; if (c.attr.text?.trim()) teile.push(c.attr.text.trim()); sammeln(c); } };
  sammeln(k);
  return teile.join(" ").replace(/\s+/g, " ");
}

const kurzId = (id) => String(id || "").replace(/^[\w.]+:id\//, "");

/**
 * Gewohnheiten wie in der Browser-Messung. Ohne sie meldet die Bewertung „keine Navigationsleiste“ oder
 * „keine Hilfe“, obwohl beides da ist.
 */
function gewohnheiten(sichtbar, dp, vw, vh) {
  // Leiste unten (über der Gestenleiste): Material-Navigation am Namen oder mehrere gleich hohe Knöpfe über die Breite.
  const unten = sichtbar.map((k) => { const g = grenzen(k.attr.bounds); return { k, x: dp(g.x), y: dp(g.y), w: dp(g.w), h: dp(g.h) }; })
    .filter((u) => u.y > vh * 0.75 && u.y + u.h >= vh - 80 && !String(u.k.attr["resource-id"]).startsWith("android:id/"));
  const knoepfe = unten.filter((u) => wahr(u.k.attr.clickable) || wahr(u.k.attr.selected));
  const navUnten = unten.some((u) => /bottom_?(nav|bar)|tab_?bar|navigation_bar_item/i.test(kurzId(u.k.attr["resource-id"]))) || knoepfe.some((u) => {
    const reihe = knoepfe.filter((a) => Math.abs(a.y - u.y) <= 8 && Math.abs(a.h - u.h) <= 8);
    // Der gewählte Eintrag ist oft nicht „klickbar“, dann reichen zwei.
    return (reihe.length >= 3 || (reihe.length === 2 && reihe.some((a) => wahr(a.k.attr.selected)))) && Math.max(...reihe.map((a) => a.x + a.w)) - Math.min(...reihe.map((a) => a.x)) >= vw * 0.6;
  });
  const worte = sichtbar.map((k) => `${k.attr.text || ""} ${k.attr["content-desc"] || ""} ${k.attr.hint || ""}`);
  return {
    navUnten,
    suche: sichtbar.some((k, i) => /such|search/i.test(`${worte[i]} ${kurzId(k.attr["resource-id"])} ${k.attr.class || ""}`)),
    hilfe: worte.some((s) => /hilfe|support|kontakt|faq|help|fragen/i.test(s)),
    passwortOben: sichtbar.some((k) => wahr(k.attr.password)),
    nurVersteckteNavigation: false,
  };
}

/**
 * Messung aus Dump und Bildschirm. dichte: dpi des Geräts (`wm density`, Basis 160);
 * paket: nur Knoten dieser App zählen (Statusleiste und Tastatur bleiben außen vor); bild: decodiertes Foto für Kontraste.
 */
export function androidMessung({ xml, dichte = 160, paket = null, bild = null }) {
  const baum = typeof xml === "string" ? uiautomatorLesen(xml) : xml;
  const faktor = 160 / (Number(dichte) || 160);
  const dp = (v) => Math.round(v * faktor);
  const knoten = alle(baum).filter((k) => !paket || !k.attr.package || k.attr.package === paket);
  const sichtbar = knoten.filter((k) => { const g = grenzen(k.attr.bounds); return g && g.w > 1 && g.h > 1 && k.attr["visible-to-user"] !== "false"; });
  // Bildschirmgröße: größte Fläche im Dump (Wurzelknoten), sonst Bildgröße.
  const flaechen = alle(baum).map((k) => grenzen(k.attr.bounds)).filter(Boolean);
  const breitePx = Math.max(bild?.breite || 0, ...flaechen.map((g) => g.x + g.w));
  const hoehePx = Math.max(bild?.hoehe || 0, ...flaechen.map((g) => g.y + g.h));
  const vw = dp(breitePx), vh = dp(hoehePx);

  const bedienbar = sichtbar.filter((k) => BEDIENBAR(k.attr) && wahr(k.attr.enabled ?? "true"));
  const ziele = bedienbar.map((k, i) => {
    const g = grenzen(k.attr.bounds);
    const feld = FELD.test(k.attr.class || "");
    const name = vorleseName(k);
    const y = dp(g.y);
    return { i, selektor: kurzId(k.attr["resource-id"]) || (k.attr.class || "").split(".").pop() || "knoten", tag: (k.attr.class || "").split(".").pop() || "", typ: "", feld,
      text: (feld ? k.attr.hint || k.attr.text || "" : zeilenText(k)).trim().slice(0, 60),
      name: k.attr["content-desc"]?.trim() || ((feld ? k.attr.text?.trim() : zeilenText(k)) ? "" : name),
      fremd: false, href: "", hinweis: [kurzId(k.attr["resource-id"]), (k.attr.class || "").split(".").pop()].filter(Boolean).join(" ").replace(/[_-]+/g, " ").slice(0, 160),
      ort: y < vh * 0.12 ? "kopf" : y > vh * 0.85 ? "fuss" : "bildschirm",
      x: dp(g.x), y, w: dp(g.w), h: dp(g.h) };
  });

  const texte = sichtbar.filter((k) => k.attr.text?.trim()).map((k) => ({ k, g: grenzen(k.attr.bounds), t: k.attr.text.trim() }));
  const woerterOben = texte.filter(({ g }) => dp(g.y) < vh).reduce((s, { t }) => s + t.split(/\s+/).filter(Boolean).length, 0);
  // Kontrast nur mit Bildschirmfoto, als Schätzung aus den zwei häufigsten Farben der Textfläche.
  const kontraste = bild ? texte.map(({ g, t }) => { const v = kontrastSchaetzen(bild, g); return v && { text: t.slice(0, 40), verhaeltnis: v, gross: dp(g.h) >= 32, geschaetzt: true, x: dp(g.x), y: dp(g.y), w: dp(g.w), h: dp(g.h) }; }).filter(Boolean) : [];

  return {
    vw, vh, ziele, schriften: [], kontraste, woerterOben, bloecke: 0, muster: gewohnheiten(sichtbar, dp, vw, vh), hervorhebung: null,
    text: texte.map(({ t }) => t).join("\n"), ueberlauf: 0, ladezeitMs: null,
    titel: paket || knoten.find((k) => k.attr.package)?.attr.package || "Android-App",
    android: { paket, dichte: Number(dichte) || 160, knoten: knoten.length, bedienbar: ziele.length },
  };
}

// ── Bildschirmfoto (PNG) ohne Zusatzpakete ─────────────────────────────────
/** Decodiert ein 8-Bit-PNG (Graustufe, RGB, RGBA, ohne Interlace) zu { breite, hoehe, rgba }. */
export function pngLesen(puffer) {
  const b = Buffer.from(puffer);
  if (b.readUInt32BE(0) !== 0x89504e47) throw new Error("Kein PNG.");
  let pos = 8, breite = 0, hoehe = 0, tiefe = 0, farbtyp = 0, interlace = 0;
  const daten = [];
  while (pos < b.length) {
    const laenge = b.readUInt32BE(pos), typ = b.toString("ascii", pos + 4, pos + 8), inhalt = b.subarray(pos + 8, pos + 8 + laenge);
    if (typ === "IHDR") { breite = inhalt.readUInt32BE(0); hoehe = inhalt.readUInt32BE(4); tiefe = inhalt[8]; farbtyp = inhalt[9]; interlace = inhalt[12]; }
    else if (typ === "IDAT") daten.push(inhalt);
    else if (typ === "IEND") break;
    pos += 12 + laenge;
  }
  const kanaele = { 0: 1, 2: 3, 4: 2, 6: 4 }[farbtyp];
  if (tiefe !== 8 || !kanaele || interlace) throw new Error(`PNG-Format nicht unterstützt (Tiefe ${tiefe}, Farbtyp ${farbtyp}, Interlace ${interlace}).`);
  const roh = inflateSync(Buffer.concat(daten)), zeile = breite * kanaele, rgba = new Uint8Array(breite * hoehe * 4);
  let vorher = new Uint8Array(zeile);
  for (let y = 0; y < hoehe; y++) {
    const filter = roh[y * (zeile + 1)], z = new Uint8Array(roh.subarray(y * (zeile + 1) + 1, (y + 1) * (zeile + 1)));
    for (let i = 0; i < zeile; i++) {
      const a = i >= kanaele ? z[i - kanaele] : 0, o = vorher[i], ao = i >= kanaele ? vorher[i - kanaele] : 0;
      const p = a + o - ao, pa = Math.abs(p - a), pb = Math.abs(p - o), pc = Math.abs(p - ao);
      z[i] = (z[i] + [0, a, o, (a + o) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? o : ao][filter]) & 255;
    }
    for (let x = 0; x < breite; x++) {
      const q = x * kanaele, d = (y * breite + x) * 4;
      if (kanaele <= 2) { rgba[d] = rgba[d + 1] = rgba[d + 2] = z[q]; rgba[d + 3] = kanaele === 2 ? z[q + 1] : 255; }
      else { rgba[d] = z[q]; rgba[d + 1] = z[q + 1]; rgba[d + 2] = z[q + 2]; rgba[d + 3] = kanaele === 4 ? z[q + 3] : 255; }
    }
    vorher = z;
  }
  return { breite, hoehe, rgba };
}

const kanal = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
export const leuchtdichte = ([r, g, b]) => 0.2126 * kanal(r) + 0.7152 * kanal(g) + 0.0722 * kanal(b);
export const kontrastVerhaeltnis = (a, b) => { const [h, d] = [leuchtdichte(a), leuchtdichte(b)].sort((x, y) => y - x); return Math.round(((h + 0.05) / (d + 0.05)) * 100) / 100; };

/**
 * Schätzt den Kontrast einer Textfläche: häufigste Farbe = Hintergrund, Schrift = 90. Perzentil der
 * abweichenden Pixel (Kantenglättung und ClearType liegen darunter). Gemessen wird in etwa quadratischen
 * Streifen, davon zählt der untere Median: sonst verdeckt ein dunkles Symbol oder Häkchen helle Schrift.
 * Liefert null, wenn die Fläche zu klein ist oder keine zweite Farbe hat (z. B. Bild statt Text).
 */
export function kontrastSchaetzen(bild, g) {
  if (!bild || !g || g.w < 4 || g.h < 4) return null;
  const x0 = Math.max(0, g.x), y0 = Math.max(0, g.y), x1 = Math.min(bild.breite, g.x + g.w), y1 = Math.min(bild.hoehe, g.y + g.h);
  const schritt = Math.max(1, Math.floor(Math.sqrt(((x1 - x0) * (y1 - y0)) / 4000)));
  const teile = Math.min(8, Math.max(1, Math.round((x1 - x0) / Math.max(1, y1 - y0))));
  const zaehler = Array.from({ length: teile }, () => new Map()), gesamt = new Map(), anzahl = new Array(teile).fill(0);
  let n = 0;
  for (let y = y0; y < y1; y += schritt) for (let x = x0; x < x1; x += schritt) {
    const d = (y * bild.breite + x) * 4;
    const r = bild.rgba[d], g2 = bild.rgba[d + 1], b = bild.rgba[d + 2];
    const k = ((r >> 4) << 8) | ((g2 >> 4) << 4) | (b >> 4);
    const s = Math.min(teile - 1, Math.floor(((x - x0) * teile) / (x1 - x0)));
    for (const m of [gesamt, zaehler[s]]) { const e = m.get(k) || m.set(k, [0, 0, 0, 0]).get(k); e[0]++; e[1] += r; e[2] += g2; e[3] += b; }
    anzahl[s]++; n++;
  }
  // Mittlere Farbe je Farbtopf; Grund ist der größte Topf der ganzen Fläche.
  const mittel = (m) => [...m.values()].map(([c, r, g2, b]) => ({ c, farbe: [r / c, g2 / c, b / c].map(Math.round) }));
  const alle = mittel(gesamt).sort((a, b) => b.c - a.c);
  if (!alle.length) return null;
  const grund = alle[0].farbe;
  const schrift = (toepfe, punkte) => {
    const rest = toepfe.map((t) => ({ c: t.c, v: kontrastVerhaeltnis(t.farbe, grund) })).filter((t) => t.v >= 1.3).sort((a, b) => a.v - b.v);
    const summe = rest.reduce((s, t) => s + t.c, 0);
    if (summe < punkte * 0.02) return null;
    let bis = summe * 0.9;
    for (const t of rest) if ((bis -= t.c) <= 0) return t.v;
    return rest.at(-1).v;
  };
  if (schrift(alle, n) == null) return null;
  const werte = zaehler.map((m, i) => schrift(mittel(m), anzahl[i])).filter((v) => v != null).sort((a, b) => a - b);
  return werte.length ? werte[Math.floor((werte.length - 1) / 2)] : schrift(alle, n);
}
