// LeifUI Atelier – Verbindungen nach außen: lokale KI-CLI (strukturierte Antworten), Bildgenerator, Browser (Fotos, Messung).
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { browserStarten } from "./browser-start.mjs";
import { cliStarten, codexFehler, codexStarten } from "./cli-start.mjs";
import { claudeUmgebung, kiNachricht } from "./claude.mjs";
import { anbieterKette, istFatalerJurorFehler, schemaStrikt } from "./juror-regeln.mjs";
import { geminiModell, geminiUmgebung } from "./ki-zugang.mjs";
import { axePruefen, ruhigWarten } from "./testpersonen-browser.mjs";

const jsonLesen = (roh) => {
  const s = String(roh || "").trim();
  for (const t of [s, s.match(/\{[\s\S]*\}/)?.[0]]) { if (!t) continue; try { const j = JSON.parse(t); if (j && typeof j === "object") return typeof j.response === "string" ? jsonLesen(j.response) : j; } catch {} }
  return null;
};

async function mitAnbieter(anbieter, { system, text, schema, bilder, modell, aufwand, beiStart, zeitMs }) {
  if (anbieter === "claude") {
    const args = ["-p", "--output-format", "stream-json", "--verbose", "--input-format", "stream-json", "--model", modell, "--effort", aufwand, "--tools", "", "--strict-mcp-config",
      "--disable-slash-commands", "--no-session-persistence", "--system-prompt", system, "--json-schema", JSON.stringify(schema)];
    const r = await cliStarten("claude", args, { stdinText: kiNachricht(text, bilder), env: claudeUmgebung(process.env), zeitMs, beiStart });
    const ende = r.aus.split("\n").map((z) => { try { return JSON.parse(z); } catch { return null; } }).filter((e) => e?.type === "result").at(-1);
    if (!ende) throw new Error(`claude endete mit ${r.code}: ${r.fehler.slice(0, 300)}`);
    if (ende.is_error) throw new Error(`claude: ${String(ende.result || "Fehler").slice(0, 300)}`);
    return ende.structured_output ?? jsonLesen(ende.result);
  }
  const tmp = await mkdtemp(path.join(os.tmpdir(), "leifui-atelier-"));
  try {
    const pfade = [];
    for (const [i, b] of bilder.entries()) { const p = path.join(tmp, `bild-${i + 1}.${b.media_type.split("/")[1].replace("jpeg", "jpg")}`); await writeFile(p, Buffer.from(b.data, "base64")); pfade.push(p); }
    if (anbieter === "codex") {
      const s = path.join(tmp, "schema.json"), a = path.join(tmp, "antwort.json");
      await writeFile(s, JSON.stringify(schemaStrikt(schema)));
      const r = await codexStarten(["exec", "--ephemeral", "--skip-git-repo-check", "-s", "read-only", "--color", "never", "-c", `model_reasoning_effort="${aufwand}"`, "--output-schema", s, "-o", a, ...pfade.flatMap((p) => ["-i", p]), "-"], { stdinText: `${system}\n\n${text}`, cwd: tmp, zeitMs, beiStart });
      const j = jsonLesen(await readFile(a, "utf8").catch(() => r.aus));
      if (!j) throw new Error(codexFehler(r));
      return j;
    }
    // Der lange Auftrag geht über die Standardeingabe: Windows begrenzt Befehlszeilen auf rund 32.000 Zeichen.
    const r = await cliStarten("gemini", ["--skip-trust", "-o", "json", ...geminiModell(), "-p", "Bearbeite den Auftrag aus der Standardeingabe."], { stdinText: `${system}\n\n${text}\n\n${pfade.map((p, i) => `Bild ${i + 1}: @${p}`).join("\n")}\n\nAntworte nur als gültiges JSON nach diesem Schema:\n${JSON.stringify(schema)}`, cwd: tmp, env: geminiUmgebung(process.env), zeitMs, beiStart });
    const j = jsonLesen(r.aus);
    if (!j) throw new Error(`gemini endete mit ${r.code}: ${(r.fehler || r.aus).trim().slice(-300)}`);
    return j;
  } finally {
    await rm(tmp, { recursive: true, force: true }).catch(() => {});
  }
}

