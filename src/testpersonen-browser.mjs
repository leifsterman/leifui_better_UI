// Testpersonen im Browser: Messen, erster Eindruck, Cookie-Hinweis und Aufgaben-Simulation.
// Wird vom Kommandozeilenwerkzeug (testpersonen-browser-pruefung.mjs) und von UI-Tests
// (testpersonen-api.mjs, z. B. tests/ui/testpersonen.spec.mjs) gemeinsam genutzt.
// Reine Bewertungslogik steht in testpersonen-regeln.mjs.
import { reineckeMerkmale, reineckeModell, REINECKE_BREITE, REINECKE_HOEHE, duft, zeigezeit, suchSchritt, UEBERFLIEGEN_S, GEFAEHRLICH, tabu, EINSTIEG, MENUE, BANNER_ABLEHNEN, wert, weissraumAnteil } from "./testpersonen-regeln.mjs";
import { aufmerksamkeitsKarte, blickverlauf, blickZiele, subbandEntropie, hintergrundEntropie, layoutMetriken, korrekturen, stellenFuer, stilErkennen, tokenArt, tokenAbgleich, TOKEN_ARTEN } from "./testpersonen-design.mjs";
import { ausrichtungMessen } from "./ausrichtung-messen.mjs";
import { istKlar } from "./testpersonen-wichtigstes.mjs";
// Die Token-Zuordnung läuft auch im Browser; dafür als Quelltext übergeben.
const TOKEN_ART_QUELLTEXT = `return (${tokenArt.toString()})(name, wert);`;

