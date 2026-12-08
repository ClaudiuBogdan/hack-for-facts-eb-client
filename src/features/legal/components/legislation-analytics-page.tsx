import { useLegislationFrontier } from '../hooks/use-legislation-frontier'
import { LegislationAnalysis } from './analytics/legislation-analysis'

/**
 * `/legislation/analytics` — the analysis page (spec docs/superpowers/specs/2026-12-08-legislation-analytics-redesign-design.md),
 * in the companies and procurement analysis pages' shape: its own head with the way back to „Legislație", so no
 * section tabs (search and changes keep them). Every figure is a count of the published insights layer. Promoted
 * from the prototype `development/prototypes/legal/analytics2`.
 */
export function LegislationAnalyticsPage({
  analyticsUnavailable = false,
}: {
  /** The server's analytics read was refused with 503: the panel renders until a read succeeds. */
  readonly analyticsUnavailable?: boolean
}) {
  // No status counts anywhere: the Portal's „în vigoare" / „abrogat" marks are mostly undated badges, and status
  // never feeds a headline figure until the status redesign lands (analytics design §4; I-27–I-29).
  const { measuredAt } = useLegislationFrontier('corpus')
  return <LegislationAnalysis unavailable={analyticsUnavailable} measuredAt={measuredAt} />
}
