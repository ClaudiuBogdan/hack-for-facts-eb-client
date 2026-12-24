import { t } from '@lingui/core/macro'
import { withheldTitleText } from '@/components/data-trust/withheld-title-text'
import type { PnrrProjectRecord } from '@/schemas/pnrr'
import type { PnrrLiveProject } from '@/schemas/pnrr-live'
import { formatPnrrSourceDate } from './pnrr-release-context'
import { pnrrTitleState, type PnrrTitleState } from './withheld-title'

/** A project as the dashboard's model has it, or as the API's own pages read it. */
export type TitledProject = PnrrProjectRecord | PnrrLiveProject

const isLive = (project: TitledProject): project is PnrrLiveProject => 'contractTitle' in project

export function pnrrProjectTitleState(project: TitledProject): PnrrTitleState {
  if (isLive(project)) return pnrrTitleState(project.contractTitle, project.contractTitleWithheld)
  return pnrrTitleState(project.title, project.titleWithheld ? 'privacy' : null)
}

/** What tells one project without a title from another: its contract, component and date. */
export function pnrrProjectFacts(project: TitledProject): readonly string[] {
  const date = project.commitmentDate ?? project.startDate ?? null
  return [project.contractNumber ? t`Contract ${project.contractNumber}` : null, project.componentCode || null, date ? formatPnrrSourceDate(date) : null].filter((fact): fact is string => fact !== null)
}

/** A project whose source has no title: its contract stands for it, as it always has. */
function absentTitle(project: TitledProject): string {
  if (project.contractNumber) return t`Contract ${project.contractNumber}`
  return (isLive(project) ? project.itemKey : null) ?? [t`PNRR project`, ...pnrrProjectFacts(project)].join(', ')
}

/** The project's name as text, for an accessible label. */
export function pnrrProjectName(project: TitledProject): string {
  switch (pnrrProjectTitleState(project)) {
    case 'shown':
      return (isLive(project) ? project.contractTitle : project.title) ?? ''
    case 'withheld':
      return [withheldTitleText(), ...pnrrProjectFacts(project)].join(', ')
    case 'absent':
      return absentTitle(project)
  }
}
