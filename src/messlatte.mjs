#!/usr/bin/env node
// LeifUI Messlatte – baut bekannte Bedienfehler in die eigene App ein und zählt, was der Tester-Schwarm davon findet.
// Dazu läuft die unveränderte App zweimal (A/A): Was der Schwarm dabei meldet, ist Fehlalarm.
//
//   leifui messlatte --app app.mjs --fehler fehler.mjs --nachweis     wirkt jeder Fehler? (kostenlos, ohne KI)
//   leifui messlatte --app app.mjs --fehler fehler.mjs --trocken      Plan und Kostenschätzung
//   leifui messlatte --app app.mjs --fehler fehler.mjs --bestaetigen  messen (kostet KI-Anfragen)
//
// Die Fehlerbibliothek gehört zur App (export default [{ id, titel, satz, aufgabe, css|skript, erwartet, nachweis }]).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { fehlerText } from "./fehler-kurz.mjs";
import { kontextFuer } from "./bedienung-browser.mjs";
import { claudeEntscheider } from "./entdecken.mjs";
import { berichtBasis, playwrightModul } from "./orte.mjs";
import { browserStarten } from "./browser-start.mjs";
import { appMitFehler, fehlerPruefen, messlatteAuswerten, messlatteMd, messlattePlan, messlatteVergleichen } from "./messlatte-regeln.mjs";
import { personasFuerSchwarm, schwarmAusfuehren } from "./schwarm.mjs";
import { personasLaden, personaVollstaendig } from "./testpersonen-regeln.mjs";
import { SPRACHE, ZEITZONE, eigeneAppLaden, netzRegel } from "./vergleich.mjs";

const liste = (s) => (s ? s.split(",").map((x) => x.trim()).filter(Boolean) : null);

/** Wirkt jeder Fehler? Der Nachweis muss in der sauberen App falsch und mit Fehler wahr sein. */
export async function fehlerNachweisen({ browser, app, fehler, geraet = "handy", netz = "app" }) {
  const pruefe = async (fassung, f) => {
    const kontext = await browser.newContext({ ...kontextFuer(geraet), locale: SPRACHE, timezoneId: ZEITZONE, ...(app.kontextOptionen || {}) });
    try {
      await netzRegel(kontext, app, netz);
      if (fassung.kontext) await fassung.kontext(kontext);
      const page = await kontext.newPage();
      if (app.oeffnen) await app.oeffnen(page);
      else { await page.goto(app.url, { waitUntil: "domcontentloaded", timeout: 45000 }); await app.bereit(page); }
      await app.aufgaben[f.aufgabe].vorbereiten?.(page);
      return Boolean(await f.nachweis(page));
    } finally { await kontext.close().catch(() => {}); }
  };
  const aus = [];
  for (const f of fehler) {
    try {
      const sauber = await pruefe(app, f), mitFehler = await pruefe(appMitFehler(app, f), f);
      aus.push({ id: f.id, ok: !sauber && mitFehler, grund: sauber ? "schon in der sauberen App wahr" : mitFehler ? "" : "mit Fehler nicht wahr" });
    } catch (e) { aus.push({ id: f.id, ok: false, grund: String(e.message || e).split("\n")[0] }); }
  }
  return aus;
}

const kosten = (fassungen) => Object.values(fassungen).flat().reduce((s, l) => s + (l.kostenUsd || 0), 0);

/**
 * Führt alle noch fehlenden Fassungen nacheinander aus. Nach jeder wird gespeichert, damit bezahlte Läufe
 * nicht verloren gehen. Ein technischer Fehler (KI nicht erreichbar, Browser weg) wird nie als Befund gewertet.
 */
