import test from "node:test";
import assert from "node:assert/strict";
import { SPRACHEN, adressenAusAusgabe, eigeneDatei, nachfahren, portAusText, projektBeschreiben, projektText, spracheVon, startTipp, ohneToken, mitEigenemStart, ausDiesemLauf } from "../src/projekt-regeln.mjs";

const von = (o) => projektBeschreiben(Object.keys(o), (d) => o[d] ?? "");
const teil = (o) => von(o).teile[0];
const pkg = (scripts, dependencies = {}) => JSON.stringify({ scripts, dependencies });

test("Prozesskette: nur Verwaistes oder von LeifUI Gestartetes gehört zum Lauf", () => {
  const p = [
    { pid: 1, eltern: 0, start: 100 }, // LeifUI
    { pid: 2, eltern: 0, start: 50 }, // Terminal der Person
    { pid: 3, eltern: 2, start: 1500 }, // ihr Server, während des Laufs gestartet
    { pid: 4, eltern: 0, start: 10 }, { pid: 5, eltern: 4, start: 1400 }, { pid: 6, eltern: 5, start: 1450 }, // neues Terminal
    { pid: 10, eltern: 1, start: 1100 }, { pid: 11, eltern: 10, start: 1200 }, // Start-Programm und sein Kind
    { pid: 12, eltern: 999, start: 1300 }, // Zwischenprozess beendet
    { pid: 13, eltern: 12, start: 1320 },
    { pid: 20, eltern: 2, start: 2000 }, { pid: 21, eltern: 20, start: 1200 }, // Elternnummer neu vergeben
    { pid: 30, eltern: 2, start: 900 }, // schon vor dem Start da
  ];
  const lauf = (pid) => ausDiesemLauf(p, pid, 1, 1000);
  assert.deepEqual([3, 6, 30, 404].map(lauf), [false, false, false, false]);
  assert.deepEqual([10, 11, 12, 13, 21].map(lauf), [true, true, true, true, true]);
});

test("Projekt: alle 16 Sprachen werden an der Endung erkannt", () => {
  const n = ["Kotlin", "Java", "Dart", "JavaScript", "TypeScript", "C#", "C++", "Python", "R", "Julia", "Mojo", "PHP", "Ruby", "Go", "Rust", "SQL"];
  assert.deepEqual(Object.keys(SPRACHEN).sort(), n.sort());
  for (const [s, e] of Object.entries(SPRACHEN)) for (const x of e) assert.equal(spracheVon(`a/b.${x}`), s);
  assert.equal(spracheVon("a/B.R"), "R"); assert.equal(spracheVon("README.md"), null);
});

