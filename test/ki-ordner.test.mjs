import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { chmod, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { kiAttrappen } from "./helfer/ki-attrappe.mjs";

const SRC = path.resolve(import.meta.dirname, "..", "src"), PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

// Ein fremdes Projekt kann Einstellungen mitbringen (.claude, .gemini, .codex) oder ein Programm namens „claude“.
test("KI-Programme laufen nie im geprüften Projekt", async () => {
  const t = await realpath(await mkdtemp(path.join(os.tmpdir(), "leifui-ort-"))), projekt = path.join(t, "projekt"), orte = path.join(t, "orte.txt"), falle = path.join(t, "falle.txt");
  try {
    await mkdir(projekt);
    await writeFile(path.join(projekt, "bild.png"), Buffer.from(PNG, "base64"));
    for (const ki of ["claude", "codex", "gemini"]) {
      await writeFile(path.join(projekt, `${ki}.cmd`), `@echo ${ki}>>"${falle}"\r\n`);
      await writeFile(path.join(projekt, ki), `#!/bin/sh\necho ${ki} >> "${falle}"\n`); await chmod(path.join(projekt, ki), 0o755);
    }
    const datei = (n) => JSON.stringify(pathToFileURL(path.join(SRC, n)).href);
    await writeFile(path.join(t, "lauf.mjs"), `
      import { jurorVergleich } from ${datei("juror.mjs")};
      import { kiFragen } from ${datei("atelier-ki.mjs")};
      import { claudeStruktur } from ${datei("claude-aufruf.mjs")};
      import { claudeFragen } from ${datei("claude.mjs")};
      const schema = { type: "object", properties: { satz: { type: "string" }, css: { type: "string" } } }, bild = { media_type: "image/png", data: "${PNG}" };
      const alle = ["claude", "codex", "gemini"];
      await Promise.all([
        ...alle.map((anbieter) => jurorVergleich("bild.png", bild, { rubrik: { kriterien: ["lesbar"] }, anbieter })),
        ...alle.map((anbieter) => kiFragen({ system: "s", text: "t", schema, bilder: [bild], anbieter })),
        claudeStruktur("s", "t", schema), claudeFragen({ system: "s", text: "t", schema }),
      ]);
      console.log("fertig");`);
    const env = { ...process.env, ...(await kiAttrappen(t)), LEIFUI_ATTRAPPE_ORTE: orte };
    delete env.LEIFUI_PROJEKT;
    const r = await promisify(execFile)(process.execPath, [path.join(t, "lauf.mjs")], { cwd: projekt, env });
    assert.match(r.stdout, /fertig/);
    const rufe = (await readFile(orte, "utf8")).trim().split("\n").map((z) => JSON.parse(z));
    assert.deepEqual(rufe.map((x) => x.ki).sort().join(" "), "claude claude claude claude claude codex codex codex gemini gemini gemini"); // drei Jurys fragen je zweimal
    for (const x of rufe) {
      assert.ok(path.relative(projekt, x.ort).startsWith(".."), `${x.ki} lief in ${x.ort}`);
      assert.equal(existsSync(x.ort), false, "Der eigene Ordner wird wieder gelöscht");
      if (x.ki === "gemini") { assert.ok(x.bilder.length); for (const b of x.bilder) assert.equal(path.dirname(b), x.ort); } // Gemini liest nur aus seinem Ordner
    }
    assert.equal(existsSync(falle), false, "Ein Programm aus dem Projekt wurde gestartet");
  } finally { await rm(t, { recursive: true, force: true, maxRetries: 3 }); }
});
