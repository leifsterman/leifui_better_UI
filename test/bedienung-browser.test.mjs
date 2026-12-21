import test from "node:test";
import assert from "node:assert/strict";
import { bedienRekorder, kontextFuer, wirkungAus, aehnlichkeit, neuAnteil } from "../src/bedienung-browser.mjs";
import { befundeAus } from "../src/bedienung-regeln.mjs";
import { chromium, skip } from "./helfer/browser.mjs";

// Gegenprobe im echten Browser: dieselbe Aufgabe („Aufgabe anlegen“) in einer guten und einer schlechteren
// Fassung. Misst das Werkzeug etwas, muss die schlechtere Fassung schlechtere Zahlen liefern.
const seite = (gut) => `<!doctype html><html lang="de"><meta name="viewport" content="width=device-width">
<style>body{margin:0;font:16px sans-serif;height:100vh}header{height:48px;display:flex;align-items:center;padding:0 8px;background:#eee}
#plus{width:${gut ? 56 : 28}px;height:${gut ? 56 : 28}px;${gut ? "position:fixed;right:16px;bottom:24px;border-radius:50%" : ""}}
form{display:none;${gut ? "position:fixed;left:0;right:0;bottom:0;padding:16px;background:#fafafa" : "padding:8px"}}form.offen{display:block}
input{width:100%;height:44px;box-sizing:border-box}#speichern{height:${gut ? 48 : 28}px;${gut ? "width:100%;margin-top:8px" : "position:fixed;top:8px;right:8px"}}
#tote{margin:16px;color:#06c;text-decoration:underline}</style>
<header>${gut ? "<b>Aufgaben</b>" : '<button id="plus" aria-label="Neu">+</button><b>Aufgaben</b>'}</header>
<p id="tote">Mehr erfahren</p><ul id="liste"></ul>
${gut ? '<button id="plus" aria-label="Neue Aufgabe">+</button>' : ""}
<form id="f"><input id="titel" aria-label="Titel"><button id="speichern" type="submit">Speichern</button>${gut ? '<button type="button" id="abbrechen">Abbrechen</button>' : ""}</form>
<script>plus.onclick=()=>{f.classList.add("offen");titel.focus()};f.onsubmit=(e)=>{e.preventDefault();const li=document.createElement("li");li.textContent=titel.value;liste.append(li);f.classList.remove("offen");titel.value=""}</script>`;



test("Wirkung: Ansicht, Änderung, keine", () => {
  assert.equal(wirkungAus({ url: "a", signatur: ["x"], mut: 1 }, { url: "b", signatur: ["x"], mut: 1 }), "ansicht");
  assert.equal(wirkungAus({ url: "a", signatur: ["x", "y"], mut: 1 }, { url: "a", signatur: ["z", "w"], mut: 2 }), "ansicht");
  assert.equal(wirkungAus({ url: "a", signatur: ["x"], mut: 1 }, { url: "a", signatur: ["x"], mut: 3 }), "aenderung");
  assert.equal(wirkungAus({ url: "a", signatur: ["x"], mut: 1 }, { url: "a", signatur: ["x"], mut: 1 }), "keine");
  assert.equal(wirkungAus({ url: "a", signatur: ["x"], mut: 1, fokus: "" }, { url: "a", signatur: ["x"], mut: 1, fokus: "INPUT#t" }), "aenderung");
  assert.equal(aehnlichkeit([], []), 1);
  // Blatt öffnet sich über der Seite: alte Knöpfe bleiben, viele neue kommen dazu
  const alt = ["a", "b", "c", "d", "e", "f", "g"];
  assert.equal(wirkungAus({ url: "a", signatur: alt, mut: 1 }, { url: "a", signatur: [...alt, "x", "y", "z", "w"], mut: 2 }), "ansicht");
  assert.equal(wirkungAus({ url: "a", signatur: alt, mut: 1 }, { url: "a", signatur: [...alt, "x"], mut: 2 }), "aenderung");
  assert.equal(neuAnteil([], []), 0);
});

