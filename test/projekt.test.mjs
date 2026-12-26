// Echte kleine Server je Sprache: erkennen, starten, Seite finden, beenden. Fehlt eine Sprache auf dem Rechner, wird sie übersprungen.
import test, { describe } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { adresseFinden, beenden, programmFinden, projektLesen, projektPruefen, teilStarten } from "../src/projekt.mjs";
import { skip as ohneBrowser } from "./helfer/browser.mjs";

const HTML = "<!doctype html><html lang='de'><title>T</title><h1>Hallo</h1><button>Los</button>";
const ANTWORT = `HTTP/1.1 200 OK\\r\\nContent-Type: text/html\\r\\nContent-Length: ${HTML.length}\\r\\nConnection: close\\r\\n\\r\\n${HTML}`;
const freierPort = () => new Promise((ok) => { const s = net.createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => ok(port)); }); });
async function imOrdner(dateien, f) {
  const dir = await mkdtemp(path.join(os.tmpdir(), "leifui-projekt-"));
  try { for (const [d, t] of Object.entries(dateien)) { await mkdir(path.dirname(path.join(dir, d)), { recursive: true }); await writeFile(path.join(dir, d), t); } return await f(dir); }
  finally { await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }).catch(() => {}); }
}
const pyServer = (port, typ = "text/html", text = HTML) => `from http.server import BaseHTTPRequestHandler, HTTPServer\nclass H(BaseHTTPRequestHandler):\n  def do_GET(self):\n    self.send_response(200); self.send_header("Content-Type", "${typ}"); self.end_headers(); self.wfile.write(b"""${text}""")\nHTTPServer(("127.0.0.1", ${port}), H).serve_forever()\n`;
const SERVER = {
  JavaScript: ["node", (p) => ({ "server.mjs": `import http from "node:http"; http.createServer((q, r) => { r.setHeader("content-type", "text/html"); r.end("${HTML}"); }).listen(${p}, "127.0.0.1");` })],
  TypeScript: ["node", (p) => ({ "server.ts": `import http from "node:http"; const port: number = ${p}; http.createServer((q, r) => { r.setHeader("content-type", "text/html"); r.end("${HTML}"); }).listen(port, "127.0.0.1", () => console.log("http://localhost:" + port));` })],
  Python: ["python", (p) => ({ "app.py": pyServer(p) })],
  PHP: ["php", () => ({ "index.php": `<?php echo "${HTML}";` })],
  Ruby: ["ruby", (p) => ({ "app.rb": `require 'socket'\ns = TCPServer.new('127.0.0.1', ${p})\nputs "http://127.0.0.1:${p}"\n$stdout.flush\nloop { c = s.accept; while (l = c.gets) && l != "\\r\\n"; end; c.write "${ANTWORT}"; c.close }` })],
  Go: ["go", (p) => ({ "go.mod": "module beispiel\n\ngo 1.20\n", "main.go": `package main\nimport "net/http"\nfunc main() {\n http.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) { w.Write([]byte("${HTML}")) })\n http.ListenAndServe("127.0.0.1:${p}", nil)\n}` })],
  Rust: ["cargo", (p) => ({ "Cargo.toml": '[package]\nname = "beispiel"\nversion = "0.1.0"\nedition = "2021"\n', "src/main.rs": `use std::io::{Read, Write};\nfn main() { let l = std::net::TcpListener::bind("127.0.0.1:${p}").unwrap(); for s in l.incoming() { let mut s = s.unwrap(); let mut b = [0u8; 4096]; let _ = s.read(&mut b); let _ = s.write_all("${ANTWORT}".as_bytes()); } }` })],
  Java: ["java", (p) => ({ "Main.java": `import com.sun.net.httpserver.HttpServer;\nimport java.net.InetSocketAddress;\npublic class Main { public static void main(String[] a) throws Exception { var s = HttpServer.create(new InetSocketAddress("127.0.0.1", ${p}), 0); s.createContext("/", x -> { var b = "${HTML}".getBytes(); x.getResponseHeaders().set("Content-Type", "text/html"); x.sendResponseHeaders(200, b.length); x.getResponseBody().write(b); x.close(); }); s.start(); } }` })],
  "C#": ["dotnet", () => { const v = spawnSync("dotnet", ["--version"], { encoding: "utf8" }).stdout?.match(/^(\d+)\./)?.[1] || "8"; return { "Web.csproj": `<Project Sdk="Microsoft.NET.Sdk.Web"><PropertyGroup><TargetFramework>net${v}.0</TargetFramework><ImplicitUsings>enable</ImplicitUsings></PropertyGroup></Project>`, "Program.cs": `var app = WebApplication.Create(args); app.MapGet("/", () => Results.Content("${HTML}", "text/html")); app.Run();` }; }],
  Julia: ["julia", (p) => ({ "app.jl": `using Sockets\ns = listen(ip"127.0.0.1", ${p})\nwhile true\n c = accept(s)\n while !isempty(strip(readline(c))) end\n write(c, "${ANTWORT}"); close(c)\nend` })],
  Dart: ["dart", (p) => ({ "bin/server.dart": `import 'dart:io';\nvoid main() async { final s = await HttpServer.bind('127.0.0.1', ${p}); await for (final r in s) { r.response.headers.contentType = ContentType.html; r.response.write("${HTML}"); await r.response.close(); } }` })],
};

