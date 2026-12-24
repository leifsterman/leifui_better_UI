// LeifUI Windows-Prüfung – reine Logik ohne Systemaufrufe: UI-Automation-Dump in dasselbe Messformat umwandeln.
import { kontrastSchaetzen } from "./android-regeln.mjs";

/** Ohne lesbaren Inhalt (nur die Menüleiste, z. B. Zeichenfläche oder Spiel) gibt es kein Ergebnis. */
export const windowsBewertbar = (m) => m.ziele.some((z) => !z.system) || m.schriften.length > m.ziele.length;
/** Außer der Menüleiste keine Bedienelemente: Texte sind messbar, Zielgrößen und Beschriftungen nicht. */
export const windowsOhneEigeneZiele = (m) => !m.ziele.some((z) => !z.system);

export const INTERAKTIVE_TYPEN = ["Button", "Edit", "ComboBox", "CheckBox", "RadioButton", "TabItem", "MenuItem", "Hyperlink", "ListItem", "Slider", "SplitButton"];
const FELD_TYPEN = new Set(["Edit", "ComboBox"]);

/** Wandelt einen Windows-UI-Automation-Dump + optionales PNG in das Standard-Messformat für bewerten() um. */
export function windowsMessung({ fenster, elemente = [], dichte = 96, bild = null } = {}) {
  const f = fenster || { x: 0, y: 0, w: 1280, h: 800, titel: "Windows-App", prozess: "app" };
  const faktor = (Number(dichte) || 96) / 96;
  const vw = Math.max(1, Math.round((Number(f.w) || 1280) / faktor));
  const vh = Math.max(1, Math.round((Number(f.h) || 800) / faktor));

  const ziele = [], schriften = [], texte = [], kontraste = [];
  const ortVon = (y, h) => (y + h / 2 < vh * 0.14 ? "kopf" : y + h / 2 > vh * 0.85 ? "fuss" : "bildschirm");

  for (const el of elemente || []) {
    if (el.offscreen || el.enabled === false) continue;
    const rawW = Number(el.w) || 0, rawH = Number(el.h) || 0;
    if (rawW <= 1 || rawH <= 1) continue;
    const x = Math.round(((Number(el.x) || 0) - (Number(f.x) || 0)) / faktor);
    const y = Math.round(((Number(el.y) || 0) - (Number(f.y) || 0)) / faktor);
    const w = Math.round(rawW / faktor), h = Math.round(rawH / faktor);
    if (x + w <= 0 || y + h <= 0 || x >= vw || y >= vh) continue;

    const typ = String(el.controlType || "").replace(/^ControlType\./, "");
    const rawName = String(el.name || "").trim();
    const rawWert = String(el.value || "").trim();
    const text = (rawName || rawWert).replace(/\s+/g, " ").slice(0, 60);
    if (text) {
      texte.push(text);
      schriften.push({ px: Number(el.fontSize) || 14, zeichen: text.length });
      // Bei Bedienelementen ist der Name oft nur für Vorleser da (Symbolknöpfe, Farbfelder): Kontrast nur, wenn er sichtbar hineinpasst.
      const beschriftet = !(w < 40 && w <= h * 1.3) && text.length * (Number(el.fontSize) || 14) * 0.45 <= w;
      if (bild && (typ === "Text" || (INTERAKTIVE_TYPEN.includes(typ) && beschriftet))) {
        // Bei Bedienelementen den Rand abziehen, sonst zählt die Rahmenfarbe als Schrift.
        const rand = typ === "Text" || rawH < 12 ? 0 : 3;
        const pxBox = {
          x: Math.max(0, Math.round((Number(el.x) || 0) - (Number(f.x) || 0)) + rand),
          y: Math.max(0, Math.round((Number(el.y) || 0) - (Number(f.y) || 0)) + rand),
          w: Math.round(rawW) - 2 * rand,
          h: Math.round(rawH) - 2 * rand,
        };
        const verhaeltnis = kontrastSchaetzen(bild, pxBox);
        if (verhaeltnis != null) kontraste.push({ text: text.slice(0, 40), verhaeltnis, gross: h >= 28, geschaetzt: true });
      }
    }

    if (INTERAKTIVE_TYPEN.includes(typ)) {
      const selektor = String(el.automationId || "").trim() || typ.toLowerCase();
      ziele.push({
        i: ziele.length,
        selektor,
        tag: typ.toLowerCase(),
        typ: FELD_TYPEN.has(typ) ? "text" : "",
        feld: FELD_TYPEN.has(typ),
        text,
        name: rawName, // Narrator / Screenreader liest UIA Name
        hinweis: [selektor, typ, text, el.helpText || ""].filter(Boolean).join(" ").slice(0, 160),
        ort: ortVon(y, h),
        x, y, w, h,
        sichtbar: true,
        // Menüleisten zeichnet Windows in Systemgröße.
        system: typ === "MenuItem" && el.eltern === "MenuBar",
      });
    }
  }

  return {
    url: `Windows ${f.titel || f.prozess || "App"}`,
    titel: String(f.titel || f.prozess || ""),
    vw,
    vh,
    ladezeitMs: null,
    ueberlauf: 0,
    ziele,
    schriften,
    kontraste,
    woerterOben: texte.join(" ").split(/\s+/).filter(Boolean).length,
    bloecke: Math.max(1, texte.length + ziele.length),
    muster: { navUnten: false, passwortOben: false, suche: ziele.some((z) => /such|search/i.test(`${z.text} ${z.selektor}`)), hilfe: ziele.some((z) => /hilfe|help|\?/i.test(z.text)) },
    hervorhebung: { laut: ziele.slice(0, 1).map((z) => z.text).filter(Boolean), bewegt: 0 },
    text: texte.join("\n"),
  };
}
