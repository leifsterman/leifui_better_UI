// LeifUI Baustein H4 – Gewählte Variante gezielt vertiefen & als Sperrklinken-UI-Test einfrieren (reine Logik).

import { BLOCK_ANFANG, BLOCK_ENDE, fremd, texteWandeln } from "./seitentext.mjs";

/** Erzeugt einen konkreten Markdown-Vertiefungsauftrag aus Varianten-Rennen, Stelle und Hinweisen. */
export function vertiefenAuftrag({ variante, ziel = "klar verständlich und einfach zu bedienen", zielprofil = null, hinweise = [], stelle = null, bild = null, url = null, raster = "" } = {}) {
  // Stelle und Juror-Hinweise zitieren die geprüfte Seite.
  [stelle, hinweise] = [stelle, hinweise].map((x) => texteWandeln(x, (t) => fremd(t)));
  const name = fremd(variante || "").trim() || "(unbenannte Variante)";
  const z = [
    "# Vertiefungs-Auftrag (LeifUI H4)",
    "",
    `Gewählte Variante: **${name}**`,
    `Designziel: ${ziel}${zielprofil ? ` (Profil: ${zielprofil})` : ""}`,
  ];
  if (url) z.push(`Adresse: ${url}`);
  if (bild) z.push(`Referenzbild: ${bild}`);
  if (stelle) {
    z.push(
      "",
      "## Fokussierte Stelle",
      BLOCK_ANFANG.trimEnd(),
      `- Selektor: \`${stelle.selektor || "?"}\``,
      ...(stelle.text ? [`- Text: „${stelle.text}“`] : []),
      ...(stelle.flaeche ? [`- Fläche: ${stelle.flaeche.b}×${stelle.flaeche.h} px`] : []),
      BLOCK_ENDE.trimStart(),
    );
  }
  z.push("", "## Offene Hinweise aus dem Varianten-Rennen");
  if (!hinweise?.length) {
    z.push("- Keine offenen Juror-Hinweise; Feinschliff auf Konsistenz, APCA-Kontrast und Tippflächen prüfen.");
  } else {
    z.push(BLOCK_ANFANG.trimEnd());
    for (const h of hinweise) z.push(`- **${h.stelle || "Allgemein"}:** ${h.problem} → **Ziel:** ${h.vorschlag}`);
    z.push(BLOCK_ENDE.trimStart());
  }
  if (raster) z.push("", "## Ausrichtung und Raster", raster);
  z.push(
    "",
    "## Ablauf",
    "1. Genau die genannten Stellen umsetzen (Designsystem & vorhandene Tokens beibehalten).",
    "2. Mit `leifui pruefen` bzw. `leifui_pruefen` gegenprüfen, ob alle Hinweise behoben sind.",
    "3. Erreichten Stand mit dem erzeugten Playwright-Test (`vertiefen.spec.mjs`) als Sperrklinke sichern.",
  );
  return z.join("\n");
}

/** Erzeugt eine fertige Playwright-Regressionstestdatei (Sperrklinke) für die vertiefte Variante. */
export function sperrklinkenTest({ name = "Gewählte Variante", url = "/", geraet = "handy", persona = "jonas-18", aufgaben = [], keine = ["ohne-namen", "kontrast"], nichtRot = ["bedienen", "finden"] } = {}) {
  const safeName = String(name || "Variante").replace(/"/g, "'");
  const safeUrl = String(url || "/").replace(/"/g, "");
  const opt = {
    persona,
    ...(aufgaben?.length ? { aufgaben } : {}),
  };
  const erwarte = {
    ...(aufgaben?.length ? { aufgabenGeloest: true } : {}),
    nichtRot,
    keine,
  };
  return [
    `import { test } from "@playwright/test";`,
    `import { pruefeSeite, erwarteTestperson, geraetProfil } from "leifui-tools";`,
    ``,
    `test.use(geraetProfil(${JSON.stringify(geraet)}).kontext);`,
    ``,
    `test(${JSON.stringify(`Sperrklinke: ${safeName}`)}, async ({ page }) => {`,
    `  await page.goto(${JSON.stringify(safeUrl)});`,
    `  const bericht = await pruefeSeite(page, ${JSON.stringify(opt)});`,
    `  erwarteTestperson(bericht, ${JSON.stringify(erwarte)});`,
    `});`,
    ``,
  ].join("\n");
}
