# Evidenz für den Messkern Bedienbarkeit

Stand: 13.12.2026. Alle Studien unten wurden **im Volltext gelesen**. Zahlen sind aus
Tabellen und Text der Originale übernommen. Abgelesene Werte aus Abbildungen sind als
„abgelesen“ markiert. Volltexte liegen nicht im Repo (Urheberrecht), sie lassen sich
über die DOI neu holen (siehe unten).

## Evidenzstufen

| Stufe | Bedeutung | Darf im Messkern |
|---|---|---|
| **A** | mehrfach unabhängig bestätigte, begutachtete Messstudien | Messwert liefern |
| **B** | eine begutachtete Messstudie mit offengelegter Methode | Messwert liefern, Grenze nennen |
| **C** | große Beobachtung aus der Praxis ohne Begutachtung (z. B. Hoober 2013, NN/g) | nur Hinweis |
| **D** | Richtlinie oder Norm (WCAG, Apple HIG, Material) | nur Hinweis |

Jeder Wert im Messkern trägt seine Quelle. Werte ohne Quelle heißen **Annahme** und
werden im Bericht als solche ausgewiesen.

## Übersicht

| Thema | Studie | Stufe | Stichprobe | Kernaussage |
|---|---|---|---|---|
| Bequemer Daumenbereich | Le, Mayer, Bader, Henze, CHI 2018 | B | 16, Motion-Capture | ca. 36 cm² je Person, unabhängig von der Handygröße; Zentrum rechts in der Mitte, nicht unten |
| Maximale Daumenreichweite | Bergstrom-Lehtovirta, Oulasvirta, CHI 2014 | B | 20, 160 Bahnen | Grenze ist eine Parabel; nur die Fingerspanne sagt sie voraus |
| Zielgröße, Labor | Parhi, Karlson, Bederson, MobileHCI 2006 | B | 20 | Fehler fallen bis ca. 9,6 mm; Empfehlung 9,2 mm (einzeln), 9,6 mm (Serie) |
| Zielgröße, Feld | Henze, Rukzio, Boll, MobileHCI 2011 | B | 91.731 Installationen, 120 Mio. Taps | unter 8 mm über 40 % Fehler; Ränder fehleranfälliger als die Mitte |
| Treffzeit Finger | Bi, Li, Zhai, CHI 2013 (FFitts) | B | 12 | Fingerungenauigkeit σa = 1,5 mm (2D); T = 109,8 ms + 115,4 ms · ID_f |
| Tippgeschwindigkeit | Palin u. a., MobileHCI 2019 | B | 37.370 | 36,2 WPM im Mittel; rechter Daumen allein 30,2 WPM |
| Zeitmodell Handy | Holleis u. a., CHI 2007 | B | 7 Studien à 9–19 | Denkpause M = 1,35 s bestätigt; Tastenwerte gelten für Tastenhandys |
| Zeitmodell Touch | El Batran, Dunlop, MobileHCI 2014 | B− | 51 | Bewegungszeiten auf dem Tablet; ab 4 bit schlechte Passung |
| Umgreifen | Eardley, Roudaut, Gill, Thompson, CHI 2017 | B | 18 + 16 | größere Handys und fernere Ziele bewirken mehr Kippen und Drehen; keine Zeitkosten gemessen |
| Menütiefe | Geven, Sefelin, Tscheligi, MobileHCI 2006 | B− | 15 | schmale Hierarchien (4–8 je Ebene) besser als 64; nur auf dem kleinsten Gerät signifikant |

Die klassische Denkpause M = 1,35 s stammt aus Card, Moran & Newell (1983) und gilt als
Stufe A; Holleis 2007 hat sie für Handys übernommen und im Feld bestätigt.

## Studien im Einzelnen

### Le u. a. 2018: bequemer Bereich des Daumens

DOI 10.1145/3173574.3173605.
- **Methode:** 16 Personen (7 Frauen), 19–30 Jahre, Rechtshänder, Handlänge 163–219 mm
  (5. bis 95. Perzentil). OptiTrack mit 8 Kameras, 240 fps, Genauigkeit unter 1 mm.
  Vier Handys von 63 × 122 mm bis 83 × 159 mm (Gehäusemaß). Aufgabe: 60 s lang alles
  abtasten, was ohne Griffwechsel und ohne Überdehnen erreichbar ist.
