import type { panels } from './panels'

export type Key = keyof typeof panels
export const themes = [
  { id: 'teritorii', label: 'Orașe și comune', question: 'Unde crește populația?', art: 3, items: ['metro', 'localitati', 'd01', 'rural'] },
  { id: 'generatii', label: 'Generații', question: 'Cum s-a schimbat România?', art: 2, items: ['history', 'd07', 'copii', 'moves'] },
  { id: 'munca', label: 'Locuire și muncă', question: 'Unde construim și unde muncim?', art: 5, items: ['economie', 'd12', 'work', 'judete'] },
  { id: 'servicii', label: 'Servicii', question: 'Cât de aproape sunt școala și spitalul?', art: 6, items: ['sate', 'scoli', 'spitale'] },
  { id: 'administratie', label: 'Administrație', question: 'Ce poate spune un prag de populație?', art: 8, items: ['vecini', 'finante'] },
] as const satisfies readonly { readonly id: string; readonly label: string; readonly question: string; readonly art: number; readonly items: readonly Key[] }[]
export type Theme = (typeof themes)[number]
// Follow-up charts come straight after their lead chart, a step smaller.
export const more: Partial<Record<Key, readonly Key[]>> = {
  metro: ['d09', 'sold', 'd10'],
  d01: ['distributie'],
  rural: ['d02'],
  moves: ['ilfov'],
  d07: ['d05'],
  scoli: ['d16'],
  spitale: ['access'],
  finante: ['budget'],
}
export const findingsOf = (theme: Theme) =>
  theme.items.flatMap((key) => [{ key, sub: false }, ...(more[key] ?? []).map((sub) => ({ key: sub, sub: true }))])
