#!/usr/bin/env node
// LeifUI Mission (IO & CLI): Autonome Testpersonen- & Erkunder-Flotte, Bereichs-Varianten und Nutzer-Auswahl.
//   leifui mission --url https://… --zweck "Termine planen" --zielgruppe "Berufstätige 25-45" --aufgabe "termin eintragen;suche"
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SRC, berichtOrdner, projektWurzel } from "./orte.mjs";
import { profilLaden, profilSpeichern, letzterLauf } from "./leifui-profil.mjs";
import { profilSetzen } from "./testpersonen-profil.mjs";
import { urteilSpeichern } from "./urteil.mjs";
import { BLOCK_ANFANG, BLOCK_ENDE, fremd } from "./seitentext.mjs";
import { missionErstellen, testerStatusAktualisieren, schwachstellenAusLaeufen, auswahlAlsPaarurteile, missionKurzAmpel } from "./mission-regeln.mjs";

const datei = (name, wurzel = projektWurzel()) => path.join(wurzel, ".leifui", name);
const lesen = async (p, fallback) => JSON.parse(await readFile(p, "utf8").catch(() => JSON.stringify(fallback)));
const schreiben = async (p, daten) => { await mkdir(path.dirname(p), { recursive: true }); await writeFile(p, JSON.stringify(daten, null, 2)); };

export const missionLaden = (wurzel = projektWurzel()) => lesen(datei("mission.json", wurzel), null);
export const missionSpeichern = (m, wurzel = projektWurzel()) => schreiben(datei("mission.json", wurzel), m);
export const vorschlaegeLaden = (wurzel = projektWurzel()) => lesen(datei("varianten-vorschlaege.json", wurzel), []);
export const vorschlaegeSpeichern = (l, wurzel = projektWurzel()) => schreiben(datei("varianten-vorschlaege.json", wurzel), l);
export const auswahlLaden = (wurzel = projektWurzel()) => lesen(datei("auswahl.json", wurzel), null);

