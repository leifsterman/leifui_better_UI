#!/usr/bin/env node
// LeifUI Ähnlichkeit – legt die Seiten einer App übereinander, spielt sie nacheinander ab und misst, was gleich bleibt.
//   leifui aehnlichkeit --ansichten <datei.json> | --urls a,b,c | --url <adresse> | --sitzung
//   Optionen: --bereich <css> --geraet handy|desktop --max 8 --mindestens 70 --json --ausgabe <ordner>
// --url und --sitzung ohne --ansichten klicken die App selbst durch (Regeln des Erkunders: nichts löschen, kaufen, senden).
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { berichtBasis, projektWurzel } from "./orte.mjs";
import { browserSitzung, sitzungsProfil } from "./browser-sitzung.mjs";
import { erkunden } from "./erkunder.mjs";
import { istGefaehrlich } from "./erkunder-regeln.mjs";
import { bausteineMessen, bilderVergleichen } from "./aehnlichkeit-messen.mjs";
import { aehnlichkeitMd, seitenVergleichen } from "./aehnlichkeit-regeln.mjs";
import { aehnlichkeitHtml } from "./aehnlichkeit-bericht.mjs";

const ADRESSE = /^(https?|file):\/\/[^\s"]+$/i;
// Enter, Leertaste und Entf könnten einen Knopf auslösen, dessen Beschriftung niemand geprüft hat.
const TASTE = /^taste:(Escape|Tab|Home|End|PageUp|PageDown|Arrow(Up|Down|Left|Right))$/;

/** Liest eine Ansichten-Datei. Form: { titel?, sitzung?, url?|datei?, bereich?, ohne?: css (wird ausgeblendet), ansichten: [{ name, tiefe?, url?, klick?: [css oder "taste:Escape"] }] } oder { gruppen: [{ name, … }] }. */
export function ansichtenLesen(roh, ordner = ".") {
  const gruppen = (roh.gruppen || [{ ...roh, name: roh.titel }]).map((g, i) => {
    const o = { sitzung: roh.sitzung, bereich: roh.bereich, ohne: roh.ohne, ansichten: roh.ansichten, url: roh.url, datei: roh.datei, ...g };
    const basis = o.url || (o.datei ? pathToFileURL(path.resolve(ordner, o.datei)).href + (o.anker || "") : null);
    if (!o.sitzung && !basis && !o.ansichten?.every((a) => a.url)) throw new Error(`Gruppe ${i + 1}: url, datei oder sitzung fehlt.`);
    if (!Array.isArray(o.ansichten) || o.ansichten.length < 2) throw new Error(`Gruppe ${i + 1}: mindestens zwei Ansichten angeben.`);
    return { name: o.name || `Gruppe ${i + 1}`, sitzung: Boolean(o.sitzung), bereich: o.bereich || null, ohne: o.ohne || null, ansichten: o.ansichten.map((a, k) => {
      const url = a.url && basis && !ADRESSE.test(a.url) ? new URL(a.url, basis).href : a.url || basis;
      if (url && !ADRESSE.test(url)) throw new Error(`Adresse muss mit http(s):// oder file:// beginnen: ${url}`);
      for (const s of a.klick || []) if (/^taste:/.test(s) && !TASTE.test(s)) throw new Error(`„${s}“ ist nicht erlaubt: nur Escape, Tab, Pfeile, Home, End, PageUp, PageDown.`);
      return { name: a.name || `Seite ${k + 1}`, tiefe: a.tiefe ?? (a.klick?.length ? 1 : 0), url, klick: a.klick || [], warten: a.warten || null };
    }) };
  });
  return { titel: roh.titel || "Seiten im Vergleich", gruppen };
}

/** Eine geöffnete Seite aufnehmen: Bausteine und Bild im ruhigen Zustand. */
export async function seiteAufnehmen(page, { bereich = null, ohne = null } = {}) {
  if (ohne) await page.addStyleTag({ content: `${ohne} { visibility: hidden !important; }` });
  // Endliche Animationen auslaufen lassen, damit der Endzustand gemessen wird, nicht der Weg dorthin.
  await page.evaluate(() => Promise.race([Promise.allSettled(document.getAnimations().filter((a) => { const t = a.effect?.getComputedTiming(); return t && t.endTime !== Infinity; }).map((a) => a.finished)), new Promise((r) => setTimeout(r, 2500))]).then(() => null)).catch(() => {});
  await page.mouse.move(0, 0).catch(() => {});
  const m = await page.evaluate(bausteineMessen, { bereich });
  if (m.fehler) throw new Error(m.fehler);
  const bild = await page.screenshot({ type: "jpeg", quality: 74, scale: "css", animations: "disabled", clip: { x: Math.max(0, m.links), y: Math.max(0, m.oben), width: m.breite, height: m.hoehe } });
  return { ...m, bild: `data:image/jpeg;base64,${bild.toString("base64")}` };
}

/** Läuft im Browser: jede Beschriftung des Bedienelements, auf dem ein Klick landet (auch reine Symbolknöpfe). */
export const BESCHRIFTUNGEN = (el) => {
  const hoch = (e) => e.parentElement || e.getRootNode().host || null, bedienbar = "a,button,input,select,textarea,label,summary,[role],[onclick],[tabindex]";
  let ziel = el; for (let e = el; e; e = hoch(e)) if (e.matches(bedienbar)) { ziel = e; break; }
  const aus = [], von = (e) => {
    const verweis = (e.getAttribute("aria-labelledby") || "").split(/\s+/).filter(Boolean).map((id) => e.getRootNode().getElementById?.(id)?.textContent);
    aus.push(e.getAttribute("aria-label"), e.getAttribute("title"), e.getAttribute("alt"), /^(button|submit|reset)$/.test(e.type) ? e.value : null, e.tagName.toLowerCase() === "title" ? e.textContent : null, ...[...(e.labels || [])].map((l) => l.textContent), ...verweis);
  };
  for (const e of new Set([el, ziel])) { aus.push(e.innerText); von(e); e.querySelectorAll("*").forEach(von); }
  return [...new Set(aus.map((t) => String(t || "").replace(/\s+/g, " ").trim()).filter(Boolean))];
};

/** Klick nur, wenn die Beschriftung lesbar und ungefährlich ist; im Zweifel abbrechen. */
async function klickPruefen(ziel, name, css) {
  const texte = await ziel.evaluate(BESCHRIFTUNGEN, null, { timeout: 8000 }).catch(() => { throw new Error(`„${name}“: ${css} nicht gefunden.`); });
  if (!texte.length) throw new Error(`„${name}“: ${css} hat keine Beschriftung und wird aus Sicherheit nicht angeklickt.`);
  const heikel = texte.find(istGefaehrlich);
  if (heikel) throw new Error(`„${name}“: Klick auf „${heikel.slice(0, 40)}“ wird aus Sicherheit nicht ausgeführt.`);
}

/** Startskript und Speicherwerte der Sitzung nur auf der Herkunft der Sitzung ausführen, auch nach Weiterleitungen und in Rahmen. */
export async function sitzungAnhaengen(page, { url, init = null, speicher = null }) {
  const herkunft = new URL(url).origin;
  if (init) await page.addInitScript({ content: `if (location.origin !== ${JSON.stringify(herkunft)}) throw new Error("LeifUI: Startskript nur auf der Sitzungsadresse");\n${init}` });
  if (speicher) await page.addInitScript(({ herkunft, kv }) => { if (location.origin !== herkunft) return; try { for (const [k, w] of Object.entries(kv)) localStorage.setItem(k, w); } catch { /* ohne Speicher */ } }, { herkunft, kv: speicher });
}

/** Eine Gruppe mit Sitzung darf nur Seiten der Sitzungsadresse öffnen. */
export function sitzungPruefen(g, url) {
  const fremd = g.sitzung && g.ansichten.find((a) => a.url && new URL(a.url).origin !== new URL(url).origin);
  if (fremd) throw new Error(`„${fremd.name}“: Mit Sitzung sind nur Seiten von ${new URL(url).origin} erlaubt.`);
}

async function gruppeAufnehmen(page, g, { start = null } = {}) {
  const seiten = [], ausloeser = [];
  page.setDefaultTimeout(8000);
  try {
    for (const a of g.ansichten) {
      await page.goto("about:blank"); await page.goto(a.url || start, { waitUntil: "load", timeout: 30000 });
      if (g.warten) await page.locator(g.warten).first().waitFor({ state: "visible", timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(g.sitzung ? 900 : 250);
      let kasten = null;
      for (const css of a.klick) {
        if (TASTE.test(css)) { await page.keyboard.press(css.slice(6)); await page.waitForTimeout(300); continue; }
        const ziel = page.locator(css).first(); await klickPruefen(ziel, a.name, css);
        kasten = await ziel.boundingBox();
        await ziel.click().catch((e) => { throw new Error(`„${a.name}“: ${css} ließ sich nicht antippen (${String(e.message).split("\n")[0]}).`); });
        await page.waitForTimeout(350);
      }
      if (a.warten) await page.locator(a.warten).first().waitFor({ state: "visible" });
      seiten.push({ name: a.name, tiefe: a.tiefe, ...(await seiteAufnehmen(page, g)) }); ausloeser.push(kasten && { x: kasten.x, y: kasten.y, b: kasten.width, h: kasten.height });
    }
  } finally { await page.close().catch(() => {}); }
  return { name: g.name, seiten, ausloeser };
}

/** Ergebnis und Bildvergleich einer Gruppe. hilfsseite: leere Seite zum Rechnen mit Bildern. */
export async function gruppeAuswerten(g, hilfsseite) {
  const ergebnis = seitenVergleichen(g.seiten, { ausloeser: g.ausloeser });
  const bilder = await hilfsseite.evaluate(bilderVergleichen, g.seiten.map((s) => s.bild));
  return { name: g.name, seiten: g.seiten, ergebnis, bild: bilder };
}

/** Höchstens n Aufgaben gleichzeitig, Reihenfolge bleibt. */
async function gleichzeitig(liste, n, f) { const aus = []; let k = 0; await Promise.all(Array.from({ length: Math.min(n, liste.length) }, async () => { while (k < liste.length) { const i = k++; aus[i] = await f(liste[i]); } })); return aus; }

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, std = null) => { const i = process.argv.indexOf(`--${n}`); return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : std; };
  const hat = (n) => process.argv.includes(`--${n}`), ende = (t, code = 2) => { console.error(t); process.exit(code); };
  const geraet = arg("geraet", "handy"), url = arg("url"), urls = arg("urls"), datei = arg("ansichten"), max = Math.max(2, Math.min(20, Number(arg("max", 8)) || 8));
  let plan = null;
  try {
    if (datei) plan = ansichtenLesen(JSON.parse(await readFile(datei, "utf8")), path.dirname(path.resolve(datei)));
    else if (urls) plan = ansichtenLesen({ titel: "Seiten im Vergleich", bereich: arg("bereich"), ansichten: urls.split(",").map((u) => ({ url: u.trim(), name: decodeURIComponent(new URL(u.trim()).pathname.replace(/\/$/, "").split("/").pop() || "Start") })) });
    else if (url && !ADRESSE.test(url)) throw new Error("Adresse muss mit http(s):// oder file:// beginnen.");
    else if (!url && !hat("sitzung")) throw new Error("Aufruf: leifui aehnlichkeit --ansichten <datei.json> | --urls a,b,c | --url <adresse> | --sitzung");
  } catch (e) { ende(e.message); }
  const profil = hat("sitzung") || plan?.gruppen.some((g) => g.sitzung) ? await sitzungsProfil() : null;
  if (profil) try { plan?.gruppen.forEach((g) => sitzungPruefen(g, profil.url)); } catch (e) { ende(e.message); }
  if (!profil && (hat("sitzung") || plan?.gruppen.some((g) => g.sitzung))) ende("Kein „sitzung“ in leifui.json.");
  const v = await browserSitzung(profil ? { ...profil, geraet } : { url: url || "about:blank", geraet }).catch((e) => ende(e.message, 1));
  let code = 0;
  try {
    const kontext = v.page.context(); let aufnahmen;
    if (plan) aufnahmen = await gleichzeitig(plan.gruppen, 4, async (g) => {
      // Jede Gruppe in eigenem Browser-Kontext: Anmeldung und Speicherwerte der Sitzung erreichen keine andere Gruppe.
      const eigen = await browserSitzung({ url: "about:blank", geraet, browser: kontext.browser(), netzSperre: profil?.netzSperre, auth: g.sitzung ? profil.auth : null });
      try {
        if (!g.sitzung) return await gruppeAufnehmen(eigen.page, g);
        await sitzungAnhaengen(eigen.page, { url: profil.url, speicher: profil.speicher, init: profil.init ? await readFile(path.resolve(projektWurzel(), profil.init), "utf8") : null });
        return await gruppeAufnehmen(eigen.page, { ...g, warten: profil.warten }, { start: profil.url });
      } finally { await eigen.schliessen(); }
    });
    else {
      const seiten = [], bereich = arg("bereich");
      await erkunden(v.page, { max, tiefe: 2, klicks: 12, protokoll: hat("json") ? () => {} : (t) => console.log(t), beiBildschirm: async (page, s) => { const a = await seiteAufnehmen(page, { bereich }).catch(() => null); if (a?.elemente.length) seiten.push({ name: s.weg.at(-1)?.text || s.ueberschriften[0]?.text || s.titel || "Start", tiefe: s.tiefe, ...a }); } });
      if (seiten.length < 2) throw new Error("Nur eine Seite gefunden. Die Seiten mit --ansichten oder --urls nennen.");
      aufnahmen = [{ name: "Gefundene Seiten", seiten, ausloeser: [] }];
    }
    const hilfe = await kontext.newPage(); await hilfe.goto("about:blank");
    const gruppen = []; for (const a of aufnahmen) gruppen.push(await gruppeAuswerten(a, hilfe));
    const titel = plan?.titel || "Seiten im Vergleich", ausgabe = path.resolve(arg("ausgabe", path.join(berichtBasis(), "aehnlichkeit")));
    await mkdir(ausgabe, { recursive: true });
    const knapp = gruppen.map((g) => { const { folge, spuren, ...e } = g.ergebnis; return { name: g.name, ...e, unveraenderteBildflaeche: Math.round(g.bild.unveraendert * 100), geruest: spuren.filter((s) => s.geruest).map((s) => ({ rolle: s.rolle, namen: s.namen.slice(0, 4), seiten: s.glieder.length, steht: s.glieder.filter((x) => x.steht).length })) }; });
    const bericht = path.join(ausgabe, "aehnlichkeit.html");
    await writeFile(path.join(ausgabe, "aehnlichkeit.json"), JSON.stringify(knapp, null, 2));
    await writeFile(path.join(ausgabe, "aehnlichkeit.md"), gruppen.map((g) => aehnlichkeitMd(g.ergebnis, g.name)).join("\n\n"));
    await writeFile(bericht, aehnlichkeitHtml({ titel, gruppen }));
    if (hat("json")) console.log(JSON.stringify({ gruppen: knapp.map(({ matrix, ...k }) => k), bericht }));
    else {
      for (const g of gruppen) { const e = g.ergebnis; console.log(`\n${g.name}: ${e.gesamt} von 100${e.ohneStart ? `, ohne ${e.ohneStart.name} ${e.ohneStart.gesamt}` : ""}  (Gerüst ${e.teile.geruest ?? "–"}, Plätze ${e.teile.plaetze}, Bausteine ${e.teile.bausteine}; Bildfläche unverändert ${Math.round(g.bild.unveraendert * 100)} %)`); for (const b of e.befunde.slice(0, gruppen.length > 1 ? 3 : 10)) console.log(`  [${b.schwere}] ${b.text}`); }
      console.log(`\nBericht: ${bericht}`);
    }
    const grenze = Number(arg("mindestens")); if (grenze && gruppen.some((g) => g.ergebnis.gesamt < grenze)) code = 1;
  } catch (e) { console.error(e.message); code = 2; }
  finally { await Promise.race([v.schliessen(), new Promise((r) => setTimeout(r, 4000))]); process.exit(code); }
}
