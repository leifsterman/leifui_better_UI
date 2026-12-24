// LeifUI Atelier – Verbindungen nach außen: lokale KI-CLI (strukturierte Antworten), Bildgenerator, Browser (Fotos, Messung).
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { browserStarten } from "./browser-start.mjs";
import { cliStarten, codexIsoliertVorbereiten } from "./cli-start.mjs";
import { claudeUmgebung, kiNachricht } from "./claude.mjs";
import { anbieterKette, istFatalerJurorFehler, schemaStrikt } from "./juror-regeln.mjs";
import { axePruefen, ruhigWarten } from "./testpersonen-browser.mjs";

const jsonLesen = (roh) => {
  const s = String(roh || "").trim();
  for (const t of [s, s.match(/\{[\s\S]*\}/)?.[0]]) { if (!t) continue; try { const j = JSON.parse(t); if (j && typeof j === "object") return typeof j.response === "string" ? jsonLesen(j.response) : j; } catch {} }
  return null;
};

async function mitAnbieter(anbieter, { system, text, schema, bilder, modell, aufwand, beiStart, zeitMs, cwd }) {
  if (anbieter === "claude") {
    const args = ["-p", "--output-format", "stream-json", "--verbose", "--input-format", "stream-json", "--model", modell, "--effort", aufwand, "--tools", "", "--strict-mcp-config",
      "--disable-slash-commands", "--no-session-persistence", "--system-prompt", system, "--json-schema", JSON.stringify(schema)];
    const r = await cliStarten("claude", args, { stdinText: kiNachricht(text, bilder), cwd, env: claudeUmgebung(process.env), zeitMs, beiStart });
    const ende = r.aus.split("\n").map((z) => { try { return JSON.parse(z); } catch { return null; } }).filter((e) => e?.type === "result").at(-1);
    if (!ende) throw new Error(`claude endete mit ${r.code}: ${r.fehler.slice(0, 300)}`);
    if (ende.is_error) throw new Error(`claude: ${String(ende.result || "Fehler").slice(0, 300)}`);
    return ende.structured_output ?? jsonLesen(ende.result);
  }
  const tmp = await mkdtemp(path.join(os.tmpdir(), "leifui-atelier-"));
  let heim = null;
  try {
    const pfade = [];
    for (const [i, b] of bilder.entries()) { const p = path.join(tmp, `bild-${i + 1}.${b.media_type.split("/")[1].replace("jpeg", "jpg")}`); await writeFile(p, Buffer.from(b.data, "base64")); pfade.push(p); }
    if (anbieter === "codex") {
      heim = await codexIsoliertVorbereiten({});
      const s = path.join(tmp, "schema.json"), a = path.join(tmp, "antwort.json");
      await writeFile(s, JSON.stringify(schemaStrikt(schema)));
      const r = await cliStarten("codex", ["exec", "--ephemeral", "--skip-git-repo-check", "-s", "read-only", "--color", "never", "--output-schema", s, "-o", a, ...pfade.flatMap((p) => ["-i", p]), "-"], { stdinText: `${system}\n\n${text}`, cwd: tmp, env: heim.env, zeitMs, beiStart });
      const j = jsonLesen(await readFile(a, "utf8").catch(() => r.aus));
      if (!j) throw new Error(`codex endete mit ${r.code}: ${(r.fehler || r.aus).trim().slice(-300)}`);
      return j;
    }
    // Der lange Auftrag geht über die Standardeingabe: Windows begrenzt Befehlszeilen auf rund 32.000 Zeichen.
    const r = await cliStarten("gemini", ["--skip-trust", "-o", "json", "-p", "Bearbeite den Auftrag aus der Standardeingabe."], { stdinText: `${system}\n\n${text}\n\n${pfade.map((p, i) => `Bild ${i + 1}: @${p}`).join("\n")}\n\nAntworte nur als gültiges JSON nach diesem Schema:\n${JSON.stringify(schema)}`, cwd: tmp, zeitMs, beiStart });
    const j = jsonLesen(r.aus);
    if (!j) throw new Error(`gemini endete mit ${r.code}: ${(r.fehler || r.aus).trim().slice(-300)}`);
    return j;
  } finally {
    await rm(tmp, { recursive: true, force: true }).catch(() => {});
    if (heim) await rm(heim.homeDir, { recursive: true, force: true }).catch(() => {});
  }
}

