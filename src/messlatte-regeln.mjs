// LeifUI Messlatte – reine Regeln: Findet der Tester-Schwarm absichtlich eingebaute Bedienfehler, und wie oft
// schlägt er an, obwohl sich nichts geändert hat? Damit lässt sich eine Änderung am Schwarm ohne Menschen bewerten.
//
// Verglichen wird immer je Aufgabe: ein sauberer Lauf A gegen eine Fassung mit genau einem Fehler. Derselbe
// Detektor läuft auch auf zwei sauberen Läufen (A/A); was er dort meldet, ist ein Fehlalarm. Kein Browser, keine Dateien.
import { KOSTEN_PRO_SCHRITT_USD, schrittLimitFuerPersona, schwarmAuswerten } from "./schwarm-regeln.mjs";

// Annahmen. Ob sie taugen, zeigt der A/A-Vergleich desselben Messlaufs.
export const SCHWELLEN = Object.freeze({ erfolgsAbfall: 0.5, schritteFaktor: 1.34, schritteMindest: 1.5 });

export const SAETZE = ["ueben", "pruef"];
/** Signale, die die ganze Aufgabe betreffen, ohne eine Stelle zu nennen. */
const AUFGABEN_SIGNALE = ["erfolg", "schritte", "abbruch"];
export const SIGNAL_ARTEN = [...AUFGABEN_SIGNALE, "fehltap", "ohne-wirkung", "umgreifen", "sackgasse", "umweg"];

const r2 = (x) => Math.round(x * 100) / 100;
const zahl = (x) => (Number.isFinite(x) ? String(r2(x)).replace(".", ",") : "–");

/** Prüft die Fehlerbibliothek einer App und wirft bei der ersten Unstimmigkeit. */
export function fehlerPruefen(liste, app) {
  if (!Array.isArray(liste) || !liste.length) throw new Error("Die Fehlerbibliothek ist leer.");
  const gesehen = new Set();
  for (const f of liste) {
    const wo = `Fehler „${f?.id ?? "?"}“`;
    if (!/^[a-z0-9-]+$/.test(f?.id || "")) throw new Error(`${wo}: id braucht Kleinbuchstaben, Ziffern und Bindestriche.`);
    if (gesehen.has(f.id)) throw new Error(`${wo}: id kommt doppelt vor.`);
    gesehen.add(f.id);
    if (!f.titel) throw new Error(`${wo}: titel fehlt.`);
    if (!SAETZE.includes(f.satz)) throw new Error(`${wo}: satz muss ${SAETZE.join(" oder ")} sein.`);
    if (!app.aufgaben?.[f.aufgabe]) throw new Error(`${wo}: die App kennt die Aufgabe „${f.aufgabe}“ nicht.`);
    if (!f.erwartet?.arten?.length || f.erwartet.arten.some((a) => !SIGNAL_ARTEN.includes(a))) throw new Error(`${wo}: erwartet.arten braucht Werte aus ${SIGNAL_ARTEN.join(", ")}.`);
    if (!f.css && !f.skript) throw new Error(`${wo}: css oder skript fehlt.`);
    if (typeof f.nachweis !== "function") throw new Error(`${wo}: nachweis(page) fehlt.`);
  }
  return liste;
}

/** Init-Skript, das den Fehler in die Seite bringt: skript sofort, css sobald der Kopf der Seite steht. */
export function einbau({ id, css = "", skript = "" }) {
  return `(() => {
${skript}
const css = ${JSON.stringify(css)};
if (!css) return;
const los = () => { const s = document.createElement("style"); s.dataset.leifuiFehler = ${JSON.stringify(id)}; s.textContent = css; document.head.append(s); };
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", los, { once: true }); else los();
})();`;
}

/** Die App mit genau einem eingebauten Fehler. Kennung und Aufgaben bleiben, damit die Läufe vergleichbar sind. */
export function appMitFehler(app, fehler) {
  return {
    ...app,
    kontext: async (kontext) => {
      if (app.kontext) await app.kontext(kontext);
      await kontext.addInitScript({ content: einbau(fehler) });
    },
  };
}

const befundSchluessel = (b) => `${b.art}|${String(b.stelle).toLowerCase()}`;

/**
 * Was meldet der Schwarm in „andere“, das er in „basis“ nicht gemeldet hat? Beide: Läufe derselben Aufgabe.
 * Neue Befunde zählen erst ab zwei Testern; in der Basis gilt auch ein Einzelhinweis als schon bekannt.
 */