- **Ergebnisse:**
  - Bequeme Fläche des Daumens je Person: 33,6 / 41,9 / 35,2 / 35,0 cm², Mittel
    36,4 cm² (SD 3,3).
  - Kein Zusammenhang mit der Gerätediagonale (r = −0,30, p = 0,70).
  - Schwerpunkt des Bereichs (abgelesen): etwa 25 mm vom rechten Rand und 77 mm über der
    Unterkante, bei allen vier Größen nahezu gleich.
  - Die Kontur, die mindestens 25 % der Personen erreichen (abgelesen), reicht etwa von
    15–30 mm bis 120–130 mm Höhe und bis etwa 70 mm nach links. Die Ecke unten rechts
    liegt außerhalb, dort sitzt der Daumenballen.
  - Mit größeren Geräten wandert der Griff nach oben. Die Ecke oben links ist ohne
    Griffwechsel nicht erreichbar.
- **Grenzen:** wenige, junge, rechtshändige Personen, im Sitzen. Gemessen wurde am
  Gehäuse, nicht am Bildschirm; die Geräte hatten deutlich breitere Ränder als heutige.
  Die abgelesenen Lagewerte haben etwa ±5 mm Ungenauigkeit.

### Bergstrom-Lehtovirta & Oulasvirta 2014: maximale Daumenreichweite

DOI 10.1145/2556288.2557354.
- **Methode:** 20 Personen (8 Frauen), Mittel 29,4 Jahre. Fingerspanne zwischen Daumen- und
  Zeigefingerspitze 161–220 mm (Mittel 189,7 mm). Gemessen auf einem iPad mini: der
  gestreckte Daumen fährt seine äußerste Bahn ab, während die Zeigefingerspitze auf der
  Rückseite an einer festen Stelle `d` liegt. 160 Bahnen.
- **Modell (mm):** `y = a·(x + h)² + s − d·(1 + a_k) − b_k` mit a = −0,013, h = −15,996,
  a_k = −0,257 und b_k = 64,655.
  - `s` ist die Fingerspanne, `d` der Abstand der Zeigefingerspitze von der Kante.
  - Die Bahn ist eine nach unten offene Parabel; ihr Scheitel liegt 16 mm neben der
    Zeigefingerlinie.
  - Von acht Handmaßen hängt die Reichweite nur mit der Fingerspanne zusammen
    (r = 0,70).
- **Güte:** Am Mittelwert passt das Modell mit R² = 0,95. Für einzelne Personen ergibt
  die Kreuzvalidierung R² = 0,68 und RMSE = 16 mm, etwa eine Fingerkuppe.
- **Grenzen:** Das Modell beschreibt, was der Daumen *gerade noch* erreicht, nicht was
  bequem ist. Die andere Hand durfte das Gerät stützen. Der Griff wird nur über `d`
  beschrieben; `d` muss man für einen typischen Einhandgriff schätzen.

### Parhi, Karlson & Bederson 2006: Zielgröße im Labor

DOI 10.1145/1152215.1152260.
- **Methode:** 20 Personen (17 Männer), 19–42 Jahre, Rechtshänder, Einhandbedienung mit
  dem Daumen. Gerät HP iPAQ h4155 mit 8,9-cm-Bildschirm (resistiv).
- **Einzelziele:**

  | Zielgröße | 3,8 mm | 5,8 mm | 7,7 mm | 9,6 mm | 11,5 mm |
  |---|---|---|---|---|---|
  | Fehler | 29,9 % | 12,9 % | 5,0 % | 2,8 % | 1,6 % |
  | Zeit | 1160 ms | 900 ms | 720 ms | 640 ms | 600 ms |

  Die Lage auf dem Bildschirm hatte keinen signifikanten Einfluss. Zwischen 9,6 und
  11,5 mm gab es keinen signifikanten Unterschied mehr bei den Fehlern.
