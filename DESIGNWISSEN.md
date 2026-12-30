# Designwissen in LeifUI: Anti-Slop, Bereichsgrößen, Messung, Weißraum und Hintergrund

Verbindliche Referenz für die Regeln, Messfunktionen und KI-Prüfprompts in `leifui-tools` (`src/testpersonen-design.mjs`, `src/testpersonen-browser.mjs`, `src/testpersonen-regeln.mjs`, `src/atelier-auftraege.mjs`, `src/atelier-ki.mjs`, `src/juror-regeln.mjs`, `daten/rubrik-prinzipien.json`).

---

## 1. AI Slop – Ursachen, Erkennungszeichen und Messregeln

### Ursachen
- **Trainingsdaten-Homogenisierung:** Sprachmodelle lernen vor allem austauschbare Vorlagen und Marketing-Muster.
- **Statistischer Mode Collapse:** Ohne klare Vorgaben fällt das Ergebnis auf den häufigsten Mittelwert zurück.
- **RLHF & Typicality Bias:** Glatte, vertraute Durchschnittsoberflächen werden bei Vergleichen überproportional belohnt; Charakter und klare Haltung gehen verloren.
- **Fehlende Browser-Rückkopplung:** Ohne reale Messung im Browser (`getBoundingClientRect()`, Überlauf, Kontrast) werden statische Idealbilder statt belastbarer responsive Layouts erzeugt.

### Erkennung in LeifUI
| Befundart | Was LeifUI misst | Sicherheit |
|---|---|---|
| `karte-in-karte` | Verschachtelte Container mit eigener Fläche, Rahmen oder Schatten | ◐ wahrscheinlich |
| `uebergang-all` | `transition: all` mit laufender Dauer (`> 5` Elemente) | ● sicher |
| `ai-slop-muster` | Kombination mehrerer Signale (großer lila/blauer Verlauf, Pill-Spam, Karte-in-Karte, `transition: all`) | ○ Hinweis |
| `deko-animation` | Endlos laufende Animationen (`≥ 2`) | ○ Hinweis |
| `zu-viele-hervorhebungen` | Mehr als zwei optisch laute Elemente auf dem ersten Bildschirm | ◐ wahrscheinlich |

---

## 2. Fenster- und Bereichsgrößen am Handy, Tablet und PC

Orientiert an **Material Design 3 Window Size Classes** und **Apple Human Interface Guidelines**:

| Klasse / Gerät | Breite | Aufbau & Ränder | Bereichsgrenzen |
|---|---|---|---|
| **Compact (Handy)** | `< 600 px` | 1 Spalte, 4er-Raster, Rand `16 px` | Navigation unten oder Blatt; Kopfzeile `≤ 16 %` (flache Fenster `< 500 px`: `≤ 20 %`) |
| **Medium (Tablet / quer)** | `600–1023 px` (M3: `600–839`) | Rand `24 px`, 1–2 Spalten (50/50 bei geringer Dichte) | Schmale Navigationsleiste `64–88 px` |
| **Expanded / Desktop** | `≥ 1024 px` (M3: `840–1199`, Large `1200+`) | 12er-Raster, Rand `32 px+`, Container max. `1200–1280 px` | Seitenleiste `240–280 px` (max. `≤ 28 %` und `≤ 360 px`), Dialoge `400–640 px` (max. `800 px`) |

Weitere feste Größenregeln:
- **Zeilenlänge:** **45–75 Zeichen (`ch`)**, Optimum ~`66 ch`, Warnschwelle `> 80 ch` (`zeilenlaenge`, Bringhurst 2004 / WCAG 2.2 SC 1.4.8).
- **Touch-Ziele:** mindestens **44 × 44 px** (Apple HIG) bzw. **48 × 48 dp** (Material 3; physisch `7–9,2 mm`, Parhi u. a. 2006), mindestens `8 px` Abstand.
- **Proximity (Gestaltgesetz der Nähe):** Im `4/8`-px-Raster ist der Innenabstand einer Gruppe/Karte kleiner als der Außenabstand zur nächsten Gruppe (`abstand-naehe`).

---

## 3. Messverfahren in LeifUI

