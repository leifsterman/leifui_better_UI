// LeifUI Live-Tester: Absturz einer Seite beendet den Lauf sofort statt erst am Zeitlimit.
import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mitZeitlimit, sanftSchliessen, absturzWaechter } from "../src/testpersonen-absturz.mjs";
import { skip } from "./helfer/browser.mjs";

const nie = () => new Promise(() => {});
function falscherBrowser() {
  const browser = new EventEmitter();
  browser.newContext = async () => { const k = new EventEmitter(); k.pages = () => []; k.neueSeite = (url) => { const p = new EventEmitter(); p.url = () => url; k.emit("page", p); return p; }; return k; };
  return browser;
}

test("Zeitlimit: lehnt nach Ablauf ab, lässt schnelle Ergebnisse durch", async () => {
  assert.equal(await mitZeitlimit(Promise.resolve(7), 1000), 7);
  await assert.rejects(mitZeitlimit(nie(), 20, "zu langsam"), /zu langsam/);
  assert.equal(await mitZeitlimit(Promise.resolve(1), 0), 1, "0 = ohne Limit");
});

test("Sanft schließen: hängt nie und wirft nie", async () => {
  const t0 = Date.now();
  await sanftSchliessen(() => nie(), 30);
  await sanftSchliessen(() => { throw new Error("Target closed"); });
  assert.ok(Date.now() - t0 < 1000);
});

test("Wächter: Absturz einer Seite bricht hängende Aufträge sofort mit Meldung ab", async () => {
  const w = absturzWaechter();
  const browser = w.beobachten(falscherBrowser());
  const kontext = await browser.newContext();
  const seite = kontext.neueSeite("https://de.duolingo.com/");
  const auftrag = w.rennen(nie(), 60000, "Zeitlimit");
  const t0 = Date.now();
  setTimeout(() => seite.emit("crash"), 10);
  await assert.rejects(auftrag, /abgestürzt.*duolingo/);
  assert.ok(Date.now() - t0 < 1000, "nicht erst am Zeitlimit");
  assert.ok(w.kaputt);
  await assert.rejects(w.rennen(Promise.resolve(1), 1000), /abgestürzt/, "spätere Aufträge brechen ebenfalls ab");
});

test("Wächter: reguläres Schließen gilt nicht als Absturz, Browser-Ende ohne close schon", async () => {
  const w = absturzWaechter();
  const b = w.beobachten(falscherBrowser());
  assert.equal(await w.rennen(Promise.resolve("ok"), 1000), "ok");
  w.ende(); b.emit("disconnected");
  assert.equal(w.kaputt, false);
  const w2 = absturzWaechter();
  w2.beobachten(falscherBrowser()).emit("disconnected");
  assert.ok(w2.kaputt);
});

// Ende-zu-Ende ohne Netz: echter Tester, lokale Seite, Chromium-Absturz mitten im Lauf (hängende Aufrufe wie bei Duolingo).

const wurzel = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

test("Tester endet nach Seitenabsturz sofort mit Fehlermeldung statt zu hängen", { skip, timeout: 90000 }, async () => {
  const server = createServer((_, ant) => ant.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end('<!doctype html><html lang="de"><title>Probe</title><h1>Hallo</h1><p>Kurzer Text.</p><button>Los</button>'));
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const ausgabe = mkdtempSync(path.join(tmpdir(), "leifui-absturz-"));
  try {
    const t0 = Date.now();
    const { code, log } = await new Promise((ok) => {
      const p = spawn(process.execPath, [path.join(wurzel, "src", "testpersonen-browser-pruefung.mjs"), "--url", `http://127.0.0.1:${server.address().port}/`,
        "--persona", "sara-30", "--ohne-profil", "--ohne-empfehlungen", "--ohne-cache"], {
        env: { ...process.env, LEIFPLANNER_UI_AUSGABE: ausgabe, LEIFUI_OHNE_VORBILDER: "1",
          LEIFPLANNER_PLAYWRIGHT_MODULE: path.join(wurzel, "test", "helfer", "playwright-absturz.mjs"), LEIFUI_ABSTURZ_MS: "1500", LEIFUI_ABSTURZ_HAENGT: "1" },
        stdio: ["ignore", "pipe", "pipe"] });
      let log = ""; p.stdout.on("data", (d) => { log += d; }); p.stderr.on("data", (d) => { log += d; });
      const notbremse = setTimeout(() => p.kill("SIGKILL"), 75000);
      p.on("close", (code) => { clearTimeout(notbremse); ok({ code, log }); });
    });
    assert.equal(code, 1, log.slice(-800));
    assert.match(log, /abgestürzt \(Page crashed\).*Lauf abgebrochen/);
    assert.ok(Date.now() - t0 < 60000, `zu langsam: ${Date.now() - t0} ms`);
  } finally { server.close(); rmSync(ausgabe, { recursive: true, force: true }); }
});