- **Serienziele (Ziffernblock):** 5,8 mm 16,5 %, 7,7 mm 8,3 %, ab 9,6 mm 5,0 % Fehler.
  Der Bereich oben rechts war am bequemsten (5,7 von 7), unten rechts am unbequemsten
  (5,0 von 7).
- **Empfehlung der Autoren:** 9,2 mm für Einzelziele, 9,6 mm für Serien.
- **Grenzen:** kleiner, resistiver Bildschirm von 2006, überwiegend Männer.

### Henze, Rukzio & Boll 2011: Zielgröße im Feld

DOI 10.1145/2037373.2037395.
- **Methode:** Ein Spiel im Android-Market (Kreise antippen) mit 91.731 Installationen
  und 120.626.225 Taps; ausgewertet für vier verbreitete Geräte.
- **Fehler je Kreisdurchmesser:** 10 mm etwa 18–22 %, 15 mm 7,5–10 %, 20 mm 6–8 %,
  35 mm 3–4,5 %. Unter 8 mm über 40 %.
- **Lage:** Am Rand deutlich mehr Fehler als in der Mitte, bei Zielen unter 12 mm etwa
  31,7 % gegenüber 17,6 % (HTC Wildfire).
- **Weiteres:** Die Tap-Positionen sind systematisch verschoben. Eine
  Ausgleichsfunktion senkte die Fehler um 7,79 %.
- **Grenzen:** Spiel unter Zeitdruck, Haltung unbekannt, Geräte von 2010. Die
  Fehlerquoten liegen deshalb höher als im Labor; die Richtung stimmt mit Parhi überein.

### Bi, Li & Zhai 2013: FFitts-Gesetz

DOI 10.1145/2470654.2466180.
- **Methode:** 12 Personen (3 Frauen) auf einem HTC Nexus One (Bildschirm 48 × 80 mm).
  Getippt wurde mit dem Zeigefinger, das Gerät lag in der anderen Hand.
- **Ergebnisse:**
  - Absolute Fingerungenauigkeit σa = 0,94 mm (1D) bzw. 1,5 mm (2D).
  - 1D-Modell: T = 109,8 ms + 115,4 ms · ID_f (R² = 0,96).
  - Fehler bei 2D-Kreisen: 2,4 mm 65–66 %, 4,8 mm 25–27 %, 7,2 mm 7 %.
- **Grenzen:** Zeigefinger statt Daumen, kleine Stichprobe. Eine spätere Arbeit
  (arXiv:2101.05244) fand die Passung nicht in allen Fällen besser als beim klassischen
  Fitts-Gesetz.

### Palin u. a. 2019: Tippen auf dem Handy

DOI 10.1145/3338286.3340120.
- **Methode:** Webbasierte Abschreibaufgabe mit 37.370 Freiwilligen.
- **Ergebnisse:**
  - Im Mittel 36,17 WPM (SD 13,2), 2,3 % unkorrigierte Fehler.
  - Nach Haltung: beide Daumen 38,0, rechter Daumen allein 30,2, linker Daumen 30,8 WPM.
  - Nach Alter: 10–19 Jahre 39,6, 40–49 Jahre 28,9, 50–59 Jahre 26,3 WPM.
  - Ein Wort sind 5 Zeichen. Einhändig mit dem Daumen sind das also etwa 0,40 s je
    Zeichen, beidhändig etwa 0,32 s.
- **Grenzen:** Abschreiben statt eigenen Text formulieren; Freiwillige, eher jung;
  englische Sätze.

### Holleis u. a. 2007: Zeitmodell für Handys

DOI 10.1145/1240624.1240851.
- **Methode:** Sieben Studien mit je 9–19 Personen (41 % Frauen), meist im Alltag.
- **Ergebnisse:**
  - Denkpause M = 1,35 s, unverändert aus Card u. a. 1983, samt Regeln, wo ein M zu
    setzen ist.
  - Kleiner Blickwechsel 0,14 s; Tastendruck auf dem Tastenhandy 0,39 s.
  - Die Validierung wich bei einzelnen Durchgängen um −15 % bis +8 % ab, beim
    Mittelwert um 5 % bzw. 3 %.
