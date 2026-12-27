// LeifUI Erkunder – reine Logik (ohne Browser): Bildschirm-Abdruck, Wegegraph, Inkonsistenzen zwischen Bildschirmen.
// Ein Bildschirm: { url, titel, steuerelemente: [{ rolle, text, x, y, b, h, radius, schrift, gewicht, farbe, grund }], ueberschriften: [{ebene,text}] }.

const norm = (t) => String(t ?? "").toLowerCase().replace(/\s+/g, " ").trim();
const hash = (s) => { let h = 2166136261; for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };

/** Stabiler Kurzabdruck eines Bildschirms: Pfad ohne Zahlen/Kennungen, Überschriften und Rollen-Gerüst (nicht der Inhalt jeder Zeile). */
export function bildschirmAbdruck(b) {
  let pfad = "";
  try { const u = new URL(b.url, "http://x"); pfad = u.pathname.replace(/\/\d+(?=\/|$)/g, "/#") + (u.hash ? u.hash.replace(/\d+/g, "#") : ""); } catch { pfad = String(b.url); }
  const rollen = {};
  for (const s of b.steuerelemente || []) rollen[s.rolle] = (rollen[s.rolle] || 0) + 1;
  const gerüst = Object.keys(rollen).sort().map((r) => `${r}:${Math.min(rollen[r], 9)}`).join(",");
  const kopf = (b.ueberschriften || []).slice(0, 4).map((h) => `${h.ebene}${norm(h.text).replace(/\d+/g, "#")}`).join("|");
  return hash(`${pfad}#${kopf}#${gerüst}`);
}

