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
import { windowsMessung, windowsBewertbar, windowsOhneEigeneZiele } from "./windows-regeln.mjs";
import { bewerten, berichtMd, personasLaden } from "./testpersonen-regeln.mjs";

/** Fehlertext aus PowerShells XML-Ausgabe (CLIXML). */
const klartext = (err) => (String(err).match(/<S S="Error">([^<]*)/)?.[1] ?? String(err)).replaceAll("_x000D__x000A_", "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim().slice(0, 400);

const ps = (script, ms = 25000) => new Promise((ok, no) => {
  if (process.platform !== "win32") return no(new Error("Live-Aufnahme benötigt Windows; nutze --dump datei.json."));
  // UTF-8, sonst kommen Umlaute in Fenstertiteln und Beschriftungen kaputt an.
  const encoded = Buffer.from(`$ProgressPreference = "SilentlyContinue"\n[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)\n${script}`, "utf16le").toString("base64");
  execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded], { encoding: "utf8", timeout: ms, maxBuffer: 16 * 1024 * 1024, windowsHide: true }, (e, aus, err) => {
    if (e) no(new Error(e.killed ? `Windows hat nach ${ms / 1000} s nicht geantwortet (PC stark ausgelastet?).` : klartext(err) || e.message.slice(0, 200)));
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
    if ($proc -eq "ApplicationFrameHost") {
      foreach ($k in $w.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition)) {
        if ($k.Current.ProcessId -ne $c.ProcessId) { $proc = (Get-Process -Id $k.Current.ProcessId -ErrorAction SilentlyContinue).ProcessName; break }
      }
    }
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

// Native UI Automation (wie Narrator): erkennt auch WinForms und andere klassische Fenster richtig,
// die der ältere .NET-Client nur als „Pane“ meldet. Der darf im selben Prozess auch nicht laufen,
// sonst liefert selbst die native Schnittstelle nur noch „Pane“.
const UIA_CS = String.raw`using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
namespace LeifUi {
  [ComImport, Guid("14314595-b4bc-4055-95f2-58f2e42c9855"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IElemente { int get_Length(); IElement GetElement(int i); }
  [ComImport, Guid("d22108aa-8ac5-49a5-837b-37bbb3d7591e"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IElement { void SetFocus(); void GetRuntimeId(); void FindFirst(); IElemente FindAll(int scope, [MarshalAs(UnmanagedType.IUnknown)] object bedingung);
    void FindFirstBuildCache(); void FindAllBuildCache(); void BuildUpdatedCache(); [return: MarshalAs(UnmanagedType.Struct)] object GetCurrentPropertyValue(int id); }
  [ComImport, Guid("30cbe57d-d9d0-452a-ab13-7ac5ac4825ee"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAutomation { void a(); void b(); IElement GetRootElement(); IElement ElementFromHandle(IntPtr h); void d(); void e(); void f(); void g(); void i(); void j(); void k(); void l(); void m(); void n(); void o(); void p(); void q(); void r();
    [return: MarshalAs(UnmanagedType.IUnknown)] object CreateTrueCondition(); }
  public static class Baum {
    static readonly string[] Typen = "Button,Calendar,CheckBox,ComboBox,Edit,Hyperlink,Image,ListItem,List,Menu,MenuBar,MenuItem,ProgressBar,RadioButton,ScrollBar,Slider,Spinner,StatusBar,Tab,TabItem,Text,ToolBar,ToolTip,Tree,TreeItem,Custom,Group,Thumb,DataGrid,DataItem,Document,SplitButton,Window,Pane,Header,HeaderItem,Table,TitleBar,Separator,SemanticZoom,AppBar".Split(',');
    static readonly List<string> Fest = new List<string> { "ComboBox", "Spinner", "Slider", "SplitButton" };
    static IAutomation Neu() { return (IAutomation)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("ff48dba4-60ef-4201-aa87-54103eef594e"))); }
    // Store-Apps (Rechner, Fotos …): das Fenster gehört ApplicationFrameHost, die App steckt als Kind darin.
    static string Gast(IAutomation auto, IElement rahmen, int eigene) {
      try {
        var kinder = rahmen.FindAll(2, auto.CreateTrueCondition());
        for (int i = 0; i < kinder.get_Length(); i++) {
          int id = (int)kinder.GetElement(i).GetCurrentPropertyValue(30002);
          if (id != eigene) return System.Diagnostics.Process.GetProcessById(id).ProcessName;
        }
      } catch { }
      return null;
    }
    public static Dictionary<string, object> Finden(string titel, string prozess, int pid) {
      var auto = Neu();
      var fenster = auto.GetRootElement().FindAll(2, auto.CreateTrueCondition());
      for (int i = 0; i < fenster.get_Length(); i++) {
        try {
          var e = fenster.GetElement(i);
          if ((bool)e.GetCurrentPropertyValue(30022)) continue;
          var r = e.GetCurrentPropertyValue(30001) as double[];
          if (r == null || r.Length < 4 || r[2] < 40 || r[3] < 40) continue;
          int id = (int)e.GetCurrentPropertyValue(30002);
          string name = e.GetCurrentPropertyValue(30005) as string ?? "", proc = "";
          try { proc = System.Diagnostics.Process.GetProcessById(id).ProcessName; } catch { }
          if (proc == "ApplicationFrameHost") proc = Gast(auto, e, id) ?? proc;
          bool passt = pid > 0 ? id == pid && name == titel
            : (titel != "" && name.IndexOf(titel, StringComparison.OrdinalIgnoreCase) >= 0) || (prozess != "" && string.Equals(proc, prozess, StringComparison.OrdinalIgnoreCase));
          if (passt) return new Dictionary<string, object> { { "hwnd", (int)e.GetCurrentPropertyValue(30020) }, { "titel", name }, { "prozess", proc }, { "pid", id },
            { "x", (int)r[0] }, { "y", (int)r[1] }, { "w", (int)r[2] }, { "h", (int)r[3] } };
        } catch { }
      }
      return null;
    }
    public static List<Dictionary<string, object>> Lesen(IntPtr hwnd, int hoechstens) {
      var auto = Neu();
      var alle = auto.CreateTrueCondition();
      var aus = new List<Dictionary<string, object>>();
      var offen = new Queue<KeyValuePair<IElement, string>>(); offen.Enqueue(new KeyValuePair<IElement, string>(auto.ElementFromHandle(hwnd), "Window"));
      // Die Grenze zählt nur ausgegebene Elemente: lange Listen mit unsichtbaren Einträgen verdrängen sonst den Rest.
      int gesehen = 0;
      while (offen.Count > 0 && aus.Count < hoechstens && gesehen < 6000) {
        var eltern = offen.Dequeue(); IElemente kinder;
        try { kinder = eltern.Key.FindAll(2, alle); if (kinder == null) continue; } catch { continue; }
        for (int i = 0; i < kinder.get_Length() && aus.Count < hoechstens && gesehen < 6000; i++) {
          gesehen++;
          try {
            var e = kinder.GetElement(i);
            int nr = (int)e.GetCurrentPropertyValue(30003) - 50000;
            string typ = nr >= 0 && nr < Typen.Length ? Typen[nr] : "Custom";
            if (typ == "TitleBar" || typ == "ScrollBar") continue; // Rahmen und Rollbalken stellt Windows
            // Store-Apps: die Titelleiste ist ein eigenes Fenster im Rahmen.
            if (typ == "Window" && (e.GetCurrentPropertyValue(30012) as string) == "ApplicationFrameTitleBarWindow") continue;
            if (!Fest.Contains(typ)) offen.Enqueue(new KeyValuePair<IElement, string>(e, typ));
            var weg = e.GetCurrentPropertyValue(30022); if (weg is bool && (bool)weg) continue; // unsichtbar
            var r = e.GetCurrentPropertyValue(30001) as double[];
            if (r == null || r.Length < 4 || double.IsInfinity(r[0]) || r[2] <= 1 || r[3] <= 1) continue;
            aus.Add(new Dictionary<string, object> { { "controlType", "ControlType." + typ }, { "eltern", eltern.Value },
              { "name", e.GetCurrentPropertyValue(30005) as string ?? "" }, { "automationId", e.GetCurrentPropertyValue(30011) as string ?? "" },
              { "helpText", e.GetCurrentPropertyValue(30013) as string ?? "" }, { "enabled", e.GetCurrentPropertyValue(30010) },
              { "offscreen", e.GetCurrentPropertyValue(30022) }, { "x", (int)r[0] }, { "y", (int)r[1] }, { "w", (int)r[2] }, { "h", (int)r[3] } });
          } catch { }
        }
      }
      return aus;
    }
  }
}`;

/** Liest UI-Automation-Baum (bis 400 Elemente) und optional ein Bild nur dieses Fensters. */
export async function windowsDumpHolen({ titel = "", prozess = "", pid = 0, bildPfad = "" } = {}) {
  const nurPid = Number.isInteger(Number(pid)) ? Number(pid) : 0; // legt das Fenster eindeutig fest
  const script = `
Add-Type -Namespace LeifUi -Name Win32 -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr v); [DllImport("user32.dll")] public static extern uint GetDpiForWindow(IntPtr h); [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr dc, uint f);'
try { [void][LeifUi.Win32]::SetProcessDpiAwarenessContext([IntPtr](-4)) } catch {}
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
${UIA_CS}
'@
$titel = ${psWert(titel)}
$prozess = ${psWert(prozess)}
$bild = ${psWert(bildPfad)}
$f = $null; for ($n = 0; $n -lt 3 -and -not $f; $n++) { if ($n) { Start-Sleep -Milliseconds 500 }; $f = [LeifUi.Baum]::Finden($titel, $prozess, ${nurPid}) }
if (-not $f) { throw "Kein passendes Windows-Fenster gefunden. Sichtbare Fenster: leifui windows --liste" }
$hwnd = [IntPtr]$f["hwnd"]
$dichte = 96; try { $d = [LeifUi.Win32]::GetDpiForWindow($hwnd); if ($d) { $dichte = [int]$d } } catch {}
$fen = [pscustomobject]@{ titel = $f["titel"]; prozess = $f["prozess"]; pid = $f["pid"]; x = $f["x"]; y = $f["y"]; w = $f["w"]; h = $f["h"] }
# Ein Fenster kann kurz leer sein, während die App es aufbaut.
$els = $null; for ($n = 0; $n -lt 4 -and -not $els.Count; $n++) { if ($n) { Start-Sleep -Milliseconds 700 }; $els = [LeifUi.Baum]::Lesen($hwnd, 400) }
if ($bild) {
  try {
    # PrintWindow zeichnet nur dieses Fenster, auch wenn andere davor liegen: keine fremden Inhalte im Bericht.
    $bmp = New-Object System.Drawing.Bitmap([int]$f["w"], [int]$f["h"])
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $dc = $g.GetHdc()
    $ok = [LeifUi.Win32]::PrintWindow($hwnd, $dc, 2)
    $g.ReleaseHdc($dc)
    if ($ok) { $bmp.Save($bild, [System.Drawing.Imaging.ImageFormat]::Png) }
    $g.Dispose(); $bmp.Dispose()
  } catch {}
}
ConvertTo-Json -InputObject @{ dichte = $dichte; fenster = $fen; elemente = @($els) } -Depth 4 -Compress
`;
  return JSON.parse(await ps(script, 90000));
}

/** Bewertet einen Windows-Dump mit LeifUI-Regeln (Desktop-Persona, Standard sara-30). */
export async function windowsBewerten({ dump, bildBuffer = null, personaIds = ["sara-30"] } = {}) {
  const { personas } = await personasLaden();
  const ausgewaehlt = personas.filter((p) => personaIds.includes(p.id));
  const bild = bildBuffer ? pngLesen(bildBuffer) : null;
  const messung = windowsMessung({ fenster: dump.fenster, elemente: dump.elemente, dichte: dump.dichte || 96, bild });
  // Windows-Standardknöpfe sind 23 px hoch (Win32-Richtlinie), nicht zu klein.
  const geraet = { id: "desktop", breite: messung.vw, hoehe: messung.vh, eingabe: "maus", einhaendig: false, toleranzPx: 1 };
  return (ausgewaehlt.length ? ausgewaehlt : [personas[0]]).map((persona) => ({
    persona: persona.id,
    geraet: "desktop",
    url: messung.url,
    messung,
    ergebnis: bewerten(messung, persona, geraet, { vorbilder: null }),
  }));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, std) => { const i = process.argv.indexOf(`--${n}`); return i > 0 && process.argv[i + 1] !== undefined && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : std; };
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
  const bewertbar = windowsBewertbar(laeufe[0].messung);
  const ohneZiele = bewertbar && windowsOhneEigeneZiele(laeufe[0].messung) ? "\n> Außer der Menüleiste keine Bedienelemente erkannt: Zielgrößen und Beschriftungen sind nicht geprüft.\n" : "";
  const gekappt = (dump.elemente?.length || 0) >= 400 ? "\n> Nur die ersten 400 sichtbaren Elemente geprüft.\n" : "";
  const md = bewertbar ? berichtMd(laeufe, {}) + ohneZiele + gekappt : "# Nicht bewertbar\n\nDas Programm meldet Windows keine Bedienelemente oder Texte (z. B. tkinter, Swing ohne Java Access Bridge, Spiele). Das ist kein bestandenes Ergebnis.\n";
  if (!bewertbar) process.exitCode = 3;
  await writeFile(path.join(ausgabe, "windows.md"), md);
  await writeFile(path.join(ausgabe, "windows.json"), JSON.stringify(bewertbar ? laeufe : [], null, 2));
  console.log(json ? JSON.stringify({ bewertbar, laeufe: bewertbar ? laeufe : [], bericht: path.join(ausgabe, "windows.md") }, null, 2) : md);
}