- **Grenzen:** Tastenhandys. Ihr „Pointing“ (1,0 s) meint das Hinhalten des Handys an
  ein Objekt, nicht das Tippen auf dem Bildschirm, und taugt deshalb nicht für uns.

### El Batran & Dunlop 2014: Touch-Operatoren

DOI 10.1145/2628363.2628385.
- **Methode:** Kurzbeitrag mit 51 Personen (30 für Wischen und Zoomen, 21 für Tippen),
  iPad mini, Zeigefinger.
- **Ergebnisse:** Tippen MT = 54,38 + 13,27 · ID ms, Wischen 44,78 + 34,64 · ID ms,
  Zoomen 13,75 + 94,33 · ID ms (jeweils für ID 1–3). Ab ID 4 passt das Fitts-Gesetz
  schlecht; die Autoren sehen darin eine Grenze der bequemen Dehnung.
- **Grenzen:** Tablet, Zeigefinger, nur Bewegungszeiten ohne Reaktion, Kurzbeitrag.
  Die Zeiten liegen weit unter Bi 2013 und werden deshalb nur zum Vergleich geführt.

### Eardley u. a. 2017: Umgreifen

DOI 10.1145/3025453.3025835.
- **Methode:**
  - Studie 1: 18 Personen, Nachrichtenaufgabe, freie Griffwahl.
  - Studie 2: 16 Rechtshänder (18–50 Jahre) auf iPhone 4, 5, 6 und 6 Plus;
    Zielauswahl mit vorgegebenen Griffen.
- **Ergebnisse:** Größe und Zielposition beeinflussen Kippen und Drehen des Geräts
  signifikant. Kleinere Handys bewegen sich weniger. Liegt ein Ziel zu weit weg, wird
  umgegriffen oder das Gerät gedreht.
- **Grenzen:** Es gibt keine Zeit- oder Fehlerkosten für einen Griffwechsel. Die Kosten
  des Umgreifens bleiben deshalb eine Annahme.

### Geven, Sefelin & Tscheligi 2006: Menütiefe und -breite

DOI 10.1145/1152215.1152248.
- **Methode:** 15 Personen (14 kamen dreimal), drei Geräte von 2006 (Tastenhandys und
  ein PDA).
- **Ergebnisse:**
  - Schmale Hierarchien (4⁶ und 8⁴) waren besser als breite (16³, 64²).
  - Signifikant ist nur der Unterschied „sehr schmal“ gegen „sehr breit“ auf dem
    kleinsten Gerät.
  - Die Vorliebe blieb auch mit Übung bestehen.
- **Grenzen:** alte Geräte, kleine Stichprobe, große Streuung. Für heutige Touch-Apps
  gilt das nur als Hinweis.

## Folgen für den Messkern

Umgesetzt in `src/bedienung-regeln.mjs` (Werte in `ANNAHMEN`, je mit Quellenschlüssel).

