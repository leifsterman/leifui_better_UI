# LeifUI – messen, wie gut sich eine App bedienen lässt

LeifUI misst für jede wichtige Aufgabe einer App, wie viel Mühe sie macht: **Taps, Daumenweg in echten
Millimetern, Umgreifen beim einhändigen Halten, Umwege, zu kleine Ziele, Taps ohne Wirkung und die
geschätzte Zeit (KLM).** Ein echter Browser wird wie mit dem Daumen über Koordinaten bedient; jeder Weg
wird mit dem kürzesten bekannten Weg derselben Aufgabe verglichen, und eine Sperre verhindert, dass
Wege schlechter werden. Konzept und Ausbaustufen: [BEDIENBARKEIT-KONZEPT.md](BEDIENBARKEIT-KONZEPT.md).

Dazu gehören weiterhin die Regelschicht (WCAG 2.2, APCA-Kontrast, Zielgröße, Token-Treue), simulierte
Testpersonen von 12 bis 90 Jahren und ein MCP-Server für Claude, Codex und Gemini.
Hintergrund der Regeln und Personas: [KONZEPT.md](KONZEPT.md) · Quellen und Formeln: [QUELLEN.md](QUELLEN.md).

Ab v3.8 vereint LeifUI den **Bedienbarkeits-Kern** (`bedienung`, `vergleich`, `entdecken`, `schwarm`, `verbesserung`, `abgleich`), **Studio v2 Dual-Emulator** (`leifui ui` inkl. eingebauter Demo-App), **3-Achsen-Varianten & Zielprofile** (`leifui varianten`, `leifui ziele`), den **Konzept-/Soll-Kreislauf** (`leifui konzept`, `leifui soll`) sowie freie KI-Anbieter-Wahl (**Claude Code, Codex CLI, Gemini CLI** oder 100 % offline Regeln). Früheres ML-/GPU-Training (UIClip, Goldset-Regression, Colab-GPU-Skripte) bleibt eingefroren im Git-Verlauf bis `d116b9e`.

## Bedienbarkeit einer Aufgabe messen

```js
import { bedienRekorder, kontextFuer } from "leifui-tools/bedienung-browser";
const page = await (await browser.newContext(kontextFuer("handy"))).newPage();
const r = await bedienRekorder(page, { geraet: "handy" });
await r.tippe(page.getByRole("button", { name: "Neue Aufgabe" }));
await r.eingeben(page.getByLabel("Titel"), "Milch kaufen");
await r.taste("Enter");
r.kennzahlen(); // Taps, daumenwegMm, umgreifen, fehltaps, scrollBildschirme, eingabeZeichen, klmSekunden, tapListe
```

- Der Rekorder scrollt nie heimlich; liegt ein Ziel außerhalb, wischt er sichtbar und zählt den Weg.
- `sperrePruefen(baseline, aktuell)` meldet jede schlechtere Kennzahl, `berichtMd` und `daumenkarteSvg` zeigen das Ergebnis.
- Geräte mit echten Maßen: `handy` (390 × 844 px = 64,6 × 139,8 mm), `handy-klein`, `handy-gross`, `pixel-8`.
- Im Browser gemessen werden auch Wartezeit je Tap, Layout-Sprünge (wie Cumulative Layout Shift) und Sackgassen (neue Ansicht ohne sichtbaren Ausweg und ohne Verlaufseintrag). Vor der ersten Aktion lernt der Rekorder 0,5 s lang, was sich von selbst bewegt (Dauer-Animationen, Uhren); das zählt weder als Reaktion noch als Warten.
- Alle Modellwerte (Daumenzonen, Fehlerquote, KLM) stehen mit Quelle in `ANNAHMEN` und im Bericht; die Belege und Evidenzstufen in `EVIDENZ.md`.

## Konzept verbessern (Kreislauf)

```
leifui konzept doku/konzept.md             # Runde bewerten (Design, Benutzer, Charakter, Konsequenz), Auftrag für deine KI
leifui konzept doku/konzept.md             # nach der Überarbeitung erneut: Vergleich mit der letzten Runde, weiter oder fertig
leifui konzept doku/konzept.md --autonom   # LeifUI überarbeitet selbst (--runden 3 --ziel 4 --ohne-ki --schreiben)
```

Je Ebene zwei Quellen: Struktur-Regeln (Text, wiederholbar) und ein KI-Urteil mit Rubrik (Zitat, Problem, Vorschlag). Eine Runde wird
verworfen, wenn eine Ebene um mehr als 0,4 fällt (kein Ausgleich zwischen Ebenen). Entscheidungen, die dem Autor gehören, bleiben als
„OFFEN: …“ im Text, statt geraten zu werden. Im MCP: `leifui_konzept`. Zustand: `.leifui/konzept/<name>/`. Die Datei bleibt unverändert, außer mit `--schreiben`.
Schutz und Rauschen: **Inhaltsschutz** verwirft eine Runde, wenn über 30 % der Überschriften oder Zahlenwerte (mit Einheit) verloren gehen; fehlende Eigennamen
werden gemeldet. `--urteile 2` holt mehrere unabhängige KI-Urteile und mittelt sie (autonom Standard 2; `Streuung` je Ebene im Ergebnis). `--ebenen design,charakter`
lässt nur diese Ebenen zählen. `--soll` zieht die prüfbaren Sollwerte (Zielgröße, Kontrast, Dauer …) als `soll.json`; die beste Fassung schreibt sie automatisch mit.
Kreis schließen: `leifui soll doku/konzept.md --url http://localhost:5173` (oder `--sitzung`) misst die gebaute Oberfläche gegen diese Sollwerte
(kleinstes Bedienziel, kleinste Schrift, kleinster Textkontrast nach WCAG, Ladezeit) und nennt je Verstoß ein Beispielelement. MCP: `leifui_soll`.
Grenze: Dieselbe KI bewertet und schreibt; die Noten sind Orientierung, kein Beweis. Ob höhere Noten zu besseren Produkten führen, ist nicht gemessen.

## Impeccable als Basis

