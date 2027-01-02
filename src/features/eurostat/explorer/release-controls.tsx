import { useRef } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Link2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { datasetQueryOptions } from '../dataset/data'
import type { MetricId } from '@/features/eurostat/model'
import { cn } from '@/lib/utils'
import { formatDay } from './labels'
import { useRelease } from './publication'
import { CATALOGUE_SEARCH_KEY, fetchRelease, releaseQueryOptions, type PublishedRelease } from './release'

type Props = {
  readonly publication: string
  /** The indicator in view, whose retrieval date names the other release. */
  readonly metric: MetricId
  readonly retrieved: string
  /** The figures now come from another release. */
  readonly onOpened: () => void
}

/**
 * Which published release is on screen, and whether the link keeps it. A look for a newer one asks our own API and
 * changes nothing until the reader opens what it found.
 */
export function ReleaseControls({ publication, metric, retrieved, onOpened }: Props) {
  const { series } = useRelease()
  const search = useSearch({ strict: false }) as Readonly<Record<string, unknown>>
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const checkButton = useRef<HTMLButtonElement>(null)
  const { code } = useParams({ strict: false })
  const isPinned = search.publication !== undefined
  const check = useMutation({
    mutationFn: () => fetchRelease(),
    // Offline, the default mode pauses the request without a word; this one fails and says so.
    networkMode: 'always',
  })
  const latest = check.data
  const isLatest = latest?.publication === publication
  const latestRetrieved = latest?.series.find(({ id }) => id === metric)?.retrieved
  const latestDay = latestRetrieved ? formatDay(latestRetrieved) : ''
  const shortId = publication.slice(0, 12)

  const writeRelease = (next: string | undefined) =>
    void navigate({
      to: '.',
      search: (previous: Record<string, unknown>) => ({
        ...previous,
        publication: next,
        snapshot: next === undefined ? undefined : previous.snapshot,
      }),
      replace: true,
      resetScroll: false,
    })

  const pin = () => {
    // The same figures under their own address: nothing is read again.
    const shown: PublishedRelease = { publication, series }
    queryClient.setQueryData(releaseQueryOptions(publication).queryKey, shown)
    writeRelease(publication)
    // This button leaves once the link holds the release.
    checkButton.current?.focus({ preventScroll: true })
  }

  const open = (release: PublishedRelease) => {
    queryClient.setQueryData(releaseQueryOptions().queryKey, release)
    queryClient.setQueryData(releaseQueryOptions(release.publication).queryKey, release)
    // The dataset description chooses the release on a dataset page. Refresh only its unpinned copy.
    if (code) void queryClient.invalidateQueries({ queryKey: datasetQueryOptions({ code }).queryKey, exact: true })
    // The catalogue may have moved on too: the next search asks for the latest one.
    queryClient.removeQueries({ queryKey: CATALOGUE_SEARCH_KEY })
    if (isPinned || search.snapshot !== undefined) writeRelease(undefined)
    onOpened()
  }

  const status = () => {
    if (check.isPending) return t`Se caută ultima versiune…`
    if (check.isError) return t`Nu am putut verifica ultima versiune. Datele afișate au rămas neschimbate.`
    if (latest === null)
      return t`Acum nu este publicată o versiune curentă a graficelor. Datele afișate au rămas neschimbate.`
    if (!latest) return ''
    return isLatest
      ? t`Aceasta este ultima versiune publicată.`
      : t`Ultima versiune publicată are date preluate la ${latestDay}.`
  }

  return (
    <div className="space-y-2">
      <p>
        <Trans>
          Date preluate din Eurostat la {retrieved}, versiunea{' '}
          <span className="font-mono" title={publication}>
            {shortId}
          </span>
          .
        </Trans>{' '}
        {isPinned ? (
          <Trans>Linkul păstrează această versiune.</Trans>
        ) : (
          <Trans>Linkul deschide ultima versiune publicată, cu cifre care se pot schimba.</Trans>
        )}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {isPinned ? null : (
          <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={pin}>
            <Link2 className="size-4" aria-hidden />
            <Trans>Păstrează versiunea în link</Trans>
          </Button>
        )}
        <Button
          ref={checkButton}
          type="button"
          variant="outline"
          className="h-11 sm:h-9"
          // Not `disabled`: that would drop the keyboard focus from the button while it works.
          aria-disabled={check.isPending}
          onClick={() => {
            if (!check.isPending) check.mutate()
          }}
        >
          <RefreshCw className={cn('size-4', check.isPending && 'motion-safe:animate-spin')} aria-hidden />
          <Trans>Verifică ultima versiune</Trans>
        </Button>
        {latest && !isLatest && !check.isPending ? (
          <Button type="button" variant="link" className="h-11 px-0 sm:h-9" onClick={() => open(latest)}>
            <Trans>Deschide ultima versiune</Trans>
          </Button>
        ) : null}
      </div>
      <p role="status">{status()}</p>
    </div>
  )
}
