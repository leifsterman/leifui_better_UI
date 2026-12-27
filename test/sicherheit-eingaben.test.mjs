import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { cssBereinigen } from "../src/atelier-regeln.mjs";
import { browserStarten } from "../src/browser-start.mjs";
import { erkunden } from "../src/erkunder.mjs";
import { skip } from "./helfer/browser.mjs";

test("CSS-Bereinigung: zusammengesetzte Tags schließen das Style-Element nicht, Bereichsabfragen bleiben", () => {
  for (const css of ["a{}<@import x;/style><img src=x onerror=alert(1)>", "a{}<expression(/style>", "a{}<<b>/style>", "a{}<@charset x;script>"])
    assert.doesNotMatch(cssBereinigen(css), /<[/!a-z?]/i, css);
  assert.equal(cssBereinigen("@media (width<600px){a{color:red}}"), "@media (width<600px){a{color:red}}");
});

test("Gemini: Prompt mit Seitentext geht nur über die Standardeingabe, nie als Argument", async () => {
  let aufrufe = 0;
  for (const d of (await readdir("src")).filter((x) => x.endsWith(".mjs"))) {
    const t = await readFile(`src/${d}`, "utf8");
    for (const m of t.matchAll(/cliStarten\("gemini",.*/g)) {
      aufrufe++;
      assert.match(m[0], /stdinText/, d);
      // Im Umfeld des Aufrufs steht hinter -p nur ein fester Text, keine Variable.
      assert.doesNotMatch(t.slice(Math.max(0, m.index - 400), m.index + m[0].length), /"-p",\s*[^"\s]/, d);
    }
  }
  assert.ok(aufrufe >= 3, "Aufrufe gefunden");
});

test("Erkunder: klickt nichts an, dessen title, alt oder Label gefährlich ist", { skip, timeout: 60000 }, async () => {
  const { chromium } = await import("@playwright/test");
  const b = await browserStarten(chromium);
  try {
    const page = await b.newPage();
    await page.route("http://probe.test/**", (r) => r.fulfill({ contentType: "text/html; charset=utf-8", body: `<!doctype html><h1>Liste</h1>
      <button title="Alles löschen" onclick="document.title='GELÖSCHT'">Weiter</button>
      <button onclick="document.querySelector('h1').textContent='Hilfe';this.remove()">Hilfe</button>` }));
    await page.goto("http://probe.test/");
    const klicks = [];
    await page.exposeFunction("merken", (t) => { klicks.push(t); });
    await page.addInitScript(() => addEventListener("click", (e) => window.merken(e.target.textContent), true));
    await page.reload();
    await erkunden(page, { max: 4, tiefe: 2, wartenMs: 50 });
    assert.ok(klicks.includes("Hilfe"), "Harmloses wird erkundet");
    assert.ok(!klicks.includes("Weiter"), "Verstecktes Löschen bleibt unberührt");
  } finally { await b.close(); }
});
