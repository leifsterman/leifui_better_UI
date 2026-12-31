#!/usr/bin/env node
// LeifUI Vergleich – dieselben Kernaufgaben in frei zugänglichen Web-Apps messen und neben die eigene App stellen.
//
//   leifui vergleich [--app eigene-app.mjs] [--apps super-productivity,todomvc-react] [--aufgaben aufgabe-anlegen,…]
//                    [--wiederholungen 5] [--geraete handy,pixel-8] [--haende rechts,links] [--netz app|offen]
//                    [--ausgabe ordner]
//
// Faire Bedingungen: alle Apps im selben Browser, auf denselben Geräteprofilen, mit denselben Netzregeln und
// derselben Anzahl Wiederholungen; jede Wiederholung in einem frischen Kontext; die Reihenfolge der Apps
// rotiert je Wiederholung (zeitliche Drift trifft alle gleich). Gemessen wird der Idealweg (kürzester Weg
// eines Kenners). Die eigene App kommt als Modul (--app) in denselben Lauf; ein alter Bedienbarkeits-Bericht
// (--eigene kennzahlen.json) ist nur noch Orientierung und wird im Bericht so markiert.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { fehlerText } from "./fehler-kurz.mjs";
import { bedienRekorder, kontextFuer } from "./bedienung-browser.mjs";
import { GERAETE_MM, kennzahlen } from "./bedienung-regeln.mjs";
import { berichtBasis, playwrightModul } from "./orte.mjs";
import { browserStarten } from "./browser-start.mjs";
import { VERGLEICH_APPS, VERGLEICH_AUFGABEN, vergleichHosts } from "./vergleich-apps.mjs";
import { laeufeAusBericht, reihenfolge, vergleichMd, zusammenfassen } from "./vergleich-regeln.mjs";

export const SPRACHE = "de-DE";
export const ZEITZONE = "Europe/Berlin";
export const WARTE_MS = 600;

/** Netzregel „app“: nur Anfragen an die Hosts der App, alles andere (Werbung, Statistik, Dritte) wird abgewiesen. */
export async function netzRegel(kontext, app, netz) {
  if (netz !== "app") return;
  const erlaubt = new Set(app.hosts || []);
  await kontext.route(/^https?:\/\//, (route) => {
    let host = "";
    try { host = new URL(route.request().url()).hostname; } catch { /* ungültig */ }
    return erlaubt.has(host) ? route.continue() : route.abort();
  });
  // WebSockets (z. B. Realtime-Dienste) gehen nicht über route(); ohne eigene Regel liefen sie an der Sperre vorbei.
  await kontext.routeWebSocket(/.*/, (ws) => {
    let host = "";
    try { host = new URL(ws.url()).hostname; } catch { /* ungültig */ }
    if (erlaubt.has(host)) ws.connectToServer();
    else ws.close();
  });
}

/** Misst eine Aufgabe in einer App. Gibt { kennzahlen, protokoll } oder wirft mit verständlichem Grund. */
export async function messeAufgabe(browser, app, aufgabeId, { geraet = "handy", hand = "rechts", warteMs = WARTE_MS, netz = "app" } = {}) {
  const def = app.aufgaben[aufgabeId];
  if (!def) throw new Error(`${app.name} kennt die Aufgabe „${aufgabeId}“ nicht.`);
  const kontext = await browser.newContext({ ...kontextFuer(geraet), locale: SPRACHE, timezoneId: ZEITZONE, ...(app.kontextOptionen || {}) });
  try {
    await netzRegel(kontext, app, netz);
    if (app.kontext) await app.kontext(kontext);
    const page = await kontext.newPage();
    if (app.oeffnen) await app.oeffnen(page);
    else {
      await page.goto(app.url, { waitUntil: "domcontentloaded", timeout: 45000 });
      await app.bereit(page);
    }
    if (def.vorbereiten) await def.vorbereiten(page);
    const r = await bedienRekorder(page, { geraet, hand, warteMs });
    await def.wege.ideal(r, page);
    if (!(await def.erfolg(page))) throw new Error("Erfolgskriterium nicht erreicht (Weg passt nicht mehr zur App).");
    const protokoll = r.protokoll();
    return { kennzahlen: kennzahlen(protokoll, { geraet, hand }), protokoll };
  } finally {
    await kontext.close().catch(() => {});
  }
}

