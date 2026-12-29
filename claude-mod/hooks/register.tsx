// LeifUI im Fenster neben dem Chat: /leifui zeigt Plan, Fortschritt, blinde Wahl und Ergebnis.
import { atom, read } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Entwurf, Geraet, Stand, Umfang } from '../types'
import {
  LEER, PANE, bilder, fortsetzen, grundVon, kiUmschalten, nachsehen, nehmen, planen, starten, stoppen, umsetzen, verfolgen, vonVorn, waehlenGeraet, waehlenUmfang, wiederaufnehmen,
} from './ablauf'
import { befehl, ortSetzen, projektSetzen } from './anbindung'

// Dieselbe Angabe wie in ablauf.ts: Die Prüfung von Claude Code liest sie je Datei.
const stand = atom({ plugin: 'leifui', key: 'stand' } as const, LEER, { shape: 'stand-1' })

const HILFE = `/leifui                        Fenster öffnen
/leifui <was gestaltet wird>   Plan zeigen, danach mit „Starten“ oder /leifui los beginnen
/leifui los                    den gezeigten Plan starten
/leifui nehmen 2               Entwurf 2 wählen
/leifui stand                  wo der Lauf steht
/leifui fenster                das ganze Atelier öffnen, zum Durchklicken
/leifui pruefen <Datei|Adresse> eine vorhandene Oberfläche mit Impeccable und LeifUI prüfen`
const UMFAENGE: Umfang[] = ['schnell', 'normal', 'gruendlich']
const zeile = (s: Stand, u: Umfang) => {
  const p = s.plaene[u]
  return p ? `${p.titel}: ${p.entwuerfe} Entwürfe${p.kontrolle ? ' und ein üblicher zum Vergleich' : ''}, rund ${p.anfragen} KI-Anfragen` : u
}
const messung = (e: Entwurf) => (e.fehler === null ? 'nicht gemessen' : `${e.fehlerVorher ?? e.fehler} → ${e.fehler} Messfehler`)
const eigenart = (e: Entwurf) => (e.istVergleich ? 'Vergleichspunkt' : e.eigenart === null ? null : `Eigenart ${e.eigenart} von 100`)
const chance = (e: Entwurf) => (e.chance === null ? null : `Siegchance ${Math.round(e.chance * 100)} %`)

/** Derselbe Stand als Text, für Terminals und Apps ohne Fenster. */
export function alsText(s: Stand): string {
  if (s.art === 'plan') return s.meldung || [`Plan für „${s.auftrag}“`, `Dabei: ${s.kis.filter(k => s.dabei.includes(k.id)).map(k => k.name).join(', ')}`, zeile(s, s.umfang), 'Starten mit: /leifui los'].join('\n')
  if (s.art === 'lauf') return `${s.phasen[s.phase] ?? 'Läuft'} (Schritt ${s.phase + 1} von ${s.phasen.length}). ${s.schritt}`
  if (s.art === 'wahl') return `Du bist dran: ${s.entwuerfe.filter(e => e.istFinalist).map(e => `Entwurf ${e.nr}`).join(', ')}. Ansehen: /leifui fenster. Wählen: /leifui nehmen <Nummer>`
  if (s.art === 'fertig') return [`Gewählt: ${s.entwuerfe.find(e => e.nr === s.wahl)?.titel ?? '–'}`, s.satz, ...s.entwuerfe.map(e => `${e.nr}  ${[e.titel, e.von, messung(e), eigenart(e), chance(e)].filter(Boolean).join(' · ')}`)].join('\n')
  if (s.art === 'angehalten' || s.art === 'fehler') return `Angehalten. ${s.meldung}`.trim()
  return s.meldung || HILFE
}

