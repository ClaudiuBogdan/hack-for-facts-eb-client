import { createFileRoute } from '@tanstack/react-router'
import { parseInitiativesSearch, type InitiativesSearch } from '@/features/parliament/lib/record-page-search'

export const Route = createFileRoute('/parlament/membri/$memberId/initiative')({
  validateSearch: (search: Record<string, unknown>): InitiativesSearch => parseInitiativesSearch(search),
})
