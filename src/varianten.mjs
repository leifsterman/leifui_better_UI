#!/usr/bin/env node
// LeifUI Varianten-Rennen: 10 oder 20 Entwürfe (Bilder oder Adressen) bewerten und einordnen; der Mensch wählt dann.
//   leifui varianten <ordner-mit-png> | --urls a,b,c   [--ziel "…"] [--zielprofil fokus-verspielt] [--kern "Kartenstapel,Maskottchen"] [--anbieter auto] [--schweizer] [--runden 3] [--parallel 2] [--fortsetzen] [--ausgabe ordner]
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { berichtBasis, projektWurzel } from "./orte.mjs";
import { browserStarten } from "./browser-start.mjs";
import { jurorVergleich, rubrikLaden } from "./juror.mjs";
import { anbieterKette, geschmackAusUrteilen, istFatalerJurorFehler, kernListe } from "./juror-regeln.mjs";
import { zielProfilAufloesen } from "./ziele.mjs";
import { rubrikFuerZiel } from "./ziele-regeln.mjs";
import { paarungen, schweizerPaarungen, komponentenAnzahl, rangliste, hinweiseJeVariante, rennenBericht, rennenGalerieHtml } from "./varianten-regeln.mjs";

const paarKey = (a, b) => `${Math.min(a, b)}-${Math.max(a, b)}`;

async function projektGeschmackLaden(wurzel = projektWurzel()) {
  const roh = await readFile(path.join(wurzel, ".leifui", "gold", "urteile.json"), "utf8").catch(() => "[]");
  try { return geschmackAusUrteilen(JSON.parse(roh), 5); } catch { return []; }
}

