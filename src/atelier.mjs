#!/usr/bin/env node
// LeifUI Atelier – Befehle für PowerShell und Terminal. Ohne Befehl öffnet sich das Fenster.
import { lstat, readFile, readlink, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { atelierVerbinden, fensterOeffnen } from "./atelier-client.mjs";
import { bildentwurfFinden, bildwegZeilen } from "./bildweg-regeln.mjs";
import { verfahrenZeilen } from "./verfahren-regeln.mjs";

export const HILFE = `leifui atelier – mehrere Designs entwerfen, vergleichen, durchklicken und verbessern

  leifui atelier                                     Fenster öffnen
  leifui atelier neu "Einkaufsliste für WGs"         Projekt anlegen und 4 Stilrichtungen entwerfen
         [--anzahl 4] [--seiten "Start,Listen,Profil"] [--stil "ruhig, viel Weiß"] [--geraet handy|desktop]
         [--kriterium "Geht es einhändig?"] [--app http://localhost:3000 --seiten "Start=/,Profil=/profil"] [--runden 1] [--bild skizze.png]
  leifui verfahren "Einkaufsliste für WGs"           dasselbe nach festem Ablauf mit Messung, Jury und Protokoll
  leifui atelier neu "…" --erst-bild [--anzahl 3]    erst Bildaufträge schreiben, danach das Bild nachbauen
  leifui atelier neu "…" --vorlage bild.png          ein Bild, das du schon hast, als klickbares Design nachbauen
  leifui atelier stand                               Stammbaum, offene Kommentare, laufende Aufträge
  leifui atelier richtungen [--anzahl 4]             weitere Stilrichtungen
  leifui atelier varianten 2 [--anzahl 4]            Varianten im Stil von Design 2
  leifui atelier ausbauen 2                          aus Design 2 die ganze App bauen
  leifui atelier bereich 2 kopf [--anzahl 3]         neue Fassungen eines Bereichs (--seite, bei Apps --stelle ".kopf")
  leifui atelier uebernehmen <runde> <nummer>        eine Fassung in das Design übernehmen
  leifui atelier verbessern 2 [--runden 2]           Selbstkritik: messen, kritisieren, überarbeiten, vergleichen
  leifui atelier zurueck 2 <stand>                   zu einem früheren Stand
  leifui atelier kommentar 2 "Text" [--bereich kopf] [--bild foto.png]
  leifui atelier bildentwuerfe [--anzahl 3]          Bildaufträge für ein Bildprogramm deiner Wahl schreiben
  leifui atelier bildauftrag 1                       einen Bildauftrag zum Kopieren ausgeben
  leifui atelier bildentwurf [1] --bild bild.png     das gemalte Bild einfügen (ohne Nummer: ein eigenes Bild)
  leifui atelier bauen 1 [--runden 2]                aus Bild 1 das klickbare Design bauen und mit dem Bild vergleichen
  leifui atelier bild 2 [--platz name] [--bild x.png]  Auftrag für ein Bild im Design ausgeben oder das Bild einsetzen
  leifui atelier waehlen 2                           Design auswählen
  leifui atelier tafel [2 3 5] [--datei tafel.png]   Vergleich als Bild
  leifui atelier export [2]                          klickbare HTML-Datei und Auftrag für die Umsetzung

Überall möglich: --projekt <name>, --wunsch "…", --ohne-warten`;

const SCHALTER = new Set(["ohne-warten", "hilfe", "nur-plan", "json", "installieren", "entfernen", "ohne-fenster", "erst-bild"]), MEHRFACH = new Set(["kriterium", "bild"]);
/** Zerlegt Argumente in Befehl, Werte und Optionen. */
export function argumenteLesen(argv) {
  const werte = [], o = {};
  for (let i = 0; i < argv.length; i++) {
    const m = /^--([a-z-]+)(?:=(.*))?$/s.exec(argv[i]);
    if (!m) { werte.push(argv[i]); continue; }
    if (SCHALTER.has(m[1])) { o[m[1]] = true; continue; }
    const wert = m[2] ?? argv[++i];
    if (wert === undefined) throw new Error(`Nach --${m[1]} fehlt ein Wert.`);
    if (MEHRFACH.has(m[1])) (o[m[1]] ||= []).push(wert); else o[m[1]] = wert;
  }
  return { befehl: werte.shift() || null, werte, o };
}

const ENDUNG = /\.(?:png|jpe?g|webp)$/i, MAX_BILD = 6_000_000;
/** Der Bildtyp steht im Inhalt, nicht im Namen: So geht keine umbenannte andere Datei an eine KI. */
const bildtyp = (b) => (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? "image/png" : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? "image/jpeg" : b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP" ? "image/webp" : null);
/** Netzwerk- und Gerätepfade (\\server\…, //server/…, \\?\…, \??\…): Schon das Öffnen schickt unter Windows die Anmeldung an den fremden Rechner. */
const fremderPfad = (p) => [p.trim(), path.resolve(p)].some((x) => /^[\\/](?:[\\/]|\?\?)/.test(x));
const NICHT_LOKAL = "Netzwerkpfade sind hier nicht erlaubt. Bitte das Bild auf diesem Rechner speichern oder im Atelier einfügen.";
/**
 * Löst einen Pfad Teil für Teil auf, ohne Verknüpfungen zu öffnen: Auch eine Verknüpfung (etwa aus einem fremden Repo) darf nicht ins
 * Netz zeigen. Im Zweifel abgelehnt. @returns {Promise<string>} der geprüfte Pfad ohne Verknüpfungen; nur dieser wird danach geöffnet
 */
async function lokalerOrt(p, tiefe = 0) {
  if (fremderPfad(p) || tiefe > 20) throw new Error(NICHT_LOKAL);
  const ort = path.resolve(p), wurzel = path.parse(ort).root, teile = ort.slice(wurzel.length).split(path.sep).filter(Boolean);
  let hier = wurzel;
  for (const [i, teil] of teile.entries()) {
    const ordner = hier;
    hier = path.join(hier, teil);
    const art = await lstat(hier).catch((e) => { throw new Error(!tiefe && e.code === "ENOENT" ? `Bild nicht gefunden: ${p}` : NICHT_LOKAL); });
    if (!art.isSymbolicLink()) continue;
    const ziel = await readlink(hier).catch(() => null);
    if (!ziel || fremderPfad(ziel) || (process.platform === "win32" && path.isAbsolute(ziel) && !/^[a-z]:[\\/]/i.test(ziel))) throw new Error(NICHT_LOKAL);
    return lokalerOrt(path.resolve(ordner, ziel, ...teile.slice(i + 1)), tiefe + 1);
  }
  return ort;
}
/** @param {{ nurLokal?: boolean }} o nurLokal: Den Pfad nennt eine KI, nicht der Mensch. */
export async function bilderLaden(pfade = [], { nurLokal = false } = {}) {
  return Promise.all(pfade.map(async (roh) => {
    const p = String(roh);
    if (!ENDUNG.test(p)) throw new Error(`Nur PNG, JPEG oder WebP: ${p}`);
    const ort = nurLokal ? await lokalerOrt(p) : path.resolve(p), info = await stat(ort).catch(() => null);
    if (!info?.isFile()) throw new Error(`Bild nicht gefunden: ${p}`);
    if (info.size > MAX_BILD) throw new Error(`Das Bild ist zu groß (über 6 MB): ${p}`);
    const inhalt = await readFile(ort).catch(() => { throw new Error(`Bild nicht lesbar: ${p}`); }), typ = bildtyp(inhalt);
    if (!typ) throw new Error(`Das ist kein PNG-, JPEG- oder WebP-Bild: ${p}`);
    return `data:${typ};base64,${inhalt.toString("base64")}`;
  }));
}

/** Übersetzt einen Befehl in Aktion und Daten für den Server. */
export async function befehlUebersetzen(befehl, werte, o) {
  const gemeinsam = { projekt: o.projekt, anzahl: o.anzahl, wunsch: o.wunsch, runden: o.runden, bilder: await bilderLaden(o.bild) };
  const braucht = (i, was) => { if (!werte[i]) throw new Error(`Es fehlt: ${was}. Übersicht: leifui atelier hilfe`); return werte[i]; };
  switch (befehl) {
    case "neu": return ["neu", { ...gemeinsam, ...(o.vorlage ? { bildweg: { eigenes: true }, bilder: await bilderLaden([o.vorlage]) } : o["erst-bild"] ? { bildweg: { anzahl: o.anzahl || 3 } } : {}), auftrag: braucht(0, "die Beschreibung in Anführungszeichen"), anzahl: o.anzahl || 4, seiten: o.seiten, stil: o.stil, geraet: o.geraet, titel: o.titel, kriterien: o.kriterium, ...(o.app ? { art: "app", appUrl: o.app } : {}) }];
    case "bildentwuerfe": return ["bildentwuerfe", gemeinsam];
    case "bildentwurf": if (!gemeinsam.bilder.length) throw new Error("Es fehlt: --bild datei.png"); return ["bildentwurf", { projekt: o.projekt, entwurf: werte[0] ?? null, bilder: gemeinsam.bilder, titel: o.titel }];
    case "bauen": return ["bauen", { projekt: o.projekt, entwurf: braucht(0, "die Nummer des Bildentwurfs"), runden: o.runden }];
    case "richtungen": return ["richtungen", gemeinsam];
    case "varianten": case "ausbauen": case "verbessern": return [befehl, { ...gemeinsam, design: braucht(0, "die Nummer des Designs") }];
    case "bereich": return ["bereich", { ...gemeinsam, design: braucht(0, "die Nummer des Designs"), bereich: o.stelle ? null : braucht(1, "der Name des Bereichs"), seite: o.seite, selektor: o.stelle }];
    case "uebernehmen": { const nr = Number(braucht(1, "die Nummer der Fassung")); if (!Number.isInteger(nr) || nr < 1) throw new Error("Die Fassung ist eine Zahl ab 1."); return ["uebernehmen", { projekt: o.projekt, runde: braucht(0, "die Kennung der Runde"), nr: nr - 1 }]; }
    case "zurueck": return ["zurueck", { projekt: o.projekt, design: braucht(0, "die Nummer des Designs"), stand: braucht(1, "der Stand") }];
    case "kommentar": return ["kommentar", { projekt: o.projekt, design: braucht(0, "die Nummer des Designs"), text: werte[1] || "", bereich: o.bereich, seite: o.seite, selektor: o.stelle, bilder: gemeinsam.bilder }];
    case "bild": return ["bild", { projekt: o.projekt, design: braucht(0, "die Nummer des Designs"), platz: o.platz, bilder: gemeinsam.bilder }];
    case "waehlen": return ["waehlen", { projekt: o.projekt, design: braucht(0, "die Nummer des Designs") }];
    case "export": return ["ausgeben", { projekt: o.projekt, design: werte[0] }];
    default: throw new Error(`Unbekannter Befehl „${befehl}“. Übersicht: leifui atelier hilfe`);
  }
}

export function standText({ projekt: p, projekte, baum, jobs }) {
  if (!p && projekte?.length) return `Dieses Projekt gibt es nicht. Vorhanden: ${projekte.map((x) => x.id).join(", ")}`;
  if (!p) return 'Noch kein Projekt. Anfangen mit: leifui atelier neu "Was soll die App können?"';
  const offen = p.kommentare.filter((c) => !c.erledigt), laeuft = jobs.filter((j) => !j.ende), nr = (id) => p.knoten.find((k) => k.id === id)?.nr;
  return [
    `${p.titel} (${p.id})`, p.seiten.length ? `Seiten: ${p.seiten.map((s) => s.id).join(", ")}` : null, ...verfahrenZeilen(p), ...bildwegZeilen(p), "", baum,
    ...p.bereichsrunden.slice(-3).filter((r) => r.uebernommen == null).map((r) => `\nFassungen für „${r.bereich || r.selektor}“ in Design ${nr(r.knoten)}, Runde ${r.id}:\n${r.vorschlaege.map((v, i) => `  ${i + 1}  ${v.titel}: ${v.idee}`).join("\n")}`),
    offen.length ? `\nOffene Kommentare:\n${offen.map((c) => `  Design ${nr(c.knoten)}${c.bereich || c.selektor ? `, ${c.bereich || c.selektor}` : ""}: ${c.text || "(Bild)"}${c.bilder.length ? ` [${c.bilder.length} Bild(er)]` : ""}`).join("\n")}` : null,
    laeuft.length ? `\nLäuft gerade:\n${laeuft.map((j) => `  ${j.titel}: ${j.schritt}`).join("\n")}` : null,
  ].filter((z) => z != null).join("\n");
}

/** Der Text, den der Mensch in ein Bildprogramm seiner Wahl kopiert: für einen Bildentwurf oder für ein Bild in einem Design. */
export async function bildauftragHolen(c, { projekt, entwurf = null, design = null, platz = null }) {
  if (entwurf != null) {
    const { projekt: p } = await c.holen("stand", { projekt });
    if (!p) throw new Error("Noch kein Projekt.");
    const e = bildentwurfFinden(p, entwurf);
    if (!e.prompt) throw new Error(`Bildentwurf ${e.nr} ist ein eigenes Bild und hat keinen Auftrag.`);
    return e.prompt;
  }
  const d = await c.holen("design", { projekt, design }), b = d.bildplaetze.find((x) => x.name === platz);
  if (platz && !b) throw new Error(`Diesen Bildplatz gibt es nicht. Vorhanden: ${d.bildplaetze.map((x) => x.name).join(", ") || "keiner"}`);
  const text = platz ? b.auftrag : d.stimmung;
  if (!text) throw new Error("Für dieses Design gibt es keinen Bildauftrag.");
  return `${text}${!platz && d.bildplaetze.length ? `\n\nBildplätze im Design: ${d.bildplaetze.map((x) => x.name).join(", ")}` : ""}`;
}

async function haupt() {
  const { befehl, werte, o } = argumenteLesen(process.argv.slice(2));
  if (befehl === "hilfe" || o.hilfe) return console.log(HILFE);
  if (!befehl || befehl === "oeffnen") {
    const c = await atelierVerbinden();
    if (o.projekt) await c.tun("oeffnen", { projekt: o.projekt });
    fensterOeffnen(c.adresse);
    return console.log(`Atelier geöffnet. Falls kein Fenster erscheint: ${c.adresse}`);
  }
  if (befehl === "stand") { const c = await atelierVerbinden(); return console.log(standText(await c.holen("stand", { projekt: o.projekt }))); }
  if (befehl === "tafel") {
    const c = await atelierVerbinden(), datei = path.resolve(o.datei || "atelier-vergleich.png");
    await writeFile(datei, await c.holen("tafel", { projekt: o.projekt, designs: werte.join(","), seite: o.seite }));
    return console.log(`Vergleich gespeichert: ${datei}`);
  }
  if (befehl === "bildauftrag" || (befehl === "bild" && !o.bild)) {
    if (!werte[0]) throw new Error("Es fehlt: die Nummer. Übersicht: leifui atelier hilfe");
    return console.log(await bildauftragHolen(await atelierVerbinden(), { projekt: o.projekt, platz: o.platz, ...(befehl === "bild" ? { design: werte[0] } : { entwurf: werte[0] }) }));
  }
  const [aktion, daten] = await befehlUebersetzen(befehl, werte, o);
  const c = await atelierVerbinden(), r = await c.tun(aktion, daten);
  if (r.auftrag) return console.log(`Vorlage: ${r.datei}\nAuftrag für die Umsetzung: ${r.auftrag}`);
  const projekt = r.projekt || daten.projekt;
  if (!r.job) return console.log(standText(await c.holen("stand", { projekt })));
  if (o["ohne-warten"]) return console.log(`Läuft im Hintergrund. Nachsehen: leifui atelier stand`);
  console.log(`Zum Zusehen: leifui atelier\n`);
  const j = await c.warten(r.job, (t) => console.log(`  ${t}`));
  for (const f of j.fehler) console.error(`  Fehler: ${f}`);
  console.log(`\n${standText(await c.holen("stand", { projekt }))}`);
  if (j.status === "fehler") process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) haupt().catch((e) => { console.error(e.message); process.exitCode = 1; });
