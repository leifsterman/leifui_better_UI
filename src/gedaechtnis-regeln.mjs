// LeifUI – ein Testagent mit Ortsgedächtnis, Verständlichkeitspunkte und die Sperre des Optimierungskreislaufs.
// Reine Logik, keine KI. Die Sekunden sind ein Modell (Fitts, Suchen, Übung), keine Messung an Menschen.

/** Ab so vielen CSS-Pixeln gilt ein Knopf als verschoben. */
export const VERSCHOBEN = 24;
const MAX_UEBUNG = 20;

const name = (e) => e.name.toLowerCase().replace(/\d+/g, "#").replace(/\s+/g, " ").trim();
/** Schlüssel je Bildschirm, Rolle und Beschriftung; gleiche Beschriftungen werden durchgezählt. */
export function schluesseln(elemente) {
  const zahl = new Map();
  return elemente.map((e) => {
    const k = `${e.ansicht}|${e.rolle}|${name(e)}`, n = (zahl.get(k) || 0) + 1;
    zahl.set(k, n);
    return { ...e, schluessel: n > 1 ? `${k}|${n}` : k };
  });
}

const weg = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
/** Fitts: Zeit für den Daumen von `von` zum Ziel. */
const fitts = (von, ziel) => 0.1 + 0.15 * Math.log2(weg(von, ziel) / Math.max(16, Math.min(ziel.b, ziel.h)) + 1);
const suchen = (anzahl) => 0.25 + 0.05 * anzahl;
const erinnern = (uebung) => 0.45 * uebung ** -0.4;

/**
 * Wie lange braucht jemand, der die App kennt, für jeden Knopf?
 * Bekannter Platz: kurz, mit Übung kürzer. Woanders: erst zum alten Platz greifen, stutzen, suchen, neu greifen;
 * je eingeübter der alte Platz war, desto teurer.
 */
export function erinnerungPruefen(elemente, gedaechtnis = {}, { breite = 390, hoehe = 844 } = {}) {
  const daumen = { x: breite * 0.7, y: hoehe * 0.8 }, jeAnsicht = new Map();
  for (const e of elemente) jeAnsicht.set(e.ansicht, (jeAnsicht.get(e.ansicht) || 0) + 1);
  const teile = schluesseln(elemente).map((e) => {
    const alt = gedaechtnis[e.schluessel], anzahl = jeAnsicht.get(e.ansicht);
    if (!alt) return { ...e, lage: "neu", sekunden: suchen(anzahl) + fitts(daumen, e), mehr: 0 };
    const gewohnt = erinnern(alt.uebung) + fitts(daumen, e);
    if (weg(alt, e) <= VERSCHOBEN) return { ...e, lage: "bekannt", sekunden: gewohnt, mehr: 0 };
    const sekunden = fitts(daumen, alt) + 0.3 + 0.25 * Math.log(1 + alt.uebung) + suchen(anzahl) + fitts(alt, e);
    return { ...e, lage: "verschoben", von: { x: alt.x, y: alt.y }, sekunden, mehr: sekunden - gewohnt };
  });
  const da = new Set(teile.map((t) => t.schluessel)), ansichten = new Set(elemente.map((e) => e.ansicht));
  const verschwunden = Object.keys(gedaechtnis).filter((k) => !da.has(k) && ansichten.has(k.split("|")[0]));
  return { teile, verschwunden, mehrSekunden: teile.reduce((s, t) => s + t.mehr, 0) };
}

/** Das Gedächtnis nach einem Durchlauf: Gleicher Platz übt, neuer Platz beginnt von vorn. */
export function merken(gedaechtnis, elemente) {
  const neu = { ...gedaechtnis };
  for (const e of schluesseln(elemente)) {
    const alt = neu[e.schluessel], gleich = alt && weg(alt, e) <= VERSCHOBEN;
    neu[e.schluessel] = { x: e.x, y: e.y, b: e.b, h: e.h, uebung: gleich ? Math.min(MAX_UEBUNG, alt.uebung + 1) : 1 };
  }
  return neu;
}

