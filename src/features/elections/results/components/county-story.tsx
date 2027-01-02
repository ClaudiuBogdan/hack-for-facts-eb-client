import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { X } from 'lucide-react'
import { useInView } from 'react-intersection-observer'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import { countyName } from '../../analytics/components/harta-shared'
import { useAnalyticsFormat } from '../../analytics/lib/analytics-format'
import type { MayoraltyEdition } from '../../analytics/lib/mayoralties'
import type { ElectionEvent } from '@/schemas/elections-catalog'
import { ElectionsLoadError } from '../../catalog/catalog-parts'
import { officeTotalTarget } from '../../lib/election-days'
import { useViewCounties } from '../hooks/use-view-counties'
import { figureOf } from '../lib/contender-words'
import type { Contender } from '../lib/contenders'
import { isMayoralties, type View, type ViewSource } from '../lib/election-views'
import { sourceLabel } from '../lib/election-words'
import { bestCountyOf, type CountyResults } from '../lib/view-counties'
import { LeadersMap } from './leaders-map'
import { OfficeCountyResult, SectorsNote } from './office-county-result'
import { ResultBand, ResultLoading } from './result-frame'
import { Ranking, Swatch } from './result-marks'

const NEAR = '400px 0px'
const COUNTY_DETAIL: ReadonlySet<string> = new Set(['mayor', 'local_council'])
const BUCHAREST = 'B'
const BUCHAREST_CONTESTS = 'uat:179132'
const LINK = 'inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4 sm:min-h-0'

/** The contests behind the map: the chosen county's own, the Capital's two, the votes from abroad. Only offices the day has. */
function contestsAt(view: View, county: string | undefined): readonly { readonly key: string; readonly text: string }[] {
  const { day, office } = view.source
  const at = (name: string, place: string, text: string) => (day.offices.some((entry) => entry.office === name && entry.contests > 0) ? [{ key: `${day.occurrenceKey}:${name}:${place}`, text }] : [])
  if (office === 'chamber' || office === 'senate') return county ? at(office, `county:${county}`, t`Rezultatul complet din județ`) : at(office, 'diaspora', t`Votul din străinătate`)
  const isLocal = office === 'mayor' || office === 'county_council' || office === 'local_council' || office === 'county_council_president'
  if (!isLocal || !county) return []
  return county === BUCHAREST
    ? [...at('general_mayor', BUCHAREST_CONTESTS, t`Primarul general`), ...at('general_council', BUCHAREST_CONTESTS, t`Consiliul General`)]
    : [...at('county_council', `county:${county}`, t`Consiliul județean`), ...at('county_council_president', `county:${county}`, t`Președintele consiliului județean`)]
}

/** A national contest's own page shows one county as `?loc=`: the presidents, the European elections, the referendums. */
const placeOfContest = (view: View, county: string | undefined): string | null =>
  county && view.source.kind === 'result' && view.source.target.contestKey !== null ? view.source.target.contestKey : null

