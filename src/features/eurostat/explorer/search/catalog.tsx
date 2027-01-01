import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Check, Delete, Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ChoiceSelect } from '@/components/ui/choice-select'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Toggle } from '@/components/ui/toggle'
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue'
import { cn, formatNumber } from '@/lib/utils'
import type { MetricId } from '@/features/eurostat/model'
import { translatedCode } from '../../dataset/titles'
import type { Destination } from '../chart/opening'
import { metricList, type Metric } from '../labels'
import { useIsSaved, usePublication } from '../publication'
import {
  findNamedMetric,
  loadCatalog,
  searchMetrics,
  searchProducts,
  type CatalogFilters,
  type Product,
} from './catalog-data'
import { usePublishedSearch } from './published-search'
import { readQuery } from './query-context'
import { DatasetResults, MetricResults } from './results'

const FIRST_ROWS = 20
const MORE_ROWS = 30
/** The wait for a pause in typing before the published catalogue is asked. */
const TYPING_PAUSE_MS = 200
/** A single letter is in nearly every title, so the published catalogue stays whole until the second one. */
const SHORTEST_QUERY = 2
const ALL_THEMES = 'all'
const NO_FILTERS: CatalogFilters = { theme: '', romania: false, union: false }
const NO_PRODUCTS: readonly Product[] = []
const NO_METRICS: readonly Metric[] = []

/** Eurostat's top-level topics in Romanian; one missing here keeps its English name. */
function themeLabel(theme: string): string {
  const labels: Readonly<Record<string, string>> = {
    'General and regional statistics': t`Statistici generale și regionale`,
    'Economy and finance': t`Economie și finanțe`,
    'Population and social conditions': t`Populație și condiții sociale`,
    'Industry, trade and services': t`Industrie, comerț și servicii`,
    'Agriculture, forestry and fisheries': t`Agricultură, silvicultură și pescuit`,
    'International trade': t`Comerț internațional`,
    Transport: t`Transport`,
    'Environment and energy': t`Mediu și energie`,
    'Science, technology, digital society': t`Știință, tehnologie și societate digitală`,
    'Cross cutting topics': t`Teme transversale`,
    'EU policies': t`Politici ale UE`,
  }
  return labels[theme] ?? theme
}

const starterQueries = (): readonly string[] => [
  t`inflație`,
  t`salarii`,
  t`energie`,
  t`turism`,
  t`natalitate`,
  t`locuințe`,
]

type SelectionProps = {
  /** The indicator open behind the dialog, marked in the list. */
  readonly current?: MetricId
  readonly destination: Destination
  /** The year comes only from the query; without it the page keeps its own. */
  readonly onSelect: (id: MetricId, year?: number) => void
}

export function Catalog({
  open,
  onOpenChange,
  onClosed,
  ...selection
}: SelectionProps & {
  readonly open: boolean
  /** The reader closes the dialog without a choice, or opens it. */
  readonly onOpenChange: (open: boolean) => void
  /** The dialog has faded out, whatever closed it. */
  readonly onClosed: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        hideCloseButton
        onCloseAutoFocus={onClosed}
        className="flex h-dvh max-w-none flex-col gap-0 overflow-hidden border-0 p-0 sm:h-[min(48rem,calc(100dvh-4rem))] sm:max-w-[min(52rem,calc(100vw-2rem))] sm:border"
      >
        {/* Mounted with the dialog, so each opening starts from a clean search. */}
        <CatalogSearch open={open} charts={selection} />
      </DialogContent>
    </Dialog>
  )
}

