# LeifUI Tools – Konzept (Live-Tester, KI-Werkstatt, Vorbilder)

Der LeifUI Live-Tester ist die Testpersonen-Prüfung des Leifplanner: simulierte Menschen prüfen Seiten und
Apps, bevor echte Menschen sie sehen.

Fassung 4 vom 12.12.2026: nach dem ersten echten Test überarbeitet, Ampeln, Suchmodell,
UI-Test-Schnittstelle und Handy-Apps umgesetzt, auf die sechs Regeln von App Breakdown ausgerichtet.
Schnellstart: [LIESMICH.md](LIESMICH.md) · Quellen und Formeln: [QUELLEN.md](QUELLEN.md) · Ablauf echter Tests: [TESTPROTOKOLL.md](TESTPROTOKOLL.md).

> **Seit v3 (13.12.2026):** Schwerpunkt ist die Messung der Bedienbarkeit, siehe
> [BEDIENBARKEIT-KONZEPT.md](BEDIENBARKEIT-KONZEPT.md). Dieses Dokument beschreibt weiterhin Regelschicht,
> Testpersonen und Suchmodell. Abschnitte zu UIClip, KI-Werkstatt mit Varianten und Training sind eingefroren.

## Ziel

Früh und ohne Kosten herausfinden, **wo** Menschen eines bestimmten Alters an einer Seite
oder App hängen bleiben und **was** man ändern sollte. Für Webseiten, Web-Apps und Handy-Apps,
für jeden Entwickler ohne Vorwissen nutzbar und direkt in UI-Tests einsetzbar. Das Werkzeug ersetzt keine echten
Tests. Es ist ein Vorfilter: Es zeigt, wo man hinsehen muss, und vergleicht zwei Fassungen.

## Leitbild: die sechs Regeln von App Breakdown

