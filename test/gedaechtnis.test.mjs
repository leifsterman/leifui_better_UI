import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, utimes, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { auftrag, beschriftungsPaare, eingriffPruefen, nurOberflaeche, erinnerungPruefen, fundSchluessel, merken, runde, uneinheitlich, verstaendlichkeit } from "../src/gedaechtnis-regeln.mjs";
import { optimierenLauf } from "../src/gedaechtnis.mjs";
import { beschriftungBesser } from "../src/urteil-lokal.mjs";

const k = (name, x, y, mehr = {}) => ({ ansicht: "start", rolle: "knopf", name, text: name, x, y, b: 48, h: 48, selektor: "button", ...mehr });

test("Gedächtnis: ein gewanderter Knopf kostet Zeit, mit mehr Übung mehr", () => {
  const da = [k("Neu", 300, 700), k("Suche", 60, 700)], weg = [k("Neu", 60, 100), k("Suche", 60, 700)];
  const einmal = merken({}, da);
  let oft = einmal;
  for (let i = 0; i < 10; i++) oft = merken(oft, da);
  assert.equal(erinnerungPruefen(da, oft).mehrSekunden, 0);
  assert.ok(erinnerungPruefen(da, oft).teile[0].sekunden < erinnerungPruefen(da, einmal).teile[0].sekunden, "Übung macht schneller");
  const [neuling, geuebt] = [einmal, oft].map((g) => erinnerungPruefen(weg, g));
  assert.equal(geuebt.teile[0].lage, "verschoben");
  assert.ok(geuebt.mehrSekunden > neuling.mehrSekunden && neuling.mehrSekunden > 0.5);
  assert.deepEqual(erinnerungPruefen([k("Suche", 60, 700)], oft).verschwunden, ["start|knopf|neu"]);
});

test("Verständlichkeit und Sperre: umbenennen ja, entfernen und verschieben nein", () => {
  const basis = [k("Hinzufügen", 300, 700, { text: "+" }), k("Suche", 60, 700, { text: "" })];
  assert.equal(verstaendlichkeit(basis).punkte, 4);
  assert.equal(runde(basis, [k("Termin anlegen", 300, 700), basis[1]]).angenommen, true);
  assert.match(runde(basis, [k("Termin anlegen", 300, 700)]).gruende[0], /Verschwunden/);
  assert.match(runde(basis, [basis[0], k("Suche", 60, 100)]).gruende[0], /Verschoben/);
  assert.equal(runde(basis, basis).angenommen, false);
  assert.equal(uneinheitlich([k("Zurück", 30, 40), k("Zurück", 300, 700, { ansicht: "profil" })]).length, 1);
});

test("Sperre: ein Gewinn verdeckt keinen Schaden anderswo", () => {
  const basis = [k("+", 300, 700), k("Suche", 60, 700)], besser = k("Termin anlegen", 300, 700);
  const grund = (neu, o) => runde(basis, neu, o).gruende.join(" ");
  assert.equal(runde(basis, [besser, basis[1]]).angenommen, true);
  assert.match(grund([besser, k("Suche", 60, 700, { abgeschnitten: true })]), /abgeschnitten/);
  assert.match(grund([besser, k("Suche", 60, 700, { verdeckt: true })]), /verdeckt/);
  assert.match(grund([besser, k("Suche", 60, 700, { b: 30 })]), /kleiner/);
  const z = (schwach, fehler = 0) => ({ fehler, ansichten: { start: { schwacheKontraste: schwach, querBreit: false } } });
  assert.match(grund([besser, basis[1]], { vorherZustand: z(0), zustand: z(2) }), /Kontrast/);
  assert.match(grund([besser, basis[1]], { vorherZustand: z(0), zustand: z(0, 1) }), /Fehler/);
});

test("Schutz: Prüfungen tabu, Runden klein, Gescheitertes nicht endlos", () => {
  assert.deepEqual(eingriffPruefen(["anwendung/js/app.js"], 40), []);
  assert.equal(eingriffPruefen(["test/a.test.mjs", "leifui.json"], 999).length, 2);
  assert.equal(beschriftungsPaare([k("+", 300, 700)], [k("Neu", 300, 700)]).length, 1);
  assert.equal(beschriftungsPaare([k("Banner", 10, 10), k("Alle eintragen", 10, 90)], [k("Alle eintragen", 10, 10)]).length, 0);
  const funde = verstaendlichkeit([k("+", 300, 700), k("OK", 60, 100)]).funde, ziel = fundSchluessel(funde[0]);
  assert.equal(auftrag(funde, [{ ziel }]), funde[0]);
  assert.equal(auftrag(funde, [{ ziel }, { ziel }]), funde[1]);
});

