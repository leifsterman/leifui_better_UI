import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import http from "node:http";
import net from "node:net";
import { gzipSync } from "node:zlib";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  STUDIO_FORMEN,
  STUDIO_SCHRIFT_PAARE,
  entwurfName,
  regelnLesen,
  regelSetzen,
  regelnAnwenden,
  tokensAnwenden,
  proxyZielPruefen,
  proxyAnfrageKopf,
  proxyAntwortKopf,
  htmlMitStudioBridge,
  appAdressenRelativ,
  androidAktionPruefen,
  androidTextBefehl,
  shellText,
  startbarePakete,
  kiBilderPruefen,
  studioKiAuftrag,
} from "../src/studio-regeln.mjs";
import { server as uiServer, TOKEN } from "../src/ui.mjs";

test("Studio-Regeln: Entwurfsnamen, CSS-Regeln und Tokens anwenden", () => {
  assert.equal(entwurfName("Fokus & Öl-Äther 2026!"), "fokus-oel-aether-2026");

  const css1 = regelSetzen("", { selektor: ":root", eigenschaft: "--accent", wert: "#ff5500" });
  const css2 = regelSetzen(css1, { selektor: ":root", eigenschaft: "--bg", wert: "#fff" });
  assert.equal(regelnLesen(css2).length, 2);
  const css3 = regelSetzen(css2, { selektor: ":root", eigenschaft: "--accent", wert: "" });
  assert.equal(regelnLesen(css3).length, 1);

  const zielCss = ":root {\n  --bg: #fafafa;\n  --accent: #0055ff;\n}\n";
  const plan = tokensAnwenden(zielCss, [
    { eigenschaft: "--accent", wert: "#e11d48" },
    { eigenschaft: "--neu-fehlt", wert: "12px" },
  ]);
  assert.equal(plan.geaendert.length, 1);
  assert.equal(plan.geaendert[0].alt, "#0055ff");
  assert.equal(plan.offen.length, 1);
  assert.match(plan.css, /--accent: #e11d48;/);
});

test("Studio-Regeln: Proxy erlaubt nur localhost/127.0.0.1 und HTML-Bridge escaped sauber", () => {
  const ok = proxyZielPruefen("http://127.0.0.1:4199/app?tasks=12");
  assert.equal(ok.origin, "http://127.0.0.1:4199");
  assert.equal(ok.pfad, "/app?tasks=12");
  assert.throws(() => proxyZielPruefen("https://example.com"), /lokale Adressen/);
  assert.throws(() => proxyZielPruefen("https://localhost:3000"), /nur über http:\/\/.*ohne HTTPS/);
  assert.throws(() => proxyZielPruefen("http://169.254.169.254/latest"), /lokale Adressen/);

  const html = htmlMitStudioBridge("<html><head><title>Test</title></head><body></body></html>", {
    bridgeUrl: "/studio-bridge.js",
    initSkriptUrl: "/api/studio/init-skript",
    speicher: { bad: "</script><script>x" },
  });
  assert.match(html, /\/studio-bridge\.js/);
  assert.match(html, /\/api\/studio\/init-skript/);
  assert.doesNotMatch(html, /<\/script><script>x/);
});

test("Studio-Regeln: Android-Aktionen whitelisten Tasten und blocken Shell-Injection", () => {
  assert.deepEqual(androidAktionPruefen({ art: "tap", x: 50, y: 80 }), { art: "tap", x: 50, y: 80 });
  assert.deepEqual(androidAktionPruefen({ art: "key", taste: "back" }), { art: "key", taste: "BACK", keycode: 4 });
  assert.equal(androidAktionPruefen({ art: "text", text: "Hallo Welt" }).befehl, "input text 'Hallo Welt'");
  assert.throws(() => androidAktionPruefen({ art: "key", taste: "RM" }), /nicht erlaubt/);
  // Sonderzeichen sind erlaubt, stehen aber wörtlich in Anführungszeichen.
  assert.equal(androidAktionPruefen({ art: "text", text: "abc; echo x" }).befehl, "input text 'abc; echo x'");
  for (const text of ["", "a\nb", "a\tb", "🙂", "x".repeat(121)]) assert.throws(() => androidAktionPruefen({ art: "text", text }), /leer, länger/, JSON.stringify(text));
  assert.deepEqual(androidAktionPruefen({ art: "tap", x: 1, y: 2, breite: 2400, hoehe: 1080 }).groesse, { b: 2400, h: 1080 });
  assert.equal(androidAktionPruefen({ art: "tap", x: 1, y: 2, breite: "1e9", hoehe: 1080 }).groesse, undefined);
  assert.throws(() => androidAktionPruefen({ art: "tap", x: 150, y: 10 }), /Koordinate/);
});

test("Android-Text: Umlaute über Tottasten, „%“ einzeln, alles wörtlich eingepackt", () => {
  assert.equal(androidTextBefehl("Grüße"), "input text 'Gr' && input keycombination 57 49 && input text u && input keycombination 57 47 && input text 'e'");
  assert.equal(androidTextBefehl("Ä"), "input keycombination 57 49 && input text A && input keyevent 21 && input keyevent 67 && input keyevent 22");
  assert.equal(androidTextBefehl("100%sicher"), "input text '100' && input text '%' && input text 'sicher'");
  assert.equal(shellText("O'Brien"), "'O'\\''Brien'");
  // Die Geräte-Shell ist eine POSIX-Shell: der eingepackte Text muss unverändert ankommen.
  // Absichtlich harmlose Proben: bei einem Fehler im Einpacken käme nur anderer Text heraus.
  for (const probe of ["O'Brien", "a; echo INJ && b", "$(echo INJ) `echo INJ` ${HOME}", 'Er sagte "ja" \\ nein', "-n *?~#|<>()", "''"]) {
    let aus;
    try { aus = execFileSync("sh", ["-c", `printf %s ${shellText(probe)}`], { encoding: "utf8" }); } catch (e) { if (e.code === "ENOENT") return; throw e; }
    assert.equal(aus, probe);
  }
});

test("Android: startbare Apps aus der Paketabfrage", () => {
  const text = "15 activities found:\n  Activity #0:\n    priority=0 preferredOrder=0\n    com.android.settings/.Settings\n  Activity #1:\n    com.google.android.deskclock/com.android.deskclock.DeskClock\n    com.android.settings/.Other\n";
  assert.deepEqual(startbarePakete(text), ["com.android.settings", "com.google.android.deskclock"]);
});

/** Adresse und Cookie der App-Vorschau: eigener Server neben der Oberfläche. */
async function vorschauVon(srv, app = null) {
  await srv.vorschau.bereit;
  const { basis, cookie } = app ? await srv.vorschau.appZugang({ origin: `http://127.0.0.1:${app.address().port}` }) : srv.vorschau.zugang();
  return { basis, port: Number(new URL(basis).port), cookie: `${cookie.name}=${cookie.value}` };
}

test("UI-Server: Entwurf-CRUD, Übernahme/Rollback und Reverse-Proxy mit Bridge", async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "leifui-studio-"));
  const vorherProj = process.env.LEIFUI_PROJEKT;
  let appSrv = null;
  let srv = null;
  try {
    process.env.LEIFUI_PROJEKT = tmp;
    await mkdir(path.join(tmp, "anwendung", "css"), { recursive: true });
    await writeFile(path.join(tmp, "anwendung", "css", "tokens.css"), ":root {\n  --accent: #112233;\n}\n");

    appSrv = http.createServer((req, res) => {
      if (req.url === "/app") {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end("<!doctype html><html><head><title>MockApp</title></head><body><h1>Hallo</h1></body></html>");
        return;
      }
      res.writeHead(404).end();
    });
    await new Promise((r) => appSrv.listen(0, "127.0.0.1", r));
    const appPort = appSrv.address().port;

    srv = uiServer();
    await new Promise((r) => srv.listen(0, "127.0.0.1", r));
    const port = srv.address().port;
    const base = `http://127.0.0.1:${port}`;
    const hdr = { host: `127.0.0.1:${port}`, "x-leifui-token": TOKEN, "content-type": "application/json" };

    // Cookie bei Startseite setzen + Bridge laden + Demo-App + bereinigte Oberfläche
    const rootRes = await fetch(`${base}/?t=${TOKEN}`);
    assert.equal(rootRes.status, 200);
    const rootHtml = await rootRes.text();
    assert.match(rootHtml, /id="stKiAnbieter"/);
    assert.match(rootHtml, /id="manuellLog"/);
    assert.match(rootHtml, /id="datenschutzBtn"/);
    assert.doesNotMatch(rootHtml, /id="trainieren"/);
    const cookie = rootRes.headers.get("set-cookie");
    assert.match(cookie, /^leifui_vorschau_\d+=/);
    const v = await vorschauVon(srv), zugang = { headers: { cookie: v.cookie } };
    const brRes = await fetch(`${v.basis}/studio-bridge.js`, zugang);
    assert.equal(brRes.status, 200);
    assert.match(await brRes.text(), /__leifuiStudioBridge/);
    const demoRes = await fetch(`${v.basis}/api/studio/demo-app`, zugang);
    assert.equal(demoRes.status, 200);
    const demoHtml = await demoRes.text();
    assert.match(demoHtml, /LeifUI Demo-App/);
    assert.match(demoHtml, /\/studio-bridge\.js/);

    // Nicht-Localhost im Proxy ablehnen
    const badZiel = await fetch(`${base}/api/studio/ziel`, { method: "POST", headers: hdr, body: JSON.stringify({ url: "https://example.org" }) });
    assert.equal(badZiel.status, 400);

    // Entwurf anlegen, ändern, dryRun, übernehmen, zurücknehmen
    const postE = await fetch(`${base}/api/studio/entwurf`, { method: "POST", headers: hdr, body: JSON.stringify({ titel: "Mein Test" }) });
    const { name } = await postE.json();
    assert.equal(name, "mein-test");
    await fetch(`${base}/api/studio/entwurf?name=${name}`, { method: "PUT", headers: hdr, body: JSON.stringify({ css: ":root { --accent: #ff0044; }" }) });

    const dry = await (await fetch(`${base}/api/studio/uebernehmen`, {
      method: "POST", headers: hdr, body: JSON.stringify({ name, zieldatei: "anwendung/css/tokens.css", dryRun: true }),
    })).json();
    assert.equal(dry.geaendert[0].neu, "#ff0044");
    assert.match(await readFile(path.join(tmp, "anwendung", "css", "tokens.css"), "utf8"), /#112233/);

    await fetch(`${base}/api/studio/uebernehmen`, {
      method: "POST", headers: hdr, body: JSON.stringify({ name, zieldatei: "anwendung/css/tokens.css" }),
    });
    assert.match(await readFile(path.join(tmp, "anwendung", "css", "tokens.css"), "utf8"), /#ff0044/);

    await fetch(`${base}/api/studio/zuruecknehmen`, { method: "POST", headers: hdr, body: "{}" });
    assert.match(await readFile(path.join(tmp, "anwendung", "css", "tokens.css"), "utf8"), /#112233/);

    // Die Vorschau leitet MockApp weiter und injiziert die Bridge
    await fetch(`${base}/api/studio/ziel`, { method: "POST", headers: hdr, body: JSON.stringify({ url: `http://127.0.0.1:${appPort}/app` }) });
    const appHtml = await (await fetch(`${(await vorschauVon(srv, appSrv)).basis}/app`, zugang)).text();
    assert.match(appHtml, /<title>MockApp<\/title>/);
    assert.match(appHtml, /\/studio-bridge\.js/);

    // Zustand enthält Formen, Schriftpaare und Studio-KI validiert leere Frage / Stopp
    const zustand = await (await fetch(`${base}/api/studio/zustand`, { headers: hdr })).json();
    assert.equal(zustand.formen.length, 12);
    assert.equal(zustand.schriftPaare.length, 8);
    const badKi = await fetch(`${base}/api/studio/ki`, { method: "POST", headers: hdr, body: JSON.stringify({ name, frage: "" }) });
    assert.equal(badKi.status, 400);
    const stopRes = await fetch(`${base}/api/studio/ki-stopp`, { method: "POST", headers: hdr, body: "{}" });
    assert.equal(stopRes.status, 200);

    await fetch(`${base}/api/studio/entwurf?name=${name}`, { method: "DELETE", headers: hdr });
  } finally {
    if (vorherProj === undefined) delete process.env.LEIFUI_PROJEKT;
    else process.env.LEIFUI_PROJEKT = vorherProj;
    await new Promise((r) => (srv ? srv.close(r) : r()));
    await new Promise((r) => (appSrv ? appSrv.close(r) : r()));
    await rm(tmp, { recursive: true, force: true });
  }
});

test("Studio-Proxy: LeifUI-Cookies bleiben hier, Herkunft und Weiterleitungen gehören zur App", () => {
  const ziel = new URL("http://127.0.0.1:5173");
  const k = proxyAnfrageKopf({ host: "127.0.0.1:4177", origin: "http://127.0.0.1:4177", referer: "http://127.0.0.1:4177/login?x=1", cookie: "leifui_vorschau_4178=geheim; sitzung=1; leifui_t=alt", "x-leifui-token": "geheim" }, ziel);
  assert.deepEqual(k, { host: "127.0.0.1:5173", origin: "http://127.0.0.1:5173", referer: "http://127.0.0.1:5173/login?x=1", cookie: "sitzung=1" });
  assert.equal(proxyAnfrageKopf({ host: "127.0.0.1:4177", origin: "http://fremd.example", cookie: "leifui_t=x" }, ziel).origin, "http://fremd.example");
  const a = proxyAntwortKopf({ location: "http://localhost:5173/intern?a=1", "set-cookie": ["s=1; Path=/; Domain=localhost; HttpOnly", "leifui_vorschau_4178=fremd"] }, ziel);
  assert.equal(a.location, "/intern?a=1");
  assert.deepEqual(a["set-cookie"], ["s=1; Path=/; HttpOnly"]);
  assert.equal(proxyAntwortKopf({ location: "http://localhost:9999/x" }, ziel).location, "http://localhost:9999/x");
  assert.equal(proxyAntwortKopf({ location: "https://example.org/x" }, ziel).location, "https://example.org/x");
});

test("UI-Server: WebSockets der App laufen durch den Proxy, fremde Herkunft nicht", async () => {
  const appSrv = http.createServer((req, res) => res.writeHead(404).end());
  appSrv.on("upgrade", (req, sock) => {
    sock.end(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSet-Cookie: leifui_vorschau_1=FALSCH; Path=/\r\nSet-Cookie: s=2; Path=/; Domain=localhost\r\nx-gesehen: ${req.headers.cookie || "-"}|${req.headers.origin}\r\n\r\n`);
  });
  await new Promise((r) => appSrv.listen(0, "127.0.0.1", r));
  const srv = uiServer();
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const port = srv.address().port, appOrigin = `http://127.0.0.1:${appSrv.address().port}`;
  try {
    await fetch(`http://127.0.0.1:${port}/api/studio/ziel`, { method: "POST", headers: { "x-leifui-token": TOKEN, "content-type": "application/json" }, body: JSON.stringify({ url: appOrigin }) });
    const v = await vorschauVon(srv, appSrv);
    let gesetzt;
    const verbinden = (origin) => new Promise((ok) => {
      const a = http.request({ host: "127.0.0.1", port: v.port, path: "/hmr", headers: { connection: "Upgrade", upgrade: "websocket", origin, cookie: `${v.cookie}; s=1` } });
      a.on("upgrade", (ant, sock) => { sock.destroy(); gesetzt = ant.headers["set-cookie"]; ok(ant.headers["x-gesehen"]); });
      a.on("response", (ant) => ok(`Antwort ${ant.statusCode}`));
      a.on("error", () => ok("abgelehnt"));
      a.end();
    });
    assert.equal(await verbinden(v.basis), `s=1|${appOrigin}`);
    assert.deepEqual(gesetzt, ["s=2; Path=/"], "die App setzt nur ihre eigenen Cookies");
    assert.equal(await verbinden("http://127.0.0.1:1"), "abgelehnt");
  } finally {
    srv.closeAllConnections();
    appSrv.closeAllConnections();
    await new Promise((r) => srv.close(r));
    await new Promise((r) => appSrv.close(r));
  }
});

test("UI-Server: Abbruch mitten in der Antwort der App lässt den Server weiterlaufen", async () => {
  const appSrv = http.createServer((req, res) => {
    if (req.url === "/nachher") return res.end("ok");
    res.writeHead(200, { "content-type": "text/html", "content-length": "1000" });
    res.write("<html><body>");
    if (req.url === "/reisst") setTimeout(() => res.socket.destroy(), 50);
  });
  await new Promise((r) => appSrv.listen(0, "127.0.0.1", r));
  const srv = uiServer();
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${srv.address().port}`, kopf = { "x-leifui-token": TOKEN };
  try {
    await fetch(`${base}/api/studio/ziel`, { method: "POST", headers: { ...kopf, "content-type": "application/json" }, body: JSON.stringify({ url: `http://127.0.0.1:${appSrv.address().port}` }) });
    const v = await vorschauVon(srv, appSrv), zugang = { cookie: v.cookie };
    assert.equal((await fetch(`${v.basis}/reisst`, { headers: zugang })).status, 502);
    await assert.rejects(fetch(`${v.basis}/langsam`, { headers: zugang, signal: AbortSignal.timeout(200) }));
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(await (await fetch(`${v.basis}/nachher`, { headers: zugang })).text(), "ok");
  } finally {
    srv.closeAllConnections();
    appSrv.closeAllConnections();
    await new Promise((r) => srv.close(r));
    await new Promise((r) => appSrv.close(r));
  }
});

test("UI-Server: eigene /api-Adressen der App gehen an die App, LeifUIs Aufrufe bleiben bei LeifUI", async () => {
  const appSrv = http.createServer((req, res) => {
    let inhalt = "";
    req.on("data", (d) => (inhalt += d));
    req.on("end", () => res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ app: req.url, methode: req.method, inhalt, cookie: req.headers.cookie || "" })));
  });
  await new Promise((r) => appSrv.listen(0, "127.0.0.1", r));
  const srv = uiServer();
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    await fetch(`${base}/api/studio/ziel`, { method: "POST", headers: { "x-leifui-token": TOKEN, "content-type": "application/json" }, body: JSON.stringify({ url: `http://127.0.0.1:${appSrv.address().port}` }) });
    const v = await vorschauVon(srv, appSrv), cookie = { cookie: `${v.cookie}; s=1` };
    const app = async (pfad, mehr = {}) => (await fetch(v.basis + pfad, { headers: cookie, ...mehr })).json();
    assert.deepEqual(await app("/api/geraete?t=123"), { app: "/api/geraete?t=123", methode: "GET", inhalt: "", cookie: "s=1" });
    assert.equal((await app("/api/emulator", { method: "POST", body: "x=1" })).inhalt, "x=1");
    // In der Vorschau gehört jeder Pfad der App, auch „/“ und „/atelier“; ein doppelter Schrägstrich ist ein Pfad, kein Rechnername.
    for (const pfad of ["/", "/atelier", "/atelier/kurs-1", "/favicon.ico", "//assets/x.js"]) assert.equal((await app(pfad)).app, pfad);
    // Auf der Oberfläche gibt es nur LeifUI.
    assert.ok(!("app" in (await (await fetch(`${base}/api/geraete?t=${TOKEN}`)).json())));
    assert.match(await (await fetch(`${base}/atelier?t=${TOKEN}`)).text(), /atelier\.css/);
    assert.equal((await fetch(`${base}/login?t=${TOKEN}`)).status, 404);
  } finally {
    srv.closeAllConnections();
    appSrv.closeAllConnections();
    await new Promise((r) => srv.close(r));
    await new Promise((r) => appSrv.close(r));
  }
});

