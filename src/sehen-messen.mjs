// LeifUI Sehen – Messfunktionen für page.evaluate (in sich geschlossen).

/** Kleine farbige Flächen ohne Text (Statuspunkte, Balken), dazu der Text der Zeile, in der sie stehen. */
export function farbmarkenMessen() {
  const einzeilig = (t) => String(t || "").replace(/\s+/g, " ").trim();
  // rgb() direkt; oklch(), oklab(), color() und Co. rechnet der Browser über einen Bildpunkt um.
  const modern = new Map(); let punkt = null;
  const farbe = (c) => {
    c = String(c);
    if (c.startsWith("rgb")) { const m = c.match(/[\d.]+/g); return m && m.length >= 3 ? { r: +m[0], g: +m[1], b: +m[2], a: m[3] === undefined ? 1 : +m[3] } : null; }
    if (!/^[a-z-]+\(/.test(c)) return null;
    if (!modern.has(c)) {
      if (!punkt) { const l = document.createElement("canvas"); l.width = l.height = 1; punkt = l.getContext("2d", { willReadFrequently: true }); }
      punkt.clearRect(0, 0, 1, 1); punkt.fillStyle = "rgba(0,0,0,0)"; punkt.fillStyle = c; punkt.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = punkt.getImageData(0, 0, 1, 1).data; modern.set(c, { r, g, b, a: a / 255 });
    }
    return modern.get(c);
  };
  const aus = [];
  for (const e of document.querySelectorAll("body *")) {
    if (aus.length >= 200) break;
    const r = e.getBoundingClientRect();
    if (r.width < 4 || r.height < 4 || r.width > 48 || r.height > 48 || e.childElementCount || einzeilig(e.textContent) || e.matches("input,select,textarea,img,svg,svg *,canvas,button,a,[aria-label],[title]")) continue;
    const s = getComputedStyle(e), f = farbe(s.backgroundColor), m = f && [f.r, f.g, f.b, f.a];
    if (!m || (m[3] ?? 1) < 0.6 || s.visibility === "hidden" || Number(s.opacity) < 0.3 || s.backgroundImage !== "none" || e.closest("[hidden],[aria-hidden=true] [aria-hidden=true],dialog:not([open])")) continue;
    if (Math.max(...m.slice(0, 3)) - Math.min(...m.slice(0, 3)) < 40) continue; // grau trägt keine Farbbedeutung
    // Eigener Text daneben: bis zur nächsten Zeile oder Karte nach oben.
    let zeile = e.parentElement;
    for (let i = 0; i < 2 && zeile && !einzeilig(zeile.innerText) && !zeile.matches("li,tr,body"); i++) zeile = zeile.parentElement;
    aus.push({
      gruppe: `${e.tagName}.${e.classList[0] || ""}|${Math.round(r.width / 4)}x${Math.round(r.height / 4)}`, farbe: `#${m.slice(0, 3).map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`,
      text: einzeilig(zeile?.innerText).slice(0, 80), selektor: e.id ? `#${CSS.escape(e.id)}` : `${e.tagName.toLowerCase()}${e.classList[0] ? `.${CSS.escape(e.classList[0])}` : ""}`,
      box: { x: Math.round(r.left + scrollX), y: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height) },
    });
  }
  return aus;
}

/**
 * Elemente, die die Seite breiter machen als den Bildschirm. Je Element werden passende Korrekturen kurz ausprobiert;
 * genannt wird die erste, nach der es hineinpasst. Danach ist die Seite wieder wie vorher.
 */
