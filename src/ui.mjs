#!/usr/bin/env node
// LeifUI Oberfläche: lokaler Server (nur 127.0.0.1, Zugriffstoken) mit Web-Oberfläche in oberflaeche/.
//   leifui ui [--port 4177] [--offen]     startet den Server und öffnet (mit --offen) den Browser
import http from "node:http";
import { pipeline } from "node:stream";
import { execFile, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { closeSync, existsSync, openSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import { DATEN, PAKET, SRC, berichtBasis, projektWurzel, skriptArgumente } from "./orte.mjs";
import { browserStarten } from "./browser-start.mjs";
import { auftragBauen, zugriffErlaubt, feedbackAuftrag } from "./ui-regeln.mjs";
import { GERAET_PRESETS, STUDIO_FORMEN, STUDIO_KI_AENDERN_SCHEMA, STUDIO_KI_VARIANTEN_SCHEMA, STUDIO_SCHRIFT_PAARE, androidAktionPruefen, entwurfName, startbarePakete, htmlMitStudioBridge, kiBilderPruefen, appAdressenRelativ, proxyAnfrageKopf, proxyAntwortKopf, proxyZielPruefen, regelnAnwenden, regelnLesen, studioKiAuftrag, tokensAnwenden } from "./studio-regeln.mjs";
import { claudeUmgebung, kiNachricht } from "./claude.mjs";
import { cliStarten, codexIsoliertVorbereiten, npmCmdEinstieg, shellArg } from "./cli-start.mjs";
import { anbieterKette, istFatalerJurorFehler, schemaStrikt } from "./juror-regeln.mjs";
import { adbGeraete } from "./doctor-regeln.mjs";
import { zieleLaden } from "./ziele.mjs";
import { urteilSpeichern } from "./urteil.mjs";
import { auftraegeLaden, auftragMarkieren } from "./auftraege.mjs";
import { profilLaden } from "./leifui-profil.mjs";
import { ausgabeEnde, beenden, teilStarten, zielMerken } from "./projekt.mjs";
import { ausrichtungMessen, hilfslinienZeichnen } from "./ausrichtung-messen.mjs";
import { ausrichtungPruefen, buendeln, linienWaehlen, probeFolge } from "./ausrichtung-regeln.mjs";
import { daumenSvg } from "./sehen.mjs";
import { filterCss, filterSvg, SICHTEN } from "./sehen-regeln.mjs";
import { rasterHinweise } from "./ausrichtung-lernen-regeln.mjs";
import { lernen, lernbar, seitenName, standLaden, urteilSpeichern as ausrichtungUrteil } from "./ausrichtung-lernen.mjs";
import { variantenBewerten } from "./mission-regeln.mjs";
import { atelierServer, serverMerken, serverVergessen } from "./atelier-server.mjs";
import { missionLaden, missionSpeichern, vorschlaegeLaden, vorschlaegeSpeichern, auswahlSpeichern, auswahlLaden } from "./mission.mjs";

const arg = (n, std) => { const i = process.argv.indexOf(`--${n}`); return i > 0 && process.argv[i + 1] !== undefined && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : std; };
const win = process.platform === "win32";
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || (win ? path.join(process.env.LOCALAPPDATA || "", "Android", "Sdk") : path.join(os.homedir(), "Android", "Sdk"));
const adbPfad = path.join(sdk, "platform-tools", win ? "adb.exe" : "adb");
const emuPfad = path.join(sdk, "emulator", win ? "emulator.exe" : "emulator");
const TOKEN = randomBytes(16).toString("hex");
const jobs = new Map();
const MIME = { ".png": "image/png", ".jpg": "image/jpeg", ".md": "text/markdown; charset=utf-8", ".json": "application/json; charset=utf-8", ".html": "text/html; charset=utf-8" };

const lauf = (cmd, args, ms = 15000, binaer = false) => new Promise((ok) => execFile(cmd, args, { encoding: binaer ? "buffer" : "utf8", timeout: ms, maxBuffer: 64 * 1024 * 1024, windowsHide: true }, (e, aus) => ok({ ok: !e, aus })));
// Auch lange Namen beim Debuggen über WLAN („adb-….__adb-tls-connect._tcp“).
const GERAET_SERIE = /^[\w:.\-]{3,80}$/;
const senden = (res, code, daten, typ = "application/json; charset=utf-8") => { res.writeHead(code, { "Content-Type": typ, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" }); res.end(typeof daten === "string" || Buffer.isBuffer(daten) ? daten : JSON.stringify(daten)); };
const body = (req) => new Promise((ok, no) => { let t = ""; req.on("data", (d) => { t += d; if (t.length > 8e6) { no(new Error("zu groß")); req.destroy(); } }); req.on("end", () => { try { ok(t ? JSON.parse(t) : {}); } catch (e) { no(e); } }); });

/** Startet den Emulator losgelöst. Bricht er in den ersten Sekunden ab, kommt seine Fehlermeldung zurück. */
async function emulatorStarten(avd) {
  const protokoll = path.join(await mkdtemp(path.join(os.tmpdir(), "leifui-emulator-")), "emulator.log");
  const fd = openSync(protokoll, "w");
  const kind = spawn(emuPfad, ["-avd", avd, "-no-snapshot-save"], { detached: true, stdio: ["ignore", fd, fd], windowsHide: true });
  closeSync(fd);
  const code = await new Promise((ok) => {
    const uhr = setTimeout(() => ok(0), 5000);
    const ende = (c) => { clearTimeout(uhr); ok(c ?? 1); };
    kind.once("exit", ende);
    kind.once("error", () => ende(1));
  });
  kind.unref();
  if (!code) return null;
  const zeilen = (await readFile(protokoll, "utf8").catch(() => "")).replace(/\x1b\[[\d;]*m/g, "").split(/\r?\n/).filter((z) => /ERROR|PANIC|FATAL/i.test(z));
  if (zeilen.some((z) => /multiple emulators|already running|another emulator/i.test(z))) return "Dieser Emulator läuft schon. Gerät oben wählen (ggf. „Geräte neu laden“).";
  return `Emulator hat sich beendet: ${zeilen.slice(-3).join(" ").replace(/\s+/g, " ").slice(0, 300) || `Code ${code}`}`;
}

function cookieLesen(req, name) {
  const roh = String(req.headers.cookie || "");
  for (const teil of roh.split(";")) {
    const [k, ...rest] = teil.trim().split("=");
    if (k === name) return decodeURIComponent(rest.join("="));
  }
  return "";
}

function sicherInnerhalb(wurzel, relPfad) {
  const abs = path.resolve(wurzel, String(relPfad || ""));
  if (!abs.startsWith(wurzel + path.sep) || /[\\/]\.git(?:[\\/]|$)|[\\/]node_modules(?:[\\/]|$)|\.env/i.test(abs)) return null;
  return abs;
}

async function leifuiKonfig(wurzel = projektWurzel()) {
  return readFile(path.join(wurzel, "leifui.json"), "utf8").then(JSON.parse).catch(() => ({}));
}

async function tokenDateienFinden(wurzel = projektWurzel(), konfig = {}) {
  const kandidaten = [
    ...(typeof konfig.tokens === "string" && konfig.tokens ? [konfig.tokens] : []),
    "src/tokens.css",
    "src/styles/tokens.css",
    "src/styles/variables.css",
    "src/app.css",
    "src/index.css",
    "styles/tokens.css",
    "styles/globals.css",
    "app/globals.css",
    "css/tokens.css",
    "public/tokens.css",
    "tokens.css",
    "anwendung/css/tokens.css",
    "anwendung/css/themen.css",
  ];
  const funde = [];
  for (const rel of [...new Set(kandidaten)]) {
    const abs = sicherInnerhalb(wurzel, rel);
    if (abs && existsSync(abs) && /\.css$/i.test(abs)) funde.push(path.relative(wurzel, abs).replace(/\\/g, "/"));
  }
  return funde;
}

function studioPfade(wurzel = projektWurzel()) {
  const basis = path.join(wurzel, ".leifui", "studio");
  return {
    basis,
    entwuerfe: path.join(basis, "entwuerfe"),
    papierkorb: path.join(basis, "papierkorb"),
    sicherung: path.join(basis, "sicherung"),
  };
}

async function entwuerfeAuflisten(wurzel) {
  const { entwuerfe } = studioPfade(wurzel);
  await mkdir(entwuerfe, { recursive: true });
  const liste = [];
  for (const e of await readdir(entwuerfe, { withFileTypes: true }).catch(() => [])) {
    if (!e.isDirectory() || entwurfName(e.name) !== e.name) continue;
    const dir = path.join(entwuerfe, e.name);
    const info = await readFile(path.join(dir, "info.json"), "utf8").then(JSON.parse).catch(() => ({ titel: e.name, notiz: "" }));
    const cssPfad = path.join(dir, "entwurf.css");
    const s = await stat(cssPfad).catch(() => null);
    liste.push({ name: e.name, titel: info.titel || e.name, notiz: info.notiz || "", geaendert: s?.mtimeMs || 0 });
  }
  return liste.sort((a, b) => b.geaendert - a.geaendert);
}

async function warteAufBereit(url, ms = 15000, laeuft = () => true) {
  for (const frist = Date.now() + ms; laeuft() && Date.now() < frist;) {
    // Ein Server, der annimmt und nie antwortet, darf die Frist nicht um Minuten überziehen;
    // ein langsamer erster Aufbau (Entwicklungsserver) bekommt trotzdem einige Sekunden.
    const signal = AbortSignal.timeout(Math.min(10000, Math.max(3000, frist - Date.now())));
    // Jede Antwort unter 500 zählt: Apps leiten „/“ um oder verlangen dort eine Anmeldung.
    if (await fetch(url, { redirect: "manual", signal }).then((r) => r.status < 500, () => false)) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

function jobStarten(name, p) {
  const { skript, argumente } = auftragBauen(name, p);
  const id = randomBytes(4).toString("hex");
  const j = { id, name, status: "läuft", log: "", start: Date.now() };
  jobs.set(id, j);
  const kind = spawn(process.execPath, skriptArgumente(skript, argumente), { cwd: projektWurzel(), env: process.env, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  kind.stdout.on("data", (d) => { j.log += d; }); kind.stderr.on("data", (d) => { j.log += d; });
  const uhr = setTimeout(() => kind.kill(), 20 * 60 * 1000);
  kind.on("close", (code) => { clearTimeout(uhr); j.status = code === 0 ? "fertig" : "fehler"; j.code = code; j.ende = Date.now(); });
  return id;
}

async function dateiErlaubt(pfad) {
  const abs = path.resolve(projektWurzel(), pfad || "");
  const wurzel = projektWurzel();
  if (!abs.startsWith(wurzel + path.sep) || !MIME[path.extname(abs).toLowerCase()] || /[\\/]\.git[\\/]|node_modules|\.env/i.test(abs)) return null;
  return existsSync(abs) ? abs : null;
}

async function studioSeitenFinden(wurzel, konfig = {}) {
  const seiten = [];
  const add = (label, pfad) => {
    if (pfad && !seiten.some((s) => s.pfad === pfad)) seiten.push({ label: label || pfad, pfad });
  };
  const map = konfig?.lokal?.seiten;
  if (map && typeof map === "object") {
    for (const pfad of Object.keys(map)) add(pfad, pfad);
  }
  if (Array.isArray(konfig?.seiten)) {
    for (const eintrag of konfig.seiten) {
      const roh = String(eintrag || "").trim();
      if (!roh) continue;
      if (roh.startsWith("/")) { add(roh, roh); continue; }
      try {
        const u = new URL(roh);
        const pf = `${u.pathname}${u.search}${u.hash}` || "/";
        add(pf, pf);
      } catch {}
    }
  }
  if (existsSync(path.join(wurzel, "anwendung", "js", "settings.js"))) {
    const bereiche = [
      ["Startseite", "/app"], ["Kalender", "/app?bereich=kalender"], ["Aufgaben", "/app?bereich=aufgaben"],
      ["Projekte", "/app?bereich=projekte"], ["Gewohnheiten", "/app?bereich=habits"],
      ["Notizen", "/app?bereich=notizen"], ["Timer", "/app?bereich=timer"], ["Profil", "/app?bereich=profil"],
    ];
    for (const [label, pfad] of bereiche) add(label, pfad);
  }
  return seiten;
}

const STUDIO_DEMO_HTML = `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>LeifUI Demo-App</title>
<style>
:root{--bg:#f7f5f0;--surface:#ffffff;--text:#111111;--muted:#8a857c;--accent:#ffd93d;--radius:4px;--font:system-ui,-apple-system,"Segoe UI",sans-serif}
*{box-sizing:border-box}
body{margin:0;padding:20px;background:var(--bg);color:var(--text);font:16px/1.45 var(--font)}
main{max-width:440px;margin:0 auto;display:flex;flex-direction:column;gap:16px}
.card{background:var(--surface);border:2px solid var(--text);border-radius:var(--radius);padding:18px;box-shadow:4px 4px 0 var(--text)}
h1{margin:0 0 6px;font-size:22px}
p{margin:0}
.hinweis-schwach{color:var(--muted);font-size:13px}
.aktionen{display:flex;gap:10px;align-items:center;margin-top:12px;flex-wrap:wrap}
button.haupt{height:48px;padding:0 18px;font:700 16px/1 var(--font);background:var(--accent);color:var(--text);border:2px solid var(--text);border-radius:var(--radius);box-shadow:3px 3px 0 var(--text);cursor:pointer}
button.mini{height:32px;padding:0 10px;font:600 13px/1 var(--font);background:var(--surface);color:var(--text);border:2px solid var(--text);border-radius:var(--radius);cursor:pointer}
.liste{display:flex;flex-direction:column;gap:8px;margin-top:8px}
.eintrag{display:flex;align-items:center;justify-content:space-between;padding:10px 12px;border:1px solid #d7d2c8;border-radius:var(--radius);background:var(--bg)}
</style>
</head>
<body>
<main>
  <section class="card">
    <h1>Tagesfokus (Demo)</h1>
    <p class="hinweis-schwach">Hinweis mit bewusst niedrigem Kontrast für den Live-Check.</p>
    <div class="aktionen">
      <button type="button" class="haupt" id="demoAdd">+ Aufgabe anlegen</button>
      <button type="button" class="mini" id="demoFilter">Filter</button>
    </div>
  </section>
  <section class="card">
    <strong>Offene Aufgaben</strong>
    <div class="liste" id="demoListe">
      <div class="eintrag"><span>Tippfläche prüfen (&ge; 44 px)</span><button type="button" class="mini">Fertig</button></div>
      <div class="eintrag"><span>Akzentfarbe im Token-Editor testen</span><button type="button" class="mini">Fertig</button></div>
    </div>
  </section>
</main>
<script>
document.getElementById("demoAdd").onclick = function () {
  var list = document.getElementById("demoListe");
  var row = document.createElement("div");
  row.className = "eintrag";
  var nr = list.children.length + 1;
  row.innerHTML = '<span>Neuer Demo-Punkt #' + nr + '</span><button type="button" class="mini">Fertig</button>';
  list.appendChild(row);
};
document.getElementById("demoListe").onclick = function (e) {
  if (e.target && e.target.tagName === "BUTTON") e.target.closest(".eintrag")?.remove();
};
</script>
</body>
</html>`;

function jsonAusTextLesen(roh) {
  if (roh && typeof roh === "object" && !Array.isArray(roh)) return roh;
  const s = String(roh || "").trim();
  if (!s) return null;
  try {
    const j = JSON.parse(s);
    if (j && typeof j === "object") {
      if (typeof j.response === "string") return jsonAusTextLesen(j.response) || j;
      if (typeof j.result === "string") return jsonAusTextLesen(j.result) || j;
      return j;
    }
  } catch {}
  const m = s.match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch {} }
  return null;
}

async function studioKiMitAnbieter(provider, { args, system, prompt, schema, bilder, wurzel, onProzess }) {
  if (provider === "claude") {
    const { prozess, antwortPromise } = claudeProzessStarten(args, kiNachricht(prompt, bilder), wurzel, claudeUmgebung(process.env));
    onProzess?.(prozess);
    return antwortPromise;
  }
  const tmp = await mkdtemp(path.join(os.tmpdir(), `leifui-studio-${provider}-`));
  const bildPfade = [];
  let codexHome = null;
  try {
    for (let i = 0; i < bilder.length; i++) {
      const b = bilder[i];
      const ext = /jpe?g/i.test(b.media_type || "") ? ".jpg" : /webp/i.test(b.media_type || "") ? ".webp" : ".png";
      const p = path.join(tmp, `ref-${i + 1}${ext}`);
      await writeFile(p, Buffer.from(b.data, "base64"));
      bildPfade.push(p);
    }
    if (provider === "codex") {
      const schemaDatei = path.join(tmp, "schema.json");
      const ausDatei = path.join(tmp, "antwort.json");
      await writeFile(schemaDatei, JSON.stringify(schemaStrikt(schema)));
      codexHome = await codexIsoliertVorbereiten({});
      const cArgs = ["exec", "--ephemeral", "--skip-git-repo-check", "-s", "read-only", "--color", "never", "-c", 'model_reasoning_effort="low"', "--output-schema", schemaDatei, "-o", ausDatei];
      for (const p of bildPfade) cArgs.push("-i", p);
      cArgs.push("-");
      const r = await cliStarten("codex", cArgs, { stdinText: `${system}\n\n${prompt}`, cwd: wurzel, env: codexHome.env, zeitMs: 120000 });
      const inhalt = await readFile(ausDatei, "utf8").catch(() => r.aus);
      const parsed = jsonAusTextLesen(inhalt);
      if (parsed) return parsed;
      throw new Error(`codex endete mit ${r.code}: ${(r.fehler || inhalt || "").trim().slice(-300)}`);
    }
    const bildHinweise = bildPfade.map((p, i) => `Referenzbild ${i + 1}: @${p}`).join("\n");
    const gPrompt = `${system}\n\n${prompt}${bildHinweise ? `\n\n${bildHinweise}` : ""}\n\nAntworte ausschließlich als gültiges JSON gemäß diesem Schema (kein Markdown):\n${JSON.stringify(schema)}`;
    const r = await cliStarten("gemini", ["--skip-trust", "-o", "json", "-p", gPrompt], { cwd: wurzel, zeitMs: 120000 });
    const parsed = jsonAusTextLesen(r.aus);
    if (parsed) return parsed;
    throw new Error(`gemini endete mit ${r.code}: ${(r.fehler || r.aus || "").trim().slice(-300)}`);
  } finally {
    await rm(tmp, { recursive: true, force: true }).catch(() => {});
    if (codexHome?.homeDir) await rm(codexHome.homeDir, { recursive: true, force: true }).catch(() => {});
  }
}

function claudeProzessStarten(args, stdinText, cwd, env, timeoutMs = 120000) {
  const jsEinstieg = npmCmdEinstieg("claude", { pathEnv: env.PATH || process.env.PATH });
  const p = jsEinstieg
    ? spawn(process.execPath, [jsEinstieg, ...args], { cwd, shell: false, windowsHide: true, env })
    : win
      ? spawn(`claude ${args.map(shellArg).join(" ")}`, { cwd, shell: true, windowsHide: true, env })
      : spawn("claude", args, { cwd, shell: false, windowsHide: true, env });
  const antwortPromise = new Promise((ok, fehlschlag) => {
    let aus = "", fehler = "", abgelaufen = false;
    const uhr = setTimeout(() => { abgelaufen = true; try { p.kill(); } catch {} fehlschlag(new Error("KI-Zeitlimit überschritten")); }, timeoutMs);
    p.on("spawn", () => { p.stdin.end(stdinText); });
    p.stdout.on("data", (d) => { aus += d; });
    p.stderr.on("data", (d) => { fehler += d; });
    p.on("error", (e) => { clearTimeout(uhr); if (!abgelaufen) fehlschlag(e); });
    p.on("close", (code, sig) => {
      clearTimeout(uhr);
      if (abgelaufen) return;
      if (sig) return fehlschlag(new Error("KI-Auftrag gestoppt."));
      const ende = aus.split("\n").map((z) => { try { return JSON.parse(z); } catch { return null; } }).filter((e) => e?.type === "result").at(-1);
      if (!ende) return fehlschlag(new Error(`claude endete mit ${code}: ${fehler.slice(0, 300)}`));
      if (ende.is_error) return fehlschlag(new Error(`claude Fehler: ${String(ende.result || "").slice(0, 300)}`));
      const so = ende.structured_output ?? (() => {
        try { return JSON.parse(ende.result); } catch {
          const m = String(ende.result || "").match(/\{[\s\S]*\}/);
          try { return m ? JSON.parse(m[0]) : null; } catch { return null; }
        }
      })();
      if (!so) return fehlschlag(new Error(`Keine lesbare KI-Antwort: ${String(ende.result || "").slice(0, 150)}`));
      ok(so);
    });
  });
  return { prozess: p, antwortPromise };
}

export function server() {
  const status = {
    proxyZiel: null,
    appKind: null,
    kiKind: null,
    androidGroessen: new Map(),
  };
  let initialGeprueft = false;
  const zielInitialisieren = async () => {
    if (initialGeprueft) return;
    initialGeprueft = true;
    const k = await leifuiKonfig();
    if (k?.sitzung?.url) {
      try { status.proxyZiel = proxyZielPruefen(k.sitzung.url); } catch {}
    }
  };
  let appEnde = Promise.resolve();
  /** Beendet App (samt Kindern, z. B. npm → node) und KI-Lauf. → fertig, sobald die App weg ist. */
  const appBeenden = () => {
    if (status.appKind) appEnde = beenden(status.appKind).then((rest) => { for (const port of rest) console.warn(`Auf Port ${port} antwortet nach dem Beenden noch ein Programm. Gehört es zur App, bitte selbst beenden.`); }).catch(() => {});
    try { status.kiKind?.kill(); } catch {}
    status.appKind = null;
    status.kiKind = null;
    return appEnde;
  };

  /** „App starten“: nutzt eine laufende App oder startet „sitzung.server“ aus leifui.json. */
  async function appStarten(res, wurzel) {
    const k = await leifuiKonfig(wurzel);
    const s = k?.sitzung;
    if (!s?.url) return senden(res, 400, { fehler: "Keine „sitzung“ in leifui.json konfiguriert." });
    const ziel = proxyZielPruefen(s.url);
    if (s.server?.bereit && await warteAufBereit(s.server.bereit, 600)) {
      status.proxyZiel = ziel;
      return senden(res, 200, { ok: true, bereitsAktiv: true, url: ziel.voll, pfad: ziel.pfad });
    }
    if (!s.server?.befehl?.length) return senden(res, 400, { fehler: "Kein Serverbefehl in leifui.json → sitzung.server." });
    await appBeenden(); // das alte Programm hält sonst noch den Port
    // Wie „leifui projekt“: npm & Co. sind unter Windows .cmd-Dateien, fehlende Programme melden statt abstürzen.
    const app = await teilStarten({ ordner: ".", start: s.server.befehl, env: s.server.env }, wurzel);
    // Der Verweis bleibt, auch wenn das Start-Programm fertig ist: sein Server läuft womöglich weiter.
    status.appKind = app.kind;
    const bereitUrl = s.server.bereit || ziel.origin;
    zielMerken(app, bereitUrl);
    const ok = await warteAufBereit(bereitUrl, 60000, () => app.kind.exitCode === null && !app.kind.signalCode);
    if (!ok) {
      appBeenden();
      return senden(res, 502, { fehler: `App-Server antwortet nicht: ${bereitUrl}\n${ausgabeEnde(app)}`.trim() });
    }
    status.proxyZiel = ziel;
    return senden(res, 200, { ok: true, gestartet: true, url: ziel.voll, pfad: ziel.pfad });
  }

  /** Anfrage an die geöffnete App durchreichen; HTML bekommt die Studio-Bridge. */
  async function weiterleiten(req, res, u, wurzel) {
    const ziel = new URL(status.proxyZiel.origin);
    const konfig = await leifuiKonfig(wurzel);
    const kOrigin = konfig?.sitzung?.url ? (() => { try { return new URL(konfig.sitzung.url).origin; } catch { return ""; } })() : "";
    const selbesZiel = Boolean(kOrigin && kOrigin === ziel.origin);
    // LeifUIs Schlüssel (in Adresse oder Referer) erreicht die App nie.
    const anfrage = proxyAnfrageKopf(req.headers, ziel);
    if (anfrage.referer) anfrage.referer = anfrage.referer.replaceAll(TOKEN, "");
    const proxyReq = http.request({
      hostname: ziel.hostname,
      port: Number(ziel.port) || 80,
      path: (u.pathname + u.search).replaceAll(TOKEN, ""),
      method: req.method,
      headers: anfrage,
    }, async (ant) => {
      const kopf = proxyAntwortKopf(ant.headers, ziel, req.headers.cookie);
      for (const k of Object.keys(kopf)) if (/^content-security-policy|^x-frame-options|^report-to|^reporting-endpoints/i.test(k)) delete kopf[k];
      kopf["cache-control"] = "no-store";
      const istHtml = String(kopf["content-type"] || "").includes("text/html") && req.method !== "HEAD" && ![204, 304].includes(ant.statusCode);
      // Die Bridge bekommt nur eine ganze Seite, nicht HTML-Schnipsel, die die App selbst nachlädt (htmx, Turbo).
      const dest = req.headers["sec-fetch-dest"] || "";
      const istSeite = !dest || ["document", "iframe", "frame", "embed", "object"].includes(dest);
      if (!istHtml) {
        res.writeHead(ant.statusCode || 200, kopf);
        pipeline(ant, res, () => {}); // Abbruch auf einer Seite beendet auch die andere
        return;
      }
      const teile = [];
      // Reißt die Verbindung ab (App beendet, Browser lädt neu), darf das den Server nicht mitreißen.
      try { for await (const teil of ant) teile.push(teil); }
      catch { return res.headersSent || res.destroyed ? res.destroy() : senden(res, 502, { fehler: "Lokaler App-Server hat die Antwort abgebrochen." }); }
      let roh = Buffer.concat(teile);
      const kodierung = String(kopf["content-encoding"] || "").trim().toLowerCase();
      if (kodierung === "identity") delete kopf["content-encoding"];
      else if (kodierung) { // manche Server packen trotz fehlendem „Accept-Encoding“
        const entpacken = { gzip: zlib.gunzipSync, "x-gzip": zlib.gunzipSync, br: zlib.brotliDecompressSync, deflate: zlib.inflateSync, zstd: zlib.zstdDecompressSync }[kodierung];
        try { roh = entpacken(roh); delete kopf["content-encoding"]; }
        catch { delete kopf["content-length"]; return res.writeHead(ant.statusCode || 200, kopf).end(roh); }
      }
      // latin1 bildet jedes Byte ab: ASCII-Änderungen passen so in UTF-8 wie in alte Zeichensätze.
      let html = appAdressenRelativ(roh.toString("latin1"), ziel);
      if (istSeite) html = htmlMitStudioBridge(html, {
        bridgeUrl: "/studio-bridge.js", // ohne Schlüssel in der Adresse: das Cookie genügt
        initSkriptUrl: selbesZiel && konfig?.sitzung?.init ? "/studio-init.js" : null,
        speicher: selbesZiel ? konfig?.sitzung?.speicher : null,
      });
      delete kopf["content-length"];
      res.writeHead(ant.statusCode || 200, kopf).end(Buffer.from(html, "latin1"));
    });
    proxyReq.on("error", () => { if (!res.headersSent) senden(res, 502, { fehler: "Lokaler App-Server antwortet nicht." }); });
    // Bricht der Browser ab (z. B. Live-Datenstrom beim Neuladen), auch die Verbindung zur App schließen.
    res.on("close", () => { if (!res.writableFinished) proxyReq.destroy(); });
    req.pipe(proxyReq);
  }

  const atelier = atelierServer({ token: TOKEN, basis: () => `http://127.0.0.1:${srv.address().port}`, proxySetzen: (ziel) => { initialGeprueft = true; status.proxyZiel = ziel; } });
  const srv = http.createServer(async (req, res) => {
    srv.letzteAnfrage = Date.now();
    try {
      await zielInitialisieren();
      // Voranstellen statt auflösen: „//a/b“ ist hier ein Pfad, sonst würde „a“ als Rechnername gelesen und fehlte.
      const u = new URL(req.url.startsWith("/") ? `http://localhost${req.url}` : req.url, "http://localhost");
      if (u.pathname === "/favicon.ico") return senden(res, 204, "");
      const wurzel = projektWurzel();
      // Ein richtiger Schlüssel zählt, egal woher: Apps nutzen „?t=“ oft selbst (z. B. gegen den Cache).
      const token = [req.headers["x-leifui-token"], u.searchParams.get("t"), cookieLesen(req, "leifui_t")].find((x) => x === TOKEN) || "";
      const erlaubt = zugriffErlaubt({ host: req.headers.host, token, erwartet: TOKEN, herkunft: req.headers.origin || "", seite: req.headers["sec-fetch-site"] })
        || (["/", "/atelier", "/atelier/entwurf"].includes(u.pathname) && req.method === "GET" && zugriffErlaubt({ host: req.headers.host, token: u.searchParams.get("t") || cookieLesen(req, "leifui_t"), erwartet: TOKEN }));
      if (!erlaubt) return senden(res, 403, { fehler: "Kein Zugriff (Token fehlt oder falsch)." });

      // LeifUI schickt den Schlüssel bei eigenen Aufrufen immer mit, die App nur das Cookie: ihr „/api/…“ gehört ihr.
      const eigene = req.headers["x-leifui-token"] === TOKEN || u.searchParams.get("t") === TOKEN;
      if (status.proxyZiel && u.pathname.startsWith("/api/") && !eigene) return await weiterleiten(req, res, u, wurzel);
      // Eigene Schnittstellen nie allein per Cookie für andere lokale Seiten: ein GET (z. B. <img>) kommt ohne
      // Origin, und andere Ports desselben Rechners gelten dem Browser als „same-site“.
      if (u.pathname.startsWith("/api/") && !eigene && !["same-origin", "none", undefined].includes(req.headers["sec-fetch-site"])) return senden(res, 403, { fehler: "Kein Zugriff von anderen Seiten." });

      // Im Vorschau-Rahmen und im Aufnahme-Browser gehören „/“ und „/atelier…“ der geöffneten App, sonst LeifUI selbst.
      const fuerApp = status.proxyZiel && u.searchParams.get("t") !== TOKEN && (["iframe", "frame"].includes(req.headers["sec-fetch-dest"]) || cookieLesen(req, "leifui_app") === "1");
      if (u.pathname === "/" && !fuerApp) {
        const html = (await readFile(path.join(PAKET, "oberflaeche", "index.html"), "utf8")).replace("__TOKEN__", TOKEN);
        res.writeHead(200, {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
          // Die Adresse enthält den Schlüssel: nie als Referer weitergeben (auch nicht an die Vorschau).
          "Referrer-Policy": "no-referrer",
          "Set-Cookie": `leifui_t=${TOKEN}; HttpOnly; SameSite=Strict; Path=/`,
        });
        res.end(html);
        return;
      }
      // LeifUIs eigene Entwurfs-Vorschau (im Rahmen, mit „projekt“) bleibt beim Atelier.
      const atelierDerApp = fuerApp && /^\/atelier(\/|$)/.test(u.pathname) && !u.searchParams.has("projekt");
      if (!atelierDerApp && await atelier.behandeln(req, res, u, { senden, body })) return;
      if (u.pathname === "/studio-bridge.js") {
        // Messung und Linien kommen aus demselben Quelltext wie im Prüflauf.
        const werkzeug = `window.__leifuiAusrichtung={messen:${ausrichtungMessen},zeichnen:${hilfslinienZeichnen}};\n`;
        return senden(res, 200, werkzeug + await readFile(path.join(PAKET, "oberflaeche", "studio-bridge.js"), "utf8"), "text/javascript; charset=utf-8");
      }
      if (u.pathname === "/api/studio/demo-app") {
        const html = htmlMitStudioBridge(STUDIO_DEMO_HTML, { bridgeUrl: "/studio-bridge.js" });
        return senden(res, 200, html, "text/html; charset=utf-8");
      }
      if (u.pathname === "/studio-init.js") {
        const k = await leifuiKonfig(wurzel);
        const initAbs = k?.sitzung?.init ? sicherInnerhalb(wurzel, k.sitzung.init) : null;
        if (!initAbs || !existsSync(initAbs)) return senden(res, 204, "", "text/javascript; charset=utf-8");
        return senden(res, 200, await readFile(initAbs, "utf8"), "text/javascript; charset=utf-8");
      }
      if (u.pathname === "/api/studio/zustand") {
        const k = await leifuiKonfig(wurzel);
        const s = k?.sitzung || null;
        const appBereit = s?.server?.bereit ? await warteAufBereit(s.server.bereit, 400) : false;
        const { sicherung } = studioPfade(wurzel);
        const hatSicherung = (await readdir(sicherung).catch(() => [])).length > 0;
        return senden(res, 200, {
          entwuerfe: await entwuerfeAuflisten(wurzel),
          presets: GERAET_PRESETS,
          formen: STUDIO_FORMEN,
          schriftPaare: STUDIO_SCHRIFT_PAARE,
          seiten: await studioSeitenFinden(wurzel, k),
          kiLaeuft: Boolean(status.kiKind),
          proxyZiel: status.proxyZiel?.voll || null,
          appUrl: s?.url || null,
          appBereit,
          hatSitzung: Boolean(s?.server?.befehl?.length && s?.url),
          tokenDateien: await tokenDateienFinden(wurzel, k),
          hatSicherung,
        });
      }
      if (u.pathname === "/api/studio/ziel" && req.method === "POST") {
        const b = await body(req);
        status.proxyZiel = proxyZielPruefen(b?.url);
        return senden(res, 200, { ok: true, proxyZiel: status.proxyZiel.voll, pfad: status.proxyZiel.pfad });
      }
      if (u.pathname === "/api/studio/app-starten" && req.method === "POST") {
        // Nur ein Start zur Zeit: ein Doppelklick ließe sonst beide am selben Port scheitern.
        if (status.appStartet) return senden(res, 409, { fehler: "Die App startet gerade." });
        status.appStartet = true;
        return await appStarten(res, wurzel).finally(() => { status.appStartet = false; });
      }
      if (u.pathname === "/api/studio/entwuerfe") {
        return senden(res, 200, await entwuerfeAuflisten(wurzel));
      }
      if (u.pathname === "/api/studio/entwurf" && req.method === "GET") {
        const name = entwurfName(u.searchParams.get("name"));
        if (!name) return senden(res, 400, { fehler: "Ungültiger Entwurfsname." });
        const dir = path.join(studioPfade(wurzel).entwuerfe, name);
        if (!existsSync(dir)) return senden(res, 404, { fehler: "Entwurf nicht gefunden." });
        const css = await readFile(path.join(dir, "entwurf.css"), "utf8").catch(() => "");
        const info = await readFile(path.join(dir, "info.json"), "utf8").then(JSON.parse).catch(() => ({ titel: name, notiz: "" }));
        return senden(res, 200, { name, css, info });
      }
      if (u.pathname === "/api/studio/entwurf" && req.method === "POST") {
        const b = await body(req);
        const titel = String(b?.titel || "").trim().slice(0, 80) || "Neuer Entwurf";
        const basis = entwurfName(titel) || "entwurf";
        const vorhanden = new Set((await entwuerfeAuflisten(wurzel)).map((e) => e.name));
        let neu = basis;
        for (let i = 2; vorhanden.has(neu); i++) neu = `${basis.slice(0, 36)}-${i}`;
        const { entwuerfe } = studioPfade(wurzel);
        const dir = path.join(entwuerfe, neu);
        await mkdir(dir, { recursive: true });
        let css = `/* Entwurf „${titel.replace(/\*\//g, "")}“ */\n`;
        if (b?.vorlage) {
          const v = entwurfName(b.vorlage);
          if (v) css = await readFile(path.join(entwuerfe, v, "entwurf.css"), "utf8").catch(() => css);
        } else if (typeof b?.css === "string" && b.css.trim()) {
          css = b.css;
        }
        await writeFile(path.join(dir, "entwurf.css"), css);
        await writeFile(path.join(dir, "info.json"), JSON.stringify({ titel, notiz: "", erstellt: new Date().toISOString() }, null, 2) + "\n");
        return senden(res, 200, { name: neu, titel });
      }
      if (u.pathname === "/api/studio/entwurf" && req.method === "PUT") {
        const name = entwurfName(u.searchParams.get("name"));
        if (!name) return senden(res, 400, { fehler: "Ungültiger Entwurfsname." });
        const dir = path.join(studioPfade(wurzel).entwuerfe, name);
        if (!existsSync(dir)) return senden(res, 404, { fehler: "Entwurf nicht gefunden." });
        const b = await body(req);
        if (typeof b?.css === "string") await writeFile(path.join(dir, "entwurf.css"), b.css);
        if (b?.info) {
          const alt = await readFile(path.join(dir, "info.json"), "utf8").then(JSON.parse).catch(() => ({ titel: name, notiz: "" }));
          if (typeof b.info.titel === "string") alt.titel = b.info.titel.slice(0, 80);
          if (typeof b.info.notiz === "string") alt.notiz = b.info.notiz.slice(0, 4000);
          await writeFile(path.join(dir, "info.json"), JSON.stringify(alt, null, 2) + "\n");
        }
        return senden(res, 200, { ok: true, name });
      }
      if (u.pathname === "/api/studio/entwurf" && req.method === "DELETE") {
        const name = entwurfName(u.searchParams.get("name"));
        if (!name) return senden(res, 400, { fehler: "Ungültiger Entwurfsname." });
        const p = studioPfade(wurzel);
        const dir = path.join(p.entwuerfe, name);
        if (!existsSync(dir)) return senden(res, 404, { fehler: "Entwurf nicht gefunden." });
        await mkdir(p.papierkorb, { recursive: true });
        await rename(dir, path.join(p.papierkorb, `${name}-${Date.now()}`));
        return senden(res, 200, { ok: true });
      }
      if (u.pathname === "/api/studio/uebernehmen" && req.method === "POST") {
        const b = await body(req);
        const name = entwurfName(b?.name);
        if (!name) return senden(res, 400, { fehler: "Entwurf fehlt." });
        const zielAbs = sicherInnerhalb(wurzel, b?.zieldatei);
        if (!zielAbs || !/\.css$/i.test(zielAbs) || !existsSync(zielAbs)) {
          return senden(res, 400, { fehler: "Zieldatei muss eine existierende CSS-Datei im Projekt sein." });
        }
        const entwurfCss = await readFile(path.join(studioPfade(wurzel).entwuerfe, name, "entwurf.css"), "utf8").catch(() => null);
        if (entwurfCss === null) return senden(res, 404, { fehler: "Entwurf nicht gefunden." });
        const tokenRegeln = regelnLesen(entwurfCss).filter((r) => r.eigenschaft.startsWith("--"));
        const altCss = await readFile(zielAbs, "utf8");
        const plan = tokensAnwenden(altCss, tokenRegeln);
        const relZiel = path.relative(wurzel, zielAbs).replace(/\\/g, "/");
        if (b?.dryRun) return senden(res, 200, { zieldatei: relZiel, geaendert: plan.geaendert, offen: plan.offen });
        if (!plan.geaendert.length) return senden(res, 200, { ok: true, zieldatei: relZiel, geaendert: [], offen: plan.offen });
        const sichDir = path.join(studioPfade(wurzel).sicherung, new Date().toISOString().replace(/[:.]/g, "-"));
        await mkdir(sichDir, { recursive: true });
        const backupDatei = path.join(sichDir, "backup.css");
        await writeFile(backupDatei, altCss);
        await writeFile(path.join(sichDir, "liste.json"), JSON.stringify([{ datei: relZiel, sicherung: backupDatei }], null, 2));
        await writeFile(zielAbs, plan.css);
        return senden(res, 200, { ok: true, zieldatei: relZiel, geaendert: plan.geaendert, offen: plan.offen });
      }
      if (u.pathname === "/api/studio/zuruecknehmen" && req.method === "POST") {
        const sichBasis = studioPfade(wurzel).sicherung;
        const alle = (await readdir(sichBasis).catch(() => [])).sort();
        const letzte = alle.at(-1);
        if (!letzte) return senden(res, 404, { fehler: "Keine Sicherung zum Zurücknehmen gefunden." });
        const ordner = path.join(sichBasis, letzte);
        const liste = JSON.parse(await readFile(path.join(ordner, "liste.json"), "utf8"));
        for (const e of liste) {
          const zielAbs = sicherInnerhalb(wurzel, e.datei);
          if (zielAbs && existsSync(e.sicherung)) await copyFile(e.sicherung, zielAbs);
        }
        await rm(ordner, { recursive: true, force: true });
        return senden(res, 200, { ok: true, zurueck: liste.map((e) => e.datei) });
      }
      if (u.pathname === "/api/studio/sichten") return senden(res, 200, { svg: filterSvg(), sichten: SICHTEN.map((s) => ({ id: s.id, name: s.name, filter: filterCss(s), ueber: s.ueber || "none" })), daumen: { rechts: daumenSvg("rechts"), links: daumenSvg("links") } });
      if (u.pathname === "/api/studio/ausrichtung" && req.method === "POST") {
        const b = await body(req), m = b?.messung;
        if (!m || !["bedien", "reihen", "serien", "flaechen", "texte"].every((k) => Array.isArray(m[k]))) return senden(res, 400, { fehler: "Messung fehlt." });
        const route = String(b.route || "/"), demo = route.startsWith("/api/studio/");
        const url = status.proxyZiel && !demo && route.startsWith("/") ? status.proxyZiel.origin + route : null;
        const eigen = Boolean(url) && await lernbar(url, wurzel);
        const ergebnis = ausrichtungPruefen(m, { stand: await standLaden(wurzel), seite: seitenName(route) });
        const gelernt = eigen && b.lernen === true ? await lernen(ergebnis, m, wurzel, { uebergehen: false }) : null;
        return senden(res, 200, {
          seite: ergebnis.seite, geraet: ergebnis.geraet, lernbar: eigen, offen: ergebnis.offen.map((x) => x.id), still: ergebnis.still.length,
          inOrdnung: ergebnis.inOrdnung.length, linien: linienWaehlen(ergebnis), alleLinien: ergebnis.linien, verworfen: ergebnis.verworfen,
          befunde: buendeln(ergebnis.befunde).map((x) => ({ ...x, stellen: ergebnis.befunde.filter((y) => x.ids.includes(y.id)).map((y) => ({ id: y.id, korrektur: probeFolge(y.korrektur) })) })),
          gelernt: gelernt && { behoben: gelernt.behoben, neu: gelernt.neu, zurueck: gelernt.zurueck },
        });
      }
      if (u.pathname === "/api/studio/ausrichtung-urteil" && req.method === "POST") {
        const b = await body(req);
        try { for (const id of (Array.isArray(b?.ids) ? b.ids : []).slice(0, 200)) await ausrichtungUrteil(String(id), b.urteil, wurzel); } catch (e) { return senden(res, 400, { fehler: e.message }); }
        return senden(res, 200, { ok: true });
      }
      if (u.pathname === "/api/studio/ki" && req.method === "POST") {
        if (status.kiKind) return senden(res, 409, { fehler: "Die KI arbeitet noch." });
        const roh = await new Promise((ok, no) => {
          let t = "";
          req.on("data", (d) => { t += d; if (t.length > 26_000_000) { no(new Error("Anfrage zu groß")); req.destroy(); } });
          req.on("end", () => { try { ok(t ? JSON.parse(t) : {}); } catch (e) { no(e); } });
        });
        const frage = String(roh?.frage || "").trim();
        if (!frage) return senden(res, 400, { fehler: "Bitte einen Wunsch eingeben." });
        const art = roh?.art === "varianten" ? "varianten" : "aendern";
        const name = entwurfName(roh?.name);
        if (!name) return senden(res, 400, { fehler: "Entwurf fehlt." });
        const entwurfPfad = path.join(studioPfade(wurzel).entwuerfe, name, "entwurf.css");
        const altCss = await readFile(entwurfPfad, "utf8").catch(() => null);
        if (altCss === null) return senden(res, 404, { fehler: "Entwurf nicht gefunden." });
        const bilder = kiBilderPruefen(roh?.bilder || [], 4);
        const schema = art === "varianten" ? STUDIO_KI_VARIANTEN_SCHEMA : STUDIO_KI_AENDERN_SCHEMA;
        const { system, prompt } = studioKiAuftrag({
          frage,
          art,
          anzahl: roh?.anzahl,
          entwurfCss: altCss,
          tokens: roh?.tokens || [],
          ziel: roh?.ziel || null,
          theme: roh?.theme || "",
          breite: Number(roh?.breite) || 390,
          bilderAnzahl: bilder.length,
          raster: rasterHinweise(await standLaden(wurzel)),
        });
        const kette = anbieterKette(roh?.anbieter || process.env.LEIFUI_ANBIETER || "auto");
        const args = [
          "-p", "--output-format", "stream-json", "--verbose", "--input-format", "stream-json",
          "--model", "sonnet", "--effort", "low", "--tools", "", "--strict-mcp-config",
          "--disable-slash-commands", "--no-session-persistence",
          "--system-prompt", system, "--json-schema", JSON.stringify(schema),
        ];
        try {
          let antwort = null;
          let genutzterAnbieter = kette[0];
          let letzterFehler = null;
          for (let i = 0; i < kette.length; i++) {
            const provider = kette[i];
            try {
              antwort = await studioKiMitAnbieter(provider, {
                args, system, prompt, schema, bilder, wurzel,
                onProzess: (p) => { status.kiKind = p; },
              });
              genutzterAnbieter = provider;
              break;
            } catch (e) {
              letzterFehler = e;
              status.kiKind = null;
              if (i < kette.length - 1 && istFatalerJurorFehler(e.message)) continue;
              throw e;
            }
          }
          if (!antwort) throw letzterFehler || new Error("Keine KI-Antwort erhalten.");
          if (art === "aendern") {
            const neu = regelnAnwenden(altCss, antwort.regeln || []);
            if (neu.gesetzt > 0) await writeFile(entwurfPfad, neu.css);
            return senden(res, 200, { ok: true, art: "aendern", anbieter: genutzterAnbieter, satz: antwort.satz || "Änderungen angewendet.", css: neu.css, gesetzt: neu.gesetzt });
          }
          const varianten = (antwort.varianten || []).map((v, i) => {
            const resCss = regelnAnwenden(altCss, v.regeln || []);
            return {
              id: `ki-v${i + 1}`,
              titel: String(v.titel || `Variante ${i + 1}`).slice(0, 60),
              beschreibung: String(v.beschreibung || "").slice(0, 140),
              regeln: v.regeln || [],
              css: resCss.css,
            };
          });
          return senden(res, 200, { ok: true, art: "varianten", anbieter: genutzterAnbieter, varianten });
        } catch (e) {
          return senden(res, 502, { fehler: String(e.message || e).slice(0, 300) });
        } finally {
          status.kiKind = null;
        }
      }
      if (u.pathname === "/api/studio/ki-stopp" && req.method === "POST") {
        const gestoppt = Boolean(status.kiKind);
        try { status.kiKind?.kill(); } catch {}
        status.kiKind = null;
        return senden(res, 200, { ok: true, gestoppt });
      }
      if (u.pathname === "/api/android-aktion" && req.method === "POST") {
        const b = await body(req);
        const serie = String(b?.serie || "").trim();
        if (!GERAET_SERIE.test(serie)) return senden(res, 400, { fehler: "Gerät ungültig." });
        if (!existsSync(adbPfad)) return senden(res, 400, { fehler: "adb nicht gefunden." });
        const akt = androidAktionPruefen(b);
        if (akt.art === "key") {
          const r = await lauf(adbPfad, ["-s", serie, "shell", "input", "keyevent", String(akt.keycode)], 8000);
          return r.ok ? senden(res, 200, { ok: true }) : senden(res, 502, { fehler: "Android-Taste fehlgeschlagen." });
        }
        if (akt.art === "text") {
          const r = await lauf(adbPfad, ["-s", serie, "shell", akt.befehl], 30000);
          return r.ok ? senden(res, 200, { ok: true }) : senden(res, 502, { fehler: /keycombination/.test(akt.befehl) ? "Android-Texteingabe fehlgeschlagen (Umlaute brauchen Android 13 oder neuer)." : "Android-Texteingabe fehlgeschlagen." });
        }
        let groesse = akt.groesse || status.androidGroessen.get(serie);
        if (!groesse) {
          const wm = await lauf(adbPfad, ["-s", serie, "shell", "wm", "size"], 8000);
          const m = /Override size: (\d+)x(\d+)/.exec(String(wm.aus || "")) || /(\d+)x(\d+)/.exec(String(wm.aus || ""));
          groesse = m ? { b: Number(m[1]), h: Number(m[2]) } : { b: 1080, h: 2400 };
          status.androidGroessen.set(serie, groesse);
        }
        const adbArgs = akt.art === "tap"
          ? ["input", "tap", String(Math.round((akt.x / 100) * groesse.b)), String(Math.round((akt.y / 100) * groesse.h))]
          : ["input", "swipe", String(Math.round((akt.x1 / 100) * groesse.b)), String(Math.round((akt.y1 / 100) * groesse.h)), String(Math.round((akt.x2 / 100) * groesse.b)), String(Math.round((akt.y2 / 100) * groesse.h)), String(akt.dauerMs)];
        const r = await lauf(adbPfad, ["-s", serie, "shell", ...adbArgs], 8000);
        return r.ok ? senden(res, 200, { ok: true }) : senden(res, 502, { fehler: "Android-Eingabe fehlgeschlagen." });
      }
      if (u.pathname === "/api/geraete") {
        const d = existsSync(adbPfad) ? adbGeraete((await lauf(adbPfad, ["devices"])).aus) : [];
        await Promise.all(d.filter((g) => g.zustand === "device").map(async (g) => {
          g.bereit = String((await lauf(adbPfad, ["-s", g.serie, "shell", "getprop", "sys.boot_completed"], 8000)).aus).trim() === "1";
        }));
        const avds = existsSync(emuPfad) ? (await lauf(emuPfad, ["-list-avds"])).aus.split(/\r?\n/).map((x) => x.trim()).filter(Boolean) : [];
        return senden(res, 200, { geraete: d, avds, adb: existsSync(adbPfad), projekt: path.basename(projektWurzel()) });
      }
      if (u.pathname === "/api/emulator" && req.method === "POST") {
        const { avd } = await body(req);
        if (!/^[\w.\-]{1,60}$/.test(avd || "") || !existsSync(emuPfad)) return senden(res, 400, { fehler: "Emulator oder Gerätename ungültig." });
        const fehler = await emulatorStarten(avd);
        return fehler ? senden(res, 502, { fehler }) : senden(res, 200, { gestartet: avd });
      }
      if (u.pathname === "/api/android-apps") {
        const serie = u.searchParams.get("serie") || "";
        if (!GERAET_SERIE.test(serie) || !existsSync(adbPfad)) return senden(res, 400, { fehler: "Gerät ungültig." });
        const r = await lauf(adbPfad, ["-s", serie, "shell", "cmd package query-activities --brief -a android.intent.action.MAIN -c android.intent.category.LAUNCHER"]);
        return senden(res, 200, { apps: startbarePakete(r.aus) });
      }
      if (u.pathname === "/api/live") {
        const serie = u.searchParams.get("serie") || "";
        if (!GERAET_SERIE.test(serie)) return senden(res, 400, { fehler: "Gerät ungültig." });
        const r = await lauf(adbPfad, ["-s", serie, "exec-out", "screencap", "-p"], 20000, true);
        return r.ok && r.aus.length > 100 ? senden(res, 200, r.aus, "image/png") : senden(res, 502, { fehler: "Kein Bild vom Gerät." });
      }
      if (u.pathname === "/api/web-bild") {
        const zielUrl = u.searchParams.get("url") || "";
        if (!/^https?:\/\//i.test(zielUrl)) return senden(res, 400, { fehler: "Adresse muss mit http(s):// beginnen." });
        const geraet = u.searchParams.get("geraet") || "handy";
        const authAngabe = u.searchParams.get("auth") || "";
        if (authAngabe && (authAngabe.includes("..") || !/^[\w.\-/\\]{1,120}\.json$/i.test(authAngabe))) return senden(res, 400, { fehler: "Ungültiger Auth-Pfad." });
        const authPfad = authAngabe ? path.resolve(projektWurzel(), authAngabe) : null;
        const { chromium } = await import("@playwright/test");
        const browser = await browserStarten(chromium);
        try {
          const vp = geraet === "desktop" ? { viewport: { width: 1280, height: 800 } } : geraet === "tablet" ? { viewport: { width: 768, height: 1024 }, hasTouch: true } : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
          const ctx = await browser.newContext({ ...vp, ...(authPfad && existsSync(authPfad) ? { storageState: authPfad } : {}) });
          const page = await ctx.newPage();
          await page.goto(zielUrl, { waitUntil: "load", timeout: 25000 });
          await page.waitForTimeout(600);
          const png = await page.screenshot({ type: "png" });
          return senden(res, 200, png, "image/png");
        } finally {
          await browser.close().catch(() => {});
        }
      }
      if (u.pathname === "/api/job" && req.method === "POST") { const { name, params } = await body(req); return senden(res, 200, { id: jobStarten(name, params || {}) }); }
      if (u.pathname === "/api/job") { const j = jobs.get(u.searchParams.get("id")); return j ? senden(res, 200, { ...j, log: j.log.slice(-20000) }) : senden(res, 404, { fehler: "Auftrag unbekannt." }); }
      if (u.pathname === "/api/feedback" && req.method === "POST") {
        const b = await body(req); const ordner = path.join(projektWurzel(), ".leifui", "auftraege"); await mkdir(ordner, { recursive: true });
        const name = new Date().toISOString().replace(/[:.]/g, "-"); let bildPfad = null;
        if (b.bild && /^data:image\/png;base64,/.test(b.bild)) { bildPfad = path.join(".leifui", "auftraege", `${name}.png`); await writeFile(path.join(projektWurzel(), bildPfad), Buffer.from(b.bild.split(",")[1], "base64")); }
        const t = feedbackAuftrag({ stelle: b.stelle, text: b.text, bild: bildPfad, quelle: b.quelle });
        const datei = path.join(".leifui", "auftraege", `${name}.md`); await writeFile(path.join(projektWurzel(), datei), t);
        return senden(res, 200, { datei, text: t });
      }
      if (u.pathname === "/api/ziele") return senden(res, 200, await zieleLaden());
      if (u.pathname === "/api/guete") {
        const jurorBaseline = await readFile(path.join(DATEN, "regression-baseline.json"), "utf8").then(JSON.parse).catch(() => null);
        const training = await readFile(path.join(berichtBasis(), "training", "lernschicht-modell.json"), "utf8").then(JSON.parse).catch(() => null);
        return senden(res, 200, { jurorBaseline, lernschicht: training ? { zeit: training.zeit, lowo: training.lowo ?? null, loo: training.loo, gewichte: training.modell?.gewichte, drift: training.drift } : null });
      }
      if (u.pathname === "/api/designer") {
        const kat = await readFile(path.join(DATEN, "designer-vorbilder.json"), "utf8").then(JSON.parse).catch(() => null);
        return senden(res, 200, kat || { designSysteme: [], vorbilder: [] });
      }
      if (u.pathname === "/api/dashboard") {
        const [mission, vorschlaege, auswahl, auftraege, { profil }] = await Promise.all([
          missionLaden(projektWurzel()),
          vorschlaegeLaden(projektWurzel()),
          auswahlLaden(projektWurzel()),
          auftraegeLaden(projektWurzel()),
          profilLaden(projektWurzel()),
        ]);
        return senden(res, 200, { projekt: path.basename(projektWurzel()), mission, vorschlaege, auswahl, auftraege, profil });
      }
      if (u.pathname === "/api/auswahl" && req.method === "POST") {
        const b = await body(req);
        return senden(res, 200, await auswahlSpeichern(b, projektWurzel()));
      }
      if (u.pathname === "/api/demo-mission" && req.method === "POST") {
        const demoMission = {
          id: "demo-1",
          zeit: new Date().toISOString(),
          status: "bereit_fuer_ki",
          demo: true,
          app: path.basename(projektWurzel()),
          zweck: "Schnell Aufgaben erfassen und Termine im Alltag ohne Suchen verwalten",
          zielgruppe: "18–55 Jahre, Smartphone einhändig & Desktop",
          aufgaben: ["termin eintragen", "suche", "hilfe"],
          quelle: { url: "https://example.org" },
          tester: [
            { id: "jonas-18-handy", persona: "jonas-18", geraet: "handy", status: "fertig", ampel: "🟢🟡🟢🟢🟢🟢🟡", orientierungSek: 3.1, befunde: 2 },
            { id: "sara-30-handy", persona: "sara-30", geraet: "handy", status: "fertig", ampel: "🟢🟢🟢🟡🟢🟢🟢", orientierungSek: 4.4, befunde: 1 },
            { id: "erkunder", persona: "erkunder", geraet: "handy", status: "fertig", ampel: "🟢🟢🟢🟢🟢🟢🟢", orientierungSek: 6.2, befunde: 1 },
          ],
          schwachstellen: [
            { nr: 1, art: "hauptaktion", schwere: "hoch", ebene: "●", stelle: "#save-btn", problem: "Speichern-Knopf schwer erkennbar und 38 px hoch (Ziel ≥ 44 px)", vorschlag: "Klare Primärfarbe, ≥ 44 px Höhe und 3 px Kontur geben", persona: "jonas-18", zeitSek: 3.1, x: 50, y: 68 },
            { nr: 2, art: "finden", schwere: "mittel", ebene: "◐", stelle: "nav > .suchfeld", problem: "Suchweg dauert 4,4 s (im Menü versteckt)", vorschlag: "Direkt im Kopfbereich platzieren", persona: "sara-30", zeitSek: 4.4, x: 78, y: 14 },
            { nr: 3, art: "kontrast", schwere: "mittel", ebene: "●", stelle: ".hinweis-text", problem: "Hinweistext unterschreitet APCA Lc 75", vorschlag: "Tinte #111 auf hellem Papier nutzen", persona: "sara-30", zeitSek: 4.4, x: 35, y: 46 },
          ],
          erkunder: { bildschirme: 6, schritte: 14, befunde: [] },
          bild: null,
          zusammenfassung: "Demo: 3 Tester abgeschlossen, 3 Hotspots & 10 Knopf-Varianten geladen.",
        };
        const demoVarianten = variantenBewerten({
          bereich: "Hauptaktion (#save-btn)",
          stelle: "#save-btn",
          problem: "Speichern-Knopf schwer erkennbar und unter 44 px",
          hotspotNr: 1,
          varianten: [
            { id: "v01", titel: "Gelber Block + Schatten", beschreibung: "Hoher Kontrast, 48 px, 3 px Rand", html: "<button style='height:48px;padding:0 20px;font:700 16px sans-serif;background:#ffd93d;color:#111;border:3px solid #111;box-shadow:4px 4px 0 #111;cursor:pointer'>Termin speichern</button>" },
            { id: "v02", titel: "Grün + Pfeil", beschreibung: "Direkte Bestätigung, 48 px", html: "<button style='height:48px;padding:0 20px;font:700 16px sans-serif;background:#7ee081;color:#111;border:3px solid #111;box-shadow:4px 4px 0 #111;cursor:pointer'>Speichern →</button>" },
            { id: "v03", titel: "Invertiert Schwarz", beschreibung: "Maximaler Fokus, gelbe Schrift", html: "<button style='height:48px;padding:0 20px;font:700 16px sans-serif;background:#111;color:#ffd93d;border:3px solid #111;box-shadow:4px 4px 0 #ffd93d;cursor:pointer'>Jetzt sichern</button>" },
            { id: "v04", titel: "Rosa Highlight", beschreibung: "Auffälliger Akzent, 46 px", html: "<button style='height:46px;padding:0 18px;font:700 16px sans-serif;background:#ffb8d9;color:#111;border:3px solid #111;box-shadow:4px 4px 0 #111;cursor:pointer'>Speichern</button>" },
            { id: "v05", titel: "Blau Klar", beschreibung: "Ruhig, sachlich, 46 px", html: "<button style='height:46px;padding:0 18px;font:700 16px sans-serif;background:#6bc5ff;color:#111;border:3px solid #111;box-shadow:4px 4px 0 #111;cursor:pointer'>Übernehmen</button>" },
            { id: "v06", titel: "Volle Breite Block", beschreibung: "Leicht mit Daumen erreichbar", html: "<button style='width:100%;height:48px;font:700 16px sans-serif;background:#ffd93d;color:#111;border:3px solid #111;box-shadow:4px 4px 0 #111;cursor:pointer'>✓ Speichern</button>" },
            { id: "v07", titel: "Doppelrand Studio", beschreibung: "Klarer Rahmen ohne Bunt-Overkill", html: "<button style='height:46px;padding:0 18px;font:700 16px sans-serif;background:#fff;color:#111;border:3px solid #111;outline:2px solid #ffd93d;box-shadow:4px 4px 0 #111;cursor:pointer'>Sichern</button>" },
            { id: "v08", titel: "Minimal Flach", beschreibung: "Ohne Schatten, 44 px", html: "<button style='height:44px;padding:0 18px;font:700 16px sans-serif;background:#ffd93d;color:#111;border:2px solid #111;cursor:pointer'>Fertig</button>" },
            { id: "v09", titel: "Mono-Tag Stil", beschreibung: "Technisch mit Plus-Zeichen", html: "<button style='height:46px;padding:0 18px;font:700 15px monospace;background:#fff8e7;color:#111;border:3px solid #111;box-shadow:4px 4px 0 #111;cursor:pointer'>+ SPEICHERN</button>" },
            { id: "v10", titel: "Zu klein (Vergleich)", beschreibung: "Gegenbeispiel unter 44 px", html: "<button style='height:32px;padding:0 10px;font:700 12px sans-serif;background:#eee;color:#666;border:1px solid #999'>speichern</button>" },
          ],
        });
        await missionSpeichern(demoMission, projektWurzel());
        await vorschlaegeSpeichern([demoVarianten], projektWurzel());
        return senden(res, 200, { mission: demoMission, vorschlag: demoVarianten });
      }
      if (u.pathname === "/api/urteil" && req.method === "POST") {
        const b = await body(req);
        return senden(res, 200, await urteilSpeichern(b));
      }
      if (u.pathname === "/api/auftraege" && req.method === "POST") {
        const b = await body(req);
        if (!b?.id) return senden(res, 400, { fehler: "Auftrags-ID fehlt." });
        return senden(res, 200, await auftragMarkieren(b.id, { erledigt: b.erledigt !== false, notiz: b.notiz || "" }, projektWurzel()));
      }
      if (u.pathname === "/api/auftraege") return senden(res, 200, await auftraegeLaden(projektWurzel()));
      if (u.pathname === "/api/berichte") {
        const basis = berichtBasis(), liste = [];
        const lesen = async (d, tiefe) => { for (const e of await readdir(d, { withFileTypes: true }).catch(() => [])) { const p = path.join(d, e.name); if (e.isDirectory() && tiefe < 3) await lesen(p, tiefe + 1); else if (/\.(md|html)$/.test(e.name)) liste.push({ pfad: path.relative(projektWurzel(), p).replace(/\\/g, "/"), zeit: (await stat(p)).mtimeMs }); } };
        await lesen(basis, 0); await lesen(path.join(projektWurzel(), ".leifui", "auftraege"), 2);
        return senden(res, 200, liste.sort((a, b) => b.zeit - a.zeit).slice(0, 30));
      }
      if (u.pathname === "/api/datei") { const abs = await dateiErlaubt(u.searchParams.get("pfad")); return abs ? senden(res, 200, await readFile(abs), MIME[path.extname(abs).toLowerCase()]) : senden(res, 404, { fehler: "Datei nicht erlaubt oder nicht gefunden." }); }
      if (!u.pathname.startsWith("/api/") && status.proxyZiel) return await weiterleiten(req, res, u, wurzel);
      return senden(res, 404, { fehler: "Nicht gefunden." });
    } catch (e) { if (!res.headersSent) return senden(res, 400, { fehler: String(e.message || e).slice(0, 300) }); }
  });
  // WebSockets (Live-Neuladen von Vite/Next, Live-Daten) an die App weiterreichen. Nur von der eigenen Seite.
  srv.on("upgrade", (req, browser, anfangBrowser) => {
    const ziel = status.proxyZiel && new URL(status.proxyZiel.origin);
    const erlaubt = ziel && req.headers.origin === `http://${req.headers.host}`
      && zugriffErlaubt({ host: req.headers.host, token: cookieLesen(req, "leifui_t"), erwartet: TOKEN, herkunft: req.headers.origin });
    browser.on("error", () => {});
    if (!erlaubt) return browser.destroy();
    const weiter = http.request({ hostname: ziel.hostname, port: Number(ziel.port) || 80, path: req.url.replaceAll(TOKEN, ""), headers: proxyAnfrageKopf(req.headers, ziel) });
    weiter.on("upgrade", (ant, app, anfangApp) => {
      const zeilen = Object.entries(proxyAntwortKopf(ant.headers, ziel, req.headers.cookie)).flatMap(([k, v]) => [].concat(v).map((x) => `${k}: ${x}\r\n`)).join("");
      browser.write(`HTTP/1.1 101 Switching Protocols\r\n${zeilen}\r\n`);
      if (anfangApp.length) browser.write(anfangApp);
      if (anfangBrowser.length) app.write(anfangBrowser);
      app.on("error", () => browser.destroy());
      if (browser.destroyed) return app.destroy(); // Browser hat inzwischen aufgegeben
      browser.on("close", () => app.destroy());
      app.on("close", () => browser.destroy());
      app.pipe(browser).pipe(app);
    });
    weiter.on("response", (ant) => { ant.resume(); browser.destroy(); });
    weiter.on("error", () => browser.destroy());
    weiter.end();
  });
  srv.atelier = atelier;
  srv.appBeenden = appBeenden;
  srv.on("close", () => { appBeenden(); atelier.beenden().catch(() => {}); });
  process.once("SIGINT", appBeenden);
  process.once("SIGTERM", appBeenden);
  return srv;
}

export { TOKEN };
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const portRoh = arg("port", "4177");
  const port = portRoh === "auto" ? 0 : (Number.isFinite(Number(portRoh)) ? Number(portRoh) : 4177);
  const s = server();
  s.listen(port, "127.0.0.1", () => {
    const echtPort = s.address()?.port || port;
    const adresse = `http://127.0.0.1:${echtPort}/?t=${TOKEN}`;
    console.log(`LeifUI Oberfläche: ${adresse}\n(nur auf diesem Rechner erreichbar; Strg+C beendet)`);
    serverMerken({ port: echtPort, token: TOKEN }).catch(() => {});
    // Gestartete Apps laufen unter Linux/macOS in eigener Prozessgruppe: beim Beenden mitnehmen.
    for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.once(signal, () => s.appBeenden().then(() => process.exit(0)));
    const ruheMin = Number(arg("ende-nach", 0));
    if (ruheMin > 0) setInterval(async () => {
      if (Date.now() - (s.letzteAnfrage || 0) < ruheMin * 60000 || await s.atelier.beschaeftigt()) return;
      await s.appBeenden(); await serverVergessen(); await s.atelier.beenden(); process.exit(0);
    }, 60000);
    if (process.argv.includes("--offen")) { if (win) spawn("cmd", ["/c", "start", "", adresse], { detached: true, stdio: "ignore" }).unref(); else execFile(process.platform === "darwin" ? "open" : "xdg-open", [adresse]); }
  });
  s.on("error", (e) => { console.error(e.code === "EADDRINUSE" ? `Port ${port} belegt: --port auto oder --port <andere Nummer>` : e.message); process.exit(1); });
}
