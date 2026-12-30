// LeifUI Atelier – reine Logik (kein Netz, keine Dateien): Karten austeilen, Stammbaum, HTML absichern, Bereiche
// ersetzen, Sperrklinke der Selbstkritik. Aufträge an die KI: atelier-auftraege.mjs. Konzept: ATELIER-KONZEPT.md

export const MAX = Object.freeze({ richtungen: 8, varianten: 8, bereich: 10, seiten: 10, bilder: 6, anhaenge: 4, runden: 5, bildentwuerfe: 4 });

export const STANDARD_KRITERIEN = Object.freeze([
  { id: "hauptaktion", frage: "Ist die wichtigste Aktion sofort erkennbar?", gewicht: 1 },
  { id: "klarheit", frage: "Versteht man ohne Erklärung, was man hier tun kann?", gewicht: 1 },
  { id: "charakter", frage: "Hat das Design eine eigene Idee aus dem Thema, statt wie eine Vorlage zu wirken?", gewicht: 1 },
  { id: "einheitlich", frage: "Gehören Farben, Formen, Schrift und Abstände sichtbar zusammen?", gewicht: 1 },
  { id: "lesbarkeit", frage: "Ist alles gut lesbar und mit dem Daumen sicher zu treffen?", gewicht: 1 },
]);

/** Schriften, die das Atelier laden darf (Google Fonts). Alles andere fällt auf Systemschriften zurück. */
export const SCHRIFTEN = Object.freeze({
  "Archivo": "sans-serif", "Archivo Narrow": "sans-serif", "Atkinson Hyperlegible": "sans-serif", "Barlow Condensed": "sans-serif",
  "Bricolage Grotesque": "sans-serif", "Bitter": "serif", "Caveat": "cursive", "Chivo": "sans-serif", "Cormorant": "serif",
  "DM Sans": "sans-serif", "Figtree": "sans-serif", "Fraunces": "serif", "Hanken Grotesk": "sans-serif", "IBM Plex Sans": "sans-serif",
  "IBM Plex Mono": "monospace", "Instrument Sans": "sans-serif", "Libre Franklin": "sans-serif", "Literata": "serif", "Lora": "serif",
  "Manrope": "sans-serif", "Newsreader": "serif", "Nunito": "sans-serif", "Outfit": "sans-serif", "Rubik": "sans-serif",
  "Schibsted Grotesk": "sans-serif", "Sora": "sans-serif", "Source Serif 4": "serif", "Space Grotesk": "sans-serif",
  "Unbounded": "sans-serif", "Work Sans": "sans-serif", "Zilla Slab": "serif",
});

const KARTEN = {
  aufbau: [
    "Eine große Sache: ein einziges Element füllt die obere Hälfte, alles andere ordnet sich unter",
    "Zeitachse: der Inhalt folgt einer durchgehenden Linie oder Reihenfolge",
    "Register: klare Zeilen wie in einem guten Verzeichnis, Zahlen und Wörter tragen das Layout",
    "Geteilte Bühne: zwei deutlich verschiedene Flächen, die eine zeigt, die andere handelt",
    "Objekt: der Bildschirm ist einem echten Gegenstand aus dem Thema nachempfunden (Karte, Heft, Schild, Gerät)",
    "Plakat: sehr große Schrift übernimmt die Rolle des Bildes",
    "Werkbank: dicht, viel gleichzeitig sichtbar, trotzdem streng geordnet",
    "Stapel: eine Sache nach der anderen, die nächste schaut hervor",
  ],
  schrift: [
    "humanistische Grotesk, freundlich und offen", "Antiqua mit Charakter für Titel, ruhige Grotesk für Text", "schmale, kräftige Grotesk für Titel",
    "geometrische Grotesk, präzise", "Slab mit Druckerei-Gefühl", "eine einzige Schriftfamilie, nur über Größe und Stärke gegliedert",
    "Antiqua durchgehend, wie ein gutes Buch", "breite, auffällige Titelschrift, sehr schlichter Text",
  ],
  farbe: [
    "heller neutraler Grund, eine kräftige Farbe nur für die Hauptaktion", "dunkler Grund mit warmem Licht, eine leuchtende Farbe",
    "eine satte Farbe als ganze Fläche, Schrift darauf", "fast einfarbig: Abstufungen eines Tons",
    "zwei kräftige Farbflächen gegeneinander", "kühles Weiß mit tiefem Farbton statt Schwarz",
    "gedämpfte Naturfarben aus dem Thema, dunkle Tinte", "schwarz auf weiß, Farbe nur in Daten und Zuständen",
  ],
  form: [
    "scharfe Ecken, keine Rahmen", "voll gerundete Bedienelemente, gerade Flächen", "leicht gerundet (6–10 px), kräftige Konturen",
    "Flächen ohne Kontur, nur Tonstufen", "große Radien, weiche Blöcke", "gerade Ecken mit einer Formbesonderheit aus dem Thema",
  ],
  dichte: ["luftig: wenig, groß", "ausgewogen", "dicht: viel auf einen Blick"],
};