/** The search itself: in the explorer's dialog beside its charts, or on a page of its own, without any. */
export function CatalogSearch({
  open,
  charts,
}: {
  /** False while the dialog is still fading out. */
  readonly open: boolean
  /** The dialog's charts. Without them this is part of a page: no indicator can open, and nothing closes. */
  readonly charts?: SelectionProps
}) {
  const search = useSearch({ strict: false }) as Readonly<Record<string, unknown>>
  const navigate = useNavigate()
  const catalogueQuery = typeof search.q === 'string' ? search.q : ''
  const [query, setQuery] = useState(charts ? '' : catalogueQuery)
  const [filters, setFilters] = useState<CatalogFilters>(NO_FILTERS)
  const [limit, setLimit] = useState(FIRST_ROWS)
  /** Enter or ArrowDown came before the results; the first one takes the focus when they are ready. */
  const [isQueued, setIsQueued] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const chartsPublication = usePublication()
  /** The page asks the API; only the gallery searches the whole saved catalogue here. */
  const isPublished = !useIsSaved()
  const deferredQuery = useDeferredValue(query)
  const pausedQuery = useDebouncedValue(query, TYPING_PAUSE_MS)
  const listedQuery = isPublished ? pausedQuery : deferredQuery

  // Keep the search on Back, without putting each keystroke into browser history.
  useEffect(() => {
    if (charts || !isPublished || pausedQuery === catalogueQuery || pausedQuery !== query) return
    void navigate({
      to: '.',
      replace: true,
      resetScroll: false,
      search: (previous: Record<string, unknown>) => ({ ...previous, q: pausedQuery || undefined }),
    })
  }, [charts, isPublished, catalogueQuery, navigate, pausedQuery, query])

  const catalog = useQuery({
    queryKey: ['prototype', 'eurostat', 'catalog'],
    queryFn: loadCatalog,
    enabled: !isPublished,
    staleTime: Infinity,
    networkMode: 'always',
    retry: false,
  })
  const products = catalog.data?.products ?? NO_PRODUCTS

  const hasFilters = Boolean(filters.theme) || filters.romania || filters.union
  /** The reader asks for something. Until then a few subjects are suggested. */
  const hasQuestion = isPublished ? query.trim().length >= SHORTEST_QUERY : Boolean(deferredQuery.trim()) || hasFilters
  /** The published catalogue is listed even without a question, a page at a time. */
  const isBrowsing = isPublished || hasQuestion
  const context = readQuery(query)
  const listed = readQuery((isPublished && translatedCode(listedQuery)) || listedQuery)
  const saved = useMemo(
    () => (isBrowsing ? searchProducts(products, listed.text, filters) : NO_PRODUCTS),
    [products, listed.text, filters, isBrowsing]
  )
  /** The subject the datasets on screen answer. */
  const subject = isPublished && listedQuery.trim().length < SHORTEST_QUERY ? '' : listed.text.trim()
  const published = usePublishedSearch({ text: subject, enabled: isPublished })
  const metrics = charts ? searchMetrics(metricList(), context.metricText, filters.theme, products) : NO_METRICS

  const source = isPublished ? published : catalog
  /** The dataset rows on screen answer the query in the field. */
  const isReady = !source.isPending && query === listedQuery
  const isWaiting = isQueued && !isReady
  // Each published query is a request of its own, so an error belongs to the text it was made for.
  const isError = source.isError && (isReady || !isPublished)
  const isLoading = isBrowsing && (isPublished ? !isReady : catalog.isPending)
  const datasets = isPublished ? published.products : saved.slice(0, limit)
  const hasMore = isPublished ? published.hasMore : saved.length > limit

  // Before paint, so no key can land between the results and the focus. Leaving the field clears the request.
  useLayoutEffect(() => {
    if (!isQueued || !isReady || !open || document.activeElement !== inputRef.current) return
    rootRef.current?.querySelector<HTMLElement>('[data-result]')?.focus()
  }, [isQueued, isReady, open])

  /** New results are read from the top, and a focus request for the old ones is dropped. */
  const resetList = () => {
    setIsQueued(false)
    setLimit(FIRST_ROWS)
    if (scrollRef.current) scrollRef.current.scrollTop = 0
  }
  const changeQuery = (next: string) => {
    setQuery(next)
    resetList()
  }
  const changeFilters = (next: Partial<CatalogFilters>) => {
    setFilters((current) => ({ ...current, ...next }))
    resetList()
  }
  const searchFor = (next: string) => {
    changeQuery(next)
    inputRef.current?.focus()
  }
  const clearFilters = () => {
    changeFilters(NO_FILTERS)
    inputRef.current?.focus()
  }

  /** Arrows walk from the field through the results; Tab keeps its usual order. */
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.nativeEvent.isComposing || !(event.target instanceof HTMLElement)) return
    const fromInput = event.target === inputRef.current
    const current = event.target.closest<HTMLElement>('[data-result]')
    if (!fromInput && !current) return
    const rows = Array.from(rootRef.current?.querySelectorAll<HTMLElement>('[data-result]') ?? [])

    if (fromInput) {
      // Enter opens a chart only when the whole query names it, with no year or country beside the name;
      // otherwise it moves to the results.
      const named = event.key === 'Enter' ? findNamedMetric(metrics, query) : undefined
      if (named) {
        event.preventDefault()
        charts?.onSelect(named.id)
      } else if (event.key === 'ArrowDown' || event.key === 'Enter') {
        event.preventDefault()
        // Indicators come first and always match the field; datasets can be a moment behind it.
        if (metrics.length > 0 || isReady) rows[0]?.focus()
        else setIsQueued(true)
      } else if (event.key === 'Escape') {
        setIsQueued(false)
      }
      return
    }

    const index = current ? rows.indexOf(current) : -1
    if (event.key === 'Enter' && event.repeat) {
      // Enter still held down from the field must not open the row it has just reached.
      event.preventDefault()
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      // Past the indicators, only datasets that match the field.
      if (isReady || index + 1 < metrics.length) rows[index + 1]?.focus()
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (index === 0) inputRef.current?.focus()
      else rows[index - 1]?.focus()
    }
  }

  const metricCount = formatNumber(metrics.length)
  const datasetCount = formatNumber(isPublished ? datasets.length : saved.length)
  // The România filter does narrow the datasets, by their country codes; a year in the query never does.
  const hasUnapplied = listed.years.length > 0 || (Boolean(listed.country) && !filters.romania)
  const isEmpty = source.isSuccess && isBrowsing && isReady && metrics.length === 0 && datasets.length === 0 && !hasMore
  const waitingText = t`Se încarcă rezultatele. Vei trece automat la primul.`
  const loadingText = isPublished ? t`Se caută seturile de date` : t`Se încarcă catalogul`
  const countText = !charts
    ? t`Seturi de date afișate: ${datasetCount}.`
    : isPublished
      ? t`Indicatori cu grafic: ${metricCount}. Seturi de date afișate: ${datasetCount}.`
      : t`Indicatori cu grafic: ${metricCount}. Seturi de date: ${datasetCount}.`
  const savedSize = catalog.isSuccess ? formatNumber(products.length) : null
  const publishedSize = published.total === undefined ? undefined : formatNumber(published.total)

  return (
    <div ref={rootRef} onKeyDown={handleKeyDown} className={cn('flex flex-col', charts && 'min-h-0 flex-1')}>
      {charts ? (
        // The search field is the visible heading of the dialog.
        <DialogHeader className="sr-only">
          <DialogTitle>
            <Trans>Caută în datele Eurostat</Trans>
          </DialogTitle>
          <DialogDescription>
            <Trans>Caută în română, în engleză sau după codul setului.</Trans>
          </DialogDescription>
        </DialogHeader>
      ) : (
        <h2 className="sr-only">
          <Trans>Caută în catalog</Trans>
        </h2>
      )}

      <div className="shrink-0 border-b border-border">
        <div className="flex h-14 items-center border-b-2 border-border pl-4 pr-1.5 has-[input:focus-visible]:border-primary sm:pl-6 sm:pr-3.5">
          <Search className="size-5 shrink-0 text-primary" aria-hidden="true" />
          <Input
            ref={inputRef}
            type="text"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            value={query}
            onChange={(event) => changeQuery(event.target.value)}
            onBlur={() => setIsQueued(false)}
            aria-label={charts ? t`Caută indicatori și seturi de date` : t`Caută seturi de date`}
            placeholder={charts ? t`Caută un indicator sau cod` : t`Caută un subiect sau cod`}
            className="h-full min-w-0 flex-1 text-ellipsis rounded-none border-0 bg-transparent pl-2.5 pr-0 text-base sm:px-3 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 md:text-base dark:bg-transparent"
          />
          {query ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => searchFor('')}
              aria-label={t`Șterge căutarea`}
              className="h-11 shrink-0 px-3 font-normal text-muted-foreground max-sm:w-11 max-sm:px-0 md:h-9"
            >
              {/* The word would take a third of the field on a phone; a second X would read as close. */}
              <Delete className="sm:hidden" aria-hidden="true" />
              <span className="max-sm:hidden">
                <Trans>Șterge</Trans>
              </span>
            </Button>
          ) : null}
          {charts ? (
            <DialogClose asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t`Închide`}
                className="size-11 shrink-0 md:size-9"
              >
                <X aria-hidden="true" />
              </Button>
            </DialogClose>
          ) : null}
        </div>

        {/* The published search takes only words. Filtering its pages here would hide how much was left out. */}
        {isPublished ? null : (
          <div className="flex flex-wrap items-center gap-2 px-4 py-2 sm:px-6">
            <ChoiceSelect
              label={t`Tema`}
              value={filters.theme || ALL_THEMES}
              onChange={(value) => changeFilters({ theme: value === ALL_THEMES ? '' : value })}
              groups={[
                {
                  options: [
                    { value: ALL_THEMES, label: t`Toate temele` },
                    ...(catalog.data?.themes ?? []).map((theme) => ({
                      value: theme,
                      label: themeLabel(theme),
                    })),
                  ],
                },
              ]}
              triggerClassName="h-11 w-auto min-w-28 flex-1 gap-2 sm:w-72 sm:flex-none md:h-9"
            />
            <CoverageToggle
              label={t`România`}
              description={t`România: doar seturi care includ codul RO`}
              pressed={filters.romania}
              onChange={(romania) => changeFilters({ romania })}
            />
            <CoverageToggle
              label={t`UE-27`}
              description={t`UE-27: doar seturi care includ codul EU27_2020`}
              pressed={filters.union}
              onChange={(union) => changeFilters({ union })}
            />
            {hasFilters ? (
              <Button type="button" variant="ghost" className="h-11 px-2 md:h-9" onClick={clearFilters}>
                <Trans>Șterge filtrele</Trans>
              </Button>
            ) : null}
          </div>
        )}
      </div>

      <p role="status" className="sr-only">
        {isWaiting
          ? waitingText
          : isLoading || (!isPublished && catalog.isPending)
            ? loadingText
            : isBrowsing && source.isSuccess
              ? countText
              : ''}
      </p>

      <div
        ref={scrollRef}
        className={cn(
          'space-y-4',
          // On a page of its own the list scrolls with the page.
          charts
            ? 'min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[max(1rem,env(safe-area-inset-bottom))]'
            : 'pb-4'
        )}
      >
        {!hasQuestion && !isError ? (
          <Starters size={!isPublished ? savedSize : published.isPending ? null : publishedSize} onPick={searchFor} />
        ) : null}

        {charts && metrics.length > 0 ? (
          <MetricResults
            metrics={metrics}
            current={charts.current}
            destination={charts.destination}
            queryYear={context.year}
            hasManyYears={context.years.length > 1}
            onSelect={charts.onSelect}
          />
        ) : null}

        {isWaiting || isLoading ? <LoadingRows label={isWaiting ? waitingText : loadingText} /> : null}

        {isError ? (
          <div role="alert" className="space-y-3 px-4 pt-4 sm:px-6">
            <p className="text-sm">
              {charts ? (
                <Trans>Catalogul Eurostat nu s-a încărcat. Indicatorii cu grafic pot fi căutați în continuare.</Trans>
              ) : (
                <Trans>Catalogul Eurostat nu s-a încărcat. Încearcă din nou peste câteva momente.</Trans>
              )}
            </p>
            <Button
              type="button"
              variant="outline"
              className="h-11 md:h-9"
              disabled={source.isFetching}
              onClick={() => {
                // This notice leaves while the catalogue loads again; the focus would leave with it.
                inputRef.current?.focus()
                if (isPublished) published.retry()
                else void catalog.refetch()
              }}
            >
              <Trans>Încearcă din nou</Trans>
            </Button>
          </div>
        ) : null}

        {/* Links found for the previous text never stand under the new one. */}
        {isBrowsing && datasets.length > 0 && isReady ? (
          <DatasetResults
            products={datasets}
            returnQuery={charts ? undefined : listedQuery}
            catalogue={isPublished ? published.publication : undefined}
            hasOtherCharts={
              isPublished && chartsPublication !== undefined && chartsPublication !== published.publication
            }
            isWhole={subject === '' && !hasFilters}
            total={isPublished ? published.total : saved.length}
            unmatched={charts && metrics.length === 0 ? subject : ''}
            isThemed={Boolean(filters.theme)}
            isCoverageFiltered={filters.romania || filters.union}
            hasUnapplied={hasUnapplied}
            hasMore={hasMore}
            isLoadingMore={isPublished && published.isLoadingMore}
            hasMoreError={isPublished && published.hasMoreError}
            onMore={() => {
              if (isPublished) published.loadMore()
              else setLimit((current) => current + MORE_ROWS)
            }}
          />
        ) : null}

        {isBrowsing && isReady && hasMore && datasets.length === 0 ? (
          <div className="space-y-2 px-4 py-4 sm:px-6">
            <p role="status" className="text-sm text-muted-foreground">
              {published.hasMoreError ? (
                <Trans>Următoarele seturi nu s-au încărcat. Încearcă din nou.</Trans>
              ) : (
                <Trans>Nu am găsit o potrivire în primele rezultate. Poți continua sau restrânge căutarea.</Trans>
              )}
            </p>
            <Button type="button" variant="outline" disabled={published.isLoadingMore} onClick={published.loadMore}>
              <Trans>Continuă căutarea</Trans>
            </Button>
          </div>
        ) : null}
        {isEmpty ? (
          <div className="space-y-1 px-4 pt-6 sm:px-6">
            <p className="text-sm font-semibold">
              <Trans>Niciun rezultat</Trans>
            </p>
            <p className="text-sm text-muted-foreground">
              {hasFilters ? (
                <Trans>Șterge filtrele sau caută cu mai puține cuvinte.</Trans>
              ) : isPublished ? (
                <Trans>
                  Eurostat poate avea date și pentru un termen pe care căutarea în română nu îl cunoaște. Încearcă un
                  cuvânt mai general sau termenul în engleză.
                </Trans>
              ) : (
                <Trans>
                  Eurostat poate avea date și pentru un termen pe care căutarea în română nu îl cunoaște. Încearcă un
                  cuvânt mai general sau alege o temă.
                </Trans>
              )}
            </p>
          </div>
        ) : null}
      </div>
    </div>
  )
}

