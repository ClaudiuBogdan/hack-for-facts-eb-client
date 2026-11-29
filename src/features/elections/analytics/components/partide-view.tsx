import { t } from '@lingui/core/macro'
import { HubFiguresBand, type HubFact } from '@/features/statistics/components/hub/hub-figures'
import { countyNameRo } from '@/lib/territory-counties'
import { ElectionsLoadError } from '../../catalog/catalog-parts'
import { usePartyResults } from '../hooks/use-elections-analytics'
import { useAnalyticsFormat } from '../lib/analytics-format'
import { leaderOf, lineLabel } from '../lib/lines'
import { changesOf, namedLinesOf, partyLinesOf, seatedLinesOf, shareOf } from '../lib/parties'
import type { SectionLink } from './mandate-view'
import { GainBars, PartyCard, ShareColumns, Slope } from './partide-charts'

/**
 * The Partide view: how the parties fared from one national election to the
 * next, 2020 → 2024, from six national results (the Chamber and the Senate,
 * the European Parliament, the local councils) read in one request.
 */

/** Four figures over the sections; one the figures cannot give is left out, never shown as 0. */
export function PartideFigures({ sectionLink }: { readonly sectionLink: SectionLink }) {
  const format = useAnalyticsFormat()
  const results = usePartyResults()
  if (results.status === 'pending') return <div className="h-36 animate-pulse bg-muted/30" aria-hidden="true" />
  if (results.status === 'error') return null
  const data = results.data
  const first = leaderOf(data.c2024?.votes ?? null)
  const firstBefore = leaderOf(data.c2020?.votes ?? null)
  // The band speaks for the whole Chamber: every named line, not only the ones the charts draw.
  const seated = seatedLinesOf(data.c2024)
  const seatedBefore = seatedLinesOf(data.c2020)
  const gain = changesOf(data.c2020, data.c2024, namedLinesOf(data), 'share')?.rows[0]
  const european = leaderOf(data.eu2024?.votes ?? null)
  const shareOfLeader = (leader: typeof first, ballot: typeof data.c2024) => (leader && leader !== 'tie' ? shareOf(ballot, leader.line) : null)
  const firstShare = shareOfLeader(first, data.c2024)
  const firstBeforeShare = shareOfLeader(firstBefore, data.c2020)
  const europeanShare = shareOfLeader(european, data.eu2024)
  const facts: HubFact[] = [
    ...(first && first !== 'tie' && firstShare !== null
      ? [
          {
            key: 'primul',
            value: 100 * firstShare,
            digits: 1,
            unit: '%',
            label: t`Cel mai votat la Cameră, 2024: ${lineLabel(first.line)}`,
            note: firstBefore && firstBefore !== 'tie' && firstBeforeShare !== null ? t`2020: ${lineLabel(firstBefore.line)}, ${format.pct(firstBeforeShare)}` : '',
            link: sectionLink('timp'),
          },
        ]
      : []),
    ...(seated !== null
      ? [
          {
            key: 'mandate',
            value: seated,
            digits: 0,
            label: t`Partide cu mandate la Cameră, 2024`,
            note: seatedBefore !== null ? t`2020: ${format.n(seatedBefore)}; fără minoritățile naționale` : t`fără minoritățile naționale`,
            link: sectionLink('fise'),
          },
        ]
      : []),
    ...(gain && gain.delta > 0
      ? [{ key: 'castig', value: 100 * gain.delta, digits: 1, unit: 'pp', label: t`Cel mai mare câștig la Cameră: ${lineLabel(gain.line)}`, note: t`2020 → 2024`, link: sectionLink('castiguri') }]
      : []),
    ...(european && european !== 'tie' && europeanShare !== null
      ? [{ key: 'europene', value: 100 * europeanShare, digits: 1, unit: '%', label: t`Cea mai votată listă la europarlamentare, 2024: ${lineLabel(european.line)}`, note: t`doar voturi`, link: sectionLink('ponderi') }]
      : []),
  ]
  if (facts.length === 0) return null
  return <HubFiguresBand facts={facts} locale={format.locale} plain arrow />
}

/** One section of the view. */
export function PartideSection({ section }: { readonly section: string }) {
  const format = useAnalyticsFormat()
  const results = usePartyResults()
  if (results.status === 'pending') return <div className="h-48 animate-pulse bg-muted/30" aria-hidden="true" />
  if (results.status === 'error') return <ElectionsLoadError onRetry={() => void results.refetch()}>{t`Nu am putut citi rezultatele partidelor.`}</ElectionsLoadError>
  const data = results.data
  const lines = partyLinesOf(data)
  const missing = data.lc2024?.missing ?? []
  const localScope = missing.length ? t`fără ${missing.map((code) => countyNameRo(code) ?? code).join(', ')}` : undefined
  switch (section) {
    case 'timp':
      return (
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
          <Slope label={t`Camera Deputaților, % din voturi`} years={['2020', '2024']} from={data.c2020} to={data.c2024} lines={lines} />
          <Slope label={t`Senatul, % din voturi`} years={['2020', '2024']} from={data.s2020} to={data.s2024} lines={lines} />
        </div>
      )
    case 'fise':
      return (
        <ul className="grid grid-cols-1 gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {lines.map((line) => (
            <PartyCard key={line} line={line} ballots={data} localScope={localScope} />
          ))}
        </ul>
      )
    case 'castiguri':
      return (
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
          <GainBars title={t`Camera: voturi, 2024 față de 2020`} changes={changesOf(data.c2020, data.c2024, lines, 'share')} format={format.points} />
          <GainBars title={t`Camera: mandate, 2024 față de 2020`} changes={changesOf(data.c2020, data.c2024, lines, 'seats')} format={format.signed} />
        </div>
      )
    case 'ponderi':
      return (
        <ShareColumns
          columns={[
            { key: 'c2020', label: t`Camera 2020`, ballot: data.c2020 },
            { key: 'c2024', label: t`Camera 2024`, ballot: data.c2024 },
            { key: 'eu2024', label: t`Europarlamentare 2024`, ballot: data.eu2024 },
            { key: 'lc2024', label: t`Consilii locale 2024`, ballot: data.lc2024, note: localScope },
          ]}
        />
      )
    default:
      return null
  }
}
