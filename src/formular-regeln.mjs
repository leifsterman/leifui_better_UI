// LeifUI Formulare – Regeln (reine Logik). Bewertet, was formular-browser.mjs misst:
//  • Felder: passende Handytastatur, Autofill, sichtbare Beschriftung, Häkchen mit antippbarem Text
//  • Verhalten: Fehlermeldung erst nach der Eingabe, Fehler sichtbar, nichts geht verloren
// Grundsatz wie bei der Ausrichtung: lieber einen unklaren Fall auslassen (mit Grund) als falsch melden.

export const FORMULAR_ARTEN = {
  "feld-tastatur": { titel: "Falsche Handytastatur", quelle: "html-eingabe" },
  "feld-autofill": { titel: "Autofill fehlt", quelle: "wcag-formular" },
  "nur-platzhalter": { titel: "Platzhalter ist die einzige Beschriftung", quelle: "wai-platzhalter" },
  "haekchen-ohne-label": { titel: "Text neben dem Häkchen reagiert nicht", quelle: "wcag-formular" },
  "fehler-zu-frueh": { titel: "Fehlermeldung schon beim Tippen", quelle: "wroblewski2009" },
  "fehler-ungesehen": { titel: "Fehlermeldung außerhalb des Bildschirms", quelle: "wcag-formular" },
  "eingabe-verloren": { titel: "Eingaben nach einem Fehler gelöscht", quelle: "nielsen1994" },
};

/** Beschriftung ohne Beiwerk: „E-Mail-Adresse * (optional):“ → „e-mail-adresse“. */
export const kern = (t) => String(t || "").toLowerCase().replace(/\([^)]*\)/g, " ").replace(/[*:…]|\.{3}/g, " ").replace(/^\s*(deine?|ihre?|meine?|your|my)\s+/, "").replace(/\s+/g, " ").trim();

// label: ganze Beschriftung; feld: ganzer name/id-Wert. persoenlich: gehört der tippenden Person (WCAG 1.3.5).
// partner: gilt nur, wenn im selben Formular weitere eigene Daten stehen („Ort“ ist sonst ein Treffpunkt, „Name“ der eines Fachs).
const FELDER = [
  { art: "email", label: /^e-?mail([- ]?(adresse|address))?$/, feld: /^(user[-_]?)?e?-?mail([-_]?(address|adresse))?$/, typen: ["email"], modi: ["email"], soll: 'type="email"', autofill: "email", wichtig: true },
  { art: "einmalcode", label: /^((einmal|bestätigungs|sicherheits|sms|verifizierungs)[- ]?code|verification code|one-time code)$/, feld: /^(otp|one[-_]?time[-_]?code|sms[-_]?code)$/, typen: ["number"], modi: ["numeric", "decimal"], soll: 'inputmode="numeric"', autofill: "one-time-code", wichtig: true },
  { art: "telefon", label: /^(telefon|handy|mobil|mobiltelefon|phone|mobile)([- ]?(nummer|nr\.?|number))?$/, feld: /^(tel|phone|telefon|handy|mobile?)([-_]?(nummer|number|nr))?$/, typen: ["tel"], modi: ["tel", "numeric"], soll: 'type="tel"', autofill: "tel", wichtig: true },
  { art: "plz", label: /^(plz|postleitzahl)$/, feld: /^(plz|postleitzahl)$/, typen: ["number"], modi: ["numeric", "decimal"], soll: 'inputmode="numeric"', autofill: "postal-code" },
  { art: "adresse", label: /^(webseite|website|url|link|homepage)$/, feld: /^(url|website|webseite|homepage)$/, typen: ["url"], modi: ["url"], soll: 'type="url"' },
  { art: "menge", label: /^(anzahl|menge|betrag|preis|quantity|amount|price)$/, feld: /^(anzahl|menge|betrag|preis|quantity|amount|price)$/, typen: ["number", "range"], modi: ["numeric", "decimal"], soll: 'inputmode="decimal"' },
  { art: "vorname", label: /^(vorname|first name)$/, feld: /^(vorname|first[-_]?name|given[-_]?name)$/, autofill: "given-name", partner: true },
  { art: "nachname", label: /^(nachname|familienname|last name|surname)$/, feld: /^(nachname|last[-_]?name|family[-_]?name)$/, autofill: "family-name", partner: true },
  { art: "name", label: /^(name|vollständiger name|vor- und nachname|full name)$/, feld: /^(full[-_]?name)$/, autofill: "name", partner: true },
  { art: "strasse", label: /^(straße|strasse|straße (und|&) hausnummer|street|street address)$/, feld: /^(strasse|street)$/, autofill: "address-line1", partner: true },
  { art: "ort", label: /^(ort|stadt|wohnort|city)$/, feld: /^(ort|stadt|city)$/, autofill: "address-level2", partner: true },
];
/** Formulare, in denen Daten anderer Menschen stehen: Autofill mit eigenen Daten wäre dort falsch. */
const FREMD = /einlad|freund|empfäng|kontakt|kund|gast|gäste|teilnehm|lehr(er|kraft)|mitglied|invite|friend|recipient|contact|customer|guest|member/i;
const SUCHE = /such|search|filter|find/i;
const TEXTFELD = new Set(["text", "email", "tel", "url", "number", "password", "textarea", ""]);