/** Derselbe Knopf an verschiedenen Plätzen auf verschiedenen Bildschirmen: Das lernt niemand. */
export function uneinheitlich(elemente) {
  const nach = new Map();
  for (const e of elemente) if (e.name && e.ansicht !== "menü") { const k = `${e.rolle}|${name(e)}`; nach.set(k, [...(nach.get(k) || []), e]); }
  return [...nach.values()].filter((l) => new Set(l.map((e) => e.ansicht)).size > 1 && l.some((e) => weg(e, l[0]) > VERSCHOBEN))
    .map((l) => ({ name: l[0].name, plaetze: l.map((e) => `${e.ansicht} (${Math.round(e.x)}/${Math.round(e.y)})`) }));
}

const VAGE = /^(ok|okay|weiter|mehr|los|hier|klick|klicken|go|info|optionen|aktion|\+|…|\.\.\.|>|»)$/i;

// Diese Symbole kennt jeder: ein Wort daneben brächte nichts und kostete nur Platz.
const GELAEUFIG = /^(menü|menu|schließen|schliessen|close|zurück|back)\b|\b(schließen|close)$/i;

/** Was eine App schwer verständlich macht, jeweils mit Gewicht und Vorschlag. Weniger Punkte sind besser. */
export function verstaendlichkeit(elemente) {
  const funde = [], fund = (punkte, e, art, problem, vorschlag) => funde.push({ punkte, art, x: e.x, y: e.y, ansicht: e.ansicht, name: e.name || e.selektor, problem, vorschlag });
  const gleich = new Map(), schon = new Set();
  for (const e of elemente) {
    // Derselbe Knopf am selben Platz auf mehreren Bildschirmen ist ein Fund, nicht viele.
    const da = `${name(e)}|${Math.round(e.x)}|${Math.round(e.y)}`;
    if (schon.has(da)) continue;
    schon.add(da);
    const taste = e.rolle !== "feld" && e.rolle !== "haken";
    if (!e.name) fund(5, e, "namenlos", "Ohne Beschriftung", "Sichtbaren Text oder mindestens aria-label ergänzen.");
    else if (taste && !e.text && e.b < 120 && !GELAEUFIG.test(e.name)) fund(2, e, "symbol", "Nur Symbol, kein sichtbarer Text", "Ein kurzes Wort neben oder unter das Symbol setzen, am selben Platz.");
    else if (taste && VAGE.test(e.text)) fund(2, e, "vage", `„${e.text}“ sagt nicht, was passiert`, "Die Beschriftung nennt die Aktion, z. B. „Termin speichern“.");
    if (e.b < 44 || e.h < 44) fund(1, e, "klein", `Tippfläche ${Math.round(e.b)}×${Math.round(e.h)} px`, "Fläche auf 44×44 px vergrößern, ohne den Platz zu ändern.");
    if (taste && e.text) { const k = `${e.ansicht}|${name(e)}`; gleich.set(k, [...(gleich.get(k) || []), e]); }
  }
  for (const l of gleich.values()) if (l.length > 1) fund(2, l[0], "doppelt", `„${l[0].name}“ steht ${l.length}-mal auf einem Bildschirm`, "Beschriftungen unterscheiden.");
  funde.sort((a, b) => b.punkte - a.punkte);
  return { punkte: funde.reduce((s, f) => s + f.punkte, 0), funde };
}

/** Höchstens so viele Zeilen darf eine Runde ändern. */
export const MAX_ZEILEN = 250;
// Womit gemessen und geprüft wird: Wer verbessert, darf daran nichts drehen.
const GESPERRT = /(^|\/)(tests?|__tests__|e2e|leifui|\.leifui|werkzeuge)\/|\.(test|spec)\.|(^|\/)(leifui\.json|leifui\.verfassung\.md|package\.json|playwright\.config\.\w+)$/i;

export function eingriffPruefen(dateien, zeilen = 0) {
  const gruende = [], gesperrt = dateien.filter((d) => GESPERRT.test(d.replace(/\\/g, "/")));
  if (gesperrt.length) gruende.push(`Prüfung oder Regeln verändert (nicht erlaubt): ${gesperrt.slice(0, 5).join(", ")}`);
  if (zeilen > MAX_ZEILEN) gruende.push(`Zu groß: ${zeilen} geänderte Zeilen, höchstens ${MAX_ZEILEN} je Runde`);
  return gruende;
}

