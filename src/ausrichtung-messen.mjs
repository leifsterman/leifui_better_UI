// LeifUI Ausrichtung – Messung und Zeichnen im Browser. Beide Funktionen sind in sich geschlossen (kein Import,
// keine äußeren Namen), damit page.evaluate() und die Studio-Bridge denselben Quelltext nutzen.
// Bewertet wird hier nichts: Regeln und Sinnfrage stehen in ausrichtung-regeln.mjs.

/**
 * Läuft im Browser. Misst, wo Dinge wirklich sitzen: sichtbare Tinte von Symbolen (Pfade statt SVG-Kasten),
 * Zeichen und Wörtern (Schriftmaße statt Zeilenkasten) gegen die Fläche, in der sie stehen; dazu Reihen,
 * Serien, Flächen mit Innenabstand, Eingabefelder und Rasterspuren. Koordinaten in CSS-Pixeln der Seite.
 */
export function ausrichtungMessen() {
  const vw = document.documentElement.clientWidth || innerWidth, vh = innerHeight;
  const r1 = (v) => Math.round(v * 10) / 10;
  const px = (v) => parseFloat(v) || 0;
  const eigen = (e) => Boolean(e.closest?.("[id^='__leifui_']"));
  const stile = new Map();
  const stil = (e) => { let s = stile.get(e); if (!s) { s = getComputedStyle(e); stile.set(e, s); } return s; };
  const rechteck = (r) => ({ x: r1(r.left + scrollX), y: r1(r.top + scrollY), w: r1(r.width), h: r1(r.height) });
  const sichtbar = (e) => {
    const r = e.getBoundingClientRect();
    if (e.checkVisibility?.() === false || r.width < 2 || r.height < 2 || r.bottom + scrollY < 0 || r.right <= 0 || r.left >= vw) return false;
    const s = stil(e);
    if (s.visibility === "hidden" || s.display === "none" || Number(s.opacity) < 0.05) return false;
    return !e.closest("[hidden],dialog:not([open])") && !eigen(e);
  };
  // Was unter einem Dialog, Startbild oder einer Leiste liegt, sieht gerade niemand: nicht messen.
  const modal = [...document.querySelectorAll("dialog[open],[role=dialog][aria-modal=true],[role=alertdialog][aria-modal=true]")].filter((d) => {
    if (!sichtbar(d) || d.matches("dialog") && !d.matches(":modal") && d.getAttribute("aria-modal") !== "true") return false;
    const r = d.getBoundingClientRect(), oben = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)));
    return Boolean(oben) && d.contains(oben);
  }).at(-1) || null;
  let verdeckt = 0;
  const frei = (e) => {
    const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight || stil(e).pointerEvents === "none") return true;
    const oben = document.elementFromPoint(x, y);
    if (!oben || eigen(oben) || e.contains(oben) || oben.contains(e)) return true;
    verdeckt++; return false;
  };
  const klassenVon = (e) => [...(e.classList || [])].filter((c) => !/^(is|has|js)-/.test(c) && /^[a-z_][\w-]*$/i.test(c));
  const klasse = (e) => e.tagName.toLowerCase() + klassenVon(e).slice(0, 2).map((c) => `.${c}`).join("");
  const eindeutig = (s) => { try { return document.querySelectorAll(s).length === 1; } catch { return false; } };
  /** Selektor, der genau dieses Element trifft (Korrekturen dürfen nie ein anderes Element verschieben). */
  const selektor = (e) => {
    if (e.id && /^[a-z][\w-]*$/i.test(e.id) && eindeutig(`#${e.id}`)) return `#${e.id}`;
    const teile = [];
    for (let k = e; k && k.nodeType === 1 && k !== document.documentElement; k = k.parentElement) {
      if (k !== e && k.id && /^[a-z][\w-]*$/i.test(k.id)) { teile.unshift(`#${k.id}`); break; }
      let t = klasse(k);
      const gleich = k.parentElement ? [...k.parentElement.children].filter((x) => x.tagName === k.tagName) : [];
      if (gleich.length > 1) t += `:nth-of-type(${gleich.indexOf(k) + 1})`;
      teile.unshift(t);
      if (eindeutig(teile.join(" > "))) break;
    }
    return teile.join(" > ");
  };
  const durchsichtig = (c) => !c || c === "transparent" || /^(rgb|hsl)a\([^)]*,\s*0\)$|\/\s*0%?\)$/.test(c);
  /** Eigene sichtbare Fläche: Füllung, Rahmen rundum oder Schatten. Nur dann sieht man eine Mitte. */
  const hatFlaeche = (e) => {
    const s = stil(e);
    if (s.boxShadow && s.boxShadow !== "none") return true;
    const raender = ["Top", "Right", "Bottom", "Left"].filter((k) => px(s[`border${k}Width`]) > 0 && s[`border${k}Style`] !== "none" && !durchsichtig(s[`border${k}Color`]));
    if (raender.length >= 3) return true;
    if (s.backgroundImage && s.backgroundImage !== "none") return true;
    if (durchsichtig(s.backgroundColor)) return false;
    for (let k = e.parentElement; k; k = k.parentElement) { const b = stil(k).backgroundColor; if (!durchsichtig(b)) return b !== s.backgroundColor; }
    return s.backgroundColor !== "rgb(255, 255, 255)";
  };
  const innenkasten = (e) => {
    const r = e.getBoundingClientRect(), s = stil(e);
    const l = px(s.borderLeftWidth), o = px(s.borderTopWidth);
    return { left: r.left + l, top: r.top + o, right: r.right - px(s.borderRightWidth), bottom: r.bottom - px(s.borderBottomWidth) };
  };

  // ── Sichtbare Tinte ──
  const ctx = document.createElement("canvas").getContext("2d");
  const GEOMETRIE = "path,circle,rect,line,polyline,polygon,ellipse,use,text,image";
  function svgTinte(svg) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, masse = 0, mx = 0, my = 0, linie = false, gefuellt = false;
    const formen = [...svg.querySelectorAll(GEOMETRIE)].filter((f) => !f.closest("defs,clipPath,mask,symbol,pattern,marker")).slice(0, 24);
    for (const f of formen) {
      const s = getComputedStyle(f);
      if (s.display === "none" || s.visibility === "hidden" || Number(s.opacity) < 0.05) continue;
      const fuell = s.fill !== "none" && !durchsichtig(s.fill) && Number(s.fillOpacity) > 0.05;
      const strich = s.stroke !== "none" && !durchsichtig(s.stroke) && px(s.strokeWidth) > 0 && Number(s.strokeOpacity) > 0.05;
      const sammel = /^(use|image|text)$/i.test(f.tagName);
      if (!fuell && !strich && !sammel) continue; // unsichtbare Hilfsflächen (Material-Icons: 24×24 ohne Füllung)
      let b, m; try { b = f.getBBox(); m = f.getScreenCTM(); } catch { continue; }
      if (!m || (b.width === 0 && b.height === 0)) continue;
      const halb = strich ? px(s.strokeWidth) / 2 : 0;
      const bx = b.x - halb, by = b.y - halb, bw = b.width + 2 * halb, bh = b.height + 2 * halb;
      if (strich && !fuell) linie = true; else gefuellt = true;
      const zu = (x, y) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
      for (const [x, y] of [zu(bx, by), zu(bx + bw, by), zu(bx, by + bh), zu(bx + bw, by + bh)]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      // Schwerpunkt: Form mit 18 × 18 Punkten abtasten (Pfeilspitzen und Dreiecke wiegen einseitig).
      const n = 18, zelle = (bw * bh * Math.abs(m.a * m.d - m.b * m.c)) / (n * n);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const x = bx + ((i + 0.5) / n) * bw, y = by + ((j + 0.5) / n) * bh;
        let drin = sammel;
        if (!drin) try { const p = new DOMPoint(x, y); drin = (fuell && f.isPointInFill(p)) || (strich && f.isPointInStroke(p)); } catch { drin = true; }
        if (drin) { const [sx, sy] = zu(x, y); masse += zelle; mx += sx * zelle; my += sy * zelle; }
      }
    }
    if (x1 <= x0 || y1 <= y0) return null;
    // Gefüllte Formen (Wiedergabe-Dreieck) dürfen ganz auf den Schwerpunkt rücken, Strichsymbole (Pfeil) nur halb.
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, g = linie ? 0.5 : 1;
    // In einer Reihe zählt manchmal der Kasten statt der Tinte: Eine Linie, die oben oder unten anschließt
    // (Baum, Verlauf), führt zur Nachbarzeile; eine Wortmarke steht auf ihrer Grundlinie (Unterlängen).
    const r = svg.getBoundingClientRect(), anschluss = !gefuellt && (y0 - r.top <= 0.6) !== (r.bottom - y1 <= 0.6);
    const kasten = anschluss || r.width >= r.height * 2.5 ? { top: r.top, height: r.height } : null;
    return { x0, y0, x1, y1, sx: masse ? cx + (mx / masse - cx) * g : cx, sy: masse ? cy + (my / masse - cy) * g : cy, art: "symbol", zeilen: 1, kasten };
  }
  function textTinte(knoten) {
    const roh = knoten.textContent.replace(/\s+/g, " ").trim();
    if (!roh) return null;
    const bereich = document.createRange(); bereich.selectNodeContents(knoten);
    // Aus der Seite geschobener Text (text-indent: -5000px) ist unsichtbar.
    const kaesten = [...bereich.getClientRects()].filter((r) => r.width > 0.5 && r.height > 1 && r.right + scrollX > 0 && r.bottom + scrollY > 0);
    if (!kaesten.length) return null;
    const e = knoten.parentElement, s = stil(e);
    const zeilen = new Set(kaesten.map((r) => Math.round(r.top / 3))).size;
    const x0 = Math.min(...kaesten.map((r) => r.left)), x1 = Math.max(...kaesten.map((r) => r.right));
    const y0 = Math.min(...kaesten.map((r) => r.top)), y1 = Math.max(...kaesten.map((r) => r.bottom));
    // Symbolschrift: Ein Name wie „search“ wird als ein einziges Zeichen gesetzt und ist kein Wort.
    const glyphe = /^[a-z0-9_]{3,}$/.test(roh) && /icon|symbol/i.test(s.fontFamily.split(",")[0]) && x1 - x0 <= px(s.fontSize) * 1.3;
    const zeichen = !glyphe && [...roh].length <= 2 && !/[\p{L}\p{N}]/u.test(roh);
    // Wie hoch ein Satzzeichen sitzt, bestimmt die Schrift („…“ steht absichtlich auf der Grundlinie).
    const grundlinie = !glyphe && /^[.,…‥_'"`´^°*“”„‘’‚·]+$/.test(roh);
    const basis = { x0, y0, x1, y1, sx: (x0 + x1) / 2, sy: (y0 + y1) / 2, art: glyphe ? "symbol" : zeichen ? "zeichen" : "wort", zeilen, schriftPx: px(s.fontSize), laenge: roh.length, grundlinie };
    if (zeilen > 1) return basis;
    ctx.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    if ("letterSpacing" in ctx) ctx.letterSpacing = s.letterSpacing === "normal" ? "0px" : s.letterSpacing;
    const t = s.textTransform === "uppercase" ? roh.toUpperCase() : s.textTransform === "lowercase" ? roh.toLowerCase() : roh;
    const einzeln = zeichen || glyphe, ganz = ctx.measureText(t), hoch = einzeln ? ganz : ctx.measureText("H");
    const schrift = ganz.fontBoundingBoxAscent + ganz.fontBoundingBoxDescent;
    if (!(schrift > 0)) return basis;
    const k = (y1 - y0) / schrift; // Skalierung durch transform
    if (k < 0.3 || k > 3) return basis;
    const grund = y0 + ganz.fontBoundingBoxAscent * k;
    const abstand = s.letterSpacing === "normal" ? 0 : px(s.letterSpacing) * k; // hängt unsichtbar am letzten Zeichen
    const links = einzeln ? x0 - ganz.actualBoundingBoxLeft * k : x0, rechts = einzeln ? x0 + ganz.actualBoundingBoxRight * k : x1 - abstand;
    const oben = grund - hoch.actualBoundingBoxAscent * k, unten = grund + hoch.actualBoundingBoxDescent * k;
    if (rechts <= links || unten <= oben) return basis;
    return { ...basis, x0: links, x1: rechts, y0: oben, y1: unten, sx: (links + rechts) / 2, sy: (oben + unten) / 2 };
  }
  /** Sichtbare Teile eines Elements. unbekannt = Pseudo-Elemente im Fluss, deren Lage der Browser nicht verrät. */
  function teileVon(wurzel, grenze = 12) {
    const teile = []; let unbekannt = false;
    const lauf = (e, schwebt) => {
      if (teile.length >= grenze || eigen(e)) return;
      const s = stil(e);
      if (s.display === "none" || s.visibility === "hidden" || Number(s.opacity) < 0.05) return;
      const r = e.getBoundingClientRect();
      if (e !== wurzel && s.display !== "contents" && (r.width <= 1.5 || r.height <= 1.5)) return; // nur für Vorleseprogramme
      const frei = schwebt || (e !== wurzel && /absolute|fixed/.test(s.position));
      if (e.tagName.toLowerCase() === "svg") { const t = svgTinte(e); if (t) teile.push({ ...t, el: e, frei }); return; }
      if (e.matches("img,canvas,video,picture")) { teile.push({ x0: r.left, y0: r.top, x1: r.right, y1: r.bottom, sx: (r.left + r.right) / 2, sy: (r.top + r.bottom) / 2, art: "bild", zeilen: 1, el: e, frei }); return; }
      // Kleine sichtbare Fläche (Zähler-Badge, Chip): sie ist der Inhalt, nicht nur die Ziffer darin.
      if (e !== wurzel && r.height <= 32 && r.width <= 96 && hatFlaeche(e)) { teile.push({ x0: r.left, y0: r.top, x1: r.right, y1: r.bottom, sx: (r.left + r.right) / 2, sy: (r.top + r.bottom) / 2, art: "flaeche", zeilen: 1, schriftPx: px(s.fontSize), el: e, frei }); return; }
      for (const p of ["::before", "::after"]) {
        const ps = getComputedStyle(e, p);
        if (ps.content && ps.content !== "none" && ps.content !== "normal" && ps.display !== "none" && !/absolute|fixed/.test(ps.position) && (ps.content !== '""' || px(ps.width) > 1)) unbekannt = true;
      }
      for (const k of e.childNodes) {
        if (k.nodeType === 1) lauf(k, frei);
        else if (k.nodeType === 3) { const t = textTinte(k); if (t) teile.push({ ...t, el: e, textknoten: true, frei }); }
      }
    };
    lauf(wurzel, false);
    const fest = teile.filter((t) => !t.frei);
    if (!fest.length) return { teile, unbekannt, daneben: false };
    // Frei Schwebendes auf gleicher Höhe neben dem Inhalt (Symbol im Feld, Bilderstapel) nimmt dort Platz ein.
    const u = vereint(fest), w = wurzel.getBoundingClientRect();
    const daneben = teile.some((t) => t.frei && (t.x1 <= u.x0 + 1 || t.x0 >= u.x1 - 1) && (t.x0 + t.x1) / 2 > w.left && (t.x0 + t.x1) / 2 < w.right && Math.min(t.y1, u.y1) - Math.max(t.y0, u.y0) >= Math.min(t.y1 - t.y0, u.y1 - u.y0) / 2);
    return { teile: fest, unbekannt, daneben };
  }
  const vereint = (teile) => {
    const u = { x0: Math.min(...teile.map((t) => t.x0)), y0: Math.min(...teile.map((t) => t.y0)), x1: Math.max(...teile.map((t) => t.x1)), y1: Math.max(...teile.map((t) => t.y1)) };
    const einzel = teile.length === 1 ? teile[0] : null;
    return { ...u, sx: einzel ? einzel.sx : (u.x0 + u.x1) / 2, sy: einzel ? einzel.sy : (u.y0 + u.y1) / 2 };
  };
  const tinteAus = (t) => ({ x0: r1(t.x0 + scrollX), y0: r1(t.y0 + scrollY), x1: r1(t.x1 + scrollX), y1: r1(t.y1 + scrollY), sx: r1(t.sx + scrollX), sy: r1(t.sy + scrollY) });
  const kastenAus = (k) => ({ x: r1(k.left + scrollX), y: r1(k.top + scrollY), w: r1(k.right - k.left), h: r1(k.bottom - k.top) });

  const alle = [...(modal || document.body).querySelectorAll("*")]
    .filter((e) => !/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|BR|OPTION)$/i.test(e.tagName) && !e.ownerSVGElement && e.getBoundingClientRect().top < vh * 3 && sichtbar(e) && frei(e)).slice(0, 4000);

  // ── Zusammenhang: was für ein Bereich ist das? Davon hängt ab, welche Hilfslinie Sinn ergibt. ──
  const FELD = "input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=submit]):not([type=button]):not([type=range]):not([type=file]):not([type=image]), textarea, select";
  const KNOPF = "button,[role=button],[role=tab],a[href],summary,input[type=submit],input[type=button]";
  const felderIn = (e) => [...e.querySelectorAll(FELD)].filter(sichtbar);
  const kontexte = new Map();
  function kontextVon(e) {
    if (kontexte.has(e)) return kontexte.get(e);
    const r = e.getBoundingClientRect(), s = stil(e), kinder = [...e.children].filter(sichtbar);
    let k = "karte";
    const worte = (e.innerText || "").split(/\s+/).length, felder = felderIn(e).length;
    const zeilig = kinder.length >= 2 && kinder.every((c) => Math.abs(c.getBoundingClientRect().top + c.getBoundingClientRect().height / 2 - r.top - r.height / 2) < r.height / 2);
    if (e.matches("table,[role=grid],[role=table]") || e.querySelector(":scope > table, :scope > [role=grid]")) k = "tabelle";
    else if (/grid/.test(s.display) && s.gridTemplateColumns.split(" ").filter((x) => /px$/.test(x)).length >= 2 && kinder.length >= 3) k = "raster";
    else if (r.height <= 96 && (e.matches("nav,header,footer,[role=toolbar],[role=tablist],[role=navigation]") || (zeilig && r.width > 200 && !felder))) k = "leiste";
    else if (felder && worte / felder < 60) k = "eingabe";
    else if (e.matches("article") || worte > 180 && e.querySelectorAll("p").length >= 3 && e.querySelectorAll(KNOPF).length < 6) k = "artikel";
    else if (e.matches("ul,ol,[role=list],[role=listbox]") || (kinder.length >= 4 && new Set(kinder.map(klasse)).size === 1)) k = "liste";
    kontexte.set(e, k); return k;
  }
  const bereichVon = (e) => { for (let k = e.parentElement; k && k !== document.body; k = k.parentElement) if (k.matches("form,article,nav,header,footer,table,dialog,[role=dialog],[role=toolbar],ul,ol") || hatFlaeche(k)) return k; return document.body; };

  // ── Bedienelemente und Abzeichen mit eigener Fläche: sitzt der Inhalt in der Mitte? ──
  const bedien = [];
  for (const e of alle) {
    if (bedien.length >= 260) break;
    const r = e.getBoundingClientRect();
    const knopf = e.matches(KNOPF);
    if (!knopf && !(r.width <= 72 && r.height <= 72 && r.width >= 14 && r.height >= 14 && !e.matches(`${FELD},input,svg,img,label,td,th`) && !e.querySelector(KNOPF))) continue;
    if (r.height > 140 || r.width > vw * 1.2 || !hatFlaeche(e) || e.matches("input")) continue;
    const { teile, unbekannt, daneben } = teileVon(e);
    if (!teile.length || unbekannt || teile.some((t) => t.art === "bild" && t.x1 - t.x0 > r.width * 0.8)) continue;
    const s = stil(e), kasten = innenkasten(e), u = vereint(teile);
    const inhalt = teile.length === 1 ? teile[0].art : "gemischt", erster = teile[0];
    // Liegt fremder Text auf derselben Fläche (Dauer, Zähler), macht der Inhalt dafür Platz: keine Mitte erwarten.
    const geteilt = [...(e.parentElement?.children || [])].some((g) => { if (g === e || !sichtbar(g)) return false; const b = g.getBoundingClientRect(); return b.width < r.width * 0.6 && b.left >= r.left && b.right <= r.right && b.top >= r.top && b.bottom <= r.bottom && Boolean(g.innerText?.trim() || g.querySelector("svg,img")); });
    bedien.push({
      selektor: selektor(e), klasse: klasse(e), knopf, geteilt: geteilt || daneben, grundlinie: teile.length === 1 && Boolean(erster.grundlinie), kontext: kontextVon(bereichVon(e)), box: rechteck(r), kasten: kastenAus(kasten), tinte: tinteAus(u), inhalt,
      zeilen: Math.max(...teile.map((t) => t.zeilen)), schriftPx: erster.schriftPx || 0,
      teile: teile.slice(0, 4).map((t) => ({ art: t.art, ...tinteAus(t) })),
      teilSelektor: teile.length === 1 && erster.el !== e ? selektor(erster.el) : null,
      teilRand: teile.length === 1 && erster.el !== e ? [stil(erster.el).marginTop, stil(erster.el).marginRight, stil(erster.el).marginBottom, stil(erster.el).marginLeft].map((v) => r1(px(v))) : null,
      stil: { display: s.display, textAlign: s.textAlign, justify: s.justifyContent, align: s.alignItems, richtung: s.flexDirection, polster: [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft].map((v) => r1(px(v))) },
    });
  }

  // Übereinander gestapelte Teile (Name über Beschreibung) sind zwei Zeilen, auch wenn jede einzeilig ist.
  const gestapelt = (teile) => teile.some((a) => teile.some((b) => b.y0 >= a.y1 - 1));
  // ── Reihen (nebeneinander) und Serien (Abstände und Größen gleichartiger Geschwister) ──
  const reihen = [], serien = [];
  for (const e of alle) {
    if (reihen.length >= 200 && serien.length >= 120) break;
    const s = stil(e), kinder = [...e.children].filter((k) => sichtbar(k) && !/absolute|fixed/.test(stil(k).position));
    if (kinder.length < 2 || kinder.length > 40) continue;
    const kr = kinder.map((k) => k.getBoundingClientRect()), r = e.getBoundingClientRect();
    const nebeneinander = kr.every((b, i) => !i || b.left >= kr[i - 1].right - 1) && Math.max(...kr.map((b) => b.top)) < Math.min(...kr.map((b) => b.bottom));
    if (reihen.length < 200 && nebeneinander && kinder.length <= 8 && r.height <= 120 && /flex|grid/.test(s.display)) {
      const glieder = kinder.map((k, i) => {
        const { teile, unbekannt } = teileVon(k, 8);
        const flaeche = hatFlaeche(k) || k.matches(`${FELD},input,img`);
        if (!teile.length && !flaeche) return null;
        const u = teile.length ? vereint(teile) : null, ganz = !flaeche && teile.length === 1 ? teile[0].kasten : null;
        return { selektor: selektor(k), art: flaeche ? "flaeche" : teile.length === 1 ? teile[0].art : "gemischt", zeilen: teile.length ? Math.max(...teile.map((t) => t.zeilen), gestapelt(teile) ? 2 : 1) : 1,
          // Aufbau gestapelter Glieder ohne Umbruch: gleich gebaute (Tab-Leiste) bleiben vergleichbar.
          stapel: gestapelt(teile) && teile.every((t) => t.zeilen === 1) ? teile.map((t) => t.art).join() : "", mitte: r1((flaeche ? kr[i].top + kr[i].height / 2 : ganz ? ganz.top + ganz.height / 2 : (u.y0 + u.y1) / 2) + scrollY), hoehe: r1(flaeche ? kr[i].height : ganz ? ganz.height : u.y1 - u.y0), schriftPx: teile[0]?.schriftPx || 0, selbst: stil(k).alignSelf, box: rechteck(kr[i]), unbekannt };
      });
      if (glieder.every((g) => g && !g.unbekannt)) reihen.push({ selektor: selektor(e), klasse: klasse(e), kontext: kontextVon(e), box: rechteck(r), align: s.alignItems, glieder });
    }
    const gleich = new Set(kinder.map(klasse)).size === 1;
    if (serien.length < 120 && kinder.length >= 3 && gleich) {
      const spalte = kr.every((b, i) => !i || b.top >= kr[i - 1].bottom - 1), zeile = !spalte && nebeneinander;
      if (spalte || zeile) serien.push({ selektor: selektor(e), klasse: klasse(e), kind: klasse(kinder[0]), kontext: kontextVon(e), achse: spalte ? "spalte" : "zeile", box: rechteck(r), flaechig: kinder.every(hatFlaeche), verteilt: /space|evenly/.test(s.justifyContent), glieder: kinder.map((k, i) => ({ selektor: selektor(k), box: rechteck(kr[i]), rand: r1(px(spalte ? stil(k).marginTop : stil(k).marginLeft)), klassen: klassenVon(k).length })) });
    }
  }

  // ── Beleger: hohe Teile, die einen Streifen am Rand besetzen. Daneben entsteht eine neue Mitte. ──
  const beleger = [...(modal || document.body).querySelectorAll("*")].map((el) => {
    if (el.ownerSVGElement) return null;
    const r = el.getBoundingClientRect();
    if (r.height < vh * 0.8 || r.width < 40 || r.width > vw * 0.6 || !sichtbar(el)) return null;
    const s = stil(el), schwebt = /fixed|sticky|absolute/.test(s.position);
    // Als Seitenteil gilt, was schwebt, so heißt oder als Fläche bündig am Rand über die ganze Höhe läuft.
    if (!schwebt && !el.matches("aside,nav,[role=navigation],[role=complementary]") && !(r.height >= vh * 0.9 && (r.left <= 1 || r.right >= vw - 1) && hatFlaeche(el))) return null;
    // Zierflächen ohne Inhalt belegen nichts.
    if (s.pointerEvents === "none" || px(s.zIndex) < 0 || el.closest("[aria-hidden=true]") || !(el.matches("img,video,canvas,picture") || el.querySelector("a,button,input,select,textarea,img,svg,video,canvas") || el.innerText?.trim())) return null;
    return { el, r, schwebt, fest: /fixed|sticky/.test(s.position) };
  }).filter(Boolean);

  /**
   * Der Platz eines Blocks: die nächste Hülle, die wirklich breiter ist, abzüglich der Beleger am Rand.
   * mitten = alle Bereiche, deren Mitte als richtig gilt (mit und ohne Innenabstand und Lücke).
   */
  function platzVon(e, r, haupt) {
    let kind = e, p = e === haupt ? null : e.parentElement;
    // Eng anliegende Hüllen haben keine eigene Mitte: eine Ebene höher schauen.
    while (p && p !== document.body && !hatFlaeche(p) && !p.matches("form,dialog,[role=dialog]") && !/grid/.test(stil(p).display) && p.getBoundingClientRect().width - r.width < 48) { kind = p; p = p.parentElement; }
    const a = p ? innenkasten(p) : { left: 0, right: vw };
    const ps = p ? stil(p) : null, luecke = ps && /flex|grid/.test(ps.display) ? px(ps.columnGap) : 0;
    const innen = ps ? { left: a.left + px(ps.paddingLeft), right: a.right - px(ps.paddingRight) } : a;
    const daneben = (o) => !o.el.contains(e) && !e.contains(o.el) && (o.fest || Math.min(o.r.bottom, r.bottom) - Math.max(o.r.top, r.top) >= r.height * 0.5);
    const kandidaten = beleger.filter(daneben);
    // Von beiden Rändern nach innen: Jeder Beleger, der am freien Rand anliegt, verschiebt ihn.
    const rest = (flaeche, mitLuecke) => {
      let l = flaeche.left, rr = flaeche.right; const genutzt = [];
      const zusatz = (o, seite) => (mitLuecke && !o.schwebt ? luecke + px(stil(o.el)[seite]) : 0);
      for (const o of [...kandidaten].sort((x, y) => x.r.left - y.r.left)) if (o.r.left <= l + 24 && o.r.right > l && o.r.right <= r.left + 2) { l = o.r.right + zusatz(o, "marginRight"); genutzt.push({ ...o, seite: "links" }); }
      for (const o of [...kandidaten].sort((x, y) => y.r.right - x.r.right)) if (o.r.right >= rr - 24 && o.r.left < rr && o.r.left >= r.right - 2) { rr = o.r.left - zusatz(o, "marginLeft"); genutzt.push({ ...o, seite: "rechts" }); }
      return { von: r1(l + scrollX), bis: r1(rr + scrollX), genutzt };
    };
    const varianten = [rest(a, false), rest(innen, false), rest(a, true), rest(innen, true)];
    const genutzt = new Map(varianten.flatMap((v) => v.genutzt).map((o) => [o.el, o]));
    // Steht noch etwas anderes daneben? Kleines, das frei schwebt, nimmt keinen Platz.
    let neben = false;
    for (let k = e; e !== haupt && k && k.parentElement && !neben; k = k === kind ? null : k.parentElement) {
      neben = [...k.parentElement.children].some((g) => {
        if (g === k || genutzt.has(g) || !sichtbar(g)) return false;
        const b = g.getBoundingClientRect();
        if (/absolute|fixed/.test(stil(g).position) && b.width * b.height < r.width * r.height * 0.25) return false;
        return b.top < r.bottom - 4 && b.bottom > r.top + 4;
      });
    }
    return {
      x: r1(a.left + scrollX), w: r1(a.right - a.left), neben,
      platz: !p || p === document.body ? "body" : selektor(p),
      mitten: genutzt.size ? varianten.map(({ von, bis }) => ({ von, bis })) : [],
      beleger: [...genutzt.values()].map((o) => ({ selektor: selektor(o.el), klasse: klasse(o.el), box: rechteck(o.r), seite: o.seite, schwebt: o.schwebt })),
    };
  }

  // ── Flächen (Karten, Dialoge, Formulare, Seite): Innenabstände, Mittelachse, Felder, Rasterspuren ──
  const haupt = modal || [...document.querySelectorAll("main,[role=main]")].find((e) => alle.includes(e)) || document.body;
  const flaechen = [];
  for (const e of new Set([haupt, ...alle.filter((x) => x.matches("form,dialog,[role=dialog]") || /grid/.test(stil(x).display) || (hatFlaeche(x) && !x.matches(`${KNOPF},${FELD},input,img,tr,td,th`)))])) {
    if (flaechen.length >= 90) break;
    const r = e.getBoundingClientRect(), s = stil(e);
    if (r.width < 110 || r.height < 48) continue;
    const kinder = [...e.children].filter((k) => sichtbar(k) && !/absolute|fixed/.test(stil(k).position) && !/^(SCRIPT|STYLE)$/.test(k.tagName));
    if (!kinder.length) continue;
    const k = innenkasten(e), kr = kinder.map((x) => x.getBoundingClientRect());
    const links = Math.min(...kr.map((b) => b.left)) - k.left, rechts = k.right - Math.max(...kr.map((b) => b.right)), oben = Math.min(...kr.map((b) => b.top)) - k.top, unten = k.bottom - Math.max(...kr.map((b) => b.bottom));
    // Wer steht mittig? Nur Inhalte, die schmaler als die Fläche sind, haben eine eigene Mitte.
    const achse = kinder.slice(0, 24).map((x, i) => {
      const { teile, unbekannt } = teileVon(x, 10); if (!teile.length || unbekannt) return null;
      const fl = hatFlaeche(x) || x.matches(`${KNOPF},${FELD}`); const u = vereint(teile);
      let a = fl ? kr[i].left : u.x0, b = fl ? kr[i].right : u.x1;
      // Farbige Kästen und Bilder darin sieht man genauso wie die Schrift: Sie zählen zur Breite.
      if (!fl) for (const d of [...x.querySelectorAll("*")].slice(0, 80)) {
        if (d.ownerSVGElement || !sichtbar(d) || !(d.matches("img,video,canvas,picture") || hatFlaeche(d))) continue;
        const dr = d.getBoundingClientRect();
        a = Math.min(a, Math.max(dr.left, kr[i].left)); b = Math.max(b, Math.min(dr.right, kr[i].right));
      }
      const cs = stil(x);
      const zentriert = /center/.test(cs.textAlign) || /center/.test(s.alignItems) && /column/.test(s.flexDirection) || /center/.test(cs.justifyContent) || /center/.test(s.justifyItems);
      // Ein Block über die ganze Breite (z. B. eine Zeile mit Außenrand) hat keine eigene Mitte.
      if (!zentriert && kr[i].width >= k.right - k.left - 1) return null;
      return { selektor: selektor(x), x0: r1(a + scrollX), x1: r1(b + scrollX), y: r1(kr[i].top + scrollY), h: r1(kr[i].height), zentriert, box: rechteck(kr[i]) };
    }).filter(Boolean);
    // Felder in einer eigenen Karte richten sich nach deren Innenabstand, nicht nach Feldern außerhalb.
    // Ein niedriger Rahmen um genau ein Feld ist das sichtbare Feld selbst (Material, Feld mit Symbol).
    const rahmen = (f) => {
      let el = f;
      for (let v = f.parentElement; v && v !== e; v = v.parentElement) {
        if (!hatFlaeche(v)) continue;
        if (v.getBoundingClientRect().height <= 80 && felderIn(v).length === 1) { el = v; continue; }
        return { el, karte: selektor(v) };
      }
      return { el, karte: "" };
    };
    const felder = felderIn(e).slice(0, 30).map((f) => { const { el, karte } = rahmen(f); return { selektor: selektor(el), box: rechteck(el.getBoundingClientRect()), rand: r1(px(stil(el).marginLeft)), rahmen: karte }; });
    const senden = [...e.querySelectorAll("button[type=submit],input[type=submit],form button:not([type=button])")].filter(sichtbar).slice(0, 1).map((b) => ({ selektor: selektor(b), box: rechteck(b.getBoundingClientRect()), rand: r1(px(stil(b).marginLeft)), rahmen: rahmen(b).karte }))[0] || null;
    const spuren = /grid/.test(s.display) ? s.gridTemplateColumns.split(" ").filter((x) => /px$/.test(x)).map(px) : [];
    flaechen.push({
      selektor: e === document.body ? "body" : selektor(e), klasse: klasse(e), kontext: kontextVon(e), seite: e === haupt, sichtbareFlaeche: e !== haupt && hatFlaeche(e), box: rechteck(r), kasten: kastenAus(k),
      abstand: { links: r1(links), rechts: r1(rechts), oben: r1(oben), unten: r1(unten) }, polster: [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft].map((v) => r1(px(v))),
      gemischt: kinder.some((x) => x.matches("input[type=radio],input[type=checkbox]")) || [...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim()),
      einzig: kinder.length === 1 ? selektor(kinder[0]) : null, fuellend: kr.some((b) => b.width >= (k.right - k.left) * 0.6), rollt: /auto|scroll/.test(s.overflowX),
      achse, felder, senden, aussen: platzVon(e, r, haupt),
      spuren: spuren.length >= 2 ? { breiten: spuren.map(r1), luecke: r1(px(s.columnGap)), start: r1(k.left + px(s.paddingLeft) + scrollX) } : null,
    });
  }

  // ── Lesetexte: ab vier Zeilen ist Mitte das Falsche. ──
  const texte = alle.filter((e) => e.matches("p,li,blockquote,dd") && !e.querySelector("p,ul,ol,div")).slice(0, 200).map((e) => {
    const b = document.createRange(); b.selectNodeContents(e);
    return { selektor: selektor(e), klasse: klasse(e), kontext: kontextVon(bereichVon(e)), box: rechteck(e.getBoundingClientRect()), mittig: stil(e).textAlign === "center", zeilen: new Set([...b.getClientRects()].map((r) => Math.round(r.top / 4))).size };
  }).filter((t) => t.zeilen >= 4);

  return { vw, vh, hoehe: document.documentElement.scrollHeight, bedien, reihen, serien, flaechen, texte, verdeckt: r1(verdeckt / Math.max(1, verdeckt + alle.length)), modal: Boolean(modal) };
}

