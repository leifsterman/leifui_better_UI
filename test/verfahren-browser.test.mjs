// Der ganze Weg mit echtem Server, echtem Browser, echten KI-Verbindungen (nur die Programme dahinter sind nachgestellt).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { kiAttrappen } from "./helfer/ki-attrappe.mjs";

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "cli.mjs");
const leifui = (args, env) => new Promise((ok) => execFile(process.execPath, [CLI, ...args], { env: { ...process.env, ...env }, windowsHide: true, timeout: 280000, maxBuffer: 2e7 }, (e, aus, err) => ok({ code: e?.code ?? 0, aus, err })));

test("Verfahren von der Kommandozeile bis zum Protokoll, eine KI ohne Kontingent", { timeout: 300000 }, async () => {
  const w = await mkdtemp(path.join(os.tmpdir(), "leifui-ganz-")), env = { ...(await kiAttrappen(w, { aus: "codex" })), LEIFUI_PROJEKT: path.join(w, "projekt"), LEIFUI_HEIM: path.join(w, "heim") };
  await mkdir(env.LEIFUI_PROJEKT);
  let v = null;
  try {
    v = JSON.parse((await leifui(["verfahren", "verbindung"], env)).aus); // zuerst, damit der Server am Ende sicher beendet wird
    const lauf = await leifui(["verfahren", "Gießplan für Zimmerpflanzen", "--json"], env);
    assert.equal(lauf.code, 0, lauf.err); assert.equal(lauf.err.trim(), "");
    const { projekt: p } = JSON.parse(lauf.aus), l = p.verfahren[0];
    assert.equal(l.status, "entscheiden", l.fehler); assert.equal(l.finale.length, 3);
    const holen = async (pfad) => (await fetch(`${v.basis}/api/atelier/${pfad}`, { headers: { "x-leifui-token": v.token } })).json();
    const { bilder } = await holen("vorschaubilder");
    assert.equal(bilder.length, 3); assert.ok(bilder.every((b) => /^Entwurf \d$/.test(b.titel) && Buffer.from(b.png, "base64").subarray(1, 4).toString() === "PNG"));
    assert.ok(bilder.reduce((s, b) => s + b.png.length, 0) < 2 * 1024 * 1024, "zusammen klein genug für den Mod");
    const wahl = await leifui(["verfahren", "waehlen", String(bilder[0].nr)], env);
    assert.equal(wahl.code, 0, wahl.err);
    assert.match(wahl.aus, /GPT ist ausgefallen/); assert.match(wahl.aus, /bevor Urheber und Jury-Ergebnis zu sehen waren/);
    const danach = (await holen("stand")).projekt, e = danach.verfahren[0].entwuerfe;
    assert.ok(danach.knoten.every((k) => ["claude", "gemini"].includes(k.ki)), "Gemini lief mit dem kostenlosen Schlüssel");
    assert.ok(e.every((x) => x.fehlerVorher > x.fehler), JSON.stringify([e.map((x) => [x.fehlerVorher, x.fehler]), danach.verfahren[0].abweichungen, danach.knoten.map((k) => k.messung?.fehler.map((f) => f.text))]));
    assert.ok(e.some((x) => x.eigenart.zumUeblichen?.gesamt > 0)); assert.equal(danach.verfahren[0].auswertung.stand, "offen");
  } finally {
    if (v) await fetch(`${v.basis}/api/atelier/beenden`, { method: "POST", body: "{}", headers: { "x-leifui-token": v.token, "content-type": "application/json" } }).catch(() => {});
    // Der Server hält den Ordner, bis er ganz beendet ist. Ein Rest im Temp-Ordner darf keinen echten Fehler verdecken.
    await rm(w, { recursive: true, force: true, maxRetries: 12, retryDelay: 250 }).catch((e) => console.error(`Testordner blieb liegen: ${e.message}`));
  }
});

test("Eigenart im Browser: Farbe, Aufbau, Schrift und Form werden einzeln erkannt", { timeout: 60000 }, async () => {
  const { merkmaleMessen, vorschauBild } = await import("../src/verfahren-messen.mjs"), { entwurfAbstand } = await import("../src/verfahren-regeln.mjs"), { browserSchliessen } = await import("../src/atelier-ki.mjs");
  const seite = (css, inhalt = "<h1>Gießen</h1><p>Drei Pflanzen brauchen Wasser.</p><button>Fertig</button>") => ({ html: `<!doctype html><html><head><style>body{margin:0;padding:20px;background:#fff;color:#111;font:17px Georgia}h1{font-size:40px}button{border:2px solid;border-radius:0;background:#eee;min-height:48px}${css}</style></head><body><div data-bildschirm="start">${inhalt}</div></body></html>` });
  const messen = (q) => merkmaleMessen({ quelle: q, seite: { id: "start" } });
  try {
    const basis = await messen(seite("")), teile = async (q) => entwurfAbstand(basis, await messen(q)).teile;
    assert.deepEqual(await teile(seite("")), { farbe: 0, aufbau: 0, schrift: 0, form: 0 });
    const farbe = await teile(seite("body{background:#0b3d2e;color:#fff}"));
    assert.ok(farbe.farbe > 40, JSON.stringify(farbe)); assert.equal(farbe.schrift, 0); assert.equal(farbe.form, 0);
    assert.ok((await teile(seite("body{font-family:Arial}h1{font-size:80px}"))).schrift > 50);
    const form = await teile(seite("button{border:0;border-radius:24px;box-shadow:0 4px 12px #0006}"));
    assert.ok(form.form > 50, JSON.stringify(form)); assert.equal(form.schrift, 0);
    assert.ok((await teile(seite("body{padding-top:420px;text-align:right}"))).aufbau > 30);
    const b = await vorschauBild({ quelle: seite(""), seite: { id: "start" } });
    assert.equal(b.breite, 390); assert.ok(b.png.length < 450000 * 1.4);
  } finally { await browserSchliessen(); }
});
