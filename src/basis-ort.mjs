// Läuft in der npx-Umgebung (siehe basis.mjs) und nennt den Pfad des geladenen Impeccable-Pakets.
import { existsSync } from "node:fs";
import path from "node:path";

const treffer = String(process.env.PATH || process.env.Path || "").split(path.delimiter).filter((d) => path.isAbsolute(d))
  .flatMap((d) => [path.join(d, "..", "impeccable"), path.join(d, "node_modules", "impeccable"), path.join(d, "..", "lib", "node_modules", "impeccable")])
  .map((d) => path.join(d, "cli", "bin", "cli.js")).find((d) => existsSync(d));
if (treffer) console.log(JSON.stringify({ impeccable: treffer }));
else { console.error("Impeccable wurde geladen, aber sein Startskript nicht gefunden."); process.exitCode = 1; }
