// leifui gedaechtnis – der Testagent geht Startansicht und Navigation durch, merkt sich jeden Knopf und sagt, was
// jemandem, der die App kennt, Zeit kostet.   leifui gedaechtnis --url <adresse> | --sitzung  [--nur-lesen] [--json]
// leifui optimieren – Kreislauf: Ausgangsstand merken, eine kleine Änderung machen, --pruefen nimmt sie an oder nicht.
//   leifui optimieren --url … | --sitzung  [--pruefen] [--umbau] [--test "npm test"] [--neu]
// Keine KI, keine Kosten. Es werden nur Navigationsknöpfe angetippt; geändert wird an deinem Code nichts.
import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { browserSitzung, sitzungsProfil } from "./browser-sitzung.mjs";
import { auftrag, beschriftungsPaare, eingriffPruefen, erinnerungPruefen, fundSchluessel, merken, runde, uneinheitlich, verstaendlichkeit } from "./gedaechtnis-regeln.mjs";
import { projektWurzel } from "./orte.mjs";
import { seiteMessen } from "./testpersonen-browser.mjs";
import { beschriftungenUrteilen } from "./urteil-lokal.mjs";

const NAVIGATION = "nav button, nav a[href], [role=tablist] [role=tab], [role=navigation] button, [role=navigation] a[href]";

/** Läuft im Browser: alles sichtbare Bedienbare mit Beschriftung und Platz. */
function lesen(ansicht) {
  const rolle = (e) => (e.matches("input[type=checkbox],input[type=radio],[role=checkbox],[role=switch],[aria-pressed]") ? "haken" : e.matches("input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]),textarea,select") ? "feld" : e.matches("a[href]") ? "link" : "knopf");
  const sauber = (t) => (t || "").replace(/\s+/g, " ").trim().slice(0, 60);
  return [...document.querySelectorAll("button,a[href],input:not([type=hidden]),select,textarea,[role=button],[role=tab],[role=checkbox],[role=switch],[role=menuitem]")]
    .filter((e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return e.checkVisibility() && r.width > 1 && r.height > 1 && s.visibility !== "hidden" && Number(s.opacity) > 0 && r.right > 0 && r.left < innerWidth; })
    .map((e) => {
      const r = e.getBoundingClientRect(), text = sauber(e.innerText || (e.type === "submit" || e.type === "button" ? e.value : ""));
      const label = sauber(e.getAttribute("aria-label") || text || e.labels?.[0]?.innerText || e.placeholder || e.title);
      return { ansicht, imDialog: Boolean(e.closest("[role=dialog]")), rolle: rolle(e), name: label, text: rolle(e) === "feld" ? label : text, x: r.left + r.width / 2 + scrollX, y: r.top + r.height / 2 + scrollY, b: r.width, h: r.height, selektor: e.id ? `#${e.id}` : e.tagName.toLowerCase(),
        abgeschnitten: [e, ...e.querySelectorAll("*")].some((t) => t.clientWidth > 4 && t.scrollWidth > t.clientWidth + 1 && getComputedStyle(t).overflowX !== "visible"),
        verdeckt: (() => { const x = r.left + r.width / 2, y = r.top + r.height / 2; if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false; const o = document.elementFromPoint(x, y); return Boolean(o) && !e.contains(o) && !o.contains(e) && o.closest("label")?.control !== e; })() };
    });
}

const MENUE = 'button[aria-label*="Menü" i]:not([aria-label*="schlie" i]), button[aria-label*="menu" i]:not([aria-label*="close" i]), [aria-haspopup="menu"]';
const stelle = (e) => `${e.name}|${Math.round(e.x)}|${Math.round(e.y)}`;

