import { createLazyFileRoute } from '@tanstack/react-router'
import { ParliamentStenogramReaderPage } from '@/features/parliament/components/parliament-stenogram-reader-page'
import { StenogramNotFoundPage } from '@/features/parliament/components/stenogram-not-found-page'

export const Route = createLazyFileRoute(
  '/parlament/stenograme/sedinte/$sessionKey',
)({
  component: RouteComponent,
  // The server's 404 for a sitting the API does not know.
  notFoundComponent: StenogramNotFoundPage,
})

function RouteComponent() {
  const { sessionKey } = Route.useParams()
  const search = Route.useSearch()
  return (
    <ParliamentStenogramReaderPage sessionKey={sessionKey} search={search} />
  )
}
