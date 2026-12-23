import { useState } from 'react'
import { createLazyFileRoute } from '@tanstack/react-router'
import { JusticeAnalysisPage } from '@/features/justice/components/analysis/justice-analysis-page'
import { AnalysisSeedContext, analysisSeedMap, SourceDatesSeedContext } from '@/features/justice/hooks/use-justice-analysis'

export const Route = createLazyFileRoute('/justice/analytics')({
  component: JusticeAnalysisRoutePage,
})

function JusticeAnalysisRoutePage() {
  // What the server read for the document, taken once for the page's life: a later
  // navigation's loader data (empty in the browser) never seeds again.
  const { seed, dates } = Route.useLoaderData()
  const [seeds] = useState(() => analysisSeedMap(seed))
  const [sourceDates] = useState(dates)
  const search = Route.useSearch()
  return (
    <AnalysisSeedContext value={seeds}>
      <SourceDatesSeedContext value={sourceDates}>
        <JusticeAnalysisPage search={search} />
      </SourceDatesSeedContext>
    </AnalysisSeedContext>
  )
}
