#!/usr/bin/env node
// LeifUI Anmelden: öffnet einmalig einen sichtbaren Browser für manuelle Anmeldung und speichert Playwright storageState lokal.
//   leifui anmelden --url https://app.beispiel.de [--ausgabe .leifui/auth.json] [--geraet handy|desktop]
// Speichert niemals Klartext-Passwörter; die Ausgabedatei gehört ins .gitignore (z. B. unter .leifui/).
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { projektWurzel } from "./orte.mjs";
import { browserStarten } from "./browser-start.mjs";

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, std) => { const i = process.argv.indexOf(`--${n}`); return i > 0 && process.argv[i + 1] !== undefined && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : std; };
  const url = arg("url", "");
  if (!/^https?:\/\//i.test(url)) {
    console.error("Aufruf: leifui anmelden --url https://… [--ausgabe .leifui/auth.json] [--geraet handy|desktop]");
    process.exit(2);
  }
  const ziel = path.resolve(projektWurzel(), arg("ausgabe", path.join(".leifui", "auth.json")));
  const gross = arg("geraet", "handy") === "desktop";
  const { chromium } = await import("@playwright/test");
  const browser = await browserStarten(chromium, { headless: false }, { zuerst: "playwright" });
  try {
    const context = await browser.newContext(gross ? { viewport: { width: 1280, height: 800 } } : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    await page.goto(url, { waitUntil: "load", timeout: 45000 }).catch(() => {});
    console.log(`Browser geöffnet: ${url}\nBitte im Fenster anmelden und danach hier ENTER drücken (Strg+C bricht ab)…`);
    await new Promise((ok) => {
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      rl.once("line", () => { rl.close(); ok(); });
    });
    await mkdir(path.dirname(ziel), { recursive: true });
    await context.storageState({ path: ziel });
    console.log(`Sitzungsstatus gespeichert: ${ziel}\nNutzung: leifui erkunden --url ${url} --auth ${path.relative(projektWurzel(), ziel)}`);
  } finally {
    await browser.close().catch(() => {});
  }
}
