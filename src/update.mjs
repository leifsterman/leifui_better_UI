#!/usr/bin/env node
// LeifUI Update (Baustein I4): Prüft auf eine neuere GitHub-Release-Version und zeigt den sicheren Update-Befehl.
//   leifui update [--json]
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PAKET } from "./orte.mjs";
import { updateStatus } from "./update-regeln.mjs";

const RELEASE_URL = "https://api.github.com/repos/leifsterman/leifui_better_UI/releases/latest";

export async function updatePruefen({ fetchFn = fetch } = {}) {
  const pkg = JSON.parse(await readFile(path.join(PAKET, "package.json"), "utf8"));
  const aktuell = pkg.version || "0.0.0";
  const r = await fetchFn(RELEASE_URL, {
    headers: { Accept: "application/vnd.github+json", "User-Agent": `leifui-tools/${aktuell}` },
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw new Error(`GitHub Release-Abfrage fehlgeschlagen (${r.status}).`);
  const daten = await r.json();
  return updateStatus({
    aktuell,
    neueste: String(daten.tag_name || "").replace(/^v/i, ""),
    url: daten.html_url || "",
    hinweise: daten.body || "",
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const json = process.argv.includes("--json");
  try {
    const res = await updatePruefen();
    if (json) console.log(JSON.stringify(res, null, 2));
    else {
      console.log(res.text);
      if (res.verfuegbar) {
        if (res.url) console.log(`Release: ${res.url}`);
        console.log(`Aktualisieren mit: ${res.befehl}`);
      }
    }
  } catch (e) {
    if (json) console.log(JSON.stringify({ fehler: e.message }, null, 2));
    else console.error(e.message);
    process.exit(1);
  }
}
