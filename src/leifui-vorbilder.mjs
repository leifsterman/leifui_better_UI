#!/usr/bin/env node
// LeifUI Tools – von guten Apps lernen. Prüft die Vorbilder (leifui/daten/vorbilder.json,
// z. B. YouTube, GOV.UK, Stripe) mit dem Live-Tester und schreibt, was daraus folgt, nach
// leifui/daten/vorbilder-gelernt.json:
//   - welche Befundarten auch bei den meisten guten Apps auftreten (werden künftig abgeschwächt),
//   - Mediane der Kennwerte guter Apps je Gerät (Bedienelemente, Farben, Unordnung, Weißraum …).
// Nur lesen: keine Anmeldung, keine Eingaben, keine Aufgaben, keine Bilder ins Git.
//
//   node leifui/src/leifui-vorbilder.mjs [--nur youtube,wikipedia] [--persona sara-30] [--limit 180] [--trocken]
//   --trocken: nur Bericht, vorbilder-gelernt.json bleibt unverändert.
import { spawn } from "node:child_process";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { vorbilderLernen } from "./leifui-vorbilder-regeln.mjs";

import { DATEN, berichtBasis, skriptArgumente } from "./orte.mjs";
const arg = (n, std) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : std; };
const { vorbilder: alle } = JSON.parse(await readFile(path.join(DATEN, "vorbilder.json"), "utf8"));
const nur = arg("nur", "").toLowerCase().split(",").filter(Boolean);
const vorbilder = nur.length ? alle.filter((v) => nur.some((n) => v.name.toLowerCase().includes(n))) : alle;
if (!vorbilder.length) throw new Error(`Keine Vorbilder gewählt. Vorhanden: ${alle.map((v) => v.name).join(", ")}`);
const ausgabe = path.join(berichtBasis(), "leifui-vorbilder");
await mkdir(ausgabe, { recursive: true });

// Jede Seite einzeln mit Zeitlimit: Eine Seite, die nie zur Ruhe kommt oder sperrt, blockiert sonst alles.
const LIMIT_MS = Number(arg("limit", 180)) * 1000;
function seitePruefen(v) {
  const ordner = path.join(ausgabe, v.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"));
  return new Promise((ok) => {
    const p = spawn(process.execPath, skriptArgumente("testpersonen-browser-pruefung.mjs", ["--url", v.url,
      "--persona", arg("persona", "sara-30"), "--ohne-profil", "--ohne-empfehlungen"]),
    // Ohne Gelerntes prüfen, sonst lernte das Werkzeug aus schon abgeschwächten Befunden.
    { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, LEIFUI_AUSGABE: ordner, LEIFUI_OHNE_VORBILDER: "1" } });
    let log = "";
    p.stdout.on("data", (d) => { log += d; }); p.stderr.on("data", (d) => { log += d; });
    const uhr = setTimeout(() => { p.kill(); }, LIMIT_MS);
    p.on("close", async (code) => {
      clearTimeout(uhr);
      const lauf = JSON.parse(await readFile(path.join(ordner, "testpersonen.json"), "utf8").catch(() => "null"));
      ok({ v, code, laeufe: code === 0 && lauf?.laeufe?.length ? lauf.laeufe : [], log: log.slice(-400) });
    });
  });
}
// Erste Fehlerzeile des Testers als Grund (Sperre, Absturz, Netz), gekürzt.
const grund = (log) => { const z = log.split("\n").find((l) => l.startsWith("FEHLER")); return z ? `: ${z.replace(/^FEHLER\s*/, "").slice(0, 140)}` : ""; };
console.log(`Prüfe ${vorbilder.length} Vorbilder einzeln (höchstens ${LIMIT_MS / 1000} s je Seite): ${vorbilder.map((v) => v.name).join(", ")}`);
const ergebnisse = [];
for (const v of vorbilder) {
  const start = Date.now();
  const e = await seitePruefen(v);
  ergebnisse.push(e);
  console.log(`  ${e.laeufe.length ? "✓" : "✗"} ${v.name.padEnd(10)} ${Math.round((Date.now() - start) / 1000)} s${e.laeufe.length ? `, ${e.laeufe.length} Läufe` : ` – übersprungen (${e.code === null ? "Zeitlimit" : `Exit ${e.code}`})${grund(e.log)}`}`);
}
const lauf = { laeufe: ergebnisse.flatMap((e) => e.laeufe) };
const fehlend = ergebnisse.filter((e) => !e.laeufe.length).map((e) => e.v.name);
if (!lauf.laeufe.length) { console.error("Keine Seite ließ sich prüfen."); process.exit(1); }

const gelernt = vorbilderLernen(lauf.laeufe, vorbilder);
const zeilen = [
  "# LeifUI Tools – gelernt von guten Apps", "",
  `${gelernt.seiten} Seiten (${gelernt.namen.join(", ")}), ${lauf.laeufe.length} Läufe, Stand ${gelernt.stand.slice(0, 16).replace("T", " ")} UTC.`, "",
  ...(fehlend.length ? [`Übersprungen (Zeitlimit, Sperre oder Fehler): ${fehlend.join(", ")}.`, ""] : []),
  `## Üblich bei guten Apps (ab ${gelernt.schwelle * 100} % der Seiten): wird künftig abgeschwächt`, "",
  ...(Object.keys(gelernt.ueblich).length ? Object.entries(gelernt.ueblich).map(([a, v]) => `- \`${a}\`: ${v.seiten} von ${v.von} (${v.beispiele.join(", ")})`) : ["- keine"]), "",
  "## Alle Befundarten (Anzahl Seiten)", "",
  ...Object.entries(gelernt.haeufigkeit).sort((a, b) => b[1] - a[1]).map(([a, n]) => `- \`${a}\`: ${n}`), "",
  "## So sind gute Apps (Median)", "",
  "| Gerät | Bedienelemente | hervorgehoben | bunte Farben | Unordnung | Weißraum | Farbigkeit | Komplexität |", "|---|---:|---:|---:|---:|---:|---:|---:|",
  ...Object.entries(gelernt.normen).map(([k, n]) => `| ${k} | ${n.aktionen} | ${n.laut} | ${n.bunte} | ${n.unordnung} | ${n.weissraum} | ${n.farbigkeit} | ${n.komplexitaet} |`), "",
  "Objektive Befunde (Barrierefreiheit, Kontrast, Namen, Zielgröße, Überlauf, Ladezeit) werden nie abgeschwächt.",
];
await writeFile(path.join(ausgabe, "gelernt.md"), zeilen.join("\n") + "\n");
console.log("\n" + zeilen.join("\n"));
if (!process.argv.includes("--trocken")) {
  await writeFile(path.join(DATEN, "vorbilder-gelernt.json"), JSON.stringify(gelernt, null, 2) + "\n");
  console.log("\nGeschrieben: leifui/daten/vorbilder-gelernt.json");
}