test("Studio-Bridge: ein CSP-<meta> der App blockiert die Vorschau nicht", () => {
  const html = htmlMitStudioBridge('<head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'self\'"></head>', { bridgeUrl: "/b.js" });
  assert.ok(!/content-security-policy/i.test(html));
  assert.ok(html.includes('<meta charset="utf-8">') && html.includes('<script src="/b.js">'));
});

test("Studio-Bridge: Einbau ohne <head> hält den Standardmodus, der Block bleibt reines ASCII", () => {
  const ohneKopf = htmlMitStudioBridge("<!doctype html><meta charset=utf-8><p>x</p>", { bridgeUrl: "/b.js" });
  assert.ok(ohneKopf.startsWith("<!doctype html>\n<script"), "vor dem Doctype springt der Quirks-Modus an");
  assert.match(htmlMitStudioBridge("<html lang=de><body></body></html>", { bridgeUrl: "/b.js" }), /^<html lang=de>\n<script/);
  assert.match(htmlMitStudioBridge("<head></head>", { bridgeUrl: "/b.js", speicher: { name: "Müller 😀" } }), /^[\x00-\x7f]*$/);
});

test("Studio-Proxy: absolute Adressen der App werden relativ, Programmtext und Fremdes bleiben", () => {
  const ziel = new URL("http://127.0.0.1:8000");
  const roh = [
    `<a href="http://127.0.0.1:8000/a">x</a><a href='http://localhost:8000'>y</a><img src=http://[::1]:8000/b.png>`,
    `<script src="http://127.0.0.1:8000/s.js">var action = "http://127.0.0.1:8000/api"</script>`,
    `<style>@font-face{src:url('http://127.0.0.1:8000/f.woff2')}</style><meta http-equiv=refresh content="0; url=http://127.0.0.1:8000/neu">`,
    `<a href="http://127.0.0.1:8001/fremd">z</a><a href="/q?return_url=http://127.0.0.1:8000/x">w</a>`,
  ].join("");
  assert.equal(appAdressenRelativ(roh, ziel), [
    `<a href="/a">x</a><a href='/'>y</a><img src=/b.png>`,
    `<script src="/s.js">var action = "http://127.0.0.1:8000/api"</script>`,
    `<style>@font-face{src:url('/f.woff2')}</style><meta http-equiv=refresh content="0; url=/neu">`,
    `<a href="http://127.0.0.1:8001/fremd">z</a><a href="/q?return_url=http://127.0.0.1:8000/x">w</a>`,
  ].join(""));
  const kopf = proxyAntwortKopf({ "hx-redirect": "http://localhost:8000/neu", "x-inertia-location": "http://127.0.0.1:8000/login" }, ziel);
  assert.deepEqual([kopf["hx-redirect"], kopf["x-inertia-location"]], ["/neu", "/login"]);
  // Ohne Rechner und Port darf aus „//“ oder „/\“ keine fremde Seite werden.
  assert.equal(proxyAntwortKopf({ location: "http://localhost:8000//evil.example/x" }, ziel).location, "/evil.example/x");
  assert.equal(proxyAntwortKopf({ location: "http://localhost:8000/\\evil.example" }, ziel).location, "/evil.example");
  for (const weg of ["//", "/&#47;", "/\t/", "\t//", "/\n/", "/\\"]) { const h = `<a href="http://localhost:8000${weg}evil.example">x</a>`; assert.equal(appAdressenRelativ(h, ziel), h, JSON.stringify(weg)); }
  // Abmelden mit „Clear-Site-Data: cookies“ darf LeifUIs Sitzung nicht mitlöschen.
  const weg = proxyAntwortKopf({ "clear-site-data": '"cache", "cookies", "storage", "executionContexts"', "set-cookie": ["neu=1; Path=/"] }, ziel, "leifui_vorschau_4178=x; sitz=1; __Host-h=2");
  assert.equal(weg["clear-site-data"], '"cache", "storage"');
  assert.deepEqual(weg["set-cookie"], ["sitz=; Max-Age=0; Path=/", "__Host-h=; Max-Age=0; Path=/; Secure", "neu=1; Path=/"]);
  assert.ok(!("clear-site-data" in proxyAntwortKopf({ "clear-site-data": '"cookies"' }, ziel, "")));
});

