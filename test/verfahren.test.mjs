import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import * as r from "../src/verfahren-regeln.mjs";
import { ablauf, fehlerZahlen, impeccableFehler } from "../src/atelier-ablauf.mjs";
import { speicher } from "../src/atelier-speicher.mjs";
import { geminiModell, geminiUmgebung, kiZugaenge } from "../src/ki-zugang.mjs";

const KRIT = [{ id: "klar", frage: "Klar?", gewicht: 1 }];

test("Plan: Prüfsumme hängt nicht von der Schreibreihenfolge ab, aber von jedem Wert", () => {
  const p = r.planErstellen({ auftrag: "Gießplan", kriterien: KRIT, anbieter: ["claude", "codex", "gemini"], seed: 7 });
  assert.equal(r.siegelVon(p), r.siegelVon(Object.fromEntries(Object.entries(p).reverse())));
  assert.notEqual(r.siegelVon(p), r.siegelVon({ ...p, regel: { ...p.regel, klarAb: 0.5 } }));
  assert.deepEqual(new Set(p.entwuerfe.filter((e) => !e.kontrolle).map((e) => e.ki)), new Set(["claude", "codex", "gemini"]));
  assert.throws(() => r.planErstellen({ auftrag: "x", kriterien: KRIT, anbieter: [] }), /Keine KI/);
  assert.equal(r.planErstellen({ auftrag: "x", kriterien: KRIT, anbieter: ["claude"], art: "app" }).entwuerfe.at(-1).ki, null);
});

test("Juroren: niemand urteilt über Eigenes, solange eine unbeteiligte KI da ist", () => {
  const drei = ["claude", "codex", "gemini"];
  for (const a of drei) for (const b of drei) { const j = r.jurorenFuer(a, b, drei, 2, 3); assert.equal(j.art, "unabhängig"); assert.ok(!j.juroren.includes(a) && !j.juroren.includes(b)); }
  assert.deepEqual(r.jurorenFuer("claude", "codex", ["claude", "codex"], 2), { art: "gegenseitig", juroren: ["claude", "codex"] });
  assert.deepEqual(r.jurorenFuer("claude", "claude", ["claude", "codex"], 2), { art: "unabhängig", juroren: ["codex"] });
  assert.equal(r.jurorenFuer("claude", "claude", ["claude"], 2).art, "befangen");
});

test("Auswertung: klar nur bei deutlichen, unabhängigen Urteilen", () => {
  const alle = (f, kis = ["claude", "codex"]) => kis.flatMap((ki) => r.allePaare(4).map(([a, b]) => ({ a, b, ki, urteil: f(a, b, ki) })));
  const klar = r.juryAuswerten(4, alle((a) => (a === 0 ? "erste" : "gleich")));
  assert.equal(klar.stand, "klar"); assert.equal(klar.sieger, 0); assert.equal(klar.einigkeit, 1);
  assert.equal(r.juryAuswerten(4, alle(() => "gleich")).stand, "offen");
  // Die beiden KIs widersprechen sich: kein Sieger, Einigkeit 0.
  const streit = r.juryAuswerten(4, alle((a, b, ki) => (ki === "claude" ? "erste" : "zweite")));
  assert.equal(streit.stand, "offen"); assert.equal(streit.einigkeit, 0); assert.ok(streit.gruppe.length > 1);
  assert.equal(r.juryAuswerten(4, alle((a) => (a === 0 ? "erste" : "gleich"), ["claude"])).stand, "hinweis", "eine KI allein reicht nicht");
  assert.equal(r.juryAuswerten(3, []).stand, "keine");
  assert.match(r.ergebnisSatz(streit, ["A", "B", "C", "D"]), /Kein klarer Sieger/);
});

