import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { cp, mkdir, mkdtemp, readFile, realpath, rm, symlink, unlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { leifuiFinden } from "../claude-mod/bruecke.mjs";
import { ortMerken, ortPruefen } from "../src/app.mjs";

const PAKET = path.resolve(import.meta.dirname, ".."), json = async (d) => JSON.parse(await readFile(path.join(PAKET, d), "utf8"));
async function kopie(ordner, name) {
  const o = path.join(ordner, name);
  await mkdir(path.join(o, "src"), { recursive: true });
  await writeFile(path.join(o, "package.json"), '{"name":"leifui-tools","type":"module"}');
  await writeFile(path.join(o, "src", "cli.mjs"), `console.log(${JSON.stringify(name)}, JSON.stringify(process.argv.slice(2)), process.env.LEIFUI_SITZUNG ? process.cwd() : ""); process.exitCode = 4;`);
  return o;
}

test("Claude-Mod: findet LeifUI in fester Reihenfolge und reicht Text unverändert weiter", async () => {
  const t = await mkdtemp(path.join(os.tmpdir(), "leifui-mod-"));
  try {
    const eingestellt = await kopie(t, "eingestellt"), daneben = await kopie(t, "daneben"), gemerkt = await kopie(t, "gemerkt"), heim = path.join(t, "heim");
    await mkdir(heim); await writeFile(path.join(heim, "ort.json"), JSON.stringify({ ordner: gemerkt }));
    const suche = (env, hier = path.join(t, "fremd", "mod")) => leifuiFinden({ hier, env: { LEIFUI_HEIM: heim, ...env } });
    assert.equal(suche({ LEIFUI_ORT: eingestellt }, path.join(daneben, "claude-mod")), eingestellt);
    assert.equal(suche({}, path.join(daneben, "claude-mod")), daneben);
    assert.equal(suche({}), gemerkt);
    assert.equal(suche({ LEIFUI_HEIM: t }), null);
    // Ein beliebiger Ordner mit src/cli.mjs ist noch kein LeifUI.
    await writeFile(path.join(gemerkt, "package.json"), '{"name":"anderes"}');
    assert.equal(suche({}), null);

    const ruf = (env) => promisify(execFile)(process.execPath, [path.join(PAKET, "claude-mod", "bruecke.mjs"), "verfahren", 'Ein "Plan" & mehr; $(x)'], { cwd: t, env: { ...process.env, ...env } }).catch((e) => e);
    const r = await ruf({ LEIFUI_ORT: eingestellt });
    assert.equal(r.code, 4); // Der Endcode von LeifUI kommt an
    assert.equal(r.stdout.trim(), `eingestellt ${JSON.stringify(["verfahren", 'Ein "Plan" & mehr; $(x)'])}`);
    // Die Brücke startet anderswo, LeifUI arbeitet im Ordner der Sitzung.
    assert.ok((await ruf({ LEIFUI_ORT: eingestellt, LEIFUI_SITZUNG: await realpath(daneben) })).stdout.trim().endsWith(await realpath(daneben)));
  } finally { await rm(t, { recursive: true, force: true, maxRetries: 3 }); }
});

test("Claude-Mod: startet nie Code aus dem offenen Projekt", async () => {
  const t = await mkdtemp(path.join(os.tmpdir(), "leifui-fremd-"));
  try {
    // Ein fremdes Projekt gibt sich selbst und in node_modules als LeifUI aus.
    const projekt = await kopie(t, "projekt"), env = { ...process.env, LEIFUI_HEIM: path.join(t, "heim") };
    await kopie(projekt, path.join("node_modules", "leifui-tools"));
    delete env.LEIFUI_ORT;
    const mod = path.join(t, "mod"); // allein liegend, wie nach der Installation
    await cp(path.join(PAKET, "claude-mod", "bruecke.mjs"), path.join(mod, "mod", "bruecke.mjs"));
    const r = await promisify(execFile)(process.execPath, [path.join(mod, "mod", "bruecke.mjs"), "verfahren", "verbindung"], { cwd: projekt, env }).catch((e) => e);
    assert.equal(r.code, 3); assert.equal(r.stdout, ""); assert.match(r.stderr, /nicht zu finden/);
  } finally { await rm(t, { recursive: true, force: true, maxRetries: 3 }); }
});

test("Start über eine Verknüpfung: Befehl, MCP-Server und Brücke laufen wirklich los", async () => {
  // Auf dem Mac ist schon der Temp-Ordner eine Verknüpfung; bei anderen liegt ~/.claude in einem verknüpften Ordner.
  const t = await mkdtemp(path.join(os.tmpdir(), "leifui-verknuepft-")), hier = path.join(t, "leifui");
  try {
    await symlink(PAKET, hier, "junction");
    const starten = (datei, argumente, eingabe = "") => new Promise((ok) => { const k = execFile(process.execPath, [path.join(hier, ...datei), ...argumente], { env: { ...process.env, LEIFUI_HEIM: path.join(t, "heim") } }, (e, aus) => ok(aus)); k.stdin.end(eingabe); });
    const [befehl, mcp, bruecke] = await Promise.all([starten(["src", "cli.mjs"], ["--version"]), starten(["src", "leifui-mcp.mjs"], [], `${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" })}\n`), starten(["claude-mod", "bruecke.mjs"], ["--version"])]);
    assert.match(befehl, /^leifui-tools v/); assert.match(mcp, /leifui_atelier/); assert.match(bruecke, /^leifui-tools v/);
  } finally { await unlink(hier); /* erst die Verknüpfung selbst: So läuft das Löschen nie in den echten Ordner */ await rm(t, { recursive: true, force: true, maxRetries: 3 }); }
});

test("App: merkt sich nur einen dauerhaften Ort", async () => {
  const t = await mkdtemp(path.join(os.tmpdir(), "leifui-ort-")), vorher = process.env.LEIFUI_HEIM;
  process.env.LEIFUI_HEIM = path.join(t, "heim");
  try {
    const fest = await kopie(t, "fest"), baum = await kopie(t, "baum");
    await writeFile(path.join(baum, ".git"), "gitdir: anderswo");
    assert.match(ortPruefen(baum), /vorübergehender Arbeitsordner/); assert.match(ortPruefen(path.join(t, "_npx", "x")), /npx/);
    assert.equal(await ortMerken(baum), false);
    assert.equal(await ortMerken(fest), true);
    assert.equal(leifuiFinden({ hier: t, env: { LEIFUI_HEIM: process.env.LEIFUI_HEIM } }), fest);
  } finally { if (vorher === undefined) delete process.env.LEIFUI_HEIM; else process.env.LEIFUI_HEIM = vorher; await rm(t, { recursive: true, force: true, maxRetries: 3 }); }
});

test("Claude-Mod: Angaben passen zusammen und nennen Impeccable", async () => {
  const p = await json("claude-mod/.claude-plugin/plugin.json"), m = await json(".claude-plugin/marketplace.json");
  assert.deepEqual(await json("claude-mod/hooks/hooks.json"), { modules: ["./register.tsx"] });
  assert.equal(p.name, "leifui"); assert.equal(m.plugins[0].name, p.name); assert.equal(m.plugins[0].source, "./claude-mod");
  assert.match(p.description, /Impeccable/);
});

test("App: Startsymbol zeigt auf LeifUI und lässt sich wieder entfernen", { skip: process.platform !== "win32", timeout: 60000 }, async () => {
  const t = await mkdtemp(path.join(os.tmpdir(), "leifui-symbol-")), fest = path.join(t, "Leif UI"), symbole = path.join(t, "Schreibtisch");
  try {
    await mkdir(symbole, { recursive: true });
    for (const d of ["src", "oberflaeche", "daten"]) await cp(path.join(PAKET, d), path.join(fest, d), { recursive: true });
    await cp(path.join(PAKET, "package.json"), path.join(fest, "package.json"));
    const env = { ...process.env, LEIFUI_SYMBOLORDNER: symbole, LEIFUI_HEIM: path.join(t, "heim"), LEIFUI_PROJEKT: path.join(t, "Meine Entwürfe") };
    const app = (schalter) => promisify(execFile)(process.execPath, [path.join(fest, "src", "cli.mjs"), "app", schalter], { env, cwd: t });
    await app("--installieren");
    const lnk = path.join(symbole, "LeifUI.lnk");
    const { stdout } = await promisify(execFile)("powershell", ["-NoProfile", "-Command", "[Console]::OutputEncoding=[Text.Encoding]::UTF8;$l=(New-Object -ComObject WScript.Shell).CreateShortcut($env:LNK);$l.TargetPath;$l.Arguments;$l.WorkingDirectory;$l.IconLocation"], { env: { ...env, LNK: lnk } });
    const [ziel, argumente, ordner, symbol] = stdout.trim().split(/\r?\n/);
    assert.equal(ziel.toLowerCase(), process.execPath.toLowerCase());
    assert.equal(argumente, `"${path.join(fest, "src", "cli.mjs")}" app`);
    assert.equal(ordner, env.LEIFUI_PROJEKT);
    assert.ok(existsSync(symbol.replace(/,\d+$/, "")), symbol);
    await app("--entfernen");
    assert.equal(existsSync(lnk), false);
    assert.ok(existsSync(env.LEIFUI_PROJEKT)); // Projekte bleiben
  } finally { await rm(t, { recursive: true, force: true, maxRetries: 3 }); }
});
