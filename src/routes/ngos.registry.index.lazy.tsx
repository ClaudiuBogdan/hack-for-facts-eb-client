import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { createLazyFileRoute } from '@tanstack/react-router'
import { NgoRegistryListPage } from '@/features/ngos/registry/components/registry-list-page'
import { holdsFinderKeys, unappliedText, useFinderAccess, withoutFinderKeys } from '@/features/ngos/registry/finder/finder-access'
import { siteKeys, withView } from '@/features/ngos/registry/registry-search'
import { changeOnto, EMPTY_QUERY, queryOf, searchOf, type RegistryQuery } from '@/features/ngos/registry/model'
import { NGO_REGISTRY_SUMMARY } from '@/features/ngos/hub/registry-summary'
import { quietImport } from '@/lib/chunk-recovery'

export const Route = createLazyFileRoute('/ngos/registry/')({
  component: RegistryRoutePage,
})

const questionIn = (search: Record<string, unknown>): RegistryQuery => queryOf(search, NGO_REGISTRY_SUMMARY.counties).query

function RegistryRoutePage() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  // What the server read, for the address it rendered: kept for the page's life, used only while the page shows that selection.
  const [seed] = useState(Route.useLoaderData().seed)
  const answer = useFinderAccess()
  // The finder's code loads once the API has said yes; until then the list stays as it is, and for good if the code does not load.
  const { data: finder, isError: unavailable } = useQuery({
    queryKey: ['ngo-finder-page'],
    queryFn: () => quietImport(() => import('@/features/ngos/registry/finder/finder-page')),
    enabled: answer === 'granted',
    staleTime: Infinity,
    retry: false,
  })
  const access = unavailable ? 'refused' : answer
  // Filters the list does not follow leave the address with the visitor's first change.
  const kept = (previous: Record<string, unknown>) => (access === 'refused' ? withoutFinderKeys(previous) : previous)
  if (access === 'granted' && finder) return <finder.NgoFinderPage search={search} />
  return (
    <NgoRegistryListPage
      search={search}
      seed={seed}
      notice={access === 'refused' && holdsFinderKeys(search) ? unappliedText() : null}
      // A change of question stays where the reader is: the page answers in place, it is not a new page.
      // The site's own keys (`lang`) stay: only the question changes.
      onSearch={(query) =>
        // „Șterge tot" is the empty question itself: it takes out what was typed just before it too.
        void navigate({
          search: (previous) => ({ ...siteKeys(kept(previous)), ...searchOf(query === EMPTY_QUERY ? query : changeOnto(questionIn(previous), questionIn(search), query)) }),
          resetScroll: false,
        })
      }
      // The answer's view rewrites the address in place: Back leaves the page, it does not step through its tabs and pages.
      onView={(view) =>
        void navigate({ search: (previous) => withView(kept(previous), view), replace: true, resetScroll: false })
      }
    />
  )
}