test("UI-Server: Vorschau lässt Zeichensatz, Kompression und nachgeladene HTML-Schnipsel heil", async () => {
  const seiten = {
    "/latin1": [Buffer.from("<!doctype html><html><head></head><body>Müller</body></html>", "latin1"), { "content-type": "text/html; charset=iso-8859-1" }],
    "/gzip": [gzipSync("<!doctype html><html><head></head><body>gepackt</body></html>"), { "content-type": "text/html", "content-encoding": "gzip" }],
    "/teil": ["<tr><td>Zeile</td></tr>", { "content-type": "text/html" }],
  };
  const appSrv = http.createServer((req, res) => res.writeHead(200, seiten[req.url][1]).end(seiten[req.url][0]));
  await new Promise((r) => appSrv.listen(0, "127.0.0.1", r));
  const srv = uiServer();
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const port = srv.address().port, v = await vorschauVon(srv, appSrv);
  const holen = (pfad, dest) => new Promise((ok, nein) => http.request({ host: "127.0.0.1", port: v.port, path: pfad, headers: { cookie: v.cookie, "sec-fetch-dest": dest } }, (a) => {
    const teile = [];
    a.on("data", (d) => teile.push(d));
    a.on("end", () => ok({ inhalt: Buffer.concat(teile), kodierung: a.headers["content-encoding"] || "" }));
  }).on("error", nein).end());
  try {
    await fetch(`http://127.0.0.1:${port}/api/studio/ziel`, { method: "POST", headers: { "x-leifui-token": TOKEN, "content-type": "application/json" }, body: JSON.stringify({ url: `http://127.0.0.1:${appSrv.address().port}` }) });
    const latin = await holen("/latin1", "iframe");
    assert.ok(latin.inhalt.includes(Buffer.from("Müller", "latin1")), "latin1 bleibt erhalten");
    assert.ok(latin.inhalt.includes(`src="/studio-bridge.js"`));
    // Der Schlüssel steht nicht in der Seite der App (Fehlerdienste und Messwerkzeuge schicken Skriptadressen weiter).
    assert.ok(!latin.inhalt.includes(TOKEN));
    const gz = await holen("/gzip", "iframe");
    assert.equal(gz.kodierung, "");
    assert.match(gz.inhalt.toString(), /gepackt/);
    assert.match(gz.inhalt.toString(), /studio-bridge\.js/);
    assert.equal((await holen("/teil", "empty")).inhalt.toString(), "<tr><td>Zeile</td></tr>");
    // „identity“ heißt ungepackt: die Seite bekommt die Bridge wie jede andere.
    seiten["/identisch"] = ["<!doctype html><html><head></head><body>offen</body></html>", { "content-type": "text/html", "content-encoding": "identity" }];
    const identisch = await holen("/identisch", "iframe");
    assert.match(identisch.inhalt.toString(), /studio-bridge\.js/);
    assert.equal(identisch.kodierung, "");
    seiten["/absolut"] = [`<tr><td><a href="http://127.0.0.1:${appSrv.address().port}/weiter">w</a></td></tr>`, { "content-type": "text/html" }];
    assert.equal((await holen("/absolut", "empty")).inhalt.toString(), `<tr><td><a href="/weiter">w</a></td></tr>`);
    // Ein Schlüssel in Adresse oder Referer erreicht die App nie.
    seiten["/spur"] = ["x", { "content-type": "text/plain" }];
    let gesehen = "";
    appSrv.prependListener("request", (req) => { gesehen = `${req.url} ${req.headers.referer || ""}`; req.url = req.url.split("?")[0]; });
    await fetch(`${v.basis}/spur?t=${TOKEN}&x=1`, { headers: { cookie: v.cookie, referer: `${v.basis}/?t=${TOKEN}` } });
    assert.match(gesehen, /x=1/);
    assert.ok(!gesehen.includes(TOKEN), gesehen);
  } finally {
    srv.closeAllConnections();
    appSrv.closeAllConnections();
    await new Promise((r) => srv.close(r));
    await new Promise((r) => appSrv.close(r));
  }
});

