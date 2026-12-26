// LeifUI Formulare – Messung im Browser.
//  formulareMessen()   liest nur: Felder, sichtbare Beschriftung, Tastatur- und Autofill-Angaben.
//  formularVerhalten() tippt und schickt ab. Deshalb nur auf eigenen, lokalen Seiten, in einem Wegwerf-Kontext
//  und hinter einem Netzwächter: ab dem ersten Tastendruck verlässt keine ändernde Anfrage den Browser.
import { istLokal } from "./ausrichtung-lernen.mjs";

/** Läuft im Browser, in sich geschlossen. */
export function formulareMessen() {
  const r1 = (v) => Math.round(v * 10) / 10;
  const einzeilig = (t) => String(t || "").replace(/\s+/g, " ").trim();
  const sichtbar = (e) => {
    const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    if (!e.checkVisibility() || r.width < 2 || r.height < 2 || s.visibility === "hidden" || s.display === "none" || Number(s.opacity) < 0.05) return false;
    return !e.closest("[hidden],[aria-hidden=true],[inert],dialog:not([open]),[id^='__leifui_']") && !/inset\((50%|100%)/.test(s.clipPath) && !/rect\(0(px)?,? 0/.test(s.clip);
  };
  const eindeutig = (s) => { try { return document.querySelectorAll(s).length === 1; } catch { return false; } };
  const selektor = (e) => {
    if (e.id && eindeutig(`#${CSS.escape(e.id)}`)) return `#${CSS.escape(e.id)}`;
    if (e.getAttribute("name")) { const s = `${e.tagName.toLowerCase()}[name="${CSS.escape(e.getAttribute("name"))}"]`; if (eindeutig(s)) return s; }
    const teile = [];
    for (let k = e; k && k !== document.body && k.nodeType === 1; k = k.parentElement) {
      teile.unshift(`${k.tagName.toLowerCase()}:nth-of-type(${[...k.parentElement.children].filter((x) => x.tagName === k.tagName).indexOf(k) + 1})`);
      if (eindeutig(teile.join(" > "))) break;
    }
    return teile.join(" > ");
  };
  // Text eines Labels ohne das Feld darin (Optionen eines select gehören nicht zur Beschriftung).
  const textOhneFeld = (e) => { const k = e.cloneNode(true); k.querySelectorAll("input,select,textarea,button,svg,script,style").forEach((x) => x.remove()); return einzeilig(k.textContent); };
  const labelVon = (e) => {
    const ids = (e.getAttribute("aria-labelledby") || "").split(/\s+/).filter(Boolean).map((i) => document.getElementById(i));
    // closest(label): ein zweites Feld im selben <label> (Farbwähler + Hex-Code) ist sichtbar beschriftet, auch ohne eigene Verbindung.
    for (const l of [...(e.labels || []), ...ids, e.type === "checkbox" || e.type === "radio" ? null : e.closest("label")]) if (l && (sichtbar(l) || (getComputedStyle(l).display === "contents" && [...l.children].some((k) => !k.matches("input,select,textarea") && sichtbar(k))))) { const t = textOhneFeld(l); if (t) return t; }
    return "";
  };
  const textStellen = [];
  const lauf = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = lauf.nextNode(), i = 0; n && i < 6000; n = lauf.nextNode(), i++) {
    const t = einzeilig(n.nodeValue), p = n.parentElement;
    if (t.length < 2 || t.length > 120 || !p || p.closest("button,a,input,select,textarea,option,script,style,[role=button]") || !sichtbar(p)) continue;
    const b = document.createRange(); b.selectNodeContents(n);
    const r = b.getBoundingClientRect(); if (r.width > 1) textStellen.push({ t, r, p });
  }
  const feldKaesten = [...document.querySelectorAll("input:not([type=hidden]),select,textarea")].filter(sichtbar).map((x) => x.getBoundingClientRect());
  /** Sichtbarer Text, der das Feld erklärt, auch ohne Verbindung im Code: darüber oder links, bei Häkchen rechts oder links. */
  const nebenan = (e, haken) => {
    const f = e.getBoundingClientRect();
    // Ein Hinweis, der näher unter dem vorigen Feld steht als über diesem, gehört zum vorigen.
    const gehoertOben = (r) => feldKaesten.some((q) => q.bottom <= r.top + 1 && q.right > r.left && q.left < r.right && r.top - q.bottom < f.top - r.bottom);
    const passt = ({ r }) => {
      const zeile = Math.abs((r.top + r.bottom) / 2 - (f.top + f.bottom) / 2) <= Math.max(6, haken ? f.height : f.height / 2);
      if (haken) return zeile && ((r.left >= f.right - 1 && r.left - f.right <= 24) || (f.left >= r.right - 1 && f.left - r.right <= 16));
      return (zeile && f.left >= r.right - 1 && f.left - r.right <= 32) || (f.top >= r.bottom - 2 && f.top - r.bottom <= 20 && r.left >= f.left - 12 && r.left <= f.left + 40 && !gehoertOben(r));
    };
    return textStellen.find(passt) || null;
  };
  const gruppen = [], nr = new Map();
  const gruppeVon = (e) => {
    const g = e.form || e.closest("form,dialog,[role=dialog],fieldset") || e.closest("section,article,main") || document.body;
    if (!nr.has(g)) {
      nr.set(g, gruppen.length);
      const kopf = [...g.querySelectorAll("legend,h1,h2,h3,h4,[role=heading]")].find(sichtbar);
      const knopf = g.matches("form,dialog,[role=dialog]") ? [...g.querySelectorAll("button:not([type=button]),input[type=submit]")].find(sichtbar) : null;
      gruppen.push({ titel: einzeilig(kopf?.textContent || g.getAttribute("aria-label")).slice(0, 80), abschicken: einzeilig(knopf?.innerText || knopf?.value).slice(0, 40) });
    }
    return nr.get(g);
  };
  const ohne = new Set(["hidden", "submit", "button", "reset", "image", "file", "color", "date", "time", "datetime-local", "month", "week", "range"]);
  const felder = [...document.querySelectorAll("input,textarea,select")].filter((e) => !ohne.has(e.type) && !e.disabled && !e.readOnly && sichtbar(e)).slice(0, 200).map((e) => {
    const r = e.getBoundingClientRect(), haken = e.type === "checkbox" || e.type === "radio", label = labelVon(e), n = label ? null : nebenan(e, haken);
    const type = e.tagName === "INPUT" ? e.type : e.tagName.toLowerCase();
    return {
      selektor: selektor(e), tag: e.tagName.toLowerCase(), type, name: e.getAttribute("name") || "", id: e.id || "", inputmode: (e.getAttribute("inputmode") || "").toLowerCase(),
      autocomplete: e.getAttribute("autocomplete") || "", placeholder: einzeilig(e.getAttribute("placeholder")), label: label.slice(0, 80), ariaLabel: einzeilig(e.getAttribute("aria-label")).slice(0, 80),
      textNebenan: n ? n.t.slice(0, 80) : "", textKlickbar: Boolean(n && (getComputedStyle(n.p).cursor === "pointer" || n.p.closest("label,[onclick]"))),
      inListe: Boolean(e.closest("li,tr,[role=listitem],[role=row],[role=option]")), suche: type === "search" || Boolean(e.closest("search,[role=search]")) || e.getAttribute("role") === "combobox",
      pflicht: e.required || e.getAttribute("aria-required") === "true", gruppe: gruppeVon(e), box: { x: r1(r.left + scrollX), y: r1(r.top + scrollY), w: r1(r.width), h: r1(r.height) },
    };
  });
  return { felder, gruppen };
}

/** Hält ab scharf() alles zurück, was außerhalb des Browsers etwas ändern könnte. Vor dem Laden der Seite anlegen. */
export async function netzWaechter(kontext) {
  const w = { an: false, blockiert: 0, gescheitert: 0, schluss: false,
    /** → Zahl der Worker, die schon laufen: ihre WebSockets sieht der Wächter nicht, solche Seiten nicht bedienen. */
    async scharf() {
      w.an = true;
      const n = await Promise.all(kontext.pages().flatMap((p) => [p.workers().length, ...p.frames().map((f) => f.evaluate(() => { window.__leifui_scharf = true; return window.__leifui_arbeiter || 0; }).catch(() => 0))]));
      return n.reduce((a, b) => a + b, 0);
    } };
  // Eine angehaltene Seitennavigation wird mit 204 beantwortet: die Seite bleibt, wie sie ist, und nichts wartet ewig.
  const halt = (r) => { w.blockiert++; return r.request().isNavigationRequest() ? r.fulfill({ status: 204 }) : r.abort(); };
  const weiter = (a) => a.status() >= 300 && a.status() < 400 && a.headers().location;
  const gesehen = new Set(); // beim Laden geholt
  // fetchLater, SharedWorker und WebTransport senden am Wächter vorbei: in Prüf-Kontexten gibt es sie nicht.
  await kontext.addInitScript(() => { try { delete window.fetchLater; delete window.SharedWorker; delete window.WebTransport; } catch { /* egal */ } });
  // Ein erst während der Probe gestarteter Worker bleibt stumm; die Probe zählt dann nicht.
  await kontext.exposeBinding("__leifui_worker", () => { w.gescheitert++; });
  await kontext.addInitScript(() => {
    const scharf = () => { try { return window.__leifui_scharf || top.__leifui_scharf; } catch { return true; } };
    if (window.Worker) window.Worker = new Proxy(window.Worker, { construct(Ziel, a, neu) {
      if (!scharf()) { window.__leifui_arbeiter = (window.__leifui_arbeiter || 0) + 1; return Reflect.construct(Ziel, a, neu); }
      window.__leifui_worker?.();
      return Object.assign(new EventTarget(), { postMessage() {}, terminate() {} });
    } });
  });
  // Node löst *.localhost nicht auf (der Browser schon): dann über localhost holen und den Host-Kopf behalten.
  const holen = async (r, url) => {
    const ziel = new URL(url);
    if (!ziel.hostname.endsWith(".localhost")) return r.fetch({ url, maxRedirects: 0 });
    const kopf = Object.fromEntries(Object.entries(await r.request().allHeaders()).filter(([n]) => !n.startsWith(":")));
    kopf.host = ziel.host;
    ziel.hostname = "localhost";
    return r.fetch({ url: ziel.href, headers: kopf, maxRedirects: 0 });
  };
  await kontext.route("**/*", async (r) => {
    const q = r.request(), lesend = ["GET", "HEAD"].includes(q.method());
    // Die Proben laden die Seite viele Male: Schreibzugriffe an fremde Server (Statistik, Produktiv-API) schon beim Laden nicht.
    if (!w.an) { if (!lesend && !probierbar(q.url())) return r.abort(); gesehen.add(q.url()); return r.fallback(); }
    if (!lesend || q.isNavigationRequest()) return halt(r);
    // Nach dem Laden erreicht fremde Server nur noch, was schon einmal geholt wurde (sonst reisen Eingaben in der Adresse mit).
    if (!probierbar(q.url())) return gesehen.has(q.url()) ? r.fallback() : halt(r);
    // Weiterleitungen folgt der Browser am Wächter vorbei: eigene Antworten selbst holen und nur eigenen Zielen folgen.
    try {
      let url = q.url(), antwort = await holen(r, url);
      for (let n = 0; n < 5 && weiter(antwort); n++) {
        url = new URL(weiter(antwort), url).href;
        if (!probierbar(url)) return halt(r);
        antwort = await holen(r, url);
      }
      if (weiter(antwort)) return halt(r);
      if (antwort.status() >= 400 && ["script", "stylesheet"].includes(q.resourceType())) w.gescheitert++;
      return r.fulfill({ response: antwort });
    } catch {
      // Fehlt eine Programmdatei, wirkt die App kaputt: solche Proben zählen nicht.
      if (!w.schluss && ["script", "stylesheet"].includes(q.resourceType())) w.gescheitert++;
      return r.abort().catch(() => {});
    }
  });
  await kontext.routeWebSocket(/.*/, (ws) => {
    // Fremde Server und erst während der Probe geöffnete Verbindungen werden nur nachgestellt: kein Handschlag.
    if (w.an || !probierbar(ws.url())) { ws.onMessage(() => { if (w.an) w.blockiert++; }); return; }
    const s = ws.connectToServer();
    ws.onMessage((m) => { if (w.an) w.blockiert++; else s.send(m); });
  });
  // Vor dem Schließen die Skripte abschalten: sonst verschickt die Seite über pagehide/visibilitychange noch Daten.
  const zu = kontext.close.bind(kontext);
  kontext.close = async (...a) => {
    w.schluss = true;
    // Fremde Rahmen laufen in eigenen Prozessen und brauchen ihre eigene Sitzung; Rahmen im selben Prozess lehnen sie ab.
    // Eine Seite in einer Endlosschleife antwortet nicht: nach einer halben Sekunde wird trotzdem geschlossen.
    const stumm = Promise.all(kontext.pages().flatMap((p) => [p, ...p.frames().slice(1)]).map((z) => kontext.newCDPSession(z).then((c) => c.send("Emulation.setScriptExecutionDisabled", { value: true })).catch(() => {})));
    let zeit;
    await Promise.race([stumm, new Promise((r) => { zeit = setTimeout(r, 500); })]).finally(() => clearTimeout(zeit));
    return zu(...a);
  };
  return w;
}

/** Im Browser: sichtbare Fehler im Formular (Text und Feldzustand). */
function fehlerLesen(form) {
  const einzeilig = (t) => String(t || "").replace(/\s+/g, " ").trim();
  const da = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && Number(s.opacity) > 0.05; };
  const wo = (e) => { const r = e.getBoundingClientRect(); return { oben: r.top, unten: r.bottom }; };
  const raum = form.closest("dialog,[role=dialog],main") || form.parentElement || form;
  const texte = [...raum.querySelectorAll("[role=alert],[aria-live=assertive],[class*=error i],[class*=fehler i],[class*=invalid i],[id*=error i],[id*=fehler i]")]
    .filter((e) => !e.matches("input,select,textarea,form") && !e.querySelector("input,select,textarea") && da(e) && einzeilig(e.innerText)).map((e) => ({ text: einzeilig(e.innerText).slice(0, 90), ...wo(e) }));
  const felder = [...form.querySelectorAll("[aria-invalid=true]")].filter(da).map((e) => ({ text: "", ...wo(e) }));
  const aktiv = document.activeElement;
  return { texte, felder, hoehe: innerHeight, fokusImFehler: Boolean(aktiv && form.contains(aktiv) && (aktiv.matches("[aria-invalid=true]") || aktiv.matches(":invalid"))) };
}
const neueFehler = (vor, nach) => { const alt = new Set(vor.texte.map((t) => t.text)); return { texte: nach.texte.filter((t) => !alt.has(t.text)), felder: nach.felder.length > vor.felder.length ? nach.felder : [] }; };
/** Tippen und Abschicken nur am eigenen Rechner; „.local“ kann ein anderes Gerät im Heimnetz sein. */
export const probierbar = (url) => istLokal(url) && !/\.local$/i.test(new URL(url).hostname);
const GEFAHR = /löschen|entfernen|kaufen|bestell|bezahl|zahlungspflichtig|abmelden|delete|remove|buy|pay|checkout|log ?out|sign out/i;
const PROBE = { email: "test@", tel: "0000", url: "https://", number: "1", password: "Probe-12345", text: "Probe", textarea: "Probe" };

