// LeifUI Atelier – Aufträge an die KI: Schemas und Texte. Reine Logik, kein Netz, keine Dateien.
import { BIBLIOTHEKEN } from "./atelier-react.mjs";
import { FARB_NAMEN, SCHRIFTEN, kurz, offeneKommentare } from "./atelier-regeln.mjs";
import { ARTEN } from "./bildweg-regeln.mjs";

const objekt = (properties) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });
const liste = (items) => ({ type: "array", items });
const T = { type: "string" }, Z = { type: "number" };
const SCHRIFT = { type: "string", enum: Object.keys(SCHRIFTEN) };
const REGELN = liste(objekt({ selektor: T, eigenschaft: T, wert: T }));

const STIL = { titel: T, idee: T, farben: objekt(Object.fromEntries(FARB_NAMEN.map((n) => [n, T]))), schriftTitel: SCHRIFT, schriftText: SCHRIFT, aufbau: T, form: T, dichte: T, bildsprache: T, stimme: T, besonderes: T, verzicht: T, bildauftrag: T };

export const SCHEMA = {
  seiten: objekt({ titel: T, seiten: liste(objekt({ titel: T, zweck: T })) }),
  richtungen: objekt({ richtungen: liste(objekt(STIL)) }),
  bildentwuerfe: objekt({ entwuerfe: liste(objekt({ titel: T, idee: T, prompt: T })) }),
  bildplan: objekt({ ...STIL, regionen: liste(objekt({ kennung: T, art: { type: "string", enum: [...ARTEN] }, x: Z, y: Z, breite: Z, hoehe: Z, was: T, frei: { type: "boolean" } })) }),
  entwurf: objekt({ titel: T, idee: T, css: T, navigation: T, html: T }),
  seite: objekt({ html: T, css: T }),
  bereich: objekt({ vorschlaege: liste(objekt({ titel: T, idee: T, html: T, css: T })) }),
  kritik: objekt({ kriterien: liste(objekt({ id: T, note: { type: "number" }, grund: T })), staerke: T, befunde: liste(objekt({ seite: T, bereich: T, problem: T, vorschlag: T })) }),
  ueberarbeiten: objekt({ satz: T, css: T, bereiche: liste(objekt({ seite: T, bereich: T, html: T })) }),
  reactEntwurf: objekt({ titel: T, idee: T, css: T, code: T }),
  reactUeberarbeiten: objekt({ satz: T, css: T, code: T }),
  appStile: objekt({ designs: liste(objekt({ titel: T, idee: T, regeln: REGELN })) }),
  appUeberarbeiten: objekt({ satz: T, regeln: REGELN }),
};

const HANDWERK = `Du bist ein erfahrener Produktdesigner mit eigener Handschrift. Du antwortest nur im JSON-Schema, ohne Rückfragen.

Handwerk:
- Die Idee kommt aus dem Thema (Gegenstände, Rituale, Zahlen, Orte), nicht aus Modetrends. Probe: Könnte eine App zu einem ganz anderen Thema genauso aussehen? Dann ist es noch keine Idee.
- Eine Sache pro Bildschirm ist klar die wichtigste und deutlich größer. Wenige Schriftgrößen mit großen Sprüngen.
- Echte, glaubwürdige Inhalte: Namen, Zeiten und Mengen, die zusammenpassen; Summen stimmen. Keine Platzhalter, kein Lorem ipsum.
- Deutsch mit Anrede „du“. Knöpfe nennen, was passiert.
- Nicht verwenden: Farbverläufe als Schmuck, Glaseffekte, Leuchten, violett-blaue Standardpaletten, Creme mit Terrakotta, Emojis, Symbole in farbigen Kreisen, Reihen gleicher Karten, Karten in Karten, kleine gesperrte Großbuchstaben über Titeln, farbige Balken links an Karten, erfundene Prozentzahlen.
- Text mindestens 14 px, Lesetext 16 px, Kontrast mindestens 4,5:1. Alles Bedienbare mindestens 44×44 px mit 8 px Abstand. Nichts läuft seitlich über, auch nicht bei 360 px Breite.
- Fenster- und Bereichsgrößen: Mobil (< 600 px) 1 Spalte, 16 px Rand, Navigation unten oder als Blatt; Tablet (600–1023 px) schmale Leiste 64–88 px, 24 px Rand; PC (≥ 1024 px) Seitenleiste 240–280 px (höchstens 28 % der Breite), Modals 400–640 px (höchstens 800 px), Fließtext auf 45–75 Zeichen (max-width: 65ch) und Hauptinhalt auf höchstens 720–840 px (Container 1200–1280 px) begrenzen.
- Abstand & Nähe (Proximity): 4-/8-px-Raster; Innenabstand einer Karte oder Gruppe immer kleiner als der Außenabstand zur nächsten Gruppe.
- Weißraum: Mobil 30–45 % freie Fläche (Fokus-Ansichten bis 55 %), am PC 35–55 %; Struktur über Weißraum und Tonstufen statt Rahmen.
- Hintergrund-Komplexität: Hintergrund bleibt ruhige Schicht (kein reines #000/#fff, keine Musterunruhe hinter Text; über Bildern oder Verläufen immer deckende Fläche oder Abdunklung mit Kontrast ≥ 4,5:1; keine endlosen Deko-Animationen; kein transition: all).`;