export async function messlatteLaufen({ browser, app, fehler, personas, entscheider, fassungen = {}, parallel = 3, seed = 1,
  budgetUsd = null, netz = "app", bilderOrdner = null, nurBasis = false, speichern = () => {}, log = () => {} }) {
  const plan = messlattePlan({ fehler, personas });
  if (nurBasis) plan.fassungen = plan.fassungen.filter((f) => f.lauf !== "f");
  for (const [i, f] of plan.fassungen.entries()) {
    if (fassungen[f.schluessel]?.length) continue;
    if (budgetUsd && kosten(fassungen) >= budgetUsd) { log(`Budget ${budgetUsd} USD erreicht: ${plan.fassungen.length - i} Fassung(en) nicht gemessen.`); break; }
    const def = fehler.find((x) => x.id === f.fehlerId);
    let kiFehler = null;
    const bewacht = async (auftrag) => { try { return await entscheider(auftrag); } catch (e) { kiFehler = e; throw e; } };
    const bilder = bilderOrdner ? path.join(bilderOrdner, f.schluessel.replace("|", "-")) : null;
    if (bilder) mkdirSync(bilder, { recursive: true });
    log(`\n[${i + 1}/${plan.fassungen.length}] ${f.schluessel} (bisher ${kosten(fassungen).toFixed(2)} USD)`);
    const res = await schwarmAusfuehren({
      browser, apps: [def ? appMitFehler(app, def) : app], aufgaben: [f.aufgabe], personas, stufe: "smoke", vorwissen: ["neu"], wiederholungen: 1,
      parallel, entscheider: bewacht, seed: f.lauf === "a2" ? seed + 1 : seed, netz, bilderOrdner: bilder, bisFertig: true, log,
    });
    const abgebrochen = res.laeufe.find((l) => String(l.abbruch || "").startsWith("Lauf abgebrochen"));
    if (kiFehler || abgebrochen) throw new Error(`Technischer Fehler in ${f.schluessel}: ${String(kiFehler?.message || abgebrochen.abbruch).split("\n")[0]}. Die Fassung wird nicht gewertet; mit --fortsetzen erneut starten.`);
    fassungen[f.schluessel] = res.laeufe.map(({ protokoll, ...l }) => l);
    speichern(fassungen);
  }
  return fassungen;
}

export async function fehlerLaden(datei) {
  const mod = await import(pathToFileURL(path.resolve(datei)).href);
  return mod.default || mod.fehler;
}

const HILFE = `leifui messlatte – findet der Tester-Schwarm eingebaute Bedienfehler?

  --app datei.mjs        eigene App (App-Modul wie bei „leifui schwarm“)
  --fehler datei.mjs     Fehlerbibliothek der App
  --nachweis             nur prüfen, ob jeder Fehler wirkt (ohne KI)
  --trocken              Plan und Kostenschätzung
  --bestaetigen          messen (kostet KI-Anfragen)
  --basis                nur die sauberen Läufe (A/A): zeigt, welche Wege die Tester wirklich nehmen
  --fortsetzen           bereits gemessene Fassungen aus dem Ausgabeordner behalten
  --auswerten            gespeicherte Läufe neu bewerten (ohne KI)
  --vergleich alt.json   zählt die Änderung am Schwarm gegenüber diesem Lauf?
  --nur id,id            nur diese Fehler
  --alter 18,30,65       Testpersonen (oder --personen ids)
  --modell sonnet        --parallel 3   --seed 1
  --budget 10            keine neue Fassung mehr ab diesen USD (laut Claude Code)
  --ausgabe ordner       Standard <berichte>/messlatte`;

