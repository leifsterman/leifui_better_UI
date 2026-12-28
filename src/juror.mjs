// LeifUI – Juror als Bibliothek: zwei Bilder in beiden Reihenfolgen per lokalem KI-CLI vergleichen lassen.
// Unterstützt Claude Code (`claude -p`, Standard), Codex CLI (`codex exec -i ... --output-schema`), Gemini CLI (`gemini -p ... -o json`) sowie Ketten (`auto` / `claude,gemini,codex`).
import { existsSync } from "node:fs";
import { copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { DATEN } from "./orte.mjs";
import { cliStarten, codexIsoliertVorbereiten } from "./cli-start.mjs";
import { claudeUmgebung, kiNachricht } from "./claude.mjs";
import { JUROR_SCHEMA, schemaStrikt, anbieterKette, istFatalerJurorFehler, jurorAuftrag, jurorAntwortLesen, urteilVerbinden } from "./juror-regeln.mjs";

export async function rubrikLaden(name = "rubrik") {
  const clean = String(name || "rubrik").trim();
  if (clean === "rubrik" || clean === "standard") return JSON.parse(await readFile(path.join(DATEN, "rubrik.json"), "utf8"));
  if (clean === "prinzipien") return JSON.parse(await readFile(path.join(DATEN, "rubrik-prinzipien.json"), "utf8"));
  const pfad = existsSync(path.join(DATEN, clean)) ? path.join(DATEN, clean) : path.resolve(clean);
  return JSON.parse(await readFile(pfad, "utf8"));
}

async function claudeFragen(system, text, bilder, { modell = "sonnet", cwd } = {}) {
  const args = ["-p", "--output-format", "stream-json", "--verbose", "--input-format", "stream-json", "--model", modell, "--effort", "low",
    "--tools", "", "--strict-mcp-config", "--disable-slash-commands", "--no-session-persistence", "--system-prompt", system, "--json-schema", JSON.stringify(JUROR_SCHEMA)];
  const r = await cliStarten("claude", args, { stdinText: kiNachricht(text, bilder), cwd, env: claudeUmgebung(process.env) });
  const ende = r.aus.split("\n").map((z) => { try { return JSON.parse(z); } catch { return null; } }).filter((e) => e?.type === "result").at(-1);
  if (ende) {
    if (ende.is_error) throw new Error(`claude Fehler: ${String(ende.result || "").slice(0, 300)}`);
    return ende;
  }
  throw new Error(`claude endete mit ${r.code}: ${r.fehler.slice(0, 300)}`);
}

async function codexFragen(system, text, bildPfade, { modell = "", cwd } = {}) {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "leifui-codex-"));
  const schemaDatei = path.join(tmp, "schema.json");
  const ausDatei = path.join(tmp, "antwort.json");
  const codexHome = await codexIsoliertVorbereiten({ modell });
  try {
    await writeFile(schemaDatei, JSON.stringify(schemaStrikt(JUROR_SCHEMA)));
    const args = ["exec", "--ephemeral", "--skip-git-repo-check", "-s", "read-only", "--color", "never", "-c", 'model_reasoning_effort="low"', "--output-schema", schemaDatei, "-o", ausDatei];
    if (modell && modell !== "sonnet") args.push("-m", modell);
    for (const p of bildPfade) args.push("-i", p);
    args.push("-");
    const r = await cliStarten("codex", args, { stdinText: `${system}\n\n${text}`, cwd, env: codexHome.env });
    const inhalt = await readFile(ausDatei, "utf8").catch(() => r.aus);
    if (r.code !== 0 && !inhalt.trim()) {
      const detail = (r.fehler || r.aus || "").trim().slice(-300);
      throw new Error(`codex endete mit ${r.code}: ${detail}`);
    }
    if (r.code !== 0 && !jurorAntwortLesen(inhalt)) {
      const detail = (r.fehler || inhalt || "").trim().slice(-300);
      throw new Error(`codex endete mit ${r.code}: ${detail}`);
    }
    return inhalt;
  } finally {
    await rm(tmp, { recursive: true, force: true }).catch(() => {});
    await rm(codexHome.homeDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function geminiFragen(system, text, bildPfade, { modell = "", cwd } = {}) {
  const schemaText = JSON.stringify(JUROR_SCHEMA);
  const prompt = `${system}\n\n${text}\n\nBild 1 (A): @${bildPfade[0]}\nBild 2 (B): @${bildPfade[1]}\n\nAntworte ausschließlich als gültiges JSON gemäß diesem Schema (kein Markdown drumherum):\n${schemaText}`;
  const args = ["--skip-trust", "-o", "json"];
  if (modell && modell !== "sonnet") args.push("-m", modell);
  args.push("-p", "Bearbeite den Auftrag aus der Standardeingabe.");
  const r = await cliStarten("gemini", args, { stdinText: prompt, cwd });
  if (r.code !== 0 && !r.aus.trim()) throw new Error(`gemini endete mit ${r.code}: ${(r.fehler || r.aus).slice(-300)}`);
  try {
    const j = JSON.parse(r.aus);
    return j.response ?? j.result ?? r.aus;
  } catch {
    return r.aus;
  }
}

async function alsTempBild(b, tmp, name) {
  if (typeof b === "string") {
    const kopie = path.join(tmp, `${name}${path.extname(b) || ".png"}`);
    await copyFile(b, kopie);
    return kopie;
  }
  const ext = /jpe?g/i.test(b.media_type || "") ? ".jpg" : ".png";
  const pfad = path.join(tmp, `${name}${ext}`);
  await writeFile(pfad, Buffer.from(b.data, "base64"));
  return pfad;
}

async function vergleichMitAnbieter(provider, erstes, zweites, { system, prompt, modell, sequenziell }) {
  // Leerer Ordner statt des Projekts: Dort lüde die CLI dessen Einstellungen, Hooks und MCP-Server. Die Bilder liegen
  // darin, weil Gemini nur Dateien aus seinem Arbeitsordner liest.
  const cwd = await mkdtemp(path.join(os.tmpdir(), "leifui-juror-"));
  try {
    return await imOrdner(provider, erstes, zweites, { system, prompt, modell, cwd, sequenziell });
  } finally {
    await rm(cwd, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
  }
}

async function imOrdner(provider, erstes, zweites, { system, prompt, modell, cwd, sequenziell }) {
  if (provider === "claude") {
    const bild = async (b) => (typeof b === "string" ? { media_type: /\.jpe?g$/i.test(b) ? "image/jpeg" : "image/png", data: (await readFile(b)).toString("base64") } : b);
    const [x, y] = [await bild(erstes), await bild(zweites)];
    const frage = async (a, b) => {
      const ende = await claudeFragen(system, prompt, [a, b], { modell, cwd });
      const antwort = jurorAntwortLesen(ende);
      if (!antwort) throw new Error(`Juror: keine lesbare Antwort (${String(ende.result || "").slice(0, 120)})`);
      return antwort;
    };
    if (sequenziell) {
      const l1 = await frage(x, y);
      const l2 = await frage(y, x);
      return { urteil: urteilVerbinden(l1, l2), l1, l2, anbieter: provider };
    }
    const [l1, l2] = await Promise.all([frage(x, y), frage(y, x)]);
    return { urteil: urteilVerbinden(l1, l2), l1, l2, anbieter: provider };
  }
  const [p1, p2] = [await alsTempBild(erstes, cwd, "a"), await alsTempBild(zweites, cwd, "b")];
  const fn = provider === "codex" ? codexFragen : geminiFragen;
  const frage = async (a, b) => {
    const roh = await fn(system, prompt, [a, b], { modell, cwd });
    const antwort = jurorAntwortLesen(roh);
    if (!antwort) throw new Error(`Juror (${provider}): keine lesbare Antwort (${String(roh || "").slice(0, 120)})`);
    return antwort;
  };
  if (sequenziell) {
    const l1 = await frage(p1, p2);
    const l2 = await frage(p2, p1);
    return { urteil: urteilVerbinden(l1, l2), l1, l2, anbieter: provider };
  }
  const [l1, l2] = await Promise.all([frage(p1, p2), frage(p2, p1)]);
  return { urteil: urteilVerbinden(l1, l2), l1, l2, anbieter: provider };
}

/**
 * Vergleicht zwei Bilder (Dateipfade oder { data (base64), media_type }). Fragt zweimal, zweites Mal vertauscht.
 * Unterstützt Anbieter-Ketten („auto“ oder „claude,gemini,codex“) mit Fallback bei fatalem Fehler.
 * @returns {{ urteil: "erste"|"zweite"|"gleich"|"unsicher", l1, l2, anbieter }}
 */
export async function jurorVergleich(erstes, zweites, { ziel = "klar verständlich und einfach zu bedienen", rubrik = null, rubrikName = "rubrik", kern = [], geschmack = [], sequenziell = false, modell = "sonnet", anbieter = process.env.LEIFUI_ANBIETER || "claude" } = {}) {
  const kette = anbieterKette(anbieter);
  const r = rubrik || await rubrikLaden(rubrikName);
  const { system, prompt } = jurorAuftrag(ziel, r, { kern, geschmack });
  let letzterFehler = null;
  for (let i = 0; i < kette.length; i++) {
    const provider = kette[i];
    try {
      return await vergleichMitAnbieter(provider, erstes, zweites, { system, prompt, modell, sequenziell });
    } catch (e) {
      letzterFehler = e;
      if (i < kette.length - 1 && istFatalerJurorFehler(e.message)) continue;
      throw e;
    }
  }
  throw letzterFehler;
}
