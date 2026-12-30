// LeifUI Raum & Knöpfe – Messung und Zeichnen im Browser. Beide Funktionen sind in sich geschlossen (kein Import,
// keine äußeren Namen), damit page.evaluate() denselben Quelltext nutzt. Bewertet wird in raum-regeln.mjs.

/**
 * Läuft im Browser. Liefert einen flachen Baum sichtbarer Elemente: Knöpfe, Felder, Texte, Bilder und die
 * Blöcke, die sie gruppieren. Koordinaten in CSS-Pixeln der Seite.
 */
export function raumMessen() {
  const vw = document.documentElement.clientWidth || innerWidth, vh = innerHeight;
  const r1 = (v) => Math.round(v * 10) / 10;
  const px = (v) => parseFloat(v) || 0;
  const stile = new Map();
  const stil = (e) => { let s = stile.get(e); if (!s) { s = getComputedStyle(e); stile.set(e, s); } return s; };
  const kasten = (r) => ({ x: r1(r.left + scrollX), y: r1(r.top + scrollY), w: r1(r.width), h: r1(r.height) });
  /** Nur was zu sehen ist: Rollbereiche, Karussells und eingeklappte Teile schneiden ihren Inhalt ab. */
  const schnitt = (ab, r) => {
    let links = r.left, oben = r.top, rechts = r.left + r.width, unten = r.top + r.height;
    for (let k = ab; k && k !== document.body && k !== document.documentElement; k = k.parentElement) {
      const s = stil(k);
      if (s.overflowX === "visible" && s.overflowY === "visible") continue;
      const q = k.getBoundingClientRect();
      if (s.overflowX !== "visible") { links = Math.max(links, q.left); rechts = Math.min(rechts, q.right); }
      if (s.overflowY !== "visible") { oben = Math.max(oben, q.top); unten = Math.min(unten, q.bottom); }
    }
    return rechts - links >= 1 && unten - oben >= 1 ? { left: links, top: oben, width: rechts - links, height: unten - oben } : null;
  };
  const durchsichtig = (c) => !c || c === "transparent" || /^(rgb|hsl)a\([^)]*,\s*0\)$|\/\s*0%?\)$/.test(c);
  const sichtbar = (e) => {
    if (e.id?.startsWith("__leifui_") || e.checkVisibility?.() === false) return false;
    const r = e.getBoundingClientRect(), s = stil(e);
    if (s.visibility === "hidden" || Number(s.opacity) < 0.05) return false;
    if (r.width < 2 || r.height < 2 || r.right <= 0 || r.left >= vw || r.bottom + scrollY <= 0) return false;
    return !e.closest("[hidden],dialog:not([open]),[inert]");
  };
  const eindeutig = (s) => { try { return document.querySelectorAll(s).length === 1; } catch { return false; } };
  const selektor = (e) => {
    if (e === document.body) return "body";
    if (e.id && /^[a-z][\w-]*$/i.test(e.id) && eindeutig(`#${e.id}`)) return `#${e.id}`;
    const teile = [];
    for (let k = e; k && k.nodeType === 1 && k !== document.documentElement; k = k.parentElement) {
      if (k !== e && k.id && /^[a-z][\w-]*$/i.test(k.id)) { teile.unshift(`#${k.id}`); break; }
      let t = CSS.escape(k.tagName.toLowerCase()) + [...k.classList].filter((c) => /^[a-z_][\w-]*$/i.test(c)).slice(0, 2).map((c) => `.${c}`).join("");
      const gleich = k.parentElement ? [...k.parentElement.children].filter((x) => x.tagName === k.tagName) : [];
      if (gleich.length > 1) t += `:nth-of-type(${gleich.indexOf(k) + 1})`;
      teile.unshift(t);
      if (eindeutig(teile.join(" > "))) break;
    }
    return teile.join(" > ");
  };
  const rgb = (c) => { const m = String(c).startsWith("rgb") && String(c).match(/[\d.]+/g); return m ? { r: +m[0], g: +m[1], b: +m[2], a: m[3] === undefined ? 1 : +m[3] } : null; };
  const leucht = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const grundfarbe = (e) => { for (let k = e; k; k = k.parentElement) { const c = rgb(stil(k).backgroundColor); if (c && c.a > 0.5) return c; } return { r: 255, g: 255, b: 255 }; };
  /** Gefüllt und deutlich vom Umfeld abgesetzt: so sieht eine Hauptaktion aus. */
  const gefuellt = (e) => {
    const c = rgb(stil(e).backgroundColor);
    if (!c || c.a < 0.6) return false;
    const a = leucht(c) + 0.05, b = leucht(grundfarbe(e.parentElement || document.body)) + 0.05;
    return Math.max(a, b) / Math.min(a, b) >= 1.8;
  };
  const trennt = (e) => {
    if (e.tagName === "HR") return true;
    const s = stil(e);
    return ["Top", "Bottom", "Left", "Right"].some((k) => px(s[`border${k}Width`]) > 0 && s[`border${k}Style`] !== "none" && !durchsichtig(s[`border${k}Color`]));
  };
  const flaeche = (e) => {
    const s = stil(e);
    if ((s.boxShadow && s.boxShadow !== "none") || (s.backgroundImage && s.backgroundImage !== "none")) return true;
    if (durchsichtig(s.backgroundColor) || e === document.body) return false;
    const unten = grundfarbe(e.parentElement || document.body), c = rgb(s.backgroundColor);
    return !c || Math.abs(c.r - unten.r) + Math.abs(c.g - unten.g) + Math.abs(c.b - unten.b) > 6;
  };
  const festHaengt = (e) => { for (let k = e; k && k !== document.body; k = k.parentElement) { const q = stil(k).position; if (q === "fixed" || q === "sticky") return true; } return false; };

  const STEUER = "button,input,select,textarea,summary,a[href],[role=button],[role=checkbox],[role=switch],[role=radio],[role=tab],[role=menuitem]";
  const GEFAHR = /(lösch|entfern|verwerf|zurücksetz|kündig|deaktivier|widerruf|delete|remove|discard|destroy|reset|revoke)/i;
  const knoten = [], stelle = new Map(), formulare = [...document.forms];
  const neu = (e, p, art, box, mehr = {}) => {
    const k = { p, art, box, sel: selektor(e), ...mehr };
    if (festHaengt(e)) k.fest = true;
    knoten.push(k);
    return knoten.length - 1;
  };
  const textKasten = (wurzel) => {
    const b = document.createRange(); b.selectNodeContents(wurzel);
    const r = [...b.getClientRects()].filter((x) => x.width > 0.5 && x.height > 1 && x.right > 0 && x.left < vw);
    if (!r.length) return null;
    const links = Math.min(...r.map((x) => x.left)), oben = Math.min(...r.map((x) => x.top));
    const c = schnitt(wurzel.nodeType === 1 ? wurzel : wurzel.parentElement, { left: links, top: oben, width: Math.max(...r.map((x) => x.right)) - links, height: Math.max(...r.map((x) => x.bottom)) - oben });
    return c && kasten(c);
  };
  /** Kachel statt Knopf: Bild oder Video darin, oder drei und mehr Textzeilen. */
  const istKarte = (e) => {
    if (e.querySelector("img,video,picture")) return true;
    const b = document.createRange(); b.selectNodeContents(e);
    return new Set([...b.getClientRects()].filter((x) => x.width > 0.5 && x.height > 4 && x.height < 64).map((x) => Math.round(x.top / 8))).size >= 3;
  };
  const kurz = (t) => String(t || "").replace(/\s+/g, " ").trim().slice(0, 60);
  /** Link im Satz (WCAG-Ausnahme): Im selben Absatz steht Text, der selbst kein Ziel ist. Menüzeilen haben keinen. */
  const inFliesstext = (a) => {
    if (stil(a).display !== "inline") return false;
    let b = a.parentElement;
    while (b && stil(b).display === "inline") b = b.parentElement;
    const lang = (e) => e.textContent.replace(/\s+/g, "").length;
    return Boolean(b) && lang(b) - [...b.querySelectorAll("a[href],button")].reduce((s, x) => s + lang(x), 0) >= 3;
  };

  function steuer(e, p) {
    const typ = (e.getAttribute("type") || "").toLowerCase();
    if (e.tagName === "INPUT" && typ === "hidden") return;
    const feld = e.tagName === "TEXTAREA" || e.tagName === "SELECT" || (e.tagName === "INPUT" && !["button", "submit", "reset", "image"].includes(typ));
    let r = e.getBoundingClientRect();
    // Häkchen und Auswahlpunkt: Die Beschriftung darum ist mit antippbar.
    const huelle = ["checkbox", "radio"].includes(typ) ? e.closest("label") || e.labels?.[0] : null;
    if (huelle) {
      const l = huelle.getBoundingClientRect(), links = Math.min(l.left, r.left), oben = Math.min(l.top, r.top);
      if (l.left <= r.right + 16 && r.left <= l.right + 16) r = { left: links, top: oben, width: Math.max(l.right, r.right) - links, height: Math.max(l.bottom, r.bottom) - oben };
    }
    const gesehen = schnitt(e.parentElement, r);
    if (!gesehen) return;
    r = gesehen;
    const name = kurz(e.getAttribute("aria-label") || (feld ? e.labels?.[0]?.textContent || e.getAttribute("placeholder") || e.name : e.textContent || e.value) || e.title);
    const form = e.form || e.closest("form");
    stelle.set(e, neu(e, p, feld ? "feld" : "knopf", kasten(r), {
      name,
      ...(form ? { form: formulare.indexOf(form) } : {}),
      ...(!feld && form && (typ === "submit" || (e.tagName === "BUTTON" && !typ)) ? { absenden: true } : {}),
      // Links führen nur woandershin, und „Passwort zurücksetzen“ zerstört nichts.
      ...(!feld && e.tagName !== "A" && !/pass-?wort|password|kennwort/i.test(name) && (GEFAHR.test(name) || /(^|[-_ ])(danger|destructive|delete)([-_ ]|$)/i.test(e.className?.baseVal ?? e.className)) ? { gefahr: true } : {}),
      ...(!feld && gefuellt(e) ? { haupt: true } : {}),
      ...(!feld && istKarte(e) ? { karte: true } : {}),
    }));
  }

  function lauf(e, p) {
    if (knoten.length >= 4000 || ["SCRIPT", "STYLE", "TEMPLATE", "NOSCRIPT", "OPTION"].includes(e.tagName)) return;
    const s = stil(e);
    if (s.display === "contents") { for (const c of e.children) lauf(c, p); return; }
    if (!sichtbar(e)) return;
    // Nur für Screenreader: aus dem Bild geschnitten.
    const voll = e.getBoundingClientRect();
    if ((voll.width <= 2 || voll.height <= 2) && s.overflow === "hidden") return;
    const r = schnitt(e.parentElement, voll);
    if (!r) return;
    if (e.matches(STEUER)) {
      if (e.tagName === "A" && inFliesstext(e)) return;
      steuer(e, p); return;
    }
    if (e.matches("img,svg,video,canvas,iframe,picture,object") || (!e.children.length && !e.textContent.trim() && s.backgroundImage?.includes("url("))) { stelle.set(e, neu(e, p, "bild", kasten(r))); return; }
    if (e.tagName === "HR") { neu(e, p, "trenner", kasten(r), { trenn: true }); return; }
    const eigenerText = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const nurText = eigenerText && !e.querySelector("button,input,select,textarea,img,svg,video,[role=button]") && [...e.children].every((c) => stil(c).display.startsWith("inline"));
    if (nurText) {
      const box = textKasten(e);
      if (!box) return;
      const fuer = e.tagName === "LABEL" ? e.control : null;
      stelle.set(e, neu(e, p, fuer ? "beschriftung" : "text", flaeche(e) ? kasten(r) : box, { name: kurz(e.textContent), ...(fuer ? { _fuer: fuer } : {}), ...(e.matches("h1,h2,h3,h4,h5,h6,legend,[role=heading]") ? { kopf: true } : {}), ...(trennt(e) ? { trenn: true } : {}) }));
      return;
    }
    const i = neu(e, p, "block", kasten(r), { ...(e !== document.body && flaeche(e) ? { flaeche: true } : {}), ...(e !== document.body && trennt(e) ? { trenn: true } : {}) });
    for (const c of e.childNodes) {
      if (c.nodeType === 1) lauf(c, i);
      else if (c.nodeType === 3 && c.textContent.trim()) { const box = textKasten(c); if (box) knoten.push({ p: i, art: "text", box, sel: selektor(e), name: kurz(c.textContent), ...(festHaengt(e) ? { fest: true } : {}) }); }
    }
    // Block ohne Inhalt zählt nicht, außer er ist selbst zu sehen (Farbfläche, Diagrammplatz).
    if (knoten.length === i + 1 && e !== document.body) {
      knoten.pop();
      if (flaeche(e) && r.width >= 24 && r.height >= 24) stelle.set(e, neu(e, p, "bild", kasten(r)));
    } else stelle.set(e, i);
  }
  lauf(document.body, -1);
  for (const k of knoten) if (k._fuer) { const z = stelle.get(k._fuer); if (z != null) k.fuer = z; delete k._fuer; }
  return { vw, vh, hoehe: document.documentElement.scrollHeight, knoten };
}

