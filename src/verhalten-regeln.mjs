// LeifUI Verhalten – Regeln (reine Logik). Bewertet, was verhalten-browser.mjs misst:
//  • Lesen: Tastaturweg zu Klickbarem, Namen von Bedienelementen, Überdeckung am Seitenende durch fixe Leisten
//  • Proben: Löschen ohne Rückfrage, leere Eingabe, Enter, Mail, Datum, Doppelklick, Erfolgsmeldung, Filter, Reiter
// Grundsatz wie bei Formular und Ausrichtung: lieber einen Fall auslassen (mit Grund) als falsch melden.
import { mdText } from "./seitentext.mjs";

export const VERHALTEN_ARTEN = {
  "verhalten-tastatur": { titel: "Klickbar, aber nicht per Tastatur erreichbar", quelle: "WCAG 2.1.1" },
  "verhalten-namenlos": { titel: "Bedienelement ohne Namen", quelle: "WCAG 4.1.2" },
  "verhalten-verdeckt": { titel: "Am Seitenende von fixer Leiste verdeckt", quelle: "WCAG 2.4.11" },
  "verhalten-alles-loeschen": { titel: "Massenlöschung ohne Rückfrage", quelle: "Fehlervermeidung" },
  "verhalten-leer-absenden": { titel: "Leere Eingabe ohne Rückmeldung", quelle: "WCAG 3.3.1" },
  "verhalten-nur-dialog": { titel: "Fehlende Angaben nur per Browser-Dialog", quelle: "WCAG 3.3.1" },
  "verhalten-enter": { titel: "Enter im Feld sendet nicht ab", quelle: "Tastaturbedienung" },
  "verhalten-ungueltige-mail": { titel: "Ungültige E-Mail wird angenommen", quelle: "WCAG 3.3.1" },
  "verhalten-vergangenes-datum": { titel: "Vergangenes Datum wird angenommen", quelle: "Fehlervermeidung" },
  "verhalten-ungueltige-menge": { titel: "Negative Menge wird angenommen", quelle: "Fehlervermeidung" },
  "verhalten-doppelklick": { titel: "Doppelklick legt zwei Einträge an", quelle: "Fehlervermeidung" },
  "verhalten-erfolg-ungesehen": { titel: "Erfolgsmeldung außerhalb des Bildschirms", quelle: "WCAG 4.1.3" },
  "verhalten-filter-leer": { titel: "Leerer Filter ohne Hinweis", quelle: "Systemstatus" },
  "verhalten-eingabe-verloren": { titel: "Eingabe geht beim Reiterwechsel verloren", quelle: "Zustand bewahren" },
  "verhalten-vage-meldung": { titel: "Fehlermeldung sagt nicht, was falsch ist", quelle: "WCAG 3.3.3" },
  "verhalten-platzhalter-plural": { titel: "Platzhalter-Mehrzahl im Text", quelle: "Sprache" },
  "verhalten-technische-meldung": { titel: "Technischer Fehlercode oder kaputter Wert im Text", quelle: "WCAG 3.3.3" },
  "verhalten-erfolg-fehlt": { titel: "Speichern ohne Rückmeldung", quelle: "Systemstatus" },
  "verhalten-erfolg-stumm": { titel: "Bestätigung wird nicht angesagt", quelle: "WCAG 4.1.3" },
  "verhalten-nur-farbe": { titel: "Fehler nur durch Farbe angezeigt", quelle: "WCAG 1.4.1" },
  "verhalten-suche-leer": { titel: "Suche ohne Treffer ohne Hinweis", quelle: "Systemstatus" },
  "verhalten-liste-leer": { titel: "Leere Liste ohne Hinweis", quelle: "Systemstatus" },
  "verhalten-einzel-loeschen": { titel: "Eintrag wird sofort gelöscht", quelle: "Fehlervermeidung" },
  "verhalten-abgeschnitten": { titel: "Bedienelement am Rand abgeschnitten", quelle: "WCAG 1.4.10" },
  "verhalten-schalter-versteckt": { titel: "Schalter nicht per Tastatur bedienbar", quelle: "WCAG 2.1.1" },
  "verhalten-gruppe-ohne-namen": { titel: "Auswahlgruppe ohne Gruppennamen", quelle: "WCAG 1.3.1" },
  "verhalten-anrede-gemischt": { titel: "Anrede wechselt zwischen „du“ und „Sie“", quelle: "Sprache" },
};