/** @param {{name:string, bild:string}[]} varianten */
export async function rennen(varianten, {
  ziel = "klar verständlich und einfach zu bedienen",
  zielprofil = null,
  rubrikName = "rubrik",
  kern = [],
  geschmack = null,
  ohneGeschmack = false,
  gegner = 4,
  parallel = 2,
  modell = "sonnet",
  anbieter = process.env.LEIFUI_ANBIETER || "claude",
  schweizer = false,
  runden = 3,
  maxPaare = null,
  sequenziell = false,
  bereits = [],
  beiPaar = null,
  vergleicher = jurorVergleich,
  protokoll = () => {},
} = {}) {
  const profil = zielprofil ? (typeof zielprofil === "string" ? await zielProfilAufloesen(zielprofil) : zielprofil) : null;
  const rubrik = rubrikFuerZiel(await rubrikLaden(rubrikName), profil);
  const zielText = ziel || profil?.beschreibung || "klar verständlich und einfach zu bedienen";
  const kernTeile = kernListe(kern);
  const geschmackTeile = ohneGeschmack ? [] : (geschmack ?? await projektGeschmackLaden());
  const kette = anbieterKette(anbieter);
  const namen = varianten.map((v) => v.name);

  const ergebnisse = [];
  const fertigKeys = new Set();
  for (const r of bereits || []) {
    if (Number.isInteger(r?.a) && Number.isInteger(r?.b) && r.a !== r.b && r.a >= 0 && r.b >= 0 && r.a < namen.length && r.b < namen.length) {
      const k = paarKey(r.a, r.b);
      if (!fertigKeys.has(k)) { fertigKeys.add(k); ergebnisse.push(r); }
    }
  }

  // Automatischer Hinweis, wenn das Profil stark auf Ruhe optimiert, Charakter aber kaum gewichtet und kein --kern schützt.
  const kAuf = (rubrik?.kriterien || []).find((k) => k.id === "aufgeraeumt")?.gewicht ?? 1;
  const kChar = (rubrik?.kriterien || []).find((k) => k.id === "charakter")?.gewicht ?? 1;
  const profilBiasHinweis = !kernTeile.length && kAuf > kChar * 1.4
    ? `Gewähltes Profil gewichtet „aufgeraeumt“ (${kAuf}) deutlich höher als „charakter“ (${kChar}). Für spielerische Kern-Elemente \`--kern "..."\` oder Zielprofil \`fokus-verspielt\` nutzen.`
    : null;

  let anbieterIndex = 0;
  let abgebrochenGrund = null;
  const genutzteAnbieter = new Set();
  let sperre = Promise.resolve();
  let gesamtPaareGeplant = 0;

  const rundeAusfuehren = async (offenePaare) => {
    let naechste = 0;
    await Promise.all(Array.from({ length: Math.max(1, parallel) }, async () => {
      while (!abgebrochenGrund && naechste < offenePaare.length) {
        const [a, b] = offenePaare[naechste++];
        let abgeschlossen = false;
        while (!abgeschlossen && !abgebrochenGrund) {
          const aktuellerAnbieter = kette[anbieterIndex];
          try {
            const r = await vergleicher(varianten[a].bild, varianten[b].bild, {
              ziel: zielText,
              rubrik,
              kern: kernTeile,
              geschmack: geschmackTeile,
              sequenziell,
              modell,
              anbieter: aktuellerAnbieter,
            });
            if (abgebrochenGrund) break;
            const wirklich = r.anbieter || aktuellerAnbieter;
            genutzteAnbieter.add(wirklich);
            const k = paarKey(a, b);
            if (!fertigKeys.has(k)) {
              fertigKeys.add(k);
              ergebnisse.push({ a, b, ...r, anbieter: wirklich });
            }
            protokoll(`${namen[a]} / ${namen[b]} → ${r.urteil} (${wirklich})`);
            abgeschlossen = true;
            if (beiPaar) {
              sperre = sperre.then(() => beiPaar({
                ergebnisse: [...ergebnisse],
                rang: rangliste(namen, ergebnisse),
                hinweise: hinweiseJeVariante(namen, ergebnisse),
                paare: gesamtPaareGeplant || ergebnisse.length,
                gespielt: ergebnisse.length,
                kern: kernTeile,
                genutzteAnbieter: [...genutzteAnbieter],
              }));
              await sperre;
            }
          } catch (e) {
            const kurz = String(e.message || e).split("\n")[0];
            if (istFatalerJurorFehler(e.message)) {
              if (anbieterIndex < kette.length - 1) {
                const vorher = kette[anbieterIndex];
                if (kette[anbieterIndex] === aktuellerAnbieter) anbieterIndex++;
                const nachher = kette[anbieterIndex];
                protokoll(`WECHSEL (${vorher} → ${nachher}): ${kurz}`);
                continue;
              }
              if (!abgebrochenGrund) {
                abgebrochenGrund = kurz;
                protokoll(`ABBRUCH (${namen[a]} / ${namen[b]}): ${kurz}`);
              }
              break;
            }
            protokoll(`FEHLER ${namen[a]} / ${namen[b]}: ${kurz}`);
            abgeschlossen = true;
          }
        }
      }
    }));
  };

  if (schweizer) {
    const rundenAnzahl = Math.max(1, Number(runden) || 3);
    const limit = maxPaare ? Number(maxPaare) : Infinity;
    for (let r = 0; r < rundenAnzahl && !abgebrochenGrund && ergebnisse.length < limit; r++) {
      const rundePaare = schweizerPaarungen(varianten.length, ergebnisse, { bereits: ergebnisse })
        .filter(([a, b]) => !fertigKeys.has(paarKey(a, b)))
        .slice(0, Math.max(0, limit - ergebnisse.length));
      if (!rundePaare.length) break;
      gesamtPaareGeplant += rundePaare.length;
      protokoll(`--- Schweizer-Runde ${r + 1}/${rundenAnzahl} (${rundePaare.length} Paare) ---`);
      await rundeAusfuehren(rundePaare);
    }
    gesamtPaareGeplant = Math.max(gesamtPaareGeplant, ergebnisse.length);
  } else {
    const allePaare = paarungen(varianten.length, { gegner });
    gesamtPaareGeplant = maxPaare ? Math.min(allePaare.length, Number(maxPaare)) : allePaare.length;
    const offenePaare = allePaare
      .slice(0, gesamtPaareGeplant)
      .filter(([a, b]) => !fertigKeys.has(paarKey(a, b)));
    await rundeAusfuehren(offenePaare);
  }

  const rang = rangliste(namen, ergebnisse);
  const hinweise = hinweiseJeVariante(namen, ergebnisse);
  const gespielt = ergebnisse.length;
  const unverbunden = komponentenAnzahl(namen.length, ergebnisse) > 1;
  return {
    ziel: zielText,
    zielprofil: profil?.id || null,
    kern: kernTeile,
    genutzteAnbieter: [...genutzteAnbieter],
    unverbunden,
    profilBiasHinweis,
    paare: gesamtPaareGeplant,
    gespielt,
    abgebrochenGrund,
    ergebnisse,
    rang,
    hinweise,
    bericht: rennenBericht(rang, hinweise, {
      ziel: zielText,
      paare: gesamtPaareGeplant,
      gespielt,
      abgebrochenGrund,
      unverbunden,
      profilBiasHinweis,
      kern: kernTeile,
    }),
  };
}

