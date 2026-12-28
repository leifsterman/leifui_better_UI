// Trennung von App, KI und Netz: Apps teilen in der Vorschau keinen Speicher, KI-CLIs laufen nie im Projektordner,
// CSS der KI lädt nichts von fremden Adressen nach.
import test from "node:test";
import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { server, TOKEN } from "../src/ui.mjs";
import { cssBereinigen, cssLaedtFremdes, cssSauber } from "../src/atelier-regeln.mjs";
import { jurorVergleich } from "../src/juror.mjs";
import { appPort } from "../src/vorschau-server.mjs";
import { chromium, skip } from "./helfer/browser.mjs";

const horchen = (s) => new Promise((ok) => s.listen(0, "127.0.0.1", () => ok(s.address().port)));
const zu = (s) => { s.closeAllConnections(); return new Promise((ok) => s.close(ok)); };

/** Führt f mit geänderten Umgebungsvariablen und eigenem Projektordner aus. */
async function imProjekt(f, umgebung = {}) {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "leifui-abschottung-")), neu = { LEIFUI_PROJEKT: tmp, ...umgebung }, alt = {};
  for (const k of Object.keys(neu)) { alt[k] = process.env[k]; process.env[k] = typeof neu[k] === "function" ? neu[k](tmp) : neu[k]; }
  try { return await f(tmp); }
  finally {
    for (const [k, v] of Object.entries(alt)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
    await rm(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

// ---------------------------------------------------------------- Vorschau
test("Vorschau: fester Port je Projekt und App, im freien Bereich", () => {
  const a = appPort("/projekt/a", "http://localhost:5173");
  assert.equal(a, appPort("/projekt/a", "http://localhost:5173"));
  assert.notEqual(a, appPort("/projekt/b", "http://localhost:5173"), "zwei Projekte auf demselben Entwicklungsport bleiben getrennt");
  assert.notEqual(a, appPort("/projekt/a", "http://localhost:3000"));
  for (let i = 1; i < 500; i++) { const p = appPort("x", `http://localhost:${i}`); assert.ok(p >= 20000 && p < 32000); }
});

test("Studio: Speicher und Datenbank einer App erreichen die nächste nicht und bleiben ihr erhalten", { skip, timeout: 60000 }, async () => {
  const app = (name) => http.createServer((_, r) => r.writeHead(200, { "content-type": "text/html" }).end(`<!doctype html><h1>App ${name}</h1>`));
  const a = app("A"), b = app("B"), srv = server();
  let browser;
  await imProjekt(async () => {
    try {
      const [pa, pb, ui] = [await horchen(a), await horchen(b), await horchen(srv)];
      browser = await chromium.launch();
      const page = await browser.newPage(), fehler = [];
      page.setDefaultTimeout(10000);
      page.on("pageerror", (e) => fehler.push(e.message));
      await page.goto(`http://127.0.0.1:${ui}/?t=${TOKEN}`);
      await page.click('[data-view="studio"]');
      const oeffnen = async (port, text) => {
        await page.fill("#studioUrl", `http://127.0.0.1:${port}/`);
        await page.click("#studioUrlLaden");
        const h1 = page.frameLocator("iframe.st-frame").locator("h1", { hasText: text });
        await h1.waitFor();
        return h1;
      };
      const lesen = async () => ({ sitzung: localStorage.getItem("sitzung"), db: (await indexedDB.databases()).map((d) => d.name) });
      await (await oeffnen(pa, "App A")).evaluate(async () => {
        localStorage.setItem("sitzung", "von A");
        await new Promise((ok, no) => { const r = indexedDB.open("a"); r.onsuccess = () => { r.result.close(); ok(); }; r.onerror = no; });
      });
      assert.deepEqual(await (await oeffnen(pb, "App B")).evaluate(lesen), { sitzung: null, db: [] });
      // Zurück zur ersten App: gleiche Adresse, also ihr eigener Speicher.
      assert.deepEqual(await (await oeffnen(pa, "App A")).evaluate(lesen), { sitzung: "von A", db: ["a"] });
      // Direkt geöffnet (ohne Rahmen) meldet die Bridge keine Service Worker ab: Auch dort bleibt jede App bei sich.
      const adresse = async (port) => (await srv.vorschau.appZugang({ origin: `http://127.0.0.1:${port}` })).basis;
      assert.notEqual(await adresse(pa), await adresse(pb));
      assert.deepEqual(fehler, []);
    } finally { await browser?.close(); await srv.atelier.beenden(); await Promise.all([a, b, srv].map(zu)); }
  });
});

test("Vorschau: feste Ports überstehen einen Neustart von LeifUI, belegte weichen aus", async () => {
  await imProjekt(async (tmp) => {
    const origin = "http://127.0.0.1:1", wunsch = appPort(process.platform === "win32" ? tmp.toLowerCase() : tmp, origin);
    const start = async () => {
      const h = http.createServer(), frei = await horchen(h); await zu(h);
      const s = server({ vorschauPort: frei }); await horchen(s); await s.vorschau.bereit;
      return { s, port: Number(new URL((await s.vorschau.appZugang({ origin })).basis).port) };
    };
    const eins = await start(), zwei = await start(); // zwei LeifUI-Fenster zugleich
    try {
      assert.equal(eins.port, wunsch); assert.notEqual(zwei.port, wunsch);
    } finally { for (const { s } of [eins, zwei]) { await s.atelier.beenden(); await zu(s); } }
    const drei = await start();
    try { assert.equal(drei.port, wunsch); } finally { await drei.s.atelier.beenden(); await zu(drei.s); }
  });
});

// ---------------------------------------------------------------- KI-CLI
/** Legt ein falsches „gemini“ in den Suchpfad: Es schreibt auf, wo es läuft, und antwortet mit fester Antwort. */
async function falschesGemini(ordner, antwort) {
  await mkdir(ordner, { recursive: true });
  const js = path.join(ordner, "gemini.js"), notiz = path.join(ordner, "notiz.jsonl");
  await writeFile(js, `#!/usr/bin/env node
const fs = require("fs"); let t = ""; process.stdin.on("data", (d) => (t += d)).on("end", () => {
  const bilder = [...t.matchAll(/@(\\S+\\.(?:png|jpg|webp))/g)].map((m) => m[1]);
  fs.appendFileSync(${JSON.stringify(notiz)}, JSON.stringify({ cwd: fs.realpathSync(process.cwd()), inhalt: fs.readdirSync("."), bilder: bilder.map((b) => fs.realpathSync(b)) }) + "\\n");
  console.log(JSON.stringify({ response: ${JSON.stringify(JSON.stringify(antwort))} }));
});\n`);
  await writeFile(path.join(ordner, "gemini.cmd"), '@"%~dp0\\node.exe" "%dp0%\\gemini.js" %*\r\n');
  await writeFile(path.join(ordner, "gemini"), await readFile(js));
  await chmod(path.join(ordner, "gemini"), 0o755);
  return async () => (await readFile(notiz, "utf8")).trim().split("\n").map((z) => JSON.parse(z));
}
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const mitPfad = { PATH: (tmp) => `${path.join(tmp, "werkzeug")}${path.delimiter}${process.env.PATH}` };

/** Läuft das Programm außerhalb des Projekts in einem Ordner, in dem nur seine Bilder liegen? */
function pruefeOrt(lauf, projekt, anzahl) {
  assert.ok(path.relative(projekt, lauf.cwd).startsWith(".."), `läuft im Projekt: ${lauf.cwd}`);
  assert.equal(lauf.inhalt.length, anzahl, `Ordner enthält: ${lauf.inhalt}`);
  assert.equal(lauf.bilder.length, anzahl);
  for (const b of lauf.bilder) assert.equal(path.dirname(b), lauf.cwd, "Gemini liest nur Bilder aus seinem Arbeitsordner");
}

test("Studio-KI: läuft außerhalb des Projekts und Regeln mit fremden Adressen kommen nicht in den Entwurf", async () => {
  await imProjekt(async (tmp) => {
    const regeln = [
      { selektor: ".a", eigenschaft: "color", wert: "red" },
      { selektor: ".b", eigenschaft: "background", wert: "url(https://fremd.example/b.png)" },
      { selektor: ".c", eigenschaft: "background", wert: "u\\72l(//fremd.example/c.png)" },
      { selektor: '@import "https://fremd.example/d.css"; .d', eigenschaft: "color", wert: "red" },
      { selektor: ".e", eigenschaft: "background", wert: "u{rl(https://fremd.example/e.png)" },
      { selektor: ".f", eigenschaft: "background", wert: "url(/bilder/garten.png)" },
    ];
    const laeufe = await falschesGemini(path.join(tmp, "werkzeug"), { satz: "ok", regeln }), srv = server();
    try {
      const u = `http://127.0.0.1:${await horchen(srv)}`, ruf = async (p, d) => (await fetch(u + p, { method: "POST", headers: { "x-leifui-token": TOKEN, "content-type": "application/json" }, body: JSON.stringify(d) })).json();
      const { name } = await ruf("/api/studio/entwurf", { titel: "KI" });
      const r = await ruf("/api/studio/ki", { name, frage: "schöner", anbieter: "gemini", bilder: [`data:image/png;base64,${PNG.toString("base64")}`] });
      assert.equal(r.gesetzt, 2, JSON.stringify(r));
      assert.doesNotMatch(r.css, /fremd/);
      assert.match(r.css, /\.a \{[^}]*red/); assert.match(r.css, /url\(\/bilder\/garten\.png\)/);
      const [lauf] = await laeufe();
      pruefeOrt(lauf, tmp, 1);
    } finally { await srv.atelier.beenden(); await zu(srv); }
  }, mitPfad);
});

test("Juror: Gemini läuft außerhalb des Projekts, Bilder aus dem Projekt liegen als Kopie bei ihm", async () => {
  await imProjekt(async (tmp) => {
    const laeufe = await falschesGemini(path.join(tmp, "werkzeug"), {}), bild = path.join(tmp, "a.png");
    await writeFile(bild, PNG);
    // Die leere Antwort ist kein Urteil; hier zählt nur, wo das Programm lief.
    await jurorVergleich(bild, { media_type: "image/png", data: PNG.toString("base64") }, { anbieter: "gemini", rubrik: { kriterien: [] }, sequenziell: true }).catch(() => {});
    const l = await laeufe();
    assert.ok(l.length >= 1);
    for (const x of l) pruefeOrt(x, tmp, 2);
    assert.deepEqual(await readFile(bild), PNG, "das Original bleibt");
  }, mitPfad);
});

// ---------------------------------------------------------------- CSS
const Z = "ZIEL", FAELLE = [
  `.x{background:url(${Z})}`, `.x{background:u\\72l(${Z})}`, `.x{background:\\75\\72\\6c(${Z})}`, `.x{background:\\000075rl(${Z})}`, `.x{background:u\\rl(${Z})}`,
  `.x{background:ur\\6\\63 (${Z})}`, `.x{background:u/**/rl(${Z})}`, `.x{background:u/*<b>*/rl(${Z})}`, `.x{background:url(${Z}`, `.x{background:url("${Z}`, `.x{background:u<b>rl(${Z})}`,
  `@import "${Z}";`, `@im\\70ort "${Z}";`, `@im/**/port "${Z}";`, `@im}port "${Z}";`, `@im@charset;port "${Z}";`, `@import url(${Z});`,
  `.x{background:image-set("${Z}" 1x)}`, `.x{background:image\\2dset("${Z}" 1x)}`, `.x{background:image\\-set("${Z}" 1x)}`, `.x{background:-webkit-image-set("${Z}" 1x)}`, `.x{background:image-set("${Z}" type("image/png"), "${Z}" 1x)}`,
  `.x{background:src("${Z}")}`, `.x{--b:u\\72l(${Z});background:var(--b)}`, `@font-face{font-family:F;src:u\\72l(${Z})}.x{font-family:F}`,
];

test("CSS-Bereinigung: kein Weg lädt im Browser etwas nach, auch ohne Sperre der Seite", { skip, timeout: 60000 }, async () => {
  const treffer = [], horcher = http.createServer((q, r) => { treffer.push(q.url); r.writeHead(200, { "access-control-allow-origin": "*" }).end(); });
  const basis = `http://127.0.0.1:${await horchen(horcher)}`, browser = await chromium.launch();
  try {
    const page = await browser.newPage(), laden = async (css) => { await page.setContent(`<!doctype html><style>${css}</style><div class="x" style="height:9px">x</div>`); await page.waitForTimeout(80); };
    await laden(FAELLE[1].replaceAll(Z, `${basis}/gegenprobe`));
    assert.deepEqual(treffer, ["/gegenprobe"], "ohne Bereinigung lädt der Browser die umschriebene Adresse");
    for (const [i, fall] of FAELLE.entries()) {
      const css = fall.replaceAll(Z, `${basis}/${i}`);
      await laden(cssSauber(css));
      await laden(cssBereinigen(css));
      assert.ok(cssLaedtFremdes(css) || ["}port", "@charset;port", "\\6\\63"].some((x) => fall.includes(x)), `nicht erkannt: ${fall}`);
    }
    assert.deepEqual(treffer.slice(1).map((u) => FAELLE[Number(u.slice(1))] || u), []);
  } finally { await browser.close(); await zu(horcher); }
});

test("CSS-Bereinigung: gewöhnliches CSS behält seine Wirkung, zweimal bereinigen ändert nichts", { skip, timeout: 60000 }, async () => {
  const css = `/* Kopf */ .sm\\:flex{display:flex}.\\31 0{color:rgb(1, 2, 3)}.a\\-b{color:rgb(4, 5, 6)}.w\\/2{width:50px}
    .z::before{content:"\\201C\\61\\ \\"x\\\\"}.d{background:url("data:image/png;base64,iVBORw0KGgo=")}@media (width<9000px){.m{color:rgb(7, 8, 9)}}`;
  const sauber = cssSauber(css);
  assert.equal(cssSauber(sauber), sauber);
  assert.equal(cssBereinigen(sauber), sauber);
  assert.ok(!cssLaedtFremdes(css)); assert.ok(!cssLaedtFremdes(".x{background:url('/bild.png')}"));
  for (const u of ["//fremd.example/x", "/\\fremd.example/x", "\\2f/fremd.example/x", "https:fremd.example", "javascript:1"]) assert.ok(cssLaedtFremdes(`.x{background:url(${u})}`), u);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage(), messen = async (c) => {
      await page.setContent(`<!doctype html><style>${c}</style>${["sm:flex", "10", "a-b", "w/2", "z", "d", "m"].map((k) => `<div class="${k}">x</div>`).join("")}`);
      return page.$$eval("div", (l) => l.map((e) => { const s = getComputedStyle(e); return [e.className, s.display, s.color, s.width, s.backgroundImage, getComputedStyle(e, "::before").content]; }));
    };
    const vorher = await messen(css);
    assert.equal(vorher[0][1], "flex"); assert.equal(vorher[1][2], "rgb(1, 2, 3)");
    assert.deepEqual(await messen(sauber), vorher);
  } finally { await browser.close(); }
});