/** Läuft im Browser: sammelt alles, was die Regeln brauchen, und nummeriert die Bedienelemente. */
export function seiteMessen() {
  // Ragt etwas seitlich heraus, zoomt Chrome am Handy heraus und innerWidth wächst mit. Maßstab bleibt der Bildschirm.
  const wurzel = document.documentElement, standard = document.compatMode === "CSS1Compat";
  // Breite einer echten Rollleiste (am Handy 0), damit auch kleiner Überlauf am Handy zählt.
  const probe = document.body?.appendChild(Object.assign(document.createElement("div"), { style: "position:absolute;top:-999px;width:99px;height:99px;overflow:scroll" }));
  const rollleiste = probe ? probe.offsetWidth - probe.clientWidth : 0;
  probe?.remove();
  const gezoomt = standard && innerWidth > wurzel.clientWidth + rollleiste + 1;
  const vw = gezoomt ? wurzel.clientWidth : innerWidth, vh = gezoomt ? wurzel.clientHeight : innerHeight;
  const sichtbar = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return e.checkVisibility() && r.width > 1 && r.height > 1 && s.visibility !== "hidden" && Number(s.opacity) > 0.05 && !e.closest("[hidden],[aria-hidden=true],dialog:not([open])"); };
  const imBild = (r) => r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw;
  // Link im Fließtext: Die Zeile bestimmt seine Höhe, darum nimmt WCAG 2.5.8 ihn von der Mindestgröße aus.
  const imSatz = (e) => {
    if (e.tagName !== "A" || getComputedStyle(e).display !== "inline") return false;
    let block = e.parentElement;
    while (block && getComputedStyle(block).display === "inline") block = block.parentElement;
    // Im Satz heißt: ein Link mit Text, daneben mindestens zwei Wörter. Seitenzahlen, Symbol-Links und
    // Linkleisten mit nur einem Vorwort („Seite:“) bleiben Ziele.
    const woerter = (k) => [...k.childNodes].reduce((s, n) => s + (n.nodeType === 3 ? (n.textContent.match(/\p{L}{2,}/gu) || []).length
      : n.nodeType === 1 && !n.matches("a, button") && getComputedStyle(n).display.startsWith("inline") ? woerter(n) : 0), 0);
    return /\p{L}{2}/u.test(e.textContent) && Boolean(block) && woerter(block) >= 2;
  };
  // Eindeutig, damit die Stelle im Bericht wirklich zu finden ist; gemerkt für axe.
  const fest = (k) => (k.id && document.querySelectorAll(`#${CSS.escape(k.id)}`).length === 1 ? `#${CSS.escape(k.id)}` : "");
  const teil = (k) => k.tagName.toLowerCase() + (k.classList[0] ? `.${CSS.escape(k.classList[0])}` : "");
  const merken = (window.__leifui_sel = new WeakMap());
  const selektor = (e) => {
    let s = fest(e);
    for (let k = e, kette = []; !s && k && k !== document.documentElement; k = k.parentElement) {
      const gleiche = k.parentElement ? [...k.parentElement.children].filter((c) => c.tagName === k.tagName) : [k];
      kette.unshift(gleiche.length > 1 ? `${teil(k)}:nth-of-type(${gleiche.indexOf(k) + 1})` : teil(k));
      const weg = kette.join(" > "), oben = k.parentElement ? fest(k.parentElement) : "";
      if (document.querySelectorAll(weg).length === 1) s = weg;
      else if (oben) s = `${oben} > ${weg}`;
    }
    s ||= teil(e);
    merken.set(e, s);
    return s;
  };
  const elemente = [...document.querySelectorAll('a[href], button, [role="button"], [role="tab"], [role="link"], [role="menuitem"], input:not([type="hidden"]), select, textarea, summary')].filter(sichtbar);
  const ziele = elemente.map((e, i) => {
    e.setAttribute("data-tp-ziel", String(i));
    const r = e.getBoundingClientRect();
    const label = e.labels?.[0]?.innerText || "";
    // Absende- und Bildknöpfe sind Knöpfe, keine Felder: Ihre Beschriftung steht in value bzw. alt.
    const knopfFeld = e.tagName === "INPUT" && /^(submit|button|reset|image)$/.test(e.type);
    const feld = /^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) && !knopfFeld;
    // Ohne value zeigt der Browser nur bei Absenden und Zurücksetzen einen eigenen Text.
    const knopfText = !knopfFeld || e.type === "image" ? "" : e.value || (e.hasAttribute("value") ? "" : { submit: "Submit", reset: "Reset" }[e.type] || "");
    const ueber = (e.getAttribute("aria-labelledby") || "").split(/\s+/).map((id) => (id && document.getElementById(id)?.textContent) || "").join(" ").replace(/\s+/g, " ").trim();
    // Kästchen und Auswahlknöpfe schaltet auch die Beschriftung daneben: Sie gehört zur Trefferfläche (WCAG 2.5.8).
    let flaeche = r;
    if (e.tagName === "INPUT" && /^(checkbox|radio)$/.test(e.type)) for (const l of e.labels || []) {
      const q = l.getBoundingClientRect(), f = flaeche;
      if (l.checkVisibility() && q.width > 0 && q.left <= f.right + 16 && q.right >= f.left - 16 && q.top <= f.bottom + 8 && q.bottom >= f.top - 8)
        flaeche = new DOMRect(Math.min(f.x, q.x), Math.min(f.y, q.y), Math.max(f.right, q.right) - Math.min(f.x, q.x), Math.max(f.bottom, q.bottom) - Math.min(f.y, q.y));
    }
    // Von CSS erzeugter Text (Zeichenketten, Zähler) wird mitgelesen; Symbolschriften (private Zeichen) nicht.
    // Ausgeblendete Hinweise (Tooltip, der erst beim Überfahren erscheint) sind kein Name.
    const erzeugt = () => [e, ...e.querySelectorAll("*")].filter((x) => x === e || x.checkVisibility())
      .flatMap((x) => ["::before", "::after"].map((p) => { const s = getComputedStyle(x, p); return s.display === "none" || s.visibility === "hidden" || s.opacity === "0" ? "" : s.content; }))
      .map((c) => (/^counters?\(/.test(c) ? "Zähler" : c.startsWith('"') ? c.slice(1, -1) : "")).filter((c) => /[\p{L}\p{N}]/u.test(c)).join(" ");
    const bildText = [...e.querySelectorAll("img[alt]")].map((x) => x.alt.trim()).filter(Boolean).join(" ");
    // Ein <button> ohne type in einem Formular schickt es ab.
    return { i, selektor: selektor(e), tag: e.tagName.toLowerCase(), typ: e.tagName === "BUTTON" && e.form ? e.type : e.getAttribute("type") || "", feld,
      text: (feld ? label || e.getAttribute("placeholder") || "" : knopfFeld ? knopfText || label : e.innerText || e.value || "").trim().replace(/\s+/g, " ").slice(0, 60),
      name: (ueber || e.getAttribute("aria-label") || e.getAttribute("title") || bildText || e.querySelector("svg > title")?.textContent || (e.type === "image" ? e.getAttribute("alt") : "") || (feld || (e.innerText || e.value || "").trim() ? "" : erzeugt())).trim(),
      fremd: e.tagName === "A" && e.href && new URL(e.href, location.href).origin !== location.origin,
      href: e.tagName === "A" && e.target === "_blank" ? e.href : "",
      imSatz: imSatz(e),
      // Versteckte Hinweise für den Duft: Klasse, id, Feldname, Rolle und Linkpfad (z. B. „search-toggle“, „/kontakt“).
      // Ein Link, der wirklich woandershin führt; „#“ oder role=button lösen dagegen oft sofort etwas aus.
      link: e.tagName === "A" && !/^\s*(#|javascript:|$)/i.test(e.getAttribute("href") || "") && e.getAttribute("role") !== "button",
      hinweis: [e.id, typeof e.className === "string" ? e.className : "", e.getAttribute("name"), e.getAttribute("role"), e.getAttribute("type") === "search" ? "suche" : "", e.closest("[role=search], form[action*=such i], form[action*=search i]") ? "suche" : "",
        e.tagName === "A" && e.href ? decodeURIComponent(new URL(e.href, location.href).pathname).replace(/[\/_.-]+/g, " ") : ""].filter(Boolean).join(" ").replace(/[_-]+/g, " ").slice(0, 160),
      // Ort auf der Seite für die Blickreihenfolge: Kopf, erster Bildschirm, weiter unten, Fuß.
      ort: e.closest("footer, [role=contentinfo]") || r.y + scrollY > document.documentElement.scrollHeight - vh * 0.6 ? "fuss" : (e.closest("header, nav, [role=banner], [role=navigation]") && r.y < vh) || r.y < vh * 0.12 ? "kopf" : r.y < vh ? "bildschirm" : "unten",
      x: Math.round(flaeche.x), y: Math.round(flaeche.y), w: Math.round(flaeche.width), h: Math.round(flaeche.height) };
  });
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
  const lum = ({ r, g, b }) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const hintergrund = (e) => { for (let p = e; p; p = p.parentElement) { const s = getComputedStyle(p); if (s.backgroundImage !== "none") return null; const c = farbe(s.backgroundColor); if (c && c.a > 0.9) return c; } return { r: 255, g: 255, b: 255, a: 1 }; };
  const schriften = [], kontraste = [], texte = [], bloecke = new Set();
  let woerterOben = 0;
  const lauf = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT);
  for (let n = lauf.nextNode(); n; n = lauf.nextNode()) {
    const t = n.textContent.trim(), e = n.parentElement;
    if (!t || !e || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(e.tagName) || !sichtbar(e)) continue;
    const s = getComputedStyle(e), px = parseFloat(s.fontSize);
    const bereich = document.createRange(); bereich.selectNodeContents(n);
    const r = bereich.getBoundingClientRect(); // Rechteck des Textes selbst, nicht des ganzen Elternblocks
    if (r.width < 1 || r.height < 1 || r.right + scrollX <= 0 || r.bottom + scrollY <= 0) continue; // aus der Seite geschobener Text (text-indent: -5000px) ist unsichtbar
    schriften.push({ px, zeichen: t.length });
    texte.push(t);
    if (imBild(r)) { // nur der sichtbare Anteil eines langen Absatzes zählt
      const anteil = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0)) / r.height;
      woerterOben += Math.round(t.split(/\s+/).length * Math.min(1, anteil)); bloecke.add(e);
    }
    if (!e.hasAttribute("data-tp-k") && kontraste.length < 400) {
      e.setAttribute("data-tp-k", "");
      const vg = farbe(s.color), hg = hintergrund(e);
      if (vg && hg) { const [a, b] = [lum(vg), lum(hg)].sort((x, y) => y - x); kontraste.push({ text: t.slice(0, 40), verhaeltnis: Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100, gross: px >= 24 || (px >= 18.66 && Number(s.fontWeight) >= 700), textFarbe: [vg.r, vg.g, vg.b], grundFarbe: [hg.r, hg.g, hg.b], schriftPx: Math.round(px * 10) / 10, gewicht: Number(s.fontWeight) || 400, selektor: selektor(e), box: { x: Math.round(r.x + scrollX), y: Math.round(r.y + scrollY), w: Math.round(r.width), h: Math.round(r.height) } }); }
    }
  }
  for (const e of document.querySelectorAll("[data-tp-k]")) e.removeAttribute("data-tp-k");
  for (const b of document.querySelectorAll("img, svg, video, canvas")) if (sichtbar(b) && imBild(b.getBoundingClientRect())) bloecke.add(b);
  // Muster, die Menschen aus anderen Apps kennen.
  const allesText = (e) => `${e.innerText || ""} ${e.getAttribute("aria-label") || ""} ${e.getAttribute("title") || ""}`;
  const leisteUnten = [...document.querySelectorAll("nav, footer, [role=navigation], [role=tablist], div, ul")].some((e) => {
    const s = getComputedStyle(e); if (!/fixed|sticky/.test(s.position) || !sichtbar(e)) return false;
    const r = e.getBoundingClientRect(); return r.bottom >= vh - 6 && r.top > vh * 0.75 && e.querySelectorAll("a, button, [role=tab]").length >= 3;
  });
  let ueberdeckung = 0;
  for (const e of document.querySelectorAll("body *")) {
    const s = getComputedStyle(e); if (s.position !== "fixed" || !sichtbar(e)) continue;
    const r = e.getBoundingClientRect();
    const flaeche = Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
    if (r.height > vh * 0.2 && !(r.top <= 0 && r.height >= vh - 2 && r.width >= vw - 2 && s.backgroundColor === "rgba(0, 0, 0, 0)")) ueberdeckung = Math.max(ueberdeckung, flaeche / (vw * vh));
  }
  if (ueberdeckung > 0.98 && !document.querySelector("dialog[open], [role=dialog], [aria-modal=true]")) ueberdeckung = 0; // App-Rahmen, kein Banner
  const menue = elemente.filter((e) => /men[üu]|navigation|hamburger/i.test(allesText(e)) && imBild(e.getBoundingClientRect()));
  const navLinks = [...document.querySelectorAll("nav a, nav button, header a, [role=navigation] a, [role=tablist] [role=tab]")].filter((e) => sichtbar(e) && imBild(e.getBoundingClientRect()));
  const muster = {
    suche: Boolean(document.querySelector('input[type=search], [role=search], [aria-label*="such" i], [placeholder*="such" i], [aria-label*="search" i], [placeholder*="search" i]')),
    hilfe: elemente.some((e) => /hilfe|support|kontakt|faq|help|fragen/i.test(allesText(e))),
    passwortOben: [...document.querySelectorAll("input[type=password]")].some((e) => sichtbar(e) && imBild(e.getBoundingClientRect())),
    navUnten: leisteUnten,
    nurVersteckteNavigation: menue.length > 0 && navLinks.length <= 1,
    ueberdeckung: Math.round(ueberdeckung * 100) / 100,
  };
  const nav = performance.getEntriesByType("navigation")[0];
  // Hervorhebungen auf dem ersten Bildschirm (eine Sache hervorheben): Bedienelemente mit eigener,
  // deutlich abgesetzter Fläche (Kontrast ≥ 2,5 zum Seitenhintergrund oder kräftige Farbe) plus laufende
  // Bewegung (Karussell, Animation). Jedes davon zieht den Blick wie ein zusätzlicher Farbreiz (Theeuwes 1992).
  const seiteBg = hintergrund(document.body || document.documentElement) || { r: 255, g: 255, b: 255, a: 1 };
  const kontrastZu = (a, b) => { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
  const kraeftig = (c) => (Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b)) / 255;
  const laut = elemente.filter((e) => {
    const r = e.getBoundingClientRect();
    if (!imBild(r) || r.width * r.height < 1200) return false;
    const c = farbe(getComputedStyle(e).backgroundColor);
    return c && c.a > 0.5 && (kontrastZu(c, seiteBg) >= 2.5 || kraeftig(c) > 0.45);
  }).filter((e, _, alle) => !alle.some((x) => x !== e && x.contains(e)))
    .map((e) => (e.innerText || e.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 40));
  const bewegt = (document.getAnimations?.() || []).filter((an) => { const z = an.effect?.target; if (an.playState !== "running" || !z?.getBoundingClientRect) return false; const r = z.getBoundingClientRect(); return imBild(r) && r.width * r.height > 4000 && (an.effect.getTiming?.().iterations === Infinity || /karussell|carousel|slider|swiper|marquee/i.test(z.className)); }).length
    + document.querySelectorAll("[class*=carousel i]:not([hidden]), [class*=swiper i]:not([hidden]), marquee").length > 0 ? 1 : 0;
  const hervorhebung = { laut, bewegt };  return { vw, vh, ziele, schriften, kontraste, woerterOben, bloecke: bloecke.size, muster, hervorhebung, text: texte.join("\n"), ueberlauf: Math.max(0, wurzel.scrollWidth - (standard ? wurzel.clientWidth : vw)), ladezeitMs: Math.round(nav ? nav.loadEventEnd || nav.domContentLoadedEventEnd : 0), titel: document.title };
}

/** Verkleinert das Bildschirmfoto im Browser und liefert RGBA-Pixel zurück. */
export async function pixel(page, png, zielBreite = 200) {
  const { b64, breite, hoehe } = await page.evaluate(async ([daten, zielBreite]) => {
    const bild = new Image(); bild.src = `data:image/png;base64,${daten}`; await bild.decode();
    const breite = zielBreite, hoehe = Math.round((bild.height / bild.width) * breite);
    const c = document.createElement("canvas"); c.width = breite; c.height = hoehe;
    const k = c.getContext("2d"); k.drawImage(bild, 0, 0, breite, hoehe);
    const px = k.getImageData(0, 0, breite, hoehe).data;
    let s = ""; for (let i = 0; i < px.length; i += 8192) s += String.fromCharCode(...px.subarray(i, i + 8192));
    return { b64: btoa(s), breite, hoehe };
  }, [png.toString("base64"), zielBreite]);
  return { px: new Uint8Array(Buffer.from(b64, "base64")), breite, hoehe };
}

