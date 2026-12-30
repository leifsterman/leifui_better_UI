// Laufende App umgestalten: Was echte React-, Vue- und Svelte-Apps anders machen als eine einfache Testseite.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { ablauf } from "../src/atelier-ablauf.mjs";
import { appLesen, aufnehmen } from "../src/atelier-ki.mjs";
import { knotenAnlegen, projektNeu, vorrang } from "../src/atelier-regeln.mjs";
import { speicher } from "../src/atelier-speicher.mjs";
import { server, TOKEN } from "../src/ui.mjs";
import { vorschauServer } from "../src/vorschau-server.mjs";
import { chromium, skip } from "./helfer/browser.mjs";
import { routerApp } from "./helfer/router-app.mjs";

/** Wartet auf die Wirkung statt auf eine feste Zeit; nennt am Ende den falschen Wert. */
async function wird(lesen, soll, was) {
  let ist = await lesen();
  for (const schluss = Date.now() + 15000; ist !== soll && Date.now() < schluss; ist = await lesen()) await new Promise((ok) => setTimeout(ok, 50));
  assert.equal(ist, soll, was);
}
const stilVon = (ort, name = "color") => () => ort.evaluate((e, n) => getComputedStyle(e)[n], name);

test("Vorrang: Regeln schlagen Scoped CSS, Wurzel und Pseudoelemente bleiben gültig", () => {
  const n = ":not(#leifui)";
  for (const [ein, aus] of [
    [".titel", `.titel${n}`],
    [".karte .knopf, a:hover", `.karte .knopf${n}, a:hover${n}`],
    [".karte::before", `.karte${n}::before`],
    ["li:after", `li${n}:after`],
    [':is(.a, .b) [title="x, y"]', `:is(.a, .b) [title="x, y"]${n}`],
    [":root", ":root"], ["html[data-theme=dark]", "html[data-theme=dark]"], ['[data-theme="dark"]', '[data-theme="dark"]'],
    ["@media print", "@media print"], [`.titel${n}`, `.titel${n}`], ["", ""],
  ]) assert.equal(vorrang(ein), aus, ein);
});

