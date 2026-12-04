import { useMemo, useSyncExternalStore } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { LineChart } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { buildInsComparisonChartLink } from '@/lib/chart-links'
import type { DetailChartOptions } from '../../lib/detail-chart-link'
import { DETAIL_ACTION_CLASS, DETAIL_ACTION_LABEL_CLASS } from './detail-actions'

const subscribeNever = () => () => {}

/**
 * A link that opens the series on the chart page, to edit, combine or share it.
 *
 * Rendered only after hydration: the chart it carries is stamped with the time it is made, so a server-rendered
 * address would never match the browser's. And built once per selection (`options` compared by content): a fresh
 * chart on every render would give the link a new address each time.
 */
export function DetailChartLink({ options }: { readonly options: DetailChartOptions | null }) {
  const hydrated = useSyncExternalStore(subscribeNever, () => true, () => false)
  const key = options ? JSON.stringify(options) : null
  const link = useMemo(() => (key ? buildInsComparisonChartLink(JSON.parse(key) as DetailChartOptions) : null), [key])
  if (!hydrated || !link) return null
  const label = t`Deschide seria în pagina de grafice`
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="sm" asChild className={DETAIL_ACTION_CLASS}>
          <Link {...link} aria-label={label} data-testid="ins-detail-chart-link">
            <LineChart aria-hidden="true" />
            <span className={DETAIL_ACTION_LABEL_CLASS}>
              <Trans>Grafic</Trans>
            </span>
          </Link>
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
