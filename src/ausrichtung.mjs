#!/usr/bin/env node
// LeifUI Ausrichtung: Mitten, Kanten, Abstände und Raster messen, Hilfslinien zeichnen, Korrekturen ausprobieren, mitlernen.
//   leifui ausrichtung --url <adresse> | --sitzung  [--geraet handy|desktop] [--ohne-lernen] [--json] [--ausgabe ordner]
//   leifui ausrichtung --gelernt                      was LeifUI in diesem Projekt gelernt hat
//   leifui ausrichtung --passt <kennung>              diese Abweichung ist Absicht, künftig still
//   leifui ausrichtung --stimmt <kennung> | --vergessen <kennung>
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { berichtBasis } from "./orte.mjs";
import { browserSitzung, sitzungsProfil } from "./browser-sitzung.mjs";
import { ausrichtungMessen, hilfslinienZeichnen } from "./ausrichtung-messen.mjs";
import { ausrichtungPruefen, ausrichtungMd, buendeln, cssText, linienWaehlen, probeFolge } from "./ausrichtung-regeln.mjs";
import { gelerntMd, lernZeile } from "./ausrichtung-lernen-regeln.mjs";
import { lernen, lernbar, seitenName, standLaden, urteilSpeichern } from "./ausrichtung-lernen.mjs";

/**
 * Probiert Korrekturen direkt auf der geöffneten Seite und behält nur, was wirkt: Der Befund muss verschwinden
 * und kein neuer entstehen. Die Seite ist danach unverändert. Setzt b.geprueft (Korrektur oder null).
 */
export async function korrekturenProben(page, ergebnis, { stand = null, hoechstens = 14 } = {}) {
  const pruefe = async () => ausrichtungPruefen(await page.evaluate(ausrichtungMessen), { stand, seite: ergebnis.seite });
  const setzen = (css) => page.evaluate((t) => { document.getElementById("__leifui_probe__")?.remove(); if (!t) return; const s = document.createElement("style"); s.id = "__leifui_probe__"; s.textContent = t; document.head.append(s); }, css);
  const vorher = new Set(ergebnis.offen.map((b) => b.id)), gut = [];
  try {
    for (const b of buendeln(ergebnis.befunde).slice(0, hoechstens)) {
      const ziel = ergebnis.befunde.find((x) => x.id === b.id);
      ziel.geprueft = null;
      for (const k of probeFolge(b.korrektur)) {
        await setzen(cssText([k]));
        const n = await pruefe();
        if (!n.offen.some((x) => x.id === b.id) && n.inOrdnung.some((x) => x.id === b.id) && !n.offen.some((x) => !vorher.has(x.id))) { ziel.geprueft = k; gut.push(k); break; }
      }
    }
  } finally { await setzen(""); }
  return gut;
}

