import { createFileRoute } from '@tanstack/react-router'
import { getSiteUrl } from '@/config/env'
import { buildLearningHead } from '@/features/learning/seo/learning-head'

/** The learning hub, under its own address in each language (GSC-001 A2). */
export const Route = createFileRoute('/$lang/learning/')({
  head: ({ match, params }) => buildLearningHead({ facts: { kind: 'hub', lang: params.lang }, siteUrl: match.context.siteUrl ?? getSiteUrl() }),
})