test("Gegenprobe im Browser: schlechtere Fassung misst schlechter", { skip, timeout: 60000 }, async () => {
  const browser = await chromium.launch();
  try {
    const lauf = async (gut) => {
      const ctx = await browser.newContext(kontextFuer("handy"));
      const page = await ctx.newPage();
      await page.setContent(seite(gut));
      const r = await bedienRekorder(page, { warteMs: 50 });
      await r.tippe(page.locator("#plus"));
      await r.eingeben(page.locator("#titel"), "Milch");
      await r.tippe(page.locator("#speichern"));
      assert.equal(await page.locator("#liste li").textContent(), "Milch", "Aufgabe erledigt");
      const k = r.kennzahlen();
      const p = r.protokoll();
      await ctx.close();
      return { k, p };
    };
    const gut = await lauf(true);
    const schlecht = await lauf(false);
    assert.equal(gut.k.taps, 2); // Plus, Speichern (das Feld hat nach „Plus“ schon den Fokus)
    assert.equal(gut.k.eingabeZeichen, 5);
    assert.equal(gut.k.umgreifen, 0, JSON.stringify(gut.k.tapListe));
    assert.ok(schlecht.k.umgreifen >= 2, JSON.stringify(schlecht.k.tapListe));
    assert.ok(schlecht.k.daumenwegMm > gut.k.daumenwegMm, `${schlecht.k.daumenwegMm} > ${gut.k.daumenwegMm}`);
    assert.ok(schlecht.k.klmSekunden > gut.k.klmSekunden);
    assert.equal(gut.p[0].ziel.name, "Neue Aufgabe", "Name des getroffenen Elements");
    assert.ok(gut.p.every((a) => a.typ !== "tap" || a.wirkung !== "keine"), "jeder Tap wirkt");
    assert.equal(gut.k.sackgassen, 0, "Formular mit Abbrechen ist keine Sackgasse");
    assert.equal(schlecht.k.sackgassen, 1, "Formular ohne Ausweg und ohne Verlaufseintrag ist eine Sackgasse");
    assert.ok(gut.k.wartezeitMaxS < 1, `sofortige Reaktion, gemessen ${gut.k.wartezeitMaxS} s`);
    assert.ok(gut.k.layoutVerschiebung < 0.05, `kein Springen, gemessen ${gut.k.layoutVerschiebung}`);

    // Fehltap wird erkannt: Tap auf toten Text
    const ctx = await browser.newContext(kontextFuer("handy"));
    const page = await ctx.newPage();
    await page.setContent(seite(true));
    const r = await bedienRekorder(page, { warteMs: 50 });
    await r.tippe(page.locator("#tote"));
    assert.equal(r.kennzahlen().fehltaps, 1);
    await ctx.close();

    // Falscher Viewport wird abgelehnt statt falsch gemessen
    const ctx2 = await browser.newContext({ viewport: { width: 800, height: 600 } });
    await assert.rejects(bedienRekorder(await ctx2.newPage()), /passt nicht zu Gerät/);
    await ctx2.close();
  } finally {
    await browser.close();
  }
});

// Gegenprobe für Warten und Springen: eine Seite wartet 1,5 s auf den Server, eine schiebt spät ein Banner über die Liste.
const traege = `<!doctype html><html lang="de"><meta name="viewport" content="width=device-width"><style>body{margin:0;font:16px sans-serif}button{width:200px;height:56px;margin:300px 0 0 120px}</style>
<button id="laden">Laden</button><ul id="l"></ul>
<script>laden.onclick=async()=>{const t=await (await fetch("https://leifui.test/eintraege")).json();for(const x of t){const li=document.createElement("li");li.textContent=x;l.append(li)}}</script>`;
const springend = `<!doctype html><html lang="de"><meta name="viewport" content="width=device-width"><style>body{margin:0;font:16px sans-serif}li{height:60px}button{width:200px;height:56px;margin:0 0 0 120px}</style>
<div id="oben"></div><ul>${"<li>Eintrag</li>".repeat(8)}</ul><button id="weiter">Weiter</button>
<script>setTimeout(()=>{oben.style.height="160px";oben.textContent="Angebot"},800)</script>`;

