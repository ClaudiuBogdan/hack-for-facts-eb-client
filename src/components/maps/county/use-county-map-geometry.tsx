import { Trans } from '@lingui/react/macro'
import { useInView } from 'react-intersection-observer'
import { cn } from '@/lib/utils'
import { retryCountyShapes, useCountyShapes } from '@/features/statistics/hooks/use-county-shapes'

/** One screen ahead, using the same projected asset and cache across features. */
export function useCountyMapGeometry({ enabled = true, defer = true, placeholderClassName, errorClassName }: {
  readonly enabled?: boolean
  readonly defer?: boolean
  readonly placeholderClassName?: string
  readonly errorClassName?: string
} = {}) {
  const { ref, inView } = useInView({ triggerOnce: true, rootMargin: '100% 0px', skip: !enabled || !defer })
  const { data, isError, status, refetch } = useCountyShapes({ enabled: enabled && (!defer || inView) })
  const placeholder = <div ref={ref} className={cn('aspect-[640/454] w-full animate-pulse rounded-sm bg-muted/60', placeholderClassName)} aria-hidden="true" />
  const fallback = isError ? (
    <div role="alert" className={cn('space-y-3 text-sm text-muted-foreground', errorClassName)}>
      <p>
        <Trans>Conturul județelor nu s-a încărcat.</Trans>
      </p>
      <button
        type="button"
        onClick={() => retryCountyShapes(refetch)}
        className="inline-flex min-h-9 items-center rounded-sm border px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted"
      >
        <Trans>Încearcă din nou</Trans>
      </button>
    </div>
  ) : (
    placeholder
  )
  return { data, isError, status, refetch, placeholder, fallback, ref, near: !defer || inView }
}
