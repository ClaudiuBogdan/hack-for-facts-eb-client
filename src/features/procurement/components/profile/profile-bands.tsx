import type { ReactNode } from 'react'
import { useInView } from 'react-intersection-observer'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { HubLoadError, HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { useCategoryParties } from '../../hooks/use-profile-reads'
import { monthText } from '../../lib/home-format'
import type { RecentRecord } from '../../lib/home-model'
import type { ProfileSide } from '../../lib/notice-groups'
import { periodYear, spansTwoYears, type ProfilePeriod } from '../../lib/profile-period'
import { cutoffRuleText, periodText } from '../../lib/profile-period-text'
import { Band, EMPTY_CLASS, QUIET_NOTE_CLASS, type BandAnalysis } from '../supplier/supplier-parts'
import { CategoryPartiesRows } from './category-parties'
import { Glossary } from './glossary'
import { LargestPurchases } from './largest-purchases'

/** The bands an institution's page and a firm's page draw alike, with the roles swapped. */

/** The period's direct purchases by category, an institution's cut into their first suppliers. Only for a period that has direct purchases. */
export function CategoryBand({
  side,
  cui,
  period,
  idPrefix,
  analysis,
}: {
  readonly side: ProfileSide
  readonly cui: string
  readonly period: ProfilePeriod
  readonly idPrefix: string
  readonly analysis: BandAnalysis
}) {
  // The page's heaviest read: only for a reader within a screen of its place. The place is there until the answer lands.
  const { ref, inView } = useInView({ rootMargin: '100% 0px', fallbackInView: true })
  const read = useCategoryParties(side, cui, period, inView)
  return (
    <Band
      id="ce"
      idPrefix={idPrefix}
      title={side === 'institution' ? <Trans>Ce cumpără direct și de la cine</Trans> : <Trans>Ce vinde direct</Trans>}
      lede={
        side === 'institution' ? (
          <Trans>Fiecare bară e o categorie, împărțită între primele trei firme și ceilalți furnizori.</Trans>
        ) : (
          <Trans>Fiecare bară e o categorie, după valoare.</Trans>
        )
      }
      analysis={analysis}
    >
      {read.isError ? (
        <HubLoadError onRetry={() => void read.refetch()} />
      ) : read.data === undefined ? (
        <div ref={ref}>
          <HubPending rows={8} />
        </div>
      ) : read.data === null || read.data.rows.length === 0 ? (
        // The period has purchases (the profile counts them): no category is one not read, never „none".
        <p className={EMPTY_CLASS}>{t`Categoriile achizițiilor nu s-au putut citi acum.`}</p>
      ) : (
        <CategoryPartiesRows {...read.data} year={periodYear(period)} />
      )}
    </Band>
  )
}

/** Two columns of rows on a wide screen, the rows kept whole. */
const COLUMNS = 'lg:columns-2 lg:gap-12 [&>li]:break-inside-avoid'

/** The period's largest direct purchases. */
export function LargestDirectBand({
  side,
  period,
  idPrefix,
  read,
  analysis,
}: {
  readonly side: ProfileSide
  readonly period: ProfilePeriod
  readonly idPrefix: string
  readonly read: { readonly data: readonly RecentRecord[] | undefined; readonly isError: boolean; readonly retry: () => void }
  readonly analysis: BandAnalysis
}) {
  const records = read.data
  return (
    <Band id="cele-mai-mari" idPrefix={idPrefix} title={<Trans>Cele mai mari achiziții directe</Trans>} analysis={records && records.length > 0 ? analysis : undefined}>
      {records ? (
        records.length === 0 ? (
          <p className={EMPTY_CLASS}>
            <Trans>Nicio achiziție directă în {periodText(period)} cu valoare publicată.</Trans>
          </p>
        ) : (
          <LargestPurchases side={side} records={records} withYear={spansTwoYears(period)} className={COLUMNS} />
        )
      ) : read.isError ? (
        <HubLoadError onRetry={read.retry} />
      ) : (
        <HubPending rows={6} />
      )}
    </Band>
  )
}

/** The page's words, once, at its end; then who the page is about, how far the data goes, and the source. */
export function ReadingBand({
  idPrefix,
  facts,
  through,
  children,
}: {
  readonly idPrefix: string
  readonly facts: readonly { readonly term: string; readonly value: ReactNode }[]
  /** The newest month complete enough to read; null when it is not known. */
  readonly through: string | null
  /** What only this page has to explain. */
  readonly children?: ReactNode
}) {
  return (
    <Band id="despre" idPrefix={idPrefix} title={<Trans>Cum citești cifrele</Trans>} last>
      <Glossary>
        {facts.length > 0 ? (
          <dl className="mt-10 grid gap-x-10 gap-y-4 border-t pt-6 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {facts.map((fact) => (
              <div key={fact.term} className="min-w-0">
                <dt className="text-muted-foreground">{fact.term}</dt>
                <dd className="mt-0.5 text-foreground">{fact.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        <div className={`mt-8 max-w-[80ch] space-y-2 ${QUIET_NOTE_CLASS}`}>
          {children}
          <p>
            <Trans>Sursa: SEAP, e-licitatie.ro. Achizițiile directe sunt fără TVA; la contracte, SEAP nu spune dacă valoarea include TVA.</Trans>
          </p>
          {through ? (
            <p>
              <Trans>Datele merg până în {monthText(through)}.</Trans> {cutoffRuleText()}
            </p>
          ) : null}
        </div>
      </Glossary>
    </Band>
  )
}
