import type { ReactNode } from 'react'
import { msg } from '@lingui/core/macro'
import { useLingui } from '@lingui/react'
import { Trans } from '@lingui/react/macro'
import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute, notFound, redirect, useParams, useSearch } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { getSiteUrl } from '@/config/env'
import { DatasetMissingError, datasetQueryOptions, fetchDataset } from '@/features/eurostat/dataset/data'
import { DatasetPage } from '@/features/eurostat/dataset/page'
import { datasetTitle } from '@/features/eurostat/dataset/titles'
import { hasComparison } from '@/features/eurostat/hub/address'
import { fetchRelease, readPin, releaseQueryOptions } from '@/features/eurostat/explorer/release'
import { useClientDocumentTitle } from '@/hooks/use-client-document-title'
import { createNoStoreHeaders } from '@/lib/http-cache'
import { translatorFor } from '@/lib/i18n'
import { createLogger } from '@/lib/logger'
import { buildRouteHead } from '@/lib/page-head'
import { withDeadline } from '@/lib/ssr/deadline-signal'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import { markRecordUnread, type RecordUnread } from '@/lib/ssr/page-response'

/** No HTML is sent until the loader ends; past this the browser reads the dataset itself. */
const SSR_DEADLINE_MS = 5_000

/** The codes the API takes. */
const DATASET_CODE = /^[A-Z0-9_$-]{1,64}$/u

/** The dataset's name for the head. In the browser only a read that is already cached has it. */
type LoaderData = RecordUnread & { readonly title?: string }

const tabTitle = (title: string, code: string): string => `${title} (${code}) — Transparenta.eu`

/**
 * `/eurostat/$code` — one dataset of the published Eurostat catalogue. `publication` pins the release, as on
 * `/eurostat`; without it the latest catalogue answers. `snapshot` pins the version of values that are kept apart from the
 * release. A damaged pin, a release that is not published and a code outside
 * its catalogue are a 404, never another release. Any other failure is a 503 that the page lets the reader retry.
 *
 * The server puts the dataset in the query cache, which carries it to the browser. One that fails is taken out again, or
 * the browser would receive the error instead of reading.
 */
export const Route = createFileRoute('/eurostat_/$code')({
  ssr: true,
  // One address per dataset: the API takes either case and answers in capitals.
  beforeLoad: ({ params, search }) => {
    const code = params.code.toUpperCase()
    if (code !== params.code && DATASET_CODE.test(code)) {
      throw redirect({ to: '/eurostat/$code', params: { code }, search, replace: true })
    }
  },
  loaderDeps: ({ search }) => ({
    publication: (search as Record<string, unknown>).publication,
    snapshot: (search as Record<string, unknown>).snapshot,
  }),
  loader: async ({ context, params, deps, abortController, preload }): Promise<LoaderData> => {
    const { code } = params
    const publication = readPin(deps.publication)
    const snapshot = readPin(deps.snapshot)
    if (publication === null || snapshot === null || !DATASET_CODE.test(code)) throw notFound()
    // A speculative navigation must never ask the raw worker to fetch values.
    if (preload) return {}
    const options = datasetQueryOptions({ code, publication, snapshot })
    if (!shouldBlockLoaderForSsr()) {
      void context.queryClient.prefetchQuery(options)
      const known = context.queryClient.getQueryData(options.queryKey)
      return known ? { title: datasetTitle(known, context.locale) } : {}
    }
    try {
      const signal = withDeadline(abortController.signal, SSR_DEADLINE_MS)
      const dataset = await context.queryClient.fetchQuery({
        ...options,
        queryFn: () => fetchDataset({ code, publication, snapshot, signal }),
        retry: false,
      })
      // Share the document deadline. A failed comparison read can retry without losing the dataset.
      if (dataset.available && hasComparison(code)) {
        const comparison = releaseQueryOptions(dataset.publication)
        await context.queryClient.prefetchQuery({
          ...comparison,
          queryFn: () => fetchRelease(dataset.publication, signal),
          retry: false,
        })
        if (context.queryClient.getQueryState(comparison.queryKey)?.status === 'error') {
          context.queryClient.removeQueries({ queryKey: comparison.queryKey, exact: true })
        }
      }
      return { title: datasetTitle(dataset, context.locale) }
    } catch (error) {
      context.queryClient.removeQueries({ queryKey: options.queryKey, exact: true })
      if (abortController.signal.aborted) throw error
      if (error instanceof DatasetMissingError) throw notFound()
      createLogger('eurostat-dataset-route').error('Eurostat dataset loader failed', { code, error })
      return markRecordUnread()
    }
  },
  headers: () => ({
    ...createNoStoreHeaders(),
    'CDN-Cache-Control': 'no-store',
  }),
  // Kept out of search until `/eurostat` is released (docs/design/eurostat/launch-plan.md).
  head: ({ match, params, loaderData }) => {
    const { locale } = match.context
    const i18n = translatorFor(locale, match.pathname)
    const { code } = params
    const title = loaderData?.title
    return buildRouteHead({
      siteUrl: match.context.siteUrl ?? getSiteUrl(),
      path: `/eurostat/${encodeURIComponent(code)}`,
      locale,
      title: title === undefined ? `${i18n._(msg`Set de date Eurostat`)} — Transparenta.eu` : tabTitle(title, code),
      description:
        title === undefined
          ? i18n._(msg`Descrierea unui set de date din catalogul Eurostat.`)
          : i18n._(msg`Ce acoperă setul de date Eurostat ${code}, pentru ce perioadă și unde se află tabelul oficial.`),
      indexable: false,
    })
  },
  component: DatasetRoute,
  // Written out, not by name: the page shows the same view, and the build loses a name that two split parts share.
  notFoundComponent: () => <DatasetMissing />,
})

