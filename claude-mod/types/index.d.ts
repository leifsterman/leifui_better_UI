export type Umfang = 'schnell' | 'normal' | 'gruendlich'
export type Geraet = 'handy' | 'desktop'
export type Ki = { id: string; name: string; da: boolean; hinweis: string }
export type PlanZeile = { titel: string; entwuerfe: number; kontrolle: boolean; anfragen: number }
export type Entwurf = {
  nr: number
  titel: string
  von: string | null
  istVergleich: boolean
  istFinalist: boolean
  fehlerVorher: number | null
  fehler: number | null
  eigenart: number | null
  chance: number | null
}
export type Stand = {
  art: 'leer' | 'laedt' | 'plan' | 'lauf' | 'wahl' | 'fertig' | 'angehalten' | 'fehler'
  meldung: string
  auftrag: string
  umfang: Umfang
  geraet: Geraet
  kis: Ki[]
  dabei: string[]
  plaene: Partial<Record<Umfang, PlanZeile>>
  projekt: string | null
  titel: string
  job: string | null
  schritt: string
  phase: number
  phasen: string[]
  phasenText: string
  fertig: number
  gesamt: number
  entwuerfe: Entwurf[]
  wahl: number | null
  satz: string
  // Zählt hoch, wenn neue Vorschaubilder da sind; die Bilder selbst liegen im Modul.
  bilder: number
}

declare module 'claude-code' {
  interface PluginState {
    leifui: { stand: Shaped<Stand> }
  }
}
