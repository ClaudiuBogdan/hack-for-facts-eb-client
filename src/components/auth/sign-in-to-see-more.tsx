import { t } from '@lingui/core/macro'
import { LogIn } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AUTH_SIGN_IN_PATH, AuthSignInButton, buildAuthNavigationTarget, useOptionalAuth } from '@/lib/auth'
import { authStore } from '@/lib/auth/auth-store'
import { cn } from '@/lib/utils'

type SignInToSeeMoreProps = {
  /** `renew` when the API refused a visitor the browser still believes signed in. */
  readonly state?: 'sign-in' | 'renew'
  /**
   * Where the reader lands after signing in: by default the page as it is
   * now (its address keeps a later page asked for); a list may pass the
   * address of the page it would have shown next.
   */
  readonly returnTo?: string
  readonly className?: string
}

function currentUrl(): string | undefined {
  return typeof window === 'undefined' ? undefined : window.location.href
}

/**
 * The one control that stands where a list's "next page", "more" or "export"
 * was, for a visitor who is not signed in (owner, 1 December 2026): the rows
 * already shown stay on screen above it.
 */
export function SignInToSeeMore({ state = 'sign-in', returnTo, className }: SignInToSeeMoreProps) {
  // Outside an `<AuthProvider>` (a test, an embed) the control shows, without a way to sign in.
  const hasProvider = useOptionalAuth() !== null
  const label = state === 'renew' ? t`Autentifică-te din nou pentru a vedea mai mult` : t`Autentifică-te pentru a vedea mai mult`
  const button = (
    <Button type="button" variant="outline" size="sm" className="gap-2">
      <LogIn className="h-4 w-4" aria-hidden />
      {label}
    </Button>
  )
  if (state === 'renew') {
    // A session the API no longer accepts: sign out of it, then sign in again and come back here.
    const renew = () => {
      const target = buildAuthNavigationTarget(AUTH_SIGN_IN_PATH, returnTo ?? currentUrl())
      const handle = authStore.getClerkHandle()
      if (handle) void handle.signOut({ redirectUrl: target })
      else window.location.assign(target)
    }
    return (
      <div className={cn('flex flex-wrap items-center gap-2', className)} data-testid="sign-in-to-see-more">
        <Button type="button" variant="outline" size="sm" className="gap-2" onClick={renew}>
          <LogIn className="h-4 w-4" aria-hidden />
          {label}
        </Button>
      </div>
    )
  }
  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)} data-testid="sign-in-to-see-more">
      {hasProvider ? <AuthSignInButton fallbackRedirectUrl={returnTo}>{button}</AuthSignInButton> : button}
    </div>
  )
}