/** Welche Angabe will das Feld? null = unklar, dann wird nichts behauptet. */
export function feldArt(f) {
  // Verdeckte Felder sind nicht immer Anmeldungen: ein API-Schlüssel oder eine PIN gehört nicht in den Passwortspeicher der Seite.
  if (f.type === "password") return /passwor[td]|kennwort/i.test(`${f.label} ${f.ariaLabel} ${f.placeholder}`) ? { art: "passwort", autofill: "current-password" } : null;
  const sichtbar = kern(f.label || f.ariaLabel || f.placeholder), name = String(f.name || f.id || "").toLowerCase();
  // Eine klare Beschriftung zählt mehr als ein technischer Name; widersprechen sie sich, gilt die Beschriftung.
  return FELDER.find((x) => x.label.test(sichtbar)) || (sichtbar.split(" ").length <= 3 && !f.label ? FELDER.find((x) => x.feld.test(name)) : null) || (f.type === "email" ? FELDER[0] : f.type === "tel" ? FELDER[2] : null) || null;
}

/** Beispiel oder Format statt Name des Feldes: taugt nicht als Beschriftung. */
const beispielText = (t) => /^(z\. ?b\.|bsp|e\.g\.)|^[^\p{L}]|[?!.]$/iu.test(t) || t.split(/\s+/).length > 5;
const nahe = (a, b) => Math.abs((a.box?.y ?? 0) - (b.box?.y ?? 0)) <= 240;
const nenne = (f) => f.label || f.ariaLabel || f.placeholder || f.name || f.selektor;
const tag = (f) => (f.tag === "textarea" ? "textarea" : "input");

/**
 * Bewertet Felder und Verhalten.
 * @param {{ felder: object[], gruppen: object[] }|null} messung  Rückgabe von formulareMessen()
 * @param {{ touch?: boolean, verhalten?: object|null }} o  touch = Bildschirmtastatur; verhalten = formularVerhalten()
 * @returns {{ befunde: object[], verworfen: {feld:string, grund:string}[], inOrdnung: number, felder: number }}
 */
