import { createFileRoute } from '@tanstack/react-router'
import { getSiteUrl } from '@/config/env'
import { buildLearningHead } from '@/features/learning/seo/learning-head'

/** A learning path's page: it names itself under its own address (GSC-001 A2); an unknown path is not indexed. */
export const Route = createFileRoute('/$lang/learning/$pathId/')({
  loader: async ({ params }) => {
    const { learningPageFacts } = await import('@/features/learning/seo/learning-page-facts')
    return { facts: learningPageFacts({ lang: params.lang, pathId: params.pathId }) }
  },
  head: ({ loaderData, match }) => buildLearningHead({ facts: loaderData?.facts, siteUrl: match.context.siteUrl ?? getSiteUrl() }),
})
