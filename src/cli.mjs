#!/usr/bin/env node
// LeifUI Tools – ein Befehl für alles:  leifui <befehl> [optionen]
// Jeder Befehl startet das zugehörige Skript als eigenen Node-Prozess (gleiche Optionen wie dort).
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { SRC, skriptArgumente } from "./orte.mjs";

export const BEFEHLE = {
  konzept: ["konzept.mjs", "Programmkonzept auf Design, Benutzer, Charakter, Konsequenz prüfen und in Runden verbessern (<datei.md> [--autonom])"],
  soll: ["soll.mjs", "Gebaute Oberfläche gegen die Sollwerte eines Konzepts messen (<konzept.md> --url <adresse> | --sitzung)"],
  pruefen: ["testpersonen-browser-pruefung.mjs", "Seiten wie Testpersonen prüfen (--url …, --ordner …, --persona …, --geraet …)"],
  projekt: ["projekt.mjs", "Sprachen und Teile eines Projekts erkennen, starten und prüfen, auch gemischt ([ordner] [--pruefen] [--start \"…\"])"],
  android: ["android-pruefung.mjs", "native Android-App per adb prüfen (--paket …; ohne Gerät: --dump datei.xml)"],
  windows: ["windows-pruefung.mjs", "native Windows-App per UI Automation prüfen (--liste | --titel … | --prozess … | --dump datei.json)"],
  vorbilder: ["leifui-vorbilder.mjs", "an guten Apps lernen, was üblich ist (schreibt daten/vorbilder-gelernt.json)"],
  ki: ["testpersonen-ki.mjs", "Claude spielt die Personas anhand des letzten Laufs"],
  kalibrieren: ["testpersonen-kalibrieren.mjs", "Simulation mit echten Testpersonen abgleichen"],
  profil: ["leifui-profil.mjs", "Projektprofil leifui.json zeigen, setzen, Empfehlungen entscheiden"],
  ziele: ["ziele.mjs", "Designziel-Profile anzeigen oder mischen (z. B. ultra-minimal:70,verspielt:30)"],
  ausrichtung: ["ausrichtung.mjs", "Mitten, Kanten und Raster messen, Korrekturen ausprobieren, mitlernen (--url … | --sitzung | --gelernt | --passt <kennung>)"],
  formular: ["formular.mjs", "Eingabefelder prüfen: Handytastatur, Autofill, Beschriftung, Verhalten bei Fehlern (--url … | --sitzung)"],
  sehen: ["sehen.mjs", "Mit anderen Augen: Farbfehlsicht, Star, Sonne, dunkel, Daumenzonen; nennt Ersatzfarben und zu breite Elemente (--url … | --sitzung)"],
  synthese: ["synthese.mjs", "Sensibilitätstest: 17 synthetische Fehler (Design, Formulare, Sehen) injizieren und Recall messen"],
  vertiefen: ["vertiefen.mjs", "Gewählte Variante gezielt verfeinern (Auftrag + Sperrklinken-UI-Test)"],
  urteil: ["urteil.mjs", "Menschliches Paarurteil lokal speichern und Selbststabilität messen"],
  diff: ["layout-diff.mjs", "Semantischer Layout-Diff zwischen zwei Snapshots (verschwunden, abgeschnitten, überlappt, verschoben)"],
  update: ["update.mjs", "Auf neue GitHub-Release-Version prüfen und sicheren Update-Befehl zeigen"],
  vergleich: ["vergleich.mjs", "Kernaufgaben in frei zugänglichen Web-Apps messen, eigene App im selben Lauf (--app …, --wiederholungen 5)"],
  entdecken: ["entdecken.mjs", "KI-Testpersonen finden den Weg zu einer Aufgabe selbst (--app …, --personen …, --modell sonnet)"],
  schwarm: ["schwarm.mjs", "Paralleler Tester-Schwarm über Matrix und Stufen (--stufe smoke|standard|tief, --trocken)"],
  abgleich: ["abgleich.mjs", "Einmalig beobachtete Menschen gegen Messkern und KI-Testpersonen abgleichen (--beobachtungen ordner)"],
  verbesserung: ["verbesserung.mjs", "Vorher/nachher messen, Rückschritte sperren (--app …, --vorher-messen; Exit 1 bei Verschlechterung)"],
  erkunden: ["erkunder.mjs", "App durchklicken: Bildschirme, Wege, Inkonsistenzen (--url … | --android <paket>)"],
  varianten: ["varianten.mjs", "10–20 Entwürfe bewerten und einordnen (<ordner> | --urls a,b,c; --ziel …, --anbieter auto, --schweizer)"],
  stelle: ["stelle.mjs", "Punkt im Bild (--x --y in %) → Element, Selektor, Stil (--url … | --android <paket>)"],
  atelier: ["atelier.mjs", "Mehrere Designs entwerfen, vergleichen, durchklicken, mit Selbstkritik verbessern (ohne Angabe: Fenster; hilfe: alle Befehle)"],
  ui: ["ui.mjs", "LeifUI Studio starten: Dual-Emulator (390 Touch + 1280 Desktop), Live-Audit, KI-Varianten (--port, --offen)"],
  mission: ["mission.mjs", "Autonome KI-Mission starten (Zweck, Zielgruppe, Aufgaben -> Tester-Flotte + Dashboard)"],
  bericht: ["bericht.mjs", "Gesamtbericht der eigenen App: Marktposition, Schwachstellen, Vorschläge (--url … | --android <paket> | --bild …)"],
  doctor: ["doctor.mjs", "Installation prüfen und Lösungen nennen (--json, --report, --ohne-optional)"],
  init: ["init.mjs", "Projektprofil leifui.json und MCP-Einrichtung anlegen (--ziel …, --mcp)"],
  anmelden: ["anmelden.mjs", "Browser für einmalige Anmeldung öffnen und Sitzung speichern (--url … --ausgabe .leifui/auth.json)"],
  datenschutz: ["datenschutz.mjs", "Repo/PR auf Secrets, private Pfade und Bilder prüfen (--ordner ., --json)"],
  mcp: ["leifui-mcp.mjs", "MCP-Server für Claude Code, Codex und Gemini CLI (stdio)"],
};

