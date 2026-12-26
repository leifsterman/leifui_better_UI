import { test } from "node:test";
import assert from "node:assert/strict";
import { silben, lesbarkeit, zeigezeit, suchzeit, bewerten as bewertenMitVorbildern, personasLaden, personaFuerAlter, personaVollstaendig, verstaendnis, buntheit, buntheitStufe, duft, GEFAEHRLICH, MM_PRO_PX, piaacFuerAlter, reineckeMerkmale, reineckeModell, quadtreeBlaetter, vergleichen, kalibrieren, kiAuftrag, kiAntwortLesen, KI_SCHEMA, berichtMd, scrollzeit, BANNER_ABLEHNEN, bereicheBewerten, ampelZeile, BEREICHE, blickfolge, suchSchritt, MENUE, kiPruefen, bereichVonArt, wirkung, kernaufgabe, regelCheck, variantenRangliste, fastBuendig, tabu, bunteFarben, weissraumAnteil, gestaltungSignatur, seitenVergleich, kritikPruefen } from "../src/testpersonen-regeln.mjs";

// Diese Tests prüfen die Regeln selbst: ohne Gelerntes aus guten Apps (das hat eigene Tests in leifui-vorbilder.test.mjs).
const bewerten = (messung, persona, geraet, optionen = {}) => bewertenMitVorbildern(messung, persona, geraet, { vorbilder: null, ...optionen });

const { personas, quellen } = await personasLaden();
const jonas = personas.find((p) => p.id === "jonas-18");
const sara = personas.find((p) => p.id === "sara-30");
const handy = jonas.geraete[0];
const desktop = sara.geraete.find((g) => g.id === "desktop");

const saubereMessung = () => ({
  vw: 390, vh: 844, ladezeitMs: 800, ueberlauf: 0, woerterOben: 20,
  text: "Plane deinen Tag. Trag Termine ein. Hak Aufgaben ab. Alles bleibt auf dem Handy. Du kannst sofort los. Es kostet nichts.",
  ziele: [{ selektor: "button.los", text: "Jetzt starten", name: "", x: 20, y: 600, w: 350, h: 56 }],
  schriften: [{ px: 16, zeichen: 120 }], kontraste: [{ text: "Plane", verhaeltnis: 12, gross: false }],
});

test("Personas: 18 und 30 Jahre, jede Literaturangabe hat eine Quelle", () => {
  assert.equal(jonas.alter, 18);
  assert.equal(sara.alter, 30);
  for (const p of personas) for (const [name, w] of Object.entries(p.werte)) {
    assert.ok(typeof w.wert === "number", `${p.id}.${name}`);
    assert.ok(w.quelle === "annahme" ? w.begruendung : quellen[w.quelle], `${p.id}.${name} ohne belegte Quelle`);
  }
});

test("Silben und Lesbarkeit deutscher Texte", () => {
  assert.equal(silben("Haus"), 1);
  assert.equal(silben("Kalender"), 3);
  assert.equal(lesbarkeit("Zu kurz.").genug, false);
  const leicht = lesbarkeit(saubereMessung().text + " Der Hund ist da. Die Sonne scheint hell.");
  const schwer = lesbarkeit("Die synchronisationsbedingte Konfliktauflösung berücksichtigt kalenderübergreifende Abhängigkeitsbeziehungen, Wiederholungsregeln sowie benutzerdefinierte Prioritätseinstellungen vollständig automatisiert. Infolgedessen ermöglicht die Planungsinfrastruktur eine kontinuierliche Optimierung individueller Arbeitsabläufe.");
  assert.ok(leicht.flesch > schwer.flesch);
  assert.ok(schwer.wienerSachtext > leicht.wienerSachtext);
});

test("FFitts: kleines Ziel braucht mit dem Finger länger als mit der Maus", () => {
  const klein = 24;
  assert.ok(zeigezeit(300, klein, { eingabe: "daumen" }) > zeigezeit(300, klein, { eingabe: "maus" }));
  assert.ok(zeigezeit(300, 9.2 / MM_PRO_PX, { eingabe: "daumen" }) < zeigezeit(300, klein, { eingabe: "daumen" }));
  assert.ok(suchzeit(31) >= 1 && suchzeit(3) < 1);
});

test("saubere Handyseite ergibt für Jonas keinen Befund", () => {
  const e = bewerten(saubereMessung(), jonas, handy);
  assert.deepEqual(e.befunde, []);
  assert.equal(e.punkte, 100);
});

test("kleine Symbolknöpfe oben treffen Jonas, nicht Sara am Desktop", () => {
  const m = saubereMessung();
  m.ziele.push(...Array.from({ length: 6 }, (_, i) => ({ selektor: `button.s${i}`, text: "", name: "Menü", x: 10 + i * 30, y: 8, w: 28, h: 28 })));
  const j = bewerten(m, jonas, handy).befunde.map((b) => b.art);
  assert.ok(j.includes("zielgroesse") && j.includes("daumenzone") && j.includes("nur-symbol"));
  const s = bewerten({ ...m, vw: 1366, vh: 768 }, sara, desktop).befunde.map((b) => b.art);
  assert.ok(!s.includes("zielgroesse") && !s.includes("daumenzone"));
});

