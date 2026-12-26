import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { gegenkontrast, gewichten, kontrastMd, kontrastPruefen, oklab } from "../src/kontrast-regeln.mjs";
import { skip } from "./helfer/browser.mjs";

const WEISS = [255, 255, 255], BLAU = [29, 78, 216], GRAU = [235, 235, 235];
const el = (o) => ({ selektor: `#${o.text}`, box: { x: 0, y: 0, w: 120, h: 44 }, umgebung: WEISS, farbe: GRAU, gefuellt: true, interaktiv: true, schrift: 16, staerke: 400, freiraum: 8, deckkraft: 1, drehung: 0, details: 0, ...o });
const arten = (e) => e.befunde.map((b) => b.art);

test("Kontrast: OKLab stimmt an den Enden, Wucht folgt dem Unterschied zur Umgebung", () => {
  assert.ok(Math.abs(oklab(WEISS).L - 1) < 0.001 && Math.abs(oklab([0, 0, 0]).L) < 0.001);
  const [a, b] = gewichten([el({ text: "leise" }), el({ text: "laut", farbe: BLAU })]);
  assert.deepEqual([a.text, b.text], ["laut", "leise"]);
  assert.ok(gewichten([el({ text: "x", farbe: BLAU, deckkraft: 0.4 })])[0].wucht < gewichten([el({ text: "x", farbe: BLAU })])[0].wucht);
  // Relativ: auf blauem Grund fällt derselbe blaue Knopf nicht mehr auf.
  assert.ok(gewichten([el({ text: "x", farbe: BLAU, umgebung: BLAU })])[0].wucht < 5);
});

test("Kontrast: klare Hauptaktion bleibt ohne Befund, gleich laute Nachbarn sollen leiser werden", () => {
  const ruhig = [el({ text: "Speichern", farbe: BLAU }), el({ text: "Zurück" }), el({ text: "Hilfe" })];
  const gut = kontrastPruefen({ elemente: ruhig });
  assert.deepEqual([gut.haupt.text, gut.haupt.vermutet, arten(gut)], ["Speichern", true, []]);
  const laut = kontrastPruefen({ elemente: [...ruhig, el({ text: "Rabatt", farbe: [220, 38, 38], interaktiv: false })] });
  assert.deepEqual(arten(laut), ["kontrast-konkurrenz"]);
  assert.match(laut.befunde[0].vorschlag, /Glätten: „.+“: entsättigen/);
});

test("Kontrast: --haupt gilt, schwache Hauptaktion bekommt Hervorheben und Gegenkontrast", () => {
  const e = kontrastPruefen({ haupt: "#a", elemente: [el({ text: "Weiter", haupt: true }), el({ text: "Teilen", farbe: BLAU }), el({ text: "Hilfe" })] });
  assert.equal(e.haupt.vermutet, false);
  assert.match(e.befunde[0].vorschlag, /Oder hervorheben: die Akzentfarbe nur hier.*neutral und hell: dunkler/);
  assert.match(gegenkontrast({ umgebung: BLAU }), /kühl.*heller und wärmer/);
});

test("Kontrast: alles gleich, Rauschen und fast gleiche Größen werden erkannt", () => {
  assert.deepEqual(arten(kontrastPruefen({ elemente: ["a", "b", "c"].map((text) => el({ text, gefuellt: false })) })), ["kontrast-flach"]);
  const e = kontrastPruefen({ elemente: [el({ text: "Los", farbe: BLAU }), el({ text: "Neu", interaktiv: false, box: { x: 0, y: 0, w: 40, h: 16 }, details: 3, schrift: 16.5 }), el({ text: "Text" })] });
  assert.deepEqual(arten(e).sort(), ["kontrast-rauschen", "kontrast-unentschlossen"]);
  assert.deepEqual(arten(kontrastPruefen({ elemente: [el({ text: "Los", farbe: BLAU }), el({ text: "Klein", schrift: 13 }), el({ text: "Klein2", schrift: 13 })] })), [], "deutlicher Unterschied ist gewollt");
  assert.deepEqual(arten(kontrastPruefen({ elemente: [] })), ["kontrast-wenig-sichtbar"], "leer gilt nie als gut");
});

test("Kontrast: Bericht nennt den Modellcharakter, Seitentext bleibt Text", () => {
  const t = kontrastMd(kontrastPruefen({ elemente: [el({ text: "<img src=x> [a](b)", farbe: BLAU })] }));
  assert.match(t, /Modellwert/);
  assert.doesNotMatch(t, /(?<!\\)<img/);
});

test("Kontrast im Browser: misst Farben, Bewegung und Konkurrenz, schreibt Bericht und Bild", { skip, timeout: 60000 }, async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "leifui-kontrast-"));
  try {
    const datei = path.join(tmp, "a.html"), aus = path.join(tmp, "aus");
    await writeFile(datei, `<!doctype html><meta name="viewport" content="width=device-width"><style>@keyframes p{50%{opacity:.5}}body{margin:16px;background:#fff;font:16px system-ui}button{height:48px;width:160px;border:0;margin:8px;background:#eee}
      #los{background:oklch(.45 .2 264);color:#fff}#werbung{background:#dc2626;color:#fff;width:200px;height:60px;animation:p 1s infinite}</style>
      <h1>Liste</h1><button id="los">Speichern</button><button>Zurück</button><div id="werbung">Rabatt</div><script>const l=document.body.children;for(const e of l)e.style.display="none";setTimeout(()=>{for(const e of l)e.style.display=""},2000)</script>`);
    const lauf = (...a) => new Promise((ok) => execFile(process.execPath, [path.resolve("src", "cli.mjs"), "kontrast", "--url", pathToFileURL(datei).href, "--ausgabe", aus, "--json", ...a], { cwd: tmp, timeout: 50000 }, (e, stdout, stderr) => ok({ code: e ? e.code : 0, stdout, stderr })));
    const r = await lauf("--haupt", "#los");
    assert.equal(r.code, 0, r.stderr);
    const e = JSON.parse(r.stdout), werbung = e.rangliste.find((x) => x.selektor === "#werbung");
    assert.equal(e.haupt.selektor, "#los");
    assert.equal(werbung.achsen.bewegung, 1);
    assert.ok(e.rangliste.find((x) => x.selektor === "#los").achsen.farbe > 0.6, "oklch-Farbe gelesen");
    assert.ok(arten(e).includes("kontrast-konkurrenz"));
    assert.match(await readFile(path.join(aus, "kontrast-handy.md"), "utf8"), /Rangliste/);
    assert.ok((await stat(path.join(aus, "kontrast-handy.png"))).size > 1000);
    assert.match((await lauf("--haupt", "#fehlt")).stderr, /trifft kein Element/);
  } finally { await rm(tmp, { recursive: true, force: true, maxRetries: 5 }); }
});
