// Reine Regeln der Testpersonen-Prüfung (ohne Browser, ohne Netz).
//  • Personas: feste Personen aus daten/personas.json und ein Altersmodell 12–90 Jahre
//  • Lesbarkeit (Amstad, Wiener Sachtextformel), Zeigezeit (Fitts / FFitts), Suchzeit (Hick)
//  • Ästhetik des ersten Eindrucks (Buntheit, Unruhe), Gewohnheiten aus anderen Apps,
//    Verständnis (Fachwörter, Abkürzungen), Informationsduft für simulierte Aufgaben
//  • Bewertung: Befund mit Schwere, Ich-Sicht der Persona und Verbesserungsvorschlag
// Quellenkürzel stehen in personas.json unter „quellen“. Werte mit quelle „annahme“
// sind begründete Startwerte zum Kalibrieren mit echten Tests, keine Messwerte.
import { hexZuLab, bunteFarben, sicherheitVonArt, SICHERHEIT_ZEICHEN, stilErkennen, schattenLogik, tokenAbgleich, TOKEN_ARTEN, weissraumKorridor } from "./testpersonen-design.mjs";
import { apcaPruefen } from "./apca-regeln.mjs";
import { ausrichtungPruefen, ausrichtungsBefunde } from "./ausrichtung-regeln.mjs";
import { formularPruefen } from "./formular-regeln.mjs";
import { sehenBefunde } from "./sehen-regeln.mjs";
import { verhaltenBefunde, bedientMd } from "./verhalten-regeln.mjs";
import { fehlerquote } from "./bedienung-regeln.mjs";
import { wichtigstes, wichtigstesMd, klappe } from "./testpersonen-wichtigstes.mjs";
import { mdText, texteWandeln } from "./seitentext.mjs";
export { hexZuLab, bunteFarben, weissraumKorridor };
import { readFile } from "node:fs/promises";
import { vorbildAbgleich, normVergleich } from "./leifui-vorbilder-regeln.mjs";
import GELERNT from "../daten/vorbilder-gelernt.json" with { type: "json" };
/** Gelerntes aus guten Apps (leifui-vorbilder.mjs); LEIFUI_OHNE_VORBILDER=1 schaltet es ab. */
export const VORBILDER_GELERNT = typeof process !== "undefined" && process.env?.LEIFUI_OHNE_VORBILDER === "1" ? null : GELERNT;

// Millimeter je CSS-Pixel am Handy. Früher 25,4/96 (CSS-Referenzpixel am Bildschirm in Armlänge): Das machte
// Ziele und Daumenwege am Handy rund 1,6-mal zu groß. Referenzhandy 6,1 Zoll: 390 CSS-px auf 64,6 mm Bildbreite
// (Datenblatt, 1170 px bei 460 ppi). Gerätegenaue Werte: GERAETE_MM in bedienung-regeln.mjs.
export const MM_PRO_PX = 64.6 / 390;
const GEWICHT = { hoch: 15, mittel: 7, niedrig: 3 };

export async function personasLaden(datei = new URL("../daten/personas.json", import.meta.url)) {
  return JSON.parse(await readFile(datei, "utf8"));
}
/** Empfohlene Zielgröße (WCAG 2.5.5, Apple HIG): darunter ist ein Daumenziel klar zu klein. */
export const ZIEL_PX = 44;
/** Unter so vielen Wörtern je Satz sind es Beschriftungen, keine Sätze (Annahme); Lesbarkeitsformeln gelten dort nicht. */
export const SATZ_MINDEST = 3;
export const wert = (persona, name) => persona.werte[name]?.wert;

// ── Altersmodell ─────────────────────────────────────────────────────────
const w = (wert, quelle, begruendung) => (begruendung ? { wert, quelle, begruendung } : { wert, quelle });

/** Erzeugt eine synthetische Persona für ein Alter (12–90). Benannte Personas überschreiben einzelne Werte. */
export function personaFuerAlter(alter) {
  const a = Math.min(90, Math.max(12, Math.round(Number(alter))));
  const handyZuerst = a < 30;
  const geraete = handyZuerst
    ? [{ id: "handy", breite: 390, hoehe: 844, eingabe: "daumen", einhaendig: true }]
    : [{ id: "desktop", breite: 1366, hoehe: 768, eingabe: "maus", einhaendig: false }, { id: "handy", breite: 390, hoehe: 844, eingabe: "daumen", einhaendig: a < 60 }];
  return {
    id: `alter-${a}`, name: `Person ${a}`, alter: a, synthetisch: true,
    kurz: `Aus dem Altersmodell erzeugte Person mit ${a} Jahren.`,
    geraete,
    werte: {
      woerterProMinute: a <= 60 ? w(238, "brysbaert2019") : w(Math.round(238 * (1 - 0.01 * (Math.min(a, 85) - 60))), "annahme", "Ab etwa 60 langsameres Lesen; 1 % je Jahr ist ein Startwert zum Kalibrieren."),
      gelesenerAnteil: w(0.28, "weinreich2008"),
      geduldSekunden: w(10, "nielsen1993"),
      ladezeitMaxSekunden: w(3, "google2016"),
      zielMinMm: w(9.2, "parhi2006", "Kleinste Daumen-Zielgröße ohne deutlichen Fehleranstieg (Parhi u. a. 2006), etwa 56 CSS-px. Für Ältere fehlt ein eigener Messwert."),
      zielMinPxMaus: a >= 65 ? w(44, "wcag22") : w(24, "wcag22"),
      fingerUngenauigkeitMm: w(1.5, "bi2013"),
      fittsFaktor: a <= 40 ? w(1, "annahme", "Basiswert jüngerer Erwachsener.") : w(Math.round((1 + 0.5 * Math.min(1, (a - 40) / 40)) * 100) / 100, "sleimen2013", "Ältere werden mit steigender Schwierigkeit stärker langsamer; Steigung als Startwert bis ×1,5 mit 80."),
      kontrastMin: a >= 65 ? w(7, "wcag22", "1.4.6 (7:1) gleicht nachlassende Kontrastempfindlichkeit aus.") : w(4.5, "wcag22"),
      schriftMinPx: a < 40 ? w(12, "annahme", "Unter 12 px ist Fließtext auch bei guter Sicht mühsam.") : w(a < 50 ? 14 : a < 60 ? 15 : 16, "presbyopie", "Altersweitsicht ab etwa 40 macht kleine Schrift schwer lesbar."),
      lesekompetenz: w(piaacFuerAlter(a).mittel, "piaac2023", a > 65 || a < 16 ? "PIAAC misst 16–65 Jahre; Wert der nächsten Altersgruppe." : undefined),
      anteilSchwacheLeser: w(piaacFuerAlter(a).schwach, "piaac2023"),
      wienerSachtextMax: w(a < 16 ? 6 : wienerZiel(piaacFuerAlter(a).schwach), "piaac2023", "Je größer der Anteil auf Stufe I oder darunter, desto einfacher muss der Text sein: Ziel = 11 − Anteil/8 (Startwert zum Kalibrieren)."),
      fleschMin: w(a < 25 || a >= 65 ? 60 : 50, "annahme", "Amstad-Bereich mittelschwer oder leichter (amstad1978)."),
      daumenSchwerOben: w(0.2, "annahme", "Oberes Fünftel liegt einhändig außerhalb des bequemen Daumenbereichs (hoober2013)."),
      symbolSchwere: w(a >= 60 ? "mittel" : "niedrig", "leung2009", "Ältere haben mehr Mühe mit unbeschrifteten, abstrakten Symbolen."),
      fachwortStufe: w(a < 30 ? 1 : a < 60 ? 2 : 3, "annahme", "1: nur Technikjargon stört; 2: auch Produktjargon; 3: auch gängige Anglizismen."),
      farbigkeitIdeal: w(a <= 20 || a >= 51 ? 6.5 : a >= 31 && a <= 40 ? 5.6 : 6.1, "reinecke2014", "Wahrgenommene Farbigkeit (1–9), bei der das Gefallen am höchsten ist; 6,1 ist der Gesamtwert für Altersgruppen ohne eigenen Wert."),
      komplexitaetIdeal: w(4.2, "reinecke2014", "Gefallen sinkt ab einer wahrgenommenen Komplexität von etwa 4,2 (1–9) deutlich."),
    },
    gewohnheiten: gewohnheitenFuerAlter(a),
  };
}

/** PIAAC 2023 Deutschland (Abb. 4.2 und 4.3): mittlere Lesekompetenz und Anteil auf Stufe I oder darunter. */
export const PIAAC = [
  { bis: 24, mittel: 279, schwach: 15 }, { bis: 34, mittel: 275, schwach: 20 }, { bis: 44, mittel: 268, schwach: 22 },
  { bis: 54, mittel: 260, schwach: 26 }, { bis: 200, mittel: 255, schwach: 27 },
];
export const piaacFuerAlter = (a) => PIAAC.find((g) => a <= g.bis);
export const wienerZiel = (schwach) => Math.round((11 - schwach / 8) * 10) / 10;

/** Erwartungen aus anderen Apps (Jakob-Gesetz): welche Muster diese Altersgruppe gewohnt ist. */
export function gewohnheitenFuerAlter(a) {
  return {
    navigationUnten: a < 45, // Tab-Leiste unten aus Messenger-, Video- und Foto-Apps
    erstAusprobieren: a < 30, // will erst sehen, was die App kann, bevor ein Konto nötig ist
    hilfeSichtbar: a >= 60, // fragt bei Problemen Familie oder sucht Hilfe (bitkom2026)
    sucheErwartet: a >= 25,
    versteckteNavigationStoert: a >= 50,
  };
}

/** Benannte Persona aus personas.json, aufgefüllt mit dem Altersmodell. */
export function personaVollstaendig(p) {
  const basis = personaFuerAlter(p.alter);
  return { ...basis, ...p, werte: { ...basis.werte, ...p.werte }, gewohnheiten: { ...basis.gewohnheiten, ...(p.gewohnheiten || {}) }, synthetisch: false };
}

// ── Text ─────────────────────────────────────────────────────────────────
/** Silben eines deutschen Wortes (Vokalgruppen; Diphthonge zählen einfach). */
export function silben(wort) {
  const t = wort.toLowerCase().replace(/[^a-zäöüß]/g, "");
  if (!t) return 0;
  return Math.max(1, (t.match(/[aeiouyäöü]+/g) || []).length);
}

/** Lesbarkeit eines deutschen Textes: Flesch nach Amstad und 1. Wiener Sachtextformel. */
export function lesbarkeit(text) {
  const saetze = String(text || "").split(/[.!?…]+(?:\s|$)|\n+/).map((s) => s.trim()).filter((s) => /\p{L}/u.test(s));
  const woerter = saetze.flatMap((s) => s.split(/\s+/)).map((x) => x.replace(/[^\p{L}\p{N}-]/gu, "")).filter((x) => /\p{L}/u.test(x));
  if (woerter.length < 20 || woerter.length / saetze.length < SATZ_MINDEST) return { woerter: woerter.length, saetze: saetze.length, genug: false };
  const s = woerter.map(silben);
  const satzlaenge = woerter.length / saetze.length;
  const silbenProWort = s.reduce((x, y) => x + y, 0) / woerter.length;
  const ms = (100 * s.filter((n) => n >= 3).length) / woerter.length;
  const es = (100 * s.filter((n) => n === 1).length) / woerter.length;
  const iw = (100 * woerter.filter((x) => x.length > 6).length) / woerter.length;
  return {
    woerter: woerter.length, saetze: saetze.length, genug: true,
    satzlaenge: runden(satzlaenge), silbenProWort: runden(silbenProWort, 2),
    flesch: runden(180 - satzlaenge - 58.5 * silbenProWort),
    wienerSachtext: runden(0.1935 * ms + 0.1672 * satzlaenge + 0.1297 * iw - 0.0327 * es - 0.875),
  };
}

// Stufe, ab der ein Wort stört (1 = schon Jüngere, 3 = erst Ältere). Eigene Liste, Annahme.
export const FACHWOERTER = {
  1: ["api", "token", "oauth", "webhook", "cache", "repo", "deploy", "json", "sdk", "backend", "frontend", "rpc", "payload", "endpoint"],
  2: ["dashboard", "workspace", "widget", "plugin", "template", "toggle", "feed", "sync", "synchronisieren", "onboarding", "tracker", "workflow", "board", "sprint", "backlog", "integration"],
  3: ["login", "log-in", "account", "upload", "download", "cloud", "backup", "tab", "streak", "settings", "share", "feedback", "update", "community", "premium", "app-store", "push"],
};
const BEKANNTE_KUERZEL = new Set(["OK", "PDF", "PC", "TV", "USA", "EU", "DE", "AG", "GMBH", "KI", "ICH", "FAQ", "PIN", "SMS", "WLAN", "USB", "AM", "PM"]);

/** Wörter und Abkürzungen, die eine Persona dieser Fachwortstufe vermutlich nicht versteht. */
export function verstaendnis(text, stufe) {
  const t = String(text || "");
  const woerter = new Set((t.toLowerCase().match(/[\p{L}-]+/gu) || []));
  const fremd = [];
  for (let s = 1; s <= stufe; s++) for (const x of FACHWOERTER[s]) if (woerter.has(x)) fremd.push(x);
  const kuerzel = [...new Set(t.match(/\b[A-ZÄÖÜ]{2,5}\b/g) || [])].filter((k) => !BEKANNTE_KUERZEL.has(k) && !fremd.includes(k.toLowerCase()));
  return { fremd, kuerzel };
}

// ── Bewegung und Suche ───────────────────────────────────────────────────
/** FFitts-Werte aus Bi, Li, Zhai 2013 (Zeigefinger, 2D-Ziele): T = a + b · log2(A / We + 1), a in s, b in s je bit. */
export const FFITTS_BI2013 = { a: 0.1098, b: 0.1154, sigmaMm: 1.5 };

/**
 * Zeigezeit in s. Finger: FFitts mit Fingerungenauigkeit σa und den Werten aus bi2013.
 * Maus: Fitts (Shannon) mit a = 0,1 s und b = 0,15 s (Annahme, nicht belegt).
 */
export function zeigezeit(abstandPx, kantePx, { eingabe = "maus", sigmaMm = FFITTS_BI2013.sigmaMm, a, b, faktor = 1, mmProPx = MM_PRO_PX } = {}) {
  if (eingabe !== "daumen") return (a ?? 0.1) + (b ?? 0.15) * faktor * Math.log2(abstandPx / Math.max(kantePx, 1) + 1);
  a ??= FFITTS_BI2013.a; b ??= FFITTS_BI2013.b;
  const d = abstandPx * mmProPx, wmm = Math.max(kantePx, 1) * mmProPx;
  const sigma = wmm / 4.133;
  const we = Math.sqrt(2 * Math.PI * Math.E) * Math.sqrt(Math.max(sigma ** 2 - sigmaMm ** 2, 0.01));
  return a + b * faktor * Math.log2(d / we + 1);
}
/** Entscheidungszeit in s nach Hick-Hyman. */
export const suchzeit = (anzahl, b = 0.2) => b * Math.log2(anzahl + 1);

// Synonyme für den Informationsduft (Fu & Pirolli 2007): Wörter, mit denen Menschen dasselbe suchen.
export const SYNONYME = {
  termin: ["kalender", "ereignis", "event", "termine"], eintragen: ["hinzufügen", "neu", "+", "anlegen", "erstellen", "plus", "add"],
  aufgabe: ["todo", "to-do", "aufgaben", "erledigen"], suche: ["such", "finden", "search", "lupe"],
  einstellungen: ["settings", "optionen", "profil", "konto", "zahnrad"], löschen: ["entfernen", "papierkorb", "delete"],
  export: ["exportieren", "herunterladen", "download", "sichern"], anmelden: ["login", "einloggen", "konto", "registrieren", "starten", "loslegen"],
  rückgängig: ["zurück", "undo"], hilfe: ["support", "faq", "kontakt", "fragen"],
  kontakt: ["contact", "feedback", "ansprechpartner", "schreiben sie uns", "hilfe", "service", "impressum"],
};
// „E-Mail“ und „Telefon“ fehlen bei kontakt bewusst: Sie stehen auch in Newsletter- und Formularfeldern (echter Test 12.12.2026).
// Bindestrich-Weichen (&shy;) und Groß/Klein entfernen, damit „Kon­takt“ wie „Kontakt“ zählt.
const normal = (s) => String(s || "").replace(/­/g, "").toLowerCase();
const maske = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Trifft ein Wort am Wortanfang (auch in Zusammensetzungen wie „Suchfeld“), nicht mitten im Wort („Betrugsversuche“). */
export const wortAnfang = (text, wort) => new RegExp(`(^|[^\\p{L}\\p{N}])${maske(normal(wort))}`, "u").test(normal(text));
/**
 * Wie stark ein Bedienelement nach den Aufgabenwörtern „riecht“: 2 je direktem Treffer, 1 je Synonym.
 * Versteckte Hinweise (Klasse, id, Linkpfad) zählen 1: Ein Lupen-Knopf heißt im Code oft „search“.
 * Lange Texte (Anrisstexte, über 8 Wörter) riechen halb so stark: Menschen suchen Ziele in kurzen Beschriftungen.
 */
export function duft(ziel, woerter) {
  const t = `${ziel.text || ""} ${ziel.name || ""}`, h = ziel.hinweis || "";
  let p = 0;
  for (const wort of woerter) {
    const syn = SYNONYME[normal(wort)] || [];
    if (wortAnfang(t, wort)) p += 2;
    else if (syn.some((s) => wortAnfang(t, s))) p += 1;
    else if (h && (wortAnfang(h, wort) || syn.some((s) => wortAnfang(h, s)))) p += 1;
  }
  return t.trim().split(/\s+/).length > 8 ? p / 2 : p;
}
/** Standardaufgaben der Personas nur, wenn die App ihr Thema irgendwo nennt; sonst entstehen Fehlbefunde über fremde Funktionen. */
export function aufgabePasst(aufgabe, text) {
  const wort = normal(aufgabe.trim().split(/\s+/)[0]);
  return [wort, ...(SYNONYME[wort] || [])].some((x) => wortAnfang(text, x));
}
/** Zeit fürs Scrollen bis zu einem Ziel unterhalb des ersten Bildschirms: je Bildschirmhöhe 1 s Überfliegen (Annahme, zu kalibrieren). */
export const scrollzeit = (y, hoehe, jeBildschirm = 1) => (y > hoehe ? Math.ceil((y - hoehe) / hoehe) * jeBildschirm : 0);
/** Cookie-Hinweise: Menschen klicken sie weg; die Simulation wählt immer die sparsamste Möglichkeit, nie „Akzeptieren“. */
export const BANNER_ABLEHNEN = /^(nur\s+(technisch\s+)?(notwendige|erforderliche|essenzielle|essentielle|funktionale)(\s+cookies)?(\s+(akzeptieren|zulassen|erlauben|verwenden))?|((alle|optionale|zusätzliche|weitere|nicht\s+(notwendige|erforderliche))(\s+cookies)?\s+|cookies\s+)?ablehnen|(reject|decline)(\s+(all|additional|optional|non[- ]essential))?(\s+cookies)?|only\s+(necessary|essential|required)(\s+cookies)?|(necessary|essential|required)(\s+cookies)?\s+only|(accept|use|allow)\s+(only\s+)?(necessary|essential|required)(\s+cookies)?(\s+only)?)$/i;
/** Wenn nichts nach dem Ziel riecht, gehen Menschen zuerst „hinein“ (App öffnen, Loslegen, Weiter). */
export const EINSTIEG = /öffnen|starten|loslegen|los geht|ausprobieren|weiter|zur app|web-app|get started|open app/i;
/** Riecht nichts, öffnen Menschen in Apps zuerst das Menü (Hamburger, „Mehr“), bevor sie aufgeben (NN/g, verborgene Navigation). */
export const MENUE = /^(menü|menu|hauptmenü|navigation|mehr|more|weitere optionen)$|menü öffnen|open menu|navigation öffnen/i;
/** Klicks, die eine Simulation nie ausführt (Kauf, Versand, Löschen, Abmelden …). */
export const GEFAEHRLICH = /löschen|entfernen|kaufen|bestellen|bezahlen|\bzahlen\b|auszahl|zahlungspflichtig|kostenpflichtig|abonnieren|abmelden|senden|absenden|abschicken|abschließen|(?<!\ban)kündig|storni|sperren|zurücksetz|überweis|abbuch|spenden|veröffentlichen|\bleeren\b|deaktivier|konto schlie(ß|ss)|aufgeben|kauf bestätig|donate|transfer|delete|remove|clear all|\breset\b|buy|pay|order|checkout|subscribe|log ?out|sign out|send|publish/i;
// Versteckte Hinweise (Klasse, id, Linkpfad) und reine Löschzeichen: so ein Ziel klickt die Simulation nicht an.
// „reset“ fehlt: Stil-Klassen (button-reset) und „Passwort vergessen“-Links sind harmlos.
const GEFAEHRLICH_VERSTECKT = /\b(delete|remove|trash|destroy|unsubscribe|logout|signout|log out|sign out)\b|l(ö|oe)sch|entfernen|\bentfern\b|abmeld/i;
export const tabu = (z) => {
  // CSS-Module schreiben camelCase: „deleteButton“ sagt ebenfalls „delete“.
  const hinweis = String(z.hinweis || "").replace(/([a-z0-9])([A-Z])/g, "$1 $2");
  return GEFAEHRLICH_VERSTECKT.test(hinweis) || (/^(x|[\s×✕✖✗✘❌🗑️]+)$/iu.test(z.text || "") && !/close|schlie(ß|ss)|dismiss/i.test(`${hinweis} ${z.name || ""}`));
};

