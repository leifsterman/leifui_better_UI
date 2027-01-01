// Kleine App, die sich wie React, Vue oder Svelte unter Vite verhält, ohne deren Pakete: Router ohne Neuladen, Anmeldung,
// Scoped CSS ([data-v-…]), CSS-Module mit Hash, Stile, die erst mit der Seite kommen, und Hot Reload über einen WebSocket.
import { createHash } from "node:crypto";
import http from "node:http";

/** Läuft im Browser. */
function router({ hash, token }) {
  const wurzel = document.getElementById("app"), titel = { "/": "Start", "/profil": "Profil" };
  const ort = () => (hash ? location.hash.slice(1) || "/" : location.pathname);
  const stil = (css) => {
    const id = `/src${ort()}.css`;
    let e = document.querySelector(`style[data-vite-dev-id="${id}"]`);
    if (!e) { e = document.createElement("style"); e.dataset.viteDevId = id; document.head.append(e); }
    e.textContent = css;
  };
  const gehe = (ziel, ersetzen = false) => {
    if (hash) return ersetzen ? location.replace(`#${ziel}`) : (location.hash = ziel);
    history[ersetzen ? "replaceState" : "pushState"](null, "", ziel);
    zeigen();
  };
  async function zeigen() {
    const { name } = await (await fetch("/api/ich", { headers: { authorization: localStorage.getItem("token") || "" } })).json();
    if (!name && ort() !== "/anmelden") return gehe("/anmelden", true);
    if (ort() === "/anmelden") { wurzel.innerHTML = '<form><label>Wort <input type="password"></label><button>Anmelden</button></form>'; return; }
    stil(":root{--ecke:1px} .titel[data-v-1a2b]{color:rgb(34,34,34)} ._karte_1x9zz_3 ._knopf_1x9zz_12{color:rgb(0,85,204);border-radius:var(--ecke)}");
    wurzel.innerHTML = `<nav><a href="/">Start</a> <a href="/profil">Profil</a></nav><section class="_karte_1x9zz_3"><h1 class="titel" data-v-1a2b>${titel[ort()]} von ${name}</h1><button type="button" class="_knopf_1x9zz_12">Speichern</button></section>`;
  }
  document.addEventListener("click", (e) => { const a = e.target.closest("a"); if (a) { e.preventDefault(); gehe(a.getAttribute("href")); } });
  document.addEventListener("submit", async (e) => {
    e.preventDefault();
    const r = await (await fetch("/api/anmelden", { method: "POST" })).json();
    if (token) localStorage.setItem("token", r.token);
    gehe("/", true);
  });
  addEventListener(hash ? "hashchange" : "popstate", zeigen);
  new WebSocket(`ws://${location.host}/`).onmessage = (e) => stil(e.data);
  zeigen();
}

/** @param {{hash?: boolean, token?: boolean}} [o] hash: Adressen wie „/#/profil“; token: Anmeldung im localStorage statt im Cookie */
export function routerApp({ hash = false, token = false } = {}) {
  const live = new Set(), offen = new Set(); // WebSockets zählen nicht zu closeAllConnections
  const angemeldet = (q) => (token ? q.headers.authorization === "geheim" : /(^|; )sitz=ok/.test(q.headers.cookie || ""));
  const json = (r, daten, kopf = {}) => r.writeHead(200, { "content-type": "application/json", ...kopf }).end(JSON.stringify(daten));
  const srv = http.createServer((q, r) => {
    if (q.url === "/api/anmelden" && q.method === "POST") return json(r, { token: "geheim" }, token ? {} : { "set-cookie": "sitz=ok; Path=/; HttpOnly; SameSite=Lax" });
    if (q.url === "/api/ich") return void setTimeout(() => json(r, { name: angemeldet(q) ? "Sara" : null }), app.warten);
    r.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(`<!doctype html><html lang="de"><head><title>Lager</title></head><body><div id="app"></div><script type="module">(${router})(${JSON.stringify({ hash, token })})</script></body></html>`);
  });
  srv.on("connection", (s) => { offen.add(s); s.on("close", () => offen.delete(s)); });
  srv.on("upgrade", (q, s) => {
    s.on("error", () => {}); s.on("close", () => live.delete(s)); live.add(s);
    s.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash("sha1").update(`${q.headers["sec-websocket-key"]}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64")}\r\n\r\n`);
  });
  const app = {
    /** So lange (ms) braucht der Server für die Frage, wer angemeldet ist. */
    warten: 0,
    horchen: (adresse = "127.0.0.1") => new Promise((ok, no) => { srv.once("error", no); srv.listen(0, adresse, () => ok(srv.address().port)); }),
    /** Hot Reload: neues CSS für die offene Seite, ohne Neuladen. */
    hotReload(css) { const t = Buffer.from(css); for (const s of live) s.write(Buffer.concat([Buffer.from([0x81, t.length]), t])); }, // bis 125 Zeichen
    beenden: () => new Promise((ok) => { srv.close(ok); srv.closeAllConnections(); offen.forEach((s) => s.destroy()); }),
  };
  return app;
}
