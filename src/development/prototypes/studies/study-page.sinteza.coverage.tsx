import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { StudyFigureTable } from '@/features/studies/components/study-figure-table'
import { StudySourceList } from '@/features/studies/components/study-source-list'
import { STUDY_PLACE_ROLE } from '@/features/studies/components/study-theme'
import { useStudy } from '@/features/studies/components/use-study'
import { CLAIMS } from '@/features/studies/content/populatia-si-mobilitatea-romaniei'
import { METRO_COVERAGE_LEGEND, METRO_COVERAGE_ROWS, type MetroCoverageRow } from '@/features/studies/content/populatia-si-mobilitatea-romaniei/figures/metro-coverage-data'
import { formatStudyPercent } from '@/features/studies/lib/study-format'
import { VerifyLink, findFigure } from './article-opening.shared'
import { SINTEZA_DISPLAY, SINTEZA_FOCUS, SINTEZA_ID } from './study-page.sinteza.theme'

/**
 * The metropolitan-coverage figure as direction D's interactive module, with
 * its frames taken off: one measure at a time, because the four are four
 * separate facts with four reference periods and never a series. Every number
 * comes from `METRO_COVERAGE_ROWS`; the one sentence of limits under each
 * measure is that claim's own text from the ledger.
 *
 * The measures are a row of tabs marked by a rule, not by boxes: the chosen
 * one carries a full-strength rule and full-strength text. Without script the
 * tabs do not switch, so the tab row itself prints every measure's total and
 * period, and the table under the module carries all twelve values.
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

function limitsOf(row: MetroCoverageRow): string | null {
  return CLAIMS.find((claim) => claim.id === row.claimId)?.limitations?.ro ?? null
}

function Part({ role, label, value }: { readonly role: keyof typeof STUDY_PLACE_ROLE; readonly label: string; readonly value: string | null }) {
  return (
    <div className="flex items-baseline gap-3 border-t py-2.5">
      <span className={`size-3 shrink-0 translate-y-0.5 ${STUDY_PLACE_ROLE[role].fill}`} aria-hidden="true" />
      <dt className="min-w-0 flex-1 text-sm leading-5">{label}</dt>
      {value ? (
        <dd className="text-lg leading-6 font-semibold tabular-nums">{value}</dd>
      ) : (
        <dd className="text-xs leading-5 text-muted-foreground">fără cifră proprie în registru</dd>
      )}
    </div>
  )
}

function Panel({ row }: { readonly row: MetroCoverageRow }) {
  const limits = limitsOf(row)
  return (
    // Narrow: the number the reader just chose, then the squares, then the parts. Wide: the squares beside all of it.
    <div className="grid gap-x-10 gap-y-5 @xl/figure:grid-cols-[minmax(0,16rem)_minmax(0,1fr)] @xl/figure:items-start">
      <div className="min-w-0 @xl/figure:col-start-2">
        <p className="text-sm leading-5 text-muted-foreground">
          {row.measure.ro} · {row.reference.ro}
        </p>
        <p className={`mt-2 text-6xl leading-none font-bold tracking-[-0.04em] tabular-nums @xl/figure:text-7xl ${SINTEZA_DISPLAY}`}>{formatStudyPercent(row.total, 'ro')}</p>
        <p className="mt-2 text-sm leading-5">din totalul României, în municipii și împrejurimi</p>
      </div>
      <div className="@xl/figure:col-start-1 @xl/figure:row-span-2 @xl/figure:row-start-1">
        <Waffle row={row} />
      </div>
      <div className="min-w-0 @xl/figure:col-start-2">
        <dl className="border-b">
          <Part role="core" label={METRO_COVERAGE_LEGEND.cores.ro} value={formatStudyPercent(row.cores, 'ro')} />
          <Part role="surroundings" label={METRO_COVERAGE_LEGEND.surroundings.ro} value={formatStudyPercent(row.surroundings, 'ro')} />
          <Part role="rest" label={METRO_COVERAGE_LEGEND.rest.ro} value={null} />
        </dl>
        {/*
          The four measures' limits are stacked in one cell and only this measure's is shown, so the cell is as tall
          as the longest of them and the module keeps its height from one measure to the next.
        */}
        <div className="mt-4 grid border-l-2 border-border pl-3 text-sm leading-6 text-pretty">
          {METRO_COVERAGE_ROWS.map((other) =>
            other.key === row.key ? (
              <p key={other.key} className="col-start-1 row-start-1">
                {limits}
              </p>
            ) : (
              <p key={other.key} className="invisible col-start-1 row-start-1" aria-hidden="true">
                {limitsOf(other)}
              </p>
            ),
          )}
        </div>
      </div>
    </div>
  )
}

