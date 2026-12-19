// LeifUI Studio Bridge: läuft direkt im lokalen App-Iframe für Live-CSS, Token-Erkennung, Element-Inspektor & Audit.
(() => {
  if (window.__leifuiStudioBridge) return;
  window.__leifuiStudioBridge = true;

  // Im Iframe keinen alten Service Worker registrieren lassen (sonst umgeht die App den Live-Proxy).
  if (window.parent !== window) {
    try {
      if (navigator.serviceWorker) {
        navigator.serviceWorker.register = () => Promise.resolve({});
        navigator.serviceWorker.getRegistrations?.().then((l) => l.forEach((r) => r.unregister())).catch(() => {});
      }
    } catch {}
  }
  try {
    if (!localStorage.getItem("statistik_einwilligung")) localStorage.setItem("statistik_einwilligung", "nein");
  } catch {}

  // Handy-/Touch-Emulation (?studio-touch=1): spielt ein echtes Touch-Gerät vor (Hub, matchMedia, CSS-Medienregeln).
  const touchAktiv = /[?&]studio-touch=1\b/.test(location.search);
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
    try { window.parent?.postMessage(daten, window.location.origin); } catch {}
  };

  const styleEl = (id) => {
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement("style");
      el.id = id;
      (document.head || document.documentElement).append(el);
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
      if (cls) teil += `.${cls}`;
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
    const ziele = [...document.querySelectorAll("button, a, input, select, textarea, [role='button']")];
    for (const el of ziele) {
      const st = getComputedStyle(el);
      if (st.display === "none" || st.visibility === "hidden" || Number(st.opacity) === 0) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > vh * 1.5) continue;
      const sel = selektorFuer(el);
      const box = { left: r.left, top: r.top, width: r.width, height: r.height };
      const xp = Math.max(4, Math.min(96, Math.round(((r.left + r.width / 2) / vw) * 100)));
      const yp = Math.max(4, Math.min(96, Math.round(((r.top + r.height / 2) / vh) * 100)));
      if ((el.tagName === "BUTTON" || el.getAttribute("role") === "button") && (r.width < 44 || r.height < 44)) {
        befunde.push({ art: "zielgroesse", schwere: "mittel", text: `${sel}: Tippfläche ${Math.round(r.width)}×${Math.round(r.height)} px (< 44 px)`, x: xp, y: yp, box });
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
    }

    auditBox = document.createElement("div");
    auditBox.id = "__leifui_audit_box__";
    auditBox.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483644;";
    befunde.slice(0, 12).forEach((b, idx) => {
      if (!b.box) return;
      const f = document.createElement("div");
      f.style.cssText = `position:fixed;left:${b.box.left}px;top:${b.box.top}px;width:${b.box.width}px;height:${b.box.height}px;border:2px dashed ${b.schwere === "hoch" ? "#e11d48" : "#d97706"};`;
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
        befunde: befunde.slice(0, 20).map(({ box, ...rest }, i) => ({ nr: i + 1, ...rest })),
      },
    });
  }

  window.addEventListener("message", (e) => {
    if (e.origin !== window.location.origin || !e.data?.typ) return;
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
      try { window.__leifuiAusrichtung.zeichnen({}); messung = window.__leifuiAusrichtung.messen(); } catch {}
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

  const bereitMelden = () => {
    touchCssUmschreiben();
    if (touchAktiv) setTimeout(touchCssUmschreiben, 1200);
    const t = tokensSammeln();
    const routen = [...new Set([...document.querySelectorAll("a[href^='/'], [data-bereich], [data-view]")]
      .map((el) => el.getAttribute("href") || (el.dataset.bereich ? `?bereich=${el.dataset.bereich}` : ""))
      .filter(Boolean))].slice(0, 15);
    senden({ typ: "leifui:bereit", titel: document.title, url: `${location.pathname}${location.search}${location.hash}`, routen, ...t });
  };
  if (document.readyState === "complete") setTimeout(bereitMelden, 80);
  else window.addEventListener("load", () => setTimeout(bereitMelden, 120));
})();