const PRUEFUNG_NAME = { tastatur: "Tastaturweg", namen: "Namen", verdeckt: "Verdeckung", "alles-loeschen": "Massenlöschung", "leer-absenden": "leere Eingabe", "nur-dialog": "Meldung per Dialog", "ungueltige-telefon": "Telefon-Prüfung", enter: "Enter", "ungueltige-mail": "E-Mail-Prüfung", "vergangenes-datum": "vergangenes Datum", "ungueltige-menge": "negative Menge", doppelklick: "Doppelklick", "erfolg-ungesehen": "Erfolgsmeldung", "filter-leer": "leerer Filter", "eingabe-verloren": "Eingabe beim Reiterwechsel", "vage-meldung": "Fehlertext", "technische-meldung": "Fehlercodes", "eingabe-bereiche": "Eingabebereiche", "erfolg-stumm": "Ansage der Bestätigung", "nur-farbe": "Fehleranzeige", "suche-leer": "Suche ohne Treffer", "liste-leer": "leere Liste", "einzel-loeschen": "Einzel-Löschen", "feld-typ": "Feldtyp", "schublade": "Seitenleiste" };

/** Abschnitt im Bericht: was ausprobiert wurde und was nicht (mit Grund). Gründe können Seitentext enthalten. */
export function bedientMd(liste = []) {
  if (!liste.length) return [];
  const name = (p) => PRUEFUNG_NAME[p] || p;
  const z = ["## Beim Bedienen geprüft", ""];
  for (const b of liste) {
    z.push(`- ${mdText(b.url)}: ${b.geprueft.map(name).join(", ") || "nichts prüfbar"}`);
    const offen = [...new Map(b.nichtGeprueft.map((n) => [`${n.pruefung}|${n.grund}`, n])).values()];
    if (offen.length) z.push(`  - Nicht geprüft: ${offen.map((n) => `${name(n.pruefung)} (${mdText(n.grund)})`).join("; ")}`);
  }
  z.push("");
  return z;
}

const SCHWERE_RANG = { hoch: 0, mittel: 1, niedrig: 2 };
const sauber = (t) => String(t ?? "").replace(/\s+/g, " ").trim();
const anzeige = (t) => sauber(t).slice(0, 60) || "(ohne Text)";
const MENGE = /^[+\-−＋]$/;

function befund(art, schwere, text, vorschlag, sicht, e = {}) {
  return {
    art, schwere, text, vorschlag, sicht,
    beispiele: e.selektor ? [`„${anzeige(e.text)}“ (${e.selektor})`] : [],
    selektoren: e.selektor ? [e.selektor] : [],
    boxen: e.box ? [e.box] : [],
  };
}

/** Gleiche Art zu einem Befund zusammenfassen: die Stellen stehen in den Beispielen, nicht in acht Befunden. */
function gesammelt(liste, bau) {
  if (!liste.length) return [];
  const namen = [...new Set(liste.map((e) => anzeige(e.text)))];
  const f = bau(liste[0], liste.length, namen.slice(0, 3).map((n) => `„${n}“`).join(", ") + (namen.length > 3 ? " …" : ""));
  f.selektoren = liste.map((x) => x.selektor).filter(Boolean).slice(0, 8);
  f.beispiele = liste.slice(0, 4).map((x) => `„${anzeige(x.text)}“ (${x.selektor})`);
  f.boxen = liste.map((x) => x.box).filter(Boolean).slice(0, 8);
  return [f];
}

/** Tastaturweg: anklickbar, aber nicht erreichbar. */
export function tastaturBefunde(liste = []) {
  return gesammelt(liste, (e, n, namen) => befund("verhalten-tastatur", "mittel",
    n === 1 ? `${namen} lässt sich anklicken, aber per Tastatur nicht erreichen` : `${n} anklickbare Stellen sind per Tastatur nicht erreichbar: ${namen}`,
    'Als <button> oder <a href> auszeichnen; sonst tabindex="0" setzen und Enter/Leertaste im Skript behandeln.',
    "Mit der Tastatur komme ich an diesen Punkt nicht heran.", e));
}