test("UI-Server: eine App, die annimmt und nie antwortet, hält Zustand und Start nicht minutenlang auf", { timeout: 60000 }, async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "leifui-stumm-")), vorher = process.env.LEIFUI_PROJEKT;
  const offene = new Set();
  const stumm = net.createServer((s) => { offene.add(s); s.on("error", () => {}); });
  await new Promise((r) => stumm.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${stumm.address().port}`;
  await writeFile(path.join(tmp, "leifui.json"), JSON.stringify({ sitzung: { url, server: { befehl: ["node", "-e", "process.exit(1)"], bereit: url } } }));
  process.env.LEIFUI_PROJEKT = tmp;
  const srv = uiServer();
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const ruf = (pfad, method = "GET") => fetch(`http://127.0.0.1:${srv.address().port}${pfad}`, { method, headers: { "x-leifui-token": TOKEN }, signal: AbortSignal.timeout(25000) });
  try {
    assert.equal((await (await ruf("/api/studio/zustand")).json()).appBereit, false);
    const start = await ruf("/api/studio/app-starten", "POST");
    assert.equal(start.status, 502);
    assert.match((await start.json()).fehler, /antwortet nicht/);
  } finally {
    srv.appBeenden();
    srv.closeAllConnections();
    await new Promise((r) => srv.close(r));
    for (const s of offene) s.destroy();
    await new Promise((r) => stumm.close(r));
    if (vorher === undefined) delete process.env.LEIFUI_PROJEKT;
    else process.env.LEIFUI_PROJEKT = vorher;
    await rm(tmp, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
});

test("UI-Server: beendet auch den Server eines Start-Programms, das selbst schon fertig ist", { skip: process.platform !== "win32" && "abgekoppelte Server findet LeifUI nur unter Windows", timeout: 60000 }, async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "leifui-rest-")), vorher = process.env.LEIFUI_PROJEKT;
  const port = await new Promise((ok) => { const s = http.createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); }); });
  const url = `http://127.0.0.1:${port}`;
  await writeFile(path.join(tmp, "server.js"), `require("fs").writeFileSync("server.pid", String(process.pid)); require("http").createServer((q, r) => r.end("ok")).listen(${port}, "127.0.0.1");`);
  await writeFile(path.join(tmp, "start.js"), `require("child_process").spawn(process.execPath, ["server.js"], { stdio: "ignore", detached: true }).unref(); setTimeout(() => process.exit(0), 2500);`);
  await writeFile(path.join(tmp, "leifui.json"), JSON.stringify({ sitzung: { url, server: { befehl: ["node", "start.js"], bereit: url } } }));
  process.env.LEIFUI_PROJEKT = tmp;
  const srv = uiServer();
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const erreichbar = () => fetch(url).then(() => true, () => false);
  try {
    const start = await fetch(`http://127.0.0.1:${srv.address().port}/api/studio/app-starten`, { method: "POST", headers: { "x-leifui-token": TOKEN } });
    assert.equal(start.status, 200);
    await new Promise((r) => setTimeout(r, 4000)); // das Start-Programm ist jetzt fertig
    assert.ok(await erreichbar(), "der Server läuft noch");
    srv.appBeenden();
    for (let i = 0; i < 80 && await erreichbar(); i++) await new Promise((r) => setTimeout(r, 250));
    assert.equal(await erreichbar(), false, "der Server läuft nach dem Beenden weiter");
  } finally {
    await srv.appBeenden();
    srv.closeAllConnections();
    await new Promise((r) => srv.close(r));
    try { process.kill(Number(await readFile(path.join(tmp, "server.pid"), "utf8"))); } catch { /* schon weg */ }
    if (vorher === undefined) delete process.env.LEIFUI_PROJEKT;
    else process.env.LEIFUI_PROJEKT = vorher;
    await rm(tmp, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
});

