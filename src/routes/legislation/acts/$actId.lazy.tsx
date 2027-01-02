import { useEffect, useRef, useState } from 'react'
import { skipToken, useQuery } from '@tanstack/react-query'
import { createLazyFileRoute, useLocation, useRouter } from '@tanstack/react-router'
import { LegalActPage } from '@/features/legal/components/legal-act-page'
import type { LegalActRouteLoaderData } from './$actId'

export const Route = createLazyFileRoute('/legislation/acts/$actId')({
  component: LegalActRoutePage,
})

/**
 * Whether the loader has begun to read this answer again and has brought no other yet. Back on a page the router still
 * holds, it does so behind the page, and a jump (`?nod=`) can cancel that read with the old answer left in place: what
 * the old one allowed then stays closed until a new one comes. The page stays mounted from one act to the next, so each
 * act's answer is judged by itself. (For 30 seconds the router takes an answer as it is.)
 */
function useAnswerInQuestion(actId: string, answer: unknown, reading: boolean): boolean {
  const [last, setLast] = useState<{ readonly actId: string; readonly reading: boolean; readonly questioned: unknown }>({ actId, reading: false, questioned: undefined })
  if (reading !== last.reading || actId !== last.actId) setLast({ actId, reading, questioned: reading ? answer : last.questioned })
  return answer === last.questioned
}

function LegalActRoutePage() {
  const { actId } = Route.useParams()
  const { doc, nod, de } = Route.useSearch()
  const loaderData = Route.useLoaderData() as
    | LegalActRouteLoaderData
    | undefined
  const router = useRouter()
  const late = loaderData?.ssrStatus === 'timed-out'
  const inQuestion = useAnswerInQuestion(actId, loaderData, Route.useMatch({ select: (match) => match.isFetching === 'loader' }))
  // A hover's read that ends with the click is over before the page renders: only the loader can tell what it learnt, and
  // leaves it in the query cache ("no" from its start). An act known from the server's page alone has no word there.
  const { data: quotingAllowed = true } = useQuery<boolean>({ queryKey: ['legal', 'act-quoting', actId], queryFn: skipToken })
  // The address (path and search, never the hash), followed only while the render is late: otherwise the selector
  // picks a constant, so a move on the page (`?nod=`, the skip link's `#act-text`) never re-renders the act's
  // whole page through this hook, and a jump within the page never counts as a new address.
  const address = useLocation({ select: (location) => (late ? `${location.pathname}${location.searchStr}` : '') })

  // The loader result, and the address, whose re-run has started. StrictMode's development effect replay and a
  // re-render see the same pair and start nothing; the re-run's own answer never comes back late (the browser's loader
  // has no deadline). A move to another address (`?nod=`) while the re-run is pending can drop that load and keep the
  // late data: the new address gets one re-run of its own.
  const recoveryStartedFor = useRef<{ readonly data: LegalActRouteLoaderData; readonly address: string } | null>(null)
  useEffect(() => {
    if (!late || loaderData === undefined) return
    const started = recoveryStartedFor.current
    if (started?.data === loaderData && started.address === address) return
    // The server served the page's frame past its deadline, with no act and no head of the act. The page reads the
    // act itself; re-running the loader gives the tab the act's title and head. `sync`: a background reload would
    // re-run `head` before the loader finishes, with the late data. The match keeps its data while it reloads, so the
    // page stays on screen.
    recoveryStartedFor.current = { data: loaderData, address }
    void router.invalidate({ sync: true })
  }, [address, late, loaderData, router])

  // `loaderData.act` is `null` for an act that does not exist — a real answer,
  // not a missing one. No loader result, or a server render past the deadline,
  // gives `undefined`: the page reads the act and shows its skeleton meanwhile.
  return (
    <LegalActPage
      actId={actId}
      initialAct={loaderData === undefined || late ? undefined : loaderData.act}
      quotable={loaderData?.quotable === true && !inQuestion && quotingAllowed}
      {...(doc !== undefined && { docOverride: doc })}
      {...(nod !== undefined && { nod })}
      {...(de !== undefined && { since: de })}
      {...(loaderData?.today !== undefined && { today: loaderData.today })}
    />
  )
}