test("Entwurf über der App: Regeln bekommen Vorrang, eine Anmeldeseite wird gemeldet, frühere Stände bleiben lesbar", async () => {
  const wurzel = await mkdtemp(path.join(os.tmpdir(), "leifui-app-")), ablage = speicher(wurzel);
  try {
    const a = ablauf({
      speicher: ablage, bridge: "", tafel: async () => Buffer.from("x"), bildErzeugen: async () => ({ media_type: "image/png", data: "AAAA" }), juror: async () => ({ urteil: "zweite" }),
      ki: async () => ({ designs: [{ titel: "Grün", idee: "i", regeln: [{ selektor: ".titel", eigenschaft: "color", wert: "green" }, { selektor: ":root", eigenschaft: "--akzent", wert: "green" }] }] }),
      appZugang: async () => ({ basis: "http://127.0.0.1:1" }),
      appLesen: async () => ({ hinweis: "Statt „Start“ zeigt die App ihre Anmeldung.", tokens: [], selektoren: ["h1.titel"], bild: { media_type: "image/jpeg", data: "AAAA" } }),
      aufnehmen: async ({ seiten }) => ({ bilder: seiten.map((s) => ({ seite: s.id, media_type: "image/jpeg", data: "AAAA" })), fehler: [] }),
    });
    const id = await a.anlegen({ auftrag: "Lager", art: "app", appUrl: "http://localhost:5173", seiten: "Start=/" });
    const j = a.richtungen(id, { anzahl: 1, seed: 3 });
    await a.fertig(j);
    assert.match(a.job(j.id).fehler.join(), /zeigt die App ihre Anmeldung/);
    const { css } = await a.designInfo(id, 1);
    assert.match(css, /\.titel:not\(#leifui\)/);
    assert.match(css, /:root\s*\{\s*--akzent/);
    // Bei Apps kommt das CSS einzeln: auch das eines früheren Stands.
    const k = (await a.sicht(id)).knoten[0];
    await ablage.standAblegen(id, k.id, 7);
    await ablage.entwurfSchreiben(id, k.id, { css: ".neu{color:red}" });
    assert.equal((await a.designInfo(id, 1, "7")).css, css);
    assert.match((await a.designInfo(id, 1, String(k.stand))).css, /\.neu/);
  } finally { await rm(wurzel, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});

/** Vorschau allein, ohne Oberfläche und Browser. */
async function mitVorschau(sitzung, f) {
  const v = vorschauServer({ token: "schluessel", projekt: async () => ({ sitzung: sitzung(), initDatei: null }), oberflaechePort: () => 1, demoHtml: "", senden: (r, code, daten, typ = "application/json") => r.writeHead(code, { "content-type": typ }).end(typeof daten === "string" ? daten : JSON.stringify(daten)) });
  try { await v.starten(); await f(v); } finally { v.beenden(); }
}
const kopf = ({ cookie }, mehr = "") => ({ cookie: `${cookie.name}=${cookie.value}${mehr}` });

test("Vorschau: Anmeldung für die Aufnahmen nur mit Zugang, je App getrennt, ohne LeifUIs eigenes Cookie", async () => {
  await mitVorschau(() => null, async (v) => {
    const A = { origin: "http://127.0.0.1:1" }, a = await v.appZugang(A), senden = (headers) => fetch(`${a.basis}/studio-sitzung`, { method: "POST", headers, body: JSON.stringify({ lokal: { token: "abc" }, sitzung: { ort: "x" } }) });
    assert.equal((await senden({})).status, 403);
    assert.equal((await senden({ ...kopf(a), origin: "https://boese.example" })).status, 403);
    assert.equal((await v.appZugang(A)).anmeldung, undefined);
    assert.equal((await senden(kopf(a, "; sitz=ok"))).status, 204);
    assert.deepEqual((await v.appZugang(A)).anmeldung, { cookies: [{ name: "sitz", value: "ok" }], lokal: { token: "abc" }, sitzung: { ort: "x" } });
    assert.equal((await v.appZugang({ origin: "http://127.0.0.1:2" })).anmeldung, undefined, "eine andere App bekommt nichts davon");
  });
});

test("Vorschau: 127.0.0.1 erreicht eine App, die wie Vite nur auf ::1 horcht, auch den WebSocket", async (t) => {
  const app = routerApp();
  let port;
  try { port = await app.horchen("::1"); } catch { return t.skip("kein IPv6 auf diesem Rechner"); }
  try {
    // „sitzung“ aus leifui.json steht in der anderen Schreibweise: Es ist trotzdem dieselbe App.
    await mitVorschau(() => ({ url: `http://localhost:${port}/`, speicher: { probe: "wert-aus-leifui-json" } }), async (v) => {
      const z = await v.appZugang({ origin: `http://127.0.0.1:${port}` }), r = await fetch(z.basis, { headers: kopf(z) }), html = await r.text();
      assert.equal(r.status, 200, html);
      assert.match(html, /<title>Lager/);
      assert.match(html, /wert-aus-leifui-json/);
      const antwort = await new Promise((ok, no) => {
        const q = http.request(`${z.basis}/`, { headers: { ...kopf(z), origin: z.basis, connection: "Upgrade", upgrade: "websocket", "sec-websocket-version": "13", "sec-websocket-key": "AAAAAAAAAAAAAAAAAAAAAA==" } });
        q.on("upgrade", (x, s) => { s.destroy(); ok(x.statusCode); }); q.on("response", (x) => ok(x.statusCode)); q.on("error", no); q.end();
      });
      assert.equal(antwort, 101);
    });
    await mitVorschau(() => ({ url: `http://localhost:${port + 1}/`, speicher: { probe: "wert-aus-leifui-json" } }), async (v) => {
      const z = await v.appZugang({ origin: `http://127.0.0.1:${port}` });
      assert.doesNotMatch(await (await fetch(z.basis, { headers: kopf(z) })).text(), /wert-aus-leifui-json/, "anderer Port, andere App");
    });
  } finally { await app.beenden(); }
});

test("Vorschau: Ist LeifUI kurz beschäftigt, verwirft es die Verbindung zur App nicht", async () => {
  const app = routerApp(), port = await app.horchen();
  try {
    // Gleich nach dem Verbinden steht der Prozess 1,2 s still, wie auf einem ausgelasteten Rechner.
    await mitVorschau(() => { setImmediate(() => { for (const bis = Date.now() + 1200; Date.now() < bis;); }); return null; }, async (v) => {
      for (const name of ["127.0.0.1", "localhost"]) {
        const z = await v.appZugang({ origin: `http://${name}:${port}` });
        assert.match(await (await fetch(z.basis, { headers: kopf(z) })).text(), /<title>Lager/, name);
      }
    });
  } finally { await app.beenden(); }
});

const CSS = `:root{--ecke:9px} ${vorrang(".titel")}{color:rgb(1, 2, 3)} ${vorrang('button[class*="_knopf_"]')}{color:rgb(4, 5, 6)}`;

/** Öffnet ein fertiges Design über der App im Atelier (Einzelansicht) und meldet sich in der App an. */
async function mitAtelier(app, seiten, f, vorAnmeldung = async () => {}) {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "leifui-app-")), vorher = process.env.LEIFUI_PROJEKT;
  process.env.LEIFUI_PROJEKT = tmp;
  const srv = server(), appUrl = `http://127.0.0.1:${await app.horchen()}`;
  let browser;
  try {
    await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
    await srv.vorschau.bereit;
    const ablage = speicher(), p = projektNeu({ auftrag: "Lager", art: "app", appUrl, seiten });
    const k = Object.assign(knotenAnlegen(p, { stufe: "stil", titel: "Neu" }), { status: "fertig", seiten: p.seiten.map((s) => s.id), stand: 1, verlauf: [{ stand: 1, zeit: "", angenommen: true, text: "b" }] });
    const id = await ablage.anlegen(p);
    await ablage.entwurfSchreiben(id, k.id, { css: ".titel:not(#leifui){color:rgb(7, 7, 7)}" });
    await ablage.standAblegen(id, k.id, 0);
    await ablage.entwurfSchreiben(id, k.id, { css: CSS });
    const quelle = async () => ({ ...(await srv.vorschau.appZugang({ origin: appUrl })), css: CSS });
    await vorAnmeldung({ p, quelle });
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }), fehler = [];
    page.setDefaultTimeout(20000);
    page.on("pageerror", (e) => fehler.push(e.message));
    await page.goto(`http://127.0.0.1:${srv.address().port}/atelier?t=${TOKEN}`);
    await page.getByRole("button", { name: "Öffnen" }).first().click();
    const rahmen = page.frameLocator(".geraet iframe").first(), basis = (await quelle()).basis;
    await rahmen.getByRole("button", { name: "Anmelden" }).click();
    const o = {
      page, p, quelle, rahmen, titel: rahmen.locator("h1"), knopf: rahmen.getByRole("button", { name: "Speichern" }),
      frame: () => page.frames().find((x) => x.url().startsWith(basis)),
      reiter: (name) => page.getByRole("group", { name: "Seiten" }).getByRole("button", { name, exact: true }),
      seiteIst: (name) => o.titel.filter({ hasText: `${name} von Sara` }).waitFor(),
      entwurfDa: async (wo) => { await wird(stilVon(o.titel), "rgb(1, 2, 3)", `Titel ${wo}`); await wird(stilVon(o.knopf), "rgb(4, 5, 6)", `Knopf ${wo}`); await wird(stilVon(o.knopf, "borderTopLeftRadius"), "9px", `Variable ${wo}`); },
      entwurf: (css) => ablage.entwurfSchreiben(id, k.id, { css }),
      /** Legt ein Projekt ungeprüft ab, wie eines, das mit einem fremden Ordner kommt. */
      fremdesProjekt: async (pfad) => { const x = await ablage.laden(id); x.seiten[0].pfad = pfad; const neu = await ablage.anlegen(x); await ablage.entwurfSchreiben(neu, k.id, { css: "" }); return neu; },
      basis,
    };
    await o.seiteIst("Start");
    await f(o);
    assert.deepEqual(fehler, []);
  } finally {
    await browser?.close();
    await srv.atelier.beenden();
    srv.closeAllConnections();
    await new Promise((ok) => srv.close(ok));
    await app.beenden();
    if (vorher === undefined) delete process.env.LEIFUI_PROJEKT; else process.env.LEIFUI_PROJEKT = vorher;
    await rm(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

test("Laufende App mit Router: Entwurf, Seitenreiter, Neuladen, Hot Reload, Handy und Anmeldung", { skip, timeout: 180000 }, async () => {
  const app = routerApp(), profil = { titel: "Profil", pfad: "/profil" };
  await mitAtelier(app, "Start=/,Profil=/profil", async ({ page, quelle, rahmen, titel, knopf, frame, reiter, seiteIst, entwurfDa, entwurf, fremdesProjekt, basis }) => {
    await entwurfDa("auf der Startseite");
    // Klick in der App: Die Stile der Seite kommen erst jetzt, der Entwurf gewinnt trotzdem, und der Reiter geht mit.
    await rahmen.getByRole("link", { name: "Profil" }).click();
    await seiteIst("Profil");
    await entwurfDa("auf der nachgeladenen Seite");
    await wird(() => reiter("Profil").getAttribute("aria-current"), "true", "Reiter folgt der App");
    // Neuladen in der App: gleiche Seite, weiter angemeldet, weiter ein Handy.
    const touch = () => frame()?.evaluate(() => document.documentElement?.dataset.studioTouch ?? null).catch(() => "lädt");
    await frame().evaluate(() => { window.alt = true; location.reload(); });
    await wird(() => frame()?.evaluate(() => window.alt === undefined).catch(() => false), true, "neu geladen");
    await seiteIst("Profil");
    await wird(touch, "1", "Handy nach dem Neuladen");
    await entwurfDa("nach dem Neuladen");
    // Hot Reload tauscht nur die Stile der App.
    await frame().evaluate(() => { window.marke = 1; });
    app.hotReload(".titel[data-v-1a2b]{color:rgb(9,9,9);padding-top:41px}");
    await wird(stilVon(titel, "paddingTop"), "41px", "Hot Reload kommt an");
    await wird(stilVon(titel), "rgb(1, 2, 3)", "Entwurf nach Hot Reload");
    assert.equal(await frame().evaluate(() => window.marke), 1, "ohne Neuladen");
    // Aufnahmen und Messung sehen die App angemeldet, die KI bekommt Selektoren, die eine Änderung an der Datei überstehen.
    await wird(async () => (await quelle()).anmeldung?.cookies[0]?.value, "ok", "Anmeldung gemerkt");
    const g = await appLesen({ quelle: await quelle(), seite: profil });
    assert.equal(g.hinweis, "");
    assert.match(g.selektoren.join("\n"), /Profil von Sara/);
    assert.match(g.selektoren.join("\n"), /^button\[class\*="_knopf_"\]/m);
    // Auswählen in der App liefert ebenso einen haltbaren Selektor.
    await page.evaluate(() => addEventListener("message", (e) => { if (e.data?.typ === "leifui:element") window.gewaehlt = e.data.element.selektor; }));
    await page.getByRole("button", { name: "Bereich ändern" }).click();
    await wird(async () => { await knopf.click(); return page.evaluate(() => /\[class\*="_knopf_"\]/.test(window.gewaehlt || "") && !/1x9zz/.test(window.gewaehlt)); }, true, "Selektor aus der Auswahl");
    // Reiter führt zurück, PC schaltet das Handy ab.
    await reiter("Start").click();
    await seiteIst("Start");
    await page.getByRole("radio", { name: "PC" }).click();
    await wird(touch, null, "PC ist kein Handy");
    await seiteIst("Start");
    await entwurfDa("am PC");
    // Ohne Entwurf ist das Original wieder da.
    await entwurf("");
    await page.reload();
    await page.getByRole("button", { name: "Öffnen" }).first().click();
    await seiteIst("Start");
    await wird(stilVon(titel), "rgb(34, 34, 34)", "Original Titel");
    await wird(stilVon(knopf), "rgb(0, 85, 204)", "Original Knopf");
    await wird(stilVon(knopf, "borderTopLeftRadius"), "1px", "Original Variable");
    // Eine fremde Projektdatei führt weder den Rahmen noch LeifUIs Browser aus der App hinaus.
    for (const pfad of ["javascript:parent.boese=1", "//127.0.0.1:1/x"]) {
      const fremd = await fremdesProjekt(pfad);
      await page.reload();
      await page.locator("#projekt").selectOption(fremd);
      await page.getByRole("button", { name: "Öffnen" }).first().click();
      const ende = pfad.replace(/^\/+/, "");
      await wird(async () => (await page.locator(".geraet iframe").first().getAttribute("src"))?.split("?")[0], `${basis}/${ende}`, "Rahmen bleibt in der App");
      await titel.filter({ hasText: "von Sara" }).waitFor();
      assert.equal(await page.evaluate(() => window.boese), undefined);
      assert.match((await appLesen({ quelle: await quelle(), seite: { titel: "Fremd", pfad } })).selektoren.join(), /von Sara/);
    }
  }, async ({ quelle }) => {
    app.warten = 1300; // Die App leitet erst um, wenn ihr Server geantwortet hat.
    assert.match((await appLesen({ quelle: await quelle(), seite: profil })).hinweis, /Statt „Profil“ zeigt die App ihre Anmeldung/);
    app.warten = 0;
  });
});

test("Laufende App mit Hash-Router und Token: jede Seite aufnehmen, Seitenwechsel, früherer Stand", { skip, timeout: 180000 }, async () => {
  await mitAtelier(routerApp({ hash: true, token: true }), "Start=/#/,Profil=/#/profil", async ({ page, p, quelle, titel, frame, reiter, seiteIst, entwurfDa }) => {
    await entwurfDa("auf der Startseite");
    await reiter("Profil").click();
    await seiteIst("Profil");
    await entwurfDa("nach dem Wechsel im „#“");
    assert.equal(await frame().evaluate(() => location.search + location.hash), "?studio-touch=1#/profil");
    await wird(async () => (await quelle()).anmeldung?.lokal.token, "geheim", "Token gemerkt");
    const { bilder } = await aufnehmen({ quelle: await quelle(), seiten: p.seiten, messen: false });
    assert.equal(bilder.length, 2);
    assert.notEqual(bilder[0].data, bilder[1].data, "zwei verschiedene Seiten");
    const g = await appLesen({ quelle: await quelle(), seite: p.seiten[1] });
    assert.equal(g.hinweis, "");
    assert.match(g.selektoren.join("\n"), /Profil von Sara/);
    // Verlauf: Der frühere Stand zeigt sein eigenes CSS.
    await page.getByRole("tab", { name: "Verlauf" }).or(page.getByRole("button", { name: "Verlauf" })).first().click();
    await page.getByRole("button", { name: "Ansehen" }).last().click();
    await seiteIst("Profil");
    await wird(stilVon(titel), "rgb(7, 7, 7)", "früherer Stand");
  });
});
