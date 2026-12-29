// LeifUI Varianten-Rennen – reine Logik: Paarungen planen, Rangliste aus Paarurteilen bilden, Hinweise je Variante sammeln.

/** Paarungen für n Varianten: bis 6 alle gegen alle, darüber je Variante k Gegner (gleichmäßig, wiederholbar). */
export function paarungen(n, { gegner = 4, seed = 7 } = {}) {
  const alle = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) alle.push([i, j]);
  if (n <= 6 || gegner >= n - 1) return alle;
  let z = seed; const zufall = () => (z = (z * 48271) % 2147483647) / 2147483647;
  const grad = Array(n).fill(0), gewaehlt = [];
  const gemischt = alle.map((p) => [zufall(), p]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  for (const [i, j] of gemischt) if (grad[i] < gegner && grad[j] < gegner) { gewaehlt.push([i, j]); grad[i]++; grad[j]++; }
  return gewaehlt;
}

/**
 * Rohe Bradley-Terry-Stärken p (MM-Algorithmus nach Hunter 2004 mit schwacher Glättung): i schlägt j mit p[i] / (p[i] + p[j]).
 * Ohne gespieltes Paar steht null.
 */
export function btStaerken(n, ergebnisse, { schritte = 60, glaettung = 0.25 } = {}) {
  if (n <= 0) return [];
  const w = Array.from({ length: n }, () => Array(n).fill(0));
  const spieleJe = Array(n).fill(0);
  for (const { a, b, urteil } of ergebnisse) {
    if (a === b || a < 0 || b < 0 || a >= n || b >= n) continue;
    spieleJe[a]++; spieleJe[b]++;
    if (urteil === "erste") w[a][b] += 1;
    else if (urteil === "zweite") w[b][a] += 1;
    else { w[a][b] += 0.5; w[b][a] += 0.5; }
  }
  const aktiv = [];
  for (let i = 0; i < n; i++) if (spieleJe[i] > 0) aktiv.push(i);
  const ergebnis = Array(n).fill(null);
  const m = aktiv.length;
  if (m === 0) return ergebnis;
  if (m === 1) { ergebnis[aktiv[0]] = 1; return ergebnis; }

  const p = Array(m).fill(1);
  for (let s = 0; s < schritte; s++) {
    const neu = Array(m).fill(1);
    for (let ai = 0; ai < m; ai++) {
      const i = aktiv[ai];
      let siege = glaettung, nenner = 0;
      for (let aj = 0; aj < m; aj++) {
        if (ai === aj) continue;
        const j = aktiv[aj];
        const spiele = w[i][j] + w[j][i];
        siege += w[i][j];
        if (spiele > 0) nenner += spiele / (p[ai] + p[aj]);
      }
      nenner += glaettung * (1 / (p[ai] + 1));
      neu[ai] = nenner > 0 ? siege / nenner : 1;
    }
    const geo = Math.exp(neu.reduce((s, x) => s + Math.log(Math.max(x, 1e-9)), 0) / m);
    for (let ai = 0; ai < m; ai++) p[ai] = neu[ai] / geo;
  }
  for (let ai = 0; ai < m; ai++) ergebnis[aktiv[ai]] = Math.max(p[ai], 1e-9);
  return ergebnis;
}

/**
 * Bradley-Terry-Stärke auf 0–100 (schwächster bis stärkster) – besonders wichtig bei 10–20 Varianten,
 * wo nicht jeder gegen jeden spielt (Siege gegen starke Gegner zählen mehr).
 */
export function bradleyTerry(n, ergebnisse, optionen) {
  const logs = btStaerken(n, ergebnisse, optionen).map((x) => (x == null ? null : Math.log(x))), da = logs.filter((x) => x != null);
  const min = Math.min(...da), max = Math.max(...da);
  return logs.map((x) => (x == null ? null : max - min < 1e-6 ? 50 : Math.round(((x - min) / (max - min)) * 100)));
}