/** Läuft im Browser: Text- und Bildmerkmale für das Wahrnehmungsmodell und den Seitentyp. */
export function eindruckDom() {
  const vw = innerWidth, vh = innerHeight;
  const imBild = (r) => r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw && r.width > 0 && r.height > 0;
  const zeilen = [];
  let textFlaeche = 0;
  const lauf = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT);
  for (let n = lauf.nextNode(); n; n = lauf.nextNode()) {
    if (!n.textContent.trim() || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(n.parentElement?.tagName)) continue;
    const bereich = document.createRange(); bereich.selectNodeContents(n);
    for (const r of bereich.getClientRects()) if (imBild(r)) { zeilen.push({ x0: r.left, x1: r.right, y: Math.round(r.top + r.height / 2), h: r.height }); textFlaeche += r.width * r.height; }
  }
  // Textgruppen (Reinecke: Wort, Zeile oder Absatz): Zeilenstücke derselben Zeile verbinden,
  // dann Zeilen zu Absätzen, wenn sie dicht untereinander liegen und sich waagerecht überlappen.
  zeilen.sort((a, b) => a.y - b.y || a.x0 - b.x0);
  const reihen = [];
  for (const z of zeilen) {
    const r = reihen.find((q) => Math.abs(q.y - z.y) <= 2 && z.x0 - q.x1 <= z.h && q.x0 - z.x1 <= z.h);
    if (r) Object.assign(r, { x0: Math.min(r.x0, z.x0), x1: Math.max(r.x1, z.x1), h: Math.max(r.h, z.h) }); else reihen.push({ ...z });
  }
  const gruppenListe = [];
  for (const r of reihen) {
    const g = gruppenListe.find((q) => r.y - q.unten <= r.h * 1.1 && r.y > q.unten - r.h && r.x0 < q.x1 && r.x1 > q.x0);
    if (g) Object.assign(g, { unten: r.y, x0: Math.min(g.x0, r.x0), x1: Math.max(g.x1, r.x1) }); else gruppenListe.push({ unten: r.y, x0: r.x0, x1: r.x1 });
  }
  const gruppen = gruppenListe.length;
  const bilder = [...document.querySelectorAll("img, picture, video, canvas, svg, [style*=background-image]")].map((e) => e.getBoundingClientRect()).filter((r) => imBild(r) && r.width >= 40 && r.height >= 40);
  const bereiche = [];
  for (const r of bilder) { // angrenzende Bilder zählen als ein Bildbereich
    const nah = bereiche.find((b) => r.left <= b.right + 4 && r.right >= b.left - 4 && r.top <= b.bottom + 4 && r.bottom >= b.top - 4);
    if (nah) Object.assign(nah, { left: Math.min(nah.left, r.left), right: Math.max(nah.right, r.right), top: Math.min(nah.top, r.top), bottom: Math.max(nah.bottom, r.bottom) });
    else bereiche.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
  }
  const woerter = (document.querySelector("article, main") || document.body)?.innerText.split(/\s+/).length || 0;
  const felder = [...document.querySelectorAll("input:not([type=hidden]):not([type=search]):not([type=checkbox]):not([type=radio]), textarea, select")].filter((e) => imBild(e.getBoundingClientRect()) && getComputedStyle(e).visibility !== "hidden").length;
  const typ = document.querySelector("article") && woerter > 400 ? "artikel" : woerter > 1200 && felder < 3 ? "artikel" : felder >= 3 ? "formular" : "app";
  return { textFlaeche: Math.round(Math.min(textFlaeche, vw * vh)), textGruppen: gruppen, bildBereiche: bereiche.length, typ };
}

/** Erster Eindruck einer Seite wie im Paper: Bildschirmfoto 1024 × 768, Modell für Farbigkeit und Komplexität. */
/**
 * Läuft im Browser: Gestaltung der ganzen Seite für die Einheitlichkeitsprüfung.
 * Knopfstile, Schattenrichtungen, linke Kanten, Farben (nach Fläche), Schriftgrößen und -arten,
 * Abstände, zu enge Bedienelemente und endlos laufende Animationen. Nur sichtbare Elemente.
 */
export function gestaltungMessen() {
  const vw = innerWidth, vh = innerHeight;
  const sichtbar = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return e.checkVisibility() && r.width > 1 && r.height > 1 && s.visibility !== "hidden" && Number(s.opacity) > 0.05 && !e.closest("[hidden],[aria-hidden=true],dialog:not([open])"); };
  // rgb() direkt; oklch(), oklab(), color() und Co. rechnet der Browser über einen Bildpunkt um.
  const modern = new Map(); let punkt = null;
  const rgb = (c) => {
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
  const hex = (c) => "#" + [c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  const sel = (e) => e.id ? `#${e.id}` : e.tagName.toLowerCase() + (e.classList[0] ? `.${e.classList[0]}` : "");
  const box = (e) => { const r = e.getBoundingClientRect(); return { x: Math.round(r.left + scrollX), y: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height) }; };
  const alle = [...document.querySelectorAll("body *")].slice(0, 4000).filter((e) => !/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|svg|path|g|defs|BR)$/i.test(e.tagName) && sichtbar(e));

  // Knöpfe: echte Knöpfe und Links mit eigener Fläche oder eigenem Rahmen.
  // Knöpfe ab 24 × 20 px; Karussell-Punkte und Mini-Symbole sind keine Knopfstile.
  const knopfArtig = alle.filter((e) => e.matches("button, [role=button], input[type=submit], input[type=button], a") && e.getBoundingClientRect().width >= 24 && e.getBoundingClientRect().height >= 20 && (() => { const s = getComputedStyle(e); const bg = rgb(s.backgroundColor); return (bg && bg.a > 0.3) || parseFloat(s.borderTopWidth) > 0; })());
  const knoepfe = knopfArtig.slice(0, 300).map((e) => {
    const s = getComputedStyle(e), r = e.getBoundingClientRect(), bg = rgb(s.backgroundColor);
    const stil = [`r${Math.round(parseFloat(s.borderTopLeftRadius) || 0)}`, `h${Math.round(r.height / 4) * 4}`, `f${Math.round(parseFloat(s.fontSize))}`, `w${s.fontWeight}`, bg && bg.a > 0.3 ? `bg${hex(bg)}` : "bg-", parseFloat(s.borderTopWidth) > 0 ? `b${Math.round(parseFloat(s.borderTopWidth))}` : "b0"].join(" ");
    return { stil, text: (e.innerText || e.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 30), selektor: sel(e), box: box(e) };
  });

  // Schatten: Versatz des ersten äußeren Schattens (Lichtrichtung).
  const schatten = [];
  for (const e of alle) {
    const bs = getComputedStyle(e).boxShadow;
    if (!bs || bs === "none") continue;
    const erster = bs.split(/,(?![^(]*\))/)[0];
    if (/inset/.test(erster)) continue;
    const zahlen = erster.replace(/rgba?\([^)]*\)/, "").match(/-?[\d.]+px/g)?.map(parseFloat) || [];
    const fc = rgb(erster.match(/rgba?\([^)]*\)/)?.[0] || getComputedStyle(e).color);
    // Höhe im Stapel: z-index des Elements oder des nächsten Vorfahren mit z-index; fest = schwebt über dem Inhalt.
    let z = 0, v = e; while (v && v !== document.body) { const zi = getComputedStyle(v).zIndex; if (zi !== "auto") { z = Number(zi) || 0; break; } v = v.parentElement; }
    const fest = Boolean(e.closest("dialog[open], [role=dialog], [role=menu], [popover]")) || /fixed|sticky/.test(getComputedStyle(e).position);
    if (zahlen.length >= 2) schatten.push({ x: zahlen[0], y: zahlen[1], unschaerfe: zahlen[2] || 0, streuung: zahlen[3] || 0, farbe: fc ? hex(fc) : null, alpha: fc ? fc.a : 1, z, fest, stil: erster.replace(/\s+/g, " ").trim().slice(0, 60), selektor: sel(e), box: box(e) });
  }

  // Ränder (für die Stilerkennung): Stärke und ob dunkel; Glas-Effekte (backdrop-filter).
  const raender = [], hell = (c) => (0.299 * c.r + 0.587 * c.g + 0.114 * c.b) / 255;
  let glas = 0;
  for (const e of alle) {
    const s = getComputedStyle(e), r = e.getBoundingClientRect();
    if (/blur/.test(s.backdropFilter || s.webkitBackdropFilter || "")) glas++;
    const bw = parseFloat(s.borderTopWidth);
    if (bw > 0 && s.borderTopStyle !== "none" && r.width * r.height > 800 && raender.length < 300) { const c = rgb(s.borderTopColor); if (c && c.a > 0.5) raender.push({ breite: Math.round(bw), dunkel: hell(c) < 0.25, radius: Math.round(parseFloat(s.borderTopLeftRadius) || 0) }); }
  }

  // Linke Kanten von Inhaltsblöcken in den ersten zwei Bildschirmen (Ausrichtung).
  const kantenQuelle = alle.filter((e) => e.matches("h1,h2,h3,h4,h5,h6,p,li,label,button,input,select,textarea,img,figure,blockquote,table") && (() => { const r = e.getBoundingClientRect(); return r.top < vh * 2 && r.bottom > 0 && r.left >= 0 && r.left < vw; })())
