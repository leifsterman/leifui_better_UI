import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { request } from "node:http";
import os from "node:os";
import path from "node:path";
import { ordnerImProjekt, statischServer } from "../src/statisch-server.mjs";

const kopf = (port, pfad) => new Promise((ok, no) => request({ host: "127.0.0.1", port, path: pfad }, (a) => { a.resume(); ok(a); }).on("error", no).end());
const weiter = async (port, pfad) => { const a = await kopf(port, pfad); return [a.statusCode, a.headers.location]; };
const typ = async (port, pfad) => (await kopf(port, pfad)).headers["content-type"];
const holen = (port, pfad, headers = {}) => new Promise((ok, no) => request({ host: "127.0.0.1", port, path: pfad, headers }, (a) => { let t = ""; a.on("data", (d) => (t += d)); a.on("end", () => ok([a.statusCode, t])); }).on("error", no).end());

test("Statischer Server: nur der Ordner, mit Seiten-Zuordnung und Unterordnern", async () => {
  const basis = await mkdtemp(path.join(os.tmpdir(), "leifui-statisch-"));
  await mkdir(path.join(basis, "web", "unter"), { recursive: true });
  await writeFile(path.join(basis, "geheim.txt"), "außerhalb");
  await writeFile(path.join(basis, "web", "index.html"), "start");
  await writeFile(path.join(basis, "web", "unter", "index.html"), "unter");
  await writeFile(path.join(basis, "web", "a.html"), "a");
  const server = await statischServer(path.join(basis, "web"), { "/start": "a.html" });
  try {
    const { port } = server.address();
    assert.equal(server.address().address, "127.0.0.1");
    assert.deepEqual(await holen(port, "/"), [200, "start"]);
    assert.deepEqual(await holen(port, "/unter/"), [200, "unter"]);
    assert.deepEqual(await holen(port, "/start"), [200, "a"]);
    // Ordner ohne Schrägstrich wird weitergeleitet, sonst stimmen relative Adressen der Seite nicht.
    assert.deepEqual(await weiter(port, "/unter?a=1"), [301, "/unter/?a=1"]);
    assert.deepEqual(await weiter(port, "//unter"), [301, "/unter/"]);
    // Ein Ordner als Startseite: weiter zum Ordner selbst, nie auf „//“ (das wäre ein fremder Rechner).
    const start = await statischServer(path.join(basis, "web"), { "/": "unter", "/alt": "unter" });
    try {
      assert.deepEqual(await weiter(start.address().port, "/"), [301, "/unter/"]);
      assert.deepEqual(await weiter(start.address().port, "/alt?x=1"), [301, "/unter/?x=1"]);
    } finally { start.close(); start.closeAllConnections(); }
    await writeFile(path.join(basis, "web", "m.wasm"), "");
    assert.equal((await typ(port, "/m.wasm")), "application/wasm");
    for (const boese of ["/../geheim.txt", "/%2e%2e/geheim.txt", "/..%2fgeheim.txt", "/..%5cgeheim.txt", "/unter/..%2f..%2fgeheim.txt", "/%c0%ae%c0%ae/geheim.txt"]) {
      const [status, text] = await holen(port, boese);
      assert.ok(status >= 400 && !text.includes("außerhalb"), `${boese} → ${status}`);
    }
  } finally { server.close(); server.closeAllConnections(); await rm(basis, { recursive: true, force: true }); }
});

async function projekt(f) {
  const basis = await mkdtemp(path.join(os.tmpdir(), "leifui-grenze-"));
  const p = (...teile) => path.join(basis, ...teile);
  try {
    for (const d of [["projekt", "web"], ["projekt", "geteilt"], ["draussen"]]) await mkdir(p(...d), { recursive: true });
    await writeFile(p("projekt", "web", "index.html"), "start");
    await writeFile(p("projekt", "web", ".env"), "geheim");
    await mkdir(p("projekt", "web", ".git"));
    await writeFile(p("projekt", "web", ".git", "config"), "geheim");
    await symlink(p("projekt", "web", ".git"), p("projekt", "web", "harmlos"), "junction");
    await writeFile(p("projekt", "geteilt", "g.txt"), "geteilt");
    await writeFile(p("draussen", "x.txt"), "außerhalb");
    await symlink(p("draussen"), p("projekt", "web", "raus"), "junction");
    await symlink(p("projekt", "geteilt"), p("projekt", "web", "intern"), "junction");
    await f(p);
  } finally { await rm(basis, { recursive: true, force: true }); }
}

test("Statischer Server: fremde Rechnernamen, Punkt-Dateien und Verknüpfungen nach außen bleiben zu", () => projekt(async (p) => {
  const server = await statischServer(p("projekt", "web"), {}, p("projekt"));
  try {
    const { port } = server.address();
    assert.deepEqual(await holen(port, "/"), [200, "start"]);
    assert.equal((await holen(port, "/", { host: "fremd.example" }))[0], 421);
    // Auch nicht über eine Verknüpfung, den Windows-Kurznamen oder einen Datenstrom (Kurznamen gibt es nicht auf jedem Laufwerk).
    for (const pfad of ["/.env", "/.git/config", "/harmlos/config", "/ENV~1", "/GIT~1/config", "/ENV~1::$DATA"]) {
      const [status, text] = await holen(port, pfad);
      assert.ok(status === 404 && !text.includes("geheim"), `${pfad} → ${status}`);
    }
    assert.equal((await holen(port, "/raus/x.txt"))[0], 403);
    assert.deepEqual(await holen(port, "/intern/g.txt"), [200, "geteilt"]);
  } finally { server.close(); server.closeAllConnections(); }
}));

test("Ordner aus leifui.json bleibt im Projekt, auch über Verknüpfungen", () => projekt(async (p) => {
  assert.equal(ordnerImProjekt(p("projekt"), "web"), p("projekt", "web"));
  assert.equal(ordnerImProjekt(p("projekt"), "."), p("projekt"));
  for (const raus of ["../draussen", p("draussen"), path.join(path.parse(p("x")).root, "Users"), "web/raus"]) assert.equal(ordnerImProjekt(p("projekt"), raus), null, raus);
}));
