import { t } from '@lingui/core/macro'
import { HubFiguresBand, type HubFact } from '@/features/statistics/components/hub/hub-figures'
import type { TurnoutDayKey } from '@/schemas/elections-results'
import { ElectionsLoadError } from '../../catalog/catalog-parts'
import { useElectionEvents } from '../../hooks/use-elections-catalog'
import { useCountyTurnout, usePlaceKinds, usePlaceTurnout, useTurnoutDays } from '../hooks/use-elections-analytics'
import { useAnalyticsFormat } from '../lib/analytics-format'
import { ANNULLED_DAYS, TURNOUT_OCCURRENCES, dayLabel, rateSpan } from '../lib/turnout'
import { CountyPickerTiles, SectionPending } from './analytics-charts'
import type { SectionLink } from './mandate-view'
import { AbroadBars, CountyTurnoutMaps, DayBars, KindRates, PlaceRates } from './prezenta-charts'

/**
 * The Prezență view: how many voted, where and when, 2020–2025. The days and abroad answer for the whole country;
 * the counties on the five days that serve them; a county's localities at the Chamber, one county at a time (owner,
 * 29 November 2026).
 */

/** The days whose round the events name annulled (the presidential first round of 24 November 2024). */
function useAnnulledDays(): ReadonlySet<TurnoutDayKey> {
  const events = useElectionEvents({})
  const annulled = new Set((events.data?.items ?? []).flatMap((event) => event.occurrences.filter((occurrence) => occurrence.status === 'annulled').map((occurrence) => occurrence.occurrenceKey)))
  return new Set((Object.keys(TURNOUT_OCCURRENCES) as TurnoutDayKey[]).filter((key) => ANNULLED_DAYS.includes(key) || annulled.has(TURNOUT_OCCURRENCES[key])))
}

/** Three figures over the sections; one the figures cannot give is left out, never shown as 0. */
export function PrezentaFigures({ sectionLink }: { readonly sectionLink: SectionLink }) {
  const format = useAnalyticsFormat()
  const days = useTurnoutDays()
  if (days.status === 'pending') return <div className="h-36 animate-pulse bg-muted/30" aria-hidden="true" />
  if (days.status === 'error') return null
  const last = days.data[days.data.length - 1]
  const abroad = [...days.data].reverse().find((day) => day.abroad !== null && day.abroadShare !== null)
  const rate = last?.rate === null || !last ? t`rata nu e în date` : last.rateKind === 'derived' ? t`${format.pct(last.rate)}, calculată` : format.pct(last.rate)
  // The band speaks for the whole country, whatever county the address names.
  const facts: HubFact[] = [
    ...(last?.voted
      ? [{ key: 'ultima', value: last.voted / 1_000_000, digits: 2, unit: t`mil.`, label: t`Au votat, ${dayLabel(last.key)}`, note: t`în toată țara; ${rate}`, link: sectionLink('timp') }]
      : []),
    ...(abroad?.abroadShare
      ? [
          {
            key: 'strainatate',
            value: 100 * abroad.abroadShare,
            digits: 1,
            unit: '%',
            label: t`Voturi din străinătate, ${dayLabel(abroad.key)}`,
            note: t`din toate voturile din țară și din străinătate; nu o rată`,
            link: sectionLink('strainatate'),
          },
        ]
      : []),
    { key: 'zile', value: days.data.length, digits: 0, label: t`Zile de vot în date`, note: t`2020–2025`, link: sectionLink('timp') },
  ]
  return <HubFiguresBand facts={facts} locale={format.locale} plain arrow />
}

function CountyFirst({ onJudet }: { readonly onJudet: (code: string | undefined) => void }) {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
      <CountyPickerTiles onChoose={onJudet} />
      <p className="max-w-[46ch] text-sm leading-relaxed text-muted-foreground">{t`Localitățile se citesc județ cu județ, la Cameră: alege un județ pe hartă sau din întrebare.`}</p>
    </div>
  )
}

/** One section of the view. */
export function PrezentaSection({ section, judet, onJudet }: { readonly section: string; readonly judet: string | undefined; readonly onJudet: (code: string | undefined) => void }) {
  const days = useTurnoutDays(section === 'timp' || section === 'strainatate')
  const counties = useCountyTurnout(section === 'judete')
  const places = usePlaceTurnout(section === 'localitati' || section === 'tip' ? judet : undefined)
  const kinds = usePlaceKinds(section === 'tip' && judet !== undefined)
  const annulled = useAnnulledDays()
  const pending = <div className="h-48 animate-pulse bg-muted/30" aria-hidden="true" />
  switch (section) {
    case 'timp':
    case 'strainatate':
      if (days.status === 'pending') return pending
      if (days.status === 'error') return <ElectionsLoadError onRetry={() => void days.refetch()}>{t`Nu am putut citi prezența.`}</ElectionsLoadError>
      return section === 'timp' ? <DayBars days={days.data} annulled={annulled} /> : <AbroadBars days={days.data} annulled={annulled} />
    case 'judete':
      if (counties.status === 'pending') return pending
      if (counties.status === 'error') return <ElectionsLoadError onRetry={() => void counties.refetch()}>{t`Nu am putut citi prezența pe județe.`}</ElectionsLoadError>
      return <CountyTurnoutMaps counties={counties.data} annulled={annulled} chosen={judet} onChoose={(code) => onJudet(code === judet ? undefined : code)} />
    case 'localitati':
    case 'tip': {
      if (!judet) return <CountyFirst onJudet={onJudet} />
      if (places.status === 'pending') return pending
      if (places.status === 'error') return <ElectionsLoadError onRetry={() => void places.refetch()}>{t`Nu am putut citi localitățile.`}</ElectionsLoadError>
      if (section === 'localitati') return <PlaceRates c2020={places.data.c2020} c2024={places.data.c2024} span={rateSpan(places.data.c2020, places.data.c2024)} />
      if (kinds.status === 'pending') return pending
      if (kinds.status === 'error') return <SectionPending state="waits">{t`Felul localităților nu s-a putut încărca.`}</SectionPending>
      return <KindRates c2020={places.data.c2020} c2024={places.data.c2024} kinds={kinds.data} sectors={judet === 'B'} />
    }
    default:
      return null
  }
}