/** Eine strukturierte Antwort; fällt bei Anmelde- oder Kontingentfehlern auf den nächsten Anbieter der Kette zurück. */
export async function kiFragen({ system, text, schema, bilder = [], anbieter = process.env.LEIFUI_ANBIETER || "claude", modell = process.env.LEIFUI_ATELIER_MODELL || "sonnet", aufwand = "low", beiStart = null, zeitMs = 600000 }) {
  const kette = anbieterKette(anbieter);
  for (let i = 0; ; i++) {
    try {
      const a = await mitAnbieter(kette[i], { system, text, schema, bilder, modell, aufwand, beiStart, zeitMs, cwd: os.tmpdir() });
      if (!a) throw new Error("Keine lesbare Antwort der KI.");
      return a;
    } catch (e) { if (i >= kette.length - 1 || !istFatalerJurorFehler(e.message)) throw e; }
  }
}

// ---------------------------------------------------------------- Bildgenerator
export const bildgeneratorBereit = () => String(process.env.GEMINI_API_KEY || "").length >= 20;

/** Ein Bild über die Gemini-API mit dem Schlüssel des Nutzers. Wiederholt nie von selbst (jeder Aufruf kann kosten). */
export async function bildErzeugen(beschreibung, { holen = fetch } = {}) {
  if (!bildgeneratorBereit()) throw new Error("Für Bilder fehlt GEMINI_API_KEY (Schlüssel aus Google AI Studio als Umgebungsvariable).");
  const modell = process.env.GEMINI_BILDMODELL || "gemini-2.5-flash-image";
  if (!/^[a-z0-9.-]+$/i.test(modell)) throw new Error("Ungültiger Modellname in GEMINI_BILDMODELL.");
  const r = await holen(`https://generativelanguage.googleapis.com/v1beta/models/${modell}:generateContent`, {
    method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
    body: JSON.stringify({ contents: [{ parts: [{ text: String(beschreibung).slice(0, 1500) }] }], generationConfig: { responseModalities: ["TEXT", "IMAGE"] } }), signal: AbortSignal.timeout(120000),
  });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error(r.status === 402 ? "Bildgenerator: Das Guthaben in Google AI Studio ist aufgebraucht (402)." : r.status === 429 ? "Bildgenerator: Kontingent erschöpft (429)." : `Bildgenerator: Anfrage abgelehnt (${r.status}). ${String(j?.error?.message || "").slice(0, 200)}`);
  const d = (j?.candidates?.[0]?.content?.parts || []).map((t) => t.inlineData || t.inline_data).find((x) => x?.data);
  if (!d) throw new Error("Der Bildgenerator hat kein Bild geliefert.");
  return { media_type: d.mimeType || d.mime_type, data: d.data };
}

// ---------------------------------------------------------------- Browser
/** Läuft im Browser: Tippflächen, Schriftgröße, Überlauf auf der sichtbaren Seite. */
function seiteVermessen() {
  const aus = [], name = (e) => (e.getAttribute("aria-label") || e.innerText || e.placeholder || e.tagName).trim().replace(/\s+/g, " ").slice(0, 30);
  const bereich = (e) => e.closest("[data-bereich]")?.dataset.bereich || "Seite";
  const sichtbar = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return e.checkVisibility() && r.width > 1 && r.height > 1 && s.visibility !== "hidden" && Number(s.opacity) > 0; };
  const breite = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > breite + 1) aus.push({ art: "ueberlauf", bereich: "Seite", text: `Seite läuft seitlich über (${document.documentElement.scrollWidth} statt ${breite} px)` });
  for (const e of document.querySelectorAll("button,a[href],input:not([type=hidden]),select,textarea,[role=button],[role=checkbox]")) {
    if (!sichtbar(e)) continue;
    const r = (e.matches("input[type=checkbox],input[type=radio]") ? e.closest("label") || e : e).getBoundingClientRect();
    if (r.height < 43.5 || r.width < 43.5) aus.push({ art: "tippflaeche", bereich: bereich(e), text: `${bereich(e)}: „${name(e)}“ ist ${Math.round(r.width)}×${Math.round(r.height)} px, nötig sind 44×44` });
    if (e.tagName === "BUTTON" && !e.disabled && document.querySelector("[data-bildschirm]") && !e.matches("[data-geh],[data-schalter],[data-wahl],[data-haken],[data-anlegen]")) aus.push({ art: "tot", bereich: bereich(e), text: `${bereich(e)}: Knopf „${name(e)}“ tut nichts` });
  }
  const klein = new Set();
  const geher = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (geher.nextNode()) { const t = geher.currentNode, e = t.parentElement; if (!t.data.trim() || !e || klein.has(e) || /^(?:SCRIPT|STYLE)$/.test(e.tagName) || e.closest("svg") || !sichtbar(e)) continue; const g = parseFloat(getComputedStyle(e).fontSize); if (g < 12) { klein.add(e); aus.push({ art: "schrift", bereich: bereich(e), text: `${bereich(e)}: „${t.data.trim().slice(0, 30)}“ hat nur ${Math.round(g * 10) / 10} px Schrift` }); } }
  return aus;
}

