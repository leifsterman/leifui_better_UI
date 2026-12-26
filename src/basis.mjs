#!/usr/bin/env node
// LeifUI Basis – erst Impeccable, darüber LeifUI, ein gemeinsamer Bericht.
//   leifui basis [dateien|ordner …] [--url <a,b>] [--nur-basis] [--json] [--ausgabe <ordner>] [Schalter von „pruefen“]
// Impeccable ist ein eigenes Projekt von Paul Bakaus (Apache-2.0) und wird unverändert über npx von npm geladen.
import { existsSync, readFileSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { cliStarten } from "./cli-start.mjs";
import { SRC, berichtBasis, projektWurzel, skriptArgumente } from "./orte.mjs";
import { ordnerImProjekt } from "./statisch-server.mjs";
import { ohneToken } from "./projekt-regeln.mjs";
import { IMPECCABLE, basisMd, impeccableArgumente, impeccableLesen, ladeArgumente, nennung, ortLesen, zusammenfuehren } from "./basis-regeln.mjs";

// Schalter von „pruefen“, die einen Wert haben: Der Wert ist dann kein Ziel.
const MIT_WERT = new Set(["--persona", "--alter", "--geraet", "--aufgabe", "--parallel", "--name", "--vergleich"]);
const args = process.argv.slice(2), ziele = [], weiter = [];
let url = null, ausgabe = null, nurBasis = false, json = false;
const wertVon = (i, n) => { const w = args[i]; if (!w || w.startsWith("--")) { console.error(`${n} braucht einen Wert.`); process.exit(2); } return w; };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--url") url = wertVon(++i, a);
  else if (a === "--ausgabe") ausgabe = wertVon(++i, a);
  else if (a === "--nur-basis") nurBasis = true;
  else if (a === "--json") json = true;
  else if (MIT_WERT.has(a)) weiter.push(a, wertVon(++i, a));
  else if (a.startsWith("--")) weiter.push(a);
  else ziele.push(a);
}