test("Lokales Urteil: zwei von drei für das Neue, auch bei vertauschter Reihenfolge", async () => {
  const modell = (waehle) => ({ holen: async (_, o) => { const t = JSON.parse(o.body).messages[0].content; return { ok: true, json: async () => ({ message: { content: waehle(t) } }) }; } });
  const paar = { funktion: "Termin anlegen", alt: "+", neu: "Neuer Termin" };
  assert.equal(await beschriftungBesser(paar, modell((t) => (/A: „Neuer/.test(t) ? "A" : "B"))), true);
  assert.equal(await beschriftungBesser(paar, modell(() => "A")), false, "immer dieselbe Stelle reicht nicht");
});

test("Erlaubnisliste: mit Server nur im erklärten Ordner, Serverdateien nie", () => {
  const profil = { autopilot: { browserOrdner: "anwendung/js" }, sitzung: { server: { befehl: "node .\\anwendung/js/start.js" } } };
  assert.equal(nurOberflaeche(["anwendung/js/a.js"], { profil }).length, 1, "Ordner mit Serverdatei zählt nicht");
  const gut = { autopilot: { browserOrdner: "anwendung" }, sitzung: { server: { befehl: "node werkzeuge/s.mjs" } } };
  assert.deepEqual(nurOberflaeche(["anwendung/js/a.js", "anwendung/a.css"], { profil: gut }), []);
  for (const d of ["styles.css", "index.html", "worker/a.js", "anwendung/.env", "anwendung/server.js", "anwendung/../x.js"]) assert.equal(nurOberflaeche([d], { profil: gut }).length, 1, d);
  assert.equal(nurOberflaeche(["a.css"], {}).length, 1, "ohne Erklärung nicht einmal CSS");
  assert.equal(nurOberflaeche(["app.js"], { ohneServer: true, mitTest: true }).length, 1);
  assert.deepEqual(nurOberflaeche(["app.js", "a.css"], { ohneServer: true }), []);
});

test("Sperre: Änderungen kommen von git, nicht vom Aufrufer; zurückgenommen wird nur Geändertes", async () => {
  const wurzel = await mkdtemp(path.join(os.tmpdir(), "leifui-git-"));
  try {
    const g = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "core.autocrlf=false", ...a], { cwd: wurzel });
    g("init", "-q");
    await writeFile(path.join(wurzel, ".gitignore"), ".leifui/\n");
    await writeFile(path.join(wurzel, "a.css"), "a\n");
    await writeFile(path.join(wurzel, "leifui.json"), "{}\n");
    g("add", "-A"); g("commit", "-qm", "a");
    let gemessen = 0;
    const holen = async () => (gemessen++, { elemente: [k("+", 300, 700)] }), lauf = (o) => optimierenLauf(wurzel, o, { holen });
    await writeFile(path.join(wurzel, "neu.test.js"), "alt\n");
    await lauf({});
    await writeFile(path.join(wurzel, "neu.test.js"), "neu\n");
    await utimes(path.join(wurzel, "neu.test.js"), new Date(0), new Date(0));
    await writeFile(path.join(wurzel, "leifui.json"), "{ \"sitzung\": {} }\n");
    await writeFile(path.join(wurzel, "a.css"), "b\n");
    const r = await lauf({ pruefen: true, datei: ["a.css", ".", ":/"] });
    assert.equal(gemessen, 1, "nach verbotener Änderung wird nichts ausgeführt");
    assert.match(r.text, /nicht erlaubt.*leifui\.json/);
    assert.match(r.text, /Zurückgenommen: a\.css\./);
    assert.match(r.text, /neu\.test\.js/, "alter Zeitstempel versteckt nichts");
    assert.match(await readFile(path.join(wurzel, "leifui.json"), "utf8"), /sitzung/, "nicht Genanntes bleibt");
    g("mv", "leifui.json", "x.css");
    assert.match((await lauf({ pruefen: true })).text, /nicht erlaubt.*leifui\.json/, "Umbenennen versteckt nichts");
  } finally { await rm(wurzel, { recursive: true, force: true }); }
});

test("Kreislauf: Ausgangsstand, angenommen, nach zwei Absagen Schluss", async () => {
  const wurzel = await mkdtemp(path.join(os.tmpdir(), "leifui-opt-"));
  try {
    let elemente = [k("Suche", 60, 700, { text: "" })];
    const holen = async () => ({ elemente, groesse: { width: 390, height: 844 } }), lauf = (o) => optimierenLauf(wurzel, o, { holen });
    assert.match((await lauf({})).text, /2 Punkte/);
    elemente = [k("Suche", 60, 700)];
    assert.equal((await lauf({ pruefen: true })).angenommen, true);
    elemente = [];
    assert.equal((await lauf({ pruefen: true })).angenommen, false);
    await lauf({ pruefen: true });
    assert.match((await lauf({ pruefen: true })).text, /Zweimal/);
  } finally { await rm(wurzel, { recursive: true, force: true }); }
});