export const ACHSEN_ZUORDNUNG = {
  ruhe: ["aufgeraeumt", "klarheit", "eine-sache", "lesbarkeit"],
  hierarchie: ["hauptaktion", "hierarchie", "handy", "bedienbarkeit", "gewohnt", "orientierung"],
  charakter: ["charakter", "einheitlich", "kohaesion", "inhalt"],
};

const kriteriumAchse = (id) => {
  const clean = String(id || "").trim().toLowerCase();
  for (const [achse, ids] of Object.entries(ACHSEN_ZUORDNUNG)) {
    if (ids.includes(clean)) return achse;
  }
  return null;
};

/**
 * Mehrdimensionales Achsen-Profil je Variante (Ruhe, Hierarchie, Charakter in 0..100 %),
 * ermittelt aus reihenfolge-konsistenten Kriterien-Urteilen (beide Reihenfolgen gleich).
 */
export function achsenProfil(namen, ergebnisse = []) {
  const summen = new Map(namen.map((n) => [n, {
    ruhe: { p: 0, g: 0 },
    hierarchie: { p: 0, g: 0 },
    charakter: { p: 0, g: 0 },
  }]));
  for (const { a, b, l1, l2 } of ergebnisse || []) {
    if (!namen[a] || !namen[b]) continue;
    const k1 = new Map((l1?.kriterien || []).map((k) => [String(k.id || "").toLowerCase(), k.besser]));
    const k2 = new Map((l2?.kriterien || []).map((k) => [String(k.id || "").toLowerCase(), k.besser]));
    for (const [id, b1] of k1) {
      const achse = kriteriumAchse(id);
      if (!achse) continue;
      const b2 = k2.get(id);
      if (!b2) continue;
      const s1 = b1 === "A" ? "erste" : b1 === "B" ? "zweite" : "gleich";
      const s2 = b2 === "A" ? "zweite" : b2 === "B" ? "erste" : "gleich";
      if (s1 !== s2) continue;
      const ea = summen.get(namen[a])[achse];
      const eb = summen.get(namen[b])[achse];
      ea.g++; eb.g++;
      if (s1 === "erste") ea.p += 1;
      else if (s1 === "zweite") eb.p += 1;
      else { ea.p += 0.5; eb.p += 0.5; }
    }
  }
  const aus = new Map();
  for (const [name, obj] of summen) {
    aus.set(name, {
      ruhe: obj.ruhe.g ? Math.round((obj.ruhe.p / obj.ruhe.g) * 100) : null,
      hierarchie: obj.hierarchie.g ? Math.round((obj.hierarchie.p / obj.hierarchie.g) * 100) : null,
      charakter: obj.charakter.g ? Math.round((obj.charakter.p / obj.charakter.g) * 100) : null,
    });
  }
  return aus;
}

/** Zählt Zusammenhangskomponenten der gespielten Varianten (bei > 1 ist der Bradley-Terry-Graph unverbunden). */
export function komponentenAnzahl(n, ergebnisse = []) {
  const gespielte = new Set();
  const adj = Array.from({ length: n }, () => new Set());
  for (const { a, b } of ergebnisse || []) {
    if (a === b || a < 0 || b < 0 || a >= n || b >= n) continue;
    gespielte.add(a); gespielte.add(b);
    adj[a].add(b); adj[b].add(a);
  }
  if (!gespielte.size) return 0;
  const besucht = new Set();
  let komp = 0;
  for (const start of gespielte) {
    if (besucht.has(start)) continue;
    komp++;
    const q = [start];
    besucht.add(start);
    while (q.length) {
      const cur = q.shift();
      for (const nxt of adj[cur]) if (!besucht.has(nxt)) { besucht.add(nxt); q.push(nxt); }
    }
  }
  return komp;
}

/**
 * Plant die nächste Schweizer-Turnier-Runde für n Varianten:
 * ordnet nach bisheriger Stärke/Punkten und paart ungespielte Nachbarn (konzentriert Vergleiche auf die Spitze).
 */
