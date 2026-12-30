// LeifUI Verfahren – Ablauf: versiegelter Plan, unabhängige Entwürfe mehrerer KIs, Messung (Browser und Impeccable), Reparatur,
// blinde Jury, blinde Wahl des Menschen, Protokoll. Bausteine kommen aus atelier-ablauf.mjs, Rechnung aus verfahren-regeln.mjs.
import { auftrag } from "./atelier-auftraege.mjs";
import { dnaBereinigen, kartenAusteilen, knotenAnlegen, knotenFinden, kurz } from "./atelier-regeln.mjs";
import { IMPECCABLE } from "./basis-regeln.mjs";
import { istFatalerJurorFehler } from "./juror-regeln.mjs";
import { KI_NAME } from "./ki-zugang.mjs";
import { UMFANG, anfragenSchaetzen, eigenartBerechnen, finalisten, juryAuswerten, juryPlan, mischen, planErstellen, protokollText, siegelVon } from "./verfahren-regeln.mjs";

const jetzt = () => new Date().toISOString();
const verfahrenVon = (p, vid = null) => (vid ? p.verfahren?.find((v) => v.id === vid) : p.verfahren?.at(-1)) || null;

// ---------------------------------------------------------------- Blindheit
/** Bis zur Wahl bleiben Urheber, Messwerte und Urteile verborgen, außer der Mensch lässt sie sich ausdrücklich zeigen. */
export const blind = (v) => Boolean(v) && !v.wahl && !v.gesehen;
export const verdeckt = (p, k) => Boolean(k.verfahren) && blind(verfahrenVon(p, k.verfahren));
/** Projekt so, wie es Oberfläche, Chat und Kommandozeile sehen dürfen. */
export function blindMachen(p) {
  if (!(p.verfahren || []).some(blind)) return p;
  return {
    ...p,
    knoten: p.knoten.map((k) => (verdeckt(p, k) ? { ...k, titel: `Entwurf ${k.nr}`, idee: "", dna: null, karte: null, ki: null, kontrolle: null, hinweis: null, messung: null, kritik: null, verlauf: [], verdeckt: true } : k)),
    verfahren: p.verfahren.map((v) => (blind(v) ? { ...v, plan: { ...v.plan, entwuerfe: v.plan.entwuerfe.length, karten: null }, entwuerfe: v.entwuerfe.map(({ knoten }) => ({ knoten })).sort((a, b) => nummer(a.knoten) - nummer(b.knoten)), urteile: v.urteile.length, auswertung: null, abweichungen: v.abweichungen.length, verdeckt: true } : v)),
  };
}
const nummer = (knotenId) => Number(String(knotenId).slice(1));