/** Eine strukturierte Antwort; fällt bei Anmelde- oder Kontingentfehlern auf den nächsten Anbieter der Kette zurück. */
export async function kiFragen({ system, text, schema, bilder = [], anbieter = process.env.LEIFUI_ANBIETER || "claude", modell = process.env.LEIFUI_ATELIER_MODELL || "sonnet", aufwand = "low", beiStart = null, zeitMs = 600000 }) {
  const kette = anbieterKette(anbieter);
  for (let i = 0; ; i++) {
    try {
      const a = await mitAnbieter(kette[i], { system, text, schema, bilder, modell, aufwand, beiStart, zeitMs });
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
    if (e.tagName === "BUTTON" && !e.disabled && document.querySelector("[data-bildschirm]") && !document.querySelector("[data-react]") && !e.matches("[data-geh],[data-schalter],[data-wahl],[data-haken],[data-anlegen]")) aus.push({ art: "tot", bereich: bereich(e), text: `${bereich(e)}: Knopf „${name(e)}“ tut nichts` });
  }
  const klein = new Set();
  const geher = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (geher.nextNode()) { const t = geher.currentNode, e = t.parentElement; if (!t.data.trim() || !e || klein.has(e) || /^(?:SCRIPT|STYLE)$/.test(e.tagName) || e.closest("svg") || !sichtbar(e)) continue; const g = parseFloat(getComputedStyle(e).fontSize); if (g < 12) { klein.add(e); aus.push({ art: "schrift", bereich: bereich(e), text: `${bereich(e)}: „${t.data.trim().slice(0, 30)}“ hat nur ${Math.round(g * 10) / 10} px Schrift` }); } }
  // Zu lange Textzeilen (> 80 geschätzte Zeichen in mehrzeiligen Textblöcken).
  for (const e of document.querySelectorAll("p, li, dd, blockquote")) {
    if (!sichtbar(e)) continue;
    const t = (e.innerText || "").replace(/\s+/g, " ").trim();
    if (t.length < 90) continue;
    const s = getComputedStyle(e), fs = parseFloat(s.fontSize) || 16, r = e.getBoundingClientRect();
    if (r.height <= fs * 1.8) continue;
    const zeilen = Math.max(2, Math.round(r.height / (parseFloat(s.lineHeight) || fs * 1.4)));
    const zeichen = Math.min(Math.round(r.width / (fs * 0.52)), Math.round(t.length / zeilen));
    if (zeichen > 80) aus.push({ art: "zeilenlaenge", bereich: bereich(e), text: `${bereich(e)}: Zeilen rund ${zeichen} Zeichen breit (Soll 45–75)` });
  }
  // Verschachtelte Karten (Karte-in-Karte).
  const karten = new Set([...document.querySelectorAll("body *")].filter((e) => {
    if (e.matches("html,body,main,header,footer,nav,ul,ol,table,thead,tbody,tr,button,a,input,select,textarea") || !sichtbar(e)) return false;
    const r = e.getBoundingClientRect();
    if (r.width < 100 || r.height < 48 || r.width * r.height >= breite * innerHeight * 0.85) return false;
    const s = getComputedStyle(e);
    if (Math.min(parseFloat(s.paddingTop) || 0, parseFloat(s.paddingLeft) || 0) < 8) return false;
    const bw = ["borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth"].some((p) => parseFloat(s[p]) >= 1 && !/rgba\(.*,\s*0\)|transparent/.test(s[p.replace("Width", "Color")]));
    const bg = s.backgroundColor && !/rgba\(.*,\s*0\)|transparent/.test(s.backgroundColor);
    return bw || s.boxShadow !== "none" || (bg && parseFloat(s.borderTopLeftRadius) >= 4 && s.backgroundColor !== getComputedStyle(e.parentElement || document.body).backgroundColor);
  }));
  for (const e of karten) {
    let p = e.parentElement;
    while (p) { if (karten.has(p)) { aus.push({ art: "karte-in-karte", bereich: bereich(e), text: `${bereich(e)}: „${name(e)}“ liegt als Karte in einer Karte` }); break; } p = p.parentElement; }
  }
  // Zu breite Seitenleiste am Desktop (≥ 1024 px).
  if (breite >= 1024) {
    for (const e of document.querySelectorAll("aside, nav, [role=navigation], [role=complementary]")) {
      if (!sichtbar(e)) continue;
      const r = e.getBoundingClientRect();
      if (r.height >= innerHeight * 0.45 && r.width > 100 && r.width < breite * 0.9 && (r.left <= 16 || r.right >= breite - 16)) {
        const anteil = Math.round((r.width / breite) * 100);
        if (anteil > 28 || r.width > 360) aus.push({ art: "seitenleiste", bereich: bereich(e), text: `${bereich(e)}: Seitenleiste ist ${Math.round(r.width)} px (${anteil} %, Soll ≤ 28 % / 360 px)` });
        break;
      }
    }
  }
  // Text direkt auf backgroundImage ohne deckende Fläche dazwischen.
  const bildText = new Set();
  for (const e of document.querySelectorAll("body *")) {
    if (!sichtbar(e) || bildText.size >= 5 || /^(?:SCRIPT|STYLE|SVG)$/.test(e.tagName) || e.closest("svg")) continue;
    const hatText = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length >= 2);
    if (!hatText) continue;
    for (let p = e; p; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.backgroundImage && s.backgroundImage !== "none") {
        const t = (e.innerText || "").trim().slice(0, 28);
        bildText.add(t);
        aus.push({ art: "hintergrund", bereich: bereich(e), text: `${bereich(e)}: „${t}“ liegt direkt auf Bild/Verlauf ohne deckende Fläche` });
        break;
      }
      const m = s.backgroundColor?.match(/rgba?\([^,]+,[^,]+,[^,]+(?:,\s*([\d.]+))?\)/);
      const a = m ? (m[1] === undefined ? 1 : Number(m[1])) : 0;
      if (a >= 0.85) break;
    }
  }
  return aus;
}

