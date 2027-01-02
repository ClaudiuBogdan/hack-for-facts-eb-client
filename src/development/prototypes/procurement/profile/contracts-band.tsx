import { useState } from 'react'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { ArrowUpRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import { AnalyticsLink, Band, CAPTION_CLASS, EMPTY_CLASS, OUT_LINK_CLASS, QUIET_NOTE_CLASS, ShareStrip } from '@/features/procurement/components/supplier/supplier-parts'
import type { AnalyticsUrlSearch } from '@/features/procurement/lib/analytics-model'
import { frameworksCount } from '@/features/procurement/lib/buyer-text'
import { caWindowOf, type CaTotalFigure } from '@/features/procurement/lib/contract-award-model'
import { contractsCount, countText, moneyText } from '@/features/procurement/lib/home-format'
import { procedureLabel } from '@/features/procurement/lib/home-model'
import { periodYear, type ProfilePeriod } from '@/features/procurement/lib/profile-period'
import { periodText } from '@/features/procurement/lib/profile-period-text'
import { HubLoadError, HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { drawable, type Marks } from '../shared/award-rows'
import { MarkList } from '../shared/mark-list'
import { YearMarks } from '../shared/year-marks'
import { AwardGroups } from './award-groups'
import { groupByNotice } from './notice-groups'
import { useProfileAwards, type AwardOrder, type ProfileSide } from './reads'

/**
 * Everything about contracts in one band, the same for an institution and for
 * a firm: how much, how the firms were chosen, when and how large, and which.
 */

/** The money as read: being read, not to be had now, or its figures. */
export type MoneyState = 'pending' | 'none' | readonly CaTotalFigure[]

/** What was awarded, and apart from it what the frameworks may reach: never one sum. */
function ContractsMoney({ money }: { readonly money: MoneyState }) {
  if (money === 'pending') return <HubPending rows={2} className="max-w-xl" />
  const figureOf = (kind: CaTotalFigure['valueKind']) => (money === 'none' ? undefined : money.find((figure) => figure.valueKind === kind && figure.recordCount > 0))
  const awarded = figureOf('awarded')
  const ceiling = figureOf('framework_ceiling')
  const entries = [
    awarded ? { key: 'awarded', value: awarded.sumLei, label: contractsCount(awarded.recordCount), note: t`valoarea atribuită, nu banii plătiți` } : null,
    // One agreement's ceiling is its limit; several have a limit each, and no sum of theirs means anything.
    ceiling
      ? ceiling.recordCount === 1
        ? { key: 'ceiling', value: ceiling.sumLei, label: frameworksCount(1), note: t`plafonul lui: o limită, care nu se adună la contracte` }
        : { key: 'ceiling', value: null, label: frameworksCount(ceiling.recordCount), note: t`Fiecare are plafonul lui: o limită pentru comenzile care urmează, nu o cumpărătură.` }
      : null,
  ].filter((entry): entry is NonNullable<typeof entry> => entry !== null)
  if (entries.length === 0) return money === 'none' ? <p className="text-sm text-muted-foreground">{t`Sumele în lei nu sunt disponibile acum.`}</p> : null
  return (
    <dl className="grid gap-x-12 gap-y-6 sm:grid-cols-2">
      {entries.map((entry) => (
        <div key={entry.key} className="border-t pt-4">
          <dt className="text-sm font-medium text-foreground">{entry.label}</dt>
          <dd className="mt-1">
            {entry.value !== null ? <span className="mb-1 block text-2xl font-semibold tabular-nums tracking-tight text-foreground sm:text-3xl">{moneyText(entry.value)}</span> : null}
            <span className="block text-sm text-muted-foreground">{entry.note}</span>
          </dd>
        </div>
      ))}
    </dl>
  )
}

export interface Procedures {
  readonly rows: readonly { readonly key: string; readonly count: number }[]
  readonly unlisted: number
}

function ProcedureStrip({ procedures }: { readonly procedures: Procedures }) {
  const { i18n } = useLingui()
  const total = procedures.rows.reduce((sum, row) => sum + row.count, 0) + procedures.unlisted
  if (total === 0) return null
  return (
    <div>
      <h3 className={CAPTION_CLASS}>
        <Trans>Cum au fost alese firmele, {contractsCount(total)}</Trans>
      </h3>
      <ShareStrip
        className="mt-3"
        label={t`Contractele, după procedură`}
        segments={[
          ...procedures.rows.map((row) => {
            const label = procedureLabel(row.key)
            return { key: row.key, label: label ? i18n._(label) : row.key, fraction: row.count / total, figure: countText(row.count) }
          }),
          ...(procedures.unlisted > 0 ? [{ key: 'rest', label: t`Alte proceduri sau necunoscută`, fraction: procedures.unlisted / total, figure: countText(procedures.unlisted), rest: true }] : []),
        ]}
      />
    </div>
  )
}

/** Fewer contracts than this are read faster in the list than in a drawing. */
const DRAWN_FROM = 5

/** What the drawing holds, counted as drawn: a contract with no amount in lei has no place in it, nor a firm's joint win. */
function marksCaption(marks: Marks, drawn: number, side: ProfileSide, words: string): string {
  const count = contractsCount(drawn)
  if (marks.rows.length < marks.total) return t`Cele mai mari din ${words}, după dată și valoare: ${count} din ${countText(marks.total)}`
  if (drawn === marks.total) return t`Contractele din ${words}, după dată și valoare`
  return side === 'firm' ? t`${count} din ${words} câștigate singură, după dată și valoare` : t`${count} din ${words} cu valoare în lei, după dată și valoare`
}

export function ContractsBand({
  side,
  cui,
  period,
  lede,
  money,
  procedures,
  all,
  children,
}: {
  readonly side: ProfileSide
  readonly cui: string
  readonly period: ProfilePeriod
  readonly lede?: ReactNode
  readonly money: MoneyState
  readonly procedures: Procedures | null
  /** The period's contracts in the analysis. */
  readonly all: AnalyticsUrlSearch | null
  /** What only one of the two pages says, before the list (a firm's partners). */
  readonly children?: ReactNode
}) {
  const [order, setOrder] = useState<AwardOrder>('awardDayDesc')
  const read = useProfileAwards({ side, cui, period, window: caWindowOf(period), order })
  const words = periodText(period)
  const marks = read.data?.marks ?? null
  const drawn = marks ? drawable(marks.rows).length : 0
  const shown = read.data?.rows.length ?? 0
  return (
    <Band id="contracte" idPrefix="profile" title={<Trans>Contractele</Trans>} lede={lede}>
      <div className="space-y-12">
        <ContractsMoney money={money} />
        {procedures ? <ProcedureStrip procedures={procedures} /> : null}
        {marks && drawn >= DRAWN_FROM ? (
          <div>
            <h3 className={CAPTION_CLASS}>{marksCaption(marks, drawn, side, words)}</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              <Trans>Fiecare punct e un contract. Pe scara din stânga, fiecare treaptă e de zece ori mai mare.</Trans>
            </p>
            <div className="mt-6 grid gap-10 lg:grid-cols-12 lg:gap-12">
              <YearMarks marks={marks.rows} from={period.from} label={marksCaption(marks, drawn, side, words)} className="min-w-0 lg:col-span-7" />
              <MarkList marks={marks.rows} className="min-w-0 lg:col-span-5" />
            </div>
          </div>
        ) : null}
        {children}
        <div>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h3 className={CAPTION_CLASS}>
              <Trans>Contractele și acordurile-cadru, pe anunțuri</Trans>
            </h3>
            <IndicatorToggle
              label={t`Ordine`}
              options={[
                { key: 'awardDayDesc', label: t`Cele mai noi` },
                { key: 'amountDesc', label: t`Cele mai mari` },
              ]}
              value={order}
              onChange={setOrder}
            />
          </div>
          <div className="mt-4">
            {read.isError ? (
              <HubLoadError onRetry={() => void read.refetch()} />
            ) : !read.data ? (
              <HubPending rows={8} />
            ) : read.data.total === 0 ? (
              <p className={EMPTY_CLASS}>
                <Trans>Niciun contract atribuit în {words}.</Trans>
              </p>
            ) : (
              <>
                <AwardGroups groups={groupByNotice(read.data.rows, side)} side={side} year={periodYear(period)} />
                {read.data.total > shown ? (
                  <p className={`mt-3 ${QUIET_NOTE_CLASS}`}>
                    <Trans>
                      Aici sunt {countText(shown)} din {countText(read.data.total)} de înregistrări ale perioadei.
                    </Trans>
                  </p>
                ) : null}
                <AnalyticsLink search={all} hint={t`contractele din perioadă, în analiză`} kind="contracts-all" className={`mt-3 ${OUT_LINK_CLASS}`}>
                  <Trans>Toate contractele din {words}</Trans>
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </AnalyticsLink>
              </>
            )}
          </div>
        </div>
      </div>
    </Band>
  )
}
