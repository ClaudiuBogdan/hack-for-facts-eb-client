import type { ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { RecordRows } from '@/features/procurement/components/home/home-rows'
import { Band, QUIET_NOTE_CLASS, type BandAnalysis } from '@/features/procurement/components/supplier/supplier-parts'
import { RecordList } from '@/features/procurement/components/supplier/supplier-rows'
import { categoryOfCode } from '@/features/procurement/lib/home-categories'
import { countText, monthText } from '@/features/procurement/lib/home-format'
import type { RecentRecord } from '@/features/procurement/lib/home-model'
import { periodYear, type ProfilePeriod } from '@/features/procurement/lib/profile-period'
import { HubLoadError, HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { CategoryPartiesRows } from './category-parties'
import { Glossary } from './glossary'
import { tidyPurchaseTitle } from './notice-groups'
import { useCategoryParties, type ProfileSide } from './reads'

/** The bands an institution's page and a firm's page draw alike, with the roles swapped. */

export function CategoryBand({ side, cui, period, analysis }: { readonly side: ProfileSide; readonly cui: string; readonly period: ProfilePeriod; readonly analysis: BandAnalysis }) {
  const read = useCategoryParties({ side, cui, period, enabled: true })
  if (read.data?.length === 0) return null
  return (
    <Band
      id="ce"
      idPrefix="profile"
      title={side === 'institution' ? <Trans>Ce cumpără direct și de la cine</Trans> : <Trans>Ce vinde direct</Trans>}
      lede={side === 'institution' ? <Trans>Fiecare bară e o categorie, împărțită între primele trei firme și ceilalți furnizori.</Trans> : <Trans>Fiecare bară e o categorie, după valoare.</Trans>}
      analysis={analysis}
    >
      {read.isError ? <HubLoadError onRetry={() => void read.refetch()} /> : read.data ? <CategoryPartiesRows side={side} rows={read.data} year={periodYear(period)} /> : <HubPending rows={8} />}
    </Band>
  )
}

const COLUMNS = 'lg:columns-2 lg:gap-12 [&>li]:break-inside-avoid'

/** The period's largest direct purchases, each by its category's words without the code. */
export function LargestDirectBand({
  firmCui,
  read,
  analysis,
}: {
  /** The firm whose page it is: its rows say the institution and never the firm. None on an institution's page. */
  readonly firmCui?: string
  readonly read: { readonly data: readonly RecentRecord[] | undefined; readonly isError: boolean; readonly retry: () => void }
  readonly analysis: BandAnalysis
}) {
  const { i18n } = useLingui()
  const list = read.data?.map((record) => ({ ...record, title: record.title ? tidyPurchaseTitle(record.title) : null }))
  const fallbackTitle = (record: { readonly cpvCode: string | null }) => (record.cpvCode ? i18n._(categoryOfCode(record.cpvCode).label) : null)
  if (list?.length === 0) return null
  return (
    <Band id="cele-mai-mari" idPrefix="profile" title={<Trans>Cele mai mari achiziții directe</Trans>} analysis={analysis}>
      {read.isError ? (
        <HubLoadError onRetry={read.retry} />
      ) : list ? (
        firmCui ? (
          <RecordList records={list} cui={firmCui} fallbackTitle={fallbackTitle} className={COLUMNS} />
        ) : (
          <RecordRows records={list} lead="title" fallbackTitle={fallbackTitle} showBuyer={false} plain className={COLUMNS} />
        )
      ) : (
        <HubPending rows={4} />
      )}
    </Band>
  )
}

/** The page's words, once, at its end; then who the page is about, what is not counted, and the source. */
export function ReadingBand({ facts, uncounted, through }: { readonly facts: readonly { readonly term: string; readonly value: ReactNode }[]; readonly uncounted: number | null; readonly through: string | null }) {
  return (
    <Band id="despre" idPrefix="profile" title={<Trans>Cum citești cifrele</Trans>} last>
      <Glossary>
        {facts.length > 0 ? (
          <dl className="mt-10 grid gap-x-10 gap-y-4 border-t pt-6 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {facts.map((fact) => (
              <div key={fact.term}>
                <dt className="text-muted-foreground">{fact.term}</dt>
                <dd className="mt-0.5 text-foreground">{fact.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        <div className={`mt-8 max-w-[80ch] space-y-2 ${QUIET_NOTE_CLASS}`}>
          {uncounted !== null ? (
            <p>
              <Trans>Alte {countText(uncounted)} înregistrări din SEAP nu sunt numărate ca achiziții directe: oferte refuzate sau expirate ori valori neconfirmate.</Trans>
            </p>
          ) : null}
          <p>
            <Trans>Sursa: SEAP, e-licitatie.ro. Achizițiile directe sunt fără TVA; la contracte, SEAP nu spune dacă valoarea include TVA.</Trans> {through ? t`Datele merg până în ${monthText(through)}.` : null}
          </p>
        </div>
      </Glossary>
    </Band>
  )
}
