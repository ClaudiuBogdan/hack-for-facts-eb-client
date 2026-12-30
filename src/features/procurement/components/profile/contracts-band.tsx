import { useState, type ReactNode } from 'react'
import { plural, t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { ArrowUpRight } from 'lucide-react'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import { HubLoadError, HubPending } from '@/features/statistics/components/hub/hub-chrome'
import type { ProcurementProfileAwardOrder } from '@/schemas/procurement-buyer'
import { CaRecordsOffError } from '../../api/procurement-contract-award-api'
import { useProfileAwards, useProfileMarks } from '../../hooks/use-profile-reads'
import type { AnalyticsUrlSearch } from '../../lib/analytics-model'
import { drawableMarks } from '../../lib/award-marks'
import { profileMarksCaption } from '../../lib/award-marks-text'
import { frameworksCount } from '../../lib/buyer-text'
import { caWindowOf, floorCut, type CaTotalFigure } from '../../lib/contract-award-model'
import { beforeFloorText, winnersUnnamedText } from '../../lib/contract-award-text'
import { contractsCount, countText, moneyText } from '../../lib/home-format'
import { procedureLabel } from '../../lib/home-model'
import { groupByNotice, type ProfileSide } from '../../lib/notice-groups'
import { procedureTones } from '../../lib/procedure-tones'
import { periodYear, type ProfilePeriod } from '../../lib/profile-period'
import { periodText } from '../../lib/profile-period-text'
import { MarkList } from '../awards/mark-list'
import { MarksHeading } from '../awards/marks-heading'
import { YearMarks } from '../awards/year-marks'
import { AnalyticsLink, CAPTION_CLASS, EMPTY_CLASS, OUT_LINK_CLASS, QUIET_NOTE_CLASS, ShareStrip } from '../supplier/supplier-parts'
import { AwardGroups } from './award-groups'

/**
 * Everything about contracts in one band, the same for an institution and for
 * a firm: how much, how the firms were chosen, when and how large, and which.
 */

/** The money as read: being read, not to be had now, not published for this firm, or its figures. */
export type MoneyState = 'pending' | 'none' | 'withheld' | readonly CaTotalFigure[]

/** What was awarded, and apart from it what the frameworks may reach: never one sum. */
function ContractsMoney({ money }: { readonly money: MoneyState }) {
  if (money === 'pending') return <HubPending rows={2} className="max-w-xl" />
  if (money === 'withheld') {
    return (
      <p className="text-sm text-muted-foreground" data-testid="supplier-award-totals-withheld">
        <Trans>Totalurile în lei nu sunt publicate deocamdată pentru acest furnizor.</Trans>
      </p>
    )
  }
  const figureOf = (kind: CaTotalFigure['valueKind']) => (money === 'none' ? undefined : money.find((figure) => figure.valueKind === kind && figure.recordCount > 0))
  const awarded = figureOf('awarded')
  const ceiling = figureOf('framework_ceiling')
  const entries = [
    // The sum's own number of contracts: a few of the period's may have no value that counts.
    awarded
      ? {
          key: 'awarded',
          value: awarded.sumLei,
          label: t`Contracte atribuite`,
          note: awarded.recordCount === 1 ? t`Valoarea atribuită, nu banii plătiți.` : t`Suma a ${contractsCount(awarded.recordCount)}: valoarea atribuită, nu banii plătiți.`,
        }
      : null,
    // One agreement's ceiling is its limit; several have a limit each, and no sum of theirs means anything.
    ceiling
      ? ceiling.recordCount === 1
        ? { key: 'ceiling', value: ceiling.sumLei, label: frameworksCount(1), note: t`plafonul lui: o limită, care nu se adună la contracte` }
        : { key: 'ceiling', value: null, label: frameworksCount(ceiling.recordCount), note: t`Fiecare are plafonul lui: o limită pentru comenzile care urmează, nu o cumpărătură.` }
      : null,
  ].filter((entry): entry is NonNullable<typeof entry> => entry !== null)
  // No figure given is not „none": the sums are then not to be had.
  if (entries.length === 0) return money === 'none' || money.length === 0 ? <p className="text-sm text-muted-foreground">{t`Sumele în lei nu sunt disponibile acum.`}</p> : null
  return (
    <dl className="grid gap-x-12 gap-y-6 sm:grid-cols-2">
      {entries.map((entry) => (
        <div key={entry.key} className="border-t pt-4">
          <dt className="text-sm font-medium text-foreground">{entry.label}</dt>
          <dd className="mt-1">
            {entry.value !== null ? (
              <span className="mb-1 block text-2xl font-semibold tabular-nums tracking-tight text-foreground sm:text-3xl">{moneyText(entry.value)}</span>
            ) : null}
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
  const tones = procedureTones(procedures.rows.map((row) => row.key))
  return (
    <div>
      <h3 className={CAPTION_CLASS}>
        <Trans>Cum au fost alese firmele, {contractsCount(total)}</Trans>
      </h3>
      <ShareStrip
        className="mt-3"
        label={t`Contractele, după procedură`}
        segments={[
          ...procedures.rows.map((row, index) => {
            const label = procedureLabel(row.key)
            return { key: row.key, label: label ? i18n._(label) : row.key, fraction: row.count / total, figure: countText(row.count), tone: tones[index] }
          }),
          ...(procedures.unlisted > 0
            ? [{ key: 'rest', label: t`Alte proceduri sau necunoscută`, fraction: procedures.unlisted / total, figure: countText(procedures.unlisted), rest: true }]
            : []),
        ]}
      />
    </div>
  )
}

/** How much of the period the list holds: „Aici sunt 50 din 1.260 de înregistrări ale perioadei." */
function partOfPeriodText(shown: number, total: number): string {
  const records = plural(total, { one: '# înregistrare', few: '# înregistrări', other: '# de înregistrări' })
  return t`Aici sunt ${countText(shown)} din ${records} ale perioadei.`
}

/** Fewer contracts than this are read faster in the list than in a drawing. */
const DRAWN_FROM = 5

const SORT_OF = { noi: 'awardDayDesc', valoare: 'amountDesc' } as const satisfies Readonly<Record<ProcurementProfileAwardOrder, string>>

/**
 * The band's content. The band itself is the page's, there from the first render: its menu follows the element, so it is
 * never put in anew when a read lands.
 */
export function PeriodContracts({
  side,
  cui,
  period,
  money,
  procedures,
  order,
  onOrder,
  all,
  children,
  footer,
}: {
  readonly side: ProfileSide
  readonly cui: string
  readonly period: ProfilePeriod
  readonly money: MoneyState
  /** Null while it is read or not answered; a failed read offers itself again. */
  readonly procedures: Procedures | { readonly retry: () => void } | null
  readonly order: ProcurementProfileAwardOrder
  readonly onOrder: (order: ProcurementProfileAwardOrder) => void
  /** The period's contracts in the analysis. */
  readonly all: AnalyticsUrlSearch | null
  /** What only one of the two pages says, before the list (a firm's partners). */
  readonly children?: ReactNode
  /** What only one of the two pages says, after it. */
  readonly footer?: ReactNode
}) {
  const window = caWindowOf(period)
  const read = useProfileAwards({ side, cui, window, sort: SORT_OF[order] })
  const marks = useProfileMarks({ side, cui, period })
  // A failed read shows no rows of an earlier answer.
  const data = read.isError ? undefined : read.data
  const off = read.error instanceof CaRecordsOffError
  // The list says whether the period's contracts have pages: none before the first published day, nor while the API serves
  // none. Their drawing waits for the period's first list, then stands while another order is read.
  const asked = `${side} ${cui} ${window.from} ${window.to}`
  const [drawable, setDrawable] = useState<string | null>(null)
  const said = off ? null : asked
  if (!read.isPending && drawable !== said) setDrawable(said)
  const words = periodText(period)
  const cut = data ? floorCut(window, data.floor) : null
  if (data && cut === 'before') return <p className={EMPTY_CLASS}>{beforeFloorText(data.floor)}</p>
  return (
    <div className="space-y-12">
      <ContractsMoney money={money} />
      {procedures ? 'retry' in procedures ? <HubLoadError onRetry={procedures.retry} /> : <ProcedureStrip procedures={procedures} /> : null}
      {drawable === asked ? <PeriodMarks read={marks} side={side} period={period} /> : null}
      {children}
      <div>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h3 className={CAPTION_CLASS}>
            <Trans>Contractele și acordurile-cadru, pe anunțuri</Trans>
          </h3>
          <IndicatorToggle
            label={t`Ordine`}
            options={[
              { key: 'noi', label: t`Cele mai noi` },
              { key: 'valoare', label: t`Cele mai mari` },
            ]}
            value={order}
            onChange={onOrder}
          />
        </div>
        <div className="mt-4">
          {off ? (
            <p className={EMPTY_CLASS}>
              <Trans>Contractele atribuite nu sunt disponibile acum.</Trans>
            </p>
          ) : read.isError ? (
            <HubLoadError onRetry={() => void read.refetch()} />
          ) : !data ? (
            <HubPending rows={8} />
          ) : data.total === 0 ? (
            <p className={EMPTY_CLASS}>
              {/* A period cut by the floor: nothing is said of the days not published. */}
              {cut === 'clipped' ? <Trans>Niciun contract atribuit publicat în {words}.</Trans> : <Trans>Niciun contract atribuit în {words}.</Trans>}
            </p>
          ) : (
            <>
              {data.winnersUnnamed ? <p className={`mb-3 ${QUIET_NOTE_CLASS}`}>{winnersUnnamedText()}</p> : null}
              <AwardGroups groups={groupByNotice(data.rows, side)} side={side} year={periodYear(period)} />
              {data.total > data.rows.length ? <p className={`mt-3 ${QUIET_NOTE_CLASS}`}>{partOfPeriodText(data.rows.length, data.total)}</p> : null}
              <AnalyticsLink search={all} hint={t`contractele din perioadă, în analiză`} kind="contracts-all" className={`mt-3 ${OUT_LINK_CLASS}`}>
                <Trans>Toate contractele din {words}</Trans>
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </AnalyticsLink>
            </>
          )}
          {footer}
        </div>
      </div>
    </div>
  )
}

/** The period's contracts by date and value, with the same ones as a list; nothing for a handful, which the list below says better. */
function PeriodMarks({ read, side, period }: { readonly read: ReturnType<typeof useProfileMarks>; readonly side: ProfileSide; readonly period: ProfilePeriod }) {
  if (read.isError) return <HubLoadError onRetry={() => void read.refetch()} />
  const marks = read.data
  if (!marks) return null
  const drawn = drawableMarks(marks.rows).length
  if (drawn < DRAWN_FROM) return null
  const caption = profileMarksCaption(marks, drawn, side, periodText(period))
  return (
    <div>
      <MarksHeading caption={caption} />
      <div className="mt-6 grid gap-10 lg:grid-cols-12 lg:gap-12">
        <YearMarks marks={marks.rows} from={period.from} label={caption} className="min-w-0 lg:col-span-7" />
        <MarkList marks={marks.rows} className="min-w-0 lg:col-span-5" />
      </div>
    </div>
  )
}
