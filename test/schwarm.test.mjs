import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  SCHWARM_STUFEN,
  belegPruefen,
  laufBefundeExtrahieren,
  schrittLimitFuerPersona,
  schwarmAuswerten,
  schwarmMd,
  schwarmPlan,
} from "../src/schwarm-regeln.mjs";
import { personasFuerSchwarm, schwarmAusfuehren } from "../src/schwarm.mjs";
import { chromium, skip } from "./helfer/browser.mjs";

const demoApp = {
  id: "demo",
  name: "Demo",
  hosts: [],
  aufgaben: {
    "aufgabe-anlegen": { wege: {}, erfolg: async () => true },
    "aufgabe-abhaken": { wege: {}, erfolg: async () => true },
  },
};

const demoPersonas = [
  { id: "p1", name: "Jonas", alter: 18, werte: { geduldSekunden: { wert: 8 } } },
  { id: "p2", name: "Sara", alter: 30, werte: { geduldSekunden: { wert: 10 } } },
  { id: "p3", name: "Helga", alter: 65, werte: { geduldSekunden: { wert: 16 } } },
];

test("schwarmPlan: Smoke = 6 Zellen, Standard = 24 Zellen mit Bestätigungspflicht und Budget", () => {
  const smoke = schwarmPlan({
    stufe: "smoke",
    apps: [demoApp],
    aufgaben: ["aufgabe-anlegen", "aufgabe-abhaken"],
    personas: demoPersonas,
    seed: 2,
  });
  assert.equal(smoke.zellen.length, 6);
  assert.equal(smoke.budget.testerAnzahl, 6);
  assert.equal(smoke.budget.bestaetigungNoetig, false);
  assert.ok(smoke.budget.schaetzungTypUsd > 0 && smoke.budget.schaetzungMaxUsd >= smoke.budget.schaetzungTypUsd);
  assert.equal(new Set(smoke.zellen.map((z) => z.seed)).size, 6);
  assert.equal(smoke.zellen[0].maxSchritte, 9); // geduld <= 8 -> 12 * 0.75
  assert.equal(smoke.zellen[2].maxSchritte, 14); // geduld >= 15 -> 12 * 1.15

  const sechsPersonas = [...demoPersonas, ...demoPersonas.map((p, i) => ({ ...p, id: `x${i}` }))];
  const standard = schwarmPlan({
    stufe: "standard",
    apps: [demoApp],
    aufgaben: ["aufgabe-anlegen", "aufgabe-abhaken"],
    personas: sechsPersonas,
  });
  assert.equal(standard.zellen.length, 24);
  assert.equal(standard.budget.bestaetigungNoetig, true);
  assert.equal(schrittLimitFuerPersona(demoPersonas[1], { vorwissen: "geuebt" }), 11);
  assert.throws(() => schwarmPlan({ stufe: "riesig", apps: [demoApp], aufgaben: ["aufgabe-anlegen"], personas: demoPersonas }), /Unbekannte Schwarm-Stufe/);
});

test("belegPruefen und laufBefundeExtrahieren: Belege erkennen und Nicht-Belegtes trennen", () => {
  assert.equal(belegPruefen("Neue Aufgabe", ["Menü", "Neue Aufgabe"]).belegt, true);
  assert.equal(belegPruefen("Geheimknopf", ["Menü", "Neue Aufgabe"]).belegt, false);

  const { befunde, nichtBelegt } = laufBefundeExtrahieren({
    app: { id: "demo", name: "Demo" },
    aufgabe: "aufgabe-anlegen",
    persona: { id: "jonas-18", name: "Jonas" },
    erreicht: false,
    abbruch: "aufgegeben",
    geseheneElemente: ["Neue Aufgabe", "Menü"],
    verlauf: [
      { aktion: "tippe", element: 1, name: "Winzig", fehltap: true, wirkung: "keine", gedanke: "Ich tippe auf „Fantasieknopf“." },
      { aktion: "aufgeben", gedanke: "Finde nichts." },
    ],
    auswertung: { erreicht: false, fehltaps: 1, ohneWirkung: 0, wirkungsgrad: null },
    kennzahlen: { umgreifen: 2, sackgassen: 1, tapListe: [{ zone: "umgreifen", name: "Oben" }] },
  });

  const arten = new Set(befunde.map((b) => b.art));
  assert.ok(arten.has("abbruch"));
  assert.ok(arten.has("fehltap"));
  assert.ok(arten.has("umgreifen"));
  assert.ok(arten.has("sackgasse"));
  assert.equal(nichtBelegt.length, 1);
  assert.equal(nichtBelegt[0].zitat, "Fantasieknopf");
});