const TECHNIK = `Technik:
- Nur HTML und CSS: kein Skript, kein <style>, kein <form>, keine fremden Adressen.
- Farben und Schriften nur über die vorhandenen Variablen: var(--grund), var(--flaeche), var(--tinte), var(--gedimmt), var(--akzent), var(--akzent-tinte), var(--titel), var(--text). Weitere Töne mit color-mix() daraus.
- Semantisches HTML, eine h1 je Seite, Knöpfe als <button type="button">, Felder mit Beschriftung. Symbole als schlichtes Inline-SVG mit currentColor, nur wo sie helfen.
- Jeder Abschnitt der Seite ist genau ein Element mit data-bereich="kennung" (a–z, 0–9, Bindestrich), 3 bis 6 je Seite, nicht verschachtelt, z. B. kopf, heute, liste, eingabe.
- Klickbar wird alles über Angaben: data-geh="seiten-id" wechselt die Seite. data-schalter="#id" blendet ein Element mit dem Attribut hidden ein und aus (Blatt, Menü, Dialog; das Schließen braucht darin einen eigenen Knopf mit demselben data-schalter). data-wahl="gruppe" wählt eines aus einer Gruppe und setzt aria-pressed. data-haken hakt ab und setzt aria-checked. data-anlegen="#liste" hängt den Text des Feldes im selben Bereich als neuen Eintrag an die Liste; der erste Eintrag wird kopiert, der Text kommt in [data-text].
- Zustände [aria-pressed="true"], [aria-checked="true"] und [aria-current="page"] sichtbar gestalten. Elemente mit hidden bleiben unsichtbar (kein display dafür setzen).
- Jeder sichtbare Knopf tut etwas davon. Keine toten Knöpfe.
- Bilder nur, wo sie tragen: <img src="bild:kennung" alt="…" data-auftrag="genaue Bildbeschreibung">, Größe per CSS festlegen.`;

const technikReact = (ids) => `Technik (echtes React, wird mit esbuild gebaut):
- code: genau ein JSX-Modul mit \`export default function App()\`. Importieren darfst du nur "react"${ids.length ? " und die unten genannten Bibliotheken" : ""}. Keine anderen Pakete, keine Dateien, kein dynamisches import().
${ids.length ? `- Bibliotheken, vom Menschen ausgewählt. Nutze sie dort, wo sie wirklich helfen:\n${ids.map((i) => `  - ${BIBLIOTHEKEN[i].titel}: ${BIBLIOTHEKEN[i].zweck}. ${BIBLIOTHEKEN[i].hinweis}`).join("\n")}` : ""}
- Alle Seiten werden immer gerendert, jede als <div data-bildschirm="seiten-id">. Nie selbst ausblenden, nie \`hidden\` darauf setzen, nie bedingt rendern: Den Wechsel übernimmt die Simulation.
- Eine gemeinsame Navigation außerhalb dieser Seiten in einem Element mit data-bereich="navigation", je Seite ein <button type="button" data-geh="seiten-id">. Der aktive Eintrag bekommt aria-current="page".
- Jeder Abschnitt einer Seite hat data-bereich="kennung" (a–z, 0–9, Bindestrich), 3 bis 6 je Seite.
- Alles Bedienbare funktioniert mit React-Zustand. Kein Netz, kein localStorage, kein sessionStorage, keine Cookies, keine Adressen, keine Bilddateien (Symbole als Inline-SVG mit currentColor).
- css: das gesamte Stylesheet. Die Bibliotheken bringen keines mit, auch Dialoge, Schubladen und Listen brauchst du selbst. Farben und Schriften nur über var(--grund), var(--flaeche), var(--tinte), var(--gedimmt), var(--akzent), var(--akzent-tinte), var(--titel), var(--text).`;

