import { getSiteUrl } from '@/config/env'
import { createFileRoute } from '@tanstack/react-router'
import { proposalSearch } from '@/features/national-budget/proposal-search'
import proposalStyles from '@/features/national-budget/proposal/proposal.css?url'
import { msg } from '@lingui/core/macro'
import { translatorFor } from '@/lib/i18n'
import { buildRouteHead, localizedPageUrl } from '@/lib/page-head'
import { createNoStoreHeaders } from '@/lib/http-cache'

const PATH = '/national-budget/2027/proiect'

export const Route = createFileRoute('/national-budget/2027/proiect')({
  ssr: true,
  validateSearch: proposalSearch,
  headers: () => ({ ...createNoStoreHeaders(), 'Cache-Control': 'private, no-store', 'CDN-Cache-Control': 'no-store' }),
  head: ({ match }) => {
    const tr = translatorFor(match.context.locale, match.pathname)
    const title = tr._(msg`Bugetul României pe 2027 – Proiect de lege | Transparenta.eu`)
    const description = tr._(msg`Explorează cheltuielile propuse pentru 2027 în bugetul de stat, pe instituții și domenii. Compară cu 2026 și consultă anexele proiectului de lege.`)
    const imageAlt = tr._(msg`Bugetul de stat propus pentru 2027, aproximativ 507 miliarde de lei, ilustrat prin fire colorate.`)
    const site = match.context.siteUrl ?? getSiteUrl()
    const filtered = Object.values(proposalSearch(match.search)).some(value => value !== undefined)
    const { links, ...head } = buildRouteHead({
      siteUrl: site,
      path: PATH,
      locale: match.context.locale,
      title,
      description,
      indexable: !filtered && site === 'https://transparenta.eu',
      image: { url: `${site}/assets/images/buget-2027-proiect-v2.png`, alt: imageAlt, width: 1200, height: 630 },
    })
    // A filtered view is kept out of search and still names the whole proposal.
    const named = links.length > 0 ? links : [{ rel: 'canonical', href: localizedPageUrl({ siteUrl: site, path: PATH, locale: match.context.locale }) }]
    return { ...head, links: [{ rel: 'stylesheet', href: proposalStyles }, ...named] }
  },
})