/** Namen: Schaltfläche ohne Buchstaben oder Ziffern; Mengen-Schaltflächen nur niedrig. */
export function namenBefunde(liste = []) {
  const menge = (e) => MENGE.test(sauber(e.text));
  return [
    ...gesammelt(liste.filter((e) => !menge(e)), (e, n, namen) => befund("verhalten-namenlos", "mittel",
      n === 1 ? `Schaltfläche ${namen} hat keinen beschreibenden Namen` : `${n} Schaltflächen ohne beschreibenden Namen: ${namen}`,
      'aria-label mit der Aufgabe ergänzen (z. B. aria-label="Eintrag löschen") und das Zeichen mit aria-hidden="true" ausblenden.',
      "Ein Vorleseprogramm kann nicht sagen, was dieser Knopf tut.", e)),
    ...gesammelt(liste.filter(menge), (e, n, namen) => befund("verhalten-namenlos", "niedrig",
      n === 1 ? `Mengen-Schaltfläche ${namen} hat keinen beschreibenden Namen` : `${n} Mengen-Schaltflächen ohne beschreibenden Namen: ${namen}`,
      'aria-label="Menge erhöhen" bzw. "Menge verringern" ergänzen.',
      "Ein Vorleseprogramm sagt nur „Plus“ oder „Minus“, nicht, wovon.", e)),
  ];
}

/** Aus dem Wortlaut geschlossen, nicht am Verhalten gemessen. */
const vermutet = (befunde) => befunde.map((f) => ({ ...f, heuristik: true }));

/** Sprache: „Aufgabe(n)“ statt ausgerechneter Mehrzahl. */
export function pluralBefunde(liste = []) {
  if (!liste.length) return [];
  return vermutet([befund("verhalten-platzhalter-plural", "niedrig",
    `Platzhalter-Mehrzahl statt richtiger Form: ${liste.slice(0, 3).map((t) => `„${anzeige(t)}“`).join(", ")}`,
    "Mit der Anzahl formulieren: „1 Aufgabe“ / „2 Aufgaben“ (z. B. Intl.PluralRules).",
    "Das klingt wie ein Formular vom Amt.")]);
}

/** Fehlercodes, undefined oder NaN statt einer verständlichen Angabe. */
export function technikBefunde(liste = []) {
  return vermutet(gesammelt(liste, (e, n, namen) => befund("verhalten-technische-meldung", "mittel",
    `Technisches statt verständlicher Angabe: ${namen}`,
    "Den Fehler abfangen und in Worten sagen, was falsch ist und was zu tun ist; leere oder ungültige Werte nicht anzeigen.",
    "Da steht etwas, das nur das Programm versteht.", e)));
}

/** Hinter einer Kante, die sich nicht wischen lässt. */
export function abschnittBefunde(liste = []) {
  return gesammelt(liste, (e, n, namen) => befund("verhalten-abgeschnitten", liste.some((x) => x.ganz) ? "hoch" : "mittel",
    n === 1 ? `${namen} ist am Rand ${e.ganz ? "nicht zu sehen" : "abgeschnitten"}` : `${n} Bedienelemente sind am Rand abgeschnitten: ${namen}`,
    "Die Leiste umbrechen (flex-wrap: wrap) oder wischbar machen (overflow-x: auto).",
    "Ein Teil der Knöpfe ist einfach weg.", e));
}

/** Kästchen mit display:none: nur mit Maus oder Finger bedienbar. */
export function schalterBefunde(liste = []) {
  return gesammelt(liste, (e, n, namen) => befund("verhalten-schalter-versteckt", "mittel",
    n === 1 ? `Schalter ${namen} lässt sich per Tastatur nicht bedienen` : `${n} Schalter lassen sich per Tastatur nicht bedienen: ${namen}`,
    "Das Kästchen nicht mit display:none verstecken, sondern nur unsichtbar machen (opacity: 0, Größe behalten) und den Fokus am Ersatz zeigen.",
    "Mit der Tastatur komme ich nicht an den Schalter.", e));
}