const BILDREGIE = `Du bist Artdirector. Der Mensch gibt deinen Auftrag an einen Bildgenerator seiner Wahl, der den fertigen Bildschirm einer App malt. Eines der Bilder wählt er aus, danach wird genau dieses Bild in HTML und CSS gebaut. Du antwortest nur im JSON-Schema, ohne Rückfragen.

Jeder Bildauftrag (prompt) ist Englisch, ein Fließtext von 150 bis 300 Wörtern, in dieser Reihenfolge:
1. Was zu sehen ist: ein einzelner fertiger Bildschirm dieser App, frontal, randlos bis an die Bildkante. Kein Gerät, keine Hand, kein Tisch, kein Hintergrund darum, keine zweite Ansicht.
2. Für wen er ist und was man dort gerade tut, mit echten Inhalten. Jeden sichtbaren Text wörtlich auf Deutsch in Anführungszeichen angeben. Insgesamt höchstens 25 Wörter sichtbarer Text, je Stelle höchstens vier: Bildgeneratoren verschreiben sich bei langen Texten.
3. Was als Erstes ins Auge fällt und wie viel vom Bildschirm es einnimmt.
4. Die übrigen Teile von oben nach unten, mit Lage und Größe zueinander. Dann die Navigation.
5. Zum Schluss das Aussehen in zwei bis vier Sätzen: Grund und Hauptfarben (mit #rrggbb), Charakter der Schriften, ein Merkmal, das nur diese App hat.

Nur zeigen, was sich als App bedienen lässt: große Tippflächen, klare Knöpfe, lesbare Schrift, ein Bildschirm voll Inhalt. Die Idee kommt aus dem Thema, nicht aus Modetrends.
Nicht verwenden: Farbverläufe als Schmuck, Glaseffekte, Leuchten, Violett-Blau, Creme mit Terrakotta, Emojis, Symbole in farbigen Kreisen, Reihen gleicher Karten, Karten in Karten, Marken, Logos, Namen von Künstlern oder lebenden Personen, erkennbare echte Menschen.`;

const APP = "Du gestaltest eine bestehende App nur über CSS-Regeln um. Ihr HTML und ihre Funktionen bleiben. Nutze zuerst ihre CSS-Variablen (selektor „:root“ oder der Selektor, der sie setzt), dann Selektoren aus der Liste. Keine Adressen, kein @import.";

const zusammen = (...t) => t.filter(Boolean).join("\n\n");
const aufzaehlen = (l) => l.map((x) => `- ${x}`).join("\n");

const projektText = (p) => [
  `Auftrag: ${p.auftrag}`,
  p.stil && `Stilwunsch: ${p.stil}`,
  `Gerät: ${p.geraet === "desktop" ? "PC, 1280×800; muss auch bei 390 px funktionieren" : "Handy, 390×844, einhändig; bei PC-Breite darf der Inhalt breiter werden"}`,
  p.seiten.length && `Seiten der App: ${p.seiten.map((s) => `${s.id} (${s.titel}${s.zweck ? `: ${s.zweck}` : ""})`).join("; ")}`,
  `Kriterien, an denen das Ergebnis gemessen wird:\n${aufzaehlen(p.kriterien.map((k) => `${k.frage}${k.gewicht !== 1 ? ` (Gewicht ${k.gewicht})` : ""}`))}`,
].filter(Boolean).join("\n");

/** Vorlieben aus dem, was der Mensch gemerkt, gewählt und verworfen hat. */
export function geschmackText(p) {
  const n = (f) => p.knoten.filter(f).slice(-5).map((k) => `„${k.titel}“ (${kurz(k.idee, 100)})`).join("; ");
  const gut = n((k) => !k.verworfen && (k.gemerkt || k.id === p.gewaehlt)), weg = n((k) => k.verworfen);
  return [gut && `Gefiel bisher: ${gut}.`, weg && `Verworfen, diese Richtung meiden: ${weg}.`].filter(Boolean).join("\n");
}

const dnaText = (k) => (k.dna ? [
  `Design „${k.titel}“: ${k.idee}`,
  ...[["Aufbau", "aufbau"], ["Form", "form"], ["Dichte", "dichte"], ["Bildsprache", "bildsprache"], ["Stimme", "stimme"], ["Besonderes Element", "besonderes"], ["Verzicht", "verzicht"]].filter(([, f]) => k.dna[f]).map(([t, f]) => `${t}: ${k.dna[f]}`),
  `Farben: ${FARB_NAMEN.map((n) => `${n} ${k.dna.farben[n]}`).join(", ")}`,
  `Schriften: Titel ${k.dna.schriftTitel}, Text ${k.dna.schriftText}`,
].join("\n") : `Design „${k.titel}“: ${k.idee}`);

