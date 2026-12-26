import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium, skip } from "./helfer/browser.mjs";
import http from "node:http";
import { BESCHRIFTUNGEN, ansichtenLesen, seiteAufnehmen, sitzungAnhaengen, sitzungPruefen } from "../src/aehnlichkeit.mjs";
import { seitenVergleichen } from "../src/aehnlichkeit-regeln.mjs";
import { auftragBauen } from "../src/auftrag-regeln.mjs";
import { aehnlichkeitHtml } from "../src/aehnlichkeit-bericht.mjs";

const lauf = promisify(execFile), CLI = path.resolve("src/aehnlichkeit.mjs");
const app = (titel, { kopf = 0, knopf = "", mehr = "" } = {}) => `<!doctype html><html lang="de"><meta charset="utf-8"><title>${titel}</title><style>body{margin:0;font:16px sans-serif}header{position:fixed;top:${kopf}px;left:0;right:0;height:56px;display:flex;align-items:center;gap:12px;padding:0 16px;box-sizing:border-box}h1{font-size:20px;margin:0}button{height:44px;min-width:44px;border:1px solid #333;border-radius:12px;background:#fff}main{padding:72px 16px}p{height:60px;margin:0 0 8px;background:#eee}.neu{position:fixed;right:16px;bottom:16px;${knopf}}.toast{position:fixed;bottom:90px;left:20px;background:#000;color:#fff}</style><header><button aria-label="Zurück">‹</button><h1>${titel}</h1></header><main><p>Zeile eins</p><p>Zeile zwei</p>${mehr}</main><button class="neu" aria-label="Neu">+</button></html>`;

async function messen(...seiten) {
  const b = await chromium.launch(); try { const p = await b.newPage({ viewport: { width: 390, height: 700 } }), aus = [];
    for (const [i, h] of seiten.entries()) { await p.setContent(h); aus.push({ name: `S${i + 1}`, tiefe: 1, ...(await seiteAufnehmen(p)) }); } return aus; } finally { await b.close(); }
}

