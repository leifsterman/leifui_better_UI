// leifui flackern – nimmt den Start einer App auf (Handy/Emulator, Web-Adresse oder fertiges Video) und sucht Flackern.
//   leifui flackern --paket <android-paket> [--sekunden 6] [--geraet-id emulator-5554] [--dunkel]
//   leifui flackern --url http://localhost:3000 | --video aufnahme.mp4        [--json] [--ausgabe <ordner>]
// Braucht ffmpeg; für das Handy adb. Keine KI, keine Kosten. Exit 1 bei Funden.
import { execFile, spawn } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import { adbAusfuehren } from "./android-pruefung.mjs";
import { browserStarten } from "./browser-start.mjs";
import { BILD, bilderSchneiden, flackernFinden, flackerText } from "./flackern-regeln.mjs";
import { berichtBasis } from "./orte.mjs";

const warten = (ms) => new Promise((ok) => setTimeout(ok, ms));

export function videoLesen(datei, { ffmpeg = process.env.FFMPEG || "ffmpeg" } = {}) {
  return new Promise((ok, nein) => {
    execFile(ffmpeg, ["-v", "error", "-i", datei, "-vf", `fps=${BILD.proSekunde},scale=${BILD.breite}:${BILD.hoehe},format=gray`, "-f", "rawvideo", "-"], { encoding: "buffer", maxBuffer: 256 * 1024 * 1024, timeout: 120000, windowsHide: true }, (e, aus, err) => {
      if (e?.code === "ENOENT") return nein(new Error("ffmpeg nicht gefunden. Installieren (z. B. winget install ffmpeg) oder FFMPEG=/pfad setzen."));
      if (e) return nein(new Error(`ffmpeg: ${String(err || e.message).trim().split("\n")[0]}`));
      ok(bilderSchneiden(aus));
    });
  });
}

/** Kaltstart auf dem Gerät: App beenden, Aufnahme starten, App öffnen. Die App bleibt installiert und ihre Daten unberührt. */
async function handyAufnehmen(ziel, { paket, sekunden, seriell, dunkel }) {
  if (!/^[a-z][\w]*(\.[a-z]\w*)+$/i.test(paket)) throw new Error("Ungültiger Paketname.");
  const adb = (a) => adbAusfuehren(a, { seriell });
  const nacht = dunkel ? String(await adb(["shell", "cmd", "uimode", "night"])).match(/: *(yes|no|auto)/)?.[1] : null;
  try {
    if (dunkel) await adb(["shell", "cmd", "uimode", "night", "yes"]);
    await adb(["shell", "am", "force-stop", paket]);
    await adb(["shell", "input", "keyevent", "KEYCODE_HOME"]);
    await warten(800);
    const aufnahme = adb(["shell", "screenrecord", "--time-limit", String(sekunden), "/sdcard/leifui-start.mp4"]);
    await warten(700);
    await adb(["shell", "monkey", "-p", paket, "-c", "android.intent.category.LAUNCHER", "1"]);
    await aufnahme;
    await adb(["pull", "/sdcard/leifui-start.mp4", ziel]);
    await adb(["shell", "rm", "/sdcard/leifui-start.mp4"]);
  } finally {
    if (nacht) await adb(["shell", "cmd", "uimode", "night", nacht]).catch(() => {});
  }
}

/** Ladevorgang im Browser in Handygröße aufnehmen. */
async function webAufnehmen(ziel, { url, sekunden, dunkel }) {
  const ordner = await mkdtemp(path.join(os.tmpdir(), "leifui-video-"));
  const browser = await browserStarten(chromium);
  try {
    const k = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: dunkel ? "dark" : "light", recordVideo: { dir: ordner, size: { width: 390, height: 844 } } });
    const seite = await k.newPage();
    await seite.goto(url, { waitUntil: "load", timeout: 30000 });
    await warten(sekunden * 1000);
    await k.close();
    const [datei] = await readdir(ordner);
    if (!datei) throw new Error("Der Browser hat nichts aufgenommen.");
    await copyFile(path.join(ordner, datei), ziel);
  } finally {
    await browser.close().catch(() => {});
    await rm(ordner, { recursive: true, force: true }).catch(() => {});
  }
}

export async function flackern({ paket = null, url = null, video = null, sekunden = 6, seriell = null, dunkel = false, ausgabe = path.join(berichtBasis(), "flackern") } = {}) {
  await mkdir(ausgabe, { recursive: true });
  let datei = video;
  if (!datei) {
    if (!paket && !url) throw new Error("Was soll geprüft werden? --paket <android-paket>, --url <adresse> oder --video <datei>.");
    const dauer = Math.max(2, Math.min(30, Number(sekunden) || 6));
    datei = path.join(ausgabe, paket ? "start.mp4" : "start.webm");
    if (paket) await handyAufnehmen(datei, { paket, sekunden: dauer, seriell, dunkel });
    else await webAufnehmen(datei, { url, sekunden: dauer, dunkel });
  }
  const bilder = await videoLesen(datei);
  if (bilder.length < 3) throw new Error("Zu wenige Bilder in der Aufnahme.");
  const ergebnis = { quelle: paket || url || video, dunkel, bilder: bilder.length, funde: flackernFinden(bilder), aufnahme: datei };
  await writeFile(path.join(ausgabe, "flackern.json"), JSON.stringify(ergebnis, null, 2));
  return ergebnis;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { values: o } = parseArgs({ options: { paket: { type: "string" }, url: { type: "string" }, video: { type: "string" }, sekunden: { type: "string" }, "geraet-id": { type: "string" }, dunkel: { type: "boolean" }, json: { type: "boolean" }, ausgabe: { type: "string" } } });
    const r = await flackern({ paket: o.paket, url: o.url, video: o.video, sekunden: o.sekunden, seriell: o["geraet-id"], dunkel: o.dunkel, ...(o.ausgabe ? { ausgabe: o.ausgabe } : {}) });
    console.log(o.json ? JSON.stringify(r, null, 2) : `${flackerText(r.funde, r.bilder)}\nAufnahme: ${r.aufnahme}`);
    process.exitCode = r.funde.length ? 1 : 0;
  } catch (e) {
    console.error(e.message);
    process.exitCode = 2;
  }
}
