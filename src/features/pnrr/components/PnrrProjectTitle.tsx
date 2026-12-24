import { WithheldTitle, WithheldTitleLegend, WithheldTitleNote } from '@/components/data-trust/withheld-title'
import { pnrrProjectFacts, pnrrProjectName, pnrrProjectTitleState, type TitledProject } from '../lib/project-title'

/** The project's title wherever a page shows one. `named={false}` where the link around it already holds its contract. */
export function PnrrProjectTitle({ project, named = true }: { readonly project: TitledProject; readonly named?: boolean }) {
  if (pnrrProjectTitleState(project) === 'withheld') return <WithheldTitle facts={named ? pnrrProjectFacts(project) : []} />
  return <>{pnrrProjectName(project)}</>
}

/** Why one project's title is not shown, under its heading; nothing for any other project. */
export function PnrrWithheldNote({ project, className }: { readonly project: TitledProject; readonly className?: string }) {
  return pnrrProjectTitleState(project) === 'withheld' ? <WithheldTitleNote className={className} /> : null
}

/** Why some titles of a list are not shown, once under it; nothing for a list without such titles. */
export function PnrrWithheldLegend({ projects, className }: { readonly projects: readonly TitledProject[]; readonly className?: string }) {
  return projects.some((project) => pnrrProjectTitleState(project) === 'withheld') ? <WithheldTitleLegend className={className} /> : null
}
