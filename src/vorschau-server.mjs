// LeifUI Vorschau – eigener kleiner Server (nur 127.0.0.1) für die im Studio geöffnete App.
// Er läuft auf einem anderen Port als die Oberfläche: Für den Browser ist das eine andere Herkunft, Skripte der App
// lesen dort weder LeifUIs Seite noch den Schlüssel. Der Rechnername bleibt gleich, sonst wären die Cookies der App
// im Rahmen „fremd“ und Anmeldungen gingen nicht. Jede App bekommt ihren eigenen festen Port: Unter einer gemeinsamen
// Adresse läse die nächste App den Speicher der vorigen. Cookies trennt der Browser nicht nach Port, auch
// ohne LeifUI nicht: LeifUIs Schlüssel steht deshalb in keinem Cookie, das Cookie der Vorschau öffnet nur die Vorschau.
import http from "node:http";
import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream";
import zlib from "node:zlib";
import { PAKET } from "./orte.mjs";
import { ausrichtungMessen, hilfslinienZeichnen } from "./ausrichtung-messen.mjs";
import { appAdressenRelativ, htmlMitStudioBridge, proxyAnfrageKopf, proxyAntwortKopf } from "./studio-regeln.mjs";
import { cookieLesen, zugriffErlaubt } from "./ui-regeln.mjs";

/**
 * Fester Wunschport einer App: gleiches Projekt und gleiche Adresse → gleicher Port, damit Speicher und Anmeldungen einen
 * Neustart überstehen. Das Projekt zählt mit, weil viele Apps nacheinander denselben Port benutzen (3000, 5173).
 * 20000–31999 liegt unter den Ports, die Windows und Linux selbst vergeben, und enthält keinen im Browser gesperrten.
 */
export const appPort = (projekt, origin) => 20000 + createHash("sha256").update(`${projekt}\n${origin}`).digest().readUInt32BE(0) % 12000;

const NAH = ["127.0.0.1", "localhost", "[::1]"];
// Vite & Co. horchen unter „localhost“ oft nur auf ::1. Wer 127.0.0.1 eingibt, meint dieselbe App: erst dort, dann auf ::1 suchen.
// Der eigene Name hält die offen gehaltenen Verbindungen beider Schreibweisen auseinander.
const BEIDE = [{ address: "127.0.0.1", family: 4 }, { address: "::1", family: 6 }];
const erreichen = (ziel) => ({
  port: Number(ziel.port) || 80,
  // Vorgabe sind 250 ms je Adresse: War LeifUI so lange beschäftigt, verwarf Node die gute Verbindung und nahm die falsche Adresse.
  autoSelectFamilyAttemptTimeout: 10000,
  ...(ziel.hostname === "127.0.0.1" ? { hostname: "leifui-app.localhost", autoSelectFamily: true, lookup: (_, o, ok) => (o.all ? ok(null, BEIDE) : ok(null, BEIDE[0].address, 4)) } : { hostname: ziel.hostname }),
});

/**
 * @param {object} o
 * @param {string} o.token Schlüssel der Oberfläche: erreicht die App nie
 * @param {() => string} [o.kennung] Projekt, zu dem die Apps gehören (Teil der festen Adresse)
 * @param {() => Promise<{sitzung: object | null, initDatei: string | null}>} o.projekt Angaben aus leifui.json
 * @param {() => number} o.oberflaechePort Port der Oberfläche (nur sie darf mit der Bridge sprechen)
 * @param {string} o.demoHtml eingebaute Demo-App
 * @param {Function} o.senden
 * @param {() => void} [o.beiAnfrage]
 * @param {(origin: string, basis: string) => void} [o.beiApp] eine App hat ihre Adresse bekommen
 */