const ort = (c) => [c.seite, c.bereich || c.selektor].filter(Boolean).join(" / ") || "allgemein";
const kommentarText = (l) => (l.length ? `Offene Kommentare des Auftraggebers (gehen vor allem anderen):\n${aufzaehlen(l.map((c) => `${ort(c)}: ${c.text || "(siehe Bild)"}`))}` : "");
const bildText = (n) => (n > 0 ? `${n} Bild(er) des Auftraggebers hängen an. Nimm daraus, was sie zeigen (Aufbau, Stimmung, Detail); kopiere keine Marken.` : "");
const wunschText = (w) => (w ? `Wunsch: ${kurz(w, 1000)}` : "");
const START_TEILE = `- css: das gesamte Stylesheet, aufgebaut als kleines System, das die übrigen Seiten mitbenutzen (Hintergrund von body, Titel, Knöpfe, Listen, Felder). Keine Farben oder Schriften fest eintragen. Eine feste Navigation darf keinen Inhalt verdecken.
- navigation: HTML der gemeinsamen Navigation als ein Element mit data-bereich="navigation", je Seite ein Knopf mit data-geh, beschriftet mit dem Seitentitel. Lange Wörter dürfen nicht umbrechen. Der aktive Eintrag bekommt automatisch aria-current="page".
- html: Inhalt der Startseite ohne Navigation.`;
const ART_NAME = { text: "Text", bedienung: "Bedienung", flaeche: "Fläche", zeichnung: "Zeichnung, als SVG oder CSS bauen", bild: "Bilddatei" };
const regionenText = (l) => (l.length ? `Ausgemessene Teile (Lage in Prozent des Bildes: links, oben, Breite × Höhe):\n${aufzaehlen(l.map((r) => `${r.kennung} (${ART_NAME[r.art]}; ${r.x}, ${r.y}, ${r.breite} × ${r.hoehe}): ${r.was}`))}` : "");
const quellText = (q) => [`CSS des Designs:\n${q.css}`, `Navigation:\n${q.navigation}`];

