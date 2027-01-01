# LeifUI Atelier – Konzept

Stand 18.12.2026. Bedienung: [LIESMICH.md](LIESMICH.md), Abschnitt „Atelier“.

## Wozu

Das Studio (`leifui ui`) ändert eine vorhandene Oberfläche Stück für Stück. Es fehlte der Weg davor und danach:
aus einem Satz mehrere **verschiedene** Designs entwerfen, eines auswählen, daraus wieder Varianten machen, es auf
die **ganze App** ausbauen, alles **durchklicken** und jeden Bereich einzeln weiter verändern und kommentieren.

## Der Weg

```
 Auftrag ─► Richtungen ─► Varianten ─► Ganze App ─► Bereiche ─► Übergabe
            (Stile)       (im Stil)    (alle Seiten) (x neue)    (HTML, Auftrag)
                 ▲             ▲            │            │
                 └─────────────┴── Selbstkritik und Kommentare
```

| Schritt | Was entsteht | Was der Mensch tut |
|---|---|---|
| 1. Auftrag | Thema, Seiten, eigene Kriterien | einen Satz schreiben, Kriterien anpassen |
| 2. Richtungen | 2–8 Stile mit eigener Idee, Farbe, Schrift und Aufbau, jeder als Startseite | nebeneinander ansehen, merken, verwerfen |
| 3. Varianten | 2–8 Fassungen **innerhalb** eines Stils | beste Fassung wählen |
| 4. Ganze App | alle übrigen Seiten im gewählten Design | durchklicken |
| 5. Bereiche | 2–10 neue Fassungen eines Bereichs, jede in der ganzen App klickbar | Bereich antippen, Wunsch, Kommentar, Screenshot |
| 6. Übergabe | eine HTML-Datei mit der ganzen App, Auftrag für die KI im Code | übernehmen |

Jedes Design ist ein **Knoten im Stammbaum**. Nichts wird überschrieben: Varianten hängen unter ihrem Stil,
Änderungen am selben Design bekommen einen nummerierten Stand, zu dem man zurückkann.

## Damit die Designs wirklich verschieden sind

Fragt man ein Modell nach vier Designs, kommen oft vier Fassungen desselben. Deshalb **teilt der Code Karten aus**:
Jede Richtung bekommt vorab Aufbau, Schriftcharakter, Farbstrategie, Form und Dichte; Aufbau, Schrift und Farbe
wiederholen sich in einer Runde nicht. Das Modell füllt die Karte mit einer Idee aus dem Thema. Danach prüft der
Code die Paletten: zu ähnliche Farben werden gemeldet, zu schwacher Kontrast der Grundfarben wird korrigiert.

Varianten eines Stils bekommen stattdessen **eine** Achse, die sich ändern darf (Aufbau, Gewichtung, Dichte,
Farbmenge, Navigation, Form, Bild, Ton). Alles andere bleibt, damit man sieht, was die Achse bewirkt.

## Festes Verfahren

Neben dem freien Weg gibt es einen festen (`leifui verfahren`), für den Fall, dass am Ende begründbar sein soll, warum es dieses
Design wurde. Er nutzt dieselben Bausteine, aber die Regeln stehen vorher fest.

```
 Plan ─► Entwerfen ─► Messen ─► Reparieren ─► Jury ─► Du entscheidest ─► Protokoll
 (Prüfsumme) (getrennt)  (Browser,    (nur bei weniger  (blind,   (blind)
                          Impeccable)  Messfehlern)      doppelt)
```

- **Besonders, aber messbar:** Der Code teilt Karten aus und lässt Schriften weg, die Impeccable als zu oft gesehen meldet. Welche das
  sind, fragt LeifUI bei jedem Lauf die geladene Fassung von Impeccable, statt ihre Liste zu übernehmen. Ein bewusst üblicher Entwurf
  desselben Auftrags liefert den Nullpunkt; der Abstand dazu heißt Eigenart. Er fließt in keine Wertung ein.
- **Drei Arten von Aussagen bleiben getrennt:** Messwert (●), Meinung einer KI (○), Entscheidung des Menschen (◆). Es gibt keine Gesamtnote.
- **Jury:** Paarvergleiche, jeder doppelt mit vertauschter Reihenfolge. Keine KI beurteilt Eigenes, solange eine andere da ist. Die
  Unsicherheit kommt aus wiederholtem Ziehen der Urteile. Unter 6 Urteilen oder 2 unabhängigen KIs nennt LeifUI höchstens eine Tendenz.
