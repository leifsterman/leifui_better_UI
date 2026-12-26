// LeifUI Projekt-Erkennung (reine Logik, ohne Dateizugriff): Sprachen, Teile und Startweg eines Projekts, auch gemischt.
// Geprüft wird immer die sichtbare Oberfläche. Die Sprache entscheidet nur, wie ein Teil startet und welcher Weg passt:
// web (Browser), android (adb), windows (UI Automation) oder keine (z. B. nur SQL).
import path from "node:path";

export const SPRACHEN = {
  Kotlin: ["kt", "kts"], Java: ["java", "jsp"], Dart: ["dart"], JavaScript: ["js", "mjs", "cjs", "jsx"], TypeScript: ["ts", "tsx", "mts", "cts"], "C#": ["cs", "cshtml", "razor", "xaml"],
  "C++": ["cpp", "cc", "cxx", "hpp", "hh", "hxx", "qml"], Python: ["py", "pyw", "ipynb"], R: ["r", "rmd"], Julia: ["jl"], Mojo: ["mojo", "🔥"], PHP: ["php"], Ruby: ["rb", "erb", "ru"], Go: ["go"], Rust: ["rs"], SQL: ["sql"],
};
const ENDUNG = new Map(Object.entries(SPRACHEN).flatMap(([s, e]) => e.map((x) => [x, s])));
const FREMD = /(^|\/)(node_modules|bower_components|vendor|third_party|build|dist|out|target|obj|\.[^/]+|__pycache__|venv|env|Pods|packrat|renv|coverage|tests?|__tests__|spec)(\/|$)/;

/** Gehört die Datei zum eigenen Code? (Abhängigkeiten, Bauergebnisse und Tests zählen nicht.) */
export const eigeneDatei = (datei) => !FREMD.test(path.posix.dirname(datei) === "." ? "" : `${path.posix.dirname(datei)}/`);
export const spracheVon = (datei) => ENDUNG.get(path.posix.extname(datei).slice(1).toLowerCase()) || null;

/** Sprachen nach Zahl der eigenen Dateien. */
export function sprachenZaehlen(dateien) {
  const n = {};
  for (const d of dateien.filter(eigeneDatei)) { const s = spracheVon(d); if (s) n[s] = (n[s] || 0) + 1; }
  return Object.entries(n).map(([sprache, anzahl]) => ({ sprache, anzahl })).sort((a, b) => b.anzahl - a.anzahl || a.sprache.localeCompare(b.sprache));
}

