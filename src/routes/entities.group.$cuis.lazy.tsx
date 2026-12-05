import { createLazyFileRoute } from '@tanstack/react-router'
import { GroupPage } from '@/features/entity-groups/components/group-page'

export const Route = createLazyFileRoute('/entities/group/$cuis')({
  component: GroupRoutePage,
})

function GroupRoutePage() {
  const { cuis, tooMany } = Route.useLoaderData()
  return <GroupPage cuis={cuis} tooMany={tooMany} />
}
