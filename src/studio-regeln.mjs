// LeifUI Studio v2 – reine Logik (ohne Netz und Dateisystem) für Design-Studio-Regeln, lokalen Proxy und Android-Steuerung.

export const GERAET_PRESETS = [
  { id: "handy-s", name: "Handy S", b: 320, h: 568 },
  { id: "handy", name: "Handy", b: 390, h: 844 },
  { id: "handy-l", name: "Handy L", b: 430, h: 932 },
  { id: "tablet", name: "Tablet", b: 768, h: 1024 },
  { id: "desktop", name: "Desktop", b: 1280, h: 800 },
];

const UMLAUTE = { ä: "ae", ö: "oe", ü: "ue", ß: "ss" };
const EIGENSCHAFT_OK = /^(?:--[a-z0-9_-]+|[a-z-]+)$/i;
const KEY_CODES = { BACK: 4, HOME: 3, APP_SWITCH: 187, ENTER: 66, DEL: 67, DPAD_UP: 19, DPAD_DOWN: 20 };

export const STUDIO_FORMEN = Object.freeze([
  { key: "eckig", titel: "Eckig", rundung: "0", schnitt: "" },
  { key: "weich", titel: "Weich", rundung: "12px", schnitt: "" },
  { key: "rund", titel: "Sehr rund", rundung: "28px", schnitt: "" },
  { key: "pille", titel: "Pille", rundung: "999px", schnitt: "" },
  { key: "kreis", titel: "Oval", rundung: "50%", schnitt: "" },
  { key: "blatt", titel: "Blatt", rundung: "28px 4px 28px 4px", schnitt: "" },
  { key: "tropfen", titel: "Tropfen", rundung: "50% 50% 50% 4px", schnitt: "" },
  { key: "bogen", titel: "Bogen", rundung: "999px 999px 8px 8px", schnitt: "" },
  { key: "sechseck", titel: "Sechseck", rundung: "0", schnitt: "polygon(8% 0, 92% 0, 100% 50%, 92% 100%, 8% 100%, 0 50%)" },
  { key: "schraeg", titel: "Schräg", rundung: "0", schnitt: "polygon(6% 0, 100% 0, 94% 100%, 0 100%)" },
  { key: "kappe", titel: "Gekappt", rundung: "0", schnitt: "polygon(12px 0, calc(100% - 12px) 0, 100% 12px, 100% calc(100% - 12px), calc(100% - 12px) 100%, 12px 100%, 0 calc(100% - 12px), 0 12px)" },
  { key: "ticket", titel: "Fähnchen", rundung: "0", schnitt: "polygon(0 0, 100% 0, calc(100% - 14px) 50%, 100% 100%, 0 100%)" },
]);

export const STUDIO_SCHRIFT_PAARE = Object.freeze([
  { key: "klar", name: "Klar", titel: '"Space Grotesk", "Work Sans", system-ui, sans-serif', text: '"Work Sans", system-ui, sans-serif' },
  { key: "modern", name: "Modern", titel: '"Inter", system-ui, sans-serif', text: '"Inter", system-ui, sans-serif' },
  { key: "buch", name: "Buch", titel: '"EB Garamond", Georgia, serif', text: '"Lora", Georgia, serif' },
  { key: "zeitung", name: "Zeitung", titel: '"Merriweather", Georgia, serif', text: '"Work Sans", system-ui, sans-serif' },
  { key: "retro", name: "Retro", titel: '"Fraunces", Georgia, serif', text: '"Nunito", system-ui, sans-serif' },
  { key: "plakat", name: "Plakat", titel: '"Bebas Neue", Impact, sans-serif', text: '"Montserrat", system-ui, sans-serif' },
  { key: "handschrift", name: "Notiz", titel: '"Caveat", "Segoe Print", cursive', text: '"Nunito", system-ui, sans-serif' },
  { key: "technik", name: "Technik", titel: '"JetBrains Mono", Consolas, monospace', text: '"Work Sans", system-ui, sans-serif' },
]);

const STUDIO_KI_REGEL_ITEM = {
  type: "object",
  additionalProperties: false,
  required: ["selektor", "eigenschaft", "wert"],
  properties: {
    selektor: { type: "string" },
    eigenschaft: { type: "string" },
    wert: { type: "string" },
  },
};