;
  const kanten = kantenQuelle.map((e) => Math.round(e.getBoundingClientRect().left));
  const kantenElemente = kantenQuelle.slice(0, 300).map((e) => ({ x: Math.round(e.getBoundingClientRect().left), text: (e.innerText || e.getAttribute("alt") || "").trim().replace(/\s+/g, " ").slice(0, 30), selektor: sel(e), box: box(e) }));

  // Farben nach Fläche: Hintergründe, Text und Rahmen.
  const farben = new Map();
  const zaehle = (c, gewicht) => { if (!c || c.a < 0.5 || gewicht <= 0) return; const k = hex(c); farben.set(k, (farben.get(k) || 0) + gewicht); };
  for (const e of alle) {
    const s = getComputedStyle(e), r = e.getBoundingClientRect();
    const flaeche = Math.min(r.width, vw) * Math.min(r.height, vh * 3);
    zaehle(rgb(s.backgroundColor), flaeche);
    if (parseFloat(s.borderTopWidth) > 0) zaehle(rgb(s.borderTopColor), (r.width + r.height) * 2 * parseFloat(s.borderTopWidth));
    if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) zaehle(rgb(s.color), e.innerText.length * parseFloat(s.fontSize) ** 2 * 0.5);
  }

  // Schrift und Abstände.
  const groessen = new Set(), arten = new Set(), abstaende = [];
  for (const e of alle) {
    const s = getComputedStyle(e);
    if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) { if (parseFloat(s.fontSize) >= 6) groessen.add(Math.round(parseFloat(s.fontSize))); arten.add(s.fontFamily.split(",")[0].replace(/["']/g, "").trim().toLowerCase()); }
    for (const w of [s.marginTop, s.marginBottom, s.paddingTop, s.paddingLeft, s.rowGap, s.columnGap]) { const v = parseFloat(w); if (v > 0 && v < 200) abstaende.push(Math.round(v)); }
  }

  // Zu eng: Bedienelemente, die näher als 8 px nebeneinander oder übereinander liegen.
  const bedienEl = alle.filter((e) => e.matches("a[href], button, [role=button], input:not([type=hidden]), select")).filter((e) => { const r = e.getBoundingClientRect(); return r.top < vh && r.bottom > 0; }).slice(0, 150);
  const bedien = bedienEl.map((e) => e.getBoundingClientRect());
  const engPaare = [];
  let eng = 0;
  for (let i = 0; i < bedien.length; i++) for (let j = i + 1; j < bedien.length; j++) {
    const a = bedien[i], b = bedien[j];
    const ueberX = Math.min(a.right, b.right) - Math.max(a.left, b.left), ueberY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    const lueckeX = Math.max(a.left, b.left) - Math.min(a.right, b.right), lueckeY = Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom);
    // WCAG 2.5.8: Abstand zählt nur, wenn eines der Ziele kleiner als 24 × 24 px ist.
    const klein = Math.min(a.width, a.height, b.width, b.height) < 24;
    if (klein && ((ueberY > 4 && lueckeX >= 0 && lueckeX < 8) || (ueberX > 4 && lueckeY >= 0 && lueckeY < 8))) {
      eng++;
      if (engPaare.length < 20) { const name = (e) => (e.innerText || e.getAttribute("aria-label") || e.getAttribute("title") || sel(e)).trim().replace(/\s+/g, " ").slice(0, 20); const x = Math.min(a.left, b.left), y = Math.min(a.top, b.top); engPaare.push({ a: name(bedienEl[i]), b: name(bedienEl[j]), luecke: Math.round(Math.max(lueckeX, lueckeY, 0)), box: { x: Math.round(x + scrollX), y: Math.round(y + scrollY), w: Math.round(Math.max(a.right, b.right) - x), h: Math.round(Math.max(a.bottom, b.bottom) - y) } }); }
    }
  }

  // Endlos laufende Animationen (Deko statt Hilfe?).
  const endlos = (document.getAnimations?.() || []).filter((an) => an.playState === "running" && an.effect?.getTiming?.().iterations === Infinity && an.effect.target?.getBoundingClientRect && (() => { const r = an.effect.target.getBoundingClientRect(); return r.width * r.height > 400 && r.top < vh && r.bottom > 0; })()).length;

  // Elemente des ersten Bildschirms für Blickverlauf und Layoutmaße: Bedienelemente, Bilder und Textträger.
  const boxen = alle.filter((e) => { const r = e.getBoundingClientRect(); return r.top < vh && r.bottom > 0 && r.width * r.height < vw * vh * 0.9 && (e.matches("a[href], button, [role=button], input:not([type=hidden]), select, textarea, img, svg, video, picture, canvas, h1, h2, h3") || [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || (r.width * r.height < vw * vh * 0.3 && getComputedStyle(e).backgroundImage.startsWith("url("))); }).slice(0, 400)
    .map((e) => { const r = e.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), text: (e.innerText || e.getAttribute("aria-label") || e.getAttribute("alt") || e.getAttribute("placeholder") || e.labels?.[0]?.innerText || "").trim().replace(/\s+/g, " ").slice(0, 40), interaktiv: e.matches("a[href], button, [role=button], input:not([type=hidden]), select, textarea, summary") || Boolean(e.closest("a[href], button, [role=button], summary")) || Boolean(e.closest("label")?.control) || getComputedStyle(e).cursor === "pointer", bild: e.matches("img, svg, video, picture, canvas") || getComputedStyle(e).backgroundImage.startsWith("url(") }; });
  // Zeilenlängen mehrzeiliger Textblöcke (Soll 45–75 Zeichen, Warnung > 80).
  const zeilenlaengen = [];
  for (const e of alle) {
    if (zeilenlaengen.length >= 10 || !e.matches("p, li, dd, blockquote, article > div")) continue;
    const text = (e.innerText || "").replace(/\s+/g, " ").trim();
    if (text.length < 90) continue;
    const s = getComputedStyle(e), fs = parseFloat(s.fontSize) || 16, r = e.getBoundingClientRect();
    if (r.height <= fs * 1.8) continue;
    const zeilen = Math.max(2, Math.round(r.height / (parseFloat(s.lineHeight) || fs * 1.4)));
    const zeichen = Math.min(Math.round(r.width / (fs * 0.52)), Math.round(text.length / zeilen));
    if (zeichen > 80) zeilenlaengen.push({ selektor: sel(e), text: text.slice(0, 35), zeichen, breite: Math.round(r.width), box: box(e) });
  }

  // Bereichsgrößen: Seitenleiste, Dialoge, feste Kopfzeile.
  const seitenleisteEl = alle.find((e) => e.matches("aside, nav, [role=navigation], [role=complementary]") && (() => { const r = e.getBoundingClientRect(); return r.height >= vh * 0.45 && r.width >= 100 && r.width < vw * 0.9 && (r.left <= 16 || r.right >= vw - 16); })());
  const seitenleiste = seitenleisteEl ? (() => { const r = seitenleisteEl.getBoundingClientRect(); return { selektor: sel(seitenleisteEl), breite: Math.round(r.width), anteil: Math.round((r.width / vw) * 100), box: box(seitenleisteEl) }; })() : null;
  const dialoge = alle.filter((e) => e.matches("dialog[open], [role=dialog], [aria-modal=true]") && e.getBoundingClientRect().width > 100).slice(0, 4).map((e) => { const r = e.getBoundingClientRect(); return { selektor: sel(e), breite: Math.round(r.width), anteil: Math.round((r.width / vw) * 100), box: box(e) }; });
  const kopfEl = alle.find((e) => e.matches("header, [role=banner], nav") && (() => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return /fixed|sticky/.test(s.position) && r.top <= 4 && r.width >= vw * 0.7 && r.height > 20 && r.height < vh * 0.5; })());
  const kopfFest = kopfEl ? (() => { const r = kopfEl.getBoundingClientRect(); return { selektor: sel(kopfEl), hoehe: Math.round(r.height), anteil: Math.round((r.height / vh) * 100), box: box(kopfEl) }; })() : null;
  const bereiche = { seitenleiste, dialoge, kopfFest };

  // Karte-in-Karte (Container mit Rahmen, Schatten oder abgesetzter gerundeter Fläche).
  const kartenEl = alle.filter((e) => {
    if (e.matches("html,body,main,header,footer,nav,ul,ol,table,thead,tbody,tr,button,a,input,select,textarea")) return false;
    const r = e.getBoundingClientRect();
    if (r.width < 100 || r.height < 48 || r.width * r.height >= vw * vh * 0.85) return false;
    const s = getComputedStyle(e);
    if (Math.min(parseFloat(s.paddingTop) || 0, parseFloat(s.paddingLeft) || 0) < 8) return false;
    const hatRahmen = ["borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth"].some((p) => parseFloat(s[p]) >= 1 && (rgb(s[p.replace("Width", "Color")])?.a ?? 0) > 0.1);
    const hatSchatten = s.boxShadow && s.boxShadow !== "none";
    const bg = rgb(s.backgroundColor), elternBg = rgb(getComputedStyle(e.parentElement || document.body).backgroundColor);
    const hatFlaeche = bg && bg.a > 0.7 && parseFloat(s.borderTopLeftRadius) >= 4 && (!elternBg || elternBg.a < 0.1 || hex(bg) !== hex(elternBg));
    return hatRahmen || hatSchatten || hatFlaeche;
  });
  const kartenMenge = new Set(kartenEl);
  const kartenVerschachtelt = [];
  for (const e of kartenEl) {
    if (kartenVerschachtelt.length >= 8) break;
    let p = e.parentElement;
    while (p) { if (kartenMenge.has(p)) { kartenVerschachtelt.push({ kind: sel(e), eltern: sel(p), box: box(e) }); break; } p = p.parentElement; }
  }

  // Nähe (Proximity): Außenabstand zwischen Geschwisterkarten vs. Innenabstand.
  const nachEltern = new Map();
  for (const e of kartenEl) { const p = e.parentElement; if (!p) continue; if (!nachEltern.has(p)) nachEltern.set(p, []); nachEltern.get(p).push(e); }
  const abstandNaehe = [];
  for (const geschwister of nachEltern.values()) {
    if (geschwister.length < 2 || abstandNaehe.length >= 6) continue;
    const sortiert = geschwister.toSorted((a, b) => { const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return Math.abs(ra.top - rb.top) < 12 ? ra.left - rb.left : ra.top - rb.top; });
    for (let i = 0; i < sortiert.length - 1 && abstandNaehe.length < 6; i++) {
      const a = sortiert[i], b = sortiert[i + 1], ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(), sa = getComputedStyle(a);
      const nebeneinander = Math.abs(ra.top - rb.top) < Math.min(ra.height, rb.height) * 0.5 && rb.left >= ra.right - 2;
      const innen = nebeneinander ? Math.min(parseFloat(sa.paddingLeft) || 0, parseFloat(sa.paddingRight) || 0) : Math.min(parseFloat(sa.paddingTop) || 0, parseFloat(sa.paddingBottom) || 0);
      const aussen = nebeneinander ? rb.left - ra.right : rb.top - ra.bottom;
      if (innen >= 12 && aussen >= 0 && aussen < innen * 0.65) abstandNaehe.push({ selektor: sel(a), innen: Math.round(innen), aussen: Math.round(aussen), box: box(a) });
    }
  }

  // AI-Slop-Signale: transition: all, große lila/blaue Verläufe, nicht-interaktive Pill-Badges.
  const allUebergaenge = alle.filter((e) => { const s = getComputedStyle(e); return /\ball\b/.test(s.transitionProperty) && parseFloat(s.transitionDuration) > 0; });
  let dekoVerlauf = 0;
  for (const e of alle) {
    const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    if (r.width * r.height <= vw * vh * 0.12 || !/gradient\(/i.test(s.backgroundImage || "")) continue;
    const farbenImVerlauf = [...(s.backgroundImage.match(/(?:rgba?|oklch|hsla?)\([^)]*\)|#[0-9a-f]{3,8}/gi) || [])].map(rgb).filter(Boolean);
    const lila = farbenImVerlauf.some((c) => c.r > 90 && c.b > 150 && c.g < c.b * 0.75);
    const blau = farbenImVerlauf.some((c) => c.b > 140 && c.b > c.r * 1.15);
    const anzahlVerlaeufe = (s.backgroundImage.match(/gradient\(/gi) || []).length;
    if ((lila && blau) || anzahlVerlaeufe >= 3) dekoVerlauf++;
  }
  const pillen = alle.filter((e) => {
    if (e.matches("a, button, input, select, textarea, [role=button], [role=tab]")) return false;
    const r = e.getBoundingClientRect(), s = getComputedStyle(e), t = (e.innerText || "").trim();
    const bg = rgb(s.backgroundColor), hatOptik = (bg && bg.a > 0.15) || parseFloat(s.borderTopWidth) > 0;
    return hatOptik && r.top < vh && r.height >= 14 && r.height <= 32 && r.width <= 220 && parseFloat(s.borderTopLeftRadius) >= r.height / 2 - 1 && t.length >= 2 && t.length <= 28;
  }).length;
  const slopSignale = { uebergangAll: allUebergaenge.length, uebergangAllBeispiele: allUebergaenge.slice(0, 5).map(sel), dekoVerlauf, pillen };

  // Text direkt auf Bild oder Verlauf ohne deckende Fläche dazwischen.
  const textAufBild = [];
  for (const e of alle) {
    if (textAufBild.length >= 8) break;
    const hatText = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length >= 2);
    if (!hatText) continue;
    for (let p = e; p; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.backgroundImage && s.backgroundImage !== "none") {
        textAufBild.push({ text: (e.innerText || "").trim().replace(/\s+/g, " ").slice(0, 32), selektor: sel(e), art: /gradient/i.test(s.backgroundImage) ? "verlauf" : "bild", box: box(e) });
        break;
      }
      const bg = rgb(s.backgroundColor);
      if (bg && bg.a >= 0.85) break;
    }
  }
  const hintergrund = { textAufBild };

  return { knoepfe, schatten: schatten.slice(0, 200), raender, glas, kanten, kantenElemente, engPaare, boxen, farben: [...farben].map(([farbe, flaeche]) => ({ farbe, flaeche: Math.round(flaeche) })), schriftgroessen: [...groessen].sort((x, y) => x - y), schriftarten: [...arten], abstaende, eng, endlos, flaeche: vw * vh, zeilenlaengen, bereiche, kartenVerschachtelt, abstandNaehe, slopSignale, hintergrund };
}

/**
 * Läuft im Browser: liest die Design-Tokens (CSS-Variablen an :root oder übergebene Rohwerte) und zählt,
 * welche Farben, Ecken, Schriftgrößen, Abstände und Schatten die sichtbaren Elemente tatsächlich nutzen.
 * Alle Werte werden über den Browser aufgelöst (rem, var(), color-mix, oklch → px bzw. #hex).
 */
export function tokenNutzungMessen([roh, artenRegeln]) {
  const artVon = new Function("name", "wert", artenRegeln);
  const leinwand = document.createElement("canvas"); leinwand.width = leinwand.height = 1;
  const k = leinwand.getContext("2d", { willReadFrequently: true });
  const probe = document.createElement("div"); probe.style.cssText = "position:absolute;visibility:hidden;pointer-events:none;left:-9999px;top:0";
  document.body.appendChild(probe);
  const cache = new Map();
  const zuHex = (wert) => {
    if (cache.has(wert)) return cache.get(wert);
    let aus = null;
    probe.style.color = ""; probe.style.color = wert;
    if (probe.style.color) {
      const c = getComputedStyle(probe).color;
      const a = c.match(/\/\s*([\d.]+)\)|rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)/); const alpha = a ? Number(a[1] ?? a[2]) : 1;
      if (alpha >= 0.5) { k.clearRect(0, 0, 1, 1); k.fillStyle = "#000"; k.fillStyle = c; k.fillRect(0, 0, 1, 1); const d = k.getImageData(0, 0, 1, 1).data; aus = "#" + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, "0")).join(""); }
    }
    cache.set(wert, aus); return aus;
  };
  const zuPx = (wert) => { probe.style.width = ""; probe.style.width = wert; if (!probe.style.width) return null; const v = parseFloat(getComputedStyle(probe).width); return Number.isFinite(v) ? Math.round(v * 10) / 10 : null; };
  const schattenText = (bs) => { if (!bs || bs === "none") return null; const erster = bs.split(/,(?![^(]*\))/)[0]; if (/inset/.test(erster)) return null; const farbe = erster.match(/(rgba?|color|oklch|oklab|hsla?)\([^)]*\)|#[0-9a-f]{3,8}/i)?.[0]; const z = erster.replace(farbe || "", "").match(/-?[\d.]+px/g)?.map((v) => Math.round(parseFloat(v))) || []; if (z.length < 2) return null; const hex = farbe ? zuHex(farbe) : null; return `${z[0]} ${z[1]} ${z[2] || 0} ${z[3] || 0} ${hex || ""}`.trim(); };
  // Tokens: übergebene Rohwerte oder alle CSS-Variablen der Wurzel.
  const quelle = roh || Object.fromEntries([...getComputedStyle(document.documentElement)].filter((n) => n.startsWith("--")).map((n) => [n, getComputedStyle(document.documentElement).getPropertyValue(n).trim()]));
  const tokens = [];
  for (const [name, w] of Object.entries(quelle)) {
    if (!w || tokens.length > 600) continue;
    const vorab = artVon(name, null);
    const ausgewertet = w.includes("var(") ? (probe.style.setProperty("--tp-probe", w), getComputedStyle(probe).getPropertyValue("--tp-probe").trim()) : w;
    let art = vorab, wert = null;
    if (art === "schatten") { probe.style.boxShadow = ""; probe.style.boxShadow = w; wert = schattenText(getComputedStyle(probe).boxShadow); }
    else if (art) { wert = zuPx(w); if (wert === null || wert < 0 || (wert === 0 && art !== "radius") || wert > 400) wert = null; }
    else if (!/^-?[\d.]+(px|rem|em|%|ms|s|deg)?$/.test(ausgewertet) && /^(#|rgb|hsl|oklch|oklab|lab|lch|color|[a-z]+$)/i.test(ausgewertet)) { wert = zuHex(w); art = wert ? artVon(name, wert) : null; }
    if (art && wert !== null) tokens.push({ name, art, wert });
  }
  // Nutzung der sichtbaren Elemente.
  const sichtbar = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return e.checkVisibility() && r.width > 1 && r.height > 1 && s.visibility !== "hidden" && Number(s.opacity) > 0.05 && !e.closest("[hidden],[aria-hidden=true]"); };
  const sel = (e) => e.id ? `#${e.id}` : e.tagName.toLowerCase() + (e.classList[0] ? `.${e.classList[0]}` : "");
  const box = (e) => { const r = e.getBoundingClientRect(); return { x: Math.round(r.left + scrollX), y: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height) }; };
  const nutzung = { farbe: new Map(), radius: new Map(), schrift: new Map(), abstand: new Map(), schatten: new Map() };
  const merke = (art, wert, e) => { if (wert === null || wert === undefined) return; const m = nutzung[art]; const x = m.get(wert) || { wert, anzahl: 0, beispiele: [] }; x.anzahl++; if (x.beispiele.length < 3) x.beispiele.push({ selektor: sel(e), text: (e.innerText || e.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 30), box: box(e) }); m.set(wert, x); };
  const alle = [...document.querySelectorAll("body *")].slice(0, 3000).filter((e) => e !== probe && !/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|svg|path|g|defs|BR|HTML|BODY)$/i.test(e.tagName) && sichtbar(e));
  for (const e of alle) {
    const s = getComputedStyle(e);
    const text = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (text) { merke("farbe", zuHex(s.color), e); merke("schrift", Math.round(parseFloat(s.fontSize) * 10) / 10, e); }
    merke("farbe", zuHex(s.backgroundColor), e);
    if (parseFloat(s.borderTopWidth) > 0 && s.borderTopStyle !== "none") merke("farbe", zuHex(s.borderTopColor), e);
    const r = parseFloat(s.borderTopLeftRadius); if (r > 0 && r < 400 && !s.borderTopLeftRadius.includes("%")) merke("radius", Math.round(r * 10) / 10, e);
    for (const w of [s.paddingTop, s.paddingLeft, s.rowGap, s.columnGap]) { const v = parseFloat(w); if (v > 2 && v < 200) merke("abstand", Math.round(v * 10) / 10, e); }
    merke("schatten", schattenText(s.boxShadow), e);
  }
  probe.remove();
  return { tokens, nutzung: Object.fromEntries(Object.entries(nutzung).map(([a, m]) => [a, [...m.values()]])) };
}

