// LeifUI Kontrast – reine Logik: Kontrast als Regler für Wichtigkeit, nicht nur als Farbunterschied.
// Je Element wird gemessen, WODURCH es auffällt (Helligkeit, Farbe, Größe, Schrift, Freiraum, Drehung, Detail, Bewegung).
// Daraus folgt der Rat: hervorheben, Gegenkontrast setzen oder die Konkurrenz glätten. Lesbarkeit (WCAG/APCA) prüft `pruefen`.
// Idee nach einem Video von NAKA über Kontrast in Kunst und Design, siehe QUELLEN.md. Gewichte und Schwellen sind
// eigene Modellannahmen (◐), keine Studienwerte.

export const ACHSEN = {
  helligkeit: { name: "Helligkeit", gewicht: 0.5, mehr: "deutlich dunkler oder heller als die Umgebung machen", glatt: "Helligkeit der Umgebung annähern" },
  farbe: { name: "Farbe", gewicht: 0.5, mehr: "die Akzentfarbe nur hier einsetzen", glatt: "entsättigen oder neutrale Farbe nehmen" },
  groesse: { name: "Größe", gewicht: 0.4, mehr: "größer machen", glatt: "verkleinern" },
  schrift: { name: "Schrift", gewicht: 0.3, mehr: "Schrift größer oder kräftiger setzen", glatt: "normale Schriftstärke und -größe nehmen" },
  freiraum: { name: "Freiraum", gewicht: 0.2, mehr: "mehr leere Fläche darum lassen", glatt: "näher an die Nachbargruppe rücken" },
  drehung: { name: "Drehung", gewicht: 0.3, mehr: "", glatt: "gerade ausrichten" },
  detail: { name: "Detail", gewicht: 0.2, mehr: "", glatt: "Schatten, Verlauf oder Rahmen weglassen" },
  bewegung: { name: "Bewegung", gewicht: 0.6, mehr: "", glatt: "Dauerbewegung anhalten" },
};
/** Darunter ist meist ein Startlogo oder eine leere Seite zu sehen. */
export const WENIG = 3;
const STARK = 0.6, AEHNLICH = 0.9, RAT_ACHSEN = ["farbe", "helligkeit", "groesse", "schrift", "freiraum"];
const grenze = (x) => Math.max(0, Math.min(1, Number.isFinite(x) ? x : 0));
const median = (xs) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return !s.length ? 0 : s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** sRGB (0–255) → OKLab, darin entspricht Abstand ungefähr dem gesehenen Unterschied. */
export function oklab([r, g, b]) {
  const [R, G, B] = [r, g, b].map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return { L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, b: 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s };
}

/** Auffälligkeit jedes Elements: je Achse 0–1 gegen Umgebung oder Median des Bildschirms, zusammen 0–100. */
export function gewichten(elemente) {
  const flaeche = median(elemente.map((e) => e.box.w * e.box.h)) || 1, schrift = median(elemente.filter((e) => e.schrift).map((e) => e.schrift)) || 16, luft = median(elemente.map((e) => e.freiraum || 0));
  return elemente.map((e) => {
    // Dünne Schrift trägt weniger Farbe als eine gefüllte Fläche; Bilder haben keinen Stilwert, daher ein mittlerer Ansatz.
    const v = oklab(e.farbe), u = oklab(e.umgebung), anteil = e.gefuellt ? 1 : 0.45;
    const achsen = {
      helligkeit: e.bild ? 0.4 : grenze(Math.abs(v.L - u.L) / 0.7) * anteil,
      farbe: e.bild ? 0.4 : grenze(Math.hypot(v.a - u.a, v.b - u.b) / 0.2) * anteil,
      groesse: grenze(Math.log2(Math.max(1, e.box.w * e.box.h) / flaeche) / 4),
      schrift: e.schrift ? grenze(Math.log2(e.schrift / schrift) + ((e.staerke || 400) - 400) / 900) : 0,
      freiraum: grenze(((e.freiraum || 0) - luft) / 64),
      drehung: grenze((Math.abs(e.drehung || 0) - 2) / 13),
      detail: grenze((e.details || 0) / 4),
      bewegung: e.bewegt ? 1 : 0,
    };
    const rest = Object.entries(achsen).reduce((p, [k, x]) => p * (1 - ACHSEN[k].gewicht * x), 1);
    return { ...e, achsen, wucht: Math.round(100 * (1 - rest) * (e.deckkraft ?? 1)) };
  }).sort((a, b) => b.wucht - a.wucht);
}

