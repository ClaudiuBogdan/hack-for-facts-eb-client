import { PROCEDURE_OPEN, PROCEDURE_SIMPLIFIED, PROCEDURE_UNPUBLISHED } from './home-trends'

/** The award procedures a reader meets on several pages, each in one tone wherever it is drawn. */
export const PROCEDURE_TONES = {
  [PROCEDURE_OPEN]: 'bg-choropleth-5',
  [PROCEDURE_SIMPLIFIED]: 'bg-choropleth-3',
  [PROCEDURE_UNPUBLISHED]: 'bg-foreground/75',
} as const

/** Every other procedure, in the order listed: paler than the named ones, and never the grey of a rest. */
const OTHER_TONES = ['bg-primary/35', 'bg-primary/25', 'bg-primary/15'] as const

/** A tone for each procedure of a list, by SEAP's own words (as `procedureShare` compares them). */
export function procedureTones(keys: readonly string[]): readonly string[] {
  const named: Readonly<Record<string, string | undefined>> = PROCEDURE_TONES
  let others = 0
  return keys.map((key) => named[key.trim().toLowerCase()] ?? OTHER_TONES[Math.min(others++, OTHER_TONES.length - 1)]!)
}