- **Blind:** Vor der Wahl liefert der Server weder Urheber noch Jury-Ergebnis, auch nicht an den Mod. Wer vorher aufdeckt, sieht das im Protokoll.
- **Ausfälle:** Kontingent oder Anmeldung weg: Die KI fällt für den Lauf aus. Einzelne unbrauchbare Antwort: zweiter Versuch, dann
  übernimmt eine andere KI. Jede Abweichung vom Plan steht im Protokoll.

App-Fenster (`leifui app`), Atelier und Claude-Mod (`claude-mod/`) zeigen denselben Lauf auf demselben lokalen Server. Der Mod
rechnet nichts selbst: Er liest den Stand, zeigt ihn und schickt die Entscheidungen.

## Selbstkritik mit Sperrklinke

Eine Runde „Verbessern“:

1. **Messen** (●): Kontrast, Tippflächen, Schriftgröße, Überlauf im echten Browser. Gleiche Seite, gleiches Ergebnis.
2. **Kritik** (○): Ein eigener KI-Aufruf ohne Wissen über den Entwurfsweg bewertet Bilder nach den **eigenen Kriterien**
   des Projekts (Note 1–5 je Kriterium) und nennt die schwächsten Stellen.
3. **Überarbeiten:** nur die genannten Bereiche, nicht das ganze Design.
4. **Vergleichen:** Der Juror sieht alt und neu, zweimal, mit vertauschter Reihenfolge.
5. **Sperrklinke:** Die neue Fassung gilt nur, wenn sie gewinnt und keine neuen Messfehler hat. Behebt sie
   Messfehler, reicht ein Gleichstand. Sonst bleibt der alte Stand, die Runde steht als „verworfen“ im Verlauf.

Nach zwei verworfenen Runden hintereinander hört der Lauf auf. Noten des Kritikers sind eine Meinung und werden nie mit
Messwerten verrechnet. Offene Kommentare des Menschen gehen immer vor den Befunden der KI: Eine Runde, die sie umsetzt, braucht
keinen gewonnenen Vergleich, sie darf nur keine neuen Messfehler bringen. Der alte Stand bleibt erreichbar.

**Geschmack:** Gemerkte und verworfene Designs gehen als Vorliebe in die nächsten Aufträge dieses Projekts ein.

## Simulation

Ein Design ist eine HTML-Datei mit allen Seiten. Klickbar wird es über Angaben im HTML, nicht über Skripte der KI:

| Angabe | Wirkung |
|---|---|
| `data-geh="kalender"` | zur Seite wechseln, Zurück funktioniert |
| `data-schalter="#id"` | Menü, Blatt oder Dialog öffnen und schließen |
| `data-wahl="gruppe"` | eines aus einer Gruppe auswählen (Reiter, Filter) |
| `data-haken` | abhaken |
| `data-anlegen="#liste"` | Text aus dem Feld als neuen Eintrag in die Liste setzen |
| `data-bereich="kopf"` | Bereich, der einzeln verändert und kommentiert werden kann |

So verhält sich die Simulation bei jedem Design gleich, und fremdes Skript läuft nie: Skripte werden
entfernt, der Rahmen ist abgeschottet (`sandbox`, CSP mit Einmalkennung, kein Netz außer Schriften).

**Bestehende App:** Statt HTML zu erzeugen, legt das Atelier CSS über die echte, lokal laufende App (Vorschau des Studios, eigene Adresse).
Man klickt in der echten App; Varianten, Bereiche, Kommentare und Selbstkritik funktionieren gleich.

## Echte React-Entwürfe (nur auf Wahl)

Ohne Haken bleibt alles HTML wie oben. Mit „Mit echten React-Bibliotheken bauen“ (oder `react: true` im MCP) schreibt
die KI je Design ein JSX-Modul, das mit esbuild gebaut wird. Wählbar: Base UI, Sonner, cmdk, NumberFlow, Motion.

- **Pakete** liegen in `~/.leifui/baukasten`, nie im geprüften Projekt. Geladen werden sie erst bei der ersten Wahl,
  mit festen Fassungen und ohne Installationsskripte.
- **Skript der KI läuft hier** (anders als bei HTML-Entwürfen), im selben abgeschotteten Rahmen: `sandbox` ohne eigene
  Herkunft, CSP mit Einmalkennung, kein Netz außer Schriften.
