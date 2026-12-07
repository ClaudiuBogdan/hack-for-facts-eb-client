import { createLazyFileRoute, useNavigate } from '@tanstack/react-router'
import { useCookieSettingsReturnTarget } from '@/features/privacy/hooks/use-cookie-settings-return-target'
import { CookieSettingsPage } from '@/features/privacy/components/cookie-settings-page'

export const Route = createLazyFileRoute('/cookies')({
  component: CookiesRoute,
})

function CookiesRoute() {
  // The link's history state, or an old inbound `?redirect=`: a same-origin path, validated again where it is read.
  const returnTo = useCookieSettingsReturnTarget()
  const navigate = useNavigate()

  return (
    <CookieSettingsPage
      redirect={returnTo}
      onReturn={() => {
        if (returnTo) void navigate({ href: returnTo })
      }}
    />
  )
}