describe("Echte Server je Sprache", { concurrency: 3 }, () => {
for (const [sprache, [programm, dateien]] of Object.entries(SERVER)) {
  const da = programmFinden(programm, ".") && (programm !== "dotnet" || spawnSync("dotnet", ["--list-sdks"], { encoding: "utf8" }).stdout?.trim()) || (programm === "python" && programmFinden("python3", "."));
  test(`Projekt starten: ${sprache}`, { skip: !da && `${programm} nicht installiert`, timeout: 130000 }, async () => {
    const port = await freierPort();
    await imOrdner(dateien(port), async (dir) => {
      const { teile } = projektLesen(dir); assert.equal(teile.length, 1); assert.equal(teile[0].sprache, sprache);
      const l = await teilStarten(teile[0], dir);
      try {
        const a = await adresseFinden(l, { sekunden: 100 }); assert.ok(a.html, a.url);
        assert.match(await (await fetch(a.url)).text(), /Hallo/);
        await beenden(l.kind); await assert.rejects(fetch(a.url), "Server ist nach dem Beenden weg");
      } finally { await beenden(l.kind); }
    });
  });
}

});

// Übersetzte Sprachen ohne festen Bauweg: erst bauen, dann wie mit --start "<programm>" starten.
const BAUEN = {
  "C++": ["g++", (p) => ({ "main.cpp": `#include <sys/socket.h>\n#include <netinet/in.h>\n#include <unistd.h>\n#include <string>\nint main() { int s = socket(AF_INET, SOCK_STREAM, 0), an = 1; setsockopt(s, SOL_SOCKET, SO_REUSEADDR, &an, sizeof an); sockaddr_in a{}; a.sin_family = AF_INET; a.sin_port = htons(${p}); a.sin_addr.s_addr = htonl(INADDR_LOOPBACK); if (bind(s, (sockaddr*)&a, sizeof a)) return 1; listen(s, 9); std::string t = "${ANTWORT}"; for (;;) { int c = accept(s, 0, 0); char b[4096]; (void)!read(c, b, sizeof b); (void)!write(c, t.data(), t.size()); close(c); } }` }), "g++ -o server main.cpp", "./server", process.platform !== "win32"],
  Kotlin: ["kotlinc", (p) => ({ "Main.kt": `import com.sun.net.httpserver.HttpServer\nimport java.net.InetSocketAddress\nfun main() { val s = HttpServer.create(InetSocketAddress("127.0.0.1", ${p}), 0); s.createContext("/") { x -> val b = "${HTML}".toByteArray(); x.responseHeaders.set("Content-Type", "text/html"); x.sendResponseHeaders(200, b.size.toLong()); x.responseBody.write(b); x.close() }; s.start() }` }), "kotlinc Main.kt -include-runtime -d app.jar", "java -jar app.jar", true],
};
describe("Gebaute Programme mit eigenem Startbefehl", { concurrency: 2 }, () => {
  for (const [sprache, [programm, dateien, bauen, befehl, hier]] of Object.entries(BAUEN)) {
    test(`Projekt starten: ${sprache}`, { skip: !(hier && programmFinden(programm, ".")) && `${programm} nicht installiert`, timeout: 170000 }, async () => {
      const port = await freierPort();
      await imOrdner(dateien(port), async (dir) => {
        const [t] = projektLesen(dir).teile; assert.equal(t.sprache, sprache); assert.equal(t.port, port); assert.match(t.hinweis, /--start/);
        const b = spawnSync(bauen, { cwd: dir, shell: true, encoding: "utf8" }); assert.equal(b.status, 0, b.stderr);
        const l = await teilStarten({ ...t, befehl }, dir);
        try { assert.ok((await adresseFinden(l, { sekunden: 40 })).html); } finally { await beenden(l.kind); }
      });
    });
  }
});

