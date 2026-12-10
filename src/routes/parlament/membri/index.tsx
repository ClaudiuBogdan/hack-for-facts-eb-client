import { createFileRoute, redirect } from '@tanstack/react-router'
import { parliamentMembersTarget } from '@/features/parliament/lib/parliament-list-address'

/**
 * `/parlament/membri` is the members list's old address: it answers 301, in one hop, to `/parlament/grupuri` with
 * the list's filters (`find` included) and the language. No search schema here: the router would answer a first
 * redirect for a value it drops (`parliament-list-address.ts`).
 */
export const Route = createFileRoute('/parlament/membri/')({
  beforeLoad: ({ search }) => {
    const target = parliamentMembersTarget(search as Record<string, unknown>)
    throw redirect({ to: target.to, search: target.search as never, replace: true, statusCode: 301 })
  },
})
