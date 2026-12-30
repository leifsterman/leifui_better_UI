// LeifUI Atelier – Abläufe: Richtungen, Varianten, ganze App, Bereiche, Selbstkritik, Bilder. Läuft im lokalen Server.
// Das Verfahren (mehrere KIs, Messung, Jury, blinde Wahl) steht in verfahren-ablauf.mjs, der Bildweg (erst Bild, dann Code)
// in bildweg-ablauf.mjs. Beide nutzen diese Bausteine.
// KI und Browser kommen von außen herein (Tests setzen Attrappen ein).
import { randomBytes } from "node:crypto";
import { regelnAnwenden, kiBilderPruefen, proxyZielPruefen } from "./studio-regeln.mjs";
import {
  MAX, achsenAusteilen, bereichErsetzen, bereichFinden, bereichLesen, bereicheListe, bildPlaetze, cssEinhegen, cssSauber, dnaBereinigen, htmlBereinigen, kartenAusteilen,
  kennungOk, klemme, knotenAnlegen, knotenFinden, kommentarNeu, kriterienBereinigen, kritikLesen, kurz, offeneKommentare, projektNeu, rundeAnnehmen, seitenBereinigen, vorrang, zuAehnlich,
} from "./atelier-regeln.mjs";
import { auftrag, uebergabeText } from "./atelier-auftraege.mjs";
import { bibliothekenBereinigen } from "./atelier-react.mjs";
import { dokumentBauen, mitVorschlag } from "./atelier-dokument.mjs";
import { GLEICHES_THEMA } from "./basis-regeln.mjs";
import { bildwegAblauf } from "./bildweg-ablauf.mjs";
import { bildauftragText } from "./bildweg-regeln.mjs";
import { blindMachen, verdeckt, verfahrenAblauf } from "./verfahren-ablauf.mjs";
import { ergebnisSatz } from "./verfahren-regeln.mjs";

const jetzt = () => new Date().toISOString();
const GESTOPPT = "Gestoppt.";

/** Funde von Impeccable als Messfehler. Was LeifUI im Browser selbst misst (Kontrast, Karte in Karte, Zeilenlänge), zählt nicht doppelt. */
export function impeccableFehler({ funde = [] }) {
  const aus = new Map();
  for (const f of funde) if (!f.hinweis && !Object.hasOwn(GLEICHES_THEMA, f.art)) aus.set(`${f.art}|${f.stelle}`, { seite: "alle", quelle: "impeccable", art: f.art, bereich: "", text: `Impeccable: ${kurz(f.name, 80)}${f.stelle ? ` (${kurz(f.stelle, 120)})` : ""}` });
  return [...aus.values()];
}
/** Fehlerzahl zweier Messungen, vergleichbar gemacht: Lief Impeccable nur bei einer, zählt es bei keiner. */
export function fehlerZahlen(a, b) {
  const beide = a.impeccable?.ok && b.impeccable?.ok, zahl = (x) => x.fehler.filter((f) => beide || f.quelle !== "impeccable").length;
  return [zahl(a), zahl(b)];
}
const messungVon = (a) => ({ fehler: a.fehler.slice(0, 60), anzahl: a.fehler.length, impeccable: a.impeccable ? { ok: a.impeccable.ok, anzahl: a.fehler.filter((f) => f.quelle === "impeccable").length, grund: a.impeccable.grund } : null, zeit: jetzt() });