// ── Ästhetik ─────────────────────────────────────────────────────────────
/** Buntheit nach Hasler & Süsstrunk (2003) aus RGBA-Pixeln. */
export function buntheit(px) {
  let n = 0, sRg = 0, sYb = 0, qRg = 0, qYb = 0;
  for (let i = 0; i < px.length; i += 16) { // jedes vierte Pixel reicht
    const rg = px[i] - px[i + 1], yb = 0.5 * (px[i] + px[i + 1]) - px[i + 2];
    n++; sRg += rg; sYb += yb; qRg += rg * rg; qYb += yb * yb;
  }
  const mRg = sRg / n, mYb = sYb / n;
  const sdRg = Math.sqrt(Math.max(qRg / n - mRg ** 2, 0)), sdYb = Math.sqrt(Math.max(qYb / n - mYb ** 2, 0));
  return runden(Math.hypot(sdRg, sdYb) + 0.3 * Math.hypot(mRg, mYb));
}
export const buntheitStufe = (m) => (m < 15 ? "kaum bunt" : m < 33 ? "leicht bunt" : m < 59 ? "mittel bunt" : m < 82 ? "recht bunt" : "sehr bunt");

// ── Wahrnehmungsmodell nach Reinecke u. a. (2013) ────────────────────────
// Bildschirmfoto 1024 × 768 wie im Paper; hier halb aufgelöst (512 × 384), Flächen
// werden auf die volle Größe hochgerechnet. Koeffizienten aus Tabelle 2 und 3.
export const REINECKE_BREITE = 1024, REINECKE_HOEHE = 768;
export const W3C_FARBEN = {
  black: [0, 0, 0], silver: [192, 192, 192], gray: [128, 128, 128], white: [255, 255, 255], maroon: [128, 0, 0], red: [255, 0, 0],
  purple: [128, 0, 128], fuchsia: [255, 0, 255], green: [0, 128, 0], lime: [0, 255, 0], olive: [128, 128, 0], yellow: [255, 255, 0],
  navy: [0, 0, 128], blue: [0, 0, 255], teal: [0, 128, 128], aqua: [0, 255, 255],
};
const NAH = 64; // „close to“: euklidischer RGB-Abstand (Annahme, im Paper nicht beziffert)

/** Anteile (0–1) der Pixel nahe einer der 16 W3C-Farben. */
export function w3cAnteile(px) {
  const z = Object.fromEntries(Object.keys(W3C_FARBEN).map((k) => [k, 0]));
  const farben = Object.entries(W3C_FARBEN);
  let n = 0;
  for (let i = 0; i < px.length; i += 8) { // jedes zweite Pixel
    n++;
    let best = null, d = Infinity;
    for (const [k, [r, g, b]] of farben) { const e = (px[i] - r) ** 2 + (px[i + 1] - g) ** 2 + (px[i + 2] - b) ** 2; if (e < d) { d = e; best = k; } }
    if (d <= NAH * NAH) z[best]++;
  }
  for (const k in z) z[k] /= n;
  return z;
}

/** Mittelwerte im HSV-Raum in OpenCV-Skalen (H 0–179, S und V 0–255). */
export function hsvMittel(px) {
  let h = 0, s = 0, v = 0, n = 0;
  for (let i = 0; i < px.length; i += 8) {
    const r = px[i] / 255, g = px[i + 1] / 255, b = px[i + 2] / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    let hue = 0;
    if (d) hue = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h += ((hue * 60 + 360) % 360) / 2; s += max ? (d / max) * 255 : 0; v += max * 255; n++;
  }
  return { h: h / n, s: s / n, v: v / n };
}

/** Farbigkeit nach [37]: Mittel + Streuung von Chroma/Helligkeit im CIELab-Raum. */
export function labSaettigung(px) {
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  let s = 0, q = 0, n = 0;
  for (let i = 0; i < px.length; i += 16) {
    const r = lin(px[i]), g = lin(px[i + 1]), b = lin(px[i + 2]);
    const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), zz = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
    const L = 116 * y - 16, a = 500 * (x - y), bb = 200 * (y - zz);
    const sat = L > 1 ? Math.hypot(a, bb) / L : 0;
    s += sat; q += sat * sat; n++;
  }
  const m = s / n;
  return m + Math.sqrt(Math.max(q / n - m * m, 0));
}

const helligkeit = (px, breite) => (x, y) => { const i = (y * breite + x) * 4; return 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]; };

/** Quadtree-Zerlegung nach Helligkeits-Entropie (Zheng u. a. 2009): Zahl der Blätter. */
export function quadtreeBlaetter(px, breite, hoehe, { schwelle = 0.5, minimum = 4 } = {}) {
  const hell = helligkeit(px, breite);
  const entropie = (x0, y0, b, h) => {
    const hist = new Array(32).fill(0); let n = 0;
    const schritt = Math.max(1, Math.floor(Math.min(b, h) / 32));
    for (let y = y0; y < y0 + h; y += schritt) for (let x = x0; x < x0 + b; x += schritt) { hist[Math.min(31, hell(x, y) >> 3)]++; n++; }
    return -hist.reduce((s, c) => (c ? s + (c / n) * Math.log2(c / n) : s), 0);
  };
  const teilen = (x, y, b, h) => {
    if (b < 2 * minimum || h < 2 * minimum || entropie(x, y, b, h) < schwelle) return 1;
    const b2 = b >> 1, h2 = h >> 1;
    return teilen(x, y, b2, h2) + teilen(x + b2, y, b - b2, h2) + teilen(x, y + h2, b2, h - h2) + teilen(x + b2, y + h2, b - b2, h - h2);
  };
  return teilen(0, 0, breite, hoehe);
}

/** Raumbasierte Zerlegung (X-Y-Schnitt, Ha u. a. 1995): Inhaltsblätter und ihre Fläche in Pixeln. */
export function xySchnitt(px, breite, hoehe, { minimum = 4, luecke = 2, ruhe = 10 } = {}) {
  const hell = helligkeit(px, breite);
  // Hintergrund = häufigste Helligkeit; nur Zeilen/Spalten in Hintergrundfarbe trennen Inhalte.
  const hist = new Array(256).fill(0);
  for (let y = 0; y < hoehe; y += 2) for (let x = 0; x < breite; x += 2) hist[Math.round(hell(x, y))]++;
  const grund = hist.indexOf(Math.max(...hist));
  const ruhig = (x0, y0, x1, y1, zeile, i) => {
    for (let k = zeile ? x0 : y0; k < (zeile ? x1 : y1); k++) if (Math.abs((zeile ? hell(k, i) : hell(i, k)) - grund) > ruhe) return false;
    return true;
  };
  const blaetter = [];
  const zerlegen = (x0, y0, x1, y1, tiefe) => {
    // leere Ränder abschneiden
    while (y0 < y1 && ruhig(x0, y0, x1, y1, true, y0)) y0++;
    while (y1 > y0 && ruhig(x0, y0, x1, y1, true, y1 - 1)) y1--;
    while (x0 < x1 && ruhig(x0, y0, x1, y1, false, x0)) x0++;
    while (x1 > x0 && ruhig(x0, y0, x1, y1, false, x1 - 1)) x1--;
    if (x1 - x0 < minimum || y1 - y0 < minimum) return;
    if (tiefe < 12) for (const zeile of [true, false]) {
      const [a, e] = zeile ? [y0, y1] : [x0, x1];
      let lauf = 0;
      for (let i = a + 1; i < e - 1; i++) {
        if (ruhig(x0, y0, x1, y1, zeile, i)) lauf++;
        else { if (lauf >= luecke) { const mitte = i - Math.ceil(lauf / 2); if (zeile) { zerlegen(x0, y0, x1, mitte, tiefe + 1); zerlegen(x0, mitte, x1, y1, tiefe + 1); } else { zerlegen(x0, y0, mitte, y1, tiefe + 1); zerlegen(mitte, y0, x1, y1, tiefe + 1); } return; } lauf = 0; }
      }
    }
    blaetter.push((x1 - x0) * (y1 - y0));
  };
  zerlegen(0, 0, breite, hoehe, 0);
  return { blaetter: blaetter.length, flaeche: blaetter.reduce((s, x) => s + x, 0) };
}

/**
 * Merkmale für beide Modelle. px: RGBA in breite × hoehe (beliebig verkleinert);
 * dom: { textFlaeche (px² bei 1024 × 768), textGruppen, bildBereiche }.
 */
export function reineckeMerkmale(px, breite, hoehe, dom = {}) {
  const faktor = (REINECKE_BREITE * REINECKE_HOEHE) / (breite * hoehe);
  const xy = xySchnitt(px, breite, hoehe);
  const textFlaeche = dom.textFlaeche || 0;
  return {
    w3c: w3cAnteile(px), hsv: hsvMittel(px), hasler: buntheit(px), labSaettigung: runden(labSaettigung(px), 3),
    quadtreeBlaetter: quadtreeBlaetter(px, breite, hoehe), xyBlaetter: xy.blaetter,
    textFlaeche, nichtTextFlaeche: Math.max(0, Math.round(xy.flaeche * faktor - textFlaeche)),
    textGruppen: dom.textGruppen || 0, bildBereiche: dom.bildBereiche || 0,
  };
}

// Komplexität, Tabelle 3: Für Text- und Nicht-Text-Fläche druckt das Paper b gerundet als .000.
// Abgeleitet aus β über dieselben Merkmale im Farbigkeitsmodell (b = β-Verhältnis × b aus Tabelle 2),
// unter der Annahme gleich streuender Mittelwertbewertungen beider Experimente.
export const KOMPLEX_TEXT = 1.0e-5, KOMPLEX_NICHTTEXT = 5.0e-6;

/** Wahrgenommene Farbigkeit und Komplexität auf der Skala 1–9 (Reinecke u. a. 2013). */
export function reineckeModell(m) {
  const k = (x) => Math.min(9, Math.max(1, runden(x)));
  const farbigkeit = -0.68 + 2.45 * m.w3c.gray + 2.74 * m.w3c.white + 1.6 * m.w3c.maroon + 1.85 * m.w3c.green - 3.17 * m.w3c.lime - 3.91 * m.w3c.blue + 1.01 * m.w3c.teal
    + 0.01 * m.hsv.s + 0.03 * m.hasler + 0.06 * m.bildBereiche + 3.74e-4 * m.quadtreeBlaetter - 1.48e-6 * m.textFlaeche + 1.86e-6 * m.nichtTextFlaeche;
  const komplexitaet = 0.637 + KOMPLEX_TEXT * m.textFlaeche + KOMPLEX_NICHTTEXT * m.nichtTextFlaeche + 0.005 * m.xyBlaetter + 0.052 * m.textGruppen
    + 0.056 * m.bildBereiche + 0.011 * m.labSaettigung + 0.005 * m.hsv.h;
  return { farbigkeit: k(farbigkeit), komplexitaet: k(komplexitaet) };
}

// ── Bewertung ────────────────────────────────────────────────────────────
/**
 * Bewertet eine Messung aus Sicht einer Persona auf einem Gerät.
 * Jeder Befund: schwere, art, text (Beleg), sicht (Ich-Satz der Persona), vorschlag, quelle.
 */
