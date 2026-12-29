#!/usr/bin/env node
// LeifUI doctor – prüft die Installation und sagt je Fehler genau, was zu tun ist.
//   leifui doctor [--json] [--report [datei]] [--ohne-optional]
// --json: Bericht auf stdout (für KI). --report: Bericht in Datei (Standard .leifui/doctor-bericht.json, ohne persönliche Pfade).
import { exec, execFile } from "node:child_process";
import { existsSync, accessSync, constants } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { PAKET, berichtBasis, projektWurzel } from "./orte.mjs";
import { browserStartenMitQuelle } from "./browser-start.mjs";
import { leererOrdner } from "./cli-start.mjs";
import { anzeigen, bericht, exitCode, versionAb, adbGeraete } from "./doctor-regeln.mjs";

const flag = (n) => process.argv.includes(`--${n}`);
const wert = (n) => { const i = process.argv.indexOf(`--${n}`); const w = i > 0 ? process.argv[i + 1] : null; return w && !w.startsWith("--") ? w : null; };
const win = process.platform === "win32";
const lauf = (cmd, args, ms = 15000) => new Promise((ok) => {
  const fertig = (e, aus, err) => ok({ ok: !e, aus: String(aus || ""), err: String(err || ""), e });
  // „claude“, „codex“ und „gemini“ sind unter Windows teils .cmd-Skripte und starten über die Shell; Argumente sind feste Texte.
  // Die Shell sucht zuerst im aktuellen Ordner, deshalb nie im Projekt.
  if (win && ["claude", "codex", "gemini"].includes(cmd)) exec(`${cmd} ${args.join(" ")}`, { cwd: leererOrdner(), encoding: "utf8", timeout: ms, windowsHide: true }, fertig);
  else execFile(cmd, args, { encoding: "utf8", timeout: ms, windowsHide: true }, fertig);
});
const require = createRequire(import.meta.url);
const ergebnisse = [];
const add = (id, titel, bereich, status, detail = "", loesung = "") => ergebnisse.push({ id, titel, bereich, status, detail, loesung });

// --- Kern ---
add("node", "Node.js ≥ 22", "kern", versionAb(process.versions.node, "22") ? "ok" : "fehler", `gefunden ${process.versions.node}`, "Node 22 oder neuer installieren: https://nodejs.org");
for (const [id, name] of [["playwright", "@playwright/test"], ["axe", "axe-core"]]) {
  let version = null;
  try { version = JSON.parse(await readFile(require.resolve(`${name}/package.json`), "utf8")).version; } catch { /* fehlt */ }
  add(id, `Paket ${name}`, "kern", version ? "ok" : "fehler", version ? `Version ${version}` : "nicht gefunden", `Im Projektordner ausführen: npm install ${name}`);
}
// Browser: wirklich starten, auf demselben Weg wie `leifui pruefen`; eine gefundene Datei allein beweist nichts.
{
  let detail = "", ok = false;
  try {
    const { chromium } = await import("@playwright/test");
    const { browser, quelle } = await browserStartenMitQuelle(chromium, { timeout: 20000 }, { zuerst: "playwright" });
    detail = `${quelle} ${browser.version()} startet`; ok = true; await browser.close();
  } catch (e) { detail = String(e.message).split("\n").slice(0, -1).map((z) => z.trim()).join(" · ") || String(e.message); }
  add("browser", "Browser (Chrome, Edge oder Playwright-Chromium)", "kern", ok ? "ok" : "fehler", detail, "Chrome installieren oder `npx playwright install chromium` ausführen; eigener Pfad: Umgebungsvariable LEIFUI_BROWSER");
}
// Schreibrecht im Berichtsordner
{
  const basis = berichtBasis();
  let ok = false; try { await mkdir(basis, { recursive: true }); accessSync(basis, constants.W_OK); ok = true; } catch { /* nein */ }
  add("bericht", "Berichtsordner beschreibbar", "kern", ok ? "ok" : "fehler", path.relative(projektWurzel(), basis) || basis, "Ordner anlegen oder Schreibrechte geben; anderer Ort über `berichte` in leifui.json");
}
// Profil
{
  const datei = path.join(projektWurzel(), "leifui.json");
  if (existsSync(datei)) { try { JSON.parse(await readFile(datei, "utf8")); add("profil", "Projektprofil leifui.json", "kern", "ok", "gültig"); } catch (e) { add("profil", "Projektprofil leifui.json", "kern", "fehler", `ungültiges JSON: ${e.message.slice(0, 80)}`, "Datei reparieren oder löschen (`leifui profil` legt sie neu an)"); } }
  else add("profil", "Projektprofil leifui.json", "optional", "fehlt", "noch keines", "`leifui profil setzen '{\"designziel\":\"…\"}'` legt es an; ohne Profil gelten Standardwerte");
}

