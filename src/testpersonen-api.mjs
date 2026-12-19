// LeifUI Live-Tester: Testpersonen als Baustein für UI-Tests (Playwright) und eigene Skripte.
//
//   import { pruefeSeite, erwarteTestperson, geraetProfil } from "../../leifui/src/testpersonen-api.mjs";
//   test.use(geraetProfil("handy").kontext);
//   test("Jonas findet die Suche", async ({ page }) => {
//     await page.goto("/");
//     const bericht = await pruefeSeite(page, { persona: "jonas-18", aufgaben: ["suche"] });
//     erwarteTestperson(bericht, { aufgabenGeloest: true, nichtRot: ["bedienen", "finden"] });
//   });
//
// Die Seite muss schon offen sein; die Funktion misst sie so, wie die Persona sie sieht.
// Mehrere Seiten derselben App: seitenVergleich([bericht1, bericht2, …]) aus testpersonen-regeln.mjs ergänzt „seiten-uneinheitlich“.
// Schnellstart und Beispiele: leifui/LIESMICH.md
import { personasLaden, personaVollstaendig, personaFuerAlter, bewerten, berichtMd, ampelZeile, regelCheck, minimalCheck, kennzahlenAus, weissraumAnteil, gestaltungSignatur, BEREICHE, AMPEL_ZEICHEN } from "./testpersonen-regeln.mjs";
import { momenteMessen } from "./testpersonen-momente.mjs";
import { ausrichtungPruefen, ausrichtungsKorrekturen } from "./ausrichtung-regeln.mjs";
import { formulareMessen } from "./formular-browser.mjs";
import { formularKorrekturen, formularPruefen } from "./formular-regeln.mjs";
import { farbmarkenMessen, ueberlaufMessen } from "./sehen-messen.mjs";
import { sehenKorrekturen } from "./sehen-regeln.mjs";
import { seitenName } from "./ausrichtung-lernen.mjs";
import { baselineVergleichen, blockierendeBefunde } from "./testpersonen-baseline.mjs";
import { seiteMessen, eindruckSeite, bannerSchliessen, aufgabeSimulieren, designErfassen, designAuswerten, ruhigWarten, axePruefen } from "./testpersonen-browser.mjs";

const HANDY_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const IPHONE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

/**
 * Geräteprofile: `geraet` für die Bewertung, `kontext` für Playwright (test.use / browser.newContext).
 * Breiten nach den häufigsten Geräteklassen; einhändig gilt für Handys (Hoober 2013: 49 %).
 */
export const GERAETE = {
  handy: { geraet: { id: "handy", breite: 390, hoehe: 844, eingabe: "daumen", einhaendig: true }, kontext: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: HANDY_UA } },
  "handy-klein": { geraet: { id: "handy-klein", breite: 360, hoehe: 780, eingabe: "daumen", einhaendig: true }, kontext: { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: HANDY_UA } },
  "handy-320": { geraet: { id: "handy-320", breite: 320, hoehe: 640, eingabe: "daumen", einhaendig: true }, kontext: { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: HANDY_UA } },
  iphone: { geraet: { id: "iphone", breite: 393, hoehe: 852, eingabe: "daumen", einhaendig: true }, kontext: { viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3, userAgent: IPHONE_UA } },
  tablet: { geraet: { id: "tablet", breite: 768, hoehe: 1024, eingabe: "daumen", einhaendig: false }, kontext: { viewport: { width: 768, height: 1024 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } },
  desktop: { geraet: { id: "desktop", breite: 1366, hoehe: 768, eingabe: "maus", einhaendig: false }, kontext: { viewport: { width: 1366, height: 768 } } },
};

/** Geräteprofil nach Name (siehe GERAETE). */
export function geraetProfil(name = "handy") {
  const g = GERAETE[name];
  if (!g) throw new Error(`Unbekanntes Gerät „${name}“. Möglich: ${Object.keys(GERAETE).join(", ")}`);
  return structuredClone(g);
}

/** Persona nach id („jonas-18“, „sara-30“) oder Alter (Zahl 12–90). */
export async function testperson(wer = "jonas-18") {
  if (typeof wer === "object") return personaVollstaendig(wer);
  if (/^\d+$/.test(String(wer))) return personaFuerAlter(Number(wer));
  const p = (await personasLaden()).personas.find((x) => x.id === wer);
  if (!p) throw new Error(`Unbekannte Persona „${wer}“. Vorhanden: ${(await personasLaden()).personas.map((x) => x.id).join(", ")} oder ein Alter`);
  return personaVollstaendig(p);
}

