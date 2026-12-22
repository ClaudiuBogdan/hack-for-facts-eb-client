import type { ReactNode } from 'react'
import { useInView } from 'react-intersection-observer'
import { t } from '@lingui/core/macro'
import { HubFiguresBand, type HubFact } from '@/features/statistics/components/hub/hub-figures'
import { countyNameRo } from '@/lib/territory-counties'
import { ElectionsLoadError } from '../../catalog/catalog-parts'
import { useScopedMandates } from '../hooks/use-scoped-mandates'
import { useAnalyticsFormat } from '../lib/analytics-format'
import { ordered, total, type Line, type LineCount } from '../lib/lines'
import { isDerivedMayoraltyYear, type MayoraltyEdition } from '../lib/mayoralties'
import { mayoraltyCounts } from '../lib/mayoralty-ranking'
import { useMayoraltyEditions } from '../hooks/use-elections-analytics'
import { stateOf } from './harta-shared'
import type { LocalMandates } from '../lib/mandates'
import { Absent, CountyTiles, PhasePair, Semicircle, Waffle } from './analytics-charts'

/**
 * The Mandate view: who holds the mayoralties and the council seats after the
 * local elections of 2024, for the whole country or one county. The national
 * figures leave out the counties the API names as missing (București); a
 * county council's two allocation phases are drawn apart.
 */

const countyName = (code: string) => countyNameRo(code) ?? code

/** A link to one of the view's sections, written by the page as its jump row writes them (every key, `dupa` set). */
export type SectionLink = (section: string) => (label: ReactNode, className: string) => ReactNode

/** Four figures over the sections; a missing one is left out, never shown as 0. */
export function MandateFigures({ judet, initial, sectionLink }: { readonly judet: string | undefined; readonly initial?: LocalMandates; readonly sectionLink: SectionLink }) {
  const format = useAnalyticsFormat()
  const scoped = useScopedMandates(judet, initial)
  if (scoped.status === 'pending') return <div className="h-36 animate-pulse bg-muted/30" aria-hidden="true" />
  if (scoped.status === 'error') return null
  const jump = sectionLink
  // The national totals say what they leave out, as the API names it; a county's figures are that county's.
  const missing = scoped.data?.missing ?? []
  const national = missing.length ? t`fără ${missing.map(countyName).join(', ')}` : t`toată țara`
  const where = judet === 'B' ? t`în București` : judet ? t`în județul ${countyName(judet)}` : national
  const facts: HubFact[] = [
    ...(scoped.mayors ? [{ key: 'primari', value: total(scoped.mayors), digits: 0, label: t`Primari`, note: where, link: jump('primarii') }] : []),
    ...(scoped.councillors ? [{ key: 'consilieri', value: total(scoped.councillors), digits: 0, label: t`Consilieri locali`, note: where, link: jump('consilieri') }] : []),
    ...(scoped.first
      ? [
          {
            key: 'consiliu',
            value: total(scoped.first),
            digits: 0,
            label: judet === 'B' ? t`Consilieri generali, prima repartizare` : t`Consilieri județeni, prima repartizare`,
            note: scoped.second ? t`a doua repartizare: ${format.n(total(scoped.second))}; nu se adună` : t`a doua repartizare: nu e încă în date`,
            link: jump('consiliu'),
          },
        ]
      : []),
    ...(!judet && scoped.data
      ? [{ key: 'judete', value: scoped.data.counties.filter((county) => county.mayors).length, digits: 0, label: t`Județe cu date`, note: t`din 41 și București`, link: jump('judete') }]
      : []),
  ]
  if (facts.length === 0) return <p className="py-8 text-sm text-muted-foreground">{t`${countyName(judet ?? '')}: mandatele nu sunt încă în date.`}</p>
  return <HubFiguresBand facts={facts} locale={format.locale} plain arrow />
}

const EARLIER_YEARS = ['2016', '2020'] as const
const EDITION_SKELETON = <div className="h-48 animate-pulse bg-muted/30" aria-hidden="true" />

/**
 * Use the published waffle's palette, pooling unrecognised lists in the same other bucket. `without` leaves out the
 * counties the published 2024 total leaves out, so the three waffles cover the same places.
 */
function waffleLines(edition: MayoraltyEdition, without: readonly string[]) {
  const { wins, missing } = mayoraltyCounts({ edition, without })
  const values = new Map<Line, number>()
  for (const { line, value } of wins.values()) {
    values.set(line, (values.get(line) ?? 0) + value)
  }
  return { rows: ordered([...values].map(([line, value]) => ({ line, value, suspect: false }))), missing }
}

