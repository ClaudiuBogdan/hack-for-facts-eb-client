import { useCallback } from 'react'
import { createLazyFileRoute } from '@tanstack/react-router'
import { MemberInitiativeTab } from '@/features/parliament/components/member-initiative-tab'
import { MemberProfileTabPage } from '@/features/parliament/components/member-profile-tab-page'
import { useRecordSearchUpdate } from '@/features/parliament/hooks/use-list-search-update'

export const Route = createLazyFileRoute('/parlament/membri/$memberId/initiative')({
  component: ParliamentMemberInitiativeRoutePage,
})

function ParliamentMemberInitiativeRoutePage() {
  const params = Route.useParams()
  const { page } = Route.useSearch()
  const update = useRecordSearchUpdate('/parlament/membri/$memberId/initiative', params)
  const onPage = useCallback((next: number) => update({ page: next > 1 ? next : undefined }), [update])

  return (
    <MemberProfileTabPage
      memberId={params.memberId}
      render={(member) => <MemberInitiativeTab member={member} page={page} onPage={onPage} />}
    />
  )
}