function DatasetRoute() {
  const { code = '' } = useParams({ strict: false })
  const search = useSearch({ strict: false }) as Readonly<Record<string, unknown>>
  const publication = readPin(search.publication)
  const snapshot = readPin(search.snapshot)
  return publication === null || snapshot === null || !DATASET_CODE.test(code) ? (
    <DatasetMissing />
  ) : (
    <PublishedDataset code={code} publication={publication} snapshot={snapshot} />
  )
}

interface PublishedDatasetProps {
  readonly code: string
  readonly publication?: string
  readonly snapshot?: string
}

function PublishedDataset({ code, publication, snapshot }: PublishedDatasetProps) {
  const dataset = useQuery(datasetQueryOptions({ code, publication, snapshot }))
  const { i18n } = useLingui()
  // In the browser the head comes before the read.
  useClientDocumentTitle(dataset.data ? tabTitle(datasetTitle(dataset.data, i18n.locale), code) : null)
  if (dataset.data) return <DatasetPage dataset={dataset.data} />
  if (dataset.error instanceof DatasetMissingError) return <DatasetMissing />
  if (dataset.isError) {
    return (
      <Notice title={<Trans>Setul de date nu s-a încărcat</Trans>}>
        <p role="alert">
          <Trans>Descrierea setului nu poate fi afișată acum. Încearcă din nou peste câteva momente.</Trans>
        </p>
        <Button
          type="button"
          variant="outline"
          className="h-11 sm:h-9"
          disabled={dataset.isFetching}
          onClick={() => void dataset.refetch()}
        >
          <Trans>Încearcă din nou</Trans>
        </Button>
        <Link to="/eurostat" className="inline-flex min-h-11 items-center text-sm font-medium hover:underline">
          <Trans>Catalogul Eurostat</Trans>
        </Link>
      </Notice>
    )
  }
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 pt-4 pb-28 sm:px-6">
      <p role="status" className="text-sm text-muted-foreground">
        <Trans>Se încarcă setul de date…</Trans>
      </p>
      <Skeleton className="h-8 w-3/4 max-w-md" />
      <Skeleton className="h-40 w-full" />
    </div>
  )
}

/** With a pin, the API does not say whether the release or the dataset is missing. The reader decides what to open. */
function DatasetMissing() {
  const search = useSearch({ strict: false }) as Readonly<Record<string, unknown>>
  const isPinned = search.publication !== undefined || search.snapshot !== undefined
  return (
    <Notice title={<Trans>Setul de date nu a fost găsit</Trans>}>
      <p>
        {isPinned ? (
          <Trans>
            Linkul cere o anumită versiune a catalogului Eurostat. Versiunea nu este publicată aici sau nu conține acest
            set.
          </Trans>
        ) : (
          <Trans>Catalogul Eurostat publicat aici nu are un set de date cu acest cod.</Trans>
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        {isPinned ? (
          <Button asChild variant="outline" className="h-11 sm:h-9">
            <Link
              to="."
              search={(previous: Record<string, unknown>) => ({
                ...previous,
                publication: undefined,
                snapshot: undefined,
              })}
            >
              <Trans>Deschide ultima versiune</Trans>
            </Link>
          </Button>
        ) : null}
        <Button asChild variant="outline" className="h-11 sm:h-9">
          <Link to="/eurostat">
            <Trans>Catalogul Eurostat</Trans>
          </Link>
        </Button>
      </div>
    </Notice>
  )
}

function Notice({ title, children }: { readonly title: ReactNode; readonly children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 px-4 pt-8 pb-28 text-sm sm:px-6">
      <h1 className="text-xl font-bold tracking-tight">{title}</h1>
      {children}
    </div>
  )
}
