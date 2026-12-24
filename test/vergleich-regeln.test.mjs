import test from "node:test";
import assert from "node:assert/strict";
import { cliffsDelta, laeufeAusBericht, mannWhitney, median, quantil, reihenfolge, rueckstaende, streuung, vergleichMd, vergleichTabelle, zusammenfassen } from "../src/vergleich-regeln.mjs";
import { VERGLEICH_APPS, VERGLEICH_AUFGABEN, vergleichHosts } from "../src/vergleich-apps.mjs";

const eigen = { id: "eigene", name: "Meine App", eigene: true };
const a = { id: "a", name: "App A" };
const b = { id: "b", name: "App B" };
const k = (x) => ({ taps: 1, eingabeZeichen: 13, daumenwegMm: 40, umgreifen: 0, erwarteteFehltaps: 0.02, klmSekunden: 8, wartezeitS: 0, layoutVerschiebung: 0, ...x });

test("vergleichTabelle: bester Wert je Kennzahl und Aufgabe", () => {
  const t = vergleichTabelle([
    { app: eigen, aufgabe: "x", kennzahlen: k({ klmSekunden: 9.5 }) },
    { app: a, aufgabe: "x", kennzahlen: k({ klmSekunden: 8.3 }) },
    { app: b, aufgabe: "x", fehler: "nicht erreichbar" },
  ]);
  const a0 = Object.values(t)[0].aufgaben.x;
  assert.equal(a0.zeilen.length, 3);
  assert.equal(a0.beste.klmSekunden, 8.3);
  assert.throws(() => vergleichTabelle([{ aufgabe: "x" }]), /app\.id/);
});

test("rueckstaende: nur echte Abstände über der Toleranz, mit Vorbild", () => {
  const r = rueckstaende([
    { app: eigen, aufgabe: "x", kennzahlen: k({ klmSekunden: 9.5, wartezeitS: 0.2, daumenwegMm: 64 }) },
    { app: a, aufgabe: "x", kennzahlen: k({ klmSekunden: 8.3, wartezeitS: 0, daumenwegMm: 38.6 }) },
  ]);
  assert.deepEqual(r.map((x) => x.kennzahl).sort(), ["daumenwegMm", "klmSekunden"]); // 0,2 s Warten liegt in der Toleranz
  assert.equal(r.find((x) => x.kennzahl === "klmSekunden").vorbild, "App A");
  // Ist die eigene App selbst die beste, gibt es keinen Rückstand.
  assert.deepEqual(rueckstaende([{ app: eigen, aufgabe: "x", kennzahlen: k() }, { app: a, aufgabe: "x", kennzahlen: k({ taps: 3 }) }]), []);
  // Ohne eigene App kein Rückstand.
  assert.deepEqual(rueckstaende([{ app: a, aufgabe: "x", kennzahlen: k() }]), []);
});