/**
 * Alle Apps × Aufgaben × Geräte × Hände × Wiederholungen. Fehler eines Laufs halten die anderen nicht auf.
 * Reihenfolge der Apps rotiert je Wiederholung.
 */
export async function vergleiche({ apps = VERGLEICH_APPS, aufgaben = Object.keys(VERGLEICH_AUFGABEN), geraete = ["handy"], haende = ["rechts"],
  wiederholungen = 5, netz = "app", warteMs = WARTE_MS, browser, log = () => {} } = {}) {
  const laeufe = [];
  for (const geraet of geraete) {
    for (const hand of haende) {
      for (let w = 0; w < wiederholungen; w++) {
        for (const app of reihenfolge(apps, w)) {
          for (const aufgabe of aufgaben) {
            const def = app.aufgaben[aufgabe];
            if (!def) continue;
            const meta = { id: app.id, name: app.name, url: app.url, ...(app.eigene ? { eigene: true } : {}) };
            const basis = { app: meta, aufgabe, geraet, hand, wiederholung: w + 1, ...(def.hinweis ? { hinweis: def.hinweis } : {}) };
            try {
              const { kennzahlen: k, protokoll } = await messeAufgabe(browser, app, aufgabe, { geraet, hand, warteMs, netz });
              laeufe.push({ ...basis, kennzahlen: k, protokoll });
              log(`✓ ${geraet}/${hand} #${w + 1} ${app.name} · ${aufgabe}: ${k.taps} Taps, ${k.klmSekunden} s, warten ${k.wartezeitS} s`);
            } catch (e) {
              const grund = String(e?.message || e).split("\n")[0];
              laeufe.push({ ...basis, fehler: grund });
              log(`✗ ${geraet}/${hand} #${w + 1} ${app.name} · ${aufgabe}: ${grund}`);
            }
          }
        }
      }
    }
  }
  return laeufe;
}

/** Eigene App aus einem Modul laden (Standard-Export oder `app`), als eigene markiert. */
export async function eigeneAppLaden(datei) {
  const mod = await import(pathToFileURL(path.resolve(datei)).href);
  const app = mod.default || mod.app;
  if (!app?.id || !app?.name || !app?.aufgaben || !(app.oeffnen || (app.url && app.bereit))) {
    throw new Error(`${datei}: App-Modul braucht id, name, aufgaben und oeffnen(page) oder url + bereit(page).`);
  }
  return { hosts: [], ...app, eigene: true };
}

const liste = (s) => (s ? s.split(",").map((x) => x.trim()).filter(Boolean) : null);

const HILFE = `leifui vergleich – Kernaufgaben in frei zugänglichen Web-Apps messen, unter gleichen Bedingungen

Apps: ${VERGLEICH_APPS.map((a) => a.id).join(", ")}
Aufgaben: ${Object.keys(VERGLEICH_AUFGABEN).join(", ")}
Geräte: ${Object.keys(GERAETE_MM).join(", ")}

  --app datei.mjs     eigene App als Modul (läuft im selben Lauf; mehrfach mit Komma)
  --apps a,b          nur diese Vergleichs-Apps
  --aufgaben a,b      nur diese Aufgaben
  --wiederholungen n  Läufe je App, Aufgabe, Gerät und Hand (Standard 5)
  --geraete a,b       Geräteprofile (Standard handy)
  --haende a,b        rechts, links (Standard rechts)
  --netz app|offen    app: nur Hosts der App (Standard); offen: alles
  --eigene datei      alter kennzahlen.json-Bericht der eigenen App (nur Orientierung)
  --name text         Name der eigenen App zu --eigene
  --ausgabe ordner    Berichtsordner (Standard <berichte>/vergleich)
  --hosts             nur nötige Hosts für die Netzfreigabe ausgeben`;