/**
 * Barrierefreiheit mit axe-core (WCAG 2.2 A/AA), Meldungen auf Deutsch. Liefert je verletzter Regel
 * id, Wirkung, Hilfe-Text, Link und bis zu 6 Stellen. Scheitert die Prüfung, null.
 * Immer das eigene axe-core, nie eines der Seite; Regeltexte kommen aus dem Paket, nicht aus der Seite.
 */
export async function axePruefen(page) {
  try {
    const { createRequire } = await import("node:module");
    const req = createRequire(import.meta.url);
    const deutsch = JSON.parse((await import("node:fs")).readFileSync(req.resolve("axe-core/locales/de.json"), "utf8"));
    const regeln = new Map(req("axe-core").getRules().map((x) => [x.ruleId, { hilfe: deutsch.rules[x.ruleId]?.help || x.help, beschreibung: deutsch.rules[x.ruleId]?.description || x.description, link: `${x.helpUrl}&lang=de` }]));
    // axe läuft in einem eigenen Funktionsrahmen: Die Seite kann es nicht über window.axe, module oder define austauschen.
    const quelle = (await import("node:fs")).readFileSync(req.resolve("axe-core/axe.min.js"), "utf8");
    const verletzt = await page.evaluate(`(async () => {
      // Die Messmarken würden sonst in den Selektoren von axe auftauchen.
      for (const m of document.querySelectorAll("[data-tp-ziel]")) m.removeAttribute("data-tp-ziel");
      const vorher = Object.getOwnPropertyDescriptor(window, "axe"), module = { exports: {} };
      (function (module, exports, define) {${quelle}
      }).call(window, module, module.exports, undefined);
      try { if (vorher) Object.defineProperty(window, "axe", vorher); else delete window.axe; } catch {}
      return (${axeAuswerten})(module.exports);
    })()`);
    return axeErgebnisPruefen(verletzt, regeln);
  } catch { return null; }
}

