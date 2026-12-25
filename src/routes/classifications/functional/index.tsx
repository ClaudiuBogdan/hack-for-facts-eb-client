import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { getSiteUrl } from '@/config/env'
import { buildClassificationIndexHead } from '@/lib/classification-page-head'
import { servedClassificationChaptersKey } from '@/lib/classification-served'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'

const classificationSearchSchema = z.object({
  q: z.string().optional().catch(undefined),
  view: z.enum(['grid', 'tree']).optional().catch('grid'),
})

export const Route = createFileRoute('/classifications/functional/')({
  validateSearch: classificationSearchSchema,
  // Indexed under its own address; a search of it or the tree view is crawled, not indexed (GSC-001 A1).
  loader: async ({ context, location }) => {
    // The chapters, for the server's HTML. A search and the tree are drawn in the browser, from the whole lists.
    const { q, view }: { readonly q?: unknown; readonly view?: unknown } = location.search
    if (shouldBlockLoaderForSsr() && !q && view !== 'tree') {
      const { readClassificationChapters } = await import('@/lib/classification-page-server')
      context.queryClient.setQueryData(servedClassificationChaptersKey('functional'), await readClassificationChapters('functional', context.locale))
    }
  },
  head: ({ match }) =>
    buildClassificationIndexHead({ kind: 'functional', siteUrl: match.context.siteUrl ?? getSiteUrl(), locale: match.context.locale, search: match.search }),
  staticData: {
    title: 'Functional Classifications',
  },
})
