#!/usr/bin/env node
// LeifUI Sehen: eine Seite mit anderen Augen. Ein Bogen mit allen Sichtweisen, Daumenzonen für beide Hände,
// Ersatzfarben für schwachen Kontrast (hell und dunkel) und die Elemente, die eine Seite zu breit machen.
//   leifui sehen --url <adresse> | --sitzung  [--geraet handy|desktop] [--json] [--ausgabe ordner]
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { berichtBasis } from "./orte.mjs";
import { browserSitzung, sitzungsProfil } from "./browser-sitzung.mjs";
import { daumenZone, GERAETE_MM } from "./bedienung-regeln.mjs";
import { designErfassen, seiteMessen } from "./testpersonen-browser.mjs";
import { farbmarkenMessen, ueberlaufMessen } from "./sehen-messen.mjs";
import { farbeAllein, filterCss, filterSvg, kontrastKorrekturen, sehenBefunde, SICHTEN } from "./sehen-regeln.mjs";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** Daumenzonen als SVG: grün bequem, gelb dehnen, rot umgreifen (Modell aus bedienung-regeln.mjs). */
export function daumenSvg(hand, geraet = "handy", raster = 10) {
  const g = GERAETE_MM[geraet], farben = { bequem: "#16a34a", dehnen: "#f59e0b", umgreifen: "#dc2626" }, felder = [];
  for (let y = 0; y < g.hoehePx; y += raster) for (let x = 0, start = 0; x < g.breitePx; x += raster) {
    // Gleiche Nachbarn einer Zeile zusammenfassen, sonst entstehen tausende Rechtecke.
    const zone = (px) => daumenZone(Math.min(px + raster / 2, g.breitePx - 1), y + raster / 2, geraet, { hand }).zone;
    if (x + raster < g.breitePx && zone(x + raster) === zone(x)) continue;
    felder.push(`<rect x="${start}" y="${y}" width="${x + raster - start}" height="${raster}" fill="${farben[zone(x)]}"/>`);
    start = x + raster;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${g.breitePx} ${g.hoehePx}" preserveAspectRatio="none" shape-rendering="crispEdges">${felder.join("")}</svg>`;
}

/** Eigenständige HTML-Seite: ein Bildschirmfoto, alle Sichtweisen als Filter darüber. */
export function sehenBogen({ bild, dunkel = null, breite, hoehe, url = "", handy = true }) {
  const b = `data:image/png;base64,${bild.toString("base64")}`, w = handy ? 230 : 420, h = Math.round((w * hoehe) / breite);
  const karte = (name, { filter = "none", ueber = "", svg = "", quelle = b }) => `<figure><div class="b"><img src="${quelle}" alt="" style="filter:${esc(filter)}">${ueber ? `<i style="background:${esc(ueber)}"></i>` : ""}${svg ? `<i class="z">${svg}</i>` : ""}</div><figcaption>${esc(name)}</figcaption></figure>`;
  const teil = (titel, hinweis, karten) => `<section><h2>${titel}</h2><p>${hinweis}</p><div class="r">${karten.join("")}</div></section>`;
  const sicht = (gruppen) => SICHTEN.filter((s) => gruppen.includes(s.gruppe)).map((s) => karte(s.name, { filter: filterCss(s), ueber: s.ueber }));
  return `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Mit anderen Augen</title><style>
body{margin:0;padding:24px;font:15px/1.5 system-ui,sans-serif;color:#1c1c1c;background:#f4f4f2}h1{font-size:24px;margin:0}h2{font-size:18px;margin:28px 0 2px}p{margin:0 0 12px;color:#555}
.r{display:flex;flex-wrap:wrap;gap:16px}figure{margin:0}.b{position:relative;width:${w}px;height:${h}px;overflow:hidden;background:#fff;border:1px solid #cfcfca}.b img{width:100%;height:100%;display:block}.b i{position:absolute;inset:0}.z{opacity:.34}.z svg{width:100%;height:100%;display:block}figcaption{margin-top:6px;font-weight:600}</style>
${filterSvg()}<h1>Mit anderen Augen</h1><p>${esc(url)}</p>
${teil("Farben", "Simulation nach Machado u. a. 2009. Geht eine Bedeutung verloren, braucht sie ein zweites Merkmal.", sicht(["farbe"]))}
${teil("Augen und Umgebung", "Veranschaulichung mit angenommenen Werten, keine Messung.", sicht(["auge", "umgebung"]))}
${handy ? teil("Daumen", "Grün bequem, gelb gestreckt, rot nur mit Umgreifen (Modell, 6,1 Zoll).", ["rechts", "links"].map((hand) => karte(`Einhändig ${hand}`, { svg: daumenSvg(hand) }))) : ""}
${dunkel ? teil("Dunkle Ansicht", "So sieht die Seite aus, wenn das Gerät auf dunkel steht.", [karte("Dunkel", { quelle: `data:image/png;base64,${dunkel.toString("base64")}` })]) : ""}</html>`;
}

/** Misst eine geöffnete Seite. Die Seite steht danach wieder wie vorher (hell, gleiche Breite). */
export async function sehenErfassen(page, { geraet = "handy" } = {}) {
  const groesse = page.viewportSize(), messung = await page.evaluate(seiteMessen), bild = await page.screenshot();
  const erfasst = await designErfassen(page, bild).catch(() => null), tokens = erfasst?.gestaltung?.tokens || [];
  const farbmarken = await page.evaluate(farbmarkenMessen), ueberlaufStellen = await page.evaluate(ueberlaufMessen);
  const korrekturen = [...kontrastKorrekturen(messung.kontraste, { tokens }), ...sehenBefunde({ farbmarken, ueberlaufStellen }).map((b) => b.korrektur)];

  await page.emulateMedia({ colorScheme: "dark" }); await page.waitForTimeout(350);
  const bildDunkel = await page.screenshot(), dunkelMessung = await page.evaluate(seiteMessen);
  await page.emulateMedia({ colorScheme: null });
  const schluessel = (m) => m.kontraste.map((k) => `${k.textFarbe}|${k.grundFarbe}`).join();
  const hatDunkel = schluessel(dunkelMessung) !== schluessel(messung);
  if (hatDunkel) korrekturen.push(...kontrastKorrekturen(dunkelMessung.kontraste).map((k) => ({ ...k, titel: `${k.titel} (dunkle Ansicht)`, ansicht: "dunkel" })));

  // WCAG 1.4.10: bei 320 px Breite (= 400 % Zoom am Desktop) darf nichts seitlich herausragen.
  let schmal = [];
  if (groesse && !ueberlaufStellen.length) {
    await page.setViewportSize({ width: 320, height: groesse.height }); await page.waitForTimeout(300);
    schmal = await page.evaluate(ueberlaufMessen);
    await page.setViewportSize(groesse);
    if (schmal.length) korrekturen.push({ ...sehenBefunde({ ueberlaufStellen: schmal })[0].korrektur, titel: "Bei 320 px Breite zu breit (WCAG 1.4.10)", ansicht: "320 px" });
  }
  return { geraet, korrekturen, farbpaare: farbeAllein(farbmarken), dunkleAnsicht: hatDunkel, schwacheKontraste: messung.kontraste.filter((k) => k.verhaeltnis < (k.gross ? 3 : 4.5)).length, texte: messung.kontraste.length, bild, bildDunkel: hatDunkel ? bildDunkel : null, groesse };
}

const zelle = (t) => String(t).replace(/\|/g, "\\|").replace(/\s+/g, " ");
export function sehenMd(e, { url = "" } = {}) {
  const z = ["# Mit anderen Augen", "", `${url} · ${e.texte} Texte, ${e.schwacheKontraste} mit zu wenig Kontrast · dunkle Ansicht: ${e.dunkleAnsicht ? "vorhanden" : "keine"}`, ""];
  if (!e.korrekturen.length) z.push("Keine Auffälligkeiten.", "");
  for (const k of e.korrekturen) z.push(`## ${k.titel}`, "", "| Stelle | Jetzt | Änderung |", "|---|---|---|", ...k.aenderungen.map((a) => `| ${zelle(a.wo)} | ${zelle(a.von)} | \`${zelle(a.nach)}\` |`), "");
  return z.join("\n");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, std = null) => { const i = process.argv.indexOf(`--${n}`); return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : std; };
  const hat = (n) => process.argv.includes(`--${n}`), ende = (t) => { console.error(t); process.exit(2); };
  const profil = hat("sitzung") ? await sitzungsProfil() : null, url = profil?.url || arg("url"), geraet = arg("geraet", "handy");
  if (hat("sitzung") && !profil) ende("Kein „sitzung“ in leifui.json.");
  if (!url || !/^(https?|file):\/\//i.test(url)) ende("Aufruf: leifui sehen --url <http(s)://… | file://…> | --sitzung  [--geraet handy|desktop]");
  if (!["handy", "desktop"].includes(geraet)) ende(`Unbekanntes Gerät „${geraet}“ (handy, desktop).`);
  const { page, schliessen } = await browserSitzung({ ...(profil || {}), url, geraet, auth: arg("auth") || profil?.auth });
  let code = 0;
  try {
    const { bild, bildDunkel, groesse, ...e } = await sehenErfassen(page, { geraet });
    const ordner = path.resolve(arg("ausgabe", path.join(berichtBasis(), "sehen"))); await mkdir(ordner, { recursive: true });
    const html = path.join(ordner, `sehen-${geraet}.html`), png = path.join(ordner, `sehen-${geraet}.png`);
    await writeFile(html, sehenBogen({ bild, dunkel: bildDunkel, breite: groesse.width, hoehe: groesse.height, url, handy: geraet === "handy" }));
    // Bogen auch als Bild: lesbar für KI-Werkzeuge, die kein HTML anzeigen.
    const blatt = await page.context().browser().newPage({ viewport: { width: 1320, height: 900 } });
    await blatt.goto(`file:///${html.replace(/\\/g, "/")}`); await blatt.screenshot({ path: png, fullPage: true }); await blatt.close();
    const md = sehenMd(e, { url });
    await writeFile(path.join(ordner, `sehen-${geraet}.md`), md);
    console.log(hat("json") ? JSON.stringify({ url, ...e, bogen: html, bogenBild: png }, null, 2) : `${md}\nBogen: ${html}`);
  } catch (e) { console.error(e.message); code = 1; } finally { await Promise.race([schliessen(), new Promise((r) => setTimeout(r, 4000))]); }
  process.exit(code);
}
