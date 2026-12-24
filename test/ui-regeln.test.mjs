import test from "node:test";
import assert from "node:assert/strict";
import { auftragBauen, zugriffErlaubt, feedbackAuftrag, inProzent } from "../src/ui-regeln.mjs";

test("UI: nur erlaubte Aufträge, Eingaben werden geprüft", () => {
  assert.equal(auftragBauen("doctor").skript, "doctor.mjs");
  assert.deepEqual(auftragBauen("erkunden", { paket: "de.x.app", seriell: "emulator-5554", max: 99 }).argumente.slice(0, 4), ["--android", "de.x.app", "--seriell", "emulator-5554"]);
  assert.throws(() => auftragBauen("erkunden", { paket: "x; rm -rf /" }), /Ungültig/);
  assert.throws(() => auftragBauen("erkunden", { url: "javascript:alert(1)" }), /http/);
  assert.throws(() => auftragBauen("shell", {}), /Unbekannt/);
  assert.throws(() => auftragBauen("stelle", { url: "https://a", x: 120, y: 3 }), /Prozent/);
  assert.equal(auftragBauen("varianten", { urls: "https://a, https://b" }).argumente[1], "https://a,https://b");
  assert.throws(() => auftragBauen("varianten", { urls: "ftp://a" }), /http/);
  assert.ok(Number(auftragBauen("erkunden", { url: "https://a", max: 999 }).argumente[3]) <= 40);
});

test("UI: Zugriff nur von localhost mit Token", () => {
  const ok = { host: "127.0.0.1:4177", token: "abc", erwartet: "abc" };
  assert.ok(zugriffErlaubt(ok));
  assert.ok(!zugriffErlaubt({ ...ok, token: "x" }));
  assert.ok(!zugriffErlaubt({ ...ok, host: "boese.example" }));
  assert.ok(!zugriffErlaubt({ ...ok, herkunft: "https://boese.example" }));
  // Nur die eigene Seite: andere lokale Apps (anderer Port) dürfen trotz Cookie nichts steuern.
  assert.ok(zugriffErlaubt({ ...ok, herkunft: "http://127.0.0.1:4177" }));
  assert.ok(!zugriffErlaubt({ ...ok, herkunft: "http://127.0.0.1:3000" }));
  assert.ok(!zugriffErlaubt({ ...ok, host: "localhost:4177", herkunft: "http://127.0.0.1:4177" }));
  // Formulare von Seiten mit „Referrer-Policy: no-referrer“ schicken „null“: dann entscheidet Sec-Fetch-Site.
  assert.ok(zugriffErlaubt({ ...ok, herkunft: "null", seite: "same-origin" }));
  for (const seite of ["cross-site", "same-site", "none", undefined]) assert.ok(!zugriffErlaubt({ ...ok, herkunft: "null", seite }));
  assert.ok(!zugriffErlaubt({ ...ok, erwartet: "", token: "" }));
});

test("UI: Feedback-Auftrag und Prozent", () => {
  const t = feedbackAuftrag({ stelle: { selektor: "a > button", text: "Speichern", flaeche: { b: 10, h: 20 }, stil: {}, eltern: ["main"] }, text: "größer", quelle: "app" });
  assert.match(t, /a > button/); assert.match(t, /größer/); assert.match(t, /leifui_pruefen/);
  assert.deepEqual(inProzent(50, 100, 100, 200), { x: 50, y: 50 });
});

test("UI: Bericht-Auftrag", () => {
  const a = auftragBauen("bericht", { paket: "de.x.app", erkunden: true, anbieter: "gemini", zielprofil: "neobrutalismus" });
  assert.equal(a.skript, "bericht.mjs"); assert.ok(a.argumente.includes("--erkunden"));
  assert.ok(a.argumente.includes("--anbieter") && a.argumente.includes("gemini"));
  assert.ok(a.argumente.includes("--zielprofil") && a.argumente.includes("neobrutalismus"));
  assert.throws(() => auftragBauen("bericht", { paket: "a b" }), /Ungültig/);
  assert.throws(() => auftragBauen("bericht", { url: "https://a", anbieter: "evil" }), /KI-Anbieter/);
  assert.throws(() => auftragBauen("varianten", { ordner: "x", zielprofil: "bad;rm" }), /Designziel-Profil/);
});

