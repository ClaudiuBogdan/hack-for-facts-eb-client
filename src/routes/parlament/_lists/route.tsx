import { createFileRoute, Outlet } from '@tanstack/react-router'
import { ParliamentListsLayout, ParliamentListsLayoutPending } from '@/features/parliament/components/parliament-lists-layout'

/**
 * The six Parliament lists (`/parlament/voturi`, `stenograme`, `proiecte`, `grupuri`, `comisii`, `agenda`) share
 * this pathless layout: the section bar, pinned, over the list. It wraps the six list routes only, never a record page
 * (a vote, a bill, a member, a group, a committee, an agenda day, a sitting), so it has no search, loader or head of
 * its own; each list keeps its filters, head and headers in its own route.
 */
export const Route = createFileRoute('/parlament/_lists')({
  component: ParliamentListsRoute,
  pendingComponent: ParliamentListsLayoutPending,
})

function ParliamentListsRoute() {
  return (
    <ParliamentListsLayout>
      <Outlet />
    </ParliamentListsLayout>
  )
}
