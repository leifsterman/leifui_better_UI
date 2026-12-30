// LeifUI Atelier – Oberfläche. Zustand kommt vom lokalen Server (/api/atelier/stand), hier liegt nur die Ansicht.
(() => {
  const TOKEN = document.querySelector('meta[name="leifui-token"]').content;
  // Jede laufende App liegt auf einem eigenen Port: Ihre Skripte kommen so nicht an diese Seite, den Schlüssel oder andere Apps.
  const VORSCHAU = document.querySelector('meta[name="leifui-vorschau"]'), appAdresse = () => `http://${location.hostname}:${S.vorschauPort || VORSCHAU.content}`;
  const $ = (s) => document.querySelector(s);
  const S = { version: 0, p: null, projekte: [], jobs: [], max: {}, ansicht: "vergleich", gruppe: null, wahl: null, seite: null, pc: false, waehlen: false, bereich: null, runde: null, nr: null, stand: null, tafel: "varianten", neu: false, info: null, infoKey: "", gemeldet: new Set(), phasen: [], plan: null, f: {} };

  // ---- Helfer
  function el(tag, attr = {}, ...kinder) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attr)) {
      if (v == null || v === false) continue;
      if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (k === "stil") e.style.cssText = v;
      else if (k in e && typeof v !== "string") e[k] = v;
      else e.setAttribute(k, v === true ? "" : v);
    }
    e.append(...kinder.flat(3).filter((x) => x != null && x !== false));
    return e;
  }
  const knopf = (text, onclick, klasse = "", mehr = {}) => el("button", { type: "button", class: `knopf ${klasse}`, onclick, ...mehr }, text);
  const abschnitt = (titel, ...k) => el("section", { class: "abschnitt" }, titel && el("h3", {}, titel), ...k);
  const mehrzahl = (n, ein, viele) => `${n} ${n === 1 ? ein : viele}`;
  const wert = (n) => String(n).replace(".", ",");

  async function ruf(pfad, daten) {
    const r = await fetch(`/api/atelier/${pfad}`, { method: daten ? "POST" : "GET", headers: { "x-leifui-token": TOKEN, "content-type": "application/json" }, body: daten ? JSON.stringify(daten) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.fehler || `Server meldet ${r.status}.`);
    return j;
  }
  function melden(text) {
    const m = $("#meldung");
    m.hidden = !text;
    m.replaceChildren(...(text ? [el("span", {}, text), knopf("Schließen", () => melden(""), "leise")] : []));
  }
  /** Führt eine Aktion aus; sperrt den Knopf, bis der Server geantwortet hat. */
  async function tun(aktion, daten = {}, ereignis = null) {
    const k = ereignis?.currentTarget;
    if (k) k.disabled = true;
    try { const r = await ruf(aktion, { projekt: S.p?.id, ...daten }); melden(""); return r; }
    catch (e) { melden(e.message); return null; }
    finally { if (k) k.disabled = false; }
  }
  const design = (id = S.wahl) => S.p?.knoten.find((k) => k.id === id) || null;
  const laufend = (art, knoten) => S.jobs.find((j) => !j.ende && j.art === art && (!knoten || j.knoten === knoten));
  const istApp = () => S.p?.art === "app";
  const gruppeVon = (k) => k?.eltern || null;
  const KI = { claude: "Claude", codex: "GPT", gemini: "Gemini" };
  const lauf = () => S.p?.verfahren?.at(-1) || null;
  /** Bis zur Wahl zählt nur das Verfahren: Baum und Bearbeiten-Tafel bleiben so lange zu. */
  const gebunden = () => Boolean(lauf()) && lauf().status !== "fertig";
  const zurWahl = (k) => lauf()?.status === "entscheiden" && lauf().finale.includes(k?.id);

  // ---- Bilder anhängen (Datei, Einfügen, Ziehen); große Bilder werden vor dem Senden verkleinert
  async function bildLesen(datei) {
    if (!/^image\/(png|jpeg|webp)$/.test(datei.type)) throw new Error("Nur PNG, JPEG oder WebP.");
    const b = await createImageBitmap(datei), f = Math.min(1, 1600 / Math.max(b.width, b.height));
    const c = el("canvas"); c.width = Math.round(b.width * f); c.height = Math.round(b.height * f);
    const z = c.getContext("2d"); z.fillStyle = "#fff"; z.fillRect(0, 0, c.width, c.height); z.drawImage(b, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.88);
  }
  const feldVon = (name) => (S.f[name] ||= { text: "", bilder: [] });
  function bilderFeld(name, { beschriftung, platzhalter = "", zeilen = 3, klasse = "", nurText = false }) {
    const f = feldVon(name), bilder = el("div", { class: "bilder" }), id = `feld-${name}`;
    const malen = () => bilder.replaceChildren(...f.bilder.map((b, i) => el("figure", {}, el("img", { src: b, alt: `Bild ${i + 1}` }), el("button", { type: "button", "aria-label": `Bild ${i + 1} entfernen`, onclick: () => { f.bilder.splice(i, 1); malen(); } }, "×"))));
    const dazu = async (dateien) => {
      try { for (const d of dateien) { if (f.bilder.length >= (S.max.anhaenge || 4)) { melden(`Höchstens ${S.max.anhaenge || 4} Bilder.`); break; } f.bilder.push(await bildLesen(d)); } } catch (e) { melden(e.message); }
      malen();
    };
    const datei = el("input", { type: "file", accept: "image/png,image/jpeg,image/webp", multiple: true, hidden: true, onchange: (e) => { dazu([...e.target.files]); e.target.value = ""; } });
    const text = el("textarea", { class: `feld ${klasse}`, id, "data-feld": name, rows: String(zeilen), placeholder: platzhalter, oninput: (e) => { f.text = e.target.value; }, onpaste: (e) => { const b = [...e.clipboardData.files]; if (b.length && !nurText) { e.preventDefault(); dazu(b); } } });
    text.value = f.text;
    malen();
    const a = el("div", { class: "ablage", ondragover: (e) => { e.preventDefault(); a.classList.add("zieht"); }, ondragleave: () => a.classList.remove("zieht"), ondrop: (e) => { e.preventDefault(); a.classList.remove("zieht"); dazu([...e.dataTransfer.files]); } },
      el("label", { class: "beschriftung", for: id }, beschriftung), text, !nurText && bilder,
      !nurText && el("div", { class: "reihe" }, knopf("Bild anhängen", () => datei.click()), el("span", { class: "klein" }, "oder mit Strg+V einfügen"), datei));
    return a;
  }
  const bildAdresse = (name) => `/atelier/bild?projekt=${encodeURIComponent(S.p.id)}&name=${encodeURIComponent(name)}&t=${TOKEN}`;
  /** Ein Platz für genau ein Bild: Datei wählen, hineinziehen oder einfügen. beim(bild) speichert es. */
  function bildPlatz(beim, { text = "Bild wählen", name = text, klasse = "", inhalt = [] } = {}) {
    const nimm = async (dateien) => {
      const d = [...dateien].find((x) => x.type.startsWith("image/"));
      if (!d) { melden("Das ist kein Bild. Möglich sind PNG, JPEG oder WebP."); return; }
      w.classList.add("laedt");
      try { await beim(await bildLesen(d)); } catch (e) { melden(e.message); }
      w.classList.remove("laedt");
    };
    const datei = el("input", { type: "file", accept: "image/png,image/jpeg,image/webp", hidden: true, onchange: (e) => { if (e.target.files.length) nimm(e.target.files); e.target.value = ""; } });
    const w = el("div", { class: `bildplatz ${klasse}`, onpaste: (e) => { if (e.clipboardData.files.length) { e.preventDefault(); e.stopPropagation(); nimm(e.clipboardData.files); } }, ondragover: (e) => { e.preventDefault(); w.classList.add("zieht"); }, ondragleave: () => w.classList.remove("zieht"), ondrop: (e) => { e.preventDefault(); w.classList.remove("zieht"); nimm(e.dataTransfer.files); } },
      ...inhalt, knopf(text, () => datei.click(), "", { "aria-label": name }), datei);
    w.nimm = nimm;
    return w;
  }
  async function kopieren(text, e) {
    const k = e.currentTarget, vorher = k.textContent;
    try { await navigator.clipboard.writeText(text); k.textContent = "Kopiert"; setTimeout(() => { k.textContent = vorher; }, 2000); }
    catch { zeigen(el("h2", {}, "Bitte von Hand kopieren"), el("pre", { tabIndex: 0 }, text)); }
  }
  const feldLeeren = (name) => { S.f[name] = { text: "", bilder: [] }; };
  function zaehler(name, std, min, max, beschriftung) {
    const akt = () => Math.max(min, Math.min(max, S.f[name] ?? std)), aus = el("output", { "aria-live": "polite" });
    const setzen = (n) => { S.f[name] = n; aus.textContent = n; minus.disabled = n <= min; plus.disabled = n >= max; aus.dispatchEvent(new CustomEvent("anzahl", { bubbles: true, detail: n })); };
    const minus = el("button", { type: "button", "aria-label": `${beschriftung}: weniger`, onclick: () => setzen(akt() - 1) }, "−"), plus = el("button", { type: "button", "aria-label": `${beschriftung}: mehr`, onclick: () => setzen(akt() + 1) }, "+");
    const z = el("div", { class: "zaehler", role: "group", "aria-label": beschriftung }, minus, aus, plus);
    setzen(akt());
    z.wert = akt;
    return z;
  }
  const zaehlerZeile = (text, z) => el("div", { class: "zeile" }, el("span", {}, text), z);
  const segment = (name, liste, akt, beim) => {
    const s = el("div", { class: "segment", role: "radiogroup", "aria-label": name }, liste.map(([id, t]) => el("button", { type: "button", role: "radio", "aria-checked": String(id === akt), tabIndex: id === akt ? 0 : -1, onclick: () => { if (id !== akt) beim(id); } }, t)));
    s.addEventListener("keydown", (e) => { const n = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]; if (n) { e.preventDefault(); beim(liste[(liste.findIndex(([id]) => id === akt) + n + liste.length) % liste.length][0]); document.querySelector(`[role=radiogroup][aria-label="${name}"] [aria-checked=true]`)?.focus(); } });
    return s;
  };
  const schoen = (b) => { const t = String(b || "").replace(/-/g, " "); return t.charAt(0).toUpperCase() + t.slice(1); };
  const seitenTitel = (id) => S.p.seiten.find((s) => s.id === id)?.titel || "";
  /** Antippen starten oder beenden. Danach gilt automatisch wieder: Die App lässt sich normal bedienen. */
  function bereichWaehlen(an) { Object.assign(S, { waehlen: an, ansicht: "einzeln", runde: null, nr: null, stand: null }); if (an) { S.tafel = "bereich"; S.bereich = null; tafelZeigen(false); } malen(); }

  // ---- Server-Zustand
  async function verfolgen() {
    for (;;) {
      try {
        const fuer = S.p?.id, z = await ruf(`stand?v=${S.version}${fuer ? `&projekt=${encodeURIComponent(fuer)}` : ""}`);
        // Der Server wählt beim Laden selbst ein Projekt: Seine App muss verbunden sein, bevor der Rahmen sie lädt.
        if (S.p?.id === fuer && z.projekt?.art === "app" && z.projekt.id !== fuer) await ruf("oeffnen", { projekt: z.projekt.id }).catch((e) => melden(e.message));
        // Wurde inzwischen ein anderes Projekt geöffnet, ist diese Antwort veraltet.
        if (S.p?.id === fuer) uebernehmenStand(z);
        if (verfolgen.weg) { verfolgen.weg = false; melden(""); }
      } catch { verfolgen.weg = true; melden("Verbindung zum lokalen LeifUI-Server unterbrochen. Neu öffnen mit: leifui atelier"); await new Promise((ok) => setTimeout(ok, 3000)); }
    }
  }
  function uebernehmenStand(z) {
    const vorher = S.p;
    Object.assign(S, { version: z.version, projekte: z.projekte, jobs: z.jobs, vorschauPort: z.vorschauPort, max: z.max, standardKriterien: z.standardKriterien, bibliotheken: z.bibliotheken || [], phasen: z.phasen || [] });
    S.p = z.projekt;
    if (vorher?.id !== S.p?.id) { Object.assign(S, { wahl: S.p?.gewaehlt || null, gruppe: null, seite: null, bereich: null, runde: null, nr: null, stand: null, pc: S.p?.geraet === "desktop", infoKey: "" }); for (const j of S.jobs) if (j.ende) S.gemeldet.add(j.id); }
    const v = lauf(), alt = vorher?.id === S.p?.id ? vorher?.verfahren?.at(-1) : null;
    if (v && (vorher?.id !== S.p.id || alt?.id !== v.id || (alt.status !== v.status && v.status === "entscheiden"))) Object.assign(S, { ansicht: "verfahren", runde: null, nr: null, stand: null, waehlen: false });
    else if (S.ansicht === "verfahren" && !v) S.ansicht = "vergleich";
    if (vorher?.id !== S.p?.id && S.p?.bildentwuerfe?.length && !S.p.knoten.length) S.ansicht = "bilder";
    document.title = v?.status === "entscheiden" ? "Du bist dran: LeifUI" : "LeifUI Atelier";
    if (S.p && !design()) { S.wahl = (S.p.knoten.find((k) => !k.verworfen) || S.p.knoten[0])?.id || null; S.gruppe = gruppeVon(design()); }
    if (S.p && !S.p.seiten.some((s) => s.id === S.seite)) S.seite = S.p.seiten[0]?.id || null;
    for (const j of S.jobs) {
      if (!j.ende || S.gemeldet.has(j.id)) continue;
      S.gemeldet.add(j.id);
      if (j.fehler.length) melden(`${j.titel}: ${j.fehler[0]}${j.fehler.length > 1 ? ` (und ${j.fehler.length - 1} weitere)` : ""}`);
      if (j.art === "bereich" && j.knoten === S.wahl && j.status !== "fehler") { S.runde = S.p.bereichsrunden.filter((r) => r.knoten === j.knoten).at(-1)?.id || null; S.nr = null; S.ansicht = "einzeln"; }
      if (j.art === "ausbild" && S.ansicht === "bilder") { const neu = S.p.knoten.find((k) => k.job === j.id && k.seiten.length); if (neu) Object.assign(S, { wahl: neu.id, gruppe: null, ansicht: "einzeln", tafel: "stil" }); }
    }
    malen();
  }
  async function infoLaden() {
    const k = design();
    if (!k) return;
    const key = `${S.p.id}:${k.id}:${k.stand}:${k.seiten.length}:${Object.keys(k.bilder).length}`;
    if (key === S.infoKey) return;
    S.infoKey = key;
    S.info = await ruf(`design?projekt=${encodeURIComponent(S.p.id)}&design=${k.id}`).catch(() => null);
    tafelMalen();
  }

  // ---- Rahmen (Geräte mit echter, klickbarer Vorschau)
  const rahmen = new Map();
  const standVon = (k) => S.stand != null && k.id === S.wahl && S.ansicht === "einzeln" ? S.stand : k.stand;
  /** Seite der App. Verkettet statt aufgelöst: „//fremd“ oder „javascript:“ aus einer Projektdatei bleibt so ein Pfad der App. */
  const appSeite = (pfad) => new URL(`${appAdresse()}/${String(pfad || "/").replace(/^[\s\\/]+/, "")}`);
  function adresse(k, { runde = null, nr = null } = {}) {
    if (istApp()) { const u = appSeite(S.p.seiten.find((s) => s.id === S.seite)?.pfad); if (!S.pc) u.search += `${u.search ? "&" : "?"}studio-touch=1`; return u.href; }
    const q = new URLSearchParams({ projekt: S.p.id, design: k.id, stand: standVon(k), b: Object.values(k.bilder).join(".") });
    if (runde) { q.set("runde", runde); q.set("nr", nr); }
    return `/atelier/entwurf?${q}`;
  }
  /** Adresse einer App-Seite ohne LeifUIs Zusatz, zum Vergleichen. */
  const ortVon = (pfad) => { const u = appSeite(pfad); return u.pathname.replace(/\/+$/, "") + u.search.replace(/[?&]studio-touch=1/, "") + u.hash; };
  /** Der Mensch klickt sich in der App weiter: Reiter, Auswahl und Kommentare gehören ab dann zur neuen Seite. */
  function ortMerken(t, url) {
    t.ort = ortVon(url);
    const s = S.p.seiten.find((x) => ortVon(x.pfad || "/") === t.ort);
    if (!s || s.id === S.seite || S.ansicht !== "einzeln" || !t.x.einzeln) return;
    Object.assign(S, { seite: s.id, bereich: null });
    t.src = adresse(t.x.k); // schon da, nicht neu laden
    malen();
  }
  function liste() {
    if (S.ansicht === "bilder") return [];
    if (S.ansicht === "verfahren") {
      const v = lauf(), platz = (k) => v.auswertung?.plaetze.findIndex((p) => v.entwuerfe[p.i]?.knoten === k.id) ?? -1;
      const ks = v.status === "entscheiden" ? v.finale.map((id) => design(id)) : S.p.knoten.filter((k) => k.verfahren === v.id);
      if (v.status === "fertig") ks.sort((a, b) => (platz(a) + 99) % 99 - (platz(b) + 99) % 99);
      return ks.map((k) => ({ key: `v:${k.id}`, k, v }));
    }
    if (S.ansicht === "vergleich") {
      const ks = S.p.knoten.filter((k) => (k.eltern || null) === S.gruppe && (!k.verworfen || k.id === S.wahl));
      const eltern = S.gruppe && design(S.gruppe);
      return [...(eltern ? [eltern] : []), ...ks].map((k) => ({ key: k.id, k }));
    }
    const k = design(), r = S.runde && S.p.bereichsrunden.find((x) => x.id === S.runde);
    if (!k) return [];
    if (!r || r.knoten !== k.id) return [{ key: `e:${k.id}`, k, einzeln: true }];
    const alle = [{ key: `r:${r.id}:jetzt`, k, r, nr: null }, ...r.vorschlaege.map((v, nr) => ({ key: `r:${r.id}:${nr}`, k, r, v, nr }))];
    return S.nr != null ? alle.filter((x) => x.nr === S.nr).map((x) => ({ ...x, key: `${x.key}:gross`, einzeln: true })) : alle;
  }
  function groesse(n, einzeln) {
    const f = $("#flaeche"), W = f.clientWidth - 44 /* Innenabstand und Rundung */, H = f.clientHeight - 40, b = S.pc ? 1280 : 390, h = S.pc ? 800 : 844;
    if (!W || !H) return { b, h, z: 0.5 };
    const spalten = einzeln ? 1 : S.pc ? Math.min(W < 640 ? 1 : 2, n) : Math.min(n, Math.max(1, Math.floor((W + 24) / (230 + 24))), 4);
    const breit = (W - (spalten - 1) * 24) / spalten / b, hoch = (H - (einzeln ? 4 : 130)) / h;
    return { b, h, z: Math.min(1, breit, Math.max(hoch, einzeln ? 0.4 : 0.5)) };
  }
  function blattBauen(x) {
    const t = { wurzel: el("article", { class: "blatt" }), nr: el("b", {}), titel: el("h2", {}), text: el("p", { class: "text" }), geraet: el("div", { class: "geraet" }), fuss: el("div", { class: "reihe" }), rahmen: null, src: "", fussKey: "" };
    if (!x.einzeln) t.wurzel.append(el("div", { class: "titel" }, t.nr, t.titel));
    t.wurzel.append(t.geraet);
    if (!x.einzeln) t.wurzel.append(t.text, t.fuss);
    return t;
  }
  function blattFuellen(t, x, g) {
    const { k } = x, fertig = k.seiten.length > 0;
    t.x = x;
    t.wurzel.classList.toggle("gewaehlt", !x.einzeln && (x.r ? false : k.id === (x.v ? S.p.gewaehlt : S.wahl)));
    t.wurzel.style.width = `${Math.round(g.b * g.z)}px`;
    Object.assign(t.geraet.style, { width: `${Math.round(g.b * g.z)}px`, height: `${Math.round(g.h * g.z)}px` });
    t.nr.textContent = x.r ? (x.nr == null ? "" : x.nr + 1) : k.verdeckt ? "" : k.nr;
    t.titel.textContent = x.r ? (x.v ? x.v.titel : "Jetzige Fassung") : k.titel;
    t.text.textContent = x.v && !x.r ? (x.v.status === "fertig" ? `${k.ki ? `Von ${KI[k.ki]}` : "Bisheriges Aussehen"}${k.kontrolle && k.ki ? ", bewusst üblich gehalten als Vergleich" : ""}` : "") : x.r ? x.v?.idee || "" : k.idee;
    if (!fertig) {
      const key = `w:${k.status}`;
      if (t.src !== key) {
        t.src = key; t.rahmen = null;
        const f = k.dna?.farben;
        t.geraet.replaceChildren(f ? el("div", { class: "flaechen" }, [f.grund, f.akzent, f.tinte].map((c) => el("i", { stil: `background:${c}` }))) : "", el("div", { class: "warten", stil: f ? `color:${f.akzentTinte};justify-content:flex-start;color:${f.tinte}` : "" }, el("b", {}, k.status === "entsteht" ? "Wird entworfen" : "Nicht fertig geworden")));
      }
    } else {
      const src = adresse(k, x.r && x.nr != null ? { runde: x.r.id, nr: x.nr } : {});
      // Der Name überlebt das Neuladen in der App. Er gilt nur, wenn ihn der Rahmen von Anfang an trägt.
      const name = istApp() && !S.pc ? "leifui-touch" : null;
      if (!t.rahmen || (t.src !== src && t.rahmen.getAttribute("name") !== name)) {
        // Auch die App-Vorschau darf die Oberfläche nicht wegnavigieren (kein „top-navigation“).
        t.rahmen = el("iframe", { name, title: `${t.titel.textContent}, klickbare Vorschau`, allow: istApp() ? VORSCHAU.dataset.rechte : null, sandbox: istApp() ? "allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads allow-pointer-lock allow-presentation allow-storage-access-by-user-activation" : "allow-scripts" });
        t.geraet.replaceChildren(t.rahmen);
      }
      if (t.src !== src) { t.src = src; t.bereit = false; t.css = null; t.ort = null; if (istApp()) t.rahmen.src = src; else entwurfLaden(t, src); }
      else if (t.bereit && t.seite !== S.seite && !istApp()) { t.seite = S.seite; senden(t, { typ: "atelier:geh", seite: S.seite }); }
      Object.assign(t.rahmen.style, { width: `${g.b}px`, height: `${g.h}px`, transform: `scale(${g.z})` });
      if (t.bereit) rahmenLage(t);
    }
    const fussKey = [x.v?.status, k.id, k.gemerkt, k.verworfen, k.status, S.p.gewaehlt === k.id, x.r?.uebernommen, x.nr].join();
    if (!x.einzeln && fussKey !== t.fussKey) {
      t.fussKey = fussKey;
      if (x.v && !x.r) t.fuss.replaceChildren(...(!fertig ? [] : [knopf(x.v.status === "entscheiden" ? "Ausprobieren" : "Öffnen", () => oeffnen(k.id)), zurWahl(k) && knopf("Nehmen", (e) => nehmen(k, e), "haupt", { "aria-label": `${k.titel} nehmen` })].filter(Boolean)));
      else t.fuss.replaceChildren(...(x.r ? (x.nr == null ? [] : [
        x.r.uebernommen === x.nr ? el("b", {}, "✓ Übernommen") : knopf("Übernehmen", (e) => fassungUebernehmen(x.r, x.nr, e)), knopf("Ansehen", () => { S.nr = x.nr; malen(); })].filter(Boolean))
        : !fertig ? (k.status === "entsteht" ? [] : [knopf("Entfernen", (e) => tun("markieren", { design: k.id, verworfen: true }, e))]) : [
          knopf("Öffnen", () => oeffnen(k.id)),
          knopf(k.gemerkt ? "Gemerkt" : "Merken", (e) => tun("markieren", { design: k.id, gemerkt: !k.gemerkt }, e), "", { "aria-pressed": String(k.gemerkt) }),
          knopf(k.verworfen ? "Zurückholen" : "Verwerfen", (e) => tun("markieren", { design: k.id, verworfen: !k.verworfen }, e), "leise")]));
    }
  }
  // Der Entwurf kommt als Text in den abgeschotteten Rahmen: Eingebaute Browser von KI-Apps lassen Rahmen ohne Herkunft
  // nicht selbst vom lokalen Server laden.
  async function entwurfLaden(t, src) {
    try {
      const r = await fetch(src, { headers: { "x-leifui-token": TOKEN } });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).fehler || "Entwurf nicht ladbar.");
      const html = await r.text();
      if (t.src === src && t.rahmen) t.rahmen.srcdoc = html;
    } catch (e) { if (t.src === src) { t.src = ""; melden(e.message); } }
  }
  const senden = (t, d) => t.rahmen?.contentWindow?.postMessage(d, istApp() ? appAdresse() : "*");
  /** Überträgt, was der Rahmen wissen muss: Auswahlmodus, Kommentarpunkte, bei Apps das CSS. */
  async function rahmenLage(t) {
    const { k, r, nr, v } = t.x, aktiv = S.ansicht === "einzeln" && (t.x.einzeln || r);
    if (istApp()) {
      const da = aktiv && !r && S.tafel === "bereich" && !S.waehlen && S.bereich?.selektor, key = `${k.id}:${standVon(k)}:${r?.id}:${nr}:${da || ""}`;
      if (t.css !== key) { t.css = key; const i = await ruf(`design?projekt=${encodeURIComponent(S.p.id)}&design=${k.id}&stand=${standVon(k)}`).catch(() => null); if (t.css === key) senden(t, { typ: "leifui:css", css: `${i?.css || ""}\n${v?.css || ""}${da ? `\n${da}{outline:3px solid #111!important;outline-offset:3px;box-shadow:0 0 0 3px #ffd93d!important}` : ""}`, aktiv: true }); }
      senden(t, { typ: "leifui:inspektor", aktiv: S.waehlen && aktiv });
      return;
    }
    senden(t, { typ: "atelier:waehlen", an: Boolean(S.waehlen && aktiv) });
    senden(t, { typ: "atelier:rahmen", bereich: aktiv && !r && S.tafel === "bereich" ? S.bereich?.bereich || null : null });
    senden(t, { typ: "atelier:marken", marken: aktiv && !r ? offene(k).filter((c) => c.bereich).map((c, i) => ({ id: c.id, nr: i + 1, seite: c.seite, bereich: c.bereich, stelle: c.stelle, text: c.text })) : [] });
  }
  addEventListener("message", (e) => {
    const t = [...rahmen.values()].find((x) => x.rahmen && x.rahmen.contentWindow === e.source), d = e.data;
    if (!t || typeof d?.typ !== "string" || (istApp() && e.origin !== appAdresse())) return;
    // Ein Wechsel nur im „#“ lädt nicht neu: Dann meldet sich die Bridge kein zweites Mal als bereit.
    if (d.typ === "leifui:ort") { ortMerken(t, d.url); if (!t.bereit) { t.bereit = true; rahmenLage(t); } }
    else if (d.typ === "atelier:bereit" || d.typ === "leifui:bereit") { if (istApp()) ortMerken(t, d.url); t.bereit = true; t.seite = S.seite; t.css = null; if (!istApp() && S.seite) senden(t, { typ: "atelier:geh", seite: S.seite }); rahmenLage(t); if (t.x.r?.bereich) senden(t, { typ: "atelier:zeige", bereich: t.x.r.bereich }); }
    else if (d.typ === "atelier:seite") { if (!t.bereit) return; t.seite = d.seite; if (S.ansicht === "einzeln" && t.x.einzeln && d.seite !== S.seite) { S.seite = d.seite; S.bereich = null; malen(); } }
    else if (d.typ === "atelier:fehlt") { const s = S.p.seiten.find((x) => x.id === d.seite); if (s && S.ansicht === "einzeln") { S.tafel = "varianten"; malen(); } }
    else if (d.typ === "atelier:bereich") { S.bereich = { bereich: d.bereich, seite: d.seite, stelle: d.stelle }; S.tafel = "bereich"; S.waehlen = false; tafelZeigen(true); malen(); senden(t, { typ: "atelier:zeige", bereich: d.bereich }); }
    else if (d.typ === "leifui:element") { S.bereich = { selektor: d.element?.selektor, seite: S.seite, text: d.element?.text }; S.tafel = "bereich"; S.waehlen = false; tafelZeigen(true); malen(); }
    else if (d.typ === "atelier:marke") { S.tafel = "kommentare"; tafelZeigen(true); malen(); document.getElementById(`c-${d.id}`)?.scrollIntoView({ block: "center" }); }
    else if (d.typ === "atelier:esc") { S.waehlen = false; malen(); }
  });

  // ---- Aktionen
  function oeffnen(id, ansicht = "einzeln") { Object.assign(S, { wahl: id, ansicht, gruppe: gruppeVon(design(id)), runde: null, nr: null, stand: null, bereich: null, waehlen: false }); tafelZeigen(false); malen(); }
  async function fassungUebernehmen(r, nr, e) { if (await tun("uebernehmen", { runde: r.id, nr }, e)) { Object.assign(S, { runde: null, nr: null }); malen(); } }
  async function nehmen(k, e) { if (await tun("entscheiden", { design: k.id }, e)) { S.wahl = k.id; S.ansicht = "verfahren"; $("#flaeche").scrollTop = 0; malen(); } }
  const offene = (k) => S.p.kommentare.filter((c) => c.knoten === k.id && !c.erledigt);
  const tafelZeigen = (an) => { $("#tafel").classList.toggle("auf", an); $("#tafel-auf").setAttribute("aria-expanded", String(an)); if (an) baumZeigen(false); };
  const baumZeigen = (an) => { $("#baum").classList.toggle("auf", an); $("#baum-auf").setAttribute("aria-expanded", String(an)); };

  // ---- Malen
  function malen() {
    const leer = !S.p || S.neu;
    $("#start").hidden = !leer; $("#werkraum").hidden = leer; $("#ansicht").hidden = leer; const schmal = !leer && (S.ansicht === "verfahren" || S.ansicht === "bilder" || gebunden());
    $("#uebergeben").hidden = leer || gebunden() || S.ansicht === "bilder" || !S.p.knoten.some((k) => k.seiten.length);
    $("#baum-auf").hidden = leer || schmal; $("#tafel-auf").hidden = leer || schmal; $("#werkraum").classList.toggle("ablauf", schmal);
    kopfMalen();
    if (leer) { if (!$("#start").firstChild) startMalen(); return; }
    $("#start").replaceChildren();
    baumMalen(); leisteMalen(); flaecheMalen(); tafelMalen(); infoLaden();
  }
  function kopfMalen() {
    const w = $("#projekt"), key = JSON.stringify([S.projekte.map((p) => [p.id, p.titel]), S.p?.id, S.neu]);
    if (w.dataset.key !== key) {
      w.dataset.key = key; w.hidden = !S.projekte.length;
      w.replaceChildren(...S.projekte.map((p) => el("option", { value: p.id }, p.titel)), el("option", { value: "+" }, "Neues Projekt …"));
      w.value = S.neu ? "+" : S.p?.id || "+";
    }
    const k = design();
    for (const b of document.querySelectorAll("#ansicht button")) { b.setAttribute("aria-current", String(b.dataset.ansicht === S.ansicht)); if (b.dataset.ansicht === "einzeln") { b.hidden = !k?.seiten.length || (gebunden() && S.ansicht !== "einzeln"); if (k) b.textContent = k.verdeckt ? k.titel : `Design ${k.nr}: ${k.titel}`; } else b.hidden = b.dataset.ansicht === "verfahren" ? !lauf() : gebunden() || (b.dataset.ansicht === "bilder" && !S.p?.bildentwuerfe?.length && S.ansicht !== "bilder"); }
    auftragMalen();
  }
  function auftragMalen() {
    const l = S.jobs.filter((j) => !j.ende), a = $("#auftrag");
    if (!l.length) { if (a.firstChild) a.replaceChildren(); return; }
    const j = l[0], s = Math.round((Date.now() - j.start) / 1000), zeit = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    const text = `${j.schritt}${j.gesamt > 1 ? `, ${j.fertig} von ${j.gesamt} fertig` : ""}${l.length > 1 ? `, ${mehrzahl(l.length - 1, "weiterer Auftrag", "weitere Aufträge")}` : ""}`;
    if (a.dataset.job === j.id && a.firstChild) { const p = a.querySelector("p"); if (p.firstChild.data !== `${text} `) p.firstChild.data = `${text} `; a.querySelector("b").textContent = zeit; return; }
    a.dataset.job = j.id;
    a.replaceChildren(el("span", { class: "laeuft", "aria-hidden": "true" }), el("p", {}, `${text} `, el("b", { "aria-hidden": "true" }, zeit)), knopf("Stoppen", (e) => tun("stoppen", { job: j.id }, e)));
  }
  setInterval(auftragMalen, 1000);

  function baumMalen() {
    const b = $("#baum"), key = JSON.stringify([S.p.knoten.map((k) => [k.id, k.titel, k.status, k.gemerkt, k.verworfen, k.seiten.length, k.messung?.anzahl]), S.p.gewaehlt, S.wahl, S.p.kommentare.map((c) => c.erledigt)]);
    if (b.dataset.key === key) return;
    b.dataset.key = key;
    const ast = (eltern) => {
      const l = S.p.knoten.filter((k) => (k.eltern || null) === eltern);
      return l.length ? el("ul", {}, l.map((k) => {
        const n = offene(k).length, z = [k.id === S.p.gewaehlt && "entschieden", k.gemerkt && "gemerkt", k.status === "entsteht" && "wird entworfen", k.status === "abgebrochen" && "nicht fertig", k.seiten.length > 1 && !istApp() && `${k.seiten.length} Seiten`, n && mehrzahl(n, "Kommentar", "Kommentare")].filter(Boolean).join(", ");
        return el("li", {}, el("button", { type: "button", class: `ast${k.verworfen ? " weg" : ""}`, "aria-current": String(k.id === S.wahl), onclick: () => { oeffnen(k.id, S.ansicht); baumZeigen(false); } },
          el("span", { class: "nr" }, k.nr), el("span", { stil: "min-width:0" }, el("span", { class: "name", stil: "display:block" }, k.titel), z && el("span", { class: "zustand" }, z)),
          k.dna && !k.eltern && el("span", { class: "toene", "aria-hidden": "true" }, ["grund", "akzent", "tinte"].map((f) => el("i", { stil: `background:${k.dna.farben[f]}` })))), ast(k.id));
      })) : null;
    };
    b.replaceChildren(...[ast(null) || el("p", { class: "klein", stil: "padding:8px" }, "Noch keine Designs.")], knopf("Neue Stilrichtungen", () => { S.tafel = "varianten"; S.f.ziel = "stil"; baumZeigen(false); tafelZeigen(true); malen(); }));
  }

  function leisteMalen() {
    const k = design(), l = $("#leiste"), r = S.runde && S.p.bereichsrunden.find((x) => x.id === S.runde);
    const key = JSON.stringify([S.ansicht, S.gruppe, S.wahl, S.seite, S.pc, S.waehlen, S.runde, S.nr, S.stand, k?.stand, k?.seiten, S.p.seiten, S.p.knoten.map((x) => [x.eltern, x.verworfen]), r?.uebernommen, S.p.verfahren?.map((v) => [v.id, v.status, v.phase, v.gesehen, v.fehler]), S.ansicht === "bilder" && [S.p.bildentwuerfe, laufend("bildentwuerfe")?.id, laufend("ausbild")?.id]]);
    if (l.dataset.key === key) return;
    l.dataset.key = key;
    bandMalen(k, r);
    const geraet = segment("Gerät", [[false, "Handy"], [true, "PC"]], S.pc, (v) => { S.pc = v; malen(); });
    geraet.classList.add("schub");
    if (S.ansicht === "verfahren") {
      const v = lauf(), i = v.status === "fertig" ? 99 : S.phasen.findIndex((p) => p.id === v.phase);
      l.replaceChildren(el("ol", { class: "schritte", "aria-label": "Ablauf" }, S.phasen.filter((p) => p.id !== "reparieren" || v.plan.reparaturen).map((p) => { const n = S.phasen.indexOf(p); return el("li", { class: n < i ? "fertig" : n === i ? "jetzt" : "", "aria-current": n === i ? "step" : null, title: p.text }, el("i", { "aria-hidden": "true" }, n < i ? "✓" : ""), el("span", {}, p.titel), n < i && el("span", { class: "nur-vorlesen" }, " (fertig)")); })), geraet);
      return;
    }
    if (S.ansicht === "bilder") {
      l.replaceChildren(el("span", {}, "Erst das Bild, dann der Code"), el("div", { class: "schub" }, knopf("Weitere Bildaufträge", bildDialog, "", { disabled: Boolean(laufend("bildentwuerfe")) })));
      return;
    }
    if (S.ansicht === "vergleich") {
      const gruppen = [null, ...new Set(S.p.knoten.map((x) => x.eltern).filter(Boolean))];
      const n = (g) => S.p.knoten.filter((x) => (x.eltern || null) === g && !x.verworfen).length;
      l.replaceChildren(el("div", { class: "reiter" }, gruppen.map((g) => el("button", { type: "button", "aria-current": String(g === S.gruppe), onclick: () => { S.gruppe = g; malen(); } }, g ? `Varianten von ${design(g)?.nr} (${n(g)})` : `Stilrichtungen (${n(null)})`))), geraet);
      return;
    }
    if (r) {
      l.replaceChildren(el("div", { class: "reiter", role: "group", "aria-label": "Fassungen" }, [[null, "Alle nebeneinander"], ...r.vorschlaege.map((v, i) => [i, `Fassung ${i + 1}`])].map(([i, t]) => el("button", { type: "button", "aria-current": String(S.nr === i), onclick: () => { S.nr = i; malen(); } }, t))), geraet);
      return;
    }
    l.replaceChildren(...[el("span", { class: "vorsatz" }, "Seite der App"), el("div", { class: "reiter", role: "group", "aria-label": "Seiten" }, S.p.seiten.map((s) => {
      const da = k?.seiten.includes(s.id);
      return el("button", { type: "button", class: da ? "" : "offen", title: da ? null : "Noch nicht entworfen", "aria-current": String(s.id === S.seite), onclick: () => { if (!da) { S.tafel = "varianten"; tafelZeigen(true); } else { S.seite = s.id; S.bereich = null; if (istApp()) for (const t of rahmen.values()) if (t.ort != null && t.ort !== ortVon(s.pfad || "/")) t.src = ""; } malen(); } }, s.titel);
    })),
    !gebunden() && !S.waehlen && S.stand == null && k?.seiten.length > 0 && knopf("Bereich ändern", () => bereichWaehlen(true)), geraet].filter(Boolean));
  }
  /** Sagt in einem Satz, was gerade anders ist als sonst, und bietet den Ausweg an. */
  function bandMalen(k, r) {
    const b = $("#band"), zeige = (klasse, text, ...knoepfe) => { b.className = `band ${klasse}`; b.hidden = false; b.replaceChildren(el("p", {}, text), ...knoepfe.filter(Boolean)); };
    const einzeln = S.ansicht === "einzeln";
    $("#buehne").classList.toggle("tippen", einzeln && S.waehlen);
    const v = lauf(), phase = S.phasen.find((p) => p.id === v?.phase);
    if (S.ansicht === "verfahren" && v.status === "läuft") zeige("", [el("b", {}, `${phase.titel}. `), phase.text, " Das Fenster darf zu, es läuft weiter."]);
    else if (S.ansicht === "verfahren" && v.status === "entscheiden") zeige("jetzt", [el("b", {}, "Probiere die Entwürfe aus und nimm deinen Favoriten. "), v.gesehen ? v.satz : "Wer sie gemacht hat und was die Jury sagt, siehst du danach."], !v.gesehen && knopf("Ergebnis jetzt schon zeigen", (e) => tun("aufdecken", {}, e), "leise", { title: "Deine Wahl gilt dann nicht mehr als unabhängig. Das steht im Protokoll." }));
    else if (S.ansicht === "verfahren" && v.status !== "fertig") zeige("halt", [el("b", {}, `Angehalten bei „${phase.titel}“. `), v.fehler || "Fertiges bleibt erhalten."], knopf("Fortsetzen", (e) => tun("verfahren-fortsetzen", {}, e), "haupt"));
    else if (S.ansicht === "bilder" && laufend("bildentwuerfe")) zeige("", [el("b", {}, "LeifUI schreibt die Bildaufträge. "), "Das dauert ein bis zwei Minuten."]);
    else if (S.ansicht === "bilder" && laufend("ausbild")) zeige("", [el("b", {}, "Das Bild wird gebaut. "), "LeifUI misst es aus, schreibt den Code und vergleicht beides. Danach öffnet sich das Design."]);
    else if (S.ansicht === "bilder" && S.p.bildentwuerfe?.some((e) => e.bild && !e.knoten)) zeige("jetzt", [el("b", {}, "Bau das Bild, das dir am besten gefällt. "), "Weitere Bilder kannst du jederzeit einfügen."]);
    else if (S.ansicht === "bilder" && S.p.bildentwuerfe?.some((e) => !e.bild)) zeige("jetzt", [el("b", {}, "Kopiere einen Auftrag und lass ihn in einem Bildprogramm deiner Wahl malen. "), "Das fertige Bild fügst du hier ein."]);
    else if (einzeln && gebunden()) zeige(zurWahl(k) ? "jetzt" : "", [el("b", {}, `${k?.titel}. `), "Klick dich durch wie in der echten App."], zurWahl(k) && knopf("Diesen nehmen", (e) => nehmen(k, e), "haupt"), knopf("Zurück", () => { S.ansicht = "verfahren"; malen(); }));
    else if (einzeln && S.waehlen) zeige("jetzt", el("b", {}, "Tippe jetzt in der App auf den Bereich, der anders werden soll."), knopf("Abbrechen", () => bereichWaehlen(false)));
    else if (einzeln && r) zeige("", [el("b", {}, S.nr != null ? `Fassung ${S.nr + 1}: ${r.vorschlaege[S.nr]?.titel}` : `${mehrzahl(r.vorschlaege.length, "neue Fassung", "neue Fassungen")} für „${schoen(r.bereich || r.selektor)}“`), ` in Design ${k?.nr}, noch nicht übernommen.`].map((x, i) => (i && r.uebernommen != null && (S.nr == null || r.uebernommen === S.nr) ? ` in Design ${k?.nr}. Übernommen ist Fassung ${r.uebernommen + 1}.` : x)),
      S.nr != null && r.uebernommen !== S.nr && knopf("Diese Fassung übernehmen", (e) => fassungUebernehmen(r, S.nr, e), "haupt"), knopf(`Zurück zu Design ${k?.nr}`, () => { Object.assign(S, { runde: null, nr: null }); malen(); }));
    else if (einzeln && S.stand != null) zeige("", [el("b", {}, S.stand === 0 ? "Du siehst den ersten Entwurf." : `Du siehst den früheren Stand ${S.stand}.`), " Er gilt gerade nicht."],
      knopf("Diesen Stand zurückholen", async (e) => { if (await tun("zurueck", { design: k.id, stand: S.stand }, e)) { S.stand = null; malen(); } }, "haupt"), knopf("Zurück zum aktuellen", () => { S.stand = null; malen(); }));
    else { b.hidden = true; b.replaceChildren(); }
  }

  function flaecheMalen() {
    const f = $("#flaeche"), l = liste();
    f.querySelector(".leer")?.remove();
    if (S.ansicht !== "bilder") f.querySelector(".bildwand")?.remove();
    if (!l.length) f.querySelector(".ergebnis")?.remove();
    for (const [key, t] of rahmen) if (!l.some((x) => x.key === key)) { t.wurzel.remove(); rahmen.delete(key); }
    if (S.ansicht === "bilder") return bildwandMalen(f);
    if (!l.length) {
      f.append(el("div", { class: "leer" }, el("h2", {}, "Hier erscheinen deine Designs"), el("p", {}, S.ansicht === "verfahren" ? (S.jobs.some((j) => !j.ende) ? "Zuerst werden Browser und Impeccable vorbereitet und die Seiten der App festgelegt." : "Es gibt noch keine Entwürfe. „Fortsetzen“ macht dort weiter, wo der Lauf stand.") : S.jobs.some((j) => !j.ende) ? "Die KI sucht gerade Ideen im Thema. Danach siehst du jedes Design mit seinen Farben und kurz darauf klickbar." : "Es gibt noch kein Design in dieser Gruppe."),
        S.ansicht !== "verfahren" && !S.jobs.some((j) => !j.ende) && knopf("4 Stilrichtungen entwerfen", (e) => tun("richtungen", { anzahl: 4 }, e), "haupt")));
      return;
    }
    const g = groesse(l.length, l[0].einzeln), ab = ergebnisMalen(f) ? 1 : 0;
    l.forEach((x, n) => {
      const i = n + ab;
      let t = rahmen.get(x.key);
      if (!t) { t = blattBauen(x); rahmen.set(x.key, t); }
      // Nur verschieben, wenn nötig: Umhängen lädt einen iframe neu.
      if (f.children[i] !== t.wurzel) f.insertBefore(t.wurzel, f.children[i] || null);
      blattFuellen(t, x, g);
    });
  }

  // ---- Bildentwürfe: Auftrag kopieren, woanders malen lassen, Bild einfügen, bauen lassen
  const bildEinfuegen = async (bild, entwurf = null) => { await ruf("bildentwurf", { projekt: S.p.id, entwurf, bilder: [bild] }); melden(""); };
  function bildwandMalen(f) {
    const l = S.p.bildentwuerfe || [], schreibt = laufend("bildentwuerfe"), baut = laufend("ausbild"), alt = f.querySelector(".bildwand");
    const key = JSON.stringify([S.p.id, S.p.geraet, l, schreibt?.id, baut?.id, S.p.knoten.map((k) => [k.id, k.nr, k.status, k.vorlage?.treue?.gesamt])]);
    if (alt?.dataset.key === key) return;
    const offen = new Set([...(alt?.querySelectorAll("details[open]") || [])].map((d) => d.dataset.nr)), fokus = alt?.contains(document.activeElement) ? document.activeElement.closest("[data-karte]")?.dataset.karte : null;
    const karte = (e) => {
      const k = e.knoten && design(e.knoten), t = k?.vorlage?.treue?.gesamt, einsetzen = (b) => bildEinfuegen(b, e.nr);
      return el("article", { class: "bildkarte", "data-karte": e.nr },
        e.bild ? el("button", { type: "button", class: "bildschau", "aria-label": `Bild ${e.nr} groß ansehen`, onclick: () => zeigen(el("img", { class: "bild-gross", src: bildAdresse(e.bild), alt: e.titel })) }, el("img", { src: bildAdresse(e.bild), alt: `Bildentwurf ${e.nr}: ${e.titel}` }))
          : bildPlatz(einsetzen, { text: "Bild wählen", name: `Bild für Entwurf ${e.nr} wählen`, klasse: "gross", inhalt: [el("p", {}, "Fertiges Bild hierher ziehen oder mit Strg+V einfügen")] }),
        el("h2", {}, `${e.nr}  ${e.titel}`), e.idee && el("p", {}, e.idee),
        k?.seiten.length > 0 && el("p", { class: "klein" }, `Gebaut als Design ${k.nr}${t != null ? `, zu ${t} % wie das Bild` : ""}`),
        el("div", { class: "reihe" },
          !e.bild && knopf("Auftrag kopieren", (x) => kopieren(e.prompt, x), l.some((y) => y.bild) ? "" : "haupt"),
          k?.seiten.length > 0 && knopf(`Design ${k.nr} öffnen`, () => oeffnen(k.id)),
          e.bild && !k?.seiten.length && knopf(baut ? "Bau läuft" : "Dieses Bild bauen", (x) => tun("bauen", { entwurf: e.nr }, x), "haupt", { disabled: Boolean(baut), "aria-label": `Dieses Bild bauen: ${e.nr} ${e.titel}` }),
          e.bild && bildPlatz(einsetzen, { text: "Anderes Bild", name: `Anderes Bild für Entwurf ${e.nr}`, klasse: "klein-platz" })),
        e.prompt && el("details", { "data-nr": e.nr, open: offen.has(String(e.nr)) }, el("summary", {}, "Auftrag lesen"), el("p", { class: "auftragstext", lang: "en" }, e.prompt), e.bild && knopf("Auftrag kopieren", (x) => kopieren(e.prompt, x))));
    };
    const w = el("div", { class: `bildwand ${S.p.geraet === "desktop" ? "quer" : "hoch"}` }, l.map(karte),
      schreibt && el("article", { class: "bildkarte" }, el("div", { class: "bildplatz gross" }, el("p", {}, "Neue Bildaufträge entstehen")), el("h2", {}, "Gleich da")),
      el("article", { class: "bildkarte", "data-karte": "eigen" }, bildPlatz((b) => bildEinfuegen(b), { text: "Eigenes Bild wählen", klasse: "gross", inhalt: [el("p", {}, "Du hast schon ein Bild oder eine Skizze? Hierher ziehen oder mit Strg+V einfügen.")] }), el("h2", {}, "Eigenes Bild")));
    w.dataset.key = key;
    alt?.remove(); f.append(w);
    if (fokus) w.querySelector(`[data-karte="${fokus}"] button`)?.focus({ preventScroll: true });
  }
  // Strg+V ohne angeklicktes Feld: Das Bild gehört zur leeren Karte unter dem Zeiger, sonst zur ersten leeren. Ein vorhandenes
  // Bild ersetzt nur „Anderes Bild“.
  addEventListener("paste", (e) => {
    if (e.defaultPrevented || $("#dialog").open || !e.clipboardData?.files.length) return;
    const start = !$("#start").hidden;
    if (!start && S.ansicht !== "bilder") return;
    const ziel = start ? document.querySelector("#start .bildplatz") : document.querySelector(".bildkarte:hover .bildplatz.gross, .bildkarte:focus-within .bildplatz.gross") || document.querySelector(".bildwand .bildplatz.gross");
    if (ziel?.nimm) { e.preventDefault(); ziel.nimm(e.clipboardData.files); }
  });
  function bildDialog() {
    const n = zaehler("bildAnzahl", 3, 1, S.max.bildentwuerfe || 4, "Anzahl Bildaufträge"), los = knopf("", async (e) => {
      const f = feldVon("bildWunsch");
      if (await tun("bildentwuerfe", { anzahl: n.wert(), wunsch: f.text, bilder: f.bilder }, e)) { feldLeeren("bildWunsch"); $("#dialog").close(); tafelZeigen(false); S.ansicht = "bilder"; malen(); }
    }, "haupt"), text = () => { los.textContent = `${mehrzahl(n.wert(), "Bildauftrag", "Bildaufträge")} schreiben`; };
    n.addEventListener("anzahl", text); text();
    zeigen(el("h2", {}, "Erst das Bild, dann der Code"), el("p", {}, "LeifUI schreibt Bildaufträge. Du lässt sie in einem Bildprogramm deiner Wahl malen und fügst das Bild hier ein. Daraus baut LeifUI das klickbare Design."),
      bilderFeld("bildWunsch", { beschriftung: "Wunsch (freiwillig)", platzhalter: "z. B. ruhiger, mit großer Uhr" }), zaehlerZeile("Anzahl", n), los, knopf("Ich habe schon ein Bild", () => { $("#dialog").close(); tafelZeigen(false); S.ansicht = "bilder"; malen(); }));
  }

  // ---- Ergebnis eines Verfahrens: steht über den Entwürfen, sobald gewählt ist oder die Jury aufgedeckt wurde
  function ergebnisMalen(f) {
    const v = S.ansicht === "verfahren" && lauf(), da = f.querySelector(".ergebnis"), k = v && design(S.p.gewaehlt);
    if (!v?.auswertung) { da?.remove(); return false; }
    const key = JSON.stringify([v.id, v.status, S.p.gewaehlt, k?.seiten, S.p.seiten, Boolean(k && laufend("ausbauen", k.id))]);
    if (da?.dataset.key === key) return true;
    da?.remove();
    const zeilen = v.entwuerfe.map((e, i) => ({ e, i, k: design(e.knoten), p: v.auswertung.plaetze.find((p) => p.i === i) })).filter((z) => z.k).sort((a, b) => (a.p?.platz || 99) - (b.p?.platz || 99));
    const prozent = (x) => `${Math.round(x * 100)} %`, zahl = (x) => (x == null ? "–" : x), eigen = zeilen.some((z) => z.e.eigenart?.zumUeblichen);
    const chance = (p) => (p ? el("span", { class: "spanne", title: `Zwischen ${prozent(p.von)} und ${prozent(p.bis)}` }, el("i", { stil: `left:${p.von * 100}%;width:${Math.max(1, (p.bis - p.von) * 100)}%` }), el("b", { stil: `left:${p.chance * 100}%` }), el("span", { class: "nur-vorlesen" }, `${prozent(p.chance)}, zwischen ${prozent(p.von)} und ${prozent(p.bis)}`)) : "–");
    const spalte = (titel, klein) => el("th", { scope: "col" }, titel, klein && el("span", { class: "klein" }, klein));
    const fehlend = k && !istApp() ? S.p.seiten.filter((s) => !k.seiten.includes(s.id)) : [], baut = k && laufend("ausbauen", k.id);
    const w = el("section", { class: "ergebnis", "aria-label": "Ergebnis des Verfahrens" },
      v.wahl && el("h2", {}, `Du hast „${design(v.wahl.knoten)?.titel}“ gewählt.`),
      el("p", {}, v.satz),
      el("div", { class: "rollen" }, el("table", {},
        el("thead", {}, el("tr", {}, spalte("Entwurf"), spalte("Von"), spalte("Jury", "Siegchance mit Spielraum"), spalte("Messfehler", "vorher → jetzt"), spalte("Eigenart", eigen ? "Abstand zum Üblichen" : "Abstand zum nächsten"))),
        el("tbody", {}, zeilen.map(({ e, i, k: d, p }) => el("tr", { class: v.wahl?.entwurf === i ? "gewaehlt" : "" }, el("th", { scope: "row" }, d.titel, v.wahl?.entwurf === i && el("span", { class: "marke-wahl" }, "deine Wahl")), el("td", { "data-titel": "Von" }, d.ki ? KI[d.ki] : "–"), el("td", { "data-titel": "Jury" }, chance(p)), el("td", { "data-titel": "Messfehler" }, `${zahl(e.fehlerVorher)} → ${zahl(e.fehler)}`), el("td", { "data-titel": "Eigenart" }, d.kontrolle ? "Vergleich" : zahl((eigen ? e.eigenart?.zumUeblichen : e.eigenart?.zumNaechsten)?.gesamt))))))),
      el("p", { class: "klein" }, "Messfehler und Eigenart sind gemessen, im Browser und mit Impeccable. Die Jury ist die Meinung von KIs. Eigenart heißt anders, nicht besser."),
      v.abweichungen.length > 0 && el("details", {}, el("summary", {}, mehrzahl(v.abweichungen.length, "Abweichung vom Plan", "Abweichungen vom Plan")), el("ul", {}, v.abweichungen.map((x) => el("li", {}, x.text)))),
      v.wahl && el("div", { class: "reihe" },
        fehlend.length > 0 && knopf(baut ? "Seiten werden gebaut" : `Ganze App bauen (${mehrzahl(fehlend.length, "Seite", "Seiten")})`, async (e) => { if (await tun("ausbauen", { design: k.id }, e)) oeffnen(k.id); }, "haupt", { disabled: Boolean(baut) }),
        knopf("Weiter bearbeiten", () => oeffnen(k.id), fehlend.length ? "" : "haupt"), knopf("Protokoll", protokollZeigen)));
    w.dataset.key = key;
    f.prepend(w);
    return true;
  }
  async function protokollZeigen(e) {
    const r = await tun("protokoll", {}, e);
    if (r) zeigen(el("h2", {}, "Protokoll"), el("pre", { tabIndex: 0 }, r.text), el("p", { class: "klein" }, `Gespeichert: ${r.protokoll}`));
  }

  /** KIs, Umfang und die Zahl der Anfragen; steht im Startformular und im Dialog. */
  function verfahrenFeld(f, daten = () => ({})) {
    const w = el("div", { class: "verfahren-feld" });
    const laden = async () => {
      const { art = "prototyp", seiten = "" } = daten(), q = new URLSearchParams({ umfang: f.umfang || "normal", art, ...(f.kis ? { ki: f.kis.join(",") || "keine" } : {}), ...(seiten ? { seiten: "da" } : {}) });
      try { S.plan = await ruf(`plan?${q}`); } catch (e) { melden(e.message); return; }
      zeigenPlan();
    };
    const zeigenPlan = () => {
      const p = S.plan;
      if (!p) return;
      f.kis ||= p.dabei; f.umfang ||= p.umfang;
      const x = p.plaene[f.umfang], fehlt = p.kis.filter((k) => !k.da), hinweise = p.kis.filter((k) => k.da && k.hinweis && f.kis.includes(k.id)), fokus = document.activeElement?.dataset?.ki;
      w.replaceChildren(
        el("fieldset", { class: "kis" }, el("legend", { class: "beschriftung" }, "Diese KIs entwerfen und urteilen"), el("div", { class: "reihe" }, p.kis.map((k) => el("label", { class: k.da ? "" : "aus" }, el("input", { type: "checkbox", "data-ki": k.id, checked: k.da && f.kis.includes(k.id), disabled: !k.da, onchange: (e) => { f.kis = p.kis.map((y) => y.id).filter((id) => (id === k.id ? e.target.checked : f.kis.includes(id))); laden(); } }), k.name))),
          [...fehlt, ...hinweise].map((k) => el("p", { class: "klein" }, `${k.name}: ${k.hinweis}`))),
        el("div", {}, el("span", { class: "beschriftung" }, "Umfang"), segment("Umfang", [["schnell", "Schnell"], ["normal", "Normal"], ["gruendlich", "Gründlich"]], f.umfang, (u) => { f.umfang = u; zeigenPlan(); })),
        el("p", { class: "kosten", role: "status" }, x ? [`${x.entwuerfe} Entwürfe${x.kontrolle ? (daten().art === "app" ? " und dein jetziger Stand" : " und ein üblicher zum Vergleich") : ""}, `, el("b", {}, `rund ${x.anfragen.gesamt} KI-Anfragen`), " aus deinen Kontingenten.", p.dabei.length === 1 ? " Mit nur einer KI ist ihr Urteil schwächer, weil sie auch Eigenes bewertet." : ""] : el("b", {}, "Wähle mindestens eine KI.")));
      if (fokus) w.querySelector(`[data-ki="${fokus}"]`)?.focus();
      w.dispatchEvent(new CustomEvent("plan", { detail: Boolean(x) }));
    };
    w.neu = laden;
    zeigenPlan(); laden();
    return w;
  }
  function verfahrenDialog() {
    const f = (S.f.verfahren ||= {}), feld = verfahrenFeld(f, () => ({ art: S.p.art, seiten: S.p.seiten.length }));
    const los = knopf("Verfahren starten", async (e) => { if (await tun("verfahren", { umfang: f.umfang, anbieter: f.kis }, e)) { $("#dialog").close(); tafelZeigen(false); } }, "haupt");
    feld.addEventListener("plan", (e) => { los.disabled = !e.detail; });
    zeigen(el("h2", {}, "Neue Entwürfe nach festem Verfahren"), el("p", {}, "Mehrere KIs entwerfen getrennt, Browser und Impeccable messen, dann wählst du, ohne zu wissen, von wem was ist."), feld, los);
  }

  // ---- Rechte Tafel
  const REITER = [["varianten", "Entwerfen"], ["bereich", "Bereich"], ["kritik", "Verbessern"], ["kommentare", "Kommentare"], ["verlauf", "Verlauf"], ["stil", "Stil"]];
  const TITEL = { varianten: () => "Weitere Designs entwerfen", bereich: (k) => `Einen Bereich in Design ${k.nr} ändern`, kritik: (k) => `Design ${k.nr} von der KI prüfen und verbessern lassen`, verlauf: (k) => `Frühere Stände von Design ${k.nr}`, kommentare: (k) => `Kommentare zu Design ${k.nr}`, stil: (k) => `Stil von Design ${k.nr}` };
  function tafelMalen() {
    const t = $("#tafel");
    if (!S.p || S.neu) return;
    const k = design(), runden = S.p.bereichsrunden.map((r) => [r.id, r.vorschlaege.length, r.uebernommen]);
    const key = JSON.stringify([S.tafel, k, S.p.seiten, S.p.kriterien, S.p.gewaehlt, S.p.kommentare, runden, S.bereich, S.seite, S.runde, S.nr, S.stand, S.f.ziel, S.f.kriterienAuf, S.info, S.jobs.filter((j) => !j.ende).map((j) => [j.id, j.art, j.knoten])]);
    if (t.dataset.key === key) return;
    t.dataset.key = key;
    const feld = document.activeElement?.dataset?.feld, sel = feld && [document.activeElement.selectionStart, document.activeElement.selectionEnd], oben = t.dataset.reiter === S.tafel ? t.querySelector(".inhalt")?.scrollTop : 0;
    t.dataset.reiter = S.tafel;
    const n = k ? offene(k).length : 0;
    t.replaceChildren(el("div", { class: "reiter" }, REITER.map(([id, x]) => el("button", { type: "button", "aria-current": String(S.tafel === id), onclick: () => { S.tafel = id; malen(); } }, id === "kommentare" && n ? `${x} ${n}` : x))),
      el("div", { class: "inhalt" }, (k || S.tafel === "varianten") && el("h2", {}, TITEL[S.tafel](k)), { varianten: tafelVarianten, bereich: tafelBereich, kritik: tafelKritik, kommentare: tafelKommentare, verlauf: tafelVerlauf, stil: tafelStil }[S.tafel](k)));
    t.querySelector(".inhalt").scrollTop = oben || 0;
    if (feld) { const e = t.querySelector(`[data-feld="${feld}"]`); if (e) { e.focus({ preventScroll: true }); try { e.setSelectionRange(...sel); } catch {} } }
  }

  /** Echte React-Apps sind immer eine bewusste Wahl: ohne Haken bleibt alles HTML. */
  function reactWahl() {
    const f = (S.f.react ||= { an: false, ids: ["base-ui"] });
    const haken = (text, an, beim, mehr) => el("label", { class: "haken-zeile" }, el("input", { type: "checkbox", checked: an, onchange: (e) => beim(e.target.checked) }), el("span", {}, el("b", {}, text), mehr && el("span", { class: "klein" }, mehr)));
    const liste = el("div", { class: "haken-liste", hidden: !f.an }, (S.bibliotheken || []).map((b) => haken(b.titel, f.ids.includes(b.id), (an) => { f.ids = an ? [...f.ids, b.id] : f.ids.filter((x) => x !== b.id); }, b.zweck)));
    return el("div", { class: "react-wahl" }, haken("Mit echten React-Bibliotheken bauen", f.an, (an) => { f.an = an; liste.hidden = !an; }, "Dauert länger. Beim ersten Mal lädt npm die Pakete."), liste);
  }
  const reactDaten = () => (S.f.react?.an ? { react: true, bibliotheken: S.f.react.ids } : {});

  function tafelVarianten(k) {
    const kann = k?.seiten.length, ziel = S.f.ziel === "stil" || !kann ? "stil" : "variante";
    const n = zaehler("anzahl", 4, 1, 8, "Anzahl"), runden = zaehler("runden", 0, 0, S.max.runden || 5, "Neue Designs gleich nachbessern, Runden");
    const los = knopf("", async (e) => {
      const f = feldVon("wunsch"), d = { anzahl: n.wert(), runden: runden.wert(), wunsch: f.text, bilder: f.bilder, ...(ziel === "stil" && !istApp() ? reactDaten() : {}) };
      if (await tun(ziel === "stil" ? "richtungen" : "varianten", { ...d, design: k?.id }, e)) { feldLeeren("wunsch"); S.ansicht = "vergleich"; S.gruppe = ziel === "stil" ? null : k.id; S.runde = null; tafelZeigen(false); $("#tafel").dataset.key = ""; malen(); }
    }, "haupt breit");
    const text = () => { los.textContent = ziel === "stil" ? `${mehrzahl(n.wert(), "Stilrichtung", "Stilrichtungen")} entwerfen` : `${mehrzahl(n.wert(), "Variante", "Varianten")} von ${k.nr} entwerfen`; };
    n.addEventListener("anzahl", text); text();
    const fehlend = k && !istApp() ? S.p.seiten.filter((s) => !k.seiten.includes(s.id)) : [];
    const neueSeite = el("input", { class: "feld", "data-feld": "seite", "aria-label": "Name der neuen Seite", placeholder: istApp() ? "Name, z. B. Profil" : "z. B. Profil", value: S.f.seite || "", oninput: (e) => { S.f.seite = e.target.value; } });
    const neuerPfad = istApp() && el("input", { class: "feld", "data-feld": "pfad", "aria-label": "Adresse der Seite", placeholder: "/profil", value: S.f.pfad || "", oninput: (e) => { S.f.pfad = e.target.value; } });
    return [
      abschnitt(null,
        kann && segment("Was entstehen soll", [["variante", `Im Stil von ${k.nr}`], ["stil", "Neue Stile"]], ziel, (v) => { S.f.ziel = v; malen(); }),
        zaehlerZeile("Anzahl", n), zaehlerZeile("Neue gleich nachbessern (Runden)", runden),
        bilderFeld("wunsch", { beschriftung: "Wunsch (freiwillig)", platzhalter: ziel === "stil" ? "z. B. wärmer, mehr wie ein Notizzettel" : "z. B. Einkaufsliste wichtiger machen" }),
        ziel === "stil" && !istApp() && reactWahl(), los),
      abschnitt("Nach festem Verfahren", el("p", {}, "Mehrere KIs, Messung mit Impeccable, blinde Wahl, Protokoll."), knopf("Verfahren starten", verfahrenDialog, "breit", { disabled: gebunden() })),
      !istApp() && abschnitt("Erst Bild, dann Code", el("p", {}, "Bild in einem Programm deiner Wahl malen lassen, LeifUI baut es nach."), knopf("Bildaufträge schreiben", bildDialog, "breit", { disabled: gebunden() })),
      k && kann && abschnitt(istApp() ? "Seiten der App" : `Ganze App in Design ${k.nr}`,
        !istApp() && el("p", {}, fehlend.length ? `Fehlt noch: ${fehlend.map((s) => s.titel).join(", ")}.` : "Alle Seiten sind entworfen und durchklickbar."),
        fehlend.length > 0 && knopf(laufend("ausbauen", k.id) ? "Wird gebaut" : `${mehrzahl(fehlend.length, "Seite", "Seiten")} bauen`, async (e) => { if (await tun("ausbauen", { design: k.id }, e)) oeffnen(k.id); }, "breit", { disabled: Boolean(laufend("ausbauen", k.id)) }),
        el("form", { class: "reihe", stil: "flex-wrap:nowrap", onsubmit: async (e) => { e.preventDefault(); if (await tun("seite", { titel: S.f.seite, pfad: S.f.pfad })) { S.f.seite = S.f.pfad = ""; $("#tafel").dataset.key = ""; malen(); } } }, neueSeite, neuerPfad, el("button", { class: "knopf" }, "Hinzufügen"))),
      k && kann && S.p.gewaehlt !== k.id && abschnitt(null, knopf(`Für Design ${k.nr} entscheiden`, (e) => tun("waehlen", { design: k.id }, e), "breit")),
    ];
  }

  function tafelBereich(k) {
    if (!k?.seiten.length) return [el("p", {}, "Dieses Design ist noch nicht fertig.")];
    const b = S.bereich, name = b?.bereich || b?.selektor;
    const auswahl = istApp() ? [] : [...(S.info?.bereiche?.[S.seite] || []), ...(S.info?.navigation ? ["navigation"] : [])];
    const waehle = (x) => { S.bereich = x ? { bereich: x, seite: x === "navigation" ? "alle" : S.seite } : null; S.ansicht = "einzeln"; S.waehlen = false; if (S.runde) S.runde = S.nr = null; malen(); if (x) for (const t of rahmen.values()) senden(t, { typ: "atelier:zeige", bereich: x }); };
    const kopf = abschnitt(null,
      name ? el("div", { class: "gewaehlte" }, el("span", {}, "Bereich: ", el("b", {}, b.text || schoen(name))), knopf("Anderen wählen", () => waehle("")))
        : S.waehlen ? el("p", {}, "Tippe in der App auf den Bereich.") : knopf("In der App antippen", () => bereichWaehlen(true), "haupt breit"),
      istApp() && name && el("p", { class: "klein" }, "Geändert wird alles, was in der App umrandet ist."),
      !name && auswahl.length > 0 && el("div", {}, el("p", { class: "beschriftung" }, `Oder hier wählen, Seite „${seitenTitel(S.seite)}“`), el("div", { class: "reihe", id: "bereich-wahl" }, auswahl.map((x) => knopf(schoen(x), () => waehle(x))))));
    if (!name) return [kopf];
    if (k.react) {
      const f = () => feldVon("bereichWunsch");
      return [kopf, abschnitt(null, el("p", {}, "React-Entwurf: Wunsch als Kommentar speichern, dann unter „Kommentare“ umsetzen."), bilderFeld("bereichWunsch", { beschriftung: "Was soll hier anders werden?" }),
        knopf("Als Kommentar speichern", async (e) => { if (await tun("kommentar", { design: k.id, seite: b.seite === "alle" ? null : b.seite, bereich: b.bereich, stelle: b.stelle, text: f().text, bilder: f().bilder }, e)) { feldLeeren("bereichWunsch"); $("#tafel").dataset.key = ""; malen(); } }, "haupt breit"))];
    }
    const n = zaehler("bereichAnzahl", 3, 1, S.max.bereich || 10, "Anzahl"), ort = { design: k.id, seite: b.seite === "alle" ? null : b.seite, bereich: b.bereich, selektor: b.selektor }, f = () => feldVon("bereichWunsch");
    const los = knopf("", async (e) => { if (await tun("bereich", { ...ort, anzahl: n.wert(), wunsch: f().text, bilder: f().bilder }, e)) { feldLeeren("bereichWunsch"); $("#tafel").dataset.key = ""; malen(); } }, "haupt breit", { disabled: Boolean(laufend("bereich", k.id)) });
    const text = () => { los.textContent = laufend("bereich", k.id) ? "Neue Fassungen entstehen" : `${mehrzahl(n.wert(), "neue Fassung", "neue Fassungen")} entwerfen`; };
    n.addEventListener("anzahl", text); text();
    const runden = S.p.bereichsrunden.filter((r) => r.knoten === k.id && (b.selektor ? r.selektor === b.selektor : r.bereich === b.bereich && (r.seite === "alle" || r.seite === b.seite))).reverse();
    const kommentare = offene(k).filter((c) => (b.selektor ? c.selektor === b.selektor : c.bereich === b.bereich));
    return [kopf,
      abschnitt(null, bilderFeld("bereichWunsch", { beschriftung: "Was soll hier anders werden?", platzhalter: "z. B. größer, ruhiger, mit Bildern" }), zaehlerZeile("Anzahl", n), los,
        knopf("Nur als Kommentar speichern", async (e) => { if (await tun("kommentar", { ...ort, stelle: b.stelle, text: f().text, bilder: f().bilder }, e)) { feldLeeren("bereichWunsch"); $("#tafel").dataset.key = ""; malen(); } }, "breit")),
      kommentare.length > 0 && abschnitt("Offene Kommentare", el("ul", {}, kommentare.map(kommentarPunkt))),
      runden.map((r) => abschnitt(`${mehrzahl(r.vorschlaege.length, "Fassung", "Fassungen")}${r.wunsch ? `: „${r.wunsch}“` : ""}`, el("div", { class: "fassungen" }, r.vorschlaege.map((v, i) => el("button", { type: "button", "aria-pressed": String(S.runde === r.id && S.nr === i), onclick: () => { Object.assign(S, { runde: r.id, nr: i, ansicht: "einzeln" }); tafelZeigen(false); malen(); } }, el("b", {}, i + 1), el("b", {}, `${v.titel}${r.uebernommen === i ? " (übernommen)" : ""}`), el("span", { class: "klein" }, v.idee)))),
        knopf("Nebeneinander ansehen", () => { Object.assign(S, { runde: r.id, nr: null, ansicht: "einzeln" }); tafelZeigen(false); malen(); }, "breit")))];
  }

  function tafelKritik(k) {
    if (!k?.seiten.length) return [el("p", {}, "Dieses Design ist noch nicht fertig.")];
    const n = zaehler("kritikRunden", 2, 1, S.max.runden || 5, "Runden"), laeuft = laufend("verbessern", k.id), q = k.kritik, m = k.messung;
    const gruppen = new Map();
    for (const x of m?.fehler || []) gruppen.set(x.text, x);
    return [
      abschnitt(null, el("p", {}, "Die KI bewertet das Design, bessert die schwächsten Stellen nach und vergleicht alt gegen neu."), zaehlerZeile("Runden", n), knopf(laeuft ? "Verbessert sich gerade" : `Design ${k.nr} verbessern`, (e) => tun("verbessern", { design: k.id, runden: n.wert() }, e), "haupt breit", { disabled: Boolean(laeuft) }),
        el("p", { class: "klein" }, "Nur was besser ist, bleibt. Frühere Stände findest du unter „Verlauf“.")),
      abschnitt("Bewertung der KI", el("div", {}, S.p.kriterien.map((c) => { const x = q?.kriterien.find((y) => y.id === c.id); return el("div", { class: "listenpunkt note" }, el("span", {}, c.frage), el("b", {}, x?.note ? wert(x.note) : "–"), x?.note && el("span", { class: "balken", "aria-hidden": "true" }, el("i", { stil: `width:${x.note * 20}%` })), x?.grund && el("p", { class: "klein" }, x.grund)); })),
        el("p", { class: "klein" }, q ? `Noten von 1 bis 5${q.stand !== k.stand ? ` für Stand ${q.stand}, jetzt ist Stand ${k.stand}` : ""}. Eine Meinung, keine Messung.` : "Noch nicht bewertet."),
        knopf(S.f.kriterienAuf ? "Kriterien schließen" : "Kriterien ändern", () => { S.f.kriterienAuf = !S.f.kriterienAuf; S.f.kriterien = null; malen(); }), S.f.kriterienAuf && kriterienFeld(S.p.kriterien, (l) => tun("einstellen", { kriterien: l }).then((r) => { if (r) { S.f.kriterienAuf = false; malen(); } }))),
      q?.befunde.length > 0 && abschnitt("Schwächste Stellen", el("ul", {}, q.befunde.map((b) => el("li", { class: "listenpunkt" }, el("b", {}, b.problem), el("span", {}, b.vorschlag), el("span", { class: "klein" }, [b.seite, b.bereich].filter(Boolean).join(", ")))))),
      abschnitt("Im Browser gemessen", m ? (m.anzahl ? el("ul", {}, [...gruppen.values()].slice(0, 12).map((x) => el("li", { class: "listenpunkt" }, x.text))) : el("p", {}, "Keine Fehler bei Kontrast, Tippflächen, Schriftgröße und Breite.")) : el("p", { class: "klein" }, "Noch nicht gemessen.")),
    ];
  }

  function tafelVerlauf(k) {
    if (!k?.seiten.length) return [el("p", {}, "Dieses Design ist noch nicht fertig.")];
    const ansehen = (stand) => { Object.assign(S, { stand, ansicht: "einzeln", runde: null, nr: null, waehlen: false }); tafelZeigen(false); malen(); };
    const punkt = (stand, titel, text, grund) => el("li", { class: `listenpunkt${S.stand === stand && stand != null ? " hier" : ""}` }, el("b", {}, titel), text && el("span", {}, text), grund && el("span", { class: "klein" }, grund),
      stand != null && stand !== k.stand && el("div", { class: "reihe" }, S.stand === stand ? el("span", {}, "Wird gerade gezeigt") : knopf("Ansehen", () => ansehen(stand)), knopf("Zurückholen", async (e) => { if (await tun("zurueck", { design: k.id, stand }, e)) { S.stand = null; malen(); } })));
    const jetzt = (n) => (n === k.stand ? "Aktueller Stand" : n === 0 ? "Erster Entwurf" : `Stand ${n}`);
    return [abschnitt(null, el("ul", {}, [...k.verlauf].reverse().map((v) => (v.angenommen ? punkt(v.stand, jetzt(v.stand), v.text, v.grund) : punkt(null, "Versuch verworfen", v.text, v.grund))), punkt(0, jetzt(0), k.stand === 0 ? "Noch keine Änderungen." : "So sah das Design am Anfang aus.")))];
  }

  function kriterienFeld(start, sichern) {
    const l = (S.f.kriterien ||= start.map((k) => ({ ...k }))), w = el("div", { class: "abschnitt" });
    const zeigen = () => w.replaceChildren(...l.map((k, i) => el("div", { class: "kriterium" }, el("input", { class: "feld", "aria-label": `Kriterium ${i + 1}`, value: k.frage, oninput: (e) => { k.frage = e.target.value; } }),
      el("select", { class: "feld", "aria-label": `Gewicht von Kriterium ${i + 1}`, onchange: (e) => { k.gewicht = Number(e.target.value); } }, [[0.5, "halb"], [1, "normal"], [2, "doppelt"]].map(([v, t]) => el("option", { value: String(v), selected: v === k.gewicht }, t))),
      knopf("×", () => { l.splice(i, 1); zeigen(); }, "", { "aria-label": `Kriterium ${i + 1} entfernen`, stil: "padding:0" }))),
    el("div", { class: "reihe" }, knopf("Kriterium hinzufügen", () => { l.push({ frage: "", gewicht: 1 }); zeigen(); w.querySelectorAll("input")[l.length - 1].focus(); }), sichern && knopf("Speichern", () => sichern(l), "haupt")));
    zeigen();
    return w;
  }

  function kommentarPunkt(c) {
    const k = design(c.knoten);
    return el("li", { class: "listenpunkt", id: `c-${c.id}` }, el("span", { class: "klein" }, [S.p.seiten.find((s) => s.id === c.seite)?.titel, c.bereich || c.selektor].filter(Boolean).join(", ") || "Ganzes Design"), c.text && el("span", { stil: "white-space:pre-wrap;overflow-wrap:anywhere" }, c.text),
      c.bilder.length > 0 && el("div", { class: "bilder" }, c.bilder.map((b, i) => { const src = `/atelier/bild?projekt=${encodeURIComponent(S.p.id)}&name=${encodeURIComponent(b)}&t=${TOKEN}`; return el("figure", {}, el("img", { src, alt: `Anhang ${i + 1}`, stil: "cursor:zoom-in", onclick: () => zeigen(el("img", { class: "bild-gross", src, alt: `Anhang ${i + 1}` })) })); })),
      el("div", { class: "reihe" }, knopf(c.erledigt ? "Wieder öffnen" : "Erledigt", (e) => tun("kommentar-setzen", { id: c.id, erledigt: !c.erledigt }, e), "leise", { stil: "padding:0 8px 0 0" }), knopf("Löschen", (e) => tun("kommentar-setzen", { id: c.id, loeschen: true }, e), "leise"),
        c.bereich && k && knopf("Zeigen", () => { Object.assign(S, { ansicht: "einzeln", runde: null, nr: null, seite: c.seite && c.seite !== "alle" ? c.seite : S.seite, bereich: { bereich: c.bereich, seite: c.seite } }); tafelZeigen(false); malen(); setTimeout(() => { for (const t of rahmen.values()) senden(t, { typ: "atelier:zeige", bereich: c.bereich }); }, 150); }, "leise")));
  }
  function tafelKommentare(k) {
    if (!k) return [];
    const alle = S.p.kommentare.filter((c) => c.knoten === k.id), auf = alle.filter((c) => !c.erledigt), zu = alle.filter((c) => c.erledigt), f = () => feldVon("kommentar");
    return [
      abschnitt(null, bilderFeld("kommentar", { beschriftung: "Neuer Kommentar", platzhalter: "Was gefällt, was stört?" }), knopf("Kommentar speichern", async (e) => { if (await tun("kommentar", { design: k.id, text: f().text, bilder: f().bilder }, e)) { feldLeeren("kommentar"); $("#tafel").dataset.key = ""; malen(); } }, "haupt breit")),
      auf.length > 0 && abschnitt("Offen", el("ul", {}, auf.map(kommentarPunkt)), k.seiten.length > 0 && knopf(laufend("verbessern", k.id) ? "Wird umgesetzt" : `${mehrzahl(auf.length, "Kommentar", "Kommentare")} umsetzen`, (e) => tun("verbessern", { design: k.id, runden: 1 }, e), "breit", { disabled: Boolean(laufend("verbessern", k.id)) })),
      zu.length > 0 && abschnitt("Erledigt", el("ul", {}, zu.map(kommentarPunkt)))];
  }

  function tafelStil(k) {
    if (!k) return [];
    const d = k.dna, v = k.vorlage, einsetzen = (platz) => async (bild) => { await ruf("bild", { projekt: S.p.id, design: k.id, platz, bilder: [bild] }); melden(""); };
    /** Auftrag kopieren, anderswo malen lassen, Bild einsetzen. */
    const holen = (auftrag, da, platz) => el("div", { class: "reihe" }, auftrag && knopf("Auftrag kopieren", (e) => kopieren(auftrag, e)), bildPlatz(einsetzen(platz), { text: da ? "Bild ersetzen" : "Bild einsetzen", klasse: "klein-platz" }));
    return [
      abschnitt(null, el("p", {}, k.idee), k.hinweis && el("p", { class: "klein" }, k.hinweis)),
      v && abschnitt("Gebaut nach diesem Bild", el("img", { class: "bild-gross", src: bildAdresse(v.bild), alt: `Vorlage für ${k.titel}` }),
        v.treue && el("p", {}, el("b", {}, `Zu ${v.treue.gesamt} % wie das Bild. `), `Farben ${v.treue.farbe} %, Aufbau ${v.treue.aufbau} %.`),
        el("p", { class: "klein" }, `Grob gemessen im Browser${v.treue && v.stand !== k.stand ? `, bei Stand ${v.stand}` : ""}. Der Wert ist ein Anhaltspunkt, kein Urteil über die Qualität.`)),
      d && abschnitt(null, el("div", { class: "palette", role: "img", "aria-label": Object.values(d.farben).join(", ") }, Object.entries(d.farben).map(([n, c]) => el("i", { stil: `background:${c}`, title: `${n} ${c}` }))),
        el("dl", { class: "werte" }, [["Schriften", [...new Set([d.schriftTitel, d.schriftText])].join(", ")], ["Aufbau", d.aufbau], ["Form", d.form], ["Bilder", d.bildsprache], ["Stimme", d.stimme], ["Besonders", d.besonderes], ["Verzicht", d.verzicht]].filter(([, x]) => x).flatMap(([a, x]) => [el("dt", {}, a), el("dd", {}, x)]))),
      !istApp() && !k.react && abschnitt("Stimmungsbild", k.stimmung && el("img", { class: "bild-gross", src: bildAdresse(k.stimmung), alt: `Stimmungsbild zu ${k.titel}` }), holen(S.info?.stimmung, k.stimmung, null)),
      S.info?.bildplaetze?.length > 0 && abschnitt("Bilder im Design", el("p", { class: "klein" }, "Auftrag kopieren, in einem Bildprogramm malen lassen, Bild einsetzen."), el("ul", {}, S.info.bildplaetze.map((b) => el("li", { class: "listenpunkt" }, el("span", {}, b.wunsch), holen(b.auftrag, b.da, b.name)))))];
  }

  // ---- Neues Projekt
  function startMalen() {
    const f = (S.f.neu ||= { art: "prototyp", geraet: "handy", weg: "verfahren" });
    if (f.art === "app" && f.weg === "bild") f.weg = "verfahren";
    const fest = f.weg === "verfahren", erstBild = f.weg === "bild", eigenes = erstBild && f.bildart === "eigenes";
    const n = zaehler("neuAnzahl", 4, 2, 8, "Anzahl Stilrichtungen"), r = zaehler("neuRunden", 0, 0, 3, "Gleich nachbessern, Runden"), nb = zaehler("neuBilder", 3, 1, S.max.bildentwuerfe || 4, "Anzahl Bildaufträge");
    const eingabe = (name, titel, platz, hilfe) => el("div", {}, el("label", { class: "beschriftung", for: `neu-${name}` }, titel), el("input", { class: "feld", id: `neu-${name}`, value: f[name] || "", placeholder: platz, oninput: (e) => { f[name] = e.target.value; }, onchange: () => name === "seiten" && feld && feld.neu() }), hilfe && el("p", { class: "klein", stil: "margin-top:6px" }, hilfe));
    const los = el("button", { class: "knopf haupt" }), text = () => { los.textContent = fest ? "Verfahren starten" : eigenes ? "Design nach dem Bild bauen" : erstBild ? `${mehrzahl(nb.wert(), "Bildauftrag", "Bildaufträge")} schreiben` : `${n.wert()} Designs entwerfen`; };
    const feld = fest && verfahrenFeld(f, () => ({ art: f.art, seiten: f.seiten }));
    feld && feld.addEventListener("plan", (e) => { los.disabled = !e.detail; });
    n.addEventListener("anzahl", text); nb.addEventListener("anzahl", text); text();
    const neuMalen = () => { $("#start").replaceChildren(); startMalen(); };
    $("#start").replaceChildren(el("form", { onsubmit: async (e) => {
      e.preventDefault();
      const b = feldVon("neuAuftrag");
      if (eigenes && !f.bild) { melden("Bitte zuerst das Bild einfügen, nach dem gebaut werden soll."); return; }
      los.disabled = true;
      try {
        const x = await ruf("neu", { auftrag: b.text, bilder: eigenes ? [f.bild] : b.bilder, art: f.art, appUrl: f.appUrl, geraet: f.geraet, seiten: f.seiten, stil: f.stil, kriterien: S.f.kriterien || undefined, ...(fest ? { verfahren: { umfang: f.umfang, anbieter: f.kis } } : erstBild ? { bildweg: eigenes ? { eigenes: true } : { anzahl: nb.wert() } } : { anzahl: n.wert(), runden: r.wert(), ...(f.art !== "app" ? reactDaten() : {}) }) });
        feldLeeren("neuAuftrag"); S.f.neu = null; S.f.kriterien = null; S.neu = false; S.ansicht = erstBild ? "bilder" : "vergleich"; melden("");
        $("#start").replaceChildren();
        uebernehmenStand(await ruf(`stand?projekt=${encodeURIComponent(x.projekt)}`));
        if (lauf()) { S.ansicht = "verfahren"; malen(); }
      } catch (err) { melden(err.message); los.disabled = false; }
    } },
    el("h2", {}, f.art === "app" ? "Welche App soll neu aussehen?" : "Was soll gestaltet werden?"),
    segment("Ausgangspunkt", [["prototyp", "Neu entwerfen"], ["app", "Laufende App umgestalten"]], f.art, (v) => { f.art = v; neuMalen(); }),
    f.art === "app" && eingabe("appUrl", "Adresse der lokalen App", "http://localhost:3000", "Die App muss auf diesem Rechner laufen. Ihr Code bleibt unverändert."),
    bilderFeld("neuAuftrag", { beschriftung: f.art === "app" ? "Wofür ist die App da, und was stört heute?" : "Beschreibung", platzhalter: "z. B. Haushalts-App für eine WG: wer putzt wann, gemeinsame Einkaufsliste, Ausgaben teilen", klasse: "haupttext", nurText: eigenes }),
    el("div", { class: "paar" }, el("div", {}, el("span", { class: "beschriftung" }, "Gerät"), segment("Gerät", [["handy", "Handy"], ["desktop", "PC"]], f.geraet, (v) => { f.geraet = v; neuMalen(); })), el("div", {}, el("span", { class: "beschriftung" }, "Weg"), segment("Weg", [["verfahren", "Festes Verfahren"], ...(f.art === "app" ? [] : [["bild", "Erst Bild"]]), ["frei", "Frei probieren"]], f.weg, (v) => { f.weg = v; neuMalen(); })),
      erstBild && [el("div", {}, el("span", { class: "beschriftung" }, "Bild"), segment("Bild", [["auftrag", "Aufträge schreiben lassen"], ["eigenes", "Ich habe eins"]], eigenes ? "eigenes" : "auftrag", (v) => { f.bildart = v; neuMalen(); })), !eigenes && el("div", {}, el("span", { class: "beschriftung" }, "Bildaufträge"), nb)],
      f.weg === "frei" && [el("div", {}, el("span", { class: "beschriftung" }, "Stilrichtungen"), n), el("div", {}, el("span", { class: "beschriftung" }, "Gleich nachbessern (Runden)"), r)]),
    erstBild && el("p", {}, eigenes ? "LeifUI misst das Bild aus, baut es als klickbares Design nach und vergleicht beides." : "LeifUI schreibt die Bildaufträge. Du lässt sie in einem Bildprogramm deiner Wahl malen und fügst das Bild ein. Danach baut LeifUI daraus das klickbare Design."),
    eigenes && (f.bild ? el("div", { class: "vorlage-da" }, el("img", { src: f.bild, alt: "Deine Vorlage" }), bildPlatz(async (b) => { f.bild = b; neuMalen(); }, { text: "Anderes Bild", klasse: "klein-platz" }))
      : bildPlatz(async (b) => { f.bild = b; neuMalen(); }, { klasse: "gross breit", inhalt: [el("p", {}, "Bild des fertigen Bildschirms hierher ziehen oder mit Strg+V einfügen")] })),
    f.weg === "frei" && f.art !== "app" && reactWahl(),
    el("details", { open: Boolean(f.auf), ontoggle: (e) => { f.auf = e.target.open; } }, el("summary", {}, "Seiten, Stil und Kriterien festlegen"), el("div", {},
      f.art !== "app" && eingabe("seiten", "Seiten", "Start, Einkauf, Putzplan, Ausgaben", "Mit Komma trennen. Leer gelassen schlägt die KI Seiten vor."), eingabe("stil", "Stilwunsch", "z. B. ruhig, viel Weiß, kräftige Schrift"),
      el("div", {}, el("span", { class: "beschriftung" }, "Daran misst sich jedes Design"), kriterienFeld(S.standardKriterien || [], null)))),
    feld,
    el("div", { class: "fuss" }, los, S.p && knopf("Abbrechen", () => { S.neu = false; malen(); }))));
  }

  function zeigen(...inhalt) { const d = $("#dialog"); d.replaceChildren(el("div", {}, ...inhalt, knopf("Schließen", () => d.close(), "", { stil: "justify-self:start" }))); d.showModal(); }

  // ---- Feste Bedienelemente
  $("#projekt").addEventListener("change", async (e) => {
    const v = e.target.value;
    if (v === "+") { S.neu = true; malen(); return; }
    S.neu = false;
    const r = await ruf("oeffnen", { projekt: v }).catch((x) => (melden(x.message), null));
    if (r) uebernehmenStand(await ruf(`stand?projekt=${encodeURIComponent(v)}`));
  });
  for (const b of document.querySelectorAll("#ansicht button")) b.addEventListener("click", () => { Object.assign(S, { ansicht: b.dataset.ansicht, runde: null, nr: null, stand: null, waehlen: false }); if (S.ansicht === "vergleich") S.gruppe = gruppeVon(design()); malen(); });
  $("#tafel-auf").addEventListener("click", () => tafelZeigen(!$("#tafel").classList.contains("auf")));
  $("#baum-auf").addEventListener("click", () => { const an = !$("#baum").classList.contains("auf"); if (an) tafelZeigen(false); baumZeigen(an); });
  $("#uebergeben").addEventListener("click", async (e) => {
    const k = design(); if (!k) return;
    const r = await tun("ausgeben", { design: k.id }, e);
    if (!r) return;
    const kopiert = el("span", { role: "status" });
    zeigen(el("h2", {}, `Design ${k.nr} ist gespeichert`), el("p", {}, istApp() ? "CSS für die App:" : "Klickbare Datei, läuft ohne LeifUI in jedem Browser:"), el("code", {}, r.datei), el("p", {}, "Auftrag für die KI, die es im Code umsetzt:"), el("code", {}, r.auftrag),
      el("div", { class: "reihe" }, knopf("Auftrag kopieren", async () => { try { await navigator.clipboard.writeText(r.text); kopiert.textContent = "Kopiert"; } catch { kopiert.textContent = "Kopieren nicht erlaubt, bitte die Datei öffnen."; } }, "haupt"), kopiert));
  });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#dialog").open) { if (S.waehlen) { S.waehlen = false; malen(); } tafelZeigen(false); baumZeigen(false); } });
  new ResizeObserver(() => { if (S.p && !S.neu) flaecheMalen(); }).observe($("#flaeche"));
  verfolgen();
})();
