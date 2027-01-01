// LeifUI Studio Bridge: läuft direkt im lokalen App-Iframe für Live-CSS, Token-Erkennung, Element-Inspektor & Audit.
(() => {
  if (window.__leifuiStudioBridge) return;
  window.__leifuiStudioBridge = true;
  // Die Oberfläche hat eine andere Herkunft als die App (der Server setzt sie voran). Nur mit ihr wird gesprochen.
  const OBERFLAECHE = window.__leifuiOberflaeche || window.location.origin;

  // Links und Formulare auf „_top“/„_parent“ wären in der Vorschau wirkungslos (Sandbox): im Rahmen öffnen.
  if (window.parent !== window && window.parent === window.top) for (const art of ["click", "submit"]) document.addEventListener(art, (e) => {
    const el = e.target.closest?.("a[href], area[href], form");
    const ziel = el?.getAttribute("target") ?? document.querySelector("base[target]")?.getAttribute("target");
    if (el && /^_(top|parent)$/i.test(ziel || "")) el.setAttribute("target", "_self");
  }, true);

  // Im Iframe keinen alten Service Worker registrieren lassen (sonst umgeht die App den Live-Proxy).
  if (window.parent !== window) {
    try {
      const sw = navigator.serviceWorker;
      if (sw) {
        sw.getRegistrations?.().then((l) => l.forEach((r) => r.unregister())).catch(() => {});
        // Attrappe, damit Apps mit Registrierung weiterlaufen; die Oberfläche weist darauf hin.
        const reg = Object.assign(new EventTarget(), { installing: null, waiting: null, active: null, scope: `${location.origin}/`, update: () => Promise.resolve(), unregister: () => Promise.resolve(true),
          showNotification: () => Promise.resolve(), getNotifications: () => Promise.resolve([]),
          pushManager: { getSubscription: () => Promise.resolve(null), permissionState: () => Promise.resolve("prompt"), subscribe: () => Promise.reject(new DOMException("Im Studio nicht verfügbar.", "NotAllowedError")) } });
        // Apps, die vor dem ersten Rendern auf „ready“ warten, blieben sonst leer.
        Object.defineProperty(sw, "ready", { configurable: true, get: () => Promise.resolve(reg) });
        sw.register = () => {
          senden({ typ: "leifui:sw" });
          return Promise.resolve(reg);
        };
      }
    } catch {}
  }
  try {
    if (!localStorage.getItem("statistik_einwilligung")) localStorage.setItem("statistik_einwilligung", "nein");
  } catch {}

  // LeifUIs eigener Browser (Aufnahmen, Messung) soll die App so sehen wie der Mensch hier: angemeldet. Deshalb gehen ihre
  // Speicherwerte an die lokale Vorschau, nach dem Laden und immer, wenn die App etwas vom Server geholt hat.
  if (window.parent !== window) {
    const holen = window.fetch.bind(window);
    let uhr = 0;
    const merken = () => { uhr ||= setTimeout(() => { uhr = 0; try { holen("/studio-sitzung", { method: "POST", body: JSON.stringify({ lokal: { ...localStorage }, sitzung: { ...sessionStorage } }) }).catch(() => {}); } catch {} }, 400); };
    try { new PerformanceObserver((l) => { if (l.getEntries().some((e) => !e.name.endsWith("/studio-sitzung"))) merken(); }).observe({ type: "resource", buffered: true }); } catch {}
    window.navigation?.addEventListener("currententrychange", merken);
    window.addEventListener("load", merken);
  }

  // Handy-/Touch-Emulation (?studio-touch=1): spielt ein echtes Touch-Gerät vor (Hub, matchMedia, CSS-Medienregeln).
  // Wechselt der Router der App die Seite, ist die Angabe aus der Adresse weg; der Name des Rahmens bleibt.
  const touchAktiv = /[?&]studio-touch=1\b/.test(location.search) || window.name === "leifui-touch";
  const medienFuerTouch = (text) => text.replace(/\(\s*(?:any-)?(hover|pointer)\s*(?::\s*([a-z]+)\s*)?\)/gi, (_, m, w) => {
    const val = (w || "").toLowerCase();
    if (m.toLowerCase() === "hover") return !val || val === "hover" ? "not all" : "all";
    if (!val) return "all";
    return val === "coarse" ? "all" : "not all";
  });
  if (touchAktiv) {
    document.documentElement.dataset.studioTouch = "1";
    document.documentElement.dataset.struktur = "hub";
    const WAHR = "(min-width: 0px)";
    const FALSCH = "(max-width: -1px)";
    const origMatch = window.matchMedia.bind(window);
    window.matchMedia = (q) => origMatch(String(q).replace(/\(\s*(?:any-)?(hover|pointer)\s*(?::\s*([a-z]+)\s*)?\)/gi, (_, m, w) => {
      const val = (w || "").toLowerCase();
      if (m.toLowerCase() === "hover") return !val || val === "hover" ? FALSCH : WAHR;
      if (!val) return WAHR;
      return val === "coarse" ? WAHR : FALSCH;
    }));
    try { Object.defineProperty(navigator, "maxTouchPoints", { get: () => 5 }); } catch {}
  }

  let inspektorAn = false;
  let zuletztHover = null;
  let overlay = null;
  let badge = null;
  let marqueeEl = null;
  let ziehStart = null;
  let bereichFertig = false;
  let auditBox = null;
  let hilfe = null; // { linien, befunde, alle }: Hilfslinien aus der letzten Messung
  let hilfeBereich = null;

  const senden = (daten) => {
    if (window.parent === window && OBERFLAECHE !== window.location.origin) return; // Seite ohne Rahmen: niemand hört zu
    try { window.parent?.postMessage(daten, OBERFLAECHE); } catch {}
  };

  const styleEl = (id) => {
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement("style");
      el.id = id;
      document.documentElement.append(el); // hinter <head>: Stile, die Router erst später laden, landen sonst dahinter
    }
    return el;
  };

  // Offscreen-Canvas löst beliebige CSS-Farben (oklch, hsl, color-mix, rgb) in #rrggbb / rgba auf.
  let probeCtx = null;
  const farbeZuRgba = (wert) => {
    const w = String(wert || "").trim();
    if (!w || w === "transparent" || w === "none") return null;
    try {
      if (!probeCtx) {
        const c = document.createElement("canvas");
        c.width = 1; c.height = 1;
        probeCtx = c.getContext("2d", { willReadFrequently: true });
      }
      probeCtx.clearRect(0, 0, 1, 1);
      probeCtx.fillStyle = "#000000";
      probeCtx.fillStyle = w;
      const vor = probeCtx.fillStyle;
      probeCtx.fillRect(0, 0, 1, 1);
      const d = probeCtx.getImageData(0, 0, 1, 1).data;
      return { r: d[0], g: d[1], b: d[2], a: d[3] / 255, norm: vor };
    } catch { return null; }
  };

  const hexVonRgba = (c) => (!c ? "" : "#" + [c.r, c.g, c.b].map((n) => n.toString(16).padStart(2, "0")).join(""));

  const relLuminanz = ({ r, g, b }) => {
    const f = (v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };

  const mischen = (vorder, hinter) => {
    const a = vorder.a ?? 1;
    return {
      r: Math.round(vorder.r * a + hinter.r * (1 - a)),
      g: Math.round(vorder.g * a + hinter.g * (1 - a)),
      b: Math.round(vorder.b * a + hinter.b * (1 - a)),
      a: 1,
    };
  };

  const hintergrundVon = (el) => {
    const schichten = [];
    for (let k = el; k && k.nodeType === 1; k = k.parentElement) {
      const c = farbeZuRgba(getComputedStyle(k).backgroundColor);
      if (c && c.a > 0) {
        schichten.unshift(c);
        if (c.a >= 0.99) break;
      }
    }
    let basis = { r: 255, g: 255, b: 255, a: 1 };
    for (const s of schichten) basis = mischen(s, basis);
    return basis;
  };

  const kontrastVerhaeltnis = (el) => {
    const st = getComputedStyle(el);
    const fg = farbeZuRgba(st.color);
    if (!fg) return null;
    if (fg.a === 0) return 1;
    const bg = hintergrundVon(el);
    const effFg = fg.a < 0.99 ? mischen(fg, bg) : fg;
    const l1 = relLuminanz(effFg);
    const l2 = relLuminanz(bg);
    return Math.round(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)) * 100) / 100;
  };

  const selektorFuer = (el) => {
    if (!el || el.nodeType !== 1) return "";
    if (el.id && /^[a-z][\w-]*$/i.test(el.id)) return `#${el.id}`;
    const teile = [];
    for (let k = el; k && k.nodeType === 1 && k !== document.body && teile.length < 3; k = k.parentElement) {
      let teil = k.tagName.toLowerCase();
      const cls = [...(k.classList || [])].filter((c) => !/^is-|^js-/.test(c) && /^[a-z0-9_-]+$/i.test(c))[0];
      // CSS-Module („_knopf_1x9zz_12“): Der Hash ändert sich mit jeder Änderung an der Datei, der Name darin nicht.
      const modul = /^_(.+)_[a-z0-9]{3,6}_\d+$/i.exec(cls || "");
      if (cls) teil += modul ? `[class*="_${modul[1]}_"]` : `.${cls}`;
      teile.unshift(teil);
      if (cls && document.querySelectorAll(teile.join(" > ")).length === 1) break;
    }
    return teile.join(" > ") || el.tagName.toLowerCase();
  };

  const tokenGruppe = (name, wert) => {
    const n = name.toLowerCase();
    if (/shadow|schatten|elev/.test(n)) return "schatten";
    if (/radius|rund|ecke|corner/.test(n)) return "radius";
    if (/space|gap|pad|margin|abstand/.test(n)) return "abstand";
    if (/font|schrift|fs-|text-size/.test(n)) return "schrift";
    if (/color|bg|ink|surface|accent|line|border|farb/.test(n) || /^#|^(?:rgb|hsl|oklch)\(/i.test(wert)) return "farbe";
    return "sonstige";
  };

  function tokensSammeln() {
    const namen = new Set();
    const themes = new Set();
    const regelnDurchsuchen = (rules) => {
      for (const r of rules || []) {
        if (r.style && (!r.selectorText || /:root|html|body|\[data-theme/i.test(r.selectorText))) {
          for (let i = 0; i < r.style.length; i++) {
            const p = r.style[i];
            if (p.startsWith("--")) namen.add(p);
          }
        }
        if (r.selectorText) {
          for (const m of r.selectorText.matchAll(/\[data-theme=["']?([a-z0-9_-]+)["']?\]/gi)) themes.add(m[1]);
        }
        if (r.cssRules) regelnDurchsuchen(r.cssRules);
      }
    };
    for (const sheet of document.styleSheets) {
      try { regelnDurchsuchen(sheet.cssRules); } catch {}
    }
    document.querySelectorAll("[data-theme]").forEach((el) => { if (el.dataset.theme) themes.add(el.dataset.theme); });
    const rootStyle = getComputedStyle(document.documentElement);
    const bodyStyle = document.body ? getComputedStyle(document.body) : rootStyle;
    const tokens = [];
    for (const name of [...namen].sort()) {
      const wert = (bodyStyle.getPropertyValue(name) || rootStyle.getPropertyValue(name) || "").trim();
      if (!wert) continue;
      const gruppe = tokenGruppe(name, wert);
      const rgba = gruppe === "farbe" ? farbeZuRgba(wert) : null;
      tokens.push({ name, wert, gruppe, hex: rgba && rgba.a > 0.9 ? hexVonRgba(rgba) : "" });
    }
    return {
      tokens,
      theme: document.documentElement.dataset.theme || "",
      themes: [...themes].sort(),
    };
  }

  function uiOverlaysSicher() {
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "__leifui_hover__";
      overlay.style.cssText = "position:fixed;pointer-events:none;z-index:2147483645;border:2px solid #111;outline:2px solid #ffd93d;background:rgba(255,217,61,0.14);display:none;";
      badge = document.createElement("div");
      badge.id = "__leifui_badge__";
      badge.style.cssText = "position:fixed;pointer-events:none;z-index:2147483646;background:#111;color:#ffd93d;font:700 11px/1.2 ui-monospace,monospace;padding:3px 6px;display:none;white-space:nowrap;";
      document.documentElement.append(overlay, badge);
    }
  }

  // Beim Wählen zählt nur die Fläche unter dem Zeiger: deren Mitten, Kanten und Spalten, auch ohne Befund.
  function hilfslinien(el) {
    const w = window.__leifuiAusrichtung;
    if (!w) return;
    if (!hilfe) { w.zeichnen({}); return; }
    let bereich = null;
    for (let k = el; k && k.nodeType === 1 && !bereich; k = k.parentElement) {
      bereich = hilfe.bereiche.find((s) => { try { return k.matches(s); } catch { return false; } }) || null;
    }
    if (el && bereich === hilfeBereich) return;
    hilfeBereich = bereich;
    if (bereich) w.zeichnen({ linien: hilfe.alle, bereich });
    else w.zeichnen({ linien: hilfe.linien, befunde: hilfe.befunde });
  }

  function inspektorAusblenden() {
    if (overlay) overlay.style.display = "none";
    if (badge) badge.style.display = "none";
    zuletztHover = null;
  }

  document.addEventListener("mousemove", (e) => {
    if (!inspektorAn) return;
    if (ziehStart) {
      const dx = Math.abs(e.clientX - ziehStart.x), dy = Math.abs(e.clientY - ziehStart.y);
      if (dx > 10 || dy > 10) {
        if (!marqueeEl) {
          marqueeEl = document.createElement("div");
          marqueeEl.id = "__leifui_marquee__";
          marqueeEl.style.cssText = "position:fixed;pointer-events:none;z-index:2147483646;border:2px dashed #111;background:rgba(255,217,61,0.22);";
          document.documentElement.append(marqueeEl);
        }
        marqueeEl.style.display = "block";
        marqueeEl.style.left = `${Math.min(ziehStart.x, e.clientX)}px`;
        marqueeEl.style.top = `${Math.min(ziehStart.y, e.clientY)}px`;
        marqueeEl.style.width = `${dx}px`;
        marqueeEl.style.height = `${dy}px`;
        inspektorAusblenden();
        return;
      }
    }
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (!el || el.id?.startsWith("__leifui_") || el === document.documentElement || el === document.body) {
      inspektorAusblenden();
      return;
    }
    zuletztHover = el;
    if (hilfe) hilfslinien(el);
    uiOverlaysSicher();
    const r = el.getBoundingClientRect();
    overlay.style.display = "block";
    overlay.style.left = `${r.left}px`;
    overlay.style.top = `${r.top}px`;
    overlay.style.width = `${r.width}px`;
    overlay.style.height = `${r.height}px`;
    badge.style.display = "block";
    badge.textContent = `${selektorFuer(el)} · ${Math.round(r.width)}×${Math.round(r.height)} px`;
    badge.style.left = `${Math.max(4, Math.min(window.innerWidth - 220, r.left))}px`;
    badge.style.top = `${r.top > 24 ? r.top - 22 : r.bottom + 4}px`;
  }, true);

  document.addEventListener("mousedown", (e) => {
    if (!inspektorAn || e.button !== 0) return;
    ziehStart = { x: e.clientX, y: e.clientY };
    bereichFertig = false;
  }, true);

  document.addEventListener("mouseup", (e) => {
    if (!inspektorAn || !ziehStart) return;
    const x1 = Math.min(ziehStart.x, e.clientX), y1 = Math.min(ziehStart.y, e.clientY);
    const x2 = Math.max(ziehStart.x, e.clientX), y2 = Math.max(ziehStart.y, e.clientY);
    const b = Math.round(x2 - x1), h = Math.round(y2 - y1);
    ziehStart = null;
    if (marqueeEl) marqueeEl.style.display = "none";
    if (b <= 10 && h <= 10) return;
    bereichFertig = true;
    const sels = new Set();
    for (const el of document.querySelectorAll("*")) {
      if (el.id?.startsWith("__leifui_") || el === document.documentElement || el === document.body) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) continue;
      if (r.right >= x1 && r.left <= x2 && r.bottom >= y1 && r.top <= y2) {
        sels.add(selektorFuer(el));
        if (sels.size >= 12) break;
      }
    }
    senden({
      typ: "leifui:bereich",
      bereich: { x: Math.round(x1), y: Math.round(y1), b, h, selektoren: [...sels], anzahl: sels.size },
    });
  }, true);

  // ── Zentrierungs- & Abstands-Messung (Spiegel von zentrierung-regeln.mjs) ──
  const Z_TOL = 3;
  const Z_TOL_KLEIN = 2;
  const A_TOL = 3;
  const r1 = (n) => Math.round(Number(n || 0) * 10) / 10;

  const innenBoxVon = (el) => {
    const r = el.getBoundingClientRect();
    const st = getComputedStyle(el);
    const bl = parseFloat(st.borderLeftWidth) || 0;
    const br = parseFloat(st.borderRightWidth) || 0;
    const bt = parseFloat(st.borderTopWidth) || 0;
    const bb = parseFloat(st.borderBottomWidth) || 0;
    return {
      left: r.left + bl,
      top: r.top + bt,
      width: Math.max(0, r.width - bl - br),
      height: Math.max(0, r.height - bt - bb),
    };
  };

  const sichtbareFlussKinder = (el) => {
    const liste = [];
    for (const k of el.children) {
      if (k.id?.startsWith("__leifui_") || /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT)$/.test(k.tagName)) continue;
      const ks = getComputedStyle(k);
      if (ks.display === "none" || ks.visibility === "hidden" || Number(ks.opacity) === 0) continue;
      if (ks.position === "absolute" || ks.position === "fixed") continue;
      const kr = k.getBoundingClientRect();
      if (kr.width < 1 || kr.height < 1) continue;
      liste.push({ el: k, left: kr.left, top: kr.top, width: kr.width, height: kr.height });
    }
    return liste;
  };

  const inhaltRectVon = (el) => {
    let minL = Infinity, minT = Infinity, maxR = -Infinity, maxB = -Infinity;
    const add = (r) => {
      if (!r || r.width < 0.5 || r.height < 0.5) return;
      if (r.left < minL) minL = r.left;
      if (r.top < minT) minT = r.top;
      if (r.left + r.width > maxR) maxR = r.left + r.width;
      if (r.top + r.height > maxB) maxB = r.top + r.height;
    };
    const fluss = sichtbareFlussKinder(el);
    for (const k of fluss) add(k);
    const box = el.getBoundingClientRect();
    for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !n.textContent.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      // Bildersatz mit text-indent: Text weit außerhalb ist kein sichtbarer Inhalt.
      for (const rr of range.getClientRects()) if (rr.right > box.left && rr.left < box.right && rr.bottom > box.top && rr.top < box.bottom) add(rr);
    }
    if (!Number.isFinite(minL)) return null;
    return { left: minL, top: minT, width: maxR - minL, height: maxB - minT };
  };

  // Aufklapp-Pfeile und Symbole aus ::before/::after belegen Platz, lassen sich aber nicht vermessen: Breite aus dem Stil.
  // → Pixel, 0 ohne Platzbedarf, null wenn unbekannt (Text im Zeilenfluss).
  const pseudoBreite = (el, welches, zeile) => {
    const p = getComputedStyle(el, welches);
    if (["none", "normal", ""].includes(p.content) || p.display === "none" || /^(absolute|fixed)$/.test(p.position) || (!zeile && p.display === "block")) return 0;
    let w = parseFloat(p.width), rahmen = p.boxSizing !== "border-box"; // bei border-box steckt beides schon in der Breite
    if (!Number.isFinite(w)) { if (!/^(""|'')$/.test(p.content)) return null; w = 0; rahmen = true; }
    const raender = ["marginLeft", "marginRight", ...(rahmen ? ["paddingLeft", "paddingRight", "borderLeftWidth", "borderRightWidth"] : [])];
    return raender.reduce((s, k) => s + (parseFloat(p[k]) || 0), w);
  };

  const boxAbstaende = (aussen, innen, tol = Z_TOL) => {
    if (!aussen || !innen || !(aussen.width > 0) || !(aussen.height > 0) || !(innen.width > 0) || !(innen.height > 0)) return null;
    const links = r1(innen.left - aussen.left);
    const rechts = r1((aussen.left + aussen.width) - (innen.left + innen.width));
    const oben = r1(innen.top - aussen.top);
    const unten = r1((aussen.top + aussen.height) - (innen.top + innen.height));
    const diffX = r1(Math.abs(links - rechts));
    const diffY = r1(Math.abs(oben - unten));
    return {
      links, rechts, oben, unten, diffX, diffY,
      versatzX: r1((links - rechts) / 2),
      versatzY: r1((oben - unten) / 2),
      mittigX: diffX <= tol,
      mittigY: diffY <= tol,
    };
  };

  const nachbarnAnalyse = (container, refEl = null) => {
    const kinder = sichtbareFlussKinder(container);
    if (kinder.length < 3) return null;
    const zeilen = [];
    for (const k of kinder) {
      const mitteY = k.top + k.height / 2;
      let z = zeilen.find((g) => Math.abs(g.mitteY - mitteY) <= Math.max(g.maxH, k.height) * 0.55);
      if (!z) { z = { mitteY, maxH: k.height, items: [] }; zeilen.push(z); }
      z.items.push(k);
      z.maxH = Math.max(z.maxH, k.height);
    }
    const zielZeile = zeilen.find((z) => z.items.length >= 3 && (!refEl || z.items.some((x) => x.el === refEl)));
    let richtung = "x";
    let items = zielZeile?.items || null;
    if (!items) {
      const spalten = [];
      for (const k of kinder) {
        const mitteX = k.left + k.width / 2;
        let sp = spalten.find((g) => Math.abs(g.mitteX - mitteX) <= Math.max(g.maxW, k.width) * 0.45);
        if (!sp) { sp = { mitteX, maxW: k.width, items: [] }; spalten.push(sp); }
        sp.items.push(k);
        sp.maxW = Math.max(sp.maxW, k.width);
      }
      const zielSpalte = spalten.find((s) => s.items.length >= 3 && (!refEl || s.items.some((x) => x.el === refEl)));
      if (zielSpalte) { richtung = "y"; items = zielSpalte.items; }
    }
    if (!items || items.length < 3) return null;
    const istX = richtung === "x";
    const sortiert = [...items].sort((a, b) => (istX ? a.left - b.left : a.top - b.top));
    const luecken = [];
    for (let i = 1; i < sortiert.length; i++) {
      const l = istX ? sortiert[i].left - (sortiert[i - 1].left + sortiert[i - 1].width) : sortiert[i].top - (sortiert[i - 1].top + sortiert[i - 1].height);
      if (l >= -1) luecken.push(Math.round(Math.max(0, l)));
    }
    if (luecken.length < 2) return null;
    const minL = Math.min(...luecken);
    const maxL = Math.max(...luecken);
    const sortL = [...luecken].sort((a, b) => a - b);
    const med = sortL[Math.floor(sortL.length / 2)];
    const grosse = luecken.filter((l) => l > Math.max(48, med * 2.5));
    const spacer = grosse.length === 1 && luecken.length >= 3 && (() => {
      const rest = luecken.filter((l) => l !== grosse[0]);
      return Math.max(...rest) - Math.min(...rest) <= A_TOL;
    })();
    const diff = maxL - minL;
    return {
      richtung,
      luecken,
      diff,
      median: med,
      bewussterSpacer: spacer,
      gleichmaessig: spacer || diff < A_TOL,
      sortiert,
    };
  };

  const zentrierungFuerElement = (el) => {
    const r = el.getBoundingClientRect();
    const elBox = { left: r.left, top: r.top, width: r.width, height: r.height };
    let imKasten = null;
    let p = el.parentElement;
    while (p && p !== document.documentElement) {
      const pr = p.getBoundingClientRect();
      if (pr.width > r.width + 2 || pr.height > r.height + 2) {
        const m = boxAbstaende(innenBoxVon(p), elBox, Z_TOL);
        if (m) imKasten = { eltern: selektorFuer(p), ...m };
        break;
      }
      p = p.parentElement;
    }
    const vw = window.innerWidth;
    const imBildschirm = {
      links: r1(r.left),
      rechts: r1(vw - r.right),
      diffX: r1(Math.abs(r.left - (vw - r.right))),
      mittigX: Math.abs(r.left - (vw - r.right)) <= Z_TOL,
    };
    const ir = inhaltRectVon(el);
    const innenM = ir ? boxAbstaende(innenBoxVon(el), ir, Math.min(r.width, r.height) <= 64 ? Z_TOL_KLEIN : Z_TOL) : null;
    const nachbarn = el.parentElement ? nachbarnAnalyse(el.parentElement, el) : null;
    return {
      imKasten,
      imBildschirm,
      inhalt: innenM,
      nachbarn: nachbarn ? { richtung: nachbarn.richtung, luecken: nachbarn.luecken, diff: nachbarn.diff, gleichmaessig: nachbarn.gleichmaessig } : null,
    };
  };

  document.addEventListener("click", (e) => {
    // Nach einem Klick kann eine andere Ansicht offen sein: Linien neu messen lassen.
    if (!inspektorAn && hilfe) setTimeout(() => senden({ typ: "leifui:bewegt" }), 600);
    if (!inspektorAn) return;
    if (bereichFertig) {
      bereichFertig = false;
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    const el = document.elementFromPoint(e.clientX, e.clientY) || zuletztHover;
    if (!el || el.id?.startsWith("__leifui_")) return;
    e.preventDefault();
    e.stopPropagation();
    const r = el.getBoundingClientRect();
    const st = getComputedStyle(el);
    const fg = farbeZuRgba(st.color);
    const bg = farbeZuRgba(st.backgroundColor);
    senden({
      typ: "leifui:element",
      element: {
        selektor: selektorFuer(el),
        tag: el.tagName.toLowerCase(),
        text: (el.innerText || el.getAttribute("aria-label") || el.getAttribute("placeholder") || "").trim().slice(0, 80),
        ariaLabel: el.getAttribute("aria-label") || "",
        b: Math.round(r.width),
        h: Math.round(r.height),
        kontrast: kontrastVerhaeltnis(el),
        zentrierung: zentrierungFuerElement(el),
        stil: {
          backgroundColor: bg && bg.a > 0 ? hexVonRgba(bg) : "",
          color: fg ? hexVonRgba(fg) : "",
          borderRadius: st.borderRadius,
          padding: st.padding,
          fontSize: st.fontSize,
          fontWeight: st.fontWeight,
          border: st.borderWidth !== "0px" ? st.border : "",
          boxShadow: st.boxShadow !== "none" ? st.boxShadow : "",
        },
      },
    });
  }, true);

  function liveAudit() {
    if (auditBox) { auditBox.remove(); auditBox = null; }
    const befunde = [];
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (document.documentElement.scrollWidth > vw + 1) {
      befunde.push({ art: "ueberlauf", schwere: "hoch", text: `Horizontaler Überlauf: Inhalt ${document.documentElement.scrollWidth} px > Fenster ${vw} px`, x: 92, y: 10, box: null });
    }
    const offeneDialoge = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].filter((d) => {
      const ds = getComputedStyle(d);
      if (ds.display === "none" || ds.visibility === "hidden" || Number(ds.opacity) === 0) return false;
      const dr = d.getBoundingClientRect();
      return dr.width > 0 && dr.height > 0;
    });
    const wurzel = offeneDialoge.at(-1) || document;
    const ziele = [...wurzel.querySelectorAll("button, a, input, select, textarea, [role='button']")];
    for (const el of ziele) {
      const st = getComputedStyle(el);
      if (st.display === "none" || st.visibility === "hidden" || Number(st.opacity) === 0) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > vh * 1.5) continue;
      const sel = selektorFuer(el);
      const box = { left: r.left, top: r.top, width: r.width, height: r.height };
      const xp = Math.max(4, Math.min(96, Math.round(((r.left + r.width / 2) / vw) * 100)));
      const yp = Math.max(4, Math.min(96, Math.round(((r.top + r.height / 2) / vh) * 100)));
      const rb = Math.round(r.width);
      const rh = Math.round(r.height);
      if ((el.tagName === "BUTTON" || el.getAttribute("role") === "button") && (rb < 44 || rh < 44)) {
        befunde.push({ art: "zielgroesse", schwere: "mittel", text: `${sel}: Tippfläche ${rb}×${rh} px (< 44 px)`, x: xp, y: yp, box });
      }
      const txt = (el.innerText || "").trim();
      const label = el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.value || "";
      const hatIcon = Boolean(el.querySelector("svg, img"));
      if ((el.tagName === "BUTTON" || el.getAttribute("role") === "button") && !txt && !label && !hatIcon) {
        befunde.push({ art: "leer-knopf", schwere: "hoch", text: `${sel}: Leerer Knopf ohne Text, Symbol oder aria-label`, x: xp, y: yp, box });
      }
      const fg = farbeZuRgba(st.color);
      if (txt && fg && fg.a === 0) {
        befunde.push({ art: "unsichtbar", schwere: "hoch", text: `${sel}: Unsichtbare Schriftfarbe (transparent)`, x: xp, y: yp, box });
      } else if (txt) {
        const k = kontrastVerhaeltnis(el);
        const minK = parseFloat(st.fontSize) >= 18 ? 3 : 4.5;
        if (k != null && k < minK) {
          befunde.push({ art: "kontrast", schwere: "mittel", text: `${sel}: Kontrast ${k}:1 < ${minK}:1`, x: xp, y: yp, box });
        }
      }
      // Zentrierungs-Prüfung innerhalb kompakter Knöpfe/Pillen/Karten (ohne seitliches Zusatz-Badge)
      const istKlein = r.width <= 64 || r.height <= 64;
      const hatZusatzRechts = el.matches("button.jk-start") && Boolean(el.parentElement?.querySelector(".jk-start-zeit"));
      const flexOderRaster = st.display.includes("flex") || st.display.includes("grid");
      const mittigGesetzt = flexOderRaster && (st.justifyContent === "center" || st.placeItems === "center" || st.justifyItems === "center");
      // Ausdrücklich an einer Kante (Aufklapp-, Menü- und Teilen-Zeilen) ist Absicht, auch bei <button>. In einer
      // Flex-Zeile bestimmt allein justify-content die Lage; text-align (bei <button> immer „center“) wirkt nicht.
      const flexZeile = st.display.includes("flex") && !st.flexDirection.startsWith("column");
      const teile = [...el.childNodes].filter((n) => (n.nodeType === 1 ? getComputedStyle(n).display !== "none" && !/^(absolute|fixed)$/.test(getComputedStyle(n).position) : n.nodeType === 3 && n.textContent.trim()));
      const nebeneinander = flexZeile || !/flex|grid/.test(st.display);
      const [vor, nach] = nebeneinander ? [pseudoBreite(el, "::before", flexZeile), pseudoBreite(el, "::after", flexZeile)] : [0, 0];
      const linksGesetzt = !mittigGesetzt && (flexZeile
        ? st.justifyContent !== "normal" || teile.length + (vor ? 1 : 0) + (nach ? 1 : 0) > 1
        : /^(left|start|-webkit-left)$/.test(st.textAlign) || (flexOderRaster && /^(flex-start|flow-start|start|left)$/.test(st.justifyContent)));
      const zAbsichtX = !linksGesetzt && (st.textAlign === "center" || mittigGesetzt || (el.tagName === "BUTTON" && !hatZusatzRechts));
      const zAbsichtY = istKlein || r.height <= 96
        || ((st.display.includes("flex") || st.display.includes("grid")) && (st.alignItems === "center" || st.placeItems === "center"));
      const ir = !hatZusatzRechts ? inhaltRectVon(el) : null;
      if (ir && ir.width >= 4 && ir.height >= 4) {
        const tol = istKlein ? Z_TOL_KLEIN : Z_TOL;
        const m = boxAbstaende(innenBoxVon(el), ir, tol);
        if (m) {
          const luecke = flexZeile ? parseFloat(st.columnGap) || 0 : 0;
          const [vl, vr] = st.direction === "rtl" ? [nach, vor] : [vor, nach];
          const links = m.links - (vl ? vl + luecke : 0), rechts = m.rechts - (vr ? vr + luecke : 0);
          const diffX = vor === null || nach === null ? 0 : Math.abs(links - rechts);
          const minR = Math.min(links, rechts);
          const fastMittig = !linksGesetzt && minR >= 6 && diffX > tol && diffX <= Math.min(28, r.width * 0.16);
          const schiefX = (zAbsichtX || fastMittig) && diffX > tol;
          // Ein Abstand zur einseitigen Trennlinie (Kopf mit border-bottom) ist Absicht.
          const oben = parseFloat(st.paddingTop), unten = parseFloat(st.paddingBottom), rahmenO = parseFloat(st.borderTopWidth), rahmenU = parseFloat(st.borderBottomWidth);
          const trennlinie = (rahmenU > 0 && !rahmenO && unten > oben + tol) || (rahmenO > 0 && !rahmenU && oben > unten + tol);
          const schiefY = !trennlinie && zAbsichtY && m.oben >= -1 && m.unten >= -1 && m.diffY > tol;
          if (schiefX || schiefY) {
            const maxD = Math.max(schiefX ? diffX : 0, schiefY ? m.diffY : 0);
            const parts = [];
            if (schiefX) parts.push(`L ${Math.round(links)} / R ${Math.round(rechts)} px (Δ ${Math.round(diffX)})`);
            if (schiefY) parts.push(`O ${Math.round(m.oben)} / U ${Math.round(m.unten)} px (Δ ${Math.round(m.diffY)})`);
            befunde.push({
              art: "zentrierung",
              schwere: maxD >= 8 ? "mittel" : "niedrig",
              text: `${sel}: Inhalt nicht mittig (${parts.join(", ")})`,
              x: xp,
              y: yp,
              box,
              mittigLinie: schiefX,
            });
          }
        }
      }
    }

    // Gleichmäßige Abstände & Gruppen-Zentrierung in Reihen/Spalten (>= 3 Geschwister)
    const reihenKandidaten = [...wurzel.querySelectorAll("nav, .start-symbole, .stufen, .mini-tabs, .chips-leiste, [role='radiogroup'], [role='tablist'], [role='toolbar']")];
    for (const c of reihenKandidaten) {
      const cs = getComputedStyle(c);
      if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) continue;
      const cr = c.getBoundingClientRect();
      if (cr.width < 20 || cr.height < 20 || cr.bottom < 0 || cr.top > vh * 1.5) continue;
      const na = nachbarnAnalyse(c);
      if (!na) continue;
      const cSel = selektorFuer(c);
      const cBox = { left: cr.left, top: cr.top, width: cr.width, height: cr.height };
      const cxp = Math.max(4, Math.min(96, Math.round(((cr.left + cr.width / 2) / vw) * 100)));
      const cyp = Math.max(4, Math.min(96, Math.round(((cr.top + cr.height / 2) / vh) * 100)));
      if (!na.gleichmaessig) {
        befunde.push({
          art: "abstand-ungleich",
          schwere: na.diff >= 8 ? "mittel" : "niedrig",
          text: `${cSel}: ungleiche Abstände (${na.luecken.join(" / ")} px, Δ ${na.diff} px)`,
          x: cxp,
          y: cyp,
          box: cBox,
        });
      }
      if (na.richtung === "x" && (cs.justifyContent === "center" || cs.textAlign === "center")) {
        const innen = innenBoxVon(c);
        const erstes = na.sortiert[0];
        const letztes = na.sortiert[na.sortiert.length - 1];
        const gLinks = r1(erstes.left - innen.left);
        const gRechts = r1((innen.left + innen.width) - (letztes.left + letztes.width));
        const gDiff = r1(Math.abs(gLinks - gRechts));
        if (gLinks >= 6 && gRechts >= 6 && gDiff > Z_TOL) {
          befunde.push({
            art: "zentrierung",
            schwere: gDiff >= 8 ? "mittel" : "niedrig",
            text: `${cSel}: Gruppe nicht mittig (L ${Math.round(gLinks)} / R ${Math.round(gRechts)} px, Δ ${Math.round(gDiff)})`,
            x: cxp,
            y: cyp,
            box: cBox,
            mittigLinie: true,
          });
        }
      }
    }

    const rangSchwere = { hoch: 0, mittel: 1, niedrig: 2 };
    befunde.sort((a, b) => (rangSchwere[a.schwere] ?? 2) - (rangSchwere[b.schwere] ?? 2));

    auditBox = document.createElement("div");
    auditBox.id = "__leifui_audit_box__";
    auditBox.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483644;";
    befunde.slice(0, 14).forEach((b, idx) => {
      if (!b.box) return;
      const f = document.createElement("div");
      const istAusrichtung = b.art === "zentrierung" || b.art === "abstand-ungleich";
      const farbe = b.schwere === "hoch" ? "#e11d48" : istAusrichtung ? "#0284c7" : "#d97706";
      f.style.cssText = `position:fixed;left:${b.box.left}px;top:${b.box.top}px;width:${b.box.width}px;height:${b.box.height}px;border:2px dashed ${farbe};`;
      if (b.mittigLinie) {
        const linie = document.createElement("span");
        linie.style.cssText = "position:absolute;top:0;bottom:0;left:50%;border-left:1px dashed #0284c7;opacity:0.85;";
        f.append(linie);
      }
      const nr = document.createElement("span");
      nr.textContent = String(idx + 1);
      nr.style.cssText = "position:absolute;top:-10px;left:-2px;background:#111;color:#ffd93d;font:700 10px/14px monospace;padding:0 4px;";
      f.append(nr);
      auditBox.append(f);
    });
    document.documentElement.append(auditBox);
    senden({
      typ: "leifui:audit-ergebnis",
      audit: {
        breite: vw,
        hoehe: vh,
        titel: document.title,
        route: `${location.pathname}${location.search}${location.hash}`,
        befunde: befunde.slice(0, 24).map(({ box, mittigLinie, ...rest }, i) => ({ nr: i + 1, ...rest })),
      },
    });
  }

  window.addEventListener("message", (e) => {
    if (e.source !== window.parent || e.origin !== OBERFLAECHE || !e.data?.typ) return;
    const d = e.data;
    if (d.typ === "leifui:css") {
      styleEl("__leifui_studio_css__").textContent = d.aktiv === false ? "" : String(d.css || "");
    } else if (d.typ === "leifui:umgebung") {
      if (d.theme != null && d.theme !== "") {
        document.documentElement.dataset.theme = String(d.theme);
        try { localStorage.setItem("theme", String(d.theme)); } catch {}
      }
      styleEl("__leifui_motion__").textContent = d.bewegungAus
        ? "*,*::before,*::after{animation-duration:0.001ms!important;animation-iteration-count:1!important;transition-duration:0.001ms!important;scroll-behavior:auto!important;}"
        : "";
      senden({ typ: "leifui:tokens", ...tokensSammeln() });
    } else if (d.typ === "leifui:tokens-lesen") {
      senden({ typ: "leifui:tokens", ...tokensSammeln() });
    } else if (d.typ === "leifui:inspektor") {
      inspektorAn = Boolean(d.aktiv);
      if (!inspektorAn) { inspektorAusblenden(); if (hilfe) hilfslinien(null); }
    } else if (d.typ === "leifui:audit") {
      if (d.ausblenden) { if (auditBox) { auditBox.remove(); auditBox = null; } }
      else liveAudit();
    } else if (d.typ === "leifui:ausrichtung-messen") {
      let messung = null;
      try { window.__leifuiAusrichtung.zeichnen({}); messung = window.__leifuiAusrichtung.messen(); } catch (e) { console.warn("LeifUI: Ausrichtung nicht messbar", e); }
      senden({ typ: "leifui:ausrichtung", nr: d.nr, messung, route: `${location.pathname}${location.hash}` });
    } else if (d.typ === "leifui:hilfslinien") {
      const alle = d.alle || [];
      hilfe = d.aus ? null : { linien: d.linien || [], befunde: d.befunde || [], alle, bereiche: [...new Set(alle.map((l) => l.bereich).filter(Boolean))] };
      hilfeBereich = null;
      hilfslinien(null);
    } else if (d.typ === "leifui:reload") {
      location.reload();
    }
  });

  const touchCssUmschreiben = () => {
    if (!touchAktiv) return;
    const durch = (rules) => {
      for (const r of rules || []) {
        if (r.media && /\(\s*(?:any-)?(hover|pointer)/i.test(r.media.mediaText)) {
          try { r.media.mediaText = medienFuerTouch(r.media.mediaText); } catch {}
        }
        if (r.cssRules) durch(r.cssRules);
      }
    };
    for (const s of document.styleSheets) try { durch(s.cssRules); } catch {}
  };

  // Seitenwechsel ohne Neuladen (Router der App): Die Oberfläche hält ihre Seitenreiter passend dazu.
  const ort = () => `${location.pathname}${location.search}${location.hash}`;
  window.navigation?.addEventListener("currententrychange", () => senden({ typ: "leifui:ort", url: ort() }));

  const bereitMelden = () => {
    touchCssUmschreiben();
    if (touchAktiv) setTimeout(touchCssUmschreiben, 1200);
    const t = tokensSammeln();
    const routen = [...new Set([...document.querySelectorAll("a[href^='/'], [data-bereich], [data-view]")]
      .map((el) => el.getAttribute("href") || (el.dataset.bereich ? `?bereich=${el.dataset.bereich}` : ""))
      .filter(Boolean))].slice(0, 15);
    senden({ typ: "leifui:bereit", titel: document.title, url: ort(), routen, ...t });
  };
  if (document.readyState === "complete") setTimeout(bereitMelden, 80);
  else window.addEventListener("load", () => setTimeout(bereitMelden, 120));
})();