export const auftrag = {
  seiten: (p) => ({
    schema: SCHEMA.seiten, system: "Du planst eine App. Antworte nur im JSON-Schema, auf Deutsch.",
    text: `Auftrag: ${p.auftrag}\n\nNenne einen kurzen App-Titel (höchstens 4 Wörter) und die 4 bis 5 Seiten, die diese App wirklich braucht, die Startseite zuerst. Je Seite ein kurzer Titel (1 Wort, wie er in der Navigation steht) und ein Satz, was man dort tut.`,
  }),

  richtungen: (p, karten, { wunsch = "", bilder = 0, ohneSchriften = [] } = {}) => {
    const da = p.knoten.filter((k) => k.stufe === "stil" && k.dna);
    return {
      schema: ohneSchriften.length ? JSON.parse(JSON.stringify(SCHEMA.richtungen), (_, w) => (Array.isArray(w) && w.includes(SCHRIFT.enum[0]) ? w.filter((s) => !ohneSchriften.includes(s)) : w)) : SCHEMA.richtungen, system: HANDWERK,
      text: zusammen(projektText(p), geschmackText(p), wunschText(wunsch), bildText(bilder),
        `Entwirf genau ${karten.length} Stilrichtungen, die ein Laie auf einen Blick unterscheiden kann. Jede bekommt eine Karte, die du einhältst, außer sie widerspricht dem Auftrag oder dem Stilwunsch:\n${karten.map((k, i) => `Karte ${i + 1}: Aufbau: ${k.aufbau}. Schrift: ${k.schrift}. Farbe: ${k.farbe}. Form: ${k.form}. Dichte: ${k.dichte}.`).join("\n")}`,
        da.length && `Schon vorhanden, nicht wiederholen: ${da.map((k) => `${k.titel} (${k.dna.farben.grund}, ${k.dna.farben.akzent})`).join("; ")}`,
        "Je Richtung: titel (2–3 Wörter, konkret), idee (ein Satz: welches Ding aus dem Thema wird zu welchem Gestaltungsmittel), farben als #rrggbb (gedimmt muss auf grund lesbar sein, akzentTinte auf akzent), Schriften aus der Liste, aufbau, form, dichte, bildsprache, stimme, besonderes (ein Element, das nur diese App hat), verzicht (was bewusst fehlt), bildauftrag (englische Beschreibung eines Stimmungsbildes ohne Text und ohne Bildschirme)."),
    };
  },

  /** Vergleichspunkt für das Verfahren: die Lösung, die jeder erwartet. */
  kontrolle: (p) => ({
    schema: SCHEMA.richtungen, system: HANDWERK,
    text: zusammen(projektText(p), "Entwirf genau eine Richtung: die übliche, erwartbare Gestaltung, die Menschen von bekannten Apps dieser Art kennen. Sorgfältig und gut benutzbar, aber ohne eigene Idee; die Regel zur Idee aus dem Thema gilt hier nicht. Sie dient als Vergleichspunkt für eigenständige Entwürfe.",
      "titel (2–3 Wörter), idee (ein Satz: woran sie sich anlehnt), farben als #rrggbb (gedimmt muss auf grund lesbar sein, akzentTinte auf akzent), Schriften aus der Liste, aufbau, form, dichte, bildsprache, stimme; besonderes und verzicht bleiben leer; bildauftrag (englische Beschreibung eines Stimmungsbildes ohne Text und ohne Bildschirme)."),
  }),

  entwurf: (p, k, { wunsch = "", bilder = 0 } = {}) => ({
    schema: SCHEMA.entwurf, system: `${HANDWERK}\n\n${TECHNIK}`,
    text: zusammen(projektText(p), dnaText(k), wunschText(wunsch), bildText(bilder),
      `Baue die Startseite „${p.seiten[0].titel}“ (id ${p.seiten[0].id}) vollständig.
${START_TEILE}
- titel und idee: wie vorgegeben, gern geschärft.`),
  }),

  reactEntwurf: (p, k, { wunsch = "", bilder = 0 } = {}) => ({
    schema: SCHEMA.reactEntwurf, system: `${HANDWERK}\n\n${technikReact(k.react.bibliotheken)}`,
    text: zusammen(projektText(p), dnaText(k), wunschText(wunsch), bildText(bilder), `Baue die ganze App mit allen Seiten, Startseite „${p.seiten[0].id}“ zuerst.\ntitel und idee: wie vorgegeben, gern geschärft.`),
  }),

  reactVariante: (p, k, achse, quelle, { wunsch = "", kommentare = [], bilder = 0 } = {}) => ({
    schema: SCHEMA.reactEntwurf, system: `${HANDWERK}\n\n${technikReact(k.react.bibliotheken)}`,
    text: zusammen(projektText(p), dnaText(k), geschmackText(p), kommentarText(kommentare), bildText(bilder), `CSS des Designs:\n${quelle.css}`, `Code des Designs:\n${quelle.code}`,
      `Baue eine Variante im selben Stil. Nur diese Achse ändert sich, dafür deutlich sichtbar: ${achse.titel}. ${achse.auftrag}`, wunschText(wunsch),
      "Gib css und code vollständig zurück. titel: 2–3 Wörter, die den Unterschied nennen. idee: ein Satz, was anders ist und wem das hilft."),
  }),

  reactUeberarbeiten: (p, k, quelle, { kritik, messung = [], kommentare = [], bilder = 0, abgelehnt = [] }) => ({
    schema: SCHEMA.reactUeberarbeiten, system: `${HANDWERK}\n\n${technikReact(k.react.bibliotheken)}`,
    text: zusammen(projektText(p), dnaText(k), ...befundText({ kritik, messung, kommentare, bilder, abgelehnt }), `CSS des Designs:\n${quelle.css}`, `Code des Designs:\n${quelle.code}`,
      "Überarbeite gezielt, was genannt ist; alles andere bleibt. Gib css und code vollständig zurück. satz: ein bis zwei kurze Sätze (höchstens 200 Zeichen), was sich für den Nutzer ändert."),
  }),

  // ---- Bildweg: erst das Bild, dann der Code (Ablauf in bildweg-ablauf.mjs)
  bildentwuerfe: (p, karten, { wunsch = "", bilder = 0 } = {}) => {
    const da = p.bildentwuerfe || [];
    return {
      schema: SCHEMA.bildentwuerfe, system: BILDREGIE,
      text: zusammen(projektText(p), geschmackText(p), wunschText(wunsch), bildText(bilder),
        `Schreibe genau ${karten.length} Bildaufträge für die Startseite „${p.seiten[0].titel}“${p.seiten[0].zweck ? ` (${p.seiten[0].zweck})` : ""}, ${p.geraet === "desktop" ? "Querformat 16:9, Fenster am PC" : "Hochformat 9:16, Handy"}. Ein Laie muss sie auf einen Blick unterscheiden können: am Aufbau und daran, was groß ist, nicht nur an der Farbe. Jeder bekommt eine Karte, die du einhältst, außer sie widerspricht dem Auftrag oder dem Stilwunsch:\n${karten.map((k, i) => `Karte ${i + 1}: Aufbau: ${k.aufbau}. Schrift: ${k.schrift}. Farbe: ${k.farbe}. Form: ${k.form}. Dichte: ${k.dichte}.`).join("\n")}`,
        da.length && `Schon entworfen, nicht wiederholen: ${da.map((e) => `${e.titel}${e.idee ? ` (${kurz(e.idee, 80)})` : ""}`).join("; ")}`,
        "titel: 2–3 Wörter auf Deutsch, konkret. idee: ein deutscher Satz, welches Ding aus dem Thema zu welchem Gestaltungsmittel wird. prompt: der englische Bildauftrag."),
    };
  },

  bildplan: (p, e, palette) => ({
    schema: SCHEMA.bildplan, system: HANDWERK,
    text: zusammen(projektText(p), `Das Bild zeigt den Bildschirm, den der Auftraggeber ausgewählt hat${e.idee ? `: „${e.titel}“, ${e.idee}` : ""}. Er wird jetzt so gebaut, wie er dort zu sehen ist. Miss ihn vorher aus und beschreibe nur, was im Bild ist, nicht was du anders machen würdest.`,
      palette.length && `Im Bild gemessene Farben mit ihrem Flächenanteil: ${palette.map((f) => `${f.farbe} (${String(f.anteil).replace(".", ",")} %)`).join(", ")}`,
      `farben: grund, flaeche, tinte, gedimmt, akzent und akzentTinte als #rrggbb, genommen aus den gemessenen Farben. schriftTitel und schriftText: aus der Liste die, die den Schriften im Bild am nächsten kommen (Breite, Strichstärke, Serifen). aufbau, form, dichte, bildsprache, stimme, besonderes, verzicht: so, wie das Bild es zeigt, mit Maßen (Radius, Abstände, Größenverhältnis der Schriften). ${e.idee ? "titel und idee: wie vorgegeben." : "titel: 2–3 Wörter. idee: ein Satz, was den Entwurf ausmacht."} bildauftrag: englische Beschreibung eines Stimmungsbildes dazu, ohne Text und ohne Bildschirme.
regionen: 4 bis 14 Teile von oben nach unten. kennung: a–z, 0–9, Bindestrich. x, y, breite, hoehe: Prozent des Bildes. was: was genau zu sehen ist, sichtbarer Text wörtlich, verschriebene Wörter richtig. art: „text“, „bedienung“ (Knopf, Feld, Navigation), „flaeche“, „zeichnung“ (einfache Form, die sich mit SVG oder CSS nachbauen lässt) oder „bild“ (Foto, Malerei, Textur: braucht eine eigene Bilddatei). frei: bei „bild“ nur true, wenn weder Schrift noch Bedienung darauf liegt; sonst false.`),
  }),

  bildbau: (p, k, regionen) => ({
    schema: SCHEMA.entwurf, system: `${HANDWERK}\n\n${TECHNIK}`,
    text: zusammen(projektText(p), dnaText(k), regionenText(regionen),
      `Das Bild ist die freigegebene Vorlage. Baue danach die Startseite „${p.seiten[0].titel}“ (id ${p.seiten[0].id}) vollständig: gleiche Reihenfolge, gleiche Größenverhältnisse, gleiche Abstände und Farbflächen. Erfinde keine Teile dazu und lass keine weg.
${START_TEILE}
- titel und idee: wie vorgegeben.
- Schrift und Bedienelemente immer als echtes HTML, nie als Bild. Teile der Art „Bilddatei“ als <img src="bild:kennung" …> mit genau der Kennung aus der Liste und data-auftrag als englischer Beschreibung ohne Text; ihre Fläche per CSS festlegen, mit object-fit: cover.
- Was im Bild falsch geschrieben, doppelt oder nicht bedienbar ist, baust du richtig. Lesbarkeit, Kontrast und Tippflächen gehen vor Ähnlichkeit. Die Navigation nennt die Seiten der App, auch wenn das Bild andere Wörter zeigt.`),
  }),

  /** Bild 1 ist die Vorlage, Bild 2 der jetzige Bau. Antwortet wie „ueberarbeiten“. */
  angleichen: (p, k, quelle, { messung = [], treue, regionen = [], abgelehnt = [] }) => ({
    schema: SCHEMA.ueberarbeiten, system: `${HANDWERK}\n\n${TECHNIK}`,
    text: zusammen(projektText(p), dnaText(k), regionenText(regionen), "Bild 1 ist die freigegebene Vorlage, Bild 2 der gebaute Bildschirm im selben Ausschnitt.",
      `Gemessene Nähe: Farbflächen ${treue.farbe} von 100, Aufbau ${treue.aufbau} von 100.`,
      messung.length && `Gemessene Fehler, alle beheben, auch wenn die Vorlage sie zeigt:\n${aufzaehlen(messung)}`,
      abgelehnt.length && `Diese Überarbeitungen wurden schon verworfen, geh anders vor:\n${aufzaehlen(abgelehnt)}`,
      ...quellText(quelle), ...quelle.seiten.map((s) => `Seite ${s.id}:\n${s.html}`),
      "Vergleiche Teil für Teil von oben nach unten und behebe die drei bis fünf größten Abweichungen in Lage, Größenverhältnis, Abstand, Farbfläche und Schriftgröße. Alles andere bleibt. bereiche: nur geänderte Bereiche mit vollständigem HTML des Elements (für die Navigation: seite „alle“, bereich „navigation“). css: nur zusätzliche oder überschreibende Regeln, sie kommen ans Ende. satz: ein kurzer Satz, was jetzt näher am Bild ist."),
  }),

  variante: (p, k, achse, quelle, { wunsch = "", kommentare = [], bilder = 0 } = {}) => ({
    schema: SCHEMA.entwurf, system: `${HANDWERK}\n\n${TECHNIK}`,
    text: zusammen(projektText(p), dnaText(k), geschmackText(p), kommentarText(kommentare), bildText(bilder), ...quellText(quelle), `Startseite (id ${p.seiten[0].id}):\n${quelle.html}`,
      `Baue eine Variante im selben Stil. Nur diese Achse ändert sich, dafür deutlich sichtbar: ${achse.titel}. ${achse.auftrag}`, wunschText(wunsch),
      "Gib css, navigation und html vollständig zurück. titel: 2–3 Wörter, die den Unterschied nennen. idee: ein Satz, was anders ist und wem das hilft."),
  }),

  seite: (p, k, seite, quelle) => ({
    schema: SCHEMA.seite, system: `${HANDWERK}\n\n${TECHNIK}`,
    text: zusammen(projektText(p), dnaText(k), ...quellText(quelle), `Startseite als Maßstab:\n${quelle.html}`,
      `Baue die Seite „${seite.titel}“ (id ${seite.id}${seite.zweck ? `, Zweck: ${seite.zweck}` : ""}). Sie gehört unverkennbar zur selben App, hat aber ihren eigenen passenden Aufbau. Die Daten passen zur Startseite.
- html: Inhalt ohne Navigation.
- css: nur zusätzliche Regeln für diese Seite, ohne :root, ohne body, ohne @keyframes. Vorhandene Klassen weiterbenutzen.`),
  }),

  bereich: (p, k, { seite, bereich, html, css, anzahl, wunsch = "", kommentare = [], bilder = 0, bisher = [] }) => ({
    schema: SCHEMA.bereich, system: `${HANDWERK}\n\n${TECHNIK}`,
    text: zusammen(projektText(p), dnaText(k), kommentarText(kommentare), bildText(bilder), `CSS des Designs (gilt schon):\n${css}`, `Bereich „${bereich}“ auf der Seite „${seite}“, jetzige Fassung:\n${html}`,
      bisher.length && `Schon gezeigt, nicht wiederholen: ${bisher.join("; ")}`, wunschText(wunsch),
      `Entwirf genau ${anzahl} neue Fassungen nur dieses Bereichs. Sie unterscheiden sich im Aufbau und in der Bedienidee, nicht nur in Farbe oder Rundung, von zurückhaltend bis mutig. Funktion und Inhalte bleiben erhalten.
- html: das ganze Element mit data-bereich="${bereich}".
- css: nur Regeln für diesen Bereich; sie werden auf ihn beschränkt. Den Bereich selbst sprichst du mit & an. Kein :root, kein @keyframes.
- titel: 2–3 Wörter. idee: ein kurzer Satz, was besser wird.`),
  }),

  kritik: (p, { messung = [], seiten = [], bereiche = [] }) => ({
    schema: SCHEMA.kritik, system: "Du bist ein strenger, unabhängiger Gestaltungskritiker. Du hast das Design nicht gemacht und kennst die Absicht nicht. Beurteile nur, was im Bild zu sehen ist. Antworte auf Deutsch, knapp und konkret, nur im JSON-Schema.",
    text: zusammen(`Auftrag der App: ${p.auftrag}`, `Bilder in dieser Reihenfolge: ${seiten.join(", ")}`, bereiche.length && `Bereiche: ${bereiche.join("; ")}`, messung.length && `Im Browser gemessen (Tatsachen):\n${aufzaehlen(messung)}`,
      `Gib je Kriterium eine Note von 1 (schlecht) bis 5 (hervorragend) mit einem Satz Grund. 3 ist ordentlicher Durchschnitt, 5 gibst du fast nie.\n${aufzaehlen(p.kriterien.map((x) => `${x.id}: ${x.frage}`))}`,
      "staerke: ein Satz, was unbedingt bleiben soll. befunde: höchstens die 4 schwächsten Stellen, die wichtigste zuerst, je mit seite, bereich, problem und einem konkreten Vorschlag. Prüfe auch AI Slop (austauschbare Vorlagen, violett-blaue Verläufe, Karte-in-Karte, Pill-Spam), Bereichsgrößen/Zeilenbreite (45–75 Zeichen), Weißraum-Verhältnis (30–45 % mobil, 35–55 % PC) und Hintergrund-Unruhe (kein Text roh auf Bild/Verlauf)."),
  }),

  ueberarbeiten: (p, k, quelle, { kritik, messung = [], kommentare = [], bilder = 0, abgelehnt = [] }) => ({
    schema: SCHEMA.ueberarbeiten, system: `${HANDWERK}\n\n${TECHNIK}`,
    text: zusammen(projektText(p), dnaText(k), ...befundText({ kritik, messung, kommentare, bilder, abgelehnt }), ...quellText(quelle), ...quelle.seiten.map((s) => `Seite ${s.id}:\n${s.html}`),
      "Überarbeite gezielt, was genannt ist; alles andere bleibt. bereiche: nur geänderte Bereiche mit vollständigem HTML des Elements (für die Navigation: seite „alle“, bereich „navigation“). css: nur zusätzliche oder überschreibende Regeln, sie kommen ans Ende. satz: ein bis zwei kurze Sätze (zusammen höchstens 200 Zeichen), was sich für den Nutzer ändert."),
  }),

  /** Designs oder Fassungen einer Stelle für eine bestehende App. Das erste Bild ist immer der jetzige Stand. */
  appStile: (p, karten, { tokens = [], selektoren = [], basis = null, wunsch = "", kommentare = [], ziel = null, bilder = 1, bisher = [] } = {}) => ({
    schema: SCHEMA.appStile, system: `${HANDWERK}\n\n${APP}`,
    text: zusammen(projektText(p), geschmackText(p), basis && `Ausgangsdesign „${basis.titel}“: ${basis.idee}\nDessen CSS:\n${basis.css}`, kommentarText(kommentare),
      tokens.length && `CSS-Variablen der App: ${tokens.slice(0, 90).map((t) => `${kurz(t.name, 60)}: ${kurz(t.wert, 60)}`).join("; ")}`, selektoren.length && `Wichtige Elemente: ${selektoren.slice(0, 90).map((s) => kurz(s, 120)).join("; ")}`,
      "Das erste Bild zeigt den jetzigen Stand.", bildText(bilder - 1), wunschText(wunsch), bisher.length && `Schon gezeigt, nicht wiederholen: ${bisher.join("; ")}`,
      ziel ? `Ändere nur diese Stelle: ${ziel}. Liefere genau ${karten.length} deutlich verschiedene Fassungen.`
        : `Liefere genau ${karten.length} deutlich verschiedene Designs für die ganze App:\n${karten.map((k, i) => `${i + 1}. ${k.auftrag ? `Nur diese Achse ändern: ${k.titel}. ${k.auftrag}` : `Schrift: ${k.schrift}. Farbe: ${k.farbe}. Form: ${k.form}. Dichte: ${k.dichte}.`}`).join("\n")}`,
      "titel: 2–3 Wörter. idee: ein Satz. regeln: je selektor, eigenschaft, wert."),
  }),

  appUeberarbeiten: (p, k, css, { kritik, messung = [], kommentare = [], bilder = 0, abgelehnt = [] }) => ({
    schema: SCHEMA.appUeberarbeiten, system: `${HANDWERK}\n\n${APP}`,
    text: zusammen(projektText(p), `Design „${k.titel}“: ${k.idee}`, ...befundText({ kritik, messung, kommentare, bilder, abgelehnt }), `Jetziges CSS des Designs:\n${css}`, "regeln: nur Änderungen. satz: was sich für den Nutzer ändert."),
  }),
};

