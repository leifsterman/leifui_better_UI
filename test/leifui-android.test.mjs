// LeifUI Tools: native Android-Oberflächen aus uiautomator-Dump und Bildschirmfoto (ohne Gerät).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { uiautomatorLesen, grenzen, vorleseName, androidMessung, pngLesen, kontrastSchaetzen, kontrastVerhaeltnis } from "../src/android-regeln.mjs";
import { bewerten, personasLaden } from "../src/testpersonen-regeln.mjs";

const XML = readFileSync(new URL("./helfer/android/einstellungen.xml", import.meta.url), "utf8");

/** Kleines PNG (RGB, Filter 0) zum Testen: Fläche in einer Farbe, Rechtecke in anderen. */
function png(breite, hoehe, grund, rechtecke = []) {
  const roh = Buffer.alloc((breite * 3 + 1) * hoehe);
  for (let y = 0; y < hoehe; y++) for (let x = 0; x < breite; x++) {
    const r = rechtecke.find((q) => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h);
    const f = r ? r.farbe : grund, o = y * (breite * 3 + 1) + 1 + x * 3;
    roh[o] = f[0]; roh[o + 1] = f[1]; roh[o + 2] = f[2];
  }
  const chunk = (typ, daten) => { const l = Buffer.alloc(4); l.writeUInt32BE(daten.length); return Buffer.concat([l, Buffer.from(typ, "ascii"), daten, Buffer.alloc(4)]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(breite, 0); ihdr.writeUInt32BE(hoehe, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(roh)), chunk("IEND", Buffer.alloc(0))]);
}

test("Dump lesen: Baum, Grenzen, Entitäten", () => {
  const baum = uiautomatorLesen(XML);
  assert.equal(baum.kinder.length, 2);
  assert.equal(baum.kinder[1].kinder[0].attr.text, "Einstellungen & Konto");
  assert.deepEqual(grenzen("[40,100][800,180]"), { x: 40, y: 100, w: 760, h: 80 });
  assert.throws(() => uiautomatorLesen("<hierarchy/>"), /Kein Android-Bedienbaum/);
});

test("Vorlesename wie TalkBack: Beschreibung, Text, Hinweis, sonst Texte der Kinder", () => {
  const app = uiautomatorLesen(XML).kinder[1];
  const nach = (id) => app.kinder.find((k) => k.attr["resource-id"].endsWith(id));
  assert.equal(vorleseName(nach("zeile_konto")), "Konto verwalten");
  assert.equal(vorleseName(nach("teilen")), "Teilen");
  assert.equal(vorleseName(nach("suche")), "Suchen");
  assert.equal(vorleseName(nach("zurueck")), "");
});

test("Messung in dp: nur die App, nur bedienbare und aktive Elemente", () => {
  const m = androidMessung({ xml: XML, dichte: 480, paket: "com.beispiel.app" });
  assert.equal(m.vw, 360); assert.equal(m.vh, 800);
  assert.deepEqual(m.ziele.map((z) => z.selektor), ["zurueck", "zeile_konto", "suche", "teilen"], "Statusleiste und deaktivierter Knopf fehlen");
  const zurueck = m.ziele[0];
  assert.deepEqual([zurueck.w, zurueck.h, zurueck.text, zurueck.name], [27, 27, "", ""]);
  assert.equal(m.ziele.find((z) => z.selektor === "suche").feld, true);
  assert.ok(!m.text.includes("12:30") && m.text.includes("Konto verwalten"));
  assert.equal(m.kontraste.length, 0, "ohne Foto keine Kontraste");
});

