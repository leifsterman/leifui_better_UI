// LeifUI Live-Tester – Momente: was passiert, wenn sich etwas bewegt.
//
// Prüft Zustandswechsel statt nur des ersten Bildschirms, jeweils mit Bild vorher und nachher:
// - Menü öffnen: öffnet es, meldet es den Zustand (aria-expanded), lässt es sich schließen (Knopf, Esc),
//   scrollt der Hintergrund mit, wie lang und womit wird animiert, wirkt „weniger Bewegung“.
// - Tastatur (Handy): Fokus in das erste Eingabefeld, Bildschirm um die Tastaturhöhe verkleinert
//   (Annahme: 40 % der Höhe, wie Android mit resizes-content); bleibt das Feld sichtbar, verdeckt eine
//   feste Leiste es, springt das Layout nach dem Schließen zurück.
// - Fokus mit der Tab-Taste: ist der Fokus sichtbar (WCAG 2.4.7).
// - Drücken und Darüberfahren der Hauptaktion: gibt es Rückmeldung, und folgt sie der Schattenlogik
//   (im Neo-Brutalismus sinkt ein gedrückter Knopf um genau den Schattenversatz ein).
// Sicherheit: Hier wird nichts eingegeben und nichts ausgelöst (Formulare: formular-browser.mjs, nur lokal hinter Netzwächter). Beim Drücken wird die Maus vor dem
// Loslassen weggezogen, damit kein Klick entsteht; gefährliche Knöpfe (Kaufen, Löschen …) werden übersprungen.
import { MENUE, GEFAEHRLICH } from "./testpersonen-regeln.mjs";
import { ruhigWarten } from "./testpersonen-browser.mjs";

const warte = (page, ms) => page.waitForTimeout(ms);

/** Im Browser: Animationen ab jetzt mitschreiben (Dauer, Eigenschaften, Ziel). */
function beobachtungStarten() {
  const tp = (window.__tpMoment = { anim: [] });
  const merken = () => {
    for (const a of document.getAnimations?.() || []) {
      if (a.__tp) continue;
      a.__tp = 1;
      const t = a.effect?.getTiming?.() || {};
      const props = a.transitionProperty ? [a.transitionProperty] : [...new Set((a.effect?.getKeyframes?.() || []).flatMap((k) => Object.keys(k).filter((x) => !["offset", "computedOffset", "easing", "composite"].includes(x))))];
      const z = a.effect?.target;
      tp.anim.push({ dauer: Number(t.duration) || 0, verzoegerung: Number(t.delay) || 0, endlos: t.iterations === Infinity, props, ziel: z?.tagName ? (z.id ? `#${z.id}` : z.tagName.toLowerCase() + (z.classList[0] ? `.${z.classList[0]}` : "")) : "" });
    }
  };
  merken();
  tp.timer = setInterval(merken, 25);
}
function beobachtungLesen() {
  clearInterval(window.__tpMoment?.timer);
  return (window.__tpMoment?.anim || []).filter((a) => !a.endlos);
}

/** Im Browser: sichtbare Elemente merken (für „was ist neu“) und Lagen wichtiger Elemente in Seitenkoordinaten. */
function lagenMerken() {
  const sichtbar = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return e.checkVisibility() && r.width > 1 && r.height > 1 && s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0.05; };
  // Nur, was jetzt im Bild ist: Ein Menü, das außerhalb wartet (left: -100 %), gilt nach dem Öffnen als neu.
  const imBild = (e) => { const r = e.getBoundingClientRect(); return r.right > 4 && r.left < innerWidth - 4 && r.bottom > 4 && r.top < innerHeight - 4; };
  let i = 0;
  for (const e of document.querySelectorAll("body *")) if (sichtbar(e) && imBild(e)) e.setAttribute("data-tp-vorher", "1");
  const lagen = [];
  for (const e of document.querySelectorAll("h1, h2, h3, p, img, button, a[href], input, li")) {
    if (!sichtbar(e) || lagen.length >= 40) continue;
    const r = e.getBoundingClientRect();
    e.setAttribute("data-tp-lage", String(i));
    lagen.push({ i: i++, x: Math.round(r.left + scrollX), y: Math.round(r.top + scrollY) });
  }
  return lagen;
}
function lagenVergleichen(vorher) {
  let bewegt = 0, gesamt = 0, max = 0;
  for (const v of vorher) {
    const e = document.querySelector(`[data-tp-lage="${v.i}"]`);
    if (!e) continue;
    const r = e.getBoundingClientRect();
    if (r.width < 1) continue;
    gesamt++;
    const d = Math.hypot(r.left + scrollX - v.x, r.top + scrollY - v.y);
    if (d > 8) bewegt++;
    max = Math.max(max, d);
  }
  return { bewegt, gesamt, max: Math.round(max), scrollX: Math.round(scrollX) };
}

