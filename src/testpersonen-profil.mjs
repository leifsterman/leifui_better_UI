// LeifUI Live-Tester: Projektprofil. Hält fest, was das Designziel ist, wer die Anwender sind und welche
// Prüfungen und Empfehlungen gewünscht sind. Liegt als leifui.json im Projekt; Claude füllt es im Gespräch.
// Reine Logik: Lesen und Schreiben der Datei übernehmen CLI und MCP-Server.

export const PROFIL_DATEI = "leifui.json";

/** Schalter: alles Zusätzliche ist abwählbar. Standard: schnell und lokal (keine KI, kein Modell). */
export const SCHALTER_STANDARD = { momente: true, axe: true, bilder: true, ki: false, uiclip: false, empfehlungen: true, lernen: true };

export const STILE = ["minimal", "neo-brutalismus", "glas", "weich", "flach", "verspielt", "seriös"];

export function leeresProfil() {
  return {
    version: 1,
    designziel: null, // z. B. „ultra-minimal, klar verständlich, trotzdem viele Funktionen“
    stil: null, // einer aus STILE oder frei
    zielgruppe: { beschreibung: null, personas: [], alter: null, geraete: [] },
    seiten: [], // z. B. ["/", "/einstellungen"]
    aufgaben: [], // z. B. ["termin eintragen"]
    tokens: null, // Pfad zu tokens.css|json; null = CSS-Variablen der Seite
    schalter: { ...SCHALTER_STANDARD },
    empfehlungen: { abgelehnt: {}, angenommen: {}, aus: false },
    bestaetigt: [], // Felder, die der Mensch bestätigt hat (nicht nur geraten)
  };
}

/** Füllt fehlende Felder aus dem Standard auf, damit alte oder handgeschriebene Profile weiter funktionieren. */
export function profilNormalisieren(roh) {
  const p = leeresProfil();
  if (!roh || typeof roh !== "object") return p;
  return {
    ...p, ...roh,
    zielgruppe: { ...p.zielgruppe, ...(roh.zielgruppe || {}) },
    schalter: { ...p.schalter, ...(roh.schalter || {}) },
    empfehlungen: { ...p.empfehlungen, ...(roh.empfehlungen || {}), abgelehnt: { ...(roh.empfehlungen?.abgelehnt || {}) }, angenommen: { ...(roh.empfehlungen?.angenommen || {}) } },
    bestaetigt: [...new Set(roh.bestaetigt || [])],
  };
}

/**
 * Erkennt aus Projektdateien, womit gebaut wird: Abhängigkeiten, Rahmenwerk, CSS-Werkzeuge.
 * paket: Inhalt von package.json (Objekt) oder null; dateien: Liste relativer Pfade (Auswahl genügt).
 */
export function projektErkennen(paket = null, dateien = []) {
  const abh = new Set(Object.keys({ ...(paket?.dependencies || {}), ...(paket?.devDependencies || {}), ...(paket?.peerDependencies || {}) }));
  const hat = (...n) => n.some((x) => abh.has(x));
  const rahmen = hat("react", "react-dom", "next", "preact") ? "react" : hat("vue", "nuxt") ? "vue" : hat("svelte", "@sveltejs/kit") ? "svelte" : hat("@angular/core") ? "angular" : hat("solid-js") ? "solid" : "vanilla";
  const css = hat("tailwindcss") ? "tailwind" : hat("sass", "sass-embedded") ? "sass" : dateien.some((d) => /\.css$/i.test(d)) ? "css" : "unbekannt";
  return { abhaengigkeiten: [...abh].sort(), rahmen, css, mobil: hat("@capacitor/core", "react-native", "expo", "@tauri-apps/api", "electron"), dateien: dateien.slice(0, 2000) };
}

/**
 * Was Claude den Menschen noch fragen sollte: nur Unbestätigtes, das die Prüfung spürbar verändert.
 * Liefert Fragen mit Feld, Text und Vorschlag (geraten aus Projekt und letztem Lauf).
 */