test("Eigenart: gleich ergibt 0, ganz anders ergibt viel, reihenfolgeunabhängig", () => {
  const m = (l, familie, radius, versatz) => ({ farben: Array.from({ length: 40 }, (_, i) => [l + (i % 5) * 0.01, 0, 0]), raster: Array.from({ length: 96 }, (_, i) => ((i + versatz) % 8 < 3 ? 10 : 0)), schrift: { titel: familie, text: familie, sprung: 2, staerke: 400 }, form: { radius, rand: 0, schatten: 0 } });
  const a = m(0.95, "fraunces", 0, 0), b = m(0.2, "archivo", 20, 4);
  assert.equal(r.entwurfAbstand(a, a).gesamt, 0);
  assert.equal(r.entwurfAbstand(a, b).gesamt, r.entwurfAbstand(b, a).gesamt);
  assert.ok(r.entwurfAbstand(a, b).gesamt > 60, String(r.entwurfAbstand(a, b).gesamt));
  const e = r.eigenartBerechnen([a, m(0.94, "fraunces", 2, 0), b, null], 0);
  assert.equal(e[0].zumUeblichen, null); assert.ok(e[2].zumUeblichen.gesamt > e[1].zumUeblichen.gesamt); assert.equal(e[3], null);
});

test("Impeccable: Doppeltes zählt nicht, und verglichen wird nur Gleiches mit Gleichem", () => {
  const f = impeccableFehler({ funde: [{ art: "low-contrast", name: "x", stelle: "a" }, { art: "side-tab", name: "Side-tab", stelle: "a" }, { art: "side-tab", name: "Side-tab", stelle: "a" }, { art: "x", name: "Hinweis", stelle: "", hinweis: true }] });
  assert.equal(f.length, 1); assert.match(f[0].text, /^Impeccable: Side-tab \(a\)$/);
  const mit = { fehler: [{ art: "schrift" }, ...f], impeccable: { ok: true } }, ohne = { fehler: [{ art: "schrift" }], impeccable: { ok: false } };
  assert.deepEqual(fehlerZahlen(mit, mit), [2, 2]); assert.deepEqual(fehlerZahlen(mit, ohne), [1, 1]);
});

test("Gemini: Textaufrufe laufen nie von selbst mit dem Bezahlschlüssel", () => {
  assert.equal(geminiUmgebung({ GEMINI_API_KEY: "teuer", GOOGLE_API_KEY: "auch" }).GEMINI_API_KEY, "");
  assert.equal(geminiUmgebung({ GEMINI_API_KEY: "teuer", GOOGLE_API_KEY: "auch" }).GOOGLE_API_KEY, "");
  assert.equal(geminiUmgebung({ GEMINI_API_KEY: "teuer", GEMINI_FREE_KEY: "frei" }).GEMINI_API_KEY, "frei");
  assert.equal(geminiUmgebung({ GEMINI_API_KEY: "teuer", LEIFUI_GEMINI_BEZAHLT: "1" }).GEMINI_API_KEY, "teuer");
  assert.deepEqual(geminiModell({ GEMINI_FREE_KEY: "frei" }), ["-m", "flash"]); assert.deepEqual(geminiModell({}), []);
  const g = kiZugaenge({ env: { PATH: "", GEMINI_API_KEY: "teuer" }, heim: path.join(os.tmpdir(), "gibt-es-nicht") });
  assert.deepEqual(g.map((k) => k.da), [false, false, false]);
});

// ---- Ganzer Weg mit nachgestellten KIs
const seite = (t) => `<header data-bereich="kopf"><h1>${t} mit genügend Text darin</h1></header>`;
const DREI = ["claude", "codex", "gemini"];
async function aufbau({ kis = DREI, ki: eigeneKi = null, juror = null, ...extra } = {}) {
  const wurzel = await mkdtemp(path.join(os.tmpdir(), "leifui-verfahren-test-")), fragen = [], paare = [];
  const ki = async (a) => {
    const f = Object.keys(a.schema.properties); fragen.push({ ki: a.anbieter, f, text: a.text });
    const e = await eigeneKi?.(a, f, fragen); if (e) return e;
    if (f.includes("seiten")) return { titel: "Gießen", seiten: [{ titel: "Heute", zweck: "" }] };
    if (f.includes("richtungen")) return { richtungen: Array.from({ length: 4 }, (_, i) => ({ titel: `${a.anbieter} ${/übliche/.test(a.text) ? "üblich" : i}`, idee: "Idee", farben: {} })) };
    if (f.includes("navigation")) return { titel: "x", idee: "", css: "h1{color:red}", navigation: "", html: seite(`${a.anbieter} FEHLER`) };
    if (f.includes("satz")) return { satz: "Größer", css: "", bereiche: [{ seite: "heute", bereich: "kopf", html: `<header data-bereich="kopf"><h1>Repariert von ${a.anbieter} mit Text</h1></header>` }] };
  };
  const a = ablauf({
    speicher: speicher(wurzel), ki, bridge: "", tafel: async () => Buffer.from("x"), kiStand: () => DREI.map((id) => ({ id, da: kis.includes(id) })),
    aufnehmen: async ({ quelle, seiten }) => ({ bilder: seiten.map((s) => ({ seite: s.id, media_type: "image/jpeg", data: Buffer.from(quelle.html).toString("base64") })), fehler: /FEHLER/.test(quelle.html) ? [{ art: "schrift", text: "zu klein" }] : [] }),
    impeccable: async (h) => ({ ok: true, vollstaendig: true, grund: "", funde: /FEHLER/.test(h) ? [{ art: "side-tab", name: "Side-tab", stelle: "a" }] : [] }),
    merkmale: async ({ quelle }) => ({ farben: [[quelle.html.length % 7, 0, 0]], raster: [1, 2, 3], schrift: { titel: "a" }, form: {} }),
    juror: async (x, y, o) => { paare.push(o.anbieter); return juror ? juror(x, y, o) : { urteil: "erste", l1: { begruendung: "klarer" } }; }, ...extra,
  });
  return { a, fragen, paare, wurzel, ende: () => rm(wurzel, { recursive: true, force: true }) };
}
const durchlaufen = async (a, id, optionen) => { const v = await a.verfahren(id, { seed: 5, ...optionen }); await a.fertig(v.job); return a.job(v.job.id); };

