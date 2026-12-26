// LeifUI – KI-Juror mit Rubrik (TRAINING-KONZEPT.md, Baustein C4): reine Logik ohne Netz und Dateien.
// Paarvergleich zweier Bildschirmfotos, je Kriterium ein Urteil, jedes Urteil mit Stelle und Vorschlag. Jedes Paar wird
// zweimal mit vertauschter Reihenfolge gefragt; nur ein in beiden Reihenfolgen gleicher Sieger zählt (Gegenmittel gegen Positionsneigung).

export const ANBIETER = ["claude", "codex", "gemini"];

/** Prüft und normalisiert den gewünschten KI-Anbieter (Standard: claude). */
export function anbieterNormalisieren(anbieter = "claude") {
  const a = String(anbieter || "claude").trim().toLowerCase();
  if (!ANBIETER.includes(a)) throw new Error(`Unbekannter KI-Anbieter „${anbieter}“. Erlaubt: ${ANBIETER.join(", ")}`);
  return a;
}

/** Parst Anbieter-Kette („auto“ → ["claude","gemini","codex"] oder „claude,codex“). */
export function anbieterKette(anbieter = "claude") {
  const roh = String(anbieter || "claude").trim().toLowerCase();
  if (roh === "auto") return ["claude", "gemini", "codex"];
  const teile = roh.split(",").map((x) => anbieterNormalisieren(x)).filter(Boolean);
  return [...new Set(teile.length ? teile : ["claude"])];
}

/** Extrahiert die jüngsten menschlichen Geschmacks-Begründungen aus .leifui/gold/urteile.json. */
export function geschmackAusUrteilen(urteile = [], max = 5) {
  return (urteile || [])
    .filter((u) => !u?.gleich && String(u?.grund || "").trim())
    .slice(-max)
    .reverse()
    .map((u) => `${u.sieger} > ${u.verlierer}: ${String(u.grund).trim()}`);
}

export const JUROR_SCHEMA = {
  type: "object",
  properties: {
    sieger: { type: "string", enum: ["A", "B", "gleich"] },
    sicherheit: { type: "string", enum: ["niedrig", "mittel", "hoch"] },
    kriterien: { type: "array", items: { type: "object", properties: { id: { type: "string" }, besser: { type: "string", enum: ["A", "B", "gleich"] } }, required: ["id", "besser"] } },
    begruendung: { type: "string" },
    hinweise: { type: "array", items: { type: "object", properties: { bild: { type: "string", enum: ["A", "B"] }, stelle: { type: "string" }, problem: { type: "string" }, vorschlag: { type: "string" } }, required: ["bild", "stelle", "problem", "vorschlag"] } },
  },
  required: ["sieger", "sicherheit", "kriterien", "begruendung", "hinweise"],
};

/** Klon eines JSON-Schemas, bei dem jedes Objekt (inkl. items) `additionalProperties: false` erhält (für OpenAI/Codex --output-schema). */
export function schemaStrikt(schema) {
  if (Array.isArray(schema)) return schema.map(schemaStrikt);
  if (!schema || typeof schema !== "object") return schema;
  const kopie = {};
  for (const [k, v] of Object.entries(schema)) kopie[k] = schemaStrikt(v);
  if (kopie.type === "object") kopie.additionalProperties = false;
  return kopie;
}

/** Erkennt Quota-/Auth-/Modell-/Installationsfehler, bei denen Fallback oder sauberer Abbruch nötig ist. */
export function istFatalerJurorFehler(nachricht) {
  return /hit your limit|rate[\s-]?limit|quota|insufficient_quota|\b(401|403)\b|unauthorized|not logged in|authentication|invalid_api_key|model.*not supported|ENOENT|not found|nicht gefunden|command not found|ECONNREFUSED|no such file/i.test(String(nachricht || ""));
}

/** Normiert gewollte Kern-Elemente (Array oder Komma-/Semikolon-Text) zu einer sauberen Liste. */
export function kernListe(kern = []) {
  return (Array.isArray(kern) ? kern : String(kern || "").split(/[,;]/))
    .map((x) => String(x).trim())
    .filter(Boolean);
}

