import { createLazyFileRoute, useNavigate, useRouter, useRouterState } from '@tanstack/react-router'
import { NgoOrganizationPage } from '@/features/ngos/organization/components/ngo-organization-page'
import { NgoProfileNotFound, NgoProfilePending, NgoProfileUnavailable } from '@/features/ngos/organization/components/profile-fallbacks'
import { useReadUnreadRecord } from '@/lib/ssr/use-unread-record'

export const Route = createLazyFileRoute('/ngos/$cui')({
  component: NgoProfileRoutePage,
  notFoundComponent: NgoProfileNotFound,
  errorComponent: NgoProfileUnavailable,
})

function NgoProfileRoutePage() {
  const loaded = Route.useLoaderData()
  useReadUnreadRecord('recordUnread' in loaded ? loaded : undefined)
  const search = Route.useSearch()
  const navigate = useNavigate({ from: '/ngos/$cui' })
  const router = useRouter()
  const retrying = useRouterState({ select: (state) => state.isLoading })
  if ('recordUnread' in loaded) return <NgoProfilePending />
  const { organization, statementsRead } = loaded
  return (
    <NgoOrganizationPage
      organization={organization}
      statementsRead={statementsRead}
      year={search.an}
      // The year a reader chose, kept in the address; the view is the same band, so the scroll stays.
      onYear={(year) => void navigate({ search: (previous) => ({ ...previous, an: year }), replace: true, resetScroll: false })}
      onRetry={() => void router.invalidate()}
      retrying={retrying}
    />
  )
}
