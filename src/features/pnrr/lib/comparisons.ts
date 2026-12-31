import { PNRR_COMPARISON_VALUES, type PnrrComparison, type PnrrComparisonMatch, type PnrrProjectRecord } from '@/schemas/pnrr'

type ComparedRecord = Pick<PnrrProjectRecord, 'techProgress' | 'finProgress' | 'endDate' | 'markedComplete' | 'sourceBeneficiaryType'> & {
  /** The day of the ministry's list the record stands on: "after the end date" never means after today. */
  readonly listDate: string | null
}

const EUROPEAN_INSTITUTION_TYPES: ReadonlySet<string> = new Set(['instituție europeană', 'instituție financiară europeană'])

/**
 * A contract with a European institution, by the ministry's type and not by a
 * name. Its money goes into a fund or a guarantee, where no work is measured,
 * so it is not compared.
 */
export function isEuropeanInstitution({ sourceBeneficiaryType }: Pick<PnrrProjectRecord, 'sourceBeneficiaryType'>): boolean {
  return EUROPEAN_INSTITUTION_TYPES.has((sourceBeneficiaryType ?? '').replace(/\s+/g, ' ').trim().toLowerCase())
}

/**
 * What the published figures of one record show when they are held against each
 * other. Percentages have two decimals: the difference is taken in hundredths,
 * so that no rounding of the machine moves a record over an edge.
 */
export function compareRecord(record: ComparedRecord): readonly PnrrComparison[] {
  if (isEuropeanInstitution(record)) return []

  const done = typeof record.techProgress === 'number' ? record.techProgress : null
  const paid = typeof record.finProgress === 'number' ? record.finProgress : null
  const matches: Record<PnrrComparison, boolean> = {
    'low-after-end':
      done !== null &&
      done < 30 &&
      !record.markedComplete &&
      Boolean(record.endDate && record.listDate && record.endDate < record.listDate),
    'paid-at-zero': done === 0 && paid !== null && paid > 0 && paid <= 100,
    'over-100-paid': paid !== null && paid > 100,
    'paid-far-ahead':
      done !== null && paid !== null && paid <= 100 && Math.round((paid - done) * 100) > 5000,
  }

  return PNRR_COMPARISON_VALUES.filter((comparison) => matches[comparison])
}

export type ComparedRecordGroup = { readonly record: PnrrComparisonMatch; readonly comparisons: readonly PnrrComparison[] }

/** A project's comparisons by the record that raised them, so that no figure stands beside a comparison it does not show. */
export function groupByRecord(matches: readonly PnrrComparisonMatch[] = [], chosen: readonly PnrrComparison[] = []): readonly ComparedRecordGroup[] {
  const groups = [...new Map(matches.map((match) => [match.recordId, match])).values()].map((record) => ({
    record,
    comparisons: matches.filter((match) => match.recordId === record.recordId).map(({ comparison }) => comparison),
  }))
  const isChosen = (group: ComparedRecordGroup) => group.comparisons.some((comparison) => chosen.includes(comparison))
  return [...groups.filter(isChosen), ...groups.filter((group) => !isChosen(group))]
}