test("Verfahren: Plan versiegelt, unabhängig entworfen, repariert, blind bis zur Wahl, dann Protokoll", async () => {
  const { a, fragen, wurzel, ende } = await aufbau();
  try {
    const id = await a.anlegen({ auftrag: "Gießplan für Zimmerpflanzen" }), j = await durchlaufen(a, id);
    assert.equal(j.status, "fertig", j.fehler.join());
    const echt = (await a.holen(id)).verfahren[0];
    assert.equal(echt.status, "entscheiden"); assert.deepEqual(echt.abweichungen, []); assert.equal(r.siegelVon(echt.plan), echt.siegel);
    assert.ok(echt.versiegelt <= (await a.holen(id)).knoten[0].zeit, "Plan steht vor dem ersten Entwurf");
    assert.ok(echt.anfragen <= echt.geplant, `${echt.anfragen} von ${echt.geplant}`);
    // Keine KI sieht die Ideen einer anderen.
    for (const f of fragen.filter((x) => x.f.includes("richtungen") || x.f.includes("navigation"))) for (const x of DREI) if (x !== f.ki) assert.ok(!f.text.includes(`${x} `), `${f.ki} sah etwas von ${x}`);
    // Repariert hat jeweils der Urheber; Fehlerzahl fiel von 2 (Browser und Impeccable) auf 0.
    assert.ok(echt.entwuerfe.every((e) => e.fehlerVorher === 2 && e.fehler === 0 && e.impeccable === 0));
    const kiVon = (i) => p0.knoten.find((k) => k.id === echt.entwuerfe[i].knoten).ki, p0 = await a.holen(id);
    for (const u of echt.urteile) { assert.equal(u.art, "unabhängig"); assert.ok(![kiVon(u.a), kiVon(u.b)].includes(u.ki)); }

    const blind = JSON.stringify(await a.sicht(id));
    assert.doesNotMatch(blind.replace(/"anbieter":\[[^\]]*\]/g, ""), /claude|codex|gemini|üblich|begruendung|klarer|Repariert/);
    assert.match(await a.dokument(id, 1), /<title>[^<]*Entwurf 1<\/title>/);
    await assert.rejects(a.protokoll(id), /nach deiner Wahl/);

    const finale = (await a.sicht(id)).verfahren[0].finale;
    assert.equal(finale.length, 3);
    await a.waehlen(id, finale[0]); // jeder Weg zu wählen zählt als Entscheidung
    const p = await a.sicht(id);
    assert.equal(p.verfahren[0].status, "fertig"); assert.equal(p.verfahren[0].wahl.blind, true); assert.equal(p.gewaehlt, finale[0]);
    assert.ok(p.knoten.every((k) => DREI.includes(k.ki)));
    const { protokoll, text } = await a.protokoll(id);
    assert.equal(await readFile(protokoll, "utf8"), text); assert.ok(protokoll.startsWith(wurzel));
    assert.match(text, /unverändert/); assert.match(text, /2 → 0/); assert.match(text, /Impeccable von Paul Bakaus/); assert.match(text, /bevor Urheber/);
    await assert.rejects(a.entscheiden(id, { design: 1 }), /keine Wahl/);
  } finally { await ende(); }
});