/** Radios ohne fieldset/legend oder benannte radiogroup. */
export function gruppenBefunde(liste = []) {
  return gesammelt(liste, (e, n, namen) => befund("verhalten-gruppe-ohne-namen", "niedrig",
    n === 1 ? `Auswahl ${namen} hat keinen Gruppennamen` : `${n} Auswahlgruppen haben keinen Gruppennamen: ${namen}`,
    'Die Optionen in <fieldset> mit <legend> setzen (oder role="radiogroup" mit aria-labelledby).',
    "Das Vorleseprogramm nennt nur die Antworten, nicht die Frage.", e));
}

const DU = /(?<![\p{L}])(?:[Dd]u|[Dd]ein(?:e|en|em|er|es)?|[Dd]ich|[Dd]ir)(?![\p{L}])/u;
// „Sie“ mitten im Satz, „Ihnen“, „Ihre…“ oder „Ihr Konto“: die höfliche Anrede („Ihr seid“ ist die vertraute Mehrzahl).
// Am Satzanfang kann „Sie“ auch „die Liste“ meinen: dort zählt es nur vor typischen Anrede-Verben.
const SIE = /[\p{Ll},] Sie(?![\p{L}])|(?<![\p{L}])(?:Ihnen|Ihre|Ihren|Ihrem|Ihrer|Ihres|Ihr(?=\s+\p{Lu}))(?![\p{L}])|(?:^|[.!?:]\s+)Sie (?:können|möchten|müssen|sollten|erhalten|haben (?:noch|keine|\d))/u;

/** „du“ und „Sie“ nebeneinander, in der Oberfläche oder in Meldungen. */
export function anredeBefunde(texte = []) {
  const du = texte.find((t) => DU.test(t)), sie = texte.find((t) => SIE.test(t));
  if (!du || !sie) return [];
  return vermutet([befund("verhalten-anrede-gemischt", "niedrig",
    `Anrede wechselt zwischen „du“ und „Sie“: „${anzeige(du.slice(0, 60))}“ und „${anzeige(sie.slice(0, 60))}“`,
    "Eine Anrede wählen und überall verwenden.",
    "Werde ich nun geduzt oder gesiezt?")]);
}

/** Verdeckung: Bedienelemente (hoch) und Text (mittel) unter einer fixen oder klebenden Leiste. */
export function verdeckungBefunde(liste = []) {
  const bedienbar = (e) => /^(button|input|select|textarea|a)$/.test(e.tag || "");
  const bau = (schwere) => (e, n, namen) => {
    const leiste = e.vonText ? `der fixen Leiste „${anzeige(e.vonText)}“` : "einer fixen Leiste";
    return befund("verhalten-verdeckt", schwere,
      n === 1 ? `${namen} liegt unter ${leiste}, auch ganz nach unten gescrollt` : `${n} Stellen liegen unter ${leiste}, auch ganz nach unten gescrollt: ${namen}`,
      "Am Seitenende Platz für die Leiste lassen: padding-bottom des Hauptbereichs gleich der Leistenhöhe, oder scroll-padding-bottom setzen.",
      "Ganz unten verdeckt die Leiste den letzten Knopf.", e);
  };
  return [...gesammelt(liste.filter(bedienbar), bau("hoch")), ...gesammelt(liste.filter((e) => !bedienbar(e)), bau("mittel"))];
}