function CountyPanel({ view, county, rows, onClear }: { readonly view: View; readonly county: string | undefined; readonly rows: readonly Contender[] | null; readonly onClear: () => void }) {
  const { i18n } = useLingui()
  // A county the read does not hold has no contest to open.
  const contests = county && !rows ? [] : contestsAt(view, county)
  const national = rows ? placeOfContest(view, county) : null
  return (
    <div className="border bg-background p-5">
      <div className="mb-5 flex min-h-8 items-center justify-between gap-3">
        <h3 className="text-lg font-semibold tracking-tight">{county ? countyName(county) : t`România`}</h3>
        {county ? (
          <button type="button" onClick={onClear} className="inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:text-foreground sm:min-h-8">
            <X className="size-3.5" aria-hidden="true" />
            <Trans>Toată țara</Trans>
          </button>
        ) : (
          <span className="text-sm text-muted-foreground">{sourceLabel(i18n, view.source)}</span>
        )}
      </div>
      {county ? <p className="-mt-3 mb-4 text-sm text-muted-foreground">{county === BUCHAREST && view.source.office === 'county_council' ? t`Consiliul General` : sourceLabel(i18n, view.source)}</p> : null}
      <SectorsNote county={county} office={view.source.office} className="mb-4 text-sm text-muted-foreground" />
      {rows === null || rows.length === 0 ? (
        <p role="status" className="text-sm text-muted-foreground">
          <Trans>Județul nu are cifre în date.</Trans>
        </p>
      ) : (
        <Ranking key={county ?? ''} rows={rows} top={6} compact townHalls={isMayoralties(view.source)} />
      )}
      {contests.length > 0 || national ? (
        <ul className="mt-5 space-y-1.5 border-t pt-4 text-sm">
          {contests.map((item) => (
            <li key={item.key}>
              <Link to="/alegeri/contest/$contestKey" params={{ contestKey: item.key }} search={{ loc: undefined }} className={LINK}>
                {item.text}
              </Link>
            </li>
          ))}
          {national && county ? (
            <li>
              <Link to="/alegeri/contest/$contestKey" params={{ contestKey: national }} search={{ loc: `county:${county}` }} className={LINK}>
                <Trans>Rezultatul complet din județ</Trans>
              </Link>
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  )
}

const BEST = 4

/** Where each of the first did best: a way into the map. */
function BestCounties({ view, results, onChoose }: { readonly view: View; readonly results: CountyResults; readonly onChoose: (code: string) => void }) {
  const format = useAnalyticsFormat()
  if (view.source.office.startsWith('referendum')) return null
  const rows = view.rows.filter((row) => !row.bucket).slice(0, BEST).flatMap((row) => {
    const best = bestCountyOf(results, row, view.rows)
    return best ? [{ row, best }] : []
  })
  if (rows.length === 0) return null
  return (
    <div className="mt-6 px-5">
      <h3 className="text-sm font-semibold">{view.source.kind === 'mayoralties' ? <Trans>Județul cu cele mai multe primării</Trans> : <Trans>Cel mai bun județ</Trans>}</h3>
      <ul className="mt-2 divide-y text-sm">
        {rows.map(({ row, best }) => (
          <li key={row.key}>
            <button type="button" onClick={() => onChoose(best.code)} className="flex min-h-11 w-full items-center gap-2 text-left hover:bg-muted/40 sm:min-h-9">
              <Swatch row={row} />
              <span className="min-w-0 break-words text-muted-foreground">{row.name}</span>
              <span className="ml-auto shrink-0 font-medium text-foreground">{countyName(best.code)}</span>
              <span className="shrink-0 text-right tabular-nums text-muted-foreground">{figureOf(best.row, format)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * The result by county: the map and, beside it, the ranking of the country or of the county chosen. The county is the
 * page's address (`?zona=`), so a shared link opens on it; the result shown starts from the page's own and is chosen here.
 */
export function CountyStory({ event, views, leading, countryOnly, edition, onEditionRetry, county, onCounty }: {
  readonly event: ElectionEvent
  /** The results that can be drawn by county. */
  readonly views: readonly View[]
  readonly leading: ViewSource | null
  /** The page's office has figures for the whole country and for no county: known from the election's record, not from a read. */
  readonly countryOnly: boolean
  readonly edition: MayoraltyEdition | undefined
  /** The mayoralty table failed after the server's counts were shown: the map says so. */
  readonly onEditionRetry: (() => void) | null
  readonly county: string | undefined
  readonly onCounty: (code: string | undefined) => void
}) {
  const { i18n } = useLingui()
  // The map follows the page's result; a choice made here holds until that result changes.
  const [picked, setPicked] = useState<{ readonly key: string; readonly beside: string | null } | null>(null)
  const lead = leading?.key ?? null
  const { ref, inView } = useInView({ rootMargin: NEAR, triggerOnce: true })
  const view = views.find((item) => picked?.beside === lead && item.source.key === picked.key) ?? views.find((item) => item.source.key === lead) ?? views[0]
  if (!view) return null
  return (
    <ResultBand
      id="judete"
      title={<Trans>Pe județe</Trans>}
      lede={
        <>
          {view.source.day.status === 'annulled' ? <><Trans>Turul a fost anulat: cifrele sunt cele numărate înainte.</Trans> </> : null}
          {view.source.kind === 'mayoralties' ? <Trans>Culoarea arată lista cu cele mai multe primării din județ.</Trans> : view.source.office.startsWith('referendum') ? <Trans>Culoarea arată răspunsul cu cele mai multe voturi. Alege un județ pentru rezultatul lui.</Trans> : <Trans>Culoarea arată cine a avut cele mai multe voturi. Alege un județ pentru clasamentul lui.</Trans>}
        </>
      }
      aside={views.length > 1 ? <IndicatorToggle label={t`Ce arată harta`} value={view.source.key} onChange={(key) => setPicked({ key, beside: lead })} options={views.map((item) => ({ key: item.source.key, label: sourceLabel(i18n, item.source) }))} className="max-sm:grid-flow-row max-sm:w-full" /> : undefined}
    >
      <div ref={ref}>
        {county && leading && countryOnly ? (
          <p role="status" className="mb-8 border-y border-border/70 py-4 text-sm text-muted-foreground">
            {sourceLabel(i18n, leading)}: <Trans>Pentru această funcție sunt disponibile aici doar totalurile naționale.</Trans>
          </p>
        ) : null}
        <Counties key={view.source.key} event={event} view={view} edition={edition} onEditionRetry={onEditionRetry} near={inView} county={county} onCounty={onCounty} />
      </div>
    </ResultBand>
  )
}

function Counties({ event, view, edition, onEditionRetry, near, county, onCounty }: { readonly event: ElectionEvent; readonly view: View; readonly edition: MayoraltyEdition | undefined; readonly onEditionRetry: (() => void) | null; readonly near: boolean; readonly county: string | undefined; readonly onCounty: (code: string | undefined) => void }) {
  const read = useViewCounties(view, edition, near)
  const retry = read.state === 'error' ? read.retry : view.source.kind === 'mayoralties' && read.state === 'pending' ? onEditionRetry : null
  if (retry) {
    return (
      <ElectionsLoadError onRetry={retry}>
        <Trans>Rezultatele pe județe nu s-au încărcat.</Trans>
      </ElectionsLoadError>
    )
  }
  if (read.state !== 'served') return <ResultLoading className="h-96" />
  const { results } = read
  const rows = county ? (results.get(county)?.rows ?? null) : view.rows
  // The councils' and the mayors' votes in a county have no contest of their own to open: every figure stands here.
  const detail = county && rows && view.source.kind === 'result' && COUNTY_DETAIL.has(view.source.office) ? officeTotalTarget(event, view.source.day, { total: view.source.office, zona: county }) : null
  return (
    <>
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-8">
        <LeadersMap results={results} country={view.rows} onChoose={onCounty} label={view.source.office.startsWith('referendum') ? t`Răspunsul cu cele mai multe voturi în fiecare județ` : t`Cine a fost primul în fiecare județ`} {...(county ? { chosen: county } : {})} />
      </div>
      <aside className="min-w-0 lg:col-span-4" aria-live="polite">
        <CountyPanel view={view} county={county} rows={rows} onClear={() => onCounty(undefined)} />
        {county ? null : <BestCounties view={view} results={results} onChoose={onCounty} />}
      </aside>
    </div>
      {detail && county ? (
        <div className="mt-12 border-t pt-8">
          <h3 className="mb-6 text-lg font-semibold">{t`${countyName(county)}: toate cifrele`}</h3>
          <OfficeCountyResult key={detail.jurisdiction.placeKey} target={detail} day={view.source.day} />
        </div>
      ) : null}
    </>
  )
}
