// LeifUI Ähnlichkeit – läuft in der Seite: sichtbare Bausteine mit Platz, Aussehen und Kennzeichen lesen. Ändert nichts.

/** @param {{ bereich?: string|null, hoechstens?: number }} o  bereich: nur innerhalb dieses Elements messen (z. B. ein Handyrahmen) */
export function bausteineMessen({ bereich = null, hoechstens = 90 } = {}) {
  const wurzel = bereich ? document.querySelector(bereich) : document.body;
  if (!wurzel) return { fehler: `Bereich „${bereich}“ nicht gefunden.` };
  const rahmen = bereich ? wurzel.getBoundingClientRect() : { left: 0, top: 0, width: innerWidth, height: innerHeight };
  const W = rahmen.width, H = rahmen.height, L = rahmen.left, T = rahmen.top;
  const leinwand = document.createElement("canvas"); leinwand.width = leinwand.height = 1; const stift = leinwand.getContext("2d", { willReadFrequently: true }), farben = new Map();
  const farbe = (c) => {
    if (!farben.has(c)) { const m = /^rgba?\(/.test(c) && c.match(/[\d.]+/g); if (m) farben.set(c, [+m[0], +m[1], +m[2], m[3] === undefined ? 1 : +m[3]]); else { stift.clearRect(0, 0, 1, 1); stift.fillStyle = "rgba(0,0,0,0)"; stift.fillStyle = c; stift.fillRect(0, 0, 1, 1); const d = stift.getImageData(0, 0, 1, 1).data; farben.set(c, [d[0], d[1], d[2], d[3] / 255]); } }
    return farben.get(c);
  };
  const kurz = (t) => String(t || "").replace(/\s+/g, " ").trim().slice(0, 60);
  const zahl = (t) => { let h = 5381; for (const z of t) h = ((h * 33) ^ z.codePointAt(0)) >>> 0; return h.toString(36); };
  // Erzeugte Klassen und Kennungen (css-1x2y3z, :r3:) wechseln je Bau und taugen nicht als Kennzeichen.
  const erzeugt = (k) => /\d{3,}|^:|^css-|__\w{5,}$|^sc-/.test(k);
  const zustand = /^(is-|has-)?(active|aktiv|an|selected|gewaehlt|open|offen|hover|focus|disabled|checked|current|show|visible|sichtbar)$/i;
  const bedien = "button, a[href], [role=button], [role=tab], [role=menuitem], [role=link], [role=switch], [role=checkbox], [role=radio], summary, input[type=button], input[type=submit], input[type=checkbox], input[type=radio]";
  const eingabe = "input:not([type=hidden]):not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]), textarea, select, [contenteditable=true]";
  const bildQuelle = (e) => { const b = e.tagName === "IMG" ? e : kurz(e.innerText) ? null : e.querySelector("img"); return b?.currentSrc ? zahl(b.currentSrc) : ""; };
  const aus = [];
  const sichtbareFlaeche = (e, r) => {
    let x0 = Math.max(r.left, L), y0 = Math.max(r.top, T), x1 = Math.min(r.right, L + W), y1 = Math.min(r.bottom, T + H);
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (/(auto|scroll|hidden|clip)/.test(s.overflowX + s.overflowY)) { const q = p.getBoundingClientRect(); x0 = Math.max(x0, q.left); y0 = Math.max(y0, q.top); x1 = Math.min(x1, q.right); y1 = Math.min(y1, q.bottom); } }
    return x1 > x0 && y1 > y0 ? { x0, y0, x1, y1, f: (x1 - x0) * (y1 - y0) } : null;
  };
  const verdeckt = (e, v, nurRand) => {
    const p = nurRand ? [[.02, .5], [.98, .5], [.5, .03], [.5, .97], [.5, .5]] : [[.5, .5], [.2, .5], [.8, .5], [.5, .2], [.5, .8]];
    let geprueft = 0;
    for (const [a, b] of p) { const x = v.x0 + (v.x1 - v.x0) * a, y = v.y0 + (v.y1 - v.y0) * b; if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue; geprueft++; const t = document.elementsFromPoint(x, y)[0]; if (t && (e === t || e.contains(t) || t.contains(e))) return false; }
    return geprueft > 0;
  };
  // Kurze Meldungen, die über der Seite schweben, gehören nicht zum Aufbau.
  const fluechtig = new Set([...wurzel.querySelectorAll("[role=status], [role=alert], [aria-live]:not([aria-live=off])")].filter((e) => { for (let p = e; p && p !== wurzel; p = p.parentElement) if (getComputedStyle(p).position === "fixed") return true; return false; }));
  for (const e of wurzel.querySelectorAll("*")) {
    if (fluechtig.size && [...fluechtig].some((f) => f.contains(e))) continue;
    if (e.closest("script, style, noscript, template") || (e.closest("svg") && e.tagName.toLowerCase() !== "svg")) continue;
    const r = e.getBoundingClientRect(); if (r.width < 3 || r.height < 3) continue;
    const s = getComputedStyle(e); if (s.visibility === "hidden" || !e.checkVisibility({ opacityProperty: true })) continue;
    const g = farbe(s.backgroundColor), rand = Math.max(parseFloat(s.borderTopWidth) || 0, parseFloat(s.borderBottomWidth) || 0), randFarbe = farbe(s.borderTopWidth !== "0px" ? s.borderTopColor : s.borderBottomColor);
    const gemalt = g[3] > 0.05 || s.backgroundImage !== "none" || (rand > 0 && randFarbe[3] > 0.05) || s.boxShadow !== "none";
    const imKnopf = e.parentElement?.closest(bedien), direkt = [...e.childNodes].some((k) => k.nodeType === 3 && k.textContent.trim());
    let rolle = null;
    if (e.matches(eingabe)) rolle = "eingabe";
    else if (e.matches(bedien)) rolle = "knopf";
    else if (imKnopf) continue;
    else if (/^H[1-4]$/.test(e.tagName) || e.getAttribute("role") === "heading") rolle = "titel";
    else if (e.closest("h1, h2, h3, h4, [role=heading]")) continue;
    else if (/^(IMG|PICTURE|VIDEO|CANVAS|SVG)$/i.test(e.tagName)) { if (Math.max(r.width, r.height) >= 16) rolle = "bild"; }
    else if (direkt) rolle = "text";
    else if (gemalt && r.width * r.height > W * H * 0.008 && r.width * r.height < W * H * 0.92) rolle = "flaeche";
    if (!rolle) continue;
    const v = sichtbareFlaeche(e, r); if (!v || v.f < r.width * r.height * 0.25 || v.f < 40) continue;
    if (s.pointerEvents !== "none" && verdeckt(e, v, rolle === "flaeche")) continue;
    // Texte: der Platz des Textes zählt, nicht die leere Breite des Blocks.
    let k = r;
    if ((rolle === "text" || rolle === "titel") && !gemalt) { const b = document.createRange(); b.selectNodeContents(e); const q = b.getBoundingClientRect(); if (q.width > 2 && q.height > 2) k = q; }
    const svg = e.tagName.toLowerCase() === "svg" ? e : e.querySelector(":scope svg"), bezeichnung = e.getAttribute("aria-label") || (rolle === "eingabe" ? e.getAttribute("placeholder") || e.labels?.[0]?.innerText : rolle === "bild" ? e.getAttribute("alt") : rolle === "flaeche" ? "" : e.innerText);
    const kennung = s.viewTransitionName && s.viewTransitionName !== "none" ? `vt:${s.viewTransitionName}` : e.dataset.testid ? `test:${e.dataset.testid}` : e.id && !erzeugt(e.id) ? `#${e.id}` : "";
    aus.push({ rolle, name: kurz(bezeichnung), schluessel: kennung, symbol: svg && !kurz(e.innerText) ? zahl(svg.innerHTML.replace(/\s+/g, " ")) : bildQuelle(e), tag: e.tagName.toLowerCase(), klassen: [...e.classList].filter((c) => !erzeugt(c) && !zustand.test(c)).slice(0, 6),
      x: +(k.left - L).toFixed(1), y: +(k.top - T).toFixed(1), b: +k.width.toFixed(1), h: +k.height.toFixed(1), sichtbar: Math.round(Math.min(v.f, k.width * k.height)),
      stil: { grund: g, farbe: farbe(s.color), radius: parseFloat(s.borderTopLeftRadius) * (s.borderTopLeftRadius.includes("%") ? r.height / 100 : 1) || 0, rand: randFarbe[3] > 0.05 ? rand : 0, schatten: s.boxShadow === "none" ? "" : zahl(s.boxShadow), schrift: parseFloat(s.fontSize) || 0, staerke: +s.fontWeight || 400, familie: s.fontFamily.split(",")[0].replace(/["']/g, "").trim() } });
  }
  // Zu viele Bausteine: die sichtbar größten und alle Bedienelemente behalten.
  const behalten = aus.length <= hoechstens ? aus : aus.map((e, i) => ({ e, i, w: e.sichtbar * (e.rolle === "knopf" || e.rolle === "eingabe" || e.rolle === "titel" ? 8 : 1) })).sort((a, b) => b.w - a.w).slice(0, hoechstens).sort((a, b) => a.i - b.i).map((x) => x.e);
  return { breite: Math.round(W), hoehe: Math.round(H), links: L, oben: T, elemente: behalten, ausgelassen: aus.length - behalten.length };
}

/** Läuft in einer leeren Seite: Bilder übereinanderlegen. → Anteil unveränderter Bildpunkte, Karte der Veränderung, Wert je Wechsel. */
export async function bilderVergleichen(bilder) {
  const geladen = await Promise.all(bilder.map((b) => new Promise((ok, nein) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => nein(new Error("Bild nicht lesbar")); i.src = b; })));
  const w = Math.min(...geladen.map((i) => i.naturalWidth)), h = Math.min(...geladen.map((i) => i.naturalHeight)), l = document.createElement("canvas"); l.width = w; l.height = h;
  const c = l.getContext("2d", { willReadFrequently: true }), daten = geladen.map((i) => { c.clearRect(0, 0, w, h); c.drawImage(i, 0, 0); return c.getImageData(0, 0, w, h).data; });
  const anders = (a, b, p) => Math.max(Math.abs(a[p] - b[p]), Math.abs(a[p + 1] - b[p + 1]), Math.abs(a[p + 2] - b[p + 2])) > 24;
  const karte = c.createImageData(w, h), n = daten.length; let gleich = 0;
  for (let p = 0; p < w * h * 4; p += 4) { let z = 0; for (let i = 1; i < n; i++) if (anders(daten[i - 1], daten[i], p)) z++; if (!z) gleich++; karte.data[p] = 200; karte.data[p + 1] = 30; karte.data[p + 2] = 60; karte.data[p + 3] = z ? 70 + 185 * (z / (n - 1)) : 0; }
  c.putImageData(karte, 0, 0);
  const wechsel = daten.slice(1).map((d, i) => { let z = 0; for (let p = 0; p < w * h * 4; p += 4) if (anders(daten[i], d, p)) z++; return z / (w * h); });
  return { unveraendert: gleich / (w * h), wechsel, karte: l.toDataURL("image/png") };
}
