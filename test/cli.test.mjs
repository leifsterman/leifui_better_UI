import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import { promisify } from "node:util";
import path from "node:path";
import http from "node:http";
import { BEFEHLE, hilfe, paketVersion } from "../src/cli.mjs";
import { skip } from "./helfer/browser.mjs";

const execFileP = promisify(execFile);

test("CLI: hilfe gruppiert alle Befehle in vier Bereiche und paketVersion stimmt", () => {
  const txt = hilfe();
  for (const abschnitt of [
    "Start & Oberfläche:",
    "Bedienbarkeit messen:",
    "Design, Varianten & Konzept:",
    "Werkzeuge & Plattformen:",
  ]) {
    assert.match(txt, new RegExp(abschnitt));
  }
  for (const k of Object.keys(BEFEHLE)) {
    assert.match(txt, new RegExp(`\\b${k}\\b`), `Befehl ${k} fehlt in hilfe()`);
  }
  assert.match(paketVersion(), /^\d+\.\d+\.\d+/);
});

const lauf = (args, cwd) => new Promise((ok) => execFile(process.execPath, [path.resolve("src", "cli.mjs"), ...args], { cwd, timeout: 60000, env: { ...process.env, LEIFUI_PROJEKT: cwd, LEIFUI_DEBUG: "" } },
  (e, stdout, stderr) => ok({ code: e ? e.code : 0, stdout, stderr })));

test("CLI: ein vertippter Datenschutz-Ordner gilt nicht als bestanden", async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "leifui-cli-"));
  try {
    const datei = path.join(tmp, "notiz.txt");
    await writeFile(datei, "harmlos");
    for (const args of [["--ordner", path.join(tmp, "fehlt")], [path.join(tmp, "fehlt")], ["--ordner", datei]]) {
      const r = await lauf(["datenschutz", ...args], tmp);
      assert.equal(r.code, 2, `${args.join(" ")}: ${r.stdout}`);
      assert.match(r.stderr, /Ordner nicht gefunden/);
    }
    await writeFile(path.join(tmp, ".env"), "A=1");
    assert.equal((await lauf(["datenschutz", tmp], os.tmpdir())).code, 1, "Ordner als Argument wird wirklich geprüft");
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});

test("CLI: ungefangene Fehler erscheinen kurz und verständlich, ohne Stapel", async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "leifui-cli-"));
  try {
    for (const args of [["diff", "nicht-da.json", "auch-nicht.json"], ["windows", "--dump", "nicht-da.json"]]) {
      const r = await lauf(args, tmp);
      assert.equal(r.code, 1, r.stderr);
      assert.match(r.stderr, /^Fehler: Datei oder Ordner nicht gefunden: .*nicht-da\.json/m, args.join(" "));
      assert.doesNotMatch(r.stderr, /^\s+at /m);
    }
    const r = await lauf(["pruefen", "--ordner", "fehlt"], tmp);
    assert.equal(r.code, 2, r.stderr);
    assert.match(r.stderr, /Ordner nicht gefunden: .*fehlt/);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});

