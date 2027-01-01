import { Trans } from '@lingui/react/macro'
import { useLingui } from '@lingui/react'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { officialUrl } from '@/features/eurostat/explorer/search/catalog-data'
import { Attribution } from './attribution'
import type { Dataset } from './data'
import { DatasetDetails } from './details'
import { DatasetFacts } from './facts'
import { datasetTitle } from './titles'
import { DatasetValues } from './values'

/** One Eurostat dataset: what it covers, its values when the release has them, and the way to the official table. */
export function DatasetPage({ dataset }: { readonly dataset: Dataset }) {
  const { i18n } = useLingui()
  const title = datasetTitle(dataset, i18n.locale)

  return (
    // The room at the end keeps the last line clear of the fixed Feedback button.
    <article className="mx-auto w-full max-w-3xl px-4 pt-3 pb-28 sm:px-6 sm:pt-6">
      <Link
        to="/eurostat"
        className="-ml-1 inline-flex min-h-11 items-center gap-2 rounded-md px-1 text-sm text-muted-foreground hover:text-primary focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        <Trans>Catalogul Eurostat</Trans>
      </Link>

      <header className="mt-4 space-y-3 sm:mt-8">
        <h1
          // A title without a translation is Eurostat's own, in English.
          lang={title === dataset.title ? 'en' : undefined}
          className="text-2xl font-semibold tracking-tight text-balance wrap-break-word"
        >
          {title}
        </h1>
        <p className="text-sm text-muted-foreground">
          <Trans>
            Cod Eurostat <span className="font-mono break-all select-all">{dataset.code}</span>
          </Trans>
        </p>
      </header>

      <div className="mt-8 sm:mt-10">
        <DatasetFacts dataset={dataset} />
      </div>

      {dataset.available ? (
        <div className="mt-10 space-y-8 sm:mt-12">
          <DatasetValues key={dataset.publication + dataset.code} dataset={dataset} />
          <OfficialTable dataset={dataset} />
        </div>
      ) : (
        <div className="mt-8 space-y-4 sm:mt-10">
          <p className="max-w-prose text-sm text-pretty">
            <Trans>Transparenta.eu are doar descrierea acestui set. Valorile se găsesc la Eurostat.</Trans>
          </p>
          <OfficialTable dataset={dataset} isPrimary />
        </div>
      )}

      <div className="mt-12 sm:mt-16">
        <DatasetDetails dataset={dataset} isTranslated={title !== dataset.title} />
      </div>

      <div className="mt-8">
        <Attribution dataset={dataset} />
      </div>
    </article>
  )
}

/** The main action only where the page has no values of its own. */
function OfficialTable({ dataset, isPrimary = false }: { readonly dataset: Dataset; readonly isPrimary?: boolean }) {
  return (
    <Button asChild variant={isPrimary ? 'default' : 'outline'} className="h-11 w-full sm:w-auto">
      <a href={officialUrl(dataset.code, dataset.sourceUrl)} target="_blank" rel="noopener noreferrer">
        <Trans>Deschide tabelul la Eurostat</Trans>
        <ExternalLink aria-hidden="true" />
        <span className="sr-only">
          <Trans>(în engleză, într-o filă nouă)</Trans>
        </span>
      </a>
    </Button>
  )
}
