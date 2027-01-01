import type { ReactNode } from 'react'
import { Trans } from '@lingui/react/macro'
import { useLingui } from '@lingui/react'
import { ChevronDown } from 'lucide-react'
import { topicsOf } from '../explorer/search/catalog-data'
import type { Dataset } from './data'

/** Closed until asked for. A native element, so it also opens before the page's scripts run. */
export function DatasetDetails({
  dataset,
  isTranslated,
}: {
  readonly dataset: Dataset
  /** The heading is a translation, so Eurostat's own title is given here. */
  readonly isTranslated: boolean
}) {
  const { i18n } = useLingui()
  const translation = i18n.locale === 'ro' ? dataset.metadata.unofficialRo : null
  const paths = translation?.paths ?? dataset.metadata.paths
  return (
    <details className="group border-y border-border">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-md text-sm font-medium hover:text-primary focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <Trans>Detalii despre set</Trans>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground group-open:rotate-180" aria-hidden="true" />
      </summary>
      <dl className="space-y-6 pt-2 pb-6">
        {isTranslated ? (
          <Detail label={<Trans>Titlul original</Trans>}>
            <span lang="en">{dataset.title}</span>
          </Detail>
        ) : null}
        {translation?.description ? (
          <Detail label={<Trans>Descrierea setului</Trans>}>
            <p className="max-w-prose leading-relaxed">{translation.description}</p>
          </Detail>
        ) : null}
        {paths.length > 0 ? (
          <Detail label={<Trans>Locul în catalogul Eurostat</Trans>}>
            <ul lang={translation ? 'ro' : 'en'} className="space-y-3">
              {paths.map((path, index) => (
                <li key={dataset.metadata.paths[index] ?? path} className="text-pretty">
                  {topicsOf(path).join(' › ')}
                </li>
              ))}
            </ul>
          </Detail>
        ) : null}
        {dataset.available ? (
          <>
            <Detail label={<Trans>Dimensiuni și numărul de coduri</Trans>}>
              <ul className="flex flex-wrap gap-x-5 gap-y-1.5">
                {dataset.axes.map(({ axis, count }) => (
                  <li key={axis} className="tabular-nums">
                    <span className="font-mono">{axis}</span>{' '}
                    <span className="text-muted-foreground">{i18n.number(count)}</span>
                  </li>
                ))}
              </ul>
            </Detail>
            <Detail label={<Trans>Serii de date</Trans>}>
              <span className="tabular-nums">{i18n.number(dataset.counts.series)}</span>
            </Detail>
          </>
        ) : null}
        <Detail label={<Trans>Versiunea catalogului</Trans>}>
          <span className="font-mono text-xs break-all">{dataset.publication}</span>
        </Detail>
      </dl>
    </details>
  )
}

function Detail({ label, children }: { readonly label: ReactNode; readonly children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm wrap-break-word">{children}</dd>
    </div>
  )
}
