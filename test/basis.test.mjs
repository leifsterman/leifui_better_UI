import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { IMPECCABLE, basisMd, impeccableArgumente, impeccableLesen, ladeArgumente, nennung, ortLesen, zusammenfuehren } from "../src/basis-regeln.mjs";

const fund = (o = {}) => ({ antipattern: "side-tab", name: "Side-tab", severity: "warning", file: "/p/a.css", line: 3, snippet: "x", ...o });

test("Basis: startet das offizielle Paket und lehnt Ziele ab, die Optionen wären", () => {
  assert.deepEqual(impeccableArgumente(["a.html"]), ["detect", "--json", "a.html"]);
  assert.deepEqual(ladeArgumente("/x/ort.mjs"), ["--yes", "--package=impeccable@4", "--", "node", "/x/ort.mjs"]);
  assert.equal(ortLesen('npm notice\n{"impeccable":"/p/cli.js"}\n'), "/p/cli.js");
  assert.equal(ortLesen("npm notice"), null);
  assert.throws(() => impeccableArgumente(["--cdp"]), /Ungültiges Ziel/);
});

test("Basis: Exit 0 und 2 sind vollständig, Exit 1 nie ein sauberes Ergebnis", () => {
  assert.equal(impeccableLesen({ code: 0, aus: "[]" }).vollstaendig, true);
  assert.equal(impeccableLesen({ code: 2, aus: JSON.stringify([fund()]) }).funde[0].art, "side-tab");
  assert.deepEqual([impeccableLesen({ code: 1, aus: "[]", fehler: "weg" })].map((r) => [r.ok, r.vollstaendig, r.grund]), [[false, false, "weg"]]);
  assert.equal(impeccableLesen({ code: 1, aus: JSON.stringify([fund()]) }).ok, true);
  assert.equal(impeccableLesen({ code: 1, aus: "kaputt" }).ok, false);
  assert.doesNotMatch(impeccableLesen({ code: 1, aus: "", fehler: "http://x/?token=geheim1" }).grund, /geheim1/);
});

test("Basis: fasst gleiche Regeln zusammen, Hinweise zuletzt, LeifUI-Messung hat Vorrang", () => {
  const { funde } = impeccableLesen({ code: 2, aus: JSON.stringify([fund({ antipattern: "bounce-easing", advisory: true }), fund({ antipattern: "bounce-easing", advisory: true }), fund({ antipattern: "low-contrast" })]) });
  const g = zusammenfuehren(funde, [{ art: "kontrast" }]);
  assert.deepEqual(g.map((x) => [x.art, x.anzahl, x.leifui]), [["low-contrast", 1, "kontrast"], ["bounce-easing", 2, null]]);
});

test("Basis: jeder Bericht nennt Urheber, Lizenz und Bezugsquelle, Seitentext bleibt Text", () => {
  const { funde, ...basis } = impeccableLesen({ code: 2, aus: JSON.stringify([fund({ snippet: "<img src=x> [a](b)" })]) });
  const txt = basisMd({ basis, gruppen: zusammenfuehren(funde), leifui: { status: "aus", befunde: [] } }, { wurzel: "/p" });
  for (const t of ["Paul Bakaus", "Apache-2.0", IMPECCABLE.seite, IMPECCABLE.quelle, IMPECCABLE.installieren]) assert.ok(txt.includes(t), t);
  assert.doesNotMatch(txt, /(?<!\\)<img|\/p\/a/);
  assert.match(basisMd({ basis, gruppen: [], leifui: { status: "ok", code: 1, grund: "Seite fehlt", befunde: [] } }), /Mit Fehler beendet: Seite fehlt/);
  assert.match(nennung(), /Impeccable von Paul Bakaus/);
});

const lauf = (args, cwd, npx) => new Promise((ok) => execFile(process.execPath, [path.resolve("src", "cli.mjs"), "basis", ...args], { cwd, timeout: 60000, env: { ...process.env, LEIFUI_PROJEKT: cwd, LEIFUI_NPX: npx } },
  (e, stdout, stderr) => ok({ code: e ? e.code : 0, stdout, stderr })));

test("Basis: Befehl schreibt den Bericht und meldet Ausfall von Impeccable ehrlich", async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "leifui-basis-"));
  try {
    await writeFile(path.join(tmp, "a.html"), "<h1>Hallo</h1>");
    const gut = path.join(tmp, "gut.mjs"), weg = path.join(tmp, "weg.mjs");
    const paket = path.join(tmp, "paket.mjs");
    await writeFile(paket, `import { existsSync } from "node:fs"; console.log(JSON.stringify([{ antipattern: "cwd-projekt-" + existsSync("a.html"), name: "x", file: process.argv.at(-1), line: 1 }])); process.exitCode = 2;`);
    // npx darf nicht im geprüften Projekt laufen, Impeccable selbst schon (Projektkonfiguration).
    await writeFile(gut, `import { existsSync } from "node:fs"; if (existsSync("a.html")) { console.error("npx im Projekt"); process.exit(1); } console.log(JSON.stringify({ impeccable: ${JSON.stringify(paket)} }));`);
    await writeFile(weg, `console.error("npm error network"); process.exitCode = 1;`);
    const a = await lauf(["a.html", "--nur-basis"], tmp, gut);
    assert.equal(a.code, 0, a.stderr);
    assert.match(a.stdout, /Paul Bakaus/);
    const b = JSON.parse(await readFile(path.join(tmp, ".leifui", "berichte", "basis", "basis.json"), "utf8"));
    assert.equal(b.basis.funde[0].art, "cwd-projekt-true");
    assert.equal(b.grundlage.lizenz, "Apache-2.0");
    const c = await lauf(["a.html", "--nur-basis"], tmp, weg);
    assert.equal(c.code, 1);
    assert.match(c.stdout, /nicht gelaufen: npm error network/);
    assert.equal((await lauf(["fehlt.html"], tmp, gut)).code, 2);
    assert.equal((await lauf([], tmp, gut)).code, 2);
    await writeFile(path.join(tmp, "leifui.json"), JSON.stringify({ lokal: { ordner: os.homedir() } }));
    const d = await lauf([], tmp, gut);
    assert.equal(d.code, 2);
    assert.match(d.stderr, /außerhalb des Projekts/);
  } finally { await rm(tmp, { recursive: true, force: true }); }
});