test("Altersmodell: jede Quelle existiert, Ältere brauchen mehr Kontrast, Schrift und Zielgröße", () => {
  for (const a of [12, 18, 30, 45, 70, 90]) {
    const p = personaFuerAlter(a);
    for (const [name, x] of Object.entries(p.werte)) assert.ok(x.quelle === "annahme" ? x.begruendung : quellen[x.quelle], `alter-${a}.${name}: ${x.quelle}`);
  }
  const jung = personaFuerAlter(18), alt = personaFuerAlter(70);
  assert.ok(alt.werte.kontrastMin.wert > jung.werte.kontrastMin.wert);
  assert.ok(alt.werte.schriftMinPx.wert > jung.werte.schriftMinPx.wert);
  assert.ok(alt.werte.zielMinMm.wert >= jung.werte.zielMinMm.wert);
  assert.ok(alt.werte.fittsFaktor.wert > 1 && alt.werte.woerterProMinute.wert < 238);
  assert.equal(jung.geraete[0].id, "handy");
  assert.equal(personaVollstaendig(sara).werte.kontrastMin.wert, 4.5);
});

test("Verständnis: Ältere stolpern über mehr Anglizismen als Jüngere", () => {
  const text = "Mit dem Login öffnest du dein Dashboard. Der Sync per API läuft im Hintergrund. Die EZB und das BGB sind egal.";
  assert.deepEqual(verstaendnis(text, 1).fremd, ["api"]);
  assert.ok(verstaendnis(text, 3).fremd.includes("login") && verstaendnis(text, 3).fremd.includes("dashboard"));
  assert.deepEqual(verstaendnis(text, 1).kuerzel, ["EZB", "BGB"]);
});

test("Buntheit: Grau ist kaum bunt, Rot-Grün-Wechsel sehr bunt", () => {
  const grau = new Uint8Array(400 * 4).fill(128);
  const bunt = new Uint8Array(400 * 4).map((_, i) => (i % 4 === 3 ? 255 : (Math.floor(i / 16) % 2 ? [255, 0, 0][i % 4] : [0, 200, 0][i % 4]) ?? 0));
  assert.equal(buntheitStufe(buntheit(grau)), "kaum bunt");
  assert.ok(buntheit(bunt) > 82);
});

test("Informationsduft: direkter Treffer schlägt Synonym, Synonym schlägt nichts", () => {
  const woerter = ["termin", "eintragen"];
  assert.ok(duft({ text: "Termin eintragen", name: "" }, woerter) > duft({ text: "Neu", name: "Kalender" }, woerter));
  assert.ok(duft({ text: "", name: "Kalender" }, woerter) > 0);
  assert.equal(duft({ text: "Impressum", name: "" }, woerter), 0);
  assert.ok(GEFAEHRLICH.test("Jetzt kaufen") && !GEFAEHRLICH.test("Termin eintragen"));
  assert.ok(GEFAEHRLICH.test("Abo kündigen") && !GEFAEHRLICH.test("Ankündigungen") && !GEFAEHRLICH.test("Neue Ankündigung"));
  for (const t of ["Vertragskündigung", "Abokündigung", "Log out", "Alles leeren", "Clear all", "Reset all data", "Bestellung aufgeben", "Kauf bestätigen", "Konto deaktivieren", "Konto schließen", "Auszahlen"]) assert.ok(GEFAEHRLICH.test(t), t);
  for (const t of ["Einkaufsliste", "Neue Aufgabe", "Leerzeichen", "Preset wählen", "Logbuch"]) assert.ok(!GEFAEHRLICH.test(t), t);
  // Versteckte Hinweise: Stil-Klassen und Passwort-Links bleiben erreichbar, camelCase-Löschknöpfe nicht.
  for (const z of [{ text: "Termin eintragen", hinweis: "button reset pa2" }, { text: "Passwort vergessen?", hinweis: "reset password" }, { text: "×", hinweis: "modal close" }, { text: "Umkreis", hinweis: "entfernung filter" }]) assert.equal(tabu(z), false, z.hinweis);
  for (const z of [{ text: "❌", hinweis: "EventList deleteButton a1b2c" }, { text: "x", hinweis: "" }, { text: "Weg", hinweis: "btnRemove" }]) assert.equal(tabu(z), true, z.hinweis || z.text);
});