async function main() {
  const { values: o } = parseArgs({
    options: {
      app: { type: "string" }, apps: { type: "string" }, aufgaben: { type: "string" }, eigene: { type: "string" }, name: { type: "string", default: "Eigene App" },
      wiederholungen: { type: "string", default: "5" }, geraete: { type: "string" }, geraet: { type: "string" }, haende: { type: "string", default: "rechts" },
      netz: { type: "string", default: "app" }, ausgabe: { type: "string" }, hosts: { type: "boolean" }, hilfe: { type: "boolean", short: "h" },
    },
  });
  if (o.hilfe) { console.log(HILFE); return; }
  const wahlApps = liste(o.apps);
  const fremde = wahlApps ? VERGLEICH_APPS.filter((a) => wahlApps.includes(a.id)) : VERGLEICH_APPS;
  if (wahlApps && fremde.length !== wahlApps.length) throw new Error(`Unbekannte App. Bekannt: ${VERGLEICH_APPS.map((a) => a.id).join(", ")}`);
  const eigene = [];
  for (const datei of liste(o.app) || []) eigene.push(await eigeneAppLaden(datei));
  const apps = [...eigene, ...fremde];
  if (o.hosts) { console.log(vergleichHosts(apps).join("\n")); return; }
  const aufgaben = liste(o.aufgaben) || Object.keys(VERGLEICH_AUFGABEN);
  const unbekannt = aufgaben.filter((a) => !VERGLEICH_AUFGABEN[a]);
  if (unbekannt.length) throw new Error(`Unbekannte Aufgabe: ${unbekannt.join(", ")}`);
  const geraete = liste(o.geraete) || liste(o.geraet) || ["handy"];
  for (const g of geraete) if (!GERAETE_MM[g]) throw new Error(`Unbekanntes Gerät „${g}“. Bekannt: ${Object.keys(GERAETE_MM).join(", ")}`);
  const haende = liste(o.haende);
  for (const h of haende) if (!["rechts", "links"].includes(h)) throw new Error(`Hand „${h}“: rechts oder links.`);
  const wiederholungen = Number(o.wiederholungen);
  if (!Number.isInteger(wiederholungen) || wiederholungen < 1 || wiederholungen > 50) throw new Error("--wiederholungen: ganze Zahl von 1 bis 50.");
  if (!["app", "offen"].includes(o.netz)) throw new Error("--netz: app oder offen.");

  const stopps = [];
  const { chromium } = await import(playwrightModul() || "@playwright/test");
  const browser = await browserStarten(chromium);
  let laeufe;
  try {
    for (const app of apps) if (app.starten) stopps.push(await app.starten());
    laeufe = await vergleiche({ apps, aufgaben, geraete, haende, wiederholungen, netz: o.netz, browser, log: (t) => console.log(t) });
  } finally {
    await browser.close();
    for (const stopp of stopps) await stopp?.();
  }
  if (o.eigene) {
    const bericht = JSON.parse(readFileSync(path.resolve(o.eigene), "utf8"));
    laeufe = [...laeufeAusBericht(bericht, { id: "eigene-bericht", name: o.name, eigene: true }).filter((l) => aufgaben.includes(l.aufgabe)), ...laeufe];
  }
  const bedingungen = {
    browser: `${browser.browserType().name()} ${browser.version()}`, geraete, haende, wiederholungen,
    reihenfolge: `Apps rotieren je Wiederholung (${apps.map((a) => a.name).join(" → ")}, dann um eins versetzt)`,
    netz: o.netz === "app" ? "nur Hosts der jeweiligen App, Anfragen an Dritte abgewiesen" : "offen",
    sprache: SPRACHE, zeitzone: ZEITZONE, warteMs: WARTE_MS, datum: new Date().toISOString().slice(0, 10), rechner: `${os.platform()} ${os.arch()}, ${os.cpus().length} Kerne`,
  };
  const ordner = path.resolve(o.ausgabe || path.join(berichtBasis(), "vergleich"));
  mkdirSync(ordner, { recursive: true });
  const aufgabenText = Object.fromEntries(Object.entries(VERGLEICH_AUFGABEN).map(([id, a]) => [id, a.ziel]));
  writeFileSync(path.join(ordner, "bericht.md"), vergleichMd(laeufe, { aufgabenText, bedingungen }));
  const zeilen = zusammenfassen(laeufe).map(({ werte, ...rest }) => ({ ...rest, werte }));
  writeFileSync(path.join(ordner, "vergleich.json"), `${JSON.stringify({ erstellt: new Date().toISOString(), bedingungen, zeilen, laeufe }, null, 2)}\n`);
  console.log(`\nBericht: ${path.join(ordner, "bericht.md")}`);
  if (laeufe.every((l) => l.fehler)) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname) || process.argv[1]?.endsWith("vergleich.mjs")) {
  main().catch((e) => { console.error(fehlerText(e)); process.exit(2); });
}