test("Projekt mischen: Python-Schnittstelle, JavaScript-Oberfläche und SQL starten zusammen; nur die Seite wird geprüft", { timeout: 60000, skip: !(programmFinden("python", ".") || programmFinden("python3", ".")) && "python nicht installiert" }, async () => {
  const [a, b] = [await freierPort(), await freierPort()];
  await imOrdner({ "api/app.py": pyServer(a, "application/json", '{"ok":1}'), ...Object.fromEntries(Object.entries(SERVER.JavaScript[1](b)).map(([d, t]) => [`web/${d}`, t])), "db/schema.sql": "select 1;" }, async (dir) => {
    const p = projektLesen(dir), rufe = []; assert.ok(p.gemischt); assert.equal(p.teile.length, 2);
    const r = await projektPruefen(dir, p.teile, { sekunden: 40, weiter: ["--persona", "sara-30"], melde: () => {}, pruefe: async (...x) => { rufe.push(x); assert.equal((await fetch(`http://127.0.0.1:${a}`)).status, 200); return 0; } });
    assert.equal(r.code, 0); assert.deepEqual(r.ergebnis.map((e) => e.stand), ["mitgestartet", "geprueft"]);
    assert.equal(rufe.length, 1); assert.match(rufe[0][1][1], new RegExp(`:${b}$`)); assert.ok(rufe[0][1].includes("sara-30"));
    await assert.rejects(fetch(`http://127.0.0.1:${a}`));
  });
});

test("Projekt: ungeprüfte Teile stehen am Ende ausdrücklich da", { timeout: 30000 }, async () => {
  await imOrdner({ "web/index.html": "<h1>Start</h1>" }, async (dir) => {
    const meldungen = [];
    const teile = [
      { name: "handy", sprache: "Kotlin", ordner: ".", weg: "android" },
      { name: "seite", sprache: "HTML", ordner: "web", weg: "web", statisch: true, pfade: ["/"], seiten: {} },
    ];
    const r = await projektPruefen(dir, teile, { pruefe: async () => 0, melde: (t) => meldungen.push(t) });
    assert.equal(r.code, 0);
    assert.equal(meldungen.at(-1), "○ 1 Teil nicht geprüft: handy. Das Ergebnis gilt nur für die geprüften Teile.");
  });
});

// Start-Programm → Zwischenprozess (sofort fertig) → Server: die Prozesskette reißt, der Port bleibt belegt.
const abkoppeln = (datei) => `require("child_process").spawn(process.execPath, ["${datei}"], { stdio: "ignore", detached: true }).unref();`;
const server = `require("fs").writeFileSync("server.pid", String(process.pid)); require("http").createServer((q, r) => r.writeHead(200, { "content-type": "text/html" }).end("<h1>x</h1>")).listen(process.env.PORT, "127.0.0.1");`;
const freierTestPort = () => new Promise((ok) => { const s = net.createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); }); });
const antwortet = (port) => fetch(`http://127.0.0.1:${port}`).then((r) => r.body?.cancel().then(() => true) ?? true, () => false);
const beendeAus = (dir, datei) => { try { process.kill(Number(readFileSync(path.join(dir, datei), "utf8"))); } catch { /* schon weg */ } };