async function pruefen($: EngineInterface, ziel: string) {
  if (!ziel) return 'Es fehlt das Ziel, z. B.: /leifui pruefen http://localhost:3000'
  $.ui.status('LeifUI prüft')
  try {
    const aus = await befehl($, ['basis', ...(/^https?:\/\//i.test(ziel) ? ['--url', ziel] : [ziel])], 600_000)
    const bericht = /^Bericht: (.+)$/m.exec(aus)?.[1]?.trim()
    const inhalt = bericht ? await $.fs.read(bericht).catch(() => null) : null
    return inhalt ? `${inhalt.trim().slice(0, 8000)}\n\nBericht: ${bericht}` : aus.trim().slice(0, 8000)
  } finally {
    $.ui.status(undefined)
  }
}

export const register: Register = (on, options) => {
  ortSetzen(typeof options.ordner === 'string' ? options.ordner : '')

  on('session.start', async ($, e, next) => {
    projektSetzen(e.cwd)
    await $.command.register({ name: 'leifui', description: 'Ein Design entwerfen, messen und blind wählen', argumentHint: '[Beschreibung | los | stand | fenster | pruefen <Ziel>]' })
    void wiederaufnehmen($)

    return next(e)
  })

  on('command.run', { command: 'leifui' }, async ($, e) => {
    const [wort = '', ...rest] = e.args.trim().split(/\s+/)
    const ziel = rest.join(' ')
    try {
      if (wort === 'hilfe' && !ziel) return { text: HILFE }
      if (wort === 'pruefen' && rest.length === 1) return { text: await pruefen($, ziel) }
      if (wort === 'fenster' && !ziel) return { text: (await befehl($, ['atelier'])).trim() }
      const offen = await $.ui.open({ id: PANE, title: 'LeifUI' })
      if (wort === 'los' && !ziel) await starten($)
      else if (wort === 'nehmen' && /^\d+$/.test(ziel)) await nehmen($, Number(ziel))
      else if (wort === 'stand' && !ziel) await nachsehen($)
      else if (wort) await planen($, e.args.trim())
      const s = await read($, stand)
      return { text: offen.isPlaced && s.art !== 'fehler' ? 'LeifUI ist offen.' : alsText(s) }
    } catch (fehler) {
      return { text: `LeifUI: ${grundVon(fehler)}` }
    }
  })

  on('ui.render', { component: 'Pane', requestId: 'leifui' }, async ($, e) => {
    const { Box, Text, Button, Progress, Image, Input, Select } = $.ui.resolve(e)
    const s = await read($, stand)
    const breite = Math.max(24, e.props.bodyColumns)
    const fenster = <Button key="fenster" label="Im großen Fenster öffnen" onPress={() => void befehl($, ['atelier']).catch(f => $.ui.toast(`LeifUI: ${grundVon(f)}`))} />
    const neu = <Button key="neu" label="Neuer Auftrag" onPress={() => void vonVorn($)} />

    // Ältere Fassungen von Claude Code kennen den Balken noch nicht; dort steht dasselbe als Text.
    const balken = (label: string, value?: number, valueText?: string) =>
      Progress ? <Progress label={label} {...(value === undefined ? {} : { value })} {...(valueText ? { valueText } : {})} /> : <Text>{[label, valueText].filter(Boolean).join(', ')}</Text>

    if (s.art === 'laedt') return balken(s.meldung || 'Einen Moment')

    if (s.art === 'plan')
      return (
        <Box flexDirection="column" gap={1}>
          <Text bold>{s.auftrag}</Text>
          {s.meldung ? <Text>{s.meldung}</Text> : <Text dimColor>Die KIs entwerfen getrennt. Browser und Impeccable messen, Fehler werden repariert, eine Jury vergleicht blind. Du entscheidest.</Text>}
          <Select key="geraet" label="Gerät" value={s.geraet} options={[{ value: 'handy', label: 'Handy' }, { value: 'desktop', label: 'PC' }]} onSelect={w => void waehlenGeraet($, w as Geraet)} />
          {s.dabei.length > 0 && <Select key="umfang" label="Umfang" value={s.umfang} options={UMFAENGE.filter(u => s.plaene[u]).map(u => ({ value: u, label: zeile(s, u) }))} onSelect={w => void waehlenUmfang($, w as Umfang)} />}
          <Box flexDirection="column">
            <Text>Diese KIs machen mit</Text>
            <Box flexWrap="wrap" columnGap={1}>
              {s.kis.filter(k => k.da).map(k => <Button key={`ki-${k.id}`} label={`${s.dabei.includes(k.id) ? '✓' : '–'} ${k.name}`} onPress={() => void kiUmschalten($, k.id)} />)}
            </Box>
            {s.kis.filter(k => k.hinweis).map(k => <Text dimColor>{`${k.name}: ${k.hinweis}`}</Text>)}
          </Box>
          <Box flexWrap="wrap" columnGap={1}>
            {s.dabei.length > 0 && <Button key="los" label="Starten" variant="primary" onPress={() => void starten($)} />}
            {neu}
          </Box>
        </Box>
      )

    if (s.art === 'lauf') {
      const anteil = s.gesamt > 0 ? s.fertig / s.gesamt : 0
      return (
        <Box flexDirection="column" gap={1}>
          <Text bold>{s.titel}</Text>
          {balken(s.phasen[s.phase] ?? 'Läuft', (s.phase + anteil) / Math.max(1, s.phasen.length), `Schritt ${s.phase + 1} von ${s.phasen.length}`)}
          <Box flexDirection="column">
            <Text>{s.phasenText}</Text>
            {s.schritt !== '' && <Text dimColor>{`${s.schritt}${s.gesamt > 1 ? `, ${s.fertig} von ${s.gesamt} fertig` : ''}`}</Text>}
          </Box>
          <Text dimColor>Du kannst weiterarbeiten. LeifUI meldet sich, wenn du dran bist.</Text>
          <Box flexWrap="wrap" columnGap={1}>
            {fenster}
            {s.job !== null && <Button key="stopp" label="Anhalten" onPress={() => void stoppen($)} />}
          </Box>
        </Box>
      )
    }

    if (s.art === 'wahl' || s.art === 'fertig') {
      const wahl = s.art === 'wahl'
      const liste = wahl ? s.entwuerfe.filter(x => x.istFinalist).sort((a, b) => a.nr - b.nr) : s.entwuerfe
      const mitBild = liste.filter(x => bilder.has(x.nr))
      const spalten = Math.max(12, Math.min(34, Math.floor((breite - 2 * (mitBild.length - 1)) / Math.max(1, Math.min(3, mitBild.length)))))
      const bild = (x: Entwurf) => {
        const b = bilder.get(x.nr)
        return b ? <Image key={`bild-${x.nr}`} source={{ png: b.png }} columns={spalten} rows={Math.max(6, Math.min(60, Math.round((spalten * b.hoehe) / b.breite / 2)))} alt={x.titel} /> : null
      }
      const gewaehlt = s.entwuerfe.find(x => x.nr === s.wahl)
      return (
        <Box flexDirection="column" gap={1}>
          <Text bold>{wahl ? 'Welcher ist deiner?' : `Du hast „${gewaehlt?.titel ?? 'einen Entwurf'}“ gewählt`}</Text>
          <Text dimColor={wahl}>{wahl ? 'Wer sie gemacht hat und was die Jury sagt, siehst du nach deiner Wahl.' : s.satz}</Text>
          {s.meldung !== '' && <Text>{s.meldung}</Text>}
          {wahl ? (
            <Box flexWrap="wrap" columnGap={2} rowGap={1}>
              {liste.map(x => (
                <Box key={`karte-${x.nr}`} flexDirection="column">
                  {bild(x)}
                  <Button key={`nehmen-${x.nr}`} label={`Entwurf ${x.nr} nehmen`} variant="primary" onPress={() => void nehmen($, x.nr)} />
                </Box>
              ))}
            </Box>
          ) : (
            <Box flexDirection="column" gap={1}>
              {gewaehlt && bild(gewaehlt)}
              {liste.map(x => (
                <Box key={`zeile-${x.nr}`} flexDirection="column">
                  <Text bold={x.nr === s.wahl}>{`${x.titel}${x.von ? `, von ${x.von}` : ''}${x.nr === s.wahl ? ' (deine Wahl)' : ''}`}</Text>
                  <Text dimColor>{[messung(x), eigenart(x), chance(x)].filter(Boolean).join(' · ')}</Text>
                </Box>
              ))}
              <Text dimColor>Messfehler und Eigenart sind gemessen. Die Siegchance ist die Meinung der KI-Jury. Eigenart heißt anders, nicht besser.</Text>
            </Box>
          )}
          <Box flexWrap="wrap" columnGap={1}>
            {!wahl && <Button key="umsetzen" label="Claude umsetzen lassen" variant="primary" onPress={() => void umsetzen($)} />}
            {fenster}
            {!wahl && neu}
          </Box>
        </Box>
      )
    }

    if (s.art === 'angehalten' || s.art === 'fehler')
      return (
        <Box flexDirection="column" gap={1}>
          <Text bold>{s.art === 'fehler' ? 'Das hat nicht geklappt' : 'Der Lauf ist angehalten'}</Text>
          <Text>{s.meldung || 'Fertiges bleibt erhalten.'}</Text>
          <Box flexWrap="wrap" columnGap={1}>
            {s.projekt !== null && <Button key="weiter" label="Fortsetzen" variant="primary" onPress={() => void (s.art === 'fehler' ? wiederaufnehmenNachFehler($) : fortsetzen($))} />}
            {s.projekt !== null && fenster}
            {neu}
          </Box>
        </Box>
      )

    return (
      <Box flexDirection="column" gap={1}>
        <Text bold>Was soll gestaltet werden?</Text>
        <Input key="auftrag" placeholder="z. B. Gießplan für Zimmerpflanzen" submitLabel="Plan zeigen" rows={3} onSubmit={text => void (text.trim() && planen($, text.trim()))} />
        <Text dimColor>Erst siehst du den Plan, gestartet wird danach. Vorhandene Oberflächen prüft /leifui pruefen mit Datei oder Adresse.</Text>
      </Box>
    )
  })
}

/** Nach einem Verbindungsfehler: Läuft der Auftrag noch, nur wieder zusehen; sonst dort weitermachen. */
async function wiederaufnehmenNachFehler($: EngineInterface) {
  const art = await nachsehen($).catch(() => null)
  if (art === 'lauf') verfolgen($)
  else if (art === 'angehalten' || art === null) await fortsetzen($)
}
