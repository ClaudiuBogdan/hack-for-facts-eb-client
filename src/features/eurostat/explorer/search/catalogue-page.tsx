import { Trans } from '@lingui/react/macro'
import { CatalogSearch } from './catalog'

/** `/eurostat` while only the catalogue is published: every dataset can be found, and no figures are shown. */
export function CataloguePage() {
  return (
    // The room at the end keeps the last line clear of the fixed Feedback button.
    <div className="mx-auto w-full max-w-6xl space-y-5 pt-4 pb-28 sm:px-4 sm:pt-6">
      <header className="max-w-2xl space-y-2 px-4 sm:px-0">
        <h1 className="text-xl font-bold tracking-tight">
          <Trans>Catalogul Eurostat</Trans>
        </h1>
        <p className="text-sm text-pretty">
          <Trans>Caută un set de date după subiect, în română sau în engleză, ori după cod.</Trans>
        </p>
        <p className="text-sm text-pretty text-muted-foreground">
          <Trans>
            Graficele care compară România cu statele UE nu sunt disponibile acum. Catalogul descrie seturile de date,
            iar valorile lor se găsesc la Eurostat.
          </Trans>
        </p>
      </header>
      <div className="border-t border-border sm:border-x sm:border-b">
        <CatalogSearch open />
      </div>
    </div>
  )
}