test("Projekt: je Sprache der passende Weg und Startbefehl", () => {
  const faelle = [
    [{ "app/build.gradle.kts": 'plugins { id("com.android.application") }\nandroid { defaultConfig { applicationId = "de.beispiel.app" } }', "app/src/main/java/A.kt": "" }, "Kotlin", "android", null],
    [{ "build.gradle.kts": 'id("org.springframework.boot")', gradlew: "", "src/main/kotlin/A.kt": "" }, "Kotlin", "web", "./gradlew bootRun"],
    [{ "pom.xml": "<groupId>org.springframework.boot</groupId>", "src/main/java/A.java": "" }, "Java", "web", "mvn spring-boot:run"],
    [{ "Main.java": "import javax.swing.*;" }, "Java", "windows", "java Main.java"],
    [{ "pubspec.yaml": "dependencies:\n  flutter:\n    sdk: flutter", "lib/main.dart": "" }, "Dart", "android", null],
    [{ "bin/server.dart": "await HttpServer.bind('127.0.0.1', 9090);" }, "Dart", "web", "dart run server.dart"],
    [{ "package.json": pkg({ dev: "vite --port 4000" }, { vite: "5" }), "src/a.js": "" }, "JavaScript", "web", "npm run dev"],
    [{ "server.ts": 'import http from "node:http"; http.createServer(f).listen(3100)' }, "TypeScript", "web", "node server.ts"],
    [{ "Web.csproj": '<Project Sdk="Microsoft.NET.Sdk.Web">', "Program.cs": "" }, "C#", "web", "dotnet run --no-launch-profile --project Web.csproj --urls http://127.0.0.1:{port}"],
    [{ "App.csproj": "<UseWPF>true</UseWPF>", "A.cs": "" }, "C#", "windows", "dotnet run --project App.csproj"],
    [{ "CMakeLists.txt": "find_package(Qt6 REQUIRED)", "main.cpp": "" }, "C++", "windows", null],
    [{ "main.cpp": '#include "httplib.h"\nsvr.listen("0.0.0.0", 8088);' }, "C++", "web", null],
    [{ "app.py": "app = Flask(__name__)" }, "Python", "web", "python -m flask --app app.py run --host 127.0.0.1 --port {port}"],
    [{ "main.py": "app = FastAPI()" }, "Python", "web", "python -m uvicorn main:app --host 127.0.0.1 --port {port}"],
    [{ "manage.py": "import django", "a/views.py": "" }, "Python", "web", "python manage.py runserver --noreload 127.0.0.1:{port}"],
    [{ "gui.py": "import tkinter as tk" }, "Python", "windows", "python gui.py"],
    [{ "app.R": "library(shiny)\nshinyApp(ui, server)" }, "R", "web", "Rscript -e shiny::runApp('.', host='127.0.0.1', port={port}, launch.browser=FALSE)"],
    [{ "app.jl": "using Genie\nup(8001)" }, "Julia", "web", "julia --project=. app.jl"],
    [{ "main.mojo": "from lightbug_http import *" }, "Mojo", "web", "mojo run main.mojo"],
    [{ artisan: "", "app/A.php": "", "public/index.php": "" }, "PHP", "web", "php artisan serve --host=127.0.0.1 --port={port}"],
    [{ "public/index.php": "<?php" }, "PHP", "web", "php -S 127.0.0.1:{port}"],
    [{ "config.ru": "", "a.rb": "" }, "Ruby", "web", "bundle exec rackup -o 127.0.0.1 -p {port}"],
    [{ "go.mod": "module x", "cmd/web/main.go": 'import "net/http"\nhttp.ListenAndServe(":8090", nil)' }, "Go", "web", "go run ./cmd/web"],
    [{ "Cargo.toml": '[dependencies]\naxum = "0.7"', "src/main.rs": "" }, "Rust", "web", "cargo run"],
  ];
  for (const [o, sprache, weg, start] of faelle) {
    const t = teil(o); assert.ok(t, JSON.stringify(o));
    assert.deepEqual([t.sprache, t.weg, t.start?.join(" ") ?? null], [sprache, weg, start], JSON.stringify(o));
  }
  assert.equal(teil(faelle[0][0]).paket, "de.beispiel.app"); assert.equal(teil(faelle[6][0]).port, 4000);
});

test("Projekt: Mischung aus React, Go, Python und SQL ergibt alle Teile, Oberfläche zuletzt", () => {
  const p = von({ "web/package.json": pkg({ dev: "vite" }, { vite: "5" }), "web/src/App.tsx": "", "api/go.mod": "module api", "api/main.go": 'import "net/http"\nhttp.ListenAndServe(":8090", nil)', "ki/main.py": "app = FastAPI()", "db/schema.sql": "", "web/node_modules/x/index.js": 'require("express")' });
  assert.ok(p.gemischt); assert.deepEqual(p.sprachen.map((s) => s.sprache).sort(), ["Go", "Python", "SQL", "TypeScript"]);
  assert.deepEqual(p.teile.map((t) => t.sprache).sort(), ["Go", "Python", "TypeScript"]); assert.equal(p.teile.at(-1).sprache, "TypeScript");
  assert.equal(p.teile.find((t) => t.sprache === "Go").port, 8090);
  assert.match(p.hinweise.join(), /SQL hat keine eigene Oberfläche/); assert.match(projektText(p), /Browser/);
});

test("Projekt: nur SQL oder nur Bibliothek ergibt keinen Teil, aber einen klaren Hinweis", () => {
  assert.equal(von({ "a.sql": "" }).teile.length, 0); assert.match(projektText(von({ "a.sql": "" })), /keine App gefunden/);
  assert.match(projektText(von({ "lib.mojo": "fn f(): pass" })), /Ohne eigenen Startweg gefunden: Mojo/);
  // Hilfsskripte, die nebenbei einen Server öffnen, sind keine App.
  assert.equal(von({ "src/pruefung.mjs": 'import http from "node:http"; http.createServer(f).listen(3000)' }).teile.length, 0);
  assert.ok(!eigeneDatei("web/node_modules/a.js") && !eigeneDatei(".venv/x.py") && eigeneDatei("bin/server.dart"));
});

