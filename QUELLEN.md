# LeifUI Live-Tester – Grundlagen, Quellen und Veröffentlichung

Die Testpersonen-Prüfung simuliert, wie Menschen verschiedenen Alters eine Seite oder
App wahrnehmen und bedienen. Stufe 1 ist ein **deterministisches Modell** aus
Forschungswerten (gleiche Seite, gleiches Ergebnis, keine Kosten). Stufe 2 lässt
optional Claude an den gefundenen Stellen die Persona spielen.

Schnellstart für Entwickler und UI-Tests: [LIESMICH.md](LIESMICH.md). Das Konzept in einfachen Worten: [KONZEPT.md](KONZEPT.md).

```powershell
leifui pruefen --persona alle --alter 45,70
```

```powershell
leifui pruefen --url https://example.org --persona alle --alter 12,45,70 --aufgabe "suche;hilfe"
```

| Schalter | Wirkung |
|---|---|
| `--persona jonas-18\|sara-30\|benannt\|alle` | feste Personen; `--alter 12,45,70` erzeugt weitere aus dem Altersmodell |
| `--aufgabe "a;b"` | simulierte Aufgaben (sonst die der Persona) |
| `--typ app\|artikel\|formular` | Seitentyp erzwingen (sonst erkannt) |
| `--name vorher` / `--vergleich vorher` | Lauf speichern bzw. mit gespeichertem vergleichen |
| `--oeffentlich` | zusätzlicher Bericht ohne Bilder und lokale Adressen, mit Methode und Quellen |
| `--bilder` | Bildschirmfotos fremder Seiten lokal speichern (nötig für Bilder in der KI-Stufe) |
| `--streng 60` | Fehlercode, wenn ein Lauf unter 60 Punkten liegt |

Danach optional:

```powershell
leifui ki --max 4
```

```powershell
leifui kalibrieren
```

Berichte: `<berichte>/testpersonen/` (nicht in Git). In der Testzentrale erscheint
die Messung automatisch als `testpersonen-browser-pruefung`.

## Was simuliert wird

