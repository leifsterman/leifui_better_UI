// Reine Logik zur Erkennung von Zentrierung (im Kasten, im Element-Inhalt,
// auf dem Bildschirm) und gleichmäßigen Abständen zwischen Geschwistern.
// Ohne DOM, ohne Netz, direkt über node --test prüfbar.

export const ZENTRIERUNG_TOLERANZ_PX = 3;
export const KLEIN_BOX_TOLERANZ_PX = 2;
export const ABSTAND_TOLERANZ_PX = 3;

const runden = (n) => Math.round(Number(n || 0) * 10) / 10;
const rundenGanz = (n) => Math.round(Number(n || 0));

/**
 * Berechnet die vier Randabstände (links, rechts, oben, unten) eines inneren
 * Rechtecks innerhalb eines äußeren Rechtecks und prüft die Symmetrie.
 */
export function kastenAbstaende(aussen, innen, { toleranz = ZENTRIERUNG_TOLERANZ_PX } = {}) {
  if (!aussen || !innen || !(aussen.width > 0) || !(aussen.height > 0) || !(innen.width > 0) || !(innen.height > 0)) {
    return null;
  }
  const links = runden(innen.left - aussen.left);
  const rechts = runden((aussen.left + aussen.width) - (innen.left + innen.width));
  const oben = runden(innen.top - aussen.top);
  const unten = runden((aussen.top + aussen.height) - (innen.top + innen.height));
  const diffX = runden(Math.abs(links - rechts));
  const diffY = runden(Math.abs(oben - unten));
  const versatzX = runden((links - rechts) / 2);
  const versatzY = runden((oben - unten) / 2);
  return {
    links,
    rechts,
    oben,
    unten,
    diffX,
    diffY,
    versatzX,
    versatzY,
    mittigX: diffX <= toleranz,
    mittigY: diffY <= toleranz,
  };
}

/**
 * Prüft, ob ein Element oder sein Inhalt innerhalb eines Kastens sinnvoll
 * mittig sitzt. Vermeidet Fehlalarme bei absichtlich links- oder rechtsbündigen
 * Texten und Elementen mit seitlichem Zusatz (z. B. Dauer-Badge rechts im Button).
 */
export function kastenZentrierungPruefen(eintrag, opts = {}) {
  if (!eintrag?.aussen || !eintrag?.innen) return null;
  const {
    selektor = "Element",
    elternSelektor = "Kasten",
    aussen,
    innen,
    absichtX = false,
    absichtY = false,
    istKleinBox = false,
    hatRandZusatz = false,
    box = null,
  } = eintrag;

  const tol = opts.toleranz ?? (istKleinBox ? KLEIN_BOX_TOLERANZ_PX : ZENTRIERUNG_TOLERANZ_PX);
  const m = kastenAbstaende(aussen, innen, { toleranz: tol });
  if (!m) return null;

  const minRandX = Math.min(m.links, m.rechts);
  const maxBandX = Math.min(28, aussen.width * 0.16);
  const fastMittigX = !hatRandZusatz && minRandX >= 6 && m.diffX > tol && m.diffX <= maxBandX;
  const pruefeX = !hatRandZusatz && (absichtX || fastMittigX);
  const pruefeY = (absichtY || istKleinBox || aussen.height <= 96) && m.oben >= -1 && m.unten >= -1;

  const schiefX = pruefeX && m.diffX > tol;
  const schiefY = pruefeY && m.diffY > tol;
  if (!schiefX && !schiefY) return null;

  const maxDiff = Math.max(schiefX ? m.diffX : 0, schiefY ? m.diffY : 0);
  const schwere = maxDiff >= 8 ? "mittel" : "niedrig";
  const achse = schiefX && schiefY ? "xy" : schiefX ? "x" : "y";

  const teile = [];
  if (schiefX) teile.push(`horizontal (links ${rundenGanz(m.links)} px, rechts ${rundenGanz(m.rechts)} px, Δ ${rundenGanz(m.diffX)} px)`);
  if (schiefY) teile.push(`vertikal (oben ${rundenGanz(m.oben)} px, unten ${rundenGanz(m.unten)} px, Δ ${rundenGanz(m.diffY)} px)`);

  const tipps = [];
  if (schiefX) tipps.push(`padding-inline oder horizontalen Versatz um ${rundenGanz(Math.abs(m.versatzX))} px ${m.versatzX > 0 ? "nach links" : "nach rechts"} ausgleichen`);
  if (schiefY) tipps.push(`padding-block oder align-items: center nutzen (${rundenGanz(Math.abs(m.versatzY))} px ${m.versatzY > 0 ? "nach oben" : "nach unten"})`);

  return {
    art: "zentrierung",
    schwere,
    achse,
    selektor,
    elternSelektor,
    links: m.links,
    rechts: m.rechts,
    oben: m.oben,
    unten: m.unten,
    diffX: m.diffX,
    diffY: m.diffY,
    versatzX: m.versatzX,
    versatzY: m.versatzY,
    text: `${selektor} in ${elternSelektor}: nicht mittig ${teile.join(" und ")}`,
    vorschlag: tipps.join("; ") + ".",
    box: box || {
      x: rundenGanz(aussen.left),
      y: rundenGanz(aussen.top),
      w: rundenGanz(aussen.width),
      h: rundenGanz(aussen.height),
    },
  };
}

function median(werte) {
  if (!werte.length) return 0;
  const sortiert = [...werte].sort((a, b) => a - b);
  const m = Math.floor(sortiert.length / 2);
  return sortiert.length % 2 ? sortiert[m] : (sortiert[m - 1] + sortiert[m]) / 2;
}

