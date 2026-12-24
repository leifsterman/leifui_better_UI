#!/usr/bin/env node
// LeifUI Init (Baustein I1): legt leifui.json und optional .mcp.json im aktuellen Projekt an.
//   leifui init [--ziel "…"] [--zielprofil <id>] [--stil minimal] [--zielgruppe "…"] [--url "http://…"] [--mcp] [--gitignore] [--force] [--json]
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PAKET, projektWurzel } from "./orte.mjs";
import { initProfil, mcpKonfig, projektErkennen } from "./init-regeln.mjs";
import { zielProfilAufloesen } from "./ziele.mjs";

const ERKENNUNG_DATEIEN = [
  "src/tokens.css", "src/styles/tokens.css", "src/styles/variables.css",
  "styles/tokens.css", "app/globals.css", "styles/globals.css",
  "css/tokens.css", "tokens.css", "anwendung/css/tokens.css",
];

export async function projektInitialisieren({ wurzel = projektWurzel(), designziel, zielprofil, stil, zielgruppe, seiten = [], tokens, mcp = false, gitignore = false, force = false } = {}) {
  const pkg = await readFile(path.join(wurzel, "package.json"), "utf8").then(JSON.parse).catch(() => null);
  const gitignorePfad = path.join(wurzel, ".gitignore");
  const gitignoreText = await readFile(gitignorePfad, "utf8").catch(() => "");
  const vorhandeneDateien = ERKENNUNG_DATEIEN.filter((rel) => existsSync(path.join(wurzel, rel)));
  const erkannt = projektErkennen({ packageJson: pkg, vorhandeneDateien, gitignore: gitignoreText });

  let zielBeschreibung = designziel;
  if (!zielBeschreibung && zielprofil) {
    const zp = await zielProfilAufloesen(zielprofil);
    zielBeschreibung = zp.beschreibung || zp.titel || zielprofil;
  }

  const profilPfad = path.join(wurzel, "leifui.json");
  let profilGeschrieben = false;
  let profil;
  if (!existsSync(profilPfad) || force) {
    profil = initProfil({
      designziel: zielBeschreibung,
      stil,
      zielgruppe,
      seiten: seiten?.length ? seiten : (erkannt.devUrl ? [erkannt.devUrl] : []),
      tokens: tokens ?? erkannt.tokenDatei ?? undefined,
    });
    await writeFile(profilPfad, JSON.stringify(profil, null, 2) + "\n");
    profilGeschrieben = true;
  } else {
    profil = JSON.parse(await readFile(profilPfad, "utf8"));
  }

  const konfig = mcpKonfig({ paketPfad: PAKET });
  let mcpGeschrieben = false;
  const mcpPfad = path.join(wurzel, ".mcp.json");
  if (mcp) {
    const alt = existsSync(mcpPfad) ? JSON.parse(await readFile(mcpPfad, "utf8").catch(() => "{}")) : {};
    const neu = { ...alt, mcpServers: { ...(alt.mcpServers || {}), ...konfig.mcpJson.mcpServers } };
    await writeFile(mcpPfad, JSON.stringify(neu, null, 2) + "\n");
    mcpGeschrieben = true;
  }

  let gitignoreAktualisiert = false;
  if (gitignore && !erkannt.leifuiIgnoriert) {
    const basis = gitignoreText ? (gitignoreText.endsWith("\n") ? gitignoreText : `${gitignoreText}\n`) : "";
    await writeFile(gitignorePfad, `${basis}\n# LeifUI lokale Berichte & Studio-Entwürfe\n.leifui/\n`);
    gitignoreAktualisiert = true;
    erkannt.leifuiIgnoriert = true;
  }

  return { profilPfad, profilGeschrieben, profil, mcpPfad, mcpGeschrieben, gitignoreAktualisiert, erkannt, konfig };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, std) => { const i = process.argv.indexOf(`--${n}`); return i > 0 && process.argv[i + 1] !== undefined && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : std; };
  const res = await projektInitialisieren({
    designziel: arg("ziel", undefined),
    zielprofil: arg("zielprofil", undefined),
    stil: arg("stil", undefined),
    zielgruppe: arg("zielgruppe", undefined),
    seiten: arg("url", "") ? arg("url", "").split(",").map((s) => s.trim()).filter(Boolean) : [],
    tokens: arg("tokens", undefined),
    mcp: process.argv.includes("--mcp"),
    gitignore: process.argv.includes("--gitignore"),
    force: process.argv.includes("--force"),
  });
  if (process.argv.includes("--json")) console.log(JSON.stringify(res, null, 2));
  else {
    const pruefUrl = res.profil?.seiten?.[0] || res.erkannt?.devUrl || "https://example.org";
    console.log([
      res.profilGeschrieben ? `Angelegt: ${res.profilPfad}` : `Bereits vorhanden: ${res.profilPfad} (mit --force überschreiben)`,
      ...(res.mcpGeschrieben ? [`Aktualisiert: ${res.mcpPfad}`] : []),
      ...(res.gitignoreAktualisiert ? ["Aktualisiert: .gitignore (.leifui/ eingetragen)"] : []),
      ...(res.erkannt.tokenDatei ? [`Erkannte Tokens: ${res.erkannt.tokenDatei}`] : []),
      ...(res.erkannt.devHinweis ? [`Erkannte App:    ${res.erkannt.devHinweis}`] : []),
      ...(!res.erkannt.leifuiIgnoriert ? ["Hinweis: .leifui/ steht noch nicht in .gitignore (--gitignore ergänzt es automatisch)."] : []),
      "",
      "MCP einbinden:",
      `  Claude Code: ${res.konfig.befehle.claude}`,
      `  Codex:       ${res.konfig.befehle.codex}`,
      `  Gemini CLI:  ${res.konfig.befehle.gemini}`,
      "",
      "Nächste Schritte:",
      "  leifui doctor",
      "  leifui ui --offen",
      `  leifui pruefen --url ${pruefUrl}`,
    ].join("\n"));
  }
}