const PROBE_BEFUND = {
  "alles-loeschen": (p) => ["verhalten-alles-loeschen", "hoch",
    `„${anzeige(p.text)}“ löscht ohne Rückfrage`,
    "Vor dem Löschen einen Bestätigungsdialog zeigen (dialog oder confirm), Abbrechen als Standard, erst danach löschen.",
    "Ein Klick hat alles weg, und das Programm fragt nicht nach."],
  // Ein leerer Eintrag ist ein echter Fehler; still ignorieren ist bei einem Feld nur Feinschliff.
  "leer-absenden": (p) => ["verhalten-leer-absenden", p.beleg?.leerEintrag ? "hoch" : p.beleg?.felder === 1 ? "niedrig" : "mittel",
    p.beleg?.leerEintrag ? `„${anzeige(p.text)}“ legt bei leerer Eingabe einen leeren Eintrag an` : `„${anzeige(p.text)}“ ignoriert eine leere Eingabe ohne Meldung`,
    'Leere Pflichtfelder mit einer Textmeldung neben dem Feld ablehnen (role="alert"), oder die Schaltfläche bis zur Eingabe sperren.',
    p.beleg?.leerEintrag ? "Plötzlich steht ein leerer Eintrag in der Liste." : "Wenn ich nichts eintrage und speichere, passiert scheinbar nichts."],
  "nur-dialog": (p) => ["verhalten-nur-dialog", "mittel",
    `Fehlende Angaben meldet nur ein Browser-Dialog („${anzeige(p.text)}“); am Feld ist nichts markiert`,
    "Am Feld selbst sagen, was fehlt (aria-invalid, Text darunter, Fokus auf das erste leere Feld); alert() weglassen.",
    "Nach dem Wegklicken weiß ich nicht, welches Feld gemeint war."],
  "enter": (p) => ["verhalten-enter", "mittel",
    `Enter im Feld${p.beleg?.feld ? ` „${anzeige(p.beleg.feld)}“` : ""} sendet nicht ab, „${anzeige(p.beleg?.knopf || p.text)}“ schon`,
    'Das Feld in ein <form> mit einer type="submit"-Schaltfläche setzen oder Enter im Skript auswerten.',
    "Ich tippe und drücke Enter, und nichts passiert."],
  "ungueltige-mail": (p) => ["verhalten-ungueltige-mail", "hoch",
    `„${anzeige(p.text)}“ nimmt eine ungültige E-Mail-Adresse an`,
    p.beleg?.typ !== "email" ? 'type="email" verwenden, novalidate weglassen und die Prüfung im Skript mit einer Textmeldung wiederholen.'
      : p.beleg.formular && p.beleg.novalidate ? "novalidate schaltet die Prüfung ab: im Skript mit input.checkValidity() prüfen und eine Textmeldung am Feld zeigen."
        : 'type="email" prüft nur beim Absenden eines <form>: im Skript vor dem Speichern prüfen (input.checkValidity()) und eine Textmeldung am Feld zeigen.',
    "Ich kann eine kaputte E-Mail-Adresse abschicken, ohne dass es meckert."],
  "vergangenes-datum": (p) => ["verhalten-vergangenes-datum", "hoch",
    `„${anzeige(p.text)}“ nimmt ein Datum in der Vergangenheit an`,
    'min="<heutiges Datum>" am Datumsfeld setzen und vergangene Termine im Skript abweisen.',
    "Ich kann einen Termin in der Vergangenheit buchen."],
  "ungueltige-menge": (p) => p.beleg?.still ? ["verhalten-ungueltige-menge", "mittel",
    `„${anzeige(p.text)}“ verwirft eine ungültige Menge ohne Meldung`,
    'min="1" am Feld setzen und bei ungültiger Menge eine Textmeldung zeigen.',
    "Ich drücke, nichts passiert, und niemand sagt warum."] : ["verhalten-ungueltige-menge", "hoch",
    `„${anzeige(p.text)}“ nimmt eine negative Menge an`,
    'min="1" am Feld setzen und den Wert im Skript prüfen, mit Textmeldung am Feld.',
    "Ich kann minus zwei Stück bestellen."],
  "doppelklick": (p) => ["verhalten-doppelklick", "hoch",
    p.beleg?.nummer ? `„${anzeige(p.text)}“ läuft bei Doppeltipp zweimal: danach steht „${anzeige(p.beleg.nummer)}“ da`
      : p.beleg?.anfragen >= 2 ? `„${anzeige(p.text)}“ sendet bei Doppelklick zweimal` : `„${anzeige(p.text)}“ legt bei Doppelklick zwei Einträge an`,
    "Schaltfläche beim Speichern sperren (disabled) und Mehrfachabsendungen abfangen.",
    "Ein Doppelklick auf den Knopf legt den Eintrag zweimal an."],
  "erfolg-ungesehen": (p) => p.beleg?.meldung === null ? ["verhalten-erfolg-fehlt", "mittel",
    `Nach „${anzeige(p.text)}“ ändert sich nichts Sichtbares`,
    'Kurz bestätigen, z. B. „Gespeichert“ neben der Schaltfläche (role="status").',
    "Ich weiß nicht, ob das Speichern geklappt hat."] : ["verhalten-erfolg-ungesehen", "mittel",
    `Erfolgsmeldung „${anzeige(p.text)}“ erscheint außerhalb des Bildschirms`,
    'Meldung in einen Bereich mit aria-live="polite" neben der Schaltfläche setzen oder den Fokus auf die Meldung legen.',
    "Nach dem Speichern sehe ich keine Bestätigung, weil sie außerhalb meines Blickfelds liegt."],
  "erfolg-stumm": (p) => ["verhalten-erfolg-stumm", "niedrig",
    `Bestätigung „${anzeige(p.text)}“ wird Vorlesesoftware nicht angesagt`,
    'Die Meldung in einen Bereich mit role="status" setzen, der schon beim Laden da ist.',
    "Mit dem Screenreader merke ich nicht, ob es geklappt hat."],
  "nur-farbe": (p) => ["verhalten-nur-farbe", "mittel",
    `Leeres Feld „${anzeige(p.text)}“: Der Fehler wird nur durch Farbe angezeigt`,
    "Am Feld in Worten sagen, was fehlt, mit aria-invalid und aria-describedby.",
    "Ich sehe einen roten Rand, weiß aber nicht, was fehlt."],
  "suche-leer": () => ["verhalten-suche-leer", "mittel",
    "Suche ohne Treffer zeigt eine leere Fläche ohne Hinweis",
    'Einen Leerzustand zeigen, z. B. „Nichts gefunden“ mit Knopf zum Zurücksetzen.',
    "Ich weiß nicht, ob die Suche kaputt ist oder nichts passt."],
  "liste-leer": (p) => ["verhalten-liste-leer", "niedrig",
    p.beleg?.warenkorb ? "Der leere Warenkorb zeigt keinen Hinweis" : `Nach „${anzeige(p.text)}“ bleibt die Liste ohne Hinweis leer`,
    "Einen Leerzustand mit dem nächsten Schritt zeigen, z. B. „Noch keine Einträge.“",
    "Leere Fläche: Ist noch etwas da?"],
  "einzel-loeschen": (p) => ["verhalten-einzel-loeschen", "mittel",
    `„${anzeige(p.text)}“ löscht einen Eintrag sofort, ohne Rückfrage oder Rückgängig`,
    "Nach dem Löschen „Rückgängig“ anbieten (Snackbar) oder vorher nachfragen.",
    "Ein falscher Tipp, und der Eintrag ist weg."],
  "feld-typ": (p) => ["feld-tastatur", "mittel",
    `„${anzeige(p.text)}“ öffnet die Buchstabentastatur`,
    'type="email" setzen.',
    "Ich muss erst die Tastatur umschalten, bevor ich meine E-Mail tippen kann."],
  "filter-leer": (p) => ["verhalten-filter-leer", "mittel",
    `Filter „${anzeige(p.text)}“ zeigt eine leere Liste ohne Hinweis`,
    'Leerzustand anzeigen, z. B. „Keine Einträge für diesen Filter.“',
    "Wenn ich filtere und nichts übrig bleibt, sehe ich eine leere Fläche ohne Erklärung."],
  "technische-meldung": (p) => ["verhalten-technische-meldung", "mittel",
    `Technisches statt verständlicher Angabe: „${anzeige(p.text)}“`,
    "Den Fehler abfangen und in Worten sagen, was falsch ist und was zu tun ist.",
    "Da steht etwas, das nur das Programm versteht."],
  "vage-meldung": (p) => ["verhalten-vage-meldung", "mittel",
    `Fehlermeldung „${anzeige(p.text)}“ sagt nicht, was falsch ist`,
    "Feld und Abhilfe nennen, z. B. „Bitte eine E-Mail-Adresse mit @ eingeben.“",
    "Ich sehe, dass etwas nicht stimmt, aber nicht was."],
  "eingabe-verloren": (p) => ["verhalten-eingabe-verloren", "hoch",
    `Eingabe im Feld „${anzeige(p.text)}“ geht beim Reiterwechsel verloren`,
    "Reiter-Panels mit hidden ausblenden statt zu entfernen, oder den Entwurf im Zustand sichern.",
    "Ich tippe etwas, wechsle den Reiter und finde meine Eingabe danach nicht mehr."],
};