/** Startansicht, das Menü und jede Ansicht hinter der Navigation (höchstens 8), so wie ein Mensch hinkommt. */
export async function erfassen(page, zustand = {}) {
  zustand.ansichten = {};
  const fehler = [];
  page.on("pageerror", (e) => fehler.push(e.message.split("\n")[0].slice(0, 120)));
  /** Lesen einer Ansicht und festhalten, was sich daran verschlechtern kann. */
  const ansehen = async (ansicht) => {
    const m = await page.evaluate(seiteMessen).catch(() => null);
    zustand.ansichten[ansicht] = { schwacheKontraste: (m?.kontraste || []).filter((k) => k.verhaeltnis < (k.gross ? 3 : 4.5)).length, querBreit: await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1) };
    zustand.fehler = fehler.length;
    zustand.fehlerText = fehler.slice(-3).join("; ");
    return page.evaluate(lesen, ansicht);
  };
  // Startbilder liegen über der App: warten, bis die Mitte wieder frei ist (höchstens 8 s).
  await page.waitForFunction(() => !document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest('[aria-hidden="true"]'), null, { timeout: 8000 }).catch(() => {});
  // Ein Dialog beim Start (Einwilligung, Hinweis): wie ein vorsichtiger Mensch ablehnen oder schließen, nie zustimmen.
  const dialog = page.locator('[role=dialog][aria-modal="true"]').filter({ visible: true }).first();
  await dialog.waitFor({ timeout: 1500 }).catch(() => {});
  let hinweis = [];
  if (await dialog.isVisible()) {
    hinweis = (await ansehen("startdialog")).filter((e) => e.imDialog);
    const nein = dialog.getByRole("button", { name: /ablehn|nein|nicht|später|schlie|ohne|nur notwendig|close|decline|reject/i }).first();
    if (await nein.count()) await nein.click({ timeout: 2000 }).catch(() => {});
    else await page.keyboard.press("Escape");
    await page.waitForTimeout(600);
  }
  const alle = [...hinweis, ...(await ansehen("start"))], start = new Set(alle.map(stelle));
  const menue = () => page.locator(MENUE).filter({ visible: true }).first().click({ timeout: 2000 }).then(async () => (await page.waitForTimeout(500), true), () => false);
  // Vieles liegt hinter einem Menüknopf: einmal öffnen, nur das neu Sichtbare merken.
  if (await menue()) {
    alle.push(...(await ansehen("menü")).filter((e) => !start.has(stelle(e))));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  }
  const ziele = await page.evaluate((s) => [...document.querySelectorAll(s)].map((e, i) => ({ i, name: (e.getAttribute("aria-label") || e.textContent || "").replace(/\s+/g, " ").trim().slice(0, 30) })).filter((x) => x.name && !/(abmeld|logout|lösch|kauf|schlie)/i.test(x.name)).slice(0, 8), NAVIGATION);
  const gesehen = new Set([JSON.stringify([...start])]);
  for (const z of ziele) {
    const tippen = () => page.locator(NAVIGATION).nth(z.i).click({ timeout: 1500 }).then(() => true, () => false);
    if (!(await tippen()) && !((await menue()) && (await tippen()))) continue;
    await page.waitForTimeout(500);
    const teile = await ansehen(z.name.toLowerCase().replace(/\|/g, "/")), kennung = JSON.stringify(teile.map(stelle));
    if (!gesehen.has(kennung)) { gesehen.add(kennung); alle.push(...teile); }
  }
  return alle;
}

