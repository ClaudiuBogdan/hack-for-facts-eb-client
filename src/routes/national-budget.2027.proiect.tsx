import { getSiteUrl } from '@/config/env'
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
  head: ({ match }) => {
    const tr = translatorFor(match.context.locale, match.pathname)
    const title = tr._(msg`Bugetul României pe 2027 – Proiect de lege | Transparenta.eu`)
    const description = tr._(msg`Explorează cheltuielile propuse pentru 2027 în bugetul de stat, pe instituții și domenii. Compară cu 2026 și consultă anexele proiectului de lege.`)
    const imageAlt = tr._(msg`Bugetul de stat propus pentru 2027, aproximativ 508 miliarde de lei, ilustrat prin fire colorate.`)
    const site = getSiteUrl()
    const canonical = `${site}/national-budget/2027/proiect`
    const image = `${site}/assets/images/buget-2027-proiect-v1.png`
    const filtered = Object.values(proposalSearch(match.search)).some(value => value !== undefined)
    return {
      links: [{ rel: 'stylesheet', href: proposalStyles }, { rel: 'canonical', href: canonical }],
      meta: [
        { title },
        { name: 'description', content: description },
        ...(filtered || site !== 'https://transparenta.eu' ? [{ name: 'robots', content: 'noindex, follow' }] : []),
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:url', content: canonical },
        { property: 'og:image', content: image },
        { property: 'og:image:width', content: '1200' },
        { property: 'og:image:height', content: '630' },
        { property: 'og:image:alt', content: imageAlt },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: title },
        { name: 'twitter:description', content: description },
        { name: 'twitter:image', content: image },
        { name: 'twitter:image:alt', content: imageAlt },
      ],
    }
  },
})