/** Im Browser: Erscheinung eines Elements für den Vorher-nachher-Vergleich. */
function erscheinung(e) {
  const s = getComputedStyle(e);
  // Lage im Dokument statt nur transform: Bewegung über top, margin oder translate zählt auch.
  const r = e.getBoundingClientRect();
  const z = s.boxShadow === "none" ? [] : (s.boxShadow.split(/,(?![^(]*\))/)[0].replace(/rgba?\([^)]*\)/, "").match(/-?[\d.]+px/g) || []).map(parseFloat);
  return { tx: Math.round((r.left + scrollX) * 10) / 10, ty: Math.round((r.top + scrollY) * 10) / 10, sx: Math.round(z[0] || 0), sy: Math.round(z[1] || 0), blur: Math.round(z[2] || 0), bg: s.backgroundColor, rand: s.borderTopColor + s.borderTopWidth, outline: s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 1 && !/transparent|(,|\/)\s*0\)$/.test(s.outlineColor) ? s.outlineStyle + s.outlineWidth : "", schatten: s.boxShadow, deck: s.opacity, filter: s.filter, farbe: s.color, linie: s.textDecorationLine };
}

// ── Menü ─────────────────────────────────────────────────────────────────
async function menueMoment(page, ergebnis) {
  const info = await page.evaluate(([quelle, flags]) => {
    const MENUE = new RegExp(quelle, flags);
    const sichtbar = (e) => { const r = e.getBoundingClientRect(); return e.checkVisibility() && r.width > 4 && r.height > 4 && r.top < innerHeight && r.bottom > 0 && getComputedStyle(e).visibility !== "hidden"; };
    const kandidaten = [...document.querySelectorAll("button, [role=button], a[href], summary")].filter(sichtbar);
    const name = (e) => (e.getAttribute("aria-label") || e.getAttribute("title") || e.innerText || "").trim().replace(/\s+/g, " ");
    const k = kandidaten.find((e) => MENUE.test(name(e))) || kandidaten.find((e) => e.hasAttribute("aria-haspopup") || (e.hasAttribute("aria-expanded") && e.getAttribute("aria-controls"))) || kandidaten.find((e) => /hamburger|menu-toggle|nav-toggle|burger|menue/i.test(e.className));
    if (!k) return null;
    k.setAttribute("data-tp-menue", "1");
    return { name: name(k).slice(0, 40), ariaExpanded: k.getAttribute("aria-expanded"), controls: k.getAttribute("aria-controls") };
  }, [MENUE.source, MENUE.flags]);
  if (!info) return (ergebnis.menue = { vorhanden: false });
  const m = (ergebnis.menue = { vorhanden: true, knopf: info.name, ariaVorher: info.ariaExpanded });
  const vorher = await page.screenshot();
  await page.evaluate(lagenMerken);
  await page.evaluate(beobachtungStarten);
  await page.locator("[data-tp-menue]").first().click({ timeout: 3000 });
  await warte(page, 700);
  m.animationen = await page.evaluate(beobachtungLesen);
  Object.assign(m, await page.evaluate((controls) => {
    const k = document.querySelector("[data-tp-menue]");
    const sichtbar = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return e.checkVisibility() && r.width > 20 && r.height > 20 && s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0.05 && r.right > 4 && r.left < innerWidth - 4 && r.bottom > 4 && r.top < innerHeight - 4; };
    let menue = controls ? document.getElementById(controls) : null;
    if (!menue || !sichtbar(menue)) {
      const neu = [...document.querySelectorAll("body *:not([data-tp-vorher])")].filter(sichtbar).filter((e) => { const v = e.parentElement; return !v || v === document.body || v.hasAttribute("data-tp-vorher"); }); // äußerstes neues Element
      menue = neu.sort((a, b) => { const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return rb.width * rb.height - ra.width * ra.height; })[0] || null;
    }
    const r = menue?.getBoundingClientRect();
    const zu = menue ? [...menue.querySelectorAll("button, [role=button], a")].find((e) => /schlie|close|zurück|^\s*[×✕✖x]\s*$/i.test(e.getAttribute("aria-label") || e.innerText || "")) : null;
    if (menue) menue.setAttribute("data-tp-offen", "1");
    return {
      geoeffnet: Boolean(menue),
      // Nur schwebende Menüs verdecken Inhalt; aufklappende im Seitenfluss dürfen mitscrollen.
      ueberlagert: (() => { for (let e = menue; e && e !== document.body; e = e.parentElement) if (/fixed|absolute/.test(getComputedStyle(e).position)) return true; return false; })(),
      ariaNachher: k?.getAttribute("aria-expanded") ?? null,
      flaeche: r ? Math.round((Math.min(r.width, innerWidth) * Math.min(r.height, innerHeight)) / (innerWidth * innerHeight) * 100) / 100 : 0,
      // Schließen geht über einen eigenen Knopf oder über den (noch sichtbaren, nicht verdeckten) Menüknopf.
      schliessenKnopf: Boolean(zu) || Boolean(k && (() => { const q = k.getBoundingClientRect(); if (q.width < 4 || getComputedStyle(k).visibility === "hidden") return false; const oben = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return Boolean(oben && (k.contains(oben) || oben.contains(k))); })()),
      eigenerSchliessenKnopf: Boolean(zu),
      fokusImMenue: Boolean(menue && menue.contains(document.activeElement)),
      box: r ? { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) } : null,
    };
  }, info.controls));
  const nachher = await page.screenshot();
  // Hintergrund scrollt mit? Nur bei Überlagerungen (≥ 50 % des Bildschirms).
  if (m.geoeffnet && m.ueberlagert && m.flaeche >= 0.5) {
    const y0 = await page.evaluate(() => scrollY);
    const vs = page.viewportSize();
    await page.mouse.move(vs.width / 2, vs.height / 2);
    await page.mouse.wheel(0, 400);
    await warte(page, 300);
    m.hintergrundScrollt = (await page.evaluate(() => scrollY)) !== y0;
  }
  if (m.geoeffnet) {
    await page.keyboard.press("Escape");
    await warte(page, 500);
    m.escapeSchliesst = await page.evaluate(() => { const e = document.querySelector("[data-tp-offen]"); if (!e) return true; const r = e.getBoundingClientRect(), s = getComputedStyle(e); return !(r.width > 20 && r.height > 20 && s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0.05) || r.right <= 0 || r.left >= innerWidth; });
  }
  return { vorher, nachher };
}

