import { createLazyFileRoute } from '@tanstack/react-router'
import { ParliamentStenogramReaderPage } from '@/features/parliament/components/parliament-stenogram-reader-page'
import { StenogramSittingNotFoundPage } from '@/features/parliament/components/stenogram-sitting-not-found-page'

export const Route = createLazyFileRoute(
  '/parlament/stenograme/sedinte/$sessionKey',
)({
  component: RouteComponent,
  // The server's 404 for a sitting the API does not know (the loader's notFound), in the sitting page's own frame.
  notFoundComponent: StenogramSittingNotFoundPage,
})

function RouteComponent() {
  const { sessionKey } = Route.useParams()
  const search = Route.useSearch()
  return (
    <ParliamentStenogramReaderPage sessionKey={sessionKey} search={search} />
  )
}
