// LeifUI Atelier – echte React-Entwürfe, nur wenn der Mensch sie auswählt.
// Die Pakete liegen in einem eigenen Ordner von LeifUI (nie im geprüften Projekt) und werden erst dann geladen.
import { existsSync, realpathSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { cliStarten } from "./cli-start.mjs";

export const BIBLIOTHEKEN = Object.freeze({
  "base-ui": { titel: "Base UI", paket: "@base-ui/react", version: "1.10.0", zweck: "Dialoge, Schubladen, Menüs, Reiter, Auswahlfelder (Grundlage von shadcn/ui)", hinweis: "Ungestylte Bausteine, je Baustein ein Unterpfad, z. B. import { Dialog } from \"@base-ui/react/dialog\"; Drawer: \"@base-ui/react/drawer\". Alles selbst per CSS gestalten." },
  sonner: { titel: "Sonner", paket: "sonner", version: "2.0.8", zweck: "Meldungen, die sich sauber stapeln", hinweis: "import { Toaster, toast } from \"sonner\"; <Toaster/> einmal in App." },
  cmdk: { titel: "cmdk", paket: "cmdk", version: "1.1.1", zweck: "Schnellsuche und Befehlsliste (Strg+K)", hinweis: "import { Command } from \"cmdk\"; Command.Input, Command.List, Command.Empty, Command.Group, Command.Item; per CSS gestalten." },
  "number-flow": { titel: "NumberFlow", paket: "@number-flow/react", version: "0.6.2", zweck: "Zahlen, die flüssig umspringen", hinweis: "import NumberFlow from \"@number-flow/react\"; <NumberFlow value={zahl} />." },
  motion: { titel: "Motion", paket: "motion", version: "15.0.3", zweck: "Bewegung und Übergänge", hinweis: "import { motion, AnimatePresence } from \"motion/react\"; sparsam einsetzen." },
});
const GRUND = { esbuild: "0.28.2", react: "19.3.1", "react-dom": "19.3.1" };

export const bibliothekenBereinigen = (liste) => [...new Set((Array.isArray(liste) ? liste : []).map((x) => String(x).toLowerCase()))].filter((x) => Object.hasOwn(BIBLIOTHEKEN, x));
export const baukastenOrt = () => path.join(process.env.LEIFUI_HEIM || path.join(os.homedir(), ".leifui"), "baukasten");

const gebraucht = (ids) => ({ ...GRUND, ...Object.fromEntries(bibliothekenBereinigen(ids).map((i) => [BIBLIOTHEKEN[i].paket, BIBLIOTHEKEN[i].version])) });
const installiert = async (ort, paket) => (await readFile(path.join(ort, "node_modules", paket, "package.json"), "utf8").then(JSON.parse).catch(() => null))?.version;
const fehlende = async (ids, ort) => (await Promise.all(Object.entries(gebraucht(ids)).map(async ([p, v]) => ((await installiert(ort, p)) === v ? null : p)))).filter(Boolean);

/** npm ohne Umweg über npm.cmd: Dessen erstes Skript ist nur die Präfix-Abfrage. */
function npmAufruf(args) {
  const ordner = [path.dirname(process.execPath), ...String(process.env.PATH || "").split(path.delimiter).filter((d) => path.isAbsolute(d))];
  const cli = ordner.flatMap((d) => [path.join(d, "node_modules", "npm", "bin", "npm-cli.js"), path.join(d, "..", "lib", "node_modules", "npm", "bin", "npm-cli.js")]).find((f) => existsSync(f));
  return cli ? [process.execPath, [cli, ...args]] : ["npm", args];
}

let einrichtung = Promise.resolve();
/** Lädt fehlende Pakete mit npm (feste Fassungen, ohne Installationsskripte). Läuft nur nacheinander. */
export function baukastenEinrichten(ids, { ort = baukastenOrt(), starten = cliStarten } = {}) {
  const lauf = einrichtung.then(async () => {
    if (!(await fehlende(ids, ort)).length) return ort;
    await mkdir(ort, { recursive: true });
    const datei = path.join(ort, "package.json");
    const alt = await readFile(datei, "utf8").then(JSON.parse).catch(() => ({}));
    await writeFile(datei, JSON.stringify({ name: "leifui-baukasten", private: true, dependencies: { ...alt.dependencies, ...gebraucht(ids) } }, null, 2));
    const r = await starten(...npmAufruf(["install", "--ignore-scripts", "--no-audit", "--no-fund"]), { cwd: ort, zeitMs: 600000 });
    const noch = await fehlende(ids, ort);
    if (noch.length) throw new Error(`React-Baukasten: ${noch.join(", ")} ließ sich nicht laden. ${String(r.fehler || r.aus).trim().slice(-200)}`);
    return ort;
  });
  einrichtung = lauf.catch(() => {});
  return lauf;
}

const START = `import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import App from "leifui:app";
flushSync(() => createRoot(document.getElementById("app")).render(createElement(App)));`;

/** Welche Importe ein Entwurf darf: React und die gewählten Bibliotheken, keine Pfade. */
export function importErlaubt(name, ids) {
  const pakete = ["react", ...bibliothekenBereinigen(ids).map((i) => BIBLIOTHEKEN[i].paket)];
  return /^@?[a-z0-9-]+(?:\/[a-z0-9_-]+)*$/i.test(name) && pakete.some((p) => name === p || name.startsWith(`${p}/`));
}

/** Baut den JSX-Text der KI zu einem Skript. Der Entwurf kann keine Dateien vom Rechner einbinden. */
export async function reactBauen(code, ids, { ort = baukastenOrt() } = {}) {
  const quelle = String(code || "");
  if (quelle.length > 200000) throw new Error("Der React-Entwurf ist zu groß.");
  if (!/export\s+default/.test(quelle)) throw new Error("Der React-Entwurf braucht „export default function App()“.");
  if (!existsSync(path.join(ort, "node_modules", "esbuild"))) throw new Error("Der React-Baukasten ist noch nicht eingerichtet.");
  const esbuild = createRequire(path.join(ort, "package.json"))("esbuild");
  const erlaubterOrdner = `${realpathSync(path.join(ort, "node_modules"))}${path.sep}`.toLowerCase();
  const sperre = {
    name: "leifui-sperre",
    setup(b) {
      b.onResolve({ filter: /.*/ }, async (a) => {
        if (a.pluginData === "frei") return null;
        if (a.kind === "entry-point") return { path: "start", namespace: "leifui" };
        if (a.namespace !== "leifui") return null;
        if (a.importer === "start" && a.path === "leifui:app") return { path: "app", namespace: "leifui" };
        if (a.importer !== "start" && !importErlaubt(a.path, ids)) return { errors: [{ text: `Import „${a.path.slice(0, 80)}“ ist nicht erlaubt.` }] };
        return b.resolve(a.path, { kind: a.kind, resolveDir: ort, pluginData: "frei" });
      });
      // Zweite Sperre, weil zusammengesetzte Pfade (import("./" + n)) an onResolve vorbeigehen: Nur Pakete werden gelesen.
      b.onLoad({ filter: /.*/, namespace: "file" }, (a) => (path.resolve(a.path).toLowerCase().startsWith(erlaubterOrdner) ? null : { errors: [{ text: "Der Entwurf darf keine Dateien einbinden." }] }));
      b.onLoad({ filter: /.*/, namespace: "leifui" }, (a) => ({ contents: a.path === "start" ? START : quelle, loader: a.path === "start" ? "js" : "jsx" }));
    },
  };
  try {
    const r = await esbuild.build({
      entryPoints: ["leifui:start"], bundle: true, write: false, format: "iife", platform: "browser", minify: true, jsx: "automatic", legalComments: "none",
      define: { "process.env.NODE_ENV": "\"production\"" }, tsconfigRaw: {}, logLevel: "silent", absWorkingDir: ort, plugins: [sperre],
    });
    return r.outputFiles[0].text.replace(/<\/(script)/gi, "<\\/$1").replace(/<!--/g, "<\\!--");
  } catch (e) {
    throw new Error(`React-Entwurf lässt sich nicht bauen: ${(e.errors?.map((x) => `${x.text}${x.location ? ` (Zeile ${x.location.line})` : ""}`).join("; ") || e.message).slice(0, 500)}`);
  }
}
