import { Suspense, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { reloadForFreshCode } from '@/lib/chunk-recovery'
import { ErrorBoundary } from './ErrorBoundary'

/** The code did not arrive: said in its place. The retry loads the page anew: a browser keeps a failed import. */
function NotLoaded() {
  return (
    <p role="alert" className="text-sm text-muted-foreground">
      {t`Această parte nu s-a încărcat.`}{' '}
      <button type="button" onClick={reloadForFreshCode} className="font-medium text-foreground underline underline-offset-4">
        {t`Încearcă din nou`}
      </button>
    </p>
  )
}

/**
 * A part of the page whose code loads when it is first shown: its place until then, or a retry. Load it with
 * `lazy(() => quietImport(…))`, so a failure is said here and does not reload the page.
 */
export function LatePart({ pending = null, children }: { readonly pending?: ReactNode; readonly children: ReactNode }) {
  return (
    <ErrorBoundary fallback={NotLoaded}>
      <Suspense fallback={pending}>{children}</Suspense>
    </ErrorBoundary>
  )
}
