// Texte der geprüften Seite sind fremde Daten. Hier werden sie für Bericht (Markdown/HTML), Konsole und KI entschärft.
// Reine Logik, ohne Browser und Dateizugriff.

/** Steuer- und unsichtbare Richtungszeichen weg, alles in eine Zeile, höchstens `max` Zeichen. */
export function einzeilig(text, max = 400) {
  const t = String(text).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ").replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, "");
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

/** Für Markdown: kein HTML, keine Links, Bilder, Tabellen oder Hervorhebungen aus fremdem Text. */
export const mdText = (text) => einzeilig(text, 1000).replace(/[\\`*_[\]|~]/g, "\\$&").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Kopie, in der `fn` auf jeden Text angewendet ist; Felder in `ausser` (eigene Kennungen, Dateinamen) bleiben. */
export function texteWandeln(wert, fn, ausser = []) {
  if (typeof wert === "string") return fn(wert);
  if (Array.isArray(wert)) return wert.map((x) => texteWandeln(x, fn, ausser));
  if (wert && Object.getPrototypeOf(wert) === Object.prototype) return Object.fromEntries(Object.entries(wert).map(([k, v]) => [k, ausser.includes(k) ? v : texteWandeln(v, fn, ausser)]));
  return wert;
}