export function schweizerPaarungen(n, ergebnisse = [], { bereits = ergebnisse } = {}) {
  if (n < 2) return [];
  const gespielt = new Set();
  const zaehler = Array(n).fill(0);
  const punkte = Array(n).fill(0);
  for (const { a, b, urteil } of bereits || []) {
    if (a === b || a < 0 || b < 0 || a >= n || b >= n) continue;
    const key = `${Math.min(a, b)}-${Math.max(a, b)}`;
    gespielt.add(key);
    zaehler[a]++; zaehler[b]++;
    if (urteil === "erste") punkte[a] += 1;
    else if (urteil === "zweite") punkte[b] += 1;
    else { punkte[a] += 0.5; punkte[b] += 0.5; }
  }
  const bt = bradleyTerry(n, ergebnisse);
  const reihe = Array.from({ length: n }, (_, i) => i).sort((x, y) =>
    (bt[y] ?? -1) - (bt[x] ?? -1)
    || punkte[y] - punkte[x]
    || zaehler[x] - zaehler[y]
    || x - y);
  const vergeben = new Set();
  const paare = [];
  for (let i = 0; i < reihe.length; i++) {
    const a = reihe[i];
    if (vergeben.has(a)) continue;
    let gegner = null;
    for (let j = i + 1; j < reihe.length; j++) {
      const b = reihe[j];
      if (vergeben.has(b)) continue;
      if (!gespielt.has(`${Math.min(a, b)}-${Math.max(a, b)}`)) { gegner = b; break; }
    }
    if (gegner != null) {
      vergeben.add(a); vergeben.add(gegner);
      paare.push([Math.min(a, gegner), Math.max(a, gegner)]);
    }
  }
  return paare;
}

/** Rangliste: Bradley-Terry-Stärke, Achsen-Profil und Siegquote; Gespielte immer vor Ungespielten. */
export function rangliste(namen, ergebnisse) {
  const p = namen.map((name) => ({ name, punkte: 0, spiele: 0, siege: 0, niederlagen: 0, unsicher: 0 }));
  const direkt = new Map();
  for (const { a, b, urteil } of ergebnisse) {
    const A = p[a], B = p[b];
    if (!A || !B || a === b) continue;
    A.spiele++; B.spiele++;
    if (urteil === "erste") { A.punkte += 1; A.siege++; B.niederlagen++; direkt.set(`${a}>${b}`, 1); }
    else if (urteil === "zweite") { B.punkte += 1; B.siege++; A.niederlagen++; direkt.set(`${b}>${a}`, 1); }
    else { A.punkte += 0.5; B.punkte += 0.5; if (urteil === "unsicher") { A.unsicher++; B.unsicher++; } }
  }
  const bt = bradleyTerry(namen.length, ergebnisse);
  const achsenMap = achsenProfil(namen, ergebnisse);
  const quote = (x) => (x.spiele ? x.punkte / x.spiele : 0);
  return p.map((x, i) => ({
    ...x,
    index: i,
    quote: quote(x),
    staerke: bt[i],
    verlaesslich: x.spiele >= 2,
    achsen: achsenMap.get(x.name) || { ruhe: null, hierarchie: null, charakter: null },
  }))
    .sort((x, y) => (y.spiele > 0 ? 1 : 0) - (x.spiele > 0 ? 1 : 0)
      || (y.staerke ?? -1) - (x.staerke ?? -1)
      || y.quote - x.quote
      || (direkt.get(`${y.index}>${x.index}`) ? 1 : direkt.get(`${x.index}>${y.index}`) ? -1 : 0))
    .map((x, i) => ({ ...x, platz: i + 1 }));
}