test("vergleichMd: Tabelle je Aufgabe, bester Wert fett, Fehler und Hinweise sichtbar", () => {
  const md = vergleichMd([
    { app: eigen, aufgabe: "x", kennzahlen: k({ klmSekunden: 9.5 }) },
    { app: a, aufgabe: "x", kennzahlen: k({ klmSekunden: 8.3 }), hinweis: "kennt kein Datum" },
    { app: b, aufgabe: "x", fehler: "Erfolgskriterium nicht erreicht" },
  ], { geraet: "handy", aufgabenText: { x: "Etwas tun" } });
  assert.match(md, /## x – Etwas tun/);
  assert.match(md, /\| \*\*Meine App\*\* \(eigene\) \|/);
  assert.match(md, /\*\*8,3 s\*\*/);
  assert.doesNotMatch(md, /\*\*9,5 s\*\*/);
  assert.match(md, /Nicht gemessen: App B – Erfolgskriterium/);
  assert.match(md, /Hinweis: App A kennt kein Datum\./);
  // Ein einzelner Lauf je App ist nicht belastbar: steht unter „mehr Wiederholungen nötig“.
  assert.match(md, /nicht belastbar[\s\S]*Zeit \(KLM\) ◐: 9,5 statt 8,3 \(App A; p = 1/);
  assert.match(md, /Bei keiner Kennzahl belastbar über der Toleranz\./);
  assert.doesNotMatch(md, /Gesamtnote:/);
});

test("laeufeAusBericht: nur Idealwege aus kennzahlen.json", () => {
  const bericht = { ergebnisse: [
    { aufgabe: { id: "aufgabe-anlegen" }, weg: "ideal", ist: k() },
    { aufgabe: { id: "aufgabe-anlegen/sichtbar" }, weg: "sichtbar", ist: k({ taps: 4 }) },
    { aufgabe: { id: "aufgabe-abhaken" }, ist: k() },
  ] };
  const l = laeufeAusBericht(bericht, eigen);
  assert.deepEqual(l.map((x) => x.aufgabe), ["aufgabe-anlegen", "aufgabe-abhaken"]);
  assert.equal(l[0].app.eigene, true);
  assert.throws(() => laeufeAusBericht({}, eigen), /ergebnisse/);
});

test("Vergleichs-Apps: ohne Anmeldung, https, jede Aufgabe mit Idealweg und Erfolg", () => {
  assert.ok(VERGLEICH_APPS.length >= 2);
  for (const app of VERGLEICH_APPS) {
    assert.match(app.url, /^https:\/\//, app.id);
    assert.ok(app.hosts.includes(new URL(app.url).hostname), `${app.id}: Host der URL fehlt in hosts`);
    assert.equal(typeof app.bereit, "function");
    for (const [id, def] of Object.entries(app.aufgaben)) {
      assert.ok(VERGLEICH_AUFGABEN[id], `${app.id}: unbekannte Aufgabe ${id}`);
      assert.equal(typeof def.wege.ideal, "function");
      assert.equal(typeof def.erfolg, "function");
    }
  }
  assert.deepEqual(vergleichHosts(), [...new Set(vergleichHosts())]);
});

test("Statistik: Quantile wie R (Typ 7), Median, Streuung", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([1, 2, 3, 4]), 2.5);
  assert.equal(quantil([1, 2, 3, 4, 5], 0.25), 2);
  assert.equal(quantil([1, 2, 3, 4], 0.25), 1.75); // R: quantile(1:4, .25) = 1.75
  const s = streuung([0.5, 0.4, 0.6, 0.5, NaN]);
  assert.deepEqual([s.n, s.median, s.min, s.max, s.konstant], [4, 0.5, 0.4, 0.6, false]);
  assert.equal(streuung([2, 2, 2]).konstant, true);
  assert.equal(streuung([]).n, 0);
});

test("Mann-Whitney exakt: Referenzwerte aus R und SciPy", () => {
  // R: wilcox.test(1:5, 6:10)$p.value = 0.007937 (= 2/252)
  const a = mannWhitney([1, 2, 3, 4, 5], [6, 7, 8, 9, 10]);
  assert.equal(a.exakt, true);
  assert.equal(a.u, 0);
  assert.ok(Math.abs(a.p - 2 / 252) < 1e-12, a.p);
  // SciPy: mannwhitneyu([1,2,3],[4,5,6], method="exact").pvalue = 0.1
  assert.ok(Math.abs(mannWhitney([1, 2, 3], [4, 5, 6]).p - 0.1) < 1e-12);
  // Symmetrisch, gleiche Stichproben: p = 1
  assert.equal(mannWhitney([4, 5, 6], [1, 2, 3]).p, mannWhitney([1, 2, 3], [4, 5, 6]).p);
  assert.equal(mannWhitney([1, 2, 3], [1, 2, 3]).p, 1);
  // Mit Bindungen: exakte Permutationsverteilung der Mittelränge. [0.5×4, 0.6] gegen [0×5]: nur die
  // eine Aufteilung „alle Nullen in b“ und ihre Spiegelung sind so extrem → p = 2/252.
  const b = mannWhitney([0.5, 0.5, 0.5, 0.5, 0.6], [0, 0, 0, 0, 0]);
  assert.ok(Math.abs(b.p - 2 / 252) < 1e-12, b.p);
  // Ein Lauf je Seite reicht nie für p < 0,05.
  assert.equal(mannWhitney([9], [1]).p, 1);
  // Große Stichproben: Normalapproximation, Ergebnis plausibel.
  const gross = mannWhitney(Array.from({ length: 30 }, (_, i) => i), Array.from({ length: 30 }, (_, i) => i + 20));
  assert.equal(gross.exakt, false);
  assert.ok(gross.p < 0.001, gross.p);
  assert.ok(Number.isNaN(mannWhitney([], [1]).p));
});

test("Cliffs δ mit Einordnung nach Romano 2006", () => {
  assert.deepEqual(cliffsDelta([6, 7, 8], [1, 2, 3]), { d: 1, groesse: "groß" });
  assert.deepEqual(cliffsDelta([1, 2, 3], [6, 7, 8]), { d: -1, groesse: "groß" });
  assert.equal(cliffsDelta([1, 2, 3], [1, 2, 3]).groesse, "vernachlässigbar");
  assert.equal(cliffsDelta([1, 2, 3, 4], [1, 2, 3, 3]).d, 0.125); // 2 größer, 0 kleiner von 16
  assert.equal(cliffsDelta([1, 2, 3, 5], [1, 2, 3, 3]).groesse, "vernachlässigbar");
  assert.equal(cliffsDelta([2, 3, 4, 5], [1, 2, 3, 4]).groesse, "mittel"); // δ = 0,375
});

test("Rückstand nur, wenn belastbar: Streuung braucht p < 0,05, Werte ohne Streuung brauchen n > 1", () => {
  const rep = (app, werte, extra = {}) => werte.map((w, i) => ({ app, aufgabe: "x", geraet: "handy", hand: "rechts", wiederholung: i + 1, kennzahlen: k({ wartezeitS: w, ...extra }) }));
  const laeufe = [
    ...rep(eigen, [0.5, 0.55, 0.6, 0.5, 0.52], { klmSekunden: 9.5 }),
    ...rep(a, [0.0, 0.05, 0.02, 0.0, 0.01], { klmSekunden: 8.3 }),
  ];
  const r = rueckstaende(laeufe);
  const warten = r.find((x) => x.kennzahl === "wartezeitS");
  assert.equal(warten.belastbar, true);
  assert.ok(warten.p < 0.01, warten.p);
  assert.equal(warten.groesse, "groß");
  const klm = r.find((x) => x.kennzahl === "klmSekunden");
  assert.equal(klm.deterministisch, true);
  assert.equal(klm.belastbar, true);
  // Überlappende Wartezeiten: Abstand der Mediane über der Toleranz, aber nicht belastbar.
  const wackelig = rueckstaende([...rep(eigen, [0.1, 0.9, 0.5]), ...rep(a, [0.0, 0.8, 0.1])]).find((x) => x.kennzahl === "wartezeitS");
  assert.equal(wackelig?.belastbar ?? false, false);
  const md = vergleichMd(laeufe, { bedingungen: { browser: "chromium 1", geraete: ["handy"], haende: ["rechts"], wiederholungen: 5, netz: "nur App", sprache: "de-DE", zeitzone: "Europe/Berlin", warteMs: 600, datum: "2026-12-14" } });
  assert.match(md, /## Bedingungen/);
  assert.match(md, /Wiederholungen je App.*: 5/);
  assert.match(md, /\| 5 \|/); // n-Spalte
  assert.match(md, /0,52 s \(0,5–0,6\)/); // Median mit Spannweite
  assert.match(md, /Warten ●: 0,52 statt 0,01 \(App A; p = 0,008, δ = 1 \(groß\), n = 5\/5\)/);
});

test("Mehrere Geräte und Hände getrennt, Reihenfolge rotiert", () => {
  const l = (geraet, hand) => ({ app: a, aufgabe: "x", geraet, hand, kennzahlen: k() });
  const zeilen = zusammenfassen([l("handy", "rechts"), l("handy", "links"), l("pixel-8", "rechts"), l("handy", "rechts")]);
  assert.equal(zeilen.length, 3);
  assert.equal(zeilen.find((z) => z.geraet === "handy" && z.hand === "rechts").n, 2);
  const md = vergleichMd(zeilen);
  assert.match(md, /## pixel-8, Hand rechts/);
  assert.match(md, /### x/);
  assert.deepEqual(reihenfolge([1, 2, 3], 0), [1, 2, 3]);
  assert.deepEqual(reihenfolge([1, 2, 3], 1), [2, 3, 1]);
  assert.deepEqual(reihenfolge([1, 2, 3], 5), [3, 1, 2]);
  assert.deepEqual(reihenfolge([], 2), []);
  // Fehlgeschlagene Läufe zählen als Versuch, nicht als Messung
  const mitFehler = zusammenfassen([{ app: a, aufgabe: "x", kennzahlen: k() }, { app: a, aufgabe: "x", fehler: "weg" }]);
  assert.deepEqual([mitFehler[0].n, mitFehler[0].versuche, mitFehler[0].fehler], [1, 2, ["weg"]]);
  assert.match(vergleichMd(mitFehler), /\| 1\/2 \|[\s\S]*Teilweise nicht gemessen: App A – weg/);
});

test("Gemessene Kennzahlen brauchen immer den Test, auch ohne Streuung", () => {
  const rep = (app, n, w) => Array.from({ length: n }, () => ({ app, aufgabe: "x", kennzahlen: k({ wartezeitS: w }) }));
  const zwei = rueckstaende([...rep(eigen, 2, 0.5), ...rep(a, 2, 0)]).find((x) => x.kennzahl === "wartezeitS");
  assert.equal(zwei.deterministisch, false);
  assert.equal(zwei.belastbar, false); // n = 2/2: kleinstes p ist 1/3
  const fuenf = rueckstaende([...rep(eigen, 5, 0.5), ...rep(a, 5, 0)]).find((x) => x.kennzahl === "wartezeitS");
  assert.equal(fuenf.belastbar, true);
  assert.ok(Math.abs(fuenf.p - 2 / 252) < 1e-12);
});

test("Eigene App als Modul: geprüft und als eigene markiert", async (t) => {
  const { mkdtempSync, rmSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const path = await import("node:path");
  const { eigeneAppLaden } = await import("../src/vergleich.mjs");
  const ordner = mkdtempSync(path.join(tmpdir(), "leifui-vergleich-"));
  t.after(() => rmSync(ordner, { recursive: true, force: true }));
  const gut = path.join(ordner, "gut.mjs");
  writeFileSync(gut, 'export default { id: "meine", name: "Meine", url: "http://127.0.0.1:1/", bereit: async () => {}, aufgaben: {} };');
  const app = await eigeneAppLaden(gut);
  assert.equal(app.eigene, true);
  assert.deepEqual(app.hosts, []);
  const schlecht = path.join(ordner, "schlecht.mjs");
  writeFileSync(schlecht, 'export default { id: "x", name: "X", aufgaben: {} };');
  await assert.rejects(eigeneAppLaden(schlecht), /oeffnen\(page\) oder url \+ bereit/);
});
