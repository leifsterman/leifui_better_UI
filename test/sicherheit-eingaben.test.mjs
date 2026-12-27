import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { cssBereinigen } from "../src/atelier-regeln.mjs";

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
