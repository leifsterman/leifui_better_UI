import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { WERKZEUGE, werkzeugAufrufen, nachrichtBeantworten } from "../src/leifui-mcp.mjs";

test("MCP: Schema enthält sitzung sowie Studio- und Zielwerkzeuge; eingefrorene Trainingstools fehlen", () => {
  const byName = new Map(WERKZEUGE.map((w) => [w.name, w]));
  for (const name of ["leifui_erkunden", "leifui_stelle", "leifui_bericht"]) {
    assert.equal(byName.get(name)?.inputSchema?.properties?.sitzung?.type, "boolean", `${name} braucht sitzung`);
  }
  for (const name of ["leifui_ziele", "leifui_varianten", "leifui_bericht", "leifui_urteil", "leifui_auftraege", "leifui_mission", "leifui_varianten_vorschlagen", "leifui_auswahl", "leifui_vertiefen"]) {
    assert.ok(byName.has(name), `${name} fehlt`);
  }
  for (const name of ["leifui_guete", "leifui_selbstverbessern"]) {
    assert.ok(!byName.has(name), `${name} ist eingefroren`);
  }
});

test("MCP: leifui_befund liefert gültigen Bildpfad (Regression gegen BERICHT-Funktionsbug)", async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "leifui-mcp-"));
  const vorher = process.env.LEIFUI_AUSGABE;
  try {
    process.env.LEIFUI_AUSGABE = tmp;
    await mkdir(tmp, { recursive: true });
    await writeFile(path.join(tmp, "testpersonen.json"), JSON.stringify({
      laeufe: [{
        persona: "sara-30",
        geraet: "handy",
        url: "http://127.0.0.1:4199/app",
        bilder: { markiert: "markiert-sara.png" },
        ergebnis: { befunde: [{ art: "kontrast", schwere: "hoch", text: "Kontrast zu schwach", vorschlag: "Dunkler machen" }] },
        korrekturen: [{ art: "kontrast", aenderungen: [{ wo: "button", von: "#999", nach: "#333" }] }],
      }],
    }));
    const r = await werkzeugAufrufen("leifui_befund", { art: "kontrast", lauf: 0 });
    assert.ok(!r.isError, r.content?.[0]?.text);
    const j = JSON.parse(r.content[0].text);
    assert.equal(j.bild, path.join(tmp, "markiert-sara.png"));
    assert.equal(j.aenderungen.length, 1);
  } finally {
    if (vorher === undefined) delete process.env.LEIFUI_AUSGABE;
    else process.env.LEIFUI_AUSGABE = vorher;
    await rm(tmp, { recursive: true, force: true });
  }
});

test("MCP: leifui_synthese liefert strukturierten Nachweis", async () => {
  const syn = await werkzeugAufrufen("leifui_synthese", {});
  assert.ok(!syn.isError);
  const s = JSON.parse(syn.content[0].text);
  assert.equal(s.bestanden, true);
  assert.equal(s.erkannt, 17);
});

test("MCP: leifui_windows registriert", () => {
  const byName = new Map(WERKZEUGE.map((w) => [w.name, w]));
  assert.ok(byName.has("leifui_windows"));
});

test("MCP: leifui_aria und leifui_diff funktionieren direkt über Projektordner", async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "leifui-v14-"));
  const vorherProj = process.env.LEIFUI_PROJEKT;
  try {
    process.env.LEIFUI_PROJEKT = tmp;
    await mkdir(path.join(tmp, ".leifui", "berichte", "erkunder"), { recursive: true });
    await writeFile(path.join(tmp, ".leifui", "berichte", "erkunder", "erkunder.json"), JSON.stringify({
      bildschirme: [{ url: "https://example.org/", titel: "Start", steuerelemente: [{ rolle: "knopf", text: "Los", b: 120, h: 48 }], text: "Willkommen!" }],
    }));

    const ariaRes = await werkzeugAufrufen("leifui_aria", { bildschirm: 0 });
    assert.ok(!ariaRes.isError);
    const ariaData = JSON.parse(ariaRes.content[0].text);
    assert.match(ariaData.aria, /button "Los"/);

    await writeFile(path.join(tmp, "a.json"), JSON.stringify({ vw: 390, vh: 844, ziele: [{ selektor: "#ok", text: "OK", x: 10, y: 10, w: 100, h: 44 }] }));
    await writeFile(path.join(tmp, "b.json"), JSON.stringify({ vw: 390, vh: 844, ziele: [{ selektor: "#ok", text: "OK", x: 350, y: 10, w: 100, h: 44 }] }));
    const diffRes = await werkzeugAufrufen("leifui_diff", { vorher: "a.json", nachher: "b.json" });
    assert.ok(!diffRes.isError);
    const diffData = JSON.parse(diffRes.content[0].text);
    assert.equal(diffData.bestanden, false);
    assert.equal(diffData.statistik.abgeschnitten, 1);
  } finally {
    if (vorherProj === undefined) delete process.env.LEIFUI_PROJEKT;
    else process.env.LEIFUI_PROJEKT = vorherProj;
    await rm(tmp, { recursive: true, force: true });
  }
});

test("MCP: JSON-RPC initialize und tools/list", async () => {
  const init = await nachrichtBeantworten({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} });
  assert.equal(init.result.serverInfo.name, "leifui-live");
  const tools = await nachrichtBeantworten({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  assert.ok(tools.result.tools.length >= 12);
});

test("MCP: leifui_schwarm registriert und liefert bei trocken=true Budgetvorschau", async () => {
  const byName = new Map(WERKZEUGE.map((w) => [w.name, w]));
  assert.ok(byName.has("leifui_schwarm"));
  const r = await werkzeugAufrufen("leifui_schwarm", { apps: "todomvc-react", stufe: "smoke", trocken: true });
  assert.ok(!r.isError, r.content?.[0]?.text);
  assert.match(r.content[0].text, /Schwarm-Stufe: smoke/);
  assert.match(r.content[0].text, /Geschätzte KI-Kosten/);
});
