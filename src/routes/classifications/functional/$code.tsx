import { createFileRoute, notFound } from '@tanstack/react-router'
import { getSiteUrl } from '@/config/env'
import { buildClassificationCodeHead } from '@/lib/classification-page-head'
import { keepServedClassificationCode } from '@/lib/classification-served'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import { readRequestOrigin } from '@/lib/ssr/page-response'

/**
 * One functional classification code. The server reads its name from the static lists and the head names it, under its
 * own address (GSC-001 A1: every code had been served the same generic shell). A client navigation reads nothing here.
 */
export const Route = createFileRoute('/classifications/functional/$code')({
  loader: async ({ params, context }) => {
    if (!shouldBlockLoaderForSsr()) return { facts: undefined, unlisted: undefined }
    const [{ classificationPageFacts }, { readClassificationCodePage }, siteUrl] = await Promise.all([
      import('@/lib/classification-page-facts'),
      import('@/lib/classification-page-server'),
      Promise.resolve()
        .then(() => readRequestOrigin())
        .catch(() => undefined),
    ])
    const page = await readClassificationCodePage('functional', params.code, context.locale)
    if (page.status === 'missing') throw notFound()
    if (page.status === 'found') keepServedClassificationCode({ queryClient: context.queryClient, type: 'functional', locale: context.locale, page })
    const facts = classificationPageFacts('functional', params.code, context.locale)
    if (facts || page.status !== 'found') return { facts, siteUrl }
    return { facts, siteUrl, unlisted: { kind: 'functional' as const, code: page.hierarchy.node.code, name: page.hierarchy.node.name } }
  },
  head: ({ loaderData, match }) =>
    buildClassificationCodeHead({ facts: loaderData?.facts, unlisted: loaderData?.unlisted, siteUrl: loaderData?.siteUrl ?? getSiteUrl(), locale: match.context.locale }),
  staticData: {
    title: 'Functional Classification',
  },
})