- **Beim Bauen** sind nur React und die gewählten Bibliotheken importierbar; jede Datei außerhalb der Pakete wird abgelehnt.
- **Grenzen:** Fassungen einzelner Bereiche (Kommentare gehen), Bilder, Impeccable-Messung und das feste Verfahren
  gibt es für React-Entwürfe noch nicht.

## Erst Bild, dann Code

Der Gedanke stammt aus [Impeccable](https://impeccable.style) (Paul Bakaus, Apache-2.0): Ein Bildgenerator entwirft freier als
eine KI, die gleich HTML schreibt. Umsetzung, Texte und Messung sind LeifUIs eigene; übernommen wurde nichts.

LeifUI ruft dabei **kein Bildmodell** auf. Das Bild lässt der Mensch in einem Programm seiner Wahl malen.

1. **Bildaufträge:** Die KI schreibt ein bis vier fertige Texte mit verschiedenem Aufbau, Farben und Inhalt.
2. **Malen:** Der Mensch kopiert einen Auftrag, lässt ihn malen und fügt das Bild ein (Ziehen, Strg+V oder Datei). Ein eigenes Bild oder eine Skizze geht auch ohne Auftrag.
3. **Messen:** Farben und Flächen liest der Browser aus dem Bild. Die KI benennt Aufbau, Schrift und Bildteile; ihre Farben rasten auf den gemessenen ein.
4. **Bauen:** Es entsteht ein normales Design mit klickbaren Seiten. Fotos und Zeichnungen werden aus dem Bild ausgeschnitten, Texte sind immer echter Text.
5. **Angleichen:** Bild und Design werden im Browser verglichen (Farbe und Aufbau, 0 bis 100). Bis zu zwei Runden bessern nach; eine Runde bleibt nur, wenn die Nähe steigt und kein neuer Messfehler entsteht.

Die Nähe ist ein grober Anhaltspunkt, kein Urteil über die Qualität. Ein Querformat wird für ein Handy-Design abgelehnt und umgekehrt.

## Bilder im Design

Auch hier malt der Mensch selbst, LeifUI schreibt den Auftrag:

- **Stimmungsbild** je Richtung, um Stile besser zu vergleichen,
- **Bildplätze** im Design (`src="bild:name"`), die bis dahin als ruhige Fläche mit Beschreibung stehen.

Unter „Stil“ stehen dafür „Auftrag kopieren“ und „Bild einsetzen“. Das Bild bleibt im Projekt.

## Wo man damit arbeitet

| Ort | Weg |
|---|---|
| **KI-App** (Claude, Codex, Gemini) | MCP-Werkzeug `leifui_atelier`: startet das Atelier und nennt die Adresse für den eingebauten Browser, zeigt eine Vergleichstafel als Bild direkt im Chat, liest Kommentare samt Screenshots. Die Chat-KI kann auch **eigene** Designs einreichen |
| **PowerShell** | `leifui atelier` öffnet ein eigenes Fenster; jeder Schritt geht auch als Befehl (`leifui atelier varianten 2 --anzahl 4`) |
| **Eigene App** | `leifui app`: dasselbe Fenster unabhängig von einem Projekt, unter Windows mit Startsymbol |
| **Claude-Mod** | `/leifui <Beschreibung>`: Plan, Fortschritt, blinde Wahl und Ergebnis neben dem Chat |
| **Browser** | dieselbe Oberfläche unter `127.0.0.1` |
| **Weitergeben** | eine HTML-Datei ohne Server, klickbar auf jedem Gerät |

Alle Wege schreiben über denselben lokalen Server in `.leifui/atelier/`. Was in der PowerShell entsteht, erscheint
in der offenen Oberfläche von selbst.

## Grenzen

- Entwürfe nutzen die lokale Anmeldung von Claude Code, Codex oder Gemini CLI und deren Kontingent.
- Die Simulation zeigt Bedienung und Wege, keine echten Daten und keine Fachlogik.
- Der KI-Juror kann irren. Er entscheidet, ob eine Überarbeitung den alten Stand ersetzt. Zwischen Designs gibt er im Verfahren nur eine Meinung ab; wählen tut der Mensch.
- Das Verfahren zeigt, welcher dieser Entwürfe besser abschneidet, nicht, ob es bessere gäbe. Echte Nutzertests ersetzt es nicht.
- Schriften lädt der Browser von Google Fonts; ohne Netz erscheinen Ersatzschriften.