const AXE_WIRKUNG = ["critical", "serious", "moderate", "minor"];
/** Ergebnis aus der Seite: nur bekannte Regeln und Werte, begrenzte Mengen; Regeltexte stammen aus dem Paket. */
export function axeErgebnisPruefen(verletzt, regeln) {
  const zahl = (x) => (Number.isFinite(x) ? Math.round(x) : 0);
  return verletzt.filter((v) => regeln.has(v?.id)).slice(0, regeln.size).map((v) => ({
    id: v.id, wirkung: AXE_WIRKUNG.includes(v.wirkung) ? v.wirkung : "minor", anzahl: Math.max(0, zahl(v.anzahl)),
    stellen: (Array.isArray(v.stellen) ? v.stellen : []).slice(0, 6).map((s) => ({ selektor: String(s?.selektor ?? "").slice(0, 80), text: String(s?.text ?? "").slice(0, 30), box: s?.box ? { x: zahl(s.box.x), y: zahl(s.box.y), w: zahl(s.box.w), h: zahl(s.box.h) } : null })),
    ...regeln.get(v.id),
  }));
}

/** Läuft in der Seite, mit dem eigenen axe als Argument. */
async function axeAuswerten(axe) {
      const r = await axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] }, resultTypes: ["violations"] });
      return r.violations.map((v) => ({ id: v.id, wirkung: v.impact, anzahl: v.nodes.length,
        stellen: v.nodes.slice(0, 6).map((n) => { const e = document.querySelector(n.target[0]); const q = e?.getBoundingClientRect(); return { selektor: String(window.__leifui_sel?.get(e) || n.target[0]).slice(0, 80), text: (e?.innerText || e?.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 30), box: q && q.width ? { x: Math.round(q.left + scrollX), y: Math.round(q.top + scrollY), w: Math.round(q.width), h: Math.round(q.height) } : null }; }) }));
}

