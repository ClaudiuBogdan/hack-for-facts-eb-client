import { createLazyFileRoute } from '@tanstack/react-router'
import { MemberNotFoundPage, MemberProfileRouteLayout } from '@/features/parliament/components/member-profile-route-layout'

export const Route = createLazyFileRoute('/parlament/membri/$memberId')({
  component: ParliamentMemberRouteLayoutPage,
  // The server's 404 for a member the API does not have: the page's own not-found view.
  notFoundComponent: MemberNotFoundPage,
})

function ParliamentMemberRouteLayoutPage() {
  const { memberId } = Route.useParams()
  return <MemberProfileRouteLayout memberId={memberId} />
}