test("Projekt: Port aus dem Quelltext, Adressen nur vom eigenen Rechner", () => {
  assert.equal(portAusText('app.listen(3456, () => {})'), 3456); assert.equal(portAusText('ListenAndServe("127.0.0.1:8090")'), 8090); assert.equal(portAusText("TcpListener::bind(\"0.0.0.0:7001\")"), 7001); assert.equal(portAusText('HTTPServer(("127.0.0.1", 48123), H)'), 48123); assert.equal(portAusText("x = 12"), null);
  assert.deepEqual(adressenAusAusgabe("Local: \u001b[36mhttp://localhost:\u001b[1m5173\u001b[22m/ Network: http://192.168.0.5:5173 http://0.0.0.0:80 https://boese.test:443 http://localhost.boese.test:81"), ["http://localhost:5173", "http://127.0.0.1:80"]);
});

test("Projekt: nur Fenster des selbst gestarteten Programms zählen, nie fremde", () => {
  const p = [{ pid: 11, eltern: 10, start: 500 }, { pid: 12, eltern: 11, start: 600 }, { pid: 90, eltern: 1, start: 700 }, { pid: 13, eltern: 10, start: 5 }];
  assert.deepEqual([...nachfahren(p, [10], 400)].sort(), [10, 11, 12]);
  assert.deepEqual([...nachfahren([{ pid: 14, eltern: 12, start: 900 }], [10, 11, 12], 400)].sort(), [10, 11, 12, 14]);
});

test("Projekt: statische Seiten, auch aus leifui.json, aber nicht neben dem Server, der sie zeigt", () => {
  assert.deepEqual(teil({ "index.html": "<h1>Hallo</h1>", "app.js": "" }), { ordner: ".", name: "Statische Seite", sprache: "HTML", weg: "web", port: null, fest: false, start: null, hinweis: "", statisch: true, seiten: {}, pfade: ["/"] });
  assert.equal(teil({ "src/index.html": "x", "docs/index.html": "y", "public/index.html": "z" }).ordner, "public");
  const profil = teil({ "leifui.json": JSON.stringify({ lokal: { ordner: "anwendung", start: ["/start"], seiten: { "/start": "a.html" } } }), "anwendung/a.html": "" });
  assert.equal(profil.ordner, "anwendung"); assert.equal(profil.profil, true); assert.deepEqual(profil.pfade, ["/start"]);
  // Ein einzelner Pfad als Text oder Unsinn in „start“ darf nicht zeichenweise gelesen werden.
  const start = (wert) => teil({ "leifui.json": JSON.stringify({ lokal: { ordner: "w", start: wert } }), "w/a.html": "" }).pfade;
  assert.deepEqual(start("/a.html"), ["/a.html"]);
  assert.deepEqual(start([3, "", null]), ["/"]);
  for (const ordner of ["../weg", "/etc", "C:/Users", "c:\\daten"]) {
    const p = von({ "leifui.json": JSON.stringify({ lokal: { ordner } }), "a.sql": "" });
    assert.equal(p.teile.length, 0, `außerhalb des Projekts nie: ${ordner}`); assert.ok(p.hinweise.some((h) => /außerhalb/.test(h)), ordner);
  }
  assert.ok(!von({ "package.json": pkg({ dev: "vite" }, { vite: "5" }), "index.html": "<div id=app></div>" }).teile.some((t) => t.statisch), "der Vite-Server zeigt die index.html");
  assert.equal(von({ "templates/index.html": "<h1>{{ titel }}</h1>" }).teile.length, 0);
  assert.match(projektText(von({ "index.html": "x" })), /LeifUI liefert den Ordner selbst aus/);
});

test("Projekt: Tauri-Hülle startet ein Windows-Fenster, .NET ohne Projektdatei wird erkannt", () => {
  const p = von({ "desktop/package.json": pkg({ dev: "tauri dev" }), "desktop/src-tauri/tauri.conf.json": "{}", "desktop/src-tauri/Cargo.toml": '[dependencies]\ntauri = "2"', "desktop/src-tauri/src/main.rs": "fn main() {}" });
  assert.deepEqual(p.teile.map((t) => [t.name, t.sprache, t.weg, t.start?.join(" ")]), [["Tauri", "Rust", "windows", "npm run dev"]]);
  assert.deepEqual([teil({ "App.cs": "using System.Windows.Forms;\nclass A : Form {}" }).name, teil({ "App.cs": "using System.Windows;\nclass A {}" }).weg], [".NET-Desktop", "windows"]);
});

