// Verbindung zum LeifUI-Server auf diesem Rechner. Er rechnet und speichert, der Mod zeigt und fragt nur.
import type { EngineInterface } from 'claude-code'

type Zugang = { basis: string; token: string }
let zugang: Zugang | null = null
let ort = ''
let projekt = ''

/** Ordner von LeifUI (nur wenn eingestellt). */
export function ortSetzen(ordner: string) {
  ort = ordner.trim()
  zugang = null
}
/** Ordner der Sitzung: Dort legt LeifUI Entwürfe und Protokolle ab. */
export function projektSetzen(ordner: string) {
  projekt = ordner
  zugang = null
}

const letzteZeile = (text: string) => text.trim().split(/\r?\n/).filter(Boolean).at(-1) ?? ''

/**
 * Ruft einen LeifUI-Befehl auf; ohne Shell, der Text des Auftrags bleibt ein einzelnes Argument.
 * „node“ startet nie im offenen Projekt, sonst könnte dort ein gleichnamiges Programm liegen. Den Ordner gibt die Brücke weiter.
 */
export async function befehl($: EngineInterface, args: string[], timeoutMs = 90_000): Promise<string> {
  const r = await $.process.run(['node', `${$.plugin.root}/bruecke.mjs`, ...args], {
    cwd: $.plugin.root,
    env: { ...(ort ? { LEIFUI_ORT: ort } : {}), ...(projekt ? { LEIFUI_SITZUNG: projekt } : {}) },
    timeoutMs,
  })
  if (r.exitCode !== 0 && !r.stdout.trim()) throw new Error(letzteZeile(r.stderr) || `LeifUI endete mit ${r.exitCode}.`)
  return r.stdout
}

async function verbinden($: EngineInterface): Promise<Zugang> {
  zugang ??= JSON.parse(letzteZeile(await befehl($, ['verfahren', 'verbindung']))) as Zugang
  return zugang
}

async function einmal<T>($: EngineInterface, pfad: string, daten?: object): Promise<T> {
  const z = await verbinden($)
  const r = await $.http.fetch(`${z.basis}/api/atelier/${pfad}`, {
    method: daten ? 'POST' : 'GET',
    headers: { 'x-leifui-token': z.token, 'content-type': 'application/json' },
    ...(daten ? { body: JSON.stringify(daten) } : {}),
    timeoutMs: 120_000,
  })
  let antwort: { fehler?: string } = {}
  try {
    antwort = JSON.parse(r.text || '{}')
  } catch {
    // Keine JSON-Antwort: Auf dem Anschluss sitzt inzwischen ein anderes Programm.
  }
  if (r.status === 401 || r.status === 403) throw new Error('Die Verbindung zu LeifUI ist abgelaufen.')
  if (!r.ok) throw new Error(antwort.fehler || `LeifUI meldet ${r.status}.`)
  return antwort as T
}

/** Lesen darf nach einem Neustart des Servers still wiederholt werden. */
export async function holen<T>($: EngineInterface, pfad: string): Promise<T> {
  try {
    return await einmal<T>($, pfad)
  } catch {
    zugang = null
    return einmal<T>($, pfad)
  }
}

/** Ändern läuft genau einmal: Erst prüfen, ob die Verbindung steht, dann ohne Wiederholung senden. */
export async function tun<T>($: EngineInterface, aktion: string, daten: object = {}): Promise<T> {
  await holen($, 'puls')
  return einmal<T>($, aktion, daten)
}