const staerkste = (e) => Object.entries(e.achsen).sort((a, b) => b[1] * ACHSEN[b[0]].gewicht - a[1] * ACHSEN[a[0]].gewicht)[0][0];
const name = (e) => (e.text ? `„${e.text}“` : e.selektor);

/** Wohin das Element zeigen sollte, um sich von seiner Umgebung abzusetzen (Gegenkontrast). */
export function gegenkontrast(e) {
  const u = oklab(e.umgebung), bunt = Math.hypot(u.a, u.b);
  const hell = u.L > 0.6 ? "dunkler" : "heller";
  if (bunt < 0.04) return `Umgebung ist neutral und ${u.L > 0.6 ? "hell" : "dunkel"}: ${hell} und farbig wirkt am stärksten`;
  return `Umgebung ist ${u.b > Math.abs(u.a) || u.a > Math.abs(u.b) ? "warm" : "kühl"} und farbig: ${hell} und ${u.b > Math.abs(u.a) || u.a > Math.abs(u.b) ? "kühler" : "wärmer"} oder neutral setzen`;
}

/** @param {{elemente: object[], haupt?: string|null}} messung haupt = Selektor aus --haupt, sonst wird vermutet. */
export function kontrastPruefen({ elemente = [], haupt = null }) {
  const liste = gewichten(elemente), befunde = [];
  const bedienbar = liste.filter((e) => e.interaktiv);
  const ziel = haupt ? liste.find((e) => e.haupt) || null : bedienbar.find((e) => e.gefuellt && !e.navigation && !e.feld) || null;
  const neu = (schwere, art, text, vorschlag, treffer) => befunde.push({ schwere, art, sicherheit: "wahrscheinlich", text, vorschlag, selektoren: treffer.map((e) => e.selektor).slice(0, 8) });

  if (liste.length < WENIG) neu("mittel", "kontrast-wenig-sichtbar", `Nur ${liste.length} Elemente sichtbar: vermutlich Startbild, Einblendung oder leere Seite. Das Ergebnis sagt nichts über die eigentliche Ansicht.`, "Seite direkt öffnen oder in leifui.json „sitzung.warten“ auf ein Element der fertigen Ansicht setzen.", []);
  else if (!ziel) {
    if (bedienbar.length >= 3) neu("mittel", "kontrast-flach", "Keine Aktion hebt sich als gefüllte Fläche ab; alles wirkt gleich wichtig.", "Eine Hauptaktion bestimmen und nur sie hervorheben (genauer mit --haupt <selektor>). Ausnahme: Bei Einwilligungen sollen Zustimmen und Ablehnen gleich stark sein.", []);
  } else {
    const rivalen = liste.filter((e) => e !== ziel && !e.ueberschrift && !e.verwandt && (e.interaktiv || e.bild || e.gefuellt || e.bewegt) && e.wucht >= ziel.wucht * AEHNLICH);
    if (rivalen.length) {
      // Kontrast ist relativ: Ist das Ziel schon stark, hilft nur noch, die Konkurrenz leiser zu machen.
      const amAnschlag = ziel.achsen.helligkeit >= STARK && ziel.achsen.farbe >= STARK;
      const frei = RAT_ACHSEN.filter((k) => ziel.achsen[k] < STARK).slice(0, 2).map((k) => ACHSEN[k].mehr);
      const glaetten = rivalen.slice(0, 3).map((e) => `${name(e)}: ${ACHSEN[staerkste(e)].glatt}`).join("; ");
      neu(rivalen.length >= 3 ? "mittel" : "niedrig", "kontrast-konkurrenz", `${rivalen.length} ${rivalen.length === 1 ? "Element konkurriert" : "Elemente konkurrieren"} mit ${name(ziel)} (Wucht ${ziel.wucht}), z. B. ${rivalen.slice(0, 3).map((e) => `${name(e)} (${e.wucht}, ${ACHSEN[staerkste(e)].name})`).join(", ")}.`,
        `Glätten: ${glaetten}.${amAnschlag || !frei.length ? " Die Hauptaktion selbst ist schon stark, mehr davon bringt nichts." : ` Oder hervorheben: ${frei.join(", ")}. ${gegenkontrast(ziel)}.`}`, [ziel, ...rivalen]);
    }
    const stark = Object.keys(ACHSEN).filter((k) => ziel.achsen[k] >= STARK);
    if (stark.length >= 5) neu("niedrig", "kontrast-zu-viele-arten", `${name(ziel)} nutzt ${stark.length} Kontrastarten zugleich (${stark.map((k) => ACHSEN[k].name).join(", ")}).`, "Zwei oder drei gezielte Unterschiede reichen meist; den Rest weglassen.", [ziel]);
  }

  // Schmuck an kleinen Teilen: aus der Nähe Detail, aus der Entfernung Rauschen.
  const rauschen = liste.filter((e) => !e.bild && e !== ziel && Math.min(e.box.w, e.box.h) <= 24 && ((e.details || 0) >= 3 || (e.bewegt && (e.details || 0) >= 1)));
  if (rauschen.length) neu("niedrig", "kontrast-rauschen", `${rauschen.length} kleine ${rauschen.length === 1 ? "Element trägt" : "Elemente tragen"} viel Schmuck, z. B. ${name(rauschen[0])}.`, "Kleine Teile schlicht halten; Schatten, Verlauf, Rahmen oder Bewegung nur an dem, was auffallen soll.", rauschen);

  // Fast gleich wirkt wie ein Versehen: Ein gewollter Unterschied muss als solcher erkennbar sein.
  const stufen = new Map();
  for (const e of liste) if (e.schrift) stufen.set(e.schrift, [...(stufen.get(e.schrift) || []), e]);
  const groessen = [...stufen.keys()].sort((a, b) => a - b), knapp = [];
  for (let i = 1; i < groessen.length; i++) if (groessen[i] / groessen[i - 1] < 1.08) knapp.push([groessen[i - 1], groessen[i]]);
  const schief = liste.filter((e) => Math.abs(e.drehung || 0) >= 0.3 && Math.abs(e.drehung) < 2);
  if (knapp.length || schief.length) {
    const teile = [...knapp.slice(0, 3).map(([a, b]) => `Schrift ${a} und ${b} px`), ...(schief.length ? [`${schief.length}× um weniger als 2° gedreht`] : [])];
    neu("niedrig", "kontrast-unentschlossen", `Fast gleich, aber nicht gleich: ${teile.join(", ")}. Das wirkt wie ein Versehen.`, "Entweder angleichen oder den Unterschied so deutlich machen, dass er gewollt aussieht.", [...knapp.flatMap(([a, b]) => [stufen.get(a)[0], stufen.get(b)[0]]), ...schief]);
  }
  return { haupt: ziel ? { selektor: ziel.selektor, text: ziel.text, wucht: ziel.wucht, vermutet: !haupt } : null, rangliste: liste.slice(0, 12), befunde };
}

