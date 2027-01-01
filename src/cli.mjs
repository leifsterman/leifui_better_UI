#!/usr/bin/env node
// LeifUI Tools – ein Befehl für alles:  leifui <befehl> [optionen]
// Jeder Befehl startet das zugehörige Skript als eigenen Node-Prozess (gleiche Optionen wie dort).
import { spawn } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { skriptArgumente } from "./orte.mjs";

export const BEFEHLE = {
  ablauf: ["ablauf.mjs", "Fester Ablauf durch alle Prüfungen: zeigt den Stand, schlägt den nächsten Schritt vor, Kostenloses läuft auf Wunsch allein (--weiter, --alle)"],
  flackern: ["flackern.mjs", "Start einer App auf Handy/Emulator oder im Browser aufnehmen und Flackern finden (--paket … | --url … | --video …, --dunkel)"],
  gedaechtnis: ["gedaechtnis.mjs", "Testagent mit Ortsgedächtnis: merkt sich Knopfplätze, rechnet Umlernzeit, nennt schwer Verständliches (--url … | --sitzung)"],
  optimieren: ["optimieren.mjs", "Optimierungskreislauf: eine kleine Änderung, --pruefen nimmt sie nur ohne Verlust und mit mehr Verständlichkeit an"],
  autopilot: ["autopilot.mjs", "Verbessert eine App von allein in einer Kopie: Auftrag, Programmier-Agent, Sperre; nur Bestandenes landet im Patch [kostet KI]"],
  konzept: ["konzept.mjs", "Programmkonzept auf Design, Benutzer, Charakter, Konsequenz prüfen und in Runden verbessern (<datei.md> [--autonom])"],
  soll: ["soll.mjs", "Gebaute Oberfläche gegen die Sollwerte eines Konzepts messen (<konzept.md> --url <adresse> | --sitzung)"],
  basis: ["basis.mjs", "Erst Impeccable (Paul Bakaus, Apache-2.0, lädt das Original von npm), darüber LeifUI, ein Bericht ([dateien|ordner] --url …)"],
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
  raum: ["raum.mjs", "Leerraum, Nähe und Knopfgrößen je Gerät: Handy, Tablet, Laptop, PC (--url … | --sitzung | --regeln)"],
  formular: ["formular.mjs", "Eingabefelder prüfen: Handytastatur, Autofill, Beschriftung, Verhalten bei Fehlern (--url … | --sitzung)"],
  sehen: ["sehen.mjs", "Mit anderen Augen: Farbfehlsicht, Star, Sonne, dunkel, Daumenzonen; nennt Ersatzfarben und zu breite Elemente (--url … | --sitzung)"],
  kontrast: ["kontrast.mjs", "Was zieht den Blick und wodurch: Hauptaktion hervorheben, Konkurrenz glätten, Rauschen finden (--url … | --sitzung, --haupt <selektor>)"],
  aehnlichkeit: ["aehnlichkeit.mjs", "Seiten übereinanderlegen und abspielen: Was bleibt stehen, was springt, welcher Übergang passt (--ansichten <json> | --urls a,b | --url … | --sitzung)"],
  synthese: ["synthese.mjs", "Sensibilitätstest: 17 synthetische Fehler (Design, Formulare, Sehen) injizieren und Recall messen"],
  vertiefen: ["vertiefen.mjs", "Gewählte Variante gezielt verfeinern (Auftrag + Sperrklinken-UI-Test)"],
  urteil: ["urteil.mjs", "Menschliches Paarurteil lokal speichern und Selbststabilität messen"],
  diff: ["layout-diff.mjs", "Semantischer Layout-Diff zwischen zwei Snapshots (verschwunden, abgeschnitten, überlappt, verschoben)"],
  update: ["update.mjs", "Auf neue GitHub-Release-Version prüfen und sicheren Update-Befehl zeigen"],
  vergleich: ["vergleich.mjs", "Kernaufgaben in frei zugänglichen Web-Apps messen, eigene App im selben Lauf (--app …, --wiederholungen 5)"],
  entdecken: ["entdecken.mjs", "KI-Testpersonen finden den Weg zu einer Aufgabe selbst (--app …, --personen …, --modell sonnet)"],
  schwarm: ["schwarm.mjs", "Paralleler Tester-Schwarm über Matrix und Stufen (--stufe smoke|standard|tief, --trocken)"],
  messlatte: ["messlatte.mjs", "Eingebaute Fehler und A/A-Lauf: Was findet der Tester-Schwarm? (--app …, --fehler …, --nachweis)"],
  abgleich: ["abgleich.mjs", "Einmalig beobachtete Menschen gegen Messkern und KI-Testpersonen abgleichen (--beobachtungen ordner)"],
  verbesserung: ["verbesserung.mjs", "Vorher/nachher messen, Rückschritte sperren (--app …, --vorher-messen; Exit 1 bei Verschlechterung)"],
  erkunden: ["erkunder.mjs", "App durchklicken: Bildschirme, Wege, Inkonsistenzen (--url … | --android <paket>)"],
  varianten: ["varianten.mjs", "10–20 Entwürfe bewerten und einordnen (<ordner> | --urls a,b,c; --ziel …, --anbieter auto, --schweizer)"],
  stelle: ["stelle.mjs", "Punkt im Bild (--x --y in %) → Element, Selektor, Stil (--url … | --android <paket>)"],
  app: ["app.mjs", "LeifUI als eigenes Fenster öffnen, Projekte in ~/LeifUI (--installieren: Startsymbol)"],
  verfahren: ["verfahren.mjs", "Design nach festem Ablauf: Claude, GPT und Gemini entwerfen, Browser und Impeccable messen, blinde Jury, du wählst"],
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

// Kurze Optionen je Befehl. Befehle mit eigener Hilfe (parseArgs „hilfe“, Atelier) erklären sich selbst.
const SELBST_HILFE = new Set(["app", "verfahren", "atelier", "abgleich", "entdecken", "schwarm", "messlatte", "verbesserung", "vergleich"]);
const OPTIONEN = {
  autopilot: '[--runden 3] [--sitzung | --seite index.html] [--modell haiku] [--urteil] [--test "npm test"] [--neu]',
  gedaechtnis: "--url <adresse> | --sitzung   [--nur-lesen] [--json]",
  optimieren: '--url <adresse> | --sitzung   [--pruefen] [--datei <geändert> …] [--urteil [--modell <ollama-modell>]] [--umbau] [--test "npm test"] [--neu]',
  ablauf: "[--url <adresse>] [--paket <android-paket>]   [--weiter | --alle | --schritt <id> | --neu]",
  flackern: "--paket <paket> | --url <adresse> | --video <datei>   [--dunkel] [--sekunden 6] [--geraet-id <id>] [--json] [--ausgabe <ordner>]",
  basis: `[dateien|ordner …] [--url <a,b>] [--nur-basis] [--json] [--ausgabe <ordner>]
  Weitere Schalter (--persona, --geraet, --aufgabe …) gehen an „pruefen“.
  Ohne Angabe gilt leifui.json „lokal“. Impeccable selbst einrichten: npx impeccable install`,
  pruefen: `--url <a,b> | --ordner <dir> | --android <paket>   was geprüft wird (sonst leifui.json „lokal“)
  --persona <id,…|alle> · --alter 12,70 · --geraet handy|desktop   wer und womit
  --aufgabe "suche;kontakt"        Aufgaben, die erste ist die Kernaufgabe
  --alle-seiten [12]               eigene Website durchgehen, je Vorlage eine Seite
  --name vorher · --vergleich vorher · --varianten     Fassungen vergleichen
  --baseline <datei> --nur-neu --blockieren · --baseline-schreiben <datei>   nur Neues melden (CI)
  --oeffentlich                    Bericht ohne Bilder und lokale Adressen
  --parallel n · --ohne-cache · --schnell · --ohne-momente · --ohne-formulare · --ohne-axe
  --ohne-bedienen                  lokale Seiten nur ansehen, nicht ausprobieren
                                   (Alle löschen, leere Eingabe, Enter, E-Mail, Doppelklick …)`,
  projekt: `[ordner]                       nur erkennen, nichts starten
  --pruefen                        starten, Oberflächen prüfen, alles wieder beenden
  --teil 1,3 · --start "<befehl>" --port 8080 · --warten 120 · --paket <android-paket> · --json
  Weitere Schalter (--persona, --geraet, --aufgabe …) gehen an die Prüfung.`,
  ausrichtung: `--url <http(s)://…|file://…> | --sitzung   [--geraet handy|desktop] [--ohne-lernen] [--json] [--ausgabe <ordner>]
  --gelernt · --passt <kennung> · --stimmt <kennung> · --vergessen <kennung>`,
  raum: `--url <http(s)://…|file://…> | --sitzung   [--geraet handy|tablet|laptop|pc|alle] [--json] [--ausgabe <ordner>]
  --regeln   nur die Sollwerte je Gerät, ohne Seite`,
  formular: "--url <http(s)://…|file://…> | --sitzung   [--geraet handy|desktop] [--nur-lesen] [--json] [--ausgabe <ordner>]",
  aehnlichkeit: `--ansichten <datei.json> | --urls <a,b,c> | --url <adresse> | --sitzung
  [--max 8] [--bereich <css>] [--geraet handy|desktop] [--mindestens 70] [--json] [--ausgabe <ordner>]`,
  kontrast: "--url <http(s)://…|file://…> | --sitzung   [--haupt <selektor>] [--geraet handy|desktop] [--json] [--ausgabe <ordner>]",
  sehen: "--url <http(s)://…|file://…> | --sitzung   [--geraet handy|desktop] [--json] [--ausgabe <ordner>]",
  erkunden: "--url <adresse> | --android <paket>   [--max 20] [--tiefe 3] [--klicks 12] [--gefaehrlich] [--auth <datei>] [--ausgabe <ordner>]",
  android: "--paket <paket> | --aktuell | --dump <datei.xml> [--bild <datei.png>] [--dichte 420]",
  windows: "--liste | --titel <fenster> | --prozess <name> | --dump <datei.json>   [--json] [--ausgabe <ordner>]",
  ui: "[--port 4177] [--offen] [--ende-nach <minuten>]",
  init: '[--ziel "…"] [--zielprofil <id>] [--stil minimal] [--zielgruppe "…"] [--url <adresse>] [--mcp] [--gitignore] [--force] [--json]',
};

export function befehlHilfe(befehl) {
  const zweck = BEFEHLE[befehl][1];
  return `leifui ${befehl} – ${zweck}\n\n${OPTIONEN[befehl] ? `Optionen:\n  ${OPTIONEN[befehl]}` : "Einzelheiten: LIESMICH.md"}`;
}

export function paketVersion() {
  try {
    return JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version || "0.0.0";
  } catch { return "0.0.0"; }
}

const GRUPPEN = [
  ["Start & Oberfläche", ["ablauf", "app", "init", "atelier", "ui", "doctor", "profil", "anmelden"]],
  ["Bedienbarkeit messen", ["basis", "pruefen", "projekt", "ausrichtung", "raum", "aehnlichkeit", "formular", "sehen", "kontrast", "vergleich", "entdecken", "schwarm", "messlatte", "verbesserung", "abgleich", "erkunden", "flackern", "gedaechtnis", "optimieren", "autopilot"]],
  ["Design, Varianten & Konzept", ["verfahren", "ziele", "varianten", "vertiefen", "bericht", "urteil", "mission", "konzept", "soll"]],
  ["Werkzeuge & Plattformen", ["stelle", "diff", "android", "windows", "vorbilder", "ki", "kalibrieren", "synthese", "datenschutz", "update", "mcp"]],
];

export function hilfe() {
  const zeilen = [
    `LeifUI Tools v${paketVersion()} – Apps prüfen wie echte Testpersonen`,
    "",
    "Aufruf: leifui <befehl> [optionen]  |  leifui --version",
    "Optionen eines Befehls: leifui <befehl> --hilfe",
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
    "  leifui verfahren \"Einkaufsliste für WGs\"",
    "  leifui init --mcp",
    "  leifui ui --offen",
    "  leifui pruefen --url https://example.org --persona alle",
    "Anleitung: LIESMICH.md",
  );
  return zeilen.join("\n");
}

// Verknüpfungen auflösen wie Node selbst, sonst endet der Start über einen verknüpften Ordner still ohne Wirkung.
const direktGestartet = () => { try { return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url); } catch { return false; } };
if (direktGestartet() || process.argv[1]?.endsWith("leifui")) {
  const [befehl, ...rest] = process.argv.slice(2);
  if (befehl === "--version" || befehl === "-v" || befehl === "version") { console.log(`leifui-tools v${paketVersion()}`); process.exit(0); }
  if (!befehl || ["hilfe", "--hilfe", "--help", "-h"].includes(befehl)) { console.log(hilfe()); process.exit(befehl ? 0 : 1); }
  const eintrag = BEFEHLE[befehl];
  if (!eintrag) { console.error(`Unbekannter Befehl „${befehl}“.\n\n${hilfe()}`); process.exit(2); }
  const hilfeGewuenscht = rest.some((a) => ["--hilfe", "--help", "-h"].includes(a));
  if (hilfeGewuenscht && !SELBST_HILFE.has(befehl)) { console.log(befehlHilfe(befehl)); process.exit(0); }
  const argumente = hilfeGewuenscht ? rest.map((a) => (a === "--help" || a === "-h" ? "--hilfe" : a)) : rest;
  const kind = spawn(process.execPath, skriptArgumente(eintrag[0], argumente), { stdio: "inherit" });
  for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => kind.kill(s));
  kind.on("close", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
}
