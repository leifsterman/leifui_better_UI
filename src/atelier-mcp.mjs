// LeifUI Atelier – MCP-Werkzeug für Claude, Codex und Gemini. Spricht mit demselben lokalen Server wie die Oberfläche.
import { readFile } from "node:fs/promises";
import { atelierVerbinden, fensterOeffnen } from "./atelier-client.mjs";
import { bilderLaden, bildauftragHolen, standText } from "./atelier.mjs";
import { planText } from "./verfahren.mjs";
import { speicher } from "./atelier-speicher.mjs";

const T = { type: "string" }, N = { type: "number" };
export const ATELIER_WERKZEUG = {
  name: "leifui_atelier",
  description: `Mehrere App-Designs entwerfen, vergleichen, durchklicken und verbessern. Am besten „verfahren“: Claude, GPT und Gemini entwerfen unabhängig, Browser und Impeccable messen, Fehler werden behoben, eine blinde Jury vergleicht; dann wählt der Mensch mit „entscheiden“ (nie selbst wählen, immer fragen) und bekommt ein Protokoll. „plan“ nennt vorher die Zahl der KI-Anfragen. Freier Ablauf: „neu“ legt ein Projekt an und entwirft Stilrichtungen; danach „varianten“, „ausbauen“ (ganze App klickbar), „bereich“ (neue Fassungen einer Stelle), „verbessern“ (Selbstkritik). „oeffnen“ nennt die Adresse: in einer KI-App mit eingebautem Browser dort öffnen, damit der Mensch klicken und kommentieren kann; sonst fenster=true. „stand“ zeigt Stammbaum und offene Kommentare, „kommentare“ liefert sie samt Screenshots, „tafel“ zeigt die Designs als Bild im Chat. KI-Schritte laufen im Hintergrund und dauern Minuten: mit „stand“ nachsehen. „einreichen“ nimmt ein von dir selbst entworfenes Design an, ohne weiteren KI-Aufruf. Erst Bild, dann Code: „bildentwuerfe“ schreibt Bildaufträge, „bildauftrag“ gibt den Text aus. Malen lässt ihn der Mensch in einem Bildprogramm seiner Wahl, LeifUI ruft keines auf. „bildentwurf“ fügt sein Bild ein, „bildtafel“ zeigt alle, „bauen“ baut das vom Menschen gewählte als klickbares Design.`,
  inputSchema: {
    type: "object", additionalProperties: false, required: ["aktion"],
    properties: {
      aktion: { type: "string", enum: ["oeffnen", "stand", "neu", "richtungen", "varianten", "ausbauen", "bereich", "uebernehmen", "verbessern", "waehlen", "zurueck", "kommentar", "kommentare", "tafel", "bild", "bildentwuerfe", "bildauftrag", "bildentwurf", "bildtafel", "bauen", "einreichen", "export", "stoppen", "verfahren", "plan", "weiter", "entscheiden", "aufdecken", "protokoll"] },
      umfang: { type: "string", enum: ["schnell", "normal", "gruendlich"], description: "verfahren, plan: Zahl der Entwürfe, Reparaturen und Urteile" }, ki: { type: "array", items: { type: "string", enum: ["claude", "codex", "gemini"] }, description: "verfahren, plan: welche KIs mitmachen (codex = GPT); ohne Angabe alle bereiten" },
      projekt: { ...T, description: "Kennung des Projekts; ohne Angabe das zuletzt benutzte" },
      auftrag: { ...T, description: "neu: was die App können soll" }, appUrl: { ...T, description: "neu: Adresse einer laufenden lokalen App, die umgestaltet wird" },
      geraet: { type: "string", enum: ["handy", "desktop"] }, seiten: { type: "array", items: T, description: "neu: Seitennamen, bei laufender App mit Adresse, z. B. „Profil=/profil“; tafel: genau eine Seiten-Kennung" }, stil: T, kriterien: { type: "array", items: T, description: "neu: eigene Kriterien als Fragen" },
      design: { ...N, description: "Nummer des Designs aus „stand“" }, designs: { type: "array", items: N, description: "tafel: welche Designs" },
      react: { type: "boolean", description: "neu, richtungen: echte React-Apps statt HTML. Nur setzen, wenn der Mensch das ausdrücklich will; lädt beim ersten Mal Pakete mit npm." }, bibliotheken: { type: "array", items: { type: "string", enum: ["base-ui", "sonner", "cmdk", "number-flow", "motion"] }, description: "mit react: welche Bibliotheken" },
      anzahl: N, runden: { ...N, description: "Runden Selbstkritik (0–5)" }, wunsch: T,
      seite: T, bereich: { ...T, description: "data-bereich, z. B. kopf" }, selektor: { ...T, description: "CSS-Selektor, nur bei laufender App" },
      runde: { ...T, description: "uebernehmen: Kennung der Runde" }, nr: { ...N, description: "uebernehmen: Nummer der Fassung ab 1; bildauftrag, bildentwurf, bauen: Nummer des Bildentwurfs" }, erstBild: { type: "boolean", description: "neu: zuerst Bildaufträge schreiben statt Designs entwerfen" }, bildDatei: { ...T, description: "neu, bildentwurf, bild: Pfad zu einem PNG, JPEG oder WebP, das der Mensch geliefert hat" }, stand: N, text: T, platz: T, job: T, fenster: { type: "boolean" },
      entwurf: {
        type: "object", additionalProperties: false, required: ["titel", "idee", "css", "navigation", "html"],
        description: "einreichen: nur HTML und CSS, kein Skript. Farben über var(--grund), --flaeche, --tinte, --gedimmt, --akzent, --akzent-tinte. Jeder Abschnitt hat data-bereich=\"kennung\". Klickbar mit data-geh=\"seite\", data-schalter=\"#id\", data-wahl=\"gruppe\", data-haken, data-anlegen=\"#liste\".",
        properties: {
          titel: T, idee: T, css: T, navigation: T, html: { ...T, description: "Startseite ohne Navigation" }, seitenHtml: { type: "object", additionalProperties: T, description: "weitere Seiten: Kennung → HTML" },
          farben: { type: "object", additionalProperties: T, description: "grund, flaeche, tinte, gedimmt, akzent, akzentTinte als #rrggbb" }, schriftTitel: T, schriftText: T,
        },
      },
    },
  },
};

