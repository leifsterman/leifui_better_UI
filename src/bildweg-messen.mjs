// LeifUI Bildweg – Browserteil: Vorlage ausmessen, Bildteile ausschneiden, den gebauten Bildschirm im selben Ausschnitt fotografieren.
import { ANSICHT, browserHolen, quelleOeffnen } from "./atelier-ki.mjs";
import { RASTER, bildLesen, inOklab } from "./verfahren-messen.mjs";

const adresse = (b) => `data:${b.media_type};base64,${b.data}`;
async function imBrowser(fn, daten) {
  const b = await browserHolen(), k = await b.newContext();
  try { return await (await k.newPage()).evaluate(fn, daten); } finally { await k.close().catch(() => {}); }
}

/** Größe, Farbproben, Kantenraster und ungeglättete Bildpunkte: { breite, hoehe, farben, raster, pixel }. */
export async function vorlageMessen(bild) {
  const groesse = await imBrowser(async (src) => {
    const b = new Image(); b.src = src;
    try { await b.decode(); } catch { return null; }
    // Ohne Glätten verkleinert: So bleiben die echten Farben, statt sich an Kanten zu mischen.
    const c = document.createElement("canvas"); c.width = 160; c.height = Math.max(1, Math.min(480, Math.round((160 * b.naturalHeight) / b.naturalWidth)));
    const x = c.getContext("2d", { willReadFrequently: true }); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingEnabled = false; x.drawImage(b, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height).data, pixel = [];
    for (let i = 0; i < d.length; i += 4) pixel.push([d[i], d[i + 1], d[i + 2]]);
    return { breite: b.naturalWidth, hoehe: b.naturalHeight, pixel };
  }, adresse(bild));
  if (!groesse) throw new Error("Das Bild lässt sich nicht lesen.");
  const m = await imBrowser(bildLesen, { daten: adresse(bild), ...RASTER });
  return { ...groesse, farben: m.farben.map(inOklab), raster: m.raster };
}

/** Schneidet Kästen { x, y, b, h } in Bildpunkten aus der Vorlage. */
export async function vorlageSchneiden(bild, kaesten) {
  if (!kaesten.length) return [];
  const aus = await imBrowser(async ({ src, kaesten }) => {
    const b = new Image(); b.src = src; await b.decode();
    return kaesten.map((k) => { const c = document.createElement("canvas"); c.width = k.b; c.height = k.h; const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, k.b, k.h); x.drawImage(b, k.x, k.y, k.b, k.h, 0, 0, k.b, k.h); return c.toDataURL("image/jpeg", 0.92).split(",")[1]; });
  }, { src: adresse(bild), kaesten });
  return aus.map((data) => ({ media_type: "image/jpeg", data }));
}

/** Fotografiert die gebaute Seite im Seitenverhältnis der Vorlage, damit beide denselben Ausschnitt zeigen. */
export async function bauMessen({ quelle, seite: s, geraet = "handy", breite, hoehe }) {
  const a = ANSICHT[geraet === "desktop" ? "desktop" : "handy"], b = await browserHolen();
  const viewport = { width: a.viewport.width, height: Math.max(300, Math.min(2400, Math.round((a.viewport.width * hoehe) / breite))) };
  const k = await b.newContext({ ...a, viewport, bypassCSP: !quelle.html, reducedMotion: "reduce", locale: "de-DE" });
  try {
    const seite = await k.newPage();
    await quelleOeffnen(k, seite, quelle, s, geraet);
    const png = (await seite.screenshot({ type: "png" })).toString("base64"), jpg = (await seite.screenshot({ type: "jpeg", quality: 85 })).toString("base64");
    const m = await (await k.newPage()).evaluate(bildLesen, { daten: `data:image/png;base64,${png}`, ...RASTER });
    return { farben: m.farben.map(inOklab), raster: m.raster, bild: { media_type: "image/jpeg", data: jpg } };
  } finally { await k.close().catch(() => {}); }
}