| Messgröße | Berechnung | Quelle / Modul |
|---|---|---|
| Zeilenlängen (`zeilenlaengen`) | Mehrzeilige Textblöcke: `min(breite / (fs × 0,52), zeichen / zeilen)` | `gestaltungMessen()` |
| Bereichsgrößen (`bereiche`) | `seitenleiste`, `dialoge`, `kopfFest` aus `getBoundingClientRect()` | `gestaltungMessen()` |
| Karte-in-Karte (`kartenVerschachtelt`) | Sichtbare Container mit Rahmen/Schatten/Fläche in einem gleichartigen Vorfahren | `gestaltungMessen()` |
| Abstand & Nähe (`abstandNaehe`) | Innenabstand vs. Lücke zu Geschwisterkarten (`aussen < innen × 0,65`) | `gestaltungMessen()` |
| Fluchtlinien & Balance | Zeilenanfänge auf `4 px` gerundet; Flächenbalance links/rechts & oben/unten | `layoutMetriken()` (AIM, Ngo 2003) |
| Gesamt- & Hintergrund-Unordnung | Haar-Wavelet-Subband-Entropie (gesamt & mit ausmaskierten Vordergrund-Boxen) | `subbandEntropie()`, `hintergrundEntropie()` (Rosenholtz 2007) |
| Weißraum | Pixel in der häufigsten Hintergrundfarbe (± Toleranz) nach Gerät | `weissraumAnteil()`, `weissraumKorridor()` |

---

## 4. Weißraum / leere Fläche

Es gibt keine starre Einheitsprozentzahl. `weissraumKorridor(vw)` unterscheidet nach Geräteklasse (Chaparro u. a. 2004, Reinecke u. a. 2013/2014, Miniukovich & De Angeli 2014/2015):

| Gerät | Ideal-Korridor | Warnschwelle (`wenig-weissraum`) |
|---|---|---|
| **Handy (`< 600 px`)** | `30–45 %` | `< 28 %` |
| **Tablet (`600–1023 px`)** | `35–50 %` | `< 32 %` |
| **Desktop (`≥ 1024 px`)** | `35–55 %` | `< 35 %` |

Die Prozentwerte sind eine **Annahme**: Sie ließen sich nicht an den genannten Studien festmachen (siehe
[EVIDENZ.md](EVIDENZ.md)). **Wo** Platz leer sein darf, prüft `leifui raum` je Gerät (Ränder, Löcher, einseitiger
Leerraum, Gruppenabstände).

- **Mikro-Weißraum:** Zeilenhöhe, Innenabstände, Abstand zwischen Symbol und Text.
- **Makro-Weißraum:** Seitenränder, Abschnittslücken, gewollter Außenraum neben `max-width`-Containern.

---

## 5. Hintergrund-Komplexität in Apps

Nach dem Drei-Schichten-Modell (Apple HIG, Material Design 3, WCAG 2.2):

1. **Hintergrund (Ruheschicht):** entsättigt, niedrigkontrastig, kein Musterlärm.
2. **Inhaltsflächen:** abgestufte Tonstufen statt verschachtelter Rahmen oder starker Schlagschatten.
3. **Vordergrund / Aktionen:** hoher Kontrast, genau eine klar hervorgehobene Hauptaktion.

Geprüfte Grenzen:
- **`text-auf-hintergrundbild` (● sicher):** Kein roher Text direkt auf Foto, Muster oder kräftigem Verlauf ohne deckende Fläche oder Abdunklung (Scrim) dazwischen; Textkontrast überall `≥ 4,5 : 1` (Großtext/UI `≥ 3 : 1`).
- **`hintergrund-komplex` (○ Hinweis):** Maskierte Hintergrund-Subband-Entropie `> 1,8` (ab `> 2,6` mittel) signalisiert zu unruhige Hintergrundflächen oder Texturen.
- **Keine konkurrierende Deko-Bewegung:** höchstens eine begründete Endlosanimation; `prefers-reduced-motion` stets respektieren.

---

## 6. Kontrast als Regler für Wichtigkeit

Kontrast ist jeder Unterschied, nicht nur Farbe, und er wirkt stufenlos und relativ. Reihenfolge beim Gestalten (`leifui kontrast` misst es):

1. Festlegen, was zuerst gesehen werden soll. Genau das hervorheben, meist mit zwei oder drei Kontrastarten.
2. Reicht das nicht, die Umgebung glätten (entsättigen, Schmuck weg, Bewegung anhalten), statt die Hauptsache weiter zu steigern.
3. Gegenkontrast nutzen: gegen die Richtung der Umgebung setzen (hell gegen dunkel, farbig gegen neutral).
4. Unterschiede deutlich machen oder weglassen. Fast Gleiches wirkt wie ein Fehler.
5. Kleine Teile schlicht halten, sonst werden Details zu Rauschen.

## Quellen
Alle vollständigen Literatur- und Normangaben stehen in `daten/personas.json` unter `quellen` sowie in [QUELLEN.md](QUELLEN.md).
