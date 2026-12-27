import { createFileRoute, notFound } from '@tanstack/react-router'
import { getSiteUrl } from '@/config/env'
import { buildClassificationCodeHead } from '@/lib/classification-page-head'
import { keepServedClassificationCode } from '@/lib/classification-served'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import { markRecordUnread } from '@/lib/ssr/page-response'

/**
 * One functional classification code. The server reads its name from the static lists and the head names it, under its
 * own address (GSC-001 A1: every code had been served the same generic shell). A code those lists do not hold is the
 * API's to know: a page when it has it, a 404 when it does not, and while its list cannot be read a 503 whose page asks
 * again in the browser (`markRecordUnread`). A client navigation reads nothing here.
 */
export const Route = createFileRoute('/classifications/functional/$code')({
  loader: async ({ params, context }) => {
    if (!shouldBlockLoaderForSsr()) return { facts: undefined, unlisted: undefined }
    const [{ classificationPageFacts }, { readClassificationCodePage }] = await Promise.all([import('@/lib/classification-page-facts'), import('@/lib/classification-page-server')])
    const page = await readClassificationCodePage('functional', params.code, context.locale)
    if (page.status === 'missing') throw notFound()
    if (page.status === 'unknown') return { facts: undefined, unlisted: undefined, ...(await markRecordUnread()) }
    keepServedClassificationCode({ queryClient: context.queryClient, type: 'functional', hierarchy: page.hierarchy })
    const facts = classificationPageFacts('functional', params.code, context.locale)
    if (facts) return { facts, unlisted: undefined }
    return { facts, unlisted: { kind: 'functional' as const, code: page.hierarchy.node.code, name: page.hierarchy.node.name } }
  },
  head: ({ loaderData, match }) =>
    buildClassificationCodeHead({ facts: loaderData?.facts, unlisted: loaderData?.unlisted, siteUrl: match.context.siteUrl ?? getSiteUrl(), locale: match.context.locale }),
  staticData: {
    title: 'Functional Classification',
  },
})