export function bewerten(messung, persona, geraet, { vorbilder = VORBILDER_GELERNT } = {}) {
  const befunde = [];
  const neu = (schwere, art, text, extra = {}) => befunde.push({ schwere, art, text, sicht: SICHT[art]?.(persona, extra) || "", vorschlag: VORSCHLAG[art] || "", sicherheit: sicherheitVonArt(art), ...extra });
  const daumen = geraet.eingabe === "daumen";
  const g = persona.gewohnheiten || {};
  // Seitentyp: Bei Artikeln ist Lesen das Ziel, längere Texte und Lesezeit sind dort kein Mangel.
  const artikel = messung.typ === "artikel";
  // Formular: Die Felder sind die Aufgabe. Blick auf Beschriftungen, wenig Inhalt und fehlende Navigation sind dort richtig.
  const formular = messung.typ === "formular";

  const laden = messung.ladezeitMs / 1000;
  if (laden > wert(persona, "ladezeitMaxSekunden")) neu("hoch", "ladezeit", `Laden dauert ${f(laden)} s; ab ${wert(persona, "ladezeitMaxSekunden")} s bricht ein großer Teil mobil ab.`, { quelle: "google2016" });
  if (daumen && messung.vw > geraet.breite * 1.05) neu("hoch", "keine-handyansicht", `Seite rendert ${messung.vw} px breit statt ${geraet.breite} px und wird verkleinert angezeigt.`);
  if (messung.ueberlauf > 4) neu("hoch", "ueberlauf", `Seite ist ${messung.ueberlauf} px breiter als der Bildschirm${messung.ueberlaufStellen?.length ? `, verursacht von ${messung.ueberlaufStellen.slice(0, 3).map((s) => s.selektor).join(", ")}` : ""}.`, { boxen: messung.ueberlaufStellen?.map((s) => s.box) });
  if (messung.muster?.ueberdeckung > 0.3) neu("mittel", "ueberdeckung", `Ein Fenster oder Banner verdeckt ${Math.round(messung.muster.ueberdeckung * 100)} % des ersten Bildschirms.`);

  const lb = lesbarkeit(messung.text);
  if (lb.genug) {
    const wienerMax = wert(persona, "wienerSachtextMax") + (artikel ? 2 : 0), fleschMin = wert(persona, "fleschMin") - (artikel ? 10 : 0);
    const schwache = wert(persona, "anteilSchwacheLeser");
    if (lb.wienerSachtext > wienerMax) neu("mittel", "lesbarkeit", `Text entspricht etwa Schulstufe ${f(lb.wienerSachtext)} (Ziel ≤ ${f(wienerMax)}${schwache ? `; ${schwache} % dieser Altersgruppe lesen höchstens auf PIAAC-Stufe I` : ""}).`, { quelle: schwache ? "piaac2023" : "bamberger1984" });
    if (lb.flesch < fleschMin) neu("mittel", "lesbarkeit-flesch", `Flesch-Wert ${f(lb.flesch)} (Ziel ≥ ${fleschMin}); Sätze ø ${f(lb.satzlaenge)} Wörter.`, { quelle: "amstad1978" });
  }
  const vs = verstaendnis(messung.text, wert(persona, "fachwortStufe") ?? 2);
  if (vs.fremd.length) neu(vs.fremd.length > 3 ? "mittel" : "niedrig", "fachwoerter", `${vs.fremd.length} Begriffe, die diese Person vermutlich nicht sicher versteht.`, { quelle: "annahme", beispiele: vs.fremd.slice(0, 8) });
  if (vs.kuerzel.length && persona.alter >= 50) neu("niedrig", "abkuerzungen", `${vs.kuerzel.length} unerklärte Abkürzungen.`, { beispiele: vs.kuerzel.slice(0, 8) });

  const minPx = daumen ? wert(persona, "zielMinMm") / MM_PRO_PX : wert(persona, "zielMinPxMaus") ?? 24;
  const ziele = messung.ziele || [];
  // Am Handy zwei Stufen: unter 44 px klar zu klein; bis 9,2 mm (≈ 56 px) steigt nur die Fehlerquote etwas.
  const kante = (z) => Math.min(z.w, z.h), klarPx = daumen ? Math.min(minPx, ZIEL_PX) : minPx;
  const flaechen = ziele.filter((z) => !z.imSatz && !z.system);
  const klein = flaechen.filter((z) => kante(z) < klarPx - 0.5 - (geraet.toleranzPx || 0));
  const knapp = daumen ? flaechen.filter((z) => kante(z) >= klarPx - 0.5 && kante(z) < minPx) : [];
  if (klein.length) neu(klein.length / flaechen.length > 0.25 ? "hoch" : "mittel", "zielgroesse",
    `${klein.length} von ${flaechen.length} Bedienelementen kleiner als ${Math.round(klarPx)} px${daumen ? ` (${f(runden(klarPx * MM_PRO_PX))} mm)` : ""}.`,
    { quelle: daumen ? "parhi2006" : "wcag22", beispiele: namen(klein), selektoren: wo(klein) });
  else if (knapp.length) neu("niedrig", "zielgroesse",
    `${knapp.length} von ${flaechen.length} Bedienelementen sind mindestens ${Math.round(klarPx)} px groß, aber kleiner als die empfohlenen ${f(wert(persona, "zielMinMm"))} mm; geschätzt bis ${Math.round(100 * fehlerquote(Math.min(...knapp.map(kante)) * MM_PRO_PX))} % Fehltaps.`,
    { quelle: "parhi2006", sicherheit: "wahrscheinlich", beispiele: namen(knapp), selektoren: wo(knapp), vorschlag: "Nur die häufigsten Aktionen auf etwa 56 px (9,2 mm) vergrößern." });
  const stumm = ziele.filter((z) => !z.text && !z.name);
  if (stumm.length) neu("hoch", "ohne-namen", `${stumm.length} ${stumm.length === 1 ? "Bedienelement hat" : "Bedienelemente haben"} weder sichtbaren Text noch Namen.`, { beispiele: stumm.slice(0, 5).map((z) => z.selektor), selektoren: stumm.slice(0, 5).map((z) => z.selektor), alleStellen: stumm.map((z) => z.selektor), boxen: stumm.map((z) => ({ x: z.x, y: z.y, w: z.w, h: z.h })) });
  const nurSymbol = ziele.filter((z) => !z.text && z.name);
  if (nurSymbol.length > 3) neu(wert(persona, "symbolSchwere") || "niedrig", "nur-symbol", `${nurSymbol.length} Bedienelemente zeigen nur ein Symbol.`, { quelle: "leung2009", beispiele: namen(nurSymbol) });
  const oben = ziele.filter((z) => z.y >= 0 && z.y + z.h / 2 < messung.vh * (wert(persona, "daumenSchwerOben") ?? 0));
  if (daumen && geraet.einhaendig && oben.length) neu("niedrig", "daumenzone", `${oben.length} ${oben.length === 1 ? "Bedienelement liegt" : "Bedienelemente liegen"} im oberen Bildschirmfünftel.`, { quelle: "hoober2013", beispiele: namen(oben) });

  const sichtbar = ziele.filter((z) => z.y < messung.vh && z.y + z.h > 0);
  const entscheidung = suchzeit(sichtbar.length);
  if (entscheidung > 1) neu("mittel", "auswahl", `${sichtbar.length} Bedienelemente auf dem ersten Bildschirm; Entscheidungszeit ≈ ${f(entscheidung)} s.`, { quelle: "hick1952" });

  const zeichen = (messung.schriften || []).reduce((s, x) => s + x.zeichen, 0) || 1;
  const winzig = (messung.schriften || []).filter((x) => x.px < wert(persona, "schriftMinPx")).reduce((s, x) => s + x.zeichen, 0);
  if (winzig / zeichen > 0.1) neu(persona.alter >= 50 ? "hoch" : "mittel", "schrift", `${Math.round((100 * winzig) / zeichen)} % des Textes kleiner als ${wert(persona, "schriftMinPx")} px.`, { quelle: persona.werte.schriftMinPx?.quelle });
  const schwach = (messung.kontraste || []).filter((k) => k.verhaeltnis < (k.gross ? Math.min(3 * wert(persona, "kontrastMin") / 4.5, 4.5) : wert(persona, "kontrastMin")));
  if (schwach.length) neu(schwach.length > 3 ? "hoch" : "mittel", "kontrast", `${schwach.length} ${schwach.length === 1 ? "Text" : "Texte"} unter ${wert(persona, "kontrastMin")}:1 (schwächster ${f(Math.min(...schwach.map((k) => k.verhaeltnis)))}:1).`, { quelle: "wcag22", beispiele: schwach.slice(0, 5).map((k) => k.text) });
  const apcaSchwach = (messung.kontraste || [])
    .filter((k) => k.textFarbe && k.grundFarbe)
    .map((k) => ({ ...k, apca: apcaPruefen({ text: k.textFarbe, grund: k.grundFarbe, schriftPx: k.schriftPx || (k.gross ? 24 : 16), gewicht: k.gewicht || 400 }) }))
    .filter((k) => k.apca && !k.apca.bestanden);
  if (apcaSchwach.length) {
    const kleinster = apcaSchwach.reduce((a, b) => (b.apca.betrag < a.apca.betrag ? b : a));
    neu("niedrig", "apca-kontrast", `${apcaSchwach.length} ${apcaSchwach.length === 1 ? "Text verfehlt" : "Texte verfehlen"} den wahrnehmungsbasierten APCA-Kontrast (schwächster: „${kleinster.text}“, ${kleinster.apca.polaritaet}, Lc ${kleinster.apca.betrag} statt ≥ ${kleinster.apca.mindest}).`, {
      quelle: "apca",
      sicherheit: "wahrscheinlich",
      vorschlag: `Kontrast für ${kleinster.schriftPx || 16} px erhöhen, bis APCA |Lc| ≥ ${kleinster.apca.mindest} erreicht ist (besonders im Dark Mode und bei dünner Schrift).`,
      beispiele: apcaSchwach.slice(0, 5).map((k) => k.text),
    });
  }

  // Eine Sache hervorheben: Jeder zusätzliche auffällige Reiz verlangsamt die Suche nach dem eigentlichen
  // Ziel (Theeuwes 1992). Faustregel aus der Praxis (App Breakdown): mehr als zwei Hervorhebungen = Hauptaktion unklar.
  const hv = messung.hervorhebung;
  if (hv) {
    const n = hv.laut.length + hv.bewegt;
    if (n > 2) neu(n >= 5 ? "hoch" : "mittel", "zu-viele-hervorhebungen", `${n} Dinge rufen auf dem ersten Bildschirm gleichzeitig nach Aufmerksamkeit${hv.bewegt ? " (eins davon bewegt sich)" : ""}; mehr als zwei heißt meist, die Hauptaktion ist nicht entschieden.`, { quelle: "theeuwes1992", beispiele: hv.laut.filter(Boolean).slice(0, 5) });
    else if (n === 0 && !artikel && !formular && ziele.length > 3) neu("niedrig", "keine-hauptaktion", "Keine hervorgehobene Hauptaktion auf dem ersten Bildschirm.", { quelle: "appbreakdown" });
  }

  // Gestaltung über die ganze Seite: Einheitlichkeit (Knöpfe, Schatten, Farben, Schrift) und Ordnung (Kanten, Abstände, Weißraum).
  gestaltungBefunde(messung.gestaltung, messung.weissraum, neu, artikel, messung);
  for (const b of sehenBefunde({ farbmarken: messung.farbmarken })) neu(b.schwere, b.art, b.text, { quelle: b.quelle, beispiele: b.beispiele, boxen: b.boxen });
  // Beim Bedienen beobachtet (verhalten-browser.mjs): gemessene Folgen, keine Schätzung.
  if (messung.verhalten) for (const b of verhaltenBefunde(messung.verhalten).befunde) neu(b.schwere, b.art, `${b.text}.`, { sicht: b.sicht, vorschlag: b.vorschlag, sicherheit: b.heuristik ? "wahrscheinlich" : "sicher", beispiele: b.beispiele, selektoren: b.selektoren, boxen: b.boxen });
  if (messung.formulare) for (const b of formularPruefen(messung.formulare, { touch: daumen, verhalten: messung.formularVerhalten }).befunde) neu(b.schwere, b.art, b.text, { quelle: b.quelle, beispiele: b.beispiele, boxen: b.boxen });
  barriereBefunde(messung.axe, befunde, neu);

  // Erster Eindruck (lindgaard2006: Urteil in 50 ms) mit dem Wahrnehmungsmodell (reinecke2013)
  // und den Altersvorlieben (reinecke2014): Abstand zur jeweils beliebtesten Farbigkeit und Komplexität.
  const ae = messung.aesthetik;
  if (ae?.farbigkeit) {
    const fi = wert(persona, "farbigkeitIdeal") ?? 6.1, ki = wert(persona, "komplexitaetIdeal") ?? 4.2;
    const beleg = (x, ideal) => `${f(x)} von 9 (beliebtester Wert dieser Altersgruppe ${f(ideal)})`;
    if (ae.farbigkeit < fi - 2.5) neu(persona.alter >= 51 ? "mittel" : "niedrig", "farblos", `Wahrgenommene Farbigkeit ${beleg(ae.farbigkeit, fi)}.`, { quelle: "reinecke2014" });
    if (ae.farbigkeit > fi + 1.5) neu("niedrig", "zu-bunt", `Wahrgenommene Farbigkeit ${beleg(ae.farbigkeit, fi)}.`, { quelle: "reinecke2014" });
    if (ae.komplexitaet >= ki + 1.3) neu(ae.komplexitaet >= ki + 2.3 ? "hoch" : "mittel", "unruhe", `Wahrgenommene Komplexität ${beleg(ae.komplexitaet, ki)}.`, { quelle: "reinecke2014" });
    if (ae.komplexitaet < ki - 2 && !formular) neu("niedrig", "leer", `Wahrgenommene Komplexität ${beleg(ae.komplexitaet, ki)}.`, { quelle: "reinecke2014" });
  }

  // Gewohnheiten aus anderen Apps (Jakob-Gesetz).
  const m = messung.muster || {};
  if (daumen && g.navigationUnten && !m.navUnten && !artikel && !formular && ziele.length > 6) neu("niedrig", "gewohnheit-navigation", "Keine Navigationsleiste unten, wie sie diese Altersgruppe aus anderen Apps kennt.", { quelle: "jakob2000" });
  if (g.erstAusprobieren && m.passwortOben) neu("mittel", "gewohnheit-konto-zuerst", "Schon auf dem ersten Bildschirm wird ein Passwort verlangt.", { quelle: "annahme" });
  if (g.hilfeSichtbar && !m.hilfe) neu("mittel", "gewohnheit-hilfe", "Kein sichtbarer Weg zu Hilfe oder Kontakt.", { quelle: "bitkom2026" });
  if (g.sucheErwartet && !m.suche && ziele.length > 40) neu("niedrig", "gewohnheit-suche", `${ziele.length} Bedienelemente, aber keine Suche.`, { quelle: "jakob2000" });
  if (m.nurVersteckteNavigation) neu(g.versteckteNavigationStoert ? "mittel" : "niedrig", "versteckte-navigation", "Die Navigation steckt nur hinter einem Menüsymbol.", { quelle: "nngHamburger" });

  // Simulierte Aufgaben (Informationsduft).
  for (const a of messung.aufgaben || []) {
    if (a.ergebnis.includes("Umweg")) neu("mittel", "aufgabe-umweg", `Aufgabe „${a.aufgabe}“ nur über ${a.umwege || 1} Umweg(e) gelöst (falscher Bereich, zurück).`, { quelle: "fu2007", beispiele: a.schritte.map((s) => s.text) });
    if (a.ergebnis === "verloren") neu("hoch", "aufgabe-verloren", `Aufgabe „${a.aufgabe}“: nach ${a.schritte.length} Schritt(en) kein passender Knopf mehr.`, { quelle: "fu2007", beispiele: a.schritte.map((s) => s.text) });
    else if (a.zeit > wert(persona, "geduldSekunden")) neu("mittel", "aufgabe-langsam", `Aufgabe „${a.aufgabe}“ dauert geschätzt ${f(a.zeit)} s.`, { quelle: "fu2007", beispiele: a.schritte.map((s) => s.text) });
  }

  // Orientierung: Text überfliegen, auswählen, zum größten Ziel zeigen.
  const lesen = (((messung.woerterOben || 0) * wert(persona, "gelesenerAnteil")) / wert(persona, "woerterProMinute")) * 60;
  const haupt = sichtbar.toSorted((x, y) => y.w * y.h - x.w * x.h)[0];
  const zeigen = haupt ? zeigezeit(Math.hypot(haupt.x + haupt.w / 2 - messung.vw / 2, haupt.y + haupt.h / 2 - messung.vh / 2), Math.min(haupt.w, haupt.h), { eingabe: geraet.eingabe, sigmaMm: wert(persona, "fingerUngenauigkeitMm"), faktor: wert(persona, "fittsFaktor") ?? 1 }) : 0;
  const orientierung = laden + lesen + entscheidung + zeigen;
  const geduldGrenze = wert(persona, "geduldSekunden");
  if (!artikel && orientierung > geduldGrenze) {
    // Schnelle Apps mit vielen Arbeits-Elementen sind nur bei > 1,5× Überschreitung oder trägem Laden "hoch".
    const schwere = laden <= 2.5 && orientierung <= geduldGrenze * 1.5 ? "mittel" : "hoch";
    neu(schwere, "geduld", `Bis zur ersten Handlung vergehen geschätzt ${f(orientierung)} s (Grenze ${geduldGrenze} s).`, { quelle: "nielsen1993" });
  }

  // Was auch die meisten guten Apps „falsch“ machen, ist eher Geschmack: eine Stufe leiser (leifui-vorbilder-regeln.mjs).
  befunde.splice(0, befunde.length, ...vorbildAbgleich(befunde, vorbilder));
  const punkte = Math.max(0, 100 - befunde.reduce((s, b) => s + GEWICHT[b.schwere], 0));
  const rang = { hoch: 0, mittel: 1, niedrig: 2 };
  return { typ: messung.typ || "app", punkte, bereiche: bereicheBewerten(befunde, (messung.aufgaben || []).length > 0), befunde: befunde.toSorted((x, y) => rang[x.schwere] - rang[y.schwere]), lesbarkeit: lb, verstaendnis: vs,
    zeiten: { laden: runden(laden), lesen: runden(lesen), entscheidung: runden(entscheidung), zeigen: runden(zeigen), orientierung: runden(orientierung) } };
}

