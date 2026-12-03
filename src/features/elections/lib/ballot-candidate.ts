import type { ElectionCompetitor } from '@/schemas/elections-catalog'
import { ballotName } from '../analytics/lib/display-name'
import { lineLabel, printedPartyLine } from '../analytics/lib/lines'

export const isSingleSeatOffice = (office: string) => ['mayor', 'general_mayor', 'county_council_president', 'president'].includes(office)

/** SV4 identifies one printed candidate. Use the actual backing list when a short party name is unavailable. */
export function printedCandidate(candidate: { readonly label: string } | null | undefined, competitor: ElectionCompetitor) {
  if (!candidate) return null
  const name = ballotName(candidate.label)
  if (competitor.kind === 'independent') return name
  const line = printedPartyLine(competitor.label)
  const party = line !== 'other' ? lineLabel(line) : ballotName(competitor.label)
  return `${name} · ${party}`
}
