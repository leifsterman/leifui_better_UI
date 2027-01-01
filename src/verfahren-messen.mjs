// LeifUI Verfahren – Browserteil: Merkmale eines Entwurfs für die Eigenart und kleine PNG-Vorschaubilder.
import { ANSICHT, browserHolen, quelleOeffnen } from "./atelier-ki.mjs";
import { oklab } from "./kontrast-regeln.mjs";

export const RASTER = { spalten: 8, zeilen: 12, feld: 10 };

/** Läuft im Browser: Schrift und Form aus den berechneten Stilen der sichtbaren Elemente. */
function stilLesen() {
  const da = [...document.querySelectorAll("body *")].filter((e) => { if (e.closest("svg") || !e.checkVisibility()) return false; const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4; });
  const familie = (s) => s.fontFamily.split(",")[0].replace(/["']/g, "").trim().toLowerCase(), mitte = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)] || 0;
  const texte = da.filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1)).map((e) => { const s = getComputedStyle(e); return { gr: parseFloat(s.fontSize), fam: familie(s), staerke: Number(s.fontWeight) || 400, z: e.innerText.trim().length }; });
  const groesste = texte.reduce((a, b) => (b.gr > (a?.gr || 0) ? b : a), null), zahl = new Map();
  for (const t of texte) zahl.set(t.fam, (zahl.get(t.fam) || 0) + t.z);
  // Flächen: alles, was sich durch Grund, Rand oder Schatten vom Rest abhebt.
  const flaechen = da.map((e) => getComputedStyle(e)).filter((s) => s.boxShadow !== "none" || parseFloat(s.borderTopWidth) > 0 || !/rgba\(.*,\s*0\)|transparent/.test(s.backgroundColor));
  return {
    schrift: { titel: groesste?.fam || "", text: [...zahl].sort((a, b) => b[1] - a[1])[0]?.[0] || "", sprung: (groesste?.gr || 16) / (mitte(texte.map((t) => t.gr)) || 16), staerke: groesste?.staerke || 400 },
    form: { radius: mitte(flaechen.map((s) => Math.min(32, parseFloat(s.borderTopLeftRadius) || 0))), rand: flaechen.length ? flaechen.filter((s) => parseFloat(s.borderTopWidth) > 0).length / flaechen.length : 0, schatten: flaechen.length ? flaechen.filter((s) => s.boxShadow !== "none").length / flaechen.length : 0 },
  };
}
/** Läuft im Browser: verkleinert ein Bild und liefert Farbproben und die Kantendichte je Feld. */
export async function bildLesen({ daten, spalten, zeilen, feld }) {
  const bild = new Image(); bild.src = daten; await bild.decode();
  const b = spalten * feld, h = zeilen * feld, c = document.createElement("canvas"); c.width = b; c.height = h;
  const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(bild, 0, 0, b, h);
  const d = x.getImageData(0, 0, b, h).data, hell = (i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2], farben = [], raster = Array(spalten * zeilen).fill(0);
  for (let sy = 3; sy < h; sy += 8) for (let sx = 3; sx < b; sx += 6) { const i = (sy * b + sx) * 4; farben.push([d[i], d[i + 1], d[i + 2]]); }
  for (let y = 0; y < h - 1; y++) for (let sx = 0; sx < b - 1; sx++) { const i = (y * b + sx) * 4; raster[Math.floor(y / feld) * spalten + Math.floor(sx / feld)] += Math.abs(hell(i) - hell(i + 4)) + Math.abs(hell(i) - hell(i + b * 4)); }
  return { farben, raster };
}

export const inOklab = (f) => { const { L, a, b } = oklab(f); return [L, a, b]; };
/** Merkmale des ersten Bildschirms: { farben (OKLab), raster, schrift, form }. */
export async function merkmaleMessen({ quelle, seite: s, geraet = "handy" }) {
  const b = await browserHolen(), k = await b.newContext({ ...ANSICHT[geraet === "desktop" ? "desktop" : "handy"], bypassCSP: !quelle.html, reducedMotion: "reduce", locale: "de-DE" });
  try {
    const seite = await k.newPage();
    await quelleOeffnen(k, seite, quelle, s, geraet);
    const stil = await seite.evaluate(stilLesen), bild = await seite.screenshot({ type: "png" }), leer = await k.newPage();
    const { farben, raster } = await leer.evaluate(bildLesen, { daten: `data:image/png;base64,${bild.toString("base64")}`, ...RASTER });
    return { farben: farben.map(inOklab), raster, ...stil };
  } finally { await k.close().catch(() => {}); }
}

/** Kleines PNG des ersten Bildschirms: { png (base64), breite, hoehe }. */
export async function vorschauBild({ quelle, seite: s, geraet = "handy" }) {
  const b = await browserHolen(), a = ANSICHT[geraet === "desktop" ? "desktop" : "handy"];
  for (const faktor of geraet === "desktop" ? [0.5, 0.35] : [0.8, 0.5]) {
    const k = await b.newContext({ ...a, deviceScaleFactor: faktor, bypassCSP: !quelle.html, reducedMotion: "reduce", locale: "de-DE" });
    try {
      const seite = await k.newPage();
      await quelleOeffnen(k, seite, quelle, s, geraet);
      const png = await seite.screenshot({ type: "png" });
      // Drei Bilder zusammen dürfen im Claude-Mod höchstens 2 MiB haben.
      if (png.length < 450000 || faktor < 0.5 || (geraet !== "desktop" && faktor === 0.5)) return { png: png.toString("base64"), breite: a.viewport.width, hoehe: a.viewport.height };
    } finally { await k.close().catch(() => {}); }
  }
}
