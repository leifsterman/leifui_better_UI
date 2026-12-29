// LeifUI Verfahren – reine Logik (kein Netz, keine Dateien, kein Browser): Plan vorab festlegen und versiegeln, Entwürfe
// auf KIs verteilen, Juroren ohne Interessenkonflikt zuteilen, Paarurteile mit Unsicherheit auswerten, Eigenart berechnen,
// Protokoll schreiben. Ablauf: verfahren-ablauf.mjs. Studien und Annahmen: EVIDENZ.md, Abschnitt „Entwurfsverfahren“.
import { createHash } from "node:crypto";
import { btStaerken } from "./varianten-regeln.mjs";
import { KI_NAME } from "./ki-zugang.mjs";

export const PHASEN = Object.freeze([
  { id: "plan", titel: "Plan", text: "Ziel und Regeln stehen fest, bevor es Entwürfe gibt." },
  { id: "entwerfen", titel: "Entwerfen", text: "Jede KI entwirft für sich, ohne die anderen zu sehen." },
  { id: "messen", titel: "Messen", text: "Browser und Impeccable prüfen jeden Entwurf." },
  { id: "reparieren", titel: "Reparieren", text: "Gemessene Fehler werden behoben. Bleiben darf nur, was messbar besser ist." },
  { id: "jury", titel: "Jury", text: "Die KIs vergleichen je zwei Entwürfe, ohne zu wissen, von wem sie sind." },
  { id: "entscheiden", titel: "Du entscheidest", text: "Du wählst, bevor du das Urteil der Jury siehst." },
]);

/** kontrolle: ein bewusst üblicher Entwurf als Vergleichspunkt. jurorenJePaar gilt, wenn genug unbeteiligte KIs da sind. */
export const UMFANG = Object.freeze({
  schnell: { titel: "Schnell", entwuerfe: 3, kontrolle: false, reparaturen: 0, jurorenJePaar: 1 },
  normal: { titel: "Normal", entwuerfe: 3, kontrolle: true, reparaturen: 1, jurorenJePaar: 2 },
  gruendlich: { titel: "Gründlich", entwuerfe: 5, kontrolle: true, reparaturen: 2, jurorenJePaar: 2 },
});

// Annahmen (nicht aus Studien), im Protokoll als solche genannt.
export const REGEL = Object.freeze({ klarAb: 0.9, imRennenAb: 0.1, mindestUrteile: 6, mindestJuroren: 2, ziehungen: 1000, finale: 3 });

const zufallAus = (seed) => { let z = (Math.abs(Math.floor(seed)) % 2147483646) + 1; return () => (z = (z * 48271) % 2147483647) / 2147483647; };
export function mischen(liste, seed) {
  const z = zufallAus(seed), l = [...liste];
  for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(z() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  return l;
}
export const allePaare = (n) => { const p = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) p.push([i, j]); return p; };

// ---------------------------------------------------------------- Plan
const sortiert = (w) => (Array.isArray(w) ? w.map(sortiert) : w && typeof w === "object" ? Object.fromEntries(Object.keys(w).sort().map((k) => [k, sortiert(w[k])])) : w);
/** Prüfsumme des Plans: Jede spätere Änderung fällt auf. */
export const siegelVon = (plan) => createHash("sha256").update(JSON.stringify(sortiert(plan))).digest("hex");

/** Legt alles fest, was das Ergebnis beeinflussen könnte. Reine Daten, damit sich der Plan versiegeln lässt. */
export function planErstellen({ auftrag, stil = "", geraet = "handy", kriterien, anbieter, umfang = "normal", seed = 1, art = "prototyp" }) {
  if (!anbieter?.length) throw new Error("Keine KI verfügbar. Nachsehen mit: leifui doctor");
  const name = Object.hasOwn(UMFANG, umfang) ? umfang : "normal", u = UMFANG[name];
  const urheber = mischen(anbieter, seed), entwuerfe = Array.from({ length: u.entwuerfe }, (_, i) => ({ ki: urheber[i % urheber.length], kontrolle: false }));
  // Vergleichspunkt: bei einer laufenden App ihr jetziger Stand, sonst ein bewusst üblicher Entwurf der nächsten KI in der Reihe.
  if (u.kontrolle) entwuerfe.push({ ki: art === "app" ? null : urheber[u.entwuerfe % urheber.length], kontrolle: true });
  return {
    auftrag, stil, art, geraet, kriterien: kriterien.map(({ id, frage, gewicht }) => ({ id, frage, gewicht })), anbieter: [...anbieter], umfang: name, entwuerfe,
    reparaturen: u.reparaturen, jurorenJePaar: u.jurorenJePaar, seed, regel: { ...REGEL },
  };
}

