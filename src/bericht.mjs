#!/usr/bin/env node
// LeifUI Gesamtbericht der eigenen App: Marktposition (Juror gegen Referenz-Apps), Schwachstellen mit Stelle/Problem/Vorschlag, Erkunder.
//   leifui bericht --url https://… | --android <paket> [--seriell …] | --bild datei.png
//        [--referenzen ordner] [--anzahl 3] [--erkunden] [--ziel "…"] [--ausgabe ordner]
// Referenzen: Ordner mit daten.json (gruppe gut/schwach) und bilder/ (z. B. werkzeuge/berichte/gold-apps aus gold-apps.mjs).
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { berichtBasis, projektWurzel } from "./orte.mjs";
import { browserStarten } from "./browser-start.mjs";
import { browserSitzung, sitzungsProfil } from "./browser-sitzung.mjs";
import { jurorVergleich, rubrikLaden } from "./juror.mjs";
import { istFatalerJurorFehler } from "./juror-regeln.mjs";
import { zielProfilAufloesen } from "./ziele.mjs";
import { rubrikFuerZiel } from "./ziele-regeln.mjs";
import { marktPosition, schwachstellen, ebenenProfil, berichtMarkdown } from "./bericht-regeln.mjs";

/** Referenzen wählen (gleich viele gute und schwache, wiederholbar). */
export function referenzenWaehlen(daten, ordner, n = 3, seed = 3) {
  let z = seed; const zufall = () => (z = (z * 48271) % 2147483647) / 2147483647;
  const waehle = (g) => daten.filter((d) => d.gruppe === g && !d.leer && d.bild).map((d) => [zufall(), d]).sort((a, b) => a[0] - b[0]).slice(0, n).map((x) => x[1]);
  const bildVon = (d) => { const web = path.join(ordner, "bilder-web", path.basename(d.bild).replace(/\.png$/i, ".jpg")); return existsSync(web) ? web : path.join(ordner, d.bild); };
  return [...waehle("gut"), ...waehle("schwach")].map((d) => ({ name: d.design, gruppe: d.gruppe, bild: bildVon(d) }));
}

