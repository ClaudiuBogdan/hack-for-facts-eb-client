import { createLazyFileRoute } from '@tanstack/react-router'
import { ParliamentSpeechDetailPage } from '@/features/parliament/components/parliament-speech-detail-page'
import { StenogramNotFoundPage } from '@/features/parliament/components/stenogram-not-found-page'

export const Route = createLazyFileRoute('/parlament/stenograme/$speechKey')({
  component: RouteComponent,
  // The server's 404 for a key nothing holds.
  notFoundComponent: StenogramNotFoundPage,
})

function RouteComponent() {
  const { speechKey } = Route.useParams()
  return <ParliamentSpeechDetailPage speechKey={speechKey} />
}