async function weniger(page, reset, ergebnis, { schonReduziert = false } = {}) {
  // „Weniger Bewegung“ (prefers-reduced-motion): Menü erneut öffnen und Bewegungen zählen.
  if (!ergebnis.menue?.geoeffnet) return;
  if (!schonReduziert) await page.emulateMedia({ reducedMotion: "reduce" });
  try {
    if (!schonReduziert) await reset();
    const da = await page.evaluate(([quelle, flags]) => { const M = new RegExp(quelle, flags); const k = [...document.querySelectorAll("button, [role=button], a[href], summary")].find((e) => M.test((e.getAttribute("aria-label") || e.getAttribute("title") || e.innerText || "").trim()) || e.hasAttribute("aria-haspopup") || /hamburger|menu-toggle|nav-toggle|burger|menue/i.test(e.className)); if (k) k.setAttribute("data-tp-menue", "1"); return Boolean(k); }, [MENUE.source, MENUE.flags]);
    if (!da) return;
    await page.evaluate(beobachtungStarten);
    await page.locator("[data-tp-menue]").first().click({ timeout: 3000 });
    await warte(page, 700);
    ergebnis.menue.animationenReduziert = await page.evaluate(beobachtungLesen);
  } catch {} finally { await page.emulateMedia({ reducedMotion: null }); }
}

