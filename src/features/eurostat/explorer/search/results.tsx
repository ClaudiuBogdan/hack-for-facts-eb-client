import { useLayoutEffect, useRef } from 'react'
import { t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react'
import { Trans } from '@lingui/react/macro'
import { Link } from '@tanstack/react-router'
import { ChevronRight, ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EU, type MetricId } from '@/features/eurostat/model'
import { cn, formatNumber } from '@/lib/utils'
import { datasetTitle } from '../../dataset/titles'
import { HOME } from '../chart/math'
import { openingOf, type Destination } from '../chart/opening'
import { Sparkline } from '../chart/sparkline'
import { countryName, flagLabel, formatDay, formatValue, metricGroups, type Metric } from '../labels'
import { useSeriesOf } from '../publication'
import { topicsOf, type Product } from './catalog-data'

/** The scroll margin keeps a row reached with the arrows clear of the heading that sticks above it. */
const ROW =
  'w-full scroll-mt-16 rounded-md px-2 text-left hover:bg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring'
const STICKY_HEADING = 'sticky top-0 z-10 bg-background px-4 py-2.5 sm:px-6'
/** Shared by the heading and the rows, so each value stands under its country. */
const METRIC_COLUMNS = 'sm:grid-cols-[minmax(0,1fr)_7rem_4.75rem_6rem]'

/** Which year the values belong to. The countries are named beside it, in the heading. */
function basisText(queryYear: number | undefined, { peer, year }: Destination): string {
  const peerName = countryName(peer)
  if (queryYear !== undefined) return t`Anul ${queryYear} se aplică graficului ales.`
  return year === undefined ? t`Ultimul an comun cu ${peerName}.` : t`Anul ales este ${year}.`
}

export function MetricResults({
  metrics,
  current,
  destination,
  queryYear,
  hasManyYears,
  onSelect,
}: {
  readonly metrics: readonly Metric[]
  /** The indicator open behind the dialog. */
  readonly current?: MetricId
  readonly destination: Destination
  /** The year in the query, which comes before the one on the page. */
  readonly queryYear?: number
  /** The query names several years, so none of them is applied. */
  readonly hasManyYears: boolean
  readonly onSelect: (id: MetricId, year?: number) => void
}) {
  const { peer } = destination
  const seriesOf = useSeriesOf()
  const shown = new Set(metrics.map(({ id }) => id))
  const groups = metricGroups()
    .map((group) => ({
      ...group,
      metrics: group.metrics.filter(({ id }) => shown.has(id)),
    }))
    .filter((group) => group.metrics.length > 0)
  // Usually one day; the datasets of a release can also be retrieved on different ones.
  const retrieved = [...new Set(metrics.map(({ id }) => formatDay(seriesOf(id).retrieved)))].join(', ')

  return (
    <section aria-labelledby="eurostat-metrics-heading" aria-describedby="eurostat-metrics-basis">
      <div
        className={cn(
          STICKY_HEADING,
          'flex flex-wrap items-center gap-x-3 gap-y-0.5 sm:grid sm:gap-x-4',
          METRIC_COLUMNS
        )}
      >
        <h3 id="eurostat-metrics-heading" className="flex-1 text-sm font-semibold sm:col-span-2">
          <Trans>Indicatori cu grafic</Trans>
        </h3>
        <LineKey geo={HOME} />
        <LineKey geo={peer} />
        <p
          id="eurostat-metrics-basis"
          className="basis-full text-xs tabular-nums text-muted-foreground sm:col-span-full"
        >
          {hasManyYears ? (
            <>
              <Trans>Poți alege un singur an pentru grafic.</Trans>{' '}
            </>
          ) : null}
          {basisText(queryYear, destination)}
        </p>
      </div>

      <div className="space-y-2 px-2 sm:px-4">
        {groups.map((group) => (
          <div key={group.label}>
            {groups.length > 1 ? (
              <h4 className="mx-2 border-t border-border pb-1 pt-2 text-xs text-muted-foreground">{group.label}</h4>
            ) : null}
            <ul>
              {group.metrics.map((metric) => (
                <li key={metric.id}>
                  <MetricRow
                    metric={metric}
                    isCurrent={metric.id === current}
                    peer={peer}
                    year={queryYear ?? destination.year}
                    onSelect={() => onSelect(metric.id, queryYear)}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <p className="px-4 pt-2 text-xs text-muted-foreground sm:px-6">
        <Trans>Valori preluate de la Eurostat la {retrieved}. Fiecare grafic are propria scară.</Trans>
      </p>
    </section>
  )
}

/** Names the column of values and the line drawn in the same colour. */
function LineKey({ geo }: { readonly geo: string }) {
  const own = geo === HOME
  return (
    <span
      className={cn(
        'flex items-center gap-1.5 whitespace-nowrap text-xs sm:justify-self-end',
        own ? 'font-medium text-primary' : 'text-muted-foreground'
      )}
    >
      <span className={cn('w-3 rounded-full', own ? 'h-0.5 bg-primary' : 'h-px bg-chart-2')} aria-hidden="true" />
      {countryName(geo)}
    </span>
  )
}

function MetricRow({
  metric,
  isCurrent,
  peer,
  year,
  onSelect,
}: {
  readonly metric: Metric
  readonly isCurrent: boolean
  readonly peer: string
  /** The year asked for, in the query or on the page. */
  readonly year?: number
  readonly onSelect: () => void
}) {
  const opening = openingOf(useSeriesOf()(metric.id), peer, year)
  const flagged = opening ? [opening.home, opening.peer].filter(({ value, flag }) => value !== null && flag) : []
  const outsideYear = opening?.outsideYear
  const commonYear = opening?.commonYear
  return (
    <button
      type="button"
      data-result=""
      aria-current={isCurrent ? 'true' : undefined}
      onClick={onSelect}
      className={cn(
        ROW,
        // On a phone the last column holds „UE-27 81,5%" on one line.
        'group relative grid min-h-14 cursor-pointer grid-cols-[minmax(0,1fr)_3rem_5.75rem] items-center gap-x-3 py-2 sm:min-h-10 sm:gap-x-4 sm:py-1',
        METRIC_COLUMNS,
        isCurrent && 'before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-primary'
      )}
    >
      <span className="min-w-0 sm:flex sm:flex-wrap sm:items-baseline sm:gap-x-2.5">
        <span className="block text-sm font-medium leading-snug group-hover:text-primary">{metric.title}</span>
        <span className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
          <span>{metric.unit}</span>
          {opening ? <span className="tabular-nums">{opening.year}</span> : null}
          {/* Two values share the row, so each flag names its country. */}
          {flagged.map(({ geo, flag }) => (
            <span key={geo}>
              {countryName(geo)} ({flagLabel(flag)})
            </span>
          ))}
          {outsideYear === undefined ? null : (
            <span className="tabular-nums">
              <Trans>Fără date în {outsideYear}</Trans>
            </span>
          )}
          {commonYear === undefined ? null : (
            <span className="tabular-nums">
              <Trans>Ultimul an comun este {commonYear}</Trans>
            </span>
          )}
          {isCurrent ? (
            <span className="text-primary">
              <Trans>Afișat acum</Trans>
            </span>
          ) : null}
        </span>
      </span>

      {opening ? <Sparkline preview={opening.preview} className="h-7 w-full" /> : <span aria-hidden="true" />}

      <span className="text-right tabular-nums sm:contents">
        <span className="block text-sm font-semibold sm:text-right">
          <span className="sr-only">{countryName(HOME)}: </span>
          {formatValue(opening?.home.value ?? null, metric.id)}
        </span>
        <span className="block whitespace-nowrap text-xs text-muted-foreground sm:text-right sm:text-sm">
          {/* A longer name does not fit beside the value on a phone; the heading above has it. */}
          <span className={peer === EU ? 'sm:sr-only' : 'sr-only'}>{countryName(peer)} </span>
          {formatValue(opening?.peer.value ?? null, metric.id)}
        </span>
      </span>
    </button>
  )
}

function coverageLabel({ hasRomania, hasUnion, title }: Product): string {
  const level = /\bNUTS\s*([123])\b/iu.exec(title)?.[1]
  if (level) return t`Regiuni NUTS ${level}`
  // Never read as „without": the catalogue does not describe the countries of these datasets.
  if (hasRomania === null || hasUnion === null) return t`Acoperire geografică neprecizată`
  if (hasRomania && hasUnion) return t`Coduri RO și UE-27`
  if (hasRomania) return t`Cod RO, fără UE-27`
  if (hasUnion) return t`Cod UE-27, fără RO`
  return t`Fără codurile RO și UE-27`
}

const DATASET_ROW = cn(
  ROW,
  'group grid grid-cols-[minmax(0,1fr)_1rem] gap-x-4 gap-y-1 py-2.5 sm:grid-cols-[minmax(0,1fr)_9rem_8rem_1rem]'
)
const DATASET_ICON = 'mt-0.5 size-4 text-muted-foreground group-hover:text-primary'

/** Opens the dataset's own page, or Eurostat's from the gallery, which has no release for that page to read. */
function DatasetRow({
  product,
  title,
  returnQuery,
  publication,
}: {
  readonly product: Product
  /** In the reader's language when there is a translation; else Eurostat's own. */
  readonly title: string
  readonly returnQuery?: string
  /** The release the search answered from. The page must open in this one, never in the latest. */
  readonly publication?: string
}) {
  return (
    <li className="border-t border-border first:border-t-0">
      {publication === undefined ? (
        <a href={product.url} target="_blank" rel="noopener noreferrer" data-result="dataset" className={DATASET_ROW}>
          <DatasetSummary product={product} title={title} />
          <ExternalLink className={DATASET_ICON} aria-hidden="true" />
          <span className="sr-only">
            <Trans>Se deschide în Eurostat, într-o filă nouă</Trans>
          </span>
        </a>
      ) : (
        <Link
          to="/eurostat/$code"
          preload={false}
          params={{ code: product.code }}
          search={{ publication }}
          state={{ eurostatQuery: returnQuery }}
          data-result="dataset"
          className={DATASET_ROW}
        >
          <DatasetSummary product={product} title={title} />
          <ChevronRight className={DATASET_ICON} aria-hidden="true" />
        </Link>
      )}
    </li>
  )
}

/** The cells of a row before its icon. */
function DatasetSummary({ product, title }: { readonly product: Product; readonly title: string }) {
  const { i18n } = useLingui()
  const translation = i18n.locale === 'ro' ? product.metadata?.unofficialRo : null
  const isTranslated = !!translation || title !== product.title
  const topic = isTranslated ? topicsOf(translation?.paths[0] ?? '').pop() : product.topic
  return (
    <>
      <span className="min-w-0 space-y-0.5">
        <span
          lang={isTranslated ? undefined : 'en'}
          className="block text-sm font-medium leading-snug wrap-break-word group-hover:text-primary"
        >
          {title}
        </span>
        <span className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
          {topic ? <span lang={isTranslated ? 'ro' : 'en'}>{topic}</span> : null}
          <span>{coverageLabel(product)}</span>
          {product.isAvailable === undefined ? null : product.isAvailable ? (
            <span className="text-foreground">
              <Trans>Valori preluate de Transparenta.eu</Trans>
            </span>
          ) : (
            <span>
              <Trans>Doar metadate</Trans>
            </span>
          )}
        </span>
      </span>
      <span className="flex flex-wrap gap-x-3 text-xs leading-5 text-muted-foreground max-sm:order-last max-sm:col-span-full sm:contents">
        <span className="font-mono break-all">{product.code}</span>
        <span className="tabular-nums sm:text-right">{product.period}</span>
      </span>
    </>
  )
}

export function DatasetResults({
  isPage,
  products,
  returnQuery,
  catalogue,
  hasOtherCharts,
  isWhole,
  total,
  unmatched,
  isThemed,
  isCoverageFiltered,
  hasUnapplied,
  hasMore,
  isLoadingMore,
  hasMoreError,
  onMore,
}: {
  /** The list scrolls with its page, where the search field sticks above it. */
  readonly isPage: boolean
  readonly returnQuery?: string
  /** The rows on screen. */
  readonly products: readonly Product[]
  /** The published release the rows come from; undefined for the gallery's saved catalogue. */
  readonly catalogue?: string
  /** The charts beside the list show another release than `catalogue`. */
  readonly hasOtherCharts: boolean
  /** Nothing narrows the list. */
  readonly isWhole: boolean
  /** All the datasets that match, when they are counted. */
  readonly total?: number
  /** The subject no indicator answers; empty when a chart is listed or nothing was typed. */
  readonly unmatched: string
  /** A topic narrows the search, so a chart may exist outside it. */
  readonly isThemed: boolean
  readonly isCoverageFiltered: boolean
  /** The query names a country or a year that does not narrow this list. */
  readonly hasUnapplied: boolean
  readonly hasMore: boolean
  readonly isLoadingMore: boolean
  /** The last request for more rows failed; the rows before it stay. */
  readonly hasMoreError: boolean
  readonly onMore: () => void
}) {
  const listRef = useRef<HTMLUListElement>(null)
  const moreRef = useRef<HTMLButtonElement>(null)
  const firstNewRow = useRef<number | null>(null)
  const release = catalogue?.slice(0, 12)
  const totalText = formatNumber(total ?? 0)
  const shown = formatNumber(products.length)
  const { i18n } = useLingui()
  // The gallery keeps the titles as its saved catalogue has them.
  const rows = products.map((product) => ({
    product,
    title: catalogue === undefined ? product.title : datasetTitle(product, i18n.locale),
  }))
  const hasTranslations = rows.some(
    ({ product, title }) => title !== product.title || (i18n.locale === 'ro' && !!product.metadata?.unofficialRo)
  )

  // The button can leave the page with the last rows, so the focus moves on to the first new one, unless the reader
  // has moved it while the rows were loading. Before paint: the dialog takes back a focus that was lost.
  useLayoutEffect(() => {
    const first = firstNewRow.current
    if (first === null || products.length <= first) return
    firstNewRow.current = null
    const { activeElement } = document
    if (activeElement !== document.body && activeElement !== moreRef.current) return
    const links = listRef.current?.querySelectorAll<HTMLAnchorElement>('a[data-result]')
    links?.[first]?.focus()
  }, [products.length])

  const showMore = () => {
    if (isLoadingMore) return
    firstNewRow.current = products.length
    // Safari does not focus a button that is clicked.
    moreRef.current?.focus()
    onMore()
  }

  return (
    <section aria-labelledby="eurostat-datasets-heading">
      <div className={cn(STICKY_HEADING, 'flex items-baseline justify-between gap-x-4', isPage && 'top-16')}>
        <h3 id="eurostat-datasets-heading" className="text-sm font-semibold">
          {isWhole ? <Trans>Toate seturile de date Eurostat</Trans> : <Trans>Seturi de date Eurostat</Trans>}
        </h3>
        <p className="shrink-0 text-xs text-muted-foreground tabular-nums">
          {total !== undefined ? (
            <Trans>
              {shown} din {totalText}
            </Trans>
          ) : (
            <Trans>Afișate: {shown}</Trans>
          )}
        </p>
      </div>
      <div className="space-y-1 px-4 pb-2 text-pretty text-xs text-muted-foreground sm:px-6">
        {unmatched ? (
          <p className="text-sm text-foreground wrap-break-word">
            {isThemed ? (
              <Trans>Nu am găsit un grafic pentru „{unmatched}” în tema aleasă.</Trans>
            ) : (
              <Trans>Nu am găsit un grafic pentru „{unmatched}”.</Trans>
            )}
          </p>
        ) : null}
        <p>
          {release === undefined ? (
            <>
              <Trans>Tabelele se deschid la Eurostat, în engleză.</Trans> <Trans>Catalog din 29 decembrie 2026.</Trans>
            </>
          ) : (
            <Trans>
              „Doar metadate” înseamnă că versiunea{' '}
              <span className="font-mono" title={catalogue}>
                {release}
              </span>{' '}
              a catalogului nu conține valorile setului.
            </Trans>
          )}{' '}
          {hasOtherCharts ? <Trans>Graficele folosesc altă versiune, cu propriile valori.</Trans> : null}{' '}
          {isCoverageFiltered ? <Trans>Filtrele verifică doar codurile geografice.</Trans> : null}{' '}
          <Trans>Unele valori pot lipsi.</Trans>
        </p>
        {hasUnapplied ? (
          <p>
            <Trans>Tabelele pot include și alte țări sau alți ani.</Trans>
          </p>
        ) : null}
        {hasTranslations ? (
          <p>
            <Trans>
              Traduceri neoficiale realizate de Transparenta.eu cu ajutorul IA. Eurostat nu răspunde pentru traduceri.
            </Trans>
          </p>
        ) : null}
      </div>
      <ul ref={listRef} className={cn('px-2 sm:px-4', isPage && '[&_a]:scroll-mt-32')}>
        {rows.map(({ product, title }) => (
          <DatasetRow
            key={product.code}
            product={product}
            title={title}
            publication={catalogue}
            returnQuery={returnQuery}
          />
        ))}
      </ul>
      {hasMore ? (
        <div className="space-y-2 px-4 pt-3 sm:px-6">
          {hasMoreError ? (
            <p role="alert" className="text-sm">
              <Trans>Următoarele seturi nu s-au încărcat. Încearcă din nou.</Trans>
            </p>
          ) : null}
          <Button
            ref={moreRef}
            type="button"
            variant="outline"
            className="h-11 w-full aria-disabled:opacity-50 md:h-9"
            // Not `disabled`: that would drop the keyboard focus from the button while it works.
            aria-disabled={isLoadingMore}
            onClick={showMore}
          >
            {isLoadingMore ? <Trans>Se încarcă…</Trans> : <Trans>Arată mai multe</Trans>}
          </Button>
        </div>
      ) : null}
    </section>
  )
}
