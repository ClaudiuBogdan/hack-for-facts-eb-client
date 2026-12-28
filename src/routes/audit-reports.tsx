import { msg } from '@lingui/core/macro'
import { createFileRoute } from '@tanstack/react-router'
import { auditSearchSchema } from '@/features/court-audits/search'
import { createNoStoreHeaders } from '@/lib/http-cache'
import { translatorFor } from '@/lib/i18n'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'

export const Route = createFileRoute('/audit-reports')({
  ssr: true,
  validateSearch: auditSearchSchema,
  loaderDeps: ({ search: { type, county, year, followUp } }) => ({ type, county, year, followUp }),
  loader: async ({ context, deps }) => {
    if (!import.meta.env.SSR || !shouldBlockLoaderForSsr()) return { failed: false }
    // Only the public first page goes into the document, even on a link to a later page.
    const { reportsQuery } = await import('@/features/court-audits/api/reports')
    const page = await context.queryClient.fetchQuery(reportsQuery(deps)).catch(() => null)
    return { failed: !page?.catalogueReadOn }
  },
  headers: () => createNoStoreHeaders(),
  head: ({ match }) => {
    const translator = translatorFor(match.context.locale, match.pathname)
    return {
      meta: [
        { title: `${translator._(msg`Rapoarte de audit ale Curții de Conturi`)} — Transparenta.eu` },
        { name: 'description', content: translator._(msg`Caută rapoarte de audit și verificări ale măsurilor după tipul auditului, an și județ.`) },
        { name: 'robots', content: 'noindex,follow' },
      ],
    }
  },
})
