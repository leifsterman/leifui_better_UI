# LeifUI als Claude-Mod

`/leifui <was gestaltet wird>` öffnet ein Fenster neben dem Chat und führt durch ein festes Verfahren: Plan, Entwürfe von
Claude, GPT und Gemini, Messung im Browser und mit [Impeccable](https://impeccable.style), Reparatur, Jury, deine Wahl.

## Einrichten

LeifUI selbst muss auf dem Rechner liegen, der Mod steuert es nur. Im Ordner von LeifUI:

```powershell
claude plugin marketplace add .
```

```powershell
claude plugin install leifui@leifui
```

Der Mod sucht LeifUI in dieser Reihenfolge: Ordner aus seinen Einstellungen, Ordner neben dem Mod, der Ort des letzten
Starts von `leifui app`. Im offenen Projekt sucht er absichtlich nicht, sonst könnte ein fremdes Projekt eigenen Code
unterschieben. Liegt LeifUI nur dort, den Ordner in den Einstellungen des Mods eintragen.

## Befehle

| Befehl | Wirkung |
|---|---|
| `/leifui Gießplan für Zimmerpflanzen` | zeigt den Plan mit der Zahl der KI-Anfragen, startet noch nichts |
| `/leifui los` | startet den gezeigten Plan |
| `/leifui stand` | wo der Lauf steht |
| `/leifui nehmen 2` | wählt Entwurf 2, danach erscheinen Urheber, Jury und Messwerte |
| `/leifui fenster` | öffnet das ganze Atelier zum Durchklicken, auch für „Erst Bild“ (Bild selbst malen lassen, LeifUI baut es nach) |
| `/leifui pruefen <Datei oder Adresse>` | prüft eine vorhandene Oberfläche mit Impeccable und LeifUI |
| `/leifui hilfe` | diese Übersicht |

Alles geht auch über die Knöpfe im Fenster. Schließt man es, läuft das Verfahren weiter.

## Was der Mod darf und tut

- Er startet `node` mit LeifUI und spricht nur mit dessen Server auf diesem Rechner (`127.0.0.1`, mit Einmalkennung).
- KI-Anfragen stellt LeifUI über deine eigenen Anmeldungen, erst nach „Starten“.
- „Claude umsetzen lassen“ schickt einen Auftrag mit dem gewählten Design in den Chat, erst nach deinem Klick.
- Vor deiner Wahl bekommt der Mod weder Urheber noch Jury-Ergebnis vom Server.

## Entwickeln

```powershell
claude plugin validate claude-mod
```

```powershell
claude plugin test claude-mod
```

Geprüft mit Claude Code 2.1.358. In 2.1.317 fehlt der Fortschrittsbalken; der Mod zeigt den Stand dort als Text.

Impeccable ist von Paul Bakaus (Apache-2.0). LeifUI startet das unveränderte Original und ist nicht damit verbunden.
