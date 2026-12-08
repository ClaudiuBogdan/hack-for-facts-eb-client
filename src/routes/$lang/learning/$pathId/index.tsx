import { createFileRoute } from '@tanstack/react-router'
import { getSiteUrl } from '@/config/env'
import { buildLearningHead } from '@/features/learning/seo/learning-head'
import { readRequestOrigin } from '@/lib/ssr/page-response'

/** A learning path's page: it names itself under its own address (GSC-001 A2); an unknown path is not indexed. */
export const Route = createFileRoute('/$lang/learning/$pathId/')({
  loader: async ({ params }) => {
    const [{ learningPageFacts }, siteUrl] = await Promise.all([import('@/features/learning/seo/learning-page-facts'), Promise.resolve().then(() => readRequestOrigin()).catch(() => undefined)])
    return { facts: learningPageFacts({ lang: params.lang, pathId: params.pathId }), siteUrl }
  },
  head: ({ loaderData }) => buildLearningHead({ facts: loaderData?.facts, siteUrl: loaderData?.siteUrl ?? getSiteUrl() }),
})
