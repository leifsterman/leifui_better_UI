// LeifUI Bedienbarkeit – Rekorder für Playwright: bedient eine Seite über Koordinaten wie ein Daumen
// und schreibt jede Aktion ins Protokoll (Ort, Ziel, Wirkung). Die Kennzahlen rechnet bedienung-regeln.mjs.
//
//   import { bedienRekorder, kontextFuer } from "leifui/src/bedienung-browser.mjs";
//   const r = await bedienRekorder(page, { geraet: "handy" });
//   await r.tippe(page.getByRole("button", { name: "Neue Aufgabe" }));
//   await r.eingeben(page.getByLabel("Titel"), "Milch kaufen");
//   await r.taste("Enter");
//   const k = r.kennzahlen();          // Taps, Daumenweg, Umgreifen, KLM …
//
// Wichtig: Der Rekorder scrollt nie heimlich. Liegt ein Ziel außerhalb des Bildschirms, wischt er sichtbar
// dorthin und zählt den Weg als Scrollen. Getippt wird der daumennächste sichere Punkt des Ziels (tapPunkt).
import { ausweichPunkte, kennzahlen, geraetMm, kontextFuer, tapPunkt } from "./bedienung-regeln.mjs";

export { kontextFuer };

// Läuft in der Seite: Zähler für DOM-Änderungen und eine Signatur der sichtbaren Bedienelemente.
const SEITEN_HELFER = () => {
  if (window.__leifuiBed) return;
  const st = { mut: 0, letzteMut: performance.now(), verschiebung: 0, lernen: false };
  // Hintergrundrauschen: Elemente, die sich ohne Zutun ändern (Dauer-Animationen, Uhren). Sie zählen nicht als Reaktion.
  const rauschen = new WeakSet();
  const traeger = (t) => {
    let e = t?.nodeType === 1 ? t : t?.parentElement;
    let svg = e?.closest?.("svg");
    while (svg?.parentElement?.closest("svg")) svg = svg.parentElement.closest("svg");
    return svg || e;
  };
  new MutationObserver((l) => {
    let zaehlt = 0;
    for (const x of l) {
      const t = traeger(x.target);
      if (!t) continue;
      if (st.lernen) { rauschen.add(t); continue; }
      if (rauschen.has(t)) continue;
      if (x.type === "attributes" && x.target instanceof SVGElement) continue; // Grafik-Animation, keine Reaktion
      zaehlt++;
    }
    if (zaehlt) { st.mut += zaehlt; st.letzteMut = performance.now(); }
  }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  // Layout-Verschiebung wie Cumulative Layout Shift: nur Sprünge ohne eigene Eingabe in den letzten 500 ms.
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) st.verschiebung += e.value; }).observe({ type: "layout-shift", buffered: true }); } catch { st.verschiebung = null; }
  const sichtbar = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return e.checkVisibility() && r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && s.visibility !== "hidden" && s.display !== "none"; };
  const name = (e) => (e.getAttribute("aria-label") || e.innerText || e.value || e.title || e.getAttribute("placeholder") || "").trim().replace(/\s+/g, " ").slice(0, 60);
  const AUSWEG = /zurück|schließen|schliessen|abbrechen|fertig|close|back|cancel|done|^[×✕✖←‹<]$/i;
  window.__leifuiBed = {
    st,
    ruhe: () => ({ seitRuheMs: performance.now() - st.letzteMut, verschiebung: st.verschiebung }),
    // Sichtbare Wege aus der aktuellen Ansicht: Zurück/Schließen/Abbrechen oder eine Navigation mit mindestens zwei Zielen.
    auswege: () => {
      const knoepfe = [...document.querySelectorAll('a[href],button,[role="button"]')].filter(sichtbar).filter((e) => AUSWEG.test(name(e)) || AUSWEG.test(e.title || ""));
      const navs = [...document.querySelectorAll('nav,[role="navigation"],[role="tablist"]')].filter(sichtbar)
        .filter((n) => [...n.querySelectorAll('a[href],button,[role="tab"]')].filter(sichtbar).length >= 2);
      return { knoepfe: knoepfe.length, navigation: navs.length, verlauf: history.length };
    },
    signatur: () => [...document.querySelectorAll('a[href],button,input,select,textarea,[role="button"],[role="tab"],[role="menuitem"],[role="checkbox"],[contenteditable="true"]')]
      .filter(sichtbar).slice(0, 80).map((e) => `${e.tagName}:${name(e)}`),
    // Ziel unter dem Finger. w/h ist die wirksame Trefferfläche, nicht der sichtbare Kasten: abgetastet entlang
    // der Waagerechten und Senkrechten durch die Tap-Stelle, solange dasselbe Ziel getroffen wird. So zählen
    // unsichtbare Vergrößerungen (::before/::after, umschließendes <label>) mit, und ein Nachbar, der die Fläche
    // überdeckt, verkleinert sie. Kasten (boxW/boxH) bleibt zum Vergleich.
    zielAn: (x, y) => {
      const BEDIEN = 'a[href],button,input,select,textarea,label,[role="button"],[role="tab"],[role="menuitem"],[role="checkbox"],[tabindex]';
      const kern = (el) => { const b = el?.closest?.(BEDIEN); return b?.tagName === "LABEL" && b.control ? b.control : b; };
      const roh = document.elementFromPoint(x, y);
      const bedien = kern(roh);
      const e = bedien || roh;
      if (!e) return null;
      const r = e.getBoundingClientRect();
      let w = Math.round(r.width), h = Math.round(r.height);
      if (bedien) {
        const trifft = (px, py) => px >= 0 && py >= 0 && px < innerWidth && py < innerHeight && kern(document.elementFromPoint(px, py)) === bedien;
        const reichweite = (dx, dy) => { let n = 0; while (n < 120 && trifft(x + dx * (n + 1), y + dy * (n + 1))) n++; return n; };
        w = reichweite(-1, 0) + reichweite(1, 0) + 1;
        h = reichweite(0, -1) + reichweite(0, 1) + 1;
      }
      return { name: name(e), rolle: e.getAttribute("role") || e.tagName.toLowerCase(), w, h, boxW: Math.round(r.width), boxH: Math.round(r.height), bedienbar: Boolean(bedien) };
    },
  };
};

