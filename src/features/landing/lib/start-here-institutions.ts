import { msg } from '@lingui/core/macro'
import type { MessageDescriptor } from '@lingui/core'

/**
 * The institutions the landing's start-here panel offers, shared by the panel and the landing's markdown
 * (`../agent/landing-markdown.ts`), so the two cannot drift.
 *
 * Each is described the way the search describes its results ("Primărie · Jud. Sibiu"), so a row here and a row in
 * the dropdown read as the same kind of thing. `county: null` is Bucharest, which is no county.
 */
export type StartHereInstitution = {
  readonly cui: string
  readonly name: string
  readonly kind: 'townHall' | 'ministry'
  readonly county: string | null
}

export const START_HERE_INSTITUTIONS: readonly StartHereInstitution[] = [
  { cui: '4270740', name: 'Municipiul Sibiu', kind: 'townHall', county: 'Sibiu' },
  { cui: '4267117', name: 'Municipiul București', kind: 'townHall', county: null },
  { cui: '4305857', name: 'Municipiul Cluj-Napoca', kind: 'townHall', county: 'Cluj' },
  { cui: '14756536', name: 'Municipiul Timișoara', kind: 'townHall', county: 'Timiș' },
  { cui: '4541580', name: 'Municipiul Iași', kind: 'townHall', county: 'Iași' },
  { cui: '4266456', name: 'Ministerul Sănătății', kind: 'ministry', county: null },
]

/**
 * A row's second line: what the institution is, and where, in the translator's language. The county is called
 * `name` because the variable's name is part of the message id: `Jud. {name}` is already translated, `Jud. {county}`
 * would be a new string.
 */
export function describeInstitution({ kind, county: name }: StartHereInstitution, translate: (descriptor: MessageDescriptor) => string): string {
  const what = translate(kind === 'townHall' ? msg`Primărie` : msg`Minister`)
  const where = name ? translate(msg`Jud. ${name}`) : 'București'
  return `${what} · ${where}`
}
