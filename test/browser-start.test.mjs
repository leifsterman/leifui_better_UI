import test from "node:test";
import assert from "node:assert/strict";
import { browserStarten, browserStartenMitQuelle, startwege } from "../src/browser-start.mjs";

const wahl = { eigen: null, system: "win32" };
const namen = (o) => startwege({ ...wahl, ...o }).map((w) => w.name);
/** Falsches Playwright: startet nur, wenn `kann(optionen)` zutrifft. */
const falsch = (kann, aufrufe = []) => ({ launch: async (o) => { aufrufe.push(o); if (kann(o)) return { o }; throw new Error("browserType.launch: Executable doesn't exist at X\nmehr"); } });

test("Browserstart: Reihenfolge je Wahl, System-Chromium nur unter Linux", () => {
  assert.deepEqual(namen(), ["Chrome", "Playwright-Chromium", "Edge"]);
  assert.deepEqual(namen({ zuerst: "playwright" }), ["Playwright-Chromium", "Chrome", "Edge"]);
  assert.deepEqual(namen({ system: "linux", gibtEs: (p) => p === "/usr/bin/chromium" }).at(-1), "System-Chromium");
});

test("Browserstart: ohne Playwright-Chromium springt Chrome ein, Optionen bleiben erhalten", async () => {
  const { browser, quelle } = await browserStartenMitQuelle(falsch((o) => o.channel === "chrome"), { headless: false }, { ...wahl, zuerst: "playwright" });
  assert.equal(quelle, "Chrome");
  assert.deepEqual(browser.o, { headless: false, channel: "chrome" });
});

test("Browserstart: eigener Pfad gilt allein, kein stiller Wechsel auf einen anderen Browser", async () => {
  const aufrufe = [];
  await assert.rejects(browserStarten(falsch(() => false, aufrufe), {}, { ...wahl, eigen: "/falsch" }), /LEIFUI_BROWSER \(\/falsch\): nicht gefunden/);
  assert.deepEqual(aufrufe, [{ executablePath: "/falsch" }]);
});

test("Browserstart: ohne Browser nennt der Fehler jeden Versuch und die Lösung", async () => {
  await assert.rejects(browserStarten(falsch(() => false), {}, wahl), (e) => {
    for (const t of [/Chrome: nicht gefunden/, /Edge: nicht gefunden/, /npx playwright install chromium/]) assert.match(e.message, t);
    return true;
  });
});
