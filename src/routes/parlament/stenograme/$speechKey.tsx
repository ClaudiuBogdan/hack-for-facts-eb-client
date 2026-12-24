import { createFileRoute } from '@tanstack/react-router'
import { parliamentRecordHeaders, parliamentRecordRouteHead } from '@/features/parliament/seo/parliament-head'

/**
 * `/parlament/stenograme/$speechKey` — the permanent resolver of a shared contribution link, never a page of its own
 * (gsc-duplicates-20261207). On the server a key placed in a sitting answers with a 301 to that sitting, the
 * contribution highlighted, the language kept; in the browser the page forwards the same way. A key no sitting holds
 * shows the standalone turn, unindexed; one nothing holds is a 404; a failed read a 503 shell no cache keeps.
 */
export const Route = createFileRoute('/parlament/stenograme/$speechKey')({
  loaderDeps: ({ search }) => ({ lang: (search as { readonly lang?: unknown }).lang === 'en' ? ('en' as const) : undefined }),
  loader: async ({ context, params, deps }) => {
    const { loadSpeechPage } = await import('@/features/parliament/seo/parliament-record-loader')
    return loadSpeechPage(context.queryClient, params.speechKey, deps.lang)
  },
  headers: ({ loaderData }) => parliamentRecordHeaders(loaderData),
  head: ({ loaderData, match }) => parliamentRecordRouteHead({ load: loaderData, siteUrl: match.context.siteUrl, locale: match.context.locale }),
})
