// leifui optimieren – Kreislauf mit Sperre, siehe gedaechtnis.mjs. Exit 1, wenn die Änderung abgelehnt wurde.
import { optimierenLauf, optionen } from "./gedaechtnis.mjs";
import { projektWurzel } from "./orte.mjs";

try {
  const r = await optimierenLauf(projektWurzel(), optionen(process.argv.slice(2)));
  console.log(r.text);
  process.exit(r.angenommen === false ? 1 : 0);
} catch (e) { console.error(e.message); process.exit(2); }