export function paketVersion() {
  try {
    return JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version || "0.0.0";
  } catch { return "0.0.0"; }
}

const GRUPPEN = [
  ["Start & Oberfläche", ["init", "atelier", "ui", "doctor", "profil", "anmelden"]],
  ["Bedienbarkeit messen", ["pruefen", "projekt", "ausrichtung", "formular", "sehen", "vergleich", "entdecken", "schwarm", "verbesserung", "abgleich", "erkunden"]],
  ["Design, Varianten & Konzept", ["ziele", "varianten", "vertiefen", "bericht", "urteil", "mission", "konzept", "soll"]],
  ["Werkzeuge & Plattformen", ["stelle", "diff", "android", "windows", "vorbilder", "ki", "kalibrieren", "synthese", "datenschutz", "update", "mcp"]],
];

export function hilfe() {
  const zeilen = [
    `LeifUI Tools v${paketVersion()} – Apps prüfen wie echte Testpersonen`,
    "",
    "Aufruf: leifui <befehl> [optionen]  |  leifui --version",
  ];
  const gezeigt = new Set();
  for (const [titel, keys] of GRUPPEN) {
    zeilen.push("", `${titel}:`);
    for (const k of keys) {
      if (!BEFEHLE[k]) continue;
      gezeigt.add(k);
      zeilen.push(`  ${k.padEnd(13)} ${BEFEHLE[k][1]}`);
    }
  }
  const rest = Object.keys(BEFEHLE).filter((k) => !gezeigt.has(k));
  if (rest.length) {
    zeilen.push("", "Weitere:");
    for (const k of rest) zeilen.push(`  ${k.padEnd(13)} ${BEFEHLE[k][1]}`);
  }
  zeilen.push(
    "",
    "Beispiele:",
    "  leifui init --mcp",
    "  leifui ui --offen",
    "  leifui pruefen --url https://example.org --persona alle",
    "Anleitung: LIESMICH.md",
  );
  return zeilen.join("\n");
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.join(SRC, "cli.mjs") || process.argv[1]?.endsWith("leifui")) {
  const [befehl, ...rest] = process.argv.slice(2);
  if (befehl === "--version" || befehl === "-v" || befehl === "version") { console.log(`leifui-tools v${paketVersion()}`); process.exit(0); }
  if (!befehl || befehl === "hilfe" || befehl === "--help" || befehl === "-h") { console.log(hilfe()); process.exit(befehl ? 0 : 1); }
  const eintrag = BEFEHLE[befehl];
  if (!eintrag) { console.error(`Unbekannter Befehl „${befehl}“.\n\n${hilfe()}`); process.exit(2); }
  const kind = spawn(process.execPath, skriptArgumente(eintrag[0], rest), { stdio: "inherit" });
  for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => kind.kill(s));
  kind.on("close", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
}