// Platzhalter in Startbefehlen: {port}, {datei} (relativ zum Teil), {modul} (Python: Datei ohne Endung).
const P = "{port}", py = (...a) => ["python", ...a];
/** Erkennung über Bau- und Paketdateien. test: Inhalt; ohne test genügt die Datei. fest: Port lässt sich nicht vorgeben. */
const BAU = [
  { datei: /^(build\.gradle(\.kts)?|settings\.gradle(\.kts)?)$/, test: /com\.android\.application|libs\.plugins\.android\.application/, name: "Android", weg: "android" },
  { datei: /^pubspec\.yaml$/, test: /sdk:\s*flutter/, name: "Flutter", sprache: "Dart", weg: "android", hinweis: "Flutter-Web zeichnet auf eine Fläche ohne prüfbare Elemente. Deshalb die Android- oder Windows-Fassung prüfen." },
  { datei: /^(pom\.xml|build\.gradle(\.kts)?)$/, test: /org\.openjfx|javafx|org\.jetbrains\.compose/, name: "JavaFX oder Compose Desktop", weg: "windows", jvm: "run" },
  { datei: /^(pom\.xml|build\.gradle(\.kts)?)$/, test: /org\.springframework\.boot/, name: "Spring Boot", weg: "web", port: 8080, jvm: "spring" },
  { datei: /^(pom\.xml|build\.gradle(\.kts)?)$/, test: /io\.quarkus/, name: "Quarkus", weg: "web", port: 8080, jvm: "quarkus" },
  { datei: /^(pom\.xml|build\.gradle(\.kts)?)$/, test: /io\.ktor|io\.javalin|io\.micronaut|com\.vaadin/, name: "JVM-Webserver", weg: "web", port: 8080, jvm: "run" },
  { datei: /\.csproj$/, test: /<Use(WPF|WindowsForms|Maui|WinUI)>\s*true|Avalonia/i, name: ".NET-Desktop", sprache: "C#", weg: "windows", start: ["dotnet", "run", "--project", "{datei}"] },
  { datei: /\.csproj$/, test: /Microsoft\.NET\.Sdk\.(Web|BlazorWebAssembly)/, name: "ASP.NET / Blazor", sprache: "C#", weg: "web", port: 5000, start: ["dotnet", "run", "--no-launch-profile", "--project", "{datei}", "--urls", `http://127.0.0.1:${P}`] },
  { datei: /^artisan$/, name: "Laravel", sprache: "PHP", weg: "web", port: 8000, start: ["php", "artisan", "serve", "--host=127.0.0.1", `--port=${P}`] },
  { datei: /^config\.ru$/, name: "Rails oder Rack", sprache: "Ruby", weg: "web", port: 3000, start: ["bundle", "exec", "rackup", "-o", "127.0.0.1", "-p", P] },
  { datei: /^manage\.py$/, test: /django/i, name: "Django", sprache: "Python", weg: "web", port: 8000, start: py("manage.py", "runserver", "--noreload", `127.0.0.1:${P}`) },
  { datei: /^tauri\.conf\.json$/, name: "Tauri", sprache: "Rust", weg: "windows" },
  { datei: /^Cargo\.toml$/, test: /^\s*(egui|eframe|iced|slint|gtk4?|druid|tauri)\b/m, name: "Rust-Desktop", sprache: "Rust", weg: "windows", start: ["cargo", "run"] },
  { datei: /^Cargo\.toml$/, test: /^\s*(axum|actix-web|rocket|warp|leptos|poem|salvo|tide|hyper|tiny_http)\b/m, name: "Rust-Webserver", sprache: "Rust", weg: "web", port: 3000, fest: true, start: ["cargo", "run"] },
  { datei: /^go\.mod$/, test: /fyne\.io|gioui\.org|wails/, name: "Go-Desktop", sprache: "Go", weg: "windows", start: ["go", "run", "."] },
  { datei: /^CMakeLists\.txt$/, test: /\bQt[56]?\b|wxWidgets|imgui|\bWIN32\b/i, name: "C++-Desktop (Qt, wx, Win32)", sprache: "C++", weg: "windows", hinweis: "Zuerst bauen, dann mit --start \"<programm>\" angeben." },
  { datei: /^(CMakeLists\.txt|vcpkg\.json|conanfile\.(txt|py))$/, test: /crow|drogon|httplib|oatpp|pistache|cppcms|Wt::/i, name: "C++-Webserver", sprache: "C++", weg: "web", port: 8080, fest: true, hinweis: "Zuerst bauen, dann mit --start \"<programm>\" angeben." },
];

