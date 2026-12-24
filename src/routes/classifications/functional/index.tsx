import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { getSiteUrl } from '@/config/env'
import { buildClassificationIndexHead } from '@/lib/classification-page-head'

const classificationSearchSchema = z.object({
  q: z.string().optional().catch(undefined),
  view: z.enum(['grid', 'tree']).optional().catch('grid'),
})

export const Route = createFileRoute('/classifications/functional/')({
  validateSearch: classificationSearchSchema,
  // Indexed under its own address; a search of it or the tree view is crawled, not indexed (GSC-001 A1).
  head: ({ match }) =>
    buildClassificationIndexHead({ kind: 'functional', siteUrl: match.context.siteUrl ?? getSiteUrl(), locale: match.context.locale, search: match.search }),
  staticData: {
    title: 'Functional Classifications',
  },
})