// ── Tastatur ─────────────────────────────────────────────────────────────
async function tastaturMoment(page, ergebnis) {
  const vs = page.viewportSize();
  const feld = await page.evaluate(() => {
    const f = [...document.querySelectorAll("input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=submit]):not([type=button]):not([type=range]):not([type=file]):not([disabled]), textarea:not([disabled])")].find((e) => { const r = e.getBoundingClientRect(); return r.width > 20 && r.height > 10 && getComputedStyle(e).visibility !== "hidden"; });
    if (!f) return null;
    f.setAttribute("data-tp-feld", "1");
    f.scrollIntoView({ block: "center" });
    return { name: (f.labels?.[0]?.innerText || f.getAttribute("placeholder") || f.getAttribute("aria-label") || f.name || f.type || "").trim().slice(0, 40) };
  });
  if (!feld) return (ergebnis.tastatur = { vorhanden: false });
  const t = (ergebnis.tastatur = { vorhanden: true, feld: feld.name, hoehe: Math.round(vs.height * 0.4) });
  // Einblend-Animationen beim Scrollen abwarten, sonst wirken Elemente später verschoben.
  await warte(page, 200);
  await ruhigWarten(page);
  const vorher = await page.screenshot();
  const lagen = await page.evaluate(lagenMerken);
  await page.locator("[data-tp-feld]").first().focus();
  await page.setViewportSize({ width: vs.width, height: vs.height - t.hoehe });
  await warte(page, 400);
  // Echte Browser schieben das fokussierte Feld in den sichtbaren Bereich; das machen wir nach.
  await page.evaluate(() => document.querySelector("[data-tp-feld]")?.scrollIntoView({ block: "nearest" }));
  await warte(page, 200);
  Object.assign(t, await page.evaluate(() => {
    const f = document.querySelector("[data-tp-feld]");
    const r = f.getBoundingClientRect();
    const mitte = document.elementFromPoint(r.left + r.width / 2, Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)));
    const verdeckt = mitte && !f.contains(mitte) && mitte !== f && !(f.labels && [...f.labels].includes(mitte));
    const leisten = [...document.querySelectorAll("body *")].filter((e) => { const s = getComputedStyle(e); if (!/fixed|sticky/.test(s.position) || s.visibility === "hidden" || s.display === "none") return false; const q = e.getBoundingClientRect(); return q.height > 30 && q.bottom >= innerHeight - 2 && q.top > innerHeight * 0.4 && q.width > innerWidth * 0.5 && !e.contains(f) && Boolean(e.querySelector("a[href], button, input:not([type=hidden]), select, textarea, [role=button]")); });
    const formular = f.form;
    const abschicken = formular ? [...formular.querySelectorAll("button, input[type=submit]")].find((b) => b.type === "submit" || b.tagName === "BUTTON") : null;
    const ar = abschicken?.getBoundingClientRect();
    return {
      sichtbar: r.top >= 0 && r.bottom <= innerHeight && r.height > 0,
      // Verdeckendes Element benennen: die feste Leiste o. Ä., zu der es gehört.
      verdecktVon: verdeckt ? (() => { let v = mitte; while (v && v !== document.body && !/fixed|sticky/.test(getComputedStyle(v).position)) v = v.parentElement; const z = v && v !== document.body ? v : mitte; return z.id ? `#${z.id}` : z.tagName.toLowerCase() + (z.classList[0] ? `.${z.classList[0]}` : ""); })() : null,
      leisteUeberTastatur: leisten.length ? Math.round(Math.max(...leisten.map((e) => e.getBoundingClientRect().height))) : 0,
      abschickenSichtbar: ar ? ar.top >= 0 && ar.bottom <= innerHeight : null,
    };
  }));
  const nachher = await page.screenshot();
  await page.evaluate(() => document.activeElement?.blur());
  await page.setViewportSize(vs);
  await warte(page, 500);
  t.danach = await page.evaluate(lagenVergleichen, lagen);
  return { vorher, nachher };
}

