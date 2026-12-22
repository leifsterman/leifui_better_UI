#!/usr/bin/env node
// LeifUI Windows-Prüfung (Desktop): prüft native Windows-Programme per UI Automation (Narrator-Baum, Zielgröße, Kontrast).
//   leifui windows --liste
//   leifui windows --titel "Editor" | --prozess notepad [--ausgabe ordner] [--json]
//   leifui windows --dump fenster.json [--bild fenster.png] [--dichte 96]
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { berichtBasis } from "./orte.mjs";
import { pngLesen } from "./android-regeln.mjs";
import { windowsMessung } from "./windows-regeln.mjs";
import { bewerten, berichtMd, personasLaden } from "./testpersonen-regeln.mjs";

const ps = (script, ms = 25000) => new Promise((ok, no) => {
  if (process.platform !== "win32") return no(new Error("Live-Aufnahme benötigt Windows; nutze --dump datei.json."));
  const encoded = Buffer.from(`$ProgressPreference = "SilentlyContinue"\n${script}`, "utf16le").toString("base64");
  execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded], { encoding: "utf8", timeout: ms, maxBuffer: 16 * 1024 * 1024, windowsHide: true }, (e, aus, err) => {
    if (e) no(new Error((err || e.message).trim().slice(0, 400)));
    else ok(String(aus || "").trim());
  });
});

/** Fremder Text (Fenstertitel) nie im Skripttext: PowerShell beendet Zeichenketten auch bei ‘ ’ ‚ ‛. */
const psWert = (s) => `[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${Buffer.from(String(s || ""), "utf8").toString("base64")}'))`;

/** Listet alle sichtbaren Hauptfenster auf dem Windows-Desktop. */
export async function windowsFensterListe() {
  const script = `
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$root = [System.Windows.Automation.AutomationElement]::RootElement
$wins = $root.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition)
$out = @()
foreach ($w in $wins) {
  try {
    $c = $w.Current
    if ($c.IsOffscreen) { continue }
    $r = $c.BoundingRectangle
    if ($r.Width -lt 40 -or $r.Height -lt 40) { continue }
    $proc = (Get-Process -Id $c.ProcessId -ErrorAction SilentlyContinue).ProcessName
    $out += [pscustomobject]@{ titel = $c.Name; prozess = $proc; pid = $c.ProcessId; x = [int]$r.X; y = [int]$r.Y; w = [int]$r.Width; h = [int]$r.Height }
  } catch {}
}
$out | ConvertTo-Json -Compress
`;
  const roh = await ps(script);
  if (!roh) return [];
  const parsed = JSON.parse(roh);
  return Array.isArray(parsed) ? parsed : [parsed];
}

/** Alle laufenden Prozesse mit Elternprozess und Startzeit (ms). */
export async function windowsProzesse() {
  const roh = await ps(`Get-CimInstance Win32_Process | Where-Object { $_.CreationDate } | ForEach-Object { [pscustomobject]@{ pid = [int]$_.ProcessId; eltern = [int]$_.ParentProcessId; start = [DateTimeOffset]::new($_.CreationDate).ToUnixTimeMilliseconds() } } | ConvertTo-Json -Compress`);
  return roh ? [].concat(JSON.parse(roh)) : [];
}

/** Liest UI-Automation-Baum (bis 400 Elemente) und optional ein Fenster-Screenshot aus Windows. */
export async function windowsDumpHolen({ titel = "", prozess = "", pid = 0, bildPfad = "" } = {}) {
  const nurPid = Number.isInteger(Number(pid)) ? Number(pid) : 0; // legt das Fenster eindeutig fest
  const script = `
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Drawing
$titel = ${psWert(titel)}
$prozess = ${psWert(prozess)}
$bild = ${psWert(bildPfad)}
$root = [System.Windows.Automation.AutomationElement]::RootElement
$wins = $root.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition)
$target = $null
foreach ($w in $wins) {
  try {
    $c = $w.Current
    if ($c.IsOffscreen) { continue }
    $r = $c.BoundingRectangle
    if ($r.Width -lt 40 -or $r.Height -lt 40) { continue }
    $proc = (Get-Process -Id $c.ProcessId -ErrorAction SilentlyContinue).ProcessName
    if ((${nurPid} -gt 0 -and $c.ProcessId -eq ${nurPid} -and $c.Name -eq $titel) -or (${nurPid} -eq 0 -and (($titel -and $c.Name -like ('*' + $titel + '*')) -or ($prozess -and $proc -eq $prozess)))) {
      $target = @{ el = $w; cur = $c; proc = $proc; rect = $r }
      break
    }
  } catch {}
}
if (-not $target) { throw "Kein passendes Windows-Fenster gefunden." }
$r = $target.rect
$fen = [pscustomobject]@{ titel = $target.cur.Name; prozess = $target.proc; pid = $target.cur.ProcessId; x = [int]$r.X; y = [int]$r.Y; w = [int]$r.Width; h = [int]$r.Height }
$desc = $target.el.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition)
$els = @()
$i = 0
foreach ($d in $desc) {
  if ($i -ge 400) { break }
  $i++
  try {
    $dc = $d.Current
    $dr = $dc.BoundingRectangle
    if ($dr.Width -le 1 -or $dr.Height -le 1) { continue }
    $els += [pscustomobject]@{
      controlType = $dc.ControlType.ProgrammaticName
      name = $dc.Name
      automationId = $dc.AutomationId
      helpText = $dc.HelpText
      enabled = $dc.IsEnabled
      offscreen = $dc.IsOffscreen
      x = [int]$dr.X; y = [int]$dr.Y; w = [int]$dr.Width; h = [int]$dr.Height
    }
  } catch {}
}
if ($bild) {
  try {
    $bmp = New-Object System.Drawing.Bitmap([int]$r.Width, [int]$r.Height)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.CopyFromScreen([int]$r.X, [int]$r.Y, 0, 0, $bmp.Size)
    $bmp.Save($bild, [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose(); $bmp.Dispose()
  } catch {}
}
[pscustomobject]@{ dichte = 96; fenster = $fen; elemente = $els } | ConvertTo-Json -Depth 4 -Compress
`;
  return JSON.parse(await ps(script, 30000));
}

