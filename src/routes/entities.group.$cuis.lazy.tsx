import { t } from '@lingui/core/macro'
import { createLazyFileRoute } from '@tanstack/react-router'
import { EntityFinancialSummarySkeleton } from '@/components/entities/EntityFinancialSummarySkeleton'
import { Skeleton } from '@/components/ui/skeleton'
import { ChallengesContentFrame } from '@/features/challenges/components/layout/challenges-content-frame'
import { GroupPage } from '@/features/entity-groups/components/group-page'

export const Route = createLazyFileRoute('/entities/group/$cuis')({
  component: GroupRoutePage,
  pendingComponent: GroupPagePending,
})

function GroupRoutePage() {
  const { cuis, tooMany } = Route.useLoaderData()
  return <GroupPage cuis={cuis} tooMany={tooMany} />
}

/** While the loader runs on the client: the header and the key figures' skeletons, in the page's column. */
function GroupPagePending() {
  return (
    <ChallengesContentFrame>
      <div className="space-y-6" role="status" aria-busy="true" aria-label={t`Se încarcă…`}>
        <span className="sr-only">{t`Se încarcă…`}</span>
        <div className="space-y-2">
          <Skeleton className="h-11 w-2/3" />
          <Skeleton className="h-5 w-48" />
        </div>
        <EntityFinancialSummarySkeleton />
      </div>
    </ChallengesContentFrame>
  )
}