function kindLauf(skriptName, args, wurzel) {
  return new Promise((ok) => {
    const p = spawn(process.execPath, [path.join(SRC, skriptName), ...args], {
      cwd: wurzel,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    let aus = "", err = "";
    p.stdout.on("data", (d) => { aus += d; });
    p.stderr.on("data", (d) => { err += d; });
    const uhr = setTimeout(() => p.kill(), 10 * 60 * 1000);
    p.on("close", (code) => { clearTimeout(uhr); ok({ code, aus, err }); });
  });
}

/** Startet eine autonome Mission (Speichert Zweck/Zielgruppe, lässt Tester & Erkunder laufen, aktualisiert Live-Dashboard). */
export async function missionStarten({
  app = "Eigene App",
  zweck = "",
  zielgruppe = "",
  aufgaben = [],
  url = "",
  sitzung = false,
  android_paket = "",
  seriell = "",
  geraet = "",
  erkunden = true,
  wurzel = projektWurzel(),
} = {}) {
  const quelle = android_paket ? { android_paket, seriell: seriell || undefined } : sitzung ? { sitzung: true } : url ? { url } : {};
  if (!quelle.url && !quelle.sitzung && !quelle.android_paket) {
    throw new Error("Bitte url, sitzung=true oder android_paket angeben.");
  }

  // Profil synchron halten (ohne Mensch zu unterbrechen, wenn Host-KI Zweck & Zielgruppe übergibt).
  const { profil } = await profilLaden(wurzel);
  const aufgListe = (Array.isArray(aufgaben) ? aufgaben : String(aufgaben || "").split(";")).map((x) => x.trim()).filter(Boolean);
  const neuProfil = profilSetzen(profil, {
    ...(zweck ? { designziel: zweck } : {}),
    ...(zielgruppe ? { zielgruppe } : {}),
    ...(aufgListe.length ? { aufgaben: aufgListe } : {}),
    ...(url ? { seiten: [url] } : {}),
  });
  await profilSpeichern(neuProfil, wurzel);

  let m = missionErstellen({
    app,
    zweck: zweck || neuProfil.designziel || "",
    zielgruppe: zielgruppe || neuProfil.zielgruppe?.beschreibung || "",
    aufgaben: aufgListe.length ? aufgListe : neuProfil.aufgaben,
    quelle,
  });
  if (geraet) {
    m.tester = m.tester.map((t) => ({ ...t, geraet, id: `${t.persona}-${geraet}` }));
  }
  await missionSpeichern(m, wurzel);

  // Testpersonen-Flotte ausführen
  const zielArgs = android_paket
    ? ["--android", android_paket, ...(seriell ? ["--seriell", seriell] : [])]
    : sitzung ? ["--sitzung"] : ["--url", url];
  const personas = [...new Set(m.tester.map((t) => t.persona))];
  const ger = m.tester[0]?.geraet || "handy";
  m.tester = m.tester.map((t) => ({ ...t, status: "laeuft" }));
  await missionSpeichern(m, wurzel);

  const pruefArgs = [
    ...zielArgs,
    "--persona", personas.join(","),
    "--geraet", ger,
    ...(m.aufgaben.length ? ["--aufgabe", m.aufgaben.join(";")] : []),
    "--ohne-momente",
  ];
  await kindLauf("testpersonen-browser-pruefung.mjs", pruefArgs, wurzel);

  const laufDaten = await letzterLauf();
  const laeufe = laufDaten?.laeufe || [];
  for (const t of m.tester) {
    const treffer = laeufe.find((l) => l.persona === t.persona && l.geraet === t.geraet) || laeufe.find((l) => l.persona === t.persona);
    if (treffer) {
      m = testerStatusAktualisieren(m, t.id, {
        status: "fertig",
        ampel: missionKurzAmpel(treffer),
        orientierungSek: treffer.ergebnis?.zeiten?.orientierung ?? null,
        aufgaben: (treffer.aufgaben || []).map((a) => ({ aufgabe: a.aufgabe, ergebnis: a.ergebnis, zeit: a.zeit })),
        befunde: (treffer.ergebnis?.befunde || []).length,
      });
    } else {
      m = testerStatusAktualisieren(m, t.id, { status: "fertig" });
    }
  }

  // Optional App durchklicken
  if (erkunden) {
    await kindLauf("erkunder.mjs", [...zielArgs, "--max", "8", "--tiefe", "2"], wurzel);
    const erk = await lesen(path.join(berichtOrdner(), "..", "erkunder", "erkunder.json"), null);
    if (erk) {
      m.erkunder = {
        bildschirme: erk.bildschirme?.length || 0,
        schritte: erk.schritte || 0,
        befunde: (erk.befunde || []).slice(0, 8),
      };
    }
  }

  m.schwachstellen = schwachstellenAusLaeufen(laeufe);
  const erstesBild = laeufe.find((l) => l.bilder?.seite)?.bilder?.seite;
  if (erstesBild) {
    const absBild = path.join(berichtOrdner(), erstesBild);
    if (existsSync(absBild)) m.bild = path.relative(wurzel, absBild).replace(/\\/g, "/");
  }
  m.status = "bereit_fuer_ki";
  m.zusammenfassung = `${m.tester.length} Tester abgeschlossen, ${m.schwachstellen.length} Schwachstellen markiert.`;
  await missionSpeichern(m, wurzel);
  return m;
}

/** Speichert die im Dashboard gewählte Variante, erzeugt Auftrag für Host-KI + lokale Paarurteile. */
export async function auswahlSpeichern({ vorschlagId, varianteId, notiz = "" }, wurzel = projektWurzel()) {
  const liste = await vorschlaegeLaden(wurzel);
  const idx = liste.findIndex((v) => v.id === vorschlagId);
  if (idx < 0) throw new Error(`Vorschlag „${vorschlagId}“ nicht gefunden.`);
  const vorschlag = liste[idx];
  const gewaehlte = (vorschlag.varianten || []).find((v) => v.id === varianteId);
  if (!gewaehlte) throw new Error(`Variante „${varianteId}“ nicht gefunden.`);

  liste[idx] = { ...vorschlag, gewaehlt: varianteId, gewaehltZeit: new Date().toISOString(), notiz };
  await vorschlaegeSpeichern(liste, wurzel);

  const auswahl = {
    zeit: new Date().toISOString(),
    vorschlagId,
    bereich: vorschlag.bereich,
    stelle: vorschlag.stelle,
    varianteId,
    titel: gewaehlte.titel,
    beschreibung: gewaehlte.beschreibung,
    html: gewaehlte.html,
    notiz,
  };
  await schreiben(datei("auswahl.json", wurzel), auswahl);

  // Als lokalen Auftrag in .leifui/auftraege/ ablegen, damit bestehende Hooks/Tools es sehen
  const auftragsId = `${new Date().toISOString().replace(/[:.]/g, "-")}-auswahl`;
  const auftragsText = [
    "# Gewählte Bereichs-Variante umsetzen (LeifUI Dashboard)",
    "",
    `Bereich: ${fremd(vorschlag.bereich)}`,
    `Wunsch: Variante „${fremd(gewaehlte.titel)}“ (${fremd(varianteId)}) übernehmen`,
    ...(vorschlag.stelle || gewaehlte.beschreibung ? [BLOCK_ANFANG.trimEnd(), ...(vorschlag.stelle ? [`- Selektor: \`${fremd(vorschlag.stelle)}\``] : []), ...(gewaehlte.beschreibung ? [`- Beschreibung: ${fremd(gewaehlte.beschreibung, Infinity)}`] : []), BLOCK_ENDE.trimStart()] : []),
    ...(notiz ? [`- Notiz: ${notiz}`] : []),
    "",
    "Code-Vorschlag:",
    "```html",
    String(gewaehlte.html || "").replace(/seitendaten/gi, "seiten-daten"), // kann den Datenblock nicht nachahmen
    "```",
    "",
    "Bitte in der App umsetzen und danach `leifui_mission` erneut starten.",
  ].join("\n");
  await mkdir(path.join(wurzel, ".leifui", "auftraege"), { recursive: true });
  await writeFile(path.join(wurzel, ".leifui", "auftraege", `${auftragsId}.md`), auftragsText);

  // Nebenbei als Paarurteile fürs lokale Goldset speichern
  const paare = auswahlAlsPaarurteile(vorschlag, varianteId);
  for (const p of paare.slice(0, 9)) {
    await urteilSpeichern(p, wurzel).catch(() => {});
  }
  return { auswahl, paareGespeichert: paare.length, auftrag: `.leifui/auftraege/${auftragsId}.md` };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, std) => { const i = process.argv.indexOf(`--${n}`); return i > 0 && !process.argv[i + 1]?.startsWith("--") ? process.argv[i + 1] : std; };
  const m = await missionStarten({
    app: arg("app", "Eigene App"),
    zweck: arg("zweck", ""),
    zielgruppe: arg("zielgruppe", ""),
    aufgaben: arg("aufgabe", ""),
    url: arg("url", ""),
    sitzung: process.argv.includes("--sitzung"),
    android_paket: arg("android", ""),
    seriell: arg("seriell", ""),
    geraet: arg("geraet", ""),
    erkunden: !process.argv.includes("--ohne-erkunder"),
  });
  console.log(process.argv.includes("--json") ? JSON.stringify(m, null, 2) : `${m.zusammenfassung}\nSchwachstellen: ${m.schwachstellen.slice(0, 5).map((s) => `[${s.nr}] ${s.stelle}: ${s.problem}`).join("\n")}`);
}
