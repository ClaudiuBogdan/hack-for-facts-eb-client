import { t } from '@lingui/core/macro'
import { LegalAnalyticsError } from '../../api/legal-analytics-api'

/**
 * A view that could not be answered. Before the first layer is published (or while the server is busy) the API
 * answers 503: that is a designed state, said calmly. A question the layer cannot answer (400) says so; anything
 * else is a failure.
 */
export function AnalyticsProblem({ error }: { readonly error: unknown }) {
  const kind = error instanceof LegalAnalyticsError ? error.kind : 'failed'
  if (kind === 'unavailable') {
    return (
      <div className="border border-dashed p-8" role="status">
        <p className="font-medium text-foreground">{t`Analiza se pregătește`}</p>
        <p className="mt-2 max-w-[60ch] text-sm text-muted-foreground">
          {t`Cifrele analizei nu sunt încă publicate pe acest server sau serverul e ocupat. Încearcă din nou peste câteva minute; actele, căutarea și Monitorul Oficial funcționează.`}
        </p>
      </div>
    )
  }
  return (
    <p className="text-sm text-muted-foreground" role="status">
      {kind === 'invalid'
        ? t`Întrebarea nu se potrivește cu datele publicate (un filtru necunoscut). Scoate filtrele și încearcă din nou.`
        : t`Nu am putut încărca această parte a analizei.`}
    </p>
  )
}