test("gleicher Aufbau bleibt über 95, Versatz und fremder Knopf werden gemeldet", { skip }, async () => {
  assert.ok(seitenVergleichen(await messen(app("Eins"), app("Zwei"), app("Drei lang"), app("Vier"))).gesamt >= 95);
  const e = seitenVergleichen(await messen(app("Eins"), app("Zwei"), app("Drei", { kopf: 6 }), app("Vier", { knopf: "border-radius:0;background:#06f;color:#fff" })));
  assert.ok(e.befunde.some((b) => b.art === "zittert" && /S3 6 px tiefer/.test(b.text)), JSON.stringify(e.befunde)); assert.ok(e.befunde.some((b) => b.art === "form" && /Neu.*S4/.test(b.text)), JSON.stringify(e.befunde));
});
test("kurze Meldung, Verdecktes und Unsichtbares zählen nicht mit", { skip }, async () => {
  const [a, b] = await messen(app("Eins"), app("Eins", { mehr: '<div class="toast" role="status">Gespeichert</div><p style="opacity:0">weg</p><div style="position:fixed;right:16px;bottom:16px;width:30px;height:30px;z-index:-1">hinten</div>' }));
  assert.deepEqual(b.elemente.map((e) => e.name), a.elemente.map((e) => e.name));
});
test("Befehl: Ansichten per Klick, Bericht, Grenze und Sicherheitsstopp", { skip }, async () => {
  const o = await mkdtemp(path.join(tmpdir(), "leifui-aehnl-"));
  try {
    await writeFile(path.join(o, "app.html"), app("Start", { mehr: `<button id="a" onclick="document.querySelector('h1').textContent='Zwei'">Weiter</button><button id="b">Konto löschen</button><button id="c" aria-label="Löschen"><svg id="s" width="20" height="20"></svg></button><button id="d"><svg width="20" height="20"></svg></button>` }));
    const datei = path.join(o, "a.json"), plan = (klick) => writeFile(datei, JSON.stringify({ titel: "Probe </script><b>", datei: "app.html", ansichten: [{ name: "Start" }, { name: "Zwei", klick }] }));
    await plan(["taste:Escape", "#a"]);
    const { stdout } = await lauf(process.execPath, [CLI, "--ansichten", datei, "--ausgabe", o, "--json"]), e = JSON.parse(stdout);
    assert.ok(e.gruppen[0].gesamt > 90); const html = await readFile(e.bericht, "utf8"); assert.ok(html.includes("Übereinander")); assert.equal(html.match(/<\/script>/g).length, 1);
    await writeFile(path.join(o, "z.html"), "<h1>Ganz anders</h1>"); await writeFile(datei, JSON.stringify({ ansichten: [{ url: "app.html" }, { url: "z.html" }], datei: "app.html" }));
    await assert.rejects(lauf(process.execPath, [CLI, "--ansichten", datei, "--ausgabe", o, "--mindestens", "90"]), (x) => x.code === 1);
    await plan(["#b"]); await assert.rejects(lauf(process.execPath, [CLI, "--ansichten", datei, "--ausgabe", o]), (x) => x.code === 2 && /Sicherheit/.test(x.stderr));
    // Symbolknopf mit gefährlichem Namen, Klick auf sein Symbol, Knopf ohne Namen
    await Promise.all(["#c", "#s", "#d"].map(async (css, i) => { const f = path.join(o, `k${i}.json`); await writeFile(f, JSON.stringify({ datei: "app.html", ansichten: [{ name: "Start" }, { name: "Zwei", klick: [css] }] }));
      await assert.rejects(lauf(process.execPath, [CLI, "--ansichten", f, "--ausgabe", path.join(o, String(i))]), (x) => x.code === 2 && /aus Sicherheit nicht/.test(x.stderr), css); }));
  } finally { await rm(o, { recursive: true, force: true }); }
});
test("Ansichten-Datei und MCP-Auftrag weisen Ungültiges ab", () => {
  assert.throws(() => ansichtenLesen({ ansichten: [{}, {}] }), /url, datei oder sitzung/); assert.throws(() => ansichtenLesen({ url: "http://x", ansichten: [{}] }), /mindestens zwei/); assert.throws(() => ansichtenLesen({ sitzung: true, ansichten: [{ url: "javascript:1" }, {}] }), /http/);
  for (const p of [{ ansichten: "../a.json" }, { ansichten: "/etc/a.json" }, { ansichten: "a.txt" }, { urls: "http://a" }, { urls: "http://a,javascript:1" }, { paket: "a.b" }, {}]) assert.throws(() => auftragBauen("aehnlichkeit", p));
  assert.deepEqual(auftragBauen("aehnlichkeit", { sitzung: true, max: 99 }).argumente, ["--sitzung", "--max", "20", "--json"]);
});
test("Beschriftung kommt aus allen Quellen", { skip }, async () => {
  const b = await chromium.launch(); try { const p = await b.newPage();
    await p.setContent('<span id="l">Konto löschen</span>' + ['<button aria-label="OK">Löschen</button>', '<button aria-labelledby="l">x</button>', '<button title="Löschen">x</button>', '<input type="submit" value="Löschen">', '<button><img alt="Löschen"></button>', '<button><svg><title>Löschen</title></svg></button>', '<a href="#" aria-label="Löschen"><i>x</i></a>'].map((h, i) => `<div id="f${i}">${h}</div>`).join(""));
    for (let i = 0; i < 7; i++) assert.ok((await p.locator(`#f${i} > *`).evaluate(BESCHRIFTUNGEN)).some((t) => /löschen/i.test(t)), `Fall ${i}`);
    assert.ok((await p.locator("#f6 i").evaluate(BESCHRIFTUNGEN)).includes("Löschen"));
  } finally { await b.close(); }
});
test("Sitzungswerte bleiben auf der Sitzungsadresse, auch nach Weiterleitung", { skip }, async () => {
  const starten = (f) => new Promise((r) => { const s = http.createServer(f).listen(0, "127.0.0.1", () => r(s)); }), seite = (q, a) => { a.setHeader("content-type", "text/html"); a.end("<h1>Seite</h1>"); };
  const fremd = await starten(seite), ziel = `http://127.0.0.1:${fremd.address().port}/`, eigen = await starten((q, a) => { if (q.url === "/weg") { a.writeHead(302, { location: ziel }); a.end(); } else seite(q, a); }), url = `http://127.0.0.1:${eigen.address().port}/`;
  const b = await chromium.launch(); try { const p = await b.newPage(), lesen = () => p.evaluate(() => [localStorage.getItem("probe"), window.gestartet ?? null]);
    await sitzungAnhaengen(p, { url, init: "window.gestartet = 1;", speicher: { probe: "wert" } });
    await p.goto(url); assert.deepEqual(await lesen(), ["wert", 1]);
    await p.goto(ziel); assert.deepEqual(await lesen(), [null, null]);
    await p.goto(`${url}weg`); assert.equal(p.url(), ziel); assert.deepEqual(await lesen(), [null, null]);
  } finally { await b.close(); fremd.close(); eigen.close(); }
  const g = (u) => ({ sitzung: true, ansichten: [{ name: "A", url: null }, { name: "B", url: u }] });
  sitzungPruefen(g(`${url}x`), url); assert.throws(() => sitzungPruefen(g(ziel), url), /nur Seiten von/); assert.throws(() => sitzungPruefen(g("file:///a.html"), url), /nur Seiten von/); sitzungPruefen({ ...g(ziel), sitzung: false }, url);
});
test("Tasten, die etwas auslösen könnten, sind gesperrt", () => {
  const mit = (t) => () => ansichtenLesen({ url: "http://x", ansichten: [{}, { klick: [t] }] });
  for (const t of ["taste:Enter", "taste:Space", "taste:Delete"]) assert.throws(mit(t), /nicht erlaubt/); assert.doesNotThrow(mit("taste:Escape"));
});
test("Titel wird im Bericht maskiert", () => { assert.ok(!aehnlichkeitHtml({ titel: "<img onerror=1>", gruppen: [] }).includes("<img onerror")); });
