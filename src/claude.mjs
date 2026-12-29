// LeifUI Tools – Claude Code als Kommandozeile ansprechen (KI-Stufe des Live-Testers, KI-Werkstatt).
import { cliStarten } from "./cli-start.mjs";

/**
 * Umgebung für Claude als Helfer: ohne die Variablen einer umgebenden Claude-Sitzung.
 * Startet man das Studio aus Claude Code heraus, erbt es deren kurzlebige Anmeldung
 * (Proxy-Adresse, Sitzungskennungen). Endet jene Sitzung, scheitert jeder Aufruf mit
 * „nicht angemeldet“, obwohl Claude Code selbst angemeldet ist. Ohne diese Variablen
 * nimmt `claude` die eigene, dauerhafte Anmeldung. Eigene Einstellungen wie
 * CLAUDE_CONFIG_DIR oder ANTHROPIC_API_KEY bleiben.
 */
export function claudeUmgebung(env = {}) {
  const geerbt = Boolean(env.CLAUDECODE || env.CLAUDE_CODE_ENTRYPOINT || env.CLAUDE_CODE_SDK_HAS_HOST_AUTH_REFRESH);
  const aus = {};
  for (const [k, v] of Object.entries(env)) {
    if (/^(CLAUDECODE|CLAUDE_PID|CLAUDE_EFFORT|CLAUDE_CODE_.+|CLAUDE_AGENT_SDK_.+|CLAUDE_PREVIEW_.+)$/.test(k)) continue;
    if (geerbt && k === "ANTHROPIC_BASE_URL") continue;
    aus[k] = v;
  }
  return aus;
}

/** Erste Nachricht an Claude als stream-json: Text plus Bilder. */
export const kiNachricht = (text, bilder = []) => JSON.stringify({
  type: "user",
  message: { role: "user", content: [{ type: "text", text: String(text) }, ...bilder.map((b) => ({ type: "image", source: { type: "base64", media_type: b.media_type, data: b.data } }))] },
}) + "\n";

/**
 * Eine Frage an Claude Code (`claude -p`) ohne Werkzeuge, mit strukturierter Antwort nach JSON-Schema.
 * Nutzt die lokale Claude-Code-Anmeldung, keinen API-Schlüssel. Gibt das Ergebnis-Objekt zurück
 * (`structured_output`, sonst aus `result` gelesen) und die Kosten, soweit Claude Code sie meldet.
 */
export async function claudeFragen({ system, text, bilder = [], schema, modell = "sonnet", aufwand = "low" }) {
  const args = ["-p", "--output-format", "stream-json", "--verbose", "--input-format", "stream-json", "--model", modell, "--effort", aufwand,
    "--tools", "", "--strict-mcp-config", "--disable-slash-commands", "--no-session-persistence",
    "--system-prompt", system, ...(schema ? ["--json-schema", JSON.stringify(schema)] : [])];
  const r = await cliStarten("claude", args, { stdinText: kiNachricht(text, bilder), env: claudeUmgebung(process.env), zeitMs: 0 });
  const ende = r.aus.split("\n").map((z) => { try { return JSON.parse(z); } catch { return null; } }).filter((e) => e?.type === "result").at(-1);
  if (!ende) throw new Error(`claude endete mit ${r.code}: ${r.fehler.slice(0, 300)}`);
  let antwort = ende.structured_output ?? null;
  if (!antwort && typeof ende.result === "string") {
    const m = ende.result.match(/\{[\s\S]*\}/);
    try { antwort = m ? JSON.parse(m[0]) : null; } catch { antwort = null; }
  }
  return { antwort, kostenUsd: ende.total_cost_usd ?? null, roh: ende };
}