/**
 * Läuft im Browser: zeichnet Hilfslinien als SVG über die Seite (oder entfernt sie mit leeren Linien).
 * linien: [{ art, achse: "x"|"y", wert, von, bis, ok }], befunde: [{ nr, box, text }]. bereich = nur diese Fläche.
 */
export function hilfslinienZeichnen({ linien = [], befunde = [], bereich = null } = {}) {
  document.getElementById("__leifui_linien__")?.remove();
  if (!linien.length && !befunde.length) return 0;
  const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg");
  svg.id = "__leifui_linien__"; svg.setAttribute("aria-hidden", "true");
  const b = document.documentElement.clientWidth, h = Math.max(document.documentElement.scrollHeight, innerHeight);
  svg.setAttribute("width", b); svg.setAttribute("height", h);
  svg.style.cssText = `position:absolute;left:0;top:0;width:${b}px;height:${h}px;pointer-events:none;z-index:2147483640;overflow:hidden;margin:0;max-width:none`;
  const neu = (n, a) => { const e = document.createElementNS(NS, n); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); svg.append(e); return e; };
  const FARBE = { mitte: "#d6006c", kante: "#0067c5", spalte: "#0067c5", abstand: "#7a3ff2" };
  for (const l of linien) {
    if (bereich && l.bereich !== bereich) continue;
    const farbe = l.ok === false ? "#e11d48" : FARBE[l.art] || "#0067c5", senk = l.achse === "x";
    if (l.art === "beleger" || l.art === "rest") {
      // Welche Mitte gilt und wodurch: Beleger umrandet, die freie Fläche daneben als Maßlinie.
      const lila = "#7a3ff2", schrift = (x, y, t) => { const n = neu("text", { x, y, fill: lila, "font-size": 11, "font-weight": 700, "font-family": "ui-monospace,monospace" }); n.textContent = t; };
      if (l.art === "beleger") {
        neu("rect", { x: l.wert, y: l.von, width: l.breite, height: Math.max(1, l.bis - l.von), fill: lila, "fill-opacity": 0.08, stroke: lila, "stroke-dasharray": "6 4" });
        schrift(l.wert + 4, l.von + 14, `belegt: ${l.text}`);
      } else {
        for (const [x1, x2, y1, y2] of [[l.von, l.bis, l.wert, l.wert], [l.von, l.von, l.wert - 5, l.wert + 5], [l.bis, l.bis, l.wert - 5, l.wert + 5]]) neu("line", { x1, x2, y1, y2, stroke: lila, "stroke-width": 1.5 });
        schrift(l.von + 4, l.wert - 6, "freie Fläche");
      }
    } else if (l.art === "spalte") neu("rect", { x: l.wert, y: l.von, width: l.breite, height: Math.max(1, l.bis - l.von), fill: farbe, "fill-opacity": 0.08 });
    else neu("line", { x1: senk ? l.wert : l.von, x2: senk ? l.wert : l.bis, y1: senk ? l.von : l.wert, y2: senk ? l.bis : l.wert, stroke: farbe, "stroke-width": l.ok === false ? 1.5 : 1, ...(l.art === "mitte" ? {} : { "stroke-dasharray": "4 3" }) });
  }
  for (const f of befunde) {
    if (!f.box || (bereich && f.bereich !== bereich)) continue;
    neu("rect", { x: f.box.x - 1, y: f.box.y - 1, width: f.box.w + 2, height: f.box.h + 2, fill: "none", stroke: "#e11d48", "stroke-width": 1.5 });
    const x = Math.max(0, f.box.x - 8), y = Math.max(0, f.box.y - 9), t = String(f.nr ?? "");
    if (!t) continue;
    neu("rect", { x, y, width: 8 + 7 * t.length, height: 15, fill: "#e11d48" });
    const n = neu("text", { x: x + 4, y: y + 11.5, fill: "#fff", "font-size": 11, "font-weight": 700, "font-family": "ui-monospace,monospace" }); n.textContent = t;
  }
  document.documentElement.append(svg);
  return svg.childElementCount;
}
