#!/usr/bin/env node
// LeifUI Projekt: Sprachen und Teile erkennen, starten und mit dem passenden Weg prüfen (auch gemischte Projekte).
//   leifui projekt [ordner]                 nur ansehen, nichts starten
//   leifui projekt [ordner] --pruefen       alle Teile starten, Oberflächen prüfen, alles wieder beenden
//   … --teil 1,3 · --start "<befehl>" --port 8080 · --warten 120 · --paket com.beispiel.app · --json
// Weitere Schalter (--persona, --geraet, --aufgabe …) gehen an die Prüfung. Gestartet wird nur mit --pruefen; installiert wird nie etwas.
import { spawn } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SRC, projektWurzel } from "./orte.mjs";
import { adressenAusAusgabe, eigeneDatei, projektBeschreiben, projektText, nachfahren } from "./projekt-regeln.mjs";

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

const portBelegt = (port) => new Promise((ok) => { const s = net.connect({ port, host: "127.0.0.1" }); s.once("connect", () => { s.destroy(); ok(true); }); s.once("error", () => ok(false)); s.setTimeout(800, () => { s.destroy(); ok(false); }); });
const freierPort = () => new Promise((ok, no) => { const s = net.createServer(); s.once("error", no); s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => ok(port)); }); });

/** Prozess samt Kindern beenden. */
export async function beenden(kind) {
  if (!kind?.pid || kind.exitCode !== null || kind.signalCode) return;
  const zu = new Promise((ok) => kind.once("close", ok));
  if (WIN) spawn("taskkill", ["/PID", String(kind.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" }).on("error", () => kind.kill());
  else { try { process.kill(-kind.pid, "SIGTERM"); } catch { kind.kill(); } }
  if (await Promise.race([zu.then(() => true), warten(5000)])) return;
  try { if (!WIN) process.kill(-kind.pid, "SIGKILL"); } catch { /* schon weg */ }
}

/** Startet einen Teil. → { kind, ausgabe(), port, belegt }. Dateinamen gehen nie durch eine Shell. */
export async function teilStarten(teil, wurzel) {
  const cwd = path.resolve(wurzel, teil.ordner), text = { aus: "" };
  let port = teil.port, belegt = port ? await portBelegt(port) : false;
  if (belegt && !teil.fest) { port = await freierPort(); belegt = false; }
  const env = { ...process.env, HOST: "127.0.0.1", BROWSER: "none", PYTHONUNBUFFERED: "1", ...(port ? { PORT: String(port) } : {}) };
  const o = { cwd, env, windowsHide: true, detached: !WIN, stdio: ["ignore", "pipe", "pipe"] };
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
  const mit = (d) => { text.aus = (text.aus + d).slice(-20000); };
  kind.stdout.on("data", mit); kind.stderr.on("data", mit); kind.on("error", (e) => mit(e.message));
  return { kind, ausgabe: () => text.aus, port, belegt };
}

/** Wartet auf eine Antwort des Teils. → { url, html }. Ein schon vorher belegter Port zählt nur, wenn der Server ihn selbst nennt. */
export async function adresseFinden(lauf, { sekunden = 120 } = {}) {
  const ende = Date.now() + sekunden * 1000;
  const holen = async (url) => { try { const r = await fetch(url, { headers: { accept: "text/html" }, redirect: "manual", signal: AbortSignal.timeout(5000) }); await r.body?.cancel(); return { url, html: /text\/html/.test(r.headers.get("content-type") || "") && r.status < 400 || (r.status >= 300 && r.status < 400) }; } catch { return null; } };
  while (Date.now() < ende) {
    if (lauf.kind.exitCode !== null) throw new Error(`Programm hat sich beendet (Code ${lauf.kind.exitCode}).\n${lauf.ausgabe().trim().slice(-600)}`);
    const plan = lauf.port && !lauf.belegt ? [`http://127.0.0.1:${lauf.port}`, `http://localhost:${lauf.port}`] : [];
    const antworten = (await Promise.all([...new Set([...plan, ...adressenAusAusgabe(lauf.ausgabe())])].map(holen))).filter(Boolean);
    if (antworten.length) return antworten.find((a) => a.html) || antworten[0];
    await warten(400);
  }
  throw new Error(`${lauf.belegt ? `Port ${lauf.port} ist schon von einem anderen Programm belegt` : `Keine Antwort nach ${sekunden} s${lauf.port ? ` auf Port ${lauf.port}; anderer Port: --port <zahl>` : ""}`}.\n${lauf.ausgabe().trim().slice(-600)}`);
}

const skript = (name, arg) => new Promise((ok) => spawn(process.execPath, [path.join(SRC, name), ...arg], { stdio: "inherit" }).on("close", (c) => ok(c ?? 1)));

/** Startet alle gewählten Teile, prüft jede Oberfläche und beendet danach alles, was hier gestartet wurde. */
export async function projektPruefen(wurzel, teile, { weiter = [], sekunden = 120, paket = null, pruefe = skript, melde = console.log } = {}) {
  const laeufe = [], seiten = [], ergebnis = []; let code = 0;
  const merke = (t, stand, text) => { ergebnis.push({ teil: t.name, sprache: t.sprache, ordner: t.ordner, stand, text }); melde(`${{ geprueft: "✓", mitgestartet: "·", offen: "○", fehler: "✗" }[stand]} ${t.name} (${t.sprache}, ${t.ordner}): ${text}`); if (stand === "fehler") code = 1; };
  const abbruch = async () => { await Promise.all(laeufe.map((l) => beenden(l.kind))); process.exit(130); };
  process.once("SIGINT", abbruch); process.once("SIGTERM", abbruch);
  try {
    for (const t of teile) {
      try {
        if (t.weg === "android") {
          const p = paket || t.paket;
          if (!p) { merke(t, "offen", "App auf Gerät oder Emulator installieren, dann --paket <name> angeben."); continue; }
          const c = await pruefe("android-pruefung.mjs", ["--paket", p]); merke(t, c ? "fehler" : "geprueft", c ? `Prüfung von ${p} fehlgeschlagen (App installiert, Gerät verbunden?).` : p); continue;
        }
        if (!t.start && !t.befehl) { merke(t, "offen", t.hinweis || "Startbefehl mit --start angeben."); continue; }
        if (t.weg === "windows") {
          if (!WIN) { merke(t, "offen", "Desktop-Fenster lassen sich nur unter Windows prüfen."); continue; }
          const { windowsFensterListe, windowsProzesse } = await import("./windows-pruefung.mjs");
          const ab = Date.now() - 1000, l = await teilStarten(t, wurzel); laeufe.push(l);
          // Nur Fenster des selbst gestarteten Programms: andere offene Fenster gehen LeifUI nichts an.
          let fenster = null, eigene = new Set([l.kind.pid]); const ende = Date.now() + sekunden * 1000;
          while (!fenster && Date.now() < ende) {
            if (l.kind.exitCode) throw new Error(`Programm hat sich beendet (Code ${l.kind.exitCode}).\n${l.ausgabe().trim().slice(-600)}`);
            await warten(1000); eigene = nachfahren(await windowsProzesse(), eigene, ab);
            fenster = (await windowsFensterListe()).find((f) => f.titel && eigene.has(f.pid) && !/^(ConsoleWindowHost|WindowsTerminal|cmd|conhost)$/i.test(f.prozess || ""));
          }
          if (!fenster) throw new Error(`Kein Fenster des gestarteten Programms nach ${sekunden} s.`);
          const c = await pruefe("windows-pruefung.mjs", ["--titel", fenster.titel, "--pid", String(fenster.pid)]);
          if (c === 3) { merke(t, "offen", `Fenster „${fenster.titel}“ meldet Windows keine Bedienelemente, nicht bewertbar.`); continue; }
          merke(t, c ? "fehler" : "geprueft", c ? `Prüfung des Fensters „${fenster.titel}“ fehlgeschlagen.` : `Fenster „${fenster.titel}“`); continue;
        }
        const l = await teilStarten(t, wurzel); laeufe.push(l);
        const a = await adresseFinden(l, { sekunden });
        if (a.html) seiten.push({ t, url: a.url }); else merke(t, "mitgestartet", `${a.url} liefert keine Seite (Schnittstelle), läuft für die anderen Teile mit.`);
      } catch (e) { merke(t, "fehler", e.message); }
    }
    if (seiten.length) {
      const c = await pruefe("testpersonen-browser-pruefung.mjs", ["--url", seiten.map((s) => s.url).join(","), ...weiter]);
      for (const s of seiten) merke(s.t, c ? "fehler" : "geprueft", c ? `${s.url}: Prüfung endete mit Code ${c}.` : s.url);
    }
  } finally {
    process.off("SIGINT", abbruch); process.off("SIGTERM", abbruch);
    await Promise.all(laeufe.map((l) => beenden(l.kind)));
  }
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
    if (w.json && !w.pruefen) console.log(JSON.stringify(p, null, 2)); else console.log(projektText(p));
    if (w.pruefen) {
      let teile = p.teile;
      if (w.teil) teile = String(w.teil).split(",").map((n) => p.teile[Number(n) - 1]).filter(Boolean);
      if (w.start) { const v = w.teil ? teile[0] : p.teile.find((t) => !t.start && t.weg !== "android") || (p.teile.length === 1 && p.teile[0].weg !== "android" ? p.teile[0] : null); const eigen = { ...(v || { ordner: ".", name: "Eigener Start", sprache: p.sprachen[0]?.sprache || "?", weg: "web" }), befehl: w.start, fest: true }; if (w.port) { eigen.port = Number(w.port); eigen.weg = "web"; } teile = v ? teile.map((t) => (t === v ? eigen : t)) : [eigen]; }
      if (w.port && !w.start) teile = teile.map((t, i) => (t.weg === "web" && (teile.length === 1 || (w.teil && i === 0)) ? { ...t, port: Number(w.port) } : t));
      if (!teile.length) { console.error("Kein Teil zum Prüfen."); process.exit(2); }
      console.log("");
      const r = await projektPruefen(wurzel, teile, { weiter, sekunden: Math.max(5, Number(w.warten) || 120), paket: w.paket });
      process.exitCode = r.code;
    } else if (p.teile.length && !w.json) console.log("\nStarten und prüfen: leifui projekt --pruefen (führt die Startbefehle oben aus)");
  } catch (e) { console.error(e.message); process.exitCode = 2; }
}
