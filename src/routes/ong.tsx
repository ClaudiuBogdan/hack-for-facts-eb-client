import { createFileRoute, redirect } from '@tanstack/react-router'

/**
 * `/ong`, the Romanian word readers type for the NGOs (owner, 3 December
 * 2026), is the NGOs' front door, `/ngos`: a permanent redirect that keeps the
 * address's query (the site's own keys among them).
 */
export const Route = createFileRoute('/ong')({
  beforeLoad: ({ search }) => {
    throw redirect({ to: '/ngos', search: search as never, replace: true, statusCode: 301 })
  },
})
