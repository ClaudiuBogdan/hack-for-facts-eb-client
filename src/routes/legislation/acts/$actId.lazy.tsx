import { useEffect, useRef } from 'react'
import { createLazyFileRoute, useLocation, useRouter } from '@tanstack/react-router'
import { LegalActPage } from '@/features/legal/components/legal-act-page'
import type { LegalActRouteLoaderData } from './$actId'

export const Route = createLazyFileRoute('/legislation/acts/$actId')({
  component: LegalActRoutePage,
})

function LegalActRoutePage() {
  const { actId } = Route.useParams()
  const { doc, nod } = Route.useSearch()
  const loaderData = Route.useLoaderData() as
    | LegalActRouteLoaderData
    | undefined
  const router = useRouter()
  const late = loaderData?.ssrStatus === 'timed-out'
  // The address (path and search, never the hash), followed only while the render is late: otherwise the selector
  // picks a constant, so a move on the page (`?nod=`, the skip link's `#reader-content`) never re-renders the act's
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
      {...(doc !== undefined && { docOverride: doc })}
      {...(nod !== undefined && { nod })}
    />
  )
}
