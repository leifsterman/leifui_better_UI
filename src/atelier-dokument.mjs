// LeifUI Atelier – baut aus einem Entwurf ein eigenständiges, klickbares HTML-Dokument. Reine Logik.
import { randomBytes } from "node:crypto";
import { bereichErsetzen, cssBereinigen, cssEinhegen, dnaCss, kurz, schriftenAdresse } from "./atelier-regeln.mjs";

export const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const BASIS = `*,*::before,*::after{box-sizing:border-box}html{-webkit-text-size-adjust:100%;scroll-behavior:auto}body{margin:0;min-height:100dvh;background:var(--grund,#fff);color:var(--tinte,#111);font:16px/1.5 var(--text,system-ui,sans-serif)}h1,h2,h3{font-family:var(--titel,inherit);line-height:1.1;text-wrap:balance}button,input,select,textarea{font:inherit;color:inherit}button{cursor:pointer;touch-action:manipulation}img{max-width:100%;display:block;object-fit:cover}[data-bildschirm]{display:contents}:focus-visible{outline:3px solid currentColor;outline-offset:2px}@media(max-width:600px){html{scrollbar-width:none}}@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.001ms!important;transition-duration:.001ms!important}}`;
const SCHLUSS = "[hidden]{display:none!important}";

/** Ruhige Platzhalterfläche für einen Bildplatz, bis ein echtes Bild da ist. */
export function platzhalterBild(text, farben) {
  const g = farben?.akzent || "#777777", t = farben?.akzentTinte || "#ffffff";
  const worte = kurz(text, 90).split(" "), zeilen = [""];
  for (const w of worte) { if ((zeilen.at(-1) + w).length > 30 && zeilen.length < 3) zeilen.push(""); zeilen[zeilen.length - 1] += `${w} `; }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 450" preserveAspectRatio="xMidYMid slice"><rect width="600" height="450" fill="${g}"/><g fill="${t}" font-family="system-ui,sans-serif" font-size="26" text-anchor="middle">${zeilen.map((z, i) => `<text x="300" y="${225 + (i - (zeilen.length - 1) / 2) * 34}">${esc(z.trim())}</text>`).join("")}</g></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

/** Setzt `bild:name` auf echte Bilder (Map name → Data-URI) oder Platzhalter. */
export function bilderEinsetzen(html, bilder, farben) {
  return html.replace(/<img\b(?:[^<>"']|"[^"]*"|'[^']*')*>/gi, (tag) => tag.replace(/\ssrc\s*=\s*["']bild:([a-z0-9-]+)["']/i, (_, name) => ` src="${bilder?.get?.(name) || platzhalterBild(/\salt\s*=\s*"([^"]*)"/i.exec(tag)?.[1] || name, farben)}"`));
}

/** Legt eine noch nicht übernommene Bereichsfassung über den Entwurf. */
export function mitVorschlag(dateien, { seite, bereich, html, css }) {
  const neu = { css: `${dateien.css}\n${cssEinhegen(`[data-bereich="${bereich}"]`, css)}`, navigation: dateien.navigation, seiten: { ...dateien.seiten } };
  if (bereich === "navigation") neu.navigation = bereichErsetzen(dateien.navigation, "navigation", html) ?? dateien.navigation;
  else if (neu.seiten[seite]) neu.seiten[seite] = bereichErsetzen(neu.seiten[seite], bereich, html) ?? neu.seiten[seite];
  return neu;
}

/**
 * Ein Dokument mit allen Seiten. Die Sperre (CSP mit Einmalkennung) steckt als meta-Angabe im Dokument selbst und gilt
 * damit überall gleich: im Rahmen der Oberfläche (srcdoc) und in der Datei zum Weitergeben.
 */
export function dokumentBauen({ titel, sprache = "de", dna, dateien, reihenfolge, bilder = new Map(), bridge, kennwort = randomBytes(12).toString("hex") }) {
  const schrift = schriftenAdresse(dna);
  const da = reihenfolge.filter((id) => dateien.seiten[id] != null);
  // React-Entwürfe bringen Seiten und Navigation selbst mit; ihr Skript läuft unter demselben Kennwort vor der Simulation.
  const inhalt = dateien.paket
    ? `<div id="app" data-react></div>\n<script nonce="${kennwort}">${dateien.paket}</script>`
    : bilderEinsetzen([...da.map((id, i) => `<div data-bildschirm="${esc(id)}"${i ? " hidden" : ""}>\n${dateien.seiten[id]}\n</div>`), dateien.navigation || ""].join("\n"), bilder, dna?.farben);
  return `<!doctype html>
<html lang="${esc(sprache)}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${esc(richtlinie(kennwort))}">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="referrer" content="no-referrer">
<title>${esc(titel)}</title>
${schrift ? `<link rel="stylesheet" href="${esc(schrift)}">` : ""}
<style>${dnaCss(dna)}${BASIS}</style>
<style>${cssBereinigen(dateien.css, 400000)}</style>
<style>${SCHLUSS}</style>
</head>
<body data-seite="${esc(da[0] || "")}">
${inhalt}
<script nonce="${kennwort}">${bridge}</script>
</body>
</html>`;
}

/** Sicherheitsrichtlinie für Entwürfe: nur die eigene Simulation läuft, kein Netz außer Schriften. */
export const richtlinie = (kennwort) => `default-src 'none'; img-src data:; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'nonce-${kennwort}'; base-uri 'none'; form-action 'none'`;