/**
 * Prüft eine horizontale oder vertikale Reihe von >= 3 gleichartigen Kindern
 * auf gleichmäßige Zwischenabstände und optionale Gesamt-Zentrierung im Kasten.
 */
export function gleicheAbstaendePruefen(gruppe, opts = {}) {
  const {
    selektor = "Reihe",
    richtung = "x",
    elternRect = null,
    kinder = [],
    zentriertBeabsichtigt = false,
  } = gruppe || {};
  if (!Array.isArray(kinder) || kinder.length < 3) return [];

  const tol = opts.abstandToleranz ?? ABSTAND_TOLERANZ_PX;
  const zTol = opts.zentrierToleranz ?? ZENTRIERUNG_TOLERANZ_PX;
  const istX = richtung === "x";

  const sortiert = [...kinder]
    .filter((k) => k && k.width > 0 && k.height > 0)
    .sort((a, b) => (istX ? a.left - b.left : a.top - b.top));
  if (sortiert.length < 3) return [];

  const luecken = [];
  for (let i = 1; i < sortiert.length; i++) {
    const vor = sortiert[i - 1];
    const nach = sortiert[i];
    const l = istX ? nach.left - (vor.left + vor.width) : nach.top - (vor.top + vor.height);
    if (l >= -1) luecken.push(runden(Math.max(0, l)));
  }

  const befunde = [];
  if (luecken.length >= 2) {
    const minL = Math.min(...luecken);
    const maxL = Math.max(...luecken);
    const med = median(luecken);
    // Fehlalarm-Schutz: bewusste Trennlücke wie bei Header + Spacer / space-between.
    const grosse = luecken.filter((l) => l > Math.max(48, med * 2.5));
    const bewussterSpacer = grosse.length === 1 && luecken.length >= 3 && (() => {
      const rest = luecken.filter((l) => l !== grosse[0]);
      return Math.max(...rest) - Math.min(...rest) <= tol;
    })();
    const diff = runden(maxL - minL);
    if (!bewussterSpacer && diff >= tol) {
      befunde.push({
        art: "abstand-ungleich",
        schwere: diff >= 8 ? "mittel" : "niedrig",
        selektor,
        richtung,
        luecken,
        diff,
        text: `${selektor}: ungleiche Abstände (${luecken.map(rundenGanz).join(" / ")} px, Δ ${rundenGanz(diff)} px)`,
        vorschlag: `Abstände per gap: ${rundenGanz(med)}px vereinheitlichen statt unterschiedlicher Einzelmargins.`,
        box: elternRect ? {
          x: rundenGanz(elternRect.left),
          y: rundenGanz(elternRect.top),
          w: rundenGanz(elternRect.width),
          h: rundenGanz(elternRect.height),
        } : null,
      });
    }
  }

  if (elternRect && zentriertBeabsichtigt) {
    const erstes = sortiert[0];
    const letztes = sortiert[sortiert.length - 1];
    const gruppenBox = {
      left: erstes.left,
      top: Math.min(...sortiert.map((k) => k.top)),
      width: (letztes.left + letztes.width) - erstes.left,
      height: Math.max(...sortiert.map((k) => k.top + k.height)) - Math.min(...sortiert.map((k) => k.top)),
    };
    const links = runden(gruppenBox.left - elternRect.left);
    const rechts = runden((elternRect.left + elternRect.width) - (gruppenBox.left + gruppenBox.width));
    const diffX = runden(Math.abs(links - rechts));
    if (istX && links >= 6 && rechts >= 6 && diffX > zTol) {
      befunde.push({
        art: "zentrierung",
        schwere: diffX >= 8 ? "mittel" : "niedrig",
        achse: "x",
        selektor,
        elternSelektor: selektor,
        links,
        rechts,
        oben: null,
        unten: null,
        diffX,
        diffY: 0,
        versatzX: runden((links - rechts) / 2),
        versatzY: 0,
        text: `${selektor}: Kindergruppe nicht mittig (links ${rundenGanz(links)} px, rechts ${rundenGanz(rechts)} px, Δ ${rundenGanz(diffX)} px)`,
        vorschlag: `justify-content: center setzen und seitliches Padding gleichmäßig halten.`,
        box: {
          x: rundenGanz(elternRect.left),
          y: rundenGanz(elternRect.top),
          w: rundenGanz(elternRect.width),
          h: rundenGanz(elternRect.height),
        },
      });
    }
  }

  return befunde;
}

/**
 * Aggregiert gemessene Kästen und Geschwister-Reihen in sortierte,
 * deduplizierte Befunde für Testpersonen-Berichte.
 */
export function zentrierungBewerten(messungen, { max = 12 } = {}) {
  if (!messungen || typeof messungen !== "object") return [];
  const roh = [];
  for (const k of messungen.kaesten || []) {
    const b = kastenZentrierungPruefen(k);
    if (b) roh.push(b);
  }
  for (const r of messungen.reihen || []) {
    for (const b of gleicheAbstaendePruefen(r)) roh.push(b);
  }
  const gesehen = new Set();
  const sauber = [];
  for (const b of roh) {
    const key = `${b.art}|${b.selektor}|${b.elternSelektor || ""}|${b.achse || b.richtung || ""}`;
    if (gesehen.has(key)) continue;
    gesehen.add(key);
    sauber.push(b);
  }
  const rang = { hoch: 0, mittel: 1, niedrig: 2 };
  sauber.sort((a, b) => (rang[a.schwere] ?? 2) - (rang[b.schwere] ?? 2)
    || Math.max(b.diffX || 0, b.diffY || 0, b.diff || 0) - Math.max(a.diffX || 0, a.diffY || 0, a.diff || 0));
  return sauber.slice(0, max);
}