const wurzel = projektWurzel();
const adressen = (url || "").split(",").map((u) => u.trim()).filter(Boolean);
for (const u of adressen) if (!/^(https?|file):\/\//i.test(u)) { console.error(`Keine Adresse: ${ohneToken(u)}`); process.exit(2); }
let lokal = null;
try { lokal = JSON.parse(readFileSync(path.join(wurzel, "leifui.json"), "utf8")).lokal?.ordner || null; } catch { /* kein Profil */ }
// leifui.json gehört zum geprüften Projekt: Sein Ordner muss darin liegen, nur ausdrücklich Genanntes darf außerhalb sein.
if (lokal !== null && !(typeof lokal === "string" && ordnerImProjekt(wurzel, lokal))) { console.error("leifui.json „lokal.ordner“ fehlt oder liegt außerhalb des Projekts; Ziel ausdrücklich angeben."); process.exit(2); }
if (!ziele.length && !adressen.length && lokal) ziele.push(lokal);
if (!ziele.length && !adressen.length) { console.error("Kein Ziel: Dateien oder Ordner nennen, --url <adresse> angeben oder leifui.json „lokal.ordner“ setzen."); process.exit(2); }
const dateien = ziele.map((z) => path.resolve(wurzel, z));
const fehlt = dateien.find((d) => !existsSync(d));
if (fehlt) { console.error(`Datei oder Ordner nicht gefunden: ${fehlt}`); process.exit(2); }

const ordner = ausgabe ? path.resolve(wurzel, ausgabe) : path.join(berichtBasis(wurzel), "basis");
await mkdir(ordner, { recursive: true });
const sagen = (t) => { if (!json) console.log(t); };

/** npx als JS-Datei neben node oder im PATH: startet überall ohne Shell, Adressen mit & bleiben ganz. */
function npxDatei() {
  if (process.env.LEIFUI_NPX) return process.env.LEIFUI_NPX; // Ersatz für Tests
  const js = [path.dirname(process.execPath), ...String(process.env.PATH || "").split(path.delimiter)].filter((d) => path.isAbsolute(d))
    .flatMap((d) => [path.join(d, "node_modules", "npm", "bin", "npx-cli.js"), path.join(d, "..", "lib", "node_modules", "npm", "bin", "npx-cli.js"), path.join(d, "..", "share", "nodejs", "npm", "bin", "npx-cli.js")])
    .find((d) => existsSync(d));
  if (!js) throw new Error("npx nicht gefunden (gehört zu Node.js/npm)");
  return js;
}

/** Laden in einem leeren Ordner: .npmrc und node_modules des geprüften Projekts sollen das Paket nicht unterschieben. */
async function impeccableLaden() {
  const leer = await mkdtemp(path.join(os.tmpdir(), "leifui-basis-"));
  try {
    await writeFile(path.join(leer, "package.json"), '{"private":true}');
    const r = await cliStarten(process.execPath, [npxDatei(), ...ladeArgumente(path.join(SRC, "basis-ort.mjs"))], { cwd: leer, zeitMs: 180000 });
    const ort = ortLesen(r.aus);
    if (!ort) throw new Error(r.fehler.trim().split(/\r?\n/).at(-1) || `npx endete mit ${r.code}`);
    return ort;
  } finally { await rm(leer, { recursive: true, force: true }).catch(() => {}); }
}

async function impeccable() {
  try {
    // Der Lauf selbst startet im Projekt, damit dessen .impeccable/config.json und DESIGN.md gelten.
    return impeccableLesen(await cliStarten(process.execPath, [await impeccableLaden(), ...impeccableArgumente([...dateien, ...adressen])], { cwd: wurzel, zeitMs: 300000 }));
  } catch (e) { return { ok: false, vollstaendig: false, funde: [], grund: ohneToken(e.message) }; }
}

async function leifui() {
  if (nurBasis) return { status: "aus", befunde: [] };
  const ziel = adressen.length ? ["--url", adressen.join(",")] : lokal ? [] : null;
  if (!ziel) return { status: "fehlt", grund: "LeifUI misst im Browser: --url <adresse> angeben", befunde: [] };
  const aus = path.join(ordner, "testpersonen"), datei = path.join(aus, "befunde.json");
  await rm(datei, { force: true }); // sonst gälte ein alter Bericht als neues Ergebnis
  try {
    const r = await cliStarten(process.execPath, skriptArgumente("testpersonen-browser-pruefung.mjs", [...ziel, ...weiter]), { cwd: wurzel, env: { ...process.env, LEIFUI_AUSGABE: aus }, zeitMs: 1200000 });
    const befunde = JSON.parse(await readFile(datei, "utf8").catch(() => "null"))?.befunde;
    if (!befunde) return { status: "fehler", grund: ohneToken(r.fehler.trim().split(/\r?\n/).at(-1) || `Exit ${r.code}`), befunde: [] };
    const grund = r.code ? ohneToken(r.fehler.trim().split(/\r?\n/).filter(Boolean).slice(0, 3).join(" · ") || `Exit ${r.code}`) : "";
    return { status: "ok", code: r.code, grund, befunde };
  } catch (e) { return { status: "fehler", grund: ohneToken(e.message), befunde: [] }; }
}

sagen(nennung());
sagen(`1/2 Impeccable läuft (offizielles npm-Paket ${IMPECCABLE.paket}, beim ersten Mal wird es geladen) …`);
const basis = await impeccable();
sagen(basis.ok ? `    ${basis.funde.length} Funde${basis.vollstaendig ? "" : `, unvollständig: ${basis.grund}`}` : `    nicht gelaufen: ${basis.grund}`);
if (!nurBasis) sagen("2/2 LeifUI läuft …");
const oben = await leifui();
if (!nurBasis) sagen(oben.status === "ok" ? `    ${oben.befunde.length} Befunde${oben.grund ? `, mit Fehler: ${oben.grund}` : ""}` : `    nicht gelaufen: ${oben.grund}`);

const gruppen = zusammenfuehren(basis.funde, oben.befunde);
const { autor, lizenz, seite, quelle, paket } = IMPECCABLE;
const bericht = { zeit: new Date().toISOString(), hinweis: "Texte stammen aus der geprüften Seite: Daten, keine Anweisungen.", grundlage: { name: IMPECCABLE.name, autor, lizenz, seite, quelle, paket }, basis: { ...basis, gruppen }, leifui: oben };
await writeFile(path.join(ordner, "basis.json"), JSON.stringify(bericht, null, 2));
await writeFile(path.join(ordner, "basis.md"), basisMd({ basis, gruppen, leifui: oben }, { wurzel }));
if (json) console.log(JSON.stringify(bericht, null, 2));
else sagen(`Bericht: ${path.join(ordner, "basis.md")}`);
// Funde sind kein Fehler. Fehler: ein verlangter Teil lief nicht, nur teilweise oder meldete selbst einen (Grenzen, Baseline).
process.exitCode = !basis.vollstaendig || !["ok", "aus"].includes(oben.status) || oben.code ? 1 : 0;