| Vorher | Jetzt | Quelle |
|---|---|---|
| Daumenzonen als Ring um einen gedachten Drehpunkt (20–75 mm bequem, über 105 mm umgreifen) | **bequem:** Kontur aus Abb. 6, die mindestens ein Viertel der Personen bequem erreicht (Mittel der vier Geräte, 19 Punkte, Gehäusemaß). **dehnen:** außerhalb davon, aber innerhalb der Reichweiten-Parabel. **umgreifen:** jenseits der Parabel, der Griff muss sich ändern | Le 2018; BL 2014 |
| – | Parabel mit s = 189,7 mm (Mittel der Studie) und dem Handy-Beispiel der Autoren: Griff 50 mm über der Unterkante, α = 110°, d = 80 mm. Dass die Zeigefingerlinie zur Oberkante kippt, ist eine Annahme | BL 2014 |
| Ruhepunkt bei 60 % Breite und 72 % Höhe | Schwerpunkt des bequemen Bereichs: 25 mm vom Rand, 77 mm über der Unterkante | Le 2018 |
| Tap in die Mitte jedes Ziels | daumennächster Punkt im Ziel mit halber Mindestgröße Abstand zum Rand (Vorgehen, Annahme) | – |
| Mindestgröße 7 mm (Stufe C) | 9,2 mm für alle Alter; je Tap die erwartete Fehlerquote (lineare Interpolation der Labortabelle), Summe als `erwarteteFehltaps` | Parhi 2006 (Henze 2011: im Feld höher) |
| Zielgröße = sichtbarer Kasten | wirksame Trefffläche: von der Tap-Stelle aus waagerecht und senkrecht abgetastet (`elementFromPoint`), solange dasselbe Ziel getroffen wird; unsichtbare Vergrößerungen (`::after`, umschließendes `<label>`) zählen mit, ein überdeckender Nachbar zieht ab | Parhi 2006 misst die Fläche, die einen Tap annimmt, nicht die Grafik |
| Feld mit Fokus = kein Tap nötig | auf Touch-Geräten zählt Fokus nur nach einer eigenen Handlung; Autofokus beim Laden spart keinen Tap | Plattformverhalten: Safari und Chrome öffnen die Bildschirmtastatur nur bei Fokus aus einer Nutzergeste (kein Studienwert) |
| Vergleich aus einem Lauf, ohne Streuung | Median und Spannweite über Wiederholungen; Unterschied mit exaktem zweiseitigem Mann-Whitney-U-Test (bei Bindungen Permutation der Mittelränge), Effektstärke Cliffs δ, eingeordnet nach Romano et al. 2006 (< 0,147 / 0,33 / 0,474); gemessene Kennzahlen immer getestet | Mann & Whitney 1947, Cliff 1993, Romano et al. 2006 (Standardverfahren, keine Studienwerte) |
| Testperson tippt exakt in die Mitte | Tap-Punkt wie im Messkern, dazu zweidimensionale Normalstreuung mit σ der Persona (Standard 1,5 mm); Elemente als nummerierte Marken im Bild | Bi 2013 (σa); Set-of-Mark-Prompting, Yang et al. 2023 (arXiv 2310.11441) für die Zuordnung Bild ↔ Element |
| Modell ohne Abgleich mit Menschen | Einmaliger Abgleich: Zeitfaktor (Median echte ÷ KLM) mit 95-%-Perzentil-Bootstrap-Intervall, Spearmans ρ für die Rangfolge; Anpassung erst ab 5 Personen je Zelle | Efron & Tibshirani 1993 (Bootstrap); Spearman 1904; Nielsen 2000 (5 Personen) |
| Zeigezeit a = 0,1 s, b = 0,15 s ohne Quelle | a = 109,8 ms, b = 115,4 ms/bit, σa = 1,5 mm; gemessen mit dem Zeigefinger | Bi 2013 |
| Taste 0,35 s ohne Quelle | 0,40 s je Zeichen | Palin 2019 |
| Denkpause M = 1,35 s | bleibt | Card 1983, Holleis 2007 |
| Umgreifen mit Gewicht 3 | Gewicht bleibt nur für die Rangfolge im Daumenaufwand und ist als Annahme ausgewiesen; die Sperre nutzt die ungewichtete Zahl | Eardley 2017 misst keine Kosten |
| Menütiefe | kein Messwert | Geven 2006 zu schwach |

**Empfindlichkeit:** Am stärksten hängt das Ergebnis an der Griffhöhe. Mit dem Griff der Autoren
liegt die Mitte einer unteren Leiste auf einem 6,1-Zoll-Handy knapp (etwa 10 mm) jenseits der
Reichweite; ein 10 mm tieferer Griff würde sie erreichen und dafür oben verlieren. Le 2018 stützt das:
Ihr bequemer Bereich endet 15–30 mm über der Unterkante. Der Befund heißt deshalb „Griff anpassen“
(Handy verschieben oder umgreifen) und ist ◐ Modell, kein gemessener Fehler.

## Entwurfsverfahren (`src/verfahren-regeln.mjs`)

