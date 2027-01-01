import { useState } from 'react'
import { Trans } from '@lingui/react/macro'
import { useLingui } from '@lingui/react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import {
  SeriesUnavailable,
  readMembers,
  readSeries,
  downloadSeries,
  type Filters,
  type Loaded,
  type Row,
} from './series'

/** One row of the source at a time. Never sum across members or assume units are compatible. */
export function DatasetValues({ dataset }: { readonly dataset: Loaded }) {
  const [filters, setFilters] = useState<Filters>({})
  const [pages, setPages] = useState([0])
  const after = pages[pages.length - 1]
  const series = useQuery({
    queryKey: ['eurostat', 'series', dataset.publication, dataset.snapshot ?? null, dataset.code, filters, after],
    queryFn: ({ signal }) => readSeries(dataset, filters, after, signal),
    staleTime: Infinity,
    retry: (attempt, error) => attempt < 1 && !(error instanceof SeriesUnavailable),
  })
  function select(axis: string, code: string) {
    const next = { ...filters }
    if (code) next[axis] = code
    else delete next[axis]
    setPages([0])
    setFilters(next)
  }
  const row = series.data?.items[0]
  const next = series.data?.next
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold">
        <Trans>Serii de date</Trans>
      </h2>
      <details className="border-y">
        <summary className="cursor-pointer py-3 text-sm font-medium">
          <Trans>Filtrează după codurile Eurostat</Trans>
        </summary>
        <div className="grid gap-3 pb-4 sm:grid-cols-3">
          {dataset.axes.map(({ axis }) => (
            <Axis
              key={axis}
              dataset={dataset}
              axis={axis}
              value={filters[axis] ?? ''}
              onChange={(code) => select(axis, code)}
            />
          ))}
        </div>
      </details>
      <div aria-live="polite">
        {series.isPending ? (
          <Trans>Se încarcă seria…</Trans>
        ) : series.error instanceof SeriesUnavailable ? (
          <Trans>Seria nu poate fi afișată aici. Încearcă alte filtre sau deschide tabelul la Eurostat.</Trans>
        ) : series.isError ? (
          <Button variant="outline" onClick={() => void series.refetch()}>
            <Trans>Seria nu s-a încărcat. Reîncearcă</Trans>
          </Button>
        ) : row ? (
          <SeriesTable dataset={dataset} row={row} />
        ) : (
          <Trans>Nu există o serie pentru această combinație de coduri.</Trans>
        )}
      </div>
      {pages.length > 1 || next != null ? (
        <div className="flex flex-wrap justify-between gap-2">
          <Button variant="outline" disabled={pages.length === 1} onClick={() => setPages(pages.slice(0, -1))}>
            <Trans>Seria anterioară</Trans>
          </Button>
          <Button
            variant="outline"
            disabled={next == null}
            onClick={() => {
              if (next != null) setPages([...pages, next])
            }}
          >
            <Trans>Seria următoare</Trans>
          </Button>
        </div>
      ) : null}
    </section>
  )
}

function Axis({
  dataset,
  axis,
  value,
  onChange,
}: {
  readonly dataset: Loaded
  readonly axis: string
  readonly value: string
  readonly onChange: (value: string) => void
}) {
  const [active, setActive] = useState(false)
  const codes = useInfiniteQuery({
    queryKey: ['eurostat', 'members', dataset.publication, dataset.snapshot ?? null, dataset.code, axis],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => readMembers(dataset, axis, pageParam, signal),
    getNextPageParam: (page) => page.next,
    enabled: active,
    staleTime: Infinity,
    retry: 1,
  })
  const options =
    codes.data?.pages.flatMap((page) => page.items.map((item) => item.code)) ??
    dataset.axes.find((item) => item.axis === axis)?.sample ??
    []
  return (
    <div className="space-y-1">
      <label className="block text-sm">
        <span className="font-mono">{axis}</span>
        <select
          className="mt-1 block min-h-10 w-full rounded-md border bg-background px-2"
          value={value}
          onFocus={() => setActive(true)}
          onChange={(event) => onChange(event.target.value)}
        >
          <option value="">
            <Trans>Toate codurile</Trans>
          </option>
          {options.map((code) => (
            <option key={code} value={code}>
              {code}
            </option>
          ))}
        </select>
      </label>
      {codes.isError ? (
        <button
          className="text-xs underline"
          onClick={() => void (codes.isFetchNextPageError ? codes.fetchNextPage() : codes.refetch())}
        >
          <Trans>Reîncearcă încărcarea codurilor</Trans>
        </button>
      ) : codes.hasNextPage ? (
        <button className="text-xs underline" disabled={codes.isFetching} onClick={() => void codes.fetchNextPage()}>
          <Trans>Mai multe coduri</Trans>
        </button>
      ) : null}
    </div>
  )
}

function SeriesTable({ dataset, row }: { readonly dataset: Loaded; readonly row: Row }) {
  const { i18n } = useLingui()
  const values = row.observations.flatMap((o) => (o.value === null ? [] : [Number(o.value)]))
  const min = Math.min(0, ...values)
  const span = Math.max(0, ...values) - min || 1
  return (
    <div className="space-y-3">
      <dl className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
        {dataset.axes.map(({ axis }) => (
          <div key={axis}>
            <dt className="text-xs text-muted-foreground">{axis}</dt>
            <dd className="font-mono font-medium">{row.dimensions[axis]}</dd>
          </div>
        ))}
      </dl>
      <div className="max-h-96 overflow-auto">
        <table className="w-full text-right text-sm tabular-nums">
          <thead className="sticky top-0 z-10 bg-background">
            <tr>
              <th className="py-2 text-left">
                <Trans>Perioadă</Trans>
              </th>
              <th>
                <Trans>Valoare</Trans>
              </th>
              <th className="w-1/3" aria-hidden="true" />
              <th>
                <Trans>Marcaj</Trans>
              </th>
            </tr>
          </thead>
          <tbody>
            {row.observations.map(({ period, value, flag }) => (
              <tr key={period} className="border-t">
                <th scope="row" className="py-2 text-left font-normal">
                  {period}
                </th>
                <td>
                  {value === null ? (
                    <span className="text-muted-foreground">
                      <Trans>Lipsă</Trans>
                    </span>
                  ) : i18n.locale === 'ro' ? (
                    value.replace('.', ',')
                  ) : (
                    value
                  )}
                </td>
                <td aria-hidden="true">
                  <div className="relative mx-3 h-2">
                    {value !== null ? (
                      <div
                        className="absolute h-full rounded-sm bg-primary/80"
                        style={{
                          left: ((Math.min(0, Number(value)) - min) / span) * 100 + '%',
                          width: (Math.abs(Number(value)) / span) * 100 + '%',
                        }}
                      />
                    ) : null}
                  </div>
                </td>
                <td>{flag}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Button variant="outline" onClick={() => downloadSeries(dataset, row)}>
        <Trans>Descarcă seria CSV</Trans>
      </Button>
    </div>
  )
}