export const VARIANTEN_ACHSEN = Object.freeze([
  { id: "aufbau", titel: "Aufbau", auftrag: "Ordne den Bildschirm grundlegend anders. Farben, Schrift und Formen bleiben." },
  { id: "gewicht", titel: "Gewichtung", auftrag: "Mache eine andere Sache zur größten: prüfe, was am häufigsten gebraucht wird, und gib ihr deutlich mehr Raum." },
  { id: "dichte", titel: "Dichte", auftrag: "Verändere die Dichte deutlich: entweder viel mehr auf einen Blick oder radikal weniger." },
  { id: "farbmenge", titel: "Farbmenge", auftrag: "Gleiche Farben, andere Mengen: eine bisherige Nebenfarbe wird zur großen Fläche, oder die Farbe zieht sich fast ganz zurück." },
  { id: "navigation", titel: "Navigation", auftrag: "Löse das Bewegen durch die App anders (Leiste, Reiter oben, Übersicht als Start, Blatt von unten) und passe den Aufbau an." },
  { id: "form", titel: "Form", auftrag: "Andere Formensprache bei Knöpfen, Flächen und Listen, gleiche Farben und Schrift." },
  { id: "bild", titel: "Bild", auftrag: "Gib einem Bild, einer Zeichnung oder einer Datenfigur aus dem Thema die Hauptrolle." },
  { id: "ton", titel: "Ton", auftrag: "Andere Stimme: Texte, Titelgröße und Rhythmus deutlich persönlicher oder deutlich sachlicher." },
]);

export const klemme = (wert, min, max, std) => { const n = Math.round(Number(wert)); return wert != null && wert !== "" && Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : std; };
/** Text auf eine Zeile und höchstens n Zeichen bringen; längere Texte enden am Wort mit „…“. */
export const kurz = (t, n = 200) => {
  const s = String(t ?? "").replace(/\s+/g, " ").trim();
  return s.length <= n ? s : n < 80 ? s.slice(0, n) : `${s.slice(0, n - 1).replace(/\s+\S*$/, "")}…`;
};
const UMLAUTE = { ä: "ae", ö: "oe", ü: "ue", ß: "ss" };
export const kennung = (t, n = 32) => String(t || "").toLowerCase().replace(/[äöüß]/g, (c) => UMLAUTE[c]).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, n).replace(/-$/, "");
export const kennungOk = (t) => /^[a-z0-9][a-z0-9-]{0,47}$/.test(String(t || ""));

// ---------------------------------------------------------------- Karten
function zufallAus(seed) { let z = (Math.abs(Math.floor(seed)) % 2147483646) + 1; return () => (z = (z * 48271) % 2147483647) / 2147483647; }
function mischen(liste, zufall) {
  const l = [...liste];
  for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(zufall() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  return l;
}

/** Teilt n Karten aus; innerhalb einer Runde wiederholen sich Aufbau, Schrift und Farbstrategie nicht. */
export function kartenAusteilen(n, seed = 1) {
  const z = zufallAus(seed);
  const stapel = Object.fromEntries(Object.entries(KARTEN).map(([k, l]) => [k, mischen(l, z)]));
  return Array.from({ length: klemme(n, 1, MAX.richtungen, 4) }, (_, i) => Object.fromEntries(Object.entries(stapel).map(([k, l]) => [k, l[i % l.length]])));
}

/** Achsen für Varianten: noch nicht benutzte zuerst. */
export function achsenAusteilen(n, seed = 1, benutzt = []) {
  const z = zufallAus(seed);
  const alle = [...mischen(VARIANTEN_ACHSEN.filter((a) => !benutzt.includes(a.id)), z), ...mischen(VARIANTEN_ACHSEN.filter((a) => benutzt.includes(a.id)), z)];
  return Array.from({ length: klemme(n, 1, MAX.varianten, 4) }, (_, i) => alle[i % alle.length]);
}

// ---------------------------------------------------------------- Farben und Schriften
const hexZuRgb = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || "").trim()); return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : null; };
const rgbZuHex = (r) => `#${r.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, "0")).join("")}`;
const licht = (r) => { const [a, b, c] = r.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * a + 0.7152 * b + 0.0722 * c; };