Anders als oben wurden diese Arbeiten **nicht im Volltext gelesen**, geprüft sind Titel, Autoren und Kernaussage aus Kurzfassung
oder Suchtreffer. Die Stufe ist deshalb vorläufig; bei arXiv-Arbeiten ist eine Begutachtung nicht geprüft. Sie begründen den **Aufbau** des Verfahrens und liefern keinen Messwert.

| Regel im Verfahren | Beleg | Stufe | Grenze |
|---|---|---|---|
| Mehrere Entwürfe nebeneinander statt nacheinander | Dow u. a. 2010, ACM TOCHI 17(4), doi:10.1145/1879831.1879836 | B, vorläufig | 33 Personen, Werbegrafik; Übertragung auf KI-Entwürfe ist eine Annahme |
| Entwürfe entstehen getrennt | Jansson und Smith 1991, Design Studies 12(1), 3–11 | B, vorläufig | Menschen, nicht KIs, hielten sich an gezeigte Beispiele |
| Eigenart und Üblichkeit getrennt zeigen, Eigenart nie als Note | Hekkert, Snelders, van Wieringen 2003, Br. J. Psychology 94, 111–124 | B, vorläufig | Produkte, nicht Apps; eine Wiederholung mit Kleidung kam zu einem anderen Ergebnis |
| Jeder Vergleich doppelt mit vertauschter Reihenfolge | Zheng u. a. 2023, arXiv:2306.05685; Shi u. a. 2024, arXiv:2406.07791 (15 Juroren, über 150.000 Bewertungen) | Vorabdruck | Textantworten, nicht Bilder |
| Keine KI beurteilt Eigenes, solange eine andere da ist | Panickssery, Bowman, Feng 2024, arXiv:2404.13076 | Vorabdruck | an Texten gezeigt |
| Rangfolge aus Paarvergleichen | Bradley und Terry 1952, Biometrika 39, 324–345 | Standardverfahren | – |
| Der Mensch entscheidet | Luera u. a. 2025, arXiv:2510.08783; Peng, Bigham, Wu 2025, arXiv:2511.20513 | Vorabdruck | auch 20 Fachleute waren sich bei 12.000 Vergleichen kaum einig (Krippendorffs α = 0,25) |

**Annahmen von LeifUI, nicht aus Studien:** klarer Favorit ab 90 %, mindestens 6 Urteile und 2 unabhängige KIs, höchstens 3 Finalisten,
Zahl der Entwürfe und Reparaturen je Umfang, gleiche Gewichte für Farbe, Aufbau, Schrift und Form in der Eigenart. Das Protokoll nennt die Schwellen der Auswertung als Annahme.

**Nicht belegt:** dass dieses Verfahren als Ganzes zu besseren Apps führt. Dafür fehlt ein Vergleich mit echten Nutzern.

## Raum und Knöpfe (`src/raum-regeln.mjs`)

Stand: 30.12.2026. Außer Parhi 2006 wurden diese Arbeiten **nicht im Volltext gelesen**: geprüft sind Kurzfassung,
Auszug, eine einzelne Tabelle oder ein Zitat in einer anderen Arbeit. Die Marken im Bericht heißen ● in Studien
gemessen, ◐ Modell oder Übertragung, ○ Annahme oder Richtlinie.

