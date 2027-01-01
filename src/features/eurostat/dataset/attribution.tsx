import { useLingui } from '@lingui/react'
import { Trans } from '@lingui/react/macro'
import { ChevronDown, ExternalLink } from 'lucide-react'
import type { Dataset } from './data'
import { DatasetDetails } from './details'
import { datasetTitle } from './titles'

const SOURCE_LINK =
  'inline-flex items-center gap-1 rounded-sm underline underline-offset-4 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring'

// The first shared catalogue predates the API's capture field. Both flow receipts were
// captured on this UTC date. Never carry this date or the verified DOI pattern to another release.
const FIRST_CATALOGUE = '8d461e027b81769ec38f3ae35e35fb0f3cf5056e195649c250ce26c7bad8290d'

export function Attribution({ dataset }: { readonly dataset: Dataset }) {
  const { i18n } = useLingui()
  const translated =
    (i18n.locale === 'ro' && !!dataset.metadata.unofficialRo) || datasetTitle(dataset, i18n.locale) !== dataset.title
  const initial = dataset.publication === FIRST_CATALOGUE
  const captured = dataset.available
    ? dataset.provenance.capturedAt
    : (dataset.catalogueCapturedAt ?? (initial ? '2027-01-01' : null))
  const date =
    captured && Number.isFinite(Date.parse(captured))
      ? i18n.date(new Date(captured), { dateStyle: 'long', timeZone: 'UTC' })
      : null
  const doi = initial && !dataset.code.startsWith('DS-') ? '10.2908/' + dataset.code : null

  return (
    <footer className="mt-9 border-t border-border pt-5 text-sm leading-6 text-muted-foreground">
      <div className="flex flex-wrap items-baseline gap-x-1.5">
        <Trans>Sursa Eurostat</Trans>
        <span aria-hidden="true">·</span>
        <a href={dataset.sourceUrl} target="_blank" rel="noopener noreferrer" className={SOURCE_LINK}>
          <span className="font-mono text-xs break-all">{dataset.code}</span>
          <ExternalLink className="size-3" aria-hidden="true" />
        </a>
        {date ? (
          <span>
            <span aria-hidden="true">· </span>
            <Trans>Accesat la {date}</Trans>
          </span>
        ) : null}
      </div>
      <details className="group">
        <summary className="w-fit cursor-pointer list-none rounded-sm py-2 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
          {translated ? (
            <>
              <Trans>Traducere neoficială de Transparenta.eu, cu ajutorul IA</Trans>
              {' · '}
            </>
          ) : null}
          <span className="inline-flex items-center gap-1 font-medium text-foreground">
            <Trans>Detalii și reutilizare</Trans>
            <ChevronDown aria-hidden="true" className="size-4 group-open:rotate-180" />
          </span>
        </summary>
        <div className="mt-2 max-w-prose space-y-3 border-l-2 border-border pl-4 text-pretty">
          <DatasetDetails dataset={dataset} />
          <p>
            <Trans>© Uniunea Europeană.</Trans>{' '}
            {translated ? (
              <Trans>
                Transparenta.eu a tradus textele în limba română cu ajutorul inteligenței artificiale. Eurostat nu
                răspunde pentru traduceri sau pentru prelucrările efectuate de Transparenta.eu. În caz de diferențe,
                prevalează versiunea originală.
              </Trans>
            ) : (
              <Trans>Eurostat nu răspunde pentru prelucrările efectuate de Transparenta.eu.</Trans>
            )}
          </p>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <a className={SOURCE_LINK} href={dataset.sourceUrl} target="_blank" rel="noopener noreferrer">
              <Trans>Versiunea originală</Trans>
            </a>
            {doi ? (
              <a className={SOURCE_LINK} href={`https://doi.org/${doi}`} target="_blank" rel="noopener noreferrer">
                DOI {doi}
              </a>
            ) : null}
            <a
              className={SOURCE_LINK}
              href="https://ec.europa.eu/eurostat/help/copyright-notice"
              target="_blank"
              rel="noopener noreferrer"
            >
              <Trans>Condiții de reutilizare</Trans>
            </a>
          </div>
        </div>
      </details>
    </footer>
  )
}