/** Hinweise je Variante aus den Läufen sammeln. Lauf 1: A = erste, B = zweite; Lauf 2: A = zweite, B = erste. */
export function hinweiseJeVariante(namen, ergebnisse, max = 4) {
  const m = new Map(namen.map((n) => [n, []]));
  for (const { a, b, l1, l2 } of ergebnisse) {
    for (const h of l1?.hinweise || []) m.get(namen[h.bild === "A" ? a : b])?.push(h);
    for (const h of l2?.hinweise || []) m.get(namen[h.bild === "A" ? b : a])?.push(h);
  }
  for (const [k, l] of m) { const gesehen = new Set(); m.set(k, l.filter((h) => { const s = `${h.stelle}|${h.problem}`.toLowerCase(); if (gesehen.has(s)) return false; gesehen.add(s); return true; }).slice(0, max)); }
  return m;
}

const achseText = (v) => (v == null ? "–" : `${v} %`);

/** Markdown-Bericht der Rangliste inkl. Achsen, geschützten Kern-Elementen und Graph-Hinweisen. */
export function rennenBericht(rang, hinweise, { ziel, paare, gespielt = null, abgebrochenGrund = null, unverbunden = false, profilBiasHinweis = null, kern = [] }) {
  const z = ["# LeifUI Varianten-Rennen", "", `Designziel: ${ziel}`, `Paarungen: ${paare} (je Paar zwei Läufe, Reihenfolge vertauscht, Bradley-Terry-Rangliste)`];
  if (kern?.length) z.push(`Geschützte Kern-Elemente: ${kern.join(", ")}`);
  if (gespielt != null && gespielt < paare) {
    z.push(`Status: Teillauf (${gespielt} von ${paare} Paarungen geprüft${abgebrochenGrund ? ` – ${abgebrochenGrund}` : ""})`);
  }
  if (unverbunden) z.push("Hinweis: Teilgruppen im Vergleichsgraph sind nicht verbunden – Stärke zwischen unverbundenen Gruppen nur grob vergleichbar.");
  if (profilBiasHinweis) z.push(`Hinweis Profil-Bias: ${profilBiasHinweis}`);
  z.push("", "| Platz | Variante | Stärke | Quote | Ruhe | Hierarchie | Charakter | Siege | Niederlagen | Unsicher |", "|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|");
  for (const r of rang) {
    const q = r.spiele ? `${(r.quote * 100).toFixed(0)} %` : "ungeprüft";
    const ac = r.achsen || {};
    z.push(`| ${r.platz} | ${r.name} | ${r.staerke ?? "–"} | ${q} | ${achseText(ac.ruhe)} | ${achseText(ac.hierarchie)} | ${achseText(ac.charakter)} | ${r.siege} | ${r.niederlagen} | ${r.unsicher} |`);
  }
  z.push("", "## Hinweise je Variante", "");
  for (const r of rang) { z.push(`### ${r.platz}. ${r.name}`); const h = hinweise.get(r.name) || []; if (!h.length) z.push("- keine"); for (const x of h) z.push(`- **${x.stelle}**: ${x.problem} → ${x.vorschlag}`); z.push(""); }
  z.push("Die Auswahl trifft der Mensch; LeifUI ordnet nur ein.");
  return z.join("\n");
}