/** Jaccard-Ähnlichkeit zweier Signaturen (0 = ganz anders, 1 = gleich). */
export function aehnlichkeit(a = [], b = []) {
  const A = new Set(a), B = new Set(b);
  const schnitt = [...A].filter((x) => B.has(x)).length;
  const vereinigt = new Set([...A, ...B]).size;
  return vereinigt ? schnitt / vereinigt : 1;
}

/** Anteil der Bedienelemente nach der Aktion, die vorher nicht da waren (z. B. ein Blatt öffnet sich über der Seite). */
export function neuAnteil(vorher = [], nachher = []) {
  if (!nachher.length) return 0;
  const A = new Set(vorher);
  return nachher.filter((x) => !A.has(x)).length / nachher.length;
}

/** Wirkung einer Aktion aus Zustand vorher/nachher: ansicht (neue Seite, Ansicht, Blatt oder Schritt), aenderung, keine. */
export function wirkungAus(vorher, nachher, { schwelle = 0.5, neuSchwelle = 0.3 } = {}) {
  if (vorher.url !== nachher.url) return "ansicht";
  if (aehnlichkeit(vorher.signatur, nachher.signatur) < schwelle) return "ansicht";
  if (neuAnteil(vorher.signatur, nachher.signatur) >= neuSchwelle) return "ansicht";
  if (nachher.mut > vorher.mut || (nachher.fokus ?? "") !== (vorher.fokus ?? "")) return "aenderung";
  return "keine";
}