export function offeneFragen(profil, { projekt = null, letzterStil = null } = {}) {
  const p = profilNormalisieren(profil), f = [];
  const offen = (feld) => !p.bestaetigt.includes(feld);
  if (offen("designziel")) f.push({ feld: "designziel", frage: "Was ist das Designziel der Oberfläche (in einem Satz)?", vorschlag: p.designziel || null, beispiele: ["ultra-minimal, klar verständlich, trotzdem viele Funktionen", "verspielt und auffällig für Jugendliche", "seriös und vertrauenswürdig"] });
  if (offen("zielgruppe")) f.push({ feld: "zielgruppe", frage: "Wer nutzt die Oberfläche hauptsächlich (Alter, Erfahrung, Gerät)?", vorschlag: p.zielgruppe.beschreibung || (projekt?.mobil ? "überwiegend am Handy" : null), beispiele: ["16–24 Jahre, viel Handy, wenig Geduld", "30–60 Jahre, Büro, Desktop"] });
  if (offen("stil") && (letzterStil || !p.stil)) f.push({ feld: "stil", frage: "Welcher Stil ist gewollt?", vorschlag: p.stil || (letzterStil && letzterStil !== "gemischt" ? letzterStil : null), beispiele: STILE });
  return f;
}

/** Ordnet einer Beschreibung der Zielgruppe die passenden Personas und Geräte zu (einfache Schlüsselwörter). */
export function zielgruppeZuordnen(beschreibung = "") {
  const t = String(beschreibung).toLowerCase();
  const alter = [...t.matchAll(/(\d{2})/g)].map((m) => Number(m[1])).filter((n) => n >= 12 && n <= 90);
  const personas = [];
  const jung = /jugend|schül|student|jung/.test(t), erwachsen = /erwachsen|beruf|büro|eltern/.test(t);
  const ohneHinweis = !alter.length && !jung && !erwachsen;
  if (ohneHinweis || alter.some((a) => a < 25) || jung) personas.push("jonas-18");
  if (ohneHinweis || alter.some((a) => a >= 25) || erwachsen) personas.push("sara-30");
  const geraete = /desktop|büro|rechner|laptop|pc/.test(t) && !/handy|smartphone|mobil/.test(t) ? ["desktop"] : /handy|smartphone|mobil/.test(t) && !/desktop|laptop/.test(t) ? ["handy"] : ["handy", "desktop"];
  return { personas, geraete, alter: alter.length ? [Math.min(...alter), Math.max(...alter)] : null };
}

/** Setzt Felder (nur bekannte) und merkt sie als bestätigt. Gibt ein neues Profil zurück. */
export function profilSetzen(profil, aenderung = {}, { bestaetigen = true } = {}) {
  const p = profilNormalisieren(profil);
  const erlaubt = ["designziel", "stil", "seiten", "aufgaben", "tokens"];
  for (const k of erlaubt) if (aenderung[k] !== undefined) { p[k] = aenderung[k]; if (bestaetigen) p.bestaetigt.push(k); }
  if (aenderung.zielgruppe !== undefined) {
    const z = typeof aenderung.zielgruppe === "string" ? { beschreibung: aenderung.zielgruppe } : aenderung.zielgruppe;
    const zu = zielgruppeZuordnen(z.beschreibung || "");
    p.zielgruppe = { ...p.zielgruppe, ...zu, ...z };
    if (bestaetigen) p.bestaetigt.push("zielgruppe");
  }
  if (aenderung.schalter) for (const [k, v] of Object.entries(aenderung.schalter)) if (k in SCHALTER_STANDARD) p.schalter[k] = Boolean(v);
  p.bestaetigt = [...new Set(p.bestaetigt)];
  return p;
}

/** Übersetzt das Profil in Argumente für den Live-Tester (CLI). */
export function profilZuArgumenten(profil) {
  const p = profilNormalisieren(profil), a = [];
  if (p.zielgruppe.personas?.length) a.push("--persona", p.zielgruppe.personas.join(","));
  if (p.zielgruppe.geraete?.length === 1) a.push("--geraet", p.zielgruppe.geraete[0]);
  if (p.seiten?.length) a.push("--url", p.seiten.join(","));
  if (p.aufgaben?.length) a.push("--aufgabe", p.aufgaben.join(";"));
  if (p.tokens) a.push("--tokens", p.tokens);
  if (!p.schalter.momente) a.push("--ohne-momente");
  if (!p.schalter.axe) a.push("--ohne-axe");
  return a;
}