export function signale(basis, andere, schwellen = SCHWELLEN) {
  if (!basis.length || !andere.length) return [];
  const a = schwarmAuswerten(basis), b = schwarmAuswerten(andere);
  const bekannt = new Set(a.befunde.map(befundSchluessel));
  const aus = b.befundeBestaetigt.filter((x) => !bekannt.has(befundSchluessel(x)))
    .map((x) => ({ art: x.art, stelle: x.stelle, anzahl: x.anzahlTester, von: x.gesamtTester }));
  const ga = a.gruppen[0], gb = b.gruppen[0];
  if (ga.erfolgsquote - gb.erfolgsquote >= schwellen.erfolgsAbfall) aus.push({ art: "erfolg", stelle: null, vorher: ga.erfolgsquote, nachher: gb.erfolgsquote });
  const sa = ga.kennzahlen.schritte.median, sb = gb.kennzahlen.schritte.median;
  if (sa != null && sb != null && sb >= sa * schwellen.schritteFaktor && sb - sa >= schwellen.schritteMindest) aus.push({ art: "schritte", stelle: null, vorher: sa, nachher: sb });
  return aus;
}

/** "stelle": Befund der erwarteten Art an der erwarteten Stelle. "aufgabe": nur die Aufgabe wurde schlechter. */
export function treffer(fehler, gefunden) {
  const passend = gefunden.filter((s) => fehler.erwartet.arten.includes(s.art));
  const re = fehler.erwartet.stelle ? new RegExp(fehler.erwartet.stelle, "i") : null;
  if (re && passend.some((s) => s.stelle && re.test(s.stelle))) return "stelle";
  return passend.some((s) => AUFGABEN_SIGNALE.includes(s.art)) ? "aufgabe" : null;
}

const erfolg = (laeufe) => `${laeufe.filter((l) => l.auswertung?.erreicht).length}/${laeufe.length}`;
const quote = (zeilen) => ({ gefunden: zeilen.filter((z) => z.gefunden).length, von: zeilen.length });

/**
 * Bewertet einen Messlauf.
 * @param {object} o
 * @param {object[]} o.fehler Fehlerbibliothek (bei --nur die gewählten)
 * @param {Record<string, object[]>} o.fassungen Läufe je Schlüssel: "a1|<aufgabe>", "a2|<aufgabe>", "f|<fehlerId>"
 */
export function messlatteAuswerten({ fehler, fassungen, schwellen = SCHWELLEN }) {
  const aufgaben = [...new Set(Object.keys(fassungen).filter((k) => k.startsWith("a1|")).map((k) => k.slice(3)))];
  const aa = aufgaben.filter((a) => fassungen[`a2|${a}`]?.length).map((a) => ({
    aufgabe: a,
    vergleiche: [signale(fassungen[`a1|${a}`], fassungen[`a2|${a}`], schwellen), signale(fassungen[`a2|${a}`], fassungen[`a1|${a}`], schwellen)],
  }));

  const zeilen = fehler.map((f) => {
    const kopf = { id: f.id, titel: f.titel, satz: f.satz, aufgabe: f.aufgabe };
    if (f.nichtSichtbar) return { ...kopf, stand: "unsichtbar", grund: f.nichtSichtbar, gefunden: false, signale: [] };
    const basis = fassungen[`a1|${f.aufgabe}`], variante = fassungen[`f|${f.id}`];
    if (!basis?.length || !variante?.length) return { ...kopf, stand: "nicht gemessen", gefunden: false, signale: [] };
    const s = signale(basis, variante, schwellen), art = treffer(f, s);
    const zufall = aa.find((x) => x.aufgabe === f.aufgabe)?.vergleiche.filter((v) => treffer(f, v)).length ?? 0;
    return { ...kopf, stand: art === "stelle" ? "gefunden (Stelle)" : art ? "gefunden (nur Aufgabe)" : "nicht gefunden", gefunden: Boolean(art), signale: s, zufall, erfolgSauber: erfolg(basis), erfolgFehler: erfolg(variante) };
  });

  const gewertet = zeilen.filter((z) => z.stand !== "nicht gemessen");
  const vergleiche = aa.flatMap((x) => x.vergleiche.map((signaleAa) => ({ aufgabe: x.aufgabe, signale: signaleAa })));
  const laeufe = Object.values(fassungen).flat();
  const kostenUsd = r2(laeufe.reduce((s, l) => s + (l.kostenUsd || 0), 0));
  const alle = quote(gewertet);
  return {
    zeilen,
    quote: { alle, ueben: quote(gewertet.filter((z) => z.satz === "ueben")), pruef: quote(gewertet.filter((z) => z.satz === "pruef")) },
    fehlalarm: { vergleiche: vergleiche.length, mitAlarm: vergleiche.filter((v) => v.signale.length).length, signale: vergleiche.flatMap((v) => v.signale.map((s) => ({ aufgabe: v.aufgabe, ...s }))) },
    aufwand: { laeufe: laeufe.length, kostenUsd, kostenJeTrefferUsd: alle.gefunden ? r2(kostenUsd / alle.gefunden) : null },
  };
}