test("Gewohnheiten: Ältere vermissen Hilfe, Jüngere die Leiste unten und Ausprobieren ohne Konto", () => {
  const m = saubereMessung();
  m.ziele.push(...Array.from({ length: 8 }, (_, i) => ({ selektor: `a.l${i}`, text: `Bereich ${i}`, name: "", x: 20, y: 300 + i * 50, w: 350, h: 48 })));
  m.muster = { suche: false, hilfe: false, passwortOben: true, navUnten: false, nurVersteckteNavigation: false, ueberdeckung: 0 };
  const jung = bewerten(m, personaVollstaendig(jonas), handy).befunde.map((b) => b.art);
  assert.ok(jung.includes("gewohnheit-navigation") && jung.includes("gewohnheit-konto-zuerst") && !jung.includes("gewohnheit-hilfe"));
  const alt = personaFuerAlter(72);
  const altB = bewerten(m, alt, alt.geraete[1]).befunde;
  assert.ok(altB.some((b) => b.art === "gewohnheit-hilfe"));
  assert.ok(altB.every((b) => b.sicht && b.vorschlag), "jeder Befund hat Ich-Sicht und Vorschlag");
});

// Bildhilfe: RGBA-Fläche breite × hoehe, gefüllt mit einer Farbe, optional mit Rechtecken.
const flaeche = (breite, hoehe, farbe, rechtecke = []) => {
  const px = new Uint8Array(breite * hoehe * 4);
  for (let y = 0; y < hoehe; y++) for (let x = 0; x < breite; x++) {
    const r = rechtecke.find((q) => x >= q.x && x < q.x + q.b && y >= q.y && y < q.y + q.h);
    px.set([...(r ? r.farbe : farbe), 255], (y * breite + x) * 4);
  }
  return px;
};

test("PIAAC: jüngere lesen besser, Textziel wird mit dem Anteil schwacher Leser strenger", () => {
  assert.deepEqual([piaacFuerAlter(18).mittel, piaacFuerAlter(30).mittel, piaacFuerAlter(70).mittel], [279, 275, 255]);
  assert.ok(personaFuerAlter(18).werte.wienerSachtextMax.wert > personaFuerAlter(60).werte.wienerSachtextMax.wert);
  assert.equal(personaVollstaendig(jonas).werte.anteilSchwacheLeser.wert, 15);
});

test("Reinecke-Modell: weiße leere Seite wirkt farblos und einfach, bunte volle Seite farbiger und komplexer", () => {
  const leer = flaeche(128, 96, [255, 255, 255]);
  const bloecke = Array.from({ length: 12 }, (_, i) => ({ x: 4 + (i % 4) * 31, y: 4 + Math.floor(i / 4) * 31, b: 26, h: 26, farbe: [[220, 40, 40], [40, 160, 60], [250, 200, 0]][i % 3] }));
  const voll = flaeche(128, 96, [255, 255, 255], bloecke);
  const mLeer = reineckeMerkmale(leer, 128, 96, {}), mVoll = reineckeMerkmale(voll, 128, 96, { textFlaeche: 150000, textGruppen: 40, bildBereiche: 6 });
  const a = reineckeModell(mLeer), b = reineckeModell(mVoll);
  assert.ok(b.farbigkeit > a.farbigkeit, `${b.farbigkeit} > ${a.farbigkeit}`);
  assert.ok(b.komplexitaet > a.komplexitaet + 2, `${b.komplexitaet} > ${a.komplexitaet}`);
  assert.ok(mVoll.xyBlaetter >= 10 && mLeer.xyBlaetter === 0);
  assert.ok(quadtreeBlaetter(voll, 128, 96) > quadtreeBlaetter(leer, 128, 96));
  assert.ok(Math.abs(mLeer.w3c.white - 1) < 1e-9);
});

test("Eindruck: Abstand zur Lieblingsfarbigkeit des Alters entscheidet", () => {
  const m = { ...saubereMessung(), aesthetik: { farbigkeit: 3.5, komplexitaet: 4 } };
  const alt = personaFuerAlter(60), mittel = personaFuerAlter(35);
  assert.equal(bewerten(m, alt, alt.geraete[0]).befunde.find((b) => b.art === "farblos")?.schwere, "mittel");
  assert.ok(!bewerten(m, mittel, mittel.geraete[0]).befunde.some((b) => b.art === "farblos")); // 5,6 − 2,5 = 3,1 < 3,5
  const unruhig = { ...m, aesthetik: { farbigkeit: 6, komplexitaet: 7 } };
  assert.equal(bewerten(unruhig, alt, alt.geraete[0]).befunde.find((b) => b.art === "unruhe")?.schwere, "hoch");
});

test("Seitentyp Artikel: Lesezeit ist kein Geduldsproblem; Vergleich zeigt behobene Befunde", () => {
  const m = { ...saubereMessung(), woerterOben: 900, ladezeitMs: 800 };
  const ged = bewerten(m, jonas, handy).befunde.find((b) => b.art === "geduld");
  assert.ok(ged);
  assert.equal(ged.schwere, "hoch");
  const mittel = bewerten({ ...saubereMessung(), woerterOben: 150, ladezeitMs: 900 }, jonas, handy).befunde.find((b) => b.art === "geduld");
  assert.equal(mittel?.schwere, "mittel");
  assert.ok(!bewerten({ ...m, typ: "artikel" }, jonas, handy).befunde.some((b) => b.art === "geduld"));
  const lauf = (ergebnis) => ({ url: "u", persona: "jonas-18", geraet: "handy", ergebnis });
  const [v] = vergleichen([lauf(bewerten(saubereMessung(), jonas, handy))], { laeufe: [lauf(bewerten(m, jonas, handy))] });
  assert.ok(v.punkte > 0 && v.behoben.includes("geduld") && !v.hinzu.length);
});

