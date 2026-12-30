// LeifUI – der feste Ablauf: welche Schritte in welcher Reihenfolge, was sie kosten und was als Nächstes dran ist. Reine Logik.

/** `braucht`: seite (Adresse oder Anmeldesitzung), paket (Android). `ki`: kostet KI-Anfragen und läuft nie von selbst. */
export const SCHRITTE = Object.freeze([
  { id: "einrichten", phase: "Vorbereiten", titel: "Projektprofil anlegen", befehl: "init" },
  { id: "werkzeuge", phase: "Vorbereiten", titel: "Installation prüfen", befehl: "doctor" },
  { id: "slop", phase: "Messen", titel: "AI-Slop und Grundregeln (Impeccable + LeifUI)", befehl: "basis" },
  { id: "gedaechtnis", phase: "Messen", titel: "Agent mit Gedächtnis: Knopfplätze und Verständlichkeit", befehl: "gedaechtnis", braucht: "seite" },
  { id: "formular", phase: "Messen", titel: "Eingabefelder und Handytastatur", befehl: "formular", braucht: "seite" },
  { id: "sehen", phase: "Messen", titel: "Sehschwächen, Sonne, Daumenzonen", befehl: "sehen", braucht: "seite" },
  { id: "kontrast", phase: "Messen", titel: "Blickführung und Hauptaktion", befehl: "kontrast", braucht: "seite" },
  { id: "ausrichtung", phase: "Messen", titel: "Mitten, Kanten, Raster", befehl: "ausrichtung", braucht: "seite" },
  { id: "raum", phase: "Messen", titel: "Leerraum, Nähe und Knopfgrößen je Gerät", befehl: "raum", braucht: "seite" },
  { id: "uebergaenge", phase: "Messen", titel: "Was zwischen Ansichten springt", befehl: "aehnlichkeit", braucht: "seite" },
  { id: "wege", phase: "Messen", titel: "App durchklicken: Wege und Brüche", befehl: "erkunden", braucht: "url" },
  { id: "flackern", phase: "Handy", titel: "Kaltstart hell: Flackern und Aufblitzen", befehl: "flackern", braucht: "start" },
  { id: "flackern-dunkel", phase: "Handy", titel: "Kaltstart dunkel: Flackern und Aufblitzen", befehl: "flackern", braucht: "start", extra: ["--dunkel"] },
  { id: "android", phase: "Handy", titel: "Native Ansicht auf dem Gerät", befehl: "android", braucht: "paket" },
  { id: "entdecken", phase: "Mit KI", titel: "KI-Testpersonen suchen den Weg", befehl: "entdecken", ki: true, hinweis: "braucht eine App-Beschreibung: leifui entdecken --app <datei.mjs>" },
  { id: "entwurf", phase: "Mit KI", titel: "Neu gestalten im Atelier", befehl: "atelier", ki: true, hinweis: "leifui atelier" },
  { id: "optimieren", phase: "Absichern", titel: "Optimierungskreislauf mit Sperre", befehl: "optimieren", vonHand: true, hinweis: "leifui optimieren, ändern, dann --pruefen" },
  { id: "autopilot", phase: "Mit KI", titel: "Runden von allein, in einer Kopie", befehl: "autopilot", ki: true, hinweis: "leifui autopilot --runden 3" },
  { id: "nachher", phase: "Absichern", titel: "Vorher/nachher messen, Rückschritte sperren", befehl: "verbesserung", ki: false, hinweis: "nach Änderungen: leifui verbesserung --app <datei.mjs>", vonHand: true },
]);

/** Was einem Schritt fehlt, um jetzt laufen zu können. */
export function fehlt(s, lage) {
  if (s.braucht === "seite" && !lage.url && !lage.sitzung) return "Adresse (--url) oder „sitzung“ in leifui.json";
  if (s.braucht === "url" && !lage.url) return "Adresse (--url)";
  if (s.braucht === "start" && !lage.url && !lage.paket) return "--paket (Handy) oder --url";
  if (s.braucht === "paket" && !lage.paket) return "--paket (Android)";
  return null;
}

/** Die Argumente für `leifui <befehl>`. */
export function argumente(s, lage) {
  const seite = lage.url ? ["--url", lage.url] : ["--sitzung"];
  if (s.id === "einrichten") return lage.url ? ["--url", lage.url] : [];
  if (s.id === "werkzeuge") return ["--ohne-optional"];
  if (s.id === "slop") return lage.url ? ["--url", lage.url] : [];
  if (s.id === "android") return ["--paket", lage.paket];
  if (s.braucht === "start") return [...(lage.paket ? ["--paket", lage.paket] : ["--url", lage.url]), ...(s.extra || [])];
  return s.braucht === "seite" || s.braucht === "url" ? seite : [];
}

/** Exit 0 = sauber, 1 = Befunde, alles andere = nicht gelaufen. */
export const statusAus = (code) => (code === 0 ? "ok" : code === 1 ? "befunde" : "fehler");

const erledigt = (e) => e?.status === "ok" || e?.status === "befunde";

export function stand(zustand, lage) {
  return SCHRITTE.map((s) => ({ ...s, status: zustand.schritte?.[s.id]?.status || "offen", fehlt: fehlt(s, lage) }));
}

/** Nächster kostenloser Schritt, der laufen kann. Gescheiterte werden nicht endlos wiederholt. */
export function naechster(zustand, lage) {
  return SCHRITTE.find((s) => !s.ki && !s.vonHand && !fehlt(s, lage) && !zustand.schritte?.[s.id]) || null;
}

export function standText(zustand, lage) {
  const zeichen = { ok: "✓", befunde: "!", fehler: "✗", offen: "·" };
  const zeilen = ["LeifUI Ablauf (✓ sauber, ! Befunde, ✗ nicht gelaufen, · offen)"];
  let phase = "";
  for (const s of stand(zustand, lage)) {
    if (s.phase !== phase) zeilen.push("", `${(phase = s.phase)}:`);
    const rest = s.status === "offen" && s.fehlt ? ` – fehlt: ${s.fehlt}` : s.status === "offen" && s.hinweis ? ` – ${s.hinweis}` : "";
    zeilen.push(`  ${zeichen[s.status]} ${s.id.padEnd(16)} ${s.titel}${s.ki ? " [kostet KI]" : ""}${rest}`);
  }
  zeilen.push("", vorschlag(zustand, lage));
  return zeilen.join("\n");
}

export function vorschlag(zustand, lage) {
  const n = naechster(zustand, lage);
  if (n) return `Als Nächstes (kostenlos): ${n.titel} → leifui ablauf --weiter  (alles Kostenlose: --alle)`;
  const offen = SCHRITTE.filter((s) => zustand.schritte?.[s.id]?.status === "befunde").map((s) => s.id);
  if (offen.length) return `Kostenlose Schritte sind durch. Befunde beheben in: ${offen.join(", ")} (Ausgaben unter .leifui/ablauf/). Danach: leifui ablauf --schritt <id>.`;
  const kaputt = SCHRITTE.filter((s) => zustand.schritte?.[s.id]?.status === "fehler").map((s) => s.id);
  if (kaputt.length) return `Nicht gelaufen: ${kaputt.join(", ")}. Ursache in .leifui/ablauf/, dann: leifui ablauf --schritt <id>.`;
  const ki = SCHRITTE.find((s) => s.ki && !erledigt(zustand.schritte?.[s.id]));
  return ki ? `Alles Kostenlose ist sauber. Optional mit KI: ${ki.titel} (${ki.hinweis}).` : "Alles erledigt.";
}
