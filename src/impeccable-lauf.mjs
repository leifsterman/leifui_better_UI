// LeifUI – startet das offizielle Impeccable-Paket (© Paul Bakaus, Apache-2.0) unverändert über npm. Liefert keinen Code davon mit.
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { cliStarten } from "./cli-start.mjs";
import { ohneToken } from "./projekt-regeln.mjs";
import { SRC } from "./orte.mjs";
import { impeccableArgumente, impeccableLesen, ladeArgumente, ortLesen } from "./basis-regeln.mjs";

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
async function laden() {
  const leer = await mkdtemp(path.join(os.tmpdir(), "leifui-basis-"));
  try {
    await writeFile(path.join(leer, "package.json"), '{"private":true}');
    const r = await cliStarten(process.execPath, [npxDatei(), ...ladeArgumente(path.join(SRC, "basis-ort.mjs"))], { cwd: leer, zeitMs: 180000 });
    const ort = ortLesen(r.aus);
    if (!ort) throw new Error(r.fehler.trim().split(/\r?\n/).at(-1) || `npx endete mit ${r.code}`);
    return ort;
  } finally { await rm(leer, { recursive: true, force: true }).catch(() => {}); }
}

let ort = null;
/** Lädt das Paket einmal je Prozess; nach einem Fehler (etwa kein Netz) versucht der nächste Aufruf es neu. */
const impeccableOrt = () => (ort ||= laden().catch((e) => { ort = null; throw e; }));

/** Prüft Dateien, Ordner oder Adressen. Wirft nie: Ein gescheiterter Lauf kommt als { ok: false, grund } zurück. */
export async function impeccablePruefen(ziele, { cwd = process.cwd(), zeitMs = 300000 } = {}) {
  try {
    // Der Lauf selbst startet im Projekt, damit dessen .impeccable/config.json und DESIGN.md gelten.
    return impeccableLesen(await cliStarten(process.execPath, [await impeccableOrt(), ...impeccableArgumente(ziele)], { cwd, zeitMs }));
  } catch (e) { return { ok: false, vollstaendig: false, funde: [], grund: ohneToken(e.message) }; }
}

/** Lädt das Paket vorab; liefert bei einem Fehler den Grund, sonst null. */
export const impeccableVorladen = () => impeccableOrt().then(() => null, (e) => ohneToken(e.message));

let abgenutzt = null;
/** Welche der Schriften Impeccable als zu oft gesehen meldet. Fragt die geladene Fassung selbst, statt ihre Liste zu übernehmen. */
export const abgenutzteSchriften = (namen) => (abgenutzt ||= (async () => {
  const ordner = await mkdtemp(path.join(os.tmpdir(), "leifui-schriften-"));
  try {
    await Promise.all(namen.map((n, i) => writeFile(path.join(ordner, `s${i}.html`), `<!doctype html><html lang="de"><head><title>Probe</title><style>body{font-family:"${n}",sans-serif;background:#fff;color:#111}</style></head><body><h1>Schriftprobe</h1><p>Ein Absatz mit etwas Text darin.</p></body></html>`)));
    const r = await impeccablePruefen([ordner], { cwd: ordner, zeitMs: 90000 });
    if (!r.ok) { abgenutzt = null; return []; }
    const zahl = new Set(r.funde.filter((f) => f.art === "overused-font").map((f) => Number(/s(\d+)\.html$/.exec(f.datei)?.[1])));
    return namen.filter((_, i) => zahl.has(i));
  } finally { await rm(ordner, { recursive: true, force: true }).catch(() => {}); }
})());

/** Prüft ein einzelnes HTML-Dokument (ein Entwurf) in einem eigenen Ordner, ohne Projekteinstellungen. */
export async function impeccableHtml(html) {
  const ordner = await mkdtemp(path.join(os.tmpdir(), "leifui-entwurf-"));
  try {
    const datei = path.join(ordner, "entwurf.html");
    await writeFile(datei, html);
    return await impeccablePruefen([datei], { cwd: ordner, zeitMs: 90000 });
  } finally { await rm(ordner, { recursive: true, force: true }).catch(() => {}); }
}
