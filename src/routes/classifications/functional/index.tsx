import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { getSiteUrl } from '@/config/env'
import { buildClassificationIndexHead } from '@/lib/classification-page-head'
import { readRequestOrigin } from '@/lib/ssr/page-response'

const classificationSearchSchema = z.object({
  q: z.string().optional().catch(undefined),
  view: z.enum(['grid', 'tree']).optional().catch('grid'),
})

export const Route = createFileRoute('/classifications/functional/')({
  validateSearch: classificationSearchSchema,
  // Indexed under its own address; a search of it or the tree view is crawled, not indexed (GSC-001 A1).
  loader: async () => ({ siteUrl: await Promise.resolve().then(() => readRequestOrigin()).catch(() => undefined) }),
  head: ({ loaderData, match }) =>
    buildClassificationIndexHead({ kind: 'functional', siteUrl: loaderData?.siteUrl ?? getSiteUrl(), locale: match.context.locale, search: match.search }),
  staticData: {
    title: 'Functional Classifications',
  },
})