| Bereich | Modell | Quelle |
|---|---|---|
| Lesen | 238 Wörter/min, höchstens 28 % der Wörter werden gelesen | Brysbaert 2019; Weinreich u. a. 2008 |
| Lesekompetenz nach Alter | Mittelwert und Anteil auf Stufe I oder darunter je Altersgruppe | PIAAC 2023, Abb. 4.2/4.3 |
| Geduld | 10 s Aufmerksamkeitsgrenze, 3 s Ladegrenze mobil | Nielsen 1993; Google 2016 |
| Verständlichkeit | Flesch nach Amstad, 1. Wiener Sachtextformel, Fachwort- und Abkürzungsliste | Amstad 1978; Bamberger & Vanecek 1984 |
| Bedienen | Fitts (Maus), FFitts mit Fingerungenauigkeit (Touch), Hick-Hyman (Auswahl) | Bi u. a. 2013; Hick 1952 |
| Zielgröße, Daumen | 9,2 mm Untergrenze für alle Alter, Fehlerquote je Größe (29,9 % bei 3,8 mm bis 1,6 % bei 11,5 mm); im Feld höher; 49 % einhändig; 64,6 mm auf 390 CSS-px (Datenblatt Referenzhandy) | Parhi u. a. 2006; Henze u. a. 2011; Hoober 2013; WCAG 2.2 SC 2.5.5 |
| Alter | langsamere Bewegung, Altersweitsicht ab ~40, mehr Kontrast, Symbolprobleme | Sleimen-Malkoun 2013; WCAG 2.2; Leung 2009 |
| Erster Eindruck | Wahrnehmungsmodell für Farbigkeit und Komplexität; Altersvorlieben | Reinecke u. a. 2013 und 2014; Lindgaard 2006 |
| Gewohnheiten | Erwartung wie in anderen Apps (Leiste unten, Suche, Hilfe, Ausprobieren ohne Konto) | Nielsen 2000 (Jakob's Law); NN/g; Bitkom 2026; JIM 2025 |
| Aufgaben | Persona überfliegt in gewohnter Blickreihenfolge und tippt, was am stärksten nach ihrem Ziel „riecht“ | Fu & Pirolli 2007 (SNIF-ACT); Rayner 1998 (Fixationsdauer) |
| Hauptaktion | zusätzliche auffällige Reize verlangsamen die Suche nach dem Ziel | Theeuwes 1992 |
| Aufmerksamkeit | Wärmebild und Blickverlauf aus Zentrum-Umfeld-Kontrasten mit Rückkehr-Hemmung | Itti, Koch & Niebur 1998 |
| Unordnung | Subband-Entropie (vereinfacht, Haar-Wavelets), gesamt und maskiert für den Hintergrund | Rosenholtz, Li & Nakano 2007; Miniukovich & De Angeli 2014 |
| Bereichsgrößen & Schichten | Window Size Classes, Seitenleisten-/Dialogbreiten, ruhige Hintergrundschicht, Mindestziel 44 pt | Material Design 3; Apple HIG |
| Zeilenlänge | lesbare Breite 45–75 Zeichen (Warnung > 80 Zeichen) | Bringhurst 2004; WCAG 2.2 SC 1.4.8 |
| Layout | Balance, Symmetrie, Fluchtlinien wie Aalto Interface Metrics | Ngo u. a. 2003; Miniukovich & De Angeli 2015; Oulasvirta u. a. 2018 |
| KI-Designkritik | Kritik mit Stelle im Bild | Duan u. a. 2024 (UICrit) |
| Sicherheit | nur Messbares gilt als sicher | angelehnt an Baymard UX-Ray |
| Momente: Menü | aria-expanded, Esc schließt, Schließen-Weg, Hintergrund gesperrt | W3C WAI-ARIA APG |
| Momente: Bewegung | Übergänge ≤ 500 ms, nur transform/opacity, reduzierte Bewegung beachten | NN/g 2020; web.dev; WCAG 2.2 SC 2.3.3 |
| Momente: Tastatur, Fokus | Eingabe bleibt sichtbar (Tastatur als 40 % der Höhe angenommen); sichtbarer Fokus | WCAG 2.2 SC 2.4.7; Annahme |
| Neo-Brutalismus | harte Schatten (Unschärfe ≤ 1 px, Versatz ≥ 2 px) oder dicke dunkle Ränder; Höhe passt zur Ebene; Drücken sinkt um den Schattenversatz ein | Material Design Elevation (Höhenlogik); Stilregeln als Annahme |
| Minimal und mächtig | wenige sichtbare Elemente, eine Hauptaktion, Rest schrittweise erreichbar | Hick 1952; Nielsen 2006 (Progressive Disclosure) |
| Soll-Abgleich | Werte gegen die eigenen Design-Tokens; Farbgleichheit bis ΔE 2,3 | Sharma 2003 (ΔE ≈ 2,3 gerade wahrnehmbar); W3C Design Tokens Format; Grenzen als Annahme |
| Barrierefreiheit | axe-core-Regeln WCAG 2.2 A/AA; Fokus folgt der Lesereihenfolge | Deque axe-core 4.14 (MPL-2.0, Dev-Abhängigkeit); WCAG 2.2 SC 2.4.3 |
| Bedienbarkeit: Daumenzonen | bequem: gemessene Kontur (mindestens ein Viertel der Personen, Gehäusemaß); erreichbar: Parabel der maximalen Reichweite mit Fingerspanne 189,7 mm und dem Handy-Griff aus dem Beispiel der Autoren; dahinter Griff anpassen. Ruhepunkt im Schwerpunkt (25 mm vom Rand, 77 mm hoch). Details: EVIDENZ.md | Le u. a. 2018; Bergstrom-Lehtovirta & Oulasvirta 2014 |
| Bedienbarkeit: Warten, Springen, Sackgasse | Wartezeit je Tap bis keine Netzanfrage mehr offen ist und das DOM 150 ms ruht (Befund über 1 s); Layout-Verschiebung wie Cumulative Layout Shift (Befund über 0,1; schwankt mit dem Timing, daher nicht in der Sperre); Sackgasse = neue, unbekannte Ansicht ohne sichtbaren Ausweg und ohne Verlaufseintrag (nur Hinweis) | Nielsen 1993; web.dev Core Web Vitals (Leitlinie) |
| Bedienbarkeit: Zeit | Keystroke-Level-Model: M = 1,35 s Denken; Zeigen nach FFitts mit a = 109,8 ms, b = 115,4 ms/bit, σa = 1,5 mm (Zeigefinger); Bildschirmtaste 0,40 s (rechter Daumen allein); Wischen und Zurück bleiben Annahmen | Card, Moran & Newell 1983; Holleis u. a. 2007; Bi u. a. 2013; Palin u. a. 2019 |
| Leitbild | sechs Design-Regeln, nach denen Bericht und Gewichtung ausgerichtet sind | App Breakdown (YouTube, x68ZPO8lJ4E) |

Volle Angaben stehen in `personas.json` unter `quellen`. Jeder Wert trägt eine Quelle oder
ist als `annahme` mit Begründung markiert; `test/testpersonen-regeln.test.mjs` erzwingt das.

### Wahrnehmungsmodell nach Reinecke u. a. (2013)

Bildschirmfoto 1024 × 768 wie im Paper, gerechnet auf halber Auflösung.

- **Farbigkeit (Tabelle 2, R² = .78):** alle Koeffizienten aus dem Paper. Merkmale:
  Anteile der W3C-Farben Grau, Weiß, Kastanienbraun, Grün, Limette, Blau, Petrol; mittlere
  HSV-Sättigung (0–255); Buntheit nach Hasler & Süsstrunk; Bildbereiche; Quadtree-Blätter;
  Text- und Nicht-Text-Fläche in Pixeln.
- **Komplexität (Tabelle 3, R² = .65):** Koeffizienten aus dem Paper; die zwei, die dort
  auf `.000` gerundet sind (Text- und Nicht-Text-Fläche), sind aus den standardisierten
  β-Werten abgeleitet: dieselben Merkmale haben im Farbigkeitsmodell bekannte b und β,
  also b ≈ (β₃ / β₂) · b₂ unter der Annahme gleich streuender Mittelwertbewertungen.
  Ergebnis: 1,0 · 10⁻⁵ (Text) und 5,0 · 10⁻⁶ (Nicht-Text).
- **Eigene Umsetzung der Merkmale:** Quadtree nach Helligkeitsentropie (Zheng u. a. 2009,
  Schwelle 0,5 bit), X-Y-Schnitt an Hintergrundzeilen (Ha u. a. 1995), Textfläche und
  Textgruppen (Absätze) aus dem DOM, Bildbereiche aus sichtbaren Bildern. Die
  Originalprogramme der Autoren sind nicht mehr abrufbar; das MIT-lizenzierte AIM
  (Aalto) setzt verwandte Maße um, aber nicht diese Regression.
- **Bewertung:** Abstand zur beliebtesten Farbigkeit der Altersgruppe (6,5 unter 20 und
  über 51, 5,6 bei 31–40, sonst 6,1) und zur Komplexität 4,2 (Reinecke & Gajos 2014).

## Lösungen für die Grenzen eines Modells

| Grenze | Lösung im Werkzeug |
|---|---|
| Punkte sind keine absolute Note | Seitentyp (App, Artikel, Formular) passt die Maßstäbe an; `--name`/`--vergleich` zeigt Punkte, behobene und neue Befunde zwischen zwei Fassungen |
| Annahmen statt Messwerte | `TESTPROTOKOLL.md` (5 Personen je Gruppe) und `testpersonen-kalibrieren.mjs` vergleichen echte Ergebnisse mit der Simulation und schlagen Werte vor |
| Lesbarkeit ohne Altersbezug | PIAAC-2023-Werte je Altersgruppe bestimmen das Textziel |
| Regeln verstehen keinen Sinn | KI-Stufe: Claude spielt die Persona mit Bild, Text und Befunden und nennt, was sie versteht, was nicht und ob sie aufgibt |
| Näherung für den ersten Eindruck | Reineckes Regressionsmodelle statt Kantendichte |
| Veröffentlichung | MIT-Lizenz (`LICENSE`), öffentlicher Bericht mit `--oeffentlich` |

Bleibend: Menschen unterscheiden sich innerhalb einer Altersgruppe stärker als zwischen den
Gruppen. Die Aufgaben-Simulation füllt keine Felder aus und endet hinter einer Anmeldung.

## Vorhandene Projekte, auf denen die Idee aufbaut

Geprüft am 12.12.2026 (Lizenz laut GitHub-Seite):

| Projekt | Lizenz | Übernommen |
|---|---|---|
| [neuhai/UXAgent](https://github.com/neuhai/uxagent) (CHI 2025) | MIT | Idee: Persona-Generator nach Demografie, Agent bedient echte Seite |
| [microsoft/TinyTroupe](https://github.com/microsoft/tinytroupe) | MIT | Idee: ausführliche Persona, Vergleich mit empirischen Daten (→ Kalibrierung) |
| [Ericwong5021/persona-ux-test](https://github.com/Ericwong5021/persona-ux-test) | MIT | Idee: Blindtest ohne Quellcodekenntnis (→ KI-Stufe sieht nur Seite und Befunde) |
| [aalto-ui/aim](https://github.com/aalto-ui/aim) | MIT | geprüft; Reineckes Regression ist dort nicht enthalten |
| [pbakaus/impeccable](https://github.com/pbakaus/impeccable) (geprüft 26.12.2026) | Apache-2.0 | nichts kopiert: `leifui basis` startet das Original über npm und nennt Urheber, Lizenz und Quelle |

**Es wurde kein Code kopiert.** Übernommen sind nur Ideen, Formeln und Zahlen aus
veröffentlichten Arbeiten; sie sind nicht urheberrechtlich geschützt und werden zitiert.

## Figuren und Maskottchen (`src/figur-regeln.mjs`)

Recherchiert am 16.12.2026 mit Firecrawl. Übernommen sind Regeln und Zahlen, kein Code.

| Quelle | Übernommen |
|---|---|
| [varghq/skills – stickman-video](https://github.com/varghq/skills) | Steife Strichfiguren vermeiden: Kopf führt, Arme folgen versetzt, nie spiegelgleich, kein Halten über 2,5 s, Drehung über Kante mit Blinzeln |
| [picsart gen-ai-skills – stick-figure](https://github.com/PicsArt/gen-ai-skills) | Strichstärke ≈ 2,6 % der Höhe, nahe Glieder über fernen, Zeigen mit dem nahen Arm |
| [dylantarre/animation-principles](https://github.com/dylantarre/animation-principles) | Die 12 Prinzipien (Appeal, Staging, Overlapping Action) als Prüfliste |
| Adobe: Dynamic poses / Line of action; poselibrary.com | Bewegungslinie, Kontrapost statt senkrechter Gerade |
| Turnaround-Blätter (paprika3d pixelcore) | Vorn, Dreiviertel, Seite, Rücken als feste Ansichten |

Grenzen: Die Prüfungen bewerten Messwerte, keine Ästhetik. Die 60-%-Grenze für
Gesichtslinien ist eine Hausregel aus dem Leifplanner, keine Norm.

## Sehen, Wege und Grenzen

Abgeglichen am 19.12.2026. Aus diesen Werkzeugen stammen nur Ideen; es wurde kein Code übernommen.

| Quelle | Lizenz | Idee in LeifUI |
|---|---|---|
| [Midscene](https://github.com/web-infra-dev/midscene) | MIT | Antworten der KI speichern und Abläufe wiederholen |
| [Stagehand](https://github.com/browserbase/stagehand) | MIT | gebrochene Schritte von der KI heilen lassen |
| [Unlighthouse](https://github.com/harlan-zw/unlighthouse) | MIT | ganze Website prüfen, je Vorlage nur eine Auswahl |
| [Lighthouse CI](https://github.com/GoogleChrome/lighthouse-ci) | Apache-2.0 | Grenzen, die einen Lauf scheitern lassen |
| [Polypane](https://polypane.app/) | geschlossen | Sichtweisen nebeneinander, Ersatzfarben, Verursacher von Überlauf |

| Daten und Formeln | Verwendung |
|---|---|
| Machado, Oliveira, Fernandes 2009, veröffentlichte Matrizen der Autoren | Farbfehlsicht (die Studie selbst ist nicht im Volltext gelesen) |
| Björn Ottosson, OKLab (gemeinfrei) | Ersatzfarben mit gleichem Farbton |
| WCAG 2.2, SC 1.4.1, 1.4.3, 1.4.10 | Farbe allein, Kontrast, 320 px Breite |

Grenzen: Unschärfe, grauer und grüner Star und Sonne sind angenommene Werte zur Veranschaulichung. Das Daumenmodell gilt für 6,1 Zoll.

## Ähnlichkeit der Seiten (`src/aehnlichkeit-regeln.mjs`)

| Quelle | Verwendung |
|---|---|
| Heer & Robertson 2007, Animated Transitions in Statistical Data Graphics (Seiten 1–4 von 8 gelesen; untersucht Diagramme, die Übertragung auf Apps ist eine Annahme) | Ein Ding nicht so bewegen, als wäre es ein anderes; gemeinsam Bewegtes gilt als eine Bewegung; Überdeckung vermeiden |
| Material Design 2, Choreography (Richtlinie, keine Studie) | Bleibendes, Kommendes und Gehendes trennen; Altes erst ausblenden, dann Neues einblenden; wenige eigenständige Bewegungen |
| Material Design 3, Transitions, Easing and Duration (Richtlinie, keine Studie) | Muster je Ebene, Dauern 200, 300, 400 und 500 ms, Kurve `cubic-bezier(.2, 0, 0, 1)` |
| Kuhn 1955, ungarische Methode (Standardverfahren) | beste Gesamtzuordnung der Elemente |

Annahmen von LeifUI, nicht aus Studien: Gewichte 40/30/30, Stillstand bis 2 px, Zittern bis 24 px, Gerüst ab 60 % der
Seiten, höchstens drei eigenständige Bewegungen, Zuordnung ab 0,5, Dauer nach veränderter Fläche.

## Kontrast als Regler (`src/kontrast-regeln.mjs`)

Idee nach einem YouTube-Video von NAKA über Kontrast in Kunst und Design (Hervorheben, Gegenkontrast, Glätten, visuelles Rauschen,
erkennbare Absicht). Grundlage war eine vom Projektinhaber gelieferte Zusammenfassung, nicht das Video selbst; Adresse nachtragen.
Übernommen sind nur Gedanken, kein Bild und kein Text. Messverfahren, Gewichte und Schwellen sind eigene Annahmen (◐). Farbabstand: OKLab (Björn Ottosson).

## Entwurfsverfahren und Claude-Mod (`src/verfahren-regeln.mjs`, `claude-mod/`)

Belege und Annahmen stehen in [EVIDENZ.md](EVIDENZ.md), Abschnitt „Entwurfsverfahren“. Die Prüfung durch [Impeccable](https://impeccable.style)
(Paul Bakaus, Apache-2.0) läuft über das unveränderte npm-Paket. Welche Schriften als zu oft gesehen gelten, kommt aus einem Lauf dieses
Pakets auf eigenen Probeseiten; übernommen ist keine Liste und kein Code. Jedes Protokoll nennt Urheber, Lizenz und Quelle.

## Raum und Knöpfe (`src/raum-regeln.mjs`)

| Bereich | Modell | Quelle |
|---|---|---|
| Fehlgriffe | Streuung des Tipppunkts je Zielmaß, Daumen und Zeigefinger | Bi und Zhai 2016 |
| Nähe und Gruppen | Gesetz der Nähe; gemeinsame Region | Kubovy u. a. 1998; Palmer 1992 |
| Zusammengehöriges | 5° Sehwinkel beim Sehabstand des Geräts | Tullis 1983; Bababekova u. a. 2011; Charness u. a. 2008 |
| Knopfgrößen | Mindestmaß und Sättigung | Parhi u. a. 2006; Colle und Hiszem 2004; WCAG 2.2 |
| Ränder, Löcher, Löschen | Schwellen als Annahme | – |

Was davon wie genau geprüft ist, steht in [EVIDENZ.md](EVIDENZ.md).

## Veröffentlichen

Keine Rechtsberatung; diese Punkte halten das Werkzeug veröffentlichungsfähig:

1. **Lizenz:** `LICENSE` (MIT) gilt für alle Dateien der Testpersonen-Prüfung.
   Den Namen im Copyright-Vermerk vor einer Veröffentlichung bei Bedarf anpassen.
2. **Forschungswerte zitieren, nicht abschreiben.** Zahlen und Formeln sind frei; die
   Quellen werden genannt, Texte aus Studien nicht übernommen.
3. **Keine echten Personen.** Jonas und Sara sind erfunden. Kalibrierungsdaten enthalten
   nur Alter, Gerät und Ergebnisse, keine Namen.
4. **Fremde Seiten respektvoll prüfen.** Einzelne öffentliche Seitenaufrufe, kein Crawlen,
   keine Formulare, keine Anmeldung; Nutzungsbedingungen beachten.
5. **Bildschirmfotos fremder Seiten nicht veröffentlichen.** Sie entstehen nur mit
   `--bilder` und bleiben lokal. Für die KI-Stufe gehen sie an Claude (Anthropic).
6. **Ergebnisse als Modell kennzeichnen.** Für Weitergabe `--oeffentlich` nutzen; Befunde
   mit Messwert und Quelle formulieren, nicht als Werturteil über fremde Produkte.