test("UI-Server: nur der Schlüssel öffnet LeifUI, kein Cookie; das Cookie der Vorschau öffnet nur die Vorschau", async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "leifui-csrf-")), vorher = process.env.LEIFUI_PROJEKT;
  process.env.LEIFUI_PROJEKT = tmp; // ohne leifui.json: keine App geöffnet
  const srv = uiServer();
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const v = await vorschauVon(srv), port = srv.address().port;
  const ruf = (p, pfad, headers) => new Promise((ok) => http.request({ host: "127.0.0.1", port: p, path: pfad, headers }, (a) => { a.resume(); ok(a.statusCode); }).end());
  try {
    for (const pfad of ["/", "/atelier", "/api/studio/sichten", "/api/geraete"]) for (const seite of ["same-origin", "same-site", "none"])
      assert.equal(await ruf(port, pfad, { cookie: `${v.cookie}; leifui_t=${TOKEN}`, "sec-fetch-site": seite }), 403, `${pfad} ${seite}`);
    // Kein Cookie der Oberfläche enthält den Schlüssel: der Browser schickt Cookies auch an den Server der App.
    for (const pfad of ["/", "/atelier"]) {
      const r = await fetch(`http://127.0.0.1:${port}${pfad}?t=${TOKEN}`);
      assert.equal(r.status, 200);
      const cookies = r.headers.getSetCookie();
      assert.ok(cookies.length === 1 && cookies[0].startsWith(`${v.cookie}; HttpOnly; SameSite=Strict`) && !cookies[0].includes(TOKEN), cookies.join());
      await r.body.cancel();
    }
    // Die Vorschau: nur mit eigenem Cookie, nur für die eigene Seite, nur unter lokalem Namen.
    assert.equal(await ruf(v.port, "/studio-bridge.js", { cookie: v.cookie }), 200);
    assert.equal(await ruf(v.port, "/", { cookie: v.cookie }), 404, "ohne geöffnete App");
    for (const k of [{}, { "x-leifui-token": TOKEN }, { cookie: v.cookie, host: "boese.example" }, { cookie: v.cookie, origin: `http://127.0.0.1:${port}` }]) assert.equal(await ruf(v.port, "/studio-bridge.js", k), 403, JSON.stringify(k));
  } finally {
    srv.closeAllConnections();
    await new Promise((r) => srv.close(r));
    if (vorher === undefined) delete process.env.LEIFUI_PROJEKT;
    else process.env.LEIFUI_PROJEKT = vorher;
    await rm(tmp, { recursive: true, force: true });
  }
});

