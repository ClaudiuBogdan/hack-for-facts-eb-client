import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useSearch } from '@tanstack/react-router'
import { Trans } from '@lingui/react/macro'
import { Button } from '@/components/ui/button'
import { EurostatHub } from '../hub/page'
import { ReleaseContext } from './publication'
import { ReleaseMissingError, readPin, releaseQueryOptions } from './release'

/**
 * `/eurostat`: the main page, over the release the address pins or the current one. The comparisons themselves are at
 * `/eurostat/$code`. The catalogue can be searched whatever becomes of the release.
 */
export function EurostatPage() {
  const search = useSearch({ strict: false }) as Readonly<Record<string, unknown>>
  const pin = readPin(search.publication)
  return pin === null ? <ReleaseMissing /> : <PublishedHub pin={pin} />
}

function PublishedHub({ pin }: { readonly pin?: string }) {
  const release = useQuery(releaseQueryOptions(pin))
  const client = useQueryClient()
  const { data } = release

  // The links to the comparisons name this release, so their pages find it here and do not read it again.
  useEffect(() => {
    if (data) client.setQueryData(releaseQueryOptions(data.publication).queryKey, data)
  }, [client, data])

  if (release.error instanceof ReleaseMissingError) return <ReleaseMissing />
  const unread = release.isError && !release.isFetching ? 'failed' : 'pending'
  return (
    <ReleaseContext value={data ?? null}>
      <EurostatHub
        pin={pin}
        comparisons={data ? 'ready' : data === null ? 'absent' : unread}
        onRetry={() => void release.refetch()}
      />
    </ReleaseContext>
  )
}

/** The pinned release has no published figures, or the link is damaged. The reader decides whether to see others. */
export function ReleaseMissing() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 px-4 pt-8 pb-28 text-sm">
      <h1 className="text-xl font-bold tracking-tight">
        <Trans>Versiunea din link nu este disponibilă</Trans>
      </h1>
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
    </div>
  )
}
