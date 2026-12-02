import { t } from '@lingui/core/macro'
import { HubFiguresBand, type HubFact } from '@/features/statistics/components/hub/hub-figures'
import { partyScope } from '../lib/partide-notes'
import { ElectionsLoadError } from '../../catalog/catalog-parts'
import { usePartyHistory, usePartyResults } from '../hooks/use-elections-analytics'
import { useAnalyticsFormat } from '../lib/analytics-format'
import { isKnownLeader, leaderOf, lineLabel } from '../lib/lines'
import { changesOf, partyComparisonBasis, namedLinesOf, partyLinesOf, seatedLinesOf, seriesLinesOf, seriesOf, shareOf, type Series } from '../lib/parties'
import type { SectionLink } from './mandate-view'
import type { FamilyOffice } from '../lib/party-families'
import { GainBars, PartyCard, SeriesChart, ShareColumns } from './partide-charts'

/**
 * The Partide view: how the parties fared from one national election to the
 * next. The latest change, 2020 → 2024, from six national results read in one
 * request; the history (owner, 29 November 2026), the Chamber and the Senate
 * from 1992 and the European Parliament from 2007, from a second read, with
 * the older lists linked by their ballot names.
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
  const chamberBasis = partyComparisonBasis([data.c2020, data.c2024], [first, firstBefore].filter(isKnownLeader).map((leader) => leader.line))
  const firstShare = isKnownLeader(first) ? shareOf(data.c2024, first.line, chamberBasis) : null
  const firstBeforeShare = isKnownLeader(firstBefore) ? shareOf(data.c2020, firstBefore.line, chamberBasis) : null
  const europeanShare = isKnownLeader(european) ? shareOf(data.eu2024, european.line) : null
  const facts: HubFact[] = [
    ...(isKnownLeader(first) && firstShare !== null
      ? [
          {
            key: 'primul',
            value: 100 * firstShare.value,
            digits: 1,
            unit: '%',
            label: t`Cel mai votat la Cameră, 2024: ${lineLabel(first.line)}`,
            note: isKnownLeader(firstBefore) && firstBeforeShare !== null ? t`2020: ${lineLabel(firstBefore.line)}, ${format.pct(firstBeforeShare.value)}` : '',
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
    ...(isKnownLeader(european) && europeanShare !== null
      ? [{ key: 'europene', value: 100 * europeanShare.value, digits: 1, unit: '%', label: t`Cea mai votată listă la europarlamentare, 2024: ${lineLabel(european.line)}`, note: t`ponderea voturilor`, link: sectionLink('ponderi') }]
      : []),
  ]
  if (facts.length === 0) return null
  return <HubFiguresBand facts={facts} locale={format.locale} plain arrow />
}

/** One section of the view. */
export function PartideSection({ section }: { readonly section: string }) {
  const format = useAnalyticsFormat()
  const results = usePartyResults()
  const history = usePartyHistory(section === 'timp' || section === 'ponderi')
  if (results.status === 'pending') return <div className="h-48 animate-pulse bg-muted/30" aria-hidden="true" />
  if (results.status === 'error') return <ElectionsLoadError onRetry={() => void results.refetch()}>{t`Nu am putut citi rezultatele partidelor.`}</ElectionsLoadError>
  const data = results.data
  const lines = partyLinesOf(data)
  switch (section) {
    case 'timp': {
      if (history.status === 'pending') return <div className="h-80 animate-pulse bg-muted/30" aria-hidden="true" />
      if (history.status === 'error') return <ElectionsLoadError onRetry={() => void history.refetch()}>{t`Nu am putut citi alegerile mai vechi.`}</ElectionsLoadError>
      const series = seriesOf(history.data, data)
      const chart = (label: string, elections: Series, office: FamilyOffice) => <SeriesChart label={label} series={elections} lines={seriesLinesOf(elections)} office={office} />
      return (
        <div className="grid max-w-4xl grid-cols-1 gap-14">
          {chart(t`Camera Deputaților, % din voturi, 1992–2024`, series.chamber, 'parliament')}
          {chart(t`Senatul, % din voturi, 1992–2024`, series.senate, 'parliament')}
          {chart(t`Parlamentul European, % din voturi, 2007–2024`, series.european, 'european')}
        </div>
      )
    }
    case 'fise':
      return (
        <ul className="grid grid-cols-1 gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {lines.map((line) => (
            <PartyCard key={line} line={line} ballots={data} />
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
    case 'ponderi': {
      if (history.status === 'pending') return <div className="h-80 animate-pulse bg-muted/30" aria-hidden="true" />
      if (history.status === 'error') return <ElectionsLoadError onRetry={() => void history.refetch()}>{t`Nu am putut citi alegerile mai vechi.`}</ElectionsLoadError>
      const series = seriesOf(history.data, data)
      return (
        <div className="space-y-12">
          <div>
            <h3 className="mb-4 text-sm font-semibold uppercase tracking-wide text-muted-foreground">{t`Camera Deputaților`}</h3>
            <ShareColumns columns={series.chamber.map((item) => ({ key: `c${item.year}`, label: item.year, ballot: item.ballot }))} />
          </div>
          <div>
            <h3 className="mb-4 text-sm font-semibold uppercase tracking-wide text-muted-foreground">{t`Senatul`}</h3>
            <ShareColumns columns={series.senate.map((item) => ({ key: `s${item.year}`, label: item.year, ballot: item.ballot }))} />
          </div>
          <div>
            <h3 className="mb-4 text-sm font-semibold uppercase tracking-wide text-muted-foreground">{t`Europarlamentare și consilii locale`}</h3>
            <ShareColumns
              columns={[
                ...series.european.map((item) => ({ key: `eu${item.year}`, label: t`Europarlamentare ${item.year}`, ballot: item.ballot })),
                { key: 'lc2024', label: t`Consilii locale 2024`, ballot: data.lc2024, note: partyScope(data.lc2024?.missingVotes) },
              ]}
            />
          </div>
        </div>
      )
    }
    default:
      return null
  }
}
