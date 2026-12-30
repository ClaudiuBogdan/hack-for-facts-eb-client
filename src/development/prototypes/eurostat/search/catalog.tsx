import { useDeferredValue, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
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
import { formatNumber } from '@/lib/utils'
import type { MetricId } from '@/features/eurostat/model'
import type { Destination } from '../chart/opening'
import { metricList } from '../labels'
import {
  findNamedMetric,
  loadCatalog,
  searchMetrics,
  searchProducts,
  type CatalogFilters,
  type Product,
} from './catalog-data'
import { readQuery } from './query-context'
import { DatasetResults, MetricResults } from './results'

const FIRST_ROWS = 20
const MORE_ROWS = 30
const ALL_THEMES = 'all'
const NO_FILTERS: CatalogFilters = { theme: '', romania: false, union: false }
const NO_PRODUCTS: readonly Product[] = []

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
        <CatalogSearch open={open} {...selection} />
      </DialogContent>
    </Dialog>
  )
}

function CatalogSearch({
  open,
  current,
  destination,
  onSelect,
}: SelectionProps & {
  /** False while the dialog is still fading out. */
  readonly open: boolean
}) {
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<CatalogFilters>(NO_FILTERS)
  const [limit, setLimit] = useState(FIRST_ROWS)
  /** Enter or ArrowDown came before the results; the first one takes the focus when they are ready. */
  const [isQueued, setIsQueued] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const deferredQuery = useDeferredValue(query)

  const catalog = useQuery({
    queryKey: ['prototype', 'eurostat', 'catalog'],
    queryFn: loadCatalog,
    staleTime: Infinity,
    networkMode: 'always',
    retry: false,
  })
  const products = catalog.data?.products ?? NO_PRODUCTS

  const hasFilters = Boolean(filters.theme) || filters.romania || filters.union
  const isBrowsing = Boolean(deferredQuery.trim()) || hasFilters
  const context = readQuery(query)
  const listed = readQuery(deferredQuery)
  const datasets = useMemo(
    () => (isBrowsing ? searchProducts(products, listed.text, filters) : NO_PRODUCTS),
    [products, listed.text, filters, isBrowsing]
  )
  const metrics = searchMetrics(metricList(), context.metricText, filters.theme, products)

  /** The dataset rows on screen answer the query in the field. */
  const isReady = !catalog.isPending && query === deferredQuery
  const isWaiting = isQueued && !isReady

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
        onSelect(named.id)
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
  const datasetCount = formatNumber(datasets.length)
  // The România filter does narrow the datasets, by their country codes; a year in the query never does.
  const hasUnapplied = listed.years.length > 0 || (Boolean(listed.country) && !filters.romania)
  const isEmpty = catalog.isSuccess && isBrowsing && isReady && metrics.length === 0 && datasets.length === 0
  const waitingText = t`Se încarcă rezultatele. Vei trece automat la primul.`

  return (
    <div ref={rootRef} onKeyDown={handleKeyDown} className="flex min-h-0 flex-1 flex-col">
      {/* The search field is the visible heading of the dialog. */}
      <DialogHeader className="sr-only">
        <DialogTitle>
          <Trans>Caută în datele Eurostat</Trans>
        </DialogTitle>
        <DialogDescription>
          <Trans>Caută în română, în engleză sau după codul setului.</Trans>
        </DialogDescription>
      </DialogHeader>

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
            aria-label={t`Caută indicatori și seturi de date`}
            placeholder={t`Caută un indicator sau cod`}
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
        </div>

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
      </div>

      <p role="status" className="sr-only">
        {isWaiting
          ? waitingText
          : catalog.isPending
            ? t`Se încarcă catalogul`
            : isBrowsing && catalog.isSuccess
              ? t`Indicatori cu grafic: ${metricCount}. Seturi de date: ${datasetCount}.`
              : ''}
      </p>

      <div
        ref={scrollRef}
        className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        {!isBrowsing && !catalog.isError ? (
          <Starters size={catalog.isSuccess ? formatNumber(products.length) : null} onPick={searchFor} />
        ) : null}

        {metrics.length > 0 ? (
          <MetricResults
            metrics={metrics}
            current={current}
            destination={destination}
            queryYear={context.year}
            hasManyYears={context.years.length > 1}
            onSelect={onSelect}
          />
        ) : null}

        {isWaiting || (catalog.isPending && isBrowsing) ? (
          <LoadingRows label={isWaiting ? waitingText : t`Se încarcă catalogul`} />
        ) : null}

        {catalog.isError ? (
          <div role="alert" className="space-y-3 px-4 pt-4 sm:px-6">
            <p className="text-sm">
              <Trans>
                Catalogul Eurostat nu s-a încărcat. Indicatorii cu grafic pot fi căutați în continuare.
              </Trans>
            </p>
            <Button
              type="button"
              variant="outline"
              className="h-11 md:h-9"
              disabled={catalog.isFetching}
              onClick={() => {
                // This notice leaves while the catalogue loads again; the focus would leave with it.
                inputRef.current?.focus()
                void catalog.refetch()
              }}
            >
              <Trans>Încearcă din nou</Trans>
            </Button>
          </div>
        ) : null}

        {/* Links found for the previous text never stand under the new one. */}
        {datasets.length > 0 && isReady ? (
          <DatasetResults
            products={datasets}
            limit={limit}
            unmatched={metrics.length === 0 ? listed.text.trim() : ''}
            isThemed={Boolean(filters.theme)}
            isCoverageFiltered={filters.romania || filters.union}
            hasUnapplied={hasUnapplied}
            onMore={() => setLimit((current) => current + MORE_ROWS)}
          />
        ) : null}

        {isEmpty ? (
          <div className="space-y-1 px-4 pt-6 sm:px-6">
            <p className="text-sm font-semibold">
              <Trans>Niciun rezultat</Trans>
            </p>
            <p className="text-sm text-muted-foreground">
              {hasFilters ? (
                <Trans>Șterge filtrele sau caută cu mai puține cuvinte.</Trans>
              ) : (
                <Trans>
                  Eurostat poate avea date și pentru un termen pe care căutarea în română nu îl cunoaște.
                  Încearcă un cuvânt mai general sau alege o temă.
                </Trans>
              )}
            </p>
          </div>
        ) : null}
      </div>
    </div>
  )
}

/** Ways into the full catalogue, before anything is typed. One line that scrolls sideways on a phone. */
function Starters({
  size,
  onPick,
}: {
  /** The number of datasets, printed; null while the catalogue loads. */
  readonly size: string | null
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
      <p className="shrink-0 text-xs tabular-nums text-muted-foreground max-sm:pr-4">
        {size === null ? <Trans>Se încarcă catalogul</Trans> : <Trans>Seturi în catalog: {size}</Trans>}
      </p>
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