// ── Fokus ────────────────────────────────────────────────────────────────
async function fokusMoment(page, ergebnis) {
  await page.evaluate(() => {
    window.__tpBasis = new Map(); window.__tpBesucht = new Set();
    window.__tpMerkmale = ({ outline, schatten, bg, rand, filter, farbe, linie }) => JSON.stringify([outline, schatten, bg, rand, filter, farbe, linie]);
    for (const e of document.querySelectorAll("a[href], button, input, select, textarea, [tabindex]")) window.__tpBasis.set(e, window.__tpMerkmale(window.__tpErscheinung(e)));
  });
  const ohne = [], geprueft = [], reihe = [];
  let vonVorn = false;
  // Zählt geprüfte Elemente, nicht Tab-Drücke: ein Datumsfeld hat mehrere Teilfelder in einem Element.
  for (let i = 0; i < 40 && geprueft.length < 12; i++) {
    await page.keyboard.press("Tab");
    await warte(page, 120);
    const r = await page.evaluate(() => {
      let e = document.activeElement;
      while (e?.shadowRoot?.activeElement) e = e.shadowRoot.activeElement;
      if (!e || e === document.body) return null;
      // Rahmen und geschlossene Komponenten: Das Ziel darin ist von außen nicht messbar.
      // Eigene Elemente mit tabindex oder offener Wurzel haben den Fokus selbst; ohne beides liegt er in einer geschlossenen Wurzel.
      if (e.tagName === "IFRAME" || (e.tagName.includes("-") && !e.shadowRoot && !e.hasAttribute("tabindex"))) return { innen: true };
      if (e === window.__tpFokus) return { innen: true };
      if (window.__tpBesucht.has(e)) return { schonDa: true };
      window.__tpBesucht.add(e);
      window.__tpFokus = e;
      const jetzt = window.__tpErscheinung(e);
      const basis = window.__tpBasis.get(e);
      // Im Textfeld zeigt schon die Schreibmarke, wo man ist (WCAG 2.4.7).
      const schreibmarke = e.matches("textarea, [contenteditable]:not([contenteditable=false]), input:not([type]), input[type=text], input[type=search], input[type=email], input[type=password], input[type=tel], input[type=url], input[type=number]") && !e.readOnly && getComputedStyle(e).caretColor !== "rgba(0, 0, 0, 0)";
      const sichtbar = Boolean(jetzt.outline) || schreibmarke || Boolean(basis && basis !== window.__tpMerkmale(jetzt));
      const q = e.getBoundingClientRect();
      let fest = false; for (let v = e; v && v !== document.body; v = v.parentElement) if (/fixed|sticky/.test(getComputedStyle(v).position)) { fest = true; break; }
      return { seite: { x: Math.round(q.left + scrollX), y: Math.round(q.top + scrollY) }, fest, name: (e.getAttribute("aria-label") || e.innerText || e.labels?.[0]?.innerText || (/^(submit|button|reset)$/.test(e.getAttribute("type")) && e.value) || e.getAttribute("placeholder") || e.tagName).trim().replace(/\s+/g, " ").slice(0, 30), sichtbar, box: { x: Math.round(q.left), y: Math.round(q.top), w: Math.round(q.width), h: Math.round(q.height) } };
    });
    // Ende der Tab-Reihenfolge: Der nächste Fokus beginnt oben, das ist kein Sprung.
    if (!r) { vonVorn = geprueft.length > 0; continue; }
    if (r.innen) continue;
    if (r.schonDa) break; // einmal ganz herum
    if (!r.sichtbar) { const bild = await fokusImBild(page).catch(() => false); if (bild === null) r.unklar = true; else r.sichtbar = bild; }
    geprueft.push(r.name);
    reihe.push({ name: r.name, ...r.seite, fest: r.fest, ...(vonVorn ? { neu: true } : {}) });
    vonVorn = false;
    if (!r.sichtbar && !r.unklar) ohne.push(r);
  }
  const gesamt = await page.evaluate(() => [...document.querySelectorAll("a[href], button, input:not([type=hidden]), select, textarea, [tabindex]")].filter((e) => e.tabIndex >= 0 && !e.disabled && e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== "hidden").length).catch(() => geprueft.length);
  ergebnis.fokus = { geprueft: geprueft.length, gesamt: Math.max(gesamt, geprueft.length), ohneAnzahl: ohne.length, ohneSichtbarenFokus: ohne.slice(0, 6), reihe };
}

/**
 * Sieht das Bild mit Fokus anders aus als ohne? Findet Ringe über ::before/::after, :focus-within oder Nachbarelemente.
 * null, wenn sich der Ausschnitt von selbst bewegt (z. B. Karussell): dann lässt sich nichts vergleichen.
 */