test("schwarmAuswerten & schwarmMd: n von N, Bestätigte vs. Einzelhinweise, Priorität, Kosten", () => {
  const laufBasis = {
    app: { id: "demo", name: "Demo", eigene: true },
    aufgabe: "aufgabe-anlegen",
    geseheneElemente: ["Winzig", "Neue Aufgabe"],
    kostenUsd: 0.12,
  };
  const laeufe = [
    {
      ...laufBasis,
      persona: { id: "p1", name: "Jonas" },
      erreicht: true,
      verlauf: [
        { aktion: "tippe", element: 1, name: "Winzig", fehltap: true, wirkung: "keine" },
        { aktion: "tippe", element: 2, name: "Neue Aufgabe", wirkung: "ansicht" },
      ],
      auswertung: { erreicht: true, schritte: 2, taps: 2, fehltaps: 1, ohneWirkung: 0, wirkungsgrad: 0.5, klmSekunden: 4.2 },
      kennzahlen: { daumenwegMm: 80, umgreifen: 0, zurueck: 0, tapListe: [] },
    },
    {
      ...laufBasis,
      persona: { id: "p2", name: "Sara" },
      erreicht: true,
      verlauf: [
        { aktion: "tippe", element: 1, name: "Winzig", fehltap: true, wirkung: "keine" },
        { aktion: "tippe", element: 2, name: "Neue Aufgabe", wirkung: "ansicht" },
      ],
      auswertung: { erreicht: true, schritte: 2, taps: 2, fehltaps: 1, ohneWirkung: 0, wirkungsgrad: 0.8, klmSekunden: 3.8 },
      kennzahlen: { daumenwegMm: 70, umgreifen: 0, zurueck: 0, tapListe: [] },
    },
    {
      ...laufBasis,
      persona: { id: "p3", name: "Helga" },
      erreicht: true,
      verlauf: [
        { aktion: "tippe", element: 2, name: "Neue Aufgabe", wirkung: "ansicht" },
      ],
      auswertung: { erreicht: true, schritte: 1, taps: 1, fehltaps: 0, ohneWirkung: 0, wirkungsgrad: 1, klmSekunden: 2.1 },
      kennzahlen: { daumenwegMm: 40, umgreifen: 1, zurueck: 0, tapListe: [{ zone: "umgreifen", name: "Kopf" }] },
    },
  ];

  const aw = schwarmAuswerten(laeufe, {
    aufgabenMeta: { "aufgabe-anlegen": { haeufigkeit: "taeglich", kritisch: true } },
    dauerSekunden: 4.5,
  });

  assert.equal(aw.gruppen.length, 1);
  assert.equal(aw.gruppen[0].erreicht, 3);
  assert.equal(aw.gruppen[0].ersterVersuchErfolg, 0.33); // nur Helga ohne Fehltap
  assert.equal(aw.gruppen[0].entdeckbarkeit, 0.33); // nur Helga traf im 1. Schritt

  assert.equal(aw.befundeBestaetigt.length, 1);
  assert.equal(aw.befundeBestaetigt[0].art, "fehltap");
  assert.equal(aw.befundeBestaetigt[0].anzahlTester, 2);
  assert.equal(aw.befundeBestaetigt[0].gesamtTester, 3);
  assert.equal(aw.befundeBestaetigt[0].evidenz, "◐ Schwarm");

  assert.ok(aw.befundeEinzeln.some((b) => b.art === "umgreifen" && b.evidenz === "○ Hinweis"));
  assert.equal(aw.kosten.kostenUsd, 0.36);
  assert.equal(aw.kosten.schritteGesamt, 5);
  assert.equal(aw.kosten.kostenJeTesterUsd, 0.12);

  const md = schwarmMd(aw, { bedingungen: ["Stufe: smoke"] });
  assert.match(md, /fehltap \(2 von 3\)/);
  assert.match(md, /Bestätigte Befunde/);
  assert.match(md, /Einzelhinweise/);
  assert.match(md, /Gemessene KI-Kosten: 0,36 USD/);
});

test("personasFuerSchwarm wählt nach ID oder Alter inklusive Standard-Personas", () => {
  const alle = [
    { id: "jonas-18", name: "Jonas", alter: 18 },
    { id: "sara-30", name: "Sara", alter: 30 },
  ];
  const p = personasFuerSchwarm(alle, { stufe: "smoke" });
  assert.deepEqual(p.map((x) => x.alter), SCHWARM_STUFEN.smoke.alter);
  assert.equal(p[0].id, "jonas-18");
  assert.equal(p[1].id, "sara-30");
  assert.equal(p[2].alter, 65);
});


const SEITE = `<!doctype html><html lang="de"><meta name="viewport" content="width=device-width"><style>body{margin:0;font:16px sans-serif}
#neu{position:fixed;right:16px;bottom:24px;width:56px;height:56px}#winzig{position:fixed;left:8px;top:8px;width:8px;height:8px;padding:0}
#abhaken{position:fixed;left:16px;bottom:24px;width:140px;height:48px}
form{display:none;padding:16px}form.offen{display:block}input{width:100%;height:48px}</style>
<button id="winzig" aria-label="Winzig"></button>
<ul id="liste"><li data-done="false">Mathe lernen</li></ul>
<button id="abhaken" aria-label="Erledigt">Erledigt</button>
<button id="neu" aria-label="Neue Aufgabe">+</button>
<form id="f"><input id="t" aria-label="Titel"></form>
<script>
neu.onclick=()=>{f.classList.add("offen");t.focus()};
f.onsubmit=(e)=>{e.preventDefault();const li=document.createElement("li");li.textContent=t.value;liste.append(li);f.classList.remove("offen")};
abhaken.onclick=()=>{liste.firstElementChild.dataset.done="true";abhaken.setAttribute("aria-pressed","true")};
</script>`;

