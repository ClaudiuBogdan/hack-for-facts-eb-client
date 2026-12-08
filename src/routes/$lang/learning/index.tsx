import { createFileRoute } from '@tanstack/react-router'
import { getSiteUrl } from '@/config/env'
import { buildLearningHead } from '@/features/learning/seo/learning-head'
import { readRequestOrigin } from '@/lib/ssr/page-response'

/** The learning hub, under its own address in each language (GSC-001 A2). */
export const Route = createFileRoute('/$lang/learning/')({
  loader: async () => ({ siteUrl: await Promise.resolve().then(() => readRequestOrigin()).catch(() => undefined) }),
  head: ({ loaderData, params }) => buildLearningHead({ facts: { kind: 'hub', lang: params.lang }, siteUrl: loaderData?.siteUrl ?? getSiteUrl() }),
})
