# Testnutzer-Schwarm ausbauen: ohne menschliche Kalibrierung

Stand 30.12.2026. Grundlage: `leifui` (Branch `feat/raum-und-knopflogik`, 3.11.0) und das App-Modul im Leifplanner. Schritt 1 (Messlatte) ist umgesetzt: `leifui messlatte`.

**Ziel:** Ein Schwarm unterschiedlicher simulierter Menschen findet tote Winkel. Parallele Versionen der App treten gegeneinander an, die besser bedienbare gewinnt.

## 1. Was heute bremst

| Lücke | Beleg | Folge |
|---|---|---|
| Alterspersonas sind Klone. Nur Jonas und Sara haben eine eigene Denkweise; Streuung und Schrittlimit sind sonst gleich | nachgerechnet: Stufe `standard` (6 Alter) und `tief` (7 Alter) ergeben je **3** verschiedene Tester; `entdecken-regeln.mjs:70`, `testpersonen-regeln.mjs:44` | „65 Jahre“ = „12 Jahre“; „2 Tester bestätigen“ kann zweimal derselbe sein |
| Tester sehen mehr als Menschen: `aria-label` zählt als sichtbarer Name | `entdecken.mjs:47` | Symbol-Knöpfe ohne Text wirken beschriftet |
| Getippt werden kann nur, was als Bedienelement in der Liste steht (höchstens 40) | `entdecken.mjs:31-69` | kein Fehlgriff auf Karten, Überschriften, Bilder |
| Nur Tippen, Schreiben, Taste, senkrecht wischen, Zurück | `entdecken-regeln.mjs:7` | die Gesten im Kalender (quer wischen, halten, ziehen, zwei Finger) kann kein Tester ausführen |
| Ohne `--aufgaben` laufen nur die ersten 2 von 10 Aufgaben (`tief`: 5) | `schwarm.mjs:201` | 8 Aufgaben bleiben im Standardlauf unberührt |
| Gedanken der Tester werden nicht ausgewertet; Befunde kommen nur aus Messsignalen, Vorschläge sind feste Textbausteine | `schwarm-regeln.mjs:111` | Missverständnisse und falsche Erwartungen gehen verloren |
| Aufgaben nennen App-Wörter („Eine Aufgabe … anlegen“) | `vergleich-apps.mjs:13` | der Weg ist halb vorgesagt |
| Ein Datenstand, Standardschrift, hell, online, ohne Unterbrechung | keine Einstellung dafür im Tester | ganze Zustände fehlen |

## 2. Messlatte statt Menschen (zuerst bauen)

Ohne Vergleichswert lässt sich nicht sagen, ob ein „besserer“ Tester wirklich besser ist.

- **Fehlerbibliothek:** bekannte Bedienfehler absichtlich einbauen (per CSS/JS-Überlagerung, wie heute `LEIFUI_ENTWURF_CSS`). Jeder Fehler nennt Stelle und erwartetes Signal.
- **A/A-Lauf:** dieselbe App zweimal. Jeder „Unterschied“ ist ein Fehlalarm.
- **Kennzahlen je Tester-Aufstellung:** Trefferquote, Fehlalarme, Kosten je Treffer.
- **Prüfsatz:** Die Hälfte der Fehler wird nie zum Einstellen benutzt.
- **Regel:** Eine Tester-Änderung zählt nur, wenn die Trefferquote im Prüfsatz steigt (oder gleich bleibt bei weniger Kosten) und die Fehlalarme nicht steigen.

Start mit 8 Fehlern, jeder einem Finder zugeordnet:

| Eingebauter Fehler | muss finden |
|---|---|
| Beschriftung weg, nur Symbol | Aufgabenlöser |
| Hauptknopf oben links, 6 mm | Motorik und Regeln |
| Fachwort statt Klartext | Aufgabenlöser |
| Rückmeldung nach Speichern entfernt | Erwartungsabgleich |
| Zurück verlässt die App statt das Blatt | Zurück-Nutzer |
| Eingabe weg nach Neuladen | Unterbrochene |
| Knopf abgeschnitten bei Schrift 200 % | Großschrift |
| Zwei Symbole nicht auf einer Höhe | Nörgler |

### Erste Messung (31.12.2026)

Heutiger Schwarm (3 Tester je Fassung, Sonnet, ohne Vorwissen): **3 von 8** eingebauten Fehlern gefunden (von 6 sichtbaren: 3), **0 von 8** A/A-Vergleichen Fehlalarm, 3,02 USD für 42 Läufe.