export function kontrast(a, b) {
  const x = hexZuRgb(a), y = hexZuRgb(b);
  if (!x || !y) return null;
  const [hell, dunkel] = [licht(x), licht(y)].sort((p, q) => q - p);
  return (hell + 0.05) / (dunkel + 0.05);
}

/** Schiebt `vorn` so weit zu Schwarz oder Weiß, bis der Kontrast zu allen Gründen reicht (kleinste nötige Änderung). */
export function kontrastSichern(vorn, gruende, ziel = 4.5) {
  const liste = [].concat(gruende).filter((g) => hexZuRgb(g)), start = hexZuRgb(vorn);
  if (!start || !liste.length) return vorn;
  const reicht = (h) => liste.every((g) => kontrast(h, g) >= ziel);
  if (reicht(vorn)) return rgbZuHex(start);
  let best = null;
  for (const pol of [0, 255]) {
    for (let i = 1; i <= 20; i++) {
      const h = rgbZuHex(start.map((v) => v + (pol - v) * (i / 20)));
      if (!reicht(h)) continue;
      if (!best || i < best.i) best = { h, i };
      break;
    }
  }
  if (best) return best.h;
  const schwaechster = (h) => Math.min(...liste.map((g) => kontrast(h, g)));
  return schwaechster("#000000") >= schwaechster("#ffffff") ? "#000000" : "#ffffff";
}

export const FARB_NAMEN = Object.freeze(["grund", "flaeche", "tinte", "gedimmt", "akzent", "akzentTinte"]);
const FARB_STANDARD = { grund: "#f4f4f2", flaeche: "#ffffff", tinte: "#171717", gedimmt: "#565656", akzent: "#1f5fd6", akzentTinte: "#ffffff" };

/** Bereinigt die Merkmale einer Richtung: gültige Farben, lesbare Paare, bekannte Schriften. */
export function dnaBereinigen(roh = {}) {
  const f = {};
  for (const n of FARB_NAMEN) { const r = hexZuRgb(roh?.farben?.[n]); f[n] = r ? rgbZuHex(r) : FARB_STANDARD[n]; }
  f.tinte = kontrastSichern(f.tinte, [f.grund, f.flaeche], 7);
  f.gedimmt = kontrastSichern(f.gedimmt, [f.grund, f.flaeche], 4.5);
  f.akzentTinte = kontrastSichern(f.akzentTinte, [f.akzent], 4.5);
  const schriftTitel = SCHRIFTEN[roh?.schriftTitel] ? roh.schriftTitel : "Hanken Grotesk";
  return {
    farben: f, schriftTitel, schriftText: SCHRIFTEN[roh?.schriftText] ? roh.schriftText : schriftTitel,
    ...Object.fromEntries(["aufbau", "form", "dichte", "bildsprache", "stimme", "besonderes", "verzicht"].map((k) => [k, kurz(roh?.[k], 600)])),
    bildauftrag: kurz(roh?.bildauftrag, 500),
  };
}

const familie = (n) => `"${n}",system-ui,${SCHRIFTEN[n] || "sans-serif"}`;
export const dnaCss = (dna) => (dna ? `:root{${FARB_NAMEN.map((n) => `--${n === "akzentTinte" ? "akzent-tinte" : n}:${dna.farben[n]}`).join(";")};--titel:${familie(dna.schriftTitel)};--text:${familie(dna.schriftText)}}` : "");
export function schriftenAdresse(dna) {
  const n = [...new Set([dna?.schriftTitel, dna?.schriftText].filter((x) => SCHRIFTEN[x]))];
  return n.length ? `https://fonts.googleapis.com/css2?${n.map((x) => `family=${x.replace(/ /g, "+")}:wght@400;600;700`).join("&")}&display=swap` : null;
}

