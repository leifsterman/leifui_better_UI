import test from "node:test";
import assert from "node:assert/strict";
import { SPRACHEN, adressenAusAusgabe, eigeneDatei, nachfahren, portAusText, projektBeschreiben, projektText, spracheVon } from "../src/projekt-regeln.mjs";

const von = (o) => projektBeschreiben(Object.keys(o), (d) => o[d] ?? "");
const teil = (o) => von(o).teile[0];
const pkg = (scripts, dependencies = {}) => JSON.stringify({ scripts, dependencies });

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