const md = (s) => String(s ?? "").replace(/\s+/g, " ").replace(/[\\`*_[\]<>|#]/g, "\\$&").trim();
export function kontrastMd(e, { url = "", geraet = "" } = {}) {
  const z = ["# LeifUI Kontrast: Was zieht den Blick?", "", `${md(url)} · ${md(geraet)}`, "", "Wucht 0–100 ist ein Modellwert (◐): Er zeigt, wodurch ein Element auffällt, nicht wohin Menschen nachweislich schauen.", ""];
  z.push(e.haupt ? `Hauptaktion${e.haupt.vermutet ? " (vermutet, sonst --haupt <selektor>)" : ""}: **${md(e.haupt.text || e.haupt.selektor)}**, Wucht ${e.haupt.wucht}` : "Keine Hauptaktion erkannt.", "", "## Befunde", "");
  if (!e.befunde.length) z.push("Keine.");
  for (const b of e.befunde) z.push(`- **${md(b.text)}** (${b.schwere})`, `  - ${md(b.vorschlag)}`);
  z.push("", "## Rangliste", "", "| # | Element | Wucht | Fällt auf durch |", "|---|---|---|---|");
  e.rangliste.forEach((x, i) => z.push(`| ${i + 1} | ${md(x.text || x.selektor)} | ${x.wucht} | ${Object.entries(x.achsen).filter(([, v]) => v >= 0.3).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${ACHSEN[k].name} ${Math.round(v * 100)}`).join(", ") || "–"} |`));
  return `${z.join("\n")}\n`;
}
