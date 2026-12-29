import { useEffect, useRef } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ArrowRight, ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatNumber } from '@/lib/utils'
import type { MetricId } from '@/features/eurostat/model'
import type { Metric } from '../labels'
import { dataBrowserUrl, hasRomania, hasUnion, type Product } from './catalog-data'

const ROW_FOCUS =
  'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring'

export function MetricResults({
  metrics,
  onSelect,
}: {
  readonly metrics: readonly Metric[]
  readonly onSelect: (id: MetricId) => void
}) {
  return (
    <section aria-labelledby="eurostat-metrics-heading">
      <h3 id="eurostat-metrics-heading" className="px-4 pb-1 text-sm font-semibold sm:px-6">
        <Trans>Indicatori cu grafic</Trans>
      </h3>
      <ul className="grid px-2 sm:grid-cols-2 sm:px-4">
        {metrics.map((metric) => (
          <li key={metric.id}>
            <button
              type="button"
              data-result=""
              onClick={() => onSelect(metric.id)}
              className={`group flex min-h-11 w-full items-center justify-between gap-3 rounded-md px-2 py-2 text-left hover:bg-muted ${ROW_FOCUS}`}
            >
              <span className="min-w-0">
                <span className="block text-sm font-medium">{metric.title}</span>
                <span className="block text-xs text-muted-foreground">{metric.unit}</span>
              </span>
              <ArrowRight
                className="size-4 shrink-0 text-muted-foreground group-hover:text-primary"
                aria-hidden="true"
              />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function coverageLabel(product: Product): string {
  if (hasRomania(product) && hasUnion(product)) return t`Coduri RO și UE-27`
  if (hasRomania(product)) return t`Cod RO, fără UE-27`
  if (hasUnion(product)) return t`Cod UE-27, fără RO`
  return t`Fără codurile RO și UE-27`
}

function DatasetRow({ product }: { readonly product: Product }) {
  return (
    <li className="border-b border-border last:border-b-0">
      <a
        href={dataBrowserUrl(product.code)}
        target="_blank"
        rel="noopener noreferrer"
        data-result=""
        className={`group flex items-start justify-between gap-3 rounded-md px-2 py-3 hover:bg-muted ${ROW_FOCUS}`}
      >
        <span className="min-w-0 space-y-1">
          <span lang="en" className="block text-sm font-medium wrap-break-word">
            {product.title}
          </span>
          <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
            <span className="font-mono break-all">{product.code}</span>
            {product.period ? <span className="tabular-nums">{product.period}</span> : null}
            <span>{coverageLabel(product)}</span>
            <span lang="en">{product.topic}</span>
          </span>
        </span>
        <ExternalLink
          className="mt-0.5 size-4 shrink-0 text-muted-foreground group-hover:text-primary"
          aria-hidden="true"
        />
        <span className="sr-only">
          <Trans>Se deschide în Eurostat, într-o filă nouă</Trans>
        </span>
      </a>
    </li>
  )
}

export function DatasetResults({
  products,
  limit,
  onMore,
}: {
  readonly products: readonly Product[]
  readonly limit: number
  readonly onMore: () => void
}) {
  const listRef = useRef<HTMLUListElement>(null)
  const firstNewRow = useRef<number | null>(null)
  const total = formatNumber(products.length)
  const shown = formatNumber(Math.min(limit, products.length))

  // The button can leave the page with the last rows, so the focus moves on to the first new one.
  useEffect(() => {
    if (firstNewRow.current === null) return
    listRef.current?.querySelectorAll<HTMLAnchorElement>('a[data-result]')[firstNewRow.current]?.focus()
    firstNewRow.current = null
  }, [limit])

  const showMore = () => {
    firstNewRow.current = limit
    onMore()
  }

  return (
    <section aria-labelledby="eurostat-datasets-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 px-4 sm:px-6">
        <h3 id="eurostat-datasets-heading" className="text-sm font-semibold">
          <Trans>Seturi de date Eurostat</Trans>
        </h3>
        <p className="text-xs text-muted-foreground tabular-nums">
          <Trans>
            {shown} din {total}
          </Trans>
        </p>
      </div>
      <p className="px-4 text-xs text-muted-foreground sm:px-6">
        <Trans>Titluri în engleză. Se deschid în Eurostat Data Browser.</Trans>
      </p>
      <ul ref={listRef} className="mt-1 px-2 sm:px-4">
        {products.slice(0, limit).map((product) => (
          <DatasetRow key={product.code} product={product} />
        ))}
      </ul>
      {products.length > limit ? (
        <div className="px-4 pt-3 sm:px-6">
          <Button type="button" variant="outline" className="h-11 w-full md:h-9" onClick={showMore}>
            <Trans>Arată mai multe</Trans>
          </Button>
        </div>
      ) : null}
    </section>
  )
}