/** Läuft im Browser: markiert Befunde (nummeriert) und erlaubte Leerflächen. Ohne Angaben wird nur aufgeräumt. */
export function raumZeichnen({ befunde = [], erlaubt = [] } = {}) {
  document.getElementById("__leifui_raum")?.remove();
  if (!befunde.length && !erlaubt.length) return 0;
  const lage = document.createElement("div");
  lage.id = "__leifui_raum";
  lage.style.cssText = "position:absolute;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none;font:700 12px/16px system-ui";
  const rahmen = (b, farbe, grund, nr) => {
    const d = document.createElement("div");
    d.style.cssText = `position:absolute;left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px;outline:2px solid ${farbe};background:${grund}`;
    if (nr) { const s = document.createElement("span"); s.textContent = nr; s.style.cssText = `position:absolute;left:0;top:0;background:${farbe};color:#fff;padding:0 5px;border-radius:0 0 6px 0`; d.append(s); }
    lage.append(d);
  };
  for (const b of erlaubt) rahmen(b, "#1a7f37", "rgba(26,127,55,.08)");
  befunde.forEach((b, i) => rahmen(b.box, "#c4113c", b.art === "leerraum-loch" ? "rgba(196,17,60,.14)" : "transparent", String(i + 1)));
  document.documentElement.append(lage);
  return befunde.length;
}