test("Kalibrierung: Zeitfaktor, Abweichung des Eindrucks und neue Fachwörter werden vorgeschlagen", () => {
  const simulation = {
    personas: [{ id: "jonas-18", alter: 18 }, { id: "alter-70", alter: 70 }],
    eindruecke: { s: { farbigkeit: 3, komplexitaet: 4 } },
    laeufe: [
      { url: "s", persona: "jonas-18", geraet: "handy", aufgaben: [{ aufgabe: "anmelden", ergebnis: "gefunden", zeit: 5 }] },
      { url: "s", persona: "alter-70", geraet: "handy", aufgaben: [{ aufgabe: "anmelden", ergebnis: "gefunden", zeit: 6 }] },
    ],
  };
  const k = kalibrieren(simulation, [
    { seite: "s", alter: 19, geraet: "handy", aufgabe: "anmelden", erfolg: true, sekunden: 10, unverstanden: ["Web-App", "login"], farbigkeit: 5, komplexitaet: 4 },
    { seite: "s", alter: 68, geraet: "handy", aufgabe: "anmelden", erfolg: false, sekunden: 60 },
  ]);
  assert.equal(k.zeitFaktor, 2);
  assert.equal(k.aufgabenUebereinstimmung, 50);
  assert.equal(k.farbigkeitAbweichung, 2);
  assert.ok(k.vorschlaege.some((v) => v.includes("web-app") && v.includes("Stufe 1")));
  assert.ok(!k.vorschlaege.some((v) => v.includes("„login“")), "bekannte Wörter nicht erneut vorschlagen");
  assert.equal(k.zeilen[1].lauf, "alter-70");
});

test("KI-Stufe: Auftrag enthält Rolle, Gerät, Text und Befunde; Antwort wird aus allen Formen gelesen", () => {
  const lauf = { url: "lokal /landing", titel: "Leifplanner", geraet: "handy", bild: "x.png", textAuszug: "Plane deinen Tag.", aufgaben: [{ aufgabe: "anmelden", ergebnis: "gefunden" }],
    ergebnis: bewerten({ ...saubereMessung(), ladezeitMs: 5000 }, jonas, handy) };
  const { system, prompt } = kiAuftrag(lauf, personaVollstaendig(jonas));
  assert.ok(system.includes("Jonas, 18") && system.includes("mit einer Hand"));
  assert.ok(prompt.includes("Plane deinen Tag.") && prompt.includes("Laden dauert") && prompt.includes("angehängte Bild"));
  const antwort = { eindruck: "Sieht leer aus.", verstanden: [], unklar: ["Sync"], wuerdeAufgeben: false, grund: "", vorschlaege: [], kritik: [] };
  assert.deepEqual(kiAntwortLesen({ type: "result", structured_output: antwort }), antwort);
  assert.deepEqual(kiAntwortLesen({ type: "result", result: "Hier:\n" + JSON.stringify(antwort) }), antwort);
  assert.equal(kiAntwortLesen("kein json"), null);
  assert.deepEqual(KI_SCHEMA.required.toSorted(), Object.keys(antwort).toSorted());
  assert.ok(prompt.includes("UI-Designerin"));
  // Designkritik: nur Punkte mit Stelle im Bild, Ränder gekappt.
  const k = kritikPruefen([{ kategorie: "layout", schwere: "mittel", problem: "Knopf geht unter", vorschlag: "größer", x: 90, y: 10, b: 30, h: 5 }, { problem: "ohne Stelle", x: NaN, y: 0, b: 1, h: 1 }, { problem: "außerhalb", x: 120, y: 0, b: 1, h: 1 }]);
  assert.equal(k.length, 1); assert.equal(k[0].b, 10);
  assert.equal(kiPruefen({ ...antwort, kritik: [{ problem: "x", x: 0, y: 0, b: 5, h: 5 }] }, "").kritik.length, 1);
});

test("Öffentlicher Bericht: keine lokalen Adressen, mit Methode und Quellen", () => {
  const l = { url: "lokal /landing", persona: "jonas-18", geraet: "handy", ergebnis: bewerten(saubereMessung(), jonas, handy) };
  const md = berichtMd([l], { personas: [jonas], oeffentlich: true });
  assert.ok(!md.includes("lokal") && md.includes("/landing"));
  assert.ok(md.includes("**Methode:**") && md.includes("Reinecke"));
});