if (!flag("ohne-optional")) {
  // --- Optional ---
  const claude = await lauf("claude", ["--version"]);
  add("claude", "Claude Code (`claude`) für KI-Stufe und Juror", "optional", claude.ok ? "ok" : "fehlt", claude.ok ? claude.aus.trim().split("\n")[0] : "nicht gefunden", "Claude Code installieren und anmelden: https://claude.com/claude-code (ohne: keine KI-Stimmen, kein Juror)");
  for (const [id, cmd, titel, url] of [
    ["codex", "codex", "Codex CLI (`codex`) als alternativer KI-Juror", "https://github.com/openai/codex"],
    ["gemini", "gemini", "Gemini CLI (`gemini`) als alternativer KI-Juror", "https://github.com/google-gemini/gemini-cli"],
  ]) {
    const r = await lauf(cmd, ["--version"]);
    add(id, titel, "optional", r.ok ? "ok" : "fehlt", r.ok ? r.aus.trim().split("\n")[0] : "nicht gefunden", `Optional mit --anbieter ${id} nutzbar: ${url}`);
  }
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || (win ? path.join(process.env.LOCALAPPDATA || "", "Android", "Sdk") : path.join(os.homedir(), "Android", "Sdk"));
  const adb = path.join(sdk, "platform-tools", win ? "adb.exe" : "adb");
  const adbOk = existsSync(adb);
  add("adb", "Android-Werkzeuge (adb)", "optional", adbOk ? "ok" : "fehlt", adbOk ? "gefunden" : "nicht gefunden", "Android SDK Platform-Tools installieren (Android Studio oder https://developer.android.com/tools/releases/platform-tools); Pfad in ANDROID_HOME");
  if (adbOk) {
    const d = adbGeraete((await lauf(adb, ["devices"])).aus);
    const bereit = d.filter((x) => x.zustand === "device");
    add("geraete", "Angeschlossene Android-Geräte", "optional", bereit.length ? "ok" : "fehlt", bereit.length ? bereit.map((x) => `${x.art} ${x.serie}`).join(", ") : (d.length ? `Zustand: ${d.map((x) => x.zustand).join(", ")}` : "keines"), d.some((x) => x.zustand === "unauthorized") ? "Am Handy die USB-Debugging-Anfrage bestätigen" : "Handy mit USB-Debugging anschließen oder Emulator starten");
  }
  const emu = path.join(sdk, "emulator", win ? "emulator.exe" : "emulator");
  if (existsSync(emu)) {
    const avds = (await lauf(emu, ["-list-avds"])).aus.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
    add("emulator", "Android-Emulator", "optional", avds.length ? "ok" : "fehlt", avds.length ? `virtuelle Geräte: ${avds.join(", ")}` : "Emulator da, aber kein virtuelles Gerät", "In Android Studio unter Device Manager ein Gerät anlegen, oder `avdmanager create avd`");
  } else add("emulator", "Android-Emulator", "optional", "fehlt", "nicht installiert", "In Android Studio: SDK Manager → Android Emulator und ein System-Image installieren");
}

const umgebung = { leifui: JSON.parse(await readFile(path.join(PAKET, "package.json"), "utf8").catch(() => "{}")).version || "?", node: process.versions.node, os: `${process.platform} ${os.release()}`, arch: process.arch };
const opt = { heim: os.homedir(), benutzer: os.userInfo().username };
const b = bericht(ergebnisse, umgebung, opt);
if (flag("json")) console.log(JSON.stringify(b, null, 2));
else {
  console.log(anzeigen(ergebnisse.map((e) => ({ ...e, detail: e.detail }))));
  if (exitCode(ergebnisse) === 0) console.log("\nBereit! Nächster Schritt: leifui ui --offen  oder  leifui pruefen --url <adresse>");
}
if (flag("report")) {
  const ziel = path.resolve(projektWurzel(), wert("report") || path.join(".leifui", "doctor-bericht.json"));
  await mkdir(path.dirname(ziel), { recursive: true }); await writeFile(ziel, JSON.stringify(b, null, 2));
  if (!flag("json")) console.log(`\nBericht für die KI: ${ziel}`);
}
process.exitCode = exitCode(ergebnisse);
