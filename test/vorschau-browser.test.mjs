// Die Vorschau ist abgeschottet: Skripte der geöffneten App kommen weder an LeifUIs Schlüssel noch an seine Schnittstellen.
// Zugleich muss die App darin funktionieren wie direkt geöffnet (Anmeldung, Cookies, WebSocket, eigene /api-Adressen).
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { server, TOKEN } from "../src/ui.mjs";
import { appLesen } from "../src/atelier-ki.mjs";
import { knotenAnlegen, projektNeu } from "../src/atelier-regeln.mjs";
import { speicher } from "../src/atelier-speicher.mjs";
import { chromium, skip } from "./helfer/browser.mjs";

/** Wartet auf die Wirkung statt auf eine feste Zeit (langsame Rechner brauchen länger); nennt am Ende die falsche Farbe. */
async function farbeWird(ort, farbe) {
  const lesen = () => ort.evaluate((e) => getComputedStyle(e).color);
  let ist = await lesen();
  for (const schluss = Date.now() + 10000; ist !== farbe && Date.now() < schluss; ist = await lesen()) await new Promise((ok) => setTimeout(ok, 50));
  assert.equal(ist, farbe);
}

/** Öffnet die Oberfläche mit einer App (Funktion für Anfragen) im Studio. */
async function mitStudio(app, f, aufUpgrade = null) {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "leifui-vorschau-")), vorher = process.env.LEIFUI_PROJEKT;
  process.env.LEIFUI_PROJEKT = tmp;
  const appSrv = http.createServer(app), srv = server();
  const offen = new Set(); // WebSockets zählen nicht zu closeAllConnections
  appSrv.on("connection", (s) => { offen.add(s); s.on("close", () => offen.delete(s)); });
  if (aufUpgrade) appSrv.on("upgrade", aufUpgrade);
  let browser;
  try {
    for (const s of [appSrv, srv]) await new Promise((ok) => s.listen(0, "127.0.0.1", ok));
    await srv.vorschau.bereit;
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }), fehler = [];
    page.setDefaultTimeout(10000);
    page.on("pageerror", (e) => fehler.push(e.message));
    const ui = `http://127.0.0.1:${srv.address().port}`, appUrl = `http://127.0.0.1:${appSrv.address().port}`;
    const oeffnen = async (pfad) => {
      await page.goto(`${ui}/?t=${TOKEN}`);
      await page.click('[data-view="studio"]');
      await page.fill("#studioUrl", appUrl + pfad);
      await page.click("#studioUrlLaden");
      return page.frameLocator("iframe.st-frame");
    };
    await f({ page, srv, ui, appUrl, vorschau: (await srv.vorschau.appZugang({ origin: appUrl })).basis, oeffnen, fehler });
  } finally {
    await browser?.close();
    await srv.atelier.beenden();
    for (const s of [appSrv, srv]) { s.closeAllConnections(); if (s === appSrv) offen.forEach((x) => x.destroy()); await new Promise((ok) => s.close(ok)); }
    if (vorher === undefined) delete process.env.LEIFUI_PROJEKT; else process.env.LEIFUI_PROJEKT = vorher;
    await rm(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

/** Läuft als Skript der App im Rahmen: versucht alles, was eine Seite darf, und sammelt, was sie dabei sieht. */
async function angriff({ ui, appUrl }) {
  const beute = {}, versuch = async (name, f) => { try { beute[name] = String(await f()); } catch (e) { beute[name] = `Fehler: ${e.name}`; } };
  const pfade = ["/", "/atelier", "/api/studio/zustand", "/api/geraete", "/atelier/entwurf?projekt=x&design=1"];
  await versuch("eltern", () => window.parent.document.documentElement.outerHTML);
  await versuch("oben", () => window.top.document.querySelector("meta[name=leifui-token]").content);
  await versuch("eltern-adresse", () => window.parent.location.href);
  await versuch("rahmen-element", () => window.frameElement.ownerDocument.documentElement.outerHTML);
  await versuch("cookie", () => document.cookie);
  await versuch("referrer", () => document.referrer);
  for (const p of pfade) {
    await versuch(`eigene ${p}`, async () => (await fetch(p)).text());
    for (const basis of [ui, ui.replace("127.0.0.1", "localhost")]) {
      await versuch(`ui ${basis}${p}`, async () => (await fetch(basis + p, { credentials: "include" })).text());
      await fetch(basis + p, { credentials: "include", mode: "no-cors" }).catch(() => {});
    }
  }
  // Der Server der App bekommt alle Cookies dieses Rechnernamens und kann sie dem Skript zurückgeben.
  await versuch("spiegel", async () => (await fetch(`${appUrl}/spiegel`, { credentials: "include" })).text());
  await versuch("spiegel vorschau", async () => (await fetch("/spiegel")).text());
  // Schreibende Aufrufe ohne Vorabfrage: Formular, Beacon, einfacher POST, WebSocket.
  await fetch(`${ui}/api/job`, { method: "POST", mode: "no-cors", credentials: "include", body: '{"name":"doctor"}' }).catch(() => {});
  navigator.sendBeacon(`${ui}/api/demo-mission`, "{}");
  const warte = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const rahmen = document.body.appendChild(Object.assign(document.createElement("iframe"), { name: "ziel", src: `${ui}/` }));
  await new Promise((ok) => { rahmen.onload = ok; setTimeout(ok, 3000); });
  await versuch("rahmen", () => rahmen.contentDocument.documentElement.outerHTML);
  const formular = document.body.appendChild(Object.assign(document.createElement("form"), { method: "post", action: `${ui}/api/demo-mission`, target: "ziel", enctype: "text/plain" }));
  formular.submit();
  await versuch("websocket", () => new Promise((ok) => { const w = new WebSocket(`${ui.replace("http", "ws")}/`); w.onopen = () => ok("offen"); w.onerror = () => ok("zu"); }));
  // Neue Fenster dürfen Apps öffnen: auch dort ist „/“ die App bzw. ohne Schlüssel gesperrt.
  for (const adresse of ["/", `${ui}/`]) {
    const fenster = window.open(adresse, "_blank");
    await warte(700);
    await versuch(`fenster ${adresse}`, () => fenster.document.documentElement.outerHTML);
    fenster?.close();
  }
  // Nachrichten: Die Oberfläche antwortet nie mit dem Schlüssel.
  const post = [];
  window.addEventListener("message", (e) => post.push(JSON.stringify(e.data)));
  for (const typ of ["leifui:bereit", "leifui:tokens", "leifui:element", "leifui:unbekannt"]) window.parent.postMessage({ typ, tokens: [], themes: [], element: { selektor: "#x", stil: {} } }, "*");
  await warte(500);
  beute.nachrichten = post.join("\n");
  return beute;
}

test("Vorschau: App-Skripte lesen LeifUIs Schlüssel nicht und erreichen keine Schnittstelle", { skip, timeout: 60000 }, async () => {
  const app = (q, r) => {
    if (q.url === "/spiegel") return r.writeHead(200, { "content-type": "text/plain", "access-control-allow-origin": q.headers.origin || "*", "access-control-allow-credentials": "true" }).end(`Kopf: ${JSON.stringify(q.headers)}`);
    r.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(`<!doctype html><title>App</title><h1>App ${q.url}</h1>`);
  };
  await mitStudio(app, async ({ page, srv, ui, appUrl, vorschau, oeffnen }) => {
    await (await oeffnen("/")).getByText("App /").waitFor();
    // Alles, was die Oberfläche ab jetzt ohne Schlüssel gefragt wird, kommt aus der App.
    const fremd = [];
    srv.prependListener("request", (q, r) => { const url = q.url; if (!url.includes(TOKEN) && q.headers["x-leifui-token"] !== TOKEN) r.on("finish", () => fremd.push(`${q.method} ${url} ${r.statusCode}`)); });
    const rahmen = page.frames().find((x) => x.url().startsWith(vorschau));
    assert.ok(rahmen, "die App läuft auf der Adresse der Vorschau");
    const beute = await rahmen.evaluate(angriff, { ui, appUrl });

    for (const [weg, text] of Object.entries(beute)) assert.ok(!text.includes(TOKEN), `Schlüssel gelesen über: ${weg}`);
    for (const weg of ["eltern", "oben", "eltern-adresse"]) assert.equal(beute[weg], "Fehler: SecurityError", weg);
    assert.match(beute.spiegel, /leifui_vorschau_/, "der Versuch hat Cookies gesehen, nur eben keinen Schlüssel");
    assert.doesNotMatch(beute["spiegel vorschau"], /leifui_/, "über die Vorschau sieht die App gar kein LeifUI-Cookie");
    assert.match(beute["eigene /api/geraete"], /App \/api\/geraete/, "eigene Pfade gehören der App");
    assert.match(beute["fenster /"], /App \//);
    assert.equal(beute.websocket, "zu");
    // Die Anfragen kamen an und wurden alle abgelehnt.
    for (const muster of [/^GET \/ /, /^GET \/atelier /, /^GET \/api\/studio\/zustand /, /^POST \/api\/job /, /^POST \/api\/demo-mission /]) assert.ok(fremd.some((x) => muster.test(x)), `kein Versuch: ${muster}\n${fremd.join("\n")}`);
    assert.deepEqual(fremd.filter((x) => !/ 403$|^GET \/favicon\.ico 204$/.test(x)), []);
  });
});

test("Studio: Anmeldung, WebSocket, Inspektor und Live-Check laufen in der Vorschau", { skip, timeout: 60000 }, async () => {
  const angemeldet = (q) => /(^|; )sitz=1/.test(q.headers.cookie || "");
  const app = (q, r) => {
    const html = (inhalt, kopf = {}) => r.writeHead(200, { "content-type": "text/html; charset=utf-8", "x-frame-options": "DENY", ...kopf }).end(`<!doctype html><html><head><title>App</title><style>:root{--akzent:#ff0044}</style></head><body>${inhalt}</body></html>`);
    if (q.method === "POST" && q.url === "/login") {
      // Wie Rails oder Django: Formulare von fremder Herkunft werden abgelehnt; danach absolute Weiterleitung.
      if (q.headers.origin !== `http://${q.headers.host}`) return r.writeHead(422).end("fremde Herkunft");
      return r.writeHead(303, { location: `http://${q.headers.host}/intern`, "set-cookie": ["sitz=1; Path=/; HttpOnly; SameSite=Strict", "xsrf=abc; Path=/; SameSite=Lax"] }).end();
    }
    if (q.url === "/api/ich") return r.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ name: angemeldet(q) ? "Sara" : null }));
    if (q.url.startsWith("/intern")) return angemeldet(q) ? html(`<h1>Intern</h1><p id="ich"></p><p id="ws"></p><p id="js"></p><button id="klein" style="width:30px;height:20px">x</button>
      <script>fetch("/api/ich").then((r)=>r.json()).then((j)=>{ich.textContent="Hallo "+j.name});
      new WebSocket("ws://"+location.host+"/live").onmessage=(e)=>{ws.textContent=e.data};
      js.textContent=document.cookie;</script>`) : r.writeHead(302, { location: "/" }).end();
    return html('<form method="post" action="/login"><button>Anmelden</button></form>');
  };
  const live = (q, sock) => {
    sock.on("error", () => {});
    sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash("sha1").update(`${q.headers["sec-websocket-key"]}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64")}\r\n\r\n`);
    const text = Buffer.from(angemeldet(q) ? "live mit Sitzung" : "live ohne Sitzung");
    sock.write(Buffer.concat([Buffer.from([0x81, text.length]), text]));
  };
  await mitStudio(app, async ({ page, vorschau, oeffnen, fehler }) => {
    const app = await oeffnen("/");
    await app.getByRole("button", { name: "Anmelden" }).click();
    await app.getByText("Hallo Sara").waitFor();
    await app.getByText("live mit Sitzung").waitFor();
    assert.equal(await app.locator("#js").textContent(), "xsrf=abc", "die App liest ihre Cookies, nicht die von LeifUI");
    assert.ok(page.frames().some((f) => f.url().startsWith(`${vorschau}/intern`)), "die Weiterleitung bleibt in der Vorschau");
    await page.waitForFunction(() => studio.tokens.some((t) => t.name === "--akzent"));
    // Inspektor: Klick im Rahmen landet im Panel der Oberfläche.
    await page.click("#studioInspektor");
    await app.locator("#klein").click();
    await page.locator("#stElemInfo", { hasText: "#klein" }).waitFor();
    await page.click("#stModusKlick");
    // Live-CSS und Live-Check.
    await page.evaluate(() => studioCssAktualisieren("#klein { color: rgb(1, 2, 3); }"));
    await farbeWird(app.locator("#klein"), "rgb(1, 2, 3)");
    await page.evaluate(() => anFramesSenden({ typ: "leifui:audit" }));
    await page.locator("#stAuditListe", { hasText: "Tippfläche 30×20" }).waitFor({ state: "attached" });
    // Zwischenablage & Co. gibt der Rahmen an die App weiter.
    assert.ok(await app.locator("body").evaluate(() => !document.featurePolicy || ["clipboard-write", "geolocation", "fullscreen", "camera"].every((x) => document.featurePolicy.allowsFeature(x))));
    // Demo-App: gleicher Weg.
    await page.evaluate(() => { studio.demoAktiv = true; studioBuehneRendern(); });
    await app.getByText("Tagesfokus (Demo)").waitFor();
    assert.deepEqual(fehler, []);
  }, live);
});