/**
 * Rekorder für eine offene Seite.
 * @param {import("@playwright/test").Page} page
 * @param {object} o
 * @param {string|object} [o.geraet]  Gerät aus GERAETE_MM (Viewport sollte passen, siehe kontextFuer)
 * @param {"rechts"|"links"} [o.hand]
 * @param {number} [o.warteMs]  Wartezeit nach jeder Aktion, bis Animationen und Netz ruhen
 */
/**
 * Wohin tippt man, wenn ein anderes Element einen Teil des Ziels verdeckt (Knopf über dem Eingabefeld)?
 * Der daumennächste Punkt, falls er frei liegt, sonst der freie Punkt, der der Mitte am nächsten ist.
 */
export async function freierPunkt(locator, box, geraet = "handy", hand = "rechts") {
  const wunsch = tapPunkt(box, geraet, hand);
  return locator.evaluate((el, punkte) => punkte.find((p) => {
    const oben = document.elementFromPoint(p.x, p.y);
    if (!oben) return false;
    return oben === el || el.contains(oben) || oben.contains(el) || [...(el.labels || [])].some((l) => l === oben || l.contains(oben));
  }) || punkte[0], ausweichPunkte(box, wunsch)).catch(() => wunsch);
}

export async function bedienRekorder(page, { geraet = "handy", hand = "rechts", warteMs = 350 } = {}) {
  const g = geraetMm(geraet);
  const vp = page.viewportSize();
  if (vp && (vp.width !== g.breitePx || vp.height !== g.hoehePx)) {
    throw new Error(`Viewport ${vp.width}×${vp.height} passt nicht zu Gerät „${g.id}“ (${g.breitePx}×${g.hoehePx}). Kontext mit kontextFuer("${g.id}") anlegen.`);
  }
  const protokoll = [];
  const start = Date.now();
  await page.addInitScript(SEITEN_HELFER);
  await page.evaluate(SEITEN_HELFER);
  const helfer = async () => { await page.evaluate(SEITEN_HELFER).catch(() => {}); };
  const zustand = async () => {
    await helfer();
    const z = await page.evaluate(() => {
      const f = document.activeElement;
      return { mut: window.__leifuiBed.st.mut, signatur: window.__leifuiBed.signatur(), fokus: f && f !== document.body ? `${f.tagName}#${f.id}:${f.getAttribute("aria-label") || f.name || ""}` : "" };
    }).catch(() => ({ mut: 0, signatur: [], fokus: "" }));
    return { ...z, url: page.url() };
  };
  /**
   * Wartet, bis die Seite ruht (keine offene Netzanfrage und 150 ms ohne DOM-Änderung, mindestens warteMs, höchstens 10 s).
   * Gibt die Wartezeit zurück: von der Aktion bis zur letzten Änderung (ms). Enthält auch JS-Animationen.
   */
  // Offene Netzanfragen: solange eine läuft, wartet der Mensch auf die Antwort.
  const ARTEN = new Set(["document", "xhr", "fetch", "script"]);
  const offen = new Set();
  page.on("request", (q) => { if (ARTEN.has(q.resourceType())) offen.add(q); });
  for (const ende of ["requestfinished", "requestfailed"]) page.on(ende, (q) => offen.delete(q));
  const ruhen = async (t0 = Date.now()) => {
    await page.waitForLoadState("domcontentloaded").catch(() => {});
    let letzteAenderung = t0;
    for (;;) {
      await helfer();
      const r = await page.evaluate(() => window.__leifuiBed.ruhe()).catch(() => null);
      const jetzt = Date.now();
      if (r) letzteAenderung = Math.max(letzteAenderung, jetzt - r.seitRuheMs);
      if ((r && r.seitRuheMs >= 150 && offen.size === 0 && jetzt - t0 >= warteMs) || jetzt - t0 > 10000) break;
      await page.waitForTimeout(50);
    }
    return Math.max(0, Math.min(10000, Math.round(letzteAenderung - t0)));
  };
  const verschiebung = async () => (await page.evaluate(() => window.__leifuiBed.st.verschiebung).catch(() => null)) ?? null;
  let verschiebungGesamt = 0;
  /** Neue Layout-Verschiebung seit dem letzten Aufruf (pro Seite; bei Seitenwechsel beginnt der Zähler neu). */
  const neueVerschiebung = async (urlVorher) => {
    const v = await verschiebung();
    if (v == null) return null;
    const neu = page.url() !== urlVorher ? v : Math.max(0, v - verschiebungGesamt);
    verschiebungGesamt = v;
    return Math.round(neu * 1000) / 1000;
  };
  /** Sackgasse: neue Ansicht ohne sichtbaren Ausweg, und der Browserverlauf ist nicht gewachsen (Zurück-Geste hilft nicht). */
  const bekannteAnsichten = [];
  const sackgasse = async (wirkung, verlaufVorher, urlVorher) => {
    if (wirkung !== "ansicht") return false;
    // Zurück in eine schon gesehene Ansicht (z. B. die Startansicht nach „Speichern“) ist keine Sackgasse.
    const jetzt = (await zustand()).signatur;
    const bekannt = bekannteAnsichten.some((sig) => aehnlichkeit(sig, jetzt) >= 0.8);
    bekannteAnsichten.push(jetzt);
    if (bekannt) return false;
    const a = await page.evaluate(() => window.__leifuiBed.auswege()).catch(() => null);
    if (!a) return false;
    return a.knoepfe === 0 && a.navigation === 0 && a.verlauf <= verlaufVorher && page.url() === urlVorher;
  };
  const touch = Boolean(await page.evaluate(() => "ontouchstart" in window || navigator.maxTouchPoints > 0).catch(() => false));
  // 0,5 s lernen, was sich ohne Zutun bewegt (z. B. animierte Figuren), damit es nicht als Reaktion zählt.
  await page.evaluate(() => { window.__leifuiBed.st.lernen = true; }).catch(() => {});
  await page.waitForTimeout(500);
  await page.evaluate(() => { window.__leifuiBed.st.lernen = false; }).catch(() => {});
  bekannteAnsichten.push((await zustand()).signatur); // Startansicht
  const notiere = (a) => { protokoll.push({ ...a, zeit: Date.now() - start }); return a; };

  /** Bringt ein Ziel sichtbar in den Bildschirm (auch hinter sticky Leisten); nötiges Wischen wird als Scrollen protokolliert. */
  async function sichtbarMachen(locator) {
    // Wie ein Mensch: warten, bis das Ziel erscheint (Animationen, spät gerenderte Leisten).
    await locator.waitFor({ state: "visible", timeout: 5000 }).catch(() => {});
    let box = await locator.boundingBox();
    if (!box) throw new Error("Ziel ist nicht sichtbar (keine Fläche).");
    const hoehe = g.hoehePx;
    const imBild = box.y >= 0 && box.y + box.height <= hoehe;
    const p = tapPunkt(box, g, hand);
    const frei = imBild && await locator.evaluate((el, pt) => {
      const top = document.elementFromPoint(pt.x, pt.y);
      if (!top) return false;
      if (top === el || el.contains(top) || top.contains(el)) return true;
      return Boolean(el.labels && [...el.labels].some((l) => l === top || l.contains(top)));
    }, p).catch(() => true);
    if (frei) return box;
    const vorherY = box.y;
    await locator.evaluate((el) => el.scrollIntoView({ block: "center", inline: "nearest" })).catch(() => locator.scrollIntoViewIfNeeded());
    await page.waitForTimeout(150);
    box = await locator.boundingBox();
    if (Math.abs(vorherY - box.y) >= 2) {
      notiere({ typ: "scroll", dy: Math.round(vorherY - box.y), wirkung: "aenderung", grund: "Ziel in den sichtbaren Bereich geholt" });
    }
    return box;
  }

  async function tippeAuf(x, y, name = null) {
    const vorher = await zustand();
    const verlauf = await page.evaluate(() => history.length).catch(() => 0);
    const ziel = await page.evaluate(([px, py]) => window.__leifuiBed.zielAn(px, py), [x, y]).catch(() => null);
    const t0 = Date.now();
    if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
    const wartezeitMs = await ruhen(t0);
    const nachher = await zustand();
    const wirkung = wirkungAus(vorher, nachher);
    return notiere({ typ: "tap", x: Math.round(x), y: Math.round(y), ziel: { ...(ziel || {}), name: name || ziel?.name || "" }, wirkung,
      wartezeitMs, verschiebung: await neueVerschiebung(vorher.url), sackgasse: await sackgasse(wirkung, verlauf, vorher.url) });
  }

  const api = {
    geraet: g,
    protokoll: () => protokoll.map((a) => ({ ...a })),
    /** Tippt auf ein Ziel (Locator) oder einen Punkt { x, y } in CSS-px. */
    async tippe(ziel, { name = null } = {}) {
      if (ziel && typeof ziel.boundingBox === "function") {
        const box = await sichtbarMachen(ziel);
        const p = await freierPunkt(ziel, box, g, hand);
        return tippeAuf(p.x, p.y, name);
      }
      if (!(Number.isFinite(ziel?.x) && Number.isFinite(ziel?.y))) throw new Error("tippe: Locator oder { x, y } angeben.");
      return tippeAuf(ziel.x, ziel.y, name);
    },
    /**
     * Schreibt Text in ein Feld. Getippt wird nur, wenn das Feld noch nicht den Fokus hat (wie ein Mensch).
     * Auf Touch-Geräten zählt Fokus ohne eigene Handlung (autofocus beim Laden) nicht: Safari und Chrome
     * öffnen die Bildschirmtastatur nur bei Fokus aus einer Nutzergeste, der Mensch tippt also doch ins Feld.
     */
    async eingeben(feld, text) {
      const hatFokus = await feld.evaluate((e) => e === document.activeElement).catch(() => false);
      const ohneGeste = touch && !protokoll.some((a) => a.typ === "tap" || a.typ === "taste");
      if (!hatFokus || ohneGeste) await api.tippe(feld);
      const vorher = await zustand();
      await page.keyboard.type(String(text));
      await ruhen();
      await neueVerschiebung(vorher.url); // Verschiebungen beim Tippen zählen nicht (eigene Eingabe)
      return notiere({ typ: "eingabe", text: String(text), zeichen: String(text).length, wirkung: wirkungAus(vorher, await zustand()) });
    },
    /** Eine Taste der Bildschirmtastatur (z. B. Enter). */
    async taste(name) {
      const vorher = await zustand();
      const verlauf = await page.evaluate(() => history.length).catch(() => 0);
      const t0 = Date.now();
      await page.keyboard.press(name);
      const wartezeitMs = await ruhen(t0);
      const wirkung = wirkungAus(vorher, await zustand());
      return notiere({ typ: "taste", taste: name, wirkung, wartezeitMs, verschiebung: await neueVerschiebung(vorher.url), sackgasse: await sackgasse(wirkung, verlauf, vorher.url) });
    },
    /** Wischt um dy CSS-px (positiv = nach unten weiterlesen). */
    async wische(dy) {
      const vorher = await zustand();
      await page.mouse.move(g.breitePx / 2, g.hoehePx / 2);
      await page.mouse.wheel(0, dy);
      await ruhen();
      return notiere({ typ: "scroll", dy: Math.round(dy), wirkung: wirkungAus(vorher, await zustand()), verschiebung: await neueVerschiebung(vorher.url) });
    },
    /** Zurück-Geste bzw. Systemtaste. */
    async zurueck() {
      const vorher = await zustand();
      const t0 = Date.now();
      await page.goBack().catch(() => {});
      const wartezeitMs = await ruhen(t0);
      return notiere({ typ: "zurueck", wirkung: wirkungAus(vorher, await zustand()), wartezeitMs, verschiebung: await neueVerschiebung(vorher.url) });
    },
    /** Kennzahlen des bisherigen Protokolls. */
    kennzahlen(o = {}) { return kennzahlen(protokoll, { geraet: g, hand, ...o }); },
  };
  return api;
}
