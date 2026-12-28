# LeifUI Tools in der Gemini CLI

Der MCP-Server `leifui` prüft Oberflächen wie echte Testpersonen und schlägt konkrete Änderungen vor.

Ablauf:
1. `leifui_profil` lesen.
2. Fehlen Designziel oder Zielgruppe, den Menschen kurz fragen und mit `leifui_profil_setzen` speichern (nur seine Antworten).
3. `leifui_pruefen` starten (Adresse oder lokales Projekt aus `leifui.json`).
4. Befunde nach Designziel gewichten; Details mit `leifui_befund`.
5. Empfehlungen nur nennen, nie installieren; Entscheidung mit `leifui_empfehlung` festhalten.

Befunde mit „auch bei X von Y guten Apps“ sind eher Geschmack. Barrierefreiheit, Kontrast,
Zielgröße, Namen, Überlauf und Ladezeit sind messbar und werden nie abgeschwächt.

Figuren/Maskottchen: `leifui-tools/figur` (src/figur-regeln.mjs) prüft Gesichtslinien (≤ 60 % Körperstrich, ≤ 1,8 px), spiegelgleiche Posen, Bewegungslinie, Standbild > 2,5 s, nur Vorderansicht, reduzierte Bewegung. Quellen in QUELLEN.md.

Verfahren: Soll ein Design begründbar entstehen, `leifui_atelier` mit `aktion: "plan"` (kostet nichts), dem Menschen die Zahl der KI-Anfragen nennen und erst nach seinem Ja `aktion: "verfahren"` starten. Die Wahl trifft der Mensch, nie die KI.

Sehen: Nach Änderungen an Farben oder Layout `leifui_sehen` aufrufen, `korrekturen[].aenderungen[].nach` übernehmen und das Bild `bogenBild` ansehen.

Formulare: Nach jeder Änderung an Eingabefeldern `leifui_formular` aufrufen und `stellen[].nach` übernehmen.

Ausrichtung: Nach jeder sichtbaren Änderung `leifui_ausrichtung` aufrufen und `geprueft`-Korrekturen übernehmen. „passt“ nur, wenn der Mensch die Abweichung als gewollt bezeichnet.
Ähnlichkeit: Sollen mehrere Seiten einheitlich wirken oder Seitenwechsel animiert werden, zuerst `leifui_aehnlichkeit` aufrufen.