/** Leitet das Gerät aus der offenen Seite ab (Breite, Touch), wenn kein Profil angegeben ist. */
async function geraetAusSeite(page) {
  // Auf echten Geräten (Android-WebView) gibt es keine eingestellte Fenstergröße: aus der Seite lesen.
  const vp = page.viewportSize() || (await page.evaluate(() => ({ width: innerWidth, height: innerHeight })).catch(() => ({ width: 1366, height: 768 })));
  const touch = await page.evaluate(() => matchMedia("(pointer: coarse)").matches).catch(() => false);
  return { id: touch ? (vp.width >= 700 ? "tablet" : "handy") : "desktop", breite: vp.width, hoehe: vp.height, eingabe: touch ? "daumen" : "maus", einhaendig: touch && vp.width < 700 };
}

/**
 * Prüft die offene Seite aus Sicht einer Testperson.
 * @param {import("@playwright/test").Page} page  bereits geöffnete Seite
 * @param {object} o
 * @param {string|number|object} [o.persona]  id, Alter oder Persona-Objekt (Standard jonas-18)
 * @param {string|object} [o.geraet]  Profilname aus GERAETE oder Geräteobjekt; Standard: aus der Seite abgeleitet
 * @param {string[]} [o.aufgaben]  z. B. ["suche", "termin eintragen"]
 * @param {() => Promise<void>} [o.zuruecksetzen]  stellt vor jeder Aufgabe den Startzustand her (Standard: Seite neu laden)
 * @param {boolean} [o.eindruck]  erster Eindruck nach Reinecke (Standard true)
 * @param {"app"|"artikel"|"formular"} [o.typ]  Seitentyp erzwingen
 * @param {object} [o.ausrichtungStand]  Gelerntes zur Ausrichtung (standLaden()); ohne Angabe gelten feste Startwerte, damit Tests gleich bleiben
 */