/** A tab without a box: a rule above it, full strength on the chosen measure. */
const TRIGGER =
  'flex h-auto min-h-20 cursor-pointer flex-col items-start justify-between gap-2 rounded-none border-t-2 border-border bg-transparent px-0 pt-3 pb-1 text-left whitespace-normal text-muted-foreground transition-colors hover:border-muted-foreground hover:text-foreground data-[state=active]:border-foreground data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none motion-reduce:transition-none'

export function SintezaCoverageFigure({ id }: { readonly id: string }) {
  const figure = findFigure(id)
  const { sources } = useStudy()
  const titleId = `${SINTEZA_ID}-figura-${figure.id}-titlu`
  const first = METRO_COVERAGE_ROWS[0]
  // No download ships while a source's reuse terms are unverified (docs/studies/README.md).
  const reuseUnverified = sources.some((source) => figure.sourceIds.includes(source.id) && source.reuse === 'unverified')
  return (
    <figure
      id={`${SINTEZA_ID}-figura-${figure.id}`}
      aria-labelledby={titleId}
      className="col-span-full my-10 scroll-mt-20 border-t border-foreground pt-6 @4xl/sinteza:my-14 @4xl/sinteza:pt-8"
    >
      <div className="grid gap-x-14 gap-y-8 @5xl/sinteza:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="@container/figure min-w-0">
          <h3
            id={titleId}
            className={`max-w-[40rem] text-2xl leading-8 font-semibold tracking-[-0.02em] text-balance @4xl/sinteza:text-3xl @4xl/sinteza:leading-9 ${SINTEZA_DISPLAY}`}
          >
            {figure.title.ro}
          </h3>
          <Tabs defaultValue={first?.key} className="mt-7">
            <TabsList aria-label="Alege măsura" className="grid h-auto w-full grid-cols-2 items-stretch gap-x-5 gap-y-3 rounded-none bg-transparent p-0 @2xl/figure:grid-cols-4">
              {METRO_COVERAGE_ROWS.map((row) => (
                <TabsTrigger key={row.key} value={row.key} className={TRIGGER}>
                  <span className="block">
                    <span className="block text-sm leading-5 font-semibold">{row.measure.ro}</span>
                    <span className="block text-xs leading-4 font-normal">{row.reference.ro}</span>
                  </span>
                  <span className="block text-xl leading-6 font-semibold tabular-nums">{formatStudyPercent(row.total, 'ro')}</span>
                </TabsTrigger>
              ))}
            </TabsList>
            {METRO_COVERAGE_ROWS.map((row) => (
              <TabsContent key={row.key} value={row.key} className="mt-10">
                <Panel row={row} />
              </TabsContent>
            ))}
          </Tabs>
          <p className="mt-8 max-w-[40rem] text-xs leading-5 text-pretty text-muted-foreground">
            Un pătrat este 1% din totalul României. Pătratul în care se termină o parte este umplut doar cât arată zecimalele ei, deci desenul nu rotunjește; valorile
            exacte sunt cele scrise alături. Fiecare parte este desenată din propria valoare, nu ca diferență.
          </p>
          <StudyFigureTable figure={figure} className="mt-3" />
        </div>
        <figcaption className="flex min-w-0 flex-col gap-4 border-t pt-4 @5xl/sinteza:border-t-0 @5xl/sinteza:pt-1">
          <p className="text-sm leading-6 text-pretty">{figure.caption.ro}</p>
          <StudySourceList sourceIds={figure.sourceIds} />
          <div className="flex flex-col gap-1">
            <VerifyLink figure={figure} className={`w-fit ${SINTEZA_FOCUS}`} />
            {reuseUnverified ? (
              <p className="text-xs leading-5 text-pretty text-muted-foreground">Datele nu se pot descărca încă: verificăm condițiile de reutilizare ale surselor.</p>
            ) : null}
          </div>
        </figcaption>
      </div>
    </figure>
  )
}