export function vorschauServer({ token, kennung = () => "", projekt, oberflaechePort, demoHtml, senden, beiAnfrage = () => {}, beiApp = () => {} }) {
  const kennwort = randomBytes(16).toString("hex");
  // Mit Port im Namen: mehrere LeifUI-Fenster überschreiben sich nicht gegenseitig.
  const cookieName = () => `leifui_vorschau_${srv.address()?.port}`; // gilt für alle Ports, also auch für die der Apps
  const erlaubt = (req) => zugriffErlaubt({ host: req.headers.host, token: cookieLesen(req.headers.cookie, cookieName()), erwartet: kennwort, herkunft: req.headers.origin || "", seite: req.headers["sec-fetch-site"] });

  /** Anfrage an die geöffnete App durchreichen; HTML bekommt die Studio-Bridge. */
  async function weiterleiten(req, res, u, ziel) {
    const { sitzung } = await projekt();
    const s = URL.canParse(sitzung?.url) ? new URL(sitzung.url) : null; // „localhost“ und „127.0.0.1“ sind dieselbe App
    const selbesZiel = s?.protocol === "http:" && NAH.includes(s.hostname) && s.port === ziel.port;
    // LeifUIs Schlüssel (in Adresse oder Referer) erreicht die App nie.
    const anfrage = proxyAnfrageKopf(req.headers, ziel);
    if (anfrage.referer) anfrage.referer = anfrage.referer.replaceAll(token, "");
    const proxyReq = http.request({
      ...erreichen(ziel),
      path: (u.pathname + u.search).replaceAll(token, ""),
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
        bridgeUrl: "/studio-bridge.js",
        initSkriptUrl: selbesZiel && sitzung.init ? "/studio-init.js" : null,
        speicher: selbesZiel ? sitzung.speicher : null,
      });
      delete kopf["content-length"];
      res.writeHead(ant.statusCode || 200, kopf).end(Buffer.from(html, "latin1"));
    });
    proxyReq.on("error", () => { if (!res.headersSent) senden(res, 502, { fehler: "Lokaler App-Server antwortet nicht." }); });
    // Bricht der Browser ab (z. B. Live-Datenstrom beim Neuladen), auch die Verbindung zur App schließen.
    res.on("close", () => { if (!res.writableFinished) proxyReq.destroy(); });
    req.pipe(proxyReq);
  }

  const live = new Set(); // WebSockets zählen nicht zu closeAllConnections

  /** Ein Server je Adresse. ziel: die App dahinter; null = Grundadresse, die nur die Demo-App zeigt. */
  function adresseBauen(ziel) {
    const srv = http.createServer(async (req, res) => {
      beiAnfrage();
      try {
        if (!erlaubt(req)) return senden(res, 403, { fehler: "Kein Zugriff auf die Vorschau. Bitte LeifUI im Browser neu laden." });
        // Voranstellen statt auflösen: „//a/b“ ist hier ein Pfad, sonst würde „a“ als Rechnername gelesen und fehlte.
        const u = new URL(req.url.startsWith("/") ? `http://localhost${req.url}` : req.url, "http://localhost");
        if (u.pathname === "/studio-bridge.js") {
          // Messung und Linien kommen aus demselben Quelltext wie im Prüflauf. Gesprochen wird nur mit der Oberfläche.
          const werkzeug = `window.__leifuiOberflaeche="http://"+location.hostname+":${oberflaechePort()}";\nwindow.__leifuiAusrichtung={messen:${ausrichtungMessen},zeichnen:${hilfslinienZeichnen}};\n`;
          return senden(res, 200, werkzeug + await readFile(path.join(PAKET, "oberflaeche", "studio-bridge.js"), "utf8"), "text/javascript; charset=utf-8");
        }
        if (u.pathname === "/studio-sitzung" && req.method === "POST" && ziel) {
          // Anmeldung, die der Mensch in der Vorschau hat, für LeifUIs eigenen Browser. Nur im Speicher, nur für diese App.
          const teile = [];
          for await (const t of req) teile.push(t);
          const { lokal = {}, sitzung = {} } = JSON.parse(Buffer.concat(teile).toString("utf8"));
          const cookies = (proxyAnfrageKopf(req.headers, ziel).cookie || "").split("; ").filter(Boolean).map((c) => { const i = c.indexOf("="); return { name: c.slice(0, Math.max(0, i)), value: c.slice(i + 1) }; });
          srv.anmeldung = { cookies, lokal, sitzung };
          return senden(res, 204, "");
        }
        if (u.pathname === "/studio-init.js") {
          const { initDatei } = await projekt();
          if (!initDatei || !existsSync(initDatei)) return senden(res, 204, "", "text/javascript; charset=utf-8");
          return senden(res, 200, await readFile(initDatei, "utf8"), "text/javascript; charset=utf-8");
        }
        if (u.pathname === "/api/studio/demo-app") return senden(res, 200, htmlMitStudioBridge(demoHtml, { bridgeUrl: "/studio-bridge.js" }), "text/html; charset=utf-8");
        if (!ziel) return senden(res, 404, { fehler: "Noch keine App geöffnet." });
        return await weiterleiten(req, res, u, ziel);
      } catch (e) { if (!res.headersSent) return senden(res, 400, { fehler: String(e.message || e).slice(0, 300) }); }
    });

    // WebSockets (Live-Neuladen von Vite/Next, Live-Daten) an die App weiterreichen. Nur von der eigenen Seite.
    srv.on("upgrade", (req, browser, anfangBrowser) => {
      browser.on("error", () => {});
      live.add(browser);
      browser.on("close", () => live.delete(browser));
      beiAnfrage();
      if (!ziel || req.headers.origin !== `http://${req.headers.host}` || !erlaubt(req)) return browser.destroy();
      const weiter = http.request({ ...erreichen(ziel), path: req.url.replaceAll(token, ""), headers: proxyAnfrageKopf(req.headers, ziel) });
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
    return srv;
  }

  /** Horcht auf dem Wunschport; belegt oder gesperrt → irgendein freier. */
  const horchen = (s, port) => new Promise((ok, no) => {
    s.once("listening", () => ok(s.address().port));
    s.on("error", (e) => (port && ["EADDRINUSE", "EACCES"].includes(e.code) ? s.listen((port = 0), "127.0.0.1") : no(e)));
    s.listen(port, "127.0.0.1");
  });

  const srv = adresseBauen(null), apps = new Map();
  let fest = false, beendet = false;
  const zugang = (port) => ({ basis: `http://127.0.0.1:${port}`, cookie: { name: cookieName(), value: kennwort } });

  return {
    /** Startet die Grundadresse. Mit Wunschport bekommen auch die Apps feste Ports, bei 0 irgendwelche freien. */
    starten: (port = 0) => { fest = port > 0; return horchen(srv, port); },
    /** Grundadresse mit der Demo-App. */
    zugang: () => zugang(srv.address().port),
    /** Eigene Adresse einer App (startet sie beim ersten Mal), auch für einen eigenen Browser (Aufnahmen im Atelier). */
    async appZugang({ origin }) {
      if (beendet) throw new Error("Die Vorschau ist beendet.");
      const projekt = kennung(), key = `${projekt}\n${origin}`;
      if (!apps.has(key)) {
        const s = adresseBauen(new URL(origin)), bereit = horchen(s, fest ? appPort(projekt, origin) : 0);
        apps.set(key, { s, bereit });
        bereit.then((p) => beiApp(origin, zugang(p).basis), () => apps.delete(key)); // Fehler: beim nächsten Öffnen neu versuchen
      }
      const app = apps.get(key);
      return { ...zugang(await app.bereit), anmeldung: app.s.anmeldung };
    },
    setCookie: () => `${cookieName()}=${kennwort}; HttpOnly; SameSite=Strict; Path=/`,
    beenden: () => { beendet = true; for (const s of [srv, ...[...apps.values()].map((x) => x.s)]) { s.close(); s.closeAllConnections(); } live.forEach((x) => x.destroy()); },
  };
}
