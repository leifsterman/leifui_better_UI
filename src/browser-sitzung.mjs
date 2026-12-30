// LeifUI – Browser-Sitzung für Erkunder, Bericht und Stelle: Handy-Größe, optional mit Startskript, Speicherwerten,
// Netzsperre (nur lokale Adressen), eigener Server aus dem Projektprofil (leifui.json → "sitzung") und Wartebedingung.
// Das Profil gehört zum Projekt (wie ein npm-Skript): Befehle stehen nur dort, nie in Eingaben von Oberfläche oder MCP.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { projektWurzel } from "./orte.mjs";
import { browserStarten } from "./browser-start.mjs";

/** Sitzungsprofil aus leifui.json lesen; null ohne Eintrag. */
export async function sitzungsProfil(wurzel = projektWurzel()) {
  const p = await readFile(path.join(wurzel, "leifui.json"), "utf8").then(JSON.parse).catch(() => ({}));
  return p.sitzung || null;
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function warteAuf(url, kind, ms = 15000) {
  for (let i = 0; i < ms / 250; i++) {
    if (await fetch(url).then((r) => r.ok, () => false)) return true;
    if (kind.startFehler) throw new Error(`Der Server aus dem Profil startet nicht: ${kind.startFehler}`);
    if (kind.exitCode) throw new Error(`Der Server aus dem Profil hat sich mit Code ${kind.exitCode} beendet, bevor er bereit war.`);
    await pause(250);
  }
  return false;
}
/** Antwortet dort schon jemand, würde LeifUI unbemerkt eine fremde App prüfen. Ein gerade beendeter Vorgänger bekommt kurz Zeit. */
async function adresseFrei(url) {
  for (let i = 0; ; i++) {
    if (!(await fetch(url, { signal: AbortSignal.timeout(2000) }).then(() => true, (e) => e.name === "TimeoutError"))) return;
    if (i >= 8) throw new Error(`Unter ${url} antwortet schon ein anderes Programm. Bitte erst beenden: LeifUI startet den Server aus leifui.json selbst.`);
    await pause(250);
  }
}

/**
 * @param {{ url?: string, init?: string, speicher?: Record<string,string>, netzSperre?: boolean, warten?: string, server?: {befehl:string[], env?:Record<string,string>, bereit:string}, geraet?: "handy"|"desktop", kontext?: object }} o
 * @returns {{ page, schliessen: () => Promise<void> }}
 */
export async function browserSitzung(o, wurzel = projektWurzel()) {
  const { chromium, devices } = await import("@playwright/test");
  let kind = null;
  if (o.server) {
    await adresseFrei(o.server.bereit);
    const [exe, ...args] = o.server.befehl;
    kind = spawn(exe === "node" ? process.execPath : exe, args, { cwd: wurzel, env: { ...process.env, ...(o.server.env || {}) }, stdio: "ignore", windowsHide: true });
    kind.on("error", (e) => { kind.startFehler = e.message; });
    if (!(await warteAuf(o.server.bereit, kind))) { kind.kill(); throw new Error(`Server aus dem Profil antwortet nicht: ${o.server.bereit}`); }
  }
  let browser = null, context = null;
  const zu = () => (o.browser ? context?.close() : browser?.close())?.catch(() => {});
  try {
    // o.browser: laufenden Browser mitbenutzen (nur neuer Kontext); dann wird am Ende auch nur der Kontext geschlossen.
    browser = o.browser || await browserStarten(chromium);
    const mobil = o.geraet !== "desktop";
    const authDatei = o.auth ? path.resolve(wurzel, o.auth) : null;
    const ctxOpt = {
      // o.kontext: eigene Ansicht (z. B. Tablet oder PC) statt der zwei Standardgeräte.
      ...(o.kontext ? { locale: "de-DE", ...o.kontext } : mobil ? { ...devices["Pixel 7"], viewport: { width: 390, height: 844 }, locale: "de-DE", timezoneId: "Europe/Berlin" } : { viewport: { width: 1280, height: 800 }, locale: "de-DE" }),
      ...(authDatei && existsSync(authDatei) ? { storageState: authDatei } : {}),
    };
    // Service Worker würden Anfragen am Netzwächter vorbei stellen.
    context = await browser.newContext(o.vorbereiten ? { ...ctxOpt, serviceWorkers: "block" } : ctxOpt);
    if (o.netzSperre) {
      await context.routeWebSocket("**", (s) => s.close());
      await context.route(/https?:\/\//, (r) => (["127.0.0.1", "localhost"].includes(new URL(r.request().url()).hostname) ? r.continue() : r.abort()));
    }
    // Nach der Netzsperre: Playwright fragt die zuletzt angemeldete Regel zuerst, ein Netzwächter muss vor ihr entscheiden.
    if (o.vorbereiten) await o.vorbereiten(context);
    const page = await context.newPage();
    if (o.init) await page.addInitScript({ content: await readFile(path.resolve(wurzel, o.init), "utf8") });
    if (o.speicher) await page.addInitScript((kv) => { try { for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v); } catch {} }, o.speicher);
    await page.goto(o.url, { waitUntil: "load", timeout: 30000 });
    if (o.warten) await page.locator(o.warten).first().waitFor({ state: "visible", timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(600);
    return { page, schliessen: async () => { await zu(); try { kind?.kill(); } catch {} } };
  } catch (e) {
    await zu();
    try { kind?.kill(); } catch {}
    throw e;
  }
}