let browser = null, schliessUhr = null;
export async function browserHolen() {
  clearTimeout(schliessUhr);
  schliessUhr = setTimeout(() => browserSchliessen(), 60000); schliessUhr.unref?.();
  if (browser?.isConnected()) return browser;
  const { chromium } = await import("@playwright/test");
  browser = await browserStarten(chromium);
  return browser;
}
export async function browserSchliessen() { clearTimeout(schliessUhr); const b = browser; browser = null; await b?.close().catch(() => {}); }

export const ANSICHT = { desktop: { viewport: { width: 1280, height: 800 } }, handy: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } };
const angemeldet = new WeakSet();
/** Gibt LeifUIs Browser die Anmeldung, die der Mensch in der Vorschau hat. Sonst zeigten alle Aufnahmen nur die Anmeldeseite. */
async function anmeldungSetzen(k, { basis, anmeldung: a }) {
  if (!a || angemeldet.has(k)) return;
  angemeldet.add(k);
  for (const c of a.cookies) await k.addCookies([{ ...c, url: basis }]).catch(() => {}); // ein ungültiges hält die übrigen nicht auf
  await k.addInitScript(({ basis, lokal, sitzung }) => {
    if (location.origin !== basis) return;
    try { for (const [ort, werte] of [[localStorage, lokal], [sessionStorage, sitzung]]) for (const [n, w] of Object.entries(werte)) if (ort.getItem(n) === null) ort.setItem(n, w); } catch {}
  }, { basis, lokal: a.lokal, sitzung: a.sitzung });
}
/** @returns {Promise<string>} Hinweis, wenn statt der Seite eine Anmeldung erscheint, sonst "" */
async function appOeffnen(k, seite, quelle, s, geraet) {
  // Das Cookie öffnet nur LeifUIs lokale Vorschau; sie reicht die App durch.
  await k.addCookies([{ ...quelle.cookie, url: quelle.basis, sameSite: "Strict", httpOnly: true }]);
  const ziel = new URL(s?.pfad || "/", quelle.basis);
  if (geraet !== "desktop") ziel.searchParams.set("studio-touch", "1");
  await anmeldungSetzen(k, quelle);
  await seite.goto("about:blank"); // unterscheiden sich zwei Seiten nur im „#“, lädt der Browser sonst nicht und liefert keine Antwort
  const r = await seite.goto(ziel.href, { waitUntil: "load", timeout: 30000 }).catch(() => null);
  if (!r || r.status() >= 500) throw new Error("Die App antwortet nicht. Läuft sie unter der angegebenen Adresse?");
  // Router-Apps zeichnen oder leiten erst um, wenn ihr Server geantwortet hat; Apps, die dauernd nachfragen, hält das höchstens 5 s auf.
  await Promise.all([seite.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {}), seite.waitForTimeout(900)]);
  // Wie in der Bridge: hinter <head>, damit spät geladene Stile der App nicht dahinter landen.
  if (quelle.css) await seite.evaluate((css) => { const e = document.createElement("style"); e.textContent = css; document.documentElement.append(e); }, quelle.css);
  const hier = await seite.evaluate(() => (document.querySelector("input[type=password]") ? location.pathname + location.hash : null)).catch(() => null);
  return hier && hier !== ziel.pathname + ziel.hash ? `Statt „${s?.titel || ziel.pathname}“ zeigt die App ihre Anmeldung. Im Atelier-Fenster ein Design öffnen, in der App anmelden und noch einmal starten.` : "";
}