async function messen({ url, sitzung }, wurzel) {
  const profil = sitzung ? await sitzungsProfil(wurzel) : null;
  if (sitzung && !profil) throw new Error("Kein „sitzung“ in leifui.json.");
  const adresse = profil?.url || url;
  if (!adresse || !/^(https?|file):\/\//i.test(adresse)) throw new Error("Aufruf: --url <http(s)://… | file://…> oder --sitzung.");
  const { page, schliessen } = await browserSitzung({ ...(profil || {}), url: adresse, geraet: "handy", auth: profil?.auth }, wurzel);
  try {
    const zustand = {}, elemente = await erfassen(page, zustand);
    if (!elemente.length) throw new Error("Auf der Seite ist nichts Bedienbares zu sehen.");
    return { elemente, zustand, groesse: page.viewportSize() };
  } finally { await Promise.race([schliessen(), new Promise((r) => setTimeout(r, 4000))]); }
}

const json = async (datei, sonst) => readFile(datei, "utf8").then(JSON.parse).catch(() => sonst);
async function schreiben(datei, inhalt) { await mkdir(path.dirname(datei), { recursive: true }); await writeFile(datei, JSON.stringify(inhalt, null, 1)); }
const sek = (n) => `${n.toFixed(1).replace(".", ",")} s`;
const vorschlaege = (elemente, n = 5) => verstaendlichkeit(elemente).funde.slice(0, n).map((f) => `- ${f.ansicht}: „${f.name}“ – ${f.problem}. ${f.vorschlag}`);

export async function gedaechtnisLauf(wurzel, o, { holen = messen } = {}) {
  const datei = path.join(wurzel, ".leifui", "gedaechtnis.json"), alt = await json(datei, {});
  const { elemente, groesse } = await holen(o, wurzel);
  const e = erinnerungPruefen(elemente, alt, { breite: groesse?.width, hoehe: groesse?.height }), wirr = uneinheitlich(elemente), v = verstaendlichkeit(elemente);
  if (!o.nurLesen) await schreiben(datei, merken(alt, elemente));
  const moved = e.teile.filter((t) => t.lage === "verschoben");
  const zeilen = [`${elemente.length} Bedienelemente in ${new Set(elemente.map((x) => x.ansicht)).size} Ansichten. Verständlichkeit: ${v.punkte} Punkte (weniger ist besser).`];
  if (!Object.keys(alt).length) zeilen.push("Erster Durchlauf: Plätze gemerkt.");
  if (moved.length) zeilen.push(`Umgelernt werden muss (${sek(e.mehrSekunden)} zusätzlich, Modell):`, ...moved.slice(0, 8).map((t) => `- ${t.ansicht}: „${t.name}“ wanderte von ${Math.round(t.von.x)}/${Math.round(t.von.y)} nach ${Math.round(t.x)}/${Math.round(t.y)} (+${sek(t.mehr)})`));
  if (e.verschwunden.length) zeilen.push(`Gemerkt, aber nicht mehr da: ${e.verschwunden.slice(0, 6).map((k) => k.split("|").slice(0, 3).join(" "))}`);
  if (wirr.length) zeilen.push("Gleicher Knopf, verschiedene Plätze:", ...wirr.slice(0, 5).map((w) => `- „${w.name}“: ${w.plaetze.join(", ")}`));
  if (v.funde.length) zeilen.push("Schwer verständlich:", ...vorschlaege(elemente));
  return { text: zeilen.join("\n"), befunde: Boolean(moved.length || e.verschwunden.length || wirr.length || v.punkte), punkte: v.punkte, erinnerung: e };
}

const git = (wurzel, args) => new Promise((ok) => execFile("git", args, { cwd: wurzel, windowsHide: true }, (e, aus) => ok(e ? "" : aus.trim())));
const istStand = (s) => /^[0-9a-f]{40}([0-9a-f]{24})?$/i.test(String(s));
const gitStreng = (wurzel, args) => new Promise((ok, nein) => execFile("git", ["--literal-pathspecs", ...args], { cwd: wurzel, windowsHide: true, maxBuffer: 64 * 1024 * 1024 }, (e, aus) => (e ? nein(e) : ok(aus))));
const liste = (aus) => aus.split("\0").filter(Boolean);
/** Fingerabdruck jeder unverfolgten Datei: Zeitstempel ließen sich fälschen, der Inhalt nicht. */
async function unverfolgte(wurzel) {
  const aus = {};
  for (const f of liste(await gitStreng(wurzel, ["ls-files", "--others", "--exclude-standard", "-z"]))) if (!f.startsWith(".leifui/")) aus[f] = createHash("sha256").update(await readFile(path.join(wurzel, f))).digest("hex");
  return aus;
}

/** Was sich seit dem Ausgangsstand wirklich geändert hat, von git selbst, samt neuer Dateien. Wirft, wenn git das nicht sagen kann. */
async function aenderungen(wurzel, z) {
  const dateien = liste(await gitStreng(wurzel, ["diff", "--no-renames", "--name-only", "--relative", "-z", "--end-of-options", z.stand, "--"]));
  let zeilen = (await gitStreng(wurzel, ["diff", "--no-renames", "--numstat", "--relative", "--end-of-options", z.stand, "--"])).split("\n").reduce((s, l) => s + (Number(l.split("\t")[0]) || 0) + (Number(l.split("\t")[1]) || 0), 0);
  const davor = z.unverfolgt || {}, jetzt = await unverfolgte(wurzel);
  for (const f of new Set([...Object.keys(davor), ...Object.keys(jetzt)])) {
    if (davor[f] === jetzt[f] || dateien.includes(f)) continue;
    dateien.push(f);
    if (jetzt[f]) zeilen += (await readFile(path.join(wurzel, f), "utf8")).split("\n").length;
  }
  return { dateien, zeilen };
}

/** Nur genannte Dateien zurücksetzen, die git wirklich als geändert führt. Vorher wird der jetzige Stand gesichert. */
async function zuruecknehmen(wurzel, stand, genannt, geaendert) {
  if (!genannt?.length || !istStand(stand)) return "";
  const namen = genannt.map((d) => path.relative(wurzel, path.resolve(wurzel, d)).replace(/\\/g, "/"));
  const dateien = namen.filter((d) => geaendert.includes(d));
  if (!dateien.length) return `Nichts zurückgenommen: ${genannt.join(", ")} ist nicht unter den geänderten Dateien.`;
  try {
    const sicherung = (await gitStreng(wurzel, ["stash", "create"])).trim();
    await gitStreng(wurzel, ["restore", `--source=${stand}`, "--worktree", "--", ...dateien]);
    return `Zurückgenommen: ${dateien.join(", ")}.${sicherung ? ` Sicherung davor: git stash apply ${sicherung}` : ""}`;
  } catch { return `Zurücknehmen ging nicht (${dateien.join(", ")}): von Hand prüfen.`; }
}

/** Der Test des Projekts, nur wenn der Mensch ihn im Aufruf nennt. */
const testLaufen = (befehl, wurzel) => new Promise((ok) => { const p = spawn(befehl, { cwd: wurzel, shell: true, stdio: "ignore", windowsHide: true, timeout: 900000 }); p.on("close", (c) => ok(c === 0)); p.on("error", () => ok(false)); });

/** Der Auftrag für die nächste Runde, mit den festen Regeln des Projekts. */
async function ticket(wurzel, elemente) {
  const versuche = await json(path.join(wurzel, ".leifui", "fehlversuche.json"), []), f = auftrag(verstaendlichkeit(elemente).funde, versuche);
  const regeln = await readFile(path.join(wurzel, "leifui.verfassung.md"), "utf8").then((t) => t.trim().slice(0, 1500), () => "");
  if (!f) return { ziel: null, zeilen: ["Kein offener Auftrag (alles behoben oder zweimal gescheitert): Hier aufhören."] };
  const frueher = versuche.filter((x) => x.ziel === fundSchluessel(f)).map((x) => `Schon gescheitert: ${x.grund}`);
  return { ziel: fundSchluessel(f), zeilen: [`AUFTRAG (nur dieses eine): ${f.ansicht}: „${f.name}“ – ${f.problem}. ${f.vorschlag}`, ...frueher, ...(regeln ? ["Feste Regeln:", regeln] : [])] };
}

export async function optimierenLauf(wurzel, o, { holen = messen, urteilen = beschriftungenUrteilen } = {}) {
  const datei = path.join(wurzel, ".leifui", "optimieren.json"), z = o.neu ? null : await json(datei, null);
  const stand = async () => (await git(wurzel, ["stash", "create"])) || (await git(wurzel, ["rev-parse", "HEAD"]));
  if (!o.pruefen || !z) {
    const { elemente, zustand } = await holen(o, wurzel);
    const t = await ticket(wurzel, elemente);
    await schreiben(datei, { basis: elemente, zustand, ziel: t.ziel, stand: await stand(), unverfolgt: await unverfolgte(wurzel).catch(() => ({})), runden: 0, abgelehnt: 0 });
    return { angenommen: null, text: [`Ausgangsstand gemerkt: ${verstaendlichkeit(elemente).punkte} Punkte.`, ...t.zeilen].join("\n") };
  }
  if (z.abgelehnt >= 2) return { angenommen: false, text: "Zweimal nacheinander abgelehnt: Hier aufhören und den Menschen fragen (--neu beginnt neu)." };
  // Zuerst die Dateien, dann messen: Messen führt den Server des Projekts aus.
  let geaendert = [], eingriff = [];
  if (istStand(z.stand)) {
    try { const a = await aenderungen(wurzel, z); geaendert = a.dateien; eingriff = eingriffPruefen([...new Set([...a.dateien, ...(o.datei || [])])], a.zeilen); }
    catch { eingriff = ["Änderungen nicht feststellbar (git)"]; }
  } else if (o.sitzung) {
    // Ohne prüfbaren Stand wird nie ein Server des Projekts gestartet.
    eingriff = ["Kein prüfbarer Ausgangsstand (git-Projekt mit Commit nötig, sonst --neu mit --url)"];
  }
  const vergleich = (m) => runde(z.basis, m.elemente, { umbau: o.umbau, vorherZustand: z.zustand, zustand: m.zustand });
  const messung = eingriff.length ? null : await holen(o, wurzel), { elemente, zustand } = messung || {};
  const r = messung ? vergleich(messung) : { angenommen: false, gruende: eingriff };
  if (r.angenommen && o.urteil) {
    const nein = await urteilen(beschriftungsPaare(z.basis, elemente), o.modell ? { modell: o.modell } : undefined);
    if (nein.length) Object.assign(r, { angenommen: false, gruende: nein });
  }
  // Ein Treffer muss sich wiederholen lassen, sonst war es Zufall (Ladezeit, Animation, Uhrzeit).
  if (r.angenommen) {
    const zweite = vergleich(await holen(o, wurzel));
    if (!zweite.angenommen || zweite.nachher !== r.nachher) Object.assign(r, { angenommen: false, gruende: ["Messung schwankt: beim zweiten Lauf kein gleiches Ergebnis", ...zweite.gruende] });
  }
  if (r.angenommen && o.test && !(await testLaufen(o.test, wurzel))) Object.assign(r, { angenommen: false, gruende: [`Test schlug fehl: ${o.test}`] });
  if (!r.angenommen) {
    const zurueck = await zuruecknehmen(wurzel, z.stand, o.datei, geaendert);
    await schreiben(datei, { ...z, abgelehnt: z.abgelehnt + 1 });
    const logbuch = path.join(wurzel, ".leifui", "fehlversuche.json");
    await schreiben(logbuch, [...(await json(logbuch, [])), { ziel: z.ziel, grund: r.gruende.join(" · ").slice(0, 300), dateien: geaendert.slice(0, 10) }].slice(-50));
    return { angenommen: false, text: [`ABGELEHNT. ${r.gruende.join(" · ")}`, zurueck, !zurueck && geaendert.length && `Seit dem letzten angenommenen Stand geändert: ${geaendert.join(", ")}. Nimm deine Änderung dort zurück (nicht die anderer).`].filter(Boolean).join("\n") };
  }
  const t = await ticket(wurzel, elemente);
  await schreiben(datei, { basis: elemente, zustand, ziel: t.ziel, stand: await stand(), unverfolgt: await unverfolgte(wurzel).catch(() => ({})), runden: z.runden + 1, abgelehnt: 0 });
  const g = path.join(wurzel, ".leifui", "gedaechtnis.json");
  await schreiben(g, merken(await json(g, {}), elemente));
  return { angenommen: true, text: [`ANGENOMMEN (Runde ${z.runden + 1}): ${r.vorher} → ${r.nachher} Punkte.`, ...r.umbenannt.slice(0, 5), ...t.zeilen].join("\n") };
}

export const optionen = (argv) => {
  const { values: o } = parseArgs({ args: argv, options: { url: { type: "string" }, sitzung: { type: "boolean" }, "nur-lesen": { type: "boolean" }, pruefen: { type: "boolean" }, umbau: { type: "boolean" }, test: { type: "string" }, neu: { type: "boolean" }, datei: { type: "string", multiple: true }, json: { type: "boolean" }, urteil: { type: "boolean" }, modell: { type: "string" } } });
  return { ...o, nurLesen: o["nur-lesen"] };
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const o = optionen(process.argv.slice(2)), r = await gedaechtnisLauf(projektWurzel(), o);
    console.log(o.json ? JSON.stringify(r, null, 2) : r.text);
    process.exit(r.befunde ? 1 : 0);
  } catch (e) { console.error(e.message); process.exit(2); }
}
