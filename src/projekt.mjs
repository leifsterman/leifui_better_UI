#!/usr/bin/env node
// LeifUI Projekt: Sprachen und Teile erkennen, starten und mit dem passenden Weg prüfen (auch gemischte Projekte).
//   leifui projekt [ordner]                 nur ansehen, nichts starten
//   leifui projekt [ordner] --pruefen       alle Teile starten, Oberflächen prüfen, alles wieder beenden
//   … --teil 1,3 · --start "<befehl>" --port 8080 · --warten 120 · --paket com.beispiel.app · --json
// Weitere Schalter (--persona, --geraet, --aufgabe …) gehen an die Prüfung. Gestartet wird nur mit --pruefen; installiert wird nie etwas.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { projektWurzel, skriptArgumente } from "./orte.mjs";
import { statischServer, ordnerImProjekt } from "./statisch-server.mjs";
import { adressenAusAusgabe, eigeneDatei, projektBeschreiben, projektText, nachfahren, startTipp, mitToken, ohneToken, mitEigenemStart, ausDiesemLauf } from "./projekt-regeln.mjs";

const HOECHSTENS = 20000, WIN = process.platform === "win32";
const warten = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** Eigene Dateien des Projekts (ohne Abhängigkeiten, Bauergebnisse und Verknüpfungen). */
export function dateienLesen(wurzel) {
  const aus = [], offen = [""];
  while (offen.length && aus.length < HOECHSTENS) {
    const rel = offen.shift(); let eintraege = [];
    try { eintraege = readdirSync(path.join(wurzel, rel), { withFileTypes: true }); } catch { continue; }
    for (const e of eintraege) {
      const p = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) { if (eigeneDatei(`${p}/x`)) offen.push(p); } else if (e.isFile()) aus.push(p);
    }
  }
  return aus;
}

export function projektLesen(wurzel = projektWurzel()) {
  if (!existsSync(wurzel) || !statSync(wurzel).isDirectory()) throw new Error(`Ordner nicht gefunden: ${wurzel}`);
  const inhalt = (d) => { try { const p = path.join(wurzel, d); return statSync(p).size < 300000 ? readFileSync(p, "utf8") : ""; } catch { return ""; } };
  return projektBeschreiben(dateienLesen(wurzel), inhalt);
}

/** Programm im PATH (oder im Teil, z. B. ./gradlew) suchen; null, wenn es fehlt. */
export function programmFinden(name, cwd) {
  const endungen = WIN ? [".exe", ".cmd", ".bat", ""] : [""];
  const orte = name.startsWith("./") ? [cwd] : (process.env.PATH || "").split(path.delimiter).filter(Boolean);
  for (const o of orte) for (const e of endungen) { const p = path.join(o, name + e); try { const s = statSync(p); if (s.isFile() && (!WIN || s.size > 0)) return p; } /* 0 Byte: Platzhalter des Microsoft Store */ catch { /* weiter */ } }
  return null;
}
const pythonFinden = (cwd) => ["./.venv", "./venv"].map((v) => programmFinden(WIN ? `${v}/Scripts/python` : `${v}/bin/python`, cwd)).find(Boolean) || (WIN ? ["python", "py"] : ["python3", "python"]).map((n) => programmFinden(n, cwd)).find(Boolean);

const horcht = (port, host) => new Promise((ok) => { const s = net.connect({ port, host }); s.once("connect", () => { s.destroy(); ok(true); }); s.once("error", () => ok(false)); s.setTimeout(800, () => { s.destroy(); ok(false); }); });
// Vite & Co. lauschen oft nur auf ::1: beide Adressen prüfen, sonst gilt ein fremder Server als frei.
const portBelegt = async (port) => (await Promise.all([horcht(port, "127.0.0.1"), horcht(port, "::1")])).includes(true);
const freierPort = () => new Promise((ok, no) => { const s = net.createServer(); s.once("error", no); s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => ok(port)); }); });

