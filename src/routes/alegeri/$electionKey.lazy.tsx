import { createLazyFileRoute, useNavigate } from '@tanstack/react-router'
import { useHoldLaterPage } from '@/components/auth/use-paging-gate'
import { ElectionEditionPage } from '@/features/elections/catalog/election-edition-page'
import { electionsCatalogKeys, seedKeyOf } from '@/features/elections/lib/elections-catalog-keys'
import type { ElectionContestsSearch } from '@/schemas/elections-search'

export const Route = createLazyFileRoute('/alegeri/$electionKey')({
  component: ElectionEditionRoutePage,
})

function ElectionEditionRoutePage() {
  const { electionKey } = Route.useParams()
  const search = Route.useSearch()
  const data = Route.useLoaderData()
  const navigate = useNavigate({ from: '/alegeri/$electionKey' })
  // The server's reads seed the page only for the event and the address they were read for.
  const sameEvent = data.electionKey === electionKey
  const contests = data.contests
  // The server reads the contests' first page whatever `pagina` says (an anonymous read): it seeds the list while the list
  // reads that page too, and never a later page's key once the visitor is known to be signed in.
  const holdPage = useHoldLaterPage((search.pagina ?? 1) > 1)
  const listSearch = holdPage ? { ...search, pagina: undefined } : search
  const readUnder = (asked: ElectionContestsSearch) => contests !== undefined && contests.seedKey === seedKeyOf(electionsCatalogKeys.contests(contests.occurrenceKey, asked))
  const firstContests = contests && { occurrenceKey: contests.occurrenceKey, page: contests.page }

  return (
    <ElectionEditionPage
      // Another event is another page: nothing carries over from this one.
      key={electionKey}
      electionKey={electionKey}
      search={search}
      onSearchChange={(next) => void navigate({ search: next, resetScroll: false })}
      {...(sameEvent && data.seed ? { seed: data.seed } : {})}
      {...(sameEvent && data.event ? { initialEvent: data.event } : {})}
      {...(sameEvent && firstContests && readUnder(listSearch) ? { initialContests: firstContests } : {})}
      // A referendum's questions and the contests an election opens on are read without the address's filters.
      {...(sameEvent && firstContests && readUnder({}) ? { openingContests: firstContests } : {})}
    />
  )
}
