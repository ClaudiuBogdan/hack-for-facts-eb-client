import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useSearch } from '@tanstack/react-router'
import { Trans } from '@lingui/react/macro'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ExplorerPage } from './comparison/page'
import { ReleaseContext } from './publication'
import { ReleaseMissingError, readPin, releaseQueryOptions } from './release'

/** `/eurostat`: the explorer over the release the address pins, or the current one. */
export function EurostatPage() {
  const search = useSearch({ strict: false }) as Readonly<Record<string, unknown>>
  const pin = readPin(search.publication)
  return pin === null ? <ReleaseMissing /> : <PublishedExplorer publication={pin} />
}

function PublishedExplorer({ publication }: { readonly publication?: string }) {
  const release = useQuery(releaseQueryOptions(publication))
  if (release.data) {
    return (
      <ReleaseContext value={release.data}>
        <ExplorerPage />
      </ReleaseContext>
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

/** The pinned release is not published, or the link is damaged. The reader decides whether to see other figures. */
export function ReleaseMissing() {
  return (
    <Notice title={<Trans>Versiunea din link nu este disponibilă</Trans>}>
      <p>
        <Trans>
          Linkul cere o anumită versiune a datelor Eurostat, care nu este publicată. Ultima versiune poate avea alte
          cifre.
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