test("UI-Server: „App starten“ führt npm-Skripte aus und meldet fehlende Programme, statt abzustürzen", async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "leifui-start-"));
  const port = await new Promise((ok) => { const s = http.createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); }); });
  const url = `http://127.0.0.1:${port}`, vorher = process.env.LEIFUI_PROJEKT;
  await writeFile(path.join(tmp, "package.json"), JSON.stringify({ private: true, scripts: { dev: "node srv.js" } }));
  // „/“ leitet weiter: die App gilt trotzdem als gestartet.
  await writeFile(path.join(tmp, "srv.js"), `require("http").createServer((q, r) => r.writeHead(302, { location: "/login" }).end()).listen(${port}, "127.0.0.1");`);
  const konfig = (befehl) => writeFile(path.join(tmp, "leifui.json"), JSON.stringify({ sitzung: { url, server: { befehl, bereit: url } } }));
  process.env.LEIFUI_PROJEKT = tmp;
  const srv = uiServer();
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const starten = () => fetch(`http://127.0.0.1:${srv.address().port}/api/studio/app-starten`, { method: "POST", headers: { "x-leifui-token": TOKEN } });
  const erreichbar = () => fetch(url, { redirect: "manual" }).then(() => true, () => false);
  try {
    await konfig(["gibtesnicht-leifui"]);
    const fehlt = await starten();
    assert.equal(fehlt.status, 400);
    assert.match((await fehlt.json()).fehler, /nicht installiert/);
    await konfig(["npm", "run", "dev"]);
    // Doppelklick: nur ein Start, sonst bliebe ein Programm ohne Aufsicht zurück.
    const zwei = await Promise.all([starten(), starten()]);
    assert.deepEqual(zwei.map((r) => r.status).sort(), [200, 409]);
    assert.ok(await erreichbar());
    // Neustart ohne „bereit“-Adresse: erst ist das alte Programm weg, dann belegt das neue den Port.
    await writeFile(path.join(tmp, "leifui.json"), JSON.stringify({ sitzung: { url, server: { befehl: ["node", "srv.js"] } } }));
    assert.equal((await starten()).status, 200);
    assert.equal((await starten()).status, 200);
    await new Promise((r) => setTimeout(r, 2000));
    assert.ok(await erreichbar(), "nach dem Neustart läuft keine App mehr");
    // Die Oberfläche gibt ihren Zugangsschlüssel nicht als Referer an die Vorschau weiter.
    const start = await fetch(`http://127.0.0.1:${srv.address().port}/?t=${TOKEN}`);
    assert.equal(start.headers.get("referrer-policy"), "no-referrer");
    await start.body.cancel();
    srv.appBeenden();
    for (let i = 0; i < 40 && await erreichbar(); i++) await new Promise((r) => setTimeout(r, 250));
    assert.equal(await erreichbar(), false, "die App läuft nach dem Beenden weiter");
  } finally {
    srv.appBeenden();
    srv.closeAllConnections();
    await new Promise((r) => srv.close(r));
    if (vorher === undefined) delete process.env.LEIFUI_PROJEKT;
    else process.env.LEIFUI_PROJEKT = vorher;
    await rm(tmp, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
});