/** Zählt eine Änderung am Schwarm? Nur wenn der Prüfsatz besser (oder gleich und billiger) wird, ohne mehr Fehlalarme. */
export function messlatteVergleichen(alt, neu) {
  const gruende = [];
  const anteil = (q) => (q.von ? q.gefunden / q.von : 0);
  const alarm = (f) => (f.vergleiche ? f.mitAlarm / f.vergleiche : null);
  if (alt.quote.pruef.von !== neu.quote.pruef.von) gruende.push("Der Prüfsatz ist nicht derselbe: beide Läufe brauchen dieselben Fehler.");
  if (alarm(alt.fehlalarm) == null || alarm(neu.fehlalarm) == null) gruende.push("Ohne A/A-Vergleich in beiden Läufen sind Fehlalarme unbekannt.");
  else if (alarm(neu.fehlalarm) > alarm(alt.fehlalarm)) gruende.push("Mehr Fehlalarme.");
  const besser = anteil(neu.quote.pruef) > anteil(alt.quote.pruef);
  const billiger = anteil(neu.quote.pruef) === anteil(alt.quote.pruef) && neu.aufwand.kostenUsd < alt.aufwand.kostenUsd;
  if (!besser && !billiger) gruende.push("Im Prüfsatz weder mehr Treffer noch gleich viele bei weniger Kosten.");
  return { zaehlt: gruende.length === 0, gruende };
}

/** Welche Fassungen laufen und was das ungefähr kostet. */
export function messlattePlan({ fehler, personas }) {
  const sichtbar = fehler.filter((f) => !f.nichtSichtbar);
  const aufgaben = [...new Set(sichtbar.map((f) => f.aufgabe))];
  const fassungen = [
    ...aufgaben.flatMap((a) => [{ schluessel: `a1|${a}`, aufgabe: a, lauf: "a1" }, { schluessel: `a2|${a}`, aufgabe: a, lauf: "a2" }]),
    ...sichtbar.map((f) => ({ schluessel: `f|${f.id}`, aufgabe: f.aufgabe, lauf: "f", fehlerId: f.id })),
  ];
  const schritte = fassungen.length * personas.reduce((s, p) => s + schrittLimitFuerPersona(p), 0);
  return {
    fassungen, laeufe: fassungen.length * personas.length, unsichtbar: fehler.length - sichtbar.length,
    schaetzungTypUsd: r2(schritte * 0.45 * KOSTEN_PRO_SCHRITT_USD), schaetzungMaxUsd: r2(schritte * KOSTEN_PRO_SCHRITT_USD),
  };
}

const signalText = (s) => (s.art === "erfolg" ? `Erfolg ${zahl(s.vorher)} → ${zahl(s.nachher)}`
  : s.art === "schritte" ? `Schritte ${zahl(s.vorher)} → ${zahl(s.nachher)}`
  : `${s.art} „${s.stelle}“ (${s.anzahl} von ${s.von})`);

export function messlatteMd(e, { titel = "Messlatte: Was findet der Tester-Schwarm?", bedingungen = [] } = {}) {
  const q = (x) => `${x.gefunden} von ${x.von}`;
  const z = [
    `# ${titel}`, "",
    `- **Trefferquote:** ${q(e.quote.alle)} (Übungssatz ${q(e.quote.ueben)}, Prüfsatz ${q(e.quote.pruef)})`,
    `- **Fehlalarme (A/A, App unverändert):** ${e.fehlalarm.mitAlarm} von ${e.fehlalarm.vergleiche} Vergleichen melden etwas`,
    `- **Aufwand:** ${e.aufwand.laeufe} Tester-Läufe, ${zahl(e.aufwand.kostenUsd)} USD laut Claude Code, je Treffer ${e.aufwand.kostenJeTrefferUsd == null ? "–" : `${zahl(e.aufwand.kostenJeTrefferUsd)} USD`}`,
    "",
    ...(bedingungen.length ? ["## Bedingungen", "", ...bedingungen.map((b) => `- ${b}`), ""] : []),
    "## Eingebaute Fehler", "",
    "| Fehler | Satz | Aufgabe | Ergebnis | Erfolg sauber → mit Fehler | Zufallstreffer (A/A) | Gemeldet |",
    "|---|---|---|---|---:|---:|---|",
    ...e.zeilen.map((x) => `| ${x.titel} | ${x.satz === "pruef" ? "Prüf" : "Übung"} | ${x.aufgabe} | ${x.stand}${x.grund ? `: ${x.grund}` : ""} | ${x.erfolgSauber ? `${x.erfolgSauber} → ${x.erfolgFehler}` : "–"} | ${x.zufall == null ? "–" : `${x.zufall} von 2`} | ${x.signale.map(signalText).join("; ") || "–"} |`),
    "",
    "Ein Treffer mit Zufallstreffern derselben Aufgabe kann Rauschen sein.",
    "",
    "## Fehlalarme im Einzelnen", "",
    ...(e.fehlalarm.signale.length ? e.fehlalarm.signale.map((s) => `- ${s.aufgabe}: ${signalText(s)}`) : ["Keine."]),
  ];
  return `${z.join("\n")}\n`;
}