export function ueberlaufMessen() {
  const vw = document.documentElement.clientWidth, einzeilig = (t) => String(t || "").replace(/\s+/g, " ").trim();
  if (document.documentElement.scrollWidth <= vw + 1) return [];
  const rechts = (e) => e.getBoundingClientRect().right + scrollX;
  // Wer in einem eigenen Scrollbereich liegt oder abgeschnitten wird, verbreitert die Seite nicht.
  const gefangen = (e) => { for (let p = e.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o !== "visible" && rechts(p) <= vw + 1) return true; } return false; };
  const textRechts = (e) => { let max = 0; for (const n of e.childNodes) if (n.nodeType === 3 && n.nodeValue.trim()) { const b = document.createRange(); b.selectNodeContents(n); max = Math.max(max, b.getBoundingClientRect().right + scrollX); } return max; };
  const selektor = (e) => {
    if (e.id) return `#${CSS.escape(e.id)}`;
    const s = `${e.tagName.toLowerCase()}${[...e.classList].slice(0, 2).map((c) => `.${CSS.escape(c)}`).join("")}`;
    const alle = document.querySelectorAll(s);
    return alle.length === 1 || !e.parentElement || e.parentElement === document.body ? s : `${e.parentElement.id ? `#${CSS.escape(e.parentElement.id)}` : `${e.parentElement.tagName.toLowerCase()}${e.parentElement.classList[0] ? `.${CSS.escape(e.parentElement.classList[0])}` : ""}`} > ${s}`;
  };
  const taeter = [];
  for (const e of document.querySelectorAll("body, body *")) {
    if (/^(SCRIPT|STYLE|BR|OPTION)$/.test(e.tagName) || (e.ownerSVGElement && e.tagName !== "svg")) continue;
    const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    if (r.width < 1 || s.visibility === "hidden" || s.position === "fixed" || gefangen(e)) continue;
    const kasten = rechts(e), text = s.overflowX === "visible" ? textRechts(e) : 0;
    const ausText = text > vw + 1 && text > kasten + 1;
    const ausKasten = kasten > vw + 1 && (!e.parentElement || e === document.body || rechts(e.parentElement) < kasten - 1);
    if (ausText || ausKasten) taeter.push({ e, text: ausText, ueber: Math.round((ausText ? text : kasten) - vw) });
  }
  const passt = (t) => (t.text ? textRechts(t.e) : rechts(t.e)) <= vw + 1;
  const aus = [];
  for (const t of taeter.sort((a, b) => b.ueber - a.ueber).slice(0, 6)) {
    const { e } = t, s = getComputedStyle(e), eltern = e.parentElement && getComputedStyle(e.parentElement), proben = [];
    const medium = /^(IMG|VIDEO|CANVAS|IFRAME|svg)$/.test(e.tagName);
    if (t.text) { if (/nowrap|pre$/.test(s.whiteSpace)) proben.push("white-space: normal"); proben.push("overflow-wrap: anywhere", "white-space: normal; overflow-wrap: anywhere"); }
    else {
      if (medium) proben.push("max-width: 100%; height: auto");
      if (/^(TABLE|PRE)$/.test(e.tagName)) proben.push("display: block; max-width: 100%; overflow-x: auto");
      if (eltern?.display.includes("flex") && eltern.flexWrap === "nowrap") proben.push("min-width: 0");
      proben.push("max-width: 100%", "box-sizing: border-box; max-width: 100%", "min-width: 0; max-width: 100%");
      if (/nowrap|pre$/.test(s.whiteSpace)) proben.push("white-space: normal");
      proben.push("overflow-wrap: anywhere; max-width: 100%", "margin-left: 0; margin-right: 0; max-width: 100%");
    }
    const vorher = e.getAttribute("style");
    let nach = null;
    for (const p of proben) {
      for (const d of p.split(";")) { const [k, v] = d.split(":").map((x) => x.trim()); e.style.setProperty(k, v, "important"); }
      const gut = passt(t);
      if (vorher === null) e.removeAttribute("style"); else e.setAttribute("style", vorher);
      if (gut) { nach = p; break; }
    }
    // Umbrechende Reihe: hilft nur am Elternteil, deshalb zuletzt.
    if (!nach && eltern?.display.includes("flex") && eltern.flexWrap === "nowrap") {
      const p = e.parentElement, alt = p.getAttribute("style");
      p.style.setProperty("flex-wrap", "wrap", "important");
      if (passt(t)) nach = `${selektor(p)} { flex-wrap: wrap }`;
      if (alt === null) p.removeAttribute("style"); else p.setAttribute("style", alt);
    }
    const r = e.getBoundingClientRect();
    aus.push({ selektor: selektor(e), ueberPx: t.ueber, nach, geprueft: Boolean(nach), grund: t.text ? "Text bricht nicht um" : medium ? "Bild ohne Höchstbreite" : /^(TABLE|PRE)$/.test(e.tagName) ? "Tabelle oder Code" : "feste Breite",
      text: einzeilig(e.innerText).slice(0, 50), box: { x: Math.round(r.left + scrollX), y: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height) } });
  }
  return aus;
}
