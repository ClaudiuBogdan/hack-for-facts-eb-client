import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useSearch } from '@tanstack/react-router'
import { useLingui } from '@lingui/react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ArrowUpRight, Check, ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { ResponsivePopover } from '@/components/ui/ResponsivePopover'
import { normalize } from '@/features/eurostat/explorer/search/catalog-data'
import type { Filters, Loaded } from '../series'
import { codeName } from './codes'
import { GEO, keyOf, readCodes } from './read'
import { countryOf, regionName, TOURISM_COUNTRIES, TOURISM_REGIONS } from './regions'

interface Props {
  readonly dataset: Loaded
  readonly selection: Filters
  readonly period: string | undefined
  readonly onSelect: (axis: string, code: string) => void
}

async function regionCodes(dataset: Loaded, filters: Filters, signal: AbortSignal) {
  const regions: string[] = []
  const limit = dataset.axes.find((a) => a.axis === GEO)?.count ?? 0
  let cursor = 0
  while (regions.length < limit) {
    const { codes, next } = await readCodes(dataset, GEO, filters, cursor, signal)
    regions.push(...codes)
    if (next === null) break
    if (next <= cursor || codes.length === 0) throw new Error('Invalid regional code page')
    cursor = next
  }
  return regions
}

/** Country is a way to find the region. Only a published geo code is written to the URL. */
export function RegionPicker({ dataset, selection, period, onSelect }: Props) {
  const { i18n } = useLingui()
  const geo = selection[GEO]
  const country = geo ? countryOf(geo) : undefined
  const [open, setOpen] = useState<'country' | 'region' | null>(null)
  const filters = Object.fromEntries(Object.entries(selection).filter(([axis]) => axis !== GEO))
  const codes = useQuery({
    queryKey: [...keyOf(dataset), 'regions', filters],
    queryFn: ({ signal }) => regionCodes(dataset, filters, signal),
    enabled: open !== null,
    staleTime: Infinity,
    retry: 1,
  })
  const groups = new Map<string, string[]>()
  for (const code of codes.data ?? []) {
    const key = countryOf(code) ?? ''
    const values = groups.get(key) ?? []
    values.push(code)
    groups.set(key, values)
  }
  const countryName = (code: string) => (code ? (codeName(GEO, code, i18n.locale) ?? code) : t`Alte regiuni`)
  const field = (kind: 'country' | 'region') => {
    const countries = kind === 'country'
    const title = countries ? t`Țară` : t`Regiune`
    const selected = countries ? (country ?? '') : geo
    const name = (key: string) => (countries ? countryName(key) : (regionName(key) ?? key))
    const items = countries ? [...groups.keys()] : [...(groups.get(country ?? '') ?? [])]
    items.sort((a, b) => Number(b === selected) - Number(a === selected) || name(a).localeCompare(name(b), i18n.locale))
    const choose = (code: string) => {
      setOpen(null)
      if (code === selected) return
      const next = countries ? groups.get(code)?.[0] : code
      if (next) onSelect(GEO, next)
    }
    return (
      <ResponsivePopover
        open={open === kind}
        onOpenChange={(show) => setOpen(show ? kind : null)}
        title={title}
        align="start"
        popoverClassName="w-80 p-0"
        trigger={
          <Button
            type="button"
            variant="ghost"
            className="h-11 max-w-full gap-1 px-0 text-base font-semibold text-primary hover:bg-transparent hover:text-primary has-[>svg]:px-0"
          >
            <span className="sr-only">{title}: </span>
            <span className="truncate underline decoration-primary/30 underline-offset-4">
              {geo ? name(selected) : title}
            </span>
            <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
          </Button>
        }
        content={
          <Command label={title} filter={(value, search) => (normalize(value).includes(normalize(search)) ? 1 : 0)}>
            <CommandInput
              placeholder={countries ? t`Caută o țară` : t`Caută o regiune`}
              className="h-11 text-base sm:text-sm"
            />
            <CommandList className="max-h-[50vh] p-1 sm:max-h-72">
              {codes.isPending ? (
                <p role="status" className="p-3 text-sm">
                  <Trans>Se încarcă…</Trans>
                </p>
              ) : codes.isError ? (
                <Button variant="link" onClick={() => void codes.refetch()}>
                  <Trans>Reîncearcă încărcarea codurilor</Trans>
                </Button>
              ) : (
                <CommandEmpty>
                  <Trans>Niciun rezultat.</Trans>
                </CommandEmpty>
              )}
              {items.map((code) => (
                <CommandItem
                  key={code}
                  value={name(code) + ' ' + code}
                  onSelect={() => choose(code)}
                  className="min-h-11 gap-2 sm:min-h-9"
                >
                  <Check className={selected === code ? 'text-primary' : 'invisible'} aria-hidden="true" />
                  <span className="flex-1">{name(code)}</span>
                  <span className="font-mono text-xs text-muted-foreground">{code}</span>
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        }
      />
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-x-2">
      {field('country')}
      <span aria-hidden="true" className="text-muted-foreground">
        /
      </span>
      {field('region')}
      {dataset.code === TOURISM_REGIONS && country && period && (
        <CountrySeries dataset={dataset} selection={selection} country={country} period={period} />
      )}
    </div>
  )
}

/** The national table has its own source and snapshot. Never add regional rows to invent a national total. */
function CountrySeries({
  dataset,
  selection,
  country,
  period,
}: {
  readonly dataset: Loaded
  readonly selection: Filters
  readonly period: string | undefined
  readonly country: string
}) {
  const search = useSearch({ strict: false }) as Readonly<Record<string, unknown>>
  return (
    <Link
      to="/eurostat/$code"
      params={{ code: TOURISM_COUNTRIES }}
      preload={false}
      state={({ eurostatQuery }) => ({ eurostatQuery })}
      search={{
        publication: dataset.publication,
        dims: { ...selection, geo: country },
        period,
        from: search.from,
        to: search.to,
        view: 'map',
      }}
      className="inline-flex min-h-10 items-center gap-1 text-sm font-medium underline decoration-primary/30 underline-offset-4 hover:text-primary sm:ml-3"
    >
      <Trans>Compară țările</Trans>
      <ArrowUpRight aria-hidden="true" className="size-3.5" />
    </Link>
  )
}
