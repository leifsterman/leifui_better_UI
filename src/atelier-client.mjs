// LeifUI Atelier – Verbindung zum lokalen Server für PowerShell-Befehle und MCP. Startet ihn bei Bedarf im Hintergrund.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { SRC, projektWurzel } from "./orte.mjs";
import { programmStand, serverDatei } from "./atelier-server.mjs";

const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
const NIE_GESENDET = /^(ECONNREFUSED|UND_ERR_CONNECT_TIMEOUT)$/;
/**
 * Auf einem ausgelasteten Rechner reißt die Verbindung zum eigenen Server auch mal ab, während er weiterarbeitet. Gelesen wird
 * dann erneut; ein Auftrag nur, wenn er sicher nie ankam, damit nichts doppelt startet.
 */
export async function hartnaeckig(rufen, lesend, { versuche = 6, warteMs = 500 } = {}) {
  for (let i = 1; ; i++) {
    try { return await rufen(); } catch (e) {
      const grund = e.cause?.code || e.cause?.message || e.message;
      if (i >= versuche || !(lesend || NIE_GESENDET.test(grund))) throw new Error(`Der lokale LeifUI-Server antwortet nicht (${grund}). Der Lauf ist gespeichert, nachsehen mit: leifui verfahren stand`, { cause: e });
      await pause(warteMs * i);
    }
  }
}
async function laufend() {
  const j = await readFile(serverDatei(), "utf8").then(JSON.parse).catch(() => null);
  if (!j?.port || !j.token) return null;
  const r = await fetch(`http://127.0.0.1:${j.port}/api/atelier/puls`, { headers: { "x-leifui-token": j.token }, signal: AbortSignal.timeout(3000) }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
  return r?.leifui === "atelier" ? { ...j, puls: r } : null;
}
/** Nach einem Update läuft noch der alte Hintergrundserver. Arbeitet er gerade nicht, macht er Platz für den neuen. */
async function ersetzen(s) {
  if (!s || s.puls.beschaeftigt || !s.puls.hintergrund || s.puls.programm === await programmStand()) return s;
  const r = await fetch(`http://127.0.0.1:${s.port}/api/atelier/beenden`, { method: "POST", body: "{}", headers: { "x-leifui-token": s.token, "content-type": "application/json" }, signal: AbortSignal.timeout(5000) }).then((x) => x.ok, () => false);
  for (let i = 0; r && i < 20 && await laufend(); i++) await pause(150);
  return laufend();
}

/** @returns {{ adresse: string, holen(pfad): Promise<any>, tun(aktion, daten): Promise<any>, warten(job, beiSchritt): Promise<any> }} */
export async function atelierVerbinden() {
  let s = await ersetzen(await laufend());
  if (!s) {
    // Ohne Nutzung beendet sich der Hintergrundserver nach zwei Stunden selbst.
    spawn(process.execPath, [path.join(SRC, "ui.mjs"), "--port", "auto", "--ende-nach", "120"], { cwd: projektWurzel(), env: process.env, detached: true, stdio: "ignore", windowsHide: true }).unref();
    for (let i = 0; i < 60 && !s; i++) { await pause(250); s = await laufend(); }
    if (!s) throw new Error("Der lokale LeifUI-Server startet nicht. Zum Nachsehen: leifui ui");
  }
  const basis = `http://127.0.0.1:${s.port}`;
  const ruf = async (pfad, init = {}) => {
    const r = await hartnaeckig(() => fetch(`${basis}${pfad}`, { ...init, headers: { "x-leifui-token": s.token, "content-type": "application/json" } }), !init.method);
    if (String(r.headers.get("content-type")).startsWith("image/")) return Buffer.from(await r.arrayBuffer());
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.fehler || `Server meldet ${r.status}.`);
    return j;
  };
  const c = {
    basis, token: s.token,
    adresse: `${basis}/atelier?t=${s.token}`,
    holen: (pfad, frage = {}) => ruf(`/api/atelier/${pfad}?${new URLSearchParams(Object.entries(frage).filter(([, v]) => v != null && v !== ""))}`),
    tun: (aktion, daten = {}) => ruf(`/api/atelier/${aktion}`, { method: "POST", body: JSON.stringify(daten) }),
    async warten(id, beiSchritt = () => {}, hoechstensMs = Infinity) {
      const bis = Date.now() + hoechstensMs;
      for (let letzter = "";;) {
        const j = await c.holen("job", { id }), text = `${j.schritt}${j.gesamt > 1 ? ` (${j.fertig} von ${j.gesamt} fertig)` : ""}`;
        if (text !== letzter && !j.ende) beiSchritt((letzter = text));
        if (j.ende || Date.now() > bis) return j;
        await pause(1000);
      }
    },
  };
  return c;
}

/** Öffnet das Atelier als eigenes Fenster (Edge oder Chrome im App-Modus, mit eigenem Profil: eigene Größe, keine Erweiterungen), sonst im Standardbrowser. */
export function fensterOeffnen(adresse) {
  // Kein windowsHide: Es würde auch das Fenster eines frisch gestarteten Browsers verstecken.
  const los = (cmd, args) => spawn(cmd, args, { detached: true, stdio: "ignore" }).on("error", () => {}).unref();
  if (process.platform === "win32") {
    const orte = [process.env["ProgramFiles(x86)"], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean);
    const exe = orte.flatMap((o) => [path.join(o, "Microsoft", "Edge", "Application", "msedge.exe"), path.join(o, "Google", "Chrome", "Application", "chrome.exe")]).find((p) => existsSync(p));
    if (exe) {
      const profil = path.join(process.env.LEIFUI_HEIM || path.join(os.homedir(), ".leifui"), "fenster");
      mkdirSync(profil, { recursive: true });
      return los(exe, [`--app=${adresse}`, "--window-size=1440,920", `--user-data-dir=${profil}`, "--no-first-run", "--no-default-browser-check"]);
    }
    return los("rundll32", ["url.dll,FileProtocolHandler", adresse]);
  }
  return los(process.platform === "darwin" ? "open" : "xdg-open", [adresse]);
}