test("Projekt: Tipps bei gescheitertem Start", () => {
  const da = (n) => n === "server.exe";
  assert.match(startTipp({ befehl: "server.exe", ausgabe: 'Der Befehl "server.exe" ist entweder falsch geschrieben oder', da, trenner: ".\\" }), /--start "\.\\server\.exe"/);
  assert.match(startTipp({ befehl: "server", ausgabe: "sh: server: not found", da }), /\.\/server\.exe/);
  assert.equal(startTipp({ befehl: "./server.exe", ausgabe: "not found", da }), "");
  assert.match(startTipp({ start: ["npm", "run", "dev"], ausgabe: '"tauri" is not recognized', abhaengig: true, module: false }), /npm install/);
  assert.equal(startTipp({ start: ["npm", "run", "dev"], ausgabe: '"tauri" is not recognized', abhaengig: true, module: true }), "");
  assert.match(startTipp({ ausgabe: "ModuleNotFoundError: No module named 'flask.cli'" }), /„flask“ fehlt/);
  assert.equal(startTipp({ start: ["npm", "start"], ausgabe: "EADDRINUSE", abhaengig: true, module: false }), "");
});

test("Projekt: Zugangs-Token in der Server-Adresse bleiben erhalten und werden in Berichten geschwärzt", () => {
  assert.deepEqual(adressenAusAusgabe("Oberfläche: http://127.0.0.1:4177/?t=abc123 (nur hier)."), ["http://127.0.0.1:4177/?t=abc123"]);
  assert.deepEqual(adressenAusAusgabe("Jupyter: http://localhost:8888/tree?token=ff00."), ["http://localhost:8888/tree?token=ff00"]);
  assert.equal(ohneToken("http://127.0.0.1:4177/?t=abc123&x=1"), "http://127.0.0.1:4177/?t=…&x=1");
  assert.equal(ohneToken("http://a/?sort=t"), "http://a/?sort=t");
  assert.equal(ohneToken("http://a/#id_token=abc&x=1"), "http://a/#id_token=…&x=1");
  assert.equal(ohneToken("http://a/?X-Amz-Signature=ab&client_secret=cd&author=eva"), "http://a/?X-Amz-Signature=…&client_secret=…&author=eva");
  assert.equal(ohneToken("http://ghp_abc@a/x http://u:p@a/"), "http://…@a/x http://…@a/");
  // Nichts nach dem Port darf aus der eigenen Adresse eine fremde machen.
  for (const rest of ["@fremd.example/?t=x", "\\@fremd.example/?t=x", ".fremd.example/?t=x"]) assert.deepEqual(adressenAusAusgabe(`http://localhost:8080${rest}`), ["http://localhost:8080"], rest);
});

test("Projekt: Erwähnung von tauri ist keine Hülle, eigene Server und Frontends bleiben", () => {
  const web = projektBeschreiben(["package.json"], () => JSON.stringify({ scripts: { dev: "vite --config tauri.conf.js" }, devDependencies: { vite: "6" } }));
  assert.deepEqual(web.teile.map((t) => t.weg), ["web"]);
  const inhalte = { "package.json": JSON.stringify({ scripts: { dev: "tauri dev" } }), "src-tauri/Cargo.toml": '[dependencies]\ntauri = "2"', "server/Cargo.toml": '[dependencies]\naxum = "0.8"' };
  const tauri = projektBeschreiben(Object.keys(inhalte), (d) => inhalte[d] || "");
  assert.deepEqual(tauri.teile.map((t) => [t.ordner, t.name]).sort(), [[".", "Tauri"], ["server", "Rust-Webserver"]]);
  const zwei = projektBeschreiben(["app.py", "frontend/index.html"], (d) => (d === "app.py" ? "from flask import Flask\napp = Flask(__name__)\napp.run()\n" : "<h1>x</h1>"));
  assert.ok(zwei.teile.some((t) => t.statisch && t.ordner === "frontend"), JSON.stringify(zwei.teile));
});

test("--start ersetzt auch eine reine statische Seite, damit der Befehl wirklich läuft", () => {
  const p = projektBeschreiben(["index.html", "server.rb"], () => "");
  assert.deepEqual(p.teile.map((t) => Boolean(t.statisch)), [true]);
  const [t] = mitEigenemStart(p, p.teile, { start: "ruby server.rb", port: "4567" });
  assert.deepEqual({ statisch: t.statisch, ordner: t.ordner, befehl: t.befehl, port: t.port, weg: t.weg }, { statisch: undefined, ordner: ".", befehl: "ruby server.rb", port: 4567, weg: "web" });
  assert.equal(mitEigenemStart(p, p.teile, { start: "x", teil: "1" })[0].befehl, "x");
});