async function fokusImBild(page) {
  // Weiches Scrollen (scroll-behavior: smooth) erst ausschwingen lassen, sonst zählt die Bewegung als Fokus.
  for (let i = 0, vorher = ""; i < 15; i++) {
    const jetzt = await page.evaluate(() => { const r = window.__tpFokus.getBoundingClientRect(); return `${scrollX},${scrollY},${r.x},${r.y}`; });
    if (jetzt === vorher) break;
    vorher = jetzt;
    await warte(page, 100);
  }
  const k = await page.evaluate(() => {
    const e = window.__tpFokus, v = window.visualViewport;
    const b = [e, ...(e.labels || [])].map((x) => x.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
    if (!b.length) return null;
    const s = v?.scale || 1, x = v?.offsetLeft || 0, y = v?.offsetTop || 0, rand = 8;
    return { x1: (Math.min(...b.map((r) => r.left)) - rand - x) * s, y1: (Math.min(...b.map((r) => r.top)) - rand - y) * s, x2: (Math.max(...b.map((r) => r.right)) + rand - x) * s, y2: (Math.max(...b.map((r) => r.bottom)) + rand - y) * s };
  });
  if (!k) return false;
  const vs = page.viewportSize(), x = Math.max(0, k.x1), y = Math.max(0, k.y1);
  const clip = { x, y, width: Math.min(vs.width, k.x2) - x, height: Math.min(vs.height, k.y2) - y };
  if (clip.width < 1 || clip.height < 1) return false;
  const bild = () => page.screenshot({ clip, animations: "disabled" });
  const vergleich = async () => {
    const mit = await bild();
    await warte(page, 150);
    if (!mit.equals(await bild())) return null;
    await page.evaluate(() => window.__tpFokus.blur());
    const ohne = await bild();
    await page.evaluate(() => window.__tpFokus.focus({ preventScroll: true }));
    return !mit.equals(ohne);
  };
  // Ein Unterschied wird bestätigt: unter Last sieht spätes Nachzeichnen sonst wie eine Fokus-Markierung aus.
  for (let versuch = 0; versuch < 3; versuch++) {
    const erst = await vergleich();
    if (erst === false) return false;
    const wieder = erst ? await vergleich() : null;
    if (wieder !== null) return wieder;
    await warte(page, 250);
  }
  return null;
}

// ── Drücken und Darüberfahren ────────────────────────────────────────────
async function druckMoment(page, ergebnis, { maus }) {
  const ziel = await page.evaluate((gefahr) => {
    const G = new RegExp(gefahr, "i");
    const benennung = (k) => (k.innerText || (k.tagName === "INPUT" && k.value) || k.getAttribute("aria-label") || k.getAttribute("title") || k.querySelector("img[alt]")?.alt || k.querySelector("svg > title")?.textContent || "").trim();
    // Hauptaktion nur, was wie ein Knopf aussieht: Knopf, gefüllte Fläche oder Rahmen; reine Textlinks nicht.
    // Gefüllt ist auch ein Verlauf; Schatten macht einen Link ebenfalls zum Knopf.
    const gefuellt = (s) => (Number(s.backgroundColor.match(/[\d.]+/g)?.[3] ?? 1) > 0.3 && !/transparent/.test(s.backgroundColor)) || /gradient\(/.test(s.backgroundImage);
    const knopfartig = (e) => { if (e.matches("button, [role=button], input[type=submit]")) return true; const s = getComputedStyle(e); return gefuellt(s) || parseFloat(s.borderTopWidth) > 0 || s.boxShadow !== "none"; };
    const zeile = (e) => Boolean(e.closest("li, tr, [role=row], [role=listitem], [role=option]")) || [...(e.parentElement?.children || [])].filter((c) => c.tagName === e.tagName && c.className === e.className).length >= 3;
    const k = [...document.querySelectorAll("button, [role=button], a[href], input[type=submit]")].filter((e) => { const r = e.getBoundingClientRect(); return r.width >= 40 && r.height >= 24 && r.top >= 0 && r.bottom <= innerHeight && !zeile(e) && knopfartig(e) && benennung(e) && !G.test(`${benennung(e)} ${e.getAttribute("aria-label") || ""} ${e.getAttribute("title") || ""}`); })
      .map((e) => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return { e, gewicht: r.width * r.height * (gefuellt(s) ? 2 : 1) * (s.boxShadow !== "none" ? 1.5 : 1) }; })
      .sort((a, b) => b.gewicht - a.gewicht)[0]?.e;
    if (!k) return null;
    k.setAttribute("data-tp-druck", "1");
    const r = k.getBoundingClientRect();
    return { name: benennung(k).replace(/\s+/g, " ").slice(0, 30), x: r.left + r.width / 2, y: r.top + r.height / 2, box: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) } };
  }, GEFAEHRLICH.source);
  if (!ziel) return (ergebnis.druck = { vorhanden: false });
  const d = (ergebnis.druck = { vorhanden: true, knopf: ziel.name, box: ziel.box });
  const lesen = () => page.evaluate(() => window.__tpErscheinung(document.querySelector("[data-tp-druck]")));
  const vs = page.viewportSize(), knopf = page.locator("[data-tp-druck]");
  // Läuft die Seite auf dem Handy seitlich über, liegt der Knopf außerhalb des Bildschirms: erst hinscrollen.
  await knopf.scrollIntoViewIfNeeded({ timeout: 1500 }).catch(() => {});
  const kasten = await knopf.boundingBox({ timeout: 1500 }).catch(() => null);
  const x = kasten ? kasten.x + kasten.width / 2 : ziel.x, y = kasten ? kasten.y + kasten.height / 2 : ziel.y;
  const ausschnitt = druckAusschnitt(kasten ? { x: Math.round(kasten.x), y: Math.round(kasten.y), w: Math.round(kasten.width), h: Math.round(kasten.height) } : ziel.box, vs);
  const bild = () => (ausschnitt.width >= 1 && ausschnitt.height >= 1 ? page.screenshot({ clip: ausschnitt }) : null);
  // Losgelassen wird außerhalb des Knopfs, sonst löst das Loslassen ihn aus.
  const frei = await knopf.evaluate((k, [w, h]) => [[w - 2, h - 2], [2, 2], [w - 2, 2], [2, h - 2], [w / 2, 2], [2, h / 2], [w - 2, h / 2]].find(([px, py]) => !k.contains(document.elementFromPoint(px, py))) ?? null, [vs.width, vs.height], { timeout: 1500 }).catch(() => null);
  if (!frei) return null;
  await page.mouse.move(...frei);
  await warte(page, 250);
  d.ruhe = await lesen();
  const vorher = await bild();
  if (maus) { await page.mouse.move(x, y); await warte(page, 350); d.drueber = await lesen(); }
  // Reagiert die App schon beim Drücken (pointerdown), geht nichts raus: keine Anfrage, auch keine über einen
  // Service Worker, und keine Socket-Nachricht.
  const cdp = await page.context().newCDPSession(page).catch(() => null);
  await cdp?.send("Network.enable").then(() => cdp.send("Network.setBypassServiceWorker", { bypass: true })).catch(() => {});
  // Ein Fänger hält zurück, was trotzdem als Klick oder Absenden ankäme.
  await page.evaluate(() => {
    const w = window.WebSocket?.prototype;
    if (w?.send) { window.__tpSenden = w.send; w.send = () => {}; }
    const fang = (e) => { e.preventDefault(); e.stopImmediatePropagation(); }, arten = ["click", "auxclick", "dblclick", "submit"];
    for (const a of arten) window.addEventListener(a, fang, true);
    window.__tpFaenger = () => { for (const a of arten) window.removeEventListener(a, fang, true); };
  }).catch(() => {});
  const schutz = (r) => (r.request().isNavigationRequest() ? r.fulfill({ status: 204 }) : r.abort());
  await page.route("**/*", schutz);
  let nachher;
  try {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await warte(page, 200);
    d.gedrueckt = await lesen();
    nachher = await bild();
    // Maus vor dem Loslassen wegziehen: kein Klick, nichts wird ausgelöst.
    await page.mouse.move(...frei);
    await page.mouse.up();
    await warte(page, 150);
  } finally {
    await page.unroute("**/*", schutz);
    await page.evaluate(() => {
      if (window.__tpSenden) { window.WebSocket.prototype.send = window.__tpSenden; delete window.__tpSenden; }
      window.__tpFaenger?.(); delete window.__tpFaenger;
    }).catch(() => {});
    await cdp?.detach().catch(() => {});
  }
  return { vorher, nachher };
}
const druckAusschnitt = (b, vs) => { const x = Math.max(0, b.x - 24), y = Math.max(0, b.y - 24); return { x, y, width: Math.min(vs.width - x, b.w + 48), height: Math.min(vs.height - y, b.h + 48) }; };