test("Bewertung nutzt dieselben Regeln: kleiner Knopf ohne Namen wird gemeldet", async () => {
  const { personas } = await personasLaden();
  const sara = personas.find((p) => p.id === "sara-30");
  const m = androidMessung({ xml: XML, dichte: 480, paket: "com.beispiel.app" });
  const e = bewerten(m, sara, { id: "android", breite: m.vw, hoehe: m.vh, eingabe: "daumen", einhaendig: true }, { vorbilder: null });
  const arten = e.befunde.map((b) => b.art);
  assert.ok(arten.includes("ohne-namen"), arten.join(","));
  assert.ok(arten.includes("zielgroesse"), arten.join(","));
  assert.ok(!arten.includes("ladezeit") && !arten.includes("keine-handyansicht"), "nicht gemessenes bleibt ohne Befund");
});

test("Die Abdunklung hinter einem Dialog zählt nicht als namenloser Knopf", () => {
  const xml = '<hierarchy><node package="a.b" class="android.widget.FrameLayout" bounds="[0,0][1080,2400]"><node package="a.b" class="android.view.View" resource-id="a.b:id/touch_outside" clickable="true" bounds="[0,0][1080,1160]"/><node package="a.b" class="android.widget.Button" text="Weiter" clickable="true" bounds="[40,2000][1040,2150]"/></node></hierarchy>';
  assert.deepEqual(androidMessung({ xml, dichte: 420 }).ziele.map((z) => z.text), ["Weiter"]);
});

test("Gewohnheiten: Navigationsleiste unten, Suche und Hilfe werden auch in Android-Apps erkannt", async () => {
  const knopf = (text, x, y, w = 270, h = 168) => `<node package="a.b" class="android.widget.FrameLayout" text="${text}" clickable="true" bounds="[${x},${y}][${x + w},${y + h}]"/>`;
  const zeile = [...Array(7)].map((_, i) => knopf(`Eintrag ${i}`, 0, 200 + i * 190, 1080, 180)).join("");
  const xml = `<hierarchy><node package="a.b" class="android.widget.FrameLayout" bounds="[0,0][1080,2400]"><node package="a.b" class="android.widget.EditText" hint="Search contacts" clickable="true" bounds="[40,100][1040,190]"/><node package="a.b" class="android.widget.ImageButton" content-desc="Help" clickable="true" bounds="[950,60][1070,100]"/>${zeile}${["Favoriten", "Verlauf", "Kontakte", "Mailbox"].map((t, i) => knopf(t, i * 270, 2160)).join("")}</node></hierarchy>`;
  const m = androidMessung({ xml, dichte: 420 });
  assert.deepEqual(m.muster, { navUnten: true, suche: true, hilfe: true, passwortOben: false, nurVersteckteNavigation: false });
  const { personas } = await personasLaden();
  const arten = bewerten(m, personas.find((p) => p.id === "sara-30"), { id: "android", breite: m.vw, hoehe: m.vh, eingabe: "daumen", einhaendig: true }, { vorbilder: null }).befunde.map((b) => b.art);
  assert.ok(!arten.includes("gewohnheit-navigation"), arten.join(","));
  // Zwei Einträge, der gewählte nicht klickbar (Google Kontakte); die Systemleiste allein zählt nicht.
  const zwei = `<hierarchy><node package="a.b" class="android.widget.FrameLayout" bounds="[0,0][1080,2400]">${knopf("A", 0, 100)}<node package="a.b" class="android.widget.FrameLayout" selected="true" bounds="[98,2126][540,2337]"/><node package="a.b" class="android.widget.FrameLayout" clickable="true" bounds="[540,2126][982,2337]"/></node></hierarchy>`;
  assert.equal(androidMessung({ xml: zwei, dichte: 420 }).muster.navUnten, true);
  const system = `<hierarchy><node package="a.b" class="android.widget.FrameLayout" bounds="[0,0][1080,2400]"><node package="a.b" class="android.view.View" resource-id="android:id/navigationBarBackground" bounds="[0,2337][1080,2400]"/>${knopf("Weiter", 40, 2150, 1000, 150)}</node></hierarchy>`;
  assert.equal(androidMessung({ xml: system, dichte: 420 }).muster.navUnten, false);
});

