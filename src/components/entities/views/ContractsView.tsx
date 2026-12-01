import type { EntityDetailsData } from '@/lib/api/entities'
import { EntityProcurement } from '@/features/procurement/components/entity/entity-procurement-view'

type Props = {
  readonly entity: EntityDetailsData | null | undefined
  /** The entity page's year (its head's period, a quarter or a month standing for its year). */
  readonly year: number
  /** A year picked in the view: the entity page's year changes with it. */
  readonly onYearChange: (year: number) => void
}

/**
 * Entity-page procurement view: a summary of the institution's purchases in
 * the page's year, with doors into its procurement page and the analysis.
 */
export function ContractsView({ entity, year, onYearChange }: Readonly<Props>) {
  const cui = entity?.cui ? String(entity.cui).trim() : ''
  if (!cui) return null
  return <EntityProcurement cui={cui} year={year} onYear={onYearChange} />
}