/**
 * Wer ein Paar beurteilt. Eine KI urteilt nicht über Eigenes, solange eine unbeteiligte da ist.
 * unabhängig: nur Unbeteiligte · gegenseitig: beide Urheber urteilen, ihre Vorliebe hebt sich auf · befangen: nur eine KI vorhanden
 */
export function jurorenFuer(a, b, anbieter, hoechstens, versatz = 0) {
  const frei = anbieter.filter((x) => x !== a && x !== b);
  if (frei.length) return { art: "unabhängig", juroren: frei.map((_, i) => frei[(i + versatz) % frei.length]).slice(0, hoechstens) };
  if (a !== b && anbieter.includes(a) && anbieter.includes(b)) return { art: "gegenseitig", juroren: [a, b] };
  return { art: "befangen", juroren: anbieter.slice(0, 1) };
}

/** Alle Urteile, die zu fällen sind: [{ a, b, ki, art }]. a und b sind Plätze in der Liste der fertigen Entwürfe. */
export function juryPlan(urheber, anbieter, hoechstens) {
  return allePaare(urheber.length).flatMap(([a, b], nr) => { const { art, juroren } = jurorenFuer(urheber[a], urheber[b], anbieter, hoechstens, nr); return juroren.map((ki) => ({ a, b, ki, art })); });
}

/** Wie viele KI-Anfragen der Plan höchstens braucht (ohne Fehlversuche). seitenOffen: Die KI muss erst Seiten vorschlagen. */
export function anfragenSchaetzen(plan, { seitenOffen = true } = {}) {
  // Bei einer laufenden App liefert eine Anfrage Idee und Regeln zugleich; ihr jetziger Stand braucht keine.
  const app = plan.art === "app", n = plan.entwuerfe.filter((e) => e.ki).length, ideen = app ? 0 : new Set(plan.entwuerfe.filter((e) => !e.kontrolle).map((e) => e.ki)).size + (plan.entwuerfe.some((e) => e.kontrolle) ? 1 : 0);
  const urteile = juryPlan(plan.entwuerfe.map((e) => e.ki), plan.anbieter, plan.jurorenJePaar).length;
  const entwurf = (seitenOffen ? 1 : 0) + ideen + n, reparatur = n * plan.reparaturen, jury = urteile * 2;
  return { entwurf, reparatur, jury, gesamt: entwurf + reparatur + jury };
}

// ---------------------------------------------------------------- Auswertung der Jury
/** Mittlere Chance, gegen einen der anderen Entwürfe zu gewinnen (0–1), aus den Bradley-Terry-Stärken. */
function siegchancen(n, urteile) {
  const p = btStaerken(n, urteile).map((x) => x ?? null);
  return p.map((x, i) => { if (x == null) return null; const g = p.filter((y, j) => j !== i && y != null); return g.length ? g.reduce((s, y) => s + x / (x + y), 0) / g.length : 0.5; });
}
const quantil = (l, q) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))] : null; };

/**
 * Wertet Paarurteile aus: Bradley-Terry-Stärke, Unsicherheit durch Neuziehen der Urteile (Bootstrap), Einigkeit der Juroren.
 * urteile: [{ a, b, ki, art, urteil: "erste"|"zweite"|"gleich"|"unsicher" }]; „unsicher“ (kippt mit der Reihenfolge) zählt als Gleichstand.
 */
