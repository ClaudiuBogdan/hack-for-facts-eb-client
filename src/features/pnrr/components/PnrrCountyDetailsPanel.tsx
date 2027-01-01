import { Trans } from '@lingui/react/macro'
import type {
  PnrrWorkerMapSelectionSummary,
  PnrrWorkerProjectRow,
} from '../workers/pnrr-worker-types'
import { buildMapSelectionSummary } from '../lib/map-selection-summary'
import { PnrrMapDetailsDrawer } from './PnrrMapDetailsDrawer'

interface PnrrCountyDetailsPanelProps {
  readonly county: string | null
  readonly summary?: PnrrWorkerMapSelectionSummary | null | undefined
  readonly projects: readonly PnrrWorkerProjectRow[]
  readonly onClose: () => void
  readonly selectedProjectId?: string
  readonly onProjectClick?: (projectId: string) => void
  readonly onProjectClose?: () => void
  readonly onBeneficiaryClick?: (beneficiary: {
    readonly name: string
    readonly cui: string | null
  }) => void
}

export function PnrrCountyDetailsPanel({
  county,
  summary,
  projects,
  onClose,
  selectedProjectId,
  onProjectClick,
  onProjectClose,
  onBeneficiaryClick,
}: PnrrCountyDetailsPanelProps) {
  if (!county) return null
  const stats = summary ?? buildMapSelectionSummary(projects, county)
  if (stats.projectCount === 0) return null

  return (
    <PnrrMapDetailsDrawer
      open
      title={county}
      eyebrow={<Trans>County</Trans>}
      summary={stats}
      projects={projects}
      onClose={onClose}
      selectedProjectId={selectedProjectId}
      onProjectClick={onProjectClick}
      onProjectClose={onProjectClose}
      onBeneficiaryClick={onBeneficiaryClick}
      footerEntityShortcut={
        stats.countyCouncil ? { cui: stats.countyCouncil.cui, label: stats.countyCouncil.name } : undefined
      }
    />
  )
}
