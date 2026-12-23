import { createLazyFileRoute } from '@tanstack/react-router'
import { NewGroupPage } from '@/features/entity-groups/components/new-group-page'

export const Route = createLazyFileRoute('/entities/group/')({
  component: NewGroupPage,
})