const text = (t) => ({ type: "text", text: t });
const bild = (puffer, mimeType = "image/png") => ({ type: "image", data: puffer.toString("base64"), mimeType });

export async function atelierAufrufen(a = {}, { verbinden = atelierVerbinden } = {}) {
  const c = await verbinden(), projekt = a.projekt;
  const lage = async (davor = "", p = projekt) => ({ content: [text([davor, standText(await c.holen("stand", { projekt: p }))].filter(Boolean).join("\n\n"))] });
  switch (a.aktion) {
    case "oeffnen":
      if (projekt) await c.tun("oeffnen", { projekt });
      if (a.fenster) fensterOeffnen(c.adresse);
      return lage(a.fenster ? "Das Atelier ist in einem eigenen Fenster geöffnet." : `Adresse (nur auf diesem Rechner, mit Zugangsschlüssel, nicht weitergeben): ${c.adresse}`);
    case "stand": return lage();
    case "tafel": return { content: [bild(await c.holen("tafel", { projekt, designs: (a.designs || (a.design ? [a.design] : [])).join(","), seite: a.seite || a.seiten?.[0] })), text(standText(await c.holen("stand", { projekt })))] };
    case "bildtafel": return { content: [bild(await c.holen("bildtafel", { projekt })), text(standText(await c.holen("stand", { projekt })))] };
    case "bildauftrag": return { content: [text(`Diesen Text dem Menschen zum Kopieren geben. Gemalt wird in einem Bildprogramm seiner Wahl:\n\n${await bildauftragHolen(c, { projekt, entwurf: a.nr })}`)] };
    case "bildentwurf": { const r = await c.tun("bildentwurf", { projekt, entwurf: a.nr ?? null, titel: a.text, bilder: await bilderLaden([a.bildDatei].filter(Boolean), { nurLokal: true }) }); return lage(`Bild eingefügt als Bildentwurf ${r.bildentwuerfe.join(", ")}. Vor „bauen“ den Menschen fragen, welches Bild gebaut werden soll.`); }
    case "bauen": await c.tun("bauen", { projekt, entwurf: a.nr, runden: a.runden }); return lage("Wird gebaut und mit dem Bild verglichen (meist 3 bis 8 Minuten). Mit aktion „stand“ nachsehen.");
    case "bild":
      if (!a.bildDatei) return { content: [text(await bildauftragHolen(c, { projekt, design: a.design, platz: a.platz }))] };
      await c.tun("bild", { projekt, design: a.design, platz: a.platz, bilder: await bilderLaden([a.bildDatei], { nurLokal: true }) });
      return lage("Bild eingesetzt.");
    case "kommentare": {
      const { projekt: p } = await c.holen("stand", { projekt });
      if (!p) throw new Error("Noch kein Projekt.");
      const offen = p.kommentare.filter((k) => !k.erledigt), s = speicher(), aus = [];
      for (const k of offen.slice(0, 20)) {
        aus.push(text(`${k.id}: Design ${p.knoten.find((d) => d.id === k.knoten)?.nr}, ${[k.seite, k.bereich || k.selektor].filter(Boolean).join(" / ") || "ganzes Design"}: ${k.text || "(nur Bild)"}`));
        for (const b of k.bilder) { if (aus.filter((x) => x.type === "image").length >= 8) break; const x = await s.bildLesen(p.id, b).catch(() => null); if (x) aus.push(bild(x.puffer, x.media_type)); }
      }
      return { content: aus.length ? aus : [text("Keine offenen Kommentare.")] };
    }
    case "plan": return { content: [text(planText(await c.holen("plan", { umfang: a.umfang, ki: a.ki?.join(","), art: a.appUrl ? "app" : null, seiten: a.seiten?.length ? "da" : null })))] };
    case "verfahren": {
      const { aktion, umfang, ki, auftrag, ...d } = a, v = { umfang, anbieter: ki };
      const r = auftrag ? await c.tun("neu", { ...d, auftrag, art: d.appUrl ? "app" : "prototyp", verfahren: v }) : await c.tun("verfahren", { projekt, ...v });
      return lage("Das Verfahren läuft im Hintergrund. Mit aktion „stand“ nachsehen. Am Ende wählt der Mensch, nicht die KI: Finalisten mit „tafel“ zeigen oder „oeffnen“.", r.projekt || projekt);
    }
    case "weiter": await c.tun("verfahren-fortsetzen", { projekt }); return lage("Läuft weiter.");
    case "entscheiden": { const r = await c.tun("entscheiden", { projekt, design: a.design }); return { content: [text(r.text)] }; }
    case "aufdecken": await c.tun("aufdecken", { projekt }); return lage("Aufgedeckt. Die Wahl gilt jetzt nicht mehr als unabhängig.");
    case "protokoll": return { content: [text((await c.tun("protokoll", { projekt })).text)] };
    case "uebernehmen": await c.tun("uebernehmen", { projekt, runde: a.runde, nr: Number(a.nr) - 1 }); return lage("Übernommen.");
    case "einreichen": { const { seitenHtml, ...e } = a.entwurf || {}; const r = await c.tun("einreichen", { projekt, ...e, seiten: seitenHtml, eltern: a.design }); return lage(`Eingereicht als Design ${r.design}.`); }
    case "export": { const r = await c.tun("ausgeben", { projekt, design: a.design }); return { content: [text(`Vorlage: ${r.datei}\nAuftrag: ${r.auftrag}\n\n${await readFile(r.auftrag, "utf8")}`)] }; }
    case "stoppen": {
      const { jobs } = await c.holen("stand", { projekt });
      for (const j of jobs.filter((x) => !x.ende && (!a.job || x.id === a.job))) await c.tun("stoppen", { job: j.id });
      return lage("Gestoppt.");
    }
    case "neu": case "bildentwuerfe": case "richtungen": case "varianten": case "ausbauen": case "bereich": case "verbessern": case "waehlen": case "zurueck": case "kommentar": {
      const { aktion, entwurf, fenster, erstBild, bildDatei, ...d } = a;
      if (aktion === "neu" && (bildDatei || erstBild)) Object.assign(d, bildDatei ? { bildweg: { eigenes: true }, bilder: await bilderLaden([bildDatei], { nurLokal: true }) } : { bildweg: { anzahl: d.anzahl || 3 } });
      const r = await c.tun(aktion, aktion === "neu" ? { ...d, anzahl: d.anzahl || 4, art: d.appUrl ? "app" : "prototyp" } : d);
      return lage(r.job ? "Läuft im Hintergrund (meist 2 bis 6 Minuten). Mit aktion „stand“ nachsehen." : "Erledigt.", r.projekt || projekt);
    }
    default: throw new Error(`Unbekannte Aktion „${a.aktion}“.`);
  }
}