/** Misst die geöffnete Seite, probt Korrekturen, zeichnet Hilfslinien ins Bild und lernt mit. */
export async function ausrichtungErfassen(page, { url = page.url(), mitlernen = true, proben = true, bild = true } = {}) {
  const stand = await standLaden(), seite = seitenName(url);
  let messung = await page.evaluate(ausrichtungMessen);
  // Startbild oder Ladeschleier: kurz warten, bis die Seite darunter frei ist.
  for (let i = 0; i < 6 && messung.verdeckt > 0.5 && !messung.modal; i++) { await page.waitForTimeout(700); messung = await page.evaluate(ausrichtungMessen); }
  const ergebnis = ausrichtungPruefen(messung, { stand, seite });
  const korrekturen = proben ? await korrekturenProben(page, ergebnis, { stand }) : [];
  let png = null;
  if (bild) {
    await page.evaluate(hilfslinienZeichnen, { linien: linienWaehlen(ergebnis), befunde: buendeln(ergebnis.befunde).flatMap((b, i) => b.boxen.map((box) => ({ nr: i + 1, box }))) });
    png = await page.screenshot({ fullPage: true }).catch(() => page.screenshot());
    await page.evaluate(hilfslinienZeichnen, {});
  }
  const gelernt = mitlernen ? await lernen(ergebnis, messung) : null;
  return { messung, ergebnis, korrekturen, png, gelernt };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, std = null) => { const i = process.argv.indexOf(`--${n}`); return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : std; };
  const hat = (n) => process.argv.includes(`--${n}`);
  const ende = (t, code = 2) => { console.error(t); process.exit(code); };
  if (hat("gelernt")) { console.log(gelerntMd(await standLaden())); process.exit(0); }
  for (const u of ["passt", "stimmt", "vergessen"]) if (hat(u)) {
    try { const s = await urteilSpeichern(arg(u, ""), u); console.log(`Gemerkt: ${arg(u)} → ${u}. ${Object.keys(s.stellen).length} Stellen bekannt.`); process.exit(0); } catch (e) { ende(e.message); }
  }
  const profil = hat("sitzung") ? await sitzungsProfil() : null, url = profil?.url || arg("url");
  if (hat("sitzung") && !profil) ende("Kein „sitzung“ in leifui.json.");
  if (!url || !/^(https?|file):\/\//i.test(url)) ende("Aufruf: leifui ausrichtung --url <http(s)://… | file://…> | --sitzung  [--geraet handy|desktop]");
  const geraet = arg("geraet", "handy"); if (!["handy", "desktop"].includes(geraet)) ende(`Unbekanntes Gerät „${geraet}“ (handy, desktop).`);
  const { page, schliessen } = await browserSitzung({ ...(profil || {}), url, geraet, auth: arg("auth") || profil?.auth });
  let code = 0;
  try {
    const eigen = await lernbar(url), mitlernen = eigen && !hat("ohne-lernen");
    const e = await ausrichtungErfassen(page, { url, mitlernen });
    const ordner = path.resolve(arg("ausgabe", path.join(berichtBasis(), "ausrichtung"))); await mkdir(ordner, { recursive: true });
    if (e.messung.verdeckt > 0.5) console.error(`Hinweis: Ein ${e.messung.modal ? "Dialog" : "Schleier"} liegt über der Seite; geprüft wurde nur, was sichtbar ist.`);
    const md = ausrichtungMd(e.ergebnis, { url, gelernt: e.gelernt ? lernZeile(e.gelernt) : eigen ? "nichts (--ohne-lernen)" : "nichts (fremde Seite; nur eigene Seiten prägen die Hausmaße)" });
    await writeFile(path.join(ordner, `ausrichtung-${geraet}.md`), md);
    await writeFile(path.join(ordner, `ausrichtung-${geraet}.json`), JSON.stringify({ ...e.ergebnis, offen: undefined, inOrdnung: e.ergebnis.inOrdnung.length }, null, 2));
    if (e.png) await writeFile(path.join(ordner, `ausrichtung-${geraet}.png`), e.png);
    await writeFile(path.join(ordner, `ausrichtung-${geraet}.css`), `/* Von LeifUI ausprobiert: jede Regel behebt ihren Befund, ohne neue zu erzeugen. */\n${cssText(e.korrekturen)}\n`);
    console.log(hat("json") ? JSON.stringify({ seite: e.ergebnis.seite, geraet, befunde: buendeln(e.ergebnis.befunde).map(({ boxen, linie, ...b }) => b), verworfen: e.ergebnis.verworfen, still: e.ergebnis.still.length, inOrdnung: e.ergebnis.inOrdnung.length, gelernt: e.gelernt && { behoben: e.gelernt.behoben, neu: e.gelernt.neu }, ordner }, null, 2) : `${md}\n\nBild, CSS und Bericht: ${ordner}`);
  } catch (x) { console.error(x.message); code = 1; } finally { await Promise.race([schliessen(), new Promise((r) => setTimeout(r, 4000))]); }
  process.exit(code);
}