/** Prozess samt Kindern beenden, auch wenn das Start-Programm schon fertig ist und sein Programm weiterläuft. */
export async function beenden(kind) {
  if (!kind?.pid || kind.beendet) return [];
  kind.beendet = true;
  const laeuft = kind.exitCode === null && !kind.signalCode;
  const zu = laeuft ? new Promise((ok) => kind.once("close", ok)) : null;
  if (!WIN) { try { process.kill(-kind.pid, "SIGTERM"); } catch { if (laeuft) kind.kill(); } }
  else if (laeuft) spawn("taskkill", ["/PID", String(kind.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" }).on("error", () => kind.kill());
  else await verwaisteBeenden(kind);
  if (laeuft && !await Promise.race([zu.then(() => true), warten(5000)]) && !WIN) {
    try { process.kill(-kind.pid, "SIGKILL"); } catch { /* schon weg */ }
  }
  return portsFreimachen(kind);
}

/** Merkt, auf welchem lokalen Port die gestartete App antwortet, damit „beenden“ auch abgekoppelte Server erwischt. */
export function zielMerken(lauf, url) {
  const u = new URL(url), port = Number(u.port || (u.protocol === "https:" ? 443 : 80));
  if (["127.0.0.1", "localhost", "[::1]", "0.0.0.0"].includes(u.hostname) && !(lauf.belegt && port === lauf.port)) (lauf.kind.ziele ||= new Set()).add(port);
}

/** Windows: Nummern der Prozesse, die auf dem Port warten. Die Zustandsspalte ist übersetzt, die Gegenstelle „…:0“ nicht. */
function lauscher(port) {
  const aus = spawnSync("netstat", ["-ano"], { windowsHide: true, encoding: "latin1" }).stdout || "";
  return [...new Set([...aus.matchAll(new RegExp(`^\\s*TCP\\s+\\S+:${port}\\s+(?:0\\.0\\.0\\.0|\\[::\\]):0\\s+\\S+\\s+(\\d+)\\s*$`, "gm"))].map((m) => Number(m[1])))];
}

/**
 * Windows: wer wartet auf dem Port (`da`), wer davon entstand seit dem Start (`neu`), wer gehört sicher zum Lauf (`eigene`),
 * und welche ihrer Elternprozesse laufen noch (`aufseher`)?
 */
async function neueLauscher(port, seit = Infinity) {
  const da = lauscher(port).filter((p) => p !== process.pid);
  if (!da.length) return { da, neu: [], eigene: [], aufseher: [] };
  const { windowsProzesse } = await import("./windows-pruefung.mjs");
  const alle = await windowsProzesse().catch(() => []), nach = new Map(alle.map((p) => [p.pid, p]));
  // Ohne Prozessliste (PowerShell-Fehler) ist nicht zu sagen, wem der Port gehört: melden, nie beenden.
  const neu = da.filter((p) => !alle.length || nach.get(p)?.start >= seit);
  const eigene = neu.filter((p) => ausDiesemLauf(alle, p, process.pid, seit)), aufseher = new Set();
  for (const pid of eigene) {
    for (let p = nach.get(pid), e; (e = nach.get(p.eltern)) && e.start <= p.start && e.pid !== process.pid && !aufseher.has(e.pid); p = e) aufseher.add(e.pid);
  }
  return { da, neu, eigene, aufseher: [...aufseher] };
}

/** Linux und macOS: lief alles, was auf dem Port wartet, schon vor dem Start? Ohne lsof oder ps unbekannt: dann melden. */
function nurAeltere(port, seit) {
  const lies = (p, a) => spawnSync(p, a, { encoding: "utf8", env: { ...process.env, LC_ALL: "C" } }).stdout || "";
  const pids = lies("lsof", ["-nP", `-iTCP:${port}`, "-sTCP:LISTEN", "-t"]).split(/\s+/).filter(Boolean);
  // ps rundet auf ganze Sekunden ab; „seit“ liegt schon 2 s vor dem Start.
  return pids.length > 0 && pids.every((p) => Date.parse(lies("ps", ["-o", "lstart=", "-p", p]).trim()) < seit);
}

const laeuftNoch = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };

/**
 * Abgekoppelte Server (Start-Skript → Zwischenprozess → Server) findet die Prozesskette nicht mehr: dann zählt, wer
 * auf dem Port der App wartet, nach dem Start entstanden und verwaist ist. → Ports, auf denen noch ein neues Programm antwortet.
 */
async function portsFreimachen(kind) {
  const uebrig = [];
  for (const port of kind.ziele || []) {
    if (!WIN) { if (await portBelegt(port)) { await warten(1500); if (await portBelegt(port) && !nurAeltere(port, kind.seit)) uebrig.push(port); } continue; }
    const { da, neu, eigene, aufseher } = await neueLauscher(port, kind.seit);
    if (!neu.length) continue; // lief schon vor dem Start
    for (const pid of eigene) spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
    // Neu starten kann den Server nur ein Programm über ihm. Lebt keins mehr, reicht 1 s; sonst bis 10 s nachsehen, weil
    // Aufseher oft erst nach einer Pause neu starten und der Server selbst Zeit braucht. Der erste Fund beendet das Warten.
    const ab = Date.now(), neuGestartet = () => lauscher(port).some((p) => p !== process.pid && !da.includes(p));
    let gefunden = false;
    while (eigene.length && !(gefunden = neuGestartet()) && Date.now() - ab < (aufseher.some(laeuftNoch) ? 10000 : 1000)) await warten(250);
    if (gefunden || lauscher(port).some((p) => neu.includes(p))) uebrig.push(port);
  }
  return uebrig;
}

/** Windows kennt keine Prozessgruppen: die Nachfahren eines fertigen Start-Programms über die Elternkette beenden. */
async function verwaisteBeenden(kind) {
  const { windowsProzesse } = await import("./windows-pruefung.mjs");
  const alle = await windowsProzesse().catch(() => []), seit = kind.seit ?? Infinity;
  // Trägt ein neuer Prozess eine alte Nummer, gehören er und seine Kinder nicht uns: gemerkte Nummern
  // zählen nur, solange sie frei sind oder noch zur selben Startzeit gehören.
  const startNun = new Map(alle.map((p) => [p.pid, p.start]));
  const saat = [...(kind.bekannt || [[kind.pid, null]])].filter(([pid, start]) => !startNun.has(pid) || startNun.get(pid) === start).map(([pid]) => pid);
  const ziele = nachfahren(alle, saat, seit);
  for (const p of alle) if (p.pid !== kind.pid && p.start >= seit && ziele.has(p.pid)) spawnSync("taskkill", ["/PID", String(p.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
}

/** Startet einen Teil. → { kind, ausgabe(), port, belegt }. Dateinamen gehen nie durch eine Shell. */
export async function teilStarten(teil, wurzel) {
  const cwd = path.resolve(wurzel, teil.ordner), text = { aus: "" };
  let port = teil.port, belegt = port ? await portBelegt(port) : false;
  if (belegt && !teil.fest) { port = await freierPort(); belegt = false; }
  const env = { ...process.env, HOST: "127.0.0.1", BROWSER: "none", PYTHONUNBUFFERED: "1", ...(port ? { PORT: String(port) } : {}), ...(teil.env || {}) };
  const o = { cwd, env, windowsHide: true, detached: !WIN, stdio: ["ignore", "pipe", "pipe"] };
  const seit = Date.now() - 2000;
  let kind;
  if (teil.befehl) kind = spawn(teil.befehl, { ...o, shell: true });
  else {
    const [name, ...arg] = teil.start.map((x) => x.replaceAll("{port}", String(port)));
    const programm = name === "python" ? pythonFinden(cwd) : programmFinden(name, cwd);
    if (!programm) throw new Error(`„${name}“ ist nicht installiert oder nicht im PATH.`);
    // .cmd/.bat brauchen cmd.exe; dort stehen nur feste Argumente aus projekt-regeln.mjs und Dateinamen ohne Sonderzeichen.
    if (/\.(cmd|bat)$/i.test(programm)) {
      if (arg.some((x) => !/^[\w./:=@-]+$/.test(x))) throw new Error("Startbefehl enthält Zeichen, die hier nicht erlaubt sind.");
      kind = spawn(process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", `""${programm}" ${arg.join(" ")}"`], { ...o, windowsVerbatimArguments: true });
    } else kind = spawn(programm, arg, o);
  }
  kind.seit = seit;
  if (port && !belegt) kind.ziele = new Set([port]);
  const mit = (d) => { text.aus = (text.aus + d).slice(-20000); };
  kind.stdout.on("data", mit); kind.stderr.on("data", mit); kind.on("error", (e) => mit(e.message));
  return { kind, ausgabe: () => text.aus, port, belegt };
}

/** Ende der Programmausgabe für Meldungen; Zugangs-Token unkenntlich (erst schwärzen, dann kürzen). */
export const ausgabeEnde = (lauf) => ohneToken(lauf.ausgabe()).trim().slice(-600);

/** Wartet auf eine Antwort des Teils. → { url, html }. Ein schon vorher belegter Port zählt nur, wenn der Server ihn selbst nennt. */
export async function adresseFinden(lauf, { sekunden = 120 } = {}) {
  const ende = Date.now() + sekunden * 1000;
  const holen = async (url) => { try { const r = await fetch(url, { headers: { accept: "text/html" }, redirect: "manual", signal: AbortSignal.timeout(5000) }); await r.body?.cancel(); return { url, html: /text\/html/.test(r.headers.get("content-type") || "") && r.status < 400 || (r.status >= 300 && r.status < 400) }; } catch { return null; } };
  while (Date.now() < ende) {
    if (lauf.kind.exitCode !== null) throw new Error(`Programm hat sich beendet (Code ${lauf.kind.exitCode}).\n${ausgabeEnde(lauf)}`);
    const plan = lauf.port && !lauf.belegt ? [`http://127.0.0.1:${lauf.port}`, `http://localhost:${lauf.port}`] : [];
    const genannt = adressenAusAusgabe(lauf.ausgabe());
    const antworten = (await Promise.all([...new Set([...genannt.filter(mitToken), ...plan, ...genannt])].map(holen))).filter(Boolean);
    if (antworten.length) return antworten.find((a) => a.html) || antworten[0];
    await warten(400);
  }
  throw new Error(`${lauf.belegt ? `Port ${lauf.port} ist schon von einem anderen Programm belegt` : `Keine Antwort nach ${sekunden} s${lauf.port ? ` auf Port ${lauf.port}; anderer Port: --port <zahl>` : ""}`}.\n${ausgabeEnde(lauf)}`);
}

// Profil und Bericht gehören zum geprüften Projekt, nicht zum Ordner, aus dem leifui gestartet wurde.
const skript = (name, arg, wurzel) => new Promise((ok) => spawn(process.execPath, skriptArgumente(name, arg), { stdio: "inherit", env: { ...process.env, LEIFUI_PROJEKT: process.env.LEIFUI_PROJEKT || wurzel } }).on("close", (c) => ok(c ?? 1)));

function tippFuer(teil, lauf, wurzel) {
  const cwd = path.resolve(wurzel, teil.ordner);
  let module = false;
  for (let o = cwd; !module; o = path.dirname(o)) { module = existsSync(path.join(o, "node_modules")); if (o === path.resolve(wurzel) || o === path.dirname(o)) break; }
  let abhaengig = false;
  try { const p = JSON.parse(readFileSync(path.join(cwd, "package.json"), "utf8")); abhaengig = Object.keys({ ...p.dependencies, ...p.devDependencies }).length > 0; } catch { /* kein Node-Teil */ }
  return startTipp({ befehl: teil.befehl, start: teil.start, ausgabe: lauf.ausgabe(), da: (n) => existsSync(path.join(cwd, n)), abhaengig, module, trenner: WIN ? ".\\" : "./" });
}

/** Startet alle gewählten Teile, prüft jede Oberfläche und beendet danach alles, was hier gestartet wurde. */
export async function projektPruefen(wurzel, teile, { weiter = [], sekunden = 120, paket = null, pruefe = skript, melde = console.log } = {}) {
  const laeufe = [], seiten = [], ergebnis = [], server = []; let code = 0;
  const merke = (t, stand, text) => { ergebnis.push({ teil: t.name, sprache: t.sprache, ordner: t.ordner, stand, text }); melde(`${{ geprueft: "✓", mitgestartet: "·", offen: "○", fehler: "✗" }[stand]} ${t.name} (${t.sprache}, ${t.ordner}): ${text}`); if (stand === "fehler") code = 1; };
  const abbruch = async () => { await Promise.all(laeufe.map((l) => beenden(l.kind))); process.exit(130); };
  process.once("SIGINT", abbruch); process.once("SIGTERM", abbruch);
  try {
    for (const t of teile) {
      let lauf = null;
      try {
        if (t.statisch) {
          // Allein aus leifui.json: die Prüfung liefert selbst aus, mit den Aufgaben der Personas.
          if (t.profil && teile.length === 1) { const c = await pruefe("testpersonen-browser-pruefung.mjs", weiter, wurzel); merke(t, c ? "fehler" : "geprueft", c ? `Prüfung endete mit Code ${c}.` : t.ordner); continue; }
          const ordner = ordnerImProjekt(wurzel, t.ordner);
          if (!ordner) throw new Error(`„${t.ordner}“ liegt außerhalb des Projekts.`);
          const s = await statischServer(ordner, t.seiten, wurzel); server.push(s);
          for (const p of t.pfade) seiten.push({ t, url: `http://127.0.0.1:${s.address().port}${p.startsWith("/") ? p : `/${p}`}` });
          continue;
        }
        if (t.weg === "android") {
          const p = paket || t.paket;
          if (!p) { merke(t, "offen", "App auf Gerät oder Emulator installieren, dann --paket <name> angeben."); continue; }
          const c = await pruefe("android-pruefung.mjs", ["--paket", p], wurzel);
          if (c === 3) { merke(t, "offen", `${p} ist gerade nicht bewertbar (Grund steht oben).`); continue; }
          merke(t, c ? "fehler" : "geprueft", c ? `Prüfung von ${p} fehlgeschlagen (App installiert, im Vordergrund, Gerät verbunden?).` : p); continue;
        }
        if (!t.start && !t.befehl) { merke(t, "offen", t.hinweis || "Startbefehl mit --start angeben."); continue; }
        if (t.weg === "windows") {
          if (!WIN) { merke(t, "offen", "Desktop-Fenster lassen sich nur unter Windows prüfen."); continue; }
          const { windowsFensterListe, windowsProzesse } = await import("./windows-pruefung.mjs");
          const ab = Date.now() - 1000, l = lauf = await teilStarten(t, wurzel); laeufe.push(l);
          // Nur Fenster des selbst gestarteten Programms: andere offene Fenster gehen LeifUI nichts an.
          let fenster = null, eigene = new Set([l.kind.pid]); const ende = Date.now() + sekunden * 1000;
          l.kind.bekannt = new Map([[l.kind.pid, null]]);
          while (!fenster && Date.now() < ende) {
            if (l.kind.exitCode) throw new Error(`Programm hat sich beendet (Code ${l.kind.exitCode}).\n${ausgabeEnde(l)}`);
            await warten(1000);
            const alle = await windowsProzesse(); eigene = nachfahren(alle, eigene, ab);
            for (const p of alle) if (eigene.has(p.pid) && p.pid !== l.kind.pid && !l.kind.bekannt.has(p.pid)) l.kind.bekannt.set(p.pid, p.start);
            fenster = (await windowsFensterListe()).find((f) => f.titel && eigene.has(f.pid) && !/^(ConsoleWindowHost|WindowsTerminal|cmd|conhost)$/i.test(f.prozess || ""));
          }
          if (!fenster) throw new Error(`Kein Fenster des gestarteten Programms nach ${sekunden} s.`);
          await warten(1500); // Inhalt fertig aufbauen lassen
          const c = await pruefe("windows-pruefung.mjs", ["--titel", fenster.titel, "--pid", String(fenster.pid)], wurzel);
          if (c === 3) { merke(t, "offen", `Fenster „${fenster.titel}“ meldet Windows keine Bedienelemente, nicht bewertbar.`); continue; }
          merke(t, c ? "fehler" : "geprueft", c ? `Prüfung des Fensters „${fenster.titel}“ fehlgeschlagen.` : `Fenster „${fenster.titel}“`); continue;
        }
        const l = lauf = await teilStarten(t, wurzel); laeufe.push(l);
        const a = await adresseFinden(l, { sekunden });
        zielMerken(l, a.url);
        if (a.html) seiten.push({ t, url: a.url }); else merke(t, "mitgestartet", `${ohneToken(a.url)} liefert keine Seite (Schnittstelle), läuft für die anderen Teile mit.`);
      } catch (e) { merke(t, "fehler", [e.message, lauf && tippFuer(t, lauf, wurzel)].filter(Boolean).join("\n")); }
    }
    if (seiten.length) {
      const c = await pruefe("testpersonen-browser-pruefung.mjs", ["--url", seiten.map((s) => s.url).join(","), ...weiter], wurzel);
      for (const s of seiten) merke(s.t, c ? "fehler" : "geprueft", c ? `${ohneToken(s.url)}: Prüfung endete mit Code ${c}.` : ohneToken(s.url));
    }
  } finally {
    process.off("SIGINT", abbruch); process.off("SIGTERM", abbruch);
    for (const port of (await Promise.all(laeufe.map((l) => beenden(l.kind)))).flat()) melde(`⚠ Auf Port ${port} antwortet nach dem Beenden noch ein Programm. Gehört es zur geprüften App, bitte selbst beenden.`);
    for (const s of server) { s.close(); s.closeAllConnections(); }
  }
  // Ein Exit 0 darf nicht wie „alles geprüft“ aussehen.
  const offen = ergebnis.filter((e) => e.stand === "offen");
  if (offen.length) melde(`○ ${offen.length} ${offen.length === 1 ? "Teil" : "Teile"} nicht geprüft: ${offen.map((e) => e.teil).join(", ")}. Das Ergebnis gilt nur für die geprüften Teile.`);
  return { code: code || (ergebnis.some((e) => e.stand === "geprueft") ? 0 : 1), ergebnis };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const roh = process.argv.slice(2), EIGENE = ["teil", "start", "port", "warten", "paket"], w = {}, weiter = []; let ordner = null;
  for (let i = 0; i < roh.length; i++) {
    const n = roh[i].replace(/^--/, "");
    if (roh[i] === "--pruefen" || roh[i] === "--json") w[n] = true;
    else if (roh[i].startsWith("--") && EIGENE.includes(n)) w[n] = roh[++i];
    else if (roh[i].startsWith("--")) { weiter.push(roh[i]); if (roh[i + 1] && !roh[i + 1].startsWith("--")) weiter.push(roh[++i]); }
    else ordner ??= roh[i];
  }
  try {
    const wurzel = path.resolve(ordner || projektWurzel()), p = projektLesen(wurzel);
    if (w.json && !w.pruefen) console.log(JSON.stringify(p, null, 2)); else console.log(projektText(p, { eigenerStart: Boolean(w.start) }));
    if (w.pruefen) {
      let teile = p.teile;
      if (w.teil) teile = String(w.teil).split(",").map((n) => p.teile[Number(n) - 1]).filter(Boolean);
      if (w.start) teile = mitEigenemStart(p, teile, { start: w.start, port: w.port, teil: w.teil });
      if (w.port && !w.start) teile = teile.map((t, i) => (t.weg === "web" && (teile.length === 1 || (w.teil && i === 0)) ? { ...t, port: Number(w.port) } : t));
      if (!teile.length) { console.error("Kein Teil zum Prüfen."); process.exit(2); }
      console.log("");
      const r = await projektPruefen(wurzel, teile, { weiter, sekunden: Math.max(5, Number(w.warten) || 120), paket: w.paket });
      process.exitCode = r.code;
    } else if (p.teile.length && !w.json) console.log("\nStarten und prüfen: leifui projekt --pruefen (führt die Startbefehle oben aus)");
  } catch (e) { console.error(e.message); process.exitCode = 2; }
}
