import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

// LeifUI selbst wird hier nachgestellt: ein kleiner Server, der einen Lauf Schritt für Schritt durchgeht.
const PANE = {
  plugin: 'leifui', component: 'Pane', requestId: 'leifui',
  props: { title: 'LeifUI', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const PHASEN = ['plan', 'entwerfen', 'messen', 'reparieren', 'jury', 'entscheiden'].map(id => ({ id, titel: id === 'entscheiden' ? 'Du entscheidest' : id[0]!.toUpperCase() + id.slice(1), text: `Text zu ${id}` }))
const PLAN = {
  kis: [{ id: 'claude', name: 'Claude', da: true, hinweis: '' }, { id: 'codex', name: 'GPT', da: true, hinweis: '' }, { id: 'gemini', name: 'Gemini', da: false, hinweis: 'nicht eingerichtet' }],
  umfang: 'normal',
}
const plaene = (n: number) => Object.fromEntries(['schnell', 'normal', 'gruendlich'].map((u, i) => [u, { titel: u, entwuerfe: i + 2, kontrolle: true, anfragen: { gesamt: (i + 1) * 10 + n } }]))

const RUF = { command: 'leifui', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 100 } } as const
function welt(on: On, { isPlaced = true } = {}) {
  const w = { status: 'läuft', phase: 'entwerfen', gewaehlt: null as string | null, rufe: [] as string[], fehler: 0, toasts: [] as string[], prompts: [] as string[], statuszeile: '' as string | undefined, befehle: [] as string[][], orte: [] as unknown[] }
  on('command.register', () => ({ value: { command: 'leifui' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.open', () => ({ value: isPlaced ? { isPlaced: true } : { isPlaced: false, reason: 'keine Fläche' } }))
  on('ui.toast', (_, e) => { w.toasts.push(String(e.text)); return { value: undefined } })
  on('ui.status', (_, e) => { w.statuszeile = e.text; return { value: undefined } })
  on('prompt.submit', (_, e) => { w.prompts.push(e.text); return { text: e.text } })
  on('process.run', (_, e) => { w.befehle.push([...e.argv]); w.orte.push({ cwd: e.init?.cwd, sitzung: e.init?.env?.LEIFUI_SITZUNG }); return { value: { exitCode: 0, stdout: e.argv.includes('verbindung') ? '{"basis":"http://127.0.0.1:9","token":"t"}\n' : 'Bericht: /projekt/basis.md\n', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } } })
  on('fs.read', () => ({ value: '# Bericht\nzwei Funde' }))
  on('http.fetch', (_, e) => {
    const [pfad = '', frage = ''] = e.url.split('/api/atelier/')[1]!.split('?')
    w.rufe.push(`${e.init?.method} ${pfad}`)
    if (w.fehler > 0) { w.fehler--; return { value: { status: 500, ok: false, headers: {}, text: '{"fehler":"kaputt"}' } } }
    const blind = !w.gewaehlt
    const antwort: object = pfad === 'plan' ? { ...PLAN, dabei: frage.includes('ki=claude') && !frage.includes('codex') ? ['claude'] : ['claude', 'codex'], plaene: plaene(frage.includes('ki=claude') && !frage.includes('codex') ? 1 : 2) }
      : pfad === 'neu' ? { projekt: 'giessen', job: 'j1' }
      : pfad === 'vorschaubilder' ? { bilder: [2, 3].map(nr => ({ nr, titel: `Entwurf ${nr}`, png: PNG, breite: 390, hoehe: 844 })) }
      : pfad === 'entscheiden' ? (() => { w.gewaehlt = `d${JSON.parse(String(e.init?.body)).design}`; w.status = 'fertig'; return { gewaehlt: 2 } })()
      : pfad === 'ausgeben' ? { datei: '/projekt/vorlage.html', auftrag: '/projekt/auftrag.md' }
      : pfad === 'stand' ? {
        phasen: PHASEN, jobs: w.status === 'läuft' ? [{ id: 'j1', art: 'verfahren', schritt: 'Ideen', fertig: 1, gesamt: 3, ende: null }] : [],
        projekt: {
          id: 'giessen', titel: 'Gießen', auftrag: 'Gießplan', geraet: 'handy',
          knoten: [1, 2, 3].map(nr => ({ id: `d${nr}`, nr, titel: blind ? `Entwurf ${nr}` : `Name ${nr}`, ki: blind ? null : nr === 2 ? 'codex' : 'claude', status: 'fertig' })),
          verfahren: [{
            status: w.status, phase: w.phase, fehler: null, satz: 'Kein klarer Sieger.', finale: ['d2', 'd3'],
            plan: { umfang: 'normal', entwuerfe: blind ? 3 : [{ kontrolle: true }, { kontrolle: false }, { kontrolle: false }] },
            entwuerfe: [1, 2, 3].map(nr => ({ knoten: `d${nr}`, ...(blind ? {} : { fehlerVorher: 4, fehler: nr, eigenart: { zumUeblichen: nr === 1 ? null : { gesamt: nr * 10 } } }) })),
            auswertung: blind ? null : { plaetze: [{ i: 1, chance: 0.6 }, { i: 2, chance: 0.5 }, { i: 0, chance: 0.4 }] }, wahl: w.gewaehlt ? { knoten: w.gewaehlt } : null,
          }],
        },
      } : {}
    return { value: { status: 200, ok: true, headers: {}, text: JSON.stringify(antwort) } }
  })
  return w
}

test('vom Auftrag über die blinde Wahl zur Umsetzung, auf jeder Oberfläche', async ($, on) => {
  const uhr = mock.clock(on)
  const w = welt(on)
  await $.session.start({ cwd: '/projekt', surface: 'desktop', isInteractive: true })
  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    Object.assign(w, { status: 'läuft', phase: 'entwerfen', gewaehlt: null, rufe: [], toasts: [], prompts: [] })
    const ui = await $.ui.mount({ ...PANE, surface })
    await $.command.run({ ...RUF, args: 'Gießplan für Zimmerpflanzen' })
    expect(w.rufe.some(r => r.startsWith('POST'))).toBe(false) // Der Plan startet nichts
    expect((await ui.find({ type: 'Text', text: /Gießplan/ }))?.text).toBe('Gießplan für Zimmerpflanzen')
    expect(await ui.find({ type: 'Text', text: /Gemini: nicht eingerichtet/ })).toBeDefined()
    await ui.press({ key: 'ki-codex' })
    expect((await ui.find({ key: 'ki-codex' }))?.text).toContain('–')

    await ui.press({ key: 'los' })
    expect(w.rufe.filter(r => r === 'POST neu').length).toBe(1)
    expect(await ui.find({ type: 'Text', text: /Text zu entwerfen/ })).toBeDefined()
    expect(String(w.statuszeile)).toContain('Entwerfen, 1 von 3')

    Object.assign(w, { status: 'entscheiden', phase: 'entscheiden' })
    await uhr.advance(2100)
    expect(w.toasts.length).toBe(1)
    expect(await ui.find({ type: 'Text', text: /Welcher ist deiner/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /GPT|Claude/ })).toBeUndefined() // Vor der Wahl kein Urheber
    expect(await ui.find({ key: 'nehmen-1' })).toBeUndefined() // Nur Finalisten stehen zur Wahl
    expect(await ui.find({ type: 'Image' })).toBeDefined()

    await ui.press({ key: 'nehmen-2' })
    expect(await ui.find({ type: 'Text', text: /Du hast „Name 2“ gewählt/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /Name 2, von GPT \(deine Wahl\)/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /4 → 2 Messfehler · Eigenart 20 von 100 · Siegchance 60 %/ })).toBeDefined()

    await ui.press({ key: 'umsetzen' })
    expect(w.prompts.length).toBe(1)
    expect(w.prompts[0]).toContain('/projekt/auftrag.md')
    expect(w.prompts[0]).toContain('Design 2')
    expect(w.prompts[0]).not.toContain('Gießen') // Der Titel kann aus einem fremden Projekt stammen
    const vorher = w.rufe.length
    await uhr.advance(10_000)
    expect(w.rufe.length).toBe(vorher) // Nach dem Ende fragt der Mod nicht weiter
    await ui.press({ key: 'neu' })
    expect(await ui.find({ key: 'auftrag' })).toBeDefined()
    await ui.unmount()
  }
})

test('ohne Fenster geht derselbe Weg als Text', async ($, on) => {
  mock.clock(on)
  const w = welt(on, { isPlaced: false })
  await $.session.start({ cwd: '/projekt', surface: null, isInteractive: false })
  const ruf = async (args: string) => String((await $.command.run({ ...RUF, args })).text)
  expect(await ruf('Gießplan')).toContain('Starten mit: /leifui los')
  expect(await ruf('los')).toContain('Schritt 2 von 6')
  Object.assign(w, { status: 'entscheiden', phase: 'entscheiden' })
  expect(await ruf('stand')).toContain('Entwurf 2, Entwurf 3')
  expect(await ruf('nehmen 2')).toContain('Gewählt: Name 2')
  expect(await ruf('pruefen seite.html')).toContain('zwei Funde')
  expect(w.befehle.at(-1)?.slice(-2)).toEqual(['basis', 'seite.html'])
  // „node“ startet neben dem Mod, nicht im offenen Projekt; LeifUI arbeitet trotzdem dort.
  expect(w.orte.every(o => (o as { sitzung: string; cwd: string }).sitzung === '/projekt' && (o as { cwd: string }).cwd !== '/projekt')).toBe(true)
  expect(await ruf('hilfe')).toContain('/leifui los')
})

test('ein Fehler steht verständlich im Fenster und startet nichts doppelt', async ($, on) => {
  mock.clock(on)
  const w = welt(on)
  await $.session.start({ cwd: '/projekt', surface: 'desktop', isInteractive: true })
  w.fehler = 2 // auch der zweite Versuch beim Lesen scheitert
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.input({ key: 'auftrag', text: 'Gießplan' })
  expect(await ui.find({ type: 'Text', text: /kaputt/ })).toBeDefined()
  expect(await ui.find({ key: 'weiter' })).toBeUndefined() // Ohne Lauf gibt es nichts fortzusetzen
  await ui.press({ key: 'neu' })
  await ui.input({ key: 'auftrag', text: 'Gießplan' })
  expect(await ui.find({ key: 'los' })).toBeDefined()
  expect(w.rufe.includes('POST neu')).toBe(false)
  await ui.unmount()
})