async function main() {
  const { values: o } = parseArgs({
    options: {
      app: { type: "string" }, fehler: { type: "string" }, nur: { type: "string" }, personen: { type: "string" }, alter: { type: "string", default: "18,30,65" },
      parallel: { type: "string", default: "3" }, modell: { type: "string", default: "sonnet" }, seed: { type: "string", default: "1" },
      budget: { type: "string", default: "10" }, ausgabe: { type: "string" }, vergleich: { type: "string" },
      nachweis: { type: "boolean" }, basis: { type: "boolean" }, trocken: { type: "boolean" }, bestaetigen: { type: "boolean" }, fortsetzen: { type: "boolean" }, auswerten: { type: "boolean" },
      hilfe: { type: "boolean", short: "h" },
    },
  });
  if (o.hilfe) return console.log(HILFE);
  if (!o.app || !o.fehler) throw new Error("Bitte --app und --fehler angeben (--hilfe zeigt alles).");

  const app = await eigeneAppLaden(o.app);
  const alleFehler = fehlerPruefen(await fehlerLaden(o.fehler), app);
  const nur = liste(o.nur);
  const fehler = nur ? alleFehler.filter((f) => nur.includes(f.id)) : alleFehler;
  if (nur && fehler.length !== nur.length) throw new Error(`Unbekannter Fehler. Bekannt: ${alleFehler.map((f) => f.id).join(", ")}`);

  const personas = personasFuerSchwarm((await personasLaden()).personas.map(personaVollstaendig), { personenIds: liste(o.personen), alterListe: liste(o.alter) });
  const ordner = path.resolve(o.ausgabe || path.join(berichtBasis(), "messlatte"));
  const datei = path.join(ordner, "messlatte.json");
  const konfiguration = { app: app.id, personen: personas.map((p) => p.id), modell: o.modell, seed: Number(o.seed) };
  const plan = messlattePlan({ fehler, personas });
  const planText = `${fehler.length} Fehler (${plan.unsichtbar} für den Schwarm unsichtbar) · ${plan.fassungen.length} Fassungen · ${plan.laeufe} Tester-Läufe\nGeschätzt ca. ${plan.schaetzungTypUsd} USD (höchstens ${plan.schaetzungMaxUsd} USD), Abbruch ab ${o.budget} USD`;
  if (o.trocken) return console.log(planText);

  const gemerkt = (o.fortsetzen || o.auswerten) ? JSON.parse(readFileSync(datei, "utf8")) : null;
  if (gemerkt && o.fortsetzen && JSON.stringify(gemerkt.konfiguration) !== JSON.stringify(konfiguration)) {
    throw new Error(`Der gemerkte Lauf hat andere Bedingungen (${JSON.stringify(gemerkt.konfiguration)}). Ohne --fortsetzen oder mit anderem --ausgabe starten.`);
  }
  let fassungen = gemerkt?.fassungen || {};

  const speichern = (auswertung) => {
    mkdirSync(ordner, { recursive: true });
    writeFileSync(datei, `${JSON.stringify({ erstellt: new Date().toISOString(), konfiguration: gemerkt?.konfiguration || konfiguration, fassungen, ...(auswertung ? { auswertung } : {}) }, null, 1)}\n`);
  };

  if (!o.auswerten) {
    if (!o.nachweis && !o.bestaetigen) { console.error(`${planText}\nZum Messen mit --bestaetigen starten.`); process.exit(1); }
    const { chromium } = await import(playwrightModul() || "@playwright/test");
    const browser = await browserStarten(chromium);
    let stopp = null;
    try {
      stopp = app.starten ? await app.starten() : null;
      const nachweise = await fehlerNachweisen({ browser, app, fehler });
      for (const n of nachweise) console.log(`${n.ok ? "✓" : "✗"} ${n.id}${n.grund ? `: ${n.grund}` : ""}`);
      if (nachweise.some((n) => !n.ok)) { console.error("Mindestens ein Fehler wirkt nicht wie beschrieben. Nichts gemessen."); process.exitCode = 1; return; }
      if (o.nachweis) return;
      mkdirSync(ordner, { recursive: true });
      await messlatteLaufen({
        browser, app, fehler, personas, entscheider: claudeEntscheider({ modell: o.modell }), fassungen, parallel: Number(o.parallel),
        seed: Number(o.seed), budgetUsd: Number(o.budget), bilderOrdner: path.join(ordner, "schritte"), nurBasis: o.basis, speichern: () => speichern(), log: (t) => console.log(t),
      });
    } finally {
      await browser.close();
      await stopp?.();
    }
  }

  const auswertung = messlatteAuswerten({ fehler, fassungen });
  const k = gemerkt?.konfiguration || konfiguration;
  let md = messlatteMd(auswertung, { bedingungen: [`Modell: ${k.modell} über Claude Code, ohne Werkzeuge`, `Testpersonen: ${k.personen.join(", ")}, ohne Vorwissen; Seed ${k.seed} (A/A-Partner ${k.seed + 1})`] });
  if (o.vergleich) {
    const v = messlatteVergleichen(JSON.parse(readFileSync(o.vergleich, "utf8")).auswertung, auswertung);
    md += `\n## Gegenüber ${path.basename(o.vergleich)}\n\n${v.zaehlt ? "Die Änderung zählt." : `Die Änderung zählt nicht: ${v.gruende.join(" ")}`}\n`;
  }
  speichern(auswertung);
  writeFileSync(path.join(ordner, "bericht.md"), md);
  console.log(`\n${md}\nBericht: ${path.join(ordner, "bericht.md")}`);
}

if (process.argv[1]?.endsWith("messlatte.mjs")) {
  main().catch((e) => { console.error(fehlerText(e)); process.exit(2); });
}