/** Graph aus Schritten [{ von, aktion, nach }] (Abdrücke). */
export function graphBauen(bildschirme, schritte) {
  const knoten = new Map();
  for (const b of bildschirme) knoten.set(b.abdruck, { abdruck: b.abdruck, url: b.url, titel: b.titel, ausgang: [], eingang: 0 });
  for (const s of schritte) {
    const k = knoten.get(s.von); if (k) k.ausgang.push({ aktion: s.aktion, nach: s.nach });
    const z = knoten.get(s.nach); if (z && s.nach !== s.von) z.eingang++;
  }
  const sackgassen = [...knoten.values()].filter((k) => k.eingang > 0 && (!k.ausgang.length || k.ausgang.every((a) => a.nach === k.abdruck)));
  return { knoten: [...knoten.values()], sackgassen: sackgassen.map((k) => k.abdruck) };
}

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
const gruppiere = (liste, f) => { const m = new Map(); for (const x of liste) { const k = f(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; };

// Wörter mit gleicher Aufgabe, die nicht gemischt auftreten sollten.
const SYNONYME = [["speichern", "sichern", "übernehmen", "sichern"], ["abbrechen", "schließen", "zurück verwerfen"], ["löschen", "entfernen"], ["hinzufügen", "neu", "anlegen", "erstellen"], ["bearbeiten", "ändern"], ["ok", "fertig", "bestätigen"]];

/**
 * Inkonsistenzen zwischen Bildschirmen. Jeder Befund: { art, schwere: "hoch"|"mittel"|"niedrig", text, stellen: [{abdruck, text}], vorschlag }.
 * Vergleicht gleiche Rollen: Maße, Ecken, Schriftgröße, Farbe, Position von Hauptaktionen, uneinheitliche Beschriftungen, Zielgrößen.
 */
export function inkonsistenzen(bildschirme, { mindestZiel = 44 } = {}) {
  const befunde = [];
  const alle = bildschirme.flatMap((b) => (b.steuerelemente || []).map((s) => ({ ...s, abdruck: b.abdruck })));
  // 1. Gleiche Rolle, sehr unterschiedliche Ecken, Schriftgröße oder Höhe
  for (const [rolle, liste] of gruppiere(alle.filter((s) => ["knopf", "eingabe"].includes(s.rolle) && !(s.h > 90) && !(s.b < 20)), (s) => s.rolle)) {
    if (liste.length < 4) continue;
    for (const [eig, eigenname, schwelle, einheit] of [["radius", "Eckenrundung", 6, "px"], ["schrift", "Schriftgröße", 2, "px"], ["h", "Höhe", 10, "px"]]) {
      const werte = liste.map((s) => s[eig]).filter((v) => Number.isFinite(v));
      if (werte.length < 4) continue;
      const m = median(werte), abweichler = liste.filter((s) => Number.isFinite(s[eig]) && Math.abs(s[eig] - m) > schwelle);
      if (abweichler.length && abweichler.length <= Math.ceil(liste.length * 0.34))
        befunde.push({ art: `uneinheitlich-${eig}`, schwere: "mittel", text: `${rolle === "knopf" ? "Knöpfe" : "Eingabefelder"} haben meist ${eigenname} ${Math.round(m)} ${einheit}, ${abweichler.length} weichen deutlich ab (${[...new Set(abweichler.map((s) => Math.round(s[eig])))].join(", ")} ${einheit}).`, stellen: abweichler.slice(0, 5).map((s) => ({ abdruck: s.abdruck, text: s.text })), vorschlag: `${eigenname} aller ${rolle === "knopf" ? "Knöpfe" : "Eingabefelder"} auf ${Math.round(m)} ${einheit} vereinheitlichen (ein Design-Token).` });
    }
  }
  // 2. Hauptaktion (gefüllter Knopf) springt zwischen Bildschirmen
  const haupt = alle.filter((s) => s.rolle === "knopf" && s.haupt);
  if (haupt.length >= 4) {
    const unten = haupt.filter((s) => s.y > 0.6), oben = haupt.filter((s) => s.y <= 0.6);
    const minder = unten.length < oben.length ? unten : oben;
    if (minder.length && minder.length / haupt.length >= 0.2 && haupt.length >= 4)
      befunde.push({ art: "hauptaktion-position", schwere: "hoch", text: `Die Hauptaktion liegt mal im unteren, mal im oberen Bildschirmteil (${unten.length}× unten, ${oben.length}× oben).`, stellen: minder.slice(0, 5).map((s) => ({ abdruck: s.abdruck, text: s.text })), vorschlag: "Hauptaktion immer an derselben Stelle platzieren, am Handy unten im Daumenbereich." });
  }
  // 3. Uneinheitliche Beschriftung für dieselbe Aufgabe
  const worte = new Map();
  for (const s of alle.filter((x) => x.rolle === "knopf")) for (const gruppe of SYNONYME) { const w = gruppe.find((g) => norm(s.text) === g); if (w) { const k = gruppe[0]; if (!worte.has(k)) worte.set(k, new Map()); const m = worte.get(k); if (!m.has(w)) m.set(w, []); m.get(w).push(s); } }
  for (const [, m] of worte) if (m.size > 1) {
    const sorte = [...m.entries()].sort((a, b) => b[1].length - a[1].length);
    befunde.push({ art: "beschriftung", schwere: "niedrig", text: `Gleiche Aufgabe, verschiedene Wörter: ${sorte.map(([w, l]) => `„${w}“ (${l.length}×)`).join(", ")}.`, stellen: sorte.slice(1).flatMap(([, l]) => l.slice(0, 2)).map((s) => ({ abdruck: s.abdruck, text: s.text })), vorschlag: `Überall „${sorte[0][0]}“ verwenden.` });
  }
  // 4. Zu kleine Zielflächen (nur Hinweis, wenn mehrfach)
  const gesehen = new Set();
  const klein = alle.filter((s) => ["knopf", "link", "eingabe"].includes(s.rolle) && Number.isFinite(s.h) && Number.isFinite(s.b) && (s.h < mindestZiel || s.b < mindestZiel) && s.sichtbar !== false && !gesehen.has(`${s.rolle}|${s.text}|${s.b}x${s.h}`) && gesehen.add(`${s.rolle}|${s.text}|${s.b}x${s.h}`));
  if (klein.length >= 3) befunde.push({ art: "zielgroesse", schwere: "mittel", text: `${klein.length} Bedienelemente sind kleiner als ${mindestZiel}×${mindestZiel} px.`, stellen: klein.slice(0, 5).map((s) => ({ abdruck: s.abdruck, text: s.text })), vorschlag: `Fläche auf mindestens ${mindestZiel} px vergrößern (Polster statt größerer Schrift).` });
  // 5. Bildschirme ohne Rückweg
  const ohneZurueck = bildschirme.filter((b) => b.tiefe > 0 && !b.escape && !(b.steuerelemente || []).some((s) => /zurück|schließen|abbrechen|back|close|×|✕|‹|←/i.test(s.text || "") || s.zurueck));
  if (ohneZurueck.length) befunde.push({ art: "kein-rueckweg", schwere: "hoch", text: `${ohneZurueck.length} Unterbildschirm(e) ohne sichtbaren Weg zurück.`, stellen: ohneZurueck.slice(0, 5).map((b) => ({ abdruck: b.abdruck, text: b.titel || b.url })), vorschlag: "Auf jedem Unterbildschirm oben links einen Zurück-Pfeil und die Systemgeste unterstützen." });
  // 6. Überschriften-Ebenen springen
  for (const b of bildschirme) { const e = (b.ueberschriften || []).map((h) => h.ebene); if (e.some((x, i) => i && x - e[i - 1] > 1)) befunde.push({ art: "ueberschrift-ebenen", schwere: "niedrig", text: `„${b.titel || b.url}“: Überschriften-Ebenen springen (${e.join("→")}).`, stellen: [{ abdruck: b.abdruck, text: b.titel }], vorschlag: "Ebenen lückenlos wählen (h1, h2, h3)." }); }
  const rang = { hoch: 0, mittel: 1, niedrig: 2 };
  return befunde.sort((a, b) => rang[a.schwere] - rang[b.schwere]);
}

/** Aktionen, die der Erkunder nie ausführt (zerstörerisch oder mit Außenwirkung). */
export const GEFAEHRLICH = /\b(lösch|entfern|abmeld|logout|sign out|kauf|bezahl|zahlen|buy|pay|delete|remove|senden|absenden|send|submit|bestell|konto|passwort|zurücksetzen|reset|deinstall|beenden)/i;
export const istGefaehrlich = (text) => GEFAEHRLICH.test(String(text || ""));

/** Läuft im Browser: jede Beschriftung des Bedienelements, auf dem ein Klick landet (auch reine Symbolknöpfe). */
export const BESCHRIFTUNGEN = (el) => {
  const hoch = (e) => e.parentElement || e.getRootNode().host || null, bedienbar = "a,button,input,select,textarea,label,summary,[role],[onclick],[tabindex]";
  let ziel = el; for (let e = el; e; e = hoch(e)) if (e.matches(bedienbar)) { ziel = e; break; }
  const aus = [], von = (e) => {
    const verweis = (e.getAttribute("aria-labelledby") || "").split(/\s+/).filter(Boolean).map((id) => e.getRootNode().getElementById?.(id)?.textContent);
    aus.push(e.getAttribute("aria-label"), e.getAttribute("title"), e.getAttribute("alt"), /^(button|submit|reset)$/.test(e.type) ? e.value : null, e.tagName.toLowerCase() === "title" ? e.textContent : null, ...[...(e.labels || [])].map((l) => l.textContent), ...verweis);
  };
  for (const e of new Set([el, ziel])) { aus.push(e.innerText); von(e); e.querySelectorAll("*").forEach(von); }
  return [...new Set(aus.map((t) => String(t || "").replace(/\s+/g, " ").trim()).filter(Boolean))];
};

/** Markdown-Bericht des Erkunders. */
export function erkunderBericht({ start, bildschirme, schritte, befunde, graph, abgebrochen }) {
  const z = [`# LeifUI Erkunder`, "", `Start: ${start} · ${bildschirme.length} Bildschirme · ${schritte.length} Schritte${abgebrochen ? ` · gestoppt: ${abgebrochen}` : ""}`, ""];
  z.push("## Befunde zur Einheitlichkeit", "");
  if (!befunde.length) z.push("Keine Inkonsistenzen gefunden.");
  for (const b of befunde) z.push(`- **${b.schwere}** (${b.art}): ${b.text}  \n  Vorschlag: ${b.vorschlag}${b.stellen?.length ? `  \n  Stellen: ${b.stellen.map((s) => `„${s.text || "?"}“`).join(", ")}` : ""}`);
  z.push("", "## Bildschirme", "");
  for (const b of bildschirme) z.push(`- ${b.titel || b.url} · Tiefe ${b.tiefe} · ${b.steuerelemente.length} Bedienelemente${graph?.sackgassen?.includes(b.abdruck) ? " · Sackgasse" : ""}${b.bild ? ` · ![](${b.bild})` : ""}`);
  return z.join("\n");
}