let browser = null, schliessUhr = null;
async function browserHolen() {
  clearTimeout(schliessUhr);
  schliessUhr = setTimeout(() => browserSchliessen(), 60000); schliessUhr.unref?.();
  if (browser?.isConnected()) return browser;
  const { chromium } = await import("@playwright/test");
  browser = await browserStarten(chromium);
  return browser;
}
export async function browserSchliessen() { clearTimeout(schliessUhr); const b = browser; browser = null; await b?.close().catch(() => {}); }

const ANSICHT = { desktop: { viewport: { width: 1280, height: 800 } }, handy: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } };
async function appOeffnen(k, seite, quelle, s, geraet) {
  // Das Zugangs-Cookie gilt nur für den eigenen lokalen Server; er reicht die App durch.
  await k.addCookies([["leifui_t", quelle.kennwort], ["leifui_app", "1"]].map(([name, value]) => ({ name, value, url: quelle.basis, sameSite: "Strict", httpOnly: true })));
  const ziel = new URL(s?.pfad || "/", quelle.basis);
  if (geraet !== "desktop") ziel.searchParams.set("studio-touch", "1");
  const r = await seite.goto(ziel.href, { waitUntil: "load", timeout: 30000 }).catch(() => null);
  if (!r || r.status() >= 500) throw new Error("Die App antwortet nicht. Läuft sie unter der angegebenen Adresse?");
  await seite.waitForTimeout(900);
  if (quelle.css) await seite.addStyleTag({ content: quelle.css });
}

/** Läuft im Browser: CSS-Variablen und die wichtigsten Elemente der App als Selektoren. */
function appMerkmale() {
  const namen = new Set(), stil = getComputedStyle(document.documentElement), stilBody = getComputedStyle(document.body);
  const durch = (l) => { for (const r of l || []) { if (r.style && /:root|html|body|data-theme/i.test(r.selectorText || "")) for (const p of r.style) if (p.startsWith("--")) namen.add(p); if (r.cssRules) durch(r.cssRules); } };
  for (const s of document.styleSheets) { try { durch(s.cssRules); } catch {} }
  const tokens = [...namen].map((name) => ({ name, wert: (stilBody.getPropertyValue(name) || stil.getPropertyValue(name)).trim() })).filter((t) => t.wert && t.wert.length < 80);
  const zaehler = new Map();
  for (const e of document.querySelectorAll("body *")) {
    const r = e.getBoundingClientRect();
    if (r.width < 8 || r.height < 8 || e.closest("svg") || (e.id || "").startsWith("__")) continue;
    const klasse = [...e.classList].find((c) => /^[a-z][\w-]*$/i.test(c) && !/^(?:is|js)-/.test(c));
    const sel = e.id && /^[a-z][\w-]*$/i.test(e.id) ? `#${e.id}` : klasse ? `${e.tagName.toLowerCase()}.${klasse}` : /^(?:BUTTON|A|INPUT|H1|H2|H3|NAV|HEADER|MAIN|FOOTER|UL|LI|P|SECTION)$/.test(e.tagName) ? e.tagName.toLowerCase() : null;
    if (!sel) continue;
    const z = zaehler.get(sel) || { n: 0, flaeche: 0, text: "", b: Math.round(r.width), h: Math.round(r.height) };
    z.n++; z.flaeche += r.width * r.height; z.text ||= (e.innerText || "").trim().replace(/\s+/g, " ").slice(0, 24); zaehler.set(sel, z);
  }
  const selektoren = [...zaehler].sort((a, b) => b[1].flaeche - a[1].flaeche).slice(0, 90).map(([s, z]) => `${s} (${z.n}×, ${z.b}×${z.h}${z.text ? `, „${z.text}“` : ""})`);
  return { tokens, selektoren };
}
/** Liest eine laufende App: Variablen, Elemente und ein Bild des jetzigen Stands. */
export async function appLesen({ quelle, seite: s, geraet = "handy" }) {
  const b = await browserHolen(), k = await b.newContext({ ...ANSICHT[geraet === "desktop" ? "desktop" : "handy"], bypassCSP: true, reducedMotion: "reduce", locale: "de-DE" });
  try {
    const seite = await k.newPage();
    await appOeffnen(k, seite, quelle, s, geraet);
    return { ...(await seite.evaluate(appMerkmale)), bild: { media_type: "image/jpeg", data: (await seite.screenshot({ type: "jpeg", quality: 82 })).toString("base64") } };
  } finally { await k.close().catch(() => {}); }
}