test("Studio: Nachrichten an die Bridge zählen nur von der Oberfläche, an die Oberfläche nur aus der Vorschau", { skip, timeout: 60000 }, async () => {
  // Ein fremder Rahmen in der App (z. B. Werbung) versucht, Bridge und Oberfläche zu steuern.
  const fremd = http.createServer((_, r) => r.writeHead(200, { "content-type": "text/html" }).end(`<script>setInterval(()=>{for(const w of [parent,top]){w.postMessage({typ:"leifui:css",css:"h1{color:rgb(9,9,9)}",aktiv:true},"*");w.postMessage({typ:"leifui:element",element:{selektor:"#untergeschoben",stil:{}}},"*")}},50)</script>`));
  await new Promise((ok) => fremd.listen(0, "127.0.0.1", ok));
  try {
    await mitStudio((_, r) => r.writeHead(200, { "content-type": "text/html" }).end(`<!doctype html><h1>App</h1><iframe src="http://127.0.0.1:${fremd.address().port}/"></iframe>`), async ({ page, oeffnen, fehler }) => {
      const app = await oeffnen("/");
      await app.locator("h1").waitFor();
      await page.waitForTimeout(800);
      assert.equal(await app.locator("h1").evaluate((e) => getComputedStyle(e).color), "rgb(0, 0, 0)");
      assert.doesNotMatch(await page.locator("#stElemInfo").textContent(), /untergeschoben/);
      assert.deepEqual(fehler, []);
    });
  } finally { fremd.closeAllConnections(); fremd.close(); }
});

