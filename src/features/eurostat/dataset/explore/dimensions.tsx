import { useEffect, useState, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useLingui } from '@lingui/react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Check, ChevronDown, MapPin } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Command, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { ResponsivePopover } from '@/components/ui/ResponsivePopover'
import { normalize } from '@/features/eurostat/explorer/search/catalog-data'
import { cn } from '@/lib/utils'
import type { Filters, Loaded } from '../series'
import { axisName, codeName } from './codes'
import { GEO, isAggregate, isCountry, isNational, keyOf, readCodes } from './read'

/** A search reads further pages by itself, up to this many; then the reader asks for more. */
const SEARCHED_PAGES = 10

interface DimensionsProps {
  readonly dataset: Loaded
  /** The codes shown. Empty until the first series is known. */
  readonly selection: Filters
  readonly onSelect: (axis: string, code: string) => void
}

/** Every dimension but the place, with the value in use. One with a single value has nothing to choose, so it is a line. */
export function Dimensions({ dataset, selection, onSelect }: DimensionsProps) {
  const others = dataset.axes.filter(({ axis }) => axis !== GEO)
  const open = others.filter(({ count }) => count > 1)
  const fixed = others.filter(({ count }) => count <= 1)
  return (
    <>
      {open.length > 0 ? (
        <ul className="grid grid-cols-1 gap-2 @md/comparison:grid-cols-2 @3xl/comparison:grid-cols-3 @5xl/comparison:grid-cols-4">
          {open.map(({ axis }) => (
            <li key={axis} className="min-w-0">
              <Dimension dataset={dataset} axis={axis} selection={selection} onSelect={onSelect}>
                <Button
                  type="button"
                  variant="outline"
                  className="h-auto min-h-14 w-full justify-between gap-2 px-3 py-2 font-normal"
                >
                  <span className="block min-w-0 text-left">
                    <span className="block truncate text-xs text-muted-foreground">
                      <AxisText axis={axis} />
                    </span>
                    <span className="block truncate text-sm font-medium">
                      <CodeText axis={axis} code={selection[axis]} />
                    </span>
                  </span>
                  <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </Button>
              </Dimension>
            </li>
          ))}
        </ul>
      ) : null}
      {fixed.length > 0 ? (
        <dl className="flex flex-wrap gap-x-5 gap-y-1 text-xs leading-5">
          {fixed.map(({ axis, sample }) => (
            <div key={axis} className="flex min-w-0 flex-wrap gap-x-1.5">
              <dt className="text-muted-foreground">
                <AxisText axis={axis} />
              </dt>
              <dd className="font-medium wrap-break-word">
                <CodeText axis={axis} code={selection[axis] ?? sample[0]} />
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </>
  )
}

/** The look of the two buttons over the result: square and quietly outlined, as the period and the view. */
export const TOOL =
  'group h-11 gap-1.5 rounded-none border-foreground/25 px-3 font-normal shadow-none @3xl/comparison:h-10'

/** Changes the place of the series. Its name is read over the figure, so here it is only for a screen reader. */
export function PlaceField({ dataset, selection, onSelect }: DimensionsProps) {
  const place = dataset.axes.find(({ axis }) => axis === GEO)
  if (place === undefined || place.count <= 1) return null
  // One short word, so the filters fit beside it on a phone. The list of countries can also have their groups.
  const hasCountries = isNational(dataset) && place.sample.some(isCountry)
  const isOnlyCountries = hasCountries && place.sample.every((code) => isCountry(code) || isAggregate(code))
  return (
    <Dimension dataset={dataset} axis={GEO} selection={selection} onSelect={onSelect}>
      <Button type="button" variant="outline" className={TOOL}>
        <MapPin className="size-4" aria-hidden="true" />
        {isOnlyCountries ? <Trans>Țară</Trans> : <Trans>Loc</Trans>}
        <span className="sr-only">
          : <CodeText axis={GEO} code={selection[GEO]} />
        </span>
        <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
      </Button>
    </Dimension>
  )
}

/** The name of a dimension. Its code is printed only when it has no known name. */
function AxisText({ axis }: { readonly axis: string }) {
  const { i18n } = useLingui()
  return axisName(axis, i18n.locale) ?? <span className="font-mono">{axis}</span>
}

/** The name of a value, or its code when that is all we know. */
function CodeText({ axis, code }: { readonly axis: string; readonly code: string | undefined }) {
  const { i18n } = useLingui()
  if (code === undefined) return '…'
  return codeName(axis, code, i18n.locale) ?? <span className="font-mono">{code}</span>
}

interface CodesProps extends DimensionsProps {
  readonly axis: string
}

interface DimensionProps extends CodesProps {
  /** The button that opens the list. */
  readonly children: ReactNode
}

function Dimension({ dataset, axis, selection, onSelect, children }: DimensionProps) {
  const { i18n } = useLingui()
  const [isOpen, setIsOpen] = useState(false)
  const label = axisName(axis, i18n.locale) ?? axis
  const title = t`Alege o valoare pentru: ${label}`
  return (
    <ResponsivePopover
      open={isOpen}
      onOpenChange={setIsOpen}
      title={title}
      align="start"
      popoverClassName="w-80 p-0"
      trigger={children}
      // Its codes are read only once it opens.
      content={
        isOpen ? (
          <Codes
            dataset={dataset}
            axis={axis}
            selection={selection}
            onSelect={(_, code) => {
              setIsOpen(false)
              onSelect(axis, code)
            }}
          />
        ) : null
      }
    />
  )
}

function Codes({ dataset, axis, selection, onSelect }: CodesProps) {
  const { i18n } = useLingui()
  const [query, setQuery] = useState('')
  const [showsAll, setShowsAll] = useState(false)
  const others: Filters = showsAll
    ? {}
    : Object.fromEntries(Object.entries(selection).filter(([name]) => name !== axis))
  const codes = useInfiniteQuery({
    queryKey: [...keyOf(dataset), 'codes', axis, others],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => readCodes(dataset, axis, others, pageParam, signal),
    getNextPageParam: (page) => page.next,
    staleTime: Infinity,
    retry: 1,
  })
  const pages = codes.data?.pages ?? []
  const isNarrowed = pages[0]?.isNarrowed === true
  const label = axisName(axis, i18n.locale) ?? axis
  const wanted = normalize(query)
  const options = pages
    .flatMap((page) => page.codes)
    .map((code) => ({ code, name: codeName(axis, code, i18n.locale) }))
    .filter(({ code, name }) => normalize(`${code} ${name ?? ''}`).includes(wanted))

  const { hasNextPage, isFetching, isError, fetchNextPage } = codes
  const readsOn = wanted !== '' && hasNextPage && !isFetching && !isError && pages.length < SEARCHED_PAGES
  useEffect(() => {
    if (readsOn) void fetchNextPage()
  }, [readsOn, fetchNextPage])

  return (
    <Command shouldFilter={false} label={label} className="h-auto">
      <CommandInput
        value={query}
        onValueChange={setQuery}
        placeholder={t`Caută în ${label}`}
        className="h-11 text-base sm:text-sm"
      />
      {isNarrowed ? (
        <p className="px-3 pt-2 text-xs text-pretty text-muted-foreground">
          <Trans>Coduri care au o serie împreună cu restul selecției.</Trans>
        </p>
      ) : null}
      <CommandList className="max-h-[50vh] p-1 sm:max-h-72">
        {options.map(({ code, name }) => (
          <CommandItem key={code} value={code} onSelect={() => onSelect(axis, code)} className="min-h-11 sm:min-h-9">
            <Check className={selection[axis] === code ? 'text-primary' : 'invisible'} aria-hidden="true" />
            {/* The search still finds a named value by its code. */}
            <span className={cn('min-w-0 flex-1', name ? 'wrap-break-word' : 'font-mono break-all')}>
              {name ?? code}
            </span>
            {selection[axis] === code ? (
              <span className="sr-only">
                <Trans>Selecție</Trans>
              </span>
            ) : null}
          </CommandItem>
        ))}
      </CommandList>
      <div role="status" className="px-3 text-sm text-muted-foreground empty:hidden">
        {isFetching ? (
          <p className="py-2">
            <Trans>Se încarcă…</Trans>
          </p>
        ) : isError ? null : options.length === 0 && !hasNextPage ? (
          <p className="py-2">
            <Trans>Niciun rezultat.</Trans>
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-x-4 px-3 empty:hidden">
        {isError ? (
          <Button
            variant="link"
            className="h-11 px-0 underline"
            onClick={() => void (codes.isFetchNextPageError ? fetchNextPage() : codes.refetch())}
          >
            <Trans>Reîncearcă încărcarea codurilor</Trans>
          </Button>
        ) : hasNextPage ? (
          <Button
            variant="link"
            className="h-11 px-0 underline"
            disabled={isFetching}
            onClick={() => void fetchNextPage()}
          >
            <Trans>Mai multe coduri</Trans>
          </Button>
        ) : null}
        {isNarrowed ? (
          <Button variant="link" className="h-11 px-0 underline" onClick={() => setShowsAll(true)}>
            <Trans>Toate codurile</Trans>
          </Button>
        ) : null}
      </div>
    </Command>
  )
}