test("Gegenprobe im Browser: Warten und Springen werden gemessen", { skip, timeout: 60000 }, async () => {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext(kontextFuer("handy"));
    const page = await ctx.newPage();
    await page.route("https://leifui.test/eintraege", async (route) => {
      await new Promise((ok) => setTimeout(ok, 1500));
      await route.fulfill({ contentType: "application/json", body: JSON.stringify(["A", "B", "C"]), headers: { "access-control-allow-origin": "*" } });
    });
    await page.setContent(traege);
    const r = await bedienRekorder(page, { warteMs: 50 });
    await r.tippe(page.locator("#laden"));
    const k = r.kennzahlen();
    assert.ok(k.wartezeitMaxS >= 1.4 && k.wartezeitMaxS < 3, `Warten ${k.wartezeitMaxS} s`);
    assert.ok(befundeAus(k).some((b) => b.art === "warten"));

    // Eine Dauer-Animation (JS ändert ständig Attribute) darf weder Warten vortäuschen noch Fehltaps verdecken.
    const page3 = await ctx.newPage();
    await page3.setContent(`<!doctype html><html lang="de"><meta name="viewport" content="width=device-width"><style>body{margin:0}p{margin:300px 0 0 120px;width:200px;height:56px}</style>
<div id="uhr" data-t="0"></div><svg width="40" height="40"><circle id="k" r="5" cx="5" cy="5"/></svg><p id="text">Nur Text</p>
<script>setInterval(()=>{uhr.dataset.t=Date.now();k.setAttribute("cx",String(5+Math.random()*30))},16)</script>`);
    const r3 = await bedienRekorder(page3, { warteMs: 50 });
    await r3.tippe(page3.locator("#text"));
    const k3 = r3.kennzahlen();
    assert.equal(k3.fehltaps, 1, "Tap auf Text bleibt ein Fehltap trotz Animation");
    assert.ok(k3.wartezeitMaxS < 1, `Animation ist kein Warten: ${k3.wartezeitMaxS} s`);

    const page2 = await ctx.newPage();
    await page2.setContent(springend);
    const r2 = await bedienRekorder(page2, { warteMs: 50 });
    await page2.waitForTimeout(1200);
    await r2.tippe(page2.locator("#weiter"));
    const k2 = r2.kennzahlen();
    assert.ok(k2.layoutVerschiebung > 0.1, `Springen ${k2.layoutVerschiebung}`);
    assert.ok(befundeAus(k2).some((b) => b.art === "springt"));
    await ctx.close();
  } finally {
    await browser.close();
  }
});

// Wirksame Trefferfläche statt sichtbarem Kasten: ein 26-px-Haken im <label> mit unsichtbarer Vergrößerung
// (::after 54 × 44) und ein 56-px-Knopf, dessen linke Hälfte ein Nachbar überdeckt.
const flaechen = `<!doctype html><html lang="de"><meta name="viewport" content="width=device-width"><style>
body{margin:0;font:16px sans-serif}label{position:absolute;left:150px;top:400px;display:inline-flex}
label::after{content:"";position:absolute;top:calc(50% - 22px);bottom:calc(50% - 22px);left:-23px;right:-5px}
input{width:26px;height:26px;margin:0}
#knopf{position:absolute;left:150px;top:600px;width:56px;height:56px;padding:0}
#nachbar{position:absolute;left:98px;top:590px;width:80px;height:80px;background:#ddd}</style>
<label><input type="checkbox" id="haken" aria-label="Erledigt"></label>
<button id="knopf" aria-label="Knopf">+</button><div id="nachbar"></div>`;

test("Gegenprobe im Browser: wirksame Trefferfläche statt Kasten", { skip, timeout: 60000 }, async () => {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext(kontextFuer("handy"));
    const page = await ctx.newPage();
    await page.setContent(flaechen);
    const r = await bedienRekorder(page, { warteMs: 50 });
    await r.tippe(page.locator("#haken"));
    await r.tippe(page.locator("#knopf"));
    const [haken, knopf] = r.protokoll().filter((a) => a.typ === "tap").map((a) => a.ziel);
    assert.equal(haken.boxW, 26);
    assert.ok(haken.w >= 52 && haken.w <= 56, `Haken breit ${haken.w}`);
    assert.ok(haken.h >= 43 && haken.h <= 45, `Haken hoch ${haken.h}`);
    assert.equal(knopf.boxW, 56);
    assert.ok(knopf.w >= 27 && knopf.w <= 29, `Nachbar verdeckt die linke Hälfte: ${knopf.w}`);
    await ctx.close();
  } finally {
    await browser.close();
  }
});

test("Gegenprobe im Browser: Autofokus beim Laden spart auf dem Handy keinen Tap", { skip, timeout: 60000 }, async () => {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext(kontextFuer("handy"));
    const page = await ctx.newPage();
    await page.setContent('<!doctype html><meta name="viewport" content="width=device-width"><input id="t" aria-label="Neu" autofocus style="width:100%;height:56px"><script>t.focus()</script>');
    assert.equal(await page.evaluate(() => document.activeElement?.id), "t", "Feld hat den Fokus ohne Nutzergeste");
    const r = await bedienRekorder(page, { warteMs: 50 });
    await r.eingeben(page.locator("#t"), "Milch");
    await r.taste("Enter");
    // Ohne Nutzergeste öffnen Handy-Browser die Tastatur nicht: der Mensch tippt ins Feld.
    assert.equal(r.kennzahlen().taps, 1);
    // Danach (Fokus aus eigener Handlung) wird nicht erneut getippt.
    await r.eingeben(page.locator("#t"), " und Brot");
    assert.equal(r.kennzahlen().taps, 1);
    await ctx.close();
  } finally { await browser.close(); }
});
