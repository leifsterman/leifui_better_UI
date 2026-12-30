// LeifUI Bildweg – Ablauf: Bildaufträge schreiben, der Mensch bringt die Bilder und wählt, ausmessen, bauen, gegen das Bild vergleichen.
// Bausteine kommen aus atelier-ablauf.mjs, Rechnung aus bildweg-regeln.mjs, Messung im Browser aus bildweg-messen.mjs.
import { auftrag } from "./atelier-auftraege.mjs";
import { MAX, bildPlaetze, dnaBereinigen, kartenAusteilen, klemme, knotenAnlegen, kurz } from "./atelier-regeln.mjs";
import { NAH_GENUG, angleichAnnehmen, ausschnitt, bildentwurfAnlegen, bildentwurfFinden, farbeEinrasten, mitFormat, paletteBilden, regionenLesen, treueMessen } from "./bildweg-regeln.mjs";
import { kiBilderPruefen } from "./studio-regeln.mjs";

export function bildwegAblauf(at) {
  const { speicher, holen, aendern, job, schritt, fragen, aufnahme, quelleVon, entwurfSpeichern, seitenSichern, neuerStand, ueberarbeitet, fehlerZahlen, messungVon, fehlerText, bildmesser } = at;

  const nurEntwurf = (p) => { if (p.art === "app") throw new Error("„Erst Bild“ baut neue Entwürfe. Für eine laufende App bitte Stilrichtungen entwerfen."); };

  /** Schreibt Bildaufträge zum Kopieren. Malen lässt sie der Mensch, wo er möchte. */
  async function bildentwuerfe(id, { anzahl, wunsch = "", bilder = [], seed = Date.now() } = {}) {
    const p = await holen(id), n = klemme(anzahl, 1, MAX.bildentwuerfe, 3), eigene = kiBilderPruefen(bilder, MAX.anhaenge);
    nurEntwurf(p);
    return job(id, "bildentwuerfe", `${n} ${n === 1 ? "Bildauftrag" : "Bildaufträge"}`, async (j) => {
      await seitenSichern(id, j);
      schritt(j, "Schreibt die Bildaufträge");
      const roh = (await fragen(j, auftrag.bildentwuerfe(p, kartenAusteilen(n, seed), { wunsch, bilder: eigene.length }), { bilder: eigene, aufwand: "medium" })).entwuerfe || [];
      const gut = roh.filter((e) => String(e?.prompt || "").trim().length > 40).slice(0, n);
      if (!gut.length) throw new Error("Die KI hat keinen brauchbaren Bildauftrag geliefert.");
      await aendern(id, (x) => { for (const e of gut) bildentwurfAnlegen(x, { titel: e.titel, idee: e.idee, prompt: mitFormat(String(e.prompt).slice(0, 4000), p.geraet === "desktop" ? "16:9" : "9:16") }); });
      j.fertig = 1;
    });
  }
  /** Fügt das Bild zu einem Bildauftrag ein. Ohne `entwurf` wird jedes Bild ein eigener Bildentwurf, etwa eine Skizze oder ein Bild von anderswo. */
  async function bildEinfuegen(id, { entwurf = null, bilder = [], titel = "" } = {}) {
    const p = await holen(id), e = entwurf != null ? bildentwurfFinden(p, entwurf) : null, neue = kiBilderPruefen(bilder, e ? 1 : MAX.anhaenge);
    nurEntwurf(p);
    if (!neue.length) throw new Error("Bitte ein Bild anhängen (PNG, JPEG oder WebP).");
    const dateien = [];
    for (const b of neue) dateien.push(await speicher.bildSchreiben(id, e ? `vorlage-${e.nr}` : "vorlage-eigen", b));
    // Ein ausgetauschtes Bild ist eine neue Vorlage: Das Design nach dem alten Bild bleibt, der Bildentwurf ist wieder offen.
    return aendern(id, (x) => (e ? [Object.assign(e, { bild: dateien[0], knoten: null })] : dateien.map((bild, i) => bildentwurfAnlegen(x, { titel: titel || (dateien.length > 1 ? `Eigenes Bild ${i + 1}` : "Eigenes Bild"), bild }))));
  }

  async function ausBild(id, wer, { runden } = {}) {
    const p = await holen(id), e = bildentwurfFinden(p, wer), n = klemme(runden, 0, MAX.runden, 2);
    if (!e.bild) throw new Error(`Zu Bildentwurf ${e.nr} fehlt noch das Bild.`);
    return job(id, "ausbild", `Design nach Bild ${e.nr}`, async (j) => {
      schritt(j, "Misst das Bild aus");
      const datei = e.bild, roh = await speicher.bildLesen(id, datei), bild = { media_type: roh.media_type, data: roh.puffer.toString("base64") }, m = await bildmesser.messen(bild);
      if (p.geraet !== "desktop" && m.breite > m.hoehe * 1.1) throw new Error("Das Bild ist im Querformat, dieses Projekt ist fürs Handy. Bitte ein Projekt für den PC anlegen oder ein Bild im Hochformat nehmen.");
      await seitenSichern(id, j);
      schritt(j, "Liest Aufbau, Farben und Schriften aus dem Bild");
      const palette = paletteBilden(m.pixel), plan = await fragen(j, auftrag.bildplan(p, e, palette), { bilder: [bild], aufwand: "medium" }), regionen = regionenLesen(plan.regionen);
      const farben = Object.fromEntries(Object.entries(plan.farben || {}).map(([f, wert]) => [f, farbeEinrasten(wert, palette)]));
      const k = await aendern(id, (x) => {
        const neu = Object.assign(knotenAnlegen(x, { stufe: "stil", titel: e.idee ? e.titel : plan.titel || e.titel, idee: e.idee || plan.idee, dna: dnaBereinigen({ ...plan, farben }) }), { job: j.id, vorlage: { entwurf: e.id, bild: datei, breite: m.breite, hoehe: m.hoehe, palette, regionen, treue: null, stand: 0 } });
        if (e.bild === datei) e.knoten = neu.id;
        return neu;
      });
      schritt(j, "Baut die Startseite nach dem Bild");
      await entwurfSpeichern(id, k.id, { ...(await fragen(j, auftrag.bildbau(p, k, regionen), { bilder: [bild], aufwand: "medium" })), titel: k.titel, idee: k.idee });
      await teileEinsetzen(id, k, bild);
      await angleichen(id, k, j, bild, m, n);
      j.fertig = 1;
    });
  }

  /** Bildteile ohne Schrift darauf kommen direkt aus der Vorlage. Bessere kann der Mensch danach je Bildplatz einsetzen. */
  async function teileEinsetzen(id, k, bild) {
    const p = await holen(id), plaetze = new Set(bildPlaetze((await speicher.entwurfLesen(id, k.id)).seiten[p.seiten[0].id]).map((b) => b.name));
    const teile = k.vorlage.regionen.map((r) => ({ name: r.kennung, kasten: ausschnitt(r, k.vorlage) })).filter((t) => t.kasten && plaetze.has(t.name));
    for (const [i, b] of (await bildmesser.schneiden(bild, teile.map((t) => t.kasten))).entries()) { const datei = await speicher.bildSchreiben(id, `${k.id}-${teile[i].name}`, b); await aendern(id, () => { k.bilder[teile[i].name] = datei; }); }
  }

  async function angleichen(id, k, j, bild, m, runden) {
    const p = await holen(id), seite = p.seiten[0];
    const messen = async (dateien = null) => {
      const [a, b] = await Promise.all([aufnahme(id, k, { dateien, seiten: [seite.id] }), quelleVon(id, k, dateien).then((quelle) => bildmesser.bau({ quelle, seite, geraet: p.geraet, breite: m.breite, hoehe: m.hoehe }))]);
      return { ...a, bau: b.bild, treue: treueMessen(m, b) };
    };
    const merken = (a) => aendern(id, () => { k.messung = messungVon(a); k.vorlage.treue = a.treue; k.vorlage.stand = k.stand; });
    schritt(j, "Vergleicht den Bau mit dem Bild");
    let alt = await messen(), abgelehnt = [];
    await merken(alt);
    for (let i = 1; i <= runden && !j.stopp && abgelehnt.length < 2; i++) {
      if (!alt.fehler.length && alt.treue.gesamt >= NAH_GENUG) break;
      schritt(j, `Runde ${i}: gleicht an das Bild an`);
      const d = await speicher.entwurfLesen(id, k.id), lage = { messung: fehlerText(alt.fehler), treue: alt.treue, regionen: k.vorlage.regionen, abgelehnt };
      const { neu, satz } = await ueberarbeitet(p, k, d, lage, (a) => fragen(j, a, { bilder: [bild, alt.bau], aufwand: "medium" }), auftrag.angleichen);
      if (j.stopp) return;
      const frisch = await messen(neu), [fehlerAlt, fehlerNeu] = fehlerZahlen(alt, frisch), u = angleichAnnehmen({ fehlerAlt, fehlerNeu, treueAlt: alt.treue, treueNeu: frisch.treue });
      if (u.angenommen) { await neuerStand(id, k, neu, { art: "bild", text: satz, grund: u.grund, fehler: [fehlerAlt, fehlerNeu] }); alt = frisch; await merken(alt); }
      else { abgelehnt.push(`${satz} (${u.grund})`); await aendern(id, () => { k.verlauf.push({ stand: k.stand, zeit: new Date().toISOString(), angenommen: false, art: "bild", text: satz, grund: u.grund, fehler: [fehlerAlt, fehlerNeu] }); }); }
    }
  }

  const mitBild = async (id) => { const l = ((await holen(id)).bildentwuerfe || []).filter((e) => e.bild); if (!l.length) throw new Error("Noch kein Bild eingefügt."); return l; };
  const lesen = async (id, e) => { const b = await speicher.bildLesen(id, e.bild); return { media_type: b.media_type, data: b.puffer.toString("base64") }; };
  /** Alle Bildentwürfe nebeneinander als ein Bild (Chat). */
  const bildtafel = async (id) => at.tafel(await Promise.all((await mitBild(id)).slice(-8).map(async (e) => ({ ...(await lesen(id, e)), titel: `${e.nr}  ${e.titel}`, text: kurz(e.idee, 120) }))));

  return { bildentwuerfe, bildEinfuegen, ausBild, bildtafel };
}
