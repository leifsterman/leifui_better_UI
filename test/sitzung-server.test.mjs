import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { browserSitzung } from "../src/browser-sitzung.mjs";

const horchen = (s, port = 0) => new Promise((ok) => s.listen(port, "127.0.0.1", () => ok(s.address().port)));
test("Sitzung: ein fremder Server auf der Adresse fällt auf, statt unbemerkt geprüft zu werden", { timeout: 30000 }, async () => {
  const fremd = createServer((_, r) => r.end("fremd")), port = await horchen(fremd), url = `http://127.0.0.1:${port}/`;
  const profil = { url, server: { befehl: ["node", "-e", `require("http").createServer((_,r)=>r.end("<title>eigen</title>")).listen(${port},"127.0.0.1")`], bereit: url } };
  await assert.rejects(browserSitzung(profil), /antwortet schon ein anderes Programm/);
  // Verschwindet der Vorgänger noch rechtzeitig, startet der eigene Server.
  setTimeout(() => { fremd.close(); fremd.closeAllConnections(); }, 600);
  const s = await browserSitzung(profil);
  try { assert.equal(await s.page.title(), "eigen"); } finally { await s.schliessen(); }
  await assert.rejects(browserSitzung({ ...profil, server: { befehl: ["node", "-e", "process.exit(3)"], bereit: url } }), /Code 3 beendet/);
  await assert.rejects(browserSitzung({ ...profil, server: { befehl: ["gibt-es-nicht-leifui"], bereit: url } }), /startet nicht/);
});