export function formularPruefen(messung, { touch = true, verhalten = null } = {}) {
  const roh = [], verworfen = [];
  let inOrdnung = 0;
  const melde = (art, f, text, nach, extra = {}) => roh.push({ art, f, text, nach, ...extra });
  const aus = (f, grund) => verworfen.push({ feld: nenne(f), grund });
  const felder = messung?.felder || [];
  const jeGruppe = new Map();
  for (const f of felder) jeGruppe.set(f.gruppe, [...(jeGruppe.get(f.gruppe) || []), f]);

  for (const [nr, liste] of jeGruppe) {
    const kopf = messung.gruppen?.[nr] || {}, texte = liste.filter((f) => TEXTFELD.has(f.type) && !f.suche && !SUCHE.test(`${f.label} ${f.ariaLabel} ${f.placeholder}`));
    const arten = new Map(texte.map((f) => [f, feldArt(f)]));
    const eigene = [...arten.values()].filter((a) => a && (a.autofill && !a.partner || a.art === "strasse"));
    const fremd = FREMD.test(`${kopf.titel || ""} ${kopf.abschicken || ""}`);
    // Zwei neue Passwortfelder oder „Registrieren“: dann ist es ein neues Passwort.
    const neuesPasswort = texte.filter((f) => f.type === "password").length > 1 || /registr|konto (anlegen|erstellen)|sign ?up|create account|neues passwort/i.test(`${kopf.titel || ""} ${kopf.abschicken || ""}`);
    for (const f of texte) {
      const a = arten.get(f);
      let gut = true;
      if (a?.typen && touch && f.tag !== "textarea") {
        if (!a.typen.includes(f.type) && !a.modi.includes(f.inputmode)) { gut = false; melde("feld-tastatur", f, `„${nenne(f)}“ öffnet die Buchstabentastatur`, a.soll, { wichtig: a.wichtig }); }
      }
      if (a?.autofill && f.tag !== "textarea") {
        const token = String(f.autocomplete || "").toLowerCase().trim();
        if (fremd || FREMD.test(`${f.label} ${f.ariaLabel} ${f.placeholder}`)) { if (!token) aus(f, "Daten anderer Menschen: Autofill wäre falsch"); }
        else if (a.partner && !eigene.length) aus(f, "Bedeutung unklar: kein weiteres persönliches Feld im Formular");
        else if (!token || token === "on" || token === "off") {
          gut = false;
          const soll = a.art === "passwort" && neuesPasswort ? "new-password" : a.autofill;
          melde("feld-autofill", f, token === "off" ? `„${nenne(f)}“ schaltet Autofill ab` : `„${nenne(f)}“ lässt sich nicht automatisch ausfüllen`, `autocomplete="${soll}"`);
        }
      }
      if (f.placeholder && !f.label && !f.textNebenan) {
        // Ein einzelnes Feld mit Knopf („Neue Aufgabe …“) erklärt sich aus dem Zusammenhang, mehrere nicht.
        const benannt = f.ariaLabel || (beispielText(f.placeholder) ? "…" : f.placeholder);
        if (texte.some((x) => x !== f && nahe(x, f)) || (a?.autofill && !a.partner)) { gut = false; melde("nur-platzhalter", f, `„${f.placeholder}“ verschwindet beim Tippen`, `<label for="${f.id || "…"}">${benannt}</label>`); }
        else aus(f, "Einzelnes Feld: der Zusammenhang erklärt es");
      }
      if (gut) inOrdnung++;
    }
    for (const f of liste.filter((x) => x.type === "checkbox" || x.type === "radio")) {
      if (f.label || !f.textNebenan) { if (f.label) inOrdnung++; continue; }
      if (f.inListe) aus(f, "Häkchen in einer Liste: der Text kann eine eigene Aktion haben");
      else if (f.textKlickbar) aus(f, "Text reagiert selbst auf Antippen");
      else melde("haekchen-ohne-label", f, `Tippen auf „${f.textNebenan}“ schaltet nichts`, `<label for="${f.id || "…"}">${f.textNebenan}</label>`);
    }
  }

  for (const v of verhalten?.formulare || []) {
    const f = { selektor: v.selektor, label: v.name, box: v.box, tag: "form" };
    if (v.zuFrueh) melde("fehler-zu-frueh", { ...f, selektor: v.zuFrueh.selektor, label: v.zuFrueh.feld, box: v.zuFrueh.box }, `„${v.zuFrueh.feld}“ meldet nach einem Zeichen: ${v.zuFrueh.meldung ? `„${v.zuFrueh.meldung}“` : "Fehler"}`, "Prüfung auf change/blur legen; ein gezeigter Fehler verschwindet weiter sofort beim Korrigieren");
    if (v.ungesehen) melde("fehler-ungesehen", f, `„${v.name}“: Fehler ${v.ungesehen.meldung ? `„${v.ungesehen.meldung}“ ` : ""}steht ${v.ungesehen.richtung} vom sichtbaren Bereich`, "Nach dem Abschicken das erste fehlerhafte Feld fokussieren (focus() scrollt es ins Bild)");
    if (v.verloren?.length) melde("eingabe-verloren", f, `„${v.name}“: nach dem Fehler leer: ${v.verloren.join(", ")}`, "Feldwerte bei einem Fehler behalten, nur bei Erfolg zurücksetzen");
  }

  const befunde = Object.keys(FORMULAR_ARTEN).flatMap((art) => {
    const l = roh.filter((x) => x.art === art);
    if (!l.length) return [];
    const schwere = art === "eingabe-verloren" ? "hoch"
      : art === "fehler-zu-frueh" || art === "fehler-ungesehen" ? "mittel"
        : art === "feld-tastatur" ? (l.some((x) => x.wichtig) ? "mittel" : "niedrig")
          : art === "feld-autofill" ? (l.length >= 3 ? "mittel" : "niedrig") : l.length >= 2 ? "mittel" : "niedrig";
    return [{
      art, schwere, quelle: FORMULAR_ARTEN[art].quelle, anzahl: l.length,
      text: `${FORMULAR_ARTEN[art].titel}: ${l.length} ${l.length === 1 ? "Stelle" : "Stellen"}, z. B. ${l[0].text}.`,
      beispiele: l.slice(0, 4).map((x) => x.text), boxen: l.slice(0, 6).map((x) => x.f.box).filter(Boolean),
      stellen: l.map((x) => ({ selektor: x.f.selektor, feld: nenne(x.f), element: tag(x.f), text: x.text, nach: x.nach, box: x.f.box })),
    }];
  });
  return { befunde, verworfen, inOrdnung, felder: felder.length };
}

