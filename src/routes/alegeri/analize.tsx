import { createFileRoute } from '@tanstack/react-router'
import type { I18n } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import { hartaHeading } from '@/features/elections/analytics/lib/map-ballots'
import { REFERENDUM_QUESTIONS } from '@/features/elections/analytics/lib/referendum-questions'
import type { LocalMandates } from '@/features/elections/analytics/lib/mandates'
import { formatIsoDate } from '@/features/elections/catalog/elections-catalog-text'
import { electionsNoStoreHeaders, electionsPageHead } from '@/features/elections/lib/elections-head'
import { translatorFor } from '@/lib/i18n'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import { DEFAULT_MAYORALTY_PAIR, ELECTIONS_ANALYTICS_DEFAULT_VIEW, parseElectionsAnalyticsSearch, type ElectionsAnalyticsSearch } from '@/schemas/elections-search'

export interface ElectionsAnalyticsLoaderData {
  /** The local mandates, on a server render whose read succeeded; the page's own query reads them otherwise. */
  readonly mandates?: LocalMandates
}

function analyticsHeadCopy(selected: ElectionsAnalyticsSearch, translator: I18n) {
  switch (selected.tip) {
    case 'partide':
      return {
        title: translator._(msg`Partide și voturi, 1992–2024 — Transparenta.eu`),
        description: translator._(msg`Voturile și mandatele partidelor la alegerile parlamentare, europene și locale, cu evoluția ponderilor de la o alegere la alta.`),
      }
    case 'prezenta':
      return {
        title: translator._(msg`Prezență la vot, 1990–2025 — Transparenta.eu`),
        description: translator._(msg`Prezența la vot în țară și în străinătate, pe scrutine, județe și localități, la alegerile din 1990–2025.`),
      }
    case 'harta': {
      const heading = hartaHeading(selected)
      const ballot = translator._(heading.message)
      const title = translator._(msg`Hartă · ${ballot} — Transparenta.eu`)
      if (selected.dupa === 'schimbare') return { title, description: translator._(msg`Schimbarea ponderii voturilor, în puncte procentuale, județ cu județ.`) }
      if (selected.dupa === 'prezenta' && heading.comparison) return { title, description: translator._(msg`Din ratele date de API pe județe, pe aceeași bază în ambele tururi.`) }
      const [from, to] = (selected.pereche ?? DEFAULT_MAYORALTY_PAIR).split('-')
      return {
        title,
        description: !heading.comparison
          ? translator._(msg`Hărți și tabele electorale pentru ${ballot}, pe județe și localități.`)
          : selected.dupa === 'primarii'
            ? translator._(msg`Primăriile păstrate și cele schimbate între ${from} și ${to}, pe județe și localități.`)
            : translator._(msg`Câte primării au trecut de la o linie politică la alta între ${from} și ${to}.`),
      }
    }
    case 'referendum': {
      if (selected.referendum) {
        const selectedQuestion = REFERENDUM_QUESTIONS[selected.referendum]
        const day = formatIsoDate(translator.locale, selectedQuestion.day)
        const number = selectedQuestion.question.slice(1)
        return {
          title: translator._(msg`Referendum · ${day} · întrebarea ${number} — Transparenta.eu`),
          description: translator._(msg`Rezultatele și prezența pe județe pentru întrebarea ${number} a referendumului din ${day}, cu validitatea publicată.`),
        }
      }
      return {
        title: translator._(msg`Referendumurile naționale, 1991–2019 — Transparenta.eu`),
        description: translator._(msg`Întrebările referendumurilor naționale din 1991–2019, răspunsurile, validitatea publicată și prezența, pe județe, din rezultatele oficiale.`),
      }
    }
    case 'curse': {
      const an = selected.an ?? 2024
      const year = an === '2004a' ? translator._(msg`2004, turul 1`) : an === '2004b' ? translator._(msg`2004, turul 2`) : String(an)
      return {
        title: translator._(msg`Cursele pentru primărie, alegerile locale ${year} — Transparenta.eu`),
        description: translator._(msg`Cât de strânse au fost cursele pentru primărie la alegerile locale ${year}, județ cu județ, din rezultatele oficiale.`),
      }
    }
    default:
      return {
        title: translator._(msg`Mandate la alegerile locale 2024 — Transparenta.eu`),
        description: translator._(msg`Cine a obținut primăriile și mandatele de consilier la alegerile locale din 2024, pe partide și pe județe, din rezultatele oficiale.`),
      }
  }
}

/**
 * `/alegeri/analize`: the elections' analysis page, one question per view in
 * the address (`tip`, `dupa`, `judet`; Hartă adds `alegere` and `partid`). The local mandates are read on the
 * server under the elections pages' deadline and reach the page already
 * folded into party lines; in the browser the loader starts the read and
 * returns at once. Only the Mandate view draws them (about 780 KB read, S7),
 * so another view reads nothing here; the loader runs again only when the
 * view moves to or from Mandate, never on a county or a section.
 */
export const Route = createFileRoute('/alegeri/analize')({
  ssr: true,
  validateSearch: parseElectionsAnalyticsSearch,
  loaderDeps: ({ search }) => ({ mandates: (search.tip ?? ELECTIONS_ANALYTICS_DEFAULT_VIEW) === 'mandate' }),
  loader: async ({ context, deps, abortController }): Promise<ElectionsAnalyticsLoaderData> => {
    if (!deps.mandates) return {}
    if (!shouldBlockLoaderForSsr()) {
      const hooks = await import('@/features/elections/analytics/hooks/use-elections-analytics')
      void context.queryClient.prefetchQuery(hooks.localMandatesQueryOptions()).catch(() => undefined)
      return {}
    }
    const { readLocalMandatesForSsr } = await import('@/features/elections/analytics/api/elections-analytics-ssr')
    const mandates = await readLocalMandatesForSsr(abortController.signal)
    return mandates ? { mandates } : {}
  },
  headers: electionsNoStoreHeaders,
  // In the request's own language. The bare page is indexed; a reader's own question is answered, not indexed.
  head: ({ match }) => {
    const translator = translatorFor(match.context.locale, match.pathname)
    const search = match.search as Record<string, unknown>
    // Only the page's own keys make a question; the language (`lang`) is the site's, and leaves the page bare.
    const bare = ['tip', 'dupa', 'judet', 'alegere', 'partid', 'candidat', 'referendum', 'an'].every((key) => search[key] === undefined)
    return electionsPageHead({
      ...analyticsHeadCopy(match.search, translator),
      siteUrl: match.context.siteUrl,
      path: '/alegeri/analize',
      locale: match.context.locale,
      indexed: bare,
    })
  },
})
