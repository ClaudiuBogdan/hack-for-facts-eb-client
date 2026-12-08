import { createFileRoute } from '@tanstack/react-router'
import { getSiteUrl } from '@/config/env'
import { buildClassificationCodeHead } from '@/lib/classification-page-head'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import { readRequestOrigin } from '@/lib/ssr/page-response'

/**
 * One functional classification code. The server reads its name from the static lists and the head names it, under its
 * own address (GSC-001 A1: every code had been served the same generic shell). A client navigation reads nothing here.
 */
export const Route = createFileRoute('/classifications/functional/$code')({
  loader: async ({ params, context }) => {
    if (!shouldBlockLoaderForSsr()) return { facts: undefined }
    const [{ classificationPageFacts }, siteUrl] = await Promise.all([
      import('@/lib/classification-page-facts'),
      Promise.resolve()
        .then(() => readRequestOrigin())
        .catch(() => undefined),
    ])
    return { facts: classificationPageFacts('functional', params.code, context.locale), siteUrl }
  },
  head: ({ loaderData, match }) =>
    buildClassificationCodeHead({ facts: loaderData?.facts, siteUrl: loaderData?.siteUrl ?? getSiteUrl(), locale: match.context.locale }),
  staticData: {
    title: 'Functional Classification',
  },
})
