// LeifUI – Seiten der eigenen Website finden: Links der gerenderten Seiten und sitemap.xml.
// Nur für eigene Seiten (lokal oder Host aus leifui.json); fremde Websites werden nie durchsucht (QUELLEN.md).
import { lernbar } from "./ausrichtung-lernen.mjs";
import { seiteNormalisieren, seitenWaehlen } from "./grenzen-regeln.mjs";

/**
 * @param {import("@playwright/test").BrowserContext} kontext
 * @param {string[]} start  Startadressen; sie bleiben immer dabei
 * @returns {Promise<{ gewaehlt: string[], ausgelassen: {url,grund}[], grund?: string }>}
 */
export async function seitenFinden(kontext, start, { hoechstens = 12, zeitMs = 40000, parallel = 3, eigen = lernbar } = {}) {
  for (const s of start) if (!(await eigen(s))) return { gewaehlt: start, ausgelassen: [], grund: `${new URL(s).host} gehört nicht zum Projekt (leifui.json „seiten“)` };
  const ende = Date.now() + zeitMs, gefunden = new Set(start.map((s) => seiteNormalisieren(s, s) || s)), besucht = new Set();
  for (const ursprung of new Set(start.map((s) => new URL(s).origin))) {
    const xml = await kontext.request.get(`${ursprung}/sitemap.xml`, { timeout: 5000 }).then((r) => (r.ok() && /xml/.test(r.headers()["content-type"] || "") ? r.text() : ""), () => "");
    // Die Sitemap nennt oft die Live-Adresse; lokal zählt nur der Pfad.
    for (const [, ort] of [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].slice(0, 500)) { try { const u = new URL(ort), n = seiteNormalisieren(u.pathname + u.search, ursprung); if (n && !/\.xml$/.test(u.pathname)) gefunden.add(n); } catch { /* ungültige Zeile */ } }
  }
  const arbeiten = async (page) => {
    while (Date.now() < ende) {
      const naechste = seitenWaehlen([...gefunden], { hoechstens }).gewaehlt.find((u) => !besucht.has(u));
      if (!naechste) return;
      besucht.add(naechste);
      try {
        await page.goto(naechste, { waitUntil: "load", timeout: 15000 });
        await page.waitForTimeout(300);
        for (const h of await page.evaluate(() => [...document.querySelectorAll("a[href]")].map((a) => a.href).slice(0, 400))) { const n = seiteNormalisieren(h, naechste); if (n) gefunden.add(n); }
      } catch { /* Seite lädt nicht: die eigentliche Prüfung meldet es */ }
    }
  };
  // Runden statt Dauerläufer: Wer gerade nichts findet, wartet auf neue Links der anderen.
  const seiten = await Promise.all(Array.from({ length: parallel }, () => kontext.newPage()));
  try { for (let vorher = -1; vorher !== besucht.size && Date.now() < ende;) { vorher = besucht.size; await Promise.all(seiten.map(arbeiten)); } } finally { await Promise.all(seiten.map((p) => p.close().catch(() => {}))); }
  return seitenWaehlen([...gefunden], { hoechstens });
}
