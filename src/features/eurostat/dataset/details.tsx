import type { ReactNode } from 'react'
import { Trans } from '@lingui/react/macro'
import { useLingui } from '@lingui/react'
import { topicsOf } from '../explorer/search/catalog-data'
import type { Dataset } from './data'

export function DatasetDetails({ dataset }: { readonly dataset: Dataset }) {
  const { i18n } = useLingui()
  const translation = i18n.locale === 'ro' ? dataset.metadata.unofficialRo : null
  const paths = translation?.paths ?? dataset.metadata.paths
  return (
    <dl className="space-y-5">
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