const SICHT = {
  ladezeit: () => "Das lädt ewig – ich bin schon fast wieder weg.",
  "keine-handyansicht": () => "Alles ist winzig, ich muss erst mit zwei Fingern ranzoomen.",
  ueberlauf: () => "Warum wackelt die Seite seitlich? Da ist was kaputt.",
  ueberdeckung: () => "Erst mal muss ich dieses Fenster wegklicken, bevor ich überhaupt etwas sehe.",
  lesbarkeit: () => "Die Sätze sind mir zu verschachtelt, ich lese nur noch die Überschriften.",
  "lesbarkeit-flesch": () => "Viel zu lange Wörter und Sätze für zwischendurch.",
  fachwoerter: (p, x) => `Was heißt ${x.beispiele.slice(0, 3).map((b) => `„${b}“`).join(", ")}? Ich rate einfach.`,
  abkuerzungen: (p, x) => `Die Abkürzungen ${x.beispiele.slice(0, 3).join(", ")} sagen mir nichts.`,
  zielgroesse: (p) => (p.alter >= 60 ? "Ich treffe die kleinen Knöpfe nicht und lande daneben." : "Die Knöpfe sind so klein, ich tippe ständig daneben."),
  "ohne-namen": () => "Ich weiß bei manchen Knöpfen nicht, was sie tun. Lieber nicht anfassen.",
  "nur-symbol": (p) => (p.alter >= 60 ? "Diese Bildchen verstehe ich nicht, da steht ja nichts dran." : "Bei ein paar Symbolen muss ich raten."),
  daumenzone: () => "Mit einer Hand komme ich nicht nach oben, ich muss umgreifen.",
  auswahl: () => "So viele Knöpfe auf einmal – wo fange ich an?",
  schrift: (p) => (p.alter >= 40 ? "Ohne Brille kann ich das Kleingedruckte nicht lesen." : "Die Schrift ist winzig."),
  kontrast: () => "Der graue Text ist kaum zu erkennen.",
  farblos: () => "Wirkt blass und ein bisschen leblos.",
  "zu-bunt": () => "Mir ist das zu bunt, das lenkt ab.",
  leer: () => "Hier ist ja kaum was – bin ich richtig?",
  unruhe: () => "Auf den ersten Blick ganz schön voll und unruhig.",
  "gewohnheit-navigation": () => "Wo ist die Leiste unten wie in meinen anderen Apps?",
  "gewohnheit-konto-zuerst": () => "Ich soll ein Passwort eingeben, bevor ich weiß, was das hier überhaupt kann?",
  "gewohnheit-hilfe": () => "Wenn ich nicht weiterkomme, wen frage ich hier?",
  "gewohnheit-suche": () => "Ich würde jetzt gern einfach suchen.",
  "versteckte-navigation": () => "Wo sind denn die anderen Bereiche? Ah, hinter den drei Strichen.",
  "aufgabe-verloren": () => "Ich finde nicht, wo das geht, und gebe auf.",
  "aufgabe-umweg": () => "Erst war ich im falschen Bereich und musste zurück.",
  "zu-viele-hervorhebungen": () => "Alles ruft gleichzeitig – wo soll ich zuerst hin?",
  "knoepfe-uneinheitlich": () => "Jeder Knopf sieht anders aus – welche gehören zusammen, welcher ist der wichtige?",
  "seiten-uneinheitlich": () => "Auf der nächsten Seite sieht alles wieder anders aus, als wäre ich in einer anderen App.",
  "schatten-richtung": () => "Irgendwas wirkt schief, das Licht kommt mal von hier, mal von da.",
  "schatten-uneinheitlich": () => "Manche Karten schweben, manche kleben – das wirkt unruhig.",
  ausrichtung: () => "Die Sachen stehen fast untereinander, aber nicht ganz – sieht unordentlich aus.",
  "symbol-mitte": () => "Das Zeichen im Knopf hängt schief drin.",
  "text-mitte": () => "Die Schrift sitzt nicht mitten im Knopf.",
  "reihe-mitte": () => "In der Zeile steht eins höher als das andere.",
  "abstand-ungleich": () => "Die Abstände sind fast gleich, aber eben nur fast.",
  "groesse-fast-gleich": () => "Die Kästen sind verschieden groß, ohne dass ich weiß, warum.",
  "polster-ungleich": () => "Auf einer Seite klebt der Inhalt mehr am Rand.",
  "achse-verfehlt": () => "Das soll wohl in der Mitte stehen, tut es aber nicht ganz.",
  "feldkante-versetzt": () => "Die Felder zum Ausfüllen stehen nicht genau untereinander.",
  "block-mitte": () => "Der Kasten steht leicht neben der Mitte.",
  "text-zentriert-lang": () => "Bei dem mittigen Text suche ich jedes Mal den Zeilenanfang.",
  "zu-viele-farben": () => "So viele Farben, ich weiß nicht, was davon wichtig ist.",
  schriftgroessen: () => "Überall andere Schriftgrößen, ich erkenne nicht, was Überschrift ist.",
  schriftarten: () => "Mehrere Schriften durcheinander, das wirkt zusammengewürfelt.",
  abstaende: () => "Die Abstände sind mal groß, mal klein – kein Rhythmus.",
  "zu-eng": () => "Die Knöpfe kleben aneinander, ich erwische den falschen.",
  "wenig-weissraum": () => "Alles ist vollgestopft, ich finde keinen Ruhepunkt.",
  zeilenlaenge: () => "Die Zeilen sind so lang, beim Zurückspringen verliere ich die Zeile.",
  "seitenleiste-breit": () => "Die Seitenleiste nimmt zu viel Platz weg, der Inhalt wird schmal.",
  "dialog-zu-breit": () => "Der Dialog zieht sich über den ganzen Bildschirm und wirkt unübersichtlich.",
  "kopf-zu-hoch": () => "Oben hängt ein riesiger Balken, für den eigentlichen Inhalt bleibt kaum Platz.",
  "karte-in-karte": () => "Überall Kästen in Kästen, ich erkenne kaum noch, was wichtig ist.",
  "abstand-naehe": () => "Die Gruppen kleben enger aneinander als ihr eigener Inhalt – alles fließt zusammen.",
  "text-auf-hintergrundbild": () => "Der Text liegt direkt auf dem Bild oder Verlauf und ist schwer zu lesen.",
  "hintergrund-komplex": () => "Der Hintergrund ist unruhig und lenkt mich vom Inhalt ab.",
  "uebergang-all": () => "Viele Übergänge laufen träge mit „all“ statt gezielt und flüssig.",
  "ai-slop-muster": () => "Die Seite wirkt wie eine austauschbare Vorlage statt wie ein eigenes Produkt.",
  "deko-animation": () => "Da bewegt sich dauernd etwas, das lenkt mich ab.",
  "hauptaktion-untergeht": () => "Mein Blick bleibt an Bildern und Deko hängen, wo soll ich denn draufdrücken?",
  unausgewogen: () => "Irgendwie kippt die Seite zu einer Seite weg.",
  "viele-fluchtlinien": () => "Alles fängt woanders an, das wirkt zusammengestückelt.",
  unordnung: () => "Das ist mir zu wuselig, ich weiß nicht, wo ich hinschauen soll.",
  "menue-oeffnet-nicht": () => "Ich tippe aufs Menü und nichts passiert?",
  "menue-ohne-zustand": () => "(Mit Vorlesefunktion:) Ich höre nicht, ob das Menü jetzt offen ist.",
  "menue-escape": () => "Esc drücken bringt nichts, ich muss das Kreuz suchen.",
  "menue-ohne-schliessen": () => "Wie komme ich aus dem Menü wieder raus?",
  "hintergrund-scrollt": () => "Im Menü wischen und dahinter rutscht die Seite weg.",
  "animation-langsam": () => "Das Menü schiebt sich so langsam rein, ich warte.",
  "animation-layout": () => "Das Öffnen ruckelt auf meinem Handy.",
  "bewegung-trotz-reduziert": () => "Ich habe Bewegung ausgeschaltet, trotzdem fliegt alles herum.",
  "farbe-allein": () => "Für mich haben die Punkte alle dieselbe Farbe. Was ist jetzt was?",
  "feld-tastatur": () => "Ich muss erst die Tastatur umschalten, bevor ich meine Nummer oder E-Mail tippen kann.",
  "feld-autofill": () => "Mein Handy kennt meine Daten doch, warum muss ich alles selbst tippen?",
  "nur-platzhalter": () => "Jetzt habe ich angefangen zu tippen und weiß nicht mehr, was hier rein sollte.",
  "haekchen-ohne-label": () => "Ich tippe auf den Text, aber das Häkchen geht nicht an.",
  "fehler-zu-frueh": () => "Ich bin doch noch gar nicht fertig mit Tippen, und es meckert schon.",
  "fehler-ungesehen": () => "Ich drücke auf den Knopf und nichts passiert. Dass oben etwas Rotes steht, sehe ich nicht.",
  "eingabe-verloren": () => "Alles weg! Das tippe ich nicht noch mal.",
  "eingabe-verdeckt": () => "Ich tippe und sehe nicht, was ich schreibe – die Tastatur ist drüber.",
  "leiste-ueber-tastatur": () => "Mit Tastatur bleibt kaum Platz, die Leiste unten klebt über der Tastatur.",
  "abschicken-versteckt": () => "Wo ist jetzt der Knopf zum Weiter? Erst Tastatur zu machen …",
  "springt-nach-tastatur": () => "Nach dem Tippen ist die Seite verrutscht.",
  "fokus-unsichtbar": () => "(Mit Tastatur:) Ich sehe nicht, wo ich gerade bin.",
  "fokus-reihenfolge": () => "(Mit Tastatur:) Der Fokus hüpft kreuz und quer, ich verliere den Faden.",
  "kein-druckfeedback": () => "Beim Antippen tut sich am Knopf selbst nichts.",
  "druck-schattenlogik": () => "Der Knopf bewegt sich komisch beim Drücken, nicht wie ein echter Knopf.",
  "hover-schattenlogik": () => "Beim Drüberfahren passt der Schatten nicht zur Bewegung.",
  "token-farbe": () => "Das Grün hier ist irgendwie ein anderes Grün als drüben.",
  "token-radius": () => "Manche Ecken sind runder als andere, wirkt zusammengewürfelt.",
  "token-schrift": () => "Die Schrift ist mal ein bisschen größer, mal kleiner, ohne dass ich weiß, warum.",
  "token-abstand": () => "Die Abstände wirken unruhig, nicht wie aus einem Guss.",
  "token-schatten": () => "Die Schatten sehen nicht überall gleich aus.",
  "schatten-stilbruch": () => "Manche Sachen haben harte Kanten-Schatten, andere so weiche – das passt nicht zusammen.",
  "hoehen-logik": () => "Das Menü liegt doch oben drauf, sieht aber flacher aus als die Karten darunter.",
  "schatten-laenge": () => "Die Schatten sind mal kurz, mal lang, wie zufällig.",
  "schatten-farbe": () => "Die Schatten haben verschiedene Farben, das wirkt nicht wie aus einem Guss.",
  "rand-staerke": () => "Die Rahmen sind mal dick, mal dünn.",
  "keine-hauptaktion": () => "Was soll ich hier als Erstes tun? Nichts sticht heraus.",
  "aufgabe-langsam": () => "Geschafft, aber das hat zu lange gedauert.",
  geduld: () => "Ich habe nach ein paar Sekunden immer noch nicht verstanden, was ich hier tun soll.",
};
const VORSCHLAG = {
  ladezeit: "Erste Ansicht unter 3 s: Bilder verkleinern, Skripte später laden, Inhalte zuerst rendern.",
  "keine-handyansicht": "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"> setzen und das Layout für schmale Bildschirme anpassen.",
  ueberlauf: "Breite Elemente begrenzen (max-width: 100 %), lange Wörter umbrechen, auf 320 px prüfen.",
  ueberdeckung: "Banner klein und unten platzieren, Inhalt nicht verdecken, Schließen deutlich beschriften.",
  lesbarkeit: "Sätze kürzen (unter 15 Wörter), ein Gedanke pro Satz, Fachwörter ersetzen.",
  "lesbarkeit-flesch": "Kürzere Wörter und Sätze; zusammengesetzte Wörter auflösen.",
  fachwoerter: "Alltagswörter verwenden (z. B. „Anmelden“ statt „Login“, „Abgleichen“ statt „Sync“) oder beim ersten Auftreten erklären.",
  abkuerzungen: "Abkürzungen ausschreiben oder mit <abbr title> erklären.",
  zielgroesse: "Tippflächen mindestens 44 × 44 px, die häufigsten Aktionen am Handy besser 56 px (9,2 mm).",
  "ohne-namen": "Jedem Bedienelement sichtbaren Text oder mindestens aria-label geben.",
  "nur-symbol": "Wichtige Symbole mit kurzem Text beschriften; nur sehr bekannte Symbole allein verwenden.",
  daumenzone: "Häufige Aktionen nach unten in den Daumenbereich legen, oben nur Seltenes.",
  auswahl: "Erste Ansicht auf eine Hauptaktion und wenige Nebenaktionen reduzieren; Rest gruppieren.",
  schrift: "Fließtext ab 16 px, nichts Wichtiges unter 12 px; Zoom nicht sperren.",
  kontrast: "Textfarbe dunkler bzw. Hintergrund heller, mindestens 4,5:1 (für Ältere 7:1).",
  farblos: "Eine kräftige Akzentfarbe für Hauptaktionen und Orientierung einsetzen.",
  "zu-bunt": "Farbpalette auf eine Akzentfarbe plus Neutraltöne beschränken.",
  leer: "Ersten Bildschirm mit einer klaren Aussage, einem Bild oder einer Vorschau füllen, damit sofort erkennbar ist, worum es geht.",
  unruhe: "Weißraum erhöhen, Elemente gruppieren, weniger Rahmen und Linien.",
  "gewohnheit-navigation": "Hauptbereiche als Leiste unten mit 3–5 beschrifteten Einträgen.",
  "gewohnheit-konto-zuerst": "Ausprobieren ohne Konto erlauben; Anmeldung erst beim Speichern verlangen.",
  "gewohnheit-hilfe": "Sichtbaren Hilfe-Eintrag mit Kontaktweg und kurzen Antworten anbieten.",
  "gewohnheit-suche": "Suchfeld oben anbieten, das Inhalte und Einstellungen findet.",
  "versteckte-navigation": "Wichtigste Bereiche sichtbar lassen; Menüsymbol beschriften („Menü“).",
  "aufgabe-verloren": "Den gesuchten Weg mit dem Wort beschriften, das Nutzer erwarten (siehe Synonyme), und auf dem ersten Bildschirm zeigen.",
  "knoepfe-uneinheitlich": "Knöpfe auf wenige Arten festlegen (Haupt-, Neben-, Textknopf; gleiche Höhe, Ecken und Schrift) und überall denselben Baustein verwenden.",
  "seiten-uneinheitlich": "Gleiche Bausteine, Farben und Schriften auf allen Seiten; nur das Besondere der App darf anders aussehen.",
  "schatten-richtung": "Eine Lichtquelle festlegen (üblich: von oben) und alle Schatten nach unten fallen lassen.",
  "schatten-uneinheitlich": "Schatten als feste Stufen definieren (z. B. Karte, Menü, Dialog) und nur diese verwenden.",
  ausrichtung: "Inhalte an gemeinsamen Kanten ausrichten (Raster), knapp versetzte Ränder angleichen.",
  "symbol-mitte": "Symbol an seiner sichtbaren Form mittig setzen (inline-flex, beide Achsen center, Außenabstand des Symbols 0).",
  "text-mitte": "Innenabstände des Knopfs links und rechts sowie oben und unten gleich setzen.",
  "reihe-mitte": "Teile der Reihe auf eine Mittellinie setzen (align-items: center).",
  "abstand-ungleich": "Lücken über gap am Behälter steuern statt über einzelne Außenabstände.",
  "groesse-fast-gleich": "Gleichartigen Elementen dieselbe Größe geben oder deutlich unterscheiden.",
  "polster-ungleich": "Innenabstand links und rechts gleich setzen.",
  "achse-verfehlt": "Element auf die Mittelachse setzen (margin-inline: auto) oder klar linksbündig stellen.",
  "feldkante-versetzt": "Felder und Hauptknopf auf dieselbe linke und rechte Kante setzen (Breite 100 %).",
  "block-mitte": "Block mit margin-inline: auto in die Mitte setzen.",
  "text-zentriert-lang": "Texte ab vier Zeilen linksbündig setzen; nur kurze Hinweise mittig.",
  "zu-viele-farben": "Auf eine Akzentfarbe plus Neutraltöne und höchstens zwei Signalfarben (Fehler, Erfolg) beschränken.",
  schriftgroessen: "Feste Stufenleiter (z. B. 12, 14, 16, 20, 24, 32 px) und nur diese Größen verwenden.",
  schriftarten: "Eine Schrift für alles, höchstens eine zweite für Überschriften.",
  abstaende: "Abstände nur aus einem Raster (Vielfache von 4 oder 8 px) nehmen.",
  "zu-eng": "Zwischen Bedienelementen mindestens 8 px Abstand lassen (am Handy mehr).",
  "wenig-weissraum": "Mehr freie Fläche um Gruppen und Ränder; weniger gleichzeitig zeigen.",
  zeilenlaenge: "Fließtext auf 45–75 Zeichen Breite begrenzen (z. B. max-width: 65ch).",
  "seitenleiste-breit": "Seitenleiste am Desktop auf 240–280 px (höchstens 28 % der Fensterbreite) begrenzen.",
  "dialog-zu-breit": "Dialogbreite am Desktop auf 400–640 px (höchstens 800 px für Tabellen/Mehrschritt) begrenzen.",
  "kopf-zu-hoch": "Feste Kopfzeile auf höchstens 16 % der Höhe (bei flachen Fenstern < 500 px höchstens 20 %) straffen.",
  "karte-in-karte": "Verschachtelte Karten auflösen: innere Gruppen über Weißraum, Trennlinie oder Tonstufe absetzen.",
  "abstand-naehe": "Gestaltgesetz der Nähe: Außenabstand zwischen Gruppen größer als den Innenabstand in der Karte setzen (4-/8-px-Raster).",
  "text-auf-hintergrundbild": "Zwischen Bild/Verlauf und Text eine deckende Fläche oder eine Abdunklung (Scrim) mit mindestens 4,5:1 Kontrast legen.",
  "hintergrund-komplex": "Hintergrund beruhigen: Muster, Texturen oder kräftige Verläufe abschwächen oder unter ruhige Flächen legen.",
  "uebergang-all": "transition: all durch gezielte Eigenschaften (transform, opacity) mit festen Token-Dauern ersetzen.",
  "ai-slop-muster": "Austauschbare Vorlagen-Muster abbauen: eigene Farb-/Typografie-Haltung, keine lila/blauen Verlaufs-Glows, Karte-in-Karte-Rahmen oder dekorativen Pill-Badges.",
  "hauptaktion-untergeht": "Die Hauptaktion muss das auffälligste Element sein: mehr Kontrast und Größe für sie, Bilder und Deko zurücknehmen (siehe Blickverlauf).",
  unausgewogen: "Gewicht verteilen: große oder dunkle Flächen nicht alle auf eine Seite legen, oder bewusst mittig ausrichten.",
  "viele-fluchtlinien": "Inhalte an wenigen gemeinsamen Spaltenkanten ausrichten (z. B. 1 Spalte am Handy, 12er-Raster am PC).",
  "menue-oeffnet-nicht": "Menüknopf prüfen: Er muss sichtbar etwas öffnen; sonst Knopf entfernen.",
  "menue-ohne-zustand": "aria-expanded=\"false\" am Menüknopf setzen und beim Öffnen auf \"true\" umschalten, aria-controls auf das Menü zeigen lassen.",
  "menue-escape": "Esc schließt das Menü und gibt den Fokus an den Menüknopf zurück.",
  "menue-ohne-schliessen": "Im offenen Menü einen Schließen-Knopf zeigen oder den Menüknopf sichtbar lassen (Hamburger → X).",
  "hintergrund-scrollt": "Bei offenem Menü die Seite sperren (overflow: hidden am Body oder overscroll-behavior: contain im Menü).",
  "animation-langsam": "Bedienübergänge 150–300 ms, nie über 500 ms; Schließen etwas schneller als Öffnen.",
  "animation-layout": "Nur transform und opacity animieren (z. B. translateX statt left/width).",
  "bewegung-trotz-reduziert": "@media (prefers-reduced-motion: reduce) { Bewegungen durch Einblenden ersetzen oder abschalten }",
  "farbe-allein": "Neben der Farbe ein zweites Merkmal zeigen: Form, Symbol oder ein kurzes Wort (WCAG 1.4.1).",
  "feld-tastatur": "Passenden Typ setzen: type=\"email\", type=\"tel\", type=\"url\" oder inputmode=\"numeric\" (PLZ, Codes).",
  "feld-autofill": "autocomplete mit dem passenden Wert setzen (email, tel, name, postal-code, current-password, new-password, one-time-code).",
  "nur-platzhalter": "Sichtbare Beschriftung über das Feld setzen (label for); der Platzhalter bleibt höchstens als Beispiel.",
  "haekchen-ohne-label": "Text und Häkchen mit <label> verbinden, damit auch ein Tipp auf den Text schaltet.",
  "fehler-zu-frueh": "Erst prüfen, wenn das Feld verlassen wird; einen gezeigten Fehler beim Korrigieren sofort entfernen.",
  "fehler-ungesehen": "Nach dem Abschicken das erste fehlerhafte Feld fokussieren und den Fehler direkt am Feld zeigen.",
  "eingabe-verloren": "Alle Eingaben bei einem Fehler behalten; nur nach Erfolg leeren.",
  "eingabe-verdeckt": "Eingabefeld beim Fokus in den sichtbaren Bereich holen (scrollIntoView, scroll-padding) und feste Elemente bei offener Tastatur ausblenden.",
  "leiste-ueber-tastatur": "Feste untere Leisten bei offener Tastatur ausblenden (visualViewport-Höhe beobachten oder interactive-widget=overlays-content).",
  "abschicken-versteckt": "Abschicken-Knopf direkt unter das letzte Feld oder Eingabetaste (enterkeyhint=\"send\") nutzen.",
  "springt-nach-tastatur": "Layout nicht an innerHeight beim Fokus koppeln; 100dvh statt 100vh, Höhe nach dem Schließen nicht festhalten.",
  "fokus-reihenfolge": "DOM-Reihenfolge an die sichtbare Reihenfolge anpassen; kein positives tabindex, keine Umsortierung nur per CSS (order, flex-direction: row-reverse).",
  "fokus-unsichtbar": ":focus-visible mit deutlichem Rahmen (z. B. outline: 2px solid; outline-offset: 2px) für alle Bedienelemente.",
  "kein-druckfeedback": "Gedrückt-Zustand zeigen (:active): etwas dunkler, leicht kleiner oder eingesunken.",
  "druck-schattenlogik": "Im Neo-Brutalismus beim Drücken um genau den Schattenversatz verschieben und den Schatten auf 0 setzen (z. B. translate(4px,4px) und box-shadow: 0 0 0).",
  "hover-schattenlogik": "Beim Anheben um n px den Schattenversatz um genau n px vergrößern (translate(-2px,-2px) und 6px 6px 0 statt 4px 4px 0).",
  "token-farbe": "Farben durch die passende Variable ersetzen (z. B. color: var(--accent) statt #587d53); knapp daneben ist fast immer ein Kopierfehler.",
  "token-radius": "Ecken nur aus den Radius-Tokens nehmen (border-radius: var(--radius-…)).",
  "token-schrift": "Schriftgrößen nur aus der Tokenleiter nehmen (font-size: var(--text-…)).",
  "token-abstand": "Abstände aus den Abstands-Tokens nehmen (padding/gap: var(--space-…)).",
  "token-schatten": "Schatten nur aus den Schatten-Tokens nehmen (box-shadow: var(--shadow-…)).",
  "schatten-stilbruch": "Eine Schattenart wählen: im Neo-Brutalismus nur harte Schatten ohne Unschärfe (z. B. 4px 4px 0 #000), sonst nur weiche.",
  "hoehen-logik": "Schatten als Höhenstufen festlegen: Inhalt < Karte < feste Leiste < Menü < Dialog; je höher, desto größer der Versatz.",
  "schatten-laenge": "Ein bis drei Versatzstufen definieren (z. B. Knopf 2 px, Karte 4 px, Dialog 8 px) und nur diese verwenden.",
  "schatten-farbe": "Eine deckende Schattenfarbe verwenden, meist dieselbe wie die Ränder.",
  "rand-staerke": "Eine Randstärke für Flächen und Knöpfe (z. B. 2 px), höchstens eine zweite für Hervorhebungen.",
  unordnung: "Weniger Kanten und Muster gleichzeitig: Hintergrundbilder, Rahmen und Trennlinien reduzieren, Inhalte gruppieren.",
  "deko-animation": "Jede Dauer-Animation prüfen: Zeigt sie, was als Nächstes kommt? Sonst stoppen oder einmalig abspielen.",
  "zu-viele-hervorhebungen": "Pro Bildschirm eine Hauptaktion festlegen (Frage: Was will die Person jetzt tun?), ihr Größe und Farbe geben und alles andere zurücknehmen; höchstens zwei Hervorhebungen, keine Bewegung daneben.",
  "keine-hauptaktion": "Die wichtigste Aktion deutlich hervorheben (Farbe, Größe, Position im Daumenbereich).",
  "aufgabe-umweg": "Den Weg dort anbieten, wo man ihn erwartet (Suche oben, Kontakt im Fuß und in der Hilfe), und Bereiche eindeutig benennen.",
  "aufgabe-langsam": "Schritte zusammenlegen, Hauptaktion größer und näher platzieren.",
  geduld: "Oben in einem Satz sagen, was die Seite tut, und eine deutliche Hauptaktion zeigen.",
};

const runden = (n, st = 1) => Math.round(n * 10 ** st) / 10 ** st;
const f = (n) => String(runden(n)).replace(".", ",");
const namen = (liste) => liste.slice(0, 5).map((z) => z.text || z.name || z.selektor);
/** Selektoren zu denselben Elementen wie namen(), für die Stellenangabe im Bericht. */
const wo = (liste) => liste.slice(0, 5).map((z) => z.selektor);

// ── Gestaltung: Einheitlichkeit und Ordnung über die ganze Seite ─────────
/** Anteil freier Fläche im Bildschirmfoto: Pixel in der häufigsten Farbe (± Toleranz) = Hintergrund. */
export function weissraumAnteil(px, toleranz = 14) {
  const zaehl = new Map();
  for (let i = 0; i < px.length; i += 4) { const k = ((px[i] >> 3) << 10) | ((px[i + 1] >> 3) << 5) | (px[i + 2] >> 3); zaehl.set(k, (zaehl.get(k) || 0) + 1); }
  const k = [...zaehl].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  const ref = [((k >> 10) & 31) * 8 + 4, ((k >> 5) & 31) * 8 + 4, (k & 31) * 8 + 4];
  let frei = 0;
  for (let i = 0; i < px.length; i += 4) if (Math.abs(px[i] - ref[0]) <= toleranz && Math.abs(px[i + 1] - ref[1]) <= toleranz && Math.abs(px[i + 2] - ref[2]) <= toleranz) frei++;
  return runden(frei / (px.length / 4), 2);
}
/** Linke Kanten, die knapp nebeneinander liegen (1–4 px): fast, aber nicht ganz bündig. */
export function fastBuendig(kanten) {
  const werte = [...new Set(kanten)].sort((a, b) => a - b);
  const paare = [];
  for (let i = 1; i < werte.length; i++) if (werte[i] - werte[i - 1] >= 1 && werte[i] - werte[i - 1] <= 4) paare.push([werte[i - 1], werte[i]]);
  return paare;
}
/** Grenzen der Gestaltungsprüfung (Annahmen aus gängigen Designsystemen, zu kalibrieren). */
export const GESTALTUNG = {
  knopfStile: 4, bunteFarben: 5, schriftgroessen: 7, schriftarten: 2, schattenStile: 3, raster: 4,
  weissraumMin: 0.3, weissraumMinHandy: 0.28, weissraumMinDesktop: 0.35, unordnung: 3.4,
  hintergrundEntropie: 1.8, zeilenlaengeMax: 80, seitenleisteAnteilMax: 28, seitenleistePxMax: 360,
  dialogPxMax: 800, kopfAnteilMax: 16, kopfAnteilMaxNiedrig: 20, uebergangAllMax: 5, pillenMax: 4,
};

// ── Momente: Menü, Tastatur, Fokus, Drücken, Animation ───────────────────
const gleicheErscheinung = (a, b) => a && b && a.tx === b.tx && a.ty === b.ty && a.schatten === b.schatten && a.bg === b.bg && a.rand === b.rand && a.filter === b.filter && a.deck === b.deck && a.farbe === b.farbe && a.linie === b.linie;
const LAYOUT_EIGENSCHAFTEN = /^(width|height|top|left|right|bottom|inset|margin|padding|max-height|max-width|min-height|font-size|all)/;
// ── Barrierefreiheit (axe-core) ──────────────────────────────────────────
/** axe-Regeln, die eigene Prüfungen schon abdecken: nicht doppelt melden, wenn der eigene Befund da ist. */
export const AXE_DOPPELT = { "color-contrast": "kontrast", "button-name": "ohne-namen", "link-name": "ohne-namen", "input-button-name": "ohne-namen", "target-size": "zielgroesse", "meta-viewport": "keine-handyansicht" };
const AXE_SCHWERE = { critical: "hoch", serious: "mittel", moderate: "niedrig", minor: "niedrig" };
/** Je verletzter axe-Regel ein Befund „barriere-<id>“ (● sicher: axe meldet nur Eindeutiges). */
export function barriereBefunde(axe, befunde, neu) {
  if (!axe?.length) return;
  const eigene = new Set(befunde.map((b) => b.art)), ohne = befunde.find((b) => b.art === "ohne-namen"), stumm = ohne?.alleStellen || ohne?.beispiele || [];
  for (const v of axe) {
    if (AXE_DOPPELT[v.id] && eigene.has(AXE_DOPPELT[v.id])) continue;
    // Feld ohne Beschriftung: nur überspringen, wenn „ohne-namen“ genau diese Stellen schon nennt.
    // axe nennt höchstens sechs Stellen; dann reicht es, wenn alle genannten dabei sind und die Anzahl passt.
    if ((v.id === "label" || v.id === "select-name") && v.stellen.length && v.anzahl <= stumm.length && v.stellen.every((s) => stumm.includes(s.selektor))) continue;
    neu(AXE_SCHWERE[v.wirkung] || "niedrig", `barriere-${v.id}`, `${v.hilfe} (${v.anzahl}×, axe „${v.id}“).`, {
      quelle: "axe-core", beispiele: v.stellen.map((s) => s.text || s.selektor).slice(0, 3), boxen: v.stellen.map((s) => s.box).filter(Boolean),
      sicht: "(Mit Vorlesefunktion oder Tastatur:) Hier komme ich nicht weiter.", vorschlag: `${v.beschreibung} Anleitung: ${v.link}`,
    });
  }
}