Der Live-Tester richtet sich nach dem Video „6 Years of Brutally Honest App Design Advice in 18 Minutes“
(App Breakdown, https://youtu.be/x68ZPO8lJ4E). Jede Regel hat im Werkzeug eine Entsprechung,
und jeder Bericht zeigt, wo eine Seite bei jeder Regel steht (🟢 gut, 🟡 prüfen, 🔴 Problem, ⚪ offen).

| Regel (eigene Zusammenfassung) | Was der Live-Tester dafür tut |
|---|---|
| 1. **Nützlich vor hübsch:** Menschen kommen wegen des Nutzens wieder, nicht wegen der Optik | Die erste Aufgabe ist die **Kernaufgabe** und steht im Bericht ganz oben. Vorschläge sind nach Wirkung sortiert: Finden zählt dreifach, Bedienen und Verstehen doppelt, Geschmacksfragen (Farbigkeit, Unruhe, Leere) halb und sind als **Politur** markiert |
| 2. **Nur eine Sache einzigartig:** Navigation und Bedienelemente wie gewohnt, nur das Besondere der App selbst gestalten | Bereich **Gewohnheit** (Leiste unten, Suche, Hilfe, Ausprobieren ohne Konto), das Suchmodell, das zuerst an gewohnten Orten sucht, und Einheitlichkeit (gleiche Knöpfe, eine Lichtrichtung, gleiche Bausteine auf allen Seiten) |
| 3. **Eine Sache hervorheben:** pro Bildschirm eine Hauptaktion; jeder weitere Reiz lenkt ab | Zählt auffällige Bedienelemente und Bewegung auf dem ersten Bildschirm. Mehr als zwei: „zu viele Hervorhebungen“; keine: „keine Hauptaktion“ (Theeuwes 1992). Dazu die Zahl bunter Farben und Deko-Animationen |
| 4. **Zahlen statt Meinungen:** das eigene Team ist nicht die Zielgruppe | `--name` / `--vergleich` misst zwei Fassungen: Ampeln, Aufgabenzeiten, behobene und neue Befunde. Die KI-Stufe gilt als Meinung, nicht als Messwert |
| 5. **Echten Menschen zusehen:** fünf stille Beobachtungen finden die meisten Probleme | `TESTPROTOKOLL.md`: zusehen, nicht helfen, Zögern notieren; die Ergebnisse kalibrieren das Modell |
| 6. **Viele Entwürfe machen:** Qualität kommt aus Menge und Verwerfen | `--varianten` lässt mehrere Entwürfe derselben Ansicht gegeneinander laufen und erstellt eine Rangliste (z. B. mit Entwürfen aus dem Design-Studio) |

## Gestaltung: weit über den ersten Eindruck hinaus

Der erste Eindruck (Farbigkeit, Komplexität nach Reinecke) sagt nur, wie eine Seite in einer
halben Sekunde wirkt. Der sechste Bereich **Gestaltung** prüft die ganze Seite auf Einheitlichkeit
und Ordnung, also das, was erfahrene Designer bei einer Durchsicht anstreichen:

| Prüfung | Gemessen | Grenze (Annahme, zu kalibrieren) |
|---|---|---|
| Knöpfe gleich | Stil jedes Knopfs aus Ecken, Höhe, Schrift, Füllfarbe, Rahmen | mehr als 4 Stile |
| Schattenrichtung | Versatz jedes äußeren Schattens | Schatten fallen in Gegenrichtungen (Wahrnehmung erwartet eine Lichtquelle von oben, Ramachandran 1988) |
| Schattenstufen | verschiedene Schattenstärken | mehr als 3 |
| Ausrichtung | linke Kanten der Inhalte in den ersten zwei Bildschirmen | Kanten 1–4 px versetzt statt bündig (Gestaltgesetze) |
| Farben | bunte Farben nach Fläche, ähnliche (ΔE < 15) zusammengefasst, Grautöne ausgelassen | mehr als 5 |
| Schrift | Schriftgrößen und Schriftarten | mehr als 7 Größen, mehr als 2 Arten |
| Abstände | Ränder und Lücken | über 35 % außerhalb des 4-px-Rasters |
| Weißraum | freie Fläche im ersten Bildschirm (Pixel), geräteabhängig (`weissraumKorridor`) | unter 28 % Handy, 32 % Tablet, 35 % Desktop |
| Zeilenlänge | mehrzeiliger Fließtext | über 80 Zeichen je Zeile (Soll 45–75) |
| Bereichsgrößen | Seitenleiste, Dialoge, feste Kopfzeile | Seitenleiste > 28 % / 360 px, Dialog > 800 px, Kopf > 16 % (flach > 20 %) |
| Karte in Karte | verschachtelte Karten mit Fläche/Rahmen/Schatten | ab 1 Verschachtelung |
| Nähe (Proximity) | Außenabstand zwischen Geschwisterkarten vs. Innenabstand | Lücke `< 65 %` des Innenabstands (ab 2 Paaren) |
| Hintergrund-Ruhe | Text direkt auf Bild/Verlauf; maskierte Hintergrund-Entropie | ab 1 Textstelle bzw. Entropie > 1,8 |
| AI-Slop-Signale | `transition: all`, große lila/blaue Verläufe, Pill-Spam, Karte-in-Karte | `transition: all` > 5 oder ≥ 2 Signale kombiniert |
| Zu eng | Bedienelemente mit weniger als 8 px Lücke | ab 3 Paaren |
| Deko-Bewegung | endlos laufende Animationen | ab 2 |
| Seiten gleich | Hauptknopf, Schrift und Akzentfarbe je Seite derselben App | Abweichung zwischen Seiten |

Grundlagen und Messverfahren zu Anti-Slop, Bereichsgrößen, Weißraum und Hintergrund-Komplexität: [DESIGNWISSEN.md](DESIGNWISSEN.md).

Uneinheitliche Knöpfe, Schattenrichtung und uneinheitliche Seiten zählen zu Regel 2, zu viele
Farben zu Regel 3. Feinheiten wie Schriftstufen, Raster oder Schattenstärken sind Politur.

## Was die besten Werkzeuge können, und wie der Live-Tester es nachbaut

Recherche Dezember 2026 (Werkzeuge und Forschung, Einzelheiten in QUELLEN.md):

| Vorbild | Stärke | Im Live-Tester |
|---|---|---|
| Heatmap-Werkzeuge (z. B. UX Pilot, Attention Insight) | vorhergesagte Aufmerksamkeit und Blickverlauf | Wärmebild und Blickverlauf aus Zentrum-Umfeld-Kontrasten (Itti u. a. 1998), Befund „Hauptaktion geht unter“, wenn keiner der ersten drei Blicke auf einer Bedienung landet |
| Aalto Interface Metrics (offen, Forschung) | gemessene Unordnung und Layoutqualität | Unordnung (Subband-Entropie, Rosenholtz u. a. 2007), Balance (Ngo u. a. 2003), Symmetrie, Fluchtlinien |
| Baymard UX-Ray | nur Prüfungen mit hoher Treffsicherheit, Bewertung regelbasiert | jede Meldung trägt eine Sicherheit: ● sicher, ◐ wahrscheinlich, ○ Hinweis |
| Design-Linter (Figma-Plugins) | konkreter Ist- und Zielwert je Element | „Konkrete Änderungen“: welcher Knopf, welche Größe, welcher Abstand, welche Farbe auf welchen Wert |
| UICrit (Google/Berkeley, UIST 2024) | KI-Designkritik mit Stelle im Bild, Beispiele und Bildhinweise verbessern sie deutlich | KI-Stufe liefert Designkritik mit Kategorie, Schwere, Vorschlag und Stelle; sie wird ins Bild eingezeichnet |
| Heurio, UX-Ray | Befunde direkt auf der Seite markiert | „markiert“-Bild: nummerierte Rahmen je Befund auf der ganzen Seite |
| UIClip (UIST 2024) | gelerntes Qualitätsurteil | noch nicht: bräuchte Python und ein Modell; möglicher nächster Schritt |

Wie bei allen diesen Werkzeugen gilt: Sie zeigen, wo man hinsehen muss. Sie ersetzen weder
Designer noch Tests mit echten Menschen. Die Grenzwerte für Unordnung (3,4), Balance (0,45)
und Fluchtlinien (6 am Handy, 10 am PC) sind Annahmen und werden mit echten Tests kalibriert.

## Grundidee: drei Stufen, ein Kreislauf

```
 1. Messen  ──►  2. Nachfragen  ──►  3. Prüfen
 (Modell)        (KI als Persona)    (echte Menschen)
    ▲                                    │
    └──────────── Kalibrierung ◄─────────┘
```

| Stufe | Was passiert | Stärke | Schwäche |
|---|---|---|---|
| 1. Messen | Ein Browser öffnet die Seite wie die Persona (Gerät, Alter) und rechnet mit Forschungswerten | schnell, kostenlos, bei gleicher Seite immer gleich | versteht keinen Sinn, nur Zahlen |
| 2. Nachfragen | Claude spielt die Persona an den Stellen aus Stufe 1 und sagt in Ich-Form, was unklar ist | versteht Wörter, Ton, Zusammenhang | kann sich irren oder etwas erfinden |
| 3. Prüfen | Wenige echte Menschen machen dieselben Aufgaben | die Wahrheit | Aufwand, wenige Personen |

**Regel:** Stufe 1 entscheidet nie allein über gut oder schlecht. Sie sagt „hier hinsehen“.
Was Stufe 3 misst, stellt die Zahlen von Stufe 1 nach.

## Was eine Testperson ist

- **Altersmodell (12 bis 90 Jahre):** Parametrisierte Heuristik aus Literaturwerten oder markierten Annahmen (Lesetempo, PIAAC-Lesekompetenz, Kontrast-/Schriftbedarf, Motorik, Geduld, Vorlieben). **Wichtig:** Menschen gleichen Alters unterscheiden sich erheblich; die Profile sind keine repräsentative Personengruppe, sondern Vergleichssonden. Kalibrierung mit echten Menschen (`TESTPROTOKOLL.md`, `leifui kalibrieren`) bleibt entscheidend.
- **Gerät:** Handy mit Daumen (ein- oder zweihändig) oder PC mit Maus.
- **Ziele:** Aufgaben wie „Suche finden“, „Kontakt finden“, „Termin eintragen“.
- **Benannte Personas** (Jonas 18, Sara 30) sind Beispiele mit Lebenslauf für die KI-Stufe.
  Ihre Zahlen kommen aus dem Altersmodell.

## Sieben Bereiche und getrennte Evidenz-Ebenen statt Gesamtnote

| Bereich | Frage | Beispiele für Befunde |
|---|---|---|
| Wahrnehmen | Gefällt der erste Blick? Kann man es lesen? | zu bunt, unruhig, leer, Schrift zu klein, Kontrast |
| Verstehen | Versteht man Texte und Symbole? | schwerer Text, Fachwörter, Symbol ohne Beschriftung |
| Bedienen | Trifft man, was man tippen will? | Ziel zu klein, außerhalb der Daumenzone, zu viele Möglichkeiten |
| Finden | Kommt man zum Ziel? | Aufgabe verloren, nur über Umweg, zu langsam |
| Gewohnheit | Ist es dort, wo man es aus anderen Apps kennt? | keine Leiste unten, keine Suche, Konto vor Ausprobieren |
| Momente | Stimmt es, wenn sich etwas bewegt? | Menü ohne Zustand oder Esc, Tastatur verdeckt die Eingabe, Fokus unsichtbar, Knopf ohne Druckgefühl, Animation zu lang |
| Gestaltung | Ist alles einheitlich und geordnet? | Knöpfe verschieden, Schatten in Gegenrichtungen, Kanten versetzt, zu viele Farben, zu eng |

**Umgesetzt:** Der Bericht zeigt je Bereich eine Ampel (grün, gelb, rot) statt einer
Gesamtnote. Punkte 0 bis 100 gibt es nur noch als Unterschied zwischen zwei Fassungen.
Grund: Der erste Test zeigte, dass ein einzelner Bereich (Komplexität) verschoben sein kann.
Mit Ampeln sieht man, welcher Bereich das Ergebnis trägt, und eine Gesamtnote täuscht keine
Genauigkeit vor.

## Was der erste echte Test gezeigt hat

1 Person, 18 Jahre, PC, drei fremde Seiten (dwd.de, destatis.de, verbraucherzentrale.de).

| Befund | Folge |
|---|---|
| Teilwort-Treffer: „Betrugsver**suche**“ galt als Suche | behoben: nur Wortanfang zählt |
| Cookie-Hinweis sperrte die Seite für die Simulation | behoben: wird immer abgelehnt |
| Symbol-Knöpfe ohne Text nicht erkannt | behoben: Klassen, Feldnamen und Linkpfade zählen mit |
| Finden dauert echt etwa 4-mal so lang, aber nur bei versteckten Zielen | umgesetzt: Suchmodell (unten); Faktor jetzt 0,6 statt 4,2 |
| Komplexität im Modell 1,7 Punkte zu hoch | offen: nach 5 Personen Altersversatz kalibrieren |
| Erfolg der Aufgaben stimmt jetzt 6 von 6 | bestätigt |
| Wer eine App gebaut hat, ist für sie kein typischer Nutzer | eigene App nur von Fremden testen lassen |

## Suchmodell (umgesetzt)

Heute klickt die Simulation sofort das Element, das am besten passt. Menschen suchen anders:
Sie schauen zuerst dorthin, wo sie es aus anderen Seiten kennen, überfliegen, scrollen,
gehen zurück.

1. **Blickreihenfolge nach Gewohnheit:** Kopfzeile und Navigation, dann erster Bildschirm,
   dann Scrollen bis zum Fuß. Typische Orte (Suche oben rechts, Kontakt im Fuß) werden
   zuerst angesehen.
2. **Zeit je angesehenem Element** (Überfliegen) statt einer Formel über alle Elemente.
   Ein Ziel im Fuß einer langen Seite kostet so automatisch mehr.
3. **Umwege:** Riecht nichts stark genug, wechselt die Persona den Bereich oder geht
   zurück. Das kostet Zeit und wird als Befund „nur über Umweg“ gemeldet.
4. **Aufgeben**, wenn die Geduld der Persona aufgebraucht ist.

5. **Menü als letzte Hoffnung:** Riecht nichts, öffnet die Persona in Apps zuerst das
   Menü („Menü“, „Mehr“, ☰), auf Startseiten den deutlichsten Einstiegslink.

Überfliegen kostet 0,3 s je Element (Rayner 1998), Scrollen 1 s je Bildschirmhöhe (Annahme).
Beides wird über die Kalibrierung eingestellt, nicht über die Klickzeit.

## Für Entwickler und UI-Tests (umgesetzt)

- **Ein Befehl:** `leifui pruefen --url <seite>`; Ampel in der Konsole, Bericht als Markdown.
- **Baustein für Playwright:** `pruefeSeite(page, …)` misst die offene Seite aus Sicht einer
  Persona, `erwarteTestperson(bericht, …)` prüft Ampeln, Aufgaben, Befunde und Zeiten und meldet
  Fehler mit Ich-Sicht und Vorschlag. Geräteprofile über `geraetProfil("handy")`.
- **Sperrklinke:** Erwartungen auf den heutigen Stand setzen und nur verschärfen; bekannte
  Befunde im Test als Kommentar festhalten.

## Handy-Apps (umgesetzt, teilweise)

| App-Art | Weg | Stand |
|---|---|---|
| Mobile Webseite, PWA | Handy-Profile mit echter Breite, Touch und Handy-Kennung | geprüft |
| Hybride App (Capacitor, Cordova, Ionic) | `--android <paket>`: Playwright verbindet sich über adb mit der WebView der App | gebaut, ohne angeschlossenes Gerät nicht geprüft |
| Rein native App | Appium-Anbindung: Barrierefreiheitsbaum statt DOM als Messquelle | nicht umgesetzt |

Für native Apps reicht ein Adapter, der dieselbe Messung liefert (Bedienelemente mit Text,
Namen, Größe und Ort; Bildschirmfoto). Die Bewertung bleibt gleich.

## Leifplanner selbst testen (umgesetzt)

`tests/ui/testpersonen.spec.mjs` öffnet die App mit Testdaten (wie alle UI-Tests, kein Netz)
und lässt Jonas am Handy und Sara am Desktop Aufgaben lösen, auf allen vier UI-Größen.
Erste Ergebnisse: „Aufgabe“ und „Einstellungen“ werden gefunden (Einstellungen über das Menü);
„Hilfe“ findet keine Persona; am Desktop hat die Erledigt-Checkbox keinen Namen.

## Kalibrieren: wann Zahlen geändert werden

- Erst ab **5 Personen** je Altersgruppe (Nielsen 2000).
- Nur wenn mindestens 4 von 5 in dieselbe Richtung abweichen.
- Eine geänderte Zahl bekommt die Quelle `eigene-tests-<datum>`; der alte Wert bleibt
  als Begründung stehen.
- Stand: 1 Person (18 Jahre, PC). Noch keine Zahl geändert, nur Fehler behoben.

## KI-Stufe: Rolle und Grenzen

- Claude sieht nur, was die Persona sieht: Bild, Text, gemessene Stellen. Kein Code,
  keine Werkzeuge.
- Antworten in fester Form: Eindruck, verstanden, unklar, würde aufgeben, Vorschläge.
- **Umgesetzt:** „Unklare“ Stellen, die nicht im Seitentext stehen, werden als „nicht belegt“
  getrennt (Bildtext, Symbol oder erfunden).
- Bilder fremder Seiten gehen dabei an Anthropic; deshalb nur mit `--bilder`.

## Soll-Abgleich mit den eigenen Design-Tokens (umgesetzt)

Allgemeine Regeln („Schrift auf 12/14/16 …“, „4-px-Raster“) erzeugen Fehlalarme, wenn ein
Projekt bewusst ein anderes System hat. Deshalb liest der Live-Tester zuerst das eigene System:
alle CSS-Variablen an `:root` (oder eine Datei mit `--tokens datei.css|json`, auch im
W3C-Design-Token-Format). Der Browser löst jeden Wert auf (rem, var(), color-mix, oklch → px
bzw. #hex), die Art kommt aus dem Namen (`--radius-*`, `--fs-*`, `--space-*`, `--shadow-*`)
oder bei Farben aus dem Wert.

Dann zählt er, was die sichtbaren Elemente tatsächlich nutzen, und meldet Werte neben den Tokens
mit der nächsten passenden Variable als Korrektur (`6 px → var(--radius-s) = 4 px`).

- **Farben** gelten bis ΔE 2,3 als gleich; bis ΔE 10 als „knapp daneben“ (fast immer ein
  Kopierfehler, daher ● sicher). Weiter entfernte Farben (Logos, Fremdmarken) und Weiß/Schwarz
  bleiben außen vor.
- **Längen** (Ecken, Schrift, Abstände) werden nur geprüft, wenn es eine Leiter mit mindestens
  drei Tokens gibt; Farben und Schatten ab zwei.
- Mit eigener Leiter entfallen die allgemeinen Schrift- und Rasterregeln.
- Der Bericht zeigt je Lauf die **Token-Treue** (Anteil der Verwendungen auf Tokens, je Art).

## Baseline: nur Neues melden (umgesetzt)

Ein Bericht mit 40 alten Befunden wird nicht mehr gelesen. Deshalb lassen sich die bekannten
Befunde einfrieren: `--baseline-schreiben baseline.json` speichert je Seite, Gerät, Persona und
Befundart Schwere und Menge. `--baseline baseline.json` markiert danach jeden Befund als 🆕 neu,
⬆ schlimmer (höhere Schwere oder > 10 % mehr) oder bekannt und zählt behobene. `--nur-neu`
blendet bekannte im Bericht aus, `--blockieren` beendet den Lauf mit Fehlercode, wenn ein neuer
oder schlimmerer Befund ab „mittel“ dabei ist. Im UI-Test: `pruefeSeite(page, { baseline })`
liefert `neueBefunde`.

## Barrierefreiheit: axe-core und Fokus-Reihenfolge (umgesetzt)

Statt eigene WCAG-Regeln nachzubauen, läuft axe-core (WCAG 2.2 A/AA, Meldungen auf Deutsch) mit.
Laut Deque findet Automatik gut die Hälfte der Barrierefreiheitsfehler; den Rest braucht es von Hand.
axe-Regeln, die das eigene Modell schon prüft (Kontrast, Namen, Zielgröße), erscheinen nicht doppelt.
Dazu prüft der Fokus-Moment mit zwölf Tab-Schritten, ob der Fokus der Lesereihenfolge folgt
(WCAG 2.4.3); das erkennt axe nicht.

## Momente: vorher und nachher (umgesetzt)

Eine Seite kann im Stand gut aussehen und trotzdem in der Bewegung scheitern. Der Live-Tester
spielt deshalb vier Momente durch, jeweils von einem frischen Seitenstand aus, und speichert
ein Vorher-nachher-Bild (`moment-<name>-….png`):

- **Menü öffnen:** Öffnet es? Meldet der Knopf seinen Zustand (`aria-expanded`)? Schließt Esc?
  Gibt es einen Schließen-Weg? Scrollt der Hintergrund mit? Wie lang und womit wird animiert,
  und hört die Seite auf „Bewegung reduzieren“?
- **Tastatur hoch:** Das Bildfenster wird um 40 % der Höhe verkleinert (wie eine Handytastatur).
  Bleibt das Feld sichtbar, verdeckt eine feste Leiste es, ist der Absenden-Knopf noch da,
  springt das Layout nach dem Schließen?
- **Fokus:** Achtmal Tab; jedes Ziel braucht einen sichtbaren Fokus.
- **Drücken und Darüberfahren** der Hauptaktion: Die Maus verlässt den Knopf vor dem Loslassen,
  es wird nie etwas ausgelöst. Gibt es eine Rückmeldung?

## Neo-Brutalismus und Schattenlogik (umgesetzt)

Der Stil wird erkannt (Neo-Brutalismus, Glas, weich, flach, gemischt). Im Neo-Brutalismus gilt
eine strenge Logik, die der Tester prüft:

- **eine Lichtquelle:** alle harten Schatten in dieselbe Richtung;
- **wenige Stufen:** höchstens drei Versatzlängen, eine Schattenfarbe, volle Deckkraft;
- **eine Randstärke** (höchstens zwei);
- **Höhe passt zur Ebene:** was über allem liegt (Menü, Dialog), hat den größten Schatten;
- **Drücken sinkt ein:** Der Knopf verschiebt sich um genau den Schattenversatz, der Schatten geht
  auf 0. Beim Anheben wächst der Schatten um genau die Hebung.
- Weiche Schatten zwischen harten gelten als Stilbruch.

## Minimal und mächtig (umgesetzt)

Zielbild: ultra-minimal, klar verständlich, trotzdem viele Funktionen. Der Bericht prüft das in
sechs Punkten (schlechtester Stand über alle Läufe):

1. **Wenige Elemente** auf dem ersten Bildschirm (≤ 7 am Handy, ≤ 12 am Desktop; Hick).
2. **Eine Hauptaktion** sticht heraus.
3. **Ruhe:** Unordnung ≤ 3, höchstens drei bunte Farben, Weißraum ≥ 40 %.
4. **Funktionen erreichbar:** Aufgaben gefunden, im Schnitt ≤ 3 Schritte.
5. **Verborgenes auffindbar:** Das Menü öffnet, meldet seinen Zustand, lässt sich schließen.
6. **Klar verständlich:** keine Symbole ohne Namen, keine Fachwörter, gut lesbar.

Für „mächtig“ braucht der Check Aufgaben (`--aufgabe`): Ohne sie bleibt Punkt 4 offen.

## Gelerntes Modell: UIClip (eingefroren seit v3)

`leifui modell -- --einrichten` legt einmalig eine Python-Umgebung an
(`leifui/.venv`, etwa 1 GB mit Modell). Danach bewertet `leifui modell`
die Bildschirmfotos des letzten Laufs mit UIClip (0 bis 1) und nennt die drei wahrscheinlichsten
Mängel. Das Modell ist englisch trainiert und gilt nur als Hinweis (○).

## Mit Claude: Profil, Empfehlungen, Tempo (umgesetzt)

Das Werkzeug arbeitet über einen eigenen MCP-Server (`leifui/src/leifui-mcp.mjs`, ohne
Abhängigkeiten) mit Claude zusammen. Das Projektprofil `leifui.json` hält Designziel,
Zielgruppe, Stil und Schalter; nur vom Menschen bestätigte Felder gelten als gesetzt, alles andere
fragt Claude nach. Die Zielgruppe wird über Alter und Schlüsselwörter den Personas zugeordnet.

Empfehlungen sind bewusst streng: Nutzen = Summe der Befundgewichte, die ein Eintrag löst
(hoch 3, mittel 2, niedrig 1, mindestens 3); Passung = 1 minus Abzüge für Größe und Aufwand,
bei minimalem Designziel stärker (mindestens 0,6); höchstens drei. Ausgeschlossen wird, was
abgelehnt, schon vorhanden (Paket oder Datei), für ein anderes Rahmenwerk oder einen anderen Stil
ist. Zu jedem Eintrag steht, wie es ohne Bibliothek ginge. Installiert wird nie.

Tempo: gemeinsame Messung je Gerät und Adresse, Parallelität (Läufe, Momente, Aufgaben),
Warten auf Ruhe statt fester Zeiten, Cache mit Seiten-Fingerabdruck. Dabei fiel ein alter
Fehler auf: Der erste Eindruck der App wurde nach fester Wartezeit noch am Startbildschirm
gemessen; jetzt wird gewartet, bis die Seite fertig ist (Komplexität 1,7 → 5,7). Die Ladezeit
wird vorab allein gemessen, weil parallele Seiten sie sonst verfälschen.

## Grenzen, die bleiben

- Menschen derselben Altersgruppe unterscheiden sich stärker als die Gruppen untereinander.
- Formulare werden nie ausgefüllt, Käufe und Absenden nie ausgeführt.
- Gefallen ist Geschmack; das Modell kennt nur den Durchschnitt.
- Die Tastatur ist nachgestellt (Bildfenster kleiner), keine echte Bildschirmtastatur.
- Momente prüfen nur das erste Menü, das erste Eingabefeld und die Hauptaktion.
- Grenzwerte für Minimal-Check und Neo-Schattenstufen sind Annahmen.
- Die Ladezeit ist eine einzelne Messung und schwankt mit der Rechnerlast (Leifplanner: 1,5–2,9 s).
- Der Empfehlungskatalog ist klein und von Hand gepflegt; er kennt keine neuen Bibliotheken von selbst.

## Zusammen mit dem Design-Studio: KI-Werkstatt (umgesetzt, Stufe 1)

Das Design-Studio ist jetzt die Oberfläche des Live-Testers; seine manuellen Werkzeuge sind
entfernt. Stelle wählen oder Bereich aufziehen (mit Bild des Ausschnitts), Wunsch und Vorbilder an
Claude, „Ändern“ oder „10 Varianten“. Jede Variante wird mit `pruefeSeite` geprüft (Punkte aus den
Befunden, fester Zufall, Vergleich mit dem unveränderten Entwurf), das Raster sortiert danach.
„Prüfen“ zeigt Befunde als nummerierte Markierungen in der Vorschau; ein Klick macht den Befund
zum Wunsch. Code: `werkzeuge/design-studio-pruefung.mjs`, `design-studio-werkstatt-regeln.mjs`,
`design-studio/oberflaeche/werkstatt.js`; Bedienung in `dokumentation/entwicklung/design-studio.md`.
Offen aus dem Endziel: Prüfung über alle Seiten (Erkunder), MCP-Wünsche an einen laufenden Chat,
beliebige Adressen statt nur Leifplanner, native Apps, Herauslösen.

## Von guten Apps lernen: Vorbilder (umgesetzt, Stufe 1)

Problem: Die ersten Läufe gaben YouTube und Wikipedia viel Rot. Manche Heuristiken (Unruhe, keine
Hauptaktion, Ausgewogenheit, Fluchtlinien, Farblosigkeit …) messen offenbar Geschmack, nicht Fehler.
Lösung: `leifui vorbilder` prüft eine Liste gut gestalteter öffentlicher Seiten
(`testpersonen/vorbilder.json`: YouTube, GOV.UK, Stripe, Apple, Linear, GitHub; Wikipedia ist ausgelassen: nützlich, aber nach Urteil des Nutzers keine schöne App),
jede einzeln mit Zeitlimit, und schreibt `testpersonen/vorbilder-gelernt.json`:

- **Üblich bei guten Apps**: Befundarten, die auf mindestens der Hälfte der Vorbilder vorkommen. Sie
  werden in jedem Lauf eine Stufe leiser, bekommen die Sicherheit „Hinweis“ und den Beleg „auch bei
  5 von 8 guten Apps, z. B. YouTube“. Objektiv messbare Verstöße (`barriere-*`, Kontrast, fehlende
  Namen, Zielgröße, Überlauf, Ladezeit, Fokus, Aufgaben) werden nie abgeschwächt: Dass auch YouTube sie hat,
  macht sie nicht gut.
- **So sind gute Apps**: Mediane je Gerät (Bedienelemente, Hervorhebungen, bunte Farben, Unordnung,
  Weißraum, Farbigkeit, Komplexität). Der Bericht zeigt deutliche Abweichungen („Im Vergleich zu
  guten Apps“, Faktor ≥ 1,5 oder ≤ 0,5) als Anhaltspunkt, nicht als Urteil.

Gelernt wird ohne bereits Gelerntes (`LEIFUI_OHNE_VORBILDER=1`), sonst verstärkte es sich selbst.
Tests der Regeln selbst rufen `bewerten(..., { vorbilder: null })` auf, damit sie nicht vom Lernstand abhängen.

**Ergebnis des ersten Lernlaufs (12/2026, Persona sara-30, Handy und Desktop, 6 Seiten, 12 Läufe):**

- Üblich (ab 3 von 6 Seiten) und damit künftig eine Stufe leiser: `unausgewogen` (6/6),
  `lesbarkeit`, `token-abstand` (je 5/6), `fachwoerter`, `nur-symbol`, `farblos`,
  `gewohnheit-navigation`, `knoepfe-uneinheitlich`, `zu-viele-hervorhebungen` (je 4/6),
  `token-radius`, `token-schrift`, `unruhe`, `animation-langsam` (je 3/6). Alles Geschmack,
  Gewohnheit oder zielgruppenabhängige Lesbarkeit; keine objektive Art.
- Nicht üblich, obwohl häufig: `zielgroesse` lag bei 5 von 6 Seiten vor. Sie zählt seit diesem Lauf
  als objektiv (am Desktop WCAG 2.2, 2.5.8: 24 px) und wird nie abgeschwächt. `kontrast` (3/6) ist
  ebenfalls objektiv. `keine-hauptaktion` und `viele-fluchtlinien` blieben unter der Schwelle.
- Normwerte (Median): Handy 9,5 Bedienelemente auf dem ersten Bildschirm, 2 hervorgehoben,
  2 bunte Farben, Unordnung 2,13, Weißraum 0,70; Desktop 25,5 Bedienelemente, 2,5 hervorgehoben,
  2 bunte Farben, Unordnung 1,81, Weißraum 0,84; Farbigkeit 3,05 und Komplexität 6,1 von 9.
- Laufzeit in der Cloud: YouTube 13 s, GOV.UK 11 s, Stripe 32 s, Apple 22 s, Linear 10 s,
  GitHub 26 s, zusammen etwa 2 Minuten (Linear schwankte zwischen 10 und 37 s). In der Cloud
  braucht der Lauf freigegebene Hosts (Seiten und ihre Bild- und Schrift-Server, bei YouTube am
  Handy auch `m.youtube.com`) und `LEIFPLANNER_BROWSER=/opt/pw-browsers/chromium`; einzelne
  Werbe- und Mess-Server blieben gesperrt, das ändert die Gestaltung kaum.
- Leifplanner lokal danach: 15 Befunde abgeschwächt (z. B. Farbigkeit, fehlende Navigation unten,
  zu viele Hervorhebungen); „Im Vergleich zu guten Apps“ zeigt vor allem deutlich weniger
  Bedienelemente auf dem ersten Bildschirm und keine bunten Farben auf `/landing`.

**Absturzschutz:** Stürzt eine Seite in Chromium ab („Page crashed“), meldet der Tester das sofort
(`testpersonen-absturz.mjs`: Wächter auf `crash` jeder Seite und `disconnected` des Browsers), bricht
offene Aufträge ab, räumt mit Zeitlimit auf und endet mit Exit 1. Zusätzlich hat jeder Auftrag ein
Zeitlimit (`--auftrag-limit`, Standard 120 s). Test ohne Netz: `test/testpersonen-absturz.test.mjs`
mit `test/helfer/playwright-absturz.mjs` (lässt Seiten abstürzen und danach hängen).

Grenzen: sechs Seiten sind wenig; eine Persona; Duolingo bleibt ausgelassen (stürzt in Chromium ohne Fenster ab; der Tester endet jetzt aber sofort mit Fehlermeldung); Seiten ändern sich, die Datei trägt deshalb einen Stand. Fremde Seiten
werden nur gelesen (keine Anmeldung, keine Aufgaben, keine Eingaben), Bilder bleiben im Berichtsordner.
Bei fremden Adressen laufen ohne `--aufgabe` keine Aufgaben mehr (die Persona-Aufgaben sind
Leifplanner-Aufgaben).

## Eigenständiges Paket (Stufe 1 der Ablösung, 12/2026)

Ziel des Nutzers: ein offenes Werkzeug, das Leute über KI und Suche finden, das jede App nach vorn
bringt und vor allem dem Leifplanner dient; nutzbar direkt in Claude Code, Codex und Gemini CLI.

- **Ort:** `leifui/` im Leifplanner-Repo, ohne Leifplanner-Pfade: `src/` (Code), `daten/`
  (Personas, Vorbilder, Gelerntes, Kalibrierung, Beispiele), eigene `package.json`
  (`leifui-tools`, MIT, Befehl `leifui`). Später ein Schritt ins eigene Repo; öffentlich erst auf
  ausdrücklichen Auftrag.
- **Projektbezug nur über `leifui.json`:** `berichte` (Standard `.leifui/berichte`), `lokal`
  (Ordner, Seiten, Start ohne Server), dazu Designziel, Stil, Zielgruppe. Der Leifplanner setzt
  `berichte: werkzeuge/berichte` und `lokal.ordner: anwendung`. `--ordner <dir>` prüft beliebige
  Dateien ohne Profil; Persona-Aufgaben laufen dann nur mit `--aufgabe`.
- **KI-Anbindung:** ein MCP-Server (`leifui mcp`) für alle: `claude mcp add`, `codex mcp add`,
  Gemini CLI als Erweiterung (`gemini-extension.json`, `GEMINI.md`).
- **Umgebung:** `LEIFUI_BROWSER`, `LEIFUI_AUSGABE`, `LEIFUI_PROJEKT`, `LEIFUI_PLAYWRIGHT_MODULE`
  (die alten `LEIFPLANNER_*`-Namen gelten weiter).

Noch offen (nächste Stufen):
1. **Android nativ – Stufe 1 umgesetzt:** `leifui android --paket <id>` startet die App per `adb`,
   holt Bedienbaum (`uiautomator dump`) und Bildschirmfoto (`screencap -p`) und bewertet mit
   denselben Regeln (Einheit dp = CSS-px): Zielgröße, fehlende Namen (wie TalkBack vorliest),
   Kontrast (aus dem Foto geschätzt, Markierung „geschaetzt“), Lesbarkeit, Fachwörter, Daumenzone.
   Ohne Gerät: `--dump datei.xml [--bild datei.png] [--dichte 420]`. Code: `src/android-regeln.mjs`
   (rein), `src/android-pruefung.mjs` (adb). Noch offen: am echten Gerät erproben; Schriftgröße
   (liefert uiautomator nicht); Gestaltung und erster Eindruck aus dem Foto; mehrere Bildschirme
   durchgehen und bedienen (Maestro oder Appium); Compose-Apps ohne Semantik zeigen kaum Knoten.
2. **KI-Werkstatt** (Design-Studio) ins Paket holen; sie ist eng mit dem Leifplanner verflochten
   (Designs, App-Stand, Verknüpfung) und braucht eine Schnittstelle „Projekt-Adapter“.
3. **Windows-Apps** (UI Automation), danach iOS/macOS, falls machbar.
4. Persona-Aufgaben in `daten/personas.json` sind noch Leifplanner-Aufgaben; künftig aus
   `leifui.json` („aufgaben“) je Projekt.
5. Befehls- und Dateinamen sind deutsch; für ein internationales Publikum später englische
   Oberfläche und Anleitung zusätzlich.

## Endziel (vom Nutzer gewollt, teilweise umgesetzt)

1. **Alle App-Arten:** Web, hybrid und nativ (Android-Emulator mit Appium oder Maestro; iOS nur
   auf einem Mac). Wie ein Mensch bedienen und jeden Bereich selbst finden (Erkunder mit
   Bildschirm-Fingerabdruck). Über die ganze App prüfen: einheitlicher Stil, sinnvolle Farben (Rot
   nur für Gefahr, Akzent nur für die Hauptaktion), Kontrast hell und dunkel.
2. **Ändern ohne selbst zu gestalten:** Ansicht „KI-Werkstatt“ im Design-Studio. Dort einen Bereich
   in der Live-Vorschau auswählen oder aufziehen und ein Referenzbild und/oder einen Prompt
   angeben; das geht als Nachricht an Claude. Claude erzeugt viele Varianten (z. B. 10) im Raster
   zum Vergleichen, mit „mehr wie diese“ und Wechsel zwischen Bereichen. Befunde des Live-Testers
   erscheinen als Markierungen in der Vorschau, und jede Variante wird automatisch nachgeprüft.
   Wünsche gehen auch über den MCP-Server `leifui-live` an einen laufenden Claude-Chat.
3. **Öffentlich auf GitHub:** vom Leifplanner gelöst (eigenes Paket oder Repo, keine
   Leifplanner-Pfade, kein Testdaten-Server, keine privaten Daten), freie Lizenz. Abhängigkeiten nur
   mit verträglichen Lizenzen; Stagewise ist AGPL, davon also nur Ideen übernehmen.
   Veröffentlicht wird nur auf ausdrücklichen Auftrag.
4. **Auf Bestehendem aufbauen:** vorhandenen offenen Code nutzen statt nachbauen (Playwright,
   axe-core, Appium/Maestro, Onlook, tweakcn, BackstopJS/Lost Pixel, UIClip). Vor jeder Stufe
   recherchieren, was es schon gibt.

Reihenfolge: KI-Werkstatt mit 10 Varianten → Befunde im Studio und Erkunder → Bereich aufziehen,
MCP-Wünsche, beliebige Adressen → native Apps → Herauslösen und GitHub. Für das Herauslösen schon
jetzt: neue Module ohne Leifplanner-Pfade schreiben. Der Projektstamm kommt aus `LEIFUI_PROJEKT`,
das Profil aus `leifui.json`.

## Nächste Schritte

1. Weitere echte Tests: 4 Personen 16 bis 24 Jahre am Handy, die Leifplanner nicht kennen.
2. Android-Modus mit angeschlossenem Gerät oder Emulator prüfen.
3. Befunde aus der App beheben: sichtbarer Hilfe-Weg, Name für die Erledigt-Checkbox.
4. Appium-Adapter für rein native Apps.
5. Nach 5 Personen je Gruppe: Komplexität und Überfliegen-Zeit kalibrieren.
6. Bedienbarkeit messen und den Schwarm aufbauen: [BEDIENBARKEIT-KONZEPT.md](BEDIENBARKEIT-KONZEPT.md), Abschnitt 9.
