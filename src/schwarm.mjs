#!/usr/bin/env node
// LeifUI Schwarm – parallele autonome Testpersonen über eine Matrix aus Apps, Aufgaben, Personas und Vorwissen.
//
//   leifui schwarm [--app eigene-app.mjs] [--apps super-productivity,todomvc-react] [--aufgaben …]
//                  [--stufe smoke|standard|tief] [--personen …] [--alter 18,30,65] [--parallel 3]
//                  [--modell sonnet] [--geraet handy] [--hand rechts] [--trocken] [--bestaetigen]
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { fehlerText } from "./fehler-kurz.mjs";
import { GERAETE_MM, daumenkarteSvg, kennzahlen } from "./bedienung-regeln.mjs";
import { claudeEntscheider, entdeckeLauf } from "./entdecken.mjs";
import { speicherEntscheider } from "./ki-speicher.mjs";
import { laufAuswerten } from "./entdecken-regeln.mjs";
import { berichtBasis, playwrightModul } from "./orte.mjs";
import { browserStarten } from "./browser-start.mjs";
import { SCHWARM_STUFEN, schwarmAuswerten, schwarmMd, schwarmPlan } from "./schwarm-regeln.mjs";
import { personaFuerAlter, personaVollstaendig, personasLaden } from "./testpersonen-regeln.mjs";
import { VERGLEICH_APPS, VERGLEICH_AUFGABEN } from "./vergleich-apps.mjs";
import { eigeneAppLaden, messeAufgabe } from "./vergleich.mjs";

const liste = (s) => (s ? s.split(",").map((x) => x.trim()).filter(Boolean) : null);

/** Wählt die Personas für die Matrix aus (--personen, --alter oder Altersliste der Stufe). */
export function personasFuerSchwarm(alle, { stufe = "smoke", personenIds = null, alterListe = null } = {}) {
  if (personenIds?.length) {
    const gewaehlt = alle.filter((p) => personenIds.includes(p.id));
    if (gewaehlt.length !== personenIds.length) {
      throw new Error(`Unbekannte Person. Bekannt: ${alle.map((p) => p.id).join(", ")}`);
    }
    return gewaehlt;
  }
  const zielAlter = alterListe?.length ? alterListe.map(Number) : SCHWARM_STUFEN[stufe]?.alter || [18, 30, 65];
  const nachAlter = new Map(alle.map((p) => [p.alter, p]));
  return zielAlter.map((a) => {
    if (!Number.isFinite(a)) throw new Error(`Ungültiges Alter „${a}“.`);
    return nachAlter.get(a) || personaVollstaendig(personaFuerAlter(a));
  });
}

function aufgabenMetaAusApps(apps, aufgaben) {
  const meta = {};
  for (const id of aufgaben) {
    for (const app of apps) {
      const def = app.aufgaben?.[id];
      if (!def) continue;
      const a = def.aufgabe || def;
      meta[id] = {
        haeufigkeit: a.haeufigkeit || meta[id]?.haeufigkeit || "woechentlich",
        kritisch: Boolean(a.kritisch || meta[id]?.kritisch),
      };
    }
  }
  return meta;
}

/**
 * Führt eine geplante Schwarm-Matrix über einen begrenzten parallelen Worker-Pool aus.
 * Jeder Lauf nutzt einen eigenen Browser-Kontext; Ergebnisse werden deterministisch sortiert.
 */