export function verfahrenAblauf(at) {
  const { holen, aendern, schritt } = at;
  const bilder = new Map(); // Aufnahmen für die Jury: "projekt|knoten|stand" → { bild, merkmale }

  /** Was der Plan kosten würde, ohne etwas anzulegen. */
  function vorschau({ umfang = "normal", anbieter = null, art = "prototyp", seitenOffen = true } = {}) {
    const stand = at.kiStand(), dabei = stand.filter((k) => k.da && (!anbieter?.length || anbieter.includes(k.id))).map((k) => k.id);
    const plaene = dabei.length ? Object.fromEntries(Object.keys(UMFANG).map((u) => { const plan = planErstellen({ auftrag: "", kriterien: [], anbieter: dabei, umfang: u, art }); return [u, { titel: UMFANG[u].titel, entwuerfe: plan.entwuerfe.filter((e) => !e.kontrolle).length, kontrolle: plan.entwuerfe.some((e) => e.kontrolle), anfragen: anfragenSchaetzen(plan, { seitenOffen: seitenOffen && art !== "app" }) }]; })) : {};
    return { kis: stand, dabei, umfang: Object.hasOwn(UMFANG, umfang) ? umfang : "normal", plaene };
  }

  async function verfahren(id, { umfang = "normal", anbieter = null, seed = Date.now() } = {}) {
    const p = await holen(id), dabei = at.kiStand().filter((k) => k.da && (!anbieter?.length || anbieter.includes(k.id))).map((k) => k.id);
    if ((p.verfahren || []).some((v) => v.status === "läuft")) throw new Error("In diesem Projekt läuft schon ein Verfahren.");
    if (!dabei.length) throw new Error("Keine der gewählten KIs ist bereit. Nachsehen mit: leifui doctor");
    const plan = planErstellen({ auftrag: p.auftrag, stil: p.stil, geraet: p.geraet, kriterien: p.kriterien, anbieter: dabei, umfang, seed, art: p.art });
    const v = await aendern(id, () => {
      p.verfahren ||= [];
      const neu = {
        id: `v${p.verfahren.length + 1}`, plan, siegel: siegelVon(plan), versiegelt: jetzt(), status: "läuft", phase: "plan", entwuerfe: plan.entwuerfe.map(() => ({ knoten: null })),
        urteile: [], abweichungen: [], auswertung: null, finale: [], gesehen: false, wahl: null, anfragen: 0, geplant: anfragenSchaetzen(plan, { seitenOffen: !p.seiten.length }).gesamt, beginn: jetzt(), ende: null,
      };
      p.verfahren.push(neu);
      return neu;
    });
    return { verfahren: v.id, job: starten(id, v) };
  }
  /** Setzt ein gestopptes oder abgebrochenes Verfahren dort fort, wo es stand. Fertiges wird nicht wiederholt. */
  async function fortsetzen(id) {
    const v = verfahrenVon(await holen(id));
    if (!v) throw new Error("Hier gibt es noch kein Verfahren.");
    if (!["abgebrochen", "gestoppt", "fehler"].includes(v.status)) throw new Error("Es gibt nichts fortzusetzen.");
    await aendern(id, () => { v.status = "läuft"; v.fehler = null; });
    return { verfahren: v.id, job: starten(id, v) };
  }
  const starten = (id, v) => at.job(id, "verfahren", "Verfahren", async (j) => {
    try { await laufen(j, id, v); }
    catch (e) { await aendern(id, () => { v.status = j.stopp ? "gestoppt" : "fehler"; v.fehler = j.stopp ? null : kurz(e.message || e, 400); }); throw e; }
    if (j.stopp) await aendern(id, () => { v.status = "gestoppt"; });
    j.fertig = j.gesamt;
  });

  // ---- Hilfen für einen Lauf
  function lauf(j, id, v) {
    const aus = new Set(); // KIs, die in diesem Lauf ausgefallen sind
    const abweichung = (text) => aendern(id, () => { if (!v.abweichungen.some((x) => x.text === text)) v.abweichungen.push({ text, zeit: jetzt() }); });
    const ausfall = async (ki, e) => { if (!aus.has(ki)) { aus.add(ki); await abweichung(`${KI_NAME[ki]} ist ausgefallen (${kurz(e.message, 160)}). Die übrigen KIs haben übernommen.`); } };
    const aktive = () => v.plan.anbieter.filter((x) => !aus.has(x));
    return {
      abweichung, ausfall, aktive,
      /** Fragt eine bestimmte KI; fällt sie aus, übernimmt die nächste aus dem Plan. */
      async frage(a, ki, optionen = {}) {
        const ohne = new Set(); // KIs, die an genau dieser Aufgabe gescheitert sind
        for (let letzter = null, versuch = 0; ;) {
          const x = [ki, ...v.plan.anbieter].find((y) => y && !aus.has(y) && !ohne.has(y));
          if (!x) throw letzter || new Error("Keine KI mehr erreichbar.");
          try { v.anfragen++; return { antwort: await at.fragen(j, a, { ...optionen, anbieter: x }), ki: x }; }
          catch (e) {
            if (j.stopp) throw e;
            letzter = e;
            // Kontingent oder Anmeldung: Diese KI fällt für den Lauf aus. Alles andere bekommt einen zweiten Versuch, nach einem Zeitlimit nicht.
            if (istFatalerJurorFehler(e.message)) { await ausfall(x, e); versuch = 0; }
            else if (versuch++ || /Zeitlimit/.test(e.message)) { ohne.add(x); versuch = 0; await abweichung(`${KI_NAME[x]} hat eine Aufgabe nicht geschafft (${kurz(e.message, 140)}).${aktive().some((y) => !ohne.has(y)) ? " Eine andere KI hat sie übernommen." : ""}`); }
          }
        }
      },
      async phase(name, text, gesamt = 1) { await aendern(id, () => { v.phase = name; }); j.gesamt = Math.max(1, gesamt); j.fertig = 0; schritt(j, text); },
      /** Teilarbeiten gleichzeitig; was scheitert, steht als Abweichung im Protokoll und hält den Rest nicht auf. */
      jeder: (liste, fn, name) => Promise.all(liste.map(async (x) => { try { await fn(x); } catch (e) { if (!j.stopp) await abweichung(`${name(x)}: ${kurz(e.message, 200)}`); } finally { j.fertig++; schritt(j, j.schritt); } })),
    };
  }
  const knotenZu = (p, e) => (e.knoten ? p.knoten.find((k) => k.id === e.knoten) : null);
  const fertige = (p, v) => v.entwuerfe.map((e, i) => ({ e, i, k: knotenZu(p, e), s: v.plan.entwuerfe[i] })).filter((x) => x.k?.status === "fertig");

  async function laufen(j, id, v) {
    const p = await holen(id), app = p.art === "app", l = lauf(j, id, v), ende = () => { if (j.stopp) throw new Error("Gestoppt."); };
    schritt(j, "Prüft Browser und Impeccable");
    const { hinweis = "", ohneSchriften = [] } = await at.vorab?.({ app }) || {};
    if (hinweis) await l.abweichung(hinweis);
    await aendern(id, () => { v.ohneSchriften = ohneSchriften; });
    if (!app) await at.seitenSichern(id, j, async (a) => (await l.frage(a, v.plan.anbieter[0])).antwort);
    ende();
    await entwerfen(j, id, v, l); ende();
    if (fertige(p, v).length < 2) throw new Error(`Es sind weniger als zwei Entwürfe fertig geworden. ${v.abweichungen.at(-1)?.text || ""}`);
    await messen(id, v, l); ende();
    if (v.plan.reparaturen) { await reparieren(j, id, v, l); ende(); }
    await jury(j, id, v, l); ende();
    const da = fertige(p, v), merkmale = await Promise.all(da.map(async ({ k }) => (await aufgenommen(id, k)).merkmale));
    const kontrolle = da.findIndex((x) => x.s.kontrolle), eigenart = eigenartBerechnen(merkmale, kontrolle < 0 ? null : kontrolle);
    await aendern(id, () => {
      da.forEach((x, n) => { x.e.eigenart = eigenart[n]; });
      const zahl = new Map(da.map((x, n) => [x.i, n])), a = juryAuswerten(da.length, v.urteile.filter((u) => zahl.has(u.a) && zahl.has(u.b)).map((u) => ({ ...u, a: zahl.get(u.a), b: zahl.get(u.b) })), { regel: v.plan.regel, seed: v.plan.seed });
      // Die Auswertung rechnet nur mit fertigen Entwürfen; gespeichert wird wieder nach Platz im Plan.
      const platz = (n) => da[n].i;
      v.auswertung = { ...a, sieger: a.sieger == null ? null : platz(a.sieger), gruppe: a.gruppe.map(platz), plaetze: a.plaetze.map((x) => ({ ...x, i: platz(x.i) })) };
      v.finale = finalisten(a, da.length, v.plan.regel).map((n) => da[n].k.id).sort((x, y) => nummer(x) - nummer(y));
      v.phase = "entscheiden"; v.status = "entscheiden";
    });
  }

  // ---- Entwerfen: Jede KI bekommt nur den Auftrag und ihre Karten, nie die Entwürfe der anderen.
  async function entwerfen(j, id, v, l) {
    const p = await holen(id), app = p.art === "app", { plan } = v;
    const offen = plan.entwuerfe.map((s, i) => ({ s, i, e: v.entwuerfe[i] })).filter(({ e }) => knotenZu(p, e)?.status !== "fertig");
    await l.phase("entwerfen", `${plan.anbieter.map((x) => KI_NAME[x]).join(", ").replace(/, ([^,]*)$/, " und $1")} ${plan.anbieter.length > 1 ? "entwerfen unabhängig voneinander" : "entwirft"}`, offen.length);
    if (!offen.length) return;
    const karten = kartenAusteilen(Math.max(1, plan.entwuerfe.filter((s) => !s.kontrolle).length), plan.seed);
    await aendern(id, (x) => {
      // Gemischte Reihenfolge: Die Nummer verrät weder die KI noch den Vergleichsentwurf.
      for (const { s, i, e } of mischen(offen, plan.seed + 5)) {
        const k = knotenZu(x, e) || knotenAnlegen(x, { stufe: "stil", titel: "Entwurf", karte: s.kontrolle ? null : karten[i] });
        Object.assign(k, { job: j.id, status: "entsteht", verfahren: v.id, ki: s.ki, kontrolle: s.kontrolle });
        e.knoten = k.id;
      }
    });
    const frei = { ...p, knoten: p.knoten.filter((k) => k.verfahren !== v.id) }, name = ({ e }) => `Entwurf ${nummer(e.knoten)} ist nicht entstanden`;
    const fertigMelden = (k, ki, werte = {}) => aendern(id, () => Object.assign(k, { ki, ...werte }));
    if (app) {
      const jetziger = offen.filter((x) => !x.s.ki);
      for (const { e } of jetziger) { const k = knotenZu(p, e); await at.speicher.entwurfSchreiben(id, k.id, { css: "" }); await fertigMelden(k, null, { titel: "Jetziger Stand", idee: "Die App, wie sie heute aussieht.", seiten: p.seiten.map((s) => s.id), status: "fertig" }); j.fertig++; }
      const gelesen = await at.appLesen({ quelle: { ...(await at.appZugang(p)), css: "" }, seite: p.seiten[0], geraet: p.geraet });
      if (gelesen.hinweis) await l.abweichung(gelesen.hinweis);
      await l.jeder(offen.filter((x) => x.s.ki), async ({ s, i, e }) => {
        const k = knotenZu(p, e), { antwort, ki } = await l.frage(auftrag.appStile(frei, [karten[i]], { tokens: gelesen.tokens, selektoren: gelesen.selektoren, bilder: 1 }), s.ki, { bilder: [gelesen.bild], aufwand: "medium" });
        const d = antwort.designs?.[0], css = at.regelCss(d?.regeln);
        if (!css) throw new Error("Die KI hat keine gültigen Regeln geliefert.");
        await at.speicher.entwurfSchreiben(id, k.id, { css });
        await fertigMelden(k, ki, { titel: kurz(d.titel, 60) || "Entwurf", idee: kurz(d.idee, 600), seiten: p.seiten.map((x) => x.id), status: "fertig" });
      }, name);
      return;
    }
    // Ideen: eine Anfrage je KI für alle ihre Karten, der übliche Entwurf für sich.
    const gruppen = new Map();
    for (const x of offen) if (!knotenZu(p, x.e).dna) { const g = x.s.kontrolle ? "kontrolle" : x.s.ki; gruppen.set(g, [...(gruppen.get(g) || []), x]); }
    await Promise.all([...gruppen].map(async ([g, liste]) => {
      const a = g === "kontrolle" ? auftrag.kontrolle(frei) : auftrag.richtungen(frei, liste.map((x) => karten[x.i]), { ohneSchriften: v.ohneSchriften });
      try {
        const { antwort, ki } = await l.frage(a, liste[0].s.ki, { aufwand: "medium" });
        await aendern(id, () => { liste.forEach((x, n) => { const d = antwort.richtungen?.[n], k = knotenZu(p, x.e); if (d) Object.assign(k, { ki, titel: kurz(d.titel, 60) || "Entwurf", idee: kurz(d.idee, 600), dna: dnaBereinigen(d) }); }); });
      } catch (e) { if (!j.stopp) await l.abweichung(`${KI_NAME[liste[0].s.ki]} hat keine Ideen geliefert: ${kurz(e.message, 200)}`); }
    }));
    await l.jeder(offen, async ({ e }) => {
      const k = knotenZu(p, e);
      if (!k.dna) throw new Error("Es fehlt die Idee dazu.");
      const { antwort, ki } = await l.frage(auftrag.entwurf(frei, k), k.ki, { aufwand: "medium" });
      await at.entwurfSpeichern(id, k.id, { ...antwort, titel: k.titel });
      if (ki !== k.ki) await fertigMelden(k, ki);
    }, name);
  }

  // ---- Messen und reparieren
  /** Aufnahme eines Designs samt Merkmalen für die Eigenart; je Stand nur einmal. */
  async function aufgenommen(id, k) {
    const schluessel = `${id}|${k.id}|${k.stand}`;
    if (!bilder.has(schluessel)) {
      const p = await holen(id), start = p.seiten.find((s) => k.seiten.includes(s.id));
      const [a, merkmale] = await Promise.all([at.aufnahme(id, k, { seiten: [start.id] }), at.merkmale ? at.merkmale({ quelle: await at.quelleVon(id, k), seite: start, geraet: p.geraet }).catch(() => null) : null]);
      bilder.set(schluessel, { ...a, merkmale });
      for (const alt of bilder.keys()) if (bilder.size > 24) bilder.delete(alt);
    }
    return bilder.get(schluessel);
  }
  const merken = (id, v, x, a) => aendern(id, () => {
    const imp = a.impeccable?.ok ? a.fehler.filter((f) => f.quelle === "impeccable").length : null;
    x.e.fehlerVorher ??= a.fehler.length; x.e.fehler = a.fehler.length; x.e.impeccable = imp;
    x.k.messung = { fehler: a.fehler.slice(0, 60), anzahl: a.fehler.length, impeccable: a.impeccable ? { ok: a.impeccable.ok, anzahl: imp ?? 0, grund: a.impeccable.grund } : null, zeit: jetzt() };
  });
  async function messen(id, v, l) {
    const p = await holen(id), da = fertige(p, v);
    await l.phase("messen", "Browser und Impeccable messen", da.length);
    await l.jeder(da, async (x) => {
      const a = await aufgenommen(id, x.k);
      if (a.impeccable && !a.impeccable.ok) await l.abweichung(`Impeccable konnte nicht prüfen (${kurz(a.impeccable.grund, 160)}). Es zählt nur die Messung im Browser.`);
      await merken(id, v, x, a);
    }, (x) => `Entwurf ${x.k.nr} ließ sich nicht messen`);
  }
  async function reparieren(j, id, v, l) {
    const p = await holen(id), krank = fertige(p, v).filter((x) => x.s.ki && x.e.fehler > 0);
    await l.phase("reparieren", krank.length ? "Gemessene Fehler werden behoben" : "Nichts zu beheben", krank.length);
    await l.jeder(krank, async (x) => {
      const abgelehnt = [];
      for (let r = x.e.runden || 0; r < v.plan.reparaturen && !j.stopp; r++) {
        const alt = await aufgenommen(id, x.k);
        if (!alt.fehler.length) break;
        const messung = [...new Set(alt.fehler.map((f) => f.text))].slice(0, 24), d = await at.speicher.entwurfLesen(id, x.k.id);
        const { neu, satz } = await at.ueberarbeitet(p, x.k, d, { kritik: { staerke: "Idee, Aufbau und Aussehen. Behebe nur die gemessenen Fehler. Meldet Impeccable die Farbpalette, setze die Farbvariablen in :root neu, passend zur Idee und weiter gut lesbar.", befunde: [] }, messung, kommentare: [], bilder: 0, abgelehnt }, async (a) => (await l.frage(a, x.k.ki, { aufwand: "medium" })).antwort);
        const frisch = await at.aufnahme(id, x.k, { seiten: [x.k.seiten[0]], dateien: neu }), [vorher, danach] = at.fehlerZahlen(alt, frisch), grund = `${vorher} → ${danach} gemessene Fehler`;
        if (danach < vorher) { await at.neuerStand(id, x.k, neu, { art: "messung", text: satz, grund, fehler: [vorher, danach] }); await merken(id, v, x, await aufgenommen(id, x.k)); }
        else { abgelehnt.push(`${satz} (${grund})`); await aendern(id, () => { x.k.verlauf.push({ stand: x.k.stand, zeit: jetzt(), angenommen: false, art: "messung", text: satz, grund, fehler: [vorher, danach] }); }); }
        await aendern(id, () => { x.e.runden = r + 1; });
      }
    }, (x) => `Reparatur von Entwurf ${x.k.nr} ist gescheitert`);
  }

  // ---- Jury: Paare, doppelte Reihenfolge, keine KI über Eigenes, solange eine andere da ist
  async function jury(j, id, v, l) {
    const p = await holen(id), da = fertige(p, v), gescheitert = new Set(), schluessel = (u) => `${u.a}|${u.b}|${u.ki}`;
    for (let runde = 0; runde < 3 && !j.stopp; runde++) {
      const offen = juryPlan(da.map((x) => x.k.ki), l.aktive(), v.plan.jurorenJePaar).map((u) => ({ ...u, a: da[u.a].i, b: da[u.b].i }))
        .filter((u) => !gescheitert.has(schluessel(u)) && !v.urteile.some((x) => schluessel(x) === schluessel(u)));
      if (!offen.length) break;
      await l.phase("jury", "Die KIs vergleichen je zwei Entwürfe", offen.length);
      await l.jeder(offen, async (u) => {
        try {
          const [x, y] = await Promise.all([u.a, u.b].map(async (i) => { const { k } = da.find((z) => z.i === i), b = (await aufgenommen(id, k)).bilder[0]; return { media_type: b.media_type, data: b.data }; }));
          const e = await at.platz(() => { if (j.stopp) throw new Error("Gestoppt."); v.anfragen += 2; return at.juror(x, y, { ziel: kurz(v.plan.auftrag, 600), rubrik: { kriterien: v.plan.kriterien }, anbieter: u.ki }); });
          if (!["erste", "zweite", "gleich", "unsicher"].includes(e?.urteil)) throw new Error("keine lesbare Antwort");
          await aendern(id, () => { v.urteile.push({ ...u, urteil: e.urteil, grund: kurz(e.l1?.begruendung, 300) }); });
        } catch (e) {
          gescheitert.add(schluessel(u));
          if (!j.stopp && istFatalerJurorFehler(e.message)) await l.ausfall(u.ki, e); else throw e;
        }
      }, (u) => `Ein Urteil von ${KI_NAME[u.ki]} fehlt`);
    }
  }

  // ---- Wahl und Protokoll
  async function entscheiden(id, { design } = {}) {
    const p = await holen(id), k = knotenFinden(p, design), v = verfahrenVon(p, k.verfahren || "-");
    if (!v || v.status !== "entscheiden") throw new Error("Für diesen Entwurf steht gerade keine Wahl an.");
    if (k.status !== "fertig") throw new Error("Dieser Entwurf ist nicht fertig geworden.");
    await aendern(id, () => {
      v.wahl = { entwurf: v.entwuerfe.findIndex((e) => e.knoten === k.id), knoten: k.id, blind: !v.gesehen, zeit: jetzt() };
      v.status = "fertig"; v.ende = jetzt(); p.gewaehlt = k.id; k.verworfen = false;
    });
    return { gewaehlt: k.nr, titel: k.titel, ...(await protokoll(id)) };
  }
  /** Deckt Urheber und Jury vor der Wahl auf. Die Wahl gilt danach nicht mehr als blind; das steht im Protokoll. */
  async function aufdecken(id) {
    const v = verfahrenVon(await holen(id));
    if (!v || v.status === "läuft") throw new Error("Es gibt noch kein Ergebnis.");
    if (!v.wahl) await aendern(id, () => { v.gesehen = true; });
    return {};
  }
  async function protokoll(id) {
    const p = await holen(id), v = verfahrenVon(p);
    if (!v) throw new Error("Hier gibt es noch kein Verfahren.");
    if (blind(v)) throw new Error("Das Protokoll gibt es nach deiner Wahl. Vorher würde es verraten, von wem die Entwürfe sind.");
    const entwuerfe = v.entwuerfe.map((e, i) => { const k = knotenZu(p, e); return { titel: k?.titel || "Entwurf", ki: k?.ki ?? null, kontrolle: v.plan.entwuerfe[i].kontrolle, fertig: k?.status === "fertig", ...e }; });
    const text = protokollText({ projekt: p, v, entwuerfe, impeccable: IMPECCABLE });
    return { protokoll: await at.speicher.ausgabe(id, `${id}-protokoll-${v.id}.md`, text), text };
  }
  /** Kleine PNG-Bilder der Entwürfe, für Umgebungen ohne eigenen Browser (Claude-Mod). */
  async function vorschaubilder(id) {
    const p = await holen(id), v = verfahrenVon(p), ks = (v?.finale.length ? v.finale.map((x) => knotenFinden(p, x)) : p.knoten.filter((k) => k.status === "fertig" && !k.verworfen).slice(-3));
    if (!at.vorschau) return [];
    return Promise.all(ks.map(async (k) => ({ nr: k.nr, titel: verdeckt(p, k) ? `Entwurf ${k.nr}` : k.titel, ...(await at.vorschau({ quelle: await at.quelleVon(id, k), seite: p.seiten.find((s) => k.seiten.includes(s.id)), geraet: p.geraet })) })));
  }
  return { verfahren, verfahrenVorschau: vorschau, verfahrenFortsetzen: fortsetzen, entscheiden, aufdecken, protokoll, vorschaubilder };
}
