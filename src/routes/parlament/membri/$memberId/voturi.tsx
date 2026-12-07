import { createFileRoute } from '@tanstack/react-router'
import { MemberVotesSearchSchema } from '@/schemas/parliament-search'

export const Route = createFileRoute('/parlament/membri/$memberId/voturi')({
  validateSearch: MemberVotesSearchSchema,
})