| Regel | Beleg | Geprüft an | Marke | Grenze |
|---|---|---|---|---|
| Fehlgriff zwischen Nachbarn: σ² = α·Maß² + σa² | Bi und Zhai, UIST 2016 (Dual Gaussian), Tabelle 1 | Parametertabelle | ◐ | Ziele bis 10 mm geprüft, darüber nicht hochgerechnet; x und y als unabhängig, Tipps mittig gezielt |
| Zwischen Gruppen mindestens 1,5-mal der Abstand innerhalb | Kubovy, Holcombe, Wagemans 1998 (Gesetz der Nähe); Steigung s = −7,63 aus Kubovy und Gepshtein, Abb. 14 | Buchkapitel, nicht die Originalarbeit | ◐ | Punktgitter, nicht Oberflächen; Abstand Kante zu Kante ist eine Annahme |
| Sichtbare Fläche oder Linie trennt auch ohne Abstand | Palmer 1992, doi:10.1016/0010-0285(92)90014-S | Kurzfassung | ◐ | – |
| Überschrift am Gruppenanfang trennt zusätzlich | – | – | ○ | Annahme gegen Fehlalarme |
| Feld und Abschicken höchstens 5° Sehwinkel auseinander | Tullis 1983 (Gruppen bis 5°) | Zitat in Folgearbeiten | ◐ | Textbildschirme; Übertragung auf den Weg zum Knopf |
| Knopf mindestens 9,2 mm (Hauptaktion), 44 px sonst | Parhi u. a. 2006; WCAG 2.2 SC 2.5.5 | Volltext (Parhi) | ● | Die Staffelung nach Wichtigkeit ist eine Annahme |
| Über 22 mm in beiden Richtungen bringt kaum noch etwas | Colle und Hiszem 2004 (20 mm), Chen u. a. 2013 (PMC3572909), ANSI/HFES 100-2007 | Kurzfassungen, Zitat | ◐ | Kiosk und Labor; Menschen mit motorischen Einschränkungen profitieren weiter |
| Sehabstand Handy 34 cm | Bababekova u. a. 2011, doi:10.1097/OPX.0b013e3182198792 (32 cm Web, 36 cm SMS) | Kurzfassung | ● | – |
| Sehabstand PC 65 cm | Charness u. a. 2008, doi:10.1177/154193120805201965 (206 Beschäftigte, 64–73 cm je Gruppe) | Auszug | ● | Büro an einer Universität |
| Sehabstand Tablet 40 cm, Laptop 55 cm; px je mm am Laptop | – | – | ○ | Annahmen |
| Seitenränder, Löcher, einseitiger Leerraum, Höchstmaß für Maus, Abstand vor „Löschen“ (4 mm, Maus 16 px) | – | – | ○ | Annahmen; Ränder nah an Material 3 |

**Was das Modell nicht hergibt:** Abstand zwischen großen Knöpfen verhindert kaum Fehlgriffe (die Streuung zählt
vor allem bei kleinen Zielen; Colle und Hiszem fanden zwischen 1 und 3 mm Abstand keinen Unterschied). „Löschen“
abzusetzen schützt vor Versehen beim Handeln, nicht vor dem Daneben-Tippen, und der Mindestabstand ist eine Annahme.

**Weißraum in Prozent:** Die Korridore in `weissraumKorridor()` (30–55 %) ließen sich nicht an den genannten
Studien festmachen (geprüft nur Auszüge) und gelten als **Annahme**. Coursaris und Kripintris 2012
(doi:10.4018/jebr.2012010103) fanden auf Webseiten über 50 % schlechtere Bedienbarkeit, messen aber anders.
`leifui raum` nennt den Anteil ohne Inhalt deshalb nur als Kenngröße.

## Offene Lücken

- **Griffverteilung:** wie oft wird einhändig, mit zwei Daumen oder mit dem Zeigefinger
  bedient? Bisher nur Hoober 2013 (Stufe C); eine begutachtete Quelle fehlt noch.
- **Navigationsmuster:** Tab-Leiste, verstecktes Menü und Gesten im direkten Vergleich.
  NN/g 2016 (179 Personen) ist Stufe C und wurde noch nicht im Original gelesen.
- **Ältere Menschen und motorische Einschränkungen:** Zielgröße und Reichweite bei
  über 60-Jährigen.
- **Kosten eines Griffwechsels** in Zeit und Fehlern.
- **Griffhöhe am heutigen Handy:** die wichtigste Stellgröße des Reichweitenmodells; bisher nur aus dem
  Beispiel von BL 2014 (Lumia 900). Eigene Messung mit wenigen Personen würde das Modell am meisten verbessern.

## Volltexte holen

Die ACM Digital Library ist frei zugänglich, sperrt aber automatische Abrufe aus
Containern. Mit dem verbundenen Firecrawl-Connector klappt es:
`firecrawl_scrape` mit `https://dl.acm.org/doi/pdf/<DOI>`, Format `markdown`,
Parser `pdf` (ca. 4–12 Credits je Studie). Volltexte nur lokal auswerten, nicht ins
Repo legen.