`leifui basis` nimmt [Impeccable](https://impeccable.style) von Paul Bakaus als Grundlage und setzt die Messungen von LeifUI darauf.
In LeifUI steckt kein Code von Impeccable: Der Befehl startet das unveränderte Original von npm (`npx impeccable@4 detect`), die Downloads gehen also an das Originalprojekt.
Jeder Bericht nennt Urheber, Lizenz und Quelle. Messen beide dasselbe Thema, zählt die Messung von LeifUI. Fällt Impeccable aus (z. B. offline), läuft LeifUI trotzdem, der Befehl endet aber mit Exit 1.

Den vollständigen Design-Skill richtet man direkt beim Original ein: `npx impeccable install`. Wer ihn nützlich findet, gibt [pbakaus/impeccable](https://github.com/pbakaus/impeccable) einen Stern.
Impeccable steht unter Apache-2.0. LeifUI ist ein eigenständiges Projekt und weder mit Impeccable verbunden noch von dort empfohlen.

## Mit anderen Apps vergleichen

```bash
leifui vergleich --app meine-app.mjs                     # eigene App im selben Lauf, 5 Wiederholungen
leifui vergleich --app meine-app.mjs --geraete handy,pixel-8 --haende rechts,links --wiederholungen 7
leifui vergleich --hosts                                 # Hosts, die das Netz erlauben muss
```

- Misst dieselben Kernaufgaben (`aufgabe-anlegen`, `aufgabe-abhaken`) in frei zugänglichen Web-Apps ohne Anmeldung (`src/vergleich-apps.mjs`: Super Productivity, TodoMVC) und in der eigenen App.
- Gleiche Bedingungen für alle: derselbe Browser, dieselben Geräteprofile und Hände, dieselbe Zahl Wiederholungen (Standard 5), jede in einem frischen Kontext; die Reihenfolge der Apps rotiert je Wiederholung; Netzregel `app` lässt nur die Hosts der jeweiligen App zu (HTTP und WebSocket), Werbung und Statistik Dritter werden abgewiesen. Die Bedingungen stehen im Bericht.
- Eigene App als Modul (`--app`): Standard-Export `{ id, name, hosts, aufgaben, oeffnen(page) | url + bereit(page), starten?() }`; `starten` darf einen lokalen Server hochfahren und gibt eine Stopp-Funktion zurück. Ein alter `kennzahlen.json`-Bericht (`--eigene`) ist nur Orientierung und wird so markiert.
- Bericht `bericht.md` und `vergleich.json` unter `<berichte>/vergleich`: je Gerät, Hand und Aufgabe eine Tabelle mit Median und Spannweite, bester Median fett. Rückstände der eigenen App nur, wenn sie über der Toleranz liegen und belastbar sind: Modell-Kennzahlen ohne Streuung über mehrere Läufe, gemessene Kennzahlen (Warten, Springen) mit exaktem Mann-Whitney-U-Test p < 0,05, dazu Cliffs δ als Effektstärke. Nicht belastbare Abstände stehen getrennt („mehr Wiederholungen nötig“). Keine Gesamtnote.
- Eine App wird nur aufgenommen, wenn sie ohne Konto nutzbar ist und die Aufgabe dort Kernfunktion ist. Kann eine App einen Teil des Ziels nicht (z. B. kein Datum), steht das als Hinweis unter der Tabelle.

## Testpersonen finden den Weg selbst

```bash
leifui entdecken --app meine-app.mjs --personen jonas-18,sara-30 --aufgaben aufgabe-anlegen
leifui entdecken --apps todomvc-react --wiederholungen 3 --modell sonnet
```

- Eine KI-Testperson (Persona aus `daten/personas.json`, Claude Code über `claude -p`, lokale Anmeldung, ohne Werkzeuge) bekommt nur das Nutzerziel, nicht den Weg. Sie sieht den Bildschirm als Bild mit nummerierten Bedienelementen und deren Liste (Rolle, Name, Lage, Größe in mm) und wählt je Schritt eine Handlung: tippen, eingeben, Taste, wischen, zurück, fertig oder aufgeben.
- Ausgeführt wird jede Handlung mit dem Bedien-Rekorder; der Tap streut mit der Fingerungenauigkeit der Persona um den Zielpunkt (reproduzierbar über `--seed`), daher entstehen echte Fehltaps. Ob das Ziel erreicht ist, entscheidet der App-Zustand (`erfolg`), nicht die KI.
- Bericht `<berichte>/entdecken/bericht.md`: je App und Aufgabe Erfolgsquote, Schritte, Taps, Fehltaps, Taps ohne Wirkung, Wirkungsgrad gegen den Idealweg; bei Umwegen und Abbrüchen der ganze Verlauf mit den Gedanken der Testperson. Die Bilder jedes Schritts liegen unter `schritte/`.
- Die Testperson erfährt das Datum, das die App selbst kennt (Testaufbauten stellen die Uhr oft fest).
- Kosten je Schritt meldet Claude Code; die Summe steht im Bericht (Größenordnung bisher rund 0,05 USD je Schritt mit sonnet).
- Grenze: KI-Verhalten ist ein Hinweis auf Hürden (○), kein Ersatz für Menschen. Wie gut es echtes Verhalten trifft, klärt die Kalibrierung (Phase 5).

## Paralleler Tester-Schwarm

```bash
leifui schwarm --app meine-app.mjs --stufe smoke --trocken      # Matrix und geschätzte Kosten prüfen
leifui schwarm --app meine-app.mjs --stufe smoke --parallel 3   # 6 Läufe parallel
leifui schwarm --app meine-app.mjs --stufe standard --bestaetigen
```

- Führt dieselben autonomen Testpersonen (`entdecken`) parallel in frischen Browser-Kontexten über Stufen aus: `smoke` (6 Tester), `standard` (24 Tester, nur mit `--bestaetigen`), `tief` (60+ Tester, nur mit `--bestaetigen`).
- Vor dem Lauf zeigt `--trocken` (und im MCP `leifui_schwarm`) die Matrixgröße und das geschätzte KI-Budget.
- Der Auswerter (`src/schwarm-regeln.mjs`) fasst Befunde über unabhängige Tester zusammen („n von N“): ab 2 Testern als `◐ Schwarm` mit Priorität aus Häufigkeit × Schwere × Aufgaben-Wichtigkeit, Einzelbeobachtungen getrennt als `○ Hinweis`; nicht in den gesehenen Elementen vorkommende Zitate werden unter „Nicht belegt“ getrennt.
- Bericht `<berichte>/schwarm/bericht.md`, Rohdaten `schwarm.json` und aggregierte Daumenkarten unter `karten/*.svg`.

## Messlatte: Was findet der Schwarm?

```bash
leifui messlatte --app meine-app.mjs --fehler fehler.mjs --nachweis      # wirkt jeder eingebaute Fehler? (ohne KI)
leifui messlatte --app meine-app.mjs --fehler fehler.mjs --trocken       # Plan und Kostenschätzung
leifui messlatte --app meine-app.mjs --fehler fehler.mjs --bestaetigen --basis        # erst nur die saubere App
leifui messlatte --app meine-app.mjs --fehler fehler.mjs --bestaetigen --fortsetzen   # dann die Fehler messen
```

- Die Fehlerbibliothek legt bekannte Bedienfehler als CSS oder Skript über die laufende App; die App selbst bleibt unverändert. Je Eintrag: `id`, `titel`, `satz` (`ueben` oder `pruef`), `aufgabe`, `css`/`skript`, `erwartet` (`arten`, `stelle`) und `nachweis(page)`. Was der Schwarm grundsätzlich nicht sehen kann, trägt `nichtSichtbar` und zählt als nicht gefunden.
- Die unveränderte App läuft je Aufgabe zweimal (A/A). Was der Vergleich dort meldet, ist Fehlalarm.
- Ein Fehler zählt nur, wenn er auf dem Weg liegt, den die Tester wirklich nehmen: erst `--basis`, dann die Wege in `messlatte.json` ansehen, dann die Fehler dorthin legen.
- Im Schwarm endet ein Lauf erst, wenn die Testperson „fertig“ oder „aufgeben“ sagt oder die Schritte ausgehen. So fällt fehlende Rückmeldung auf.
- Bericht `<berichte>/messlatte/bericht.md`: Trefferquote, Fehlalarme, Kosten je Treffer. Eine Änderung am Schwarm zählt nur, wenn sie im Prüfsatz mehr Fehler findet (oder gleich viele billiger), ohne mehr Fehlalarme (`--vergleich alt.json`).

## Einmal mit echten Menschen abgleichen

```bash
leifui abgleich --beobachtungen .leifui/beobachtungen
```

- Beobachtungen echter Menschen (Vorlage `daten/beobachtung-vorlage.json`, Ablauf `TESTPROTOKOLL.md`, Abschnitt „Bedienbarkeit abgleichen“) gegen die letzten Berichte von `vergleich` und `entdecken`.
- Bericht `<berichte>/abgleich/abgleich.md`: Zeitfaktor echte Zeit ÷ KLM mit 95-%-Bootstrap-Intervall, Rangfolge der Aufgaben (Spearmans ρ), Erfolg echter Menschen gegen KI-Testpersonen, Taps, Umgreifen und Fehltaps gegen das Modell, Zögerstellen.
- Unter fünf Personen je Zelle nur Richtung; Beobachtungen bleiben im eigenen Projekt, nie im öffentlichen Repository.

## Verbesserungen prüfen, Rückschritte sperren

```bash
leifui verbesserung --app meine-app.mjs --vorher-messen   # vor der Änderung
# … Oberfläche ändern (Mensch oder KI) …
leifui verbesserung --app meine-app.mjs                   # Exit 1 bei belastbarer Verschlechterung
```

- Misst die eigene App vorher und nachher mit Wiederholungen (Standard 5) und bewertet je Aufgabe und Kennzahl: besser, gleich, schlechter oder unklar, mit derselben Statistik wie der Vergleich (Toleranz, Modell-Kennzahlen ohne Streuung, gemessene mit Mann-Whitney-U).
- Eine belastbare Verschlechterung sperrt (Exit 1), „unklar“ nennt Abstände, die mehr Wiederholungen brauchen. Bericht `<berichte>/verbesserung/bericht.md`.
- Die Vorher-Messung bleibt lokal: Wartezeiten hängen vom Rechner ab. Für Modell-Kennzahlen, die überall gleich sind, gibt es zusätzlich die feste Sperre im Projekt (`sperrePruefen`).
- Entwürfe ohne Code-Änderung prüfen: Das App-Modul darf CSS über die Seite legen (z. B. per Umgebungsvariable); dann vorher ohne, nachher mit Entwurf messen.

## 0. Einrichten und in der KI nutzen

Voraussetzung: **Node 22 oder neuer**. Keine Pflicht zu einem bestimmten KI-Anbieter (Claude Code, Codex CLI, Gemini CLI oder rein lokale Regeln).

Im Ordner dieses Pakets einmalig:

```bash
npm install
npx playwright install chromium
npm link            # stellt den Befehl `leifui` bereit
```

Im eigenen Projektordner erkennt `leifui init` Token-CSS und Dev-Server-Ports automatisch:

```bash
leifui init --mcp --gitignore    # legt leifui.json + .mcp.json an und trägt .leifui/ in .gitignore ein
leifui doctor                    # prüft Node, Browser, Pakete, Claude/Codex/Gemini und Android
leifui ui --offen                # startet Studio v2 (390 Touch + 1280 Desktop, auch mit eingebauter Demo-App)
```

Manuelle MCP-Einrichtung (Pfad anpassen):

```bash
claude mcp add leifui -- node /pfad/zu/leifui/src/leifui-mcp.mjs
codex mcp add leifui -- node /pfad/zu/leifui/src/leifui-mcp.mjs
gemini extensions link /pfad/zu/leifui
```

Gemini liest dabei `gemini-extension.json` und `GEMINI.md`. Danach genügt in jeder KI ein Satz wie
„Prüf meine App mit LeifUI“. Eigener Browser: `LEIFUI_BROWSER=/pfad/zu/chrome`.

## Werkzeuge für CLI & KI

```
leifui ui --offen                  # Studio v2 Dual-Emulator (390 + 1280), Demo-App, Token-Editor, KI-Wunschleiste
leifui basis src --url https://…   # erst Impeccable, darüber LeifUI, ein Bericht
leifui pruefen --url https://…     # Regelschicht und Testpersonen
leifui erkunden --url https://…    # App durchklicken, Inkonsistenzen, replay.html, ARIA-Snapshot
leifui varianten ./entwuerfe       # 3-Achsen-Bewertung (Ruhe, Hierarchie, Charakter), --schweizer, --anbieter auto
leifui ausrichtung --url …         # Mitten, Kanten, Raster messen, Korrekturen ausprobieren, mitlernen
leifui raum --url …                # Leerraum, Nähe und Knopfgrößen für Handy, Tablet, Laptop, PC
leifui ziele                       # Designziel-Profile (ultra-minimal, adhs-fokus, fokus-verspielt, neobrutalismus …)
leifui aehnlichkeit --ansichten …  # Seiten übereinanderlegen und abspielen, Sprünge finden, Übergänge vorschlagen
leifui formular --url …            # Eingabefelder: Tastatur, Autofill, Beschriftung, Verhalten bei Fehlern
leifui kontrast --url …            # was zieht den Blick und wodurch: hervorheben, glätten, Rauschen, fast Gleiches
leifui sehen --url …               # mit anderen Augen: Farbfehlsicht, Star, Sonne, dunkel, Daumenzonen, Ersatzfarben
leifui pruefen --alle-seiten [12]  # eigene Website durchgehen, je Vorlage eine Seite
leifui entdecken … --wiederholen   # gefundene Wege ohne KI gehen (--heilen: KI sucht neuen Weg)
leifui synthese [--url …|--sitzung]# Sensibilitätstest: 17 eingebaute Fehler müssen gefunden werden
leifui kalibrieren                 # Simulation mit echten Beobachtungen abgleichen
leifui diff vorher.json nachher.json # Semantischer Layout-Diff (verschwunden, abgeschnitten, überlappt)
leifui stelle --url … --x 50 --y 80  # Punkt im Bild → Element, Selektor, Stil
leifui windows --liste | --titel "…" # native Windows-Programme (UI Automation)
leifui init [--mcp --gitignore] · anmelden · datenschutz · doctor · update · --version
```

Dieselben Funktionen stehen als MCP-Werkzeuge bereit (`leifui_profil`, `leifui_profil_setzen`, `leifui_pruefen`, `leifui_befund`, `leifui_empfehlung`, `leifui_erkunden`, `leifui_aehnlichkeit`, `leifui_schwarm`, `leifui_projekt`, `leifui_konzept`, `leifui_soll`, `leifui_ziele`, `leifui_varianten`, `leifui_varianten_vorschlagen`, `leifui_auswahl`, `leifui_mission`, `leifui_bericht`, `leifui_vertiefen`, `leifui_urteil`, `leifui_auftraege`, `leifui_stelle`, `leifui_aria`, `leifui_diff`, `leifui_synthese`, `leifui_windows`, `leifui_doctor`, `leifui_ausrichtung`, `leifui_formular`, `leifui_sehen`, `leifui_raum`).

## Läuft etwas nicht? `leifui doctor`

```
leifui doctor              # prüft Node, Browser, Pakete, Profil und Optionales (Claude, Android, Emulator)
leifui doctor --report     # schreibt .leifui/doctor-bericht.json (ohne persönliche Pfade) für deine KI
```

Jede Zeile mit ✗ oder ○ nennt die Lösung. **Für die KI (Claude, Codex, Gemini):** Bericht lesen, die Felder `loesung` der
Kern-Fehler abarbeiten, `leifui doctor` wiederholen. Installationen nur mit Zustimmung des Nutzers.

## Projekte in jeder Sprache, auch gemischt

LeifUI prüft die sichtbare Oberfläche, nicht den Quelltext. Die Sprache entscheidet nur, wie die App startet und welcher
Prüfweg passt. `leifui projekt` erkennt das selbst:

```powershell
leifui projekt                       # nur ansehen: Sprachen, Teile, Startbefehle
leifui projekt --pruefen             # alle Teile starten, Oberflächen prüfen, alles wieder beenden
leifui projekt --pruefen --teil 2    # nur Teil 2
leifui projekt --pruefen --start "build\\app.exe" --port 8080   # eigener Startbefehl
```

| Sprache | selbst erkannt (Browser) | Desktop / Handy |
|---|---|---|
| JavaScript, TypeScript | npm-Skripte (Vite, Next, Angular …), Node-Server, Express, Fastify, Hono, Koa | Electron, React Native |
| HTML | statische Seiten (`index.html` oder `lokal` in `leifui.json`), LeifUI liefert sie selbst aus | – |
| Python | Streamlit, FastAPI, Flask, Django, Dash, Gradio, NiceGUI | tkinter, PyQt, PySide, Kivy |
| Java, Kotlin | Spring Boot, Quarkus, Ktor, Javalin, Micronaut, Vaadin | Android, JavaFX, Swing, Compose Desktop |
| C# | ASP.NET, Blazor | WPF, WinForms, MAUI, Avalonia |
| C++ | Crow, Drogon, httplib, Oat++ (erst bauen, dann `--start`) | Qt, wxWidgets, Win32 (ebenso) |
| Dart | HttpServer, Shelf | Flutter (Android) |
| PHP, Ruby | Laravel, einfaches PHP; Rails, Rack, Sinatra | – |
| Go, Rust | net/http, Gin, Echo, Fiber; Axum, Actix, Rocket, Warp | Fyne, Gio; Tauri, egui, iced, Slint |
| R, Julia, Mojo | Shiny; Genie, Dash, HTTP, Oxygen; lightbug_http | – |
| SQL | hat keine Oberfläche; geprüft wird die App, die die Daten zeigt | – |

- **Mischungen:** Hintergrunddienste starten zuerst und laufen mit, geprüft werden alle Teile, die eine Seite liefern.
- **Sicherheit:** Ohne `--pruefen` startet nichts. Mit `--pruefen` laufen die angezeigten Befehle des Projekts, also nur bei
  Projekten, denen du vertraust. LeifUI installiert nichts; Abhängigkeiten und Datenbank müssen bereit sein.
- **Desktop** lässt sich nur unter Windows prüfen, **Android** braucht die installierte App und ein Gerät oder einen Emulator.
- Programme, die ihre Bedienelemente nicht an Windows melden (z. B. tkinter, Swing ohne Java Access Bridge), kann LeifUI nicht
  bewerten. Sie gelten als offen, nie als fehlerfrei.
- iOS sowie Desktop-Fenster unter macOS und Linux gehen noch nicht.

## Native Android-App prüfen

Voraussetzung: Android Platform Tools (`adb`), Handy mit USB-Debugging oder Emulator, App installiert.

```bash
adb devices
leifui android --paket com.beispiel.app --persona alle
leifui android --aktuell           # den gerade sichtbaren Bildschirm, ohne etwas zu öffnen
```

Mit `--paket` wird die App nur geöffnet, nicht bedient. Ohne Gerät aus gespeicherten Dateien:
`leifui android --dump bildschirm.xml --bild bildschirm.png --dichte 420`.

## 1. Eine Seite in 30 Sekunden prüfen

```powershell
leifui pruefen --url https://example.org --persona alle --aufgabe "suche;kontakt"
```

Bericht: `<berichte>/testpersonen/testpersonen.md`. Die Konsole zeigt je Lauf
die Ampel, z. B. `🟡🟢🟡🔴🟢` = Wahrnehmen · Verstehen · Bedienen · Finden · Gewohnheit · Gestaltung.

| Schalter | Wirkung |
|---|---|
| `--persona jonas-18\|sara-30\|alle` | feste Personen; `--alter 12,45,70` erzeugt weitere |
| `--geraet handy\|handy-klein\|handy-320\|iphone\|tablet\|desktop` | nur dieses Gerät |
| `--aufgabe "a;b"` | Aufgaben, z. B. `suche`, `kontakt`, `hilfe`, `anmelden`, `termin eintragen` |
| `--aufgabe "kern;weitere"` | die **erste** Aufgabe ist die Kernaufgabe (Regel 1) |
| `--name vorher` / `--vergleich vorher` | Fassungen messen statt nach Geschmack entscheiden (Regel 4): Ampeln, Aufgabenzeiten, behobene und neue Befunde |
| `--varianten` | die Adressen sind Entwürfe derselben Ansicht: Rangliste (Regel 6), z. B. Entwürfe aus dem Design-Studio |
| `--oeffentlich` | Bericht ohne Bilder und lokale Adressen zum Weitergeben |
| `--android <paket>` | hybride Handy-App auf echtem Android-Gerät (siehe 3.) |
| `--parallel n` | so viele Läufe gleichzeitig (Standard 4) |
| `--ohne-cache` | alles neu messen, auch wenn die Seite unverändert ist |
| `--schnell` | ohne Vorher-nachher-Bilder der Momente (Claude nutzt das mit `--ohne-momente`) |
| `--ohne-profil` | `leifui.json` nicht lesen |

## Mit Claude zusammen

Der MCP-Server `leifui-live` (`.mcp.json`, beim ersten Start in Claude Code freigeben) gibt
Claude fünf Werkzeuge: Profil lesen, Profil setzen, prüfen, Befund-Details, Empfehlung entscheiden.
Claude liest zuerst `leifui.json` (Designziel, Zielgruppe, Stil, Seiten, Aufgaben, Schalter),
fragt nur, was fehlt, prüft und bekommt eine Kurzfassung (Neues zuerst, höchstens 4 000 Zeichen).
Ohne Claude: `leifui profil zeigen` bzw. `setzen '{"designziel":"…"}'`.

**Empfehlungen** kommen aus einem kleinen Katalog kostenloser Bibliotheken und Werkzeuge
(`testpersonen/empfehlungen.json`) und nur, wenn sie mehrere Befunde lösen, zu Rahmenwerk und
Designziel passen (bei „minimal“ keine großen Pakete) und nichts Vergleichbares im Projekt ist.
Es wird nie etwas installiert. Abwählen: `leifui profil ablehnen <id> "Grund"`
(bleibt weg), `empfehlungen-aus` (alle aus), `zuruecksetzen <id>`; im Profil auch jeder Schalter.

## Tempo

Was nicht von der Persona abhängt (Seite, Gestaltung, axe, Momente), wird je Gerät und Adresse
nur einmal gemessen; Läufe, Momente und Aufgaben laufen gleichzeitig auf eigenen Seiten; feste
Wartezeiten sind durch „bis Netz und Animationen ruhig sind“ ersetzt. Unveränderte Seiten
(gleicher Fingerabdruck aller Antworten, gleicher Werkzeugstand, gleiche Optionen) kommen aus
dem Cache `berichte/testpersonen/cache/`. Gemessen an Leifplanner (2 Seiten × 3 Läufe):
vorher 131 s, erster Lauf 33–44 s je nach Rechnerlast, unveränderte Seiten 4–5 s.
Die Ladezeit wird vorab allein je Gerät und Seite gemessen; sie schwankt mit der Rechnerlast.
`LEIFUI_ZEITLEISTE=1` zeigt, welche Phase wann lief.

## Von guten Apps lernen

`leifui vorbilder` prüft YouTube, GOV.UK, Stripe, Apple & Co. (Liste: `vorbilder.json`) und
schreibt `vorbilder-gelernt.json`. Befunde, die auch die meisten guten Apps haben, sind danach in
jedem Lauf leiser und als „eher Geschmack“ belegt; der Bericht vergleicht Kennwerte mit guten Apps.
`LEIFUI_OHNE_VORBILDER=1` schaltet das ab. Eigene Vorbilder: Einträge in `vorbilder.json` ergänzen.

## Im Studio v2 (Dual-Emulator & KI-Werkstatt)

`leifui ui --offen` öffnet Studio v2 im Browser (`127.0.0.1:4177` oder `--port auto`): Entwürfe anlegen oder per eingebautem Demo-Frame testen, zwischen `320 / 390 / 768 / 1280 / Dual (390 Touch + 1280)` umschalten, Elemente wählen (`V`) oder direkt durchklicken (`H`), Live-Check ausführen und mit der KI-Wunschleiste (Auto/Claude/Codex/Gemini) Änderungen oder 10 Varianten erzeugen. Mit „Übernehmen“ landen Token-Änderungen mit automatischer Backup-Sicherung in der gewählten CSS-Datei.

Statt der Demo geht jede lokale Web-App (Adresse `http://127.0.0.1:<port>`, kein HTTPS): Anmeldungen, Weiterleitungen, eigene
`/api/…`-Adressen und WebSockets (z. B. Live-Neuladen) laufen über LeifUI. Jede App bekommt dabei eine eigene, feste Adresse
(`http://127.0.0.1:<Port zwischen 20000 und 31999>`, abhängig von Projektordner und App-Adresse; ist er belegt oder bei `--port auto`,
ein freier). Skripte der App kommen so weder an LeifUIs Schlüssel noch an seine Schnittstellen, und jede App
behält ihren eigenen Speicher (localStorage, IndexedDB). Nur Cookies teilt der Browser zwischen allen Ports dieses Rechners, auch
ohne LeifUI. Ruft die App ein Backend direkt auf einem anderen Port auf, muss dessen CORS auch diese Vorschau-Adresse erlauben (`leifui ui` gibt sie aus). LeifUI selbst öffnet nur mit der vollständigen
Adresse samt `?t=…`. Service Worker sind in der Vorschau aus; Apps, die ohne sie
nichts anzeigen, bleiben leer (LeifUI weist darauf hin).

Unter **Android** zeigt das Studio das Bild eines Geräts oder Emulators zum Antippen, Wischen und Tippen. „App
prüfen“ unter „Prüfen & Android“ prüft ein Paket aus der Liste oder den sichtbaren Bildschirm.

## Fester Ablauf und Handy-Flackern

`leifui ablauf` führt durch die Prüfungen in fester Reihenfolge (Vorbereiten, Messen, Handy, mit KI, Absichern), zeigt den Stand und schlägt den nächsten Schritt vor. `--weiter` oder `--alle` führt aus, was nichts kostet; KI-Schritte startest du selbst. Ausgaben liegen unter `.leifui/ablauf/`. Für KI-Agenten gibt es dasselbe als MCP-Werkzeug `leifui_ablauf`.

`leifui flackern --paket <android-paket>` (Handy oder Emulator), `--url <adresse>` oder `--video <datei>` nimmt den Start auf und meldet kurzes Aufblitzen und Zurückspringen. `--dunkel` prüft mit dunklem System. Braucht ffmpeg.

## Agent mit Gedächtnis und Optimierungskreislauf

`leifui gedaechtnis --url …` (oder `--sitzung`) geht Startansicht und Navigation durch und merkt sich jeden Knopf. Beim nächsten Lauf rechnet er wie ein geübter Mensch: Wandert ein Knopf, greift er erst zum alten Platz und sucht dann; je eingeübter der Platz war, desto teurer. Die Sekunden sind ein Modell, keine Messung an Menschen.

`leifui optimieren` ist der Kreislauf dazu: Ausgangsstand merken, eine kleine Änderung machen, `--pruefen`. Angenommen wird sie nur, wenn kein Bedienelement verschwindet, keines wandert und weniger schwer Verständliches bleibt (Symbol ohne Text, vage oder doppelte Beschriftung, kleine Fläche); mit `--test "npm test"` muss auch der Test bestehen. Abgelehnt wird auch, wenn irgendeine Stelle schlechter wird (kleinere Fläche, abgeschnittener oder verdeckter Text, weniger Kontrast, seitliches Schieben, neuer Programmfehler), und ein Gewinn muss sich in einem zweiten Messlauf wiederholen. Mit `--datei <pfad>` werden bei Ablehnung genau diese Dateien auf den letzten angenommenen Stand zurückgesetzt; ohne die Angabe ändert LeifUI nichts an deinem Code. Jede Runde bekommt genau einen Auftrag; gescheiterte Versuche stehen in `.leifui/fehlversuche.json`, nach zwei wird die Stelle übersprungen. Eine Runde darf höchstens 250 Zeilen ändern und weder Tests noch `leifui.json`, `package.json` oder `leifui.verfassung.md` anfassen; letztere Datei enthält die festen Regeln des Projekts und steht in jedem Auftrag. Mit `--urteil` prüft zusätzlich ein Modell auf deinem Rechner (Ollama, Standard `qwen3-vl:4b-instruct`, anderes mit `--modell`), ob jede neue Beschriftung verständlicher ist als die alte; das Urteil kann nur ablehnen. Es ist ein kleines Modell, lies neue Wörter trotzdem selbst.

### Autopilot

`leifui autopilot --runden 3` fährt die Runden von allein, in jedem Git-Projekt mit `leifui.json` „sitzung“ (statische Seiten: `--seite index.html`). Er legt `<projekt>-autopilot` mit deinem jetzigen Stand an, lässt Claude (Standard Haiku, nur lesen, suchen und ändern, ohne Befehle und ohne Einstellungen des Projekts) genau ein Problem beheben und behält es nur, wenn die Sperre es annimmt. Nach zwei Absagen hintereinander hört er auf. Dein Projekt ändert er nie: Das Ergebnis liegt als `.leifui/autopilot.patch` bereit. Er verbraucht Anfragen aus deinem Abo. Bei einer statischen Seite (`--seite`) darf er Oberflächen-Dateien ändern. Sobald ein Server oder Test läuft, braucht er in `leifui.json` die Erklärung `"autopilot": { "browserOrdner": "app" }`, dass dieser Ordner nur im Browser läuft, und ändert nur darin; Dateien aus Startbefehl und Startskript nie, mit `--test` keine Skripte oder Komponenten. Nur für eigene Projekte verwenden, denn zum Messen wird deren Server gestartet. Eine Sandbox gibt es nicht. `--test` braucht in der Kopie ggf. erst installierte Abhängigkeiten.

## Atelier: mehrere Designs entwerfen und durchklicken

```powershell
leifui atelier
```

Öffnet ein Fenster mit allem, was man zum Entscheiden braucht:

1. **Stilrichtungen**: Beschreibung eintippen, mehrere eigenständige Designs entstehen nebeneinander und sind sofort bedienbar.
2. **Varianten**: vom liebsten Design beliebig oft weitere Fassungen im selben Stil. Links bleibt der Stammbaum sichtbar.
3. **Ganze App**: aus einem Design alle Seiten bauen und durchklicken, als Handy oder PC.
4. **Bereiche**: „Bereich ändern“, antippen, Wunsch dazuschreiben, 2 bis 10 neue Fassungen vergleichen und eine übernehmen.
5. **Kommentare**: an jeden Bereich Text und Screenshots (Strg+V) hängen. Die nächste Überarbeitung setzt sie um.
6. **Verbessern**: LeifUI misst das Design, die KI kritisiert und überarbeitet es. Eine neue Fassung gilt nur, wenn sie keine neuen Messfehler bringt und im Vergleich gewinnt. Jeder frühere Stand steht unter „Verlauf“ und lässt sich zurückholen.

**In Claude, Codex oder Gemini** macht dasselbe das MCP-Werkzeug `leifui_atelier`: „Entwirf mir vier Designs für …“. Die Vergleichstafel erscheint als Bild im Chat, die Adresse öffnet im eingebauten Browser der App.
**In der PowerShell** geht alles auch als Befehl: `leifui atelier --hilfe`.

Eine laufende App umgestalten: `leifui atelier neu "Was die App macht" --app http://localhost:3000 --seiten "Start=/,Profil=/profil"`. Dabei ändert sich nur die Ansicht im Atelier, nie der Code der App. Meldest du dich im Atelier-Fenster in der App an, zeigen auch die Aufnahmen für die KI die angemeldeten Seiten, also besser ein Testkonto nehmen. Die Anmeldung bleibt nur im Arbeitsspeicher.

**Echte React-Bibliotheken (auf Wunsch):** Unter „Frei probieren“ oder „Neue Stile“ den Haken „Mit echten React-Bibliotheken bauen“ setzen und Base UI, Sonner, cmdk, NumberFlow oder Motion wählen. Ohne Haken bleibt alles HTML. Beim ersten Mal lädt npm die Pakete nach `~/.leifui/baukasten`; in dein Projekt wird nichts installiert. Fassungen einzelner Bereiche, Bilder und das feste Verfahren gibt es für React-Entwürfe noch nicht.

### Erst Bild, dann Code

Bildgeneratoren entwerfen oft freier als eine KI, die gleich Code schreibt. Diesen Weg kennt man von [Impeccable](https://impeccable.style); LeifUI hat ihn selbst umgesetzt. Im Atelier heißt er **„Erst Bild“**:

1. LeifUI schreibt bis zu vier Bildaufträge.
2. Du kopierst einen und lässt ihn in einem Bildprogramm deiner Wahl malen. LeifUI ruft kein Bildmodell auf und verursacht dort keine Kosten.
3. Du fügst das Bild ein (Ziehen, Strg+V oder Datei). Ein eigenes Bild oder eine Skizze geht auch ohne Auftrag.
4. LeifUI misst Farben und Aufbau, baut daraus klickbare Seiten und gleicht sie in bis zu zwei Runden an. Unter „Stil“ steht, wie nah das Design am Bild ist.

```powershell
leifui atelier neu "Gießplan für Zimmerpflanzen" --erst-bild
leifui atelier bildauftrag 1
leifui atelier bildentwurf 1 --bild C:\Bilder\entwurf.png
leifui atelier bauen 1
```

Mit fertigem Bild in einem Schritt: `leifui atelier neu "Gießplan" --vorlage C:\Bilder\entwurf.png`. Das eingefügte Bild geht an die KI, die das Design baut (Claude, Codex oder Gemini).

Entworfen wird mit der angemeldeten Claude-, Codex- oder Gemini-App, ohne eigenen Schlüssel. Bilder erzeugt LeifUI nicht selbst: Es schreibt den Bildauftrag, du lässt ihn malen und setzt das Bild ein. Bis dahin steht ein gezeichneter Platzhalter. Alles liegt im Projekt unter `.leifui/atelier`. Wie es aufgebaut ist: [ATELIER-KONZEPT.md](ATELIER-KONZEPT.md).

## Verfahren: ein Design nach festem Ablauf

```powershell
leifui verfahren "Gießplan für Zimmerpflanzen"
```

Statt einer einzelnen Anfrage läuft immer derselbe Weg:

| Schritt | Was passiert | Warum |
|---|---|---|
| 1. Plan | Ziel, Kriterien, Startwert und Entscheidungsregeln stehen fest und bekommen eine Prüfsumme | Nachträgliches Zurechtbiegen fällt auf |
| 2. Entwerfen | Claude, GPT und Gemini entwerfen getrennt, der Code teilt verschiedene Aufbauten, Schriften und Farben aus. Dazu kommt ein bewusst üblicher Entwurf als Vergleich | Mehrere Entwürfe nebeneinander, ohne voneinander abzuschreiben |
| 3. Messen | Echter Browser und [Impeccable](#impeccable-als-basis) prüfen jeden Entwurf | Messwerte statt Meinung |
| 4. Reparieren | Gemessene Fehler werden behoben. Bleiben darf nur, was messbar besser ist | Kein Verschlimmbessern |
| 5. Jury | Die KIs vergleichen je zwei Entwürfe, doppelt mit vertauschter Reihenfolge, möglichst nie den eigenen | Bekannte Verzerrungen von KI-Urteilen |
| 6. Du entscheidest | Du wählst, bevor du Urheber und Jury siehst | Deine Wahl bleibt unbeeinflusst |

Am Ende steht ein Protokoll: ● gemessen, ○ Meinung einer KI, ◆ deine Entscheidung. Liegen Entwürfe zu dicht beieinander, sagt LeifUI das, statt einen Sieger zu erfinden.
**Eigenart** heißt: gemessener Abstand zum üblichen Entwurf in Farbe, Aufbau, Schrift und Form. Anders ist nicht automatisch besser.

**Umfang** (`--umfang schnell|normal|gruendlich`): Der Plan nennt vor dem Start, wie viele KI-Anfragen es ungefähr werden (`--nur-plan`). Ein echter Lauf im Umfang „Normal“ mit Claude und GPT brauchte 32 Anfragen und 12 Minuten, auf einem gleichzeitig stark ausgelasteten Rechner. Sie laufen über deine Anmeldungen und zählen dort zum Kontingent. Mit `--ki claude,gpt` bestimmst du, wer mitmacht; eine KI genügt, dann ist die Jury aber nicht unabhängig, und das steht im Ergebnis. Gemini läuft nur mit kostenlosem Zugang oder Google-Anmeldung, nie über einen bezahlten Schlüssel; im kostenlosen Zugang darf Google Eingaben zur Verbesserung nutzen.

Fällt eine KI aus, übernehmen die anderen, und das Protokoll nennt es. Kennt die installierte Codex-CLI das Modell aus ihrer Einstellung nicht, nimmt LeifUI eines, das sie kann; dauerhaft hilft `npm install -g @openai/codex@latest`. Nach einem Abbruch macht `leifui verfahren weiter` dort weiter, wo der Lauf stand.

### Als eigene App

```powershell
leifui app
```

Dasselbe Atelier als eigenes Fenster, unabhängig von einem Projekt; Entwürfe liegen in `~/LeifUI`. Unter Windows legt `leifui app --installieren` Startsymbole auf Desktop und im Startmenü an, `--entfernen` nimmt sie wieder weg. Gebraucht werden Node.js und Edge oder Chrome.

### Als Claude-Mod

`/leifui Gießplan für Zimmerpflanzen` öffnet ein Fenster neben dem Chat: Plan mit Anfragenzahl, Fortschritt, blinde Wahl mit Bildern, Ergebnis. Danach gibt „Claude umsetzen lassen“ das gewählte Design direkt in den Chat. `/leifui pruefen <Datei oder Adresse>` prüft eine vorhandene Oberfläche mit Impeccable und LeifUI.

Einrichten aus dem Ordner von LeifUI:

```powershell
claude plugin marketplace add .
```

```powershell
claude plugin install leifui@leifui
```

Der Mod enthält LeifUI nicht, er steuert das installierte. Findet er es nicht, hilft einmal `leifui app` oder der Ordner in den Einstellungen des Mods. Geprüft mit Claude Code 2.1.358.

## Gestaltung prüfen

Jeder Lauf prüft die ganze Seite: gleiche Knöpfe, eine Schattenrichtung, bündige Kanten,
Zahl der Farben, Schriftgrößen, Abstandsraster, Weißraum, zu enge Knöpfe, Deko-Animation.
Mehrere Seiten derselben App in einem Lauf (`--url /,/einstellungen,/hilfe`) werden zusätzlich
untereinander verglichen (Hauptknopf, Schrift, Akzentfarbe). Grenzen: [KONZEPT.md](KONZEPT.md).

## Ähnlichkeit der Seiten

```powershell
leifui aehnlichkeit --ansichten ansichten.json
```

Verfolgt jedes Element über alle Seiten einer App. Ein **anderes Element am gleichen Platz ist erlaubt** und
heißt „neuer Inhalt“ oder „getauscht“, nicht „fehlt“. Längere Listen zählen nicht als Unterschied.

- **Gerüst:** Was auf mindestens 60 % der Seiten vorkommt: Steht es überall still (höchstens 2 px)?
- **Plätze:** Ist ein Platz auf der anderen Seite wieder besetzt?
- **Bausteine:** Sehen Knöpfe, Felder, Überschriften und Flächen gleich aus?
- **Bericht:** Abspielen, Übereinanderlegen, Unterschied als Karte, eine Spur je Element, Übergang je Wechsel.

```json
{ "titel": "Meine App", "sitzung": true, "ohne": "#toast",
  "ansichten": [
    { "name": "Start", "tiefe": 0, "url": "http://127.0.0.1:4199/app", "klick": ["taste:Escape"] },
    { "name": "Notizen", "tiefe": 1, "url": "http://127.0.0.1:4199/app?bereich=notizen" }
  ] }
```

`tiefe` ist die Ebene in der App (0 = Start). Statt `sitzung` geht `url` oder `datei`, mit `gruppen` werden mehrere
Entwürfe nebeneinander gemessen. Ohne Datei: `--urls a,b,c`, oder `--url` und `--sitzung` zum selbst Durchklicken.
`--mindestens 70` gibt darunter den Fehlercode 1. Für KIs: `leifui_aehnlichkeit`. Gemessen werden ruhige
Endzustände; laufende Animationen der App noch nicht. Herkunft der Regeln: [QUELLEN.md](QUELLEN.md).

## Ausrichtung, Mitten und Raster

```powershell
leifui ausrichtung --url http://localhost:5173 --geraet handy
```

Misst an der **sichtbaren Form** statt am Kasten: Pfeil, × oder + im Knopf, Beschriftungen, Reihen,
Abstände, Eingabefelder, Innenabstände von Karten und Blöcke auf der Mittelachse. Läuft auch in jedem
`leifui pruefen` mit und steht der KI als `leifui_ausrichtung` bereit.

- **Hilfslinien:** im Bild des Berichts und im Studio (Knopf „Hilfslinien“ oder Taste `L`). Magenta = Mitte,
  blau = Kante oder Spalte, rot = daneben. Im Modus „Wählen“ erscheinen die Linien der Fläche unter dem Zeiger.
- **Ausrichten:** Jede Korrektur wird auf der Seite ausprobiert und nur behalten, wenn der Befund verschwindet
  und nichts anderes schief wird. Im Studio landet sie im Entwurfs-CSS (Strg+Z nimmt sie zurück).
- **Sinnprüfung:** Je Bereich gelten andere Hilfen. Eine Mittelachse passt zur Eingabeseite, nicht zu Fließtext,
  Liste, Tabelle oder Leiste. Knapp daneben gilt als Fehler, weit daneben als Absicht. Was bewusst nicht geprüft
  wurde, steht mit Grund im Bericht.
- **Neue Mitte:** Besetzt eine Seitenleiste oder ein Seitenfeld den Rand, gilt für Karten und Formulare die
  Mitte der freien Fläche daneben. Bericht und Bild nennen, wodurch sie entsteht. Geprüft wird waagerecht.
- **Mitlernen:** Behobene Hinweise stärken eine Regel, übergangene schwächen sie, „Passt so“ merkt sich eine
  Stelle als Absicht, häufige Abstände werden zu Hausmaßen für Korrekturen und KI-Aufträge. Gelernt wird nur an
  eigenen Seiten (lokal oder Host aus `leifui.json`). Gespeichert sind Kennungen und Zahlen in
  `.leifui/lernen/ausrichtung.json`, nichts geht ins Netz.

```powershell
leifui ausrichtung --gelernt
leifui ausrichtung --passt <kennung>      # auch --stimmt, --vergessen
```

Abschalten: `--ohne-lernen` oder `"schalter": { "lernen": false }` in `leifui.json`.
Die Schwellen und Startwerte sind eigene Annahmen, keine Norm.

## Raum und Knöpfe je Gerät

```powershell
leifui raum --url http://localhost:5173              # alle vier Geräte
leifui raum --regeln --geraet handy                  # nur die Sollwerte, ohne Seite
```

Prüft auf Handy (390 px), Tablet (820 px), Laptop (1440 px) und PC (1920 px):

- **Wo Platz leer sein darf:** Seitenränder, gleichmäßiger Außenraum, Flattersatz und Spaltenenden ja; Löcher mitten
  im Inhalt, große Lücken zwischen Abschnitten und (ab Tablet) Inhalt, der auf einer Seite hängt, nein.
- **Was zusammenrückt:** zwischen Gruppen mindestens 1,5-mal der Abstand innerhalb, Beschriftung beim eigenen Feld,
  Abschicken beim letzten Feld. „Löschen“ steht abgesetzt und sieht nicht wie die Hauptaktion aus.
- **Wie groß:** Mindest- und Höchstmaß je Gerät, die Hauptaktion strenger als Nebensachen, dazu die
  Wahrscheinlichkeit, beim Tippen den Nachbarn zu treffen.

Jede Meldung trägt ● (in Studien gemessen), ◐ (Modell oder Übertragung) oder ○ (Annahme); Belege und Grenzen:
[EVIDENZ.md](EVIDENZ.md). Korrekturen werden im Browser ausprobiert. Bilder mit markierten Stellen und Berichte
liegen unter `raum/` im Berichtsordner. Für KIs: `leifui_raum`, im Ablauf läuft der Schritt `raum` mit.

## Formulare

```powershell
leifui formular --url http://localhost:5173 --geraet handy     # --nur-lesen: nichts tippen
```

- **Felder:** passende Handytastatur, Autofill, Platzhalter als einzige Beschriftung, Text neben dem Häkchen ohne
  Wirkung. Jeder Befund nennt das fertige Attribut, z. B. `autocomplete="email"`.
- **Verhalten:** Meldet das Formular schon nach dem ersten Zeichen einen Fehler? Ist die Meldung nach dem
  Abschicken zu sehen? Gehen dabei Eingaben verloren?
- **Sicherheit:** Getippt und abgeschickt wird nur auf lokalen Seiten (localhost, 127.0.0.1, Datei), in einem
  eigenen Browser-Kontext. Ändernde Anfragen und Seitenwechsel werden dabei zurückgehalten, Formulare mit Löschen,
  Kaufen oder Abmelden übersprungen. Lokal im Browser gespeicherte Daten verschwinden mit dem Kontext.
- **Bewusst still:** Daten anderer Menschen („Freunde einladen“), Suchfelder, einzelne Felder mit Knopf, Häkchen in
  Listen. Der Grund steht im Bericht.

Läuft auch in `leifui pruefen` mit (abschaltbar mit `--ohne-formulare`). Geprüft werden höchstens drei sichtbare
`<form>`-Elemente der geöffneten Ansicht; Felder in geschlossenen Dialogen sieht LeifUI nicht.

## Kontrast als Regler

```
leifui kontrast --url https://… --haupt "#speichern"
```

Kontrast heißt hier Unterschied: Helligkeit, Farbe, Größe, Schrift, Freiraum, Drehung, Detail und Bewegung. Je Element entsteht eine
Wucht von 0 bis 100 und die Angabe, *wodurch* es auffällt; dazu ein Bild mit nummerierten Rahmen. Ohne `--haupt` wird die Hauptaktion vermutet.

- **Hervorheben / Gegenkontrast:** Die Hauptaktion ist zu leise; genannt werden ungenutzte Kontrastarten und die Gegenrichtung zur Umgebung.
- **Glätten:** Anderes ist ähnlich laut. Kontrast ist relativ, deshalb steht je Konkurrent dabei, was man zurücknimmt. Ist die Hauptaktion schon stark, hilft nur das.
- **Rauschen:** viel Schmuck an sehr kleinen Teilen.
- **Unentschlossen:** fast gleiche Schriftgrößen oder minimale Drehungen, die wie ein Versehen wirken.
- **Zu viele Arten:** ein Element nutzt fünf oder mehr Kontrastarten zugleich.

Die Wucht ist ein Modellwert (◐), keine Blickmessung. Lesbarkeit prüft `leifui pruefen`, Kanten und Versatz `leifui ausrichtung`.

## Mit anderen Augen

```powershell
leifui sehen --url http://localhost:5173 --geraet handy
```

- **Bogen:** Ein Bild mit allen Sichtweisen (Farbfehlsicht, ohne Lesebrille, Star, grelle Sonne, dunkle Ansicht) und den
  Daumenzonen für beide Hände. Im Studio: Auswahl „Sicht“ oder Taste `S`.
- **Ersatzfarben:** Die nächstliegende Farbe mit genug Kontrast, hell und dunkel. Eine passende eigene Variable
  (`var(--…)`) hat Vorrang vor einer neuen Farbe.
- **Zu breite Seiten:** Nennt die Elemente, die seitlich herausragen, und probiert die Korrektur im Browser aus, auch bei
  320 px Breite (WCAG 1.4.10).
- **Farbe allein:** Statuspunkte, die jemand mit Farbfehlsicht nicht unterscheiden kann (WCAG 1.4.1).

Ersatzfarben, Überlauf und „Farbe allein“ laufen auch in jedem `leifui pruefen` mit. Die Farbfehlsicht nutzt die
veröffentlichten Matrizen von Machado u. a. 2009. Unschärfe, Star und Sonne sind Veranschaulichungen und erzeugen nie einen Befund.

## Ganze Website und Grenzen

```powershell
leifui pruefen --url http://localhost:5173 --alle-seiten 12
```

Folgt Links und `sitemap.xml` der eigenen Website und prüft je Vorlage eine Seite (`/termin/1` und `/termin/2` zählen als
eine). Fremde Websites werden nie durchsucht, Abmelden und Löschen nie aufgerufen. Grenzen in `leifui.json` lassen den Lauf
mit Exit 1 scheitern, zum Beispiel in der CI:

```json
"grenzen": { "hoch": 0, "mittel": 5, "punkte": 70, "ladezeitMs": 3000, "arten": { "kontrast": 0 } }
```

Einmalig: `--grenzen '{"hoch":0}'`, aussetzen: `--ohne-grenzen`.

## Wege der KI wiederholen

`leifui entdecken` merkt sich jeden erfolgreichen Weg in `.leifui/wege` (Rolle und Name, keine Pixel). Danach geht
`--wiederholen` ihn ohne KI und ohne Kosten und meldet mit Exit 1, an welchem Schritt er bricht. Mit `--heilen` sucht die KI
ab dort einen neuen Weg. `--wege ordner` legt die Wege an einen anderen Ort, etwa ins Git.

`--speicher an` (auch bei `schwarm`) beantwortet eine Frage nur einmal, solange Bild und Prompt gleich bleiben. Solche Läufe
sind keine neue Stichprobe; der Bericht weist sie aus. Deshalb ist der Speicher von sich aus ausgeschaltet.

## Maskottchen und Strichfiguren prüfen

`leifui-tools/figur` prüft eine animierte Figur mit festen Regeln (ohne DOM): Gesichtslinien
höchstens 60 % des Körperstrichs und nie über 1,8 px, keine spiegelgleiche Ruhepose,
Bewegungslinie statt senkrechter Gerade, keine Pose länger als 2,5 s, mehr als die
Vorderansicht, keine Drehung bei reduzierter Bewegung. Beispiel: `figurPruefen({ gesicht:
{ gesichtPx, koerperPx }, winkel, bilder, symmetrie, linie, ruhig })` liefert Befunde.
Herkunft: Strichfigur des Leifplanners, Quellen in [QUELLEN.md](QUELLEN.md).

## Was im Bericht steht

- **Das Wichtigste:** bis zu drei klare Probleme mit Bildausschnitt, Grund und konkreter Änderung. Klar heißt: mindestens
  „mittel“ und gemessen oder wahrscheinlich. Die Konsole und `leifui_pruefen` zeigen sie als „Zuerst beheben“.
- **Danach:** kleinere Verbesserungen in je einer Zeile. Geschmack, Modellwerte, Tabellen und die Einzelheiten je Testperson
  sind eingeklappt.
- **Zielgröße am Handy:** unter 44 px ein Problem; von 44 px bis 9,2 mm (≈ 56 px) nur ein leichter Hinweis mit geschätzter Fehlerquote.
- **Formulare** (Typ `formular`) brauchen keine Leiste unten und keine hervorgehobene Hauptaktion; Beschriftungen zählen nicht als Sätze.
- **Messwerte:** Unordnung, Balance, Symmetrie, Fluchtlinien, Weißraum.
- **Blickverlauf:** wohin der Blick vermutlich zuerst fällt (🖱 = Bedienelement).
- **Bilder** im Berichtsordner: `markiert-…png` (Befunde nummeriert auf der Seite),
  `blick-…png` (Wärmebild mit Blickpunkten), nach der KI-Stufe `ki-…png` (Designkritik).
- **Sicherheit** je Befund: ● sicher · ◐ wahrscheinlich · ○ Hinweis.
- **Barrierefreiheit:** axe-core-Befunde („barriere-…“, abschaltbar mit `--ohne-axe`) und Fokus-Sprünge.
- **Baseline:** `--baseline-schreiben baseline.json` friert den Stand ein; danach
  `--baseline baseline.json --nur-neu --blockieren` zeigt nur 🆕/⬆ und scheitert nur an neuen Befunden.
- **Token-Treue:** wie viel die Seite aus ihren eigenen CSS-Variablen nimmt; Werte daneben mit
  der nächsten Variable als Korrektur. Eigene Datei als Maßstab: `--tokens tokens.css` (oder JSON;
  API: `tokens: { "--radius-m": "8px" }`).
- **Momente:** Menü, Tastatur, Fokus, Drücken, mit Vorher-nachher-Bild `moment-…png`.
  Abschalten mit `--ohne-momente` (API: `momente: false`).
- **Stil:** z. B. Neo-Brutalismus, mit Schattenlogik (Richtung, Stufen, Höhe, Drücken).
- **Minimal und mächtig:** sechs Punkte von „wenige Elemente“ bis „klar verständlich“.
- **Konkrete Änderungen:** z. B. „Speichern“ (button): Ecken 4, Höhe 40 → **Ecken 8, Höhe 44**.

Im UI-Test hängen `befunde-markiert.png` und `blickverlauf.png` am Testergebnis.

## Typischer Ablauf beim Entwickeln

1. Kernaufgabe festlegen, Lauf speichern: `leifui pruefen --url <seite> --aufgabe "termin eintragen;hilfe" --name vorher`
2. Mehrere Entwürfe bauen und gegeneinander laufen lassen: `--url a,b,c --varianten`
3. Den besten Entwurf umsetzen und messen: `--vergleich vorher`
4. Fünf echten Menschen still zusehen ([TESTPROTOKOLL.md](TESTPROTOKOLL.md)), Ergebnisse eintragen.
5. Was dann gilt, als Erwartung in einen UI-Test schreiben (Abschnitt 2).

## 2. In UI-Tests (Playwright)

```js
import { test } from "@playwright/test";
import { pruefeSeite, erwarteTestperson, geraetProfil } from "leifui-tools";

test.use(geraetProfil("handy").kontext);            // oder ein eigenes Projekt in der Playwright-Konfiguration

test("Jonas (18) findet Suche und Kontakt", async ({ page }) => {
  await page.goto("/");
  const bericht = await pruefeSeite(page, { persona: "jonas-18", aufgaben: ["suche", "kontakt"] });
  erwarteTestperson(bericht, {
    aufgabenGeloest: true,                            // oder ["suche"]
    nichtRot: ["bedienen", "finden"],                 // Ampel darf hier nicht rot sein
    keine: ["ohne-namen", "kontrast"],                // diese Befunde dürfen nicht vorkommen
    maxSekunden: 20,                                  // geschätzte Zeit je Aufgabe
  });
});
```

- `pruefeSeite` misst die **schon geöffnete** Seite. Für Apps mit Testdaten den Startzustand
  per `zuruecksetzen: () => meinOeffnen(page)` herstellen (Beispiel: `tests/ui/testpersonen.spec.mjs`).
- Schlägt eine Erwartung fehl, nennt die Meldung Person, Gerät, Ampel, Befunde und Vorschläge.
- `bericht.bericht()` liefert den Markdown-Bericht, z. B. als Anhang: `info.attach("testpersonen.md", …)`.
- Bewährt: Erwartungen auf den heutigen Stand setzen und nur verschärfen (Sperrklinke).

## 3. Handy-Apps

| App-Art | Weg |
|---|---|
| Mobile Webseite, PWA | Handy-Profile (`--geraet handy`, `geraetProfil("iphone")`): echte Breite, Touch, Handy-Kennung |
| Hybride App (Capacitor, Cordova, Ionic, WebView) | `--android <paket>` auf Gerät oder Emulator; App als Debug-Build installiert, `adb devices` zeigt das Gerät |
| Rein native App (Jetpack Compose, SwiftUI) | noch nicht: braucht Appium statt Playwright (KONZEPT.md) |

```powershell
leifui pruefen --android com.beispiel.app --persona jonas-18 --aufgabe "aufgabe;einstellungen"
```

## 4. Danach

```powershell
leifui ki --max 4
```

Claude spielt die Person an den gefundenen Stellen und sagt, was sie nicht versteht
(nutzt die lokale Claude-Code-Anmeldung).

```powershell
leifui kalibrieren
```

Gleicht echte Testergebnisse ([TESTPROTOKOLL.md](TESTPROTOKOLL.md)) mit der Simulation ab.

## Eigene Personas und Aufgaben

- Personas: `personas.json` (jede Zahl mit Quelle oder als `annahme` mit Begründung).
- Aufgabenwörter und Synonyme: `SYNONYME` in `src/testpersonen-regeln.mjs`;
  wo Menschen ein Ziel erwarten: `ERWARTETER_ORT`.

## Sicherheit

Die Simulation klickt nur innerhalb derselben Seite, lehnt Cookie-Hinweise ab, tippt nichts
ein und klickt nie Kaufen, Senden, Löschen oder Abmelden.

## Grenzen und Einordnung (Methodik)

- **Bedienbarkeit:** Taps, Wege, Zeichen und Fehltaps sind gemessen (`●`). Daumenzonen, Fehlerquoten und KLM-Zeiten sind Modellwerte aus Studien (`◐`), wenige Rest-Annahmen sind als solche markiert, Gerätemaße stammen aus Datenblättern. Beides wird mit echten Menschen kalibriert.
- **Simulierte Testpersonen:** Alters-Profile (12–90 Jahre) sind parametrisierte Heuristiken. Menschen gleichen Alters unterscheiden sich erheblich in Lesetempo, Geduld, Motorik und Suchverhalten; deshalb ersetzen Simulationen niemals echte Testpersonen (`TESTPROTOKOLL.md`, `leifui kalibrieren`).
- **Keine künstliche Gesamtnote:** Kontrast, Zielgrößen und Abstände sind gut messbar (`●`); Verständlichkeit, Hierarchie, Passung und Ästhetik bleiben heuristisch oder geschmacksabhängig (`◐`/`○`). Berichte trennen deshalb diese Ebenen und verzichtet bewusst auf eine scheinobjektive 0–100-Gesamtnote.
