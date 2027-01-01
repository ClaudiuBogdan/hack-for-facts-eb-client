import { lazy, Suspense, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Skeleton } from '@/components/ui/skeleton'
import { metricList } from '../explorer/labels'
import { ReleaseContext } from '../explorer/publication'
import { releaseQueryOptions } from '../explorer/release'
import type { Loaded } from './series'
import { Trans } from '@lingui/react/macro'
import { useLingui } from '@lingui/react'
import { Link, useLocation } from '@tanstack/react-router'
import { ArrowLeft, ChevronDown, ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { officialUrl, topicsOf } from '@/features/eurostat/explorer/search/catalog-data'
import { Attribution } from './attribution'
import type { Dataset } from './data'
import { DatasetFacts } from './facts'
import { datasetTitle } from './titles'
import { DatasetValues } from './values'

const ExplorerPage = lazy(async () => ({ default: (await import('../explorer/comparison/page')).ExplorerPage }))

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** Return to this search without including the reader's query in a shared dataset link. */
    eurostatQuery?: string
  }
}

export function DatasetPage({ dataset }: { readonly dataset: Dataset }) {
  if (dataset.available && metricList().some((metric) => metric.code.toUpperCase() === dataset.code)) {
    return <ComparedDataset key={dataset.code} dataset={dataset} />
  }
  return <CatalogueEntry dataset={dataset} />
}

/** Only an explicitly defined indicator can represent a dataset in the EU comparison. */
function ComparedDataset({ dataset }: { readonly dataset: Loaded }) {
  const release = useQuery(releaseQueryOptions(dataset.publication))
  const { i18n } = useLingui()
  const title = datasetTitle(dataset, i18n.locale)
  const loading = <Skeleton className="mx-auto mt-8 h-96 max-w-6xl" aria-label={title} role="status" />
  if (release.isPending) return loading
  if (!release.data) return <CatalogueEntry dataset={dataset} />

  return (
    <Suspense fallback={loading}>
      <ReleaseContext value={release.data}>
        <ExplorerPage
          dataset={{
            code: dataset.code,
            source: (
              <section className="mt-8 max-w-2xl border-t pt-5">
                <h2 className="text-lg font-semibold">{title}</h2>
                {title !== dataset.title ? (
                  <p lang="en" className="mt-1 text-sm text-muted-foreground">
                    {dataset.title}
                  </p>
                ) : null}
                <div className="my-5">
                  <DatasetFacts dataset={dataset} />
                </div>
                <Attribution dataset={dataset} />
              </section>
            ),
            series: <AllSeries dataset={dataset} />,
          }}
        />
      </ReleaseContext>
    </Suspense>
  )
}

/** Do not fetch a potentially very large product until the reader asks for other series. */
function AllSeries({ dataset }: { readonly dataset: Loaded }) {
  const [open, setOpen] = useState(false)
  return (
    <details className="mt-6 border-t" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer py-4 text-sm font-medium">
        <Trans>Toate seriile din setul {dataset.code}</Trans>
      </summary>
      {open ? <DatasetValues key={dataset.publication + dataset.code} dataset={dataset} /> : null}
    </details>
  )
}

function CatalogueEntry({ dataset }: { readonly dataset: Dataset }) {
  const { i18n } = useLingui()
  const query = useLocation({ select: (location) => location.state.eurostatQuery })
  const title = datasetTitle(dataset, i18n.locale)
  const translation = i18n.locale === 'ro' ? dataset.metadata.unofficialRo : null
  const path = i18n.locale === 'ro' ? translation?.paths[0] : dataset.metadata.paths[0]
  const topic = path && topicsOf(path).pop()

  return (
    <article className="mx-auto w-full max-w-3xl px-4 pt-3 pb-28 sm:px-6 sm:pt-6">
      <nav className="flex flex-wrap items-center justify-between gap-x-4 border-b border-border pb-2">
        <Link
          to="/eurostat"
          search={query ? { q: query } : {}}
          className="-ml-1 inline-flex min-h-11 items-center gap-2 rounded-md px-1 text-sm font-medium hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {query ? <Trans>Înapoi la rezultate</Trans> : <Trans>Catalogul Eurostat</Trans>}
        </Link>
        <span className="text-sm text-muted-foreground">
          <Trans>
            Cod Eurostat <span className="font-mono break-all select-all">{dataset.code}</span>
          </Trans>
        </span>
      </nav>

      <header className="mt-6 space-y-3 sm:mt-9">
        {topic && topic !== title ? (
          <p lang={translation ? 'ro' : 'en'} className="text-sm font-medium text-primary wrap-break-word">
            {topic}
          </p>
        ) : null}
        <h1
          lang={title === dataset.title ? 'en' : undefined}
          className="text-2xl font-semibold tracking-tight text-balance wrap-break-word sm:text-3xl"
        >
          {title}
        </h1>
        {title !== dataset.title ? (
          <p lang="en" className="text-sm text-pretty text-muted-foreground wrap-break-word">
            {dataset.title}
          </p>
        ) : null}
      </header>

      {translation?.description ? (
        <Description key={dataset.publication + dataset.code} text={translation.description} />
      ) : null}

      <div className="my-7 sm:my-9">
        <DatasetFacts dataset={dataset} />
      </div>

      {dataset.available ? (
        <div className="space-y-8">
          <DatasetValues key={dataset.publication + dataset.code} dataset={dataset} />
          <OfficialTable dataset={dataset} />
        </div>
      ) : (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
          <OfficialTable dataset={dataset} isPrimary />
          <p className="text-sm text-pretty text-muted-foreground">
            <Trans>Această versiune a catalogului nu include valorile. Tabelul oficial se deschide în engleză.</Trans>
          </p>
        </div>
      )}

      <Attribution dataset={dataset} />
    </article>
  )
}

/** Keep short definitions whole. Break longer ones at a word boundary. */
function Description({ text }: { readonly text: string }) {
  const [expanded, setExpanded] = useState(false)
  const limit = 260
  const cut = text.length > limit + 40 ? text.lastIndexOf(' ', limit) : -1
  return (
    <div className="mt-5 max-w-prose text-sm leading-relaxed text-pretty wrap-break-word sm:text-base">
      <p>{cut > 0 && !expanded ? text.slice(0, cut) + '…' : text}</p>
      {cut > 0 ? (
        <button
          type="button"
          className="inline-flex min-h-11 items-center gap-1 rounded-sm text-sm font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <Trans>Restrânge descrierea</Trans> : <Trans>Citește descrierea completă</Trans>}
          <ChevronDown className={expanded ? 'size-4 rotate-180' : 'size-4'} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  )
}

function OfficialTable({ dataset, isPrimary = false }: { readonly dataset: Dataset; readonly isPrimary?: boolean }) {
  return (
    <Button asChild variant={isPrimary ? 'default' : 'outline'} className="h-11 w-full sm:w-auto">
      <a href={officialUrl(dataset.code, dataset.sourceUrl)} target="_blank" rel="noopener noreferrer">
        <Trans>Vezi valorile la Eurostat</Trans>
        <ExternalLink aria-hidden="true" />
        <span className="sr-only">
          <Trans>(în engleză, într-o filă nouă)</Trans>
        </span>
      </a>
    </Button>
  )
}