for (const adresse of ["127.0.0.1", "::1"]) {
  test(`Projekt: ein abgekoppelter Server auf ${adresse} wird beendet, außerhalb von Windows gemeldet`, { timeout: 60000 }, async () => {
    const port = await freierTestPort();
    await imOrdner({ "start.js": `${abkoppeln("zwischen.js")} setInterval(() => {}, 1000);`, "zwischen.js": abkoppeln("server.js"), "server.js": server.replace("process.env.PORT, \"127.0.0.1\"", `process.env.PORT, "${adresse}"`) }, async (dir) => {
      const meldungen = [];
      const teil = { name: "web", sprache: "JavaScript", ordner: ".", weg: "web", start: ["node", "start.js"], port };
      const da = () => fetch(`http://${adresse === "::1" ? "[::1]" : adresse}:${port}`).then((r) => r.body?.cancel().then(() => true) ?? true, () => false);
      try {
        await projektPruefen(dir, [teil], { sekunden: 30, pruefe: async () => 0, melde: (t) => meldungen.push(t) });
        const win = process.platform === "win32", text = meldungen.join("\n");
        assert.equal(await da(), !win, text);
        assert.equal(/antwortet nach dem Beenden noch/.test(text), !win, text);
        assert.match(meldungen.join("\n"), /✓|·/, "die Oberfläche wurde erreicht");
      } finally {
        beendeAus(dir, "server.pid");
      }
    });
  });
}

// Ein Aufseher-Programm startet seinen Server sofort oder erst nach einer Pause neu: beides muss auffallen.
for (const pause of [100, 3000]) {
  test(`Projekt: ein Server, den ein Aufseher nach ${pause} ms neu startet, wird gemeldet`, { skip: process.platform !== "win32" && "nur Windows", timeout: 60000 }, async () => {
    const port = await freierTestPort();
    await imOrdner({
      "start.js": `${abkoppeln("zwischen.js")} setInterval(() => {}, 1000);`,
      "zwischen.js": abkoppeln("aufseher.js"),
      "aufseher.js": `require("fs").writeFileSync("aufseher.pid", String(process.pid)); const { spawn } = require("child_process"); const los = () => spawn(process.execPath, ["server.js"], { stdio: "ignore" }).on("exit", () => setTimeout(los, ${pause})); los();`,
      "server.js": server,
    }, async (dir) => {
      const meldungen = [];
      const teil = { name: "web", sprache: "JavaScript", ordner: ".", weg: "web", start: ["node", "start.js"], port };
      try {
        await projektPruefen(dir, [teil], { sekunden: 30, pruefe: async () => 0, melde: (t) => meldungen.push(t) });
        assert.match(meldungen.join("\n"), new RegExp(`Port ${port} antwortet nach dem Beenden noch`));
      } finally {
        beendeAus(dir, "aufseher.pid");
        beendeAus(dir, "server.pid");
      }
    });
  });
}

test("Projekt: ein fremdes, älteres Programm auf dem Port wird nie beendet", { timeout: 60000 }, async () => {
  const port = await freierTestPort();
  const fremd = spawn(process.execPath, ["-e", `require("http").createServer((q, r) => r.writeHead(200, { "content-type": "application/json" }).end("{}")).listen(${port}, "127.0.0.1")`], { stdio: "ignore" });
  try {
    for (let i = 0; i < 100 && !await antwortet(port); i++) await new Promise((ok) => setTimeout(ok, 100));
    await new Promise((ok) => setTimeout(ok, 2500)); // deutlich vor dem Start gestartet
    await imOrdner({ "start.js": `console.log("API http://127.0.0.1:${port}"); setInterval(() => {}, 1000);` }, async (dir) => {
      const meldungen = [];
      await projektPruefen(dir, [{ name: "api", sprache: "JavaScript", ordner: ".", weg: "web", start: ["node", "start.js"] }], { sekunden: 30, pruefe: async () => 0, melde: (t) => meldungen.push(t) });
      assert.doesNotMatch(meldungen.join("\n"), /antwortet nach dem Beenden noch/);
    });
    assert.equal(await antwortet(port), true, "das fremde Programm läuft weiter");
  } finally {
    fremd.kill();
  }
});

