#!/usr/bin/env node
// LeifUI Datenschutz-Prüfung (Baustein I3): scannt Projekt oder PR-Stand auf Secrets, private Pfade und Bilder.
//   leifui datenschutz [--ordner .] [--json]
import { statSync } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { projektWurzel } from "./orte.mjs";
import { pfadPruefen, textPruefen, datenschutzBericht } from "./datenschutz-regeln.mjs";

const IGNORIEREN = new Set([".git", "node_modules", ".venv", ".leifui", "dist", "build"]);

export async function ordnerPruefen(wurzel = projektWurzel()) {
  // Ein vertippter Ordner darf nicht als „bestanden“ durchgehen.
  if (!statSync(wurzel, { throwIfNoEntry: false })?.isDirectory()) throw new Error(`Ordner nicht gefunden: ${wurzel}`);
  const treffer = [];
  const walk = async (dir) => {
    for (const e of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
      if (IGNORIEREN.has(e.name)) continue;
      const voll = path.join(dir, e.name);
      if (e.isDirectory()) { await walk(voll); continue; }
      const rel = path.relative(wurzel, voll).replace(/\\/g, "/");
      treffer.push(...pfadPruefen(rel));
      const info = await stat(voll).catch(() => null);
      if (info && info.size <= 2 * 1024 * 1024 && !/\.(png|jpe?g|webp|gif|ico|woff2?|ttf|sqlite|db|zip)$/i.test(e.name)) {
        const text = await readFile(voll, "utf8").catch(() => "");
        if (text && !text.includes("\u0000")) treffer.push(...textPruefen(rel, text));
      }
    }
  };
  await walk(wurzel);
  return datenschutzBericht(treffer);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, std) => { const i = process.argv.indexOf(`--${n}`); return i > 0 && process.argv[i + 1] !== undefined && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : std; };
  const frei = process.argv.slice(2).find((a, i, alle) => !a.startsWith("--") && alle[i - 1] !== "--ordner");
  const ordner = path.resolve(arg("ordner", frei ?? projektWurzel()));
  const res = await ordnerPruefen(ordner).catch((e) => { console.error(e.message); process.exit(2); });
  console.log(process.argv.includes("--json") ? JSON.stringify(res, null, 2) : res.md);
  process.exit(res.bestanden ? 0 : 1);
}
