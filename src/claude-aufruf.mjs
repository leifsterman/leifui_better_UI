// LeifUI – ein strukturierter Aufruf von Claude Code (claude -p, lokale Anmeldung, keine Werkzeuge) mit JSON-Schema.
import { cliStarten } from "./cli-start.mjs";
import { claudeUmgebung, kiNachricht } from "./claude.mjs";

export async function claudeStruktur(system, text, schema, { bilder = [], modell = "sonnet", aufwand = "low" } = {}) {
  const args = ["-p", "--output-format", "stream-json", "--verbose", "--input-format", "stream-json", "--model", modell, "--effort", aufwand,
    "--tools", "", "--strict-mcp-config", "--disable-slash-commands", "--no-session-persistence", "--system-prompt", system, "--json-schema", JSON.stringify(schema)];
  const r = await cliStarten("claude", args, { stdinText: kiNachricht(text, bilder), env: claudeUmgebung(process.env) });
  const ende = r.aus.split("\n").map((z) => { try { return JSON.parse(z); } catch { return null; } }).filter((e) => e?.type === "result").at(-1);
  if (!ende) throw new Error(`claude endete mit ${r.code}: ${r.fehler.slice(0, 300)}`);
  if (ende.is_error) throw new Error(`claude Fehler: ${String(ende.result || "").slice(0, 300)}`);
  const so = ende.structured_output ?? (() => { try { return JSON.parse(ende.result); } catch { const m = String(ende.result || "").match(/\{[\s\S]*\}/); try { return m ? JSON.parse(m[0]) : null; } catch { return null; } } })();
  if (!so) throw new Error(`Keine lesbare Antwort: ${String(ende.result || "").slice(0, 150)}`);
  return so;
}
