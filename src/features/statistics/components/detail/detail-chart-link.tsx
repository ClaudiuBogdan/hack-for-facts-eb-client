import { useMemo, useSyncExternalStore } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { LineChart } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { buildInsComparisonChartLink } from '@/lib/chart-links'
import type { DetailChartOptions } from '../../lib/detail-chart-link'

const subscribeNever = () => () => {}

/**
 * An icon link that opens the series on the chart page, to edit, combine or share it.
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
    <Button variant="outline" size="icon" asChild className="size-8">
      <Link {...link} aria-label={label} title={label} data-testid="ins-detail-chart-link">
        <LineChart className="size-3.5" aria-hidden="true" />
      </Link>
    </Button>
  )
}
