import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { atelierAufrufen } from "../src/atelier-mcp.mjs";
import { ortPruefen } from "../src/app.mjs";
import { hartnaeckig } from "../src/atelier-client.mjs";
import { planText } from "../src/verfahren.mjs";

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src");
const leifui = (args, env = {}) => new Promise((ok) => execFile(process.execPath, [path.join(SRC, "cli.mjs"), ...args], { env: { ...process.env, ...env }, windowsHide: true, timeout: 60000 }, (e, aus, err) => ok({ code: e?.code ?? 0, aus, err })));

test("Kommandozeile und Server: Plan ohne Start, ein Server je Ordner, Wahl ohne Projekt verständlich abgelehnt", async () => {
  const w = await mkdtemp(path.join(os.tmpdir(), "leifui-anbindung-")), env = { LEIFUI_PROJEKT: path.join(w, "projekt"), LEIFUI_HEIM: path.join(w, "heim") };
  await mkdir(env.LEIFUI_PROJEKT);
  let v;
  try {
    v = JSON.parse((await leifui(["verfahren", "verbindung", "--json"], env)).aus);
    assert.match(v.basis, /^http:\/\/127\.0\.0\.1:\d+$/);
    const plan = JSON.parse((await leifui(["verfahren", "Einkauf", "--nur-plan", "--ki", "gpt", "--json"], env)).aus);
    assert.deepEqual(plan.kis.map((k) => k.id), ["claude", "codex", "gemini"]); assert.ok(plan.dabei.every((x) => x === "codex"));
    const wahl = await leifui(["verfahren", "waehlen", "2"], env);
    assert.equal(wahl.code, 1); assert.match(wahl.err, /Noch kein Projekt/);
    assert.match((await leifui(["verfahren", "x", "--umfang", "riesig"], env)).err, /schnell, normal, gruendlich/);
    assert.equal(JSON.parse((await leifui(["verfahren", "verbindung"], env)).aus).basis, v.basis, "kein zweiter Server");
    const fremd = await fetch(`${v.basis}/api/atelier/stand`, { headers: { "x-leifui-token": "falsch" } });
    assert.ok([401, 403].includes(fremd.status), String(fremd.status));
  } finally {
    if (v) await fetch(`${v.basis}/api/atelier/beenden`, { method: "POST", body: "{}", headers: { "x-leifui-token": v.token, "content-type": "application/json" } }).catch(() => {});
    await new Promise((ok) => setTimeout(ok, 500));
    await rm(w, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});

test("Chat-Werkzeug: Verfahren starten, Wahl weitergeben, Plan zeigen", async () => {
  const rufe = [], plan = { kis: [{ id: "claude", name: "Claude", da: true, hinweis: "" }, { id: "codex", name: "GPT", da: false, hinweis: "Noch nicht angemeldet: codex login" }], dabei: ["claude"], umfang: "normal", plaene: { normal: { titel: "Normal", entwuerfe: 3, kontrolle: true, anfragen: { entwurf: 7, reparatur: 4, jury: 12, gesamt: 23 } } } };
  const c = { holen: async (p) => (p === "plan" ? plan : { projekt: null, projekte: [], jobs: [] }), tun: async (a, d) => { rufe.push([a, d]); return { projekt: "p", job: "j", text: "Protokolltext" }; } };
  const rufen = async (a) => (await atelierAufrufen(a, { verbinden: async () => c })).content[0].text;
  assert.match(await rufen({ aktion: "verfahren", auftrag: "Gießplan", umfang: "schnell", ki: ["claude"] }), /wählt der Mensch/);
  assert.deepEqual(rufe[0], ["neu", { auftrag: "Gießplan", art: "prototyp", verfahren: { umfang: "schnell", anbieter: ["claude"] } }]);
  assert.equal(await rufen({ aktion: "entscheiden", design: 2 }), "Protokolltext"); assert.equal(rufe[1][1].design, 2);
  assert.match(await rufen({ aktion: "plan" }), /rund 23 KI-Anfragen/); assert.match(planText(plan), /GPT: nicht dabei\. Noch nicht angemeldet/);
});

test("App: Startsymbol nur von einem dauerhaften Ort, anlegen und entfernen", async () => {
  const w = await mkdtemp(path.join(os.tmpdir(), "leifui-app-"));
  try {
    assert.match(ortPruefen(path.join(w, "_npx", "1", "node_modules", "leifui-tools")), /npx/);
    await writeFile(path.join(w, ".git"), "gitdir: x"); assert.match(ortPruefen(w), /vorübergehender/);
    await rm(path.join(w, ".git")); await mkdir(path.join(w, ".git")); assert.equal(ortPruefen(w), null);
    if (process.platform !== "win32") return;
    const ziel = path.join(w, "Ordner mit 'Zeichen & Leer"); await mkdir(ziel);
    const m = await import("../src/app.mjs"), vorher = { ...process.env };
    process.env.LEIFUI_SYMBOLORDNER = ziel; process.env.LEIFUI_PROJEKT = path.join(w, "arbeit");
    try {
      if (ortPruefen()) await assert.rejects(m.installieren(), /vorübergehender/);
      else { assert.ok((await m.installieren()).every((d) => existsSync(d))); assert.equal((await m.entfernen()).length, 1); }
    } finally { for (const k of ["LEIFUI_SYMBOLORDNER", "LEIFUI_PROJEKT"]) if (vorher[k] == null) delete process.env[k]; else process.env[k] = vorher[k]; }
  } finally { await rm(w, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
});

test("Verbindung: Lesen übersteht Aussetzer, ein Auftrag wird nur wiederholt, wenn er nie ankam", async () => {
  const mit = (code, mal) => { let n = 0; const f = async () => { n++; if (n <= mal) throw Object.assign(new TypeError("fetch failed"), { cause: { code } }); return "da"; }; f.zahl = () => n; return f; };
  const kurz = { warteMs: 1 }, liest = mit("ECONNRESET", 3), nie = mit("UND_ERR_CONNECT_TIMEOUT", 2), vielleicht = mit("ECONNRESET", 1), immer = mit("ECONNREFUSED", 99);
  assert.equal(await hartnaeckig(liest, true, kurz), "da"); assert.equal(await hartnaeckig(nie, false, kurz), "da");
  await assert.rejects(hartnaeckig(vielleicht, false, kurz), /ECONNRESET.*leifui verfahren stand/); assert.equal(vielleicht.zahl(), 1);
  await assert.rejects(hartnaeckig(immer, true, kurz), /antwortet nicht/); assert.equal(immer.zahl(), 6);
});