export async function pruefeSeite(page, { persona = "jonas-18", geraet = null, aufgaben = [], zuruecksetzen = null, eindruck = true, typ = null, momente = true, tokens = null, baseline = null, axe = true, ausrichtungStand = null } = {}) {
  const p = await testperson(persona);
  const g = typeof geraet === "string" ? geraetProfil(geraet).geraet : geraet || (await geraetAusSeite(page));
  const start = page.url();
  await bannerSchliessen(page);
  await ruhigWarten(page);
  const ae = eindruck ? await eindruckSeite(page).catch(() => null) : null;
  const messung = await page.evaluate(seiteMessen);
  messung.aesthetik = ae ? { farbigkeit: ae.farbigkeit, komplexitaet: ae.komplexitaet } : null;
  const erfasst = await designErfassen(page, null, { tokens });
  Object.assign(messung, { gestaltung: erfasst.gestaltung, weissraum: erfasst.weissraum, design: erfasst.design });
  // Nur lesen: ausprobiert werden Formulare hier nie (leifui formular), damit ein Test keine Daten verändert.
  messung.farbmarken = await page.evaluate(farbmarkenMessen).catch(() => []);
  messung.ueberlaufStellen = messung.ueberlauf > 4 ? await page.evaluate(ueberlaufMessen).catch(() => []) : [];
  messung.formulare = await page.evaluate(formulareMessen).catch(() => null);
  // Barrierefreiheit mit axe-core (vor den Momenten, solange die Seite im Ausgangszustand ist).
  messung.axe = axe === false ? null : await axePruefen(page);
  // Momente (Menü, Tastatur, Fokus, Drücken); abschaltbar mit momente: false.
  const neuStart = zuruecksetzen || (async () => { await page.goto(start, { waitUntil: "load" }); await page.waitForTimeout(600); await bannerSchliessen(page); await ruhigWarten(page); });
  const mo = momente === false ? { momente: null, bilder: {} } : await momenteMessen(page, { reset: neuStart, handy: g.eingabe === "daumen", maus: g.eingabe !== "daumen" });
  messung.momente = mo.momente;
  messung.typ = typ || ae?.typ || "app";
  messung.aufgaben = [];
  for (const a of aufgaben) messung.aufgaben.push(await aufgabeSimulieren(page, start, a, p, g, { zuruecksetzen }));
  if (aufgaben.length && !zuruecksetzen) await page.goto(start, { waitUntil: "load" }).catch(() => {});
  Object.assign(messung, { ausrichtungStand, ausrichtungSeite: seitenName(start) });
  const ergebnis = bewerten(messung, p, g);
  const ausgerichtet = messung.gestaltung?.ausrichtung ? ausrichtungPruefen(messung.gestaltung.ausrichtung, { stand: ausrichtungStand, seite: seitenName(start) }) : null;
  // Konkrete Korrekturen und Bilder (PNG-Puffer, z. B. für testInfo.attach).
  const aus = await designAuswerten(page, erfasst, ergebnis, messung.ziele);
  const lauf = { url: start, titel: messung.titel, persona: p.id, geraet: g.id, aesthetik: messung.aesthetik, weissraum: messung.weissraum, signatur: gestaltungSignatur(messung.gestaltung), gestaltung: messung.gestaltung, design: messung.design, momente: messung.momente, momentBilder: mo.bilder, kennzahlen: kennzahlenAus(messung), korrekturen: [...aus.korrekturen, ...(ausgerichtet ? ausrichtungsKorrekturen(ausgerichtet) : []), ...formularKorrekturen(formularPruefen(messung.formulare, { touch: g.eingabe === "daumen" })), ...sehenKorrekturen(messung, { mindest: p.werte?.kontrastMin?.wert ?? 4.5 })], bildMarkiert: aus.markiert, bildBlick: aus.blick, aufgaben: messung.aufgaben, textAuszug: messung.text.slice(0, 2500), ergebnis };
  // Mit Baseline: jeder Befund trägt „neu“, „schlimmer“ oder „bekannt“; neueBefunde lässt einen Test gezielt scheitern.
  const baselineStand = baseline ? baselineVergleichen([lauf], baseline) : null;
  return { ...lauf, baselineStand, neueBefunde: baseline ? blockierendeBefunde([lauf]) : null, personaDaten: p, geraetDaten: g, ampel: ampelZeile(ergebnis.bereiche), regeln: regelCheck([lauf]), minimal: minimalCheck([lauf]), bericht: () => berichtMd([lauf], { personas: [p], regeln: regelCheck([lauf]), baseline: baselineStand }) };
}

/**
 * Prüft Erwartungen an ein Ergebnis von pruefeSeite und wirft einen gut lesbaren Fehler.
 * @param {object} bericht  Rückgabe von pruefeSeite
 * @param {object} e
 * @param {string[]} [e.nichtRot]  Bereiche ohne rote Ampel: wahrnehmen, verstehen, bedienen, finden, gewohnheit, gestaltung
 * @param {string[]} [e.gruen]  Bereiche, die grün sein müssen
 * @param {boolean|string[]} [e.aufgabenGeloest]  jede (oder jede genannte) Aufgabe gefunden, auch über Umweg
 * @param {boolean} [e.ohneUmweg]  jede Aufgabe ohne Umweg
 * @param {string[]} [e.keine]  Befundarten, die nicht vorkommen dürfen (z. B. ["ohne-namen", "kontrast"])
 * @param {number} [e.maxSekunden]  höchste geschätzte Zeit je Aufgabe
 */