test("PNG lesen und Kontrast der Textfläche schätzen", () => {
  const bild = pngLesen(png(60, 40, [255, 255, 255], [{ x: 10, y: 10, w: 30, h: 8, farbe: [170, 170, 170] }]));
  assert.equal(bild.breite, 60);
  assert.deepEqual([...bild.rgba.subarray(0, 4)], [255, 255, 255, 255]);
  const v = kontrastSchaetzen(bild, { x: 5, y: 5, w: 45, h: 20 });
  assert.equal(v, kontrastVerhaeltnis([170, 170, 170], [255, 255, 255]));
  assert.ok(v < 4.5, "hellgrau auf weiß ist zu schwach");
  assert.equal(kontrastSchaetzen(bild, { x: 45, y: 25, w: 10, h: 10 }), null, "einfarbige Fläche: kein Text erkennbar");
  assert.throws(() => pngLesen(Buffer.from("nein")), /Kein PNG/);
});

test("Mit Bildschirmfoto: schwacher Text wird als Kontrastbefund geschätzt", async () => {
  const { personas } = await personasLaden();
  const sara = personas.find((p) => p.id === "sara-30");
  // Titel (40,100)–(800,180) in Hellgrau auf Weiß.
  const bild = pngLesen(png(1080, 2400, [255, 255, 255], [{ x: 60, y: 120, w: 500, h: 40, farbe: [200, 200, 200] }]));
  const m = androidMessung({ xml: XML, dichte: 480, paket: "com.beispiel.app", bild });
  const titel = m.kontraste.find((k) => k.text.startsWith("Einstellungen"));
  assert.ok(titel && titel.geschaetzt && titel.verhaeltnis < 2, JSON.stringify(m.kontraste));
  const e = bewerten(m, sara, { id: "android", breite: m.vw, hoehe: m.vh, eingabe: "daumen", einhaendig: true }, { vorbilder: null });
  assert.ok(e.befunde.some((b) => b.art === "kontrast"));
});

test("Gerät per adb (nachgestellt): Geräte, Dichte, Dump und Foto in der richtigen Reihenfolge", async () => {
  const { bildschirmHolen, geraeteLesen, dichteLesen, androidBewerten } = await import("../src/android-pruefung.mjs");
  assert.deepEqual(geraeteLesen("List of devices attached\nemulator-5554 device product:x model:Pixel_8 device:y\nabc unauthorized\n"), [{ seriell: "emulator-5554", modell: "Pixel_8" }]);
  assert.equal(dichteLesen("Physical density: 420\nOverride density: 480"), 480);
  assert.equal(dichteLesen("Physical density: 420"), 420);
  const aufrufe = [];
  const adb = async (a, o = {}) => {
    aufrufe.push(a.join(" "));
    if (a[0] === "devices") return Buffer.from("List of devices attached\nemulator-5554 device model:Pixel_8\n");
    if (a.join(" ") === "shell wm density") return Buffer.from("Physical density: 480\n");
    if (a[0] === "exec-out" && a[1] === "cat") return Buffer.from(XML);
    if (a[0] === "exec-out" && a[1] === "screencap") return png(1080, 2400, [255, 255, 255]);
    assert.equal(o.seriell, "emulator-5554");
    return Buffer.alloc(0);
  };
  const b = await bildschirmHolen({ paket: "com.beispiel.app", wartenMs: 0, adb });
  assert.equal(b.dichte, 480);
  assert.ok(aufrufe[1].startsWith("shell monkey -p com.beispiel.app"), "App wird zuerst gestartet");
  const { personas } = await personasLaden();
  const laeufe = androidBewerten({ ...b, paket: "com.beispiel.app", personas: personas.slice(0, 2) });
  assert.equal(laeufe.length, 2);
  assert.match(laeufe[0].url, /Android com\.beispiel\.app \(Pixel_8\)/);
  await assert.rejects(bildschirmHolen({ adb: async () => Buffer.from("List of devices attached\n") }), /Kein Android-Gerät/);
});

