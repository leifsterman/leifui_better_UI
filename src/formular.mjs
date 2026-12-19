#!/usr/bin/env node
// LeifUI Formulare: Handytastatur, Autofill, Beschriftung und Verhalten bei Fehlern.
//   leifui formular --url <adresse> | --sitzung  [--geraet handy|desktop] [--nur-lesen] [--json] [--ausgabe ordner]
// Ausprobiert (getippt, abgeschickt) wird nur auf lokalen Seiten, in einem Wegwerf-Kontext hinter dem Netzwächter.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { berichtBasis } from "./orte.mjs";
import { browserSitzung, sitzungsProfil } from "./browser-sitzung.mjs";
import { formulareMessen, formularVerhalten, netzWaechter } from "./formular-browser.mjs";
import { formularMd, formularPruefen } from "./formular-regeln.mjs";

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, std = null) => { const i = process.argv.indexOf(`--${n}`); return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : std; };
  const hat = (n) => process.argv.includes(`--${n}`);
  const ende = (t) => { console.error(t); process.exit(2); };
  const profil = hat("sitzung") ? await sitzungsProfil() : null, url = profil?.url || arg("url");
  if (hat("sitzung") && !profil) ende("Kein „sitzung“ in leifui.json.");
  if (!url || !/^(https?|file):\/\//i.test(url)) ende("Aufruf: leifui formular --url <http(s)://… | file://…> | --sitzung  [--geraet handy|desktop] [--nur-lesen]");
  const geraet = arg("geraet", "handy"); if (!["handy", "desktop"].includes(geraet)) ende(`Unbekanntes Gerät „${geraet}“ (handy, desktop).`);
  const o = { ...(profil || {}), url, geraet, auth: arg("auth") || profil?.auth };
  const { page, schliessen } = await browserSitzung(o);
  let code = 0;
  try {
    const messung = await page.evaluate(formulareMessen);
    // Der Server aus dem Profil läuft schon; jede Probe braucht nur einen eigenen Browser-Kontext.
    const verhalten = hat("nur-lesen") ? { formulare: [], blockiert: 0, grund: "--nur-lesen" } : await formularVerhalten(async () => {
      let waechter; const s = await browserSitzung({ ...o, server: null, browser: page.context().browser(), vorbereiten: async (k) => { waechter = await netzWaechter(k); } });
      return { ...s, waechter };
    }, url);
    const ergebnis = formularPruefen(messung, { touch: geraet === "handy", verhalten });
    const ordner = path.resolve(arg("ausgabe", path.join(berichtBasis(), "formular"))); await mkdir(ordner, { recursive: true });
    const md = formularMd(ergebnis, { url, verhalten });
    await writeFile(path.join(ordner, `formular-${geraet}.md`), md);
    await writeFile(path.join(ordner, `formular-${geraet}.json`), JSON.stringify({ ...ergebnis, verhalten }, null, 2));
    console.log(hat("json") ? JSON.stringify({ url, geraet, ...ergebnis, befunde: ergebnis.befunde.map(({ boxen, ...b }) => b), verhalten, ordner }, null, 2) : `${md}\n\nBericht: ${ordner}`);
  } catch (e) { console.error(e.message); code = 1; } finally { await Promise.race([schliessen(), new Promise((r) => setTimeout(r, 4000))]); }
  process.exit(code);
}