export function juryAuswerten(n, urteile, { regel = REGEL, seed = 1 } = {}) {
  const gueltig = urteile.filter((u) => u.a !== u.b && u.a >= 0 && u.b >= 0 && u.a < n && u.b < n);
  if (!gueltig.length) return { stand: "keine", plaetze: [], einigkeit: null, standfest: null, urteile: 0, juroren: 0, gruppe: [], sieger: null };
  const chance = siegchancen(n, gueltig), z = zufallAus(seed), vorn = Array(n).fill(0), ziehungen = Array.from({ length: n }, () => []);
  for (let s = 0; s < regel.ziehungen; s++) {
    const c = siegchancen(n, gueltig.map(() => gueltig[Math.floor(z() * gueltig.length)]));
    const hoch = Math.max(...c.filter((x) => x != null)), beste = c.map((x, i) => (x != null && hoch - x < 1e-9 ? i : -1)).filter((i) => i >= 0);
    for (const i of beste) vorn[i] += 1 / beste.length;
    c.forEach((x, i) => { if (x != null) ziehungen[i].push(x); });
  }
  const plaetze = chance.map((x, i) => ({ i, chance: x, von: quantil(ziehungen[i], 0.05), bis: quantil(ziehungen[i], 0.95), vorn: vorn[i] / regel.ziehungen })).filter((x) => x.chance != null).sort((a, b) => b.chance - a.chance || a.i - b.i).map((x, k) => ({ ...x, platz: k + 1 }));
  // Einigkeit: Anteil der Paare mit mehreren Juroren, bei denen alle dasselbe sagen.
  const jePaar = new Map();
  for (const u of gueltig) { const k = `${u.a}|${u.b}`; jePaar.set(k, [...(jePaar.get(k) || []), u.urteil]); }
  const mehrfach = [...jePaar.values()].filter((l) => l.length > 1), juroren = new Set(gueltig.map((u) => u.ki)).size;
  const reicht = gueltig.length >= regel.mindestUrteile && juroren >= regel.mindestJuroren, erster = plaetze[0];
  return {
    stand: !reicht ? "hinweis" : erster.vorn >= regel.klarAb ? "klar" : "offen", sieger: erster.i, plaetze,
    gruppe: plaetze.filter((x) => x.vorn >= regel.imRennenAb).map((x) => x.i),
    einigkeit: mehrfach.length ? mehrfach.filter((l) => l.every((u) => u === l[0])).length / mehrfach.length : null,
    standfest: gueltig.filter((u) => u.urteil !== "unsicher").length / gueltig.length, urteile: gueltig.length, juroren,
  };
}

/** Die Besten der Jury, höchstens regel.finale. Ohne gültiges Urteil die ersten. */
export const finalisten = (auswertung, n, regel = REGEL) => (auswertung.plaetze.length ? auswertung.plaetze.map((p) => p.i) : Array.from({ length: n }, (_, i) => i)).slice(0, regel.finale);

// ---------------------------------------------------------------- Eigenart
const klemme01 = (x) => Math.max(0, Math.min(1, x));
/** Energieabstand zweier Punktwolken (Székely/Rizzo), auf 0–1 normiert: 0 = gleiche Farbverteilung. */
export function energieAbstand(A, B) {
  if (!A?.length || !B?.length) return 0;
  const mittel = (X, Y) => { let s = 0; for (const x of X) for (const y of Y) s += Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); return s / (X.length * Y.length); };
  const kreuz = mittel(A, B);
  return kreuz ? klemme01((2 * kreuz - mittel(A, A) - mittel(B, B)) / (2 * kreuz)) : 0;
}
/** 1 − Korrelation zweier Raster, auf 0–1 gekappt: 0 = gleiche Verteilung der Inhalte auf dem Bildschirm. */
export function rasterAbstand(a, b) {
  const n = Math.min(a?.length || 0, b?.length || 0);
  if (!n) return 0;
  const ma = a.slice(0, n).reduce((s, x) => s + x, 0) / n, mb = b.slice(0, n).reduce((s, x) => s + x, 0) / n;
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; ab += x * y; aa += x * x; bb += y * y; }
  if (aa < 1e-9 || bb < 1e-9) return aa < 1e-9 && bb < 1e-9 ? 0 : 1;
  return klemme01(1 - ab / Math.sqrt(aa * bb));
}
const schriftAbstand = (a, b) => klemme01(0.45 * (a.titel !== b.titel) + 0.2 * (a.text !== b.text) + 0.2 * klemme01(Math.abs(Math.log2((a.sprung || 1) / (b.sprung || 1))) / 1.5) + 0.15 * klemme01(Math.abs((a.staerke || 400) - (b.staerke || 400)) / 400));
const formAbstand = (a, b) => klemme01(0.5 * klemme01(Math.abs((a.radius || 0) - (b.radius || 0)) / 20) + 0.25 * klemme01(Math.abs((a.rand || 0) - (b.rand || 0)) * 2) + 0.25 * klemme01(Math.abs((a.schatten || 0) - (b.schatten || 0)) * 2));