/**
 * Fokus-Sprünge: Tab soll der Lesereihenfolge folgen (WCAG 2.4.3). Ein Sprung zählt, wenn der nächste Fokus
 * deutlich weiter oben liegt oder in derselben Zeile weit links; feste Leisten und der Neubeginn oben zählen nicht.
 */
export function fokusSpruenge(reihe = []) {
  const s = [];
  for (let i = 1; i < reihe.length; i++) {
    const a = reihe[i - 1], b = reihe[i];
    if (a.fest || b.fest || b.neu) continue;
    if (b.y < a.y - 40 || (Math.abs(b.y - a.y) <= 12 && b.x < a.x - 40)) s.push(`„${a.name}“ → „${b.name}“`);
  }
  return s;
}

function momentBefunde(m, neu, stil) {
  if (!m) return;
  const menue = m.menue;
  if (menue?.vorhanden) {
    if (!menue.geoeffnet) neu("mittel", "menue-oeffnet-nicht", `Der Menüknopf „${menue.knopf}“ öffnet nichts Erkennbares.`, { quelle: "nielsen1994" });
    if (menue.ariaVorher == null || menue.ariaNachher == null || menue.ariaVorher === menue.ariaNachher) neu("mittel", "menue-ohne-zustand", `Der Menüknopf „${menue.knopf}“ meldet nicht, ob das Menü offen ist (aria-expanded fehlt oder ändert sich nicht); Screenreader erfahren nichts.`, { quelle: "wai-aria-apg" });
    if (menue.geoeffnet && menue.escapeSchliesst === false && menue.ueberlagert !== false) neu("niedrig", "menue-escape", "Das geöffnete Menü schließt nicht mit der Esc-Taste.", { quelle: "wai-aria-apg" });
    if (menue.geoeffnet && !menue.schliessenKnopf) neu("mittel", "menue-ohne-schliessen", "Im geöffneten Menü ist kein Weg zum Schließen sichtbar (kein Schließen-Knopf, Menüknopf verdeckt).", { quelle: "nielsen1994" });
    if (menue.hintergrundScrollt) neu("niedrig", "hintergrund-scrollt", "Bei geöffnetem Menü scrollt die Seite dahinter mit.", { quelle: "annahme" });
    const anim = menue.animationen || [];
    const lang = anim.filter((a) => a.dauer + a.verzoegerung > 500);
    if (lang.length) neu("niedrig", "animation-langsam", `Das Menü braucht ${Math.max(...lang.map((a) => a.dauer + a.verzoegerung))} ms zum Öffnen; Bedienübergänge wirken zwischen 100 und 500 ms flüssig, darüber träge.`, { quelle: "nngroup-animation", beispiele: lang.slice(0, 3).map((a) => a.ziel) });
    const layout = anim.filter((a) => a.props.some((x) => LAYOUT_EIGENSCHAFTEN.test(x)));
    if (layout.length) neu("niedrig", "animation-layout", `Beim Öffnen werden Layout-Eigenschaften animiert (${[...new Set(layout.flatMap((a) => a.props))].slice(0, 4).join(", ")}); das ruckelt auf schwachen Handys.`, { quelle: "webdev-animation", beispiele: layout.slice(0, 3).map((a) => a.ziel) });
    const reduziert = (menue.animationenReduziert || []).filter((a) => a.dauer > 0 && a.props.some((x) => /transform|translate|scale|rotate|left|top|right|bottom|margin|all/.test(x)));
    if (menue.animationenReduziert && reduziert.length) neu("niedrig", "bewegung-trotz-reduziert", `Auch bei „Bewegung reduzieren“ bewegt sich das Menü (${reduziert.length} Animation(en)); Menschen mit Bewegungsempfindlichkeit stört das.`, { quelle: "wcag22", beispiele: reduziert.slice(0, 3).map((a) => a.ziel) });
  }
  const ta = m.tastatur;
  if (ta?.vorhanden) {
    if (!ta.sichtbar || ta.verdecktVon) neu("hoch", "eingabe-verdeckt", `Bei offener Tastatur ist das Feld „${ta.feld}“ ${ta.verdecktVon ? `von ${ta.verdecktVon} verdeckt` : "nicht sichtbar"}.`, { quelle: "annahme" });
    if (ta.leisteUeberTastatur >= 40) neu("mittel", "leiste-ueber-tastatur", `Eine feste Leiste (${ta.leisteUeberTastatur} px) schwebt über der Tastatur und nimmt den knappen Platz weg.`, { quelle: "annahme" });
    if (ta.abschickenSichtbar === false) neu("niedrig", "abschicken-versteckt", "Bei offener Tastatur ist der Knopf zum Abschicken nicht sichtbar; man muss erst die Tastatur schließen oder scrollen.", { quelle: "annahme" });
    if (ta.danach && (ta.danach.scrollX > 0 || (ta.danach.gesamt >= 5 && ta.danach.bewegt / ta.danach.gesamt > 0.3))) neu("mittel", "springt-nach-tastatur", `Nach dem Schließen der Tastatur steht das Layout anders als vorher (${ta.danach.bewegt} von ${ta.danach.gesamt} Elementen verschoben, bis ${ta.danach.max} px).`, { quelle: "annahme" });
  }
  const fo = m.fokus;
  const sprung = fokusSpruenge(fo?.reihe);
  if (sprung.length >= 2) neu(sprung.length >= 4 ? "mittel" : "niedrig", "fokus-reihenfolge", `Mit Tab springt der Fokus ${sprung.length}-mal gegen die Lesereihenfolge (${sprung.slice(0, 2).join(", ")}).`, { quelle: "wcag-focus", beispiele: sprung.slice(0, 3) });
  const ohneFokus = fo ? fo.ohneAnzahl ?? fo.ohneSichtbarenFokus?.length ?? 0 : 0;
  if (ohneFokus) neu(ohneFokus >= 3 ? "hoch" : "mittel", "fokus-unsichtbar", `${ohneFokus} von ${fo.geprueft} geprüften Elementen zeigen mit der Tab-Taste keinen sichtbaren Fokus.`, { quelle: "wcag22", beispiele: fo.ohneSichtbarenFokus.map((x) => x.name), boxen: fo.ohneSichtbarenFokus.map((x) => x.box) });
  const dr = m.druck;
  if (dr?.vorhanden && dr.ruhe && dr.gedrueckt) {
    const gleich = gleicheErscheinung;
    if (gleich(dr.ruhe, dr.gedrueckt)) neu("niedrig", "kein-druckfeedback", `Die Hauptaktion „${dr.knopf}“ sieht gedrückt genauso aus wie in Ruhe (kein Gedrückt-Zustand).`, { quelle: "nielsen1994", boxen: [dr.box] });
    if (stil === "neo-brutalismus" && (dr.ruhe.sx || dr.ruhe.sy) && dr.ruhe.blur <= 1) {
      // Gedrückt sinkt der Knopf in seinen Schatten: Verschiebung = Abnahme des Versatzes.
      const sinkX = dr.gedrueckt.tx - dr.ruhe.tx, sinkY = dr.gedrueckt.ty - dr.ruhe.ty;
      const wegX = dr.ruhe.sx - dr.gedrueckt.sx, wegY = dr.ruhe.sy - dr.gedrueckt.sy;
      const passt = Math.abs(sinkX - wegX) <= 1 && Math.abs(sinkY - wegY) <= 1;
      if (!gleich(dr.ruhe, dr.gedrueckt) && !passt) neu("niedrig", "druck-schattenlogik", `Beim Drücken bewegt sich „${dr.knopf}“ um ${sinkX}/${sinkY} px, der Schatten schrumpft aber um ${wegX}/${wegY} px; der Knopf löst sich von seinem Schatten statt hineinzusinken.`, { quelle: "annahme", boxen: [dr.box] });
      if (dr.drueber) {
        const hx = dr.drueber.tx - dr.ruhe.tx, hy = dr.drueber.ty - dr.ruhe.ty, gx = dr.drueber.sx - dr.ruhe.sx, gy = dr.drueber.sy - dr.ruhe.sy;
        if ((hx || hy) && (Math.abs(-hx - gx) > 1 || Math.abs(-hy - gy) > 1)) neu("niedrig", "hover-schattenlogik", `Beim Darüberfahren hebt sich „${dr.knopf}“ um ${-hx}/${-hy} px, der Schatten wächst aber um ${gx}/${gy} px; beim Anheben sollte er um genau so viel wachsen.`, { quelle: "annahme", boxen: [dr.box] });
      }
    }
  }
}

// ── Minimal und mächtig: wenig sichtbar, viel erreichbar ──────────────────
/** Kennzahlen eines Laufs für den Minimal-Check: sichtbare Bedienelemente, Hervorhebungen, bunte Farben. */
export function kennzahlenAus(messung) {
  const vh = messung.vh || 844;
  return { aktionen: (messung.ziele || []).filter((z) => z.y < vh && z.y + z.h > 0).length, laut: (messung.hervorhebung?.laut.length || 0) + (messung.hervorhebung?.bewegt || 0), bunte: bunteFarben(messung.gestaltung?.farben || [], null).length };
}
/**
 * Prüft das Zielbild „ultra-minimal, klar verständlich, trotzdem viele Funktionen“ (schrittweise
 * Offenlegung, Nielsen 2006): wenige Elemente, eine Hauptaktion, Ruhe, Funktionen in wenigen Schritten
 * erreichbar, Verborgenes auffindbar, klare Wörter. Grenzen sind Annahmen (Hick-Hyman, AIM-Werte).
 * Gibt je Kriterium den schlechtesten Stand über alle Läufe zurück.
 */
export function minimalCheck(laeufe, { zielprofil = null } = {}) {
  const RANG = { problem: 3, "prüfen": 2, gut: 1, offen: 0 };
  const gr = zielprofil?.grenzen || {};
  const maxHandy = gr.maxElementeHandy ?? 7;
  const maxDesktop = gr.maxElementeDesktop ?? 12;
  const maxBunt = gr.bunteFarbenMax ?? 3;
  const minWeiss = gr.weissraumMin ?? 0.4;
  const kriterien = [
    ["Wenige Elemente", (l) => { const k = l.kennzahlen; if (!k) return null; const grenze = /handy|iphone|android/.test(l.geraet) ? maxHandy : maxDesktop; return [k.aktionen <= grenze ? "gut" : k.aktionen <= grenze * 1.6 ? "prüfen" : "problem", `${k.aktionen} Bedienelemente auf dem ersten Bildschirm (Ziel ≤ ${grenze}).`]; }],
    ["Eine Hauptaktion", (l) => { const k = l.kennzahlen; if (!k || (k.laut === 0 && l.ergebnis?.typ === "formular")) return null; return [k.laut === 1 ? "gut" : k.laut === 2 ? "prüfen" : "problem", k.laut === 1 ? "Genau eine Sache sticht heraus." : `${k.laut} hervorgehobene Elemente (Ziel: genau 1).`]; }],
    ["Ruhe", (l) => { const k = l.kennzahlen, d = l.design; if (!k || !d) return null; const ok = [d.unordnung <= 3, k.bunte <= maxBunt, (l.weissraum ?? 0) >= minWeiss]; const n = ok.filter(Boolean).length; return [n === 3 ? "gut" : n === 2 ? "prüfen" : "problem", `Unordnung ${d.unordnung} (≤ 3), ${k.bunte} bunte Farben (≤ ${maxBunt}), Weißraum ${Math.round((l.weissraum ?? 0) * 100)} % (≥ ${Math.round(minWeiss * 100)} %).`]; }],
    ["Funktionen erreichbar", (l) => { const a = l.aufgaben || []; if (!a.length) return null; const g = a.filter((x) => x.ergebnis.startsWith("gefunden")); const schritte = g.length ? g.reduce((s, x) => s + x.schritte.length, 0) / g.length : 0; return [g.length === a.length && schritte <= 3 ? "gut" : g.length / a.length >= 0.66 ? "prüfen" : "problem", `${g.length} von ${a.length} Aufgaben gefunden${g.length ? `, im Schnitt ${runden(schritte, 1)} Schritte` : ""}.`]; }],
    ["Verborgenes auffindbar", (l) => { const m = l.momente?.menue; if (!m) return null; if (!m.vorhanden) return [(l.aufgaben || []).every((x) => x.ergebnis.startsWith("gefunden")) ? "gut" : "prüfen", "Kein Menü; alles liegt offen."]; const ok = m.geoeffnet && m.schliessenKnopf !== false && m.ariaNachher === "true"; return [ok ? "gut" : m.geoeffnet ? "prüfen" : "problem", ok ? `Menü „${m.knopf}“ öffnet, meldet seinen Zustand und lässt sich schließen.` : `Menü „${m.knopf}“: ${[!m.geoeffnet && "öffnet nicht", m.ariaNachher !== "true" && "meldet Zustand nicht", m.schliessenKnopf === false && "kein Schließen"].filter(Boolean).join(", ")}.`]; }],
    ["Klar verständlich", (l) => { const b = l.ergebnis.befunde.filter((x) => ["nur-symbol", "ohne-namen", "fachwoerter", "abkuerzungen", "lesbarkeit", "lesbarkeit-flesch"].includes(x.art)); return [b.some((x) => x.schwere === "hoch") ? "problem" : b.length ? "prüfen" : "gut", b.length ? `Hürden: ${[...new Set(b.map((x) => x.art))].join(", ")}.` : "Wörter und Symbole sind verständlich."]; }],
  ];
  return kriterien.map(([kriterium, fn]) => {
    let best = { stand: "offen", text: "Nicht geprüft (Messung fehlt)." };
    for (const l of laeufe) { const r = fn(l); if (r && RANG[r[0]] > RANG[best.stand]) best = { stand: r[0], text: laeufe.length > 1 ? `${r[1]} (${l.url}, ${l.geraet})` : r[1] }; }
    return { kriterium, ...best };
  });
}

/** Befunde aus Blickverlauf, Layout und Unordnung (auch ohne Gestaltungsmessung, z. B. in Tests). */
function designBefunde(messung, neu, artikel) {
  const d = messung.design;
  if (d) {
    // Blickverlauf (Itti u. a. 1998): Landet keiner der ersten drei Blicke auf einer Bedienung, geht die Hauptaktion unter.
    const erste = (d.blick || []).slice(0, 3);
    if (!artikel && messung.typ !== "formular" && erste.length >= 3 && !erste.some((p) => p.interaktiv)) neu("mittel", "hauptaktion-untergeht", `Die ersten Blicke fallen auf ${erste.map((p) => `„${p.text.slice(0, 25)}“`).join(", ")} – keine davon ist etwas zum Tippen oder Klicken.`, { quelle: "itti1998", beispiele: erste.map((p) => p.text) });
    if (d.layout && d.layout.elemente >= 6 && d.layout.balance < 0.45) neu("niedrig", "unausgewogen", `Der erste Bildschirm ist einseitig gewichtet (Balance ${d.layout.balance} von 1).`, { quelle: "ngo2003" });
    const grenze = messung.vw && messung.vw < 600 ? 6 : 10;
    if (d.layout && d.layout.elemente >= 8 && d.layout.fluchtlinien > grenze) neu(d.layout.fluchtlinien > grenze * 2 ? "mittel" : "niedrig", "viele-fluchtlinien", `${d.layout.fluchtlinien} verschiedene linke Kanten auf dem ersten Bildschirm; ein Raster mit wenigen Spalten wirkt ordentlicher.`, { quelle: "miniukovich2015" });
    if (d.unordnung != null && d.unordnung > GESTALTUNG.unordnung) neu(d.unordnung > GESTALTUNG.unordnung + 0.6 ? "mittel" : "niedrig", "unordnung", `Visuelle Unordnung ${d.unordnung} (Subband-Entropie; ruhige Seiten liegen deutlich darunter).`, { quelle: "rosenholtz2007" });
    if (d.hintergrundEntropie != null && d.hintergrundEntropie > GESTALTUNG.hintergrundEntropie) neu(d.hintergrundEntropie > GESTALTUNG.hintergrundEntropie + 0.8 ? "mittel" : "niedrig", "hintergrund-komplex", `Unruhiger Hintergrund (maskierte Subband-Entropie ${d.hintergrundEntropie}; ruhige Flächen liegen unter ${GESTALTUNG.hintergrundEntropie}).`, { quelle: "rosenholtz2007" });
  }
}