test("Browser-Gegenprobe: Smoke-Matrix mit 6 parallelen Testern (3 Worker, 2 Aufgaben)", { skip, timeout: 120000 }, async () => {
  const browser = await chromium.launch();
  const tmp = await mkdtemp(path.join(os.tmpdir(), "leifui-schwarm-"));
  try {
    const app = {
      id: "probe",
      name: "Probe",
      eigene: true,
      hosts: [],
      oeffnen: (page) => page.setContent(SEITE),
      aufgaben: {
        "aufgabe-anlegen": {
          aufgabe: { haeufigkeit: "taeglich", kritisch: true },
          wege: {
            ideal: async (r, page) => {
              await r.tippe(page.getByRole("button", { name: "Neue Aufgabe" }));
              await r.eingeben(page.getByRole("textbox", { name: "Titel" }), "Milch");
              await r.taste("Enter");
            },
          },
          erfolg: async (page) => (await page.locator("#liste li").count()) > 1,
        },
        "aufgabe-abhaken": {
          aufgabe: { haeufigkeit: "taeglich", kritisch: true },
          wege: { ideal: async (r, page) => { await r.tippe(page.getByRole("button", { name: "Erledigt" })); } },
          erfolg: async (page) => (await page.locator('#liste li[data-done="true"]').count()) === 1,
        },
      },
    };

    const namen = (elemente, n) => elemente.find((e) => e.name === n)?.nr;
    const personas = demoPersonas.map((p) => ({ ...p, werte: { ...p.werte, fingerUngenauigkeitMm: { wert: 3 } } }));
    const res = await schwarmAusfuehren({
      browser,
      apps: [app],
      aufgaben: ["aufgabe-anlegen", "aufgabe-abhaken"],
      personas,
      stufe: "smoke",
      parallel: 3,
      netz: "offen",
      seed: 5,
      kartenOrdner: tmp,
      entscheider: async (arg) => {
        // Entscheide sauber nach Ziel und Elementen im aktuellen Bildschirm.
        const el = arg.elemente;
        const schritt = Number(arg.prompt.match(/Schritt (\d+)/)?.[1] || 1);
        if (arg.prompt.includes("Mathe lernen")) {
          return { antwort: { gedanke: "Ich tippe auf „Erledigt“.", aktion: "tippe", element: namen(el, "Erledigt"), text: null, taste: null, richtung: null }, kostenUsd: 0.04 };
        }
        if (el.some((e) => e.name === "Titel")) {
          const wert = el.find((e) => e.name === "Titel")?.wert;
          if (!wert) return { antwort: { gedanke: "Titel eingeben.", aktion: "eingeben", element: namen(el, "Titel"), text: "Milch", taste: null, richtung: null }, kostenUsd: 0.04 };
          return { antwort: { gedanke: "Absenden.", aktion: "taste", element: null, text: null, taste: "Enter", richtung: null }, kostenUsd: 0.04 };
        }
        if (schritt === 1) return { antwort: { gedanke: "Ich tippe auf „Winzig“.", aktion: "tippe", element: namen(el, "Winzig"), text: null, taste: null, richtung: null }, kostenUsd: 0.04 };
        return { antwort: { gedanke: "Ich tippe auf „Neue Aufgabe“.", aktion: "tippe", element: namen(el, "Neue Aufgabe"), text: null, taste: null, richtung: null }, kostenUsd: 0.04 };
      },
    });

    assert.equal(res.plan.zellen.length, 6);
    assert.equal(res.laeufe.length, 6);
    // Deterministische Reihenfolge trotz paralleler Worker: zuerst 3x aufgabe-anlegen, dann 3x aufgabe-abhaken.
    assert.deepEqual(res.laeufe.slice(0, 3).map((l) => l.aufgabe), ["aufgabe-anlegen", "aufgabe-anlegen", "aufgabe-anlegen"]);
    assert.deepEqual(res.laeufe.slice(3, 6).map((l) => l.aufgabe), ["aufgabe-abhaken", "aufgabe-abhaken", "aufgabe-abhaken"]);
    assert.ok(res.laeufe.every((l) => l.erreicht), JSON.stringify(res.laeufe.map((l) => ({ a: l.aufgabe, ok: l.erreicht, abbruch: l.abbruch }))));
    assert.ok(res.auswertung.befundeBestaetigt.some((b) => b.art === "fehltap" && b.anzahlTester >= 2));
    assert.ok(res.auswertung.kosten.kostenUsd > 0);
    assert.equal(res.karten.length, 2);
    assert.match(await readFile(path.join(tmp, "probe-aufgabe-anlegen.svg"), "utf8"), /<svg/);
    const md = schwarmMd(res.auswertung);
    assert.match(md, /fehltap/);
  } finally {
    await rm(tmp, { recursive: true, force: true });
    await browser.close();
  }
});