const escHtml = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Eigenständige HTML-Galerie mit eingebetteten Bildern (Base64-Data-URIs), Achsen-Sortierung und Lightbox. */
export function rennenGalerieHtml(rang, hinweise, bilder = new Map(), { ziel = "", paare = 0, gespielt = null, abgebrochenGrund = null, kern = [] } = {}) {
  const getBild = (name) => (bilder instanceof Map ? bilder.get(name) : bilder?.[name]) || "";
  const getHinweise = (name) => (hinweise instanceof Map ? hinweise.get(name) : hinweise?.[name]) || [];
  const statusText = gespielt != null && gespielt < paare
    ? `Teillauf: ${gespielt} von ${paare} Paarungen${abgebrochenGrund ? ` (${abgebrochenGrund})` : ""}`
    : `${paare} Paarungen geprüft`;

  const karten = rang.map((r, idx) => {
    const src = getBild(r.name);
    const q = r.spiele ? `${(r.quote * 100).toFixed(0)} %` : "ungeprüft";
    const ac = r.achsen || {};
    const hinweisHtml = getHinweise(r.name)
      .map((x) => `<li><strong>${escHtml(x.stelle)}</strong>: ${escHtml(x.problem)} → ${escHtml(x.vorschlag)}</li>`)
      .join("") || "<li class='leer'>Keine Hinweise</li>";
    return `<article class="karte" data-idx="${idx}" data-name="${escHtml(r.name)}" data-gesamt="${r.staerke ?? -1}" data-ruhe="${ac.ruhe ?? -1}" data-hierarchie="${ac.hierarchie ?? -1}" data-charakter="${ac.charakter ?? -1}">
  <div class="kopf"><span class="platz">#${r.platz}</span><strong>${escHtml(r.name)}</strong><span class="werte">Stärke ${escHtml(r.staerke ?? "–")} · ${escHtml(q)}</span></div>
  ${src ? `<button type="button" class="bild-btn" data-open="${idx}"><img src="${escHtml(src)}" alt="${escHtml(r.name)}"></button>` : `<div class="kein-bild">Kein Bild</div>`}
  <div class="achsen"><span>Ruhe: ${escHtml(achseText(ac.ruhe))}</span><span>Hierarchie: ${escHtml(achseText(ac.hierarchie))}</span><span>Charakter: ${escHtml(achseText(ac.charakter))}</span></div>
  <div class="bilanz">S ${r.siege} · N ${r.niederlagen} · U ${r.unsicher}</div>
  <ul class="hinweise">${hinweisHtml}</ul>
</article>`;
  }).join("\n");

  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>LeifUI Varianten-Galerie</title>
<style>
  :root{--bg:#f7f5f0;--card:#fff;--ink:#111;--muted:#524f49;--accent:#ffd93d}
  *{box-sizing:border-box}
  body{margin:0;padding:24px;background:var(--bg);color:var(--ink);font:15px/1.45 system-ui,-apple-system,sans-serif}
  header{max-width:1320px;margin:0 auto 20px;padding:16px 20px;background:var(--card);border:2px solid var(--ink);box-shadow:3px 3px 0 var(--ink);display:flex;flex-wrap:wrap;gap:12px;justify-content:space-between;align-items:center}
  h1{margin:0;font-size:20px}
  .meta{font-size:13px;color:var(--muted)}
  .sortbar{display:flex;flex-wrap:wrap;gap:6px}
  .sortbar button{border:2px solid var(--ink);background:var(--bg);padding:6px 10px;font:700 13px/1 system-ui,sans-serif;cursor:pointer}
  .sortbar button.aktiv{background:var(--ink);color:var(--accent)}
  .grid{max-width:1320px;margin:0 auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px}
  .karte{background:var(--card);border:2px solid var(--ink);box-shadow:3px 3px 0 var(--ink);padding:14px;display:flex;flex-direction:column;gap:10px}
  .kopf{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  .platz{background:var(--accent);border:2px solid var(--ink);padding:2px 8px;font-weight:700}
  .werte{margin-left:auto;font:600 12px/1.2 ui-monospace,monospace;color:var(--muted)}
  .bild-btn{padding:0;border:2px solid var(--ink);background:#faf9f6;cursor:zoom-in;overflow:hidden;height:280px;display:flex;align-items:center;justify-content:center}
  .bild-btn img{width:100%;height:100%;object-fit:contain;display:block}
  .kein-bild{height:120px;border:1px dashed var(--muted);display:flex;align-items:center;justify-content:center;color:var(--muted)}
  .achsen{display:flex;flex-wrap:wrap;gap:6px;font:600 11px/1.2 ui-monospace,monospace}
  .achsen span{background:var(--bg);border:1px solid var(--ink);padding:3px 6px}
  .bilanz{font:600 12px/1 ui-monospace,monospace;color:var(--muted)}
  .hinweise{margin:0;padding-left:18px;font-size:13px;display:flex;flex-direction:column;gap:4px}
  .hinweise .leer{color:var(--muted);list-style:none;margin-left:-18px}
  .lightbox{position:fixed;inset:0;background:rgba(17,17,17,.88);display:none;align-items:center;justify-content:center;padding:24px;z-index:50}
  .lightbox.an{display:flex}
  .lb-box{background:var(--card);border:3px solid var(--ink);max-width:94vw;max-height:94vh;display:flex;flex-direction:column;gap:10px;padding:14px}
  .lb-bar{display:flex;align-items:center;gap:10px;justify-content:space-between}
  .lb-bar button{border:2px solid var(--ink);background:var(--card);padding:6px 12px;font-weight:700;cursor:pointer}
  .lb-box img{max-width:88vw;max-height:78vh;object-fit:contain;display:block}
</style>
</head>
<body>
<header>
  <div><h1>LeifUI Varianten-Galerie</h1><div class="meta">Designziel: ${escHtml(ziel || "–")}${kern?.length ? ` · Kern: ${escHtml(kern.join(", "))}` : ""}</div></div>
  <div class="sortbar" aria-label="Nach Achse sortieren">
    <button type="button" class="aktiv" data-sort="gesamt">Gesamt</button>
    <button type="button" data-sort="ruhe">Ruhe &amp; Klarheit</button>
    <button type="button" data-sort="hierarchie">Hierarchie</button>
    <button type="button" data-sort="charakter">Charakter &amp; Stil</button>
  </div>
  <div class="meta"><strong>${escHtml(statusText)}</strong> · ${rang.length} Varianten</div>
</header>
<main class="grid" id="grid">${karten}</main>
<div class="lightbox" id="lb" role="dialog" aria-modal="true" aria-label="Großansicht">
  <div class="lb-box">
    <div class="lb-bar"><strong id="lbTitel"></strong><div style="display:flex;gap:8px"><button type="button" id="lbPrev">←</button><button type="button" id="lbNext">→</button><button type="button" id="lbClose">Schließen</button></div></div>
    <img id="lbImg" alt="">
  </div>
</div>
<script>
(() => {
  const grid = document.getElementById('grid');
  const getItems = () => [...grid.querySelectorAll('.karte')].map((el) => ({ name: el.dataset.name, src: el.querySelector('img')?.src || '' }));
  const lb = document.getElementById('lb'), lbImg = document.getElementById('lbImg'), lbTitel = document.getElementById('lbTitel');
  let cur = 0;
  const zeige = (i) => {
    const imgs = getItems();
    cur = (i + imgs.length) % imgs.length;
    if (!imgs[cur]?.src) return;
    lbImg.src = imgs[cur].src; lbImg.alt = imgs[cur].name; lbTitel.textContent = imgs[cur].name;
    lb.classList.add('an');
  };
  grid.addEventListener('click', (e) => {
    const b = e.target.closest('[data-open]');
    if (!b) return;
    const cards = [...grid.querySelectorAll('.karte')];
    zeige(cards.indexOf(b.closest('.karte')));
  });
  document.querySelectorAll('[data-sort]').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('[data-sort]').forEach((x) => x.classList.toggle('aktiv', x === b));
    const key = b.dataset.sort;
    const cards = [...grid.querySelectorAll('.karte')];
    cards.sort((a, c) => Number(c.dataset[key] ?? -1) - Number(a.dataset[key] ?? -1) || Number(c.dataset.gesamt) - Number(a.dataset.gesamt));
    cards.forEach((c) => grid.append(c));
  }));
  document.getElementById('lbClose').onclick = () => lb.classList.remove('an');
  document.getElementById('lbPrev').onclick = () => zeige(cur - 1);
  document.getElementById('lbNext').onclick = () => zeige(cur + 1);
  lb.addEventListener('click', (e) => { if (e.target === lb) lb.classList.remove('an'); });
  window.addEventListener('keydown', (e) => {
    if (!lb.classList.contains('an')) return;
    if (e.key === 'Escape') lb.classList.remove('an');
    else if (e.key === 'ArrowLeft') zeige(cur - 1);
    else if (e.key === 'ArrowRight') zeige(cur + 1);
  });
})();
</script>
</body>
</html>`;
}