function gestaltungBefunde(g, weissraum, neu, artikel, messung = {}) {
  designBefunde(messung, neu, artikel);
  momentBefunde(messung.momente, neu, messung.design?.stil?.stil);
  if (!g) return;
  const st = new Map();
  for (const k of g.knoepfe) { const e = st.get(k.stil) || { anzahl: 0, beispiele: [] }; e.anzahl++; if (k.text && e.beispiele.length < 2) e.beispiele.push(k.text); st.set(k.stil, e); }
  if (st.size > GESTALTUNG.knopfStile) neu(st.size > GESTALTUNG.knopfStile * 2 ? "hoch" : "mittel", "knoepfe-uneinheitlich", `${st.size} verschiedene Knopfstile auf einer Seite (Form, Höhe, Schrift, Farbe, Rahmen); üblich sind bis zu ${GESTALTUNG.knopfStile} (Haupt-, Neben-, Text- und Symbolknopf).`, { quelle: "nielsen1994", beispiele: [...st.values()].sort((a, b) => b.anzahl - a.anzahl).flatMap((e) => e.beispiele.slice(0, 1)).slice(0, 6) });
  const sch = (g.schatten || []).filter((s) => Math.abs(s.x) >= 1 || Math.abs(s.y) >= 1);
  const vorz = (k) => new Set(sch.map((s) => Math.sign(Math.round(s[k]))).filter(Boolean));
  if (vorz("y").size > 1 || vorz("x").size > 1) neu("mittel", "schatten-richtung", `Schatten fallen in verschiedene Richtungen (${[vorz("x").size > 1 ? "nach links und rechts" : "", vorz("y").size > 1 ? "nach oben und unten" : ""].filter(Boolean).join(", ")}); es wirkt, als gäbe es mehrere Lichtquellen.`, { quelle: "ramachandran1988" });
  const schStile = new Set(sch.map((s) => `${Math.round(s.x)},${Math.round(s.y)},${Math.round(s.unschaerfe / 2) * 2}`));
  if (schStile.size > GESTALTUNG.schattenStile) neu("niedrig", "schatten-uneinheitlich", `${schStile.size} verschiedene Schattenstärken; ein Stufensystem (z. B. 2–3 Höhen) wirkt ruhiger.`, { quelle: "annahme" });
  const fb = fastBuendig(g.kanten || []);
  if (fb.length >= 2) neu(fb.length >= 5 ? "mittel" : "niedrig", "ausrichtung", `${fb.length}-mal stehen Inhalte knapp (1–4 px) neben einer gemeinsamen Kante statt genau bündig.`, { quelle: "wertheimer1923", beispiele: fb.slice(0, 4).map(([a, b]) => `${a} / ${b} px`) });
  // Mitten, Kanten, Reihen und Raster mit Sinnprüfung je Bereich; Gelerntes (ausrichtungStand) dämpft Absichtliches.
  if (g.ausrichtung) for (const b of ausrichtungsBefunde(ausrichtungPruefen(g.ausrichtung, { stand: messung.ausrichtungStand, seite: messung.ausrichtungSeite }))) neu(b.schwere, b.art, b.text, { quelle: "wertheimer1923", beispiele: b.beispiele, boxen: b.boxen });
  const bunt = bunteFarben(g.farben || [], null);
  if (bunt.length > GESTALTUNG.bunteFarben) neu(bunt.length > GESTALTUNG.bunteFarben + 3 ? "hoch" : "mittel", "zu-viele-farben", `${bunt.length} verschiedene bunte Farben (ähnliche zusammengefasst); jede zieht Aufmerksamkeit, keine sticht mehr heraus.`, { quelle: "theeuwes1992", beispiele: bunt.slice(0, 8).map((f) => `${f.farbe} (${f.anteil} %)`) });
  // Allgemeine Regeln ruhen nur für Arten, die wirklich gegen Tokens geprüft wurden (erratene, kaum genutzte zählen nicht).
  const abgleich = tokenAbgleich(g.tokens, g.nutzung, { erraten: g.tokensErraten }), mitTokens = (art) => art in abgleich.treue;
  for (const b of abgleich.befunde) neu(b.schwere, b.art, b.text, { quelle: "annahme", beispiele: b.beispiele, boxen: b.boxen });
  if ((g.schriftgroessen || []).length > GESTALTUNG.schriftgroessen && !mitTokens("schrift")) neu("niedrig", "schriftgroessen", `${g.schriftgroessen.length} verschiedene Schriftgrößen (${g.schriftgroessen.join(", ")} px); eine feste Stufenleiter wirkt geordneter.`, { quelle: "annahme" });
  if ((g.schriftarten || []).length > GESTALTUNG.schriftarten) neu("niedrig", "schriftarten", `${g.schriftarten.length} Schriftarten (${g.schriftarten.slice(0, 4).join(", ")}).`, { quelle: "annahme" });
  const ab = g.abstaende || [];
  const neben = ab.filter((v) => v % GESTALTUNG.raster !== 0).length;
  if (ab.length >= 20 && neben / ab.length > 0.35 && !mitTokens("abstand")) neu("niedrig", "abstaende", `${Math.round((100 * neben) / ab.length)} % der Abstände liegen nicht im ${GESTALTUNG.raster}-px-Raster (${new Set(ab).size} verschiedene Werte).`, { quelle: "annahme" });
  if (g.eng >= 3) neu(g.eng >= 8 ? "mittel" : "niedrig", "zu-eng", `${g.eng}-mal liegen Bedienelemente weniger als 8 px auseinander.`, { quelle: "wcag22" });
  const korridor = messung.vw ? weissraumKorridor(messung.vw) : { min: GESTALTUNG.weissraumMin, idealMin: 0.3, idealMax: 0.45, geraet: "Bildschirm" };
  if (weissraum != null && weissraum < korridor.min && !artikel) neu("mittel", "wenig-weissraum", `Nur ${Math.round(weissraum * 100)} % des ersten Bildschirms sind freie Fläche (Ziel ${Math.round(korridor.idealMin * 100)}–${Math.round(korridor.idealMax * 100)} % am ${korridor.geraet}).`, { quelle: "chaparro2004" });
  // Zeilenlänge, Bereichsgrößen, Karte-in-Karte, Nähe, Hintergrund und AI-Slop-Signale.
  const lange = (g.zeilenlaengen || []).filter((z) => z.zeichen > GESTALTUNG.zeilenlaengeMax);
  if (lange.length) {
    const maxZ = Math.max(...lange.map((z) => z.zeichen));
    neu(lange.length >= 3 || maxZ > 100 ? "mittel" : "niedrig", "zeilenlaenge", `${lange.length} Textblock/-blöcke mit über ${GESTALTUNG.zeilenlaengeMax} Zeichen je Zeile (bis ~${maxZ} Zeichen; Soll 45–75).`, { quelle: "bringhurst2004", beispiele: lange.slice(0, 4).map((z) => `${z.selektor} (~${z.zeichen} Z.)`), boxen: lange.map((z) => z.box).filter(Boolean).slice(0, 6) });
  }
  const br = g.bereiche;
  if (br) {
    if ((messung.vw || 0) >= 1024 && br.seitenleiste && (br.seitenleiste.anteil > GESTALTUNG.seitenleisteAnteilMax || br.seitenleiste.breite > GESTALTUNG.seitenleistePxMax)) {
      neu("mittel", "seitenleiste-breit", `Seitenleiste ist ${br.seitenleiste.breite} px breit (${br.seitenleiste.anteil} % der Fensterbreite; Soll 240–280 px, ≤ ${GESTALTUNG.seitenleisteAnteilMax} %).`, { quelle: "material3-layout", beispiele: [br.seitenleiste.selektor], boxen: br.seitenleiste.box ? [br.seitenleiste.box] : [] });
    }
    if ((messung.vw || 0) >= 1024) {
      const breiteD = (br.dialoge || []).filter((d) => d.breite > GESTALTUNG.dialogPxMax);
      if (breiteD.length) neu("mittel", "dialog-zu-breit", `${breiteD.length} Dialog(e) breiter als ${GESTALTUNG.dialogPxMax} px (z. B. ${breiteD[0].breite} px; Soll 400–640 px).`, { quelle: "material3-layout", beispiele: breiteD.slice(0, 4).map((d) => `${d.selektor} (${d.breite} px)`), boxen: breiteD.map((d) => d.box).filter(Boolean).slice(0, 6) });
    }
    if (br.kopfFest) {
      const grenzeKopf = (messung.vh || 800) < 500 ? GESTALTUNG.kopfAnteilMaxNiedrig : GESTALTUNG.kopfAnteilMax;
      if (br.kopfFest.anteil > grenzeKopf) neu("mittel", "kopf-zu-hoch", `Feste Kopfzeile belegt ${br.kopfFest.anteil} % der Bildschirmhöhe (${br.kopfFest.hoehe} px; Soll ≤ ${grenzeKopf} %).`, { quelle: "apple-hig-materials", beispiele: [br.kopfFest.selektor], boxen: br.kopfFest.box ? [br.kopfFest.box] : [] });
    }
  }
  if ((g.kartenVerschachtelt || []).length >= 1) {
    neu(g.kartenVerschachtelt.length >= 3 ? "mittel" : "niedrig", "karte-in-karte", `${g.kartenVerschachtelt.length}-mal liegt eine Karte in einer Karte (Rahmen/Fläche/Schatten verschachtelt).`, { quelle: "apple-hig-materials", beispiele: g.kartenVerschachtelt.slice(0, 4).map((k) => `${k.kind} in ${k.eltern}`), boxen: g.kartenVerschachtelt.map((k) => k.box).filter(Boolean).slice(0, 6) });
  }
  if ((g.abstandNaehe || []).length >= 2) {
    neu("niedrig", "abstand-naehe", `${g.abstandNaehe.length}-mal ist der Außenabstand zwischen Gruppen kleiner als der Innenabstand der Karte.`, { quelle: "wertheimer1923", beispiele: g.abstandNaehe.slice(0, 4).map((a) => `${a.selektor} (${a.aussen}/${a.innen} px)`), boxen: g.abstandNaehe.map((a) => a.box).filter(Boolean).slice(0, 6) });
  }
  const tab = g.hintergrund?.textAufBild || [];
  if (tab.length >= 1) {
    neu("mittel", "text-auf-hintergrundbild", `${tab.length} Textstelle(n) liegen direkt auf einem Bild oder Verlauf ohne deckende Fläche dazwischen.`, { quelle: "wcag22", beispiele: tab.slice(0, 4).map((t) => `„${t.text}“ (${t.art})`), boxen: tab.map((t) => t.box).filter(Boolean).slice(0, 6) });
  }
  const slop = g.slopSignale;
  if (slop) {
    if (slop.uebergangAll > GESTALTUNG.uebergangAllMax) neu("niedrig", "uebergang-all", `${slop.uebergangAll} Elemente nutzen „transition: all“ statt gezielter Eigenschaften (transform, opacity).`, { quelle: "webdev-animation", beispiele: (slop.uebergangAllBeispiele || []).slice(0, 4) });
    const aktiveSignale = [
      slop.dekoVerlauf > 0 ? `${slop.dekoVerlauf} großer lila/blauer Verlauf` : "",
      slop.pillen > GESTALTUNG.pillenMax ? `${slop.pillen} dekorative Pill-Badges` : "",
      (g.kartenVerschachtelt?.length || 0) >= 2 ? `${g.kartenVerschachtelt.length} Karte-in-Karte` : "",
      slop.uebergangAll > GESTALTUNG.uebergangAllMax ? `${slop.uebergangAll}× transition: all` : "",
    ].filter(Boolean);
    if (aktiveSignale.length >= 2) neu("niedrig", "ai-slop-muster", `Mehrere typische AI-Slop-Muster gleichzeitig erkannt (${aktiveSignale.join(", ")}).`, { quelle: "annahme", beispiele: aktiveSignale });
  }
  // Stil und Schattenlogik (bei Neo-Brutalismus strenger: Versatz-Stufen, Schattenfarbe, Randstärken).
  for (const b of schattenLogik(g, stilErkennen(g))) neu(b.schwere, b.art, b.text, { quelle: b.art === "hoehen-logik" ? "material-elevation" : "annahme", beispiele: b.beispiele, boxen: b.boxen });
  if (g.endlos >= 2) neu("niedrig", "deko-animation", `${g.endlos} Animationen laufen endlos; helfen sie der Person, oder sind sie Deko?`, { quelle: "appbreakdown" });
}