/**
 * Abstand zweier Entwürfe in vier gemessenen Teilen, je 0–100. Merkmale: { farben: [[L,a,b]…], raster: [Tinte je Feld], schrift, form }.
 * Der Gesamtwert ist das einfache Mittel (Annahme: kein Teil zählt mehr).
 */
export function entwurfAbstand(x, y) {
  const t = { farbe: energieAbstand(x.farben, y.farben), aufbau: rasterAbstand(x.raster, y.raster), schrift: schriftAbstand(x.schrift || {}, y.schrift || {}), form: formAbstand(x.form || {}, y.form || {}) };
  const teile = Object.fromEntries(Object.entries(t).map(([k, v]) => [k, Math.round(v * 100)]));
  return { gesamt: Math.round(((t.farbe + t.aufbau + t.schrift + t.form) / 4) * 100), teile };
}

/** Eigenart je Entwurf: Abstand zum üblichen Entwurf (falls vorhanden) und zum ähnlichsten anderen. */
export function eigenartBerechnen(merkmale, kontrolle = null) {
  return merkmale.map((m, i) => {
    if (!m) return null;
    const andere = merkmale.map((x, j) => (x && j !== i ? { j, ...entwurfAbstand(m, x) } : null)).filter(Boolean).sort((a, b) => a.gesamt - b.gesamt);
    const zurKontrolle = kontrolle != null && kontrolle !== i ? andere.find((x) => x.j === kontrolle) : null;
    return { zumUeblichen: zurKontrolle ? { gesamt: zurKontrolle.gesamt, teile: zurKontrolle.teile } : null, zumNaechsten: andere[0] ? { j: andere[0].j, gesamt: andere[0].gesamt, teile: andere[0].teile } : null };
  });
}

// ---------------------------------------------------------------- Texte
const prozent = (x) => (x == null ? "–" : `${Math.round(x * 100)} %`);

/** Ein Satz zum Ergebnis der Jury, ohne mehr zu behaupten, als die Urteile hergeben. */
export function ergebnisSatz(auswertung, namen) {
  const a = auswertung;
  if (!a || a.stand === "keine") return "Die Jury hat kein gültiges Urteil geliefert. Es zählt allein deine Wahl.";
  const erster = namen[a.sieger], gruppe = a.gruppe.map((i) => `„${namen[i]}“`);
  if (a.stand === "klar") return `Klarer Favorit der Jury: „${erster}“. In ${prozent(a.plaetze[0].vorn)} der nachgezogenen Auswertungen liegt dieser Entwurf vorn.`;
  if (a.stand === "offen") return gruppe.length > 1 ? `Kein klarer Sieger: ${gruppe.slice(0, -1).join(", ")} und ${gruppe.at(-1)} liegen zu dicht beieinander.` : `Kein klarer Sieger; am ehesten „${erster}“.`;
  return `Tendenz der Jury: „${erster}“. Es sind zu wenige unabhängige Urteile für mehr als einen Hinweis.`;
}

