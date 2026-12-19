// LeifUI Grenzen – reine Logik: welche Seiten eine Website hat und ab wann ein Lauf scheitert.
// Idee nach Unlighthouse (eine Vorlage statt hundert gleicher Seiten) und Lighthouse CI (Budgets); eigener Code.
import { seitenName } from "./ausrichtung-lernen.mjs";

const DATEI = /\.(pdf|zip|png|jpe?g|gif|svg|webp|avif|ico|mp[34]|webm|css|m?js|json|xml|txt|csv|docx?|xlsx?|apk|exe|dmg|woff2?)$/i;
const NICHT = /log-?out|sign-?out|abmelden|l(oe|ö)schen|delete|remove|unsubscribe|abbestellen/i;

/** Adresse ohne Anker und Werbezusätze; null, wenn sie nicht zur Website gehört oder etwas auslösen könnte. */
export function seiteNormalisieren(href, basis) {
  let u; try { u = new URL(href, basis); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || u.origin !== new URL(basis).origin) return null;
  let pfad; try { pfad = decodeURIComponent(u.pathname + u.search); } catch { pfad = u.pathname + u.search; }
  if (DATEI.test(u.pathname) || NICHT.test(pfad)) return null;
  u.hash = "";
  for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid|ref$)/i.test(k)) u.searchParams.delete(k);
  return u.href;
}

/**
 * Auswahl aus allen gefundenen Seiten: je Vorlage nur wenige. /artikel/1 und /artikel/2 sind dieselbe Vorlage (:n),
 * viele Geschwister in einem Ordner (/blog/…) vermutlich auch.
 */
export function seitenWaehlen(urls, { hoechstens = 12, jeVorlage = 1, jeOrdner = 3 } = {}) {
  const gewaehlt = [], ausgelassen = [], vorlage = new Map(), ordner = new Map(), gesehen = new Set();
  for (const url of urls) {
    if (gesehen.has(url)) continue;
    gesehen.add(url);
    const name = seitenName(url), teile = name.split("/").filter(Boolean), o = teile.length > 1 ? teile.slice(0, -1).join("/") : null;
    const grund = (vorlage.get(name) || 0) >= jeVorlage ? "gleiche Vorlage" : o && (ordner.get(o) || 0) >= jeOrdner ? "gleicher Ordner" : gewaehlt.length >= hoechstens ? "über der Höchstzahl" : null;
    if (grund) { ausgelassen.push({ url, grund }); continue; }
    vorlage.set(name, (vorlage.get(name) || 0) + 1); if (o) ordner.set(o, (ordner.get(o) || 0) + 1);
    gewaehlt.push(url);
  }
  return { gewaehlt, ausgelassen };
}

const ZAHLEN = ["hoch", "mittel", "niedrig", "punkte", "ladezeitMs"];
/** Grenzen aus leifui.json prüfen; wirft bei Tippfehlern, damit eine falsch geschriebene Grenze nicht still nichts tut. */
export function grenzenNormalisieren(roh) {
  if (!roh || typeof roh !== "object" || Array.isArray(roh)) throw new Error("grenzen muss ein Objekt sein, z. B. { \"hoch\": 0, \"punkte\": 70 }.");
  for (const [k, v] of Object.entries(roh)) {
    if (k === "arten") { for (const [a, n] of Object.entries(v || {})) if (!(Number.isFinite(n) && n >= 0)) throw new Error(`grenzen.arten.${a} muss eine Zahl ≥ 0 sein.`); }
    else if (!ZAHLEN.includes(k)) throw new Error(`Unbekannte Grenze „${k}“. Möglich: ${ZAHLEN.join(", ")}, arten.`);
    else if (!(Number.isFinite(v) && v >= 0)) throw new Error(`grenzen.${k} muss eine Zahl ≥ 0 sein.`);
  }
  return roh;
}

/** Verstöße je Lauf (Seite × Gerät × Person). punkte ist eine Untergrenze, alles andere eine Obergrenze. */
export function grenzenPruefen(laeufe, grenzen) {
  const aus = [];
  for (const l of laeufe) {
    const b = l.ergebnis?.befunde || [], melde = (grenze, ist, soll) => aus.push({ url: l.url, geraet: l.geraet, persona: l.persona, grenze, ist, soll });
    for (const s of ["hoch", "mittel", "niedrig"]) { const n = b.filter((x) => x.schwere === s).length; if (grenzen[s] != null && n > grenzen[s]) melde(`Befunde „${s}“`, n, `höchstens ${grenzen[s]}`); }
    if (grenzen.punkte != null && l.ergebnis?.punkte < grenzen.punkte) melde("Punkte", l.ergebnis.punkte, `mindestens ${grenzen.punkte}`);
    if (grenzen.ladezeitMs != null && l.ladezeitMs > grenzen.ladezeitMs) melde("Ladezeit", `${l.ladezeitMs} ms`, `höchstens ${grenzen.ladezeitMs} ms`);
    for (const [art, n] of Object.entries(grenzen.arten || {})) { const ist = b.filter((x) => x.art === art).length; if (ist > n) melde(`Befund „${art}“`, ist, `höchstens ${n}`); }
  }
  return aus;
}