test("Fehlertexte: nicht erreichbare Seiten und fehlende Programme werden erklärt", async () => {
  const { fehlerText } = await import("../src/fehler-kurz.mjs");
  assert.match(fehlerText(new Error("page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:9/x\nCall log:")), /^Seite nicht erreichbar: http:\/\/127\.0\.0\.1:9\/x \(ERR_CONNECTION_REFUSED\)/);
  assert.equal(fehlerText(Object.assign(new Error("spawn adb ENOENT"), { code: "ENOENT", syscall: "spawn adb", path: "adb" })), "Programm nicht gefunden: adb. Ist es installiert und im PATH?");
  assert.equal(fehlerText(new Error("Erste Zeile\nzweite")), "Erste Zeile");
  // Schlüssel und Passwörter aus Adressen gehören nicht in Meldungen.
  assert.doesNotMatch(fehlerText(new Error("page.goto: net::ERR_CONNECTION_REFUSED at http://leif:geheim@127.0.0.1:9/x?token=abc123&api_key=k9")), /geheim|abc123|k9/);
  const { parseArgs } = await import("node:util");
  let optionsFehler;
  try { parseArgs({ args: ["--größe", "3"], options: {} }); } catch (e) { optionsFehler = e; }
  assert.equal(fehlerText(optionsFehler), "Unbekannte Option --größe. Alle Optionen: --hilfe");
  const netz = Object.assign(new TypeError("fetch failed"), { cause: Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:9"), { code: "ECONNREFUSED", address: "127.0.0.1", port: 9 }) });
  assert.equal(fehlerText(netz), "Seite nicht erreichbar: 127.0.0.1:9 (ECONNREFUSED). Läuft der Server und stimmt die Adresse?");
});

test("CLI: unbekannte Option und fehlende Android-Datei werden auf Deutsch erklärt", async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "leifui-cli-"));
  try {
    for (const befehl of ["vergleich", "entdecken", "abgleich", "verbesserung", "schwarm"]) {
      const r = await lauf([befehl, "--url", "http://x"], tmp);
      assert.equal(r.code, 2, `${befehl}: ${r.stderr}`);
      assert.match(r.stderr, /^Unbekannte Option --url\. Alle Optionen: --hilfe/m, befehl);
    }
    const r = await lauf(["android", "--dump", "nicht-da.xml"], tmp);
    assert.equal(r.code, 1, r.stderr);
    assert.match(r.stderr, /^FEHLER Datei oder Ordner nicht gefunden: .*nicht-da\.xml/m);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});

test("CLI: pruefen meldet eine nicht erreichbare Adresse einmal und prüft nichts", { skip, timeout: 90000 }, async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "leifui-cli-"));
  const frei = http.createServer();
  await new Promise((ok) => frei.listen(0, "127.0.0.1", ok));
  const { port } = frei.address();
  await new Promise((ok) => frei.close(ok));
  try {
    const zweiter = await new Promise((ok) => { const s = http.createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); }); });
    const r = await lauf(["pruefen", "--url", `http://127.0.0.1:${port}/?token=geheim123,http://127.0.0.1:${zweiter}/`, "--ohne-cache"], tmp);
    assert.equal(r.code, 1, r.stderr);
    // Je tote Adresse einmal, und man erkennt, welche es ist.
    assert.equal(r.stderr.match(/NICHT PRÜFBAR/g)?.length, 2, r.stderr);
    assert.match(r.stderr, new RegExp(`NICHT PRÜFBAR lokal:${port} /`));
    assert.match(r.stderr, new RegExp(`NICHT PRÜFBAR lokal:${zweiter} /`));
    assert.match(r.stderr, /Seite nicht erreichbar: .*ERR_CONNECTION_REFUSED/);
    assert.doesNotMatch(r.stderr, /page\.goto|^FEHLER/m);
    assert.doesNotMatch(r.stdout + r.stderr, /geheim123/);
    assert.match(r.stdout, /Nichts geprüft/);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});

test("CLI: --hilfe zeigt die Optionen, auf die Fehlermeldungen verweisen", async () => {
  const cliPfad = path.resolve("src", "cli.mjs"), aus = (...a) => execFileP(process.execPath, [cliPfad, ...a], { timeout: 20000 });
  for (const h of ["--hilfe", "--help"]) assert.match((await aus(h)).stdout, /Aufruf: leifui <befehl>/);
  for (const h of ["--hilfe", "--help", "-h"]) assert.match((await aus("pruefen", h)).stdout, /--url <a,b> \| --ordner/);
  assert.match((await aus("ui", "--hilfe")).stdout, /--port 4177/);
  assert.match((await aus("vergleich", "--help")).stdout, /--wiederholungen/);
});

test("CLI: --version gibt Paketversion aus", async () => {
  const cliPfad = path.resolve("src", "cli.mjs");
  const { stdout } = await execFileP(process.execPath, [cliPfad, "--version"], { timeout: 10000 });
  assert.match(stdout.trim(), new RegExp(`^leifui-tools v${paketVersion().replace(/\./g, "\\.")}$`));
});