test("Projekt: auch ein nur auf ::1 belegter Port gilt als belegt", { timeout: 30000 }, async (t) => {
  const fremd = net.createServer();
  const port = await new Promise((ok, fehler) => { fremd.once("error", fehler); fremd.listen(0, "::1", () => ok(fremd.address().port)); }).catch(() => null);
  if (!port) return t.skip("kein IPv6 auf diesem Rechner");
  try {
    await imOrdner({ "a.js": "" }, async (dir) => {
      const l = await teilStarten({ ordner: ".", start: ["node", "a.js"], port }, dir);
      assert.notEqual(l.port, port, "ein anderer Port wird gewählt");
      await beenden(l.kind);
    });
  } finally { fremd.close(); }
});

test("Projekt: belegter Port wird nicht mit dem fremden Programm verwechselt; Absturz wird gemeldet", { timeout: 60000 }, async () => {
  const fremd = net.createServer((s) => s.on("error", () => {}).end("HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nConnection: close\r\n\r\nfremd"));
  const port = await new Promise((ok) => fremd.listen(0, "127.0.0.1", () => ok(fremd.address().port)));
  try {
    await imOrdner(SERVER.JavaScript[1](port), async (dir) => {
      const l = await teilStarten(projektLesen(dir).teile[0], dir); assert.ok(l.belegt);
      await assert.rejects(adresseFinden(l, { sekunden: 10 }), /beendet[\s\S]*EADDRINUSE/); await beenden(l.kind);
    });
  } finally { fremd.close(); }
});

test("Windows-Prüfung: Fenster ohne lesbare Elemente ist nicht bewertbar statt fehlerfrei", { timeout: 30000 }, async () => {
  const skript = fileURLToPath(new URL("../src/windows-pruefung.mjs", import.meta.url));
  const fenster = { titel: "T", x: 0, y: 0, w: 400, h: 300 };
  await imOrdner({ "leer.json": JSON.stringify({ dichte: 96, fenster, elemente: [] }) }, async (dir) => {
    const r = spawnSync(process.execPath, [skript, "--dump", path.join(dir, "leer.json"), "--ausgabe", path.join(dir, "b")], { encoding: "utf8" });
    assert.equal(r.status, 3, r.stderr); assert.match(r.stdout, /Nicht bewertbar/); assert.ok(!r.stdout.includes("🟢"));
  });
});

test("Windows-Prüfung: Fenstertitel mit Anführungszeichen jeder Art führen keine Befehle aus", { skip: process.platform !== "win32" && "nur unter Windows", timeout: 180000 }, async () => {
  const { windowsDumpHolen } = await import("../src/windows-pruefung.mjs");
  await imOrdner({ "a.txt": "" }, async (dir) => {
    await Promise.all(["'", "\u2018", "\u2019", "\u201A", "\u201B"].map(async (q, i) => {
      const marke = path.join(dir, `marke${i}`), boese = `x${q})){}}catch{}}; New-Item -Path "${marke}" -ItemType File; <#`, nurTeil = `x${q} + (New-Item -Path "${marke}" -ItemType File) + ${q}`;
      for (const titel of [boese, nurTeil]) await assert.rejects(windowsDumpHolen({ titel, pid: 1 }), /Kein passendes/);
      assert.ok(!existsSync(marke), `Zeichen ${i} bricht aus`);
    }));
  });
});