/** Ways into the full catalogue and its size, before anything is typed. One line that scrolls sideways on a phone. */
function Starters({
  size,
  onPick,
}: {
  /** The number of datasets, printed; null while the catalogue loads, undefined when nothing says it. */
  readonly size: string | null | undefined
  readonly onPick: (query: string) => void
}) {
  return (
    <section
      aria-labelledby="eurostat-starters-heading"
      className="mb-0 grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 border-b border-border py-3 sm:flex sm:px-6 sm:py-2.5"
    >
      <h3 id="eurostat-starters-heading" className="shrink-0 text-xs text-muted-foreground max-sm:pl-4">
        <Trans>Caută un subiect</Trans>
      </h3>
      <div className="flex gap-2 overflow-x-auto p-0.5 [scrollbar-width:none] max-sm:order-last max-sm:col-span-full max-sm:px-4 sm:min-w-0 sm:flex-1">
        {starterQueries().map((starter) => (
          <Button
            key={starter}
            type="button"
            variant="outline"
            className="h-11 shrink-0 px-3 font-normal shadow-none md:h-8"
            onClick={() => onPick(starter)}
          >
            {starter}
          </Button>
        ))}
      </div>
      {size === undefined ? null : (
        <p className="shrink-0 text-xs tabular-nums text-muted-foreground max-sm:pr-4">
          {size === null ? <Trans>Se încarcă catalogul</Trans> : <Trans>Seturi în catalog: {size}</Trans>}
        </p>
      )}
    </section>
  )
}

function CoverageToggle({
  label,
  description,
  pressed,
  onChange,
}: {
  readonly label: string
  readonly description: string
  readonly pressed: boolean
  readonly onChange: (pressed: boolean) => void
}) {
  return (
    <Toggle
      pressed={pressed}
      onPressedChange={onChange}
      aria-label={description}
      title={description}
      className="h-11 px-3 md:h-9"
    >
      {pressed ? <Check aria-hidden="true" /> : null}
      {label}
    </Toggle>
  )
}

/** The status line of the dialog reads the label out, so this copy is only for the eye. */
function LoadingRows({ label }: { readonly label: string }) {
  return (
    <div className="space-y-5 px-4 pt-4 sm:px-6" aria-hidden="true">
      <p className="text-sm text-muted-foreground">{label}</p>
      {[0, 1, 2, 3].map((row) => (
        <div key={row} className="space-y-2">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      ))}
    </div>
  )
}
