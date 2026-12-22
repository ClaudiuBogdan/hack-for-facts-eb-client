import { createFileRoute } from '@tanstack/react-router'
import { proposalSearch } from '@/features/national-budget/proposal-search'
import proposalStyles from '@/features/national-budget/proposal/proposal.css?url'
import { msg } from '@lingui/core/macro'
import { translatorFor } from '@/lib/i18n'
import { createNoStoreHeaders } from '@/lib/http-cache'

export const Route = createFileRoute('/national-budget/2027/proiect')({
  ssr: true,
  validateSearch: proposalSearch,
  headers: () => ({ ...createNoStoreHeaders(), 'Cache-Control': 'private, no-store', 'CDN-Cache-Control': 'no-store' }),
  head: ({ match }) => ({
    // Link the stylesheet only on this route, before native fragment scrolling.
    // Leaving it to hydration shifts the document under a reader following #tabel.
    links: [{ rel: 'stylesheet', href: proposalStyles }],
    meta: [
      {
        title: translatorFor(match.context.locale, match.pathname)._(
          msg`Bugetul de stat pe 2027 · Proiectul depus la Parlament — Transparenta.eu`,
        ),
      },
      { name: 'robots', content: 'noindex, follow' },
    ],
  }),
})
