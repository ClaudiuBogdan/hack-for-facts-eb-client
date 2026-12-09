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
  const href = useLocation({ select: (location) => location.href })
  const late = loaderData?.ssrStatus === 'timed-out'

  // The loader result, and the address, whose re-run has started. StrictMode's development effect replay and a
  // re-render see the same pair and start nothing; the re-run's own answer never comes back late (the browser's loader
  // has no deadline). A move to another address (`?nod=`) while the re-run is pending can drop that load and keep the
  // late data: the new address gets one re-run of its own.
  const recoveryStartedFor = useRef<{ readonly data: LegalActRouteLoaderData; readonly href: string } | null>(null)
  useEffect(() => {
    if (!late || loaderData === undefined) return
    const started = recoveryStartedFor.current
    if (started?.data === loaderData && started.href === href) return
    // The server served the page's frame past its deadline, with no act and no head of the act. The page reads the
    // act itself; re-running the loader gives the tab the act's title and head. `sync`: a background reload would
    // re-run `head` before the loader finishes, with the late data. The match keeps its data while it reloads, so the
    // page stays on screen.
    recoveryStartedFor.current = { data: loaderData, href }
    void router.invalidate({ sync: true })
  }, [href, late, loaderData, router])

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
