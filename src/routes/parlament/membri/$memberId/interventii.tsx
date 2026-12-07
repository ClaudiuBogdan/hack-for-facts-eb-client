import { createFileRoute } from '@tanstack/react-router'
import { MemberSpeechesSearchSchema } from '@/schemas/parliament-search'

export const Route = createFileRoute('/parlament/membri/$memberId/interventii')({
  validateSearch: MemberSpeechesSearchSchema,
})