/** Zeigt eine Seite eines Entwurfs oder der laufenden App und wartet, bis sie ruhig ist. */
export async function quelleOeffnen(k, seite, quelle, s, geraet) {
  if (!quelle.html) await appOeffnen(k, seite, quelle, s, geraet);
  else {
    await seite.setContent(quelle.html, { waitUntil: "load", timeout: 30000 }).catch(() => {});
    await seite.evaluate((id) => { for (const e of document.querySelectorAll("[data-bildschirm]")) e.hidden = e.dataset.bildschirm !== id; return document.fonts.ready.then(() => true); }, s.id).catch(() => {});
  }
  await ruhigWarten(seite, 1500);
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
    // CSS-Module („_knopf_1x9zz_12“): Der Hash ändert sich mit jeder Änderung an der Datei, der Name darin nicht.
    const modul = klasse ? null : [...e.classList].map((c) => /^_(.+)_[a-z0-9]{3,6}_\d+$/i.exec(c)?.[1]).find(Boolean);
    const sel = e.id && /^[a-z][\w-]*$/i.test(e.id) ? `#${e.id}` : modul ? `${e.tagName.toLowerCase()}[class*="_${modul}_"]` : klasse ? `${e.tagName.toLowerCase()}.${klasse}` : /^(?:BUTTON|A|INPUT|H1|H2|H3|NAV|HEADER|MAIN|FOOTER|UL|LI|P|SECTION)$/.test(e.tagName) ? e.tagName.toLowerCase() : null;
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
    const hinweis = await appOeffnen(k, seite, quelle, s, geraet);
    return { hinweis, ...(await seite.evaluate(appMerkmale)), bild: { media_type: "image/jpeg", data: (await seite.screenshot({ type: "jpeg", quality: 82 })).toString("base64") } };
  } finally { await k.close().catch(() => {}); }
}

/**
 * Fotografiert und misst mehrere Seiten.
 * quelle: { html } (eigenständiges Dokument) oder { basis, cookie, css } (laufende App über die Vorschau).
 * ganz: zeigt auch, was unter dem ersten Bildschirm liegt (höheres Fenster, damit feste Leisten unten bleiben).
 * @returns {{ bilder: {seite, data, media_type}[], fehler: {seite, art, bereich, text}[] }}
 */
export async function aufnehmen({ quelle, seiten, geraet = "handy", messen = true, ganz = false }) {
  const b = await browserHolen();
  const ansicht = ANSICHT[geraet === "desktop" ? "desktop" : "handy"];
  const k = await b.newContext({ ...ansicht, bypassCSP: !quelle.html, reducedMotion: "reduce", locale: "de-DE" });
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