export function ablauf({ speicher, ki, aufnehmen, appLesen, tafel, juror, bridge, appZugang = () => null, impeccable = null, merkmale = null, vorschau = null, bildmesser = null, kiStand = () => [], vorab = null, reactBauer = null, gleichzeitig = Number(process.env.LEIFUI_ATELIER_GLEICHZEITIG) || 4 }) {
  const projekte = new Map(), jobs = new Map(), schlangen = new Map();
  let version = 1, jobNr = 0, wartende = [];
  const geaendert = () => { version++; const w = wartende; wartende = []; w.forEach((f) => f()); };
  const warten = (v, ms) => (v !== version ? Promise.resolve() : new Promise((ok) => { const uhr = setTimeout(ok, ms); wartende.push(() => { clearTimeout(uhr); ok(); }); }));

  /** Reiht Arbeiten mit demselben Schlüssel hintereinander. */
  const nacheinander = (schluessel, fn) => {
    const p = (schlangen.get(schluessel) || Promise.resolve()).then(fn, fn);
    const ende = p.catch(() => {});
    schlangen.set(schluessel, ende);
    ende.then(() => { if (schlangen.get(schluessel) === ende) schlangen.delete(schluessel); });
    return p;
  };
  async function holen(id) {
    if (!projekte.has(id)) {
      const laden = speicher.laden(id).then((p) => {
        // Nach einem Neustart laufen keine Aufträge mehr: angefangene Designs ehrlich als abgebrochen zeigen.
        for (const k of p.knoten) if (k.status === "entsteht") k.status = "abgebrochen";
        for (const v of p.verfahren || []) if (v.status === "läuft") v.status = "abgebrochen";
        return p;
      });
      projekte.set(id, laden);
      laden.catch(() => projekte.delete(id));
    }
    return projekte.get(id);
  }
  /** Ändert das Projekt (fn ohne await) und sichert es. */
  async function aendern(id, fn) {
    const p = await holen(id), r = fn(p);
    geaendert();
    await nacheinander(`p:${id}`, () => speicher.sichern(id, p));
    return r;
  }

  // Messungen nach dem Übernehmen laufen nebenher; beim Beenden wird auf sie gewartet.
  const offeneArbeit = new Set();
  const nebenher = (p) => { const q = p.catch(() => {}).finally(() => offeneArbeit.delete(q)); offeneArbeit.add(q); };

  // ---- Aufträge (Jobs)
  let frei = gleichzeitig; const schlange = [];
  async function platz(fn) {
    if (frei > 0) frei--; else await new Promise((ok) => schlange.push(ok));
    try { return await fn(); } finally { const n = schlange.shift(); if (n) n(); else frei++; }
  }
  function job(projekt, art, titel, fn, { knoten = null, gesamt = 1 } = {}) {
    const j = { id: `j${++jobNr}`, projekt, art, titel, knoten, gesamt, fertig: 0, schritt: "wartet", status: "läuft", fehler: [], start: Date.now(), ende: null, kinder: new Set(), stopp: false };
    jobs.set(j.id, j);
    for (const [id, alt] of jobs) if (jobs.size > 40 && alt.ende) jobs.delete(id);
    j.versprechen = (async () => {
      try { await fn(j); j.status = j.stopp ? "gestoppt" : j.fehler.length ? (j.fertig ? "teilweise" : "fehler") : "fertig"; }
      catch (e) { j.status = j.stopp ? "gestoppt" : "fehler"; if (!j.stopp) j.fehler.push(kurz(e.message || e, 400)); }
      j.ende = Date.now(); j.kinder.clear();
      const p = await holen(projekt).catch(() => null);
      if (p?.knoten.some((k) => k.job === j.id && k.status === "entsteht")) await aendern(projekt, (x) => { for (const k of x.knoten) if (k.job === j.id && k.status === "entsteht") k.status = "abgebrochen"; });
      geaendert();
    })();
    geaendert();
    return j;
  }
  const jobSicht = ({ kinder, versprechen, stopp, ...j }) => j;
  const schritt = (j, text) => { j.schritt = text; geaendert(); };
  const fragen = (j, a, { bilder = [], aufwand = "low", anbieter = undefined } = {}) => platz(() => {
    if (j.stopp) throw new Error(GESTOPPT);
    return ki({ ...a, bilder, aufwand, anbieter, beiStart: (p) => { if (j.stopp) p.kill(); j.kinder.add(p); p.on?.("close", () => j.kinder.delete(p)); } });
  });
  /** Führt Teilarbeiten gleichzeitig aus; ein Fehler bricht die übrigen nicht ab. */
  const alle = (j, liste, fn) => Promise.all(liste.map(async (x, i) => {
    try { await fn(x, i); j.fertig++; geaendert(); } catch (e) { if (!j.stopp) { j.fehler.push(kurz(e.message || e, 400)); geaendert(); } }
  }));

  // ---- Bausteine
  const bilderVon = async (id, kommentare, eigene = []) => {
    const aus = [...eigene];
    for (const c of kommentare) for (const b of c.bilder) { if (aus.length >= MAX.bilder) return aus; const x = await speicher.bildLesen(id, b).catch(() => null); if (x) aus.push({ media_type: x.media_type, data: x.puffer.toString("base64") }); }
    return aus.slice(0, MAX.bilder);
  };
  const seiteVon = (p, sid) => { const s = p.seiten.find((x) => x.id === sid); if (!s) throw new Error(`Seite „${kurz(sid, 30)}“ gibt es nicht. Vorhanden: ${p.seiten.map((x) => x.id).join(", ")}.`); return s; };
  const fertigesDesign = (p, wer) => { const k = knotenFinden(p, wer); if (!k.seiten.length) throw new Error(`Design ${k.nr} hat noch keine fertige Seite.`); return k; };
  /** Während eines Verfahrens bleibt jeder Entwurf, wie er ist: Sonst vergliche die Jury etwas anderes als der Mensch. */
  const freiesDesign = (p, wer) => { const k = fertigesDesign(p, wer), v = k.verfahren && p.verfahren?.find((x) => x.id === k.verfahren); if (v && ["läuft", "entscheiden"].includes(v.status)) throw new Error("Dieser Entwurf gehört zu einem Verfahren. Erst wählen, dann weiterarbeiten."); return k; };

  async function dokument(id, wer, { stand = null, runde = null, vorschlag = null, dateien = null, kennwort } = {}) {
    const p = await holen(id), k = knotenFinden(p, wer);
    let d = dateien || await speicher.entwurfLesen(id, k.id, stand != null && Number(stand) !== k.stand ? stand : null);
    if (runde) {
      const r = p.bereichsrunden.find((x) => x.id === runde), v = r?.vorschlaege[Number(vorschlag)];
      if (!v) throw new Error("Vorschlag nicht gefunden.");
      d = mitVorschlag(d, { seite: r.seite, bereich: r.bereich, html: v.html, css: v.css });
    }
    return dokumentBauen({ titel: `${p.titel} – ${verdeckt(p, k) ? `Entwurf ${k.nr}` : k.titel}`, dna: k.dna, dateien: d, reihenfolge: p.seiten.map((s) => s.id), bilder: await speicher.bilderKarte(id, k.bilder), bridge, kennwort });
  }
  async function aufnahme(id, k, { seiten = null, dateien = null, messen = true, ganz = true } = {}) {
    const p = await holen(id), liste = p.seiten.filter((s) => k.seiten.includes(s.id) && (!seiten || seiten.includes(s.id)));
    const quelle = await quelleVon(id, k, dateien);
    const [a, i] = await Promise.all([aufnehmen({ quelle, seiten: liste, geraet: p.geraet, messen, ganz }), messen && impeccable && quelle.html && !k.react ? impeccable(quelle.html) : null]);
    return i ? { ...a, fehler: [...a.fehler, ...impeccableFehler(i)], impeccable: { ok: i.ok && i.vollstaendig, grund: i.grund } } : a;
  }
  /** Woher Browser und Messung ein Design bekommen: als Dokument oder als CSS über der laufenden App. */
  async function quelleVon(id, k, dateien = null) {
    const p = await holen(id);
    return p.art === "app" ? { ...(await appZugang(p)), css: (dateien || await speicher.entwurfLesen(id, k.id)).css } : { html: await dokument(id, k.id, { dateien }) };
  }

  /** Prüft und speichert eine Startseite samt Stylesheet und Navigation. */
  async function entwurfSpeichern(id, kid, roh) {
    const p = await holen(id), start = p.seiten[0].id;
    let html = htmlBereinigen(roh.html), navigation = htmlBereinigen(roh.navigation || "");
    if (html.replace(/<[^>]*>/g, "").trim().length < 20) throw new Error("Die KI hat keine brauchbare Seite geliefert.");
    if (!bereicheListe(html).filter((b) => b !== "navigation").length) html = `<main data-bereich="inhalt">${html}</main>`;
    // Navigation gehört einmal unter alle Seiten, nicht zusätzlich in die Startseite.
    const doppelt = bereichFinden(html, "navigation");
    if (doppelt) { if (!navigation) navigation = html.slice(doppelt.von, doppelt.bis); html = html.slice(0, doppelt.von) + html.slice(doppelt.bis); }
    if (navigation && !bereichFinden(navigation, "navigation")) navigation = `<nav data-bereich="navigation" aria-label="Hauptnavigation">${navigation}</nav>`;
    await speicher.entwurfSchreiben(id, kid, { css: cssSauber(roh.css), navigation, seiten: { [start]: html } });
    await aendern(id, (x) => { const k = knotenFinden(x, kid); k.seiten = [start]; k.status = "fertig"; if (roh.titel) k.titel = kurz(roh.titel, 60); if (roh.idee) k.idee = kurz(roh.idee, 600); });
  }
  // ---- Echte React-Entwürfe: nur auf ausdrückliche Wahl
  const reactBereit = async (j, ids) => { schritt(j, "Richtet den React-Baukasten ein (beim ersten Mal lädt npm die Pakete)"); await reactBauer.einrichten(ids); };
  /** Fragt die KI, baut den Code und gibt ihr bei einem Baufehler genau einen zweiten Versuch. */
  async function reactAntwort(a, ids, frage) {
    let r = await frage(a);
    try { return { ...r, paket: await reactBauer.bauen(r.code, ids) }; }
    catch (e) {
      r = await frage({ ...a, text: `${a.text}\n\nDein letzter Code ließ sich nicht bauen: ${kurz(e.message, 500)}\nCode:\n${String(r.code).slice(0, 100000)}\nGib die korrigierte Fassung vollständig zurück.` });
      return { ...r, paket: await reactBauer.bauen(r.code, ids) };
    }
  }
  async function reactSpeichern(id, kid, r) {
    await speicher.entwurfSchreiben(id, kid, { css: cssSauber(r.css), code: r.code, paket: r.paket });
    await aendern(id, (x) => { const k = knotenFinden(x, kid); k.seiten = x.seiten.map((s) => s.id); k.status = "fertig"; if (r.titel) k.titel = kurz(r.titel, 60); if (r.idee) k.idee = kurz(r.idee, 600); });
  }
  async function messenMerken(id, kid) {
    const p = await holen(id), k = knotenFinden(p, kid);
    const a = await aufnahme(id, k).catch(() => null);
    if (a) await aendern(id, () => { k.messung = messungVon(a); });
    return a?.fehler ?? null;
  }
  const nachbereiten = async (id, kid, j, runden) => { if (j.stopp) return; if (runden > 0) await verbessernLauf(id, kid, j, runden); else await messenMerken(id, kid); };

  async function seitenSichern(id, j, frage = (a) => fragen(j, a)) {
    const p = await holen(id);
    if (p.seiten.length) return;
    schritt(j, "Plant die Seiten der App");
    const r = await frage(auftrag.seiten(p)), s = seitenBereinigen(r.seiten);
    await aendern(id, (x) => { x.seiten = s.length ? s : seitenBereinigen(["Start"]); if (x.titelOffen && r.titel) x.titel = kurz(r.titel, 48); delete x.titelOffen; });
  }

  // ---- Bestehende App: Designs sind CSS-Regeln
  const regelCss = (regeln) => cssSauber(regelnAnwenden("", (regeln || []).slice(0, 200).map((r) => ({ ...r, selektor: vorrang(r?.selektor) }))).css);
  async function appDesigns(id, j, karten, { basis = null, wunsch, kommentare = [], eigene = [], stufe, runden }) {
    const p = await holen(id);
    schritt(j, "Liest die laufende App");
    const basisCss = basis ? (await speicher.entwurfLesen(id, basis.id)).css : "";
    const { tokens, selektoren, bild, hinweis } = await appLesen({ quelle: { ...(await appZugang(p)), css: basisCss }, seite: p.seiten[0], geraet: p.geraet });
    if (hinweis) j.fehler.push(hinweis);
    const bilder = [bild, ...(await bilderVon(id, kommentare, eigene))].slice(0, MAX.bilder);
    schritt(j, "Entwirft die Designs");
    const r = await fragen(j, auftrag.appStile(p, karten, { tokens, selektoren, basis: basis && { titel: basis.titel, idee: basis.idee, css: basisCss }, wunsch, kommentare, bilder: bilder.length }), { bilder, aufwand: "medium" });
    const neue = [];
    for (const [i, d] of (r.designs || []).slice(0, karten.length).entries()) {
      const css = regelCss(d.regeln);
      if (!css) { j.fehler.push(`„${kurz(d.titel, 40)}“ enthielt keine gültigen Regeln.`); continue; }
      const k = await aendern(id, (x) => Object.assign(knotenAnlegen(x, { eltern: basis?.id || null, stufe, titel: d.titel, idee: d.idee, karte: basis ? null : karten[i], achse: basis ? karten[i].id : null }), { job: j.id }));
      await speicher.entwurfSchreiben(id, k.id, { css: basisCss ? `${basisCss}\n${css}` : css });
      await aendern(id, (x) => { k.seiten = x.seiten.map((s) => s.id); k.status = "fertig"; });
      neue.push(k);
    }
    if (!neue.length) throw new Error("Die KI hat kein brauchbares Design geliefert.");
    j.gesamt = neue.length;
    await alle(j, neue, (k) => nachbereiten(id, k.id, j, runden));
  }

  // ---- Richtungen und Varianten
  function richtungen(id, { anzahl, wunsch = "", bilder = [], runden = 0, seed = Date.now(), react = false, bibliotheken = [] } = {}) {
    const echt = react === true && reactBauer ? { bibliotheken: bibliothekenBereinigen(bibliotheken) } : null;
    if (react === true && !echt) throw new Error("React-Entwürfe sind hier nicht verfügbar.");
    const n = klemme(anzahl, 1, MAX.richtungen, 4), r = klemme(runden, 0, MAX.runden, 0), eigene = kiBilderPruefen(bilder, MAX.anhaenge);
    return job(id, "richtungen", `${n} Stilrichtung${n > 1 ? "en" : ""}`, async (j) => {
      await seitenSichern(id, j);
      const p = await holen(id), karten = kartenAusteilen(n, seed);
      if (echt && p.art === "app") throw new Error("React-Entwürfe gehen nur bei neuen Entwürfen, nicht über einer laufenden App.");
      if (echt) await reactBereit(j, echt.bibliotheken);
      if (p.art === "app") return appDesigns(id, j, karten, { wunsch, eigene, stufe: "stil", runden: r });
      schritt(j, "Sucht Ideen im Thema");
      const roh = (await fragen(j, auftrag.richtungen(p, karten, { wunsch, bilder: eigene.length }), { bilder: eigene, aufwand: "medium" })).richtungen || [];
      if (!roh.length) throw new Error("Die KI hat keine Richtungen geliefert.");
      const neue = await aendern(id, (x) => {
        const ks = roh.slice(0, n).map((d, i) => Object.assign(knotenAnlegen(x, { stufe: "stil", titel: d.titel, idee: d.idee, dna: dnaBereinigen(d), karte: karten[i] }), { job: j.id, ...(echt ? { react: echt } : {}) }));
        for (const [a, b] of zuAehnlich(ks.map((k) => k.dna))) ks[b].hinweis = `Farben liegen nah an Design ${ks[a].nr}.`;
        return ks;
      });
      j.gesamt = neue.length;
      schritt(j, echt ? "Baut die React-Apps" : "Baut die Startseiten");
      await alle(j, neue, async (k) => {
        if (echt) await reactSpeichern(id, k.id, await reactAntwort(auftrag.reactEntwurf(p, k, { wunsch, bilder: eigene.length }), echt.bibliotheken, (a) => fragen(j, a, { bilder: eigene, aufwand: "medium" })));
        else await entwurfSpeichern(id, k.id, { ...(await fragen(j, auftrag.entwurf(p, k, { wunsch, bilder: eigene.length }), { bilder: eigene, aufwand: "medium" })), titel: k.titel });
        await nachbereiten(id, k.id, j, r);
      });
    }, { gesamt: n });
  }

  async function varianten(id, wer, { anzahl, wunsch = "", bilder = [], runden = 0, seed = Date.now() } = {}) {
    const p = await holen(id), basis = freiesDesign(p, wer), n = klemme(anzahl, 1, MAX.varianten, 4), r = klemme(runden, 0, MAX.runden, 0), eigene = kiBilderPruefen(bilder, MAX.anhaenge);
    const achsen = achsenAusteilen(n, seed, p.knoten.filter((k) => k.eltern === basis.id && k.achse && k.status === "fertig").map((k) => k.achse));
    return job(id, "varianten", `${n} Variante${n > 1 ? "n" : ""} von ${basis.nr}`, async (j) => {
      const kommentare = offeneKommentare(p, basis.id);
      if (p.art === "app") return appDesigns(id, j, achsen, { basis, wunsch, kommentare, eigene, stufe: "variante", runden: r });
      const d = await speicher.entwurfLesen(id, basis.id), anhang = await bilderVon(id, kommentare, eigene);
      if (basis.react) {
        await reactBereit(j, basis.react.bibliotheken);
        const neue = await aendern(id, (x) => achsen.map((a) => Object.assign(knotenAnlegen(x, { eltern: basis.id, stufe: "variante", titel: a.titel, idee: a.auftrag, dna: basis.dna, achse: a.id }), { job: j.id, react: basis.react })));
        schritt(j, "Baut die Varianten");
        return alle(j, neue, async (k, i) => {
          await reactSpeichern(id, k.id, await reactAntwort(auftrag.reactVariante(p, k, achsen[i], d, { wunsch, kommentare, bilder: anhang.length }), k.react.bibliotheken, (a) => fragen(j, a, { bilder: anhang, aufwand: "medium" })));
          await nachbereiten(id, k.id, j, r);
        });
      }
      const quelle = { css: d.css, navigation: d.navigation, html: d.seiten[p.seiten[0].id] };
      const neue = await aendern(id, (x) => achsen.map((a) => Object.assign(knotenAnlegen(x, { eltern: basis.id, stufe: "variante", titel: a.titel, idee: a.auftrag, dna: basis.dna, achse: a.id }), { job: j.id })));
      schritt(j, "Baut die Varianten");
      await alle(j, neue, async (k, i) => {
        await entwurfSpeichern(id, k.id, await fragen(j, auftrag.variante(p, basis, achsen[i], quelle, { wunsch, kommentare, bilder: anhang.length }), { bilder: anhang, aufwand: "medium" }));
        // Bilder des Ausgangsdesigns weiterverwenden, wo die Variante denselben Bildplatz hat.
        const plaetze = new Set(bildPlaetze((await speicher.entwurfLesen(id, k.id)).seiten[p.seiten[0].id]).map((b) => b.name));
        await aendern(id, () => { k.bilder = Object.fromEntries(Object.entries(basis.bilder).filter(([b]) => plaetze.has(b))); });
        await nachbereiten(id, k.id, j, r);
      });
    }, { knoten: basis.id, gesamt: n });
  }

  // ---- Ganze App
  async function ausbauen(id, wer, { seiten = null, runden = 0 } = {}) {
    const p = await holen(id), k = freiesDesign(p, wer);
    if (p.art === "app") throw new Error("Bei einer bestehenden App gilt das Design schon für alle Seiten.");
    const fehlend = p.seiten.filter((s) => !k.seiten.includes(s.id) && (!seiten?.length || seiten.includes(s.id)));
    if (!fehlend.length) throw new Error("Alle Seiten sind schon entworfen. Neue Seiten zuerst anlegen.");
    if (k.react) return job(id, "ausbauen", `Ganze App aus ${k.nr}`, async (j) => {
      await reactBereit(j, k.react.bibliotheken);
      const d = await speicher.entwurfLesen(id, k.id), neu = fehlend.map((s) => `${s.id} (${s.titel})`).join(", ");
      schritt(j, `Ergänzt ${fehlend.map((s) => s.titel).join(", ")}`);
      const r = await reactAntwort(auftrag.reactUeberarbeiten(p, k, d, { kritik: { befunde: [{ seite: "alle", bereich: "app", problem: "Seiten fehlen", vorschlag: `Ergänze diese Seiten vollständig und in der Navigation: ${neu}` }] } }), k.react.bibliotheken, (a) => fragen(j, a, { aufwand: "medium" }));
      await neuerStand(id, k, { css: cssSauber(r.css), code: r.code, paket: r.paket }, { art: "ausbauen", text: kurz(r.satz, 300) });
      await aendern(id, (x) => { k.seiten = x.seiten.map((s) => s.id); });
      j.fertig = 1;
      await nachbereiten(id, k.id, j, klemme(runden, 0, MAX.runden, 0));
    }, { knoten: k.id });
    return job(id, "ausbauen", `Ganze App aus ${k.nr}`, async (j) => {
      const d = await speicher.entwurfLesen(id, k.id);
      schritt(j, `Baut ${fehlend.map((s) => s.titel).join(", ")}`);
      await alle(j, fehlend, async (s) => {
        const r = await fragen(j, auftrag.seite(p, k, s, { css: d.css, navigation: d.navigation, html: d.seiten[p.seiten[0].id] }), { aufwand: "medium" });
        let html = htmlBereinigen(r.html);
        if (html.replace(/<[^>]*>/g, "").trim().length < 20) throw new Error(`Seite „${s.titel}“ kam leer zurück.`);
        const nav = bereichFinden(html, "navigation");
        if (nav) html = html.slice(0, nav.von) + html.slice(nav.bis);
        if (!bereicheListe(html).length) html = `<main data-bereich="inhalt">${html}</main>`;
        await nacheinander(`d:${id}:${k.id}`, async () => {
          const jetztCss = (await speicher.entwurfLesen(id, k.id)).css;
          await speicher.entwurfSchreiben(id, k.id, { css: `${jetztCss}\n${cssEinhegen(`[data-bildschirm="${s.id}"]`, r.css)}`, seiten: { [s.id]: html } });
        });
        await aendern(id, (x) => { k.seiten = x.seiten.map((y) => y.id).filter((y) => y === s.id || k.seiten.includes(y)); });
      });
      if (j.fertig) await nachbereiten(id, k.id, j, klemme(runden, 0, MAX.runden, 0));
    }, { knoten: k.id, gesamt: fehlend.length });
  }

  // ---- Einzelne Bereiche
  async function bereich(id, wer, { seite, bereich: name, selektor = null, anzahl, wunsch = "", bilder = [] } = {}) {
    const p = await holen(id), k = freiesDesign(p, wer), n = klemme(anzahl, 1, MAX.bereich, 3), eigene = kiBilderPruefen(bilder, MAX.anhaenge), app = p.art === "app";
    if (k.react) throw new Error("Einzelne Bereichs-Fassungen gibt es bei React-Entwürfen noch nicht. Speichere den Wunsch als Kommentar und lass ihn umsetzen.");
    if (app ? !selektor : !kennungOk(name)) throw new Error("Bitte zuerst einen Bereich auswählen.");
    const s = name === "navigation" && !app ? { id: "alle", titel: "alle Seiten" } : seiteVon(p, seite || p.seiten[0].id);
    const d = await speicher.entwurfLesen(id, k.id);
    const html = app ? null : bereichLesen(s.id === "alle" ? d.navigation : d.seiten[s.id], name);
    if (!app && !html) throw new Error(`Bereich „${name}“ gibt es auf „${s.titel}“ nicht.${d.seiten[s.id] ? ` Vorhanden: ${bereicheListe(d.seiten[s.id]).join(", ")}.` : ""}`);
    const runde = `r${randomBytes(3).toString("hex")}`, ort = app ? selektor : name;
    return job(id, "bereich", `${n} neue Fassungen von „${ort}“`, async (j) => {
      const kommentare = offeneKommentare(p, k.id, app ? { selektor } : { bereich: name }), anhang = await bilderVon(id, kommentare, eigene);
      const gleich = (r) => r.knoten === k.id && (app ? r.selektor === selektor : r.seite === s.id && r.bereich === name);
      let gelesen = null;
      if (app) { schritt(j, "Liest die laufende App"); gelesen = await appLesen({ quelle: { ...(await appZugang(p)), css: d.css }, seite: s, geraet: p.geraet }); if (gelesen.hinweis) j.fehler.push(gelesen.hinweis); }
      schritt(j, "Entwirft neue Fassungen");
      for (let da = 0; da < n && !j.stopp;) {
        const menge = Math.min(5, n - da), bisher = p.bereichsrunden.filter(gleich).slice(-4).flatMap((r) => r.vorschlaege.map((v) => `${v.titel}: ${v.idee}`));
        let neu;
        if (app) {
          const b = [gelesen.bild, ...anhang].slice(0, MAX.bilder);
          const r = await fragen(j, auftrag.appStile(p, Array.from({ length: menge }, () => ({})), { tokens: gelesen.tokens, selektoren: gelesen.selektoren, basis: { titel: k.titel, idee: k.idee, css: d.css }, wunsch, kommentare, ziel: selektor, bilder: b.length, bisher }), { bilder: b, aufwand: "medium" });
          neu = (r.designs || []).map((v) => ({ titel: kurz(v.titel, 60), idee: kurz(v.idee, 240), html: "", css: regelCss(v.regeln) })).filter((v) => v.css);
        } else {
          const r = await fragen(j, auftrag.bereich(p, k, { seite: s.titel, bereich: name, html, css: d.css, anzahl: menge, wunsch, kommentare, bilder: anhang.length, bisher }), { bilder: anhang, aufwand: "medium" });
          neu = (r.vorschlaege || []).map((v) => ({ titel: kurz(v.titel, 60), idee: kurz(v.idee, 240), html: htmlBereinigen(v.html), css: cssSauber(v.css) })).filter((v) => v.html);
        }
        neu = neu.slice(0, menge);
        if (!neu.length) throw new Error("Die KI hat keine brauchbare Fassung geliefert.");
        await aendern(id, (x) => {
          let r = x.bereichsrunden.find((y) => y.id === runde);
          if (!r) x.bereichsrunden.push((r = { id: runde, knoten: k.id, seite: s.id, bereich: app ? null : name, selektor, wunsch: kurz(wunsch, 300), kommentare: kommentare.map((c) => c.id), vorschlaege: [], uebernommen: null, zeit: jetzt() }));
          r.vorschlaege.push(...neu);
        });
        da += menge;
      }
      j.fertig = 1;
    }, { knoten: k.id });
  }

  /** Neuer Stand eines Designs: alten ablegen, Dateien schreiben, Verlauf ergänzen. */
  const neuerStand = (id, k, dateien, eintrag) => nacheinander(`d:${id}:${k.id}`, async () => {
    await speicher.standAblegen(id, k.id, k.stand);
    await speicher.entwurfSchreiben(id, k.id, dateien);
    await aendern(id, () => { k.stand++; k.verlauf.push({ stand: k.stand, zeit: jetzt(), angenommen: true, ...eintrag }); });
  });
  const erledigen = (id, ids) => (ids.length ? aendern(id, (p) => { for (const c of p.kommentare) if (ids.includes(c.id)) c.erledigt = true; }) : null);

  async function uebernehmen(id, rundeId, nr) {
    const p = await holen(id), r = p.bereichsrunden.find((x) => x.id === rundeId), v = r?.vorschlaege[Number(nr)];
    if (!v) throw new Error("Vorschlag nicht gefunden.");
    const k = knotenFinden(p, r.knoten), d = await speicher.entwurfLesen(id, k.id);
    const neu = p.art === "app" ? { css: `${d.css}\n${v.css}` } : mitVorschlag(d, { seite: r.seite, bereich: r.bereich, html: v.html, css: v.css });
    await neuerStand(id, k, neu, { art: "bereich", text: `${r.bereich || r.selektor}: ${v.titel}` });
    await aendern(id, () => { r.uebernommen = Number(nr); });
    await erledigen(id, r.kommentare || []);
    nebenher(messenMerken(id, k.id));
    return k;
  }

  async function zurueck(id, wer, stand) {
    const p = await holen(id), k = freiesDesign(p, wer), n = klemme(stand, 0, k.stand - 1, null);
    if (n == null || k.stand < 1) throw new Error("Es gibt keinen früheren Stand.");
    await nacheinander(`d:${id}:${k.id}`, async () => {
      await speicher.standAblegen(id, k.id, k.stand);
      await speicher.standZurueck(id, k.id, n);
      const da = p.art === "app" ? p.seiten.map((s) => s.id) : Object.keys((await speicher.entwurfLesen(id, k.id)).seiten);
      await aendern(id, (x) => { k.seiten = x.seiten.map((s) => s.id).filter((s) => da.includes(s)); k.stand++; k.verlauf.push({ stand: k.stand, zeit: jetzt(), angenommen: true, art: "zurueck", text: `Zurück zu Stand ${n}` }); });
    });
    nebenher(messenMerken(id, k.id));
    return k;
  }

  // ---- Selbstkritik
  /** Lässt ein Design überarbeiten und baut daraus die neuen Dateien. frage: stellt den Auftrag an eine KI; bau: welcher Auftrag. */
  async function ueberarbeitet(p, k, d, lage, frage, bau = auftrag.ueberarbeiten) {
    if (p.art === "app") { const r = await frage(auftrag.appUeberarbeiten(p, k, d.css, lage)); return { neu: { css: `${d.css}\n${regelCss(r.regeln)}`, navigation: "", seiten: {} }, satz: kurz(r.satz, 300) }; }
    if (k.react) { const r = await reactAntwort(auftrag.reactUeberarbeiten(p, k, d, lage), k.react.bibliotheken, frage); return { neu: { css: cssSauber(r.css), navigation: "", seiten: {}, code: r.code, paket: r.paket }, satz: kurz(r.satz, 300) }; }
    const r = await frage(bau(p, k, { ...d, seiten: p.seiten.filter((s) => d.seiten[s.id]).map((s) => ({ id: s.id, html: d.seiten[s.id] })) }, lage));
    const neu = { css: r.css?.trim() ? `${d.css}\n${cssSauber(r.css)}` : d.css, navigation: d.navigation, seiten: { ...d.seiten } };
    for (const b of r.bereiche || []) {
      if (b.bereich === "navigation") neu.navigation = bereichErsetzen(neu.navigation, "navigation", b.html) ?? neu.navigation;
      else if (neu.seiten[b.seite]) neu.seiten[b.seite] = bereichErsetzen(neu.seiten[b.seite], b.bereich, b.html) ?? neu.seiten[b.seite];
    }
    return { neu, satz: kurz(r.satz, 300) };
  }
  const fehlerText = (f) => [...new Set(f.map((x) => `${x.seite}: ${x.text}`))].slice(0, 24);
  async function verbessernLauf(id, kid, j, runden) {
    const p = await holen(id), k = knotenFinden(p, kid), app = p.art === "app";
    if (k.react) await reactBereit(j, k.react.bibliotheken);
    let alt = await aufnahme(id, k), abgelehnt = [], hintereinander = 0;
    for (let i = 1; i <= runden && !j.stopp && hintereinander < 2; i++) {
      const d = await speicher.entwurfLesen(id, k.id), kommentare = offeneKommentare(p, k.id), anhang = await bilderVon(id, kommentare);
      schritt(j, `Design ${k.nr}, Runde ${i}: Kritik`);
      const bereiche = app ? [] : p.seiten.filter((s) => d.seiten[s.id]).map((s) => `${s.id}: ${bereicheListe(d.seiten[s.id]).join(", ")}`);
      const gezeigt = alt.bilder.slice(0, MAX.bilder);
      const kritik = kritikLesen(await fragen(j, auftrag.kritik(p, { messung: fehlerText(alt.fehler), seiten: gezeigt.map((b) => b.seite), bereiche }), { bilder: gezeigt }), p.kriterien);
      await aendern(id, () => { k.kritik = { ...kritik, stand: k.stand }; k.messung = messungVon(alt); });
      if (!kritik.befunde.length && !alt.fehler.length && !kommentare.length) break;

      schritt(j, `Design ${k.nr}, Runde ${i}: Überarbeitung`);
      const lage = { kritik, messung: fehlerText(alt.fehler), kommentare, bilder: anhang.length, abgelehnt };
      const { neu, satz } = await ueberarbeitet(p, k, d, lage, (a) => fragen(j, a, { bilder: anhang, aufwand: "medium" }));
      if (j.stopp) return;
      schritt(j, `Design ${k.nr}, Runde ${i}: Vergleich alt gegen neu`);
      const frisch = await aufnahme(id, k, { dateien: neu });
      // Der Juror sieht die Seiten, die sich sichtbar geändert haben (höchstens drei), als je ein Bild.
      const anders = alt.bilder.filter((b) => frisch.bilder.find((n) => n.seite === b.seite)?.data !== b.data).slice(0, 3).map((b) => b.seite);
      const [fehlerAlt, fehlerNeu] = fehlerZahlen(alt, frisch);
      let e;
      if (!anders.length) e = { angenommen: false, grund: "keine sichtbare Änderung" };
      else if (kommentare.length) e = fehlerNeu > fehlerAlt ? { angenommen: false, grund: `${fehlerNeu - fehlerAlt} neue Messfehler` } : { angenommen: true, grund: "deine Kommentare umgesetzt" };
      else if (fehlerNeu > fehlerAlt) e = rundeAnnehmen({ fehlerAlt, fehlerNeu });
      else {
        const eines = async (a) => { const l = a.bilder.filter((b) => anders.includes(b.seite)); return l.length === 1 ? l[0] : { media_type: "image/png", data: Buffer.from(await tafel(l.map((b) => ({ ...b, titel: b.seite })))).toString("base64") }; };
        const [bildAlt, bildNeu] = [await eines(alt), await eines(frisch)];
        const u = await platz(() => juror(bildAlt, bildNeu, { ziel: kurz(p.auftrag, 600), rubrik: { kriterien: p.kriterien } }));
        e = rundeAnnehmen({ urteil: u.urteil, fehlerAlt, fehlerNeu });
      }
      if (e.angenommen) {
        await neuerStand(id, k, neu, { art: "kritik", text: satz, grund: e.grund, fehler: [fehlerAlt, fehlerNeu] });
        await erledigen(id, kommentare.map((c) => c.id));
        await aendern(id, () => { k.messung = messungVon(frisch); });
        alt = frisch; hintereinander = 0;
      } else {
        abgelehnt.push(`${satz} (${e.grund})`); hintereinander++;
        await aendern(id, () => { k.verlauf.push({ stand: k.stand, zeit: jetzt(), angenommen: false, art: "kritik", text: satz, grund: e.grund, fehler: [fehlerAlt, fehlerNeu] }); });
      }
    }
  }
  async function verbessern(id, wer, { runden } = {}) {
    const p = await holen(id), k = freiesDesign(p, wer), n = klemme(runden, 1, MAX.runden, 2);
    return job(id, "verbessern", `Selbstkritik für ${k.nr}`, async (j) => { await verbessernLauf(id, k.id, j, n); j.fertig = 1; }, { knoten: k.id });
  }

  // ---- Bilder: LeifUI nennt den Auftrag, der Mensch lässt malen und setzt das Bild ein
  const plaetzeVon = (d) => Object.entries(d.seiten).flatMap(([s, h]) => bildPlaetze(h).map((b) => ({ seite: s, ...b })));
  const stimmungsText = (k) => bildauftragText(k, k.dna?.bildauftrag || `Mood image for: ${k.idee}`);
  /** Setzt ein Bild in einen Bildplatz oder als Stimmungsbild ein. */
  async function bild(id, wer, { platz: name = null, bilder = [] } = {}) {
    const p = await holen(id), k = freiesDesign(p, wer), [b] = kiBilderPruefen(bilder, 1);
    if (k.react) throw new Error("Bilder gibt es bei React-Entwürfen noch nicht.");
    if (!b) throw new Error("Bitte ein Bild anhängen (PNG, JPEG oder WebP).");
    if (name && !plaetzeVon(await speicher.entwurfLesen(id, k.id)).some((x) => x.name === name)) throw new Error(`Bildplatz „${kurz(name, 40)}“ gibt es in Design ${k.nr} nicht.`);
    const datei = await speicher.bildSchreiben(id, `${k.id}-${name || "stimmung"}`, b);
    await aendern(id, () => { if (name) k.bilder[name] = datei; else k.stimmung = datei; });
    return k;
  }

  // ---- Designs aus dem Chat (MCP): die KI der App liefert sie selbst
  async function einreichen(id, { titel, idee, farben, schriftTitel, schriftText, css, navigation, html, seiten = {}, eltern = null }) {
    const p = await holen(id);
    if (p.art === "app") throw new Error("Eigene HTML-Designs gehen nur in Entwurfsprojekten, nicht über einer bestehenden App.");
    const start = p.seiten[0]?.id || "start", startHtml = html || seiten[start];
    if (!startHtml) throw new Error("Es fehlt das HTML der Startseite (html).");
    if (!p.seiten.length) await aendern(id, (x) => { x.seiten = seitenBereinigen(["Start", ...Object.keys(seiten).filter((s) => s !== "start")]); });
    const von = eltern ? knotenFinden(p, eltern) : null;
    const k = await aendern(id, (x) => knotenAnlegen(x, { eltern: von?.id || null, stufe: von ? "variante" : "stil", titel, idee, dna: farben || !von ? dnaBereinigen({ farben, schriftTitel, schriftText }) : von.dna, herkunft: "chat" }));
    try { await entwurfSpeichern(id, k.id, { css, navigation, html: startHtml, titel, idee }); }
    catch (e) { await aendern(id, () => { k.status = "abgebrochen"; }); throw e; }
    const mehr = Object.entries(seiten).filter(([s]) => s !== p.seiten[0].id && p.seiten.some((x) => x.id === s)).map(([s, h]) => [s, htmlBereinigen(h)]);
    if (mehr.length) {
      await speicher.entwurfSchreiben(id, k.id, { seiten: Object.fromEntries(mehr) });
      await aendern(id, (x) => { k.seiten = x.seiten.map((s) => s.id).filter((s) => k.seiten.includes(s) || mehr.some(([m]) => m === s)); });
    }
    nebenher(messenMerken(id, k.id));
    return k;
  }

  const verfahren = verfahrenAblauf({ speicher, holen, aendern, job, schritt, fragen, platz, juror, aufnahme, quelleVon, dokument, entwurfSpeichern, seitenSichern, neuerStand, ueberarbeitet, regelCss, appLesen, appZugang, fehlerZahlen, merkmale, vorschau, kiStand, vorab });
  const bildweg = bildwegAblauf({ speicher, holen, aendern, job, schritt, fragen, alle, platz, aufnahme, quelleVon, entwurfSpeichern, seitenSichern, neuerStand, ueberarbeitet, fehlerZahlen, messungVon, fehlerText, bildmesser, tafel });
  return {
    ...verfahren, ...bildweg, holen, warten, dokument, richtungen, varianten, ausbauen, bereich, uebernehmen, zurueck, verbessern, bild, einreichen,
    version: () => version,
    jobs: (projekt) => [...jobs.values()].filter((j) => !projekt || j.projekt === projekt).map(jobSicht),
    job: (jid) => { const j = jobs.get(jid); if (!j) throw new Error("Auftrag unbekannt."); return jobSicht(j); },
    fertig: (j) => jobs.get(j.id).versprechen,
    stoppen(jid) { const j = jobs.get(jid); if (j && !j.ende) { j.stopp = true; j.schritt = "wird gestoppt"; for (const p of j.kinder) { try { p.kill(); } catch {} } geaendert(); } return Boolean(j); },
    async alleStoppen() { const l = [...jobs.values()].filter((j) => !j.ende); for (const j of l) this.stoppen(j.id); await Promise.all([...l.map((j) => j.versprechen), ...offeneArbeit]); },
    async anlegen(daten) {
      const app = daten.art === "app" ? proxyZielPruefen(daten.appUrl) : null;
      const p = projektNeu({ ...daten, appUrl: app?.origin || null });
      if (app && !p.seiten.length) p.seiten = [{ id: "start", titel: "Start", zweck: "", pfad: app.pfad || "/" }];
      for (const s of p.seiten) if (app && !s.pfad) s.pfad = s.id === p.seiten[0].id ? app.pfad || "/" : "/";
      if (!app && !daten.titel) p.titelOffen = true;
      const id = await speicher.anlegen(p);
      geaendert();
      return id;
    },
    async loeschen(id) {
      if ([...jobs.values()].some((j) => j.projekt === id && !j.ende)) throw new Error("Erst den laufenden Auftrag stoppen.");
      await speicher.loeschen(id); projekte.delete(id); geaendert();
    },
    einstellen: (id, { titel, kriterien, stil, geraet }) => aendern(id, (p) => {
      if (titel) p.titel = kurz(titel, 48);
      if (kriterien) p.kriterien = kriterienBereinigen(kriterien);
      if (stil != null) p.stil = kurz(stil, 400);
      if (geraet) p.geraet = geraet === "desktop" ? "desktop" : "handy";
    }),
    seiteHinzu: (id, s) => aendern(id, (p) => {
      if (p.seiten.length >= MAX.seiten) throw new Error(`Höchstens ${MAX.seiten} Seiten.`);
      const neu = seitenBereinigen([...p.seiten, s]);
      if (neu.length === p.seiten.length) throw new Error("Bitte einen Namen für die Seite eingeben.");
      p.seiten = neu;
      if (p.art === "app") for (const k of p.knoten) if (k.seiten.length) k.seiten = neu.map((x) => x.id);
      return neu.at(-1);
    }),
    async waehlen(id, wer) {
      const p = await holen(id), k = knotenFinden(p, wer);
      // Steht im Verfahren die Wahl an, ist diese Wahl die Entscheidung.
      if ((p.verfahren || []).some((v) => v.id === k.verfahren && v.status === "entscheiden")) await verfahren.entscheiden(id, { design: k.nr });
      return aendern(id, () => { p.gewaehlt = k.id; k.verworfen = false; return k; });
    },
    markieren: (id, wer, { gemerkt, verworfen, titel }) => aendern(id, (p) => {
      const k = knotenFinden(p, wer);
      if (gemerkt != null) { k.gemerkt = Boolean(gemerkt); if (k.gemerkt) k.verworfen = false; }
      if (verworfen != null) { k.verworfen = Boolean(verworfen); if (k.verworfen) { k.gemerkt = false; if (p.gewaehlt === k.id) p.gewaehlt = null; } }
      if (titel) k.titel = kurz(titel, 60);
      return k;
    }),
    async kommentar(id, daten) {
      const bilder = [];
      for (const b of kiBilderPruefen(daten.bilder || [], MAX.anhaenge)) bilder.push(await speicher.bildSchreiben(id, "kommentar", b));
      return aendern(id, (p) => kommentarNeu(p, { ...daten, bilder }));
    },
    kommentarSetzen: (id, cid, { erledigt, loeschen }) => aendern(id, (p) => {
      const c = p.kommentare.find((x) => x.id === cid);
      if (!c) throw new Error("Kommentar nicht gefunden.");
      if (loeschen) p.kommentare = p.kommentare.filter((x) => x !== c); else c.erledigt = Boolean(erledigt);
    }),
    /** Bild mit mehreren Designs nebeneinander (Startseite oder eine genannte Seite). */
    async vergleichstafel(id, wer = null, { seite = null } = {}) {
      const p = await holen(id);
      const ks = (wer?.length ? wer.map((w) => fertigesDesign(p, w)) : p.knoten.filter((k) => k.seiten.length && !k.verworfen).slice(-8)).slice(0, 8);
      if (!ks.length) throw new Error("Noch keine fertigen Designs.");
      const bilder = await Promise.all(ks.map((k) => aufnahme(id, k, { seiten: [seite || p.seiten[0].id], messen: false, ganz: false })));
      const da = ks.map((k, i) => ({ ...bilder[i].bilder[0], ...(verdeckt(p, k) ? { titel: `Entwurf ${k.nr}`, text: "" } : { titel: `${k.nr}  ${k.titel}`, text: kurz(k.idee, 120) }) })).filter((x) => x.data);
      if (!da.length) throw new Error("Diese Seite ist in den Designs noch nicht entworfen.");
      return tafel(da);
    },
    async seitentafel(id, wer) {
      const p = await holen(id), k = fertigesDesign(p, wer), a = await aufnahme(id, k, { messen: false, ganz: false });
      return tafel(a.bilder.map((b) => ({ ...b, titel: p.seiten.find((s) => s.id === b.seite)?.titel || b.seite })));
    },
    async ausgeben(id, wer) {
      const p = await holen(id), k = freiesDesign(p, wer || p.gewaehlt || ""), basis = `${id}-design-${k.nr}`;
      const { css, code } = await speicher.entwurfLesen(id, k.id);
      const datei = p.art === "app" ? await speicher.ausgabe(id, `${basis}.css`, css) : await speicher.ausgabe(id, `${basis}.html`, await dokument(id, k.id));
      const text = uebergabeText(p, k, { datei, css, code });
      return { datei, auftrag: await speicher.ausgabe(id, `${basis}-auftrag.md`, text), text };
    },
    /** Projekt ohne die HTML-Texte der Vorschläge, dafür mit Bereichen und Bildplätzen je Design. */
    async sicht(id) {
      const p = blindMachen(await holen(id));
      const titel = (e) => p.knoten.find((k) => k.id === e.knoten)?.titel || "Entwurf";
      return { ...p, id, ...(p.verfahren ? { verfahren: p.verfahren.map((v) => (v.auswertung ? { ...v, satz: ergebnisSatz(v.auswertung, v.entwuerfe.map(titel)) } : v)) } : {}), bereichsrunden: p.bereichsrunden.map((r) => ({ ...r, vorschlaege: r.vorschlaege.map(({ titel, idee, css }) => ({ titel, idee, ...(p.art === "app" ? { css } : {}) })) })) };
    },
    async designInfo(id, wer, stand = null) {
      const p = await holen(id), k = knotenFinden(p, wer), d = await speicher.entwurfLesen(id, k.id, stand != null && Number(stand) !== k.stand ? stand : null);
      return { css: p.art === "app" ? d.css : undefined, bereiche: Object.fromEntries(Object.entries(d.seiten).map(([s, h]) => [s, bereicheListe(h)])), navigation: Boolean(d.navigation), bildplaetze: plaetzeVon(d).map((b) => ({ ...b, wunsch: b.auftrag, auftrag: bildauftragText(k, b.auftrag, b.name), da: Boolean(k.bilder[b.name]) })), stimmung: verdeckt(p, k) || !k.dna ? null : stimmungsText(k) };
    },
  };
}
