// Kleiner Server für statische Ordner: nur 127.0.0.1 und eigene Rechnernamen, keine Punkt-Dateien, nie außerhalb des Ordners
// (Verknüpfungen nur innerhalb von „grenze“). „seiten“ bildet Pfade auf Dateien ab.
import { createServer } from "node:http";
import { readFile, realpath, stat } from "node:fs/promises";
import { realpathSync } from "node:fs";
import path from "node:path";

const MIME = { ".css": "text/css", ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".svg": "image/svg+xml", ".webp": "image/webp", ".avif": "image/avif", ".woff": "font/woff", ".woff2": "font/woff2", ".ico": "image/x-icon", ".ttf": "font/ttf", ".otf": "font/otf", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json", ".txt": "text/plain; charset=utf-8", ".xml": "application/xml", ".pdf": "application/pdf", ".mp4": "video/mp4", ".webm": "video/webm", ".mp3": "audio/mpeg" };

const liegtIn = (wurzel, ziel) => { const r = path.relative(wurzel, ziel); return r !== ".." && !r.startsWith(`..${path.sep}`) && !path.isAbsolute(r); };
const echt = (p) => { try { return realpathSync.native(p); } catch { return p; } };
// Punkt-Dateien und -Ordner (.env, .git …).
const versteckt = (basis, ziel) => path.relative(basis, ziel).split(path.sep).some((s) => s.startsWith(".") && s !== ".well-known");

/** Ordner aus einer Projektdatei (leifui.json): nur innerhalb des Projekts, auch nach Auflösen von Verknüpfungen. → Pfad oder null. */
export function ordnerImProjekt(wurzel, ordner) {
  const basis = path.resolve(wurzel), ziel = path.resolve(basis, ordner);
  return liegtIn(basis, ziel) && liegtIn(echt(basis), echt(ziel)) ? ziel : null;
}

export function statischServer(ordner, seiten = {}, grenze = ordner) {
  const wurzel = path.resolve(ordner), echteWurzel = echt(wurzel), rand = echt(path.resolve(grenze));
  const server = createServer(async (anf, ant) => {
    const ende = (code) => ant.writeHead(code).end();
    try {
      // Fremde Namen, die auf 127.0.0.1 zeigen (DNS-Rebinding), bekommen nichts.
      if (!/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i.test(anf.headers.host || "")) return ende(421);
      let rel;
      let u; // voranstellen: „//a“ ist ein Pfad, kein Rechnername
      try { u = new URL(`http://127.0.0.1${anf.url}`); const p = u.pathname; rel = String(seiten[p] || decodeURIComponent(p).replace(/^\/+/, "")); } catch { return ende(400); }
      if (!rel || rel.endsWith("/")) rel += "index.html";
      const datei = path.resolve(wurzel, rel);
      if (datei === wurzel || !liegtIn(wurzel, datei)) return ende(403);
      // Windows liest „datei:strom“ als zweiten Datenstrom; in echten Namen gibt es dort kein „:“.
      if (versteckt(wurzel, datei) || (process.platform === "win32" && path.relative(wurzel, datei).includes(":"))) return ende(404);
      let inhalt;
      try {
        // Geprüft und gelesen wird dieselbe aufgelöste Datei: Verknüpfungen und Windows-Kurznamen (GIT~1) zählen mit.
        const ziel = await realpath(datei);
        if (!liegtIn(rand, ziel)) return ende(403);
        if (versteckt(liegtIn(echteWurzel, ziel) ? echteWurzel : rand, ziel)) return ende(404);
        if ((await stat(ziel)).isDirectory()) {
          // Mit Schrägstrich weiterleiten, sonst zeigen relative Adressen der Seite daneben. Führende „//“ wären ein fremder Rechner.
          // Zum Ordner selbst: die aufgerufene Adresse kann über „seiten“ anders heißen (z. B. „/“).
          const ordner = path.relative(wurzel, datei).split(path.sep).map(encodeURIComponent).join("/");
          return ant.writeHead(301, { Location: `/${ordner}/${u.search}` }).end();
        }
        inhalt = await readFile(ziel);
      } catch { return ende(404); }
      ant.writeHead(200, { "Content-Type": MIME[path.extname(datei).toLowerCase()] || "application/octet-stream" }).end(inhalt);
    } catch { ende(500); }
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(server)));
}
