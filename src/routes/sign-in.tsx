import { createFileRoute } from '@tanstack/react-router'
import { NOINDEX_FOLLOW_HEAD } from '@/lib/page-head'
import { SignInPage } from '@/features/auth/components/AuthRoutePages'

export const Route = createFileRoute('/sign-in')({
  // A visitor's own page: a search engine has nothing to keep of it (GSC-001).
  head: () => NOINDEX_FOLLOW_HEAD,
  component: SignInPage,
})