test("Duft nach echtem Test: Wortanfang statt Teilwort, versteckte Hinweise, Cookie-Hinweis nur ablehnen", () => {
  assert.equal(duft({ text: "Hotel gebucht? Betrugsversuche bei WhatsApp" }, ["suche"]), 0); // früher falscher Treffer
  assert.equal(duft({ text: "Suchbegriff" }, ["suche"]), 1);
  assert.equal(duft({ text: "Kon­takt" }, ["kontakt"]), 2);
  assert.equal(duft({ text: "", hinweis: "header buttons search toggle" }, ["suche"]), 1);
  assert.equal(duft({ text: "Wie lautet Ihre E-Mail-Adresse?" }, ["kontakt"]), 0);
  assert.equal(duft({ text: "Neue Heizung? Aktuelle Gesetze, Förderungen und Kontakt zu Beratern" }, ["kontakt"]), 1); // langer Anrisstext halb
  assert.equal(scrollzeit(500, 768), 0);
  assert.equal(scrollzeit(3186, 768), 4);
  for (const ja of ["Nur notwendige Cookies", "Alle ablehnen", "Ablehnen", "Reject all", "Nur essenzielle Cookies akzeptieren"]) assert.ok(BANNER_ABLEHNEN.test(ja), ja);
  for (const nein of ["Alle akzeptieren", "Zustimmen", "Accept all", "Einstellungen", "Akzeptieren und schließen"]) assert.ok(!BANNER_ABLEHNEN.test(nein), nein);
});

test("Ampel je Bereich: rot bei schwerem, gelb bei mittlerem Befund, Finden ohne Aufgaben offen", () => {
  const b = bereicheBewerten([{ art: "kontrast", schwere: "hoch" }, { art: "fachwoerter", schwere: "mittel" }, { art: "daumenzone", schwere: "niedrig" }], false);
  assert.deepEqual(Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.ampel])), { wahrnehmen: "rot", verstehen: "gelb", bedienen: "gruen", finden: "offen", gewohnheit: "gruen", momente: "gruen", gestaltung: "gruen" });
  assert.equal(ampelZeile(b), "🔴🟡🟢⚪🟢🟢🟢");
  assert.equal(bereicheBewerten([{ art: "auswahl", schwere: "niedrig" }, { art: "zielgroesse", schwere: "niedrig" }]).bedienen.ampel, "gelb");
  // Jede Befundart, für die es eine Ich-Sicht gibt, gehört zu einem Bereich.
  const alle = Object.values(BEREICHE).flat();
  assert.equal(new Set(alle).size, alle.length);
  assert.ok(bewerten(saubereMessung(), jonas, handy).bereiche.finden);
});

test("Suchmodell: erwartete Orte zuerst, erstes deutliches Ziel, Umweg über Synonym, Menü als letzte Hoffnung", () => {
  const ziele = [
    { text: "Start", ort: "kopf", x: 0, y: 10 }, { text: "Wetter", ort: "bildschirm", x: 0, y: 300 },
    { text: "Neuigkeiten", ort: "unten", x: 0, y: 1500 }, { text: "Impressum", ort: "fuss", x: 0, y: 3000 }, { text: "Kontakt", ort: "fuss", x: 120, y: 3000 },
  ];
  assert.deepEqual(blickfolge(ziele, ["kontakt"]).map((z) => z.text), ["Impressum", "Kontakt", "Start", "Wetter", "Neuigkeiten"]);
  const k = suchSchritt(ziele, ["kontakt"], { vh: 768 });
  assert.equal(k.ziel.text, "Kontakt"); assert.equal(k.angesehen, 2); assert.ok(k.deutlich);
  assert.equal(k.zeit, 0.6 + scrollzeit(3000, 768));
  const s = suchSchritt(ziele.filter((z) => z.text !== "Kontakt"), ["kontakt"], { vh: 768 });
  assert.equal(s.ziel.text, "Impressum"); assert.equal(s.deutlich, false); assert.equal(s.angesehen, 4); // ganzer Durchgang, dann Synonym
  assert.equal(suchSchritt(ziele, ["export"], { vh: 768 }).ziel, null);
  assert.ok(MENUE.test("Menü öffnen") && MENUE.test("Mehr") && !MENUE.test("Mehr erfahren über Kalender"));
});

test("KI-Antworten: Stellen, die nicht auf der Seite stehen, werden als unbelegt getrennt", () => {
  const a = kiPruefen({ eindruck: "", verstanden: [], unklar: ["„Sync“ (was ist das?)", "Zur Web-App ↗", "Quantenplaner"] }, "Daten mit Sync abgleichen. Zur Web-App");
  assert.deepEqual(a.unklar, ["„Sync“ (was ist das?)", "Zur Web-App ↗"]);
  assert.deepEqual(a.unbelegt, ["Quantenplaner"]);
  assert.equal(kiPruefen(null, "x"), null);
});

