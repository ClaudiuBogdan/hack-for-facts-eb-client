import { Trans, useLingui } from '@lingui/react/macro'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { STUDY_DISPLAY, STUDY_PLACE_ROLE } from '../../../components/study-theme'
import { formatStudyPercent } from '../../../lib/study-format'
import type { StudyLocale } from '../../../registry/study-types'
import { localized } from '../../../registry/study-types'
import { COVERAGE_WORDS } from '../article/words'
import { CLAIMS } from '../index'
import { METRO_COVERAGE_LEGEND, METRO_COVERAGE_ROWS, type MetroCoverageRow } from './metro-coverage-data'

/**
 * The metropolitan-coverage figure: one measure at a time, because the four
 * are four separate facts with four reference periods and never a series.
 * Every number comes from `METRO_COVERAGE_ROWS`; the one sentence of limits
 * under each measure is that claim's own text from the ledger.
 *
 * The measures are a row of tabs marked by a rule, not by boxes: the chosen
 * one carries a full-strength rule and full-strength text. It renders on the
 * server as it does in the browser. Without script the tabs do not switch, so
 * the tab row itself prints every measure's total and period, and the table
 * under the figure carries all twelve values.
 */

const CELLS = Array.from({ length: 100 }, (_, index) => index)

function share(value: number): number {
  return Math.min(1, Math.max(0, value))
}

function width(fraction: number): string {
  return `${(fraction * 100).toFixed(2)}%`
}

/**
 * A hundred squares, one per percent of the country, filled in reading order:
 * the municipalities first, then their surroundings, each from its own value.
 * The square where a part ends is filled only as far as its decimals go, so
 * nothing is rounded to a whole square.
 */
function Waffle({ row }: { readonly row: MetroCoverageRow }) {
  return (
    <div className="grid w-full max-w-64 grid-cols-10 gap-0.5" aria-hidden="true">
      {CELLS.map((cell) => {
        const cores = share(row.cores - cell)
        const surroundings = share(row.cores + row.surroundings - cell) - cores
        return (
          <span key={cell} className={`relative aspect-square overflow-hidden ${STUDY_PLACE_ROLE.rest.fill}`}>
            {cores > 0 ? <span className={`absolute inset-y-0 left-0 ${STUDY_PLACE_ROLE.core.fill}`} style={{ width: width(cores) }} /> : null}
            {surroundings > 0 ? (
              <span className={`absolute inset-y-0 ${STUDY_PLACE_ROLE.surroundings.fill}`} style={{ left: width(cores), width: width(surroundings) }} />
            ) : null}
          </span>
        )
      })}
    </div>
  )
}

function limitsOf(row: MetroCoverageRow, locale: StudyLocale): string | null {
  const limitations = CLAIMS.find((claim) => claim.id === row.claimId)?.limitations
  return limitations ? localized(limitations, locale) : null
}

function Part({ role, label, value }: { readonly role: keyof typeof STUDY_PLACE_ROLE; readonly label: string; readonly value: string | null }) {
  return (
    <div className="flex items-baseline gap-3 border-t py-2.5">
      <span className={`size-3 shrink-0 translate-y-0.5 ${STUDY_PLACE_ROLE[role].fill}`} aria-hidden="true" />
      <dt className="min-w-0 flex-1 text-sm leading-5">{label}</dt>
      {value ? (
        <dd className="text-lg leading-6 font-semibold tabular-nums">{value}</dd>
      ) : (
        <dd className="text-xs leading-5 text-muted-foreground">
          <Trans>fără cifră proprie în registru</Trans>
        </dd>
      )}
    </div>
  )
}

