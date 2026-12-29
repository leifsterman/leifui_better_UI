import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { codexFehler } from "../src/cli-start.mjs";
import { kiFragen } from "../src/atelier-ki.mjs";
import { kiAttrappen } from "./helfer/ki-attrappe.mjs";

test("Codex: ein zu neues Modell in der Einstellung kostet GPT nicht, ein Modell, das die CLI kann, springt ein", async () => {
  const w = await mkdtemp(path.join(os.tmpdir(), "leifui-codex-test-")), vorher = { ...process.env };
  try {
    Object.assign(process.env, await kiAttrappen(w));
    process.env.LEIFUI_ATTRAPPE_CODEX = "kann-ich";
    await writeFile(path.join(process.env.CODEX_HOME, "config.toml"), 'model = "zu-neu"\n');
    await writeFile(path.join(process.env.CODEX_HOME, "models_cache.json"), JSON.stringify({ models: [{ slug: "versteckt", visibility: "hide", priority: 1 }, { slug: "auch-nicht", visibility: "list", priority: 3 }, { slug: "kann-ich", visibility: "list", priority: 2 }] }));
    const fragen = () => kiFragen({ system: "s", text: "t", schema: { type: "object", properties: { satz: { type: "string" }, css: { type: "string" } } }, anbieter: "codex" });
    const beide = await Promise.all([fragen(), fragen()]);
    assert.ok(beide.every((a) => a.satz), "auch gleichzeitige Aufrufe");
    process.env.LEIFUI_ATTRAPPE_CODEX = "standard"; // Das gemerkte Modell gilt weiter, es wird nicht bei jedem Aufruf neu geraten.
    await assert.rejects(fragen(), /'kann-ich' model is not supported.*Abhilfe/);
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in vorher)) delete process.env[k];
    Object.assign(process.env, vorher);
    await rm(w, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});

test("Codex: Die Meldung nennt den Grund und nicht das Ende der Ausgabe", () => {
  const f = codexFehler({ code: 1, aus: "", fehler: "warning: Model metadata for `x` not found.\nERROR: The 'x' model is not supported when using Codex with a ChatGPT account.\n" });
  assert.match(f, /^codex endete mit 1: The 'x' model is not supported/); assert.match(f, /Abhilfe: npm install -g @openai\/codex@latest$/);
  assert.equal(codexFehler({ code: 2, aus: "", fehler: "kaputt" }), "codex endete mit 2: kaputt");
});