export async function schwarmAusfuehren({ browser, apps, aufgaben, personas, stufe = "smoke", vorwissen = null, wiederholungen = null,
  parallel = 3, entscheider, geraet = "handy", hand = "rechts", maxSchritte = null, streuung = true, seed = 1, netz = "app",
  bilderOrdner = null, kartenOrdner = null, bisFertig = false, log = () => {} } = {}) {
  const startMs = Date.now();
  const plan = schwarmPlan({ stufe, apps, aufgaben, personas, vorwissen, wiederholungen, maxSchritte, seed });
  const appMap = new Map(apps.map((a) => [a.id, a]));

  // Idealweg je (app, aufgabe) vorab einmalig messen.
  const idealMap = new Map();
  for (const app of apps) {
    for (const aufgabe of aufgaben) {
      if (!app.aufgaben?.[aufgabe]) continue;
      try {
        idealMap.set(`${app.id}|${aufgabe}`, (await messeAufgabe(browser, app, aufgabe, { geraet, hand, netz })).kennzahlen);
      } catch (e) {
        log(`Idealweg ${app.name} · ${aufgabe}: ${e.message}`);
      }
    }
  }

  const laeufe = new Array(plan.zellen.length);
  let cursor = 0;
  const workerAnzahl = Math.max(1, Math.min(Number(parallel) || 1, plan.zellen.length));

  const worker = async () => {
    const malSeite = await browser.newPage();
    try {
      while (true) {
        const idx = cursor++;
        if (idx >= plan.zellen.length) break;
        const zelle = plan.zellen[idx];
        const app = appMap.get(zelle.appId);
        const ideal = idealMap.get(`${app.id}|${zelle.aufgabe}`) || null;
        const meta = { id: app.id, name: app.name, ...(app.eigene ? { eigene: true } : {}) };
        log(`[${idx + 1}/${plan.zellen.length}] ${app.name} · ${zelle.aufgabe} · ${zelle.persona.name} (${zelle.vorwissen})`);
        try {
          const lauf = await entdeckeLauf({
            browser, app, aufgabe: zelle.aufgabe, persona: zelle.persona, entscheider,
            geraet, hand, maxSchritte: zelle.maxSchritte, streuung, seed: zelle.seed,
            vorwissen: zelle.vorwissen, netz, malSeite, bilderOrdner, name: zelle.zelleId, bisFertig, log,
          });
          const auswertung = laufAuswerten(lauf, ideal);
          laeufe[idx] = {
            zelleId: zelle.zelleId, app: meta, aufgabe: zelle.aufgabe,
            persona: { id: zelle.persona.id, name: zelle.persona.name, alter: zelle.persona.alter },
            vorwissen: zelle.vorwissen, wiederholung: zelle.wiederholung,
            ...lauf, ideal, auswertung,
          };
          log(`  → ${auswertung.erreicht ? "erreicht" : `nicht erreicht (${auswertung.abbruch})`}, ${auswertung.schritte} Schritte, Wirkungsgrad ${auswertung.wirkungsgrad ?? "–"}`);
        } catch (e) {
          const grund = String(e?.message || e).split("\n")[0];
          laeufe[idx] = {
            zelleId: zelle.zelleId, app: meta, aufgabe: zelle.aufgabe,
            persona: { id: zelle.persona.id, name: zelle.persona.name, alter: zelle.persona.alter },
            vorwissen: zelle.vorwissen, wiederholung: zelle.wiederholung,
            erreicht: false, abbruch: `Lauf abgebrochen: ${grund}`, verlauf: [], geseheneElemente: [],
            auswertung: laufAuswerten({ erreicht: false, abbruch: "Lauf abgebrochen", verlauf: [] }),
          };
          log(`  ✗ ${grund}`);
        }
      }
    } finally {
      await malSeite.close().catch(() => {});
    }
  };

  await Promise.all(Array.from({ length: workerAnzahl }, () => worker()));

  const karten = [];
  for (const app of apps) {
    for (const aufgabe of aufgaben) {
      const gruppe = laeufe.filter((l) => l.app.id === app.id && l.aufgabe === aufgabe);
      if (!gruppe.length) continue;
      const gesamtProtokoll = gruppe.flatMap((l) => l.protokoll || []);
      const k = gesamtProtokoll.length ? kennzahlen(gesamtProtokoll, { geraet, hand }) : { taps: 0, daumenwegMm: 0, umgreifen: 0, tapListe: [] };
      const svg = daumenkarteSvg(k, { geraet, hand, titel: `${app.name} · ${aufgabe} (${gruppe.length} Tester)` });
      const datei = `${app.id}-${aufgabe}.svg`;
      if (kartenOrdner) writeFileSync(path.join(kartenOrdner, datei), svg);
      karten.push({ appId: app.id, aufgabe, datei, svg });
    }
  }

  const auswertung = schwarmAuswerten(laeufe, {
    aufgabenMeta: aufgabenMetaAusApps(apps, aufgaben),
    dauerSekunden: (Date.now() - startMs) / 1000,
  });

  return { plan, laeufe, auswertung, karten };
}

function budgetText(plan) {
  const b = plan.budget;
  return [
    `Schwarm-Stufe: ${plan.stufe} · ${b.testerAnzahl} Tester-Läufe · max. ${b.schritteMaxGesamt} Schritte`,
    `Geschätzte KI-Kosten: ca. ${b.schaetzungTypUsd.toFixed(2)} USD (Spanne ${b.schaetzungMinUsd.toFixed(2)}–${b.schaetzungMaxUsd.toFixed(2)} USD)`,
  ].join("\n");
}

