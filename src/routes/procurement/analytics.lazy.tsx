import { isSeedCurrent } from '@/features/procurement/lib/disclosure-seed'
import { createTurns } from '@/features/procurement/lib/in-turn'
import { useEffect, useMemo, useState } from 'react'
import { createLazyFileRoute } from '@tanstack/react-router'
import { ProcurementAnalyticsPage } from '@/features/procurement/components/analytics/procurement-analytics-page'
import { AnalyticsSeedContext, seedMap } from '@/features/procurement/hooks/use-procurement-analytics'

export const Route = createLazyFileRoute('/procurement/analytics')({
  component: AnalyticsRoutePage,
})

const NO_SEED: never[] = []

function AnalyticsRoutePage() {
  // What the server read — nothing on a client-side navigation (see `lib/ssr/loader-blocking`).
  const data = Route.useLoaderData()
  const { latest } = data
  // D6: a seed of another publication than the one the browser read is never used (`disclosure-seed.ts`).
  const seed = isSeedCurrent(data) ? data.seed : NO_SEED
  // The server's year holds for the page's life: a question asked later plans its keys the same way.
  const [year] = useState(latest ?? null)
  const reads = useMemo(() => seedMap(seed), [seed])
  // What the server did not get is asked in turn, only for the question it rendered: another question's loader read nothing.
  const [turns] = useState(createTurns)
  const late = data.late === true
  // Another question: a part both ask waits no longer behind the first one's.
  useEffect(() => {
    if (!late) turns.release()
  }, [late, turns])
  const seeded = useMemo(() => ({ reads, latest: year, inTurn: late ? turns.inTurn : null }), [reads, year, late, turns])
  return (
    <AnalyticsSeedContext value={seeded}>
      <ProcurementAnalyticsPage />
    </AnalyticsSeedContext>
  )
}
