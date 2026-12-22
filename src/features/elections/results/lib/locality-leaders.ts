import { plural, t } from '@lingui/core/macro'
import type { ElectionContest } from '@/schemas/elections-catalog'
import type { ElectionUatTable } from '@/schemas/election-uat-table'
import type { LocalityMapRow } from '../../analytics/components/county-places-shapes'
import { placeName } from '../../analytics/lib/display-name'
import { lineFor, listName, paintOf } from './contenders'

const COUNTY_OFFICES: ReadonlySet<string> = new Set(['chamber', 'senate', 'county_council'])
/** București has no localities inside it here: its sectors vote in its own contests. */
export const hasLocalityLeaders = ({ office, jurisdiction }: ElectionContest) => jurisdiction.placeType === 'county' && jurisdiction.countyCode !== 'B' && COUNTY_OFFICES.has(office)

type Grey = { readonly fill: string; readonly swatch: string }
/** Lists without a colour of their own, by how many localities they led; the ones after these are one row, „alte liste". */
const LIST_GREYS: readonly Grey[] = [
  { fill: 'fill-stone-400', swatch: 'bg-stone-400' },
  { fill: 'fill-stone-300', swatch: 'bg-stone-300' },
  { fill: 'fill-slate-400', swatch: 'bg-slate-400' },
]
const OTHER_LISTS: Grey = { fill: 'fill-neutral-200', swatch: 'bg-neutral-200' }
/** An independent is a person: each keeps an own dark shade, the first the one the site gives them. */
const PERSON_GREYS: readonly Grey[] = [paintOf('ind'), { fill: 'fill-slate-600', swatch: 'bg-slate-600' }, { fill: 'fill-slate-800', swatch: 'bg-slate-800' }]

export interface LocalityLeader {
  readonly label: string
  readonly swatch: string
  readonly places: number
}

type Quality = ElectionUatTable['qualityDefaults'][number]

/** A place's quality by column: its exception, else the table's default (as Hartă reads it). */
function qualityOf(table: ElectionUatTable) {
  const defaults = new Map(table.qualityDefaults.map((quality) => [quality.column, quality]))
  const exceptions = new Map(table.qualityExceptions.map(({ placeIndex, quality }) => [`${placeIndex}:${quality.column}`, quality]))
  return (index: number): readonly Quality[] => ['leader', 'leaderVotes', 'valid'].flatMap((column) => exceptions.get(`${index}:${column}`) ?? defaults.get(column) ?? [])
}

/**
 * Who had the most votes in each locality, from the county's one table. A tie, an annulled contest and a place without
 * figures stay uncoloured; a share is given only over settled, whole counts; what qualifies a place is said on its row.
 */
export function localityLeaders(table: ElectionUatTable, county: string, pct: (share: number) => string) {
  const qualityAt = qualityOf(table)
  const places = table.siruta.map((siruta, index) => {
    const qualities = qualityAt(index)
    const has = (issue: string) => qualities.some((quality) => quality.issues.includes(issue))
    const partial = qualities.some((quality) => quality.completeness === 'partial')
    const suspect = qualities.some((quality) => quality.status === 'SUSPECT')
    const annulled = has('CONTAINS_ANNULLED_CONTEST')
    const at = table.leader[index]
    const competitor = annulled || at == null || table.tied[index] !== false ? undefined : table.competitors[at]
    const votes = table.leaderVotes[index]
    const valid = Number(table.valid[index] ?? 0)
    return {
      siruta,
      name: placeName(table.name[index] ?? siruta),
      competitor,
      label: competitor ? listName(competitor) : null,
      share: competitor && votes != null && valid > 0 && !partial && !suspect ? pct(Number(votes) / valid) : '—',
      status: annulled ? t`scrutin anulat` : table.tied[index] ? t`egalitate` : has('INCOMPLETE_BALLOT_ROSTER') ? t`listă incompletă` : '—',
      notes: [...(partial ? [t`date parțiale`] : []), ...(suspect ? [t`defect cunoscut`] : [])],
      unchecked: qualities.some((quality) => quality.status === 'UNCHECKED'),
    }
  })
  const counts = new Map<string, number>()
  for (const { label } of places) if (label !== null) counts.set(label, (counts.get(label) ?? 0) + 1)
  const order = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ro')).map(([label]) => label)
  const paints = new Map<string, Grey>()
  let lists = 0
  let people = 0
  for (const label of order) {
    const line = lineFor(places.find((place) => place.label === label)!.competitor!)
    paints.set(label, line === 'other' ? (LIST_GREYS[lists++] ?? OTHER_LISTS) : line === 'ind' ? (PERSON_GREYS[people++] ?? PERSON_GREYS[2]!) : paintOf(line))
  }
  const rows = places.map(({ siruta, name, label, share, status, notes }): LocalityMapRow => {
    const words = [label ?? status, ...notes].join(' · ')
    return { siruta, name, county, mapped: true, cells: [words, share], ...(label === null ? {} : { shade: paints.get(label)!.fill, valueText: `${words}, ${share}` }) }
  })
  const row = (label: string): LocalityLeader => ({ label, swatch: paints.get(label)!.swatch, places: counts.get(label)! })
  const folded = order.filter((label) => paints.get(label) === OTHER_LISTS)
  const legend = [
    ...order.filter((label) => paints.get(label) !== OTHER_LISTS).map(row),
    ...(folded.length > 0 ? [{ label: folded.length === 1 ? folded[0]! : t`alte liste`, swatch: OTHER_LISTS.swatch, places: folded.reduce((sum, label) => sum + counts.get(label)!, 0) }] : []),
  ]
  const without = places.filter((place) => place.label === null).length
  const notes = [
    ...(places.some((place) => place.unchecked) ? [t`Verificarea unora dintre cifre este incompletă.`] : []),
    ...(table.unmatched.count > 0 ? [plural(table.unmatched.count, { one: '# localitate din date nu are loc pe harta de azi.', few: '# localități din date nu au loc pe harta de azi.', other: '# de localități din date nu au loc pe harta de azi.' })] : []),
  ]
  return { rows, legend, without, notes }
}