export async function bericht({ eigenesBild, app, ziel, zielprofil = null, rubrikName = "rubrik", kern = [], referenzen, parallel = 2, modell = "sonnet", anbieter = process.env.LEIFUI_ANBIETER || "claude", erkunder = [], personen = [], erkunderBildschirme = 0, protokoll = () => {} }) {
  const zielProfilObj = zielprofil ? (typeof zielprofil === "string" ? await zielProfilAufloesen(zielprofil) : zielprofil) : null;
  const rubrik = rubrikFuerZiel(await rubrikLaden(rubrikName), zielProfilObj);
  const zielText = ziel || zielProfilObj?.beschreibung || "klar verständlich und einfach zu bedienen";
  const ergebnisse = []; let n = 0; let abgebrochen = false;
  await Promise.all(Array.from({ length: Math.max(1, parallel) }, async () => {
    while (!abgebrochen && n < referenzen.length) {
      const r = referenzen[n++];
      try { const v = await jurorVergleich(eigenesBild, r.bild, { ziel: zielText, rubrik, kern, modell, anbieter }); ergebnisse.push({ ...r, ...v }); protokoll(`${app} / ${r.name} (${r.gruppe}) → ${v.urteil}`); }
      catch (e) {
        const msg = String(e.message || e).split("\n")[0];
        if (istFatalerJurorFehler(e.message)) { abgebrochen = true; protokoll(`ABBRUCH ${r.name}: ${msg}`); break; }
        protokoll(`FEHLER ${r.name}: ${msg}`);
      }
    }
  }));
  const juror = [];
  for (const e of ergebnisse) { for (const h of e.l1?.hinweise || []) if (h.bild === "A") juror.push(h); for (const h of e.l2?.hinweise || []) if (h.bild === "B") juror.push(h); }
  const markt = marktPosition(ergebnisse.map(({ name, gruppe, urteil }) => ({ name, gruppe, urteil })));
  const stellen = schwachstellen({ juror, erkunder, personen });
  const ebenen = ebenenProfil(markt, stellen);
  const grenzen = [];
  if (referenzen.length < 6) grenzen.push(`Nur ${referenzen.length} Referenzen; die Marktposition ist grob.`);
  return { markt, stellen, profil: ebenen, ergebnisse, md: berichtMarkdown({ app, ziel: zielText, markt, stellen, profil: ebenen, erkunderBildschirme, referenzen: referenzen.length, grenzen }) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, std) => { const i = process.argv.indexOf(`--${n}`); return i > 0 && process.argv[i + 1] !== undefined && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : std; };
  const ausgabe = path.resolve(arg("ausgabe", path.join(berichtBasis(), "gesamtbericht")));
  await mkdir(ausgabe, { recursive: true });
  const profil = await readFile(path.join(projektWurzel(), "leifui.json"), "utf8").then(JSON.parse).catch(() => ({}));
  const ziel = arg("ziel", profil.designziel || "klar verständlich und einfach zu bedienen");
  const refOrdner = path.resolve(projektWurzel(), arg("referenzen", path.join(berichtBasis(), "gold-apps")));
  if (!existsSync(path.join(refOrdner, "daten.json"))) { console.error(`Keine Referenzen in ${refOrdner}. Erzeugen: node leifui/src/gold-apps.mjs (Fotos öffentlicher Seiten) oder --referenzen <ordner>.`); process.exit(2); }
  const referenzen = referenzenWaehlen(JSON.parse(await readFile(path.join(refOrdner, "daten.json"), "utf8")), refOrdner, Number(arg("anzahl", 3)));
  let eigenes, app, erk = [], erkBild = 0, schliessen = async () => {};
  if (arg("bild", null)) { eigenes = path.resolve(arg("bild")); app = path.basename(eigenes); }
  else {
    let page;
    if (arg("android", null)) { const { androidSeite } = await import("./testpersonen-api.mjs"); const v = await androidSeite({ paket: arg("android"), seriell: arg("seriell", undefined) }); page = v.page; schliessen = v.schliessen; app = arg("android"); await page.waitForTimeout(2500); }
    else if (process.argv.includes("--sitzung")) {
      const prof = await sitzungsProfil(); if (!prof) { console.error("Kein „sitzung“ in leifui.json."); process.exit(2); }
      const v = await browserSitzung(prof); page = v.page; schliessen = v.schliessen; app = `Sitzung ${new URL(prof.url).pathname}`;
    } else if (arg("url", null)) {
      const { chromium } = await import("@playwright/test");
      const browser = await browserStarten(chromium);
      const auth = arg("auth", null);
      const authPfad = auth ? path.resolve(projektWurzel(), auth) : null;
      page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, ...(authPfad && existsSync(authPfad) ? { storageState: authPfad } : {}) })).newPage(); schliessen = () => browser.close();
      await page.goto(arg("url"), { waitUntil: "load", timeout: 30000 }); await page.waitForTimeout(1000); app = arg("url");
    } else { console.error("Aufruf: leifui bericht --url … | --android <paket> | --bild datei.png"); process.exit(2); }
    eigenes = path.join(ausgabe, "eigene-app.png"); await page.screenshot({ path: eigenes });
    if (process.argv.includes("--erkunden")) { const { erkunden } = await import("./erkunder.mjs"); const e = await erkunden(page, { max: 12, tiefe: 2, klicks: 8 }); erk = e.befunde; erkBild = e.bildschirme.length; }
  }
  const b = await bericht({ eigenesBild: eigenes, app, ziel, zielprofil: arg("zielprofil", undefined), rubrikName: arg("rubrik", "rubrik"), kern: arg("kern", ""), referenzen, erkunder: erk, erkunderBildschirme: erkBild, modell: arg("modell", "sonnet"), anbieter: arg("anbieter", process.env.LEIFUI_ANBIETER || "claude"), protokoll: (t) => console.log(t) });
  await writeFile(path.join(ausgabe, "gesamtbericht.md"), b.md);
  await writeFile(path.join(ausgabe, "gesamtbericht.json"), JSON.stringify({ app, ziel, profil: b.profil, markt: b.markt, stellen: b.stellen }, null, 2));
  console.log(`\n● Struktur/Regeln: ${b.profil.objektiv.anzahl} · ◐ Verhalten: ${b.profil.verhalten.anzahl} · ○ Vergleich: ${b.markt.stufe}\n${b.stellen.slice(0, 5).map((s) => `  [${s.schwere}] ${s.stelle}: ${s.problem}`).join("\n")}\nBericht: ${path.join(ausgabe, "gesamtbericht.md")}`);
  await Promise.race([schliessen(), new Promise((r) => setTimeout(r, 4000))]); process.exit(0);
}