/** Wartet, bis einmalige Animationen (Startbildschirm, Einblenden) fertig sind, höchstens 2,5 s. */
export async function ruhigWarten(page, hoechstensMs = 2500) {
  await page.evaluate((hoechstens) => Promise.race([
    Promise.all((document.getAnimations?.() || []).filter((a) => a.effect?.getTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
    new Promise((ok) => setTimeout(ok, hoechstens)),
  ]), hoechstensMs).catch(() => {});
}

/**
 * Gestaltung, Aufmerksamkeit, Unordnung und Layout der geöffneten Seite in einem Schritt (vor den Aufgaben,
 * die die Seite verändern). Liefert auch die Bildschirmfotos für das markierte Bild.
 */
export async function designErfassen(page, ansichtPng = null, { tokens = null } = {}) {
  const ansicht = ansichtPng || await page.screenshot();
  const gestaltung = await page.evaluate(gestaltungMessen).catch(() => null);
  // Soll-Abgleich: Tokens der Seite (oder aus --tokens) und ihre tatsächliche Nutzung.
  const tok = await page.evaluate(tokenNutzungMessen, [tokens, TOKEN_ART_QUELLTEXT]).catch(() => null);
  if (gestaltung && tok) Object.assign(gestaltung, tok, { tokensErraten: !tokens });
  // Mitten, Kanten und Raster (ausrichtung-regeln.mjs entscheidet, was davon hier Sinn ergibt).
  if (gestaltung) gestaltung.ausrichtung = await page.evaluate(ausrichtungMessen).catch(() => null);
  const klein = await pixel(page, ansicht, 200);
  const vw = page.viewportSize()?.width || await page.evaluate(() => innerWidth), vh = page.viewportSize()?.height || await page.evaluate(() => innerHeight);
  const karte = aufmerksamkeitsKarte(klein.px, klein.breite, klein.hoehe);
  const boxen = gestaltung?.boxen || [];
  const design = { unordnung: subbandEntropie(klein.px, klein.breite, klein.hoehe), hintergrundEntropie: hintergrundEntropie(klein.px, klein.breite, klein.hoehe, boxen, vw, vh), layout: layoutMetriken(boxen, vw, vh), blick: blickZiele(blickverlauf(karte, 12), boxen, vw, vh, 5), stil: stilErkennen(gestaltung) };
  if (tok?.tokens.length) { const ab = tokenAbgleich(tok.tokens, tok.nutzung, { erraten: !tokens }); design.tokens = { anzahl: tok.tokens.length, arten: Object.fromEntries(Object.keys(TOKEN_ARTEN).map((a) => [a, tok.tokens.filter((x) => x.art === a).length])), treue: ab.treue, quelle: tokens ? "datei" : "seite" }; }
  if (gestaltung) delete gestaltung.boxen;
  const hoeheSeite = await page.evaluate(() => document.documentElement.scrollHeight).catch(() => vh);
  const seite = await page.screenshot({ fullPage: true, clip: { x: 0, y: 0, width: vw, height: Math.min(hoeheSeite, vh * 3) } }).catch(() => ansicht);
  return { gestaltung, weissraum: weissraumAnteil(klein.px), design, karte, ansicht, seite, vw, vh };
}

/**
 * Zeichnet im Browser auf ein Bildschirmfoto: Aufmerksamkeit als Wärmebild mit nummerierten Blickpunkten
 * oder nummerierte Rahmen um Befundstellen. Koordinaten in CSS-Pixeln; skaliert auf die Bildbreite.
 */
export async function bildZeichnen(page, png, { cssBreite, karte = null, blick = [], marken = [], ausschnitt = null }) {
  const b64 = await page.evaluate(async ([daten, cssBreite, karte, blick, marken, ausschnitt]) => {
    const bild = new Image(); bild.src = `data:image/png;base64,${daten}`; await bild.decode();
    const c = document.createElement("canvas"); c.width = bild.width; c.height = bild.height;
    const k = c.getContext("2d"); k.drawImage(bild, 0, 0);
    const s = bild.width / cssBreite;
    if (karte) {
      const w = karte.breite, h = karte.hoehe, z = document.createElement("canvas"); z.width = w; z.height = h;
      const zk = z.getContext("2d"), d = zk.createImageData(w, h);
      for (let i = 0; i < w * h; i++) { const v = karte.werte[i]; d.data[i * 4] = 255; d.data[i * 4 + 1] = Math.round(220 * (1 - v)); d.data[i * 4 + 2] = 0; d.data[i * 4 + 3] = Math.round(170 * Math.max(0, v - 0.15) / 0.85); }
      zk.putImageData(d, 0, 0);
      k.imageSmoothingEnabled = true; k.drawImage(z, 0, 0, w, h, 0, 0, bild.width, bild.width * h / w);
    }
    const gs = Math.max(s, bild.width / 600);
    const nummer = (x, y, n, farbe) => { const r = 13 * gs; k.beginPath(); k.arc(x, y, r, 0, Math.PI * 2); k.fillStyle = farbe; k.fill(); k.lineWidth = 2 * gs; k.strokeStyle = "#fff"; k.stroke(); k.fillStyle = "#fff"; k.font = `bold ${(String(n).length > 1 ? 11 : 14) * gs}px sans-serif`; k.textAlign = "center"; k.textBaseline = "middle"; k.fillText(String(n), x, y + 0.5); };
    k.lineWidth = 3 * s; k.strokeStyle = "rgba(20,20,20,0.85)";
    if (blick.length > 1) { k.beginPath(); blick.forEach((p, i) => (i ? k.lineTo(p.x * s, p.y * s) : k.moveTo(p.x * s, p.y * s))); k.stroke(); }
    for (const p of blick) nummer(p.x * s, p.y * s, p.nr, "#1d4ed8");
    const farben = { hoch: "#dc2626", mittel: "#ea580c", niedrig: "#ca8a04" };
    for (const m of marken) {
      k.lineWidth = 3 * s; k.strokeStyle = farben[m.schwere] || "#dc2626"; k.setLineDash([8 * s, 4 * s]);
      k.strokeRect(m.x * s, m.y * s, Math.max(6, m.w * s), Math.max(6, m.h * s)); k.setLineDash([]);
      if (m.nr != null) nummer(Math.max(14 * s, m.x * s), Math.max(14 * s, m.y * s), m.nr, farben[m.schwere] || "#dc2626");
    }
    if (ausschnitt) {
      const x = Math.max(0, ausschnitt.x * s), y = Math.max(0, ausschnitt.y * s), w = Math.min(ausschnitt.w * s, c.width - x), h = Math.min(ausschnitt.h * s, c.height - y);
      if (w < 1 || h < 1) return null;
      const a = document.createElement("canvas"); a.width = w; a.height = h; a.getContext("2d").drawImage(c, x, y, w, h, 0, 0, w, h);
      return a.toDataURL("image/png").split(",")[1];
    }
    return c.toDataURL("image/png").split(",")[1];
  }, [png.toString("base64"), cssBreite, karte ? { breite: karte.breite, hoehe: karte.hoehe, werte: Array.from(karte.karte, (v) => Math.round(v * 1000) / 1000) } : null, blick, marken, ausschnitt]);
  return b64 ? Buffer.from(b64, "base64") : null;
}

/**
 * Nach dem Bewerten: konkrete Korrekturen, Befundstellen (b.stellen) und die zwei Bilder
 * „markiert“ (nummerierte Befunde auf der Seite) und „blick“ (Wärmebild und Blickverlauf).
 */
export async function designAuswerten(page, erfasst, ergebnis, ziele = []) {
  const korr = korrekturen(erfasst.gestaltung);
  const marken = [];
  ergebnis.befunde.forEach((b, i) => {
    b.stellen = stellenFuer(b, { ziele, gestaltung: erfasst.gestaltung, korr });
    for (const s of b.stellen) marken.push({ ...s, nr: i + 1, schwere: b.schwere });
  });
  const markiert = marken.length ? await bildZeichnen(page, erfasst.seite, { cssBreite: erfasst.vw, marken }) : null;
  const blick = await bildZeichnen(page, erfasst.ansicht, { cssBreite: erfasst.vw, karte: erfasst.karte, blick: erfasst.design.blick });
  // Ausschnitt um die erste Stelle der klaren Probleme (Rahmen mit Abstand, ohne Nummer, damit nichts verdeckt ist), für „Das Wichtigste“ im Bericht.
  const ausschnitte = {};
  for (const b of ergebnis.befunde) {
    const s = b.stellen[0];
    if (!s || !istKlar(b) || ausschnitte[b.art]) continue;
    const w = Math.min(erfasst.vw, Math.max(390, s.w + 80)), x = Math.min(Math.max(0, s.x + s.w / 2 - w / 2), erfasst.vw - w);
    const bild = await bildZeichnen(page, erfasst.seite, { cssBreite: erfasst.vw, marken: b.stellen.map((m) => ({ x: m.x - 6, y: m.y - 6, w: m.w + 12, h: m.h + 12, nr: null, schwere: b.schwere })), ausschnitt: { x, y: Math.max(0, s.y - 70), w, h: Math.min(s.h, 260) + 140 } });
    if (bild) ausschnitte[b.art] = bild;
  }
  return { korrekturen: korr, markiert, blick, ausschnitte };
}

/** Erster Eindruck der schon geöffneten Seite: Fenster kurz auf 1024 × 768 wie im Paper, danach zurück. */
export async function eindruckSeite(page) {
  const vorher = page.viewportSize();
  await page.setViewportSize({ width: REINECKE_BREITE, height: REINECKE_HOEHE });
  await page.waitForTimeout(300);
  try {
    const dom = await page.evaluate(eindruckDom);
    const { px, breite, hoehe } = await pixel(page, await page.screenshot(), REINECKE_BREITE / 2);
    const merkmale = reineckeMerkmale(px, breite, hoehe, dom);
    return { ...reineckeModell(merkmale), merkmale, typ: dom.typ };
  } finally { if (vorher) await page.setViewportSize(vorher); await page.waitForTimeout(200); }
}

/**
 * Lädt eine Adresse und wartet, bis sie ruhig ist: Netz still (höchstens 1,5 s), Cookie-Hinweis
 * sparsam weggeklickt, einmalige Animationen fertig. Ersetzt feste Wartezeiten. Liefert, ob ein Hinweis geklickt wurde.
 */
export async function seiteBereit(page, url) {
  netzBeobachten(page);
  await page.goto(url, { waitUntil: "load", timeout: 30000 });
  return seiteBeruhigen(page);
}

/** Wartet nach dem Laden, bis die Seite ruhig ist, und schließt einen Cookie-Hinweis (ohne neu zu laden). */
export async function seiteBeruhigen(page) {
  await netzRuhig(page, { hoechstensMs: 1500 });
  const banner = await bannerSchliessen(page);
  await ruhigWarten(page);
  return banner;
}

// ── Netz: offene Anfragen zählen statt pauschal zu warten ────────────────
const NETZ = new WeakMap();
/** Zählt offene Anfragen der Seite (einmal je Seite, vor dem Laden aufrufen). */
export function netzBeobachten(page) {
  if (NETZ.has(page)) return NETZ.get(page);
  const n = { offen: 0, zuletzt: Date.now() };
  const zu = () => { n.offen = Math.max(0, n.offen - 1); n.zuletzt = Date.now(); };
  page.on("request", () => { n.offen++; n.zuletzt = Date.now(); });
  page.on("requestfinished", zu);
  page.on("requestfailed", zu);
  NETZ.set(page, n);
  return n;
}
/** Bis keine Anfrage mehr offen ist und stillMs lang keine neue kam; höchstens hoechstensMs. */
export async function netzRuhig(page, { stillMs = 200, hoechstensMs = 1500 } = {}) {
  const n = NETZ.get(page);
  if (!n) { await Promise.race([page.waitForLoadState("networkidle").catch(() => {}), page.waitForTimeout(hoechstensMs)]); return; }
  const ende = Date.now() + hoechstensMs;
  while (Date.now() < ende) {
    if (n.offen === 0 && Date.now() - n.zuletzt >= stillMs) return;
    await page.waitForTimeout(50);
  }
}

/**
 * Lädt eine Adresse bis zum load-Ereignis und bildet einen Fingerabdruck aus allen Antworten derselben
 * Herkunft (Adresse, Status, Inhalt). Gleicher Fingerabdruck = gleicher Code und gleiche Daten → Cache.
 */
export async function ladenMitFingerabdruck(page, url) {
  const { createHash } = await import("node:crypto");
  netzBeobachten(page);
  const herkunft = new URL(url).origin, teile = [];
  const sammeln = (r) => { try { if (new URL(r.url()).origin !== herkunft) return; } catch { return; } const pfad = r.url().slice(herkunft.length); teile.push(r.body().then((b) => `${pfad}|${r.status()}|${createHash("sha1").update(b).digest("hex")}`).catch(() => `${pfad}|${r.status()}|-`)); };
  page.on("response", sammeln);
  await page.goto(url, { waitUntil: "load", timeout: 30000 });
  await netzRuhig(page, { stillMs: 150, hoechstensMs: 1000 });
  page.off("response", sammeln);
  const liste = (await Promise.all(teile)).sort();
  return createHash("sha1").update(liste.join("\n")).digest("hex").slice(0, 20);
}

export async function eindruckMessen(browser, url, { cache = null } = {}) {
  const kontext = await browser.newContext({ viewport: { width: REINECKE_BREITE, height: REINECKE_HOEHE }, locale: "de-DE", bypassCSP: true });
  const page = await kontext.newPage();
  try {
    // Mit Cache: unveränderte Seite (gleicher Fingerabdruck) → gespeicherter Eindruck.
    if (cache) {
      const fp = await ladenMitFingerabdruck(page, url);
      const alt = await cache.lesen(fp);
      if (alt) return { ...alt, ausCache: true };
      await seiteBeruhigen(page);
      const dom = await page.evaluate(eindruckDom);
      const png = await page.screenshot();
      const { px, breite, hoehe } = await pixel(page, png, REINECKE_BREITE / 2);
      const merkmale = reineckeMerkmale(px, breite, hoehe, dom);
      const e = { ...reineckeModell(merkmale), merkmale, typ: dom.typ, png };
      await cache.schreiben(fp, e);
      return e;
    }
    await seiteBereit(page, url);
    const dom = await page.evaluate(eindruckDom);
    const png = await page.screenshot();
    const { px, breite, hoehe } = await pixel(page, png, REINECKE_BREITE / 2);
    const merkmale = reineckeMerkmale(px, breite, hoehe, dom);
    return { ...reineckeModell(merkmale), merkmale, typ: dom.typ, png };
  } finally { await kontext.close(); }
}

/** Klickt einen Cookie-Hinweis mit der sparsamsten Möglichkeit weg (nie „Akzeptieren“). Liefert true, wenn geklickt. */
export async function bannerSchliessen(page) {
  const muster = BANNER_ABLEHNEN.source;
  const i = await page.evaluate((m) => {
    const re = new RegExp(m, "i");
    // Nur im Cookie-Hinweis klicken: „Ablehnen“ kann in der App selbst Daten ändern.
    // Halbdurchsichtiger Schleier: eine Hinweiswand über der Seite, keine App-Hülle.
    const schleier = (v) => { const s = getComputedStyle(v), a = Number(s.backgroundColor.match(/(?:,|\/)\s*([\d.]+)\)$/)?.[1]); return (a > 0.05 && a < 0.96) || (s.backdropFilter || "none") !== "none"; };
    const gross = (q) => q.width * q.height >= 0.7 * innerWidth * innerHeight;
    const imHinweis = (e, text) => {
      if (/cookie/i.test(text)) return true; // „Cookies ablehnen“ kann nichts anderes meinen.
      for (let v = e.parentElement; v && v !== document.body && v !== document.documentElement; v = v.parentElement) {
        if (/cookie|consent|gdpr|dsgvo|onetrust|didomi|truste|usercentrics|klaro|borlabs|cmpbox|cmpwrapper|qc-cmp|cc-(banner|window)/i.test(`${v.id} ${v.getAttribute("class") || ""} ${v.getAttribute("aria-label") || ""}`)) return true;
        // Dialog, Leiste oder Fenster über der Seite; eine bildschirmfüllende App-Hülle ist keiner.
        const r = v.getBoundingClientRect();
        const kasten = v.matches("dialog, [role=dialog], [role=alertdialog]") || (/fixed|sticky/.test(getComputedStyle(v).position)
          && (!gross(r) || schleier(v) || [...v.children].some((c) => gross(c.getBoundingClientRect()) && schleier(c))));
        if (kasten && /cookie|einwillig|consent/i.test(v.textContent || "")) return true;
      }
      return false;
    };
    const text = (e) => (e.innerText || e.value || e.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ");
    const k = [...document.querySelectorAll("button, a, [role=button], input[type=button], input[type=submit]")]
      .find((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && re.test(text(e)) && imHinweis(e, text(e)); });
    if (!k) return false;
    k.setAttribute("data-tp-banner", "1");
    return true;
  }, muster).catch(() => false);
  if (!i) return false;
  await page.locator("[data-tp-banner]").first().click({ timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(600);
  return true;
}

/**
 * Simuliert eine Aufgabe nach dem Suchmodell (suchSchritt): Die Persona überfliegt die Seite in der Reihenfolge,
 * die sie aus anderen Seiten kennt, nimmt das erste deutlich passende Element und geht zurück, wenn sie in
 * einer Sackgasse landet (Umweg).
 */
/** Nach Laden oder Klick: bis das Netz still ist (höchstens netzMs) und Übergänge fertig sind (höchstens 1,5 s). */
async function nachAktionWarten(page, netzMs = 700) {
  await page.waitForTimeout(60);
  await netzRuhig(page, { stillMs: 150, hoechstensMs: netzMs });
  await ruhigWarten(page, 1500);
}

export async function aufgabeSimulieren(page, startUrl, aufgabe, persona, geraet, { zuruecksetzen = null } = {}) {
  const woerter = aufgabe.toLowerCase().split(/\s+/).filter(Boolean);
  const gefunden = new Set(), schritte = [], besucht = new Set();
  const ueberfliegen = UEBERFLIEGEN_S * (wert(persona, "fittsFaktor") ?? 1); // Ältere überfliegen langsamer wie sie zeigen
  let zeit = 0, maus = null, ergebnis = "verloren", angesehen = 0, umwege = 0;
  // In UI-Tests setzt der Test selbst zurück (z. B. App mit Testdaten öffnen), sonst neu laden.
  netzBeobachten(page);
  if (zuruecksetzen) await zuruecksetzen();
  else await page.goto(startUrl, { waitUntil: "load", timeout: 30000 }).catch(() => {});
  await nachAktionWarten(page, 1500);
  if (await bannerSchliessen(page)) { zeit += 2; schritte.push({ text: "Cookie-Hinweis abgelehnt", name: "", faktor: 1, einstieg: false }); }
  for (let n = 0; n < 8; n++) {
    await page.waitForLoadState("load").catch(() => {});
    const m = await page.evaluate(seiteMessen).catch(() => null);
    if (!m) break;
    maus ||= { x: m.vw / 2, y: m.vh / 2 };
    const offen = woerter.filter((x) => !gefunden.has(x));
    const ziele = m.ziele.filter((z) => !z.fremd && !tabu(z) && !besucht.has(`${z.text}|${z.name}|${z.hinweis}`));
    const schritt = suchSchritt(ziele, offen, { vh: m.vh, ueberfliegen });
    angesehen += schritt.angesehen;
    zeit += schritt.zeit;
    let z = schritt.ziel, einstieg = false, menue = false;
    if (!z) {
      // Sackgasse nach einem Klick: zurück und anders weitersuchen (Umweg).
      if (schritte.some((s) => !s.einstieg && !s.menue && s.text !== "Cookie-Hinweis abgelehnt") && umwege < 2) {
        await page.goBack({ waitUntil: "load", timeout: 15000 }).catch(() => {});
        await nachAktionWarten(page);
        zeit += 2; umwege++;
        schritte.push({ text: "← zurück", name: "", faktor: 1, einstieg: false });
        continue;
      }
      // Kein Duft: erst das Menü öffnen (Apps), sonst einmal über den deutlichsten Einstiegslink hineingehen (Startseiten).
      const name = (x) => `${x.text} ${x.name}`.trim();
      z = !schritte.some((s) => s.menue) && ziele.find((x) => !x.feld && (MENUE.test(x.text.trim()) || MENUE.test(x.name.trim())));
      if (z) menue = true;
      else z = !schritte.some((s) => s.einstieg) && ziele.filter((x) => x.tag === "a" && EINSTIEG.test(name(x))).sort((a, c) => c.w * c.h - a.w * a.h)[0];
      if (!z) break;
      einstieg = !menue;
    }
    const bezeichnung = `${z.text} ${z.name}`.toLowerCase();
    const faktor = schritt.deutlich ? 1 : z.text ? 1.6 : 2.5; // deutlich / nur Synonym / nur Symbol
    const mitte = { x: z.x + z.w / 2, y: Math.min(z.y + z.h / 2, m.vh / 2) }; // nach dem Scrollen etwa Bildschirmmitte
    zeit += zeigezeit(Math.hypot(mitte.x - maus.x, mitte.y - maus.y), Math.min(z.w, z.h), { eingabe: geraet.eingabe, sigmaMm: wert(persona, "fingerUngenauigkeitMm"), faktor: wert(persona, "fittsFaktor") ?? 1 });
    maus = mitte;
    for (const x of woerter) if (duft(z, [x]) > 0) gefunden.add(x);
    besucht.add(`${z.text}|${z.name}|${z.hinweis}`);
    schritte.push({ text: z.text, name: z.name, ort: z.ort, faktor, einstieg, menue });
    // „Jetzt buchen“ als Schaltfläche löst oft sofort aus; als Link führt es nur zum Formular.
    if (GEFAEHRLICH.test(bezeichnung) || (!z.link && /jetzt buchen|verbindlich (buchen|reservieren|anmelden)|jetzt verbindlich|book now|confirm booking|buchung bestätig/i.test(bezeichnung)) || z.typ === "submit") { ergebnis = gefunden.size === woerter.length ? "gefunden (letzter Klick ausgelassen)" : "abgebrochen (Klick ausgelassen)"; break; }
    if (gefunden.size === woerter.length) { ergebnis = umwege ? `gefunden (Umweg)` : "gefunden"; break; }
    if (z.feld) continue; // Felder werden nicht ausgefüllt
    // Links in einen neuen Tab folgt ein Mensch einfach dorthin; hier im selben Tab.
    if (z.href) await page.goto(z.href, { waitUntil: "load", timeout: 30000 }).catch(() => {});
    else await page.locator(`[data-tp-ziel="${z.i}"]`).click({ timeout: 3000 }).catch(() => {});
    await nachAktionWarten(page);
    if (new URL(page.url()).origin !== new URL(startUrl).origin) { ergebnis = "verlässt die Seite"; break; }
  }
  return { aufgabe, ergebnis: ergebnis.startsWith("gefunden") || ergebnis === "verlässt die Seite" || ergebnis.startsWith("abgebrochen") ? ergebnis : "verloren", schritte, angesehen, umwege, zeit: Math.round(zeit * 10) / 10 };
}
