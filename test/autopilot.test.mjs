import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { autopilot } from "../src/autopilot.mjs";

test("Autopilot: nur Angenommenes im Patch, Verbotenes nie gemessen, Projekt unberührt", async () => {
  const oben = await mkdtemp(path.join(os.tmpdir(), "leifui-ap-")), wurzel = path.join(oben, "app");
  try {
    execFileSync("git", ["init", "-q", wurzel]);
    const g = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd: wurzel });
    await writeFile(path.join(wurzel, "a.html"), "<button>+</button>\n");
    await writeFile(path.join(wurzel, ".gitignore"), "geheim.js\n.leifui/\n");
    g("add", "-A"); g("commit", "-qm", "a");
    await writeFile(path.join(wurzel, "a.html"), "<button>+</button>\n<p>noch nicht committet</p>\n");
    let runde = 0, gemessen = 0;
    const agent = async (_, { baum }) => {
      runde++;
      if (runde === 1) await writeFile(path.join(baum, "a.html"), (await readFile(path.join(baum, "a.html"), "utf8")).replace(">+<", ">Neu<"));
      else if (runde === 2) await writeFile(path.join(baum, "geheim.js"), "x");
      else { await writeFile(path.join(baum, ".leifui", "neu.txt"), "Anweisung"); await writeFile(path.join(baum, "leifui.json"), "{}"); }
    };
    const lauf = async (_, o) => (o.pruefen ? (gemessen++, { angenommen: true, text: "ANGENOMMEN" }) : { text: "Ausgangsstand\nAUFTRAG (nur dieses eine): x" });
    await assert.rejects(autopilot(wurzel, { runden: 1 }, { agent, lauf }), /browserOrdner/, "ohne Erklärung kein KI-Aufruf");
    assert.equal(runde, 0);
    const r = await autopilot(wurzel, { runden: 5, seite: "a.html" }, { agent, lauf });
    assert.equal(r.angenommen, 1);
    assert.equal(gemessen, 1, "verbotene und ignorierte Dateien werden nie ausgeführt");
    assert.equal(runde, 3, "nach zwei Absagen Schluss");
    const patch = await readFile(r.patch, "utf8");
    assert.match(patch, /\+<button>Neu<\/button>/);
    assert.ok(!patch.includes("leifui.json") && !patch.includes("noch nicht committet\n+"));
    assert.match(await readFile(path.join(wurzel, "a.html"), "utf8"), />\+</);
    g("apply", r.patch);
    assert.match(await readFile(path.join(wurzel, "a.html"), "utf8"), />Neu</);
  } finally { await rm(oben, { recursive: true, force: true }); }
});
