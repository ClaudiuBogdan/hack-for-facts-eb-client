import { Plural, Trans } from '@lingui/react/macro'
import type { PnrrComparisonMatch } from '@/schemas/pnrr'
import { getPaidMonth } from '../lib/comparison-texts'
import { DoneAndPaidText } from './done-and-paid'

/** Which record of a project with several raised the comparisons, and its percentages where only others stand near. */
export function ComparedRecordNote({
  record,
  recordCount = 1,
  withFigures = false,
}: {
  readonly record: PnrrComparisonMatch
  readonly recordCount?: number
  readonly withFigures?: boolean
}) {
  if (recordCount < 2) return null
  const measure = record.measureFullCode
  const paidMonth = getPaidMonth()
  return (
    <div className="text-sm">
      {withFigures && <DoneAndPaidText done={record.techProgress} paid={record.finProgress} />}
      {withFigures && record.finProgress !== null && (
        <p className="text-[var(--pnrr-muted)]">
          <Trans>State at the end of {paidMonth}</Trans>
        </p>
      )}
      <p className="text-[var(--pnrr-muted)]">
        <Trans>
          for one of the project's <Plural value={recordCount} one="# record" other="# records" /> (measure {measure})
        </Trans>
      </p>
    </div>
  )
}
