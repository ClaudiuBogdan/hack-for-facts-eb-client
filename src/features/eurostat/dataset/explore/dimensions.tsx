import { useEffect, useState } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useLingui } from '@lingui/react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Check, ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Command, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { ResponsivePopover } from '@/components/ui/ResponsivePopover'
import { normalize } from '@/features/eurostat/explorer/search/catalog-data'
import { cn } from '@/lib/utils'
import type { Filters, Loaded } from '../series'
import { axisName, codeName } from './codes'
import { keyOf, readCodes } from './read'

/** A search reads further pages by itself, up to this many; then the reader asks for more. */
const SEARCHED_PAGES = 10

interface DimensionsProps {
  readonly dataset: Loaded
  /** The codes shown. Empty until the first series is known. */
  readonly selection: Filters
  readonly onSelect: (axis: string, code: string) => void
}

/** Every dimension of the dataset with the code in use. A dimension with one code has nothing to choose. */
export function Dimensions({ dataset, selection, onSelect }: DimensionsProps) {
  return (
    <ul className="grid grid-cols-1 gap-2 @md/comparison:grid-cols-2 @3xl/comparison:grid-cols-3 @5xl/comparison:grid-cols-4">
      {dataset.axes.map(({ axis, count, sample }) => (
        <li key={axis} className="min-w-0">
          {count > 1 ? (
            <Dimension dataset={dataset} axis={axis} selection={selection} onSelect={onSelect} />
          ) : (
            <div className="min-h-14 px-3 py-2">
              <Face axis={axis} code={selection[axis] ?? sample[0]} />
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}

/** The name of the dimension over its code. A code without a known name is printed alone. */
function Face({ axis, code }: { readonly axis: string; readonly code: string | undefined }) {
  const { i18n } = useLingui()
  const label = axisName(axis, i18n.locale)
  const name = code === undefined ? null : codeName(axis, code, i18n.locale)
  return (
    <span className="block min-w-0 text-left">
      <span className="block truncate text-xs text-muted-foreground">
        {label} <span className="font-mono">{axis}</span>
      </span>
      <span className="block truncate text-sm font-medium">
        {name}{' '}
        <span className={cn('font-mono', name && 'text-xs font-normal text-muted-foreground')}>{code ?? '…'}</span>
      </span>
    </span>
  )
}

interface DimensionProps extends DimensionsProps {
  readonly axis: string
}

function Dimension({ dataset, axis, selection, onSelect }: DimensionProps) {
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
      trigger={
        <Button
          type="button"
          variant="outline"
          className="h-auto min-h-14 w-full justify-between gap-2 px-3 py-2 font-normal"
        >
          <Face axis={axis} code={selection[axis]} />
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Button>
      }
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

function Codes({ dataset, axis, selection, onSelect }: DimensionProps) {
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
            {name ? <span className="min-w-0 flex-1 truncate">{name}</span> : null}
            <span className={cn('font-mono break-all', name ? 'text-xs text-muted-foreground' : 'flex-1')}>{code}</span>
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