/** Bewertet einen Windows-Dump mit LeifUI-Regeln (Desktop-Persona, Standard sara-30). */
export async function windowsBewerten({ dump, bildBuffer = null, personaIds = ["sara-30"] } = {}) {
  const { personas } = await personasLaden();
  const ausgewaehlt = personas.filter((p) => personaIds.includes(p.id));
  const bild = bildBuffer ? pngLesen(bildBuffer) : null;
  const messung = windowsMessung({ fenster: dump.fenster, elemente: dump.elemente, dichte: dump.dichte || 96, bild });
  const geraet = { id: "desktop", breite: messung.vw, hoehe: messung.vh, eingabe: "maus", einhaendig: false };
  return (ausgewaehlt.length ? ausgewaehlt : [personas[0]]).map((persona) => ({
    persona: persona.id,
    geraet: "desktop",
    url: messung.url,
    messung,
    ergebnis: bewerten(messung, persona, geraet, { vorbilder: null }),
  }));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, std) => { const i = process.argv.indexOf(`--${n}`); return i > 0 && !process.argv[i + 1]?.startsWith("--") ? process.argv[i + 1] : std; };
  const json = process.argv.includes("--json");
  if (process.argv.includes("--liste")) {
    const liste = await windowsFensterListe();
    console.log(json ? JSON.stringify(liste, null, 2) : liste.map((w) => `- [${w.prozess}] ${w.titel} (${w.w}×${w.h})`).join("\n"));
    process.exit(0);
  }
  const ausgabe = path.resolve(arg("ausgabe", path.join(berichtBasis(), "windows")));
  await mkdir(ausgabe, { recursive: true });
  let dump, bildBuffer = null;
  if (arg("dump", null)) {
    dump = JSON.parse(await readFile(path.resolve(arg("dump")), "utf8"));
    if (arg("bild", null) && existsSync(path.resolve(arg("bild")))) bildBuffer = await readFile(path.resolve(arg("bild")));
  } else {
    const titel = arg("titel", "");
    const prozess = arg("prozess", "");
    if (!titel && !prozess) {
      console.error("Aufruf: leifui windows --liste | --titel \"…\" | --prozess … | --dump datei.json");
      process.exit(2);
    }
    const bildPfad = path.join(ausgabe, "windows-fenster.png");
    dump = await windowsDumpHolen({ titel, prozess, pid: arg("pid", 0), bildPfad });
    if (existsSync(bildPfad)) bildBuffer = await readFile(bildPfad);
  }
  const laeufe = await windowsBewerten({ dump, bildBuffer });
  // Ohne lesbare Elemente ist „keine Befunde“ kein gutes Ergebnis, sondern gar keins.
  const bewertbar = laeufe[0].messung.ziele.length + laeufe[0].messung.schriften.length > 0;
  const md = bewertbar ? berichtMd(laeufe, {}) : "# Nicht bewertbar\n\nDas Programm meldet Windows keine Bedienelemente oder Texte (z. B. tkinter, Swing ohne Java Access Bridge, Spiele). Das ist kein bestandenes Ergebnis.\n";
  if (!bewertbar) process.exitCode = 3;
  await writeFile(path.join(ausgabe, "windows.md"), md);
  await writeFile(path.join(ausgabe, "windows.json"), JSON.stringify(bewertbar ? laeufe : [], null, 2));
  console.log(json ? JSON.stringify({ bewertbar, laeufe: bewertbar ? laeufe : [], bericht: path.join(ausgabe, "windows.md") }, null, 2) : md);
}