function befundText({ kritik, messung, kommentare, bilder, abgelehnt }) {
  return [
    kommentarText(kommentare), bildText(bilder), kritik.staerke && `Das bleibt: ${kritik.staerke}`,
    kritik.befunde.length && `Befunde der Kritik:\n${aufzaehlen(kritik.befunde.map((b) => `${b.seite} / ${b.bereich}: ${b.problem} → ${b.vorschlag}`))}`,
    messung.length && `Gemessene Fehler, alle beheben:\n${aufzaehlen(messung)}`,
    abgelehnt.length && `Diese Überarbeitungen wurden schon verworfen, geh anders vor:\n${aufzaehlen(abgelehnt)}`,
  ];
}

/** Auftragstext für die KI, die das gewählte Design im echten Code umsetzt. */
export function uebergabeText(p, k, { datei = null, css = "", code = "" } = {}) {
  const offen = offeneKommentare(p, k.id);
  return [
    `# Design „${k.titel}“ umsetzen`,
    [`App: ${p.titel}`, `Idee: ${k.idee}`, datei && `Klickbare Vorlage: ${datei}`].filter(Boolean).join("\n"),
    k.dna && `## Gestaltung\n\n${dnaText(k)}`,
    k.react && `## Umsetzung mit React\n\nDie Vorlage ist echtes React.${k.react.bibliotheken.length ? ` Bibliotheken: ${k.react.bibliotheken.map((i) => `${BIBLIOTHEKEN[i].paket}@${BIBLIOTHEKEN[i].version}`).join(", ")}.` : ""} Den Code als Vorlage nehmen, nicht blind übernehmen.`,
    code && `\`\`\`jsx\n${code}\n\`\`\``,
    `## Kriterien\n\n${aufzaehlen(p.kriterien.map((x) => x.frage))}`,
    offen.length && `## Offene Kommentare\n\n${aufzaehlen(offen.map((c) => `${ort(c)}: ${c.text || "(siehe Bild)"}${c.bilder.length ? ` (Bilder: ${c.bilder.join(", ")})` : ""}`))}`,
    p.art === "app" && css && `## CSS über der bestehenden App\n\n\`\`\`css\n${css}\n\`\`\``,
    "Bitte in der vorhandenen Codebasis umsetzen: vorhandene Komponenten und Tokens nutzen, Funktionen nicht streichen, danach mit LeifUI prüfen.",
  ].filter(Boolean).join("\n\n") + "\n";
}