/** Stand des letzten Verfahrens in wenigen Zeilen für Terminal und Chat. p kommt aus der Sicht, ist also bis zur Wahl schon verdeckt. */
export function verfahrenZeilen(p) {
  const v = p.verfahren?.at(-1);
  if (!v) return [];
  const nr = (id) => p.knoten.find((k) => k.id === id)?.nr, phase = PHASEN.find((x) => x.id === v.phase), titel = (e) => p.knoten.find((k) => k.id === e.knoten)?.titel || "Entwurf";
  const kopf = `Verfahren ${v.id} (${UMFANG[v.plan.umfang].titel}, ${v.plan.anbieter.map((x) => KI_NAME[x]).join(", ")}): `;
  if (v.status === "läuft") return ["", `${kopf}${phase.titel}. ${phase.text}`];
  if (v.status === "entscheiden") return ["", `${kopf}Du bist dran.`, `Zur Wahl stehen die Entwürfe ${v.finale.map(nr).join(", ")}. Ansehen: leifui app oder leifui atelier. Wählen: leifui verfahren waehlen <nummer>`, ...(v.auswertung ? [ergebnisSatz(v.auswertung, v.entwuerfe.map(titel))] : ["Urheber und Urteil der Jury erscheinen nach der Wahl."])];
  if (v.status === "fertig") return ["", `${kopf}Gewählt ist Entwurf ${nr(v.wahl.knoten)}${v.wahl.blind ? ", noch ohne Kenntnis der Jury" : ""}.`, ergebnisSatz(v.auswertung, v.entwuerfe.map(titel)), "Einzelheiten: leifui verfahren protokoll"];
  return ["", `${kopf}${v.status === "gestoppt" ? "gestoppt" : `unterbrochen${v.fehler ? ` (${v.fehler})` : ""}`}. Fortsetzen: leifui verfahren weiter`];
}

export const QUELLEN = Object.freeze([
  ["Mehrere Entwürfe nebeneinander statt nacheinander", "Dow u. a. 2010, ACM TOCHI 17(4), doi:10.1145/1879831.1879836"],
  ["Entwürfe entstehen, ohne die anderen zu sehen", "Jansson und Smith 1991, Design Studies 12(1), 3–11"],
  ["Üblich und neu zugleich gefällt", "Hekkert, Snelders und van Wieringen 2003, British Journal of Psychology 94, 111–124"],
  ["Reihenfolge der Bilder vertauschen", "Zheng u. a. 2023, arXiv:2306.05685; Shi u. a. 2024, arXiv:2406.07791"],
  ["Keine KI beurteilt Eigenes, solange eine andere da ist", "Panickssery, Bowman und Feng 2024, arXiv:2404.13076"],
  ["Rangfolge aus Paarvergleichen", "Bradley und Terry 1952, Biometrika 39, 324–345"],
  ["Der Mensch entscheidet: KI-Urteile weichen teils ab, auch Fachleute sind sich uneinig", "Luera u. a. 2025, arXiv:2510.08783; Peng, Bigham und Wu 2025, arXiv:2511.20513"],
]);