function MayorsByElection({ county, chosen, published, without }: {
  readonly county?: string
  readonly chosen: boolean
  readonly published: readonly LineCount[] | null
  /** The counties the national published mayor total leaves out; empty for a county, or without the published data. */
  readonly without: readonly string[]
}) {
  const format = useAnalyticsFormat()
  // Read when the section is on screen: a margin ahead of it reached it right after hydration on every landing.
  const { ref, inView } = useInView({ rootMargin: '0px', triggerOnce: true })
  const editions = useMayoraltyEditions(chosen || inView ? EARLIER_YEARS : [], county)
  const waffle = (year: string, rows: readonly LineCount[] | null, missing = 0) => {
    const label = year !== '2024' && isDerivedMayoraltyYear(year) ? t`${year} (rezultat derivat din voturi)` : year
    return rows?.length ? (
      <div key={year} className="min-w-0">
        <p className="mb-3 text-sm font-medium text-foreground">{label}</p>
        <Waffle rows={rows} per={county ? 1 : 20} columns={25} />
        {missing > 0 ? <p className="mt-2 text-xs text-muted-foreground">{t`Fără rezultat: ${format.n(missing)}`}</p> : null}
      </div>
    ) : <Absent key={year} label={label} />
  }
  return (
    <div ref={ref} className="grid gap-6 lg:grid-cols-3">
      {EARLIER_YEARS.map((year, index) => {
        const query = editions[index]
        // One skeleton before the read starts and while it is pending, so the section keeps its height.
        if (!query) return <div key={year}>{EDITION_SKELETON}</div>
        if (!query.isSuccess) return <div key={year}>{stateOf([query], t`Nu am putut citi rezultatele pentru primării.`, EDITION_SKELETON)}</div>
        const { rows, missing } = waffleLines(query.data, without)
        return waffle(year, rows, missing)
      })}
      {waffle('2024', published)}
    </div>
  )
}

/** One section of the view. */
export function MandateSection({
  section,
  chosen = false,
  judet,
  initial,
  onJudet,
}: {
  readonly section: string
  readonly chosen?: boolean
  readonly judet: string | undefined
  readonly initial?: LocalMandates
  readonly onJudet: (code: string | undefined) => void
}) {
  const scoped = useScopedMandates(judet, initial)
  if (scoped.status === 'pending') return <div className="h-48 animate-pulse bg-muted/30" aria-hidden="true" />
  if (scoped.status === 'error') return <ElectionsLoadError onRetry={scoped.retry}>{t`Nu am putut citi mandatele.`}</ElectionsLoadError>
  switch (section) {
    case 'primarii':
      return scoped.mayors ? <Waffle rows={scoped.mayors} per={judet ? 1 : 10} columns={judet ? 25 : 50} /> : <Absent label={t`Primarii`} />
    case 'consilieri':
      return scoped.councillors ? <Waffle rows={scoped.councillors} per={judet ? 10 : 100} columns={judet ? 30 : 50} /> : <Absent label={t`Consilierii locali`} />
    case 'consiliu':
      if (judet === 'B' && !scoped.first && !scoped.second && !scoped.final) return <Absent label={t`Consiliul General al Municipiului București`} />
      return (
        <div className="space-y-8">
          <PhasePair first={scoped.first} second={scoped.second} />
          {scoped.final ? <Semicircle rows={scoped.final} label={t`Mandate în repartizarea finală`} /> : null}
        </div>
      )
    case 'judete':
      return (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)]">
          <CountyTiles
            counties={new Map((scoped.data?.counties ?? []).map((county) => [county.code, county.mayors]))}
            chosen={judet}
            onChoose={(code) => onJudet(code === judet ? undefined : code)}
          />
          <p className="max-w-[46ch] text-sm leading-relaxed text-muted-foreground">
            {t`Fiecare județ în culoarea partidului cu cele mai multe primării. Gri înseamnă lider nedeterminat. Conturul punctat indică lipsa datelor sau o egalitate. Un punct portocaliu marchează un defect cunoscut. Alege un județ ca să vezi doar cifrele lui.`}
          </p>
        </div>
      )
    case 'alegeri':
      return <MayorsByElection county={judet} chosen={chosen} published={scoped.mayors} without={judet ? [] : (scoped.data?.mayorMissing ?? [])} />
    default:
      return null
  }
}