/** Erkennung am Quelltext, wenn keine Baudatei den Teil beschreibt. */
const QUELLE = [
  { sprache: "Python", test: /\bimport streamlit\b|from streamlit/, name: "Streamlit", weg: "web", port: 8501, start: py("-m", "streamlit", "run", "{datei}", "--server.headless", "true", "--server.address", "127.0.0.1", "--server.port", P) },
  { sprache: "Python", test: /\bFastAPI\(/, name: "FastAPI", weg: "web", port: 8000, start: py("-m", "uvicorn", "{modul}:app", "--host", "127.0.0.1", "--port", P) },
  { sprache: "Python", test: /\bFlask\(/, name: "Flask", weg: "web", port: 5000, start: py("-m", "flask", "--app", "{datei}", "run", "--host", "127.0.0.1", "--port", P) },
  { sprache: "Python", test: /import (dash|gradio|nicegui)\b|from (dash|gradio|nicegui|bottle|aiohttp|http\.server|sanic|tornado)\b|import http\.server/, name: "Python-Webserver", weg: "web", port: 8000, fest: true, start: py("{datei}") },
  { sprache: "Python", test: /import (tkinter|customtkinter|wx|kivy)\b|from (tkinter|PyQt[56]|PySide[26]|kivy)\b/, name: "Python-Desktop", weg: "windows", start: py("{datei}") },
  { sprache: "R", test: /shinyApp\(|library\(shiny\)/, name: "Shiny", weg: "web", port: 3838, start: ["Rscript", "-e", `shiny::runApp('.', host='127.0.0.1', port=${P}, launch.browser=FALSE)`] },
  { sprache: "R", test: /httpuv::|library\(httpuv\)|plumber/, name: "R-Webserver", weg: "web", port: 8000, fest: true, start: ["Rscript", "{datei}"] },
  { sprache: "Julia", test: /using .*\b(Genie|Dash|HTTP|Oxygen|Sockets|Bonito|Pluto)\b/, name: "Julia-Webserver", weg: "web", port: 8000, fest: true, start: ["julia", "--project=.", "{datei}"] },
  { sprache: "Mojo", test: /lightbug_http|http\.server|Python\.import_module\("(flask|gradio|streamlit|http)/, name: "Mojo-Webserver", weg: "web", port: 8080, fest: true, start: ["mojo", "run", "{datei}"] },
  { sprache: "Ruby", test: /require ['"](sinatra|webrick|roda|hanami|socket)/, name: "Ruby-Webserver", weg: "web", port: 4567, fest: true, start: ["ruby", "{datei}"] },
  { sprache: "Go", test: /"net\/http"|gin-gonic|labstack\/echo|gofiber/, name: "Go-Webserver", weg: "web", port: 8080, fest: true, start: ["go", "run", "."] },
  { sprache: "Rust", test: /TcpListener::bind/, name: "Rust-Webserver", weg: "web", port: 3000, fest: true, start: ["cargo", "run"], braucht: /^Cargo\.toml$/ },
  { sprache: "Java", test: /com\.sun\.net\.httpserver|ServerSocket\(/, name: "Java-Webserver", weg: "web", port: 8080, fest: true, start: ["java", "{datei}"] },
  { sprache: "Java", test: /import javax\.swing|import java\.awt/, name: "Swing", weg: "windows", start: ["java", "{datei}"] },
  { sprache: "Dart", test: /HttpServer\.bind|package:shelf/, name: "Dart-Webserver", weg: "web", port: 8080, fest: true, start: ["dart", "run", "{datei}"] },
  { sprache: "TypeScript", test: /(from |require\()["'](node:)?(https?|express|fastify|hono|koa)["'][\s\S]*(createServer|listen|serve)\(/, name: "Node-Webserver", nurHaupt: true, weg: "web", port: 3000, fest: true, start: ["node", "{datei}"] },
  { sprache: "JavaScript", test: /(from |require\()["'](node:)?(https?|express|fastify|hono|koa)["'][\s\S]*(createServer|listen|serve)\(/, name: "Node-Webserver", nurHaupt: true, weg: "web", port: 3000, fest: true, start: ["node", "{datei}"] },
  { sprache: "C#", test: /using System\.Windows(\.Forms)?\s*;/, name: ".NET-Desktop", weg: "windows", hinweis: "Zuerst bauen (Visual Studio oder csc), dann mit --start \"<programm>\" angeben." },
  { sprache: "C++", test: /httplib\.h|crow\.h|crow_all\.h|drogon\/|<sys\/socket\.h>|<winsock2\.h>/, name: "C++-Webserver", weg: "web", port: 8080, fest: true, hinweis: "Zuerst bauen, dann mit --start \"<programm>\" angeben." },
  { sprache: "Kotlin", test: /embeddedServer\(|com\.sun\.net\.httpserver/, name: "Kotlin-Webserver", weg: "web", port: 8080, fest: true, hinweis: "Zuerst bauen, dann mit --start \"<programm>\" angeben." },
];
const JS_PORT = { next: 3000, nuxt: 3000, "react-scripts": 3000, "@angular/cli": 4200, astro: 4321, vite: 5173, "@sveltejs/kit": 5173, "@vue/cli-service": 8080 };
const HAUPT = /^(app|main|server|index|run|program)\./i;
const ordnerVon = (d) => (path.posix.dirname(d) === "." ? "" : path.posix.dirname(d));

/** Port aus dem Quelltext (Zahl nach „port“, „listen“, „bind“ oder „:“), sonst null. */
export function portAusText(text) {
  const m = String(text).match(/(?:127\.0\.0\.1|0\.0\.0\.0|localhost|::1?\]?)["']?\s*[:,]\s*(\d{4,5})\b/) || String(text).match(/(?:port|listen|bind|serversocket|inetsocketaddress)\w*["']?[^\n\d]{0,40}?(?:\d{1,3}(?:\.\d{1,3}){3}["':,\s]+)?(\d{4,5})\b/i) || String(text).match(/["':]:?(\d{4,5})["'\s]/);
  const n = Number(m?.[1]);
  return n >= 1024 && n <= 65535 ? n : null;
}

/** Aus package.json: Desktop (Electron, Tauri), Handy (React Native) oder Webserver mit Startskript. */
function ausPaket(text) {
  let p; try { p = JSON.parse(text); } catch { return null; }
  const abh = { ...p?.dependencies, ...p?.devDependencies }, skript = ["dev", "start", "serve"].find((s) => typeof p?.scripts?.[s] === "string");
  if (abh["react-native"] || abh.expo) return { name: "React Native", weg: "android" };
  if (abh.electron) return { name: "Electron", weg: "windows", start: skript ? ["npm", "run", skript] : null };
  // Tauri-Hülle: Das Startskript ruft „tauri (dev)“ auf und öffnet ein Windows-Fenster; eine bloße Erwähnung zählt nicht.
  if (skript && /(^|[;&|"']\s*|\b(?:npm run|npx|pnpm|yarn|bunx|cargo)\s+)tauri(\s+dev\b|\s*$)/.test(p.scripts[skript])) return { name: "Tauri", sprache: "Rust", weg: "windows", start: ["npm", "run", skript] };
  if (!skript) return null;
  const rahmen = Object.keys(JS_PORT).find((x) => abh[x]);
  return { name: rahmen || "Node", weg: "web", port: portAusText(p.scripts[skript]) || JS_PORT[rahmen] || 3000, fest: true, start: ["npm", "run", skript] };
}

const jvmStart = (art, bau, wrapper) => {
  const maven = bau === "pom.xml", werkzeug = maven ? (wrapper.mvnw ? "./mvnw" : "mvn") : wrapper.gradlew ? "./gradlew" : "gradle";
  const ziel = { spring: [maven ? "spring-boot:run" : "bootRun"], quarkus: [maven ? "quarkus:dev" : "quarkusDev"], run: [maven ? "exec:java" : "run"] }[art];
  return [werkzeug, ...ziel];
};

/**
 * Projekt beschreiben. dateien: relative Pfade mit „/“; inhalt(datei) → Text oder "".
 * → { sprachen, gemischt, teile: [{ ordner, name, sprache, weg, port, fest, start, hinweis, paket }], hinweise }
 */
export function projektBeschreiben(dateien, inhalt = () => "") {
  const eigene = dateien.filter((d) => eigeneDatei(d) || /(^|\/)src-tauri\/tauri\.conf\.json$/.test(d)), menge = new Set(eigene), sprachen = sprachenZaehlen(eigene), teile = [];
  const drin = (ordner, name) => menge.has(ordner ? `${ordner}/${name}` : name);
  const hauptsprache = (ordner, wahl) => sprachenZaehlen(eigene.filter((d) => !ordner || d.startsWith(`${ordner}/`))).find((s) => wahl.includes(s.sprache))?.sprache || wahl[0];
  const neu = (ordner, r, datei, sprache) => {
    if (teile.some((t) => t.ordner === ordner && (t.name === r.name || (t.sprache === sprache && t.weg === r.weg)))) return;
    const text = inhalt(datei), rel = path.posix.basename(datei);
    const start = r.jvm ? jvmStart(r.jvm, rel, { mvnw: drin(ordner, "mvnw"), gradlew: drin(ordner, "gradlew") }) : r.start || null;
    teile.push({ ordner: ordner || ".", name: r.name, sprache, weg: r.weg, port: r.weg === "web" ? (r.fest && !r.start?.includes("npm") && portAusText(text)) || r.port : null, fest: Boolean(r.fest || r.jvm),
      start: start?.map((x) => x.replace("{datei}", rel).replace("{modul}", rel.replace(/\.\w+$/, ""))) || null, hinweis: r.hinweis || "", ...(r.weg === "android" ? { paket: text.match(/applicationId\s*=?\s*["']([\w.]+)["']/)?.[1] || null } : {}) });
  };
  for (const d of eigene) {
    const name = path.posix.basename(d), ordner = ordnerVon(d);
    if (name === "package.json") { const r = ausPaket(inhalt(d)); if (r) neu(ordner, r, d, r.sprache || hauptsprache(ordner, ["TypeScript", "JavaScript"])); continue; }
    const r = BAU.find((b) => b.datei.test(name) && (!b.test || b.test.test(inhalt(d))));
    if (r) neu(ordner, r, d, r.sprache || hauptsprache(ordner, ["Kotlin", "Java"]));
  }
  // Die Hülle (package.json) ersetzt die Rust-Teile darin (src-tauri), sie startet alles.
  const huellen = teile.filter((t) => t.name === "Tauri" && t.start?.[0] === "npm").map((t) => t.ordner);
  const inHuelle = (ordner) => huellen.some((o) => { const src = o === "." ? "src-tauri" : `${o}/src-tauri`; return ordner === src || ordner.startsWith(`${src}/`); });
  for (let i = teile.length - 1; i >= 0; i--) if (teile[i].sprache === "Rust" && teile[i].start?.[0] !== "npm" && inHuelle(teile[i].ordner)) teile.splice(i, 1);
  // Quelltext: je Ordner und Sprache höchstens ein Teil, Hauptdateien zuerst; nichts doppelt, was eine Baudatei darüber schon erklärt.
  const nachRang = eigene.filter((d) => spracheVon(d)).sort((a, b) => Number(HAUPT.test(path.posix.basename(b))) - Number(HAUPT.test(path.posix.basename(a))) || a.split("/").length - b.split("/").length || a.localeCompare(b));
  for (const d of nachRang) {
    const sprache = spracheVon(d), ordner = ordnerVon(d), text = inhalt(d), r = text && QUELLE.find((q) => q.sprache === sprache && (!q.nurHaupt || HAUPT.test(path.posix.basename(d))) && q.test.test(text));
    if (!r) continue;
    const js = (s) => (s === "TypeScript" ? "JavaScript" : s);
    if (teile.some((t) => js(t.sprache) === js(sprache) && (t.ordner === "." || ordner === t.ordner || ordner.startsWith(`${t.ordner}/`)))) continue;
    let ort = ordner;
    if (r.braucht || sprache === "Go") { while (ort && !drin(ort, sprache === "Go" ? "go.mod" : "Cargo.toml")) ort = ordnerVon(ort); if (r.braucht && !drin(ort, "Cargo.toml")) continue; if (sprache === "Go" && !drin(ort, "go.mod")) { neu(ordner, { ...r, start: ["go", "run", "{datei}"] }, d, sprache); continue; } if (sprache === "Go" && ordner !== ort) { neu(ort, { ...r, start: ["go", "run", `./${path.posix.relative(ort, ordner)}`] }, d, sprache); continue; } }
    neu(ort, r, d, sprache);
  }
  // Schlichtes PHP ohne Rahmen: eingebauter Server im Ordner der index.php (public/ bevorzugt).
  if (!teile.some((t) => t.sprache === "PHP")) {
    const index = eigene.filter((d) => /(^|\/)index\.php$/.test(d)).sort((a, b) => Number(/public\/index/.test(b)) - Number(/public\/index/.test(a)) || a.length - b.length)[0];
    if (index) neu(ordnerVon(index), { name: "PHP", weg: "web", port: 8000, start: ["php", "-S", `127.0.0.1:${P}`] }, index, "PHP");
  }
  // Statische Seiten: was leifui.json („lokal“) nennt, sonst eine index.html, die kein Teil schon zeigt.
  const lokal = (() => { try { return JSON.parse(inhalt("leifui.json")).lokal; } catch { return null; } })();
  const ordnerLokal = typeof lokal?.ordner === "string" ? path.posix.normalize(lokal.ordner.replaceAll("\\", "/")).replace(/\/$/, "") : null;
  const statisch = (ordner, name, extra = {}) => teile.push({ ordner: ordner || ".", name, sprache: "HTML", weg: "web", port: null, fest: false, start: null, hinweis: "", statisch: true, ...extra });
  const draussen = Boolean(ordnerLokal) && (ordnerLokal === ".." || ordnerLokal.startsWith("../") || path.posix.isAbsolute(ordnerLokal) || /^[a-z]:/i.test(ordnerLokal));
  const startPfade = [].concat(lokal?.start || []).filter((p) => typeof p === "string" && p); // auch ein einzelner Text
  if (ordnerLokal && !draussen) statisch(ordnerLokal === "." ? "" : ordnerLokal, "Statische Seite (leifui.json)", { profil: true, seiten: lokal.seiten || {}, pfade: startPfade.length ? startPfade : ["/"] });
  else {
    // Ein Teil im Projektordner zeigt auch seine Unterordner; ein eigenes frontend/ oder client/ neben einem
    // Server in einer anderen Sprache ist aber eine eigene Oberfläche.
    const eigeneSeite = (o) => /^(frontend|client)(\/|$)/.test(o);
    const imTeil = (o) => teile.some((t) => (t.ordner === "." ? !eigeneSeite(o) || /Script$/.test(t.sprache) : o === t.ordner || o.startsWith(`${t.ordner}/`)));
    const RANG = ["", "public", "www", "site", "web", "frontend", "src", "docs"];
    const rang = (o) => (RANG.includes(o) ? RANG.indexOf(o) : RANG.length + o.split("/").length);
    const index = eigene.filter((d) => /(^|\/)index\.html$/.test(d) && !/(^|\/)(templates|static)\//.test(d) && !imTeil(ordnerVon(d)) && !/\{\{|<%/.test(inhalt(d)))
      .sort((a, b) => rang(ordnerVon(a)) - rang(ordnerVon(b)) || a.localeCompare(b))[0];
    if (index) statisch(ordnerVon(index), "Statische Seite", { seiten: {}, pfade: ["/"] });
  }
  const hinweise = [], mit = new Set(teile.map((t) => t.sprache));
  if (teile.some((t) => t.statisch)) mit.add("JavaScript").add("TypeScript");
  if (draussen) hinweise.push(`leifui.json „lokal.ordner“ (${lokal.ordner}) liegt außerhalb des Projekts und wird nicht ausgeliefert.`);
  if (sprachen.some((s) => s.sprache === "SQL")) hinweise.push(`SQL hat keine eigene Oberfläche. Geprüft wird die App, die die Daten zeigt; ihre Datenbank muss laufen${teile.length ? "" : " (hier wurde keine App gefunden)"}.`);
  const ohne = sprachen.filter((s) => s.sprache !== "SQL" && !mit.has(s.sprache) && !(s.sprache === "JavaScript" && mit.has("TypeScript"))).map((s) => s.sprache);
  if (ohne.length) hinweise.push(`Ohne eigenen Startweg gefunden: ${ohne.join(", ")}. Ist das eine App, mit --start "<befehl>" oder --url angeben; sonst wird der Code über den Teil geprüft, der ihn nutzt.`);
  // Hintergrunddienste zuerst starten, Oberflächen (JavaScript/TypeScript) zuletzt.
  const spaet = (t) => Number(/Script$/.test(t.sprache));
  teile.sort((a, b) => spaet(a) - spaet(b));
  return { sprachen, gemischt: sprachen.length > 1, teile, hinweise };
}

/**
 * „--start <befehl>“ in die Teile einsetzen: an den gewählten Teil (--teil), sonst an den, dem der Start fehlt.
 * Eine statische Seite wird dabei ersetzt, damit wirklich der Befehl läuft (im Projektordner).
 */
export function mitEigenemStart(p, teile, { start, port = null, teil = null }) {
  const v = teil ? teile[0] : p.teile.find((t) => !t.start && !t.statisch && t.weg !== "android") || (p.teile.length === 1 && p.teile[0].weg !== "android" ? p.teile[0] : null);
  const basis = v && !v.statisch ? v : { ordner: ".", name: "Eigener Start", sprache: p.sprachen[0]?.sprache || "Befehl", weg: "web" };
  const eigen = { ...basis, befehl: start, fest: true, ...(port ? { port: Number(port), weg: "web" } : {}) };
  return v ? teile.map((t) => (t === v ? eigen : t)) : [eigen];
}

/** Adressen des eigenen Rechners aus der Ausgabe eines Servers (Farbcodes entfernt); fremde Rechner zählen nie. */
export function adressenAusAusgabe(text) {
  const klar = String(text).replace(/\u001b\[[\d;]*m/g, "");
  return [...new Set([...klar.matchAll(/(https?):\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1?\]):(\d{2,5})(?!\d)([^\s"'<>`]*)/g)].map(([, art, host, port, rest]) => {
    const basis = `${art}://${host === "0.0.0.0" || host === "[::]" ? "127.0.0.1" : host}:${port}`, pfad = rest.replace(/[).,;:!?\]]+$/, "");
    // Manche Oberflächen lassen nur mit dem ausgegebenen Zugangs-Token hinein. Nur Pfad, Abfrage oder Anker dürfen folgen:
    // „localhost:8080@fremd.example“ wäre sonst ein fremder Rechner.
    return /^[/?#]/.test(pfad) && mitToken(pfad) ? basis + pfad : basis;
  }))];
}
export const mitToken = (url) => /[?&](t|token|access_token|key)=[^&#]/i.test(url);
/** Für Berichte und Meldungen: Zugangs-Schlüssel und Passwörter in Adressen unkenntlich. */
export const ohneToken = (url) => String(url)
  .replace(/([?&#](?:t|key|sig|[^=&#\s]*(?:token|secret|passw|signature|api[-_]?key|auth(?!or)|jwt)[^=&#\s]*)=)[^&#\s]+/gi, "$1…")
  .replace(/(\/\/)[^/\s?#@]+@/g, "$1…@");

const WEG_NAME = { web: "Browser", android: "Android-Gerät", windows: "Windows-Fenster" };
export function projektText({ sprachen, teile, hinweise }, { eigenerStart = false } = {}) {
  const z = [`Sprachen: ${sprachen.map((s) => `${s.sprache} (${s.anzahl})`).join(", ") || "keine der unterstützten gefunden"}`, ""];
  teile.forEach((t, i) => z.push(`${i + 1}. ${t.name} · ${t.sprache} · ${t.ordner} → ${WEG_NAME[t.weg]}`, `   Start: ${t.statisch ? "LeifUI liefert den Ordner selbst aus" : t.start ? t.start.join(" ").replace(P, t.port) : "von Hand"}${t.port ? ` (Port ${t.port})` : ""}`, ...(t.hinweis ? [`   ${t.hinweis}`] : [])));
  if (!teile.length && !eigenerStart) z.push("Keine startbare Oberfläche erkannt. Mit --url <adresse> oder --start \"<befehl>\" selbst angeben.");
  return [...z, ...(hinweise.length ? ["", ...hinweise.map((h) => `Hinweis: ${h}`)] : [])].join("\n");
}

/** Prozessnummern, die vom eigenen Startprozess abstammen. Wiederverwendete Nummern scheiden über die Startzeit aus. */
export function nachfahren(prozesse, bekannt, abMs) {
  const set = new Set(bekannt); let neu = true;
  while (neu) { neu = false; for (const p of prozesse) if (!set.has(p.pid) && set.has(p.eltern) && p.start >= abMs) { set.add(p.pid); neu = true; } }
  return set;
}

/**
 * Gehört ein seit dem Start entstandener Prozess zu diesem Lauf? Ja, wenn seine Elternkette bei LeifUI endet oder
 * abreißt (verwaist), bevor sie ein älteres, laufendes Programm erreicht (Terminal, IDE, Dienst).
 */
export function ausDiesemLauf(prozesse, pid, leifui, abMs) {
  const nach = new Map(prozesse.map((p) => [p.pid, p]));
  let p = nach.get(pid);
  for (const gesehen = new Set(); p && p.start >= abMs && !gesehen.has(p.pid);) {
    gesehen.add(p.pid);
    if (p.eltern === leifui) return true;
    const eltern = nach.get(p.eltern);
    if (!eltern || eltern.start > p.start) return true; // Elternteil beendet, seine Nummer evtl. neu vergeben
    p = eltern;
  }
  return false;
}

/** Tipp, wenn ein Start scheitert: häufige Ursachen, die die Programmausgabe nicht klar nennt. */
export function startTipp({ befehl = null, start = null, ausgabe = "", da = () => false, abhaengig = false, module = true, trenner = "./" }) {
  const python = ausgabe.match(/ModuleNotFoundError: No module named '([\w.-]+)'/)?.[1];
  if (python) return `Tipp: Python-Paket „${python.split(".")[0]}“ fehlt, zuerst installieren (pip install -r requirements.txt).`;
  if (!/nicht gefunden|not found|is not recognized|falsch geschrieben|ENOENT|Cannot find (module|package)/i.test(ausgabe)) return "";
  if (befehl) {
    const erstes = befehl.trim().split(/\s+/)[0].replace(/^"(.*)"$/, "$1");
    const datei = [erstes, `${erstes}.exe`].find((d) => !/[\\/]/.test(d) && da(d));
    if (datei) return `Tipp: „${datei}“ liegt im Ordner, mit Pfad angeben: --start "${trenner}${datei}"`;
  }
  if (["npm", "pnpm", "yarn", "bun"].includes(start?.[0]) && abhaengig && !module) return `Tipp: Abhängigkeiten fehlen, zuerst „${start[0]} install“ ausführen.`;
  return "";
}