/** Protokoll des Verfahrens als Markdown. ● gemessen, ○ Urteil einer KI, ◆ Entscheidung des Menschen. */
export function protokollText({ projekt, v, entwuerfe, impeccable }) {
  const { plan } = v, a = v.auswertung, namen = entwuerfe.map((e) => e.titel), zelle = (t) => String(t ?? "–").replace(/\s+/g, " ").replace(/\|/g, "\\|");
  const platz = (i) => a?.plaetze.find((p) => p.i === i), reihe = a?.plaetze.length ? a.plaetze.map((p) => p.i) : entwuerfe.map((_, i) => i);
  const eigen = (e) => (e.eigenart?.zumUeblichen ? `${e.eigenart.zumUeblichen.gesamt}` : e.kontrolle ? "Vergleichspunkt" : e.eigenart?.zumNaechsten ? `${e.eigenart.zumNaechsten.gesamt} (zum nächsten)` : "–");
  const z = [
    `# Verfahren: ${projekt.titel}`, "", "● im Browser oder von Impeccable gemessen · ○ Meinung einer KI · ◆ Entscheidung eines Menschen", "",
    "## Ergebnis", "", v.wahl ? `◆ Gewählt: „${namen[v.wahl.entwurf]}“${v.wahl.blind ? ", bevor Urheber und Jury-Ergebnis zu sehen waren" : ", nachdem das Jury-Ergebnis schon zu sehen war"}.` : "◆ Noch keine Wahl.",
    `○ ${ergebnisSatz(a, namen)}`, "",
    "## Plan", "", `Versiegelt ${v.versiegelt || "noch nicht"}, vor dem ersten Entwurf. Prüfsumme \`${v.siegel?.slice(0, 16) || "–"}\`, ${siegelVon(plan) === v.siegel ? "unverändert" : "**nachträglich verändert**"}.`, "",
    `- Auftrag: ${zelle(plan.auftrag)}`, plan.stil ? `- Stilwunsch: ${zelle(plan.stil)}` : null, `- Gerät: ${plan.geraet === "desktop" ? "PC" : "Handy"}`,
    `- Kriterien: ${plan.kriterien.map((k) => `${k.frage}${k.gewicht !== 1 ? ` (Gewicht ${String(k.gewicht).replace(".", ",")})` : ""}`).join(" · ")}`,
    `- KIs: ${plan.anbieter.map((x) => KI_NAME[x]).join(", ")}; ${plan.entwuerfe.filter((e) => !e.kontrolle).length} Entwürfe${plan.entwuerfe.some((e) => e.kontrolle) ? " und ein üblicher Entwurf als Vergleichspunkt" : ""}`,
    v.ohneSchriften?.length ? `- Nicht angeboten, weil Impeccable sie als zu oft gesehen meldet: ${v.ohneSchriften.join(", ")} (gilt nicht für den üblichen Entwurf)` : null,
    `- Klarer Favorit ab ${prozent(plan.regel.klarAb)} der ${plan.regel.ziehungen} nachgezogenen Auswertungen, ab ${plan.regel.mindestUrteile} Urteilen von ${plan.regel.mindestJuroren} KIs (Annahmen)`, "",
    "## Abweichungen vom Plan", "", ...(v.abweichungen.length ? v.abweichungen.map((x) => `- ${zelle(x.text)}`) : ["Keine."]), "",
    "## Entwürfe", "", "| Entwurf | von | ● Fehler vorher → jetzt | ● davon Impeccable | ● Eigenart | ○ Siegchance (5–95 %) | ○ vorn |", "|---|---|---|---|---|---|---|",
    ...reihe.map((i) => { const e = entwuerfe[i], p = platz(i); return `| ${zelle(e.titel)}${v.wahl?.entwurf === i ? " ◆" : ""} | ${KI_NAME[e.ki] || "–"}${e.kontrolle ? ", üblicher Entwurf" : ""} | ${e.fehlerVorher ?? "–"} → ${e.fehler ?? "–"} | ${e.impeccable ?? "nicht geprüft"} | ${eigen(e)} | ${p ? `${prozent(p.chance)} (${prozent(p.von)}–${prozent(p.bis)})` : "–"} | ${p ? prozent(p.vorn) : "–"} |`; }), "",
    "Eigenart: 0 = wie der übliche Entwurf, 100 = in Farbe, Aufbau, Schrift und Form ganz anders. Ein Abstand, kein Gütesiegel.", "",
    "## Jury", "", a?.urteile ? `${a.urteile} Urteile von ${a.juroren} ${a.juroren === 1 ? "KI" : "KIs"}, jedes mit vertauschter Bildreihenfolge wiederholt. ${prozent(a.standfest)} blieben dabei gleich${a.einigkeit == null ? "" : `, bei ${prozent(a.einigkeit)} der doppelt beurteilten Paare waren sich die KIs einig`}.` : "Keine gültigen Urteile.",
    ...["befangen", "gegenseitig"].filter((art) => v.urteile.some((u) => u.art === art)).map((art) => (art === "befangen" ? "\n**Schwächer:** Es stand nur eine KI zur Verfügung; sie hat auch Eigenes beurteilt." : "\nEin Teil der Paare wurde von beiden Urhebern beurteilt, weil keine unbeteiligte KI da war.")), "",
    "## Grenzen", "", "- Die Jury besteht aus KIs, nicht aus Nutzern. Für eine Aussage über Menschen: `leifui abgleich` mit echten Personen.", "- Beurteilt wurde die Startseite, nicht die Bedienung der ganzen App.", "- Wenige Entwürfe und Urteile: Kleine Abstände bedeuten nichts.", "",
    "## Werkzeuge und Quellen", "", `- ${impeccable.name} von ${impeccable.autor} (${impeccable.lizenz}), unverändert von npm geladen: ${impeccable.seite}`, ...QUELLEN.map(([was, wo]) => `- ${was}: ${wo}`),
  ];
  return `${z.filter((x) => x != null).join("\n")}\n`;
}