const STATISCH = /\.(html?|css|scss|less)$/i, CODE = /\.(m?js|jsx|tsx|ts|vue|svelte)$/i;
// Ausführbares oder Einstellungen, auch wenn die Endung harmlos aussieht.
const HEIKEL = /(^|\/)\.|(^|\/)\.\.(\/|$)|(^|\/)(node_modules|scripts?|server)\/|(^|\/)[\w.-]*(server|config)[\w.-]*\.\w+$/i;
const glatt = (p) => p.replace(/\\/g, "/").replace(/^\.\/|\/+$/g, "");

/** Dateien, die Startbefehl und Startskript nennen: nie änderbar, egal was sonst erklärt ist. */
export function genannteDateien(profil = {}) {
  const text = `${profil.sitzung?.server?.befehl || ""} ${JSON.stringify(profil.sitzung?.init || "")}`.replace(/\\+/g, "/");
  return (text.match(/[\w./-]+\.\w+/g) || []).map((d) => glatt(d).toLowerCase());
}

/** Der erklärte Browser-Ordner, leer wenn er fehlt, das ganze Projekt meint oder eine Serverdatei enthält. */
export function gueltigerBrowserOrdner(profil = {}) {
  const basis = glatt(String(profil.autopilot?.browserOrdner || ""));
  if (!basis || basis === "." || basis.split("/").includes("..")) return "";
  return genannteDateien(profil).some((d) => d.startsWith(`${basis.toLowerCase()}/`)) ? "" : basis;
}

/**
 * Erlaubnisliste für den Autopiloten. Ohne Sandbox gilt: Läuft ein Server oder Test, darf nur im Ordner geändert
 * werden, den der Mensch in leifui.json als reinen Browser-Code erklärt (auch CSS kann beim Bauen Code auslösen).
 * Bei einer statischen Seite ohne Test führt hier nichts etwas aus. Mit Test ändert sich nie Code.
 */
export function nurOberflaeche(dateien, { profil = {}, ohneServer = false, mitTest = false } = {}) {
  const basis = gueltigerBrowserOrdner(profil), tabu = new Set(genannteDateien(profil));
  const erlaubt = (d) => {
    const p = glatt(d);
    if (HEIKEL.test(p) || tabu.has(p.toLowerCase())) return false;
    if (!(ohneServer && !mitTest) && !(basis && p.startsWith(`${basis}/`))) return false;
    return STATISCH.test(p) || (!mitTest && CODE.test(p));
  };
  const nicht = dateien.filter((d) => !erlaubt(d));
  return nicht.length ? [`Nicht erlaubt (nur im erklärten Browser-Ordner): ${nicht.slice(0, 5).join(", ")}`] : [];
}

export const fundSchluessel = (f) => `${f.art}|${f.ansicht}|${f.name.toLowerCase().replace(/\d+/g, "#")}`;
/** Genau ein Problem je Runde: das schwerste, an dem noch nicht zweimal gescheitert wurde. */
export function auftrag(funde, fehlversuche = []) {
  return funde.find((f) => fehlversuche.filter((x) => x.ziel === fundSchluessel(f)).length < 2) || null;
}

/** Knöpfe, deren sichtbare Beschriftung sich am selben Platz geändert hat. */
export function beschriftungsPaare(basis, neu) {
  const paare = new Map();
  for (const n of neu) {
    const a = basis.find((e) => e.ansicht === n.ansicht && e.rolle === n.rolle && weg(e, n) <= VERSCHOBEN);
    // Steht der alte oder neue Name auch im anderen Lauf, ist es ein anderes Element (Inhalt hat gewechselt), keine Umbenennung.
    const getauscht = a && a.name !== n.name && (neu.some((e) => e.ansicht === a.ansicht && e.name === a.name) || basis.some((e) => e.ansicht === n.ansicht && e.name === n.name));
    if (a && !getauscht && n.text && a.text !== n.text) paare.set(`${a.text}|${n.text}`, { funktion: a.name || n.name, alt: a.text, neu: n.text });
  }
  return [...paare.values()];
}