test("UI-Test-Schnittstelle: Geräteprofile und lesbare Fehlermeldung", async () => {
  const { geraetProfil, erwarteTestperson, GERAETE } = await import("../src/testpersonen-api.mjs");
  assert.equal(geraetProfil("handy").kontext.isMobile, true);
  assert.equal(geraetProfil("desktop").geraet.eingabe, "maus");
  assert.throws(() => geraetProfil("toaster"), /Möglich: handy/);
  for (const g of Object.values(GERAETE)) assert.equal(g.geraet.breite, g.kontext.viewport.width);
  const ergebnis = bewerten({ ...saubereMessung(), kontraste: Array.from({ length: 5 }, () => ({ verhaeltnis: 2, text: "grau" })) }, jonas, handy);
  const bericht = { persona: "jonas-18", geraet: "handy", ampel: ampelZeile(ergebnis.bereiche), personaDaten: jonas, ergebnis,
    aufgaben: [{ aufgabe: "suche", ergebnis: "gefunden", zeit: 3, schritte: [{ text: "Suche" }] }, { aufgabe: "kontakt", ergebnis: "verloren", zeit: 9, schritte: [{ text: "Start" }] }] };
  assert.throws(() => erwarteTestperson(bericht, { nichtRot: ["wahrnehmen"] }), (e) => /Jonas \(18\) · handy/.test(e.message) && /„wahrnehmen“ ist rot/.test(e.message) && /→ /.test(e.message));
  assert.doesNotThrow(() => erwarteTestperson(bericht, { aufgabenGeloest: ["suche"], nichtRot: ["bedienen"] }));
  assert.throws(() => erwarteTestperson(bericht, { aufgabenGeloest: true }), /„kontakt“: verloren \(Start\)/);
  assert.throws(() => erwarteTestperson(bericht, { maxSekunden: 5 }), /9 s/);
  assert.throws(() => erwarteTestperson(bericht, { nichtRot: ["design"] }), /Unbekannter Bereich/);
});

test("Eine Sache hervorheben: mehr als zwei auffällige Reize oder keiner wird gemeldet", () => {
  const mit = (laut, bewegt = 0) => bewerten({ ...saubereMessung(), ziele: Array.from({ length: 6 }, (_, i) => ({ text: `K${i}`, name: "", x: 0, y: i * 60, w: 200, h: 48, selektor: "button" })), hervorhebung: { laut, bewegt } }, jonas, handy).befunde;
  assert.ok(!mit(["Los"]).some((b) => /hervorhebung|hauptaktion/.test(b.art)));
  assert.ok(!mit(["Los", "Mehr"]).some((b) => /hervorhebung|hauptaktion/.test(b.art)));
  assert.equal(mit(["A", "B"], 1).find((b) => b.art === "zu-viele-hervorhebungen")?.schwere, "mittel");
  assert.equal(mit(["A", "B", "C", "D", "E"]).find((b) => b.art === "zu-viele-hervorhebungen")?.schwere, "hoch");
  assert.ok(mit([]).some((b) => b.art === "keine-hauptaktion"));
  assert.equal(bereichVonArt("zu-viele-hervorhebungen"), "verstehen");
});

test("Nutzen vor Politur: Finden wiegt dreifach, Geschmack halb; Kernaufgabe ist die erste Aufgabe", () => {
  assert.equal(wirkung({ art: "aufgabe-verloren", schwere: "hoch" }), 3 * wirkung({ art: "kontrast", schwere: "hoch" }));
  assert.equal(wirkung({ art: "unruhe", schwere: "hoch" }), wirkung({ art: "kontrast", schwere: "hoch" }) / 2);
  const l = { url: "u", persona: "jonas-18", geraet: "handy", aufgaben: [{ aufgabe: "termin", ergebnis: "verloren", zeit: 9, schritte: [] }, { aufgabe: "suche", ergebnis: "gefunden", zeit: 2, schritte: [] }],
    ergebnis: bewerten({ ...saubereMessung(), aesthetik: { farbigkeit: 6, komplexitaet: 7 }, aufgaben: [{ aufgabe: "termin", ergebnis: "verloren", zeit: 9, schritte: [] }] }, jonas, handy) };
  assert.equal(kernaufgabe(l).aufgabe, "termin");
  const md = berichtMd([l], { personas: [jonas], regeln: regelCheck([l]) });
  assert.ok(md.includes("**Kernaufgabe „termin“:** ❌") && md.includes("_(Politur)_"));
  assert.match(md, /Parametrisierte Heuristik/);
  assert.match(md, /Menschen gleichen Alters unterscheiden sich erheblich/);
  assert.match(md, /echten Menschen/);
  // Der Vorschlag zur verlorenen Aufgabe steht vor der Politur.
  assert.ok(md.indexOf("Den gesuchten Weg") > 0 && md.indexOf("Den gesuchten Weg") < md.indexOf("Geschmack und Modellwerte"));
});

