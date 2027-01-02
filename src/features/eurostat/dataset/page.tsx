import { lazy, Suspense, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Skeleton } from '@/components/ui/skeleton'
import { hasComparison } from '../hub/address'
import { ReleaseContext } from '../explorer/publication'
import { releaseQueryOptions } from '../explorer/release'
import type { Loaded } from './series'
import { Trans } from '@lingui/react/macro'
import { useLingui } from '@lingui/react'
import { ChevronDown, ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { officialUrl, topicsOf } from '@/features/eurostat/explorer/search/catalog-data'
import { Attribution } from './attribution'
import type { Dataset } from './data'
import { DatasetFacts } from './facts'
import { BackLink, DatasetFrame, DatasetHeading } from './frame'
import { datasetTitle } from './titles'
import { DatasetValues } from './values'

const ExplorerPage = lazy(async () => ({ default: (await import('../explorer/comparison/page')).ExplorerPage }))
const DatasetExplorer = lazy(async () => ({ default: (await import('./explore/explorer')).DatasetExplorer }))

export function DatasetPage({ dataset }: { readonly dataset: Dataset }) {
  // A new dataset is a new page: an open search, a filter or a tab of the last one does not stay over it.
  if (dataset.available && hasComparison(dataset.code)) {
    return <ComparedDataset key={dataset.code} dataset={dataset} />
  }
  return (
    // One frame for both, so a search in progress survives the arrival of the values.
    <DatasetFrame key={dataset.code} dataset={dataset}>
      {dataset.available ? <ExploredDataset dataset={dataset} /> : <CatalogueEntry dataset={dataset} />}
    </DatasetFrame>
  )
}

/** Any other dataset with values. What describes the dataset waits in the explorer's tab. */
function ExploredDataset({ dataset }: { readonly dataset: Loaded }) {
  return (
    <>
      <Suspense fallback={<DatasetPending dataset={dataset} />}>
        <DatasetExplorer
          key={`${dataset.publication}${dataset.snapshot ?? ''}${dataset.code}`}
          dataset={dataset}
          source={<DatasetSource dataset={dataset} />}
        />
      </Suspense>
      <Attribution dataset={dataset} />
    </>
  )
}

/** The name is known before the rest. */
function DatasetPending({ dataset }: { readonly dataset: Dataset }) {
  const { i18n } = useLingui()
  return (
    <>
      <DatasetHeading dataset={dataset} controls={<Skeleton className="h-11 w-48 @3xl/comparison:h-10" />} />
      <Skeleton className="mt-3 h-96 w-full" aria-label={datasetTitle(dataset, i18n.locale)} role="status" />
    </>
  )
}

/** What the dataset is, what it covers and where its official table is. */
function DatasetSource({ dataset }: { readonly dataset: Dataset }) {
  const { i18n } = useLingui()
  const title = datasetTitle(dataset, i18n.locale)
  const description = i18n.locale === 'ro' ? dataset.metadata.unofficialRo?.description : null
  return (
    <div className="max-w-3xl space-y-5">
      <div className="space-y-1 text-sm text-muted-foreground">
        {title !== dataset.title ? (
          <p lang="en" className="text-pretty wrap-break-word">
            {dataset.title}
          </p>
        ) : null}
        <DatasetCode dataset={dataset} />
      </div>
      {description ? <Description text={description} /> : null}
      <DatasetFacts dataset={dataset} />
      <OfficialTable dataset={dataset} />
    </div>
  )
}

function DatasetCode({ dataset }: { readonly dataset: Dataset }) {
  return (
    <p className="text-sm text-muted-foreground">
      <Trans>
        Cod Eurostat <span className="font-mono break-all select-all">{dataset.code}</span>
      </Trans>
    </p>
  )
}

/** Only an explicitly defined indicator can represent a dataset in the EU comparison. */
function ComparedDataset({ dataset }: { readonly dataset: Loaded }) {
  const release = useQuery(releaseQueryOptions(dataset.publication))
  const { i18n } = useLingui()
  const title = datasetTitle(dataset, i18n.locale)
  const loading = (
    <DatasetFrame dataset={dataset}>
      <DatasetPending dataset={dataset} />
    </DatasetFrame>
  )
  if (release.isPending) return loading
  if (release.isError)
    return (
      <DatasetFrame dataset={dataset}>
        <DatasetHeading dataset={dataset} />
        <p role="status" className="mt-3 text-sm">
          <Trans>Comparația nu a putut fi încărcată.</Trans>
        </p>
        <Button
          variant="outline"
          className="mt-3 h-11 sm:h-9"
          disabled={release.isFetching}
          onClick={() => void release.refetch()}
        >
          <Trans>Încearcă din nou</Trans>
        </Button>
        <Attribution dataset={dataset} />
      </DatasetFrame>
    )
  if (!release.data)
    return (
      <DatasetFrame dataset={dataset}>
        <ExploredDataset dataset={dataset} />
      </DatasetFrame>
    )

  return (
    <Suspense fallback={loading}>
      <ReleaseContext value={release.data}>
        <ExplorerPage
          dataset={{
            code: dataset.code,
            back: <BackLink />,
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
      {open ? (
        <DatasetValues key={`${dataset.publication}${dataset.snapshot ?? ''}${dataset.code}`} dataset={dataset} />
      ) : null}
    </details>
  )
}

/** A dataset without values here. */
function CatalogueEntry({ dataset }: { readonly dataset: Dataset }) {
  const { i18n } = useLingui()
  const client = useQueryClient()
  const title = datasetTitle(dataset, i18n.locale)
  const translation = i18n.locale === 'ro' ? dataset.metadata.unofficialRo : null
  const path = i18n.locale === 'ro' ? translation?.paths[0] : dataset.metadata.paths[0]
  const topic = path && topicsOf(path).pop()

  return (
    <>
      <DatasetHeading dataset={dataset} />
      <div className="max-w-3xl space-y-6">
        <div className="mt-1 space-y-1 text-sm text-muted-foreground">
          {title !== dataset.title ? (
            <p lang="en" className="text-pretty wrap-break-word">
              {dataset.title}
            </p>
          ) : null}
          {topic && topic !== title ? (
            <p lang={translation ? 'ro' : 'en'} className="wrap-break-word">
              {topic}
            </p>
          ) : null}
          <DatasetCode dataset={dataset} />
        </div>

        {/* What is missing comes before what describes it. */}
        <div className="flex flex-col gap-3 border-l-2 border-primary bg-muted/50 px-3 py-3 sm:flex-row sm:items-center sm:gap-5">
          <p role="status" className="text-sm text-pretty text-muted-foreground">
            {dataset.cacheStatus === 'pending' ? (
              <>
                <Trans>Am solicitat datele. Prima încărcare poate dura câteva momente.</Trans>{' '}
                <button
                  type="button"
                  className="font-medium text-primary underline underline-offset-4"
                  onClick={() =>
                    void client.refetchQueries({ queryKey: ['eurostat', 'dataset', dataset.code], type: 'active' })
                  }
                >
                  <Trans>Verifică din nou</Trans>
                </button>
              </>
            ) : dataset.cacheStatus === 'failed' ? (
              <Trans>Nu am putut prelua datele. Încearcă din nou mai târziu sau deschide tabelul oficial.</Trans>
            ) : (
              <Trans>Această versiune a catalogului nu include valorile. Tabelul oficial se deschide în engleză.</Trans>
            )}
          </p>
          <OfficialTable dataset={dataset} isPrimary={dataset.cacheStatus !== 'pending'} />
        </div>

        {translation?.description ? (
          <Description key={dataset.publication + dataset.code} text={translation.description} />
        ) : null}
        <DatasetFacts dataset={dataset} />
      </div>
      <Attribution dataset={dataset} />
    </>
  )
}

/** Keep short definitions whole. Break longer ones at a word boundary. */
function Description({ text }: { readonly text: string }) {
  const [expanded, setExpanded] = useState(false)
  const limit = 260
  const cut = text.length > limit + 40 ? text.lastIndexOf(' ', limit) : -1
  return (
    <div className="max-w-prose text-sm leading-relaxed text-pretty wrap-break-word sm:text-base">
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