/**
 * Alle Momente nacheinander, vor jedem ein frischer Seitenstand über `reset`.
 * Liefert { momente, bilder: { name: { vorher, nachher } } }.
 */
export async function momenteMessen(page, { reset, seiteOeffnen = null, handy = false, maus = true } = {}) {
  const momente = {}, bilder = {};
  // Schnell: jeder Moment auf einer eigenen, frisch geladenen Seite, alle gleichzeitig (kein Neuladen dazwischen).
  if (seiteOeffnen) {
    const auf = async (name, fn, vorbereiten) => {
      let p = null; const t0 = Date.now();
      try {
        p = await seiteOeffnen(vorbereiten);
        if (process.env.LEIFUI_ZEITLEISTE) (momente.dauerMs ??= {})[`${name}-laden`] = Date.now() - t0;
        await p.evaluate(`window.__tpErscheinung = ${erscheinung.toString()}`);
        const b = await fn(p);
        if (b?.vorher && b?.nachher) bilder[name] = b;
      } catch (e) { momente[`${name}Fehler`] = e.message.split("\n")[0].slice(0, 160); }
      finally { await p?.close().catch(() => {}); if (process.env.LEIFUI_ZEITLEISTE) (momente.dauerMs ??= {})[name] = Date.now() - t0; }
    };
    await Promise.all([
      (async () => {
        await auf("menue", (p) => menueMoment(p, momente));
        if (momente.menue?.geoeffnet) await auf("weniger", (p) => weniger(p, null, momente, { schonReduziert: true }), (p) => p.emulateMedia({ reducedMotion: "reduce" }));
      })(),
      handy ? auf("tastatur", (p) => tastaturMoment(p, momente)) : null,
      auf("fokus", (p) => fokusMoment(p, momente)),
      auf("druck", (p) => druckMoment(p, momente, { maus })),
    ]);
    return { momente, bilder };
  }
  const schritt = async (name, fn) => {
    try {
      await reset();
      await page.evaluate(`window.__tpErscheinung = ${erscheinung.toString()}`);
      const b = await fn();
      if (b?.vorher && b?.nachher) bilder[name] = b;
    } catch (e) { momente[`${name}Fehler`] = e.message.split("\n")[0].slice(0, 160); }
  };
  await schritt("menue", () => menueMoment(page, momente));
  await weniger(page, reset, momente).catch(() => {});
  if (handy) await schritt("tastatur", () => tastaturMoment(page, momente));
  await schritt("fokus", () => fokusMoment(page, momente));
  await schritt("druck", () => druckMoment(page, momente, { maus }));
  await reset();
  return { momente, bilder };
}

