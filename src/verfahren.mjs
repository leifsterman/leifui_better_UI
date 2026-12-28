#!/usr/bin/env node
// LeifUI Verfahren – Befehle für PowerShell und Terminal, zugleich die Verbindung für den Claude-Mod (--json).
import path from "node:path";
import { fileURLToPath } from "node:url";
import { argumenteLesen, bilderLaden, standText } from "./atelier.mjs";
import { atelierVerbinden } from "./atelier-client.mjs";
import { UMFANG } from "./verfahren-regeln.mjs";

export const HILFE = `leifui verfahren – ein Design nach festem Ablauf: Plan, Entwürfe, Messung, Reparatur, Jury, deine Wahl

  leifui verfahren "Einkaufsliste für WGs"           anlegen und starten
         [--umfang schnell|normal|gruendlich]        Zahl der Entwürfe, Reparaturen und Urteile
         [--ki claude,codex,gemini]                  welche KIs mitmachen (sonst alle bereiten)
         [--geraet handy|desktop] [--stil "…"] [--seiten "Start,Profil"] [--kriterium "Geht es einhändig?"] [--bild skizze.png]
         [--app http://localhost:3000 --seiten "Start=/"]   laufende App umgestalten; ihr jetziger Stand tritt mit an
         [--nur-plan]                                nur zeigen, was der Lauf an KI-Anfragen braucht
  leifui verfahren stand                             wo der Lauf steht
  leifui verfahren weiter                            nach Stopp oder Abbruch fortsetzen, Fertiges bleibt
  leifui verfahren waehlen 2                         deine Wahl; danach zeigen sich Urheber und Jury
  leifui verfahren aufdecken                         Ergebnis schon vor der Wahl zeigen (steht im Protokoll)
  leifui verfahren protokoll                         Protokoll mit Plan, Messwerten, Urteilen und Grenzen

Zum Ansehen und Durchklicken: leifui app. Überall möglich: --projekt <name>, --ohne-warten, --json`;

const BEFEHLE = new Set(["stand", "weiter", "waehlen", "aufdecken", "protokoll", "plan", "verbindung", "hilfe"]);
const kiListe = (o) => o.ki?.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean).map((x) => (x === "gpt" ? "codex" : x));

export function planText({ kis, dabei, umfang, plaene }) {
  return [
    `Dabei: ${dabei.length ? dabei.map((id) => kis.find((k) => k.id === id).name).join(", ") : "keine KI bereit"}`,
    ...kis.filter((k) => !k.da || k.hinweis).map((k) => `  ${k.name}: ${k.da ? "" : "nicht dabei. "}${k.hinweis}`), "",
    ...Object.entries(plaene).map(([id, p]) => `${id === umfang ? "→" : " "} ${p.titel.padEnd(10)} ${p.entwuerfe} Entwürfe${p.kontrolle ? " und ein Vergleichspunkt" : ""}, rund ${p.anfragen.gesamt} KI-Anfragen (${p.anfragen.entwurf} entwerfen, ${p.anfragen.reparatur} reparieren, ${p.anfragen.jury} Jury)`),
  ].join("\n");
}

async function haupt() {
  const roh = argumenteLesen(process.argv.slice(2)), { o } = roh, bekannt = BEFEHLE.has(roh.befehl), befehl = bekannt ? roh.befehl : roh.befehl ? "neu" : "stand", werte = bekannt ? roh.werte : [roh.befehl, ...roh.werte];
  if (befehl === "hilfe" || o.hilfe) return console.log(HILFE);
  if (o.umfang && !Object.hasOwn(UMFANG, o.umfang)) throw new Error(`Umfang ist einer von: ${Object.keys(UMFANG).join(", ")}`);
  const c = await atelierVerbinden(), zeigen = (daten, text) => console.log(o.json ? JSON.stringify(daten) : text(daten));
  if (befehl === "verbindung") return console.log(JSON.stringify({ basis: c.basis, token: c.token, adresse: c.adresse }));
  if (befehl === "plan" || o["nur-plan"]) return zeigen(await c.holen("plan", { umfang: o.umfang, ki: kiListe(o)?.join(","), art: o.app ? "app" : null, seiten: o.seiten ? "da" : null }), planText);
  const lage = async (projekt = o.projekt) => zeigen(await c.holen("stand", { projekt }), standText);
  if (befehl === "stand") return lage();
  if (befehl === "protokoll") return zeigen(await c.tun("protokoll", { projekt: o.projekt }), (r) => `${r.text}\nGespeichert: ${r.protokoll}`);
  if (befehl === "aufdecken") { await c.tun("aufdecken", { projekt: o.projekt }); return lage(); }
  if (befehl === "waehlen") {
    if (!werte[0]) throw new Error("Es fehlt die Nummer des Entwurfs, z. B.: leifui verfahren waehlen 2");
    return zeigen(await c.tun("entscheiden", { projekt: o.projekt, design: werte[0] }), (r) => `${r.text}\nGespeichert: ${r.protokoll}`);
  }
  const r = befehl === "weiter" ? await c.tun("verfahren-fortsetzen", { projekt: o.projekt })
    : await c.tun("neu", { auftrag: werte.filter(Boolean).join(" "), stil: o.stil, geraet: o.geraet, seiten: o.seiten, titel: o.titel, kriterien: o.kriterium, bilder: await bilderLaden(o.bild), ...(o.app ? { art: "app", appUrl: o.app } : {}), verfahren: { umfang: o.umfang, anbieter: kiListe(o) } });
  if (o["ohne-warten"]) return zeigen(r, () => "Läuft im Hintergrund. Nachsehen: leifui verfahren stand");
  if (!o.json) console.log("Zum Zusehen: leifui app\n");
  const j = await c.warten(r.job, (t) => { if (!o.json) console.log(`  ${t}`); });
  for (const f of j.fehler) console.error(`  Fehler: ${f}`);
  if (j.status === "fehler") process.exitCode = 1;
  if (!o.json) console.log("");
  await lage(r.projekt);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) haupt().catch((e) => { console.error(e.message); process.exitCode = 1; });
