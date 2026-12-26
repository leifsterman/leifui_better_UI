// LeifUI Live-Tester: Cache für unveränderte Seiten. Schlüssel = Werkzeugstand (Quelltext der Messmodule)
// + Optionen + Fingerabdruck der geladenen Seite (alle Antworten derselben Herkunft). Ändert sich Code,
// Daten oder Werkzeug, passt der Schlüssel nicht mehr, und es wird neu gemessen. Abschaltbar: --ohne-cache.
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { SRC, PAKET } from "./orte.mjs";
/** Diese Dateien bestimmen die Messung; ändert sich eine, ist der Cache ungültig. */
export const MESS_DATEIEN = ["testpersonen-browser.mjs", "testpersonen-momente.mjs", "testpersonen-design.mjs", "testpersonen-regeln.mjs", "ausrichtung-messen.mjs", "ausrichtung-regeln.mjs", "formular-browser.mjs", "sehen-messen.mjs", "sehen-regeln.mjs", "formular-regeln.mjs", "verhalten-browser.mjs", "verhalten-regeln.mjs", "../daten/personas.json"];

export const sha1 = (text) => createHash("sha1").update(text).digest("hex");

export async function werkzeugStand(dateien = MESS_DATEIEN) {
  const teile = await Promise.all(dateien.map((d) => readFile(path.join(SRC, d)).then((b) => sha1(b)).catch(() => "-")));
  return sha1(teile.join("|")).slice(0, 16);
}

/** Buffer und Float32Array verlustfrei in JSON verpacken (und zurück). */
export function einpacken(x) {
  if (x == null || typeof x !== "object") return x;
  if (Buffer.isBuffer(x)) return { __buf: x.toString("base64") };
  if (x instanceof Float32Array) return { __f32: Buffer.from(x.buffer, x.byteOffset, x.byteLength).toString("base64") };
  if (x instanceof Uint8Array || x instanceof Uint8ClampedArray) return { __u8: Buffer.from(x).toString("base64") };
  if (Array.isArray(x)) return x.map(einpacken);
  return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, einpacken(v)]));
}
export function auspacken(x) {
  if (x == null || typeof x !== "object") return x;
  if (Array.isArray(x)) return x.map(auspacken);
  if (typeof x.__buf === "string") return Buffer.from(x.__buf, "base64");
  if (typeof x.__f32 === "string") { const b = Buffer.from(x.__f32, "base64"); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); }
  if (typeof x.__u8 === "string") return new Uint8Array(Buffer.from(x.__u8, "base64"));
  return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, auspacken(v)]));
}

/**
 * Ein Cache-Bereich (z. B. „seite“, „aufgaben“, „eindruck“). grundlage: Werkzeugstand und Optionen.
 * lesen(teil) / schreiben(teil, wert) mit teil = Fingerabdruck plus Lauf-Merkmale.
 */
export function cacheBereich(ordner, bereich, grundlage, { hoechstens = 120 } = {}) {
  const datei = (teil) => path.join(ordner, `${bereich}-${sha1(`${grundlage}|${teil}`).slice(0, 24)}.json`);
  const statistik = { treffer: 0, fehlend: 0 };
  return {
    statistik,
    async lesen(teil) {
      const text = await readFile(datei(teil), "utf8").catch(() => null);
      if (!text) { statistik.fehlend++; return null; }
      statistik.treffer++;
      return auspacken(JSON.parse(text));
    },
    async schreiben(teil, wert) {
      await mkdir(ordner, { recursive: true });
      await writeFile(datei(teil), JSON.stringify(einpacken(wert)));
      // Aufräumen: nur die neuesten Einträge behalten.
      const namen = (await readdir(ordner).catch(() => [])).filter((n) => n.endsWith(".json"));
      if (namen.length > hoechstens) {
        const mitZeit = await Promise.all(namen.map(async (n) => ({ n, t: (await stat(path.join(ordner, n)).catch(() => ({ mtimeMs: 0 }))).mtimeMs })));
        for (const { n } of mitZeit.sort((a, b) => a.t - b.t).slice(0, namen.length - hoechstens)) await unlink(path.join(ordner, n)).catch(() => {});
      }
    },
  };
}