/** Konkrete Änderungen im Format von korrekturen() (testpersonen-design.mjs). */
export const formularKorrekturen = (ergebnis) => ergebnis.befunde.map((b) => ({ art: b.art, titel: FORMULAR_ARTEN[b.art].titel, aenderungen: b.stellen.slice(0, 10).map((s) => ({ wo: s.selektor, von: s.text, nach: s.nach, box: s.box })) }));

const zelle = (t) => String(t).replace(/\|/g, "\\|").replace(/\s+/g, " ");
/** Bericht als Markdown. */
export function formularMd(e, { url = "", verhalten = null } = {}) {
  const z = ["# Formulare", "", `${url} · ${e.felder} Felder, ${e.inOrdnung} ohne Befund`, ""];
  if (!e.befunde.length) z.push(e.felder ? "Keine Auffälligkeiten an den Feldern." : "Auf dieser Ansicht ist kein Eingabefeld sichtbar.", "");
  for (const b of e.befunde) z.push(`## ${FORMULAR_ARTEN[b.art].titel} (${b.schwere})`, "", "| Feld | Befund | Änderung | Selektor |", "|---|---|---|---|", ...b.stellen.map((s) => `| ${zelle(s.feld)} | ${zelle(s.text)} | \`${zelle(s.nach)}\` | \`${zelle(s.selektor)}\` |`), "");
  const probiert = verhalten && !verhalten.grund ? verhalten.formulare.length : 0;
  z.push(`Verhalten: ${verhalten?.grund ? `nicht geprüft (${verhalten.grund})` : probiert ? `${probiert} Formular(e) ausprobiert, ${verhalten.blockiert} Anfrage(n) zurückgehalten` : "nicht geprüft (kein Formular mit <form> gefunden; Eingaben ohne <form> prüft „leifui pruefen“)"}`);
  if (e.verworfen.length) z.push("", "Bewusst nicht gemeldet:", ...e.verworfen.slice(0, 12).map((v) => `- ${v.feld}: ${v.grund}`));
  return z.join("\n");
}
