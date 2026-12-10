import type { MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import type { ParliamentSpeechesSearch } from '@/schemas/parliament'
import type { StenogrameMandate } from '../api/stenograme-speaker-api'
import type { ChamberMarkChamber } from '../components/chamber-mark'
import { stenogramChamberLabel } from './stenogram-presentation'

/** The Stenograme list's chamber words and marks, in one place for the bar, the sheet, the chips and the rows. */

type Camera = NonNullable<ParliamentSpeechesSearch['camera']>

export const STENOGRAME_CAMERAS: readonly Camera[] = ['camera', 'senat', 'comun']

/** The kit's chamber names (`ChamberMark`), so a chamber is called the same on the bar, the chips and the rows. */
export const STENOGRAME_CAMERA_LABEL: Readonly<Record<Camera, MessageDescriptor>> = {
  camera: msg`Camera Deputaților`,
  senat: msg`Senat`,
  comun: msg`Camerele reunite`,
}

/** The API's chamber token as the kit's mark: `undefined` for a chamber the three marks do not name. */
export function toMarkChamber(chamber: string | undefined): ChamberMarkChamber | undefined {
  if (chamber === 'camera_deputatilor') return 'camera'
  if (chamber === 'senat' || chamber === 'comun') return chamber
  return undefined
}

/** „Senat 2004, 1996 · Camera Deputaților 1990": a person's chambers and legislatures, newest first, so namesakes differ. */
export function describeMandates(mandates: readonly StenogrameMandate[]): string {
  const byChamber = new Map<string, string[]>()
  const sorted = [...mandates].sort((left, right) => (right.legislature ?? '').localeCompare(left.legislature ?? ''))
  for (const mandate of sorted) {
    const chamber = stenogramChamberLabel(mandate.chamber)
    const terms = byChamber.get(chamber) ?? []
    if (mandate.legislature && !terms.includes(mandate.legislature)) terms.push(mandate.legislature)
    byChamber.set(chamber, terms)
  }
  return [...byChamber.entries()].map(([chamber, terms]) => (terms.length > 0 ? `${chamber} ${terms.join(', ')}` : chamber)).join(' · ')
}
