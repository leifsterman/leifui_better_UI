// LeifUI Atelier – Ablage unter .leifui/atelier/<projekt>/. Einziger Schreiber ist der lokale Server (atelier-server.mjs).
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { cp, mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { projektWurzel } from "./orte.mjs";
import { kennung, kennungOk } from "./atelier-regeln.mjs";

const ENDUNG = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const MEDIEN = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" };

export function speicher(wurzel = projektWurzel()) {
  const basis = path.join(wurzel, ".leifui", "atelier");
  const ordner = (projekt, ...teile) => {
    if (!kennungOk(projekt) || teile.some((t) => !/^[a-z0-9_][a-z0-9_.-]*$/i.test(t) || t.includes(".."))) throw new Error("Ungültiger Name.");
    return path.join(basis, projekt, ...teile);
  };
  const projektDatei = (id) => ordner(id, "projekt.json");
  const ersetzen = async (datei, inhalt) => {
    await mkdir(path.dirname(datei), { recursive: true });
    const tmp = `${datei}.${randomBytes(3).toString("hex")}.tmp`;
    await writeFile(tmp, inhalt);
    // Unter Windows sperren Virenscanner frisch geschriebene Dateien kurz.
    for (let i = 0; ; i++) { try { return await rename(tmp, datei); } catch (e) { if (i >= 8 || !["EPERM", "EACCES", "EBUSY"].includes(e.code)) throw e; await new Promise((ok) => setTimeout(ok, 25 * (i + 1))); } }
  };

  const s = {
    basis, ordner,
    async liste() {
      const aus = [];
      for (const e of await readdir(basis, { withFileTypes: true }).catch(() => [])) {
        if (!e.isDirectory() || !kennungOk(e.name)) continue;
        const p = await s.laden(e.name).catch(() => null);
        if (p) aus.push({ id: e.name, titel: p.titel, art: p.art, designs: p.knoten.length, geaendert: p.geaendert || p.erstellt });
      }
      return aus.sort((a, b) => String(b.geaendert).localeCompare(String(a.geaendert)));
    },
    async anlegen(projekt) {
      const roh = kennung(projekt.titel, 30) || "projekt";
      let id = roh;
      for (let i = 2; existsSync(path.join(basis, id)); i++) id = `${roh}-${i}`;
      await s.sichern(id, projekt);
      return id;
    },
    async laden(id) {
      const p = await readFile(projektDatei(id), "utf8").catch(() => { throw new Error(`Projekt „${id}“ nicht gefunden.`); });
      return JSON.parse(p);
    },
    sichern: (id, projekt) => ersetzen(projektDatei(id), JSON.stringify({ ...projekt, geaendert: new Date().toISOString() }, null, 1)),
    async loeschen(id) {
      const ziel = path.join(wurzel, ".leifui", "papierkorb");
      await mkdir(ziel, { recursive: true });
      await rename(ordner(id), path.join(ziel, `atelier-${id}-${Date.now()}`));
    },

    /** Dateien eines Designs. `stand` liest eine frühere Fassung. */
    async entwurfLesen(id, knoten, stand = null) {
      const dir = stand == null ? ordner(id, knoten) : ordner(id, knoten, "staende", String(Math.floor(Number(stand))));
      const lesen = (f) => readFile(path.join(dir, f), "utf8").catch(() => "");
      const seiten = {};
      for (const f of await readdir(dir).catch(() => [])) { const m = /^seite-([a-z0-9-]+)\.html$/.exec(f); if (m) seiten[m[1]] = await lesen(f); }
      const code = await lesen("app.jsx");
      return { css: await lesen("stil.css"), navigation: await lesen("navigation.html"), seiten, ...(code ? { code, paket: await lesen("paket.js") } : {}) };
    },
    async entwurfSchreiben(id, knoten, { css, navigation, seiten = {}, code, paket }) {
      const dir = ordner(id, knoten);
      if (css != null) await ersetzen(path.join(dir, "stil.css"), css);
      if (navigation != null) await ersetzen(path.join(dir, "navigation.html"), navigation);
      if (code != null) await ersetzen(path.join(dir, "app.jsx"), code);
      if (paket != null) await ersetzen(path.join(dir, "paket.js"), paket);
      for (const [seite, html] of Object.entries(seiten)) if (kennungOk(seite)) await ersetzen(path.join(dir, `seite-${seite}.html`), html);
    },
    /** Legt den jetzigen Stand ab, bevor er geändert wird. */
    async standAblegen(id, knoten, nr) {
      const ziel = ordner(id, knoten, "staende", String(nr));
      await mkdir(ziel, { recursive: true });
      for (const f of await readdir(ordner(id, knoten)).catch(() => [])) if (/^(?:stil\.css|app\.jsx|paket\.js|navigation\.html|seite-[a-z0-9-]+\.html)$/.test(f)) await cp(path.join(ordner(id, knoten), f), path.join(ziel, f));
    },
    async standZurueck(id, knoten, nr) {
      const quelle = ordner(id, knoten, "staende", String(nr));
      if (!existsSync(quelle)) throw new Error("Dieser Stand ist nicht mehr vorhanden.");
      for (const f of await readdir(ordner(id, knoten))) if (/^seite-[a-z0-9-]+\.html$/.test(f) && !existsSync(path.join(quelle, f))) await rm(path.join(ordner(id, knoten), f));
      for (const f of await readdir(quelle)) await cp(path.join(quelle, f), path.join(ordner(id, knoten), f));
    },

    /** Speichert ein Bild ({ media_type, data: base64 }) und gibt den Dateinamen zurück. */
    async bildSchreiben(id, vorsilbe, { media_type: typ, data }) {
      if (!ENDUNG[typ]) throw new Error("Nur PNG, JPEG oder WebP.");
      const name = `${kennung(vorsilbe, 40) || "bild"}-${randomBytes(3).toString("hex")}.${ENDUNG[typ]}`;
      await ersetzen(ordner(id, "bilder", name), Buffer.from(data, "base64"));
      return name;
    },
    async bildLesen(id, name) {
      const typ = MEDIEN[String(name).split(".").at(-1)];
      if (!typ) throw new Error("Unbekanntes Bildformat.");
      return { media_type: typ, puffer: await readFile(ordner(id, "bilder", name)) };
    },
    async bilderKarte(id, bilder = {}) {
      const m = new Map();
      for (const [platz, datei] of Object.entries(bilder)) { const b = await s.bildLesen(id, datei).catch(() => null); if (b) m.set(platz, `data:${b.media_type};base64,${b.puffer.toString("base64")}`); }
      return m;
    },
    async ausgabe(id, name, inhalt) { const d = ordner(id, "ausgabe", name); await ersetzen(d, inhalt); return d; },
  };
  return s;
}