/**
 * Fotografiert und misst mehrere Seiten.
 * quelle: { html } (eigenständiges Dokument) oder { basis, kennwort, css } (laufende App über den Proxy).
 * ganz: zeigt auch, was unter dem ersten Bildschirm liegt (höheres Fenster, damit feste Leisten unten bleiben).
 * @returns {{ bilder: {seite, data, media_type}[], fehler: {seite, art, bereich, text}[] }}
 */
export async function aufnehmen({ quelle, seiten, geraet = "handy", messen = true, ganz = false }) {
  const b = await browserHolen();
  const ansicht = ANSICHT[geraet === "desktop" ? "desktop" : "handy"];
  const k = await b.newContext({ ...ansicht, bypassCSP: true, reducedMotion: "reduce", locale: "de-DE" });
  try {
    const seite = await k.newPage(), bilder = [], fehler = [];
    if (quelle.html) { await seite.setContent(quelle.html, { waitUntil: "load", timeout: 30000 }).catch(() => {}); await seite.evaluate(() => document.fonts.ready.then(() => true)).catch(() => {}); }
    for (const s of seiten) {
      if (quelle.html) await seite.evaluate((id) => { for (const e of document.querySelectorAll("[data-bildschirm]")) e.hidden = e.dataset.bildschirm !== id; for (const e of document.querySelectorAll("[data-geh]")) e.toggleAttribute("aria-current", false); document.querySelectorAll(`[data-geh="${id}"]`).forEach((e) => e.setAttribute("aria-current", "page")); window.scrollTo(0, 0); }, s.id);
      else {
        await seite.setViewportSize(ansicht.viewport);
        await appOeffnen(k, seite, quelle, s, geraet);
      }
      await ruhigWarten(seite, 1500);
      if (ganz) {
        await seite.setViewportSize(ansicht.viewport);
        const hoehe = await seite.evaluate(() => document.documentElement.scrollHeight);
        if (hoehe > ansicht.viewport.height) await seite.setViewportSize({ width: ansicht.viewport.width, height: Math.min(hoehe, 1900) });
      }
      bilder.push({ seite: s.id, media_type: "image/jpeg", data: (await seite.screenshot({ type: "jpeg", quality: 82 })).toString("base64") });
      if (!messen) continue;
      for (const f of await seite.evaluate(seiteVermessen)) fehler.push({ seite: s.id, ...f });
      for (const v of (await axePruefen(seite)) || []) {
        if (!["color-contrast", "button-name", "label", "image-alt", "link-name"].includes(v.id)) continue;
        for (const st of v.stellen) fehler.push({ seite: s.id, art: v.id, bereich: st.selektor, text: `${v.hilfe}: ${st.text ? `„${st.text}“` : st.selektor}` });
      }
    }
    return { bilder, fehler };
  } finally { await k.close().catch(() => {}); }
}

/** Vergleichstafel: mehrere Bilder mit Beschriftung nebeneinander als ein PNG (für den Chat und zum Weitergeben). */
export async function tafel(eintraege) {
  const b = await browserHolen(), k = await b.newContext({ viewport: { width: Math.min(4, eintraege.length) * 324 + 36, height: 800 } });
  const e = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  try {
    const s = await k.newPage();
    await s.setContent(`<body style="margin:0;padding:24px;background:#eceae4;font:16px/1.35 system-ui,sans-serif;color:#111;display:grid;grid-template-columns:repeat(${Math.min(4, eintraege.length)},300px);gap:24px">${eintraege.map((x) => `<figure style="margin:0"><img style="width:300px;display:block" src="data:${x.media_type};base64,${x.data}"><figcaption style="padding-top:10px"><b>${e(x.titel)}</b><br>${e(x.text || "")}</figcaption></figure>`).join("")}</body>`, { waitUntil: "load" });
    return await s.screenshot({ type: "png", fullPage: true });
  } finally { await k.close().catch(() => {}); }
}
