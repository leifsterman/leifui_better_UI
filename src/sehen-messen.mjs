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
    const eigen = (x) => `${x.tagName.toLowerCase()}${[...x.classList].slice(0, 2).map((c) => `.${CSS.escape(c)}`).join("")}`;
    const teil = (x) => { const t = eigen(x), p = x.parentElement; return p && [...p.children].filter((k) => k.matches(t)).length > 1 ? `${t}:nth-of-type(${[...p.children].filter((k) => k.tagName === x.tagName).indexOf(x) + 1})` : t; };
    let s = eigen(e);
    if (document.querySelectorAll(s).length === 1) return s;
    s = teil(e);
    for (let p = e.parentElement; p && p !== document.body && document.querySelectorAll(s).length > 1; p = p.parentElement) s = `${p.id ? `#${CSS.escape(p.id)}` : teil(p)} > ${s}`;
    return document.querySelectorAll(s).length === 1 ? s : `body > ${s}`;
  };
  // Ragt das Element noch über den Rand? Eigene Scrollbereiche und feste Leisten zählen nicht.
  const ragt = (x) => {
    if (x.ownerSVGElement && x.tagName !== "svg") return false;
    const kasten = rechts(x), s = getComputedStyle(x), text = s.overflowX === "visible" ? textRechts(x) : 0;
    if (kasten <= vw + 1 && text <= vw + 1) return false;
    return x.getBoundingClientRect().width >= 1 && s.visibility !== "hidden" && s.position !== "fixed" && !gefangen(x);
  };
  const passtGanz = (e) => ![e, ...e.querySelectorAll("*")].some(ragt);
  const tiefe = (x) => { let n = 0; while ((x = x.parentElement)) n++; return n; };
  const mindestbreite = (x) => { const w = getComputedStyle(x).minWidth; return w.endsWith("px") ? parseFloat(w) : 0; };
  const medium = (x) => /^(IMG|VIDEO|CANVAS|IFRAME|svg)$/.test(x.tagName);
  // Was einen Kasten breit macht: Mindestbreite, Tabelle, Code, Medien, Reihen oder Text ohne Umbruch.
  const eng = (x) => {
    const s = getComputedStyle(x);
    return mindestbreite(x) > 80 || (ragt(x) && (/^(TABLE|PRE)$/.test(x.tagName) || medium(x) || /nowrap|^pre$/.test(s.whiteSpace) || (s.display.includes("flex") && s.flexWrap === "nowrap")));
  };
  const taeter = [];
  for (const e of [...document.querySelectorAll("body, body *")].slice(0, 5000)) {
    if (/^(SCRIPT|STYLE|BR|OPTION)$/.test(e.tagName) || !ragt(e)) continue;
    const s = getComputedStyle(e), text = s.overflowX === "visible" ? textRechts(e) : 0, kasten = rechts(e);
    const ausText = text > vw + 1 && text > kasten + 1;
    const ausKasten = kasten > vw + 1 && (!e.parentElement || e === document.body || rechts(e.parentElement) < kasten - 1);
    if (ausText || ausKasten) taeter.push({ e, text: ausText, ueber: Math.round((ausText ? text : kasten) - vw) });
  }
  // Zuerst die Ursachen (am tiefsten liegend), dann der Kasten selbst.
  for (const t of taeter) t.ursachen = [...new Set([...[t.e, ...t.e.querySelectorAll("*")].slice(0, 1500).filter(eng).sort((a, b) => tiefe(b) - tiefe(a)).slice(0, 6), t.e])];
  const versuche = (x, t) => {
    const s = getComputedStyle(x), eltern = x.parentElement && getComputedStyle(x.parentElement);
    if (t.text && x === t.e) return [...(/nowrap|pre$/.test(s.whiteSpace) ? ["white-space: normal"] : []), "overflow-wrap: anywhere", "white-space: normal; overflow-wrap: anywhere"];
    const p = [];
    if (medium(x)) p.push("max-width: 100%; height: auto");
    if (mindestbreite(x) > 0 || /^(INPUT|SELECT|TEXTAREA|BUTTON|FIELDSET)$/.test(x.tagName)) p.push("min-width: 0", "min-width: 0; max-width: 100%", "min-width: 0; width: 100%");
    if (/^(TABLE|PRE)$/.test(x.tagName)) p.push("display: block; max-width: 100%; overflow-x: auto");
    if (s.display.includes("flex") && s.flexWrap === "nowrap") p.push("flex-wrap: wrap");
    if (/nowrap|pre$/.test(s.whiteSpace)) p.push("white-space: normal");
    if (eltern?.display.includes("flex") && eltern.flexWrap === "nowrap") p.push("min-width: 0");
    p.push("max-width: 100%", "box-sizing: border-box; max-width: 100%", "min-width: 0; max-width: 100%", "overflow-wrap: anywhere; max-width: 100%", "margin-left: 0; margin-right: 0; max-width: 100%");
    return [...new Set(p)];
  };
  const grundVon = (x, t) => {
    const s = getComputedStyle(x), m = mindestbreite(x);
    if (t.text && x === t.e) return "Text bricht nicht um";
    if (m > 80) return `min-width: ${Math.round(m)}px`;
    if (medium(x)) return "Bild ohne Höchstbreite";
    if (/^(TABLE|PRE)$/.test(x.tagName)) return "Tabelle oder Code";
    if (/nowrap|pre$/.test(s.whiteSpace)) return "Inhalt ohne Umbruch";
    if (s.display.includes("flex") && s.flexWrap === "nowrap") return "Reihe ohne Umbruch";
    return "zu breit für den Bildschirm";
  };
  const setze = (x, regel) => { for (const d of regel.split(";")) { const [k, v] = d.split(":").map((y) => y.trim()); x.style.setProperty(k, v, "important"); } };
  const zurueck = (x, alt) => (alt === null ? x.removeAttribute("style") : x.setAttribute("style", alt));
  const aus = [], angewandt = [];
  const eintrag = (t, x, nach, grund) => {
    const r = x.getBoundingClientRect();
    aus.push({ selektor: selektor(x), ueberPx: t.ueber, nach, geprueft: nach !== null, grund,
      text: einzeilig(x.innerText).slice(0, 50), box: { x: Math.round(r.left + scrollX), y: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height) } });
  };
  // Behebt eine Ursache und lässt sie angewendet, damit Folgen danach von selbst passen.
  const beheben = (t) => {
    for (const x of t.ursachen) {
      const alt = x.getAttribute("style");
      for (const p of versuche(x, t)) {
        setze(x, p);
        const passt = passtGanz(t.e);
        zurueck(x, alt);
        if (!passt) continue;
        eintrag(t, x, p, grundVon(x, t));
        setze(x, p); angewandt.push({ x, alt });
        return true;
      }
    }
    // Eine Ursache allein reicht oft nicht: ihr Raster- oder Flex-Feld muss mit schrumpfen dürfen.
    for (const x of t.ursachen) {
      const felder = [];
      for (let k = x; k && k !== document.body && k !== t.e.parentElement; k = k.parentElement) if (k !== x && k.parentElement && /flex|grid/.test(getComputedStyle(k.parentElement).display)) felder.push(k);
      if (!felder.length) continue;
      const regel = /^(TABLE|PRE)$/.test(x.tagName) ? "display: block; min-width: 0; max-width: 100%; overflow-x: auto" : "min-width: 0; max-width: 100%";
      const alte = [x, ...felder].map((k) => ({ x: k, alt: k.getAttribute("style") }));
      const grund = grundVon(x, t);
      setze(x, regel);
      for (const k of felder) setze(k, "min-width: 0");
      if (!passtGanz(t.e)) { for (const a of [...alte].reverse()) zurueck(a.x, a.alt); continue; }
      eintrag(t, x, `${selektor(x)} { ${regel} } ${felder.map(selektor).join(", ")} { min-width: 0 }`, grund);
      angewandt.push(...alte);
      return true;
    }
    // Umbrechende Reihe: hilft nur am Elternteil, deshalb zuletzt.
    const eltern = t.e.parentElement;
    if (!eltern || !getComputedStyle(eltern).display.includes("flex") || getComputedStyle(eltern).flexWrap !== "nowrap") return false;
    const alt = eltern.getAttribute("style"), grund = grundVon(t.e, t);
    eltern.style.setProperty("flex-wrap", "wrap", "important");
    if (!passtGanz(t.e)) { zurueck(eltern, alt); return false; }
    eintrag(t, t.e, `${selektor(eltern)} { flex-wrap: wrap }`, grund);
    angewandt.push({ x: eltern, alt });
    return true;
  };
  const offen = [...taeter].sort((a, b) => b.ursachen.length - a.ursachen.length || b.ueber - a.ueber);
  // Erst alles Belegbare, so lange es Fortschritt gibt; erst danach das, wofür keine Korrektur hilft.
  for (let fortschritt = true; fortschritt && aus.length < 6;) {
    fortschritt = false;
    for (const t of offen) if (aus.length < 6 && !t.erledigt && !passtGanz(t.e) && beheben(t)) t.erledigt = fortschritt = true;
  }
  for (const t of offen) {
    if (aus.length >= 6) break;
    if (t.erledigt || passtGanz(t.e)) continue;
    const x = t.ursachen.find((u) => mindestbreite(u) >= vw / 2 || /^(TABLE|PRE)$/.test(u.tagName)) ?? t.e;
    eintrag(t, x, null, grundVon(x, t));
  }
  for (const a of angewandt.reverse()) zurueck(a.x, a.alt);
  return aus;
}