| Eingebauter Fehler | Ergebnis | Warum |
|---|---|---|
| Startknopf 6 mm klein oben links | gefunden | Schritte 2 → 11, eine Testperson gab auf |
| Getippter Text verschwindet | gefunden | Schritte 4 → 6, zweimal getippt |
| Keine Bestätigung nach dem Speichern | gefunden, teils Zufall | zwei Tester nahmen schon im ersten Schritt (gleiches Bild) einen anderen Weg |
| Startknopf nur noch Symbol | nicht gefunden | Tester lesen den unsichtbaren `aria-label` |
| Fachwort „Trigger-Policy“ | nicht gefunden | am Glockensymbol erraten; der Zweifel wird nicht gemeldet |
| „Zurück“ verlässt die App | nicht gefunden | auf dem geraden Weg drückt niemand „Zurück“ |
| Große Schrift, schiefe Kopfzeile | unsichtbar | kein Tester dafür |

Kein Treffer nennt die Stelle, alle zeigen nur, dass die Aufgabe schlechter lief. Bei 3 Testern kann ein Treffer Zufall sein.

## 3. Testnutzer, die sich wie Menschen verhalten

**Sehen und handeln**
- Liste enthält nur sichtbaren Text; Symbole heißen „Symbol ohne Text“. Ein Teil der Tester bekommt nur das Bild.
- Tippen auf beliebige Koordinaten; dazu quer wischen, halten, ziehen, zwei Finger, warten (als echte Touch-Ereignisse).

**Persona als Grenze im Code, nicht nur als Satz im Prompt** (Werte aus `EVIDENZ.md`, sonst als Annahme markiert)

| Grenze | Umsetzung |
|---|---|
| Sehen | Bild weichzeichnen, Kontrast senken, Farbschwäche; Systemschrift 130–200 % |
| Lesen | Überflieger bekommen lange Texte nur angeschnitten |
| Gedächtnis | nur die letzten 2–3 Schritte im Verlauf |
| Motorik | Streuung und Hand je Persona, unterwegs mehr |
| Geduld | Schritt- und Zeitbudget je Persona |
| Gewohnheit | die vorhandenen `gewohnheiten` in den Auftrag übernehmen |

**Ziele in Alltagssprache:** 4 Formulierungen je Aufgabe ohne App-Wörter („Heute darfst du die Milch nicht vergessen“).

**Erwartungsabgleich:** vor jeder Handlung `erwartung`, beim nächsten Schritt „eingetreten: ja/teils/nein“. Gleicher KI-Aufruf, kaum Mehrkosten. Neue Befundart **Überraschung**.

## 4. Schwarm gegen tote Winkel

| Rolle | sucht | KI nötig |
|---|---|---|
| Aufgabenlöser (Alter, Gerät, Vorwissen) | Wege, Wörter | ja |
| Entdecker ohne Auftrag („Was kann man hier tun?“) | versteckte, unverstandene Funktionen | ja |
| Chaot: Doppeltipp, Zurück beim Speichern, Drehen, 500 Zeichen, Emoji, unmögliches Datum | Absturz, Datenverlust, Doppeleinträge | nein |
| Unterbrochene: App weg, neu laden, mitten in der Aufgabe | verlorene Eingaben | teils |
| Nörgler: prüft jedes erreichte Bild | Ausrichtung, Uneinheitliches, Abgeschnittenes (`ausrichtung`, `raum` sind vorhanden) | Stichproben |
| Nur Tastatur / Screenreader | unbeschriftet, unerreichbar | teils |

**Zustände als Achse für alle Rollen:** leeres Konto, 500 Einträge, offline, langsames Netz, dunkel, Großschrift, Querformat, linke Hand.

**Abdeckungskarte (macht tote Winkel zählbar)**
- Soll: Bildschirme aus dem Erkunder, Funktionen aus dem Aktionsregister der App, Liste der Gesten.
- Ist: je Lauf Bildschirm-Abdruck und berührte Elemente.
- Bericht: „nie gesehen“ und „gesehen, nie benutzt“.
- Für jede Lücke entsteht automatisch ein Alltagsziel für die nächste Runde. So erweitert sich der Schwarm selbst.

**Wann ist genug getestet?** Zwei unabhängige Gruppen (anderes Modell oder andere Rolle) finden `n1` und `n2` Probleme, davon `m` gemeinsam. Geschätzt gibt es `n1·n2/m` Probleme insgesamt (Fang-Wiederfang). Die Differenz zu den gefundenen ist der Rest. Bei ähnlichen Testern ist das eine Untergrenze, bei sehr kleinem `m` unbrauchbar. Stopp, wenn der Rest klein ist und zwei Runden nichts Neues bringen.