async function main() {
  const { values: o } = parseArgs({
    options: {
      app: { type: "string" }, apps: { type: "string" }, aufgaben: { type: "string" },
      stufe: { type: "string", default: "smoke" }, personen: { type: "string" }, alter: { type: "string" },
      vorwissen: { type: "string" }, wiederholungen: { type: "string" }, "max-schritte": { type: "string" },
      parallel: { type: "string", default: "3" }, modell: { type: "string", default: "sonnet" }, speicher: { type: "string", default: "aus" },
      geraet: { type: "string", default: "handy" }, hand: { type: "string", default: "rechts" },
      streuung: { type: "string", default: "an" }, seed: { type: "string", default: "1" },
      netz: { type: "string", default: "app" }, ausgabe: { type: "string" },
      trocken: { type: "boolean", default: false }, bestaetigen: { type: "boolean", default: false },
      hilfe: { type: "boolean", short: "h" },
    },
  });

  const alle = (await personasLaden()).personas.map(personaVollstaendig);
  if (o.hilfe) {
    console.log(`leifui schwarm – parallele autonome Testpersonen (Phase 3)

Stufen: smoke (6 Tester), standard (24 Tester, --bestaetigen), tief (60+ Tester, --bestaetigen)
Apps: ${VERGLEICH_APPS.map((a) => a.id).join(", ")} (eigene mit --app datei.mjs)
Aufgaben: ${Object.keys(VERGLEICH_AUFGABEN).join(", ")} (oder Aufgaben aus dem App-Modul)
Personen: ${alle.map((p) => p.id).join(", ")} (oder --alter 18,30,65)

  --parallel n       gleichzeitige Browser-Worker (Standard 3)
  --trocken          nur Matrix & Budget anzeigen, nichts ausführen
  --bestaetigen      für standard/tief erforderlich
  --ausgabe ordner   Standard <berichte>/schwarm`);
    return;
  }

  if (!SCHWARM_STUFEN[o.stufe]) throw new Error(`Unbekannte Stufe „${o.stufe}“. Möglich: ${Object.keys(SCHWARM_STUFEN).join(", ")}`);
  if (!GERAETE_MM[o.geraet]) throw new Error(`Unbekanntes Gerät „${o.geraet}“.`);

  const wahl = liste(o.apps);
  const fremde = wahl ? VERGLEICH_APPS.filter((a) => wahl.includes(a.id)) : (o.app ? [] : VERGLEICH_APPS);
  const eigene = [];
  for (const d of liste(o.app) || []) eigene.push(await eigeneAppLaden(d));
  const apps = [...eigene, ...fremde];
  if (!apps.length) throw new Error("Keine App gewählt.");

  const verfuegbar = [...new Set(apps.flatMap((a) => Object.keys(a.aufgaben || {})))];
  const aufgaben = liste(o.aufgaben) || verfuegbar.slice(0, SCHWARM_STUFEN[o.stufe].maxAufgaben);
  const personen = personasFuerSchwarm(alle, { stufe: o.stufe, personenIds: liste(o.personen), alterListe: liste(o.alter) });
  const vorwissen = liste(o.vorwissen);
  const wiederholungen = o.wiederholungen ? Number(o.wiederholungen) : null;
  const maxSchritte = o["max-schritte"] ? Number(o["max-schritte"]) : null;
  const seed = Number(o.seed);

  const vorschau = schwarmPlan({ stufe: o.stufe, apps, aufgaben, personas: personen, vorwissen, wiederholungen, maxSchritte, seed });
  if (o.trocken) {
    console.log(budgetText(vorschau));
    console.log(`Aufgaben: ${aufgaben.join(", ")}`);
    console.log(`Personas: ${personen.map((p) => `${p.name} (${p.alter})`).join(", ")}`);
    return;
  }
  if (vorschau.budget.bestaetigungNoetig && !o.bestaetigen) {
    console.error(`${budgetText(vorschau)}\nFür Stufe „${o.stufe}“ bitte mit --bestaetigen starten.`);
    process.exit(1);
  }

  const ordner = path.resolve(o.ausgabe || path.join(berichtBasis(), "schwarm"));
  const bilderOrdner = path.join(ordner, "schritte");
  const kartenOrdner = path.join(ordner, "karten");
  mkdirSync(bilderOrdner, { recursive: true });
  mkdirSync(kartenOrdner, { recursive: true });

  const stopps = [];
  const { chromium } = await import(playwrightModul() || "@playwright/test");
  const browser = await browserStarten(chromium);
  let ergebnis;
  try {
    for (const app of apps) if (app.starten) stopps.push(await app.starten());
    ergebnis = await schwarmAusfuehren({
      browser, apps, aufgaben, personas: personen, stufe: o.stufe, vorwissen, wiederholungen,
      parallel: Number(o.parallel), entscheider: o.speicher === "an" ? speicherEntscheider(claudeEntscheider({ modell: o.modell }), { modell: o.modell }) : claudeEntscheider({ modell: o.modell }),
      geraet: o.geraet, hand: o.hand, maxSchritte, streuung: o.streuung !== "aus",
      seed, netz: o.netz, bilderOrdner, kartenOrdner, bisFertig: true, log: (t) => console.log(t),
    });
  } finally {
    await browser.close();
    for (const s of stopps) await s?.();
  }

  const bedingungen = [
    `Stufe: ${o.stufe} · Modell: ${o.modell} über Claude Code (ohne Werkzeuge) · parallel: ${o.parallel}`,
    `Gerät: ${o.geraet}, Hand ${o.hand} · Fingerstreuung ${o.streuung === "aus" ? "aus" : "an"} · Seed ${seed} · Netz: ${o.netz}`,
  ];
  const md = schwarmMd(ergebnis.auswertung, { bedingungen });
  writeFileSync(path.join(ordner, "bericht.md"), md);
  writeFileSync(path.join(ordner, "schwarm.json"), `${JSON.stringify({ erstellt: new Date().toISOString(), bedingungen, ...ergebnis }, null, 2)}\n`);
  console.log(`\nBericht: ${path.join(ordner, "bericht.md")} (Kosten ${ergebnis.auswertung.kosten.kostenUsd.toFixed(4)} USD)`);
}

if (process.argv[1]?.endsWith("schwarm.mjs")) {
  main().catch((e) => { console.error(fehlerText(e)); process.exit(2); });
}
