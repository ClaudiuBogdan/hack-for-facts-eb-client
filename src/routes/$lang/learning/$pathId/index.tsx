import { createFileRoute, notFound } from '@tanstack/react-router'
import { getSiteUrl } from '@/config/env'
import { PathNotFound } from '@/features/learning/components/path-not-found'
import { buildLearningHead } from '@/features/learning/seo/learning-head'

/** A learning path's page: it names itself under its own address (GSC-001 A2); an unknown path is a 404. */
export const Route = createFileRoute('/$lang/learning/$pathId/')({
  notFoundComponent: PathNotFound,
  loader: async ({ params }) => {
    const { learningPageFacts } = await import('@/features/learning/seo/learning-page-facts')
    const facts = learningPageFacts({ lang: params.lang, pathId: params.pathId })
    if (!facts) throw notFound()
    return { facts }
  },
  head: ({ loaderData, match }) => buildLearningHead({ facts: loaderData?.facts, siteUrl: match.context.siteUrl ?? getSiteUrl() }),
})
