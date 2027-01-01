#!/usr/bin/env node
// LeifUI Raum & Knöpfe: Wo darf Platz leer sein, was rückt zusammen, wie groß sind Knöpfe? Je Gerät.
//   leifui raum --url <adresse> | --sitzung  [--geraet handy|tablet|laptop|pc|alle] [--json] [--ausgabe ordner]
//   leifui raum --regeln [--geraet …]        nur die Sollwerte, ohne Seite
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { berichtBasis } from "./orte.mjs";
import { browserSitzung, sitzungsProfil } from "./browser-sitzung.mjs";
import { raumMessen, raumZeichnen } from "./raum-messen.mjs";
import { PROFILE, raumMd, raumPruefen, regelbuchMd } from "./raum-regeln.mjs";

/** Playwright-Kontext je Gerät. */
export function raumKontext(geraet) {
  const p = PROFILE[geraet];
  return { viewport: { width: p.vw, height: p.vh }, ...(p.touch ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) };
}

/**
 * Probiert Korrekturen auf der geöffneten Seite: Behalten wird nur, was den Befund beseitigt und keinen neuen
 * erzeugt. Die Seite ist danach unverändert. Setzt b.geprueft.
 */
export async function raumProben(page, ergebnis, { hoechstens = 12 } = {}) {
  const pruefe = async () => raumPruefen(await page.evaluate(raumMessen), { geraet: ergebnis.geraet });
  const setzen = (css) => page.evaluate((t) => { document.getElementById("__leifui_probe__")?.remove(); if (!t) return; const s = document.createElement("style"); s.id = "__leifui_probe__"; s.textContent = t; document.head.append(s); }, css);
  const zaehle = (e) => { const z = {}; for (const b of e.befunde) z[b.art] = (z[b.art] || 0) + 1; return z; };
  const vorher = zaehle(ergebnis);
  try {
    for (const b of ergebnis.befunde.filter((x) => x.korrektur?.length).slice(0, hoechstens)) {
      await setzen(b.korrektur.map((d) => `${d.selektor} { ${d.eigenschaft}: ${d.wert} !important; }`).join("\n"));
      const nach = zaehle(await pruefe());
      if ((nach[b.art] || 0) < vorher[b.art] && Object.keys(nach).every((a) => nach[a] <= (vorher[a] || 0))) b.geprueft = b.korrektur;
    }
  } finally { await setzen(""); }
  return ergebnis.befunde.filter((b) => b.geprueft).length;
}

/** Misst die geöffnete Seite, probt Korrekturen und markiert die Befunde in einem Bild. */
export async function raumErfassen(page, { geraet, proben = true, bild = true } = {}) {
  const ergebnis = raumPruefen(await page.evaluate(raumMessen), { geraet });
  if (proben) await raumProben(page, ergebnis);
  let png = null;
  if (bild) {
    await page.evaluate(raumZeichnen, { befunde: ergebnis.befunde, erlaubt: ergebnis.loecher.filter((f) => f.erlaubt) });
    // caret: "initial", sonst hinterlässt Playwright style="" an Eingabefeldern.
    png = await page.screenshot({ fullPage: true, caret: "initial" }).catch(() => page.screenshot({ caret: "initial" }));
    await page.evaluate(raumZeichnen, {});
  }
  return { ergebnis, png };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, std = null) => { const i = process.argv.indexOf(`--${n}`); return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : std; };
  const hat = (n) => process.argv.includes(`--${n}`);
  const ende = (t, code = 2) => { console.error(t); process.exit(code); };
  const wahl = arg("geraet", "alle");
  if (wahl !== "alle" && !PROFILE[wahl]) ende(`Unbekanntes Gerät „${wahl}“ (${Object.keys(PROFILE).join(", ")}, alle).`);
  const geraete = wahl === "alle" ? Object.keys(PROFILE) : [wahl];
  if (hat("regeln")) { console.log(geraete.map(regelbuchMd).join("\n\n")); process.exit(0); }
  const sitzung = hat("sitzung") ? await sitzungsProfil() : null, url = sitzung?.url || arg("url");
  if (hat("sitzung") && !sitzung) ende("Kein „sitzung“ in leifui.json.");
  if (!url || !/^(https?|file):\/\//i.test(url)) ende("Aufruf: leifui raum --url <http(s)://… | file://…> | --sitzung  [--geraet handy|tablet|laptop|pc|alle] | --regeln");
  const ordner = path.resolve(arg("ausgabe", path.join(berichtBasis(), "raum"))); await mkdir(ordner, { recursive: true });
  const alle = [], texte = [];
  let code = 0;
  for (const geraet of geraete) {
    let sitz = null;
    try {
      sitz = await browserSitzung({ ...(sitzung || {}), url, kontext: raumKontext(geraet), auth: arg("auth") || sitzung?.auth });
      const { ergebnis, png } = await raumErfassen(sitz.page, { geraet });
      const md = raumMd(ergebnis, { url });
      await writeFile(path.join(ordner, `raum-${geraet}.md`), md);
      await writeFile(path.join(ordner, `raum-${geraet}.json`), JSON.stringify(ergebnis, null, 2));
      if (png) await writeFile(path.join(ordner, `raum-${geraet}.png`), png);
      alle.push(ergebnis); texte.push(md);
    } catch (e) { console.error(`${geraet}: ${e.message}`); code = 1; }
    finally { if (sitz) await Promise.race([sitz.schliessen(), new Promise((r) => setTimeout(r, 4000))]); }
  }
  console.log(hat("json")
    ? JSON.stringify({ geraete: alle.map((e) => ({ geraet: e.geraet, befunde: e.befunde.map(({ box, ...b }) => b), erlaubt: e.erlaubt, raender: e.raender, leerProzent: e.leerProzent })), ordner }, null, 2)
    : `${texte.join("\n\n")}\n\nBilder und Berichte: ${ordner}`);
  process.exit(code);
}