/** Paare von Richtungen, deren Grund und Akzent fast gleich sind (Abstand im RGB-Raum, 0–441). */
export function zuAehnlich(dnas, grenze = 48) {
  const d = (a, b) => { const y = hexZuRgb(b); return Math.hypot(...hexZuRgb(a).map((v, i) => v - y[i])); };
  const aus = [];
  for (let i = 0; i < dnas.length; i++) {
    for (let j = i + 1; j < dnas.length; j++) {
      const a = dnas[i].farben, b = dnas[j].farben;
      if (d(a.grund, b.grund) < grenze && d(a.akzent, b.akzent) < grenze) aus.push([i, j]);
    }
  }
  return aus;
}

// ---------------------------------------------------------------- HTML und CSS der KI absichern
const MIT_INHALT_WEG = "script|style|iframe|object|embed|template|noscript|title|foreignObject|xmp|plaintext";
const NUR_TAG_WEG = "script|style|iframe|object|embed|template|noscript|title|foreignObject|xmp|plaintext|link|meta|base|form|frame|frameset|portal|animate|set";
const ATTR_WERT = `(?:"[^"]*"|'[^']*'|[^\\s>]+)`;

/** Entfernt alles Ausführbare und Nachladende. Zweite Sicherung neben sandbox und CSP, kein Ersatz dafür. */
export function htmlBereinigen(html, max = 120000) {
  let h = String(html || "").slice(0, max).replace(/<!--[\s\S]*?(?:-->|$)/g, "").replace(/<![^>]*>/g, "").replace(/<\/?(?:html|head|body)\b[^>]*>/gi, "");
  const block = new RegExp(`<(${MIT_INHALT_WEG})\\b[\\s\\S]*?<\\/\\1\\s*>`, "gi"), einzeln = new RegExp(`<\\/?(?:${NUR_TAG_WEG})\\b[^>]*>?`, "gi");
  for (let vorher = null; vorher !== h;) { vorher = h; h = h.replace(block, "").replace(einzeln, ""); }
  const wert = (a, b, c) => a ?? b ?? c ?? "";
  return h.replace(/<[a-z](?:[^<>"']|"[^"]*"|'[^']*')*>/gi, (tag) => tag
    .replace(new RegExp(`[\\s/]+on[a-z]+\\s*=\\s*${ATTR_WERT}`, "gi"), "")
    .replace(new RegExp(`[\\s/]+(?:srcdoc|formaction|ping|srcset|action|background|poster)\\s*=\\s*${ATTR_WERT}`, "gi"), "")
    .replace(/[\s/]+(xlink:href|href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi, (_, n, a, b, c) => ` ${n}="${/^#[\w-]*$/.test(wert(a, b, c)) ? wert(a, b, c) : "#"}"`)
    .replace(/[\s/]+src\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi, (_, a, b, c) => { const v = wert(a, b, c); return /^bild:[a-z0-9-]{1,40}$/.test(v) || /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? ` src="${v}"` : ""; })).trim();
}

/**
 * Schreibt CSS so um, wie der Browser es liest: ohne Kommentare, umschriebene Buchstaben ausgeschrieben („u\72l(“ ist
 * „url(“). Andere Umschreibungen („.sm\:flex“, „\201C“) bleiben, Hex-Werte sechsstellig: Sonst ergäbe „\6“ mit einem
 * ausgeschriebenen „c“ dahinter einen neuen Buchstaben.
 */
const cssKlartext = (css) => css.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, "").replace(/\\(?:([0-9a-f]{1,6})(?:\r\n|[ \t\r\n\f])?|([^\r\n\f]))/gi, (voll, hex, zeichen) => {
  if (!hex) return /[g-z-]/i.test(zeichen) ? (zeichen === "-" ? voll : zeichen) : voll;
  const nr = parseInt(hex, 16), z = nr < 128 ? String.fromCharCode(nr) : "";
  return /[a-z]/i.test(z) ? z : `\\${hex.toLowerCase().padStart(6, "0")} `;
}).replace(/\\(?:-|00002d )(?=[a-z\\-])/gi, "-");

// Alles, womit CSS etwas nachlädt oder ausführt. Eine offene Klammer schließt der Browser am Ende selbst.
const CSS_VERWEIS = /(?:url|src)\(\s*(?!["']?(?:data:image\/(?:png|jpeg|webp|svg\+xml)|#))[^)]*(?:\)|$)/gi;
const CSS_NACHLADEN = [[/@(?:import|charset|namespace)[^;]*;?/gi, ""], [CSS_VERWEIS, "none"], [/image-set\([^)]*(?:\)|$)/gi, "none"], [/expression\s*\(|-moz-binding|behavior\s*:/gi, ""]];

export function cssBereinigen(css, max = 90000) {
  let c = String(css || "").slice(0, max);
  // Bis sich nichts mehr ändert: Was eine Ersetzung erst zusammensetzt, fängt der nächste Durchgang.
  for (let i = 0, vorher = null; vorher !== c; i++) {
    if (i > 20) return ""; // so verschachtelt ist kein echtes CSS
    vorher = c;
    c = cssKlartext(c).replace(/<\/?[a-z!][^>]*>?/gi, "");
    for (const [muster, ersatz] of CSS_NACHLADEN) c = c.replace(muster, ersatz);
    c = c.replace(/<(?=[/!a-z?])/gi, "\\00003c "); // „width<600px“ bleibt
  }
  return c.trim();
}

/** Lädt dieses CSS etwas von einer fremden Adresse? Bilder der App selbst („/bild.png“) und eingebettete sind erlaubt. */
export function cssLaedtFremdes(css) {
  const klar = cssKlartext(String(css || "")).replace(/url\(\s*(["']?)\/?[\w.-][\w./-]*\1\s*\)/gi, "none");
  return /<[/!a-z?]/i.test(klar) || CSS_NACHLADEN.some(([muster]) => klar.search(muster) >= 0);
}

/** Gleicht fehlende und überzählige Klammern aus, damit ein CSS-Stück das nächste nicht verschluckt. */
export function cssAusgleichen(css) {
  let tiefe = 0, aus = "", zitat = null;
  for (const c of String(css || "").replace(/\/\*[\s\S]*?(?:\*\/|$)/g, "")) {
    if (zitat) { if (c === zitat || c === "\n") zitat = null; }
    else if (c === '"' || c === "'") zitat = c;
    else if (c === "{") tiefe++;
    else if (c === "}") { if (!tiefe) continue; tiefe--; }
    aus += c;
  }
  return aus + (zitat || "") + "}".repeat(tiefe);
}
/** Bereinigt und ausgeglichen. Beides bis zum Stillstand: Fällt in „@im}port“ die Klammer weg, stünde sonst ein „@import“ da. */
export function cssSauber(css) {
  let c = String(css || "");
  for (let i = 0; i < 20; i++) {
    const neu = cssAusgleichen(cssBereinigen(c));
    if (neu === c) return c;
    c = neu;
  }
  return "";
}
/**
 * Hebt den Vorrang eines Selektors, damit ein Design über der laufenden App auch gegen Scoped CSS (Vue, Svelte) und
 * verschachtelte Regeln gewinnt: „.titel“ verlöre sonst gegen „.titel[data-v-1a2b]“. „:not(#leifui)“ trifft jedes Element und
 * zählt wie eine Kennung. Regeln an der Wurzel bleiben, wie sie sind: Ihre Variablen sollen dunkle Themen nicht überstimmen.
 */
export function vorrang(selektor) {
  const teile = [];
  let tiefe = 0, zitat = null, teil = "", stelle = -1;
  const s = String(selektor || "").trim();
  if (!s || s.startsWith("@")) return s;
  const fertig = () => {
    const t = teil.trim(), leer = teil.length - teil.trimStart().length;
    if (!t || t.includes(":not(#leifui)") || /^(?::root|html|\[data-theme[^\]]*\])(?:\[[^\]]*\]|[.:][\w-]+)*$/i.test(t)) teile.push(t);
    else { const i = stelle < 0 ? t.length : stelle - leer; teile.push(`${t.slice(0, i)}:not(#leifui)${t.slice(i)}`); }
    teil = ""; stelle = -1;
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "\\") { teil += c + (s[++i] ?? ""); continue; }
    if (zitat) { if (c === zitat) zitat = null; }
    else if (c === '"' || c === "'") zitat = c;
    else if (c === "(" || c === "[") tiefe++;
    else if (c === ")" || c === "]") tiefe--;
    else if (c === "," && !tiefe) { fertig(); continue; }
    // Vor einem Pseudoelement einsetzen, dahinter wäre die Regel ungültig.
    else if (c === ":" && !tiefe && stelle < 0 && /^:(?::|(?:before|after|first-line|first-letter)\b)/i.test(s.slice(i))) stelle = teil.length;
    teil += c;
  }
  fertig();
  return teile.join(", ");
}
/** CSS auf ein Element beschränken (natives Nesting). */
export const cssEinhegen = (selektor, css) => { const c = cssSauber(css).replace(/:root\b/g, "&"); return c.trim() ? `${selektor}{${c}}` : ""; };

const LEER = new Set(["area", "br", "col", "hr", "img", "input", "source", "track", "wbr"]);
const IM_TAG = `(?:[^<>"']|"[^"]*"|'[^']*')*`;
/** Findet das Element mit data-bereich="name": { von, bis, innenVon, innenBis, tag } oder null. */
export function bereichFinden(html, name) {
  if (!kennungOk(name)) return null;
  const h = String(html || "");
  const start = new RegExp(`<([a-z][a-z0-9-]*)\\b${IM_TAG}?\\sdata-bereich\\s*=\\s*["']${name}["']${IM_TAG}>`, "i").exec(h);
  if (!start) return null;
  const tag = start[1].toLowerCase(), innenVon = start.index + start[0].length;
  if (LEER.has(tag) || start[0].endsWith("/>")) return { von: start.index, bis: innenVon, innenVon, innenBis: innenVon, tag };
  const re = new RegExp(`<(/?)${tag}(?![a-z0-9-])${IM_TAG}>`, "gi");
  re.lastIndex = innenVon;
  let tiefe = 1;
  for (let m = re.exec(h); m; m = re.exec(h)) {
    if (m[1]) tiefe--; else if (!m[0].endsWith("/>")) tiefe++;
    if (!tiefe) return { von: start.index, bis: m.index + m[0].length, innenVon, innenBis: m.index, tag };
  }
  return { von: start.index, bis: h.length, innenVon, innenBis: h.length, tag };
}
export const bereichLesen = (html, name) => { const b = bereichFinden(html, name); return b ? String(html).slice(b.von, b.bis) : null; };
export const bereicheListe = (html) => [...new Set([...String(html || "").matchAll(/\sdata-bereich\s*=\s*["']([a-z0-9-]+)["']/gi)].map((m) => m[1]))];

/** Ersetzt einen Bereich. Fehlt der neuen Fassung die Kennung, kommt sie in einen Rahmen mit Kennung. */
export function bereichErsetzen(html, name, neu) {
  const b = bereichFinden(html, name);
  if (!b) return null;
  let n = htmlBereinigen(neu);
  if (!n) return null;
  const selbst = bereichFinden(n, name);
  n = selbst ? n.slice(selbst.von, selbst.bis) : `<div data-bereich="${name}">${n}</div>`;
  return html.slice(0, b.von) + n + html.slice(b.bis);
}

/** Bildplätze im HTML: [{ name, auftrag }] je `<img src="bild:name">`. */
export function bildPlaetze(html) {
  const m = new Map();
  for (const t of String(html || "").matchAll(new RegExp(`<img\\b${IM_TAG}>`, "gi"))) {
    const n = /\ssrc\s*=\s*["']bild:([a-z0-9-]+)["']/i.exec(t[0])?.[1];
    if (n && !m.has(n)) m.set(n, /\sdata-auftrag\s*=\s*"([^"]*)"/i.exec(t[0])?.[1] || /\salt\s*=\s*"([^"]*)"/i.exec(t[0])?.[1] || n);
  }
  return [...m].map(([name, auftrag]) => ({ name, auftrag: kurz(auftrag, 400) }));
}

// ---------------------------------------------------------------- Projekt und Stammbaum
/** Adresse einer Seite der laufenden App. Angehängt statt aufgelöst: „//fremd.de“ oder „javascript:…“ aus einer Projektdatei führt so nie aus der App hinaus. */
export function appSeite(basis, pfad) {
  const p = String(pfad || "/");
  return new URL(`${new URL(basis).origin}${p.startsWith("/") ? "" : "/"}${p}`);
}

export function seitenBereinigen(liste) {
  const aus = [], ids = new Set();
  for (const roh of (Array.isArray(liste) ? liste : String(liste || "").split(/[,;\n]/)).slice(0, MAX.seiten)) {
    // „Beete=/beete“ nennt bei laufenden Apps die Adresse der Seite gleich mit.
    const teil = typeof roh === "string" ? /^([^=]+)=\s*\/?([^\s:]*)\s*$/.exec(roh) : null, s = teil ? { titel: teil[1], pfad: `/${teil[2]}` } : roh;
    const titel = kurz(typeof s === "string" ? s : s?.titel, 40);
    if (!titel) continue;
    const basis = kennung((typeof s === "object" && s.id) || titel, 24) || `seite-${aus.length + 1}`;
    let id = basis;
    for (let i = 2; ids.has(id); i++) id = `${basis.slice(0, 20)}-${i}`;
    ids.add(id);
    const eintrag = { id, titel, zweck: kurz(s?.zweck, 240) };
    if (typeof s?.pfad === "string" && /^\/(?!\/)[^\\\s]*$/.test(s.pfad)) eintrag.pfad = s.pfad.slice(0, 300);
    aus.push(eintrag);
  }
  return aus;
}

export function kriterienBereinigen(liste) {
  const aus = [], ids = new Set();
  for (const k of (Array.isArray(liste) ? liste : []).slice(0, 12)) {
    const frage = kurz(typeof k === "string" ? k : k?.frage, 240);
    if (!frage) continue;
    let id = kennung((typeof k === "object" && k.id) || frage.split(" ").slice(0, 3).join(" "), 24) || "kriterium";
    while (ids.has(id)) id += "x";
    ids.add(id);
    aus.push({ id, frage, gewicht: [0.5, 1, 2].includes(Number(k?.gewicht)) ? Number(k.gewicht) : 1 });
  }
  return aus.length ? aus : STANDARD_KRITERIEN.map((k) => ({ ...k }));
}

export function projektNeu({ titel, auftrag, art = "prototyp", appUrl = null, geraet = "handy", seiten = [], kriterien = null, stil = "" } = {}) {
  const a = String(auftrag || "").trim().slice(0, 4000);
  if (a.length < 3) throw new Error("Bitte beschreiben, was gestaltet werden soll.");
  return {
    version: 1, titel: kurz(titel || a.split(/[.!?\n]/)[0], 48), auftrag: a, stil: kurz(stil, 400), art: art === "app" ? "app" : "prototyp", appUrl,
    geraet: geraet === "desktop" ? "desktop" : "handy", seiten: seitenBereinigen(seiten), kriterien: kriterienBereinigen(kriterien),
    knoten: [], bereichsrunden: [], kommentare: [], gewaehlt: null, zaehler: 0, erstellt: new Date().toISOString(),
  };
}

/** Neuer Knoten im Stammbaum. stufe: stil | variante. */
export function knotenAnlegen(projekt, { eltern = null, stufe, titel, idee = "", dna = null, karte = null, achse = null, herkunft = "atelier" }) {
  if (eltern && !projekt.knoten.some((k) => k.id === eltern)) throw new Error("Übergeordnetes Design nicht gefunden.");
  const nr = ++projekt.zaehler;
  const k = {
    id: `d${nr}`, nr, eltern, stufe, titel: kurz(titel, 60) || `Design ${nr}`, idee: kurz(idee, 600), dna, karte, achse, seiten: [], status: "entsteht",
    stand: 0, verlauf: [], kritik: null, messung: null, bilder: {}, gemerkt: false, verworfen: false, herkunft, zeit: new Date().toISOString(),
  };
  projekt.knoten.push(k);
  return k;
}

export function knotenFinden(projekt, wer) {
  const w = String(wer ?? "").trim().toLowerCase();
  const k = projekt.knoten.find((x) => x.id === w || String(x.nr) === w.replace(/^#/, ""));
  if (!k) throw new Error(`Design „${kurz(wer, 20)}“ gibt es nicht. Vorhanden: ${projekt.knoten.map((x) => x.nr).join(", ") || "noch keines"}.`);
  return k;
}

export function baumText(projekt) {
  const zeilen = [];
  const geh = (eltern, tiefe) => {
    for (const k of projekt.knoten.filter((x) => x.eltern === eltern)) {
      const marken = [k.id === projekt.gewaehlt && "gewählt", k.gemerkt && "gemerkt", k.verworfen && "verworfen", k.status !== "fertig" && k.status, k.seiten.length > 1 && `${k.seiten.length} Seiten`].filter(Boolean).join(", ");
      zeilen.push(`${"  ".repeat(tiefe)}${String(k.nr).padStart(2)}  ${k.titel}${marken ? `  [${marken}]` : ""}${k.idee ? `  ${kurz(k.idee, 90)}` : ""}`);
      geh(k.id, tiefe + 1);
    }
  };
  geh(null, 0);
  return zeilen.join("\n") || "Noch keine Designs.";
}

export function kommentarNeu(projekt, { knoten, seite = null, bereich = null, selektor = null, stelle = null, text = "", bilder = [] }) {
  const k = knotenFinden(projekt, knoten), t = String(text || "").trim().slice(0, 2000);
  if (!t && !bilder.length) throw new Error("Bitte Text eingeben oder ein Bild anhängen.");
  const zahl = (v) => (v != null && Number.isFinite(Number(v)) ? Math.max(0, Math.min(100, Math.round(Number(v) * 10) / 10)) : null);
  const x = zahl(stelle?.x), y = zahl(stelle?.y);
  projekt.kommentarZaehler = (projekt.kommentarZaehler || 0) + 1;
  const c = {
    id: `k${projekt.kommentarZaehler}`, knoten: k.id, seite: seite ? kurz(seite, 60) : null, bereich: kennungOk(bereich) ? bereich : null,
    selektor: selektor ? kurz(selektor, 200) : null, stelle: x != null && y != null ? { x, y } : null, text: t, bilder, erledigt: false, zeit: new Date().toISOString(),
  };
  projekt.kommentare.push(c);
  return c;
}

/** Offene Kommentare zu einem Design; optional nur zu einem Bereich oder Selektor. */
export const offeneKommentare = (projekt, knotenId, { bereich = null, selektor = null } = {}) => (projekt.kommentare || []).filter((c) => !c.erledigt && c.knoten === knotenId && (!bereich || c.bereich === bereich) && (!selektor || c.selektor === selektor));

// ---------------------------------------------------------------- Selbstkritik
/** Sperrklinke: Gilt die überarbeitete Fassung? Messfehler (●) zuerst, dann das Juror-Urteil (○). */
export function rundeAnnehmen({ urteil, fehlerAlt = 0, fehlerNeu = 0 }) {
  const behoben = fehlerAlt - fehlerNeu;
  if (behoben < 0) return { angenommen: false, grund: `${-behoben} neue Messfehler` };
  if (urteil === "erste") return { angenommen: false, grund: "der alte Stand ist im Vergleich besser" };
  if (urteil === "zweite") return { angenommen: true, grund: `im Vergleich besser${behoben ? `, ${behoben} Messfehler weniger` : ""}` };
  if (behoben) return { angenommen: true, grund: `${behoben} Messfehler weniger, sonst gleichwertig` };
  return { angenommen: false, grund: "kein klarer Gewinn" };
}

/** Liest die Kritik der KI: nur bekannte Kriterien, Noten 1–5, höchstens vier Befunde. */
export function kritikLesen(roh, kriterien) {
  const noten = new Map((roh?.kriterien || []).map((k) => [String(k.id), k]));
  return {
    kriterien: kriterien.map((k) => {
      const n = noten.get(k.id), z = Number(n?.note);
      return { id: k.id, frage: k.frage, note: n && Number.isFinite(z) ? Math.max(1, Math.min(5, Math.round(z * 2) / 2)) : null, grund: kurz(n?.grund, 240) };
    }),
    staerke: kurz(roh?.staerke, 240),
    befunde: (roh?.befunde || []).slice(0, 4).map((b) => ({ seite: kurz(b.seite, 40), bereich: kurz(b.bereich, 60), problem: kurz(b.problem, 300), vorschlag: kurz(b.vorschlag, 300) })),
    zeit: new Date().toISOString(),
  };
}