test("Sechs-Regeln-Check und Varianten-Rangliste", () => {
  const lauf = (url, ergebnisAufgabe, extra = {}) => { const aufgaben = [{ aufgabe: "suche", ergebnis: ergebnisAufgabe, zeit: 3, schritte: [] }]; return { url, persona: "jonas-18", geraet: "handy", aufgaben, ergebnis: bewerten({ ...saubereMessung(), aufgaben, ...extra }, jonas, handy) }; };
  const a = lauf("a", "verloren"), b = lauf("b", "gefunden"), c = lauf("c", "gefunden", { hervorhebung: { laut: ["1", "2", "3", "4", "5"], bewegt: 0 } });
  const r = regelCheck([a, b, c], { varianten: 3, echtePersonen: 1 });
  assert.deepEqual(r.map((x) => x.stand), ["problem", "gut", "problem", "offen", "prüfen", "gut"]);
  assert.match(r[0].text, /2 von 3/);
  assert.deepEqual(variantenRangliste([a, b, c]).map((v) => v.url), ["b", "c", "a"]);
  assert.equal(regelCheck([b]).find((x) => x.regel === "Zahlen statt Meinungen").stand, "offen");
  const [v] = vergleichen([{ ...b, url: "a" }], { laeufe: [a] });
  assert.ok(v.ampeln.some((x) => x.startsWith("finden 🔴→")) && v.aufgaben[0].startsWith("suche verloren→gefunden"));
});

test("Gestaltung: uneinheitliche Knöpfe, Schattenrichtung, Ausrichtung, Farben, Weißraum", () => {
  const knopf = (stil, text) => ({ stil, text });
  const ruhig = { knoepfe: [knopf("r8 h44 f16 w600 bg#2255ff b0", "Los"), knopf("r8 h44 f16 w600 bg#2255ff b0", "Weiter"), knopf("r8 h44 f16 w400 bg- b1", "Abbrechen")],
    schatten: [{ x: 0, y: 2, unschaerfe: 4 }, { x: 0, y: 4, unschaerfe: 8 }], kanten: [16, 16, 16, 32, 32], farben: [{ farbe: "#ffffff", flaeche: 900000 }, { farbe: "#2255ff", flaeche: 20000 }, { farbe: "#222222", flaeche: 30000 }],
    schriftgroessen: [14, 16, 20, 28], schriftarten: ["inter"], abstaende: Array.from({ length: 30 }, (_, i) => [4, 8, 16, 24][i % 4]), eng: 0, endlos: 0, flaeche: 390 * 844 };
  const arten = (g, weissraum = 0.6) => bewerten({ ...saubereMessung(), gestaltung: g, weissraum }, jonas, handy).befunde.filter((b) => bereichVonArt(b.art) === "gestaltung").map((b) => b.art);
  assert.deepEqual(arten(ruhig), []);
  const wild = { ...ruhig,
    knoepfe: ["r0", "r4", "r8", "r12", "r20", "r99"].map((r, i) => knopf(`${r} h${40 + i * 4} f16 w600 bg#${["ff0000", "00aa00", "0000ff", "ff9900", "aa00ff", "00cccc"][i]} b0`, `K${i}`)),
    schatten: [{ x: 0, y: 4, unschaerfe: 8 }, { x: 0, y: -4, unschaerfe: 8 }, { x: 3, y: 3, unschaerfe: 6 }, { x: -3, y: 3, unschaerfe: 6 }, { x: 0, y: 12, unschaerfe: 24 }],
    kanten: [16, 18, 40, 43, 80, 81], farben: [{ farbe: "#ffffff", flaeche: 500000 }, ...["#ff0000", "#00aa00", "#0000ff", "#ff9900", "#aa00ff", "#00cccc", "#ff66cc"].map((farbe) => ({ farbe, flaeche: 30000 }))],
    schriftgroessen: [10, 11, 12, 13, 14, 15, 17, 19, 22], schriftarten: ["inter", "georgia", "comic sans ms"], abstaende: Array.from({ length: 30 }, (_, i) => [5, 7, 13, 18][i % 4]), eng: 9, endlos: 2 };
  const w = arten(wild, 0.2);
  for (const a of ["knoepfe-uneinheitlich", "schatten-richtung", "schatten-uneinheitlich", "ausrichtung", "zu-viele-farben", "schriftgroessen", "schriftarten", "abstaende", "zu-eng", "wenig-weissraum", "deko-animation"]) assert.ok(w.includes(a), a);
  assert.deepEqual(fastBuendig([16, 18, 40, 43, 80, 81]), [[16, 18], [40, 43], [80, 81]]);
  assert.deepEqual(bunteFarben([{ farbe: "#ff0000", flaeche: 100 }, { farbe: "#fe0202", flaeche: 50 }, { farbe: "#888888", flaeche: 500 }], 1000).map((f) => f.farbe), ["#ff0000"]);
  assert.equal(weissraumAnteil(new Uint8Array(400).fill(255)), 1);
});

