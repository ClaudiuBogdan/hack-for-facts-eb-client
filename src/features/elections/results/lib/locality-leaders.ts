import { t } from '@lingui/core/macro'
import type { ElectionContest } from '@/schemas/elections-catalog'
import type { ElectionUatTable } from '@/schemas/election-uat-table'
import type { LocalityMapRow } from '../../analytics/components/county-places-shapes'
import { ballotName, placeName } from '../../analytics/lib/display-name'
import { lineLabel } from '../../analytics/lib/lines'
import { lineFor, paintOf, type Paint } from './contenders'

const COUNTY_OFFICES: ReadonlySet<string> = new Set(['chamber', 'senate', 'county_council'])
/** București has no localities inside it here: its sectors vote in its own contests. */
export const hasLocalityLeaders = ({ office, jurisdiction }: ElectionContest) => jurisdiction.placeType === 'county' && jurisdiction.countyCode !== 'B' && COUNTY_OFFICES.has(office)

/** Who had the most votes in each locality, from the county's one table; a tie or a place without figures stays uncoloured. */
export function localityLeaders(table: ElectionUatTable, county: string, pct: (share: number) => string) {
  const led = new Map<string, { readonly label: string; readonly paint: Paint; readonly places: number }>()
  const rows = table.siruta.map((siruta, index): LocalityMapRow => {
    const base = { siruta, name: placeName(table.name[index] ?? siruta), county, mapped: true }
    const leader = table.leader[index]
    const competitor = leader == null || table.tied[index] !== false ? undefined : table.competitors[leader]
    if (!competitor) return { ...base, cells: [table.tied[index] ? t`egalitate` : '—', '—'] }
    const line = lineFor(competitor)
    const paint = paintOf(line)
    const label = line === 'other' || line === 'ind' ? ballotName(competitor.label) : lineLabel(line)
    const votes = table.leaderVotes[index]
    const valid = Number(table.valid[index] ?? 0)
    const share = votes != null && valid > 0 ? pct(Number(votes) / valid) : '—'
    led.set(label, { label, paint, places: (led.get(label)?.places ?? 0) + 1 })
    return { ...base, shade: paint.fill, valueText: `${label}, ${share}`, cells: [label, share] }
  })
  return { rows, legend: [...led.values()].sort((a, b) => b.places - a.places || a.label.localeCompare(b.label, 'ro')) }
}