test("Studio-Regeln: Formen, Schriftpaare, kiBilderPruefen und studioKiAuftrag", () => {
  assert.equal(STUDIO_FORMEN.length, 12);
  assert.equal(STUDIO_SCHRIFT_PAARE.length, 8);
  const res = regelnAnwenden("", [
    { selektor: "#go", eigenschaft: "border-radius", wert: "999px" },
    { selektor: "{bad}", eigenschaft: "color", wert: "red" },
  ]);
  assert.equal(res.gesetzt, 1);
  assert.match(res.css, /border-radius: 999px/);

  const okBilder = kiBilderPruefen(["data:image/png;base64,AAAA", "data:image/jpeg;base64,BBBB", "data:image/webp;base64,CCCC", "data:image/png;base64,DDDD", "data:image/png;base64,EEEE"]);
  assert.equal(okBilder.length, 4);
  assert.throws(() => kiBilderPruefen(["https://evil.test/x.png"]), /Data-URI/);

  const a1 = studioKiAuftrag({ frage: "Button hervorheben", ziel: { art: "element", selektor: "#start", text: "Starten" }, bilderAnzahl: 1 });
  assert.match(a1.prompt, /Gewähltes Element: #start/);
  assert.match(a1.prompt, /1 Referenzbild/);

  const a2 = studioKiAuftrag({ frage: "Ruhiger machen", art: "varianten", anzahl: 10, ziel: { art: "bereich", b: 200, h: 120, selektoren: [".card", ".btn"] } });
  assert.match(a2.system, /10 deutlich verschiedene CSS-Varianten/);
  assert.match(a2.prompt, /\.card, \.btn/);
});