export const STUDIO_KI_AENDERN_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["satz", "regeln"],
  properties: {
    satz: { type: "string" },
    regeln: { type: "array", items: STUDIO_KI_REGEL_ITEM },
  },
};

export const STUDIO_KI_VARIANTEN_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["varianten"],
  properties: {
    varianten: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["titel", "beschreibung", "regeln"],
        properties: {
          titel: { type: "string" },
          beschreibung: { type: "string" },
          regeln: { type: "array", items: STUDIO_KI_REGEL_ITEM },
        },
      },
    },
  },
};

/** Normiert einen Entwurfsnamen auf einen sicheren Slug (a-z, 0-9, -, max 40 Zeichen). */
export function entwurfName(text) {
  return String(text || "")
    .trim()
    .toLowerCase()
    .replace(/[äöüß]/g, (c) => UMLAUTE[c])
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40)
    .replace(/-$/g, "");
}

/** Parst top-level CSS-Blöcke (ohne verschachtelte @media) in { selektor, eigenschaft, wert }[]. */
export function regelnLesen(css) {
  const bereinigt = String(css || "").replace(/\/\*[\s\S]*?\*\//g, "");
  const liste = [];
  for (const m of bereinigt.matchAll(/([^{}@]+?)\{([^{}]*)\}/g)) {
    const selektor = m[1].trim().replace(/\s+/g, " ");
    if (!selektor) continue;
    for (const teil of m[2].split(";")) {
      const idx = teil.indexOf(":");
      if (idx <= 0) continue;
      const eigenschaft = teil.slice(0, idx).trim();
      const wert = teil.slice(idx + 1).trim();
      if (EIGENSCHAFT_OK.test(eigenschaft) && wert !== "") liste.push({ selektor, eigenschaft, wert });
    }
  }
  return liste;
}

const regEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Setzt, aktualisiert oder löscht eine CSS-Regel innerhalb eines Selektor-Blocks. */
export function regelSetzen(css, { selektor, eigenschaft, wert }) {
  const sel = String(selektor || "").trim().replace(/\s+/g, " ");
  const eig = String(eigenschaft || "").trim();
  if (!sel || /[{}]/.test(sel)) throw new Error("Ungültiger CSS-Selektor.");
  if (!EIGENSCHAFT_OK.test(eig)) throw new Error(`Ungültige CSS-Eigenschaft „${eig}“.`);
  const loeschen = wert === "" || wert == null;
  const neuWert = loeschen ? "" : String(wert).replace(/[{}]/g, "").trim();
  const quell = String(css || "");

  let gefunden = false;
  const bloecke = quell.replace(/([^{}@]+?)\{([^{}]*)\}/g, (voll, kopf, body) => {
    if (gefunden || kopf.trim().replace(/\s+/g, " ") !== sel) return voll;
    gefunden = true;
    const zeilen = body.split(";").map((z) => z.trim()).filter(Boolean);
    const propRe = new RegExp(`^${regEsc(eig)}\\s*:`);
    let ersetzt = false;
    const neuZeilen = [];
    for (const z of zeilen) {
      if (propRe.test(z)) {
        ersetzt = true;
        if (!loeschen) neuZeilen.push(`${eig}: ${neuWert}`);
      } else {
        neuZeilen.push(z);
      }
    }
    if (!ersetzt && !loeschen) neuZeilen.push(`${eig}: ${neuWert}`);
    if (!neuZeilen.length) return "";
    return `${sel} {\n  ${neuZeilen.join(";\n  ")};\n}`;
  });

  if (gefunden) return bloecke.replace(/\n{3,}/g, "\n\n").trim() + (bloecke.trim() ? "\n" : "");
  if (loeschen) return quell;
  const anh = `${sel} {\n  ${eig}: ${neuWert};\n}\n`;
  return (quell.trim() ? quell.trimEnd() + "\n\n" : "") + anh;
}

/** Wendet Custom-Property-Änderungen (--*) auf bestehenden CSS-Quelltext an. */
export function tokensAnwenden(cssText, aenderungen = []) {
  let css = String(cssText || "");
  const geaendert = [];
  const offen = [];
  for (const a of aenderungen || []) {
    const eig = String(a?.eigenschaft || "").trim();
    const neu = String(a?.wert || "").trim();
    if (!eig.startsWith("--") || !EIGENSCHAFT_OK.test(eig) || !neu) continue;
    const re = new RegExp(`(^|[{;\\s])(${regEsc(eig)}\\s*:\\s*)([^;{}]+)(;)`);
    const m = re.exec(css);
    if (!m) {
      offen.push({ eigenschaft: eig, wert: neu });
      continue;
    }
    const alt = m[3].trim();
    if (alt !== neu) {
      css = css.slice(0, m.index) + m[1] + m[2] + neu + m[4] + css.slice(m.index + m[0].length);
      geaendert.push({ eigenschaft: eig, alt, neu });
    }
  }
  return { css, geaendert, offen };
}

/** Prüft, dass Studio-Proxy ausschließlich lokale HTTP-Adressen (127.0.0.1 / localhost) akzeptiert. */
export function proxyZielPruefen(zielUrl) {
  let u;
  try { u = new URL(String(zielUrl || "").trim()); } catch {
    throw new Error("Studio-Proxy erlaubt nur lokale Adressen (127.0.0.1 oder localhost).");
  }
  if (u.protocol === "https:" && ["127.0.0.1", "localhost"].includes(u.hostname)) {
    throw new Error("Das Studio zeigt lokale Apps nur über http:// an. Den Entwicklungsserver ohne HTTPS starten.");
  }
  if (u.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(u.hostname)) {
    throw new Error("Studio-Proxy erlaubt nur lokale Adressen (127.0.0.1 oder localhost).");
  }
  return { origin: u.origin, pfad: `${u.pathname}${u.search}${u.hash}`, voll: u.href };
}

// Cookies von LeifUI selbst; „t“ und „app“ stammen von älteren Fassungen, die noch auf demselben Rechner laufen können.
const LEIFUI_COOKIE = /^[\s=]*leifui_(t|app|vorschau_\d+)\s*=/i;

/**
 * Berechtigungen, die der Vorschau-Rahmen an die App weitergibt. Die Vorschau hat eine eigene Herkunft: Ohne diese Liste
 * gingen Zwischenablage, Standort, Kamera, Vollbild usw. in der Vorschau nicht. „focus-…“: sonst verhindert die Sandbox
 * Autofokus (Anmeldefelder).
 */
export const VORSCHAU_RECHTE = ["accelerometer", "autoplay", "bluetooth", "camera", "clipboard-read", "clipboard-write", "display-capture", "encrypted-media", "focus-without-user-activation", "fullscreen", "gamepad", "geolocation", "gyroscope", "hid", "idle-detection", "local-fonts", "magnetometer", "microphone", "midi", "payment", "picture-in-picture", "publickey-credentials-create", "publickey-credentials-get", "screen-wake-lock", "serial", "usb", "web-share", "xr-spatial-tracking"].join("; ");

/**
 * Kopfzeilen für die App hinter dem Studio-Proxy: LeifUI-Cookies bleiben hier, Origin und Referer sehen aus,
 * als käme die Anfrage direkt von der App (sonst lehnen Frameworks Formulare als fremde Herkunft ab).
 */
export function proxyAnfrageKopf(kopf, ziel) {
  const neu = { ...kopf, host: ziel.host };
  delete neu["accept-encoding"];
  delete neu["x-leifui-token"];
  const cookie = String(neu.cookie || "").split(";").map((c) => c.trim()).filter((c) => c && !LEIFUI_COOKIE.test(c)).join("; ");
  if (cookie) neu.cookie = cookie;
  else delete neu.cookie;
  const selbst = `http://${kopf.host}`;
  if (neu.origin === selbst) neu.origin = ziel.origin;
  if (neu.referer?.startsWith(`${selbst}/`)) neu.referer = ziel.origin + neu.referer.slice(selbst.length);
  return neu;
}

/** Antwort der App: Weiterleitungen auf sich selbst bleiben im Proxy, Cookies gelten für die LeifUI-Adresse. */
export function proxyAntwortKopf(kopf, ziel, cookie = "") {
  const neu = { ...kopf };
  // „Clear-Site-Data: cookies“ (Abmelden) löschte auch LeifUIs Sitzung: stattdessen laufen genau die Cookies der App ab.
  const leeren = String(neu["clear-site-data"] || "");
  if (/"(cookies|executionContexts|\*)"/.test(leeren)) {
    const rest = ['"cache"', '"storage"'].filter((x) => leeren.includes(x) || leeren.includes('"*"'));
    if (rest.length) neu["clear-site-data"] = rest.join(", ");
    else delete neu["clear-site-data"];
    if (/"(cookies|\*)"/.test(leeren)) {
      const namen = String(cookie).split(";").map((c) => c.split("=")[0].trim()).filter((n) => n && !LEIFUI_COOKIE.test(`${n}=`));
      neu["set-cookie"] = [...namen.map((n) => `${n}=; Max-Age=0; Path=/${/^__(Host|Secure)-/.test(n) ? "; Secure" : ""}`), ...[].concat(neu["set-cookie"] || [])];
    }
  }
  for (const k of ["location", "hx-redirect", "x-inertia-location"]) { // auch htmx und Inertia leiten per Kopfzeile um
    if (!/^http:\/\//i.test(neu[k] || "") || !URL.canParse(neu[k])) continue;
    const z = new URL(neu[k]);
    if (["127.0.0.1", "localhost", "[::1]", "0.0.0.0"].includes(z.hostname) && (z.port || "80") === (ziel.port || "80")) neu[k] = `${z.pathname.replace(/^\/{2,}/, "/")}${z.search}${z.hash}`; // „//“ wäre eine fremde Seite
  }
  // Die App darf den Zugang zur Vorschau nicht überschreiben.
  if (neu["set-cookie"]) neu["set-cookie"] = [].concat(neu["set-cookie"]).filter((c) => !LEIFUI_COOKIE.test(c)).map((c) => c.replace(/;\s*domain=[^;]*/gi, ""));
  return neu;
}

/**
 * Absolute Adressen der App selbst werden relativ (Laravel, WordPress u. a. schreiben Rechner und Port in jeden Link),
 * sonst verlässt die Vorschau beim ersten Klick den Proxy. Nur Adress-Attribute und url(), nie Programmtext.
 */
export function appAdressenRelativ(html, ziel) {
  const port = ziel.port || "80";
  // Browser überlesen Tab und Umbruch in Adressen und lösen &#47; auf: „/&#47;x“ wäre wie „//x“ eine fremde Seite.
  const adresse = new RegExp(`((?:\\s(?:href|src|action|formaction|poster|data|hx-(?:get|post|put|patch|delete))\\s*=|url\\(|;\\s*url=)\\s*["']?)http://(?:127\\.0\\.0\\.1|localhost|\\[::1\\]|0\\.0\\.0\\.0)(?::${port})${port === "80" ? "?" : ""}(?![/\\\\][/\\\\&\\t\\r\\n]|[\\t\\r\\n])(?=([/?#"'\\s>)]))`, "gi");
  const ersetzen = (_, vor, danach) => (danach === "/" ? vor : `${vor}/`);
  return String(html).split(/(<script\b[^>]*>[\s\S]*?<\/script>)/i)
    .map((teil) => (/^<script\b/i.test(teil) ? teil.replace(/^<script\b[^>]*>/i, (tag) => tag.replace(adresse, ersetzen)) : teil.replace(adresse, ersetzen)))
    .join("");
}

/** Fügt optional localStorage-Speicherwerte, Init-Skript und Studio-Bridge sauber in HTML ein. */
export function htmlMitStudioBridge(html, { bridgeUrl, initSkriptUrl = null, speicher = null } = {}) {
  const schnipsel = [];
  if (speicher && typeof speicher === "object" && Object.keys(speicher).length) {
    // Reines ASCII: der Proxy setzt den Block byteweise in Seiten jedes Zeichensatzes ein.
    const sicherJson = JSON.stringify(speicher).replace(/<\/script/gi, "<\\/script").replace(/[^\x00-\x7f]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
    schnipsel.push(`<script>(function(){try{var s=${sicherJson};for(var k in s)localStorage.setItem(k,String(s[k]));}catch(e){}})();</script>`);
  }
  if (initSkriptUrl) schnipsel.push(`<script src="${String(initSkriptUrl).replace(/"/g, "&quot;")}"></script>`);
  schnipsel.push(`<script src="${String(bridgeUrl || "/studio-bridge.js").replace(/"/g, "&quot;")}"></script>`);
  const block = schnipsel.join("\n");
  // Wie die CSP-Kopfzeile: auch ein <meta>-CSP würde in der Vorschau die Live-Entwürfe blockieren.
  const roh = String(html || "").replace(/<meta\b[^>]*http-equiv\s*=\s*["']?content-security-policy["']?[^>]*>/gi, "");
  if (/<head\b[^>]*>/i.test(roh)) return roh.replace(/<head\b[^>]*>/i, (m) => `${m}\n${block}`);
  if (/<\/head>/i.test(roh)) return roh.replace(/<\/head>/i, `${block}\n</head>`);
  // Seiten ohne <head> (z. B. minifiziert): nie vor den Doctype, sonst rendert der Browser im Quirks-Modus.
  for (const anker of [/<html\b[^>]*>/i, /<!doctype[^>]*>/i]) if (anker.test(roh)) return roh.replace(anker, (m) => `${m}\n${block}`);
  return `${block}\n${roh}`;
}

/** Text so einpacken, dass die Shell auf dem Gerät ihn wörtlich nimmt. */
export const shellText = (t) => `'${String(t).replaceAll("'", "'\\''")}'`;

/**
 * Befehl für die Geräte-Shell, der den Text eintippt. „input text“ kann keine Umlaute: ä ö ü entstehen über
 * die Tottaste Alt+U, ß über Alt+S (Android 13+). Bei Großbuchstaben entsteht „¨Ä“: das Trema wird danach
 * gelöscht (Android 16, natives Feld und WebView geprüft). „%“ wird einzeln getippt, weil „input text“ sonst
 * „%s“ zum Leerzeichen macht.
 */
export function androidTextBefehl(text) {
  const gross = { Ä: "A", Ö: "O", Ü: "U" }, klein = { ä: "a", ö: "o", ü: "u" }, trema = "input keycombination 57 49";
  return String(text).split(/([äöüÄÖÜß%])/).filter(Boolean).flatMap((s) =>
    s === "ß" ? ["input keycombination 57 47"]
      : klein[s] ? [trema, `input text ${klein[s]}`]
        : gross[s] ? [trema, `input text ${gross[s]}`, "input keyevent 21", "input keyevent 67", "input keyevent 22"]
          : [`input text ${shellText(s)}`]).join(" && ");
}

/** Pakete mit Startsymbol aus „cmd package query-activities --brief“. */
export const startbarePakete = (text) => [...new Set([...String(text).matchAll(/^\s*([A-Za-z]\w*(?:\.\w+)+)\//gm)].map((m) => m[1]))].sort();

/** Validiert interaktive Android-Emulator-Eingaben (Tap, Swipe, Key-Whitelist, Text wörtlich eingepackt). */
export function androidAktionPruefen(eingabe = {}) {
  const art = String(eingabe?.art || "").trim().toLowerCase();
  const prozent = (v, feld) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0 || n > 100) throw new Error(`Ungültige Koordinate ${feld} (0–100).`);
    return n;
  };
  // Bildgröße vom Live-Bild: stimmt auch gedreht und bei geänderter Auflösung (besser als „wm size“).
  const bild = (() => {
    const b = Number(eingabe.breite), h = Number(eingabe.hoehe);
    return [b, h].every((n) => Number.isInteger(n) && n >= 100 && n <= 10000) ? { groesse: { b, h } } : {};
  })();
  if (art === "tap") return { art: "tap", x: prozent(eingabe.x, "x"), y: prozent(eingabe.y, "y"), ...bild };
  if (art === "swipe") {
    const d = eingabe.dauerMs == null ? 260 : Number(eingabe.dauerMs);
    if (!Number.isFinite(d) || d < 50 || d > 2000) throw new Error("Swipe-Dauer muss zwischen 50 und 2000 ms liegen.");
    return {
      art: "swipe",
      x1: prozent(eingabe.x1, "x1"),
      y1: prozent(eingabe.y1, "y1"),
      x2: prozent(eingabe.x2, "x2"),
      y2: prozent(eingabe.y2, "y2"),
      dauerMs: Math.round(d),
      ...bild,
    };
  }
  if (art === "key") {
    const k = String(eingabe.taste || "").trim().toUpperCase();
    if (!(k in KEY_CODES)) throw new Error(`Taste „${eingabe.taste}“ nicht erlaubt.`);
    return { art: "key", taste: k, keycode: KEY_CODES[k] };
  }
  if (art === "text") {
    const t = String(eingabe.text || "");
    if (!t || t.length > 120 || /[^\x20-\x7eäöüÄÖÜß]/.test(t)) {
      throw new Error("Text ist leer, länger als 120 Zeichen oder enthält Zeichen, die adb nicht tippen kann (z. B. Zeilenumbruch, Emoji).");
    }
    return { art: "text", befehl: androidTextBefehl(t) };
  }
  throw new Error(`Unbekannte Android-Aktion „${art}“.`);
}

/** Wendet eine Liste von CSS-Regeln sicher über `regelSetzen` auf einen Entwurf an. */
export function regelnAnwenden(css = "", regeln = []) {
  let aktuell = String(css || "");
  let gesetzt = 0;
  for (const r of regeln || []) {
    if (!r || typeof r !== "object") continue;
    try {
      const neu = regelSetzen(aktuell, { selektor: r.selektor, eigenschaft: r.eigenschaft, wert: r.wert });
      if (neu !== aktuell) { aktuell = neu; gesetzt++; }
    } catch {}
  }
  return { css: aktuell, gesetzt };
}

/** Prüft bis zu `max` Referenzbilder (Data-URI PNG/JPEG/WebP, max 6 MB) für KI-Anfragen. */
export function kiBilderPruefen(bilder = [], max = 4) {
  if (!Array.isArray(bilder) || !bilder.length) return [];
  const aus = [];
  for (const b of bilder.slice(0, max)) {
    const roh = typeof b === "string" ? b : b?.daten;
    if (typeof roh !== "string") throw new Error("Ungültiges Bildformat.");
    const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(roh.trim());
    if (!m) throw new Error("Nur PNG-, JPEG- oder WebP-Bilder als Data-URI erlaubt.");
    if (m[2].length > 8_000_000) throw new Error("Referenzbild ist zu groß (> 6 MB).");
    aus.push({ media_type: m[1].toLowerCase(), data: m[2] });
  }
  return aus;
}

/** Erzeugt System- und Nutzernachricht für Studio-KI-Änderungen oder 10 Varianten. */
export function studioKiAuftrag({ frage, art = "aendern", anzahl = 10, entwurfCss = "", tokens = [], ziel = null, theme = "", breite = 390, bilderAnzahl = 0, raster = "" } = {}) {
  const n = Math.max(2, Math.min(12, Number(anzahl) || 10));
  const system = art === "varianten"
    ? `Du gestaltest eine Web-App um. Liefere genau ${n} deutlich verschiedene CSS-Varianten im JSON-Schema (keine Werkzeuge, keine Rückfragen). Jede Variante hat Titel, knappe Beschreibung und gezielte CSS-Regeln.`
    : "Du gestaltest eine Web-App um. Liefere gezielte CSS-Regeln im JSON-Schema und einen knappen deutschen Satz zur Änderung (keine Werkzeuge, keine Rückfragen). Kontrast und Tippgrößen (>= 44 px) wahren.";

  const tokListe = (tokens || []).slice(0, 28).map((t) => `${t.name}: ${t.wert}`).join("; ");
  const teilen = [
    `Wunsch: ${String(frage || "").trim()}`,
    `Aktuelle Breite: ${breite} px${theme ? ` · Theme: ${theme}` : ""}`,
  ];
  if (ziel?.art === "element" && ziel.selektor) {
    teilen.push(`Gewähltes Element: ${ziel.selektor}${ziel.text ? ` („${String(ziel.text).slice(0, 60)}“)` : ""}`);
  } else if (ziel?.art === "bereich" && ziel.selektoren?.length) {
    teilen.push(`Aufgezogener Bereich (${ziel.b}×${ziel.h} px), betroffene Selektoren: ${ziel.selektoren.join(", ")}`);
  }
  if (raster) teilen.push(`Ausrichtung und Raster:\n${raster}`);
  if (tokListe) teilen.push(`Vorhandene CSS-Variablen: ${tokListe}`);
  if (String(entwurfCss || "").trim()) teilen.push(`Bisheriges Entwurfs-CSS:\n${String(entwurfCss).trim().slice(-2500)}`);
  if (bilderAnzahl > 0) teilen.push(`Es hängen ${bilderAnzahl} Referenzbild(er) an: Stil, Farben und Hierarchie daraus aufgreifen.`);
  return { system, prompt: teilen.join("\n\n") };
}