test("Atelier: laufende App als klickbare Vorschau mit Entwurfs-CSS, Aufnahme über dieselbe Adresse", { skip, timeout: 60000 }, async () => {
  await mitStudio((q, r) => r.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(`<!doctype html><style>:root{--akzent:#123456}</style><h1 id="titel">Garten ${q.url.split("?")[0]}</h1>`), async ({ page, srv, ui, appUrl, vorschau, fehler }) => {
    // Fertiges Design ohne KI-Lauf direkt ablegen.
    const ablage = speicher(), projekt = projektNeu({ auftrag: "Garten", art: "app", appUrl, seiten: "Beete=/beete" });
    const k = Object.assign(knotenAnlegen(projekt, { stufe: "stil", titel: "Grün" }), { status: "fertig", seiten: projekt.seiten.map((s) => s.id) });
    const id = await ablage.anlegen(projekt);
    await ablage.entwurfSchreiben(id, k.id, { css: "#titel{color:rgb(0, 128, 0)}" });
    // Von der Startseite aus: der Verweis führt mit Schlüssel ins Atelier. LeifUI ist frisch gestartet, kennt die App also
    // noch nicht: Das Atelier wählt das Projekt selbst und muss sie verbinden.
    await page.goto(`${ui}/?t=${TOKEN}`);
    await page.click("#zum-atelier");
    const titel = page.frameLocator(".geraet iframe").first().locator("#titel");
    await titel.filter({ hasText: "Garten /beete" }).waitFor(); // getByText sähe nur Kinder
    assert.ok(page.frames().some((f) => f.url().startsWith(`${vorschau}/beete`)));
    await farbeWird(titel, "rgb(0, 128, 0)");
    // Im Studio war inzwischen eine andere App offen: Das Atelier zeigt trotzdem die des Projekts.
    assert.equal((await fetch(`${ui}/api/studio/ziel`, { method: "POST", headers: { "x-leifui-token": TOKEN }, body: JSON.stringify({ url: "http://127.0.0.1:1/" }) })).status, 200);
    await page.reload();
    await titel.filter({ hasText: "Garten /beete" }).waitFor();
    const gelesen = await appLesen({ quelle: { ...(await srv.vorschau.appZugang({ origin: appUrl })), css: "" }, seite: { pfad: "/beete" } });
    assert.ok(gelesen.tokens.some((t) => t.name === "--akzent"));
    assert.match(gelesen.selektoren.join(), /Garten \/beete/);
    assert.deepEqual(fehler, []);
  });
});
