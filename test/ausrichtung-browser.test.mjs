import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { browserPfad, DATEN } from "../src/orte.mjs";
import { ausrichtungMessen, hilfslinienZeichnen } from "../src/ausrichtung-messen.mjs";
import { ausrichtungPruefen, linienWaehlen } from "../src/ausrichtung-regeln.mjs";
import { korrekturenProben } from "../src/ausrichtung.mjs";

async function chromiumOderNull() {
  try {
    const { chromium } = await import("@playwright/test");
    const eigen = browserPfad();
    if (eigen) return existsSync(eigen) ? { launch: (o = {}) => chromium.launch({ ...o, executablePath: eigen }) } : null;
    return existsSync(chromium.executablePath()) ? chromium : null;
  } catch { return null; }
}
const chromium = await chromiumOderNull();
const skip = !chromium && "kein Chromium für Playwright installiert";
const beispiel = (n) => readFile(path.join(DATEN, "beispiele", `ausrichtung-${n}.html`), "utf8");
async function mitSeite(html, f, viewport = { width: 390, height: 844 }) {
  const browser = await chromium.launch();
  try { const page = await browser.newPage({ viewport }); await page.setContent(html); return await f(page); } finally { await browser.close(); }
}

test("Ausrichtung im Browser: alle eingebauten Fehler gefunden, jede Korrektur wirkt, Seite bleibt unverändert", { skip, timeout: 60000 }, async () => {
  await mitSeite(await beispiel("fehler"), async (page) => {
    const vorher = await page.content();
    const e = ausrichtungPruefen(await page.evaluate(ausrichtungMessen));
    assert.equal(e.befunde.length, 9, e.befunde.map((b) => `${b.art} ${b.selektor}`).join("\n"));
    await korrekturenProben(page, e);
    assert.deepEqual(e.befunde.filter((b) => !b.geprueft).map((b) => b.selektor), []);
    assert.ok(await page.evaluate(hilfslinienZeichnen, { linien: linienWaehlen(e) }) > 0);
    await page.evaluate(hilfslinienZeichnen, {});
    assert.equal(await page.content(), vorher);
  });
});

test("Ausrichtung im Browser: saubere Seite bleibt ohne Befund (handy, desktop)", { skip, timeout: 60000 }, async () => {
  for (const v of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) await mitSeite(await beispiel("sauber"), async (page) => {
    const e = ausrichtungPruefen(await page.evaluate(ausrichtungMessen));
    assert.deepEqual(e.befunde.map((b) => `${b.art} ${b.selektor}`), []);
    assert.ok(e.inOrdnung.length > 20);
  }, v);
});

test("Studio im Browser: Hilfslinien, Ausrichten und Mitlernen", { skip, timeout: 90000 }, async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "leifui-linien-")), vorher = process.env.LEIFUI_PROJEKT;
  const html = await beispiel("fehler");
  const app = http.createServer((q, r) => { r.writeHead(200, { "content-type": "text/html; charset=utf-8" }); r.end(html); });
  let srv, browser;
  try {
    process.env.LEIFUI_PROJEKT = tmp;
    const { server, TOKEN } = await import("../src/ui.mjs");
    srv = server();
    for (const s of [app, srv]) await new Promise((ok) => s.listen(0, "127.0.0.1", ok));
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }), fehler = [];
    page.on("pageerror", (e) => fehler.push(e.message));
    await page.goto(`http://127.0.0.1:${srv.address().port}/?t=${TOKEN}`);
    await page.click('[data-view="studio"]');
    await page.fill("#studioUrl", `http://localhost:${app.address().port}/termine`);
    await page.click("#studioUrlLaden");
    await page.frameLocator("iframe.st-frame").locator("#pw").waitFor();
    await page.click("#studioLinien");
    await page.getByRole("button", { name: "Alle ausrichten" }).click({ timeout: 15000 });
    await page.getByText("Alles ausgerichtet").waitFor({ timeout: 45000 });
    assert.match(await page.inputValue("#stCssText"), /#pfeil > svg \{/);
    assert.equal(await page.frameLocator("iframe.st-frame").locator("#__leifui_linien__").count(), 1);
    await page.click("#studioLinien");
    await page.frameLocator("iframe.st-frame").locator("#__leifui_linien__").waitFor({ state: "detached" });
    const stand = JSON.parse(await readFile(path.join(tmp, ".leifui", "lernen", "ausrichtung.json"), "utf8"));
    assert.ok(Object.values(stand.stellen).every((s) => s.behoben));
    assert.ok(stand.regeln["symbol-mitte@eingabe"].dafuer >= 1);
    assert.deepEqual(fehler, []);
  } finally {
    await browser?.close();
    for (const s of [app, srv]) { s?.closeAllConnections?.(); s?.close(); }
    if (vorher === undefined) delete process.env.LEIFUI_PROJEKT; else process.env.LEIFUI_PROJEKT = vorher;
    await rm(tmp, { recursive: true, force: true });
  }
});
