// LeifUI – gemeinsamer, Windows-fester CLI-Starter und isolierte Codex-Konfiguration.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export function shellArg(a) {
  const s = String(a ?? "");
  return s === "" || /[\s()&|<>^"{}]/.test(s) ? `"${s.replace(/"/g, '\\"')}"` : s;
}

const KI_PROGRAMME = new Set(["claude", "codex", "gemini"]);
let leer = "";
/**
 * Leerer, eigener Ordner für KI-Programme, bis zum Ende dieses Prozesses. Im geprüften Projekt gestartet würden sie dessen
 * Einstellungen laden (.claude, .gemini, .codex), und die dürfen Befehle ausführen. Ein fremdes Projekt darf das nicht.
 */
export function leererOrdner() {
  if (!leer || !existsSync(leer)) {
    const neu = leer = mkdtempSync(path.join(os.tmpdir(), "leifui-ki-"));
    process.once("exit", () => { try { rmSync(neu, { recursive: true, force: true }); } catch { /* bleibt im Temp-Ordner */ } });
  }
  return leer;
}

/**
 * Sucht unter Windows nach `<cmd>.cmd` im PATH und löst daraus direkt das JS-Einstiegsskript
 * (z. B. `node_modules/@openai/codex/bin/codex.js`), damit Node ohne `cmd.exe` startet
 * (kein Zeilenumbruch-Abschnitt, kein DEP0190, kein verlorenes Quoting).
 */
export function npmCmdEinstieg(cmd, { pathEnv = process.env.PATH, platform = process.platform } = {}) {
  if (platform !== "win32") return null;
  const dirs = String(pathEnv || "").split(path.delimiter).filter((d) => path.isAbsolute(d)); // „.“ im PATH wäre das Projekt
  for (const d of dirs) {
    const cmdPfad = path.join(d, `${cmd}.cmd`);
    if (!existsSync(cmdPfad)) continue;
    try {
      const inhalt = readFileSync(cmdPfad, "utf8");
      const m = inhalt.match(/"%dp0%\\([^"\r\n]+\.(?:m?js))"/i)
        || inhalt.match(/node_modules[\\/][^"\s\r\n]+\.(?:m?js)/i);
      if (!m) continue;
      const rel = (m[1] || m[0]).replace(/\\/g, path.sep);
      const voll = path.resolve(d, rel);
      if (existsSync(voll)) return voll;
    } catch {}
  }
  return null;
}

/** Startet ein CLI-Werkzeug robust (Windows-`.cmd` über direktes `node`, sonst `spawn` mit Timeout). KI-Programme laufen ohne `cwd` im leeren Ordner. */
export function cliStarten(cmd, args, { stdinText = "", cwd = KI_PROGRAMME.has(cmd) ? leererOrdner() : process.cwd(), env = process.env, zeitMs = 180000, beiStart = null } = {}) {
  const jsEinstieg = npmCmdEinstieg(cmd, { pathEnv: env.PATH || process.env.PATH });
  const versuch = (mitShell) => new Promise((ok, fehlschlag) => {
    const p = !mitShell && jsEinstieg
      ? spawn(process.execPath, [jsEinstieg, ...args], { cwd, shell: false, windowsHide: true, env })
      : mitShell
        ? spawn(`${cmd} ${args.map(shellArg).join(" ")}`, { cwd, shell: true, windowsHide: true, env })
        : spawn(cmd, args, { cwd, shell: false, windowsHide: true, env });
    beiStart?.(p);
    let aus = "", fehler = "", abgelaufen = false;
    const uhr = zeitMs > 0 ? setTimeout(() => {
      abgelaufen = true;
      try { p.kill(); } catch {}
      fehlschlag(new Error(`${cmd} Zeitlimit (${Math.round(zeitMs / 1000)} s) überschritten`));
    }, zeitMs) : null;
    p.on("spawn", () => { if (stdinText) p.stdin.end(stdinText); else p.stdin.end(); });
    p.stdout.on("data", (d) => { aus += d; });
    p.stderr.on("data", (d) => { fehler += d; });
    p.on("error", (err) => { if (uhr) clearTimeout(uhr); if (!abgelaufen) fehlschlag(err); });
    p.on("close", (code) => { if (uhr) clearTimeout(uhr); if (!abgelaufen) ok({ code, aus, fehler }); });
  });
  if (jsEinstieg) return versuch(false);
  return versuch(false).catch((e) => (e.code === "ENOENT" || e.code === "EINVAL" ? versuch(true) : Promise.reject(e)));
}

// Gemerkt für diesen Prozess: null = Einstellung von Codex, sonst das Modell, auf das ausgewichen wurde („“ = Standard der CLI).
let codexErsatz = null;
const MODELL_FEHLT = /model[^\n]*(not supported|does not exist|requires a newer version)/i;

/** Die eigentliche Fehlerzeile der Codex-CLI statt des letzten Stücks ihrer Ausgabe. */
export function codexFehler(r) {
  const text = String(r.fehler || r.aus || "").trim(), zeile = text.split(/\r?\n/).filter((z) => /^ERROR:/.test(z)).at(-1)?.replace(/^ERROR:\s*/, "");
  const grund = (zeile || text.slice(-300)).slice(0, 300);
  return `codex endete mit ${r.code}: ${grund}${MODELL_FEHLT.test(grund) ? " Abhilfe: npm install -g @openai/codex@latest" : ""}`;
}

/** Modelle, die die installierte CLI kann: aus der Liste, die Codex selbst ablegt, das bevorzugte zuerst. */
async function codexModelle() {
  const liste = await readFile(path.join(process.env.CODEX_HOME || path.join(os.homedir(), ".codex"), "models_cache.json"), "utf8").then(JSON.parse).catch(() => null);
  return (Array.isArray(liste?.models) ? liste.models : []).filter((m) => m?.visibility === "list" && /^[\w.:-]+$/.test(m.slug)).sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99)).map((m) => m.slug);
}

/**
 * Startet `codex` in einer isolierten Umgebung. Kennt die CLI das eingestellte Modell nicht (die Codex-App stellt oft ein
 * neueres ein als die installierte CLI kann), folgen Versuche mit den Modellen, die sie kann. Abgelehnte kosten nichts.
 */
export async function codexStarten(args, { modell = "", ...opts } = {}) {
  const fest = Boolean(modell && modell !== "sonnet");
  let r;
  for (const ersatz of fest || codexErsatz !== null ? [codexErsatz] : [null, ...(await codexModelle()).slice(0, 3), ""]) {
    const heim = await codexIsoliertVorbereiten({ modell, ersatz });
    try { r = await cliStarten("codex", args, { ...opts, env: heim.env }); } finally { await rm(heim.homeDir, { recursive: true, force: true }).catch(() => {}); }
    if (r.code === 0 && !fest) codexErsatz = ersatz;
    if (r.code === 0 || !MODELL_FEHLT.test(codexFehler(r))) break;
  }
  return r;
}

/**
 * Bereitet ein temporäres CODEX_HOME ohne `[mcp_servers.*]` und Hooks vor
 * (verhindert 60-s-MCP-OAuth-Hänger auf Windows bei headless `codex exec`).
 */
export async function codexIsoliertVorbereiten({ modell = "", ersatz = null } = {}) {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), "leifui-codex-home-"));
  const origDir = process.env.CODEX_HOME || path.join(os.homedir(), ".codex");
  const authPfad = path.join(origDir, "auth.json");
  if (existsSync(authPfad)) await copyFile(authPfad, path.join(homeDir, "auth.json")).catch(() => {});

  const zeilen = ['model_reasoning_effort = "low"'];
  if (ersatz) zeilen.unshift(`model = "${ersatz}"`);
  else if (ersatz === null && (!modell || modell === "sonnet")) {
    const cfg = await readFile(path.join(origDir, "config.toml"), "utf8").catch(() => "");
    const m = cfg.match(/^\s*model\s*=\s*["']([^"'\r\n]+)["']/m);
    if (m) zeilen.unshift(`model = "${m[1]}"`);
  }
  await writeFile(path.join(homeDir, "config.toml"), zeilen.join("\n") + "\n");
  return { homeDir, env: { ...process.env, CODEX_HOME: homeDir } };
}
