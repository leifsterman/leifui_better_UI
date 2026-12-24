// Ob eine geladene Seite überhaupt die App zeigt. Reine Logik; die Marken werden im Browser gelesen.

/** Läuft in der Seite: Kennzeichen einer Bot-Schutz-Abfrage (nicht die Skripte, die Cloudflare auch in normale Seiten setzt). */
export const botMarke = () => typeof window._cf_chl_opt !== "undefined" || Boolean(document.querySelector("#cf-challenge-running, .cf-browser-verification"))
  // Namen wie „challenge-form“ nutzen auch Apps: nur zusammen mit dem Abfrage-Skript zählen.
  || (Boolean(document.querySelector("#challenge-running, #challenge-form, #challenge-stage")) && Boolean(document.querySelector('script[src*="/cdn-cgi/challenge-platform/"]')));

/** Läuft in der Seite: alles, was die App nennt, auch in geschlossenen Menüs, ohne Skripte. */
export const seitenText = () => {
  const aus = [document.title], lauf = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT);
  for (let n = lauf.nextNode(); n; n = lauf.nextNode()) if (!n.parentElement.closest("script,style,noscript,template")) aus.push(n.textContent);
  for (const e of document.querySelectorAll("[aria-label],[title],[placeholder],[alt],input[value]")) aus.push(...["aria-label", "title", "placeholder", "alt", "value"].map((a) => e.getAttribute(a)));
  return aus.filter(Boolean).join(" ").replace(/\s+/g, " ").slice(0, 100000);
};

/** Grund, warum die Seite nicht geprüft werden darf, sonst null. */
export function nichtPruefbarGrund({ status = 200, kopf = {}, bot = false, fehlerseiten = false } = {}) {
  if (bot || kopf["cf-mitigated"] === "challenge") return "Die Seite zeigt eine Bot-Schutz-Abfrage statt der App. LeifUI umgeht sie nicht; prüfe eine lokale Fassung oder eine Testumgebung.";
  if (status >= 400 && !fehlerseiten) return `Die Seite antwortet mit HTTP ${status} (Fehlerseite). Mit --fehlerseiten wird sie trotzdem geprüft.`;
  return null;
}
