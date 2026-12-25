import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Link } from '@tanstack/react-router'
import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'
import type { EntityDetailsData } from '@/lib/api/entities'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import { COURT_COSTS_LAW_ACT } from './challenge-entity-analysis-explainer-copy'

const LINK_CLASS = 'font-medium underline underline-offset-4 hover:no-underline'

/**
 * A court reports under two fiscal codes since 2023, each with a page of its own: what the other one has, at the top
 * of the notice box (ENT-Y1J0; the owner's sentences, 25 December 2026). The page's Markdown says the same.
 */
export function CourtCodesLine({ counterpart }: { readonly counterpart: NonNullable<EntityDetailsData['courtCostsCounterpart']> }) {
  const language = useLinkLanguage()
  const code = counterpart.cui
  const name = formatEntityDisplayName(counterpart.name, language?.lang ?? 'ro')
  const law = (
    <Link to="/legislation/acts/$actId" params={{ actId: COURT_COSTS_LAW_ACT }} search={language as never} className={LINK_CLASS}>
      {t`Legea 304/2022`}
    </Link>
  )
  const other = (
    <Link to="/entities/$cui" params={{ cui: code }} search={language as never} className={LINK_CLASS}>
      {t`${name}, cod fiscal ${code}`}
    </Link>
  )
  return (
    <p className="text-[13px] leading-6 text-foreground sm:text-sm sm:leading-7 md:text-[1.05rem]" data-testid="court-codes-line">
      {counterpart.holds === 'STAFF_COSTS' ? (
        <Trans>
          Din 2023, cheltuielile de personal ale instanței și cele legate de ele sunt cuprinse în bugetul Înaltei Curți de Casație și Justiție ({law}, art. 142). Le găsiți la {other}.
        </Trans>
      ) : (
        <Trans>
          Aici sunt, din 2023, cheltuielile de personal ale instanței și cele legate de ele, cuprinse în bugetul Înaltei Curți de Casație și Justiție. Celelalte cheltuieli și achizițiile sunt la {other}.
        </Trans>
      )}
    </p>
  )
}