/** Setzt zwei Bildschirmfotos nebeneinander (vorher | nachher) mit Beschriftung; liefert PNG. */
export async function vorherNachher(page, vorher, nachher, titel, { unten = "" } = {}) {
  const b64 = await page.evaluate(async ([a, b, titel, unten]) => {
    const laden = async (d) => { const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode(); return i; };
    const [ia, ib] = await Promise.all([laden(a), laden(b)]);
    const zielH = Math.max(ia.height, ib.height), kopf = Math.round(Math.max(28, ia.width / 18)), luecke = Math.round(kopf / 2);
    const c = document.createElement("canvas"); c.width = ia.width + ib.width + luecke; c.height = zielH + kopf;
    const k = c.getContext("2d"); k.fillStyle = "#f4f4f5"; k.fillRect(0, 0, c.width, c.height);
    k.drawImage(ia, 0, kopf); k.drawImage(ib, ia.width + luecke, kopf);
    k.fillStyle = "#18181b"; k.font = `bold ${Math.round(kopf * 0.55)}px sans-serif`; k.textBaseline = "middle";
    k.fillText(`${titel} · vorher`, 8, kopf / 2); k.fillText("nachher", ia.width + luecke + 8, kopf / 2);
    if (unten && ib.height < zielH) {
      k.fillStyle = "#3f3f46"; k.fillRect(ia.width + luecke, kopf + ib.height, ib.width, zielH - ib.height);
      k.fillStyle = "#e4e4e7"; k.textAlign = "center"; k.fillText(unten, ia.width + luecke + ib.width / 2, kopf + ib.height + (zielH - ib.height) / 2);
    }
    return c.toDataURL("image/png").split(",")[1];
  }, [vorher.toString("base64"), nachher.toString("base64"), titel, unten]);
  return Buffer.from(b64, "base64");
}
export const MOMENT_TITEL = { menue: "Menü öffnen", tastatur: "Tastatur hoch", druck: "Hauptaktion drücken" };
