import { useDeferredValue, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Check, Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ChoiceSelect } from '@/components/ui/choice-select'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Toggle } from '@/components/ui/toggle'
import { formatNumber } from '@/lib/utils'
import type { MetricId } from '@/features/eurostat/model'
import { metricList } from '../labels'
import { loadCatalog, searchMetrics, searchProducts, type CatalogFilters, type Product } from './catalog-data'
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

export function Catalog({
  open,
  onOpenChange,
  onSelect,
}: {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly onSelect: (id: MetricId) => void
}) {
  const select = (id: MetricId) => {
    onSelect(id)
    onOpenChange(false)
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-dvh max-w-none flex-col gap-0 overflow-hidden border-0 p-0 sm:h-[min(44rem,calc(100dvh-4rem))] sm:max-w-3xl sm:border">
        {/* Mounted with the dialog, so each opening starts from a clean search. */}
        <CatalogSearch onSelect={select} />
      </DialogContent>
    </Dialog>
  )
}

function CatalogSearch({ onSelect }: { readonly onSelect: (id: MetricId) => void }) {
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<CatalogFilters>(NO_FILTERS)
  const [limit, setLimit] = useState(FIRST_ROWS)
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
  const datasets = useMemo(
    () => (isBrowsing ? searchProducts(products, deferredQuery, filters) : NO_PRODUCTS),
    [products, deferredQuery, filters, isBrowsing]
  )
  const metrics = searchMetrics(metricList(), query, filters.theme, products)

  /** New results are read from the top. */
  const resetList = () => {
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
      const typed = query.trim().toLowerCase()
      // One dataset can feed several indicators: its code alone does not say which one is meant.
      const isSharedCode = metrics.length > 1 && metrics.some((metric) => metric.code.toLowerCase() === typed)
      if (event.key === 'Enter' && typed && metrics.length > 0 && !isSharedCode) {
        event.preventDefault()
        onSelect(metrics[0].id)
      } else if (event.key === 'ArrowDown' || event.key === 'Enter') {
        event.preventDefault()
        rows[0]?.focus()
      }
      return
    }

    const index = current ? rows.indexOf(current) : -1
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      rows[index + 1]?.focus()
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (index === 0) inputRef.current?.focus()
      else rows[index - 1]?.focus()
    }
  }

  const metricCount = formatNumber(metrics.length)
  const datasetCount = formatNumber(datasets.length)
  const catalogSize = formatNumber(products.length)
  const isEmpty = catalog.isSuccess && isBrowsing && metrics.length === 0 && datasets.length === 0

  return (
    <div ref={rootRef} onKeyDown={handleKeyDown} className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 space-y-3 border-b border-border p-4 sm:px-6 sm:pt-5">
        <DialogHeader className="text-left">
          <DialogTitle>
            <Trans>Caută în datele Eurostat</Trans>
          </DialogTitle>
          <DialogDescription>
            <Trans>Caută în română, în engleză sau după codul setului.</Trans>
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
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
            aria-label={t`Caută indicatori și seturi de date`}
            placeholder={t`ex. șomaj, datorie, une_rt_a`}
            className="h-11 pl-9 pr-11"
          />
          {query ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => searchFor('')}
              aria-label={t`Șterge căutarea`}
              className="absolute right-0 top-0 size-11"
            >
              <X aria-hidden="true" />
            </Button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            triggerClassName="h-11 w-full gap-2 sm:w-72 md:h-9"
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
        <p className="text-xs text-muted-foreground">
          <Trans>
            Catalog din 29 decembrie 2026. Filtrele verifică doar codurile geografice. Unele valori pot lipsi.
          </Trans>
        </p>
      </div>

      <p role="status" className="sr-only">
        {catalog.isPending
          ? t`Se încarcă catalogul`
          : isBrowsing && catalog.isSuccess
            ? t`Indicatori cu grafic: ${metricCount}. Seturi de date: ${datasetCount}.`
            : ''}
      </p>

      <div ref={scrollRef} className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain py-4">
        {metrics.length > 0 ? <MetricResults metrics={metrics} onSelect={onSelect} /> : null}

        {catalog.isPending ? <LoadingRows /> : null}

        {catalog.isError ? (
          <div role="alert" className="space-y-3 px-4 sm:px-6">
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
              onClick={() => void catalog.refetch()}
            >
              <Trans>Încearcă din nou</Trans>
            </Button>
          </div>
        ) : null}

        {catalog.isSuccess && !isBrowsing ? (
          <section className="space-y-3 px-4 sm:px-6">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold">
                <Trans>Alte date Eurostat</Trans>
              </h3>
              <p className="text-sm text-muted-foreground">
                <Trans>Catalogul are {catalogSize} seturi. Caută un subiect sau alege o temă.</Trans>
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {starterQueries().map((starter) => (
                <Button
                  key={starter}
                  type="button"
                  variant="outline"
                  className="h-11 px-3 md:h-8"
                  onClick={() => searchFor(starter)}
                >
                  {starter}
                </Button>
              ))}
            </div>
          </section>
        ) : null}

        {datasets.length > 0 ? (
          <DatasetResults
            products={datasets}
            limit={limit}
            onMore={() => setLimit((current) => current + MORE_ROWS)}
          />
        ) : null}

        {isEmpty ? (
          <div className="space-y-3 px-4 sm:px-6">
            <p className="text-sm font-medium">
              <Trans>Niciun rezultat</Trans>
            </p>
            <p className="text-sm text-muted-foreground">
              {hasFilters ? (
                <Trans>Șterge filtrele sau caută cu mai puține cuvinte.</Trans>
              ) : (
                <Trans>Caută cu mai puține cuvinte sau folosește termenul în engleză.</Trans>
              )}
            </p>
          </div>
        ) : null}
      </div>
    </div>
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

function LoadingRows() {
  return (
    <div className="space-y-4 px-4 sm:px-6" aria-hidden="true">
      {[0, 1, 2].map((row) => (
        <div key={row} className="space-y-2">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      ))}
    </div>
  )
}