/**
 * Die Sperre: Eine Änderung gilt nur, wenn nichts verschwindet, nichts Gelerntes wandert und die App verständlicher ist.
 * Umbenennen am selben Platz zählt nicht als Verlust.
 */
export function runde(basis, neu, { umbau = false, vorherZustand = {}, zustand = {} } = {}) {
  const alt = schluesseln(basis), jetzt = schluesseln(neu), jetztK = new Map(jetzt.map((e) => [e.schluessel, e])), altK = new Set(alt.map((e) => e.schluessel));
  const frei = jetzt.filter((e) => !altK.has(e.schluessel)), verloren = [], verschoben = [], umbenannt = [];
  for (const a of alt) {
    const n = jetztK.get(a.schluessel);
    if (n) { if (weg(a, n) > VERSCHOBEN) verschoben.push(`${a.ansicht}: „${a.name}“`); continue; }
    const i = frei.findIndex((e) => e.ansicht === a.ansicht && e.rolle === a.rolle && weg(a, e) <= VERSCHOBEN);
    if (i < 0) verloren.push(`${a.ansicht}: „${a.name || a.selektor}“`);
    else umbenannt.push(`${a.ansicht}: „${a.name}“ → „${frei.splice(i, 1)[0].name}“`);
  }
  const [davor, danach] = [verstaendlichkeit(basis), verstaendlichkeit(neu)], vorher = davor.punkte, nachher = danach.punkte, gruende = [];
  // Ein Gewinn an einer Stelle darf keinen Schaden an einer anderen verdecken: jede einzelne Verschlechterung zählt.
  const schlechter = danach.funde.filter((f) => !davor.funde.some((a) => a.art === f.art && a.ansicht === f.ansicht && weg(a, f) <= VERSCHOBEN)).map((f) => `${f.ansicht}: „${f.name}“ – ${f.problem}`);
  for (const a of alt) {
    const n = jetztK.get(a.schluessel) || jetzt.find((e) => e.ansicht === a.ansicht && e.rolle === a.rolle && weg(a, e) <= VERSCHOBEN);
    if (!n) continue;
    const wo = `${n.ansicht}: „${n.name || n.selektor}“`;
    if ((n.b < a.b - 2 && n.b < 44) || (n.h < a.h - 2 && n.h < 44)) schlechter.push(`${wo} – Tippfläche kleiner`);
    if (n.abgeschnitten && !a.abgeschnitten) schlechter.push(`${wo} – Text abgeschnitten`);
    if (n.verdeckt && !a.verdeckt) schlechter.push(`${wo} – verdeckt, nicht antippbar`);
  }
  for (const [ansicht, z] of Object.entries(zustand.ansichten || {})) {
    const a = vorherZustand.ansichten?.[ansicht];
    if (!a) continue;
    if (z.schwacheKontraste > a.schwacheKontraste) schlechter.push(`${ansicht}: mehr Text mit zu wenig Kontrast (${a.schwacheKontraste} → ${z.schwacheKontraste})`);
    if (z.querBreit && !a.querBreit) schlechter.push(`${ansicht}: Seite lässt sich jetzt seitlich schieben`);
  }
  if (zustand.fehler > (vorherZustand.fehler || 0)) schlechter.push(`Neue Fehler im Programm: ${zustand.fehlerText}`);
  if (schlechter.length) gruende.push(`Schlechter geworden: ${schlechter.slice(0, 6).join(", ")}`);
  if (verloren.length) gruende.push(`Verschwunden: ${verloren.slice(0, 6).join(", ")}`);
  if (verschoben.length && !umbau) gruende.push(`Verschoben (gelernte Plätze): ${verschoben.slice(0, 6).join(", ")}`);
  if (nachher >= vorher) gruende.push(`Nicht verständlicher: ${vorher} → ${nachher} Punkte`);
  return { angenommen: !gruende.length, gruende, vorher, nachher, umbenannt, verschoben, verloren, schlechter };
}
