import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium, skip } from "./helfer/browser.mjs";
import { ansichtenLesen, seiteAufnehmen } from "../src/aehnlichkeit.mjs";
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
    await writeFile(path.join(o, "app.html"), app("Start", { mehr: `<button id="a" onclick="document.querySelector('h1').textContent='Zwei'">Weiter</button><button id="b">Konto löschen</button>` }));
    const datei = path.join(o, "a.json"), plan = (klick) => writeFile(datei, JSON.stringify({ titel: "Probe </script><b>", datei: "app.html", ansichten: [{ name: "Start" }, { name: "Zwei", klick }] }));
    await plan(["taste:Escape", "#a"]);
    const { stdout } = await lauf(process.execPath, [CLI, "--ansichten", datei, "--ausgabe", o, "--json"]), e = JSON.parse(stdout);
    assert.ok(e.gruppen[0].gesamt > 90); const html = await readFile(e.bericht, "utf8"); assert.ok(html.includes("Übereinander")); assert.equal(html.match(/<\/script>/g).length, 1);
    await writeFile(path.join(o, "z.html"), "<h1>Ganz anders</h1>"); await writeFile(datei, JSON.stringify({ ansichten: [{ url: "app.html" }, { url: "z.html" }], datei: "app.html" }));
    await assert.rejects(lauf(process.execPath, [CLI, "--ansichten", datei, "--ausgabe", o, "--mindestens", "90"]), (x) => x.code === 1);
    await plan(["#b"]); await assert.rejects(lauf(process.execPath, [CLI, "--ansichten", datei, "--ausgabe", o]), (x) => x.code === 2 && /Sicherheit/.test(x.stderr));
  } finally { await rm(o, { recursive: true, force: true }); }
});
test("Ansichten-Datei und MCP-Auftrag weisen Ungültiges ab", () => {
  assert.throws(() => ansichtenLesen({ ansichten: [{}, {}] }), /url, datei oder sitzung/); assert.throws(() => ansichtenLesen({ url: "http://x", ansichten: [{}] }), /mindestens zwei/); assert.throws(() => ansichtenLesen({ sitzung: true, ansichten: [{ url: "javascript:1" }, {}] }), /http/);
  for (const p of [{ ansichten: "../a.json" }, { ansichten: "/etc/a.json" }, { ansichten: "a.txt" }, { urls: "http://a" }, { urls: "http://a,javascript:1" }, { paket: "a.b" }, {}]) assert.throws(() => auftragBauen("aehnlichkeit", p));
  assert.deepEqual(auftragBauen("aehnlichkeit", { sitzung: true, max: 99 }).argumente, ["--sitzung", "--max", "20", "--json"]);
});
test("Titel wird im Bericht maskiert", () => { assert.ok(!aehnlichkeitHtml({ titel: "<img onerror=1>", gruppen: [] }).includes("<img onerror")); });