test("UI: Synthese- und Trainieren-Aufträge", () => {
  assert.deepEqual(auftragBauen("synthese", {}), { skript: "synthese.mjs", argumente: [] });
  assert.deepEqual(auftragBauen("synthese", { url: "https://example.org" }), { skript: "synthese.mjs", argumente: ["--url", "https://example.org"] });
  assert.deepEqual(auftragBauen("synthese", { sitzung: true }), { skript: "synthese.mjs", argumente: ["--sitzung"] });
  assert.throws(() => auftragBauen("synthese", { url: "ftp://x" }), /http/);
  assert.deepEqual(auftragBauen("trainieren", {}), { skript: "trainieren.mjs", argumente: [] });
  assert.deepEqual(auftragBauen("datenschutz", {}), { skript: "datenschutz.mjs", argumente: [] });
  assert.deepEqual(auftragBauen("android", { paket: "com.android.settings", seriell: "emulator-5554" }), { skript: "android-pruefung.mjs", argumente: ["--paket", "com.android.settings", "--seriell", "emulator-5554"] });
  assert.deepEqual(auftragBauen("android", {}).argumente, ["--aktuell"]);
  assert.throws(() => auftragBauen("android", { paket: "x; echo y" }), /Ungültig/);
  assert.throws(() => auftragBauen("android", { seriell: "a b" }), /Ungültig/);
  const v = auftragBauen("varianten", { ordner: "entwuerfe", zielprofil: "ultra-minimal:70,verspielt:30", anbieter: "codex" });
  assert.ok(v.argumente.includes("--zielprofil") && v.argumente.includes("--anbieter") && v.argumente.includes("codex"));
  const vf = auftragBauen("varianten", { ordner: "entwuerfe", fortsetzen: true });
  assert.ok(vf.argumente.includes("--fortsetzen"));
  const vs = auftragBauen("varianten", { ordner: "entwuerfe", kern: "Kartenstapel, Maskottchen", anbieter: "auto", schweizer: true, runden: 3 });
  assert.ok(vs.argumente.includes("--kern") && vs.argumente.includes("--schweizer") && vs.argumente.includes("auto"));
  assert.equal(auftragBauen("bericht", { url: "https://example.org", anbieter: "claude,codex", kern: "Stapel" }).argumente.includes("claude,codex"), true);
});

test("UI: --auth Pfadprüfung lässt relative JSON zu und blockt Traversal", () => {
  const e = auftragBauen("erkunden", { url: "https://example.org", auth: ".leifui/auth.json" });
  assert.ok(e.argumente.includes("--auth") && e.argumente.includes(".leifui/auth.json"));
  assert.throws(() => auftragBauen("erkunden", { url: "https://example.org", auth: "../geheim.json" }), /Auth/);
  assert.throws(() => auftragBauen("stelle", { url: "https://example.org", x: 10, y: 10, auth: "nicht-json.txt" }), /Auth/);
});

test("UI: Prüfen mit Gerät/Aufgabe/Auth, Stelle mit Gerät, Windows und Anmelden", () => {
  const p = auftragBauen("pruefen", { url: "https://example.org", persona: "jonas-18", geraet: "desktop", aufgabe: "suche;kontakt", auth: ".leifui/auth.json" });
  assert.equal(p.skript, "testpersonen-browser-pruefung.mjs");
  assert.ok(p.argumente.includes("--geraet") && p.argumente.includes("desktop"));
  assert.ok(p.argumente.includes("--aufgabe") && p.argumente.includes("suche;kontakt"));
  assert.ok(p.argumente.includes("--auth") && p.argumente.includes(".leifui/auth.json"));
  assert.throws(() => auftragBauen("pruefen", { url: "https://example.org", geraet: "uhr" }), /Ungültiges Gerät/);

  const st = auftragBauen("stelle", { url: "https://example.org", x: 40, y: 60, geraet: "desktop" });
  assert.ok(st.argumente.includes("--geraet") && st.argumente.includes("desktop"));

  const wl = auftragBauen("windows", { liste: true });
  assert.deepEqual(wl, { skript: "windows-pruefung.mjs", argumente: ["--liste", "--json"] });
  const wt = auftragBauen("windows", { titel: "Editor" });
  assert.deepEqual(wt, { skript: "windows-pruefung.mjs", argumente: ["--titel", "Editor", "--json"] });
  assert.throws(() => auftragBauen("windows", {}), /Fenstertitel/);

  const an = auftragBauen("anmelden", { url: "https://example.org/login", auth: ".leifui/auth.json" });
  assert.deepEqual(an, { skript: "anmelden.mjs", argumente: ["--url", "https://example.org/login", "--auth", ".leifui/auth.json"] });
  assert.throws(() => auftragBauen("anmelden", { url: "ftp://example.org" }), /http/);
});