/** Kurzform der Gestaltung einer Seite für den Vergleich zwischen Seiten: Hauptknopf, Schrift, Akzentfarbe. */
export function gestaltungSignatur(g) {
  if (!g) return null;
  const st = new Map();
  for (const k of g.knoepfe || []) if (/bg#/.test(k.stil)) st.set(k.stil, (st.get(k.stil) || 0) + 1);
  const hauptknopf = [...st].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  return { hauptknopf: hauptknopf && hauptknopf.replace(/ f\d+ w\d+/, ""), schrift: (g.schriftarten || [])[0] || null, akzent: bunteFarben(g.farben || [], null)[0]?.farbe || null };
}
/**
 * Einheitlichkeit zwischen Seiten (Regel 2: nichts verwirrt mehr als eine App, in der jede Seite anders aussieht).
 * Vergleicht je Gerät und Herkunft Hauptknopf, Schrift und Akzentfarbe und ergänzt bei Abweichung den Befund
 * „seiten-uneinheitlich“ in jedem betroffenen Lauf. Gibt die Zahl der ergänzten Befunde zurück.
 */
export function seitenVergleich(laeufe) {
  const herkunft = (u) => u.match(/^lokal(:\d+)? /)?.[0] ?? (() => { try { return new URL(u).origin; } catch { return u; } })();
  const gruppen = new Map();
  for (const l of laeufe) if (l.signatur) { const k = `${herkunft(l.url)}|${l.geraet}|${l.persona}`; gruppen.set(k, [...(gruppen.get(k) || []), l]); }
  let n = 0;
  for (const g of gruppen.values()) {
    if (g.length < 2) continue;
    const unterschiede = [];
    const verschieden = (feld) => new Set(g.map((l) => l.signatur[feld]).filter(Boolean));
    if (verschieden("hauptknopf").size > 1) unterschiede.push(`${verschieden("hauptknopf").size} verschiedene Hauptknöpfe`);
    if (verschieden("schrift").size > 1) unterschiede.push(`Schriften ${[...verschieden("schrift")].join(" / ")}`);
    const akz = [...verschieden("akzent")].map(hexZuLab);
    if (akz.some((x, i) => akz.some((y, j) => j > i && Math.hypot(x.L - y.L, x.a - y.a, x.b - y.b) > 20))) unterschiede.push(`Akzentfarben ${[...verschieden("akzent")].join(" / ")}`);
    if (!unterschiede.length) continue;
    for (const l of g) {
      l.ergebnis.befunde.push({ schwere: "mittel", art: "seiten-uneinheitlich", text: `Zwischen ${g.length} Seiten derselben App: ${unterschiede.join(", ")}.`, sicht: SICHT["seiten-uneinheitlich"](), vorschlag: VORSCHLAG["seiten-uneinheitlich"], sicherheit: "sicher", quelle: "nielsen1994", beispiele: g.map((x) => x.url).slice(0, 4) });
      l.ergebnis.bereiche = bereicheBewerten(l.ergebnis.befunde, Boolean(l.aufgaben?.length));
      l.ergebnis.punkte = Math.max(0, 100 - l.ergebnis.befunde.reduce((s, b) => s + GEWICHT[b.schwere], 0));
      n++;
    }
  }
  return n;
}

// ── Fünf Bereiche mit Ampel statt einer Gesamtnote ───────────────────────
export const BEREICHE = {
  wahrnehmen: ["ladezeit", "keine-handyansicht", "ueberlauf", "ueberdeckung", "schrift", "kontrast", "farbe-allein", "farblos", "zu-bunt", "leer", "unruhe", "zeilenlaenge", "kopf-zu-hoch", "text-auf-hintergrundbild", "verhalten-verdeckt", "verhalten-erfolg-ungesehen", "verhalten-erfolg-fehlt", "verhalten-erfolg-stumm", "verhalten-nur-farbe"],
  verstehen: ["verhalten-namenlos", "verhalten-vage-meldung", "verhalten-platzhalter-plural", "verhalten-technische-meldung", "verhalten-filter-leer", "verhalten-leer-absenden", "verhalten-nur-dialog", "verhalten-suche-leer", "verhalten-liste-leer", "verhalten-gruppe-ohne-namen", "verhalten-anrede-gemischt", "lesbarkeit", "lesbarkeit-flesch", "fachwoerter", "abkuerzungen", "ohne-namen", "nur-symbol", "geduld", "zu-viele-hervorhebungen", "keine-hauptaktion", "hauptaktion-untergeht", "nur-platzhalter"],
  bedienen: ["verhalten-tastatur", "verhalten-alles-loeschen", "verhalten-enter", "verhalten-ungueltige-mail", "verhalten-vergangenes-datum", "verhalten-ungueltige-menge", "verhalten-doppelklick", "verhalten-eingabe-verloren", "verhalten-einzel-loeschen", "verhalten-abgeschnitten", "verhalten-schalter-versteckt", "zielgroesse", "daumenzone", "auswahl", "feld-tastatur", "feld-autofill", "haekchen-ohne-label"],
  finden: ["aufgabe-verloren", "aufgabe-umweg", "aufgabe-langsam"],
  gewohnheit: ["gewohnheit-navigation", "gewohnheit-konto-zuerst", "gewohnheit-hilfe", "gewohnheit-suche", "versteckte-navigation"],
  momente: ["fokus-reihenfolge", "menue-oeffnet-nicht", "menue-ohne-zustand", "menue-escape", "menue-ohne-schliessen", "hintergrund-scrollt", "animation-langsam", "animation-layout", "bewegung-trotz-reduziert", "eingabe-verdeckt", "leiste-ueber-tastatur", "abschicken-versteckt", "springt-nach-tastatur", "fokus-unsichtbar", "kein-druckfeedback", "druck-schattenlogik", "hover-schattenlogik", "fehler-zu-frueh", "fehler-ungesehen", "eingabe-verloren", "uebergang-all"],
  gestaltung: ["token-farbe", "token-radius", "token-schrift", "token-abstand", "token-schatten", "knoepfe-uneinheitlich", "seiten-uneinheitlich", "schatten-richtung", "schatten-uneinheitlich", "ausrichtung", "symbol-mitte", "text-mitte", "reihe-mitte", "abstand-ungleich", "groesse-fast-gleich", "polster-ungleich", "achse-verfehlt", "feldkante-versetzt", "block-mitte", "text-zentriert-lang", "zu-viele-farben", "schriftgroessen", "schriftarten", "abstaende", "zu-eng", "wenig-weissraum", "deko-animation", "unausgewogen", "viele-fluchtlinien", "unordnung", "schatten-stilbruch", "hoehen-logik", "schatten-laenge", "schatten-farbe", "rand-staerke", "seitenleiste-breit", "dialog-zu-breit", "karte-in-karte", "abstand-naehe", "hintergrund-komplex", "ai-slop-muster"],
};
export const bereichVonArt = (art) => (String(art).startsWith("barriere-") ? "bedienen" : Object.keys(BEREICHE).find((b) => BEREICHE[b].includes(art)) || "wahrnehmen");
export const AMPEL_ZEICHEN = { gruen: "🟢", gelb: "🟡", rot: "🔴", offen: "⚪" };
/** Rot: ein schwerer Befund. Gelb: ein mittlerer oder zwei leichte. Grün: sonst. „finden“ ohne Aufgaben bleibt offen. */
export function bereicheBewerten(befunde, mitAufgaben = true) {
  const aus = {};
  for (const b of Object.keys(BEREICHE)) {
    const eigene = befunde.filter((x) => bereichVonArt(x.art) === b);
    const ampel = b === "finden" && !mitAufgaben ? "offen" : eigene.some((x) => x.schwere === "hoch") ? "rot" : eigene.some((x) => x.schwere === "mittel") || eigene.length >= 2 ? "gelb" : "gruen";
    aus[b] = { ampel, befunde: eigene.length };
  }
  return aus;
}
export const ampelZeile = (bereiche) => Object.keys(BEREICHE).map((b) => AMPEL_ZEICHEN[bereiche?.[b]?.ampel || "offen"]).join("");

// ── Suchmodell: Blickreihenfolge, Überfliegen, Umwege ────────────────────
/** Fixationsdauer beim Überfliegen ≈ 0,2–0,3 s je Element (Rayner 1998); 0,3 s mit Lesen des Linktexts. */
export const UEBERFLIEGEN_S = 0.3;
/** Wo Menschen ein Ziel aus anderen Seiten erwarten (Jakob-Gesetz): dort schauen sie zuerst hin. */
export const ERWARTETER_ORT = { suche: ["kopf"], kontakt: ["fuss", "kopf"], hilfe: ["kopf", "fuss"], impressum: ["fuss"], anmelden: ["kopf"], einstellungen: ["kopf"] };
const ORTE = ["kopf", "bildschirm", "unten", "fuss"];
/** Reihenfolge, in der eine Person die Bedienelemente ansieht: erwartete Orte zuerst, dann von oben nach unten. */
export function blickfolge(ziele, woerter) {
  const erwartet = [...new Set(woerter.flatMap((w) => ERWARTETER_ORT[normal(w)] || []))];
  const reihe = [...erwartet, ...ORTE.filter((o) => !erwartet.includes(o))];
  const rang = (z) => { const i = reihe.indexOf(z.ort || "bildschirm"); return i < 0 ? reihe.length : i; };
  return ziele.filter((z) => z.text || z.name).toSorted((a, b) => rang(a) - rang(b) || a.y - b.y || a.x - b.x);
}
/**
 * Ein Suchschritt: Die Person überfliegt in Blickreihenfolge und nimmt das erste Element, das deutlich passt
 * (direkter Treffer, „gut genug“ statt „das Beste“). Passt nichts deutlich, nimmt sie nach dem ganzen Durchgang
 * das beste Synonym. Zeit = angesehene Elemente × Überfliegen + Scrollen bis zum Ziel.
 */
export function suchSchritt(ziele, woerter, { vh = 800, ueberfliegen = UEBERFLIEGEN_S } = {}) {
  const folge = blickfolge(ziele, woerter);
  let bestes = null;
  for (let n = 0; n < folge.length; n++) {
    const z = folge[n], p = duft(z, woerter);
    if (p >= 2) return { ziel: z, duft: p, angesehen: n + 1, deutlich: true, zeit: runden((n + 1) * ueberfliegen + scrollzeit(z.y, vh)) };
    if (p > 0 && (!bestes || p > bestes.p)) bestes = { z, p };
  }
  const tiefste = Math.max(0, ...folge.map((z) => z.y));
  const zeit = runden(folge.length * ueberfliegen + scrollzeit(tiefste, vh));
  return bestes ? { ziel: bestes.z, duft: bestes.p, angesehen: folge.length, deutlich: false, zeit } : { ziel: null, duft: 0, angesehen: folge.length, deutlich: false, zeit };
}

// ── Nutzen vor Politur (App Breakdown, Regel 1) ──────────────────────────
/** Reine Geschmacksbefunde: wichtig erst, wenn die Kernaufgabe klappt. */
export const POLITUR = ["farblos", "zu-bunt", "leer", "unruhe", "schatten-uneinheitlich", "ausrichtung", "symbol-mitte", "text-mitte", "reihe-mitte", "abstand-ungleich", "groesse-fast-gleich", "polster-ungleich", "achse-verfehlt", "feldkante-versetzt", "block-mitte", "text-zentriert-lang", "schriftgroessen", "schriftarten", "abstaende", "deko-animation", "unausgewogen", "viele-fluchtlinien", "abstand-naehe", "hintergrund-komplex", "ai-slop-muster"];
/** Wie stark ein Bereich für die Reihenfolge der Vorschläge zählt: Finden vor Bedienen/Verstehen vor Schönheit. */
export const BEREICH_GEWICHT = { finden: 3, bedienen: 2, verstehen: 2, gewohnheit: 1.5, gestaltung: 1, wahrnehmen: 1 };
/** Wirkung eines Befunds für die Rangfolge der Vorschläge. */
export const wirkung = (b) => GEWICHT[b.schwere] * BEREICH_GEWICHT[bereichVonArt(b.art)] * (POLITUR.includes(b.art) ? 0.5 : 1);
/** Die erste Aufgabe ist die Kernaufgabe: dafür kommt die Person wieder (oder nicht). */
export const kernaufgabe = (lauf) => (lauf.aufgaben || [])[0] || null;

/**
 * Die sechs Regeln (nach App Breakdown, „6 Years of Brutally Honest App Design Advice“) als Prüfstand
 * über alle Läufe: gut, prüfen, problem oder offen, je mit einem Satz, was zu tun ist.
 * kontext: { vergleich, varianten (Anzahl Entwürfe), echtePersonen (Kalibrierung) }
 */
export function regelCheck(laeufe, { vergleich = null, varianten = 0, echtePersonen = 0 } = {}) {
  const alle = laeufe.flatMap((l) => l.ergebnis.befunde);
  const kern = laeufe.map(kernaufgabe).filter(Boolean);
  const geloest = kern.filter((a) => a.ergebnis.startsWith("gefunden")).length;
  const politur = alle.filter((b) => POLITUR.includes(b.art)).length;
  const schlimmste = (bereich) => { const a = laeufe.map((l) => (l.ergebnis.bereiche || bereicheBewerten(l.ergebnis.befunde))[bereich].ampel); return a.includes("rot") ? "rot" : a.includes("gelb") ? "gelb" : "gruen"; };
  const hv = alle.filter((b) => b.art === "zu-viele-hervorhebungen" || b.art === "zu-viele-farben");
  const stand = { rot: "problem", gelb: "prüfen", gruen: "gut" };
  return [
    { regel: "Nützlich vor hübsch", stand: !kern.length ? "offen" : geloest === kern.length ? "gut" : "problem",
      text: !kern.length ? "Keine Kernaufgabe simuliert: mit --aufgabe die wichtigste Aufgabe zuerst nennen." : `Kernaufgabe in ${geloest} von ${kern.length} Läufen gelöst.${geloest < kern.length && politur ? ` Erst das lösen, die ${politur} Politur-Befunde danach.` : ""}` },
    (() => {
      const uneinheitlich = alle.filter((b) => ["knoepfe-uneinheitlich", "seiten-uneinheitlich", "schatten-richtung"].includes(b.art));
      const ampel = schlimmste("gewohnheit") === "rot" || uneinheitlich.some((b) => b.schwere === "hoch") ? "rot" : schlimmste("gewohnheit") === "gelb" || uneinheitlich.length ? "gelb" : "gruen";
      const teile = [schlimmste("gewohnheit") !== "gruen" ? "vertraute Muster fehlen (Bereich Gewohnheit)" : "", uneinheitlich.length ? `uneinheitlich: ${[...new Set(uneinheitlich.map((b) => b.art))].join(", ")}` : ""].filter(Boolean);
      return { regel: "Nur eine Sache einzigartig", stand: stand[ampel], text: teile.length ? `${teile.join("; ")}. Standard und einheitliche Bausteine nutzen, nur das Besondere der App selbst gestalten.` : "Vertraute Muster und einheitliche Bausteine." };
    })(),
    { regel: "Eine Sache hervorheben", stand: hv.some((b) => b.schwere === "hoch") ? "problem" : hv.length || alle.some((b) => b.art === "keine-hauptaktion") ? "prüfen" : "gut",
      text: hv.length ? `${hv.map((b) => b.text.split(";")[0]).filter((x, i, a) => a.indexOf(x) === i).slice(0, 2).join(" · ")}. Eine Hauptaktion und eine Akzentfarbe je Bildschirm.` : alle.some((b) => b.art === "keine-hauptaktion") ? "Keine Hauptaktion hervorgehoben." : "Höchstens zwei Hervorhebungen je Bildschirm." },
    { regel: "Zahlen statt Meinungen", stand: vergleich ? "gut" : "offen", text: vergleich ? "Fassungen gemessen verglichen." : "Änderungen messen statt nach Geschmack entscheiden: --name vorher, ändern, --vergleich vorher." },
    { regel: "Echten Menschen zusehen", stand: echtePersonen >= 5 ? "gut" : echtePersonen > 0 ? "prüfen" : "offen", text: echtePersonen ? `${echtePersonen} ${echtePersonen === 1 ? "echte Testperson" : "echte Testpersonen"} eingetragen; fünf finden die meisten Probleme.` : "Fünf Menschen, die die App nicht kennen, stumm zusehen (TESTPROTOKOLL.md)." },
    { regel: "Viele Entwürfe machen", stand: varianten >= 3 ? "gut" : varianten === 2 ? "prüfen" : "offen", text: varianten >= 2 ? `${varianten} Entwürfe verglichen.` : "Mehrere Entwürfe derselben Ansicht mit --varianten gegeneinander laufen lassen (z. B. aus dem Design-Studio)." },
  ];
}
const STAND_ZEICHEN = { gut: "🟢", "prüfen": "🟡", problem: "🔴", offen: "⚪" };

/** Rangliste von Entwürfen derselben Ansicht: gelöste Aufgaben zuerst, dann gewichtete Befunde (weniger ist besser). */
export function variantenRangliste(laeufe) {
  const nachUrl = new Map();
  for (const l of laeufe) { const v = nachUrl.get(l.url) || { url: l.url, aufgaben: 0, geloest: 0, last: 0, rot: 0 }; for (const a of l.aufgaben || []) { v.aufgaben++; if (a.ergebnis.startsWith("gefunden")) v.geloest++; } v.last += l.ergebnis.befunde.reduce((s, b) => s + wirkung(b), 0); v.rot += Object.values(l.ergebnis.bereiche || {}).filter((x) => x.ampel === "rot").length; nachUrl.set(l.url, v); }
  return [...nachUrl.values()].map((v) => ({ ...v, last: runden(v.last) })).sort((a, b) => b.geloest - a.geloest || a.rot - b.rot || a.last - b.last);
}

/** Schlüssel eines Laufs für den Vergleich zweier Fassungen. */
export const laufSchluessel = (l) => `${l.url}|${l.persona}|${l.geraet}`;

/** Vergleicht zwei Berichte: Punkte, Orientierung, neue und behobene Befunde je Lauf. */
export function vergleichen(neu, alt) {
  const vorher = new Map((alt?.laeufe || []).map((l) => [laufSchluessel(l), l]));
  return neu.map((l) => {
    const a = vorher.get(laufSchluessel(l));
    if (!a) return { schluessel: laufSchluessel(l), neu: true };
    const arten = (x) => new Set(x.ergebnis.befunde.map((b) => b.art));
    const n = arten(l), o = arten(a);
    return { schluessel: laufSchluessel(l), url: l.url, persona: l.persona, geraet: l.geraet,
      punkte: l.ergebnis.punkte - a.ergebnis.punkte, orientierung: runden(l.ergebnis.zeiten.orientierung - a.ergebnis.zeiten.orientierung),
      behoben: [...o].filter((x) => !n.has(x)), hinzu: [...n].filter((x) => !o.has(x)),
      ampeln: Object.keys(BEREICHE).filter((b) => l.ergebnis.bereiche?.[b] && a.ergebnis.bereiche?.[b] && l.ergebnis.bereiche[b].ampel !== a.ergebnis.bereiche[b].ampel).map((b) => `${b} ${AMPEL_ZEICHEN[a.ergebnis.bereiche[b].ampel]}→${AMPEL_ZEICHEN[l.ergebnis.bereiche[b].ampel]}`),
      aufgaben: (l.aufgaben || []).map((x) => { const y = (a.aufgaben || []).find((z) => z.aufgabe === x.aufgabe); return y ? `${x.aufgabe} ${y.ergebnis === x.ergebnis ? "" : `${y.ergebnis}→${x.ergebnis} `}${runden(x.zeit - y.zeit) >= 0 ? "+" : ""}${runden(x.zeit - y.zeit)} s` : null; }).filter(Boolean) };
  });
}

const QUELLEN_KURZ = "Lesen: Brysbaert 2019, Weinreich u. a. 2008, PIAAC 2023 · Verständlichkeit: Amstad 1978, Bamberger & Vanecek 1984 · Bedienen: Fitts/FFitts (Bi u. a. 2013), Hick 1952, Parhi u. a. 2006, Le u. a. 2018, Hoober 2013 · Alter: Sleimen-Malkoun 2013, Leung u. a. 2009, WCAG 2.2 · Eindruck: Lindgaard u. a. 2006, Reinecke u. a. 2013/2014 · Gewohnheiten: Nielsen 2000, Bitkom 2026, JIM 2025 · Aufgaben: Fu & Pirolli 2007";

/**
 * Markdown-Bericht über alle Läufe.
 * oeffentlich: ohne lokale Adressen, mit Methodenhinweis und Quellen, zum Weitergeben.
 * vergleich: Ergebnis von vergleichen() gegen eine frühere Fassung.
 */
/** Ein Beispiel im Bericht: gekürzt ohne halbe HTML-Zeichen; schon Zitiertes nicht noch einmal zitieren. */
const beispiel = (x) => {
  let t = String(x);
  if (t.length > 60) t = `${t.slice(0, 59).replace(/&[#\w]{0,8}$/, "")}…`;
  return t.startsWith("„") ? t : `„${t}“`;
};

export function berichtMd(laeufe, { personas = [], oeffentlich = false, vergleich = null, vergleichName = "", regeln = null, rangliste = null, baseline = null, nurNeu = false, profil = null, bedient = null } = {}) {
  // Seitentexte, Selektoren und KI-Antworten sind fremde Daten: vor dem Einsetzen entschärfen.
  const sauber = (x) => texteWandeln(x, mdText, ["art", "bilder", "stand"]);
  [laeufe, vergleich, vergleichName, regeln, rangliste, profil] = [laeufe, vergleich, vergleichName, regeln, rangliste, profil].map(sauber);
  const url = (u) => (oeffentlich ? u.replace(/^lokal\s*/, "") : u);
  const zeilen = ["# LeifUI Live-Tester – Testpersonen-Prüfung", "", `Stand: ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC`, ""];
  if (oeffentlich) zeilen.push("**Methode:** Ein Browser öffnet jede Seite einmal so, wie es die jeweilige Person täte (Gerät, Bildschirm, Eingabe). Gemessen werden Ladezeit, Text, Bedienelemente, Kontraste und der erste Eindruck; bewertet wird mit Forschungswerten. Es werden keine Formulare abgeschickt und keine Daten eingegeben.", "", `**Quellen:** ${QUELLEN_KURZ}.`, "");
  if (profil?.designziel || profil?.zielgruppe?.beschreibung) zeilen.push(`**Projektprofil:** ${[profil.designziel ? `Ziel „${profil.designziel}“` : "", profil.stil ? `Stil ${profil.stil}` : "", profil.zielgruppe?.beschreibung ? `Zielgruppe „${profil.zielgruppe.beschreibung}“` : ""].filter(Boolean).join(" · ")}`, "");
  if (baseline) zeilen.push(`**Seit Baseline:** ${baseline.neu} neu 🆕 · ${baseline.schlimmer} schlimmer ⬆ · ${baseline.bekannt} bekannt · ${baseline.behoben.length} behoben${nurNeu ? " (bekannte Befunde ausgeblendet)" : ""}`, "");
  if (rangliste?.length > 1) {
    zeilen.push("## Varianten-Rangliste", "", "Gelöste Aufgaben zuerst, dann rote Ampeln, dann gewichtete Befunde (Finden zählt am meisten, Politur am wenigsten).", "", "| Rang | Entwurf | Aufgaben gelöst | rote Ampeln | Last |", "|---:|---|---|---:|---:|");
    rangliste.forEach((v, i) => zeilen.push(`| ${i + 1} | ${url(v.url)} | ${v.geloest} / ${v.aufgaben} | ${v.rot} | ${f(v.last)} |`));
  }
  if (rangliste?.length > 1) zeilen.push("");
  if (vergleich) {
    zeilen.push(`## Vergleich mit „${vergleichName}“`, "", "| Seite | Persona | Gerät | Punkte | Ampeln | Aufgaben | behoben | neu |", "|---|---|---|---:|---|---|---|---|");
    for (const v of vergleich) if (!v.neu) zeilen.push(`| ${url(v.url)} | ${v.persona} | ${v.geraet} | ${v.punkte >= 0 ? "+" : ""}${v.punkte} | ${v.ampeln?.join(", ") || "gleich"} | ${v.aufgaben?.join(", ") || "–"} | ${v.behoben.join(", ") || "–"} | ${v.hinzu.join(", ") || "–"} |`);
  }
  if (vergleich) zeilen.push("");
  zeilen.push(...wichtigstesMd(laeufe, { personas, url, bilder: !oeffentlich, nurNeu }));
  // Was oben schon erklärt ist, steht unten nur noch als Zeile (kein dreifacher Bericht je Testperson).
  const oben = wichtigstes(laeufe, { nurNeu, anzahl: 5 });
  const erklaert = new Set([...oben.top, ...oben.weitere.slice(0, 6), ...oben.geschmack].map((g) => g.befund.text));
  const korrGezeigt = new Set();
  if (bedient?.length) zeilen.push(...bedientMd(bedient));
  const kopf = zeilen.splice(0);
  zeilen.push("Ampel je Bereich: Wahrnehmen · Verstehen · Bedienen · Finden · Gewohnheit · Momente · Gestaltung (🟢 gut, 🟡 prüfen, 🔴 Problem, ⚪ nicht geprüft). Punkte gibt es nur im Vergleich zweier Fassungen.", "", "Sicherheit je Befund: ● sicher (gemessen, eindeutig) · ◐ wahrscheinlich (Grenze ist eine Annahme) · ○ Hinweis (Modell oder Geschmack). Nummern in eckigen Klammern sind im markierten Bild eingezeichnet.", "",
    "| Seite | Typ | Persona | Gerät | W | V | B | F | G | Mo | Ge | Orientierung | Lesbarkeit (Wien/Flesch) | Farbigkeit / Komplexität |", "|---|---|---|---|---|---|---|---|---|---|---|---:|---|---|");
  for (const l of laeufe) {
    const lb = l.ergebnis.lesbarkeit;
    const amp = l.ergebnis.bereiche || bereicheBewerten(l.ergebnis.befunde, Boolean(l.aufgaben?.length));
    zeilen.push(`| ${url(l.url)} | ${l.ergebnis.typ || "app"} | ${l.persona} | ${l.geraet} | ${Object.keys(BEREICHE).map((b) => AMPEL_ZEICHEN[amp[b]?.ampel || "offen"]).join(" | ")} | ${f(l.ergebnis.zeiten.orientierung)} s | ${lb.genug ? `${f(lb.wienerSachtext)} / ${f(lb.flesch)}` : "zu wenig Text"} | ${l.aesthetik?.farbigkeit ? `${f(l.aesthetik.farbigkeit)} / ${f(l.aesthetik.komplexitaet)}` : "–"} |`);
  }
  if (regeln) {
    zeilen.push("", "## Die sechs Regeln", "", "Prüfstand nach den sechs Design-Regeln von App Breakdown (siehe KONZEPT.md).", "", "| | Regel | Stand |", "|---|---|---|");
    for (const r of regeln) zeilen.push(`| ${STAND_ZEICHEN[r.stand]} | ${r.regel} | ${r.text} |`);
  }
  const minimal = minimalCheck(laeufe);
  if (minimal.some((x) => x.stand !== "offen")) {
    zeilen.push("", "## Minimal und mächtig", "", "Zielbild: ultra-minimale Oberfläche, klar verständlich, trotzdem viele Funktionen (wenig zeigen, viel erreichbar machen). Schlechtester Stand über alle Läufe.", "", "| | Kriterium | Stand |", "|---|---|---|");
    for (const r of minimal) zeilen.push(`| ${STAND_ZEICHEN[r.stand]} | ${r.kriterium} | ${r.text} |`);
  }
  // Im Vergleich zu guten Apps (Vorbilder, leifui-vorbilder.mjs): nur deutliche Abweichungen.
  // Mehrere Testpersonen am selben Gerät messen dasselbe: jede Zeile nur einmal.
  const normen = VORBILDER_GELERNT?.seiten ? [...new Map(laeufe.flatMap((l) => normVergleich(l, VORBILDER_GELERNT).map((v) => ({ ...v, wo: `${l.geraet} · ${url(l.url)}` }))).map((v) => [`${v.wo}|${v.name}|${v.ist}`, v])).values()] : [];
  if (normen.length) {
    zeilen.push("", "## Im Vergleich zu guten Apps", "", `Median aus ${VORBILDER_GELERNT.seiten} Vorbildern (${(VORBILDER_GELERNT.namen || []).slice(0, 4).join(", ")} …). Nur deutliche Abweichungen; kein Urteil, ein Anhaltspunkt.`, "", "| Wo | Kennwert | hier | gute Apps |", "|---|---|---:|---:|");
    for (const v of normen) zeilen.push(`| ${v.wo} | ${v.name} | ${v.ist} | ${v.gute} |`);
  }
  const messwerte = klappe("Messwerte, Design-Regeln und Vergleich mit guten Apps", zeilen.splice(0));
  for (const l of laeufe) {
    const p = personas.find((x) => x.id === l.persona);
    zeilen.push("", `## ${p ? `${p.name}, ${p.alter}` : l.persona} · ${l.geraet} · ${url(l.url)}`, "");
    const kern = kernaufgabe(l);
    if (kern) zeilen.push(`**Kernaufgabe „${kern.aufgabe}“:** ${kern.ergebnis.startsWith("gefunden") ? "✅" : "❌"} ${kern.ergebnis}, ≈ ${f(kern.zeit)} s`, "");
    const d = l.design;
    if (d) {
      const m = [d.unordnung != null ? `Unordnung ${f(d.unordnung)}` : "", d.hintergrundEntropie != null ? `Hintergrund-Unruhe ${f(d.hintergrundEntropie)}` : "", d.layout ? `Balance ${f(d.layout.balance)}` : "", d.layout ? `Symmetrie ${f(d.layout.symmetrie)}` : "", d.layout ? `Fluchtlinien ${d.layout.fluchtlinien}` : "", l.weissraum != null ? `Weißraum ${Math.round(l.weissraum * 100)} %` : ""].filter(Boolean);
      if (m.length) zeilen.push(`**Messwerte:** ${m.join(" · ")}`, "");
      if (d.tokens) {
        const tr = Object.entries(d.tokens.treue || {}).map(([a, v]) => `${TOKEN_ARTEN[a]} ${Math.round(v * 100)} %`);
        zeilen.push(`**Token-Treue** (${d.tokens.anzahl} Tokens aus ${d.tokens.quelle === "datei" ? "Datei" : "der Seite"}): ${tr.length ? tr.join(" · ") : `keine prüfbare Art (Farben ab 2, Längen ab 3 Tokens je Art${d.tokens.quelle === "datei" ? "" : "; Variablen der Seite nur, wenn sie diese nutzt"})`}`, "");
      }
      if (d.stil) zeilen.push(`**Stil:** ${STIL_NAME_DE[d.stil.stil] || d.stil.stil} (${d.stil.sicherheit}; ${d.stil.merkmale.harteSchatten} harte, ${d.stil.merkmale.weicheSchatten} weiche Schatten, ${d.stil.merkmale.dickeDunkleRaender} dicke dunkle Ränder${d.stil.merkmale.glas ? `, ${d.stil.merkmale.glas} Glasflächen` : ""})`, "");
      if (d.blick?.length) zeilen.push(`**Blickverlauf (Modell):** ${d.blick.map((p) => `${p.nr}. ${p.interaktiv ? "🖱 " : ""}„${p.text.slice(0, 30)}“`).join(" → ")}`, "");
    }
    const mo = l.momente;
    if (mo) {
      const teile = [];
      if (mo.menue) teile.push(mo.menue.vorhanden ? `Menü „${mo.menue.knopf}“ ${mo.menue.geoeffnet ? "öffnet" : "öffnet nicht"}${mo.menue.animationen?.length ? ` (${Math.max(0, ...mo.menue.animationen.map((a) => a.dauer + a.verzoegerung))} ms)` : ""}${mo.menue.escapeSchliesst ? ", Esc schließt" : ""}` : "kein Menü");
      if (mo.tastatur) teile.push(mo.tastatur.vorhanden ? `Tastatur: Feld „${mo.tastatur.feld}“ ${mo.tastatur.sichtbar && !mo.tastatur.verdecktVon ? "bleibt sichtbar" : "verdeckt"}` : "kein Eingabefeld");
      if (mo.fokus) teile.push(`Fokus sichtbar bei ${mo.fokus.geprueft - (mo.fokus.ohneAnzahl ?? mo.fokus.ohneSichtbarenFokus.length)} von ${mo.fokus.geprueft} geprüften Elementen${mo.fokus.gesamt > mo.fokus.geprueft ? ` (${mo.fokus.gesamt} fokussierbar)` : ""}`);
      // Ohne beide Messungen keine Aussage.
      if (mo.druck?.vorhanden && mo.druck.ruhe && mo.druck.gedrueckt) teile.push(`„${mo.druck.knopf}“ gedrückt: ${gleicheErscheinung(mo.druck.ruhe, mo.druck.gedrueckt) ? "kein sichtbarer Gedrückt-Zustand" : "Gedrückt-Zustand sichtbar"}`);
      if (teile.length) zeilen.push(`**Momente:** ${teile.join(" · ")}`, "");
      const mb = Object.entries(l.bilder?.momente || {});
      if (mb.length) zeilen.push(mb.map(([n, datei]) => `![${n}](${datei})`).join(" "), "");
    }
    if (l.uiclip?.qualitaet != null) zeilen.push(`**Gelernte Designqualität (UIClip, ○ Hinweis):** ${l.uiclip.qualitaet.toFixed(2).replace(".", ",")} von 1${l.uiclip.tipps?.length ? ` · am ehesten: ${l.uiclip.tipps.map((x) => x.fehler).join(", ")}` : ""}`, "");
    if (l.bilder?.markiert || l.bilder?.blick) zeilen.push([l.bilder.markiert ? `![Befunde markiert](${l.bilder.markiert})` : "", l.bilder.blick ? `![Aufmerksamkeit und Blickverlauf](${l.bilder.blick})` : ""].filter(Boolean).join(" "), "");
    if (!l.ergebnis.befunde.length) zeilen.push("Keine Befunde.");
    l.ergebnis.befunde.forEach((b, i) => { b._nr = i + 1; });
    const ausgeblendet = nurNeu ? l.ergebnis.befunde.filter((b) => b.baseline === "bekannt").length : 0;
    for (const b of l.ergebnis.befunde) {
      if (nurNeu && b.baseline === "bekannt") continue;
      zeilen.push(`- ${b.baseline === "neu" ? "🆕 " : b.baseline === "schlimmer" ? "⬆ " : ""}${l.bilder?.markiert && b.stellen?.length ? `[${b._nr}] ` : ""}${SICHERHEIT_ZEICHEN[b.sicherheit || sicherheitVonArt(b.art)]} **${b.schwere}**${POLITUR.includes(b.art) ? " _(Politur)_" : ""} ${b.text}${b.quelle ? ` _(${b.quelle})_` : ""}${b.beispiele?.length ? ` – z. B. ${b.beispiele.map(beispiel).join(", ")}` : ""}`);
      const schon = erklaert.has(b.text);
      erklaert.add(b.text);
      if (schon) continue;
      if (b.sicht) zeilen.push(`  - 💬 „${b.sicht}“`);
      if (b.vorschlag) zeilen.push(`  - ✅ ${b.vorschlag}`);
    }
    if (ausgeblendet) zeilen.push(`- _${ausgeblendet} bekannte Befunde ausgeblendet (Baseline)._`);
    if (l.korrekturen?.length) {
      zeilen.push("", "**Konkrete Änderungen:**");
      for (const k of l.korrekturen.slice(0, 6)) {
        const gleich = `${l.url}|${k.titel}|${JSON.stringify(k.aenderungen.slice(0, 5))}`;
        if (korrGezeigt.has(gleich)) { zeilen.push(`- ${k.titel}: wie oben`); continue; }
        korrGezeigt.add(gleich);
        zeilen.push(`- ${k.titel}`);
        for (const a of k.aenderungen.slice(0, 5)) zeilen.push(`  - ${a.wo}: ${a.von} → **${a.nach}**`);
        if (k.aenderungen.length > 5) zeilen.push(`  - … und ${k.aenderungen.length - 5} weitere`);
      }
      zeilen.push("");
    }
    for (const a of l.aufgaben || []) zeilen.push(`- Aufgabe „${a.aufgabe}“: ${a.ergebnis}, ${a.schritte.length} Schritt(e), ${a.angesehen ?? "?"} Elemente angesehen, ≈ ${f(a.zeit)} s${a.schritte.length ? ` (${a.schritte.map((s) => s.text || s.name).join(" → ")})` : ""}`);
    if (l.ki) {
      zeilen.push("", `**${p?.name || l.persona} erzählt (KI-Stufe, ${l.ki.modell}):** ${l.ki.eindruck || ""}`);
      if (l.ki.unklar?.length) zeilen.push(`- Versteht nicht: ${l.ki.unklar.map((x) => `„${x}“`).join(", ")}`);
      if (l.ki.unbelegt?.length) zeilen.push(`- Nicht im Seitentext belegt (Bild, Symbol oder erfunden): ${l.ki.unbelegt.map((x) => `„${x}“`).join(", ")}`);
      if (l.ki.verstanden?.length) zeilen.push(`- Versteht: ${l.ki.verstanden.join("; ")}`);
      if (l.ki.wuerdeAufgeben) zeilen.push(`- Würde aufgeben: ${l.ki.grund || "ja"}`);
      for (const v of l.ki.vorschlaege || []) zeilen.push(`  - ✅ ${v}`);
      if (l.ki.kritik?.length) {
        zeilen.push("", `**Designkritik (KI, ○ Hinweis):**${l.bilder?.ki ? ` ![KI-Kritik markiert](${l.bilder.ki})` : ""}`);
        l.ki.kritik.forEach((k, i) => zeilen.push(`- K${i + 1} **${k.schwere}** (${k.kategorie}) ${k.problem}`, `  - ✅ ${k.vorschlag}`));
      }
    }
  }
  const hinweis = "Parametrisierte Heuristik zum Vergleichen von Fassungen, keine repräsentative Personengruppe und kein Ersatz für Beobachtungen mit echten Menschen (TESTPROTOKOLL.md, `leifui kalibrieren`). Menschen gleichen Alters unterscheiden sich erheblich in Lesetempo, Geduld, Motorik und Suchverhalten; die Profilwerte stammen aus Literaturwerten oder sind als Annahme gekennzeichnet.";
  return [...kopf, ...messwerte, ...klappe("Einzelheiten je Testperson", zeilen), `_${hinweis}_`].join("\n") + "\n";
}
// ── Kalibrierung mit echten Tests ────────────────────────────────────────
// Echte Ergebnisse (siehe daten/kalibrierung/vorlage.json) gegen den letzten Simulationslauf.
const median = (xs) => { const s = xs.toSorted((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };

/** Ordnet einem echten Testergebnis den passenden Simulationslauf zu (gleiche Seite und Gerät, nächstes Alter). */
export function laufFuerEcht(laeufe, personas, e) {
  const alter = (id) => personas.find((p) => p.id === id)?.alter ?? Number(String(id).replace(/\D/g, ""));
  return laeufe.filter((l) => l.url === e.seite && l.geraet === e.geraet).toSorted((a, b) => Math.abs(alter(a.persona) - e.alter) - Math.abs(alter(b.persona) - e.alter))[0] || null;
}

/**
 * Vergleicht echte Tests mit der Simulation und schlägt angepasste Werte vor (ändert nichts selbst).
 * echte: [{ seite, alter, geraet, aufgabe, erfolg, sekunden, unverstanden: [], farbigkeit, komplexitaet }]
 */
export function kalibrieren(simulation, echte) {
  const zeilen = [], zeiten = [], treffer = [], farbe = [], komplex = [], neueWoerter = new Map();
  const bekannte = new Set(Object.values(FACHWOERTER).flat());
  for (const e of echte) {
    const l = laufFuerEcht(simulation.laeufe || [], simulation.personas || [], e);
    if (!l) { zeilen.push({ e, fehlt: true }); continue; }
    const a = (l.aufgaben || []).find((x) => x.aufgabe === e.aufgabe);
    if (a) {
      const simErfolg = a.ergebnis.startsWith("gefunden");
      treffer.push(simErfolg === Boolean(e.erfolg));
      if (e.erfolg && simErfolg && e.sekunden > 0 && a.zeit > 0) zeiten.push(e.sekunden / a.zeit);
    }
    const eindruck = simulation.eindruecke?.[e.seite];
    if (eindruck && e.farbigkeit) farbe.push(e.farbigkeit - eindruck.farbigkeit);
    if (eindruck && e.komplexitaet) komplex.push(e.komplexitaet - eindruck.komplexitaet);
    for (const wort of e.unverstanden || []) {
      const w = wort.toLowerCase().trim();
      if (w && !bekannte.has(w)) neueWoerter.set(w, Math.min(neueWoerter.get(w) ?? 99, e.alter));
    }
    zeilen.push({ e, lauf: l.persona, simErfolg: a ? a.ergebnis : "nicht simuliert", simZeit: a?.zeit ?? null });
  }
  const mittel = (xs) => (xs.length ? runden(xs.reduce((s, x) => s + x, 0) / xs.length) : null);
  const zeitFaktor = median(zeiten);
  return {
    anzahl: echte.length, zeilen,
    aufgabenUebereinstimmung: treffer.length ? Math.round((100 * treffer.filter(Boolean).length) / treffer.length) : null,
    zeitFaktor: zeitFaktor && runden(zeitFaktor, 2),
    farbigkeitAbweichung: mittel(farbe), komplexitaetAbweichung: mittel(komplex),
    vorschlaege: [
      ...(zeitFaktor && (zeitFaktor > 1.3 || zeitFaktor < 0.7) ? [`Echte Personen brauchen das ${runden(zeitFaktor, 2)}-Fache der simulierten Zeit: „fittsFaktor“ bzw. „geduldSekunden“ in personas.json anpassen.`] : []),
      ...(treffer.length && treffer.filter(Boolean).length / treffer.length < 0.7 ? ["Simulierter und echter Aufgabenerfolg weichen oft ab: Synonyme (SYNONYME) um die Wörter ergänzen, die Testpersonen laut gesucht haben."] : []),
      ...(Math.abs(mittel(farbe) ?? 0) > 1 ? [`Wahrgenommene Farbigkeit liegt im Mittel ${mittel(farbe)} Punkte neben dem Modell: Schwelle NAH oder „farbigkeitIdeal“ prüfen.`] : []),
      ...(Math.abs(mittel(komplex) ?? 0) > 1 ? [`Wahrgenommene Komplexität liegt im Mittel ${mittel(komplex)} Punkte neben dem Modell: KOMPLEX_TEXT/KOMPLEX_NICHTTEXT nachstellen.`] : []),
      ...[...neueWoerter].map(([w, a]) => `„${w}“ in FACHWOERTER Stufe ${a < 30 ? 1 : a < 60 ? 2 : 3} aufnehmen (nicht verstanden mit ${a} Jahren).`),
    ],
  };
}

const STIL_NAME_DE = { "neo-brutalismus": "Neo-Brutalismus", glas: "Glas (Glassmorphism)", weich: "weiche Schatten (Material/Soft)", flach: "flach", gemischt: "gemischt" };

// ── Trainiertes Qualitätsmodell (UIClip, Wu u. a. 2024) ───────────────────
/** Kurze englische Beschreibung für UIClip (das Modell ist englisch trainiert): Seitentyp, Gerät, Titel. */
export function uiclipBeschreibung(lauf) {
  const typ = { artikel: "article page", landing: "landing page", formular: "form", app: "app screen" }[lauf.ergebnis?.typ] || "web page";
  const geraet = /handy|iphone|android/.test(lauf.geraet) ? "mobile" : /tablet/.test(lauf.geraet) ? "tablet" : "desktop";
  return `${geraet} ${typ}${lauf.titel ? `, ${String(lauf.titel).replace(/[^\p{L}\p{N} .,-]/gu, "").slice(0, 60)}` : ""}`;
}
/** Trägt UIClip-Ergebnisse (nach Bilddatei) in die Läufe ein; gibt die Zahl der bewerteten Läufe zurück. */
export function uiclipAnwenden(laeufe, ergebnisse) {
  let n = 0;
  for (const l of laeufe) {
    const e = ergebnisse.find((x) => x.bild === l.bild);
    if (!e) continue;
    l.uiclip = e.fehler ? { fehler: e.fehler } : { qualitaet: e.qualitaet, tipps: e.tipps || [] };
    if (!e.fehler) n++;
  }
  return n;
}

// ── KI-Stufe: ein Sprachmodell spielt die Persona an den gefundenen Stellen ─
export const KI_SCHEMA = {
  type: "object", additionalProperties: false,
  required: ["eindruck", "verstanden", "unklar", "wuerdeAufgeben", "grund", "vorschlaege", "kritik"],
  properties: {
    eindruck: { type: "string", description: "Zwei bis drei Sätze in Ich-Form: erster Eindruck und Gefühl." },
    verstanden: { type: "array", items: { type: "string" }, description: "Was die Person sicher versteht (Zweck, Knöpfe, Begriffe)." },
    unklar: { type: "array", items: { type: "string" }, description: "Wörter, Symbole oder Stellen, die die Person nicht versteht – wörtlich von der Seite." },
    wuerdeAufgeben: { type: "boolean" },
    grund: { type: "string" },
    vorschlaege: { type: "array", items: { type: "string" }, description: "Höchstens drei konkrete Änderungen aus Sicht der Person." },
    kritik: {
      type: "array", description: "Designkritik wie von einer erfahrenen UI-Designerin (nach UICrit, Duan u. a. 2024): höchstens sechs Punkte, jeder an einer sichtbaren Stelle des Bildes.",
      items: {
        type: "object", additionalProperties: false, required: ["kategorie", "schwere", "problem", "vorschlag", "x", "y", "b", "h"],
        properties: {
          kategorie: { type: "string", enum: ["layout", "hierarchie", "farbe", "typografie", "einheitlichkeit", "bedienung", "verstaendlichkeit"] },
          schwere: { type: "string", enum: ["hoch", "mittel", "niedrig"] },
          problem: { type: "string", description: "Was konkret stört, mit Bezug auf ein sichtbares Element." },
          vorschlag: { type: "string", description: "Konkrete Änderung mit Zielwert, wo möglich (Größe, Abstand, Farbe, Wortlaut)." },
          x: { type: "number", description: "linke Kante der Stelle in Prozent der Bildbreite (0–100)" },
          y: { type: "number", description: "obere Kante in Prozent der Bildhöhe (0–100)" },
          b: { type: "number", description: "Breite in Prozent der Bildbreite" },
          h: { type: "number", description: "Höhe in Prozent der Bildhöhe" },
        },
      },
    },
  },
};

/** Auftrag an das Sprachmodell: Persona, Gerät, Seitentext, Bild und die Stellen aus dem Messlauf. */
export function kiAuftrag(lauf, persona) {
  const g = persona.geraete?.find((x) => x.id === lauf.geraet) || {};
  const system = [
    `Du bist ${persona.name}, ${persona.alter} Jahre alt. ${persona.kurz || ""}`,
    persona.alltag || "",
    persona.denkweise || `Du benutzt Webseiten und Apps so, wie es Menschen mit ${persona.alter} Jahren typischerweise tun. Du liest nicht alles, sondern überfliegst. Du sagst ehrlich, was du nicht verstehst.`,
    `Du nutzt gerade ${g.eingabe === "daumen" ? `ein Handy${g.einhaendig ? " mit einer Hand" : ""}` : "einen Laptop mit Maus"}.`,
    "Bleib in deiner Rolle. Erfinde keine Inhalte, die nicht auf der Seite stehen. Antworte auf Deutsch, in einfachen Sätzen.",
  ].filter(Boolean).join("\n");
  const stellen = lauf.ergebnis.befunde.slice(0, 8).map((b) => `- ${b.text}${b.beispiele?.length ? ` (z. B. ${b.beispiele.slice(0, 4).join(", ")})` : ""}`).join("\n");
  const prompt = [
    `Du öffnest ${lauf.url}${lauf.titel ? ` („${lauf.titel}“)` : ""}.`,
    lauf.bild ? "Das angehängte Bild zeigt deinen ersten Bildschirm." : "Ein Bild gibt es nicht; dir steht nur der Text zur Verfügung.",
    "", "Text, den du auf der Seite siehst (gekürzt):", "\"\"\"", (lauf.textAuszug || "").slice(0, 2500), "\"\"\"",
    "", "Eine Messung hat diese Stellen gefunden. Prüfe aus deiner Sicht, ob sie dich wirklich stören, und ergänze, was die Messung nicht sehen kann:", stellen || "- keine",
    "", `Deine Aufgaben waren: ${(lauf.aufgaben || []).map((a) => `„${a.aufgabe}“ (${a.ergebnis})`).join(", ") || "keine"}.`,
    "", "Für das Feld „kritik“ wechselst du die Rolle: Du bist jetzt eine erfahrene UI-Designerin und prüfst das Bild auf Layout, visuelle Hierarchie (eine Hauptaktion, klare Reihenfolge), Farbe, Typografie, Einheitlichkeit, Bedienbarkeit und Verständlichkeit. Achte auch auf AI Slop (austauschbare Vorlagen, lila/blaue Verlaufs-Glows, Karte-in-Karte, Pill-Spam), Bereichsgrößen (Zeilenlänge 45–75 Zeichen, Seitenleiste/Dialoge am PC, Handy-Platzbudget), Weißraum (30–45 % mobil, 35–55 % PC) und Hintergrund-Komplexität (Ruheschicht, kein Text roh auf Bild/Verlauf). Nützlich vor hübsch: zuerst, was Menschen am Ziel hindert. Jeder Punkt braucht eine Stelle im Bild (Prozentangaben) und einen konkreten Vorschlag. Nur, was im Bild zu sehen ist; ohne Bild bleibt „kritik“ leer.",
    lauf.design ? `Messwerte zur Orientierung: Blickverlauf (Modell) ${(lauf.design.blick || []).map((p) => `„${p.text}“`).join(" → ")}; Unordnung ${lauf.design.unordnung}; Balance ${lauf.design.layout?.balance}.` : "",
    lauf.korrekturen?.length ? `Ein Linter schlägt bereits vor: ${lauf.korrekturen.map((k) => k.titel).join("; ")}. Wiederhole das nicht, ergänze, was er nicht sehen kann.` : "",
    "Antworte nur mit dem verlangten JSON.",
  ].join("\n");
  return { system, prompt };
}

/** Designkritik der KI: nur Punkte mit Text und einer Stelle innerhalb des Bildes (0–100 %), höchstens sechs. */
export function kritikPruefen(kritik) {
  return (Array.isArray(kritik) ? kritik : []).filter((k) => k && k.problem && [k.x, k.y, k.b, k.h].every((v) => Number.isFinite(v)) && k.x >= 0 && k.y >= 0 && k.b > 0 && k.h > 0 && k.x < 100 && k.y < 100)
    .map((k) => ({ ...k, b: Math.min(k.b, 100 - k.x), h: Math.min(k.h, 100 - k.y) })).slice(0, 6);
}

/** Liest die Antwort (strukturierte Ausgabe oder JSON im Text). */
export function kiAntwortLesen(roh) {
  const pruefen = (o) => (o && typeof o.eindruck === "string" && Array.isArray(o.unklar) ? o : null);
  try {
    const j = typeof roh === "string" ? JSON.parse(roh) : roh;
    if (pruefen(j?.structured_output)) return j.structured_output;
    if (pruefen(j)) return j;
    if (typeof j?.result === "string") return kiAntwortLesen(j.result);
  } catch {}
  const m = String(roh).match(/\{[\s\S]*\}/);
  if (m) try { return pruefen(JSON.parse(m[0])); } catch {}
  return null;
}
/**
 * Prüft KI-Antworten gegen den Seitentext: „Unklare“ Stellen, die nicht auf der Seite stehen, sind
 * vermutlich erfunden und werden als unbelegt getrennt. Belegt ist eine Stelle, wenn ihr Kern (vor einer
 * Klammer oder einem Fragezeichen) im Text steht oder mindestens die Hälfte ihrer Wörter ab 4 Buchstaben.
 * Ohne Seitentext bleibt alles unverändert.
 */
export function kiPruefen(antwort, seitentext) {
  if (!antwort) return antwort;
  if (!seitentext) return { ...antwort, kritik: kritikPruefen(antwort.kritik) };
  const text = normal(seitentext).replace(/\s+/g, " ");
  const belegt = (stelle) => {
    const kern = normal(stelle).split(/\s[(–-]\s?|\?|:/)[0].replace(/[„“"'↗↓→]/g, "").replace(/\s+/g, " ").trim();
    if (kern.length >= 3 && text.includes(kern)) return true;
    const woerter = kern.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4);
    return woerter.length > 0 && woerter.filter((w) => text.includes(w)).length / woerter.length >= 0.5;
  };
  return { ...antwort, kritik: kritikPruefen(antwort.kritik), unklar: antwort.unklar.filter(belegt), unbelegt: antwort.unklar.filter((s) => !belegt(s)) };
}