test("Windows-Programm mit eigenem Startbefehl: Fenster wird gefunden, geprüft und wieder geschlossen", { skip: process.platform !== "win32" && "nur unter Windows", timeout: 90000 }, async () => {
  const titel = `LeifUI Probe ${process.pid}`;
  await imOrdner({ "App.csproj": "<UseWindowsForms>true</UseWindowsForms>", "A.cs": "class A{}", "gui.ps1": `Add-Type -AssemblyName System.Windows.Forms\n$f = New-Object Windows.Forms.Form; $f.Text = "${titel}"; $f.Width = 400; $f.Height = 260\n$b = New-Object Windows.Forms.Button; $b.Text = "Speichern"; $b.Top = 60; $b.Left = 40; $f.Controls.Add($b)\n[void]$f.ShowDialog()` }, async (dir) => {
    const [t] = projektLesen(dir).teile, rufe = []; assert.equal(t.weg, "windows");
    const r = await projektPruefen(dir, [{ ...t, befehl: "powershell -NoProfile -ExecutionPolicy Bypass -File gui.ps1" }], { sekunden: 60, melde: () => {}, pruefe: async (...x) => { rufe.push(x); return 0; } });
    assert.equal(r.code, 0, r.ergebnis[0].text); assert.equal(rufe[0][1][1], titel); assert.match(rufe[0][1][3], /^\d+$/);
    const { windowsFensterListe } = await import("../src/windows-pruefung.mjs"); assert.ok(!(await windowsFensterListe()).some((f) => f.titel === titel));
  });
});

test("leifui projekt --pruefen: ganzer Weg bis zum Bericht; ohne --pruefen startet nichts", { skip: ohneBrowser, timeout: 120000 }, async () => {
  const cli = fileURLToPath(new URL("../src/cli.mjs", import.meta.url)), port = await freierPort();
  await imOrdner(SERVER.JavaScript[1](port), async (dir) => {
    const lauf = (...a) => spawnSync(process.execPath, [cli, "projekt", dir, ...a], { encoding: "utf8", env: { ...process.env, LEIFUI_AUSGABE: path.join(dir, "bericht"), LEIFUI_PROJEKT: dir }, timeout: 110000 });
    const nur = lauf(); assert.equal(nur.status, 0); assert.match(nur.stdout, /JavaScript[\s\S]*Start: node server\.mjs/); assert.ok(!nur.stdout.includes("Bericht:"));
    const r = lauf("--pruefen", "--persona", "sara-30", "--geraet", "handy");
    assert.equal(r.status, 0, r.stdout + r.stderr); assert.match(r.stdout, /Bericht: [\s\S]*✓ Node-Webserver/);
  });
});

test("Projekt: Zugangs-Token stehen nie in Fehlermeldungen", { timeout: 30000 }, async () => {
  await imOrdner({ "s.js": "console.log('Oberfläche: http://127.0.0.1:1/?t=geheim123'); process.exit(1);" }, async (dir) => {
    const l = await teilStarten({ ordner: ".", befehl: "node s.js", weg: "web" }, dir);
    await assert.rejects(adresseFinden(l, { sekunden: 10 }), (e) => e.message.includes("?t=…") && !e.message.includes("geheim123"));
    await beenden(l.kind);
  });
});

test("Projekt beenden: auch was ein fertiges Start-Skript zurückließ", { skip: process.platform !== "win32" && "nur unter Windows", timeout: 60000 }, async () => {
  const port = await freierPort(), an = () => fetch(`http://127.0.0.1:${port}`).then(() => true, () => false);
  // Der Server endet notfalls selbst, falls das Beenden versagt.
  await imOrdner({ "s.js": `require("http").createServer((q, r) => r.end("ok")).listen(${port}, "127.0.0.1"); setTimeout(() => process.exit(), 40000);` }, async (dir) => {
    const l = await teilStarten({ ordner: ".", befehl: "start /b node s.js", weg: "web" }, dir);
    for (let i = 0; i < 60 && (l.kind.exitCode === null || !(await an())); i++) await new Promise((ok) => setTimeout(ok, 200));
    assert.notEqual(l.kind.exitCode, null, "Start-Skript ist fertig");
    assert.equal(await an(), true, "sein Programm läuft weiter");
    await beenden(l.kind);
    await new Promise((ok) => setTimeout(ok, 500));
    assert.equal(await an(), false, "zurückgelassenes Programm ist beendet");
  });
});
