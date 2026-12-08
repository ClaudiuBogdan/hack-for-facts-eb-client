import { useEffect, useRef } from 'react'
import { createLazyFileRoute, useRouter } from '@tanstack/react-router'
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

  // The loader result whose re-run has started. StrictMode's development effect replay sees the same object and does
  // not re-run twice; the re-run's own answer never comes back late (the browser's loader has no deadline), so it
  // starts nothing more.
  const recoveryStartedFor = useRef<LegalActRouteLoaderData | null>(null)
  useEffect(() => {
    if (!late || loaderData === undefined || recoveryStartedFor.current === loaderData) return
    // The server served the page's frame past its deadline, with no act and no head of the act. The page reads the
    // act itself; re-running the loader gives the tab the act's title and head. `sync`: a background reload would
    // re-run `head` before the loader finishes, with the late data. The match keeps its data while it reloads, so the
    // page stays on screen.
    recoveryStartedFor.current = loaderData
    void router.invalidate({ sync: true })
  }, [late, loaderData, router])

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
