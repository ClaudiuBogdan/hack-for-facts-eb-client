import { createFileRoute } from '@tanstack/react-router'

async function serve({ request, params }: { request: Request; params: { chamber: string; voteId: string } }) {
  const { handleVoteShareImageRequest } = await import('@/server/share-images/parliament-route')
  return handleVoteShareImageRequest(request, params.chamber, params.voteId)
}

export const Route = createFileRoute('/parlament/voturi/$chamber/$voteId_/share-image.png')({
  server: { handlers: { GET: serve, HEAD: serve } },
})
