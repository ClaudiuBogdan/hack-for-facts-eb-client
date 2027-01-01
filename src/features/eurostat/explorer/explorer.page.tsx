import { Suspense, lazy, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useSearch } from '@tanstack/react-router'
import { useLingui } from '@lingui/react'
import { Trans } from '@lingui/react/macro'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useClientDocumentTitle } from '@/hooks/use-client-document-title'
import { ExplorerPage } from './comparison/page'
import { eurostatHead } from './head'
import { ReleaseContext } from './publication'
import { ReleaseMissingError, readPin, releaseQueryOptions } from './release'

// The explorer loads the search on the way to its button, so it stays out of this page's code.
const CataloguePage = lazy(async () => ({ default: (await import('./search/catalogue-page')).CataloguePage }))

/**
 * `/eurostat`: the explorer over the release the address pins, or the current one. Until a release with figures is
 * published, the published catalogue stands alone.
 */
export function EurostatPage() {
  const search = useSearch({ strict: false }) as Readonly<Record<string, unknown>>
  const pin = readPin(search.publication)
  return pin === null ? <ReleaseMissing /> : <PublishedExplorer publication={pin} />
}

function PublishedExplorer({ publication }: { readonly publication?: string }) {
  const release = useQuery(releaseQueryOptions(publication))
  const { i18n } = useLingui()
  useClientDocumentTitle(release.data === undefined ? null : eurostatHead(i18n, release.data === null).title)
  if (release.data) {
    return (
      <ReleaseContext value={release.data}>
        <ExplorerPage />
      </ReleaseContext>
    )
  }
  if (release.data === null) {
    return (
      <Suspense fallback={<Loading />}>
        <CataloguePage />
      </Suspense>
    )
  }
  if (release.error instanceof ReleaseMissingError) return <ReleaseMissing />
  if (release.isError) {
    return (
      <Notice title={<Trans>Datele Eurostat nu s-au încărcat</Trans>}>
        <p role="alert">
          <Trans>Comparația nu poate fi afișată acum. Încearcă din nou peste câteva momente.</Trans>
        </p>
        <Button
          type="button"
          variant="outline"
          className="h-11 sm:h-9"
          disabled={release.isFetching}
          onClick={() => void release.refetch()}
        >
          <Trans>Încearcă din nou</Trans>
        </Button>
      </Notice>
    )
  }
  return <Loading />
}

function Loading() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 pt-4 pb-28">
      <p role="status" className="text-sm text-muted-foreground">
        <Trans>Se încarcă datele Eurostat…</Trans>
      </p>
      <Skeleton className="h-8 w-3/4 max-w-md" />
      <Skeleton className="h-14 w-full max-w-xl" />
      <Skeleton className="h-88 w-full" />
    </div>
  )
}

/** The pinned release has no published figures, or the link is damaged. The reader decides whether to see others. */
export function ReleaseMissing() {
  return (
    <Notice title={<Trans>Versiunea din link nu este disponibilă</Trans>}>
      <p>
        <Trans>
          Linkul cere o anumită versiune a datelor Eurostat, pentru care nu avem grafice publicate. Ultima versiune
          poate avea alte cifre.
        </Trans>
      </p>
      <Button asChild variant="outline" className="h-11 sm:h-9">
        <Link
          to="."
          search={(previous: Record<string, unknown>) => ({
            ...previous,
            publication: undefined,
          })}
        >
          <Trans>Deschide ultima versiune</Trans>
        </Link>
      </Button>
    </Notice>
  )
}

function Notice({ title, children }: { readonly title: ReactNode; readonly children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 px-4 pt-8 pb-28 text-sm">
      <h1 className="text-xl font-bold tracking-tight">{title}</h1>
      {children}
    </div>
  )
}