test("Verfahren: Fällt eine KI aus, übernehmen die anderen, und das steht im Protokoll", async () => {
  const { a, fragen, ende } = await aufbau({ ki: async ({ anbieter }) => { if (anbieter === "codex") throw new Error("codex endete mit 1: 401 Unauthorized"); } });
  try {
    const id = await a.anlegen({ auftrag: "Gießplan" }), j = await durchlaufen(a, id), v = (await a.holen(id)).verfahren[0];
    assert.equal(j.status, "fertig", j.fehler.join()); assert.equal(v.status, "entscheiden");
    assert.equal(v.abweichungen.length, 1); assert.match(v.abweichungen[0].text, /GPT ist ausgefallen/);
    assert.ok((await a.holen(id)).knoten.every((k) => k.ki !== "codex")); assert.ok(v.urteile.every((u) => u.ki !== "codex"));
    assert.ok(fragen.filter((f) => f.ki === "codex").length <= 2, "eine ausgefallene KI wird nicht weiter befragt");
  } finally { await ende(); }
});

test("Verfahren: Mit nur einer KI läuft es, gilt aber als schwächer; ein Ausfall der Jury lässt die Wahl offen", async () => {
  const eins = await aufbau({ kis: ["claude"] }), ohne = await aufbau({ juror: async () => { throw new Error("quota"); } });
  try {
    let id = await eins.a.anlegen({ auftrag: "Gießplan" }); await durchlaufen(eins.a, id, { umfang: "schnell" });
    let v = (await eins.a.holen(id)).verfahren[0];
    assert.equal(v.status, "entscheiden"); assert.equal(v.auswertung.stand, "hinweis"); assert.ok(v.urteile.every((u) => u.art === "befangen"));
    await eins.a.aufdecken(id); await eins.a.entscheiden(id, { design: 1 });
    assert.equal((await eins.a.holen(id)).verfahren[0].wahl.blind, false); assert.match((await eins.a.protokoll(id)).text, /Schwächer/);
    id = await ohne.a.anlegen({ auftrag: "Gießplan" }); await durchlaufen(ohne.a, id, { umfang: "schnell" });
    v = (await ohne.a.holen(id)).verfahren[0];
    assert.equal(v.status, "entscheiden"); assert.equal(v.auswertung.stand, "keine"); assert.equal(v.finale.length, 3);
  } finally { await eins.ende(); await ohne.ende(); }
});

test("Verfahren: Nach einem Stopp geht es weiter, ohne Fertiges zu wiederholen", async () => {
  let id, job, a;
  const w = await aufbau({ juror: async () => { if (!w.gestoppt) { w.gestoppt = true; a.stoppen(job.id); throw new Error("abgebrochen"); } return { urteil: "zweite", l1: {} }; } });
  a = w.a;
  try {
    id = await a.anlegen({ auftrag: "Gießplan" }); const v = await a.verfahren(id, { seed: 5 }); job = v.job; await a.fertig(job);
    assert.equal(a.job(job.id).status, "gestoppt"); assert.equal((await a.holen(id)).verfahren[0].status, "gestoppt");
    const vorher = w.fragen.length, weiter = await a.verfahrenFortsetzen(id); await a.fertig(weiter.job);
    assert.equal((await a.holen(id)).verfahren[0].status, "entscheiden"); assert.equal(w.fragen.length, vorher, "keine Entwürfe doppelt");
    await assert.rejects(a.verfahrenFortsetzen(id), /nichts fortzusetzen/);
  } finally { await w.ende(); }
});

test("Verfahren: Weniger als zwei Entwürfe sind ein Fehler mit Grund", async () => {
  const { a, ende } = await aufbau({ ki: async (_, f) => { if (f.includes("navigation")) return { css: "", navigation: "", html: "" }; } });
  try {
    const id = await a.anlegen({ auftrag: "Gießplan" }), j = await durchlaufen(a, id);
    assert.equal(j.status, "fehler"); assert.match(j.fehler[0], /weniger als zwei Entwürfe/); assert.equal((await a.holen(id)).verfahren[0].status, "fehler");
  } finally { await ende(); }
});