function Panel({ row, locale }: { readonly row: MetroCoverageRow; readonly locale: StudyLocale }) {
  return (
    // Narrow: the number the reader just chose, then the squares, then the parts. Wide: the squares beside all of it.
    <div className="grid gap-x-10 gap-y-5 @xl/figure:grid-cols-[minmax(0,16rem)_minmax(0,1fr)] @xl/figure:items-start">
      <div className="min-w-0 @xl/figure:col-start-2">
        <p className="text-sm leading-5 text-muted-foreground">
          {localized(row.measure, locale)} · {localized(row.reference, locale)}
        </p>
        <p className={`mt-2 text-6xl leading-none font-bold tracking-[-0.04em] tabular-nums @xl/figure:text-7xl ${STUDY_DISPLAY}`}>{formatStudyPercent(row.total, locale)}</p>
        <p className="mt-2 text-sm leading-5">{localized(COVERAGE_WORDS.ofRomania, locale)}</p>
      </div>
      <div className="@xl/figure:col-start-1 @xl/figure:row-span-2 @xl/figure:row-start-1">
        <Waffle row={row} />
      </div>
      <div className="min-w-0 @xl/figure:col-start-2">
        <dl className="border-b">
          <Part role="core" label={localized(METRO_COVERAGE_LEGEND.cores, locale)} value={formatStudyPercent(row.cores, locale)} />
          <Part role="surroundings" label={localized(METRO_COVERAGE_LEGEND.surroundings, locale)} value={formatStudyPercent(row.surroundings, locale)} />
          <Part role="rest" label={localized(METRO_COVERAGE_LEGEND.rest, locale)} value={null} />
        </dl>
        {/*
          The four measures' limits are stacked in one cell and only this measure's is shown, so the cell is as tall
          as the longest of them and the figure keeps its height from one measure to the next.
        */}
        <div className="mt-4 grid border-l-2 border-border pl-3 text-sm leading-6 text-pretty">
          {METRO_COVERAGE_ROWS.map((other) => (
            <p key={other.key} aria-hidden={other.key === row.key ? undefined : true} className={`col-start-1 row-start-1 ${other.key === row.key ? '' : 'invisible'}`}>
              {limitsOf(other, locale)}
            </p>
          ))}
        </div>
      </div>
    </div>
  )
}

/** A tab without a box: a rule above it, full strength on the chosen measure. */
const TRIGGER =
  'flex h-auto min-h-20 cursor-pointer flex-col items-start justify-between gap-2 rounded-none border-t-2 border-border bg-transparent px-0 pt-3 pb-1 text-left whitespace-normal text-muted-foreground transition-colors hover:border-muted-foreground hover:text-foreground data-[state=active]:border-foreground data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none motion-reduce:transition-none'

export function MetroCoverageView({ locale }: { readonly locale: StudyLocale }) {
  const { t } = useLingui()
  return (
    <>
      <Tabs defaultValue={METRO_COVERAGE_ROWS[0]?.key}>
        <TabsList aria-label={t`Alege măsura`} className="grid h-auto w-full grid-cols-2 items-stretch gap-x-5 gap-y-3 rounded-none bg-transparent p-0 @2xl/figure:grid-cols-4">
          {METRO_COVERAGE_ROWS.map((row) => (
            <TabsTrigger key={row.key} value={row.key} className={TRIGGER}>
              <span className="block">
                <span className="block text-sm leading-5 font-semibold">{localized(row.measure, locale)}</span>
                <span className="block text-xs leading-4 font-normal">{localized(row.reference, locale)}</span>
              </span>
              <span className="block text-xl leading-6 font-semibold tabular-nums">{formatStudyPercent(row.total, locale)}</span>
            </TabsTrigger>
          ))}
        </TabsList>
        {METRO_COVERAGE_ROWS.map((row) => (
          <TabsContent key={row.key} value={row.key} className="mt-10">
            <Panel row={row} locale={locale} />
          </TabsContent>
        ))}
      </Tabs>
      <p className="mt-8 max-w-[40rem] text-xs leading-5 text-pretty text-muted-foreground">{localized(COVERAGE_WORDS.scale, locale)}</p>
    </>
  )
}