test("Einheitlichkeit zwischen Seiten: anderer Hauptknopf oder andere Schrift wird gemeldet", () => {
  const g = (bg, schrift) => ({ knoepfe: [{ stil: `r8 h44 f16 w600 bg${bg} b0`, text: "Los" }], schriftarten: [schrift], farben: [{ farbe: bg, flaeche: 1000 }] });
  const lauf = (url, gest) => ({ url, persona: "jonas-18", geraet: "handy", signatur: gestaltungSignatur(gest), ergebnis: bewerten(saubereMessung(), jonas, handy) });
  const gleich = [lauf("https://a.de/", g("#2255ff", "inter")), lauf("https://a.de/x", g("#2255ff", "inter"))];
  assert.equal(seitenVergleich(gleich), 0);
  const anders = [lauf("https://a.de/", g("#2255ff", "inter")), lauf("https://a.de/x", g("#ff3300", "georgia")), lauf("https://b.de/", g("#00aa00", "arial"))];
  assert.equal(seitenVergleich(anders), 2); // nur die beiden Seiten von a.de
  assert.ok(anders[0].ergebnis.befunde.some((b) => b.art === "seiten-uneinheitlich" && /Schriften inter \/ georgia/.test(b.text)));
  assert.equal(anders[0].ergebnis.bereiche.gestaltung.ampel, "gelb");
  assert.equal(regelCheck(anders).find((r) => r.regel === "Nur eine Sache einzigartig").stand, "prüfen");
});

test("Ladezeit, Überlauf, Kontrast und fehlende Namen sind schwere Befunde", () => {
  const m = { ...saubereMessung(), ladezeitMs: 5000, ueberlauf: 40, kontraste: [{ text: "grau", verhaeltnis: 2.1, gross: false }] };
  m.ziele.push({ selektor: "button.x", text: "", name: "", x: 100, y: 500, w: 48, h: 48 });
  const e = bewerten(m, jonas, handy);
  for (const art of ["ladezeit", "ueberlauf", "ohne-namen"]) assert.equal(e.befunde.find((b) => b.art === art)?.schwere, "hoch", art);
  assert.ok(e.befunde.some((b) => b.art === "kontrast"));
  assert.ok(e.punkte < 60);
});

test("Anti-Slop, Bereichsgrößen, geräteabhängiger Weißraum und Hintergrund-Komplexität", () => {
  const desktopM = { ...saubereMessung(), vw: 1280, vh: 800 };
  const neueArten = ["zeilenlaenge", "seitenleiste-breit", "dialog-zu-breit", "kopf-zu-hoch", "karte-in-karte", "abstand-naehe", "text-auf-hintergrundbild", "hintergrund-komplex", "uebergang-all", "ai-slop-muster"];
  const g = {
    knoepfe: [], schatten: [], kanten: [], farben: [], schriftgroessen: [], schriftarten: [], abstaende: [], eng: 0, endlos: 0,
    zeilenlaengen: [{ selektor: "p.lang", text: "Absatz", zeichen: 105, breite: 850 }],
    bereiche: { seitenleiste: { selektor: "aside", breite: 400, anteil: 31 }, dialoge: [{ selektor: "dialog", breite: 920, anteil: 72 }], kopfFest: { selektor: "header", hoehe: 160, anteil: 20 } },
    kartenVerschachtelt: [{ kind: ".in", eltern: ".out" }, { kind: ".in2", eltern: ".out2" }],
    abstandNaehe: [{ selektor: ".a", innen: 24, aussen: 8 }, { selektor: ".b", innen: 24, aussen: 8 }],
    hintergrund: { textAufBild: [{ selektor: "h1", text: "Titel", art: "verlauf" }] },
    slopSignale: { uebergangAll: 7, uebergangAllBeispiele: [".a", ".b"], dekoVerlauf: 1, pillen: 6 },
  };
  const e = bewerten({ ...desktopM, gestaltung: g, weissraum: 0.32, design: { hintergrundEntropie: 2.3 } }, sara, desktop);
  const gefunden = e.befunde.map((b) => b.art);
  for (const a of [...neueArten, "wenig-weissraum"]) assert.ok(gefunden.includes(a), `fehlt: ${a} (${gefunden.join(", ")})`);
  // 32 % Weißraum reicht am Handy (≥ 28 %), ist am Desktop (< 35 %) zu wenig.
  const handyOk = bewerten({ ...saubereMessung(), gestaltung: { knoepfe: [] }, weissraum: 0.32 }, jonas, handy).befunde.map((b) => b.art);
  assert.ok(!handyOk.includes("wenig-weissraum"));
  // Jede neue Befundart hat Bereich, Ich-Sicht, Vorschlag und eine bekannte Quelle.
  for (const a of neueArten) {
    const b = e.befunde.find((x) => x.art === a);
    assert.ok(b.sicht && b.vorschlag && b.sicherheit, a);
    assert.ok(b.quelle === "annahme" || quellen[b.quelle], `${a}: ${b.quelle}`);
    assert.ok(Object.values(BEREICHE).flat().includes(a), `BEREICHE: ${a}`);
  }
  const { prompt } = kiAuftrag({ url: "https://example.org", geraet: "desktop", bild: "x.png", ergebnis: e }, personaVollstaendig(sara));
  assert.match(prompt, /AI Slop/);
  assert.match(prompt, /45–75 Zeichen/);
  assert.match(prompt, /Hintergrund-Komplexität/);
  const md = berichtMd([{ url: "https://example.org", persona: "sara-30", geraet: "desktop", ergebnis: e, design: { hintergrundEntropie: 2.3 }, weissraum: 0.32 }], { personas: [sara] });
  assert.match(md, /Hintergrund-Unruhe 2,3/);
});
