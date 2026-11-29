import { createFileRoute, notFound, redirect } from '@tanstack/react-router'
import { LEGACY_RECORD_PAGES_HIDDEN } from '@/features/procurement/lib/legacy-pages'

export const Route = createFileRoute('/achizitii/proceduri/$id')({
  beforeLoad: ({ params, search }) => {
    // PROC-001: the procedure page is hidden (`legacy-pages.ts`): its old address is a 404 too, not a redirect to one.
    if (LEGACY_RECORD_PAGES_HIDDEN) throw notFound()
    throw redirect({
      to: '/procurement/procedures/$id',
      params: { id: params.id },
      search,
      replace: true,
      statusCode: 301,
    })
  },
})
