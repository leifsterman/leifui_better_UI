// LeifUI Kontrast – Messung im Browser (läuft per page.evaluate, daher ohne Importe). Liest nur, ändert nichts.
export function kontrastMessen(hauptSelektor = null) {
  const vw = innerWidth, vh = innerHeight, flaeche = document.createElement("canvas").getContext("2d", { willReadFrequently: true }), merker = new Map();
  flaeche.canvas.width = flaeche.canvas.height = 1;
  /** Beliebige CSS-Farbe (auch oklch, color-mix) → [r, g, b, Deckkraft 0–1]. */
  const farbe = (css) => {
    if (merker.has(css)) return merker.get(css);
    flaeche.clearRect(0, 0, 1, 1); flaeche.fillStyle = "rgba(0,0,0,0)"; flaeche.fillStyle = css; flaeche.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = flaeche.getImageData(0, 0, 1, 1).data, w = [r, g, b, a / 255];
    merker.set(css, w); return w;
  };
  const grund = (e) => { for (let n = e; n; n = n.parentElement) { const f = farbe(getComputedStyle(n).backgroundColor); if (f[3] > 0.5) return f.slice(0, 3); } return [255, 255, 255]; };
  const dauerhaft = (e) => e.getAnimations({ subtree: false }).some((a) => a.playState === "running" && a.effect?.getTiming().iterations === Infinity);
  // Pulsierende Elemente zählen voll, sonst hinge das Ergebnis vom Messmoment ab.
  const deckkraft = (e) => { let o = 1; for (let n = e; n; n = n.parentElement) { const x = Number(getComputedStyle(n).opacity); if (x < 1 && !dauerhaft(n)) o *= x; } return o; };
  const sel = (e) => {
    if (e.id) return `#${CSS.escape(e.id)}`;
    const k = [...e.classList].slice(0, 2).map((c) => `.${CSS.escape(c)}`).join(""), s = e.tagName.toLowerCase() + k;
    return e.parentElement?.id ? `#${CSS.escape(e.parentElement.id)} > ${s}` : s;
  };
  let ziel = null;
  if (hauptSelektor) { try { ziel = document.querySelector(hauptSelektor); } catch { return { fehler: "Ungültiger Selektor bei --haupt." }; } if (!ziel) return { fehler: "--haupt trifft kein Element." }; }
  const BEDIEN = "a[href], button, [role=button], [role=tab], input:not([type=hidden]), select, textarea, summary", BILD = "img, video, canvas, picture, svg";
  const kandidaten = [];
  for (const e of document.body.querySelectorAll("*")) {
    if (kandidaten.length >= 300) break;
    if (/^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT|BR)$/.test(e.tagName)) continue;
    // Teile einer Bedienfläche oder eines SVG zählen mit ihrem Ganzen.
    if (e !== ziel && (e.parentElement?.closest(BEDIEN) || e.parentElement?.closest("svg, picture"))) continue;
    const r = e.getBoundingClientRect();
    if (r.width < 4 || r.height < 4 || r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) continue;
    const s = getComputedStyle(e);
    if (s.visibility !== "visible" || s.display === "none") continue;
    const interaktiv = e.matches(BEDIEN), bild = !interaktiv && e.matches(BILD) && Math.min(r.width, r.height) >= 24;
    const eigen = farbe(s.backgroundColor), umgebung = grund(e.parentElement), verlauf = s.backgroundImage !== "none";
    const gefuellt = verlauf || (eigen[3] > 0.5 && Math.hypot(...[0, 1, 2].map((i) => eigen[i] - umgebung[i])) > 12);
    const text = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const grossflaeche = r.width * r.height > vw * vh * 0.35;
    if (e !== ziel && !interaktiv && !bild && !text && (!gefuellt || grossflaeche)) continue;
    const deck = deckkraft(e); if (deck < 0.05) continue;
    const mitte = document.elementFromPoint(Math.min(vw - 1, Math.max(0, r.left + r.width / 2)), Math.min(vh - 1, Math.max(0, r.top + r.height / 2)));
    if (mitte && !e.contains(mitte) && !mitte.contains(e)) continue; // verdeckt, z. B. hinter einem Dialog
    // Verlauf: erste Farbe als Näherung.
    const v = verlauf && /(?:rgba?|oklch|oklab|hsla?|color)\([^()]*\)/.exec(s.backgroundImage)?.[0], m = /^matrix\(([^)]+)\)/.exec(s.transform)?.[1].split(",").map(Number);
    const rahmen = ["Top", "Right", "Bottom", "Left"].some((k) => parseFloat(s[`border${k}Width`]) > 0 && s[`border${k}Style`] !== "none" && farbe(s[`border${k}Color`])[3] > 0.1);
    kandidaten.push({ e, r, d: {
      selektor: sel(e), text: (e.getAttribute("aria-label") || e.innerText || e.getAttribute("alt") || "").replace(/\s+/g, " ").trim().slice(0, 40),
      box: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
      interaktiv, bild, gefuellt, haupt: e === ziel, ueberschrift: e.matches("h1, h2, h3, [role=heading]"), navigation: Boolean(e.closest("nav, [role=navigation], [role=tablist]")), feld: e.matches("input:not([type=submit]):not([type=button]), select, textarea"),
      farbe: (gefuellt ? (v ? farbe(v) : eigen[3] > 0.5 ? eigen : farbe(s.color)) : farbe(s.color)).slice(0, 3), umgebung,
      schrift: text || (interaktiv && e.innerText?.trim()) ? Math.round(parseFloat(s.fontSize) * 10) / 10 : 0, staerke: Number(s.fontWeight) || 400,
      deckkraft: deck, drehung: m ? Math.round((Math.atan2(m[1], m[0]) * 1800) / Math.PI) / 10 : 0,
      details: [verlauf, s.boxShadow !== "none", rahmen, s.textShadow !== "none"].filter(Boolean).length,
      bewegt: dauerhaft(e),
    } });
  }
  const abstand = (a, b) => Math.hypot(Math.max(0, a.left - b.right, b.left - a.right), Math.max(0, a.top - b.bottom, b.top - a.bottom));
  for (const k of kandidaten) {
    const andere = kandidaten.filter((o) => o !== k && !o.e.contains(k.e) && !k.e.contains(o.e));
    k.d.freiraum = andere.length ? Math.round(Math.min(...andere.map((o) => abstand(k.r, o.r)))) : 64;
    if (ziel) k.d.verwandt = k.e !== ziel && (k.e.contains(ziel) || ziel.contains(k.e));
  }
  return { elemente: kandidaten.map((k) => k.d) };
}

/** Nummerierte Rahmen über die auffälligsten Elemente legen (nur für das Bild; die Seite wird danach geschlossen). */
export function rangZeichnen(rang) {
  const ebene = document.createElement("div");
  ebene.style.cssText = "all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none";
  for (const { nr, box, haupt } of rang) {
    const d = document.createElement("div"), farbe = haupt ? "#0a7d33" : "#c2185b", oben = box.y < 20;
    d.style.cssText = `position:absolute;box-sizing:border-box;left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px;border:2px solid ${farbe}`;
    const n = document.createElement("span");
    n.textContent = String(nr);
    n.style.cssText = `position:absolute;left:-2px;${oben ? "top:0" : "top:-18px"};padding:0 5px;font:700 12px/18px system-ui;color:#fff;background:${farbe}`;
    d.append(n); ebene.append(d);
  }
  document.documentElement.append(ebene);
}
