// Erst Bild, dann Code mit echtem Server, echtem Browser und echter Messung; nur die KI-Programme sind nachgestellt.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { browserHolen, browserSchliessen } from "../src/atelier-ki.mjs";
import { bauMessen, vorlageMessen, vorlageSchneiden } from "../src/bildweg-messen.mjs";
import { paletteBilden, treueMessen } from "../src/bildweg-regeln.mjs";
import { kiAttrappen } from "./helfer/ki-attrappe.mjs";

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "cli.mjs");
const seite = (css = "", inhalt = "<div class=bild></div><h1>Drei Pflanzen</h1><button>Gegossen</button>") => ({ html: `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>body{margin:0;background:#f4f1e8;color:#1c2b1e;font:18px Georgia}.bild{height:340px;background:#1f6b3a}h1{padding:20px;font-size:44px}button{margin:20px;min-height:52px;background:#1f6b3a;color:#fff;border:0}${css}</style></head><body data-bildschirm="start">${inhalt}</body></html>` });
async function foto(quelle, breite = 390, hoehe = 693) {
  const s = await (await browserHolen()).newPage({ viewport: { width: breite, height: hoehe } });
  try { await s.setContent(quelle.html); return { media_type: "image/png", data: (await s.screenshot()).toString("base64") }; } finally { await s.close(); }
}

test("Messung: gleiche Seite ist nah am Bild, andere Farben oder anderer Aufbau nicht; Ausschnitt trifft", { timeout: 90000 }, async () => {
  try {
    const vorlage = await foto(seite()), m = await vorlageMessen(vorlage), bau = (q) => bauMessen({ quelle: q, seite: { id: "start" }, breite: m.breite, hoehe: m.hoehe });
    assert.deepEqual([m.breite, m.hoehe], [390, 693]);
    const farben = paletteBilden(m.pixel).map((p) => p.farbe);
    assert.ok(farben.includes("#f4f1e8") && farben.includes("#1f6b3a"), farben.join());
    const [gleich, bunt, anders] = await Promise.all([bau(seite()), bau(seite("body{background:#10203a;color:#fff}.bild{background:#ff5a1f}")), bau(seite("", "<h1>Drei</h1><h1>Pflanzen</h1><p>Text</p><div class=bild></div>"))]).then((l) => l.map((b) => treueMessen(m, b)));
    assert.ok(gleich.gesamt >= 95, JSON.stringify(gleich)); assert.ok(bunt.farbe < gleich.farbe - 20, JSON.stringify(bunt)); assert.ok(anders.aufbau < gleich.aufbau - 20, JSON.stringify(anders));
    const [teil] = await vorlageSchneiden(vorlage, [{ x: 10, y: 10, b: 200, h: 100 }]), t = await vorlageMessen(teil);
    assert.deepEqual([t.breite, t.hoehe], [200, 100]); assert.equal(paletteBilden(t.pixel).length, 1, "nur das grüne Bild, kein Rand");
    await assert.rejects(vorlageMessen({ media_type: "image/png", data: "AAAA" }), /lässt sich nicht lesen/);
  } finally { await browserSchliessen(); }
});

test("Von der Kommandozeile: Aufträge, Bild einfügen, bauen, Bildteil aus der Vorlage", { timeout: 200000 }, async () => {
  const w = await mkdtemp(path.join(os.tmpdir(), "leifui-bild-")), env = { ...process.env, ...(await kiAttrappen(w)), LEIFUI_PROJEKT: path.join(w, "projekt"), LEIFUI_HEIM: path.join(w, "heim") };
  const leifui = (...args) => new Promise((ok) => execFile(process.execPath, [CLI, ...(args[0] === "verfahren" ? [] : ["atelier"]), ...args], { env, windowsHide: true, timeout: 150000 }, (e, aus, err) => ok({ code: e?.code ?? 0, aus, err })));
  await mkdir(env.LEIFUI_PROJEKT);
  const datei = path.join(w, "bild.png");
  let v = null;
  try {
    v = JSON.parse((await leifui("verfahren", "verbindung")).aus); // zuerst, damit der Server am Ende sicher beendet wird
    await writeFile(datei, Buffer.from((await foto(seite())).data, "base64")); await browserSchliessen();
    const neu = await leifui("neu", "Gießplan für Zimmerpflanzen", "--erst-bild", "--anzahl", "2");
    assert.equal(neu.code, 0, neu.err); assert.match(neu.aus, /2 {2}Nachtgarten {2}\[wartet auf dein Bild\]/);
    const text = await leifui("bildauftrag", "1");
    assert.match(text.aus, /A single finished mobile app screen[\s\S]*aspect ratio 9:16/, text.err);
    const ohne = await leifui("bauen", "1"); assert.equal(ohne.code, 1); assert.match(ohne.err, /fehlt noch das Bild/);
    assert.match((await leifui("bildentwurf", "1", "--bild", datei)).aus, /1 {2}Kräuterbuch {2}\[Bild da\][\s\S]*bauen 1/);
    const bau = await leifui("bauen", "1", "--runden", "1");
    assert.equal(bau.code, 0, bau.err); assert.match(bau.aus, /gebaut als Design 1/);
    const { projekt: p } = await (await fetch(`${v.basis}/api/atelier/stand`, { headers: { "x-leifui-token": v.token } })).json(), [k] = p.knoten;
    assert.ok(k.bilder.blatt, "Der Bildteil kommt aus der Vorlage"); assert.equal(k.dna.farben.grund, "#f4f1e8", "Farbe aus dem Bild, nicht die geschätzte");
    assert.ok(k.vorlage.treue.gesamt > 40 && k.vorlage.treue.gesamt <= 100, JSON.stringify(k.vorlage.treue)); assert.ok(k.verlauf.some((x) => x.art === "bild"));
    // In der Oberfläche: Strg+V über einer Karte, die schon ein Bild hat, füllt die nächste leere und überschreibt nichts.
    const o = await (await browserHolen()).newPage({ viewport: { width: 1300, height: 900 } });
    await o.goto(v.adresse); await o.getByRole("button", { name: "Bildentwürfe" }).click();
    const erste = o.locator(".bildkarte").first(), vorher = await erste.locator(".bildschau img").getAttribute("src");
    await erste.hover();
    await o.evaluate((b64) => { const d = new DataTransfer(); d.items.add(new File([Uint8Array.from(atob(b64), (z) => z.charCodeAt(0))], "bild.png", { type: "image/png" })); document.body.dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true })); }, (await foto(seite("body{background:#10231a}"))).data);
    await o.locator(".bildkarte").nth(1).getByRole("button", { name: /Dieses Bild bauen/ }).waitFor({ timeout: 10000 });
    assert.equal(await erste.locator(".bildschau img").getAttribute("src"), vorher);
  } finally {
    if (v) await fetch(`${v.basis}/api/atelier/beenden`, { method: "POST", body: "{}", headers: { "x-leifui-token": v.token, "content-type": "application/json" } }).catch(() => {});
    await browserSchliessen();
    // Der Server hält den Ordner, bis er ganz beendet ist. Ein Rest im Temp-Ordner darf keinen echten Fehler verdecken.
    await rm(w, { recursive: true, force: true, maxRetries: 12, retryDelay: 250 }).catch((e) => console.error(`Testordner blieb liegen: ${e.message}`));
  }
});