export async function bilderAlsDataUri(varianten) {
  const karte = new Map();
  for (const v of varianten) {
    if (!v.bild) continue;
    try {
      const mime = /\.jpe?g$/i.test(v.bild) ? "image/jpeg" : "image/png";
      const buf = await readFile(v.bild);
      karte.set(v.name, `data:${mime};base64,${buf.toString("base64")}`);
    } catch {}
  }
  return karte;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, std) => { const i = process.argv.indexOf(`--${n}`); return i > 0 && process.argv[i + 1] !== undefined && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : std; };
  const ausgabe = path.resolve(arg("ausgabe", path.join(berichtBasis(), "varianten")));
  await mkdir(path.join(ausgabe, "bilder"), { recursive: true });
  let varianten = [];
  const wertFlags = new Set(["--ziel", "--zielprofil", "--kern", "--rubrik", "--gegner", "--parallel", "--runden", "--max-paare", "--ausgabe", "--urls", "--modell", "--anbieter"]);
  const ordner = process.argv.slice(2).find((a, i, l) => !a.startsWith("--") && !wertFlags.has(l[i - 1]));
  if (ordner) varianten = (await readdir(ordner)).filter((f) => /\.(png|jpe?g)$/i.test(f)).sort().map((f) => ({ name: f.replace(/\.[^.]+$/, ""), bild: path.join(ordner, f) }));
  else if (arg("urls", null)) {
    const { chromium } = await import("@playwright/test");
    const browser = await browserStarten(chromium);
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true })).newPage();
    for (const [i, u] of arg("urls").split(",").entries()) { const d = path.join(ausgabe, "bilder", `variante-${i + 1}.png`); await page.goto(u.trim(), { waitUntil: "load", timeout: 30000 }).catch(() => {}); await page.waitForTimeout(800); await page.screenshot({ path: d }); varianten.push({ name: u.trim(), bild: d }); }
    await browser.close();
  } else { console.error("Aufruf: leifui varianten <ordner> | --urls a,b,c"); process.exit(2); }
  if (varianten.length < 2) { console.error("Mindestens zwei Varianten nötig."); process.exit(2); }

  const jsonPfad = path.join(ausgabe, "rennen.json");
  let bereits = [];
  if (process.argv.includes("--fortsetzen")) {
    try {
      const alt = JSON.parse(await readFile(jsonPfad, "utf8"));
      const idx = new Map(varianten.map((v, i) => [v.name, i]));
      bereits = (alt?.ergebnisse || [])
        .map((x) => ({ ...x, a: idx.get(x.a), b: idx.get(x.b) }))
        .filter((x) => x.a != null && x.b != null);
      if (bereits.length) console.log(`Setze fort: ${bereits.length} bereits geprüfte Paarungen geladen.`);
    } catch {}
  }

  const alsJson = ({ ziel, paare, gespielt, abgebrochenGrund = null, unverbunden = false, kern = [], genutzteAnbieter = [], rang, ergebnisse, hinweise }) => JSON.stringify({
    ziel,
    paare,
    gespielt,
    abgebrochenGrund,
    unverbunden,
    kern,
    genutzteAnbieter,
    rang,
    ergebnisse: ergebnisse.map(({ a, b, urteil, anbieter, l1, l2 }) => ({ a: varianten[a].name, b: varianten[b].name, urteil, anbieter, l1, l2 })),
    hinweise: Object.fromEntries(hinweise),
  }, null, 2);

  const zielArg = arg("ziel", undefined);
  const e = await rennen(varianten, {
    ziel: zielArg,
    zielprofil: arg("zielprofil", undefined),
    rubrikName: arg("rubrik", "rubrik"),
    kern: arg("kern", ""),
    ohneGeschmack: process.argv.includes("--ohne-geschmack"),
    gegner: Number(arg("gegner", 4)),
    parallel: Number(arg("parallel", 2)),
    modell: arg("modell", "sonnet"),
    anbieter: arg("anbieter", process.env.LEIFUI_ANBIETER || "claude"),
    schweizer: process.argv.includes("--schweizer"),
    runden: Number(arg("runden", 3)),
    maxPaare: arg("max-paare", null),
    sequenziell: process.argv.includes("--sequenziell"),
    bereits,
    beiPaar: (stand) => writeFile(jsonPfad, alsJson({ ziel: zielArg || "klar verständlich und einfach zu bedienen", ...stand })),
    protokoll: (t) => console.log(t),
  });

  await writeFile(path.join(ausgabe, "rennen.md"), e.bericht);
  await writeFile(jsonPfad, alsJson(e));
  const bilderMap = await bilderAlsDataUri(varianten);
  const galeriePfad = path.join(ausgabe, "galerie.html");
  await writeFile(galeriePfad, rennenGalerieHtml(e.rang, e.hinweise, bilderMap, { ziel: e.ziel, paare: e.paare, gespielt: e.gespielt, abgebrochenGrund: e.abgebrochenGrund, kern: e.kern }));
  console.log(`\n${e.rang.slice(0, 5).map((r) => `${r.platz}. ${r.name} (${r.spiele ? `${(r.quote * 100).toFixed(0)} %` : "ungeprüft"})`).join("\n")}\nBericht: ${path.join(ausgabe, "rennen.md")}\nGalerie: ${galeriePfad}`);
}