## 5. Parallelversionen als Turnier

1. Top-Befunde werden Hypothesen („Beschrifteter Plus-Knopf wird von Neulingen gefunden“).
2. Je Befund 2–3 Varianten, jede in eigenem Git-Worktree mit eigenem Port (`LEIFUI_VERGLEICH_PORT` gibt es schon).
3. **Gepaart messen:** gleiche Tester, gleiche Seeds, `--speicher an`. Gleiches Bild ergibt die gleiche Antwort ohne neue Kosten; Unterschiede kommen dann aus der Änderung.
4. **Ausscheiden:** billige Tester streichen die schlechtere Hälfte, der Rest bekommt mehr Wiederholungen.
5. **Finale:** Sieger gegen Ist-Stand, frisch ohne Speicher, mit Personas, Aufgaben und Modell, die vorher nicht benutzt wurden.
6. **Sperre:** Kernaufgaben nicht schlechter (`leifui verbesserung`), Regeln grün, keine neuen Befunde.
7. Ergebnis: Patch mit Vorher/Nachher-Bildern. Übernehmen bleibt deine Entscheidung; danach ist der Sieger die neue Basis.

Rangfolge ohne Gesamtnote: Erfolg, dann Fehler und Überraschungen, dann Schritte und Daumenweg. Wörter je Bildschirm als Gegengewicht, weil eine KI mehr Text liest als ein Mensch.

## 6. Kosten: Trichter

| Stufe | Womit | Wofür |
|---|---|---|
| 0, kostenlos | Regeln, Chaot, Erkunder, Heuristik-Personas | Masse |
| 1, kostenlos | `qwen3-vl:4b-instruct` lokal (ist installiert) | viele Tester, wenn es die Messlatte besteht |
| 2, günstig | Haiku; optional Gemini gratis (nur Demodaten, Skript kann bisher nur Text) | zweite unabhängige Meinung |
| 3, teuer | Sonnet | nur Streitfälle und Finale |

Zum Vergleich: Ein `standard`-Lauf mit Sonnet schätzt der Code auf rund 6 USD Gegenwert, höchstens rund 14 (`schwarm-regeln.mjs:78-80`).

## 7. Reihenfolge

| Schritt | Inhalt | fertig, wenn |
|---|---|---|
| 1 | Messlatte: 8 Fehler, A/A | Trefferquote und Fehlalarme des heutigen Schwarms stehen im Bericht |
| 2 | Sofortfehler: verschiedene Personas, nur Sichtbares, alle 10 Aufgaben | 6 Alter ergeben 6 verschiedene Tester; neu gemessen |
| 3 | Koordinaten-Tipp, Alltagssprache, Erwartungsabgleich | Trefferquote im Prüfsatz höher, Fehlalarme nicht |
| 4 | Chaot, Unterbrochene, Zustände, Abdeckungskarte | Bericht listet unberührte Stellen |
| 5 | Gesten, Wahrnehmungsfilter, lokales Modell, Modell-Mischung | Gesten im Kalender getestet; Trichter läuft |
| 6 | Turnier | eine absichtlich schlechte Variante verliert, ein bekannter Fix gewinnt, ohne Eingriff |

Werkzeug nach `leifui`, App-Eigenes (Fehler, Zustände, Aufgaben) in den Leifplanner. In `leifui` ist ein PR offen und andere Chats arbeiten dort, also in eigenem Worktree.

## 8. Grenze

Der Schwarm zeigt, **wo** etwas hakt und **welche Fassung** besser abschneidet. Er sagt nicht, wie viele echte Menschen scheitern würden. Eine Studie mit simulierten Nutzern in Dialogaufgaben (nicht Oberflächen) fand Abweichungen von bis zu 9 Prozentpunkten je nach simulierendem Modell und systematisch falsche Erfolgsquoten ([Seshadri u. a. 2026](https://arxiv.org/abs/2601.17087)). Die Messlatte belegt nur, dass bekannte Fehlerarten gefunden werden.

Ähnliche Ansätze: [AgentA/B](https://arxiv.org/abs/2504.09723) (A/B-Tests mit KI-Personas), [UXAgent](https://arxiv.org/pdf/2502.12561) (Usability-Tests mit KI-Personas). Beide verstehen sich als Ergänzung, nicht als Ersatz für Menschen.
