// Nachgestellte KI-Programme: antworten wie claude, codex und gemini auf der Kommandozeile, ohne Netz und ohne Kosten.
// So laufen die echten Verbindungen (Aufruf, Schema, Bilder, Antwortform) im Test mit.
import { chmod, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const FARBEN = {
  claude: [["#f4f1e8", "#ffffff", "#1c2b1e", "#4b5a4d", "#1f6b3a", "#ffffff"], ["#10231a", "#1a3326", "#f1f7ee", "#b7c9bb", "#d7f25c", "#10231a"]],
  codex: [["#fff4d6", "#ffffff", "#2a1a05", "#6a5230", "#b3370f", "#ffffff"], ["#e9eef6", "#ffffff", "#10203a", "#45556f", "#1746a2", "#ffffff"]],
  gemini: [["#f7e9ee", "#ffffff", "#33101f", "#6d4356", "#9a1750", "#ffffff"], ["#eef4f2", "#ffffff", "#0e2a2a", "#456060", "#0b6e6e", "#ffffff"]],
};
const SCHRIFT = { claude: ["Fraunces", "DM Sans"], codex: ["Archivo", "Archivo"], gemini: ["Bricolage Grotesque", "Figtree"] };
const PFLANZEN = [["Monstera", "Wohnzimmer", "300 ml"], ["Calathea", "Bad", "200 ml"], ["Efeutute", "Küche", "250 ml"]];

function entwurf(ki, text) {
  const liste = PFLANZEN.map(([n, o, m]) => `<li><button type="button" role="checkbox" aria-checked="false" data-haken><b>${n}</b><span>${o}, ${m}</span></button></li>`).join("");
  const nav = `<nav data-bereich="navigation"><button type="button" data-geh="heute">Heute</button><button type="button" data-geh="pflanzen">Pflanzen</button></nav>`;
  const basis = `body{margin:0;background:var(--grund);color:var(--tinte);font:400 17px/1.5 var(--text)}h1{font:600 44px/1.05 var(--titel);margin:0}section,header{padding:20px}ul{list-style:none;margin:0;padding:0}li button{width:100%;min-height:64px;display:flex;justify-content:space-between;align-items:center;gap:16px;font:inherit;color:inherit;background:var(--flaeche);text-align:left;cursor:pointer}[aria-checked=true]{text-decoration:line-through}nav{position:fixed;inset:auto 0 0;display:flex;background:var(--flaeche)}nav button{flex:1;min-height:56px;border:0;background:none;color:var(--tinte);font:600 16px var(--text)}[aria-current=page]{background:var(--akzent);color:var(--akzent-tinte)}main,body{padding-bottom:72px}`;
  const eigen = {
    claude: `li button{border:0;border-bottom:1px solid var(--gedimmt);background:none;padding:8px 0}h1{font-size:60px}`,
    codex: `ul{display:grid;gap:12px}li button{border:3px solid var(--tinte);padding:12px 16px}header{background:var(--akzent);color:var(--akzent-tinte)}`,
    gemini: `ul{display:grid;grid-template-columns:1fr 1fr;gap:12px}li button{border:0;border-radius:24px;padding:16px;flex-direction:column;align-items:flex-start;min-height:150px}h1{text-align:center}`,
  }[ki];
  // Ein echter Messfehler zum Beheben: zu kleine Schrift.
  return { titel: "", idee: "", css: `${basis}${eigen}.klein{font-size:11px}`, navigation: nav, html: `${/\bblatt\b/.test(text) ? `<img src="bild:blatt" alt="Monstera" data-auftrag="Ink drawing of a monstera leaf" style="display:block;width:100%;height:300px;object-fit:cover">` : ""}<header data-bereich="kopf"><h1>Drei haben heute Durst</h1></header><section data-bereich="liste"><ul>${liste}</ul></section><section data-bereich="hinweis"><p class="klein">Nächstes Gießen am Donnerstag, dann ist die Efeutute dran.</p></section>` };
}

/** Aufbau des Bildes, wie ihn die KI aus der Vorlage liest; die Farben liegen knapp neben den gemessenen. */
const BILDPLAN = {
  titel: "Pflanzenblatt", idee: "Ein Blatt aus einem Pflanzenbuch.", farben: { grund: "#f2f0e6", flaeche: "#ffffff", tinte: "#1c2b1e", gedimmt: "#4b5a4d", akzent: "#1f6b3a", akzentTinte: "#ffffff" },
  schriftTitel: "Fraunces", schriftText: "DM Sans", aufbau: "Großes Bild, darunter die Liste", form: "gerade", bildsprache: "Zeichnung", stimme: "ruhig", besonderes: "Das Blatt", verzicht: "Karten", bildauftrag: "",
  regionen: [{ kennung: "blatt", art: "bild", x: 0, y: 0, breite: 100, hoehe: 40, was: "Zeichnung einer Monstera", frei: true }, { kennung: "liste", art: "text", x: 5, y: 45, breite: 90, hoehe: 40, was: "Drei Pflanzen", frei: false }],
};
/** Antwort nach den Feldern des Schemas, damit auch ein geändertes Schema auffällt. */
export function antworten(ki, felder, text) {
  if (felder.includes("sieger")) return { sieger: "gleich", sicherheit: "mittel", kriterien: [], begruendung: "Beide sind gut lesbar.", hinweise: [] };
  if (felder.includes("seiten") && felder.includes("titel")) return { titel: "Durst", seiten: [{ titel: "Heute", zweck: "Heute gießen" }, { titel: "Pflanzen", zweck: "Alle Pflanzen" }] };
  if (felder.includes("richtungen")) {
    const n = Number(/genau (\d+) Stilrichtungen/.exec(text)?.[1] || 1), ueblich = /die übliche, erwartbare/.test(text);
    return { richtungen: Array.from({ length: n }, (_, i) => { const [grund, flaeche, tinte, gedimmt, akzent, akzentTinte] = FARBEN[ki][ueblich ? 1 : i % 2]; return { titel: ueblich ? "Klare Liste" : ["Kräuterbuch", "Nachtgarten"][i % 2] + ` ${ki}`, idee: ueblich ? "Eine schlichte Liste, wie man sie kennt." : "Gießkarten wie Beete im Garten.", farben: { grund, flaeche, tinte, gedimmt, akzent, akzentTinte }, schriftTitel: SCHRIFT[ki][0], schriftText: SCHRIFT[ki][1], aufbau: "Liste", form: "gerade", dichte: "luftig", bildsprache: "keine", stimme: "ruhig", besonderes: "", verzicht: "", bildauftrag: "" }; }) };
  }
  if (felder.includes("entwuerfe")) return { entwuerfe: Array.from({ length: Number(/genau (\d+) Bildauftr/i.exec(text)?.[1] || 1) }, (_, i) => ({ titel: ["Kräuterbuch", "Nachtgarten", "Gießkanne", "Fensterbank"][i], idee: "Eine Seite aus einem Pflanzenbuch.", prompt: `A single finished mobile app screen, front view, full bleed. ${"Large plant drawing above a short list of three plants. ".repeat(4)}` })) };
  if (felder.includes("regionen")) return BILDPLAN;
  if (felder.includes("navigation")) return entwurf(ki, text);
  if (felder.includes("satz")) return { satz: "Der Hinweis ist jetzt gut lesbar.", css: ".klein{font-size:16px}", bereiche: [] };
  if (felder.includes("html")) return { html: `<header data-bereich="kopf"><h1>Alle Pflanzen</h1></header>`, css: "" };
  throw new Error(`Unerwartetes Schema: ${felder.join(", ")}`);
}

/** Legt die drei Programme in einen Ordner und liefert die passende Umgebung. aus: diese KI meldet ein erschöpftes Kontingent. */
export async function kiAttrappen(ordner, { aus = "" } = {}) {
  const pfad = path.join(ordner, "programme"), codex = path.join(ordner, "codex-heim");
  await mkdir(pfad, { recursive: true }); await mkdir(codex, { recursive: true });
  await writeFile(path.join(codex, "auth.json"), "{}");
  for (const ki of ["claude", "codex", "gemini"]) {
    await writeFile(path.join(pfad, `${ki}.mjs`), `import { starten } from ${JSON.stringify(import.meta.url)};\nawait starten(${JSON.stringify(ki)});\n`);
    if (process.platform === "win32") await writeFile(path.join(pfad, `${ki}.cmd`), `@node "%dp0%\\${ki}.mjs" %*\r\n`);
    else { await writeFile(path.join(pfad, ki), `#!/bin/sh\nexec node ${JSON.stringify(path.join(pfad, `${ki}.mjs`))} "$@"\n`); await chmod(path.join(pfad, ki), 0o755); }
  }
  const pfadName = Object.keys(process.env).find((k) => k.toUpperCase() === "PATH") || "PATH";
  return { [pfadName]: `${pfad}${path.delimiter}${process.env[pfadName]}`, CODEX_HOME: codex, GEMINI_FREE_KEY: "frei-test", GEMINI_API_KEY: "bezahlt-test", LEIFUI_GEMINI_BEZAHLT: "", LEIFUI_ATTRAPPE_AUS: aus };
}

export async function starten(ki) {
  const { appendFile, readFile, writeFile: schreiben } = await import("node:fs/promises");
  const args = process.argv.slice(2), wert = (n) => args[args.indexOf(n) + 1];
  let ein = ""; for await (const t of process.stdin) ein += t;
  // Für die Frage, in welchem Ordner die KI läuft und welche Bilder sie von dort aus lesen soll.
  if (process.env.LEIFUI_ATTRAPPE_ORTE) await appendFile(process.env.LEIFUI_ATTRAPPE_ORTE, `${JSON.stringify({ ki, ort: process.cwd(), bilder: [...ein.matchAll(/: @(\S.*)$/gm)].map((m) => m[1]) })}\n`);
  const scheitern = (t) => { console.error(t); process.exit(1); };
  if (process.env.LEIFUI_ATTRAPPE_AUS === ki) scheitern("You have hit your limit: quota exceeded");
  if (ki === "gemini" && (process.env.GEMINI_API_KEY !== "frei-test" || wert("-m") !== "flash")) scheitern(`falscher Zugang: ${process.env.GEMINI_API_KEY} ${wert("-m")}`);
  // Wie die echte CLI: Ein Modell, das sie nicht kennt, endet mit einer Fehlerzeile.
  if (ki === "codex" && process.env.LEIFUI_ATTRAPPE_CODEX) {
    const m = /^model = "([^"]+)"/m.exec(await readFile(path.join(process.env.CODEX_HOME, "config.toml"), "utf8").catch(() => ""))?.[1] || "standard";
    if (m !== process.env.LEIFUI_ATTRAPPE_CODEX) scheitern(`WARN Model metadata for \`${m}\` not found.\nERROR: The '${m}' model is not supported when using Codex with a ChatGPT account.`);
  }
  const schema = JSON.parse(ki === "claude" ? wert("--json-schema") : ki === "codex" ? await readFile(wert("--output-schema"), "utf8") : ein.slice(ein.indexOf('{"type":"object"'), ein.lastIndexOf("}") + 1));
  const text = ki === "claude" ? ein.split("\n").filter(Boolean).map((z) => JSON.parse(z)).flatMap((m) => m.message.content).filter((t) => t.type === "text").map((t) => t.text).join("\n") : ein;
  const antwort = JSON.stringify(antworten(ki, Object.keys(schema.properties), text));
  await new Promise((ok) => setTimeout(ok, Number(process.env.LEIFUI_ATTRAPPE_MS || 0)));
  if (ki === "claude") console.log(JSON.stringify({ type: "result", is_error: false, structured_output: JSON.parse(antwort) }));
  else if (ki === "codex") await schreiben(wert("-o"), antwort);
  else console.log(JSON.stringify({ response: antwort }));
}

// Direkt gestartet: gibt die Umgebung als JSON aus, etwa um die Oberfläche von Hand mit Attrappen zu öffnen.
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url && process.argv[2]) console.log(JSON.stringify(await kiAttrappen(path.resolve(process.argv[2]))));