/**
 * Bewertet Lesen und Proben.
 * @param {{ lesen?: object, proben?: object }} ergebnis  Ausgabe von verhaltenLesen() und verhaltenProben()
 * @returns {{ befunde: object[], geprueft: string[], nichtGeprueft: { pruefung: string, grund: string }[] }}
 */
export function probenFuerGeraet(proben = {}, gleich = true) {
  if (gleich) return proben;
  // Am anderen Gerät stimmen die Stellen nicht: keine Markierungen.
  const ohneStelle = (x) => (x && typeof x === "object" ? { ...x, box: null } : x);
  const dahinter = proben.dahinter && Object.fromEntries(Object.entries(proben.dahinter).filter(([k]) => k !== "abgeschnitten").map(([k, v]) => [k, v.map(ohneStelle)]));
  return { ...proben, dahinter, proben: (proben.proben ?? []).filter((p) => p.pruefung !== "erfolg-ungesehen").map(ohneStelle) };
}

export function verhaltenBefunde({ lesen: oben = {}, proben = {} } = {}) {
  // Was erst hinter Reitern gelesen wurde, zählt wie die Startansicht; dasselbe Element nur einmal.
  const lesen = { ...oben };
  for (const [k, liste] of Object.entries(proben.dahinter ?? {})) {
    const alle = [...(oben[k] ?? []), ...liste];
    // Dasselbe Element zählt mit dem ersten Eintrag. Nur hinter Reitern Gelesenes hat auf dem Startbild keine Stelle.
    const eindeutig = new Map(), vorn = oben[k]?.length ?? 0;
    alle.forEach((x, i) => { const id = typeof x === "string" ? x : `${x.pfad ?? x.selektor}|${x.text}`; if (!eindeutig.has(id)) eindeutig.set(id, i < vorn || typeof x !== "object" ? x : { ...x, box: null }); });
    lesen[k] = [...eindeutig.values()];
  }
  const meldungen = (proben.proben ?? []).map((p) => p.beleg?.meldung).filter((m) => typeof m === "string");
  const befunde = [...tastaturBefunde(lesen.tastatur), ...namenBefunde(lesen.namenlos), ...verdeckungBefunde(lesen.verdeckt), ...pluralBefunde(lesen.plural), ...technikBefunde(lesen.technik), ...abschnittBefunde(lesen.abgeschnitten), ...schalterBefunde(lesen.schalter), ...gruppenBefunde(lesen.gruppen), ...anredeBefunde([...(lesen.oberflaeche ?? []), ...(proben.texte ?? []), ...meldungen])];
  const geprueft = new Set(lesen.geprueft ?? []);
  const nichtGeprueft = [...(lesen.nichtMoeglich ?? [])];
  for (const p of proben.proben ?? []) {
    if (p.status === "entfaellt") continue;
    if (p.status === "ok" || p.status === "befund") geprueft.add(p.pruefung);
    if (p.status === "befund") {
      const f = PROBE_BEFUND[p.pruefung];
      if (f) { const [art, schwere, text, vorschlag, sicht] = f(p); befunde.push(befund(art, schwere, text, vorschlag, sicht, p)); }
    } else if (p.status === "nicht-moeglich") nichtGeprueft.push({ pruefung: p.pruefung, grund: p.grund || "nicht möglich" });
  }
  nichtGeprueft.push(...(proben.nichtMoeglich ?? []));
  if (proben.grund) nichtGeprueft.push({ pruefung: "Bedienung", grund: proben.grund });
  // Zwei Proben können dieselbe Meldung liefern: einmal reicht.
  const einmal = [...new Map(befunde.map((b) => [`${b.art}|${b.text}`, b])).values()];
  einmal.sort((a, b) => SCHWERE_RANG[a.schwere] - SCHWERE_RANG[b.schwere] || a.art.localeCompare(b.art));
  return { befunde: einmal, geprueft: [...geprueft], nichtGeprueft };
}