/** System- und Nutzertext für den Juror. `ziel` = Designziel, `rubrik` = Rubrik, `kern` = geschützte Signatur-Elemente, `geschmack` = Nutzer-Urteile. */
export function jurorAuftrag(ziel, rubrik, { kern = [], geschmack = [] } = {}) {
  const kriterien = rubrik?.kriterien || [];
  const ungleich = kriterien.some((k) => k.gewicht != null && k.gewicht !== 1);
  const liste = kriterien.map((k) => `- ${k.id}${ungleich && k.gewicht != null ? ` (Gewicht ${k.gewicht})` : ""}: ${k.frage}`).join("\n");
  const system = [
    "Du bist ein strenger, neutraler Gestaltungsprüfer für Handy-Oberflächen. Du vergleichst zwei Bildschirmfotos (A und B) von App- oder Webseiten-Startseiten am Handy.",
    "Beurteile nur, was im Bild zu sehen ist. Bekanntheit, Marke oder Firma zählen nicht. Raten, welche Seite berühmt ist, ist verboten.",
    "Entscheide, welche Oberfläche für einen Menschen am Handy besser gestaltet und leichter zu bedienen ist, im Sinn des Designziels. Sind beide wirklich gleichwertig, antworte „gleich“.",
    "Werte typischen AI Slop (austauschbare Vorlagen, lila/blaue Verlaufs-Glows, Karte-in-Karte-Rahmen, dekorative Pill-Badges, generische Icon-Karten) und unruhige Hintergründe (Text direkt auf Bild/Verlauf, Musterlärm) klar ab. Achte auf stimmige Bereichsgrößen und Weißraum (~30–45 % mobil, 35–55 % Desktop, lesbare Zeilenbreite 45–75 Zeichen, keine überdimensionierten Seitenleisten oder vollgestopften Flächen).",
    "Antworte auf Deutsch, knapp und konkret. Zu jedem Hinweis gehören Bild (A oder B), Stelle (z. B. „Hauptknopf unten“), Problem und ein konkreter Vorschlag mit Zielwert, wenn möglich. Höchstens vier Hinweise insgesamt.",
  ].join("\n");
  const fokus = rubrik?.hinweis ? `\nSchwerpunkt des Zielprofils: ${rubrik.hinweis}` : "";
  const kernTeile = kernListe(kern);
  const kernText = kernTeile.length
    ? `\nGewollte Kern-Elemente (NICHT als Unruhe oder Überladung abwerten; bewerte stattdessen, wie sauber, klar und wirkungsvoll sie integriert sind): ${kernTeile.join(", ")}.`
    : "";
  const geschmackTeile = (geschmack || []).map((x) => String(x).trim()).filter(Boolean);
  const geschmackText = geschmackTeile.length
    ? `\nBekannte Nutzer-Vorlieben aus früheren Urteilen (als Orientierung berücksichtigen): ${geschmackTeile.join(" | ")}.`
    : "";
  const kontext = `${fokus}${kernText}${geschmackText}`;
  const prompt = liste
    ? `Designziel: ${ziel}${kontext}\n\nKriterien (urteile bei jedem, welches Bild besser ist, „gleich“ wenn kein Unterschied):\n${liste}\n\nBild 1 ist A, Bild 2 ist B. Gib ein Gesamturteil und je Kriterium ein Urteil.`
    : `Designziel: ${ziel}${kontext}\n\nBild 1 ist A, Bild 2 ist B. Gib ein Gesamturteil; das Feld „kriterien“ bleibt leer.`;
  return { system, prompt };
}

/** Antwort von `claude -p --output-format stream-json` (Ergebnis-Ereignis) in ein geprüftes Urteil umwandeln, sonst null. */
export function jurorAntwortLesen(roh) {
  const ok = (o) => (o && ["A", "B", "gleich"].includes(o.sieger) && Array.isArray(o.kriterien) ? o : null);
  try {
    const j = typeof roh === "string" ? JSON.parse(roh) : roh;
    if (ok(j?.structured_output)) return j.structured_output;
    if (ok(j)) return j;
    if (typeof j?.result === "string") return jurorAntwortLesen(j.result);
  } catch {}
  const m = String(roh).match(/\{[\s\S]*\}/);
  if (m) try { return ok(JSON.parse(m[0])); } catch {}
  return null;
}

/**
 * Zwei Läufe (zweiter mit vertauschter Reihenfolge) zu einem Urteil verbinden.
 * @param {{sieger:string}} l1  Lauf mit Reihenfolge „erste Seite = A“
 * @param {{sieger:string}} l2  Lauf mit vertauschter Reihenfolge (A im Lauf ist die zweite Seite)
 * @returns {"erste"|"zweite"|"gleich"|"unsicher"|null} erste/zweite = Seite im Paar (nicht im Lauf)
 */
export function urteilVerbinden(l1, l2) {
  if (!l1 || !l2) return null;
  const s1 = l1.sieger === "A" ? "erste" : l1.sieger === "B" ? "zweite" : "gleich";
  const s2 = l2.sieger === "A" ? "zweite" : l2.sieger === "B" ? "erste" : "gleich";
  if (s1 === s2) return s1;
  if (s1 === "gleich" || s2 === "gleich") return "unsicher";
  return "unsicher";
}

/** Güte des Jurors gegen stabile Paare: [{ erster, zweiter, sieger: "erster"|"zweiter" }] und Urteile je Paar. */
export function jurorGuete(paare) {
  let treffer = 0, entschieden = 0, unsicher = 0, gleich = 0, positionA = 0, laeufe = 0;
  for (const p of paare) {
    for (const l of [p.l1, p.l2]) if (l) { laeufe++; if (l.sieger === "A") positionA++; }
    if (p.urteil === "unsicher" || p.urteil == null) { unsicher++; continue; }
    if (p.urteil === "gleich") { gleich++; continue; }
    entschieden++;
    if (p.urteil === p.erwartet) treffer++;
  }
  return { paare: paare.length, entschieden, treffer, quote: entschieden ? treffer / entschieden : null, unsicher, gleich, abdeckung: paare.length ? entschieden / paare.length : null, anteilA: laeufe ? positionA / laeufe : null };
}
