import type { ReactNode } from 'react'
import { Trans } from '@lingui/react/macro'
import { useLingui } from '@lingui/react'
import { Link, useLocation, useSearch } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { showHeading } from '../explorer/comparison/focus'
import { SearchButton } from '../explorer/comparison/search-button'
import { Heading, Shell } from '../explorer/comparison/shell'
import type { Dataset } from './data'
import { datasetTitle } from './titles'

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** Return to this search without including the reader's query in a shared dataset link. */
    eurostatQuery?: string
  }
}

/** Back to the search the reader came from, or to the catalogue. */
export function BackLink() {
  const { publication } = useSearch({ strict: false }) as { publication?: string }
  const query = useLocation({ select: (location) => location.state.eurostatQuery })
  return (
    <Link
      to="/eurostat"
      search={{ q: query, publication }}
      className="-ml-1 inline-flex min-h-11 items-center gap-2 rounded-md px-1 text-sm font-medium hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
      {query ? <Trans>Înapoi la rezultate</Trans> : <Trans>Catalogul Eurostat</Trans>}
    </Link>
  )
}

/** A specific snapshot does not poll for a new version. */
function usePendingRefresh(dataset: Dataset): boolean {
  const { snapshot } = useSearch({ strict: false }) as { snapshot?: string }
  return dataset.cacheStatus === 'stale' && snapshot === undefined
}

/** The frame of the comparison around any dataset, whatever there is to show of it. */
export function DatasetFrame({ dataset, children }: { readonly dataset: Dataset; readonly children: ReactNode }) {
  const { i18n } = useLingui()
  const captured = dataset.available ? new Date(dataset.provenance.capturedAt) : null
  // A stale copy says its date, and more, under the title.
  const isPending = usePendingRefresh(dataset)
  const isDated = captured !== null && !Number.isNaN(captured.getTime()) && !isPending
  const retrieved = isDated ? i18n.date(captured, { dateStyle: 'long', timeZone: 'UTC' }) : null
  const shortRetrieved = isDated
    ? i18n.date(captured, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' })
    : null
  return (
    <Shell
      back={<BackLink />}
      provenance={retrieved === null ? null : <Retrieved retrieved={retrieved} />}
      shortProvenance={shortRetrieved === null ? null : <Retrieved retrieved={shortRetrieved} />}
      search={<SearchButton onOpened={showHeading} />}
    >
      {children}
    </Shell>
  )
}

function Retrieved({ retrieved }: { readonly retrieved: string }) {
  return <Trans>Eurostat · preluat la {retrieved}</Trans>
}

interface DatasetHeadingProps {
  readonly dataset: Dataset
  /** The period and the view, once there is a series. */
  readonly controls?: ReactNode
}

export function DatasetHeading({ dataset, controls }: DatasetHeadingProps) {
  const { i18n } = useLingui()
  const isPending = usePendingRefresh(dataset)
  const title = datasetTitle(dataset, i18n.locale)
  return (
    <>
      <Heading
        label={title}
        controls={controls}
        title={
          <div className="flex min-h-11 min-w-0 items-center">
            <h1
              lang={title === dataset.title ? 'en' : undefined}
              className="min-w-0 text-xl leading-tight font-bold tracking-tight text-balance wrap-break-word @3xl/comparison:text-2xl"
            >
              {title}
            </h1>
          </div>
        }
      />
      {dataset.available && isPending ? (
        <p role="status" className="mt-1 text-xs text-muted-foreground">
          <Trans>
            Vezi datele salvate la{' '}
            {i18n.date(new Date(dataset.provenance.capturedAt), { dateStyle: 'medium', timeZone: 'UTC' })}. Verificarea
            actualizărilor este în așteptare.
          </Trans>
        </p>
      ) : null}
    </>
  )
}