export function erwarteTestperson(bericht, { nichtRot = [], gruen = [], aufgabenGeloest = false, ohneUmweg = false, keine = [], maxSekunden = null } = {}) {
  const fehler = [];
  const amp = bericht.ergebnis.bereiche;
  for (const b of [...nichtRot, ...gruen]) if (!BEREICHE[b]) throw new Error(`Unbekannter Bereich „${b}“. Möglich: ${Object.keys(BEREICHE).join(", ")}`);
  const befundeVon = (b) => bericht.ergebnis.befunde.filter((x) => BEREICHE[b].includes(x.art)).map((x) => `    ${x.schwere}: ${x.text}${x.vorschlag ? `\n      → ${x.vorschlag}` : ""}`);
  for (const b of nichtRot) if (amp[b].ampel === "rot") fehler.push(`${AMPEL_ZEICHEN.rot} Bereich „${b}“ ist rot:`, ...befundeVon(b));
  for (const b of gruen) if (amp[b].ampel !== "gruen" && amp[b].ampel !== "offen") fehler.push(`${AMPEL_ZEICHEN[amp[b].ampel]} Bereich „${b}“ ist nicht grün:`, ...befundeVon(b));
  for (const a of bericht.aufgaben || []) {
    const weg = a.schritte.map((s) => s.text || s.name).join(" → ") || "kein Schritt";
    const pruefen = aufgabenGeloest === true || (Array.isArray(aufgabenGeloest) && aufgabenGeloest.includes(a.aufgabe));
    if (pruefen && !a.ergebnis.startsWith("gefunden")) fehler.push(`Aufgabe „${a.aufgabe}“: ${a.ergebnis} (${weg})`);
    else if (ohneUmweg && a.ergebnis.includes("Umweg")) fehler.push(`Aufgabe „${a.aufgabe}“ nur über Umweg (${weg})`);
    if (maxSekunden && a.zeit > maxSekunden) fehler.push(`Aufgabe „${a.aufgabe}“ dauert geschätzt ${a.zeit} s (Grenze ${maxSekunden} s)`);
  }
  for (const art of keine) for (const x of bericht.ergebnis.befunde.filter((y) => y.art === art)) fehler.push(`Befund „${art}“: ${x.text}${x.beispiele?.length ? ` – z. B. ${x.beispiele.slice(0, 3).join(", ")}` : ""}`);
  if (fehler.length) {
    const p = bericht.personaDaten;
    throw new Error(`Testperson ${p?.name || bericht.persona} (${p?.alter ?? "?"}) · ${bericht.geraet} · ${bericht.ampel}\n${fehler.join("\n")}`);
  }
  return bericht;
}

/**
 * Hybride Handy-Apps (Capacitor, Cordova, Ionic, WebView) auf einem echten Android-Gerät oder Emulator.
 * Voraussetzungen: adb sieht das Gerät (`adb devices`), die App ist installiert und ihre WebView ist
 * debugbar (Debug-Build; Capacitor schaltet das dort selbst ein). Rein native Oberflächen (Jetpack Compose,
 * SwiftUI) erreicht Playwright nicht; dafür bräuchte es Appium (siehe KONZEPT.md).
 * @returns {{ page, geraet, schliessen: () => Promise<void> }}
 */
export async function androidSeite({ paket, playwright = null, starten = true, seriell = process.env.LEIFUI_ANDROID_SERIELL || null } = {}) {
  if (!paket) throw new Error("androidSeite: Paketname fehlt (z. B. com.beispiel.app).");
  if (!/^[A-Za-z][\w]*(\.[A-Za-z][\w]*)+$/.test(paket)) throw new Error(`androidSeite: ungültiger Paketname „${String(paket).slice(0, 60)}“.`);
  const { _android } = playwright || (await import("@playwright/test"));
  const geraete = await _android.devices();
  if (!geraete.length) throw new Error("Kein Android-Gerät gefunden. Gerät per USB mit USB-Debugging verbinden oder Emulator starten, dann `adb devices` prüfen.");
  const device = seriell ? geraete.find((g) => g.serial() === seriell) : geraete[0];
  if (!device) throw new Error(`Gerät ${seriell} nicht gefunden. Vorhanden: ${geraete.map((g) => g.serial()).join(", ")}.`);
  if (starten) await device.shell(`monkey -p ${paket} -c android.intent.category.LAUNCHER 1`);
  const webview = await device.webView({ pkg: paket }, { timeout: 30000 }).catch(() => {
    throw new Error(`Keine debugbare WebView von ${paket}. Debug-Build installieren oder WebView.setWebContentsDebuggingEnabled(true) setzen.`);
  });
  const page = await webview.page();
  await page.waitForLoadState("load").catch(() => {});
  const g = await geraetAusSeite(page);
  return { page, geraet: { ...g, id: "android", eingabe: "daumen", einhaendig: g.breite < 700 }, modell: device.model(), schliessen: () => device.close() };
}
export { seitenVergleich } from "./testpersonen-regeln.mjs";
export { baselineErstellen, baselineVergleichen, blockierendeBefunde } from "./testpersonen-baseline.mjs";