/**
 * Probiert Formulare aus: ein Zeichen tippen (kommt schon eine Fehlermeldung?) und mit einer fehlerhaften Angabe
 * abschicken (ist der Fehler zu sehen, bleibt der Rest erhalten?).
 * @param {() => Promise<{ page: import("@playwright/test").Page, waechter: object, schliessen?: () => Promise<void> }>} oeffnen
 *   liefert je Aufruf eine frisch geladene Seite in einem eigenen Kontext mit netzWaechter()
 * @param {string} url  Adresse; fremde Seiten werden nie ausprobiert
 */
export async function formularVerhalten(oeffnen, url, { hoechstens = 3, warteMs = 350 } = {}) {
  const aus = { formulare: [], blockiert: 0 };
  if (!probierbar(url)) return { ...aus, grund: "nur auf lokalen Seiten" };
  for (let i = 0; i < hoechstens; i++) {
    const { page, waechter, schliessen } = await oeffnen();
    try {
      if (!probierbar(page.url())) return { ...aus, grund: "Seite leitet auf eine fremde Adresse" };
      const formulare = page.locator("form:visible");
      if (i >= await formulare.count()) break;
      const form = formulare.nth(i);
      const felder = [];
      for (const f of await form.locator("input:visible,textarea:visible").all()) {
        const d = await f.evaluate((e) => ({ type: e.tagName === "TEXTAREA" ? "textarea" : e.type, pflicht: e.required || e.getAttribute("aria-required") === "true", zu: e.disabled || e.readOnly, wert: e.value, name: (e.labels?.[0]?.textContent || e.getAttribute("aria-label") || e.placeholder || e.name || e.id || "Feld").replace(/\s+/g, " ").trim().slice(0, 60) }));
        if (!d.zu && d.type in PROBE) felder.push({ f, ...d });
      }
      const knopf = form.locator("button:not([type=button]):not([type=reset]):visible,input[type=submit]:visible").first();
      const knopfText = await knopf.count() ? (await knopf.evaluate((e) => e.innerText || e.value || e.getAttribute("aria-label") || "")).trim() : "";
      if (!felder.length || GEFAHR.test(knopfText)) continue;
      if (await waechter.scharf()) return { ...aus, grund: "Seite nutzt einen Worker" };
      const b = await form.boundingBox();
      const v = { selektor: await form.evaluate((e, n) => (e.id ? `#${CSS.escape(e.id)}` : `form (${n}.)`), i + 1), name: knopfText || `Formular ${i + 1}`, box: b && { x: b.x, y: b.y, w: b.width, h: b.height } };
      const lesen = () => form.evaluate(fehlerLesen).catch(() => null);

      // 1. Ein Zeichen in das erste prüfbare Feld. Passwörter bleiben aus: dort hilft Rückmeldung beim Tippen.
      const erstes = felder.find((x) => x.type === "email" && !x.wert) || felder.find((x) => ["tel", "url"].includes(x.type) && !x.wert) || felder.find((x) => x.pflicht && x.type === "text" && !x.wert);
      if (erstes) {
        await erstes.f.focus();
        const vor = await lesen();
        await erstes.f.pressSequentially("a");
        await page.waitForTimeout(warteMs);
        const nach = await lesen();
        if (vor && nach) {
          const n = neueFehler(vor, nach);
          if (n.texte.length || n.felder.length) { const k = await erstes.f.boundingBox(); v.zuFrueh = { feld: erstes.name, selektor: await erstes.f.evaluate((e) => (e.id ? `#${CSS.escape(e.id)}` : e.name ? `[name="${CSS.escape(e.name)}"]` : e.tagName.toLowerCase())), meldung: n.texte[0]?.text || "", box: k && { x: k.x, y: k.y, w: k.width, h: k.height } }; }
        }
      }

      // 2. Alles ausfüllen, genau eine Angabe falsch lassen, abschicken.
      const falsch = felder.find((x) => x.type === "email") || felder.find((x) => x.pflicht);
      if (falsch && await knopf.count()) {
        for (const x of felder) await x.f.fill(x === falsch && x.type !== "email" ? "" : PROBE[x.type], { timeout: 1500 }).catch(() => {});
        await page.waitForTimeout(80);
        const vor = await lesen(), gefuellt = [];
        for (const x of felder) if (x !== falsch && x.type !== "password" && await x.f.inputValue({ timeout: 800 }).catch(() => "")) gefuellt.push(x);
        if (await knopf.isEnabled()) {
          await knopf.click({ timeout: 2000 }).catch(() => {});
          await page.waitForTimeout(warteMs * 2);
          const nach = await form.isVisible().catch(() => false) ? await lesen() : null;
          if (vor && nach) {
            const n = neueFehler(vor, nach), alle = [...n.texte, ...n.felder];
            // Nur ein gezeigter Fehler zählt; ein nach Erfolg geleertes Formular ist richtig.
            if (alle.length) {
              v.verloren = [];
              for (const x of gefuellt) if (await x.f.inputValue({ timeout: 800 }).catch(() => "?") === "") v.verloren.push(x.name);
              const imBild = alle.some((t) => t.unten > 0 && t.oben < nach.hoehe);
              if (!imBild && !nach.fokusImFehler) v.ungesehen = { meldung: n.texte[0]?.text || "", richtung: alle[0].unten <= 0 ? "oberhalb" : "unterhalb" };
              v.fehlerGezeigt = true;
            }
          }
        }
      }
      aus.formulare.push(v);
    } finally { aus.blockiert += waechter.blockiert; await (schliessen ? schliessen() : page.context().close()).catch(() => {}); }
  }
  return aus;
}
