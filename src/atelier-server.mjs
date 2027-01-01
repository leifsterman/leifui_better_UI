// LeifUI Atelier – HTTP-Teil des lokalen Servers. ui.mjs reicht /atelier und /api/atelier/* nach der Zugriffsprüfung hierher.
import { createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { PAKET, SRC, projektWurzel } from "./orte.mjs";
import { jurorVergleich } from "./juror.mjs";
import { VORSCHAU_RECHTE, kiBilderPruefen, proxyZielPruefen } from "./studio-regeln.mjs";
import { ablauf } from "./atelier-ablauf.mjs";
import { richtlinie } from "./atelier-dokument.mjs";
import { BIBLIOTHEKEN, baukastenEinrichten, reactBauen } from "./atelier-react.mjs";
import { appLesen, aufnehmen, browserHolen, browserSchliessen, kiFragen, tafel } from "./atelier-ki.mjs";
import { abgenutzteSchriften, impeccableHtml, impeccableVorladen } from "./impeccable-lauf.mjs";
import { kiZugaenge } from "./ki-zugang.mjs";
import { bauMessen, vorlageMessen, vorlageSchneiden } from "./bildweg-messen.mjs";
import { merkmaleMessen, vorschauBild } from "./verfahren-messen.mjs";
import { PHASEN } from "./verfahren-regeln.mjs";
import { SCHRIFTEN, STANDARD_KRITERIEN, MAX, baumText } from "./atelier-regeln.mjs";
import { speicher } from "./atelier-speicher.mjs";

const TYP = { ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8" };
const oberflaeche = (datei) => readFile(path.join(PAKET, "oberflaeche", datei), "utf8");

/** Adresse und Schlüssel des laufenden Servers je Projektordner, im Benutzerordner statt im Projekt (nichts zum Einchecken). */
export const serverDatei = (wurzel = projektWurzel()) => path.join(process.env.LEIFUI_HEIM || path.join(os.homedir(), ".leifui"), "server", `${createHash("sha256").update(path.resolve(wurzel).toLowerCase()).digest("hex").slice(0, 16)}.json`);
export async function serverMerken({ port, token }) {
  const datei = serverDatei();
  await mkdir(path.dirname(datei), { recursive: true });
  await writeFile(datei, JSON.stringify({ port, token, pid: process.pid, wurzel: projektWurzel() }), { mode: 0o600 });
}
export async function serverVergessen() {
  const datei = serverDatei(), j = await readFile(datei, "utf8").then(JSON.parse).catch(() => null);
  if (j?.pid === process.pid) await rm(datei, { force: true });
}

/** Kennung der installierten Fassung: ändert sich mit jeder geänderten Programmdatei. */
export async function programmStand() {
  const zeiten = await Promise.all([SRC, path.join(PAKET, "oberflaeche")].map(async (o) => Promise.all((await readdir(o)).map(async (d) => (await stat(path.join(o, d))).mtimeMs))));
  return String(Math.max(...zeiten.flat()));
}

/** Setzt Schlüssel und Adresse der Vorschau in eine Seite der Oberfläche ein. */
export const seiteFuellen = (html, { token, vorschau }) => html.replaceAll("__TOKEN__", token).replaceAll("__VORSCHAU_PORT__", new URL(vorschau.zugang().basis).port).replaceAll("__VORSCHAU_RECHTE__", VORSCHAU_RECHTE);

export function atelierServer({ token, vorschau, proxySetzen, selbstBeenden = null, teile = {} }) {
  let a = null, aktuell = null;
  /** Adresse der Vorschau, unter der die App eines Projekts läuft. */
  const appZugang = (p) => { const ziel = proxyZielPruefen(p.appUrl); proxySetzen(ziel); return vorschau.appZugang(ziel); };
  const appPort = async (p) => (p?.art === "app" ? Number(new URL((await vorschau.appZugang(proxyZielPruefen(p.appUrl))).basis).port) : null);
  const programm = programmStand().catch(() => "");
  const bereit = async () => (a ??= (async () => {
    const s = teile.speicher || speicher();
    return Object.assign(ablauf({
      speicher: s, ki: kiFragen, aufnehmen, appLesen, tafel, juror: jurorVergleich, bridge: await oberflaeche("atelier-bridge.js"),
      appZugang,
      reactBauer: { einrichten: (ids) => baukastenEinrichten(ids), bauen: (code, ids) => reactBauen(code, ids) },
      impeccable: impeccableHtml, merkmale: merkmaleMessen, vorschau: vorschauBild, kiStand: kiZugaenge,
      bildmesser: { messen: vorlageMessen, schneiden: vorlageSchneiden, bau: bauMessen },
      // Vor der ersten KI-Anfrage: Ohne Browser hätte das Verfahren nichts zu messen. Ohne Impeccable geht es mit Hinweis weiter.
      vorab: async ({ app }) => {
        const [, grund] = await Promise.all([browserHolen(), app ? null : impeccableVorladen()]);
        return grund ? { hinweis: `Impeccable ließ sich nicht laden (${grund.slice(0, 160)}). Es zählt nur die Messung im Browser.` } : { ohneSchriften: app ? [] : await abgenutzteSchriften(Object.keys(SCHRIFTEN)) };
      },
      ...teile,
    }), { speicher: s });
  })());
  const waehleProjekt = async (at, wunsch) => wunsch || aktuell || (await at.speicher.liste())[0]?.id || null;

  const AKTIONEN = {
    neu: async (at, _, d) => {
      // Fehlt das Bild oder ist es keines, soll kein leeres Projekt zurückbleiben.
      if (d.bildweg && (d.art === "app" || (d.bildweg.eigenes && !kiBilderPruefen(d.bilder, 1).length))) throw new Error(d.art === "app" ? "„Erst Bild“ baut neue Entwürfe, keine laufende App." : "Bitte das Bild anhängen, nach dem gebaut werden soll.");
      const id = await at.anlegen(d); aktuell = id; const p = await at.holen(id);
      if (d.bildweg?.eigenes) { const l = await at.bildEinfuegen(id, { bilder: d.bilder }); return { projekt: id, ...(l.length === 1 ? { job: (await at.ausBild(id, l[0].nr, d)).id } : {}) }; }
      if (d.bildweg) return { projekt: id, job: (await at.bildentwuerfe(id, { ...d, anzahl: d.bildweg.anzahl ?? d.anzahl })).id };
      if (d.verfahren) return { projekt: id, ...(await AKTIONEN.verfahren(at, id, d.verfahren)) };
      if (d.anzahl) return { projekt: id, job: at.richtungen(id, d).id };
      return { projekt: id, titel: p.titel };
    },
    bildentwuerfe: async (at, id, d) => ({ job: (await at.bildentwuerfe(id, d)).id }),
    bildentwurf: async (at, id, d) => ({ bildentwuerfe: (await at.bildEinfuegen(id, d)).map((e) => e.nr) }),
    bauen: async (at, id, d) => ({ job: (await at.ausBild(id, d.entwurf, d)).id }),
    richtungen: async (at, id, d) => ({ job: at.richtungen(id, d).id }),
    varianten: async (at, id, d) => ({ job: (await at.varianten(id, d.design, d)).id }),
    ausbauen: async (at, id, d) => ({ job: (await at.ausbauen(id, d.design, d)).id }),
    bereich: async (at, id, d) => ({ job: (await at.bereich(id, d.design, d)).id }),
    verbessern: async (at, id, d) => ({ job: (await at.verbessern(id, d.design, d)).id }),
    bild: async (at, id, d) => ({ design: (await at.bild(id, d.design, d)).nr }),
    uebernehmen: async (at, id, d) => ({ stand: (await at.uebernehmen(id, d.runde, d.nr)).stand }),
    zurueck: async (at, id, d) => ({ stand: (await at.zurueck(id, d.design, d.stand)).stand }),
    waehlen: async (at, id, d) => ({ gewaehlt: (await at.waehlen(id, d.design)).nr }),
    markieren: async (at, id, d) => { await at.markieren(id, d.design, d); return {}; },
    einstellen: async (at, id, d) => { await at.einstellen(id, d); return {}; },
    seite: async (at, id, d) => ({ seite: await at.seiteHinzu(id, d) }),
    kommentar: async (at, id, d) => ({ kommentar: await at.kommentar(id, { ...d, knoten: d.design }) }),
    "kommentar-setzen": async (at, id, d) => { await at.kommentarSetzen(id, d.id, d); return {}; },
    einreichen: async (at, id, d) => ({ design: (await at.einreichen(id, d)).nr }),
    verfahren: async (at, id, d) => { const r = await at.verfahren(id, d); return { verfahren: r.verfahren, job: r.job.id }; },
    "verfahren-fortsetzen": async (at, id) => { const r = await at.verfahrenFortsetzen(id); return { verfahren: r.verfahren, job: r.job.id }; },
    entscheiden: async (at, id, d) => at.entscheiden(id, d),
    aufdecken: async (at, id) => at.aufdecken(id),
    protokoll: async (at, id) => at.protokoll(id),
    ausgeben: async (at, id, d) => at.ausgeben(id, d.design),
    stoppen: async (at, _, d) => ({ gestoppt: at.stoppen(d.job) }),
    oeffnen: async (at, id) => { const p = await at.holen(id); aktuell = id; if (p.art === "app") await appZugang(p); return {}; },
    loeschen: async (at, id) => { await at.loeschen(id); if (aktuell === id) aktuell = null; return {}; },
  };

  /** @returns {Promise<boolean>} true, wenn die Anfrage hierher gehörte */
  async function behandeln(req, res, u, { senden, body }) {
    if (u.pathname !== "/atelier" && !u.pathname.startsWith("/atelier/") && !u.pathname.startsWith("/api/atelier/")) return false;
    const at = await bereit(), q = u.searchParams;
    if (u.pathname === "/atelier") {
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
        "Set-Cookie": vorschau.setCookie(),
      });
      res.end(seiteFuellen(await oberflaeche("atelier.html"), { token, vorschau }));
      return true;
    }
    if (u.pathname === "/atelier/atelier.css" || u.pathname === "/atelier/atelier.js") { senden(res, 200, await oberflaeche(path.basename(u.pathname)), TYP[path.extname(u.pathname)]); return true; }
    if (u.pathname === "/atelier/entwurf") {
      const kennwort = randomBytes(12).toString("hex");
      const html = await at.dokument(q.get("projekt"), q.get("design"), { stand: q.get("stand"), runde: q.get("runde"), vorschlag: q.get("nr"), kennwort });
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Content-Security-Policy": `${richtlinie(kennwort)}; frame-ancestors 'self'; sandbox allow-scripts` });
      res.end(html);
      return true;
    }
    if (u.pathname === "/atelier/bild") { const b = await at.speicher.bildLesen(q.get("projekt"), q.get("name")); senden(res, 200, b.puffer, b.media_type); return true; }
    const aktion = u.pathname.slice("/api/atelier/".length);
    if (req.method === "GET" && aktion === "puls") { senden(res, 200, { leifui: "atelier", wurzel: projektWurzel(), version: at.version(), programm: await programm, hintergrund: Boolean(selbstBeenden), beschaeftigt: at.jobs().some((j) => !j.ende) }); return true; }
    if (req.method === "GET" && aktion === "stand") {
      if (q.get("v")) await at.warten(Number(q.get("v")), 20000);
      const id = await waehleProjekt(at, q.get("projekt")), p = id ? await at.sicht(id).catch(() => null) : null;
      senden(res, 200, { version: at.version(), projekte: await at.speicher.liste(), projekt: p, vorschauPort: await appPort(p).catch(() => null), baum: p ? baumText(p) : "", phasen: PHASEN, jobs: p ? at.jobs(id) : [], standardKriterien: STANDARD_KRITERIEN, max: MAX, bibliotheken: Object.entries(BIBLIOTHEKEN).map(([id, b]) => ({ id, titel: b.titel, zweck: b.zweck })) });
      return true;
    }
    if (req.method === "GET" && aktion === "job") { senden(res, 200, at.job(q.get("id"))); return true; }
    if (req.method === "GET" && aktion === "design") { senden(res, 200, await at.designInfo(await waehleProjekt(at, q.get("projekt")), q.get("design"), q.get("stand"))); return true; }
    if (req.method === "GET" && aktion === "plan") { senden(res, 200, at.verfahrenVorschau({ umfang: q.get("umfang") || undefined, anbieter: q.get("ki")?.split(",").filter(Boolean), art: q.get("art") || undefined, seitenOffen: q.get("seiten") !== "da" })); return true; }
    if (req.method === "GET" && aktion === "vorschaubilder") { senden(res, 200, { bilder: await at.vorschaubilder(await waehleProjekt(at, q.get("projekt"))) }); return true; }
    if (req.method === "GET" && aktion === "bildtafel") { senden(res, 200, await at.bildtafel(await waehleProjekt(at, q.get("projekt"))), "image/png"); return true; }
    if (req.method === "GET" && aktion === "tafel") {
      const id = await waehleProjekt(at, q.get("projekt")), d = q.get("designs");
      senden(res, 200, q.get("alleSeiten") ? await at.seitentafel(id, d) : await at.vergleichstafel(id, d ? d.split(",") : null, { seite: q.get("seite") }), "image/png");
      return true;
    }
    if (req.method !== "POST" || !(Object.hasOwn(AKTIONEN, aktion) || aktion === "beenden")) { senden(res, 404, { fehler: "Unbekannte Aktion." }); return true; }
    if (aktion === "beenden") {
      if (!selbstBeenden || at.jobs().some((j) => !j.ende)) { senden(res, 409, { fehler: "Der Server arbeitet noch oder läuft im Vordergrund." }); return true; }
      senden(res, 200, { ok: true }); res.once("close", selbstBeenden); return true;
    }
    const d = await body(req), id = ["neu", "stoppen"].includes(aktion) ? null : await waehleProjekt(at, d.projekt);
    if (!id && !["neu", "stoppen"].includes(aktion)) { senden(res, 400, { fehler: "Noch kein Projekt angelegt." }); return true; }
    senden(res, 200, { ok: true, projekt: id || undefined, ...(await AKTIONEN[aktion](at, id, d)) });
    return true;
  }
  return {
    behandeln,
    beschaeftigt: async () => Boolean(a) && (await a).jobs().some((j) => !j.ende),
    beenden: async () => { if (a) await (await a).alleStoppen(); await browserSchliessen(); },
  };
}