test("Gerät per adb: fehlende App wird klar gemeldet, ein fremder Bildschirm nicht bewertet", async () => {
  const { bildschirmHolen } = await import("../src/android-pruefung.mjs");
  const gemeinsam = async (a) => {
    if (a[0] === "devices") return Buffer.from("List of devices attached\nemulator-5554 device model:Pixel_8\n");
    if (a.join(" ") === "shell wm density") return Buffer.from("Physical density: 480\n");
    if (a[0] === "exec-out" && a[1] === "screencap") return png(1080, 2400, [255, 255, 255]);
    return Buffer.alloc(0);
  };
  const fehlt = async (a, o) => { if (a[1] === "monkey") throw new Error("adb shell monkey: args: [...] No activities found to run, monkey aborted."); return gemeinsam(a, o); };
  await assert.rejects(bildschirmHolen({ paket: "com.gibt.es.nicht", wartenMs: 0, adb: fehlt }), /com\.gibt\.es\.nicht lässt sich nicht starten/);
  const { androidBewerten } = await import("../src/android-pruefung.mjs");
  const launcher = '<hierarchy><node package="com.google.android.apps.nexuslauncher" bounds="[0,0][1080,2400]"/></hierarchy>';
  assert.throws(() => androidBewerten({ xml: launcher, paket: "com.beispiel.app", personas: [] }),
    (e) => e.nichtBewertbar === true && /nicht im Vordergrund \(sichtbar: com\.google\.android\.apps\.nexuslauncher\)/.test(e.message));
});

test("Kontrast trotz Kantenglättung: die Kernfarbe der Schrift zählt, nicht die hellen Ränder", () => {
  const grau = (v) => [v, v, v], stufen = [235, 220, 200, 180, 160, 140, 120, 100, 80, 60];
  const bild = pngLesen(png(100, 40, grau(255), [...stufen.map((v, i) => ({ x: 10 + i, y: 10, w: 1, h: 10, farbe: grau(v) })), { x: 20, y: 10, w: 12, h: 10, farbe: grau(0) }]));
  assert.ok(kontrastSchaetzen(bild, { x: 0, y: 0, w: 100, h: 40 }) > 15, "schwarze Schrift mit weichen Rändern ist stark");
});

test("Kontrast: ein dunkles Häkchen verdeckt helle Schrift nicht", () => {
  const hell = [220, 220, 220];
  const bild = pngLesen(png(200, 40, [255, 255, 255], [{ x: 5, y: 5, w: 30, h: 30, farbe: [0, 0, 0] }, ...[...Array(14)].map((_, i) => ({ x: 50 + i * 10, y: 12, w: 5, h: 16, farbe: hell }))]));
  assert.ok(kontrastSchaetzen(bild, { x: 0, y: 0, w: 200, h: 40 }) < 2);
});

test("Android: Zeilen mit Text in Unterelementen sind keine reinen Symbolknöpfe", () => {
  const xml = `<?xml version='1.0' ?><hierarchy rotation="0"><node class="android.widget.FrameLayout" package="a" bounds="[0,0][1080,2000]"><node class="android.widget.LinearLayout" package="a" clickable="true" enabled="true" bounds="[0,100][1080,300]"><node class="android.widget.TextView" package="a" text="Netzwerk und Internet" bounds="[50,120][600,180]" /></node><node class="android.widget.ImageButton" package="a" clickable="true" enabled="true" content-desc="Suche" bounds="[900,0][1050,100]" /></node></hierarchy>`;
  const m = androidMessung({ xml, dichte: 420, paket: "a" });
  assert.deepEqual(m.ziele.map((z) => [z.text, z.name]), [["Netzwerk und Internet", ""], ["", "Suche"]]);
});